// Pure, runtime-agnostic reminder delivery engine used by both the Supabase
// Edge Function (Deno) and local unit/concurrency tests (Node + tsx).

export type WorkerReminderType =
  | 'assignment_deadline'
  | 'exam_reminder'
  | 'study_goal_deadline'
  | 'study_session_reminder'
  | 'announcement'
  | 'system';

export type WorkerReminderPriority = 'low' | 'normal' | 'high' | 'urgent';
export type WorkerReminderChannel = 'in_app' | 'email';
export type WorkerDeliveryStatus = 'pending' | 'processing' | 'delivered' | 'failed' | 'cancelled';

export const DEFAULT_BATCH_SIZE = 25;
export const MAX_BATCH_SIZE = 100;
export const DEFAULT_STALE_LOCK_SECONDS = 300;
export const MAX_STALE_LOCK_SECONDS = 3600;
export const DEFAULT_MAX_AGE_HOURS = 72;
export const MAX_AGE_HOURS_LIMIT = 720;
export const BASE_RETRY_BACKOFF_SECONDS = 60;
export const MAX_RETRY_BACKOFF_SECONDS = 3600;

const VALID_REMINDER_TYPES: ReadonlySet<string> = new Set([
  'assignment_deadline',
  'exam_reminder',
  'study_goal_deadline',
  'study_session_reminder',
  'announcement',
  'system',
]);

const VALID_CHANNELS: ReadonlySet<string> = new Set(['in_app', 'email']);

export interface ScheduledReminderRecord {
  id: string;
  user_id: string;
  reminder_type: WorkerReminderType;
  priority: WorkerReminderPriority;
  channel: WorkerReminderChannel;
  title: string;
  message: string;
  scheduled_for: string;
  delivery_status: WorkerDeliveryStatus;
  notification_id: string | null;
  assignment_id: string | null;
  exam_id: string | null;
  study_goal_id: string | null;
  study_session_id: string | null;
  action_url: string | null;
  attempt_count: number;
  max_attempts: number;
  last_attempt_at: string | null;
  next_retry_at: string | null;
  last_error: string | null;
  dedupe_key: string;
}

export interface NotificationPreferencesRecord {
  user_id: string;
  assignment_reminders_enabled: boolean;
  exam_reminders_enabled: boolean;
  study_goal_reminders_enabled: boolean;
  study_session_reminders_enabled: boolean;
  announcements_enabled: boolean;
  system_notifications_enabled: boolean;
  in_app_enabled: boolean;
  email_digest_enabled: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
}

export interface WorkerRequestOptions {
  batchSize: number;
  staleLockSeconds: number;
  maxAgeHours: number;
  dryRun: boolean;
}

export interface DeliveryMetrics {
  claimed: number;
  delivered: number;
  duplicate_skipped: number;
  deferred_quiet_hours: number;
  cancelled_disabled: number;
  cancelled_expired: number;
  cancelled_invalid: number;
  failed_retryable: number;
  failed_terminal: number;
  dry_run: boolean;
  duration_ms: number;
}

export interface WorkerLogEntry {
  level: 'info' | 'warn' | 'error';
  event: string;
  run_id: string;
  reminder_id?: string;
  user_id?: string;
  channel?: WorkerReminderChannel;
  reminder_type?: WorkerReminderType;
  attempt_count?: number;
  max_attempts?: number;
  outcome?: string;
  reason?: string;
  next_retry_at?: string;
  timestamp: string;
}

export interface DeliveryAdapter {
  finalizeInAppDelivery(
    reminder: ScheduledReminderRecord,
    metadata: Record<string, unknown>,
  ): Promise<{ outcome: 'delivered' | 'duplicate_skipped' | 'cancelled' | 'not_found'; notificationId: string | null }>;
  deferReminder(
    reminder: ScheduledReminderRecord,
    nextRetryAtIso: string,
    reason: string,
  ): Promise<void>;
  cancelReminder(reminder: ScheduledReminderRecord, reason: string): Promise<void>;
  markRetryableFailure(
    reminder: ScheduledReminderRecord,
    nextRetryAtIso: string,
    errorMessage: string,
  ): Promise<void>;
  markTerminalFailure(reminder: ScheduledReminderRecord, errorMessage: string): Promise<void>;
}

/**
 * Constant-time string comparison to avoid timing side channels when
 * verifying worker bearer secrets.
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Verifies the incoming worker request carries the exact configured shared secret
 * via Authorization: Bearer <secret> or x-worker-secret header.
 */
export function verifyWorkerAuthToken(
  authorizationHeader: string | null,
  workerSecretHeader: string | null,
  expectedSecret: string | null | undefined,
): { authorized: boolean; reason?: string } {
  const trimmedExpected = expectedSecret?.trim() ?? '';
  if (trimmedExpected.length < 16) {
    return { authorized: false, reason: 'Worker secret is not configured properly on the server.' };
  }

  let candidate = '';
  if (authorizationHeader) {
    const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
    if (match) {
      candidate = match[1].trim();
    }
  }
  if (!candidate && workerSecretHeader) {
    candidate = workerSecretHeader.trim();
  }

  if (!candidate) {
    return { authorized: false, reason: 'Missing worker authorization token.' };
  }

  if (!timingSafeEqualStrings(candidate, trimmedExpected)) {
    return { authorized: false, reason: 'Invalid worker authorization token.' };
  }

  return { authorized: true };
}

/**
 * Strictly validates optional JSON body parameters passed to process-reminders.
 */
export function parseWorkerRequestOptions(rawBody: unknown): {
  ok: true;
  options: WorkerRequestOptions;
} | {
  ok: false;
  error: string;
} {
  if (rawBody === null || rawBody === undefined) {
    return {
      ok: true,
      options: {
        batchSize: DEFAULT_BATCH_SIZE,
        staleLockSeconds: DEFAULT_STALE_LOCK_SECONDS,
        maxAgeHours: DEFAULT_MAX_AGE_HOURS,
        dryRun: false,
      },
    };
  }

  if (typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const body = rawBody as Record<string, unknown>;
  const batchSize =
    body.batch_size === undefined ? DEFAULT_BATCH_SIZE : Number(body.batch_size);
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > MAX_BATCH_SIZE) {
    return { ok: false, error: `batch_size must be an integer between 1 and ${MAX_BATCH_SIZE}.` };
  }

  const staleLockSeconds =
    body.stale_lock_seconds === undefined
      ? DEFAULT_STALE_LOCK_SECONDS
      : Number(body.stale_lock_seconds);
  if (
    !Number.isInteger(staleLockSeconds) ||
    staleLockSeconds < 30 ||
    staleLockSeconds > MAX_STALE_LOCK_SECONDS
  ) {
    return {
      ok: false,
      error: `stale_lock_seconds must be an integer between 30 and ${MAX_STALE_LOCK_SECONDS}.`,
    };
  }

  const maxAgeHours =
    body.max_age_hours === undefined ? DEFAULT_MAX_AGE_HOURS : Number(body.max_age_hours);
  if (!Number.isInteger(maxAgeHours) || maxAgeHours < 1 || maxAgeHours > MAX_AGE_HOURS_LIMIT) {
    return {
      ok: false,
      error: `max_age_hours must be an integer between 1 and ${MAX_AGE_HOURS_LIMIT}.`,
    };
  }

  if (body.dry_run !== undefined && typeof body.dry_run !== 'boolean') {
    return { ok: false, error: 'dry_run must be a boolean.' };
  }

  return {
    ok: true,
    options: {
      batchSize,
      staleLockSeconds,
      maxAgeHours,
      dryRun: body.dry_run === true,
    },
  };
}

export function getDefaultPreferences(userId: string): NotificationPreferencesRecord {
  return {
    user_id: userId,
    assignment_reminders_enabled: true,
    exam_reminders_enabled: true,
    study_goal_reminders_enabled: true,
    study_session_reminders_enabled: true,
    announcements_enabled: true,
    system_notifications_enabled: true,
    in_app_enabled: true,
    email_digest_enabled: false,
    quiet_hours_enabled: false,
    quiet_hours_start: null,
    quiet_hours_end: null,
    timezone: 'UTC',
  };
}

export function isCategoryEnabled(
  reminderType: WorkerReminderType,
  preferences: NotificationPreferencesRecord,
): boolean {
  switch (reminderType) {
    case 'assignment_deadline':
      return preferences.assignment_reminders_enabled;
    case 'exam_reminder':
      return preferences.exam_reminders_enabled;
    case 'study_goal_deadline':
      return preferences.study_goal_reminders_enabled;
    case 'study_session_reminder':
      return preferences.study_session_reminders_enabled;
    case 'announcement':
      return preferences.announcements_enabled;
    case 'system':
      return preferences.system_notifications_enabled;
    default:
      return false;
  }
}

export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function resolveSafeTimezone(timezone: string | null | undefined): string {
  const candidate = timezone?.trim() ?? '';
  if (!candidate || candidate.length > 64) return 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

export function getLocalMinutesOfDay(dateUtc: Date, timezone: string): number {
  const safeTz = resolveSafeTimezone(timezone);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  const parts = formatter.formatToParts(dateUtc);
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  return hour * 60 + minute;
}

export function isMinuteInQuietWindow(
  currentMinutes: number,
  startMinutes: number,
  endMinutes: number,
): boolean {
  if (startMinutes === endMinutes) return false;
  if (startMinutes < endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
  // Overnight quiet window (e.g., 22:00 -> 07:00)
  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

export function isWithinQuietHours(
  nowUtc: Date,
  preferences: Pick<
    NotificationPreferencesRecord,
    'quiet_hours_enabled' | 'quiet_hours_start' | 'quiet_hours_end' | 'timezone'
  >,
): boolean {
  if (!preferences.quiet_hours_enabled) return false;
  const startMinutes = parseTimeToMinutes(preferences.quiet_hours_start);
  const endMinutes = parseTimeToMinutes(preferences.quiet_hours_end);
  if (startMinutes === null || endMinutes === null || startMinutes === endMinutes) {
    return false;
  }
  const currentMinutes = getLocalMinutesOfDay(nowUtc, preferences.timezone);
  return isMinuteInQuietWindow(currentMinutes, startMinutes, endMinutes);
}

/**
 * Computes the next UTC instant (aligned to the minute) when quiet hours end
 * in the user's configured IANA timezone, remaining accurate across DST shifts.
 */
export function computeNextQuietHoursEndUtc(
  nowUtc: Date,
  preferences: Pick<
    NotificationPreferencesRecord,
    'quiet_hours_enabled' | 'quiet_hours_start' | 'quiet_hours_end' | 'timezone'
  >,
): Date | null {
  if (!isWithinQuietHours(nowUtc, preferences)) return null;

  const startMinutes = parseTimeToMinutes(preferences.quiet_hours_start)!;
  const endMinutes = parseTimeToMinutes(preferences.quiet_hours_end)!;
  const safeTz = resolveSafeTimezone(preferences.timezone);

  // Align to the next full UTC minute and step forward in 15-minute coarse hops,
  // then refine minute-by-minute so DST transitions are handled accurately.
  const baseMs = Math.ceil(nowUtc.getTime() / 60_000) * 60_000;
  const maxMinutesAhead = 36 * 60;

  let minuteOffset = 1;
  while (minuteOffset <= maxMinutesAhead) {
    const candidate = new Date(baseMs + minuteOffset * 60_000);
    const localMins = getLocalMinutesOfDay(candidate, safeTz);
    if (!isMinuteInQuietWindow(localMins, startMinutes, endMinutes)) {
      // Refine backwards within the last 15-minute hop if needed
      let refinedOffset = minuteOffset;
      while (refinedOffset > 1) {
        const prev = new Date(baseMs + (refinedOffset - 1) * 60_000);
        const prevMins = getLocalMinutesOfDay(prev, safeTz);
        if (!isMinuteInQuietWindow(prevMins, startMinutes, endMinutes)) {
          refinedOffset--;
        } else {
          break;
        }
      }
      return new Date(baseMs + refinedOffset * 60_000);
    }
    minuteOffset += 15;
  }

  return new Date(baseMs + 60 * 60_000);
}

/**
 * Matches the database constraint on public.notifications.action_url
 * and public.scheduled_reminders.action_url: ^/([^/\\].*)?$ (max 500 chars).
 */
export function isSafeRelativeActionUrl(url: string | null | undefined): boolean {
  if (url === null || url === undefined) return true;
  if (url.length > 500) return false;
  return /^\/([^/\\].*)?$/.test(url);
}

export function computeBackoffSeconds(
  attemptCount: number,
  baseSeconds = BASE_RETRY_BACKOFF_SECONDS,
  maxSeconds = MAX_RETRY_BACKOFF_SECONDS,
): number {
  const safeAttempt = Math.max(1, Math.floor(attemptCount));
  const raw = baseSeconds * Math.pow(2, safeAttempt - 1);
  return Math.min(maxSeconds, raw);
}

export function computeNextRetryAtIso(
  nowUtc: Date,
  attemptCount: number,
  baseSeconds = BASE_RETRY_BACKOFF_SECONDS,
  maxSeconds = MAX_RETRY_BACKOFF_SECONDS,
): string {
  const backoffSeconds = computeBackoffSeconds(attemptCount, baseSeconds, maxSeconds);
  return new Date(nowUtc.getTime() + backoffSeconds * 1000).toISOString();
}

export type EligibilityDecision =
  | { action: 'deliver' }
  | { action: 'defer_quiet_hours'; nextRetryAt: string; reason: string }
  | { action: 'cancel'; category: 'disabled' | 'expired' | 'invalid'; reason: string }
  | { action: 'fail_terminal'; reason: string };

/**
 * Pure decision engine enforcing schema validity, expiry, strict per-user
 * preference isolation, channel eligibility, and quiet-hours deferral.
 */
export function evaluateReminderEligibility(
  reminder: ScheduledReminderRecord,
  userPreferences: NotificationPreferencesRecord | null | undefined,
  nowUtc: Date,
  maxAgeHours = DEFAULT_MAX_AGE_HOURS,
): EligibilityDecision {
  if (reminder.delivery_status === 'cancelled') {
    return { action: 'cancel', category: 'invalid', reason: 'Reminder was already cancelled.' };
  }

  // Strict per-user isolation safeguard: never apply another user's preferences.
  const prefs = userPreferences ?? getDefaultPreferences(reminder.user_id);
  if (prefs.user_id !== reminder.user_id) {
    return {
      action: 'fail_terminal',
      reason: 'Preference ownership mismatch prevented safe reminder evaluation.',
    };
  }

  // Validate reminder integrity
  if (!VALID_REMINDER_TYPES.has(reminder.reminder_type)) {
    return {
      action: 'cancel',
      category: 'invalid',
      reason: `Unsupported reminder type: ${String(reminder.reminder_type)}.`,
    };
  }

  if (!VALID_CHANNELS.has(reminder.channel)) {
    return {
      action: 'cancel',
      category: 'invalid',
      reason: `Unsupported reminder channel: ${String(reminder.channel)}.`,
    };
  }

  if (!reminder.title || reminder.title.trim().length === 0 || reminder.title.length > 200) {
    return { action: 'cancel', category: 'invalid', reason: 'Reminder title is missing or invalid.' };
  }

  if (!reminder.message || reminder.message.trim().length === 0 || reminder.message.length > 2000) {
    return {
      action: 'cancel',
      category: 'invalid',
      reason: 'Reminder message is missing or invalid.',
    };
  }

  if (!reminder.dedupe_key || reminder.dedupe_key.trim().length === 0) {
    return {
      action: 'cancel',
      category: 'invalid',
      reason: 'Reminder dedupe_key is missing.',
    };
  }

  if (!isSafeRelativeActionUrl(reminder.action_url)) {
    return {
      action: 'cancel',
      category: 'invalid',
      reason: 'Reminder action_url failed safe relative-path validation.',
    };
  }

  const scheduledDate = new Date(reminder.scheduled_for);
  if (Number.isNaN(scheduledDate.getTime())) {
    return {
      action: 'cancel',
      category: 'invalid',
      reason: 'Reminder scheduled_for timestamp is invalid.',
    };
  }

  // Check expiry window so ancient backlog reminders do not flood students.
  const ageMs = nowUtc.getTime() - scheduledDate.getTime();
  if (ageMs > maxAgeHours * 3600 * 1000) {
    return {
      action: 'cancel',
      category: 'expired',
      reason: `Cancelled: reminder expired past the ${maxAgeHours}-hour delivery window.`,
    };
  }

  // Respect user's notification category preference
  if (!isCategoryEnabled(reminder.reminder_type, prefs)) {
    return {
      action: 'cancel',
      category: 'disabled',
      reason: `Cancelled: ${reminder.reminder_type} notifications are disabled in your preferences.`,
    };
  }

  // Respect channel preferences — and honestly report email is not integrated yet
  if (reminder.channel === 'email') {
    if (!prefs.email_digest_enabled) {
      return {
        action: 'cancel',
        category: 'disabled',
        reason: 'Cancelled: email digest preference is disabled.',
      };
    }
    return {
      action: 'fail_terminal',
      reason: 'Email delivery provider is not configured in Phase 4D.4 (in-app delivery only).',
    };
  }

  if (!prefs.in_app_enabled) {
    return {
      action: 'cancel',
      category: 'disabled',
      reason: 'Cancelled: in-app notifications are disabled in your preferences.',
    };
  }

  // Respect quiet hours in the user's configured timezone (non-urgent reminders deferred)
  if (reminder.priority !== 'urgent' && isWithinQuietHours(nowUtc, prefs)) {
    const quietEnd = computeNextQuietHoursEndUtc(nowUtc, prefs);
    if (quietEnd) {
      const safeTz = resolveSafeTimezone(prefs.timezone);
      return {
        action: 'defer_quiet_hours',
        nextRetryAt: quietEnd.toISOString(),
        reason: `Deferred: quiet hours active (${safeTz}) until ${quietEnd.toISOString()}.`,
      };
    }
  }

  return { action: 'deliver' };
}

export function createEmptyMetrics(dryRun: boolean): DeliveryMetrics {
  return {
    claimed: 0,
    delivered: 0,
    duplicate_skipped: 0,
    deferred_quiet_hours: 0,
    cancelled_disabled: 0,
    cancelled_expired: 0,
    cancelled_invalid: 0,
    failed_retryable: 0,
    failed_terminal: 0,
    dry_run: dryRun,
    duration_ms: 0,
  };
}

export function truncateErrorMessage(err: unknown, maxLength = 1000): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Unexpected delivery error.';
  return raw.trim().slice(0, maxLength) || 'Unexpected delivery error.';
}

/**
 * Processes a claimed batch of scheduled reminders using strict per-user
 * preference isolation, bounded retries with exponential backoff, and
 * structured logging (never logs secrets or full message bodies).
 */
export async function processReminderBatch(params: {
  runId: string;
  reminders: ScheduledReminderRecord[];
  prefsByUserId: Map<string, NotificationPreferencesRecord>;
  adapter: DeliveryAdapter;
  nowUtc?: Date;
  maxAgeHours?: number;
  dryRun?: boolean;
  log?: (entry: WorkerLogEntry) => void;
}): Promise<DeliveryMetrics> {
  const startMs = Date.now();
  const nowUtc = params.nowUtc ?? new Date();
  const maxAgeHours = params.maxAgeHours ?? DEFAULT_MAX_AGE_HOURS;
  const dryRun = params.dryRun ?? false;
  const log = params.log ?? ((entry) => console.log(JSON.stringify(entry)));
  const metrics = createEmptyMetrics(dryRun);
  metrics.claimed = params.reminders.length;

  for (const reminder of params.reminders) {
    const userPrefs = params.prefsByUserId.get(reminder.user_id) ?? null;
    const decision = evaluateReminderEligibility(reminder, userPrefs, nowUtc, maxAgeHours);

    const baseLog = {
      run_id: params.runId,
      reminder_id: reminder.id,
      user_id: reminder.user_id,
      channel: reminder.channel,
      reminder_type: reminder.reminder_type,
      attempt_count: reminder.attempt_count,
      max_attempts: reminder.max_attempts,
      timestamp: new Date().toISOString(),
    };

    try {
      if (decision.action === 'cancel') {
        if (!dryRun) {
          await params.adapter.cancelReminder(reminder, decision.reason);
        }
        if (decision.category === 'disabled') metrics.cancelled_disabled++;
        else if (decision.category === 'expired') metrics.cancelled_expired++;
        else metrics.cancelled_invalid++;

        log({
          level: 'info',
          event: 'reminder_cancelled',
          outcome: `cancelled_${decision.category}`,
          reason: decision.reason,
          ...baseLog,
        });
        continue;
      }

      if (decision.action === 'fail_terminal') {
        if (!dryRun) {
          await params.adapter.markTerminalFailure(reminder, decision.reason);
        }
        metrics.failed_terminal++;
        log({
          level: 'warn',
          event: 'reminder_failed_terminal',
          outcome: 'failed_terminal',
          reason: decision.reason,
          ...baseLog,
        });
        continue;
      }

      if (decision.action === 'defer_quiet_hours') {
        if (!dryRun) {
          await params.adapter.deferReminder(reminder, decision.nextRetryAt, decision.reason);
        }
        metrics.deferred_quiet_hours++;
        log({
          level: 'info',
          event: 'reminder_deferred',
          outcome: 'deferred_quiet_hours',
          next_retry_at: decision.nextRetryAt,
          reason: decision.reason,
          ...baseLog,
        });
        continue;
      }

      if (dryRun) {
        metrics.delivered++;
        log({
          level: 'info',
          event: 'reminder_dry_run_eligible',
          outcome: 'would_deliver',
          ...baseLog,
        });
        continue;
      }

      const result = await params.adapter.finalizeInAppDelivery(reminder, {
        source: 'scheduled_reminder',
        scheduled_reminder_id: reminder.id,
        scheduled_for: reminder.scheduled_for,
        worker_run_id: params.runId,
      });

      if (result.outcome === 'delivered') {
        metrics.delivered++;
        log({
          level: 'info',
          event: 'reminder_delivered',
          outcome: 'delivered',
          ...baseLog,
        });
      } else if (result.outcome === 'duplicate_skipped') {
        metrics.duplicate_skipped++;
        log({
          level: 'info',
          event: 'reminder_duplicate_skipped',
          outcome: 'duplicate_skipped',
          ...baseLog,
        });
      } else {
        metrics.cancelled_invalid++;
        log({
          level: 'warn',
          event: 'reminder_skipped_state_change',
          outcome: result.outcome,
          ...baseLog,
        });
      }
    } catch (err: unknown) {
      const errorMessage = truncateErrorMessage(err);
      if (reminder.attempt_count < reminder.max_attempts) {
        const nextRetryAtIso = computeNextRetryAtIso(nowUtc, reminder.attempt_count);
        if (!dryRun) {
          await params.adapter.markRetryableFailure(reminder, nextRetryAtIso, errorMessage);
        }
        metrics.failed_retryable++;
        log({
          level: 'warn',
          event: 'reminder_retry_scheduled',
          outcome: 'failed_retryable',
          next_retry_at: nextRetryAtIso,
          reason: errorMessage,
          ...baseLog,
        });
      } else {
        if (!dryRun) {
          await params.adapter.markTerminalFailure(reminder, errorMessage);
        }
        metrics.failed_terminal++;
        log({
          level: 'error',
          event: 'reminder_exhausted_retries',
          outcome: 'failed_terminal',
          reason: errorMessage,
          ...baseLog,
        });
      }
    }
  }

  metrics.duration_ms = Math.max(0, Date.now() - startMs);
  return metrics;
}

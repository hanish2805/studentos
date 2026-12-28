import type {
  NotificationEntityType,
  NotificationPreferencesRow,
  NotificationPriority,
  NotificationType,
  ReminderChannel,
  ReminderDeliveryStatus,
  ScheduledRemindersOverviewRow,
} from '../../types/database';
import { isSafeInternalAppPath } from './notificationUtils';

export const NOTIFICATION_SETTINGS_CHANGED_EVENT = 'studentos:notification-settings-changed';
export const SCHEDULED_REMINDERS_CHANGED_EVENT = 'studentos:scheduled-reminders-changed';

export const DEFAULT_TIMEZONE = 'UTC';

export interface LeadTimeBounds {
  min: number;
  max: number;
  defaultMinutes: number;
  label: string;
  rangeLabel: string;
}

export const LEAD_TIME_BOUNDS = {
  assignment: {
    min: 5,
    max: 43200,
    defaultMinutes: 1440,
    label: 'Assignment deadlines',
    rangeLabel: '5 min – 30 days',
  },
  exam: {
    min: 5,
    max: 86400,
    defaultMinutes: 2880,
    label: 'Exam reminders',
    rangeLabel: '5 min – 60 days',
  },
  study_goal: {
    min: 5,
    max: 43200,
    defaultMinutes: 1440,
    label: 'Study goal deadlines',
    rangeLabel: '5 min – 30 days',
  },
  study_session: {
    min: 5,
    max: 1440,
    defaultMinutes: 30,
    label: 'Study session reminders',
    rangeLabel: '5 min – 24 hours',
  },
} as const satisfies Record<'assignment' | 'exam' | 'study_goal' | 'study_session', LeadTimeBounds>;

export interface LeadTimePreset {
  minutes: number;
  label: string;
}

export const LEAD_TIME_PRESETS: Record<keyof typeof LEAD_TIME_BOUNDS, LeadTimePreset[]> = {
  assignment: [
    { minutes: 60, label: '1 hour before' },
    { minutes: 360, label: '6 hours before' },
    { minutes: 720, label: '12 hours before' },
    { minutes: 1440, label: '1 day before' },
    { minutes: 2880, label: '2 days before' },
    { minutes: 4320, label: '3 days before' },
    { minutes: 10080, label: '1 week before' },
  ],
  exam: [
    { minutes: 180, label: '3 hours before' },
    { minutes: 720, label: '12 hours before' },
    { minutes: 1440, label: '1 day before' },
    { minutes: 2880, label: '2 days before' },
    { minutes: 4320, label: '3 days before' },
    { minutes: 10080, label: '1 week before' },
    { minutes: 20160, label: '2 weeks before' },
  ],
  study_goal: [
    { minutes: 60, label: '1 hour before' },
    { minutes: 360, label: '6 hours before' },
    { minutes: 1440, label: '1 day before' },
    { minutes: 2880, label: '2 days before' },
    { minutes: 4320, label: '3 days before' },
    { minutes: 10080, label: '1 week before' },
  ],
  study_session: [
    { minutes: 5, label: '5 minutes before' },
    { minutes: 10, label: '10 minutes before' },
    { minutes: 15, label: '15 minutes before' },
    { minutes: 30, label: '30 minutes before' },
    { minutes: 60, label: '1 hour before' },
    { minutes: 120, label: '2 hours before' },
    { minutes: 1440, label: '1 day before' },
  ],
};

export const COMMON_TIMEZONES: string[] = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export const REMINDER_CHANNEL_OPTIONS: Array<{
  value: ReminderChannel;
  label: string;
  description: string;
}> = [
  {
    value: 'in_app',
    label: 'In-app',
    description: 'Appears inside your StudentOS Notification Center.',
  },
  {
    value: 'email',
    label: 'Email',
    description: 'Queued for future email delivery integration.',
  },
];

export type ReminderStatusFilter = 'all' | ReminderDeliveryStatus;

export const REMINDER_STATUS_TABS: Array<{ value: ReminderStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export interface NotificationPreferencesDraft {
  assignment_reminders_enabled: boolean;
  exam_reminders_enabled: boolean;
  study_goal_reminders_enabled: boolean;
  study_session_reminders_enabled: boolean;
  announcements_enabled: boolean;
  system_notifications_enabled: boolean;
  in_app_enabled: boolean;
  email_digest_enabled: boolean;
  assignment_lead_minutes: number;
  exam_lead_minutes: number;
  study_goal_lead_minutes: number;
  study_session_lead_minutes: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  timezone: string;
  auto_mark_read_on_open: boolean;
  show_read_notifications: boolean;
}

export interface PreferenceValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof NotificationPreferencesDraft, string>>;
}

export function detectBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && resolved.trim().length > 0 && resolved.trim().length <= 64) {
      return resolved.trim();
    }
  } catch {
    // Fallback to UTC when Intl timezone lookup fails
  }
  return DEFAULT_TIMEZONE;
}

export function getTimezoneOptions(currentTimezone?: string): string[] {
  const set = new Set<string>(COMMON_TIMEZONES);
  const browserTz = detectBrowserTimezone();
  if (browserTz) set.add(browserTz);
  if (currentTimezone && currentTimezone.trim().length > 0) {
    set.add(currentTimezone.trim());
  }
  return Array.from(set).sort((a, b) => {
    if (a === 'UTC') return -1;
    if (b === 'UTC') return 1;
    return a.localeCompare(b);
  });
}

export function normalizeTimeForInput(value: string | null | undefined): string {
  if (!value) return '';
  const match = value.trim().match(/^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
  if (!match) return '';
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return '';
  return `${match[1]}:${match[2]}`;
}

export function normalizeTimeForDatabase(value: string | null | undefined): string | null {
  const hhmm = normalizeTimeForInput(value);
  return hhmm ? `${hhmm}:00` : null;
}

export function isValidTimeString(value: string | null | undefined): boolean {
  return normalizeTimeForInput(value) !== '';
}

export function isValidTimezone(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function getDefaultNotificationPreferencesDraft(
  timezone?: string,
): NotificationPreferencesDraft {
  const safeTimezone =
    timezone && isValidTimezone(timezone) ? timezone.trim() : DEFAULT_TIMEZONE;
  return {
    assignment_reminders_enabled: true,
    exam_reminders_enabled: true,
    study_goal_reminders_enabled: true,
    study_session_reminders_enabled: true,
    announcements_enabled: true,
    system_notifications_enabled: true,
    in_app_enabled: true,
    email_digest_enabled: false,
    assignment_lead_minutes: LEAD_TIME_BOUNDS.assignment.defaultMinutes,
    exam_lead_minutes: LEAD_TIME_BOUNDS.exam.defaultMinutes,
    study_goal_lead_minutes: LEAD_TIME_BOUNDS.study_goal.defaultMinutes,
    study_session_lead_minutes: LEAD_TIME_BOUNDS.study_session.defaultMinutes,
    quiet_hours_enabled: false,
    quiet_hours_start: '22:00',
    quiet_hours_end: '07:00',
    timezone: safeTimezone,
    auto_mark_read_on_open: true,
    show_read_notifications: true,
  };
}

export function preferencesRowToDraft(
  row: NotificationPreferencesRow | null | undefined,
  fallbackTimezone?: string,
): NotificationPreferencesDraft {
  if (!row) {
    return getDefaultNotificationPreferencesDraft(fallbackTimezone);
  }
  return {
    assignment_reminders_enabled: row.assignment_reminders_enabled,
    exam_reminders_enabled: row.exam_reminders_enabled,
    study_goal_reminders_enabled: row.study_goal_reminders_enabled,
    study_session_reminders_enabled: row.study_session_reminders_enabled,
    announcements_enabled: row.announcements_enabled,
    system_notifications_enabled: row.system_notifications_enabled,
    in_app_enabled: row.in_app_enabled,
    email_digest_enabled: row.email_digest_enabled,
    assignment_lead_minutes: row.assignment_lead_minutes,
    exam_lead_minutes: row.exam_lead_minutes,
    study_goal_lead_minutes: row.study_goal_lead_minutes,
    study_session_lead_minutes: row.study_session_lead_minutes,
    quiet_hours_enabled: row.quiet_hours_enabled,
    quiet_hours_start: normalizeTimeForInput(row.quiet_hours_start) || '22:00',
    quiet_hours_end: normalizeTimeForInput(row.quiet_hours_end) || '07:00',
    timezone: row.timezone?.trim() || DEFAULT_TIMEZONE,
    auto_mark_read_on_open: row.auto_mark_read_on_open,
    show_read_notifications: row.show_read_notifications,
  };
}

export function hasPreferenceChanges(
  a: NotificationPreferencesDraft,
  b: NotificationPreferencesDraft,
): boolean {
  return (
    a.assignment_reminders_enabled !== b.assignment_reminders_enabled ||
    a.exam_reminders_enabled !== b.exam_reminders_enabled ||
    a.study_goal_reminders_enabled !== b.study_goal_reminders_enabled ||
    a.study_session_reminders_enabled !== b.study_session_reminders_enabled ||
    a.announcements_enabled !== b.announcements_enabled ||
    a.system_notifications_enabled !== b.system_notifications_enabled ||
    a.in_app_enabled !== b.in_app_enabled ||
    a.email_digest_enabled !== b.email_digest_enabled ||
    a.assignment_lead_minutes !== b.assignment_lead_minutes ||
    a.exam_lead_minutes !== b.exam_lead_minutes ||
    a.study_goal_lead_minutes !== b.study_goal_lead_minutes ||
    a.study_session_lead_minutes !== b.study_session_lead_minutes ||
    a.quiet_hours_enabled !== b.quiet_hours_enabled ||
    normalizeTimeForInput(a.quiet_hours_start) !== normalizeTimeForInput(b.quiet_hours_start) ||
    normalizeTimeForInput(a.quiet_hours_end) !== normalizeTimeForInput(b.quiet_hours_end) ||
    a.timezone.trim() !== b.timezone.trim() ||
    a.auto_mark_read_on_open !== b.auto_mark_read_on_open ||
    a.show_read_notifications !== b.show_read_notifications
  );
}

export function formatLeadMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—';
  const rounded = Math.round(minutes);
  if (rounded < 60) {
    return rounded === 1 ? '1 minute' : `${rounded} minutes`;
  }
  if (rounded % 1440 === 0) {
    const days = rounded / 1440;
    return days === 1 ? '1 day' : `${days} days`;
  }
  if (rounded > 1440) {
    const days = Math.floor(rounded / 1440);
    const remHours = Math.floor((rounded % 1440) / 60);
    if (remHours === 0) return days === 1 ? '1 day' : `${days} days`;
    return `${days}d ${remHours}h`;
  }
  if (rounded % 60 === 0) {
    const hours = rounded / 60;
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  const hours = Math.floor(rounded / 60);
  const remMinutes = rounded % 60;
  return `${hours}h ${remMinutes}m`;
}

export function formatQuietHoursSummary(
  enabled: boolean,
  start: string | null | undefined,
  end: string | null | undefined,
  timezone: string,
): string {
  if (!enabled) return 'Quiet hours are turned off.';
  const startNorm = normalizeTimeForInput(start);
  const endNorm = normalizeTimeForInput(end);
  if (!startNorm || !endNorm) {
    return 'Select both a start time and an end time.';
  }
  if (startNorm === endNorm) {
    return 'Start time and end time must be different.';
  }
  const isOvernight = startNorm > endNorm;
  const tzLabel = timezone.trim() || DEFAULT_TIMEZONE;
  return isOvernight
    ? `Overnight quiet window: ${startNorm} to ${endNorm} next day (${tzLabel}).`
    : `Daily quiet window: ${startNorm} to ${endNorm} (${tzLabel}).`;
}

function validateLeadField(value: number, bounds: LeadTimeBounds): string | null {
  if (!Number.isInteger(value) || Number.isNaN(value)) {
    return `Enter a whole number of minutes (${bounds.rangeLabel}).`;
  }
  if (value < bounds.min || value > bounds.max) {
    return `Must be between ${bounds.min} and ${bounds.max.toLocaleString()} minutes (${bounds.rangeLabel}).`;
  }
  return null;
}

export function validateNotificationPreferences(
  draft: NotificationPreferencesDraft,
): PreferenceValidationResult {
  const errors: PreferenceValidationResult['errors'] = {};

  const assignmentErr = validateLeadField(draft.assignment_lead_minutes, LEAD_TIME_BOUNDS.assignment);
  if (assignmentErr) errors.assignment_lead_minutes = assignmentErr;

  const examErr = validateLeadField(draft.exam_lead_minutes, LEAD_TIME_BOUNDS.exam);
  if (examErr) errors.exam_lead_minutes = examErr;

  const goalErr = validateLeadField(draft.study_goal_lead_minutes, LEAD_TIME_BOUNDS.study_goal);
  if (goalErr) errors.study_goal_lead_minutes = goalErr;

  const sessionErr = validateLeadField(
    draft.study_session_lead_minutes,
    LEAD_TIME_BOUNDS.study_session,
  );
  if (sessionErr) errors.study_session_lead_minutes = sessionErr;

  if (!isValidTimezone(draft.timezone)) {
    errors.timezone = 'Select a valid IANA timezone (max 64 characters).';
  }

  if (draft.quiet_hours_enabled) {
    const startNorm = normalizeTimeForInput(draft.quiet_hours_start);
    const endNorm = normalizeTimeForInput(draft.quiet_hours_end);

    if (!startNorm) {
      errors.quiet_hours_start = 'Quiet hours start time is required (HH:MM).';
    }
    if (!endNorm) {
      errors.quiet_hours_end = 'Quiet hours end time is required (HH:MM).';
    }
    if (startNorm && endNorm && startNorm === endNorm) {
      errors.quiet_hours_end = 'Quiet hours end time must differ from start time.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface ScheduledReminderDraft {
  reminder_type: NotificationType;
  priority: NotificationPriority;
  channel: ReminderChannel;
  title: string;
  message: string;
  scheduled_for_local: string;
  entity_type: NotificationEntityType | null;
  entity_id: string | null;
  action_url: string;
  dedupe_key: string;
}

export interface ReminderValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof ScheduledReminderDraft, string>>;
}

export function getEntityTypeForReminderType(
  reminderType: NotificationType,
): NotificationEntityType | null {
  switch (reminderType) {
    case 'assignment_deadline':
      return 'assignment';
    case 'exam_reminder':
      return 'exam';
    case 'study_goal_deadline':
      return 'study_goal';
    case 'study_session_reminder':
      return 'study_session';
    default:
      return null;
  }
}

export function getEntityActionUrl(entityType: NotificationEntityType | null): string | null {
  switch (entityType) {
    case 'assignment':
      return '/app/modules/assignments';
    case 'exam':
      return '/app/modules/exams';
    case 'study_goal':
      return '/app/modules/study-goals';
    case 'study_session':
      return '/app/modules/study-sessions';
    default:
      return null;
  }
}

export function getLeadMinutesForReminderType(
  reminderType: NotificationType,
  preferences: Pick<
    NotificationPreferencesDraft,
    | 'assignment_lead_minutes'
    | 'exam_lead_minutes'
    | 'study_goal_lead_minutes'
    | 'study_session_lead_minutes'
  >,
): number {
  switch (reminderType) {
    case 'assignment_deadline':
      return preferences.assignment_lead_minutes;
    case 'exam_reminder':
      return preferences.exam_lead_minutes;
    case 'study_goal_deadline':
      return preferences.study_goal_lead_minutes;
    case 'study_session_reminder':
      return preferences.study_session_lead_minutes;
    default:
      return 60;
  }
}

export function toDateTimeLocalInputValue(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocalInputValue(localValue: string | null | undefined): string | null {
  if (!localValue || !localValue.trim()) return null;
  const date = new Date(localValue.trim());
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function computeScheduledForFromEntity(
  entityDateOrIso: string | null | undefined,
  leadMinutes: number,
  examStartTime?: string | null,
): string | null {
  if (!entityDateOrIso) return null;
  const trimmed = entityDateOrIso.trim();
  let targetDate: Date;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const timePart = normalizeTimeForInput(examStartTime) || '09:00';
    targetDate = new Date(`${trimmed}T${timePart}:00`);
  } else {
    targetDate = new Date(trimmed);
  }

  if (Number.isNaN(targetDate.getTime())) return null;
  const reminderMs = targetDate.getTime() - Math.max(0, leadMinutes) * 60_000;
  return new Date(reminderMs).toISOString();
}

export function buildReminderDedupeKey(params: {
  reminderType: NotificationType;
  channel: ReminderChannel;
  scheduledForIso: string;
  entityType?: NotificationEntityType | null;
  entityId?: string | null;
  leadMinutes?: number;
}): string {
  const isoDatePart = params.scheduledForIso.slice(0, 16).replace(/[^0-9T-]/g, '');
  const safeLead = Number.isFinite(params.leadMinutes) ? Math.max(0, Math.round(params.leadMinutes!)) : 0;

  let raw: string;
  if (params.entityType && params.entityId) {
    const prefix =
      params.entityType === 'study_goal'
        ? 'goal'
        : params.entityType === 'study_session'
          ? 'session'
          : params.entityType;
    raw = `${prefix}:${params.entityId}:at:${isoDatePart}:lead:${safeLead}:${params.channel}`;
  } else {
    raw = `${params.reminderType}:at:${isoDatePart}:${params.channel}`;
  }

  return raw.slice(0, 180);
}

export function validateScheduledReminderDraft(
  draft: ScheduledReminderDraft,
): ReminderValidationResult {
  const errors: ReminderValidationResult['errors'] = {};

  const title = draft.title.trim();
  if (title.length === 0) {
    errors.title = 'Reminder title is required.';
  } else if (title.length > 200) {
    errors.title = 'Title must be 200 characters or fewer.';
  }

  const message = draft.message.trim();
  if (message.length === 0) {
    errors.message = 'Reminder message is required.';
  } else if (message.length > 2000) {
    errors.message = 'Message must be 2,000 characters or fewer.';
  }

  const scheduledIso = fromDateTimeLocalInputValue(draft.scheduled_for_local);
  if (!scheduledIso) {
    errors.scheduled_for_local = 'Choose a valid scheduled date and time.';
  }

  const actionUrl = draft.action_url.trim();
  if (actionUrl.length > 0) {
    if (actionUrl.length > 500) {
      errors.action_url = 'Action URL must be 500 characters or fewer.';
    } else if (!isSafeInternalAppPath(actionUrl)) {
      errors.action_url = 'Action URL must be a valid StudentOS relative path starting with /app.';
    }
  }

  if (draft.entity_type && !draft.entity_id) {
    errors.entity_id = 'Select a record or clear the link.';
  }
  if (!draft.entity_type && draft.entity_id) {
    errors.entity_id = 'Invalid entity link configuration.';
  }

  const dedupeKey = draft.dedupe_key.trim();
  if (dedupeKey.length > 180) {
    errors.dedupe_key = 'Dedupe key must be 180 characters or fewer.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface ReminderStatusMeta {
  value: ReminderDeliveryStatus;
  label: string;
  badgeClass: string;
}

export function getReminderStatusMeta(status: ReminderDeliveryStatus): ReminderStatusMeta {
  switch (status) {
    case 'pending':
      return {
        value: 'pending',
        label: 'Pending',
        badgeClass:
          'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
      };
    case 'processing':
      return {
        value: 'processing',
        label: 'Processing',
        badgeClass:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
      };
    case 'delivered':
      return {
        value: 'delivered',
        label: 'Delivered',
        badgeClass:
          'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
      };
    case 'failed':
      return {
        value: 'failed',
        label: 'Failed',
        badgeClass:
          'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
      };
    case 'cancelled':
      return {
        value: 'cancelled',
        label: 'Cancelled',
        badgeClass:
          'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
      };
  }
}

export function getReminderChannelLabel(channel: ReminderChannel): string {
  return channel === 'email' ? 'Email' : 'In-app';
}

export function isReminderEditable(status: ReminderDeliveryStatus): boolean {
  return status === 'pending';
}

export function isReminderCancellable(status: ReminderDeliveryStatus): boolean {
  return status === 'pending' || status === 'failed';
}

export function isReminderDeletable(status: ReminderDeliveryStatus): boolean {
  return status === 'cancelled' || status === 'failed';
}

export function mapReminderOverviewToEntityFields(
  entityType: NotificationEntityType | null,
  entityId: string | null,
): {
  assignment_id: string | null;
  exam_id: string | null;
  study_goal_id: string | null;
  study_session_id: string | null;
} {
  const safeId = entityId && entityId.trim() ? entityId.trim() : null;
  return {
    assignment_id: entityType === 'assignment' ? safeId : null,
    exam_id: entityType === 'exam' ? safeId : null,
    study_goal_id: entityType === 'study_goal' ? safeId : null,
    study_session_id: entityType === 'study_session' ? safeId : null,
  };
}

export function reminderRowToDraft(row: ScheduledRemindersOverviewRow): ScheduledReminderDraft {
  return {
    reminder_type: row.reminder_type,
    priority: row.priority,
    channel: row.channel,
    title: row.title,
    message: row.message,
    scheduled_for_local: toDateTimeLocalInputValue(row.scheduled_for),
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    action_url: row.action_url ?? '',
    dedupe_key: row.dedupe_key,
  };
}

export function emitNotificationSettingsChanged() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_CHANGED_EVENT));
  }
}

export function emitScheduledRemindersChanged() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SCHEDULED_REMINDERS_CHANGED_EVENT));
  }
}

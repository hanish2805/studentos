import {
  buildReminderDedupeKey,
  detectBrowserTimezone,
  emitNotificationSettingsChanged,
  emitScheduledRemindersChanged,
  fromDateTimeLocalInputValue,
  getDefaultNotificationPreferencesDraft,
  getLeadMinutesForReminderType,
  mapReminderOverviewToEntityFields,
  normalizeTimeForDatabase,
  validateNotificationPreferences,
  validateScheduledReminderDraft,
  type NotificationPreferencesDraft,
  type ReminderStatusFilter,
  type ScheduledReminderDraft,
} from '../components/notifications/notificationSettingsUtils';
import {
  emitNotificationsChanged,
  normalizeNotificationSummary,
  type NormalizedNotificationSummary,
  type NotificationSortOrder,
  type NotificationStatusFilter,
} from '../components/notifications/notificationUtils';
import { getSupabaseClient } from '../lib/supabase';
import type {
  NotificationPreferencesRow,
  NotificationPriority,
  NotificationRow,
  NotificationType,
  NotificationsFeedRow,
  ReminderChannel,
  ReminderDeliveryStatus,
  ScheduledReminderInsert,
  ScheduledReminderRow,
  ScheduledReminderUpdate,
  ScheduledRemindersOverviewRow,
} from '../types/database';

export interface NotificationFeedQuery {
  status?: NotificationStatusFilter;
  type?: 'all' | NotificationType;
  priority?: 'all' | NotificationPriority;
  sortOrder?: NotificationSortOrder;
  page?: number;
  pageSize?: number;
}

export interface NotificationFeedResult {
  items: NotificationsFeedRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const DEFAULT_NOTIFICATIONS_PAGE_SIZE = 20;

const NOTIFICATION_COLUMNS =
  'id, user_id, notification_type, priority, title, message, status, read_at, archived_at, deleted_at, assignment_id, exam_id, study_goal_id, study_session_id, action_url, dedupe_key, metadata, created_at, updated_at';

const ALLOWED_TYPES: ReadonlySet<NotificationType> = new Set([
  'assignment_deadline',
  'exam_reminder',
  'study_goal_deadline',
  'study_session_reminder',
  'announcement',
  'system',
]);

const ALLOWED_PRIORITIES: ReadonlySet<NotificationPriority> = new Set([
  'low',
  'normal',
  'high',
  'urgent',
]);

type PostgrestLikeError = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

async function getAuthenticatedContext() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return { supabase, userId: data.user.id };
}

function logSupabaseError(operation: string, error: PostgrestLikeError) {
  console.error(`[notificationService.${operation}]`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

function formatDatabaseError(error: PostgrestLikeError, fallback: string): string {
  if (error.code === '42501') {
    const parts = [error.message, error.details, error.hint]
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
    return parts.length > 0
      ? `Permission denied (42501): ${parts.join(' — ')}`
      : 'You do not have permission to perform this action.';
  }
  if (error.code === '23503') {
    return 'The referenced record no longer exists or does not belong to your account.';
  }
  if (error.code === '23505') {
    return 'A duplicate notification record already exists.';
  }
  if (error.code === '23514') {
    return error.message?.trim() || 'One or more notification fields are invalid.';
  }
  if (error.code === 'PGRST116') {
    return 'This notification could not be found or you do not have access to it.';
  }
  if (error.code === 'PGRST205') {
    return 'Notifications tables/views were not found. Apply migration 0007_notifications.sql in Supabase first.';
  }
  return error.message?.trim() || fallback;
}

/**
 * Fetches a filtered, sorted, paginated slice from public.notifications_feed.
 * All filtering, sorting, and pagination run directly against PostgreSQL.
 */
export async function fetchNotificationsFeed(
  params: NotificationFeedQuery = {},
): Promise<NotificationFeedResult> {
  const { supabase, userId } = await getAuthenticatedContext();

  const status = params.status ?? 'all';
  const type = params.type ?? 'all';
  const priority = params.priority ?? 'all';
  const sortOrder = params.sortOrder ?? 'newest';
  const pageSize = Math.max(1, Math.min(50, params.pageSize ?? DEFAULT_NOTIFICATIONS_PAGE_SIZE));
  const page = Math.max(1, params.page ?? 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('notifications_feed')
    .select('*', { count: 'exact' })
    .eq('user_id', userId);

  if (status !== 'all') {
    query = query.eq('status', status);
  }
  if (type !== 'all' && ALLOWED_TYPES.has(type)) {
    query = query.eq('notification_type', type);
  }
  if (priority !== 'all' && ALLOWED_PRIORITIES.has(priority)) {
    query = query.eq('priority', priority);
  }

  query = query
    .order('created_at', { ascending: sortOrder === 'oldest' })
    .order('notification_id', { ascending: sortOrder === 'oldest' })
    .range(from, to);

  const { data, count, error } = await query;

  if (error) {
    logSupabaseError('fetchNotificationsFeed', error);
    throw new Error(formatDatabaseError(error, 'Unable to load notifications right now.'));
  }

  const totalCount = Math.max(0, count ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    items: (data ?? []) as NotificationsFeedRow[],
    totalCount,
    page: Math.min(page, totalPages),
    pageSize,
    totalPages,
  };
}

/**
 * Fetches live per-user counts from public.notification_summary.
 * Returns zeroed counters cleanly when a user has no notification rows yet.
 */
export async function fetchNotificationSummary(): Promise<NormalizedNotificationSummary> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('notification_summary')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    logSupabaseError('fetchNotificationSummary', error);
    throw new Error(formatDatabaseError(error, 'Unable to load notification summary.'));
  }

  return normalizeNotificationSummary(data);
}

/**
 * Fetches a compact slice of recent non-archived notifications for the Dashboard
 * summary card and header bell popover.
 */
export async function fetchRecentNotifications(limit = 5): Promise<NotificationsFeedRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();
  const safeLimit = Math.max(1, Math.min(10, limit));

  const { data, error } = await supabase
    .from('notifications_feed')
    .select('*')
    .eq('user_id', userId)
    .in('status', ['unread', 'read'])
    .order('created_at', { ascending: false })
    .limit(safeLimit);

  if (error) {
    logSupabaseError('fetchRecentNotifications', error);
    throw new Error(formatDatabaseError(error, 'Unable to load recent notifications.'));
  }

  return (data ?? []) as NotificationsFeedRow[];
}

async function updateNotificationStatus(
  notificationId: string,
  nextStatus: 'unread' | 'read' | 'archived' | 'deleted',
  operation: string,
  extraGuard?: 'archived_only',
): Promise<NotificationRow> {
  if (!notificationId || !notificationId.trim()) {
    throw new Error('Missing notification ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  // Only updates status; PostgreSQL trigger sync_notification_lifecycle()
  // manages read_at, archived_at, and deleted_at authoritatively.
  let query = supabase
    .from('notifications')
    .update({ status: nextStatus })
    .eq('id', notificationId)
    .eq('user_id', userId);

  if (extraGuard === 'archived_only') {
    query = query.eq('status', 'archived');
  } else {
    query = query.neq('status', 'deleted');
  }

  const { data, error } = await query.select(NOTIFICATION_COLUMNS).single();

  if (error) {
    logSupabaseError(operation, error);
    throw new Error(formatDatabaseError(error, 'Could not update the notification.'));
  }

  emitNotificationsChanged();
  return data;
}

export async function markNotificationAsRead(notificationId: string): Promise<NotificationRow> {
  return updateNotificationStatus(notificationId, 'read', 'markNotificationAsRead');
}

export async function markNotificationAsUnread(notificationId: string): Promise<NotificationRow> {
  return updateNotificationStatus(notificationId, 'unread', 'markNotificationAsUnread');
}

export async function archiveNotification(notificationId: string): Promise<NotificationRow> {
  return updateNotificationStatus(notificationId, 'archived', 'archiveNotification');
}

export async function restoreNotification(
  notificationId: string,
  targetStatus: 'read' | 'unread' = 'read',
): Promise<NotificationRow> {
  return updateNotificationStatus(
    notificationId,
    targetStatus,
    'restoreNotification',
    'archived_only',
  );
}

/**
 * Soft-deletes a notification by setting status = 'deleted'.
 * Permanent hard DELETE is intentionally not performed in Phase 4D.2.
 */
export async function softDeleteNotification(notificationId: string): Promise<NotificationRow> {
  return updateNotificationStatus(notificationId, 'deleted', 'softDeleteNotification');
}

/**
 * Marks all unread notifications belonging to the authenticated user as read.
 * Returns the number of rows updated.
 */
export async function markAllNotificationsAsRead(): Promise<number> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('notifications')
    .update({ status: 'read' })
    .eq('user_id', userId)
    .eq('status', 'unread')
    .select('id');

  if (error) {
    logSupabaseError('markAllNotificationsAsRead', error);
    throw new Error(formatDatabaseError(error, 'Could not mark all notifications as read.'));
  }

  const count = data?.length ?? 0;
  if (count > 0) {
    emitNotificationsChanged();
  }
  return count;
}

// =============================================================================
// Phase 4D.3 — Notification Preferences & Scheduled Reminders
// =============================================================================

export const DEFAULT_REMINDERS_PAGE_SIZE = 15;

const PREFERENCE_COLUMNS =
  'user_id, assignment_reminders_enabled, exam_reminders_enabled, study_goal_reminders_enabled, study_session_reminders_enabled, announcements_enabled, system_notifications_enabled, in_app_enabled, email_digest_enabled, assignment_lead_minutes, exam_lead_minutes, study_goal_lead_minutes, study_session_lead_minutes, quiet_hours_enabled, quiet_hours_start, quiet_hours_end, timezone, auto_mark_read_on_open, show_read_notifications, created_at, updated_at';

const SCHEDULED_REMINDER_COLUMNS =
  'id, user_id, reminder_type, priority, channel, title, message, scheduled_for, delivery_status, delivered_at, cancelled_at, notification_id, assignment_id, exam_id, study_goal_id, study_session_id, action_url, attempt_count, max_attempts, last_attempt_at, next_retry_at, last_error, dedupe_key, created_at, updated_at';

const ALLOWED_CHANNELS: ReadonlySet<ReminderChannel> = new Set(['in_app', 'email']);

export interface ScheduledRemindersQuery {
  status?: ReminderStatusFilter;
  type?: 'all' | NotificationType;
  channel?: 'all' | ReminderChannel;
  sortOrder?: 'soonest' | 'latest';
  page?: number;
  pageSize?: number;
}

export interface ScheduledRemindersResult {
  items: ScheduledRemindersOverviewRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ScheduledReminderCounts {
  total: number;
  pending: number;
  dueNow: number;
  processing: number;
  delivered: number;
  failed: number;
  cancelled: number;
}

function formatPreferenceOrReminderError(error: PostgrestLikeError, fallback: string): string {
  if (error.code === '23505') {
    return 'An active or delivered reminder already exists with this duplicate-prevention key. Change the schedule time, channel, or dedupe key, or cancel the existing reminder first.';
  }
  return formatDatabaseError(error, fallback);
}

/**
 * Fetches the authenticated user's row from public.notification_preferences.
 * Returns null if the user has not saved custom preferences yet.
 */
export async function fetchNotificationPreferences(): Promise<NotificationPreferencesRow | null> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('notification_preferences')
    .select(PREFERENCE_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    logSupabaseError('fetchNotificationPreferences', error);
    throw new Error(
      formatPreferenceOrReminderError(error, 'Unable to load notification preferences.'),
    );
  }

  return data;
}

/**
 * Validates and persists the authenticated user's notification preferences.
 * Never writes trigger-managed columns (created_at, updated_at).
 */
export async function saveNotificationPreferences(
  draft: NotificationPreferencesDraft,
): Promise<NotificationPreferencesRow> {
  const validation = validateNotificationPreferences(draft);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors).find(Boolean);
    throw new Error(firstError || 'One or more preference fields are invalid.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const quietStart = draft.quiet_hours_enabled
    ? normalizeTimeForDatabase(draft.quiet_hours_start)
    : null;
  const quietEnd = draft.quiet_hours_enabled
    ? normalizeTimeForDatabase(draft.quiet_hours_end)
    : null;

  const payload = {
    user_id: userId,
    assignment_reminders_enabled: Boolean(draft.assignment_reminders_enabled),
    exam_reminders_enabled: Boolean(draft.exam_reminders_enabled),
    study_goal_reminders_enabled: Boolean(draft.study_goal_reminders_enabled),
    study_session_reminders_enabled: Boolean(draft.study_session_reminders_enabled),
    announcements_enabled: Boolean(draft.announcements_enabled),
    system_notifications_enabled: Boolean(draft.system_notifications_enabled),
    in_app_enabled: Boolean(draft.in_app_enabled),
    email_digest_enabled: Boolean(draft.email_digest_enabled),
    assignment_lead_minutes: Math.round(draft.assignment_lead_minutes),
    exam_lead_minutes: Math.round(draft.exam_lead_minutes),
    study_goal_lead_minutes: Math.round(draft.study_goal_lead_minutes),
    study_session_lead_minutes: Math.round(draft.study_session_lead_minutes),
    quiet_hours_enabled: Boolean(draft.quiet_hours_enabled),
    quiet_hours_start: quietStart,
    quiet_hours_end: quietEnd,
    timezone: draft.timezone.trim(),
    auto_mark_read_on_open: Boolean(draft.auto_mark_read_on_open),
    show_read_notifications: Boolean(draft.show_read_notifications),
  };

  const { data, error } = await supabase
    .from('notification_preferences')
    .upsert(payload, { onConflict: 'user_id' })
    .select(PREFERENCE_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('saveNotificationPreferences', error);
    throw new Error(
      formatPreferenceOrReminderError(error, 'Could not save notification preferences.'),
    );
  }

  emitNotificationSettingsChanged();
  return data;
}

/**
 * Resets the authenticated user's notification preferences to schema defaults.
 */
export async function resetNotificationPreferences(): Promise<NotificationPreferencesRow> {
  return saveNotificationPreferences(
    getDefaultNotificationPreferencesDraft(detectBrowserTimezone()),
  );
}

/**
 * Queries public.scheduled_reminders_overview with database-backed filters,
 * sorting, and server-side pagination scoped to the authenticated user.
 */
export async function fetchScheduledRemindersOverview(
  params: ScheduledRemindersQuery = {},
): Promise<ScheduledRemindersResult> {
  const { supabase, userId } = await getAuthenticatedContext();

  const status = params.status ?? 'all';
  const type = params.type ?? 'all';
  const channel = params.channel ?? 'all';
  const sortOrder = params.sortOrder ?? 'soonest';
  const pageSize = Math.max(1, Math.min(50, params.pageSize ?? DEFAULT_REMINDERS_PAGE_SIZE));
  const page = Math.max(1, params.page ?? 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('scheduled_reminders_overview')
    .select('*', { count: 'exact' })
    .eq('user_id', userId);

  if (status !== 'all') {
    query = query.eq('delivery_status', status);
  }
  if (type !== 'all' && ALLOWED_TYPES.has(type)) {
    query = query.eq('reminder_type', type);
  }
  if (channel !== 'all' && ALLOWED_CHANNELS.has(channel)) {
    query = query.eq('channel', channel);
  }

  query = query
    .order('scheduled_for', { ascending: sortOrder === 'soonest' })
    .order('reminder_id', { ascending: sortOrder === 'soonest' })
    .range(from, to);

  const { data, count, error } = await query;

  if (error) {
    logSupabaseError('fetchScheduledRemindersOverview', error);
    throw new Error(
      formatPreferenceOrReminderError(error, 'Unable to load scheduled reminders.'),
    );
  }

  const totalCount = Math.max(0, count ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    items: (data ?? []) as ScheduledRemindersOverviewRow[],
    totalCount,
    page: Math.min(page, totalPages),
    pageSize,
    totalPages,
  };
}

/**
 * Fetches exact status counts using lightweight head count queries so the
 * reminder summary cards never fetch full reminder history client-side.
 */
export async function fetchScheduledReminderCounts(): Promise<ScheduledReminderCounts> {
  const { supabase, userId } = await getAuthenticatedContext();

  const countByStatus = async (status?: ReminderDeliveryStatus, onlyDue = false) => {
    let query = supabase
      .from('scheduled_reminders_overview')
      .select('reminder_id', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (status) {
      query = query.eq('delivery_status', status);
    }
    if (onlyDue) {
      query = query.eq('is_due', true);
    }

    const { count, error } = await query;
    if (error) {
      logSupabaseError('fetchScheduledReminderCounts', error);
      throw new Error(
        formatPreferenceOrReminderError(error, 'Unable to load reminder counts.'),
      );
    }
    return Math.max(0, count ?? 0);
  };

  const [pending, dueNow, processing, delivered, failed, cancelled] = await Promise.all([
    countByStatus('pending'),
    countByStatus(undefined, true),
    countByStatus('processing'),
    countByStatus('delivered'),
    countByStatus('failed'),
    countByStatus('cancelled'),
  ]);

  return {
    total: pending + processing + delivered + failed + cancelled,
    pending,
    dueNow,
    processing,
    delivered,
    failed,
    cancelled,
  };
}

/**
 * Schedules a new reminder in public.scheduled_reminders.
 * Leaves trigger-managed and worker-owned columns untouched.
 */
export async function createScheduledReminder(
  draft: ScheduledReminderDraft,
  preferences?: NotificationPreferencesDraft,
): Promise<ScheduledReminderRow> {
  const validation = validateScheduledReminderDraft(draft);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors).find(Boolean);
    throw new Error(firstError || 'One or more reminder fields are invalid.');
  }

  const scheduledForIso = fromDateTimeLocalInputValue(draft.scheduled_for_local);
  if (!scheduledForIso) {
    throw new Error('Choose a valid scheduled date and time.');
  }

  const { supabase, userId } = await getAuthenticatedContext();
  const entityFields = mapReminderOverviewToEntityFields(draft.entity_type, draft.entity_id);
  const trimmedDedupeKey = draft.dedupe_key.trim();
  const dedupeKey =
    trimmedDedupeKey.length > 0
      ? trimmedDedupeKey
      : buildReminderDedupeKey({
          reminderType: draft.reminder_type,
          channel: draft.channel,
          scheduledForIso,
          entityType: draft.entity_type,
          entityId: draft.entity_id,
          leadMinutes: preferences
            ? getLeadMinutesForReminderType(draft.reminder_type, preferences)
            : undefined,
        });

  const payload: ScheduledReminderInsert = {
    user_id: userId,
    reminder_type: draft.reminder_type,
    priority: draft.priority,
    channel: draft.channel,
    title: draft.title.trim(),
    message: draft.message.trim(),
    scheduled_for: scheduledForIso,
    delivery_status: 'pending',
    action_url: draft.action_url.trim() || null,
    dedupe_key: dedupeKey,
    ...entityFields,
  };

  const { data, error } = await supabase
    .from('scheduled_reminders')
    .insert(payload)
    .select(SCHEDULED_REMINDER_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('createScheduledReminder', error);
    throw new Error(
      formatPreferenceOrReminderError(error, 'Could not schedule the reminder.'),
    );
  }

  emitScheduledRemindersChanged();
  return data;
}

/**
 * Updates/reschedules a pending reminder owned by the authenticated user.
 * Never writes trigger-managed or worker delivery columns.
 */
export async function updateScheduledReminder(
  reminderId: string,
  draft: ScheduledReminderDraft,
  preferences?: NotificationPreferencesDraft,
): Promise<ScheduledReminderRow> {
  if (!reminderId || !reminderId.trim()) {
    throw new Error('Missing reminder ID.');
  }

  const validation = validateScheduledReminderDraft(draft);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors).find(Boolean);
    throw new Error(firstError || 'One or more reminder fields are invalid.');
  }

  const scheduledForIso = fromDateTimeLocalInputValue(draft.scheduled_for_local);
  if (!scheduledForIso) {
    throw new Error('Choose a valid scheduled date and time.');
  }

  const { supabase, userId } = await getAuthenticatedContext();
  const entityFields = mapReminderOverviewToEntityFields(draft.entity_type, draft.entity_id);
  const trimmedDedupeKey = draft.dedupe_key.trim();
  const dedupeKey =
    trimmedDedupeKey.length > 0
      ? trimmedDedupeKey
      : buildReminderDedupeKey({
          reminderType: draft.reminder_type,
          channel: draft.channel,
          scheduledForIso,
          entityType: draft.entity_type,
          entityId: draft.entity_id,
          leadMinutes: preferences
            ? getLeadMinutesForReminderType(draft.reminder_type, preferences)
            : undefined,
        });

  const payload: ScheduledReminderUpdate = {
    reminder_type: draft.reminder_type,
    priority: draft.priority,
    channel: draft.channel,
    title: draft.title.trim(),
    message: draft.message.trim(),
    scheduled_for: scheduledForIso,
    action_url: draft.action_url.trim() || null,
    dedupe_key: dedupeKey,
    ...entityFields,
  };

  const { data, error } = await supabase
    .from('scheduled_reminders')
    .update(payload)
    .eq('id', reminderId)
    .eq('user_id', userId)
    .eq('delivery_status', 'pending')
    .select(SCHEDULED_REMINDER_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateScheduledReminder', error);
    throw new Error(
      formatPreferenceOrReminderError(
        error,
        'Could not update the reminder. Only pending reminders can be edited.',
      ),
    );
  }

  emitScheduledRemindersChanged();
  return data;
}

/**
 * Cancels a pending or failed reminder owned by the authenticated user.
 * PostgreSQL trigger sync_scheduled_reminder_status() manages cancelled_at and next_retry_at.
 */
export async function cancelScheduledReminder(reminderId: string): Promise<ScheduledReminderRow> {
  if (!reminderId || !reminderId.trim()) {
    throw new Error('Missing reminder ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('scheduled_reminders')
    .update({ delivery_status: 'cancelled' })
    .eq('id', reminderId)
    .eq('user_id', userId)
    .in('delivery_status', ['pending', 'failed'])
    .select(SCHEDULED_REMINDER_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('cancelScheduledReminder', error);
    throw new Error(
      formatPreferenceOrReminderError(error, 'Could not cancel the scheduled reminder.'),
    );
  }

  emitScheduledRemindersChanged();
  return data;
}

/**
 * Deletes a cancelled or failed reminder owned by the authenticated user.
 */
export async function deleteScheduledReminder(reminderId: string): Promise<void> {
  if (!reminderId || !reminderId.trim()) {
    throw new Error('Missing reminder ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('scheduled_reminders')
    .delete()
    .eq('id', reminderId)
    .eq('user_id', userId)
    .in('delivery_status', ['cancelled', 'failed'])
    .select('id');

  if (error) {
    logSupabaseError('deleteScheduledReminder', error);
    throw new Error(
      formatPreferenceOrReminderError(error, 'Could not delete the scheduled reminder.'),
    );
  }

  if (!data || data.length === 0) {
    throw new Error('Only cancelled or failed reminders can be deleted.');
  }

  emitScheduledRemindersChanged();
}


import type {
  NotificationEntityType,
  NotificationPriority,
  NotificationSummaryRow,
  NotificationType,
  NotificationsFeedRow,
} from '../../types/database';

export type NotificationStatusFilter = 'all' | 'unread' | 'read' | 'archived';
export type NotificationSortOrder = 'newest' | 'oldest';

export const NOTIFICATIONS_CHANGED_EVENT = 'studentos:notifications-changed';

export interface NotificationTypeMeta {
  value: NotificationType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  iconBgClass: string;
}

export interface NotificationPriorityMeta {
  value: NotificationPriority;
  label: string;
  badgeClass: string;
}

export const NOTIFICATION_TYPE_OPTIONS: NotificationTypeMeta[] = [
  {
    value: 'assignment_deadline',
    label: 'Assignment Deadline',
    shortLabel: 'Assignment',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    iconBgClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
  },
  {
    value: 'exam_reminder',
    label: 'Exam Reminder',
    shortLabel: 'Exam',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
    iconBgClass:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
  },
  {
    value: 'study_goal_deadline',
    label: 'Study Goal Deadline',
    shortLabel: 'Study Goal',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    iconBgClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
  },
  {
    value: 'study_session_reminder',
    label: 'Study Session Reminder',
    shortLabel: 'Session',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300',
    iconBgClass:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300',
  },
  {
    value: 'announcement',
    label: 'Announcement',
    shortLabel: 'Announcement',
    badgeClass:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-300',
    iconBgClass:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-300',
  },
  {
    value: 'system',
    label: 'System',
    shortLabel: 'System',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    iconBgClass:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
];

export const NOTIFICATION_PRIORITY_OPTIONS: NotificationPriorityMeta[] = [
  {
    value: 'urgent',
    label: 'Urgent',
    badgeClass:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
  },
  {
    value: 'high',
    label: 'High',
    badgeClass:
      'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-300',
  },
  {
    value: 'normal',
    label: 'Normal',
    badgeClass:
      'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300',
  },
  {
    value: 'low',
    label: 'Low',
    badgeClass:
      'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400',
  },
];

export const NOTIFICATION_STATUS_TABS: Array<{ value: NotificationStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'read', label: 'Read' },
  { value: 'archived', label: 'Archived' },
];

export const NOTIFICATION_SORT_OPTIONS: Array<{ value: NotificationSortOrder; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

const KNOWN_APP_ROUTE_PREFIXES = [
  '/app',
  '/app/modules/study-planner',
  '/app/modules/assignments',
  '/app/modules/exams',
  '/app/modules/study-sessions',
  '/app/modules/study-analytics',
  '/app/modules/study-goals',
  '/app/modules/notifications',
  '/app/modules/notification-settings',
  '/app/assistant',
  '/app/profile',
  '/app/settings',
];

export function getNotificationTypeMeta(type: NotificationType): NotificationTypeMeta {
  return (
    NOTIFICATION_TYPE_OPTIONS.find((item) => item.value === type) ??
    NOTIFICATION_TYPE_OPTIONS[NOTIFICATION_TYPE_OPTIONS.length - 1]
  );
}

export function getNotificationPriorityMeta(
  priority: NotificationPriority,
): NotificationPriorityMeta {
  return (
    NOTIFICATION_PRIORITY_OPTIONS.find((item) => item.value === priority) ??
    NOTIFICATION_PRIORITY_OPTIONS[2]
  );
}

export function isHighPriorityNotification(priority: NotificationPriority): boolean {
  return priority === 'high' || priority === 'urgent';
}

export interface NormalizedNotificationSummary {
  totalActive: number;
  unreadCount: number;
  readCount: number;
  archivedCount: number;
  deletedCount: number;
  urgentUnreadCount: number;
  highUnreadCount: number;
  latestUnreadAt: string | null;
}

export function normalizeNotificationSummary(
  row: NotificationSummaryRow | null | undefined,
): NormalizedNotificationSummary {
  if (!row) {
    return {
      totalActive: 0,
      unreadCount: 0,
      readCount: 0,
      archivedCount: 0,
      deletedCount: 0,
      urgentUnreadCount: 0,
      highUnreadCount: 0,
      latestUnreadAt: null,
    };
  }

  const unreadCount = Math.max(0, Number(row.unread_count) || 0);
  const readCount = Math.max(0, Number(row.read_count) || 0);
  const archivedCount = Math.max(0, Number(row.archived_count) || 0);
  const deletedCount = Math.max(0, Number(row.deleted_count) || 0);

  return {
    totalActive: unreadCount + readCount + archivedCount,
    unreadCount,
    readCount,
    archivedCount,
    deletedCount,
    urgentUnreadCount: Math.max(0, Number(row.urgent_unread_count) || 0),
    highUnreadCount: Math.max(0, Number(row.high_unread_count) || 0),
    latestUnreadAt: row.latest_unread_at ?? null,
  };
}

export function getNotificationEntityLabel(type: NotificationEntityType | null): string | null {
  switch (type) {
    case 'assignment':
      return 'Assignment';
    case 'exam':
      return 'Exam';
    case 'study_goal':
      return 'Study Goal';
    case 'study_session':
      return 'Study Session';
    default:
      return null;
  }
}

export interface NotificationDestination {
  to: string;
  label: string;
  state?: Record<string, unknown>;
}

/**
 * Validates relative action_url strictly so protocol-relative, external, or
 * javascript: URLs can never be rendered as navigation targets.
 */
export function isSafeInternalAppPath(path: string | null | undefined): path is string {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return false;
  }
  const basePath = trimmed.split(/[?#]/, 1)[0];
  return KNOWN_APP_ROUTE_PREFIXES.some(
    (prefix) => basePath === prefix || (prefix !== '/app' && basePath.startsWith(`${prefix}/`)),
  );
}

/**
 * Resolves a safe StudentOS route destination from a notification's action_url
 * or typed entity reference. Returns null when no valid destination exists.
 */
export function resolveNotificationDestination(
  notification: Pick<
    NotificationsFeedRow,
    'action_url' | 'entity_type' | 'entity_id' | 'assignment_id' | 'exam_id' | 'study_goal_id' | 'study_session_id'
  >,
): NotificationDestination | null {
  if (isSafeInternalAppPath(notification.action_url)) {
    return {
      to: notification.action_url.trim(),
      label: getActionLabelFromPath(notification.action_url),
    };
  }

  const entityType = notification.entity_type;
  const entityId = notification.entity_id;

  if (entityType === 'assignment' && (entityId || notification.assignment_id)) {
    return {
      to: '/app/modules/assignments',
      label: 'Open Assignments',
    };
  }

  if (entityType === 'exam' && (entityId || notification.exam_id)) {
    return {
      to: '/app/modules/exams',
      label: 'Open Exams',
    };
  }

  if (entityType === 'study_goal' && (entityId || notification.study_goal_id)) {
    return {
      to: '/app/modules/study-goals',
      label: 'View Study Goal',
      state: { viewGoalId: entityId ?? notification.study_goal_id },
    };
  }

  if (entityType === 'study_session' && (entityId || notification.study_session_id)) {
    return {
      to: '/app/modules/study-sessions',
      label: 'Open Study Sessions',
      state: { tab: 'history' },
    };
  }

  return null;
}

function getActionLabelFromPath(path: string): string {
  const basePath = path.trim().split(/[?#]/, 1)[0];
  if (basePath.startsWith('/app/modules/exams')) return 'Open Exams';
  if (basePath.startsWith('/app/modules/assignments')) return 'Open Assignments';
  if (basePath.startsWith('/app/modules/study-goals')) return 'Open Study Goals';
  if (basePath.startsWith('/app/modules/study-sessions')) return 'Open Study Sessions';
  if (basePath.startsWith('/app/modules/study-analytics')) return 'Open Study Analytics';
  if (basePath.startsWith('/app/modules/study-planner')) return 'Open Academics';
  if (basePath.startsWith('/app/modules/notification-settings')) {
    return 'Open Notification Settings';
  }
  if (basePath.startsWith('/app/modules/notifications')) return 'Open Notifications';
  if (basePath.startsWith('/app/assistant')) return 'Open AI Assistant';
  if (basePath.startsWith('/app/profile')) return 'Open Profile';
  if (basePath.startsWith('/app/settings')) return 'Open Settings';
  return 'Open Dashboard';
}

export function formatNotificationRelativeTime(
  isoString: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.round((now.getTime() - date.getTime()) / 1000);
  if (diffSeconds < 0) return formatNotificationDateTime(isoString);
  if (diffSeconds < 60) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

export function formatNotificationDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatUnreadBadgeCount(count: number): string {
  if (count <= 0) return '';
  if (count > 99) return '99+';
  return String(count);
}

/**
 * Determines the restore status for an archived notification so previously
 * unread notifications return to 'unread' and previously read ones to 'read'.
 */
export function getRestoreTargetStatus(
  notification: Pick<NotificationsFeedRow, 'read_at'>,
): 'read' | 'unread' {
  return notification.read_at ? 'read' : 'unread';
}

export function emitNotificationsChanged() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT));
  }
}

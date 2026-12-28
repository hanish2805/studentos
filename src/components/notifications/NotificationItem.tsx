import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  BookOpenCheck,
  Check,
  ClipboardList,
  Info,
  Loader2,
  MailOpen,
  Megaphone,
  Target,
  Timer,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { NotificationType, NotificationsFeedRow } from '../../types/database';
import {
  formatNotificationDateTime,
  formatNotificationRelativeTime,
  getNotificationEntityLabel,
  getNotificationPriorityMeta,
  getNotificationTypeMeta,
  isHighPriorityNotification,
  resolveNotificationDestination,
} from './notificationUtils';

interface NotificationItemProps {
  notification: NotificationsFeedRow;
  busy?: boolean;
  onMarkRead: (notification: NotificationsFeedRow) => void;
  onMarkUnread: (notification: NotificationsFeedRow) => void;
  onArchive: (notification: NotificationsFeedRow) => void;
  onRestore: (notification: NotificationsFeedRow) => void;
  onSoftDelete: (notification: NotificationsFeedRow) => void;
}

export function NotificationTypeIcon({
  type,
  className = 'h-4 w-4 shrink-0',
}: {
  type: NotificationType;
  className?: string;
}) {
  switch (type) {
    case 'assignment_deadline':
      return <ClipboardList className={className} aria-hidden="true" />;
    case 'exam_reminder':
      return <BookOpenCheck className={className} aria-hidden="true" />;
    case 'study_goal_deadline':
      return <Target className={className} aria-hidden="true" />;
    case 'study_session_reminder':
      return <Timer className={className} aria-hidden="true" />;
    case 'announcement':
      return <Megaphone className={className} aria-hidden="true" />;
    case 'system':
    default:
      return <Info className={className} aria-hidden="true" />;
  }
}

export function NotificationItem({
  notification,
  busy = false,
  onMarkRead,
  onMarkUnread,
  onArchive,
  onRestore,
  onSoftDelete,
}: NotificationItemProps) {
  const typeMeta = getNotificationTypeMeta(notification.notification_type);
  const priorityMeta = getNotificationPriorityMeta(notification.priority);
  const isUnread = notification.status === 'unread';
  const isArchived = notification.status === 'archived';
  const isHighPriority = isHighPriorityNotification(notification.priority);
  const entityLabel = getNotificationEntityLabel(notification.entity_type);
  const destination = resolveNotificationDestination(notification);
  const relativeTime = formatNotificationRelativeTime(notification.created_at);
  const fullTimestamp = formatNotificationDateTime(notification.created_at);

  const containerClass = isArchived
    ? 'border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/50'
    : isUnread && notification.priority === 'urgent'
      ? 'border-red-300 bg-red-50/40 dark:border-red-900/70 dark:bg-red-950/20'
      : isUnread && notification.priority === 'high'
        ? 'border-orange-300 bg-orange-50/35 dark:border-orange-900/70 dark:bg-orange-950/15'
        : isUnread
          ? 'border-blue-200 bg-blue-50/30 dark:border-blue-900/60 dark:bg-blue-950/15'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

  return (
    <article
      data-status={notification.status}
      data-priority={notification.priority}
      className={`rounded-xl border p-4 transition-colors sm:p-5 ${containerClass}`}
    >
      <div className="flex items-start gap-3.5">
        {/* Category icon */}
        <span
          className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${typeMeta.iconBgClass}`}
        >
          <NotificationTypeIcon type={notification.notification_type} />
        </span>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {isUnread && (
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
                  aria-label="Unread"
                  title="Unread"
                />
              )}
              <h3
                className={`text-sm leading-snug sm:text-[15px] ${
                  isUnread
                    ? 'font-semibold text-slate-950 dark:text-white'
                    : isArchived
                      ? 'font-medium text-slate-700 dark:text-slate-300'
                      : 'font-medium text-slate-900 dark:text-slate-100'
                }`}
              >
                {notification.title}
              </h3>
            </div>

            <time
              dateTime={notification.created_at}
              title={fullTimestamp}
              className="shrink-0 text-xs text-slate-500 tabular-nums dark:text-slate-400"
            >
              {relativeTime || fullTimestamp}
            </time>
          </div>

          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {notification.message}
          </p>

          {/* Badges & entity metadata */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
            >
              {typeMeta.label}
            </span>

            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityMeta.badgeClass}`}
            >
              {isHighPriority && <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
              {priorityMeta.label}
            </span>

            {isUnread && (
              <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                Unread
              </span>
            )}

            {isArchived && (
              <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                Archived
              </span>
            )}

            {entityLabel && (
              <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {entityLabel}
                {notification.entity_title ? `: ${notification.entity_title}` : ''}
              </span>
            )}

            {fullTimestamp && (
              <span className="text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                · {fullTimestamp}
              </span>
            )}
          </div>

          {/* Actions row */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
            <div>
              {destination ? (
                <Link
                  to={destination.to}
                  state={destination.state}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70"
                >
                  <span>{destination.label}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  No linked item
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {busy && (
                <Loader2
                  className="mr-1 h-3.5 w-3.5 animate-spin text-slate-400"
                  aria-label="Updating notification"
                />
              )}

              {!isArchived && isUnread && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onMarkRead(notification)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark read</span>
                </button>
              )}

              {!isArchived && !isUnread && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onMarkUnread(notification)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <MailOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark unread</span>
                </button>
              )}

              {!isArchived ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onArchive(notification)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-amber-900/60 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Archive</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRestore(notification)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70"
                >
                  <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Restore</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => onSoftDelete(notification)}
                aria-label={`Remove notification ${notification.title}`}
                title="Remove notification"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

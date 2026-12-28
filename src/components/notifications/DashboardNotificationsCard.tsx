import { AlertTriangle, ArrowRight, Bell, Check, Loader2, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { NotificationsFeedRow } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import { NotificationTypeIcon } from './NotificationItem';
import {
  formatNotificationRelativeTime,
  getNotificationPriorityMeta,
  getNotificationTypeMeta,
  isHighPriorityNotification,
  resolveNotificationDestination,
  type NormalizedNotificationSummary,
} from './notificationUtils';

interface DashboardNotificationsCardProps {
  summary: NormalizedNotificationSummary;
  notifications: NotificationsFeedRow[];
  loading: boolean;
  error: string | null;
  busyId?: string | null;
  onMarkRead?: (notification: NotificationsFeedRow) => void;
}

export function DashboardNotificationsCard({
  summary,
  notifications,
  loading,
  error,
  busyId = null,
  onMarkRead,
}: DashboardNotificationsCardProps) {
  return (
    <section
      aria-labelledby="dashboard-notifications-heading"
      className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
            <Bell className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3
                id="dashboard-notifications-heading"
                className="text-base font-semibold text-slate-950 dark:text-white"
              >
                Notifications
              </h3>
              {!loading && !error && (
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    summary.unreadCount > 0
                      ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {summary.unreadCount} unread
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Latest updates, reminders, and system alerts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/app/modules/notification-settings"
            className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100"
            title="Notification Settings"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Settings</span>
          </Link>
          <Link
            to="/app/modules/notifications"
            className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
          >
            Notification Center
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 space-y-2.5">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
            />
          ))}
        </div>
      ) : error ? (
        <div className="mt-4">
          <AlertBanner variant="error">{error}</AlertBanner>
        </div>
      ) : notifications.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No notifications right now
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            You&rsquo;re all caught up. Recent notifications will appear here.
          </p>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
          {notifications.map((item) => {
            const typeMeta = getNotificationTypeMeta(item.notification_type);
            const priorityMeta = getNotificationPriorityMeta(item.priority);
            const isUnread = item.status === 'unread';
            const isHigh = isHighPriorityNotification(item.priority);
            const destination = resolveNotificationDestination(item);
            const isBusy = busyId === item.notification_id;

            return (
              <li
                key={item.notification_id}
                className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-0"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span
                    className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${typeMeta.iconBgClass}`}
                  >
                    <NotificationTypeIcon type={item.notification_type} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isUnread && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
                          aria-label="Unread"
                        />
                      )}
                      {destination ? (
                        <Link
                          to={destination.to}
                          state={destination.state}
                          className={`truncate text-sm hover:text-blue-700 dark:hover:text-blue-400 ${
                            isUnread
                              ? 'font-semibold text-slate-950 dark:text-white'
                              : 'font-medium text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.title}
                        </Link>
                      ) : (
                        <p
                          className={`truncate text-sm ${
                            isUnread
                              ? 'font-semibold text-slate-950 dark:text-white'
                              : 'font-medium text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.title}
                        </p>
                      )}
                      {isHigh && (
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${priorityMeta.badgeClass}`}
                        >
                          <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                          {priorityMeta.label}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                      {item.message}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                      {typeMeta.shortLabel} · {formatNotificationRelativeTime(item.created_at)}
                    </p>
                  </div>
                </div>

                {isUnread && onMarkRead && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onMarkRead(item)}
                    aria-label={`Mark "${item.title}" as read`}
                    title="Mark read"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">Read</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

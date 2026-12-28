import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Bell, Check, CheckCheck, Loader2, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  fetchNotificationSummary,
  fetchRecentNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../../services/notificationService';
import type { NotificationsFeedRow } from '../../types/database';
import { NotificationTypeIcon } from './NotificationItem';
import {
  NOTIFICATIONS_CHANGED_EVENT,
  formatNotificationRelativeTime,
  formatUnreadBadgeCount,
  getNotificationTypeMeta,
  resolveNotificationDestination,
} from './notificationUtils';

interface NotificationBellMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

export function NotificationBellMenu({ open, onToggle, onClose }: NotificationBellMenuProps) {
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationsFeedRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const summary = await fetchNotificationSummary();
      setUnreadCount(summary.unreadCount);
    } catch {
      // Keep badge silent if migration isn't accessible yet; full errors appear in panel/page
    }
  }, [user]);

  const loadPanel = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    setError(null);
    try {
      const [summary, recent] = await Promise.all([
        fetchNotificationSummary(),
        fetchRecentNotifications(5),
      ]);
      setUnreadCount(summary.unreadCount);
      setItems(recent);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoadingList(false);
    }
  }, [user]);

  useEffect(() => {
    void loadUnreadCount();
  }, [loadUnreadCount]);

  useEffect(() => {
    if (open) {
      void loadPanel();
    }
  }, [open, loadPanel]);

  useEffect(() => {
    const handleChanged = () => {
      if (open) {
        void loadPanel();
      } else {
        void loadUnreadCount();
      }
    };

    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged);
  }, [open, loadPanel, loadUnreadCount]);

  const handleMarkRead = async (notification: NotificationsFeedRow) => {
    if (busyId || markingAll) return;
    setBusyId(notification.notification_id);
    setError(null);
    try {
      await markNotificationAsRead(notification.notification_id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not mark notification as read.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setError(null);
    try {
      await markAllNotificationsAsRead();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not mark all notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const badgeLabel = formatUnreadBadgeCount(unreadCount);

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {badgeLabel && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 py-0.5 font-mono text-[10px] font-semibold leading-none text-white ring-2 ring-white dark:ring-slate-950"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Notifications panel"
          className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Notifications
              </p>
              {unreadCount > 0 && (
                <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline disabled:opacity-50 dark:text-blue-400"
              >
                {markingAll ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loadingList ? (
              <div className="space-y-2 p-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
                  />
                ))}
              </div>
            ) : error ? (
              <p className="px-4 py-6 text-center text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No notifications yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Reminders and system updates will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((item) => {
                  const typeMeta = getNotificationTypeMeta(item.notification_type);
                  const dest = resolveNotificationDestination(item);
                  const isUnread = item.status === 'unread';
                  const isBusy = busyId === item.notification_id;

                  return (
                    <li
                      key={item.notification_id}
                      className={`px-4 py-3 transition-colors ${
                        isUnread
                          ? 'bg-blue-50/40 dark:bg-blue-950/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${typeMeta.iconBgClass}`}
                        >
                          <NotificationTypeIcon
                            type={item.notification_type}
                            className="h-3.5 w-3.5"
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            {dest ? (
                              <Link
                                to={dest.to}
                                state={dest.state}
                                onClick={onClose}
                                className={`line-clamp-1 text-xs hover:text-blue-700 dark:hover:text-blue-400 ${
                                  isUnread
                                    ? 'font-semibold text-slate-950 dark:text-white'
                                    : 'font-medium text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {item.title}
                              </Link>
                            ) : (
                              <p
                                className={`line-clamp-1 text-xs ${
                                  isUnread
                                    ? 'font-semibold text-slate-950 dark:text-white'
                                    : 'font-medium text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {item.title}
                              </p>
                            )}
                            <span className="shrink-0 text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                              {formatNotificationRelativeTime(item.created_at)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {item.message}
                          </p>
                          {isUnread && (
                            <button
                              type="button"
                              disabled={isBusy || markingAll}
                              onClick={() => void handleMarkRead(item)}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline disabled:opacity-50 dark:text-blue-400"
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>{isBusy ? 'Marking...' : 'Mark read'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <Link
              to="/app/modules/notification-settings"
              onClick={onClose}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preferences</span>
            </Link>
            <Link
              to="/app/modules/notifications"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>Notification Center</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

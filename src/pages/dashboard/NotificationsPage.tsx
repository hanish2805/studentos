import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDeleteDialog } from '../../components/academic/ConfirmDeleteDialog';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { NotificationItem } from '../../components/notifications/NotificationItem';
import { NotificationSkeleton } from '../../components/notifications/NotificationSkeleton';
import { NotificationSummaryCards } from '../../components/notifications/NotificationSummaryCards';
import {
  NOTIFICATIONS_CHANGED_EVENT,
  NOTIFICATION_PRIORITY_OPTIONS,
  NOTIFICATION_SORT_OPTIONS,
  NOTIFICATION_STATUS_TABS,
  NOTIFICATION_TYPE_OPTIONS,
  getRestoreTargetStatus,
  normalizeNotificationSummary,
  type NormalizedNotificationSummary,
  type NotificationSortOrder,
  type NotificationStatusFilter,
} from '../../components/notifications/notificationUtils';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  DEFAULT_NOTIFICATIONS_PAGE_SIZE,
  archiveNotification,
  fetchNotificationSummary,
  fetchNotificationsFeed,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  markNotificationAsUnread,
  restoreNotification,
  softDeleteNotification,
} from '../../services/notificationService';
import type {
  NotificationPriority,
  NotificationType,
  NotificationsFeedRow,
} from '../../types/database';

const EMPTY_SUMMARY: NormalizedNotificationSummary = normalizeNotificationSummary(null);

export function NotificationsPage() {
  useDocumentTitle('Notification Center');
  const { user } = useAuth();

  const [summary, setSummary] = useState<NormalizedNotificationSummary>(EMPTY_SUMMARY);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [items, setItems] = useState<NotificationsFeedRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [statusFilter, setStatusFilter] = useState<NotificationStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | NotificationPriority>('all');
  const [sortOrder, setSortOrder] = useState<NotificationSortOrder>('newest');
  const [page, setPage] = useState(1);

  const [listLoading, setListLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NotificationsFeedRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      const next = await fetchNotificationSummary();
      setSummary(next);
    } catch {
      // List loader displays the primary error banner
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadFeed = useCallback(
    async (options?: { isRefresh?: boolean; pageOverride?: number }) => {
      if (options?.isRefresh) {
        setRefreshing(true);
      } else {
        setListLoading(true);
      }
      setLoadError(null);

      try {
        const result = await fetchNotificationsFeed({
          status: statusFilter,
          type: typeFilter,
          priority: priorityFilter,
          sortOrder,
          page: options?.pageOverride ?? page,
          pageSize: DEFAULT_NOTIFICATIONS_PAGE_SIZE,
        });

        setItems(result.items);
        setTotalCount(result.totalCount);
        setTotalPages(result.totalPages);
        if (result.page !== (options?.pageOverride ?? page)) {
          setPage(result.page);
        }
      } catch (err: unknown) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load notifications.');
      } finally {
        setListLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, typeFilter, priorityFilter, sortOrder, page],
  );

  const refreshAll = useCallback(
    async (isRefresh = false) => {
      await Promise.all([loadSummary(), loadFeed({ isRefresh })]);
    },
    [loadSummary, loadFeed],
  );

  useEffect(() => {
    if (user) {
      void loadSummary();
    }
  }, [user, loadSummary]);

  useEffect(() => {
    if (user) {
      void loadFeed();
    }
  }, [user, loadFeed]);

  // Keep page synced if user marks items read from the header bell popover
  useEffect(() => {
    const handleExternalChange = () => {
      void refreshAll(true);
    };
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleExternalChange);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleExternalChange);
  }, [refreshAll]);

  const handleStatusTabChange = (nextStatus: NotificationStatusFilter) => {
    setStatusFilter(nextStatus);
    setPage(1);
    setActionError(null);
    setFeedback(null);
  };

  const handleResetFilters = () => {
    setStatusFilter('all');
    setTypeFilter('all');
    setPriorityFilter('all');
    setSortOrder('newest');
    setPage(1);
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    priorityFilter !== 'all' ||
    sortOrder !== 'newest';

  const runItemAction = async (
    notification: NotificationsFeedRow,
    action: () => Promise<unknown>,
    successMessage: string,
  ) => {
    if (busyId || markingAll || deleting) return;
    setBusyId(notification.notification_id);
    setActionError(null);
    setFeedback(null);

    try {
      await action();
      setFeedback(successMessage);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to update notification.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRead = (notification: NotificationsFeedRow) => {
    void runItemAction(
      notification,
      () => markNotificationAsRead(notification.notification_id),
      `Marked "${notification.title}" as read.`,
    );
  };

  const handleMarkUnread = (notification: NotificationsFeedRow) => {
    void runItemAction(
      notification,
      () => markNotificationAsUnread(notification.notification_id),
      `Marked "${notification.title}" as unread.`,
    );
  };

  const handleArchive = (notification: NotificationsFeedRow) => {
    void runItemAction(
      notification,
      () => archiveNotification(notification.notification_id),
      `Archived "${notification.title}".`,
    );
  };

  const handleRestore = (notification: NotificationsFeedRow) => {
    const targetStatus = getRestoreTargetStatus(notification);
    void runItemAction(
      notification,
      () => restoreNotification(notification.notification_id, targetStatus),
      `Restored "${notification.title}" as ${targetStatus}.`,
    );
  };

  const handleConfirmSoftDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError(null);
    setFeedback(null);

    try {
      const title = deleteTarget.title;
      await softDeleteNotification(deleteTarget.notification_id);
      setDeleteTarget(null);
      setFeedback(`Removed "${title}" from your Notification Center.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not remove notification.');
    } finally {
      setDeleting(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || summary.unreadCount === 0) return;
    setMarkingAll(true);
    setActionError(null);
    setFeedback(null);

    try {
      const count = await markAllNotificationsAsRead();
      setFeedback(
        count === 0
          ? 'No unread notifications to mark as read.'
          : count === 1
            ? 'Marked 1 notification as read.'
            : `Marked ${count} notifications as read.`,
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Could not mark all notifications as read.',
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * DEFAULT_NOTIFICATIONS_PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalCount, page * DEFAULT_NOTIFICATIONS_PAGE_SIZE);

  return (
    <DashboardShell title="Notification Center">
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
              Notification Center
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Review deadlines, exam alerts, study updates, and system notices in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={listLoading || refreshing}
              onClick={() => void refreshAll(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <Link
              to="/app/modules/notification-settings"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Preferences</span>
            </Link>

            <button
              type="button"
              disabled={markingAll || summary.unreadCount === 0 || listLoading}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {markingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Mark All Read</span>
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <NotificationSummaryCards summary={summary} loading={summaryLoading} />

        {/* Feedback & Error Banners */}
        {loadError && (
          <AlertBanner variant="error" title="Unable to load notifications">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void refreshAll(false)}
                className="inline-flex h-8 items-center rounded-lg border border-red-300 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                Retry
              </button>
            </div>
          </AlertBanner>
        )}
        {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}
        {feedback && <AlertBanner variant="success">{feedback}</AlertBanner>}

        {/* Filters & Feed */}
        <section
          aria-label="Notifications list and filters"
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Status tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div
              role="tablist"
              aria-label="Filter notifications by status"
              className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80"
            >
              {NOTIFICATION_STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.value;
                const tabCount =
                  tab.value === 'all'
                    ? summary.totalActive
                    : tab.value === 'unread'
                      ? summary.unreadCount
                      : tab.value === 'read'
                        ? summary.readCount
                        : summary.archivedCount;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleStatusTabChange(tab.value)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-70">
                      {tabCount}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset filters
              </button>
            )}
          </div>

          {/* Type / Priority / Sort */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="notif-type-filter"
                className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                Category
              </label>
              <select
                id="notif-type-filter"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as 'all' | NotificationType);
                  setPage(1);
                }}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="all">All categories</option>
                {NOTIFICATION_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="notif-priority-filter"
                className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                Priority
              </label>
              <select
                id="notif-priority-filter"
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value as 'all' | NotificationPriority);
                  setPage(1);
                }}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="all">All priorities</option>
                {NOTIFICATION_PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="notif-sort-order"
                className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                Sort by
              </label>
              <select
                id="notif-sort-order"
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value as NotificationSortOrder);
                  setPage(1);
                }}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {NOTIFICATION_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Notification list */}
          {listLoading ? (
            <NotificationSkeleton count={4} />
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-6 py-14 text-center dark:border-slate-800">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <Bell className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-slate-950 dark:text-white">
                {hasActiveFilters ? 'No matching notifications' : 'No notifications yet'}
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {hasActiveFilters
                  ? 'Try adjusting your status tab, category, or priority filters.'
                  : 'Assignment deadlines, exam alerts, study goal updates, and system notices will appear here.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((notification) => (
                <NotificationItem
                  key={notification.notification_id}
                  notification={notification}
                  busy={busyId === notification.notification_id || markingAll}
                  onMarkRead={handleMarkRead}
                  onMarkUnread={handleMarkUnread}
                  onArchive={handleArchive}
                  onRestore={handleRestore}
                  onSoftDelete={(item) => setDeleteTarget(item)}
                />
              ))}
            </div>
          )}

          {/* Server-side pagination footer */}
          {!listLoading && totalCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span className="tabular-nums">
                Showing {rangeStart}–{rangeEnd} of {totalCount}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || listLoading}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <span className="font-mono tabular-nums">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || listLoading}
                  onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Soft-delete confirmation dialog */}
      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Remove notification?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.title}" from your Notification Center? This marks it as deleted in your account history.`
            : ''
        }
        confirmLabel="Remove"
        loading={deleting}
        onConfirm={() => void handleConfirmSoftDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </DashboardShell>
  );
}

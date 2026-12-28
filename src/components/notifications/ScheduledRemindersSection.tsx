import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchAssignments } from '../../services/assignmentService';
import { fetchExams } from '../../services/examService';
import {
  DEFAULT_REMINDERS_PAGE_SIZE,
  cancelScheduledReminder,
  createScheduledReminder,
  deleteScheduledReminder,
  fetchScheduledReminderCounts,
  fetchScheduledRemindersOverview,
  updateScheduledReminder,
  type ScheduledReminderCounts,
} from '../../services/notificationService';
import { fetchStudyGoalsProgress } from '../../services/studyGoalService';
import { fetchStudySessions } from '../../services/studySessionService';
import type {
  NotificationType,
  ReminderChannel,
  ScheduledRemindersOverviewRow,
} from '../../types/database';
import { ConfirmDeleteDialog } from '../academic/ConfirmDeleteDialog';
import { AlertBanner } from '../common/AlertBanner';
import { NotificationTypeIcon } from './NotificationItem';
import {
  REMINDER_CHANNEL_OPTIONS,
  REMINDER_STATUS_TABS,
  SCHEDULED_REMINDERS_CHANGED_EVENT,
  getReminderChannelLabel,
  getReminderStatusMeta,
  isReminderCancellable,
  isReminderDeletable,
  isReminderEditable,
  type NotificationPreferencesDraft,
  type ReminderStatusFilter,
  type ScheduledReminderDraft,
} from './notificationSettingsUtils';
import {
  NOTIFICATION_TYPE_OPTIONS,
  formatNotificationDateTime,
  getNotificationEntityLabel,
  getNotificationPriorityMeta,
  getNotificationTypeMeta,
  isHighPriorityNotification,
  isSafeInternalAppPath,
} from './notificationUtils';
import {
  ScheduledReminderModal,
  type ReminderEntityOptions,
} from './ScheduledReminderModal';

const EMPTY_COUNTS: ScheduledReminderCounts = {
  total: 0,
  pending: 0,
  dueNow: 0,
  processing: 0,
  delivered: 0,
  failed: 0,
  cancelled: 0,
};

const EMPTY_ENTITY_OPTIONS: ReminderEntityOptions = {
  assignments: [],
  exams: [],
  studyGoals: [],
  studySessions: [],
};

interface ScheduledRemindersSectionProps {
  preferences: NotificationPreferencesDraft;
}

export function ScheduledRemindersSection({ preferences }: ScheduledRemindersSectionProps) {
  const [counts, setCounts] = useState<ScheduledReminderCounts>(EMPTY_COUNTS);
  const [items, setItems] = useState<ScheduledRemindersOverviewRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [statusFilter, setStatusFilter] = useState<ReminderStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | ReminderChannel>('all');
  const [sortOrder, setSortOrder] = useState<'soonest' | 'latest'>('soonest');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<ScheduledRemindersOverviewRow | null>(null);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [entityOptions, setEntityOptions] = useState<ReminderEntityOptions>(EMPTY_ENTITY_OPTIONS);
  const [entityOptionsLoading, setEntityOptionsLoading] = useState(false);
  const [entityOptionsLoaded, setEntityOptionsLoaded] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<ScheduledRemindersOverviewRow | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ScheduledRemindersOverviewRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCounts = useCallback(async () => {
    try {
      const next = await fetchScheduledReminderCounts();
      setCounts(next);
    } catch {
      // Main list loader surfaces the error banner
    }
  }, []);

  const loadReminders = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const result = await fetchScheduledRemindersOverview({
          status: statusFilter,
          type: typeFilter,
          channel: channelFilter,
          sortOrder,
          page,
          pageSize: DEFAULT_REMINDERS_PAGE_SIZE,
        });
        setItems(result.items);
        setTotalCount(result.totalCount);
        setTotalPages(result.totalPages);
        if (result.page !== page) {
          setPage(result.page);
        }
      } catch (err: unknown) {
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load scheduled reminders.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, typeFilter, channelFilter, sortOrder, page],
  );

  const refreshAll = useCallback(
    async (isRefresh = false) => {
      await Promise.all([loadCounts(), loadReminders(isRefresh)]);
    },
    [loadCounts, loadReminders],
  );

  const ensureEntityOptions = useCallback(async () => {
    if (entityOptionsLoaded || entityOptionsLoading) return;
    setEntityOptionsLoading(true);
    try {
      const [assignmentsRes, examsRes, goalsRes, sessionsRes] = await Promise.allSettled([
        fetchAssignments(),
        fetchExams(),
        fetchStudyGoalsProgress(),
        fetchStudySessions(),
      ]);

      setEntityOptions({
        assignments: assignmentsRes.status === 'fulfilled' ? assignmentsRes.value : [],
        exams: examsRes.status === 'fulfilled' ? examsRes.value : [],
        studyGoals: goalsRes.status === 'fulfilled' ? goalsRes.value : [],
        studySessions: sessionsRes.status === 'fulfilled' ? sessionsRes.value : [],
      });
      setEntityOptionsLoaded(true);
    } finally {
      setEntityOptionsLoading(false);
    }
  }, [entityOptionsLoaded, entityOptionsLoading]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    void loadReminders(false);
  }, [loadReminders]);

  useEffect(() => {
    const handleChanged = () => {
      void refreshAll(true);
    };
    window.addEventListener(SCHEDULED_REMINDERS_CHANGED_EVENT, handleChanged);
    return () => window.removeEventListener(SCHEDULED_REMINDERS_CHANGED_EVENT, handleChanged);
  }, [refreshAll]);

  const handleOpenCreate = () => {
    setEditingReminder(null);
    setModalError(null);
    setActionError(null);
    setFeedback(null);
    setModalOpen(true);
    void ensureEntityOptions();
  };

  const handleOpenEdit = (reminder: ScheduledRemindersOverviewRow) => {
    setEditingReminder(reminder);
    setModalError(null);
    setActionError(null);
    setFeedback(null);
    setModalOpen(true);
    void ensureEntityOptions();
  };

  const handleSaveReminder = async (draft: ScheduledReminderDraft) => {
    if (modalSaving) return;
    setModalSaving(true);
    setModalError(null);
    setActionError(null);
    setFeedback(null);

    try {
      if (editingReminder) {
        await updateScheduledReminder(editingReminder.reminder_id, draft, preferences);
        setFeedback(`Updated reminder "${draft.title.trim()}".`);
      } else {
        await createScheduledReminder(draft, preferences);
        setFeedback(`Scheduled reminder "${draft.title.trim()}".`);
      }
      setModalOpen(false);
      setEditingReminder(null);
    } catch (err: unknown) {
      setModalError(
        err instanceof Error ? err.message : 'Unable to save scheduled reminder.',
      );
    } finally {
      setModalSaving(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    setActionError(null);
    setFeedback(null);

    try {
      const title = cancelTarget.title;
      await cancelScheduledReminder(cancelTarget.reminder_id);
      setCancelTarget(null);
      setFeedback(`Cancelled reminder "${title}".`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not cancel reminder.');
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError(null);
    setFeedback(null);

    try {
      const title = deleteTarget.title;
      await deleteScheduledReminder(deleteTarget.reminder_id);
      setDeleteTarget(null);
      setFeedback(`Deleted reminder "${title}".`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not delete reminder.');
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    channelFilter !== 'all' ||
    sortOrder !== 'soonest';

  const handleResetFilters = () => {
    setStatusFilter('all');
    setTypeFilter('all');
    setChannelFilter('all');
    setSortOrder('soonest');
    setPage(1);
  };

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * DEFAULT_REMINDERS_PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalCount, page * DEFAULT_REMINDERS_PAGE_SIZE);

  return (
    <div className="space-y-6">
      <AlertBanner variant="info" title="Queue-only scheduling">
        Reminders created here are stored securely in your private queue. Automated background
        delivery, cron jobs, and email sending will be connected in a subsequent phase.
      </AlertBanner>

      {/* Summary cards */}
      <section aria-label="Scheduled reminder summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Pending', value: counts.pending, tone: 'text-blue-700 dark:text-blue-400' },
          { label: 'Due Now', value: counts.dueNow, tone: 'text-amber-700 dark:text-amber-400' },
          { label: 'Delivered', value: counts.delivered, tone: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Failed', value: counts.failed, tone: 'text-red-700 dark:text-red-400' },
          { label: 'Cancelled', value: counts.cancelled, tone: 'text-slate-600 dark:text-slate-400' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
            <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${card.tone}`}>
              {card.value}
            </p>
          </div>
        ))}
      </section>

      {loadError && (
        <AlertBanner variant="error" title="Unable to load scheduled reminders">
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

      <section
        aria-label="Scheduled reminders list and filters"
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              Scheduled Reminders
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Schedule, reschedule, or cancel upcoming reminders backed by{' '}
              <span className="font-mono text-[11px]">scheduled_reminders_overview</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => void refreshAll(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Schedule Reminder</span>
            </button>
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter reminders by delivery status"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80"
          >
            {REMINDER_STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              const tabCount =
                tab.value === 'all'
                  ? counts.total
                  : tab.value === 'pending'
                    ? counts.pending
                    : tab.value === 'processing'
                      ? counts.processing
                      : tab.value === 'delivered'
                        ? counts.delivered
                        : tab.value === 'failed'
                          ? counts.failed
                          : counts.cancelled;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(tab.value);
                    setPage(1);
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-70">{tabCount}</span>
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

        {/* Filter Controls */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="rem-type-filter"
              className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              Category
            </label>
            <select
              id="rem-type-filter"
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
              htmlFor="rem-channel-filter"
              className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              Channel
            </label>
            <select
              id="rem-channel-filter"
              value={channelFilter}
              onChange={(e) => {
                setChannelFilter(e.target.value as 'all' | ReminderChannel);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="all">All channels</option>
              {REMINDER_CHANNEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rem-sort-order"
              className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              Sort by
            </label>
            <select
              id="rem-sort-order"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as 'soonest' | 'latest');
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="soonest">Soonest first</option>
              <option value="latest">Latest first</option>
            </select>
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-xl border border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/40"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-6 py-14 text-center dark:border-slate-800">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <h4 className="mt-4 text-sm font-semibold text-slate-950 dark:text-white">
              {hasActiveFilters ? 'No matching reminders' : 'No scheduled reminders yet'}
            </h4>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {hasActiveFilters
                ? 'Try clearing your status, category, or channel filters.'
                : 'Schedule a reminder for an upcoming assignment, exam, study goal, or custom note.'}
            </p>
            <button
              type="button"
              onClick={hasActiveFilters ? handleResetFilters : handleOpenCreate}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {hasActiveFilters ? 'Reset filters' : 'Schedule your first reminder'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((reminder) => {
              const typeMeta = getNotificationTypeMeta(reminder.reminder_type);
              const priorityMeta = getNotificationPriorityMeta(reminder.priority);
              const statusMeta = getReminderStatusMeta(reminder.delivery_status);
              const isHigh = isHighPriorityNotification(reminder.priority);
              const entityLabel = getNotificationEntityLabel(reminder.entity_type);
              const safeUrl = isSafeInternalAppPath(reminder.action_url)
                ? reminder.action_url
                : null;
              const editable = isReminderEditable(reminder.delivery_status);
              const cancellable = isReminderCancellable(reminder.delivery_status);
              const deletable = isReminderDeletable(reminder.delivery_status);

              return (
                <article
                  key={reminder.reminder_id}
                  className={`rounded-xl border p-4 transition-colors ${
                    reminder.delivery_status === 'cancelled'
                      ? 'border-slate-200 bg-slate-50/70 opacity-80 dark:border-slate-800 dark:bg-slate-950/40'
                      : reminder.is_due
                        ? 'border-amber-300 bg-amber-50/30 dark:border-amber-900/60 dark:bg-amber-950/15'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${typeMeta.iconBgClass}`}
                      >
                        <NotificationTypeIcon type={reminder.reminder_type} />
                      </span>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          {reminder.is_due && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              Due
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.shortLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {reminder.channel === 'email' && (
                              <Mail className="h-3 w-3" aria-hidden="true" />
                            )}
                            {getReminderChannelLabel(reminder.channel)}
                          </span>
                          {isHigh && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityMeta.badgeClass}`}
                            >
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              {priorityMeta.label}
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
                          {reminder.title}
                        </h4>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {reminder.message}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatNotificationDateTime(reminder.scheduled_for)}
                          </span>

                          {entityLabel && reminder.entity_title && (
                            <span>
                              Linked {entityLabel}:{' '}
                              <span className="font-medium text-slate-700 dark:text-slate-200">
                                {reminder.entity_title}
                              </span>
                            </span>
                          )}

                          <span className="font-mono tabular-nums">
                            Attempts: {reminder.attempt_count}/{reminder.max_attempts}
                          </span>

                          {reminder.delivered_at && (
                            <span className="tabular-nums">
                              Delivered {formatNotificationDateTime(reminder.delivered_at)}
                            </span>
                          )}
                          {reminder.cancelled_at && (
                            <span className="tabular-nums">
                              Cancelled {formatNotificationDateTime(reminder.cancelled_at)}
                            </span>
                          )}

                          {safeUrl && (
                            <Link
                              to={safeUrl}
                              className="inline-flex items-center gap-0.5 font-medium text-blue-700 hover:underline dark:text-blue-400"
                            >
                              Open link
                              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          )}
                        </div>

                        {reminder.last_error && (
                          <p className="rounded-md border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                            Last error: {reminder.last_error}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Row actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-end">
                      {editable && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(reminder)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                      {cancellable && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(reminder)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-50 dark:border-amber-900/60 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-amber-950/30"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      )}
                      {deletable && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(reminder)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!loading && totalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              Showing {rangeStart}–{rangeEnd} of {totalCount}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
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
                disabled={page >= totalPages || loading}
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

      <ScheduledReminderModal
        open={modalOpen}
        editingReminder={editingReminder}
        preferences={preferences}
        entityOptions={entityOptions}
        entityOptionsLoading={entityOptionsLoading}
        saving={modalSaving}
        error={modalError}
        onClose={() => {
          if (!modalSaving) {
            setModalOpen(false);
            setEditingReminder(null);
            setModalError(null);
          }
        }}
        onSubmit={(draft) => void handleSaveReminder(draft)}
      />

      <ConfirmDeleteDialog
        open={Boolean(cancelTarget)}
        title="Cancel scheduled reminder?"
        description={
          cancelTarget
            ? `Cancel "${cancelTarget.title}"? Its status will change to cancelled and its duplicate-prevention key will become available for rescheduling.`
            : ''
        }
        confirmLabel="Cancel Reminder"
        loadingLabel="Cancelling..."
        loading={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => {
          if (!cancelling) setCancelTarget(null);
        }}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete reminder record?"
        description={
          deleteTarget
            ? `Permanently remove "${deleteTarget.title}" from your reminder history? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}

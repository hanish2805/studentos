import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDeleteDialog } from '../../components/academic/ConfirmDeleteDialog';
import { AssignmentCalendarView } from '../../components/assignments/AssignmentCalendarView';
import { AssignmentDetailModal } from '../../components/assignments/AssignmentDetailModal';
import { AssignmentListView } from '../../components/assignments/AssignmentListView';
import { AssignmentModal } from '../../components/assignments/AssignmentModal';
import { AssignmentSkeleton } from '../../components/assignments/AssignmentSkeleton';
import {
  PRIORITY_OPTIONS,
  SORT_OPTIONS,
  computeAssignmentSummary,
  isAssignmentOverdue,
  sortAssignments,
  toLocalDateKey,
  type AssignmentFilterStatus,
  type AssignmentSortKey,
} from '../../components/assignments/assignmentUtils';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { fetchSubjects } from '../../services/academicService';
import {
  createAssignment,
  deleteAssignment,
  fetchAssignments,
  updateAssignment,
  updateAssignmentStatus,
  type AssignmentInput,
} from '../../services/assignmentService';
import type {
  AssignmentPriority,
  AssignmentRow,
  AssignmentStatus,
  SubjectRow,
} from '../../types/database';

type ViewMode = 'list' | 'calendar';

interface LocationState {
  openCreate?: boolean;
  viewAssignmentId?: string;
}

const VIEW_STORAGE_KEY = 'studentos-assignments-view';
const ALL_SUBJECTS = '__all__';
const NO_SUBJECT = '__none__';

function readInitialViewMode(): ViewMode {
  try {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return saved === 'calendar' ? 'calendar' : 'list';
  } catch {
    return 'list';
  }
}

export function AssignmentManagementPage() {
  useDocumentTitle('Assignment Management');
  const location = useLocation();
  const navigate = useNavigate();

  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  // View mode persisted in localStorage
  const [viewMode, setViewMode] = useState<ViewMode>(() => readInitialViewMode());

  // Filters & sorting (preserved when switching List <-> Calendar)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssignmentFilterStatus>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>(ALL_SUBJECTS);
  const [priorityFilter, setPriorityFilter] = useState<AssignmentPriority | 'all'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<AssignmentSortKey>('due_date');
  const [showDateFilters, setShowDateFilters] = useState(false);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<AssignmentRow | null>(null);
  const [defaultDueDateKey, setDefaultDueDateKey] = useState<string | null>(null);
  const [viewingAssignment, setViewingAssignment] = useState<AssignmentRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AssignmentRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const changeViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [loadedAssignments, loadedSubjects] = await Promise.all([
        fetchAssignments(),
        fetchSubjects(),
      ]);
      setAssignments(loadedAssignments);
      setSubjects(loadedSubjects);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load your assignments right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Handle navigation intents from Dashboard quick actions / Upcoming Deadlines
  useEffect(() => {
    const state = location.state as LocationState | null;
    if (!state) return;

    if (state.openCreate) {
      setEditingAssignment(null);
      setDefaultDueDateKey(null);
      setModalOpen(true);
      navigate(location.pathname, { replace: true, state: null });
    } else if (state.viewAssignmentId && !loading && assignments.length > 0) {
      const target = assignments.find((item) => item.id === state.viewAssignmentId);
      if (target) {
        setViewingAssignment(target);
      }
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate, loading, assignments]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRow>();
    for (const subject of subjects) {
      map.set(subject.id, subject);
    }
    return map;
  }, [subjects]);

  const summary = useMemo(() => computeAssignmentSummary(assignments), [assignments]);

  const filteredAssignments = useMemo(() => {
    const now = new Date();
    const query = searchQuery.trim().toLowerCase();

    const filtered = assignments.filter((item) => {
      if (statusFilter === 'overdue') {
        if (!isAssignmentOverdue(item, now)) return false;
      } else if (statusFilter !== 'all') {
        if (item.status !== statusFilter) return false;
      }

      if (subjectFilter === NO_SUBJECT) {
        if (item.subject_id !== null) return false;
      } else if (subjectFilter !== ALL_SUBJECTS) {
        if (item.subject_id !== subjectFilter) return false;
      }

      if (priorityFilter !== 'all' && item.priority !== priorityFilter) {
        return false;
      }

      if (dateFrom || dateTo) {
        const localKey = toLocalDateKey(item.due_date);
        if (!localKey) return false;
        if (dateFrom && localKey < dateFrom) return false;
        if (dateTo && localKey > dateTo) return false;
      }

      if (query) {
        const subject = item.subject_id ? subjectMap.get(item.subject_id) : undefined;
        const haystack = [
          item.title,
          item.description ?? '',
          item.submission_type ?? '',
          subject?.name ?? '',
          subject?.subject_code ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    return sortAssignments(filtered, sortBy);
  }, [
    assignments,
    statusFilter,
    subjectFilter,
    priorityFilter,
    dateFrom,
    dateTo,
    searchQuery,
    sortBy,
    subjectMap,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    subjectFilter !== ALL_SUBJECTS ||
    priorityFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSubjectFilter(ALL_SUBJECTS);
    setPriorityFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  // CRUD handlers
  const handleSaveAssignment = async (input: AssignmentInput) => {
    setNotice(null);
    if (editingAssignment) {
      const updated = await updateAssignment(editingAssignment.id, input);
      setAssignments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      if (viewingAssignment?.id === updated.id) {
        setViewingAssignment(updated);
      }
      setNotice({ variant: 'success', message: `Updated "${updated.title}".` });
    } else {
      const created = await createAssignment(input);
      setAssignments((prev) => [created, ...prev]);
      setNotice({ variant: 'success', message: `Created "${created.title}".` });
    }
  };

  const handleStatusChange = async (
    assignment: AssignmentRow,
    nextStatus: AssignmentStatus,
  ) => {
    if (assignment.status === nextStatus) return;
    setNotice(null);
    setBusyId(assignment.id);
    try {
      const updated = await updateAssignmentStatus(assignment.id, nextStatus);
      setAssignments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      if (viewingAssignment?.id === updated.id) {
        setViewingAssignment(updated);
      }
      const statusLabel =
        nextStatus === 'completed'
          ? 'completed'
          : nextStatus === 'in_progress'
            ? 'in progress'
            : 'pending';
      setNotice({
        variant: 'success',
        message: `Marked "${updated.title}" as ${statusLabel}.`,
      });
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not update the assignment status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setNotice(null);
    try {
      await deleteAssignment(deleteTarget.id);
      setAssignments((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (viewingAssignment?.id === deleteTarget.id) {
        setViewingAssignment(null);
      }
      setNotice({
        variant: 'success',
        message: `Deleted "${deleteTarget.title}".`,
      });
      setDeleteTarget(null);
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to delete this assignment.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const openCreateModal = (dateKey: string | null = null) => {
    setEditingAssignment(null);
    setDefaultDueDateKey(dateKey);
    setModalOpen(true);
  };

  const summaryCards: Array<{
    key: AssignmentFilterStatus;
    label: string;
    value: number;
    accentClass: string;
  }> = [
    {
      key: 'all',
      label: 'Total Assignments',
      value: summary.total,
      accentClass: 'text-slate-950 dark:text-white',
    },
    {
      key: 'pending',
      label: 'Pending',
      value: summary.pending,
      accentClass: 'text-slate-900 dark:text-slate-100',
    },
    {
      key: 'in_progress',
      label: 'In Progress',
      value: summary.inProgress,
      accentClass: 'text-blue-700 dark:text-blue-400',
    },
    {
      key: 'completed',
      label: 'Completed',
      value: summary.completed,
      accentClass: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      key: 'overdue',
      label: 'Overdue',
      value: summary.overdue,
      accentClass:
        summary.overdue > 0
          ? 'text-red-700 dark:text-red-400'
          : 'text-slate-900 dark:text-slate-100',
    },
  ];

  const statusTabs: Array<{ value: AssignmentFilterStatus; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'completed', label: 'Completed' },
    { value: 'overdue', label: 'Overdue' },
  ];

  return (
    <DashboardShell title="Assignment Management">
      <div className="space-y-6">
        {/* Heading + Primary CTA + View Switcher */}
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              Assignment Management
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Stay organized, manage deadlines and keep your academic work on track.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Assignment view mode"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'list'}
                onClick={() => changeViewMode('list')}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'calendar'}
                onClick={() => changeViewMode('calendar')}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  viewMode === 'calendar'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                Calendar
              </button>
            </div>

            <button
              type="button"
              onClick={() => openCreateModal(null)}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Assignment
            </button>
          </div>
        </section>

        {/* Feedback banner */}
        {notice && (
          <AlertBanner variant={notice.variant}>
            <div className="flex items-center justify-between gap-3">
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
                className="shrink-0 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </AlertBanner>
        )}

        {/* Load error banner */}
        {loadError && (
          <AlertBanner variant="error" title="Could not load assignments">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="text-xs font-semibold underline hover:no-underline"
              >
                Retry
              </button>
            </div>
          </AlertBanner>
        )}

        {loading ? (
          <AssignmentSkeleton />
        ) : (
          <div className="space-y-5">
            {/* Summary cards (real database counts) */}
            <section
              aria-label="Assignment summary"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
            >
              {summaryCards.map((card) => {
                const isSelected = statusFilter === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() =>
                      setStatusFilter(isSelected && card.key !== 'all' ? 'all' : card.key)
                    }
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                      {card.label}
                    </span>
                    <span
                      className={`mt-2 block font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight tabular-nums ${card.accentClass}`}
                    >
                      {card.value}
                    </span>
                  </button>
                );
              })}
            </section>

            {/* Search & Filters toolbar */}
            <section
              aria-label="Filter and sort assignments"
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Status quick tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {statusTabs.map((tab) => {
                    const active = statusFilter === tab.value;
                    return (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setStatusFilter(tab.value)}
                        className={`h-8 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-950'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {/* Search, Subject, Priority, Sort, Date toggle */}
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, description, submission type, or subject..."
                    aria-label="Search assignments"
                    className="block h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    aria-label="Filter by subject"
                    className="h-9 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 sm:max-w-[180px]"
                  >
                    <option value={ALL_SUBJECTS}>All subjects</option>
                    <option value={NO_SUBJECT}>No subject</option>
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.subject_code ? `${subject.subject_code} · ${subject.name}` : subject.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={priorityFilter}
                    onChange={(e) =>
                      setPriorityFilter(e.target.value as AssignmentPriority | 'all')
                    }
                    aria-label="Filter by priority"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <option value="all">All priorities</option>
                    {PRIORITY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowDateFilters((prev) => !prev)}
                    aria-expanded={showDateFilters}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                      showDateFilters || dateFrom || dateTo
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Date range
                  </button>

                  {viewMode === 'list' && (
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as AssignmentSortKey)}
                      aria-label="Sort assignments"
                      className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      {SORT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Optional due date range inputs */}
              {showDateFilters && (
                <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div>
                    <label
                      htmlFor="filter-date-from"
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      Due from
                    </label>
                    <input
                      id="filter-date-from"
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="mt-1 h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="filter-date-to"
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      Due until
                    </label>
                    <input
                      id="filter-date-to"
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="mt-1 h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  {(dateFrom || dateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFrom('');
                        setDateTo('');
                      }}
                      className="h-8 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Clear dates
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Content Area */}
            {viewMode === 'list' ? (
              filteredAssignments.length === 0 ? (
                <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <ClipboardList className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
                    {hasActiveFilters ? 'No matching assignments' : 'No assignments yet.'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    {hasActiveFilters
                      ? 'Try adjusting your search query, status, priority, subject, or date range filters.'
                      : 'Add your first assignment and start organizing your academic work.'}
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                    {hasActiveFilters ? (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                      >
                        Clear filters
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCreateModal(null)}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        New Assignment
                      </button>
                    )}
                  </div>
                </section>
              ) : (
                <AssignmentListView
                  assignments={filteredAssignments}
                  subjectMap={subjectMap}
                  busyId={busyId}
                  onView={setViewingAssignment}
                  onEdit={(target) => {
                    setEditingAssignment(target);
                    setDefaultDueDateKey(null);
                    setModalOpen(true);
                  }}
                  onStatusChange={(target, nextStatus) =>
                    void handleStatusChange(target, nextStatus)
                  }
                  onDelete={setDeleteTarget}
                />
              )
            ) : (
              <div className="space-y-4">
                {assignments.length === 0 ? (
                  <AlertBanner variant="info" title="No assignments yet.">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span>
                        Add your first assignment and start organizing your academic work. Click
                        any date on the calendar below to schedule one directly.
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreateModal(null)}
                        className="text-xs font-semibold underline hover:no-underline"
                      >
                        New Assignment
                      </button>
                    </div>
                  </AlertBanner>
                ) : (
                  filteredAssignments.length === 0 &&
                  hasActiveFilters && (
                    <AlertBanner variant="info" title="No assignments match your filters">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span>
                          Clear or adjust your filters to display assignments on the calendar.
                        </span>
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="text-xs font-semibold underline hover:no-underline"
                        >
                          Clear filters
                        </button>
                      </div>
                    </AlertBanner>
                  )
                )}

                <AssignmentCalendarView
                  assignments={filteredAssignments}
                  subjectMap={subjectMap}
                  onSelectAssignment={setViewingAssignment}
                  onCreateOnDate={(dateKey) => openCreateModal(dateKey)}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <AssignmentModal
        open={modalOpen}
        editingAssignment={editingAssignment}
        subjects={subjects}
        defaultDueDateKey={defaultDueDateKey}
        onSave={handleSaveAssignment}
        onClose={() => {
          setModalOpen(false);
          setEditingAssignment(null);
          setDefaultDueDateKey(null);
        }}
      />

      {/* Detail Modal */}
      <AssignmentDetailModal
        assignment={viewingAssignment}
        subject={
          viewingAssignment?.subject_id
            ? subjectMap.get(viewingAssignment.subject_id)
            : undefined
        }
        busy={Boolean(viewingAssignment && busyId === viewingAssignment.id)}
        onClose={() => setViewingAssignment(null)}
        onEdit={(target) => {
          setEditingAssignment(target);
          setDefaultDueDateKey(null);
          setModalOpen(true);
        }}
        onDelete={setDeleteTarget}
        onStatusChange={(target, nextStatus) =>
          void handleStatusChange(target, nextStatus)
        }
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        loading={deleting}
        title="Are you sure you want to delete this assignment?"
        description="This action cannot be undone."
        confirmLabel="Delete assignment"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </DashboardShell>
  );
}

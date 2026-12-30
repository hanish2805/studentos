import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Target,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDeleteDialog } from '../../components/academic/ConfirmDeleteDialog';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { GoalCard } from '../../components/study-goals/GoalCard';
import { GoalDetailModal } from '../../components/study-goals/GoalDetailModal';
import { GoalFormModal, type GoalFormValues } from '../../components/study-goals/GoalFormModal';
import { GoalSkeleton } from '../../components/study-goals/GoalSkeleton';
import { GoalSummaryCards } from '../../components/study-goals/GoalSummaryCards';
import { SmartPlanningPanel } from '../../components/study-goals/SmartPlanningPanel';
import {
  GOAL_SORT_OPTIONS,
  GOAL_STATUS_OPTIONS,
  GOAL_TYPE_OPTIONS,
  computeGoalSummary,
  filterAndSortGoals,
  generateSmartPlanningInsights,
  type GoalSortKey,
  type GoalViewTab,
} from '../../components/study-goals/goalUtils';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { fetchSubjects } from '../../services/academicService';
import { fetchExams } from '../../services/examService';
import {
  createStudyGoal,
  deleteStudyGoal,
  fetchStudyGoalsProgress,
  updateStudyGoal,
  updateStudyGoalProgress,
  updateStudyGoalStatus,
} from '../../services/studyGoalService';
import { fetchSubjectStudyProgress } from '../../services/studyProgressService';
import { fetchStudySessions } from '../../services/studySessionService';
import type {
  ExamRow,
  StudyGoalProgressRow,
  StudyGoalStatus,
  StudyGoalType,
  StudySessionRow,
  SubjectRow,
  SubjectStudyProgressRow,
} from '../../types/database';

const VIEW_TAB_STORAGE_KEY = 'studentos-study-goals-view-tab';
const VALID_VIEW_TABS: ReadonlySet<GoalViewTab> = new Set([
  'all',
  'active',
  'completed',
  'paused',
  'cancelled',
]);

const VIEW_TABS: Array<{ value: GoalViewTab; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'paused', label: 'Paused' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
];

function readInitialViewTab(): GoalViewTab {
  try {
    const raw = window.localStorage.getItem(VIEW_TAB_STORAGE_KEY);
    if (raw && VALID_VIEW_TABS.has(raw as GoalViewTab)) {
      return raw as GoalViewTab;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'active';
}

interface LocationState {
  openCreate?: boolean;
  viewGoalId?: string;
}

export function StudyGoalsPage() {
  useDocumentTitle('Study Goals');
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [goals, setGoals] = useState<StudyGoalProgressRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [sessions, setSessions] = useState<StudySessionRow[]>([]);
  const [subjectProgress, setSubjectProgress] = useState<SubjectStudyProgressRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filters & persisted view tab
  const [viewTab, setViewTab] = useState<GoalViewTab>(() => readInitialViewTab());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StudyGoalStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | StudyGoalType>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<GoalSortKey>('deadline');

  // Modals & busy states
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingGoal, setEditingGoal] = useState<StudyGoalProgressRow | null>(null);
  const [detailGoalId, setDetailGoalId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudyGoalProgressRow | null>(null);

  const [submittingForm, setSubmittingForm] = useState(false);
  const [busyGoalId, setBusyGoalId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const persistViewTab = (next: GoalViewTab) => {
    setViewTab(next);
    // Reset explicit status dropdown when switching tabs so views never contradict each other
    setStatusFilter('all');
    try {
      window.localStorage.setItem(VIEW_TAB_STORAGE_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
  };

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setLoadError(null);

    try {
      const [loadedGoals, loadedSubjects, loadedExams, loadedSessions, loadedSubjectProgress] =
        await Promise.all([
          fetchStudyGoalsProgress(),
          fetchSubjects(),
          fetchExams(),
          fetchStudySessions(),
          fetchSubjectStudyProgress(),
        ]);

      setGoals(loadedGoals);
      setSubjects(loadedSubjects);
      setExams(loadedExams);
      setSessions(loadedSessions);
      setSubjectProgress(loadedSubjectProgress);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load study goals.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadData(false);
    }
  }, [user, loadData]);

  // Handle cross-page navigation intents (e.g. Dashboard Quick Add Goal / View Goal)
  useEffect(() => {
    const state = location.state as LocationState | null;
    if (!state) return;

    if (state.openCreate) {
      setFormMode('create');
      setEditingGoal(null);
      setFormOpen(true);
      navigate(location.pathname, { replace: true, state: null });
    } else if (state.viewGoalId && !loading) {
      const match = goals.find((goal) => goal.goal_id === state.viewGoalId);
      if (match) {
        setDetailGoalId(match.goal_id);
      }
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate, loading, goals]);

  const reloadGoalsOnly = useCallback(async () => {
    const updated = await fetchStudyGoalsProgress();
    setGoals(updated);
  }, []);

  const summary = useMemo(() => computeGoalSummary(goals), [goals]);

  const insights = useMemo(
    () =>
      generateSmartPlanningInsights({
        goals,
        sessions,
        subjectProgress,
      }),
    [goals, sessions, subjectProgress],
  );

  const visibleGoals = useMemo(
    () =>
      filterAndSortGoals(goals, {
        search: searchQuery,
        viewTab,
        statusFilter,
        typeFilter,
        subjectFilter,
        sortBy,
      }),
    [goals, searchQuery, viewTab, statusFilter, typeFilter, subjectFilter, sortBy],
  );

  const detailGoal = useMemo(
    () => (detailGoalId ? goals.find((g) => g.goal_id === detailGoalId) ?? null : null),
    [goals, detailGoalId],
  );

  const tabCounts = useMemo(() => {
    const counts: Record<GoalViewTab, number> = {
      all: goals.length,
      active: 0,
      completed: 0,
      paused: 0,
      cancelled: 0,
    };
    for (const goal of goals) {
      counts[goal.status] += 1;
    }
    return counts;
  }, [goals]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    subjectFilter !== 'all' ||
    sortBy !== 'deadline';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setTypeFilter('all');
    setSubjectFilter('all');
    setSortBy('deadline');
  };

  const openCreateModal = () => {
    setActionError(null);
    setFeedback(null);
    setFormMode('create');
    setEditingGoal(null);
    setFormOpen(true);
  };

  const openEditModal = (goal: StudyGoalProgressRow) => {
    setActionError(null);
    setFeedback(null);
    setFormMode('edit');
    setEditingGoal(goal);
    setDetailGoalId(null);
    setFormOpen(true);
  };

  const handleFormSubmit = async (values: GoalFormValues) => {
    setSubmittingForm(true);
    setActionError(null);
    setFeedback(null);

    try {
      if (formMode === 'create') {
        await createStudyGoal({
          title: values.title,
          description: values.description,
          goal_type: values.goal_type,
          target_value: values.target_value,
          current_value: values.current_value,
          unit: values.unit,
          start_date: values.start_date,
          target_date: values.target_date,
          subject_id: values.subject_id,
          exam_id: values.exam_id,
        });
        setFeedback('Study goal created.');
        if (viewTab !== 'all' && viewTab !== 'active') {
          persistViewTab('active');
        }
      } else if (editingGoal) {
        await updateStudyGoal(editingGoal.goal_id, values);
        setFeedback('Study goal updated.');
      }

      setFormOpen(false);
      setEditingGoal(null);
      await reloadGoalsOnly();
    } catch (err: unknown) {
      throw err instanceof Error ? err : new Error('Could not save study goal.');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleStatusChange = async (goal: StudyGoalProgressRow, nextStatus: StudyGoalStatus) => {
    setBusyGoalId(goal.goal_id);
    setActionError(null);
    setFeedback(null);

    try {
      await updateStudyGoalStatus(goal.goal_id, nextStatus);
      await reloadGoalsOnly();
      const label =
        nextStatus === 'completed'
          ? 'completed'
          : nextStatus === 'paused'
            ? 'paused'
            : nextStatus === 'cancelled'
              ? 'cancelled'
              : 'reactivated';
      setFeedback(`"${goal.title}" marked ${label}.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not update goal status.');
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleProgressUpdate = async (goal: StudyGoalProgressRow, nextValue: number) => {
    setBusyGoalId(goal.goal_id);
    setActionError(null);
    setFeedback(null);

    try {
      await updateStudyGoalProgress(goal.goal_id, nextValue);
      await reloadGoalsOnly();
      setFeedback(`Progress updated for "${goal.title}".`);
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    setFeedback(null);

    try {
      await deleteStudyGoal(deleteTarget.goal_id);
      if (detailGoalId === deleteTarget.goal_id) {
        setDetailGoalId(null);
      }
      const deletedTitle = deleteTarget.title;
      setDeleteTarget(null);
      await reloadGoalsOnly();
      setFeedback(`Deleted "${deletedTitle}".`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not delete study goal.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardShell title="Study Goals">
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
              Study Goals
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Set measurable study targets, monitor real progress from Supabase, and plan next steps.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => void loadData(true)}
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
              onClick={openCreateModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Goal</span>
            </button>
          </div>
        </div>

        {/* Status Feedback */}
        {loadError && (
          <AlertBanner variant="error" title="Unable to load study goals">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadData(false)}
                className="inline-flex h-8 items-center rounded-lg border border-red-300 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                Retry
              </button>
            </div>
          </AlertBanner>
        )}
        {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}
        {feedback && <AlertBanner variant="success">{feedback}</AlertBanner>}

        {loading ? (
          <GoalSkeleton />
        ) : (
          <>
            {/* Live Overview Summary Cards */}
            <GoalSummaryCards summary={summary} />

            {/* Smart Planning Panel */}
            <SmartPlanningPanel
              insights={insights}
              onSelectGoal={(goalId) => setDetailGoalId(goalId)}
            />

            {/* View Tabs + Filters */}
            <section
              aria-label="Study goals list and filters"
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Status View Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div
                  role="tablist"
                  aria-label="Filter goals by status view"
                  className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80"
                >
                  {VIEW_TABS.map((tab) => {
                    const active = viewTab === tab.value;
                    return (
                      <button
                        key={tab.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => persistViewTab(tab.value)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-950 dark:text-white'
                            : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono text-[11px] tabular-nums opacity-70">
                          {tabCounts[tab.value]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset filters
                  </button>
                )}
              </div>

              {/* Search, Filters & Sort Row */}
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-12">
                <div className="relative xl:col-span-4">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search goals by title..."
                    aria-label="Search goals by title"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
                  />
                </div>

                <div className="xl:col-span-2">
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | StudyGoalStatus)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="all">All statuses</option>
                    {GOAL_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="xl:col-span-2">
                  <select
                    aria-label="Filter by goal type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as 'all' | StudyGoalType)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="all">All types</option>
                    {GOAL_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="xl:col-span-2">
                  <select
                    aria-label="Filter by subject"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="all">All subjects</option>
                    <option value="none">No subject</option>
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="xl:col-span-2">
                  <select
                    aria-label="Sort goals"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as GoalSortKey)}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {GOAL_SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        Sort: {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Goal Cards Grid / Empty States */}
              {visibleGoals.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-6 py-14 text-center dark:border-slate-800">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    <Target className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-slate-950 dark:text-white">
                    {goals.length === 0
                      ? 'No study goals yet'
                      : 'No goals match the current view or filters'}
                  </h3>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {goals.length === 0
                      ? 'Create your first measurable goal to track study hours, sessions, syllabus topics, revisions, or custom targets.'
                      : 'Try switching to another status tab or resetting your search and filter selections.'}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {goals.length === 0 ? (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Create First Goal
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => persistViewTab('all')}
                          className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Show all goals
                        </button>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="inline-flex h-9 items-center rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-slate-200"
                          >
                            Reset filters
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {visibleGoals.map((goal) => (
                    <GoalCard
                      key={goal.goal_id}
                      goal={goal}
                      busy={busyGoalId === goal.goal_id}
                      onView={(selected) => setDetailGoalId(selected.goal_id)}
                      onEdit={openEditModal}
                      onStatusChange={(selected, nextStatus) =>
                        void handleStatusChange(selected, nextStatus)
                      }
                      onDelete={(selected) => setDeleteTarget(selected)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      <GoalFormModal
        open={formOpen}
        mode={formMode}
        initialGoal={editingGoal}
        subjects={subjects}
        exams={exams}
        submitting={submittingForm}
        onSubmit={handleFormSubmit}
        onClose={() => {
          if (!submittingForm) {
            setFormOpen(false);
            setEditingGoal(null);
          }
        }}
      />

      {/* Detail Modal */}
      <GoalDetailModal
        goal={detailGoal}
        busy={detailGoal ? busyGoalId === detailGoal.goal_id : false}
        onClose={() => setDetailGoalId(null)}
        onUpdateProgress={handleProgressUpdate}
        onStatusChange={handleStatusChange}
        onEdit={openEditModal}
        onDelete={(selected) => setDeleteTarget(selected)}
      />

      {/* Delete Confirmation */}
      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete study goal?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}"? This action cannot be undone.`
            : ''
        }
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </DashboardShell>
  );
}

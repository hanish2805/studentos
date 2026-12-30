import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CalendarRange,
  Clock,
  List,
  MapPin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDeleteDialog } from '../../components/academic/ConfirmDeleteDialog';
import { AlertBanner } from '../../components/common/AlertBanner';
import { ExamCalendarView } from '../../components/exams/ExamCalendarView';
import { ExamCountdown } from '../../components/exams/ExamCountdown';
import { ExamDetailModal } from '../../components/exams/ExamDetailModal';
import { ExamListView } from '../../components/exams/ExamListView';
import { ExamModal } from '../../components/exams/ExamModal';
import { ExamSkeleton } from '../../components/exams/ExamSkeleton';
import { ExamTypeBadge } from '../../components/exams/ExamTypeBadge';
import { ExamUpcomingView } from '../../components/exams/ExamUpcomingView';
import {
  EXAM_SORT_OPTIONS,
  EXAM_STATUS_OPTIONS,
  EXAM_TYPE_OPTIONS,
  computeExamSummary,
  formatExamDateDisplay,
  formatExamTimeRange,
  getExamTypeMeta,
  isExamThisWeek,
  isExamUpcoming,
  sortExams,
  type ExamFilterStatus,
  type ExamSortKey,
} from '../../components/exams/examUtils';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { SyllabusManager } from '../../components/syllabus/SyllabusManager';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { fetchSubjects } from '../../services/academicService';
import {
  createExam,
  deleteExam,
  fetchExams,
  updateExam,
  updateExamStatus,
  type ExamInput,
} from '../../services/examService';
import {
  createSyllabusTopic,
  deleteSyllabusTopic,
  fetchExamSyllabusLinks,
  fetchSyllabusTopics,
  linkTopicsToExam,
  reorderSyllabusTopics,
  unlinkTopicFromExam,
  updateSyllabusTopic,
  updateSyllabusTopicStatus,
  type SyllabusTopicInput,
} from '../../services/syllabusService';
import type {
  ExamRow,
  ExamStatus,
  ExamSyllabusTopicRow,
  ExamType,
  SubjectRow,
  SyllabusTopicRow,
  SyllabusTopicStatus,
} from '../../types/database';

type WorkspaceTab = 'exams' | 'syllabus';
type ViewMode = 'list' | 'calendar' | 'upcoming';

const VIEW_STORAGE_KEY = 'studentos-exams-view';
const ALL_SUBJECTS = '__all__';
const NO_SUBJECT = '__none__';

interface ExamRouteState {
  openCreate?: boolean;
  viewExamId?: string;
  tab?: WorkspaceTab;
}

function readInitialViewMode(): ViewMode {
  try {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === 'calendar' || saved === 'upcoming') return saved;
    return 'list';
  } catch {
    return 'list';
  }
}

export function ExamManagementPage() {
  useDocumentTitle('Exam Management');
  const { profile, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('exams');
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [topics, setTopics] = useState<SyllabusTopicRow[]>([]);
  const [links, setLinks] = useState<ExamSyllabusTopicRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [topicBusyId, setTopicBusyId] = useState<string | null>(null);
  const [linksBusy, setLinksBusy] = useState(false);

  // Minute tick so live countdowns stay accurate
  const [nowTick, setNowTick] = useState(() => new Date());

  // Persisted view mode (non-sensitive UI preference)
  const [viewMode, setViewMode] = useState<ViewMode>(() => readInitialViewMode());

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ExamFilterStatus>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>(ALL_SUBJECTS);
  const [typeFilter, setTypeFilter] = useState<ExamType | 'all'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<ExamSortKey>('nearest');

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamRow | null>(null);
  const [defaultExamDate, setDefaultExamDate] = useState<string | null>(null);
  const [viewingExam, setViewingExam] = useState<ExamRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExamRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const changeViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const interval = window.setInterval(() => setNowTick(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [loadedExams, loadedSubjects, loadedTopics, loadedLinks] = await Promise.all([
        fetchExams(),
        fetchSubjects(),
        fetchSyllabusTopics(),
        fetchExamSyllabusLinks(),
      ]);
      setExams(loadedExams);
      setSubjects(loadedSubjects);
      setTopics(loadedTopics);
      setLinks(loadedLinks);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load your exam management data right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Handle route state from Dashboard (Add Exam or click an upcoming exam)
  useEffect(() => {
    const state = location.state as ExamRouteState | null;
    if (!state) return;

    if (state.tab === 'syllabus' || state.tab === 'exams') {
      setActiveTab(state.tab);
    }

    if (state.openCreate) {
      setActiveTab('exams');
      setEditingExam(null);
      setDefaultExamDate(null);
      setModalOpen(true);
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    if (state.viewExamId && !loading) {
      const found = exams.find((item) => item.id === state.viewExamId);
      if (found) {
        setActiveTab('exams');
        setViewingExam(found);
      }
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate, loading, exams]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRow>();
    for (const subject of subjects) {
      map.set(subject.id, subject);
    }
    return map;
  }, [subjects]);

  const summary = useMemo(() => computeExamSummary(exams, nowTick), [exams, nowTick]);

  const linkedTopicIdsByExam = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const link of links) {
      const list = map.get(link.exam_id);
      if (list) list.push(link.topic_id);
      else map.set(link.exam_id, [link.topic_id]);
    }
    return map;
  }, [links]);

  const filteredExams = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = exams.filter((exam) => {
      if (statusFilter === 'upcoming') {
        if (!isExamUpcoming(exam, nowTick)) return false;
      } else if (statusFilter === 'this_week') {
        if (!isExamThisWeek(exam, nowTick)) return false;
      } else if (statusFilter !== 'all') {
        if (exam.status !== statusFilter) return false;
      }

      if (subjectFilter === NO_SUBJECT) {
        if (exam.subject_id !== null) return false;
      } else if (subjectFilter !== ALL_SUBJECTS) {
        if (exam.subject_id !== subjectFilter) return false;
      }

      if (typeFilter !== 'all' && exam.exam_type !== typeFilter) {
        return false;
      }

      if (dateFrom && exam.exam_date < dateFrom) {
        return false;
      }

      if (dateTo && exam.exam_date > dateTo) {
        return false;
      }

      if (query) {
        const subject = exam.subject_id ? subjectMap.get(exam.subject_id) : undefined;
        const typeMeta = getExamTypeMeta(exam.exam_type);
        const haystack = [
          exam.title,
          exam.location ?? '',
          exam.description ?? '',
          typeMeta.label,
          subject?.name ?? '',
          subject?.subject_code ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    return sortExams(filtered, sortBy, subjectMap);
  }, [
    exams,
    statusFilter,
    subjectFilter,
    typeFilter,
    dateFrom,
    dateTo,
    searchQuery,
    sortBy,
    subjectMap,
    nowTick,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    subjectFilter !== ALL_SUBJECTS ||
    typeFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSubjectFilter(ALL_SUBJECTS);
    setTypeFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  // Exam CRUD handlers
  const handleSaveExam = async (input: ExamInput) => {
    setNotice(null);
    if (editingExam) {
      const updated = await updateExam(editingExam.id, input);
      setExams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (viewingExam?.id === updated.id) {
        setViewingExam(updated);
      }
      setNotice({ variant: 'success', message: `Updated "${updated.title}".` });
    } else {
      const created = await createExam(input);
      setExams((prev) => [...prev, created]);
      setNotice({ variant: 'success', message: `Scheduled "${created.title}".` });
    }
  };

  const handleStatusChange = async (exam: ExamRow, nextStatus: ExamStatus) => {
    if (exam.status === nextStatus) return;
    setNotice(null);
    setBusyId(exam.id);
    try {
      const updated = await updateExamStatus(exam.id, nextStatus);
      setExams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (viewingExam?.id === updated.id) {
        setViewingExam(updated);
      }
      const actionText =
        nextStatus === 'cancelled'
          ? `Cancelled "${updated.title}".`
          : nextStatus === 'completed'
            ? `Marked "${updated.title}" as completed.`
            : `Restored "${updated.title}" to scheduled.`;
      setNotice({ variant: 'success', message: actionText });
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Could not update the exam status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteExam = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setNotice(null);
    try {
      await deleteExam(deleteTarget.id);
      setExams((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setLinks((prev) => prev.filter((item) => item.exam_id !== deleteTarget.id));
      if (viewingExam?.id === deleteTarget.id) {
        setViewingExam(null);
      }
      setNotice({ variant: 'success', message: `Deleted "${deleteTarget.title}".` });
      setDeleteTarget(null);
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete this exam.',
      });
    } finally {
      setDeleting(false);
    }
  };

  // Syllabus Topic CRUD handlers
  const handleCreateTopic = async (input: SyllabusTopicInput) => {
    setNotice(null);
    const created = await createSyllabusTopic(input);
    setTopics((prev) => [...prev, created]);
    setNotice({ variant: 'success', message: `Added syllabus topic "${created.title}".` });
  };

  const handleUpdateTopic = async (topicId: string, input: SyllabusTopicInput) => {
    setNotice(null);
    const updated = await updateSyllabusTopic(topicId, input);
    setTopics((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setNotice({ variant: 'success', message: `Updated "${updated.title}".` });
  };

  const handleUpdateTopicStatus = async (topicId: string, status: SyllabusTopicStatus) => {
    setNotice(null);
    setTopicBusyId(topicId);
    try {
      const updated = await updateSyllabusTopicStatus(topicId, status);
      setTopics((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Could not update topic status.',
      });
    } finally {
      setTopicBusyId(null);
    }
  };

  const handleReorderTopics = async (updates: Array<{ id: string; sort_order: number }>) => {
    setNotice(null);
    try {
      await reorderSyllabusTopics(updates);
      const orderMap = new Map(updates.map((u) => [u.id, u.sort_order]));
      setTopics((prev) =>
        prev.map((item) =>
          orderMap.has(item.id) ? { ...item, sort_order: orderMap.get(item.id)! } : item,
        ),
      );
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Could not reorder syllabus topics.',
      });
    }
  };

  const handleDeleteTopic = async (topic: SyllabusTopicRow) => {
    setNotice(null);
    try {
      await deleteSyllabusTopic(topic.id);
      setTopics((prev) =>
        prev
          .filter((item) => item.id !== topic.id)
          .map((item) =>
            item.parent_topic_id === topic.id ? { ...item, parent_topic_id: null } : item,
          ),
      );
      setLinks((prev) => prev.filter((item) => item.topic_id !== topic.id));
      setNotice({ variant: 'success', message: `Deleted syllabus topic "${topic.title}".` });
    } catch (err: unknown) {
      setNotice({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete this syllabus topic.',
      });
      throw err;
    }
  };

  // Exam ↔ Syllabus linking handlers
  const handleLinkTopics = async (examId: string, topicIds: string[]) => {
    setLinksBusy(true);
    try {
      const inserted = await linkTopicsToExam(examId, topicIds);
      setLinks((prev) => [...prev, ...inserted]);
      setNotice({
        variant: 'success',
        message: `Linked ${inserted.length} ${inserted.length === 1 ? 'topic' : 'topics'} to exam.`,
      });
    } finally {
      setLinksBusy(false);
    }
  };

  const handleUnlinkTopic = async (examId: string, topicId: string) => {
    setLinksBusy(true);
    try {
      await unlinkTopicFromExam(examId, topicId);
      setLinks((prev) =>
        prev.filter((item) => !(item.exam_id === examId && item.topic_id === topicId)),
      );
    } finally {
      setLinksBusy(false);
    }
  };

  const openCreateModal = (dateKey: string | null = null) => {
    setEditingExam(null);
    setDefaultExamDate(dateKey);
    setModalOpen(true);
  };

  const firstName =
    (
      profile?.full_name ||
      (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
      ''
    )
      .trim()
      .split(/\s+/)[0] || '';

  const nextExam = summary.nextExam;
  const nextExamSubject = nextExam?.subject_id ? subjectMap.get(nextExam.subject_id) : undefined;

  const summaryCards: Array<{
    key: ExamFilterStatus;
    label: string;
    value: number;
    accentClass: string;
  }> = [
    {
      key: 'all',
      label: 'Total Exams',
      value: summary.total,
      accentClass: 'text-slate-950 dark:text-white',
    },
    {
      key: 'upcoming',
      label: 'Upcoming Exams',
      value: summary.upcoming,
      accentClass: 'text-blue-700 dark:text-blue-400',
    },
    {
      key: 'completed',
      label: 'Completed Exams',
      value: summary.completed,
      accentClass: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      key: 'this_week',
      label: 'Exams This Week',
      value: summary.thisWeek,
      accentClass:
        summary.thisWeek > 0
          ? 'text-amber-700 dark:text-amber-400'
          : 'text-slate-900 dark:text-slate-100',
    },
  ];

  return (
    <DashboardShell title="Exam Management">
      <div className="space-y-6">
        {/* Heading + Workspace Tabs + Primary CTA */}
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              Exam Management
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {firstName
                ? `${firstName}, organize your exam schedule, syllabus topics, and topic readiness in one place.`
                : 'Organize your exam schedule, syllabus topics, and topic readiness in one place.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Exam Management sections"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'exams'}
                onClick={() => setActiveTab('exams')}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  activeTab === 'exams'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Exams ({exams.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'syllabus'}
                onClick={() => setActiveTab('syllabus')}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                  activeTab === 'syllabus'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Syllabus Topics ({topics.length})
              </button>
            </div>

            {activeTab === 'exams' && (
              <button
                type="button"
                onClick={() => openCreateModal(null)}
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Exam
              </button>
            )}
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

        {/* Load error */}
        {loadError && (
          <AlertBanner variant="error" title="Could not load exam management data">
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
          <ExamSkeleton />
        ) : activeTab === 'syllabus' ? (
          <SyllabusManager
            subjects={subjects}
            topics={topics}
            links={links}
            busyId={topicBusyId}
            onCreateTopic={handleCreateTopic}
            onUpdateTopic={handleUpdateTopic}
            onUpdateStatus={handleUpdateTopicStatus}
            onReorderTopics={handleReorderTopics}
            onDeleteTopic={handleDeleteTopic}
          />
        ) : (
          <div className="space-y-5">
            {/* Overview: Next Exam + 4 Required Summary Cards */}
            <section aria-label="Exam overview" className="grid gap-4 lg:grid-cols-12">
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
                {nextExam ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Next upcoming exam
                        </p>
                        <button
                          type="button"
                          onClick={() => setViewingExam(nextExam)}
                          className="mt-1 block max-w-full truncate text-left text-base font-semibold text-slate-950 hover:text-blue-700 dark:text-white dark:hover:text-blue-400"
                        >
                          {nextExam.title}
                        </button>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <ExamTypeBadge examType={nextExam.exam_type} />
                          {nextExamSubject && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                              <span
                                className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                                style={{ backgroundColor: nextExamSubject.color ?? '#64748B' }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{nextExamSubject.name}</span>
                            </span>
                          )}
                        </div>
                      </div>
                      <ExamCountdown exam={nextExam} now={nowTick} variant="badge" />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatExamDateDisplay(nextExam.exam_date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatExamTimeRange(nextExam.start_time, nextExam.end_time)}
                      </span>
                      {nextExam.location && (
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{nextExam.location}</span>
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col justify-center">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Next upcoming exam
                    </p>
                    <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                      No upcoming exams scheduled
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Add an exam to track its schedule, linked syllabus topics, and countdown.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
                {summaryCards.map((card) => {
                  const isSelected = statusFilter === card.key;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() =>
                        setStatusFilter(card.key === 'all' ? 'all' : isSelected ? 'all' : card.key)
                      }
                      className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                        isSelected && card.key !== 'all'
                          ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {card.label}
                      </span>
                      <span
                        className={`mt-3 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight tabular-nums ${card.accentClass}`}
                      >
                        {card.value}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* View Switcher + Filters Toolbar */}
            <section
              aria-label="Filter and sort exams"
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search exams by title, subject, location, or notes..."
                    aria-label="Search exams"
                    className="block h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-blue-500 dark:focus:bg-slate-900 dark:focus:ring-blue-500/25"
                  />
                </div>

                {/* 3 Persisted Views */}
                <div
                  role="tablist"
                  aria-label="Exam view mode"
                  className="inline-flex shrink-0 self-start rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950 lg:self-auto"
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
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'upcoming'}
                    onClick={() => changeViewMode('upcoming')}
                    className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                      viewMode === 'upcoming'
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                    Upcoming
                  </button>
                </div>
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
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as ExamType | 'all')}
                  aria-label="Filter by exam type"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="all">All types</option>
                  {EXAM_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as ExamFilterStatus)}
                  aria-label="Filter by status"
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="all">All statuses</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="this_week">This week</option>
                  {EXAM_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="exam-date-from"
                    className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
                  >
                    From
                  </label>
                  <input
                    id="exam-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="exam-date-to"
                    className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
                  >
                    To
                  </label>
                  <input
                    id="exam-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  />
                </div>

                {viewMode === 'list' && (
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as ExamSortKey)}
                    aria-label="Sort exams"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    {EXAM_SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="whitespace-nowrap px-1.5 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </section>

            {/* Main View Content */}
            {viewMode === 'list' ? (
              filteredExams.length === 0 ? (
                <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
                    {hasActiveFilters ? 'No matching exams' : 'No exams scheduled yet.'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    {hasActiveFilters
                      ? 'Try adjusting your search query, subject, exam type, status, or date range filters.'
                      : 'Add your first exam to track dates, times, venues, countdowns, and syllabus topics.'}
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
                        New Exam
                      </button>
                    )}
                  </div>
                </section>
              ) : (
                <ExamListView
                  exams={filteredExams}
                  subjectMap={subjectMap}
                  busyId={busyId}
                  onView={setViewingExam}
                  onEdit={(target) => {
                    setEditingExam(target);
                    setDefaultExamDate(null);
                    setModalOpen(true);
                  }}
                  onStatusChange={(target, nextStatus) =>
                    void handleStatusChange(target, nextStatus)
                  }
                  onDelete={setDeleteTarget}
                />
              )
            ) : viewMode === 'upcoming' ? (
              filteredExams.length === 0 ? (
                <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <CalendarRange className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
                    {hasActiveFilters ? 'No matching exams' : 'No exams scheduled yet.'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    {hasActiveFilters
                      ? 'Adjust or clear your filters to see grouped upcoming exams.'
                      : 'Schedule exams to view them grouped into Today, Tomorrow, This Week, and Later.'}
                  </p>
                  <div className="mt-6">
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
                        New Exam
                      </button>
                    )}
                  </div>
                </section>
              ) : (
                <ExamUpcomingView
                  exams={filteredExams}
                  subjectMap={subjectMap}
                  now={nowTick}
                  onSelectExam={setViewingExam}
                />
              )
            ) : (
              <div className="space-y-4">
                {exams.length === 0 ? (
                  <AlertBanner variant="info" title="No exams scheduled yet.">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span>
                        Click any date on the calendar below or use New Exam to schedule your first
                        examination.
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreateModal(null)}
                        className="text-xs font-semibold underline hover:no-underline"
                      >
                        New Exam
                      </button>
                    </div>
                  </AlertBanner>
                ) : (
                  filteredExams.length === 0 &&
                  hasActiveFilters && (
                    <AlertBanner variant="info" title="No exams match your filters">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span>Clear or adjust your filters to view exams on the calendar.</span>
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

                <ExamCalendarView
                  exams={filteredExams}
                  subjectMap={subjectMap}
                  onSelectExam={setViewingExam}
                  onCreateOnDate={(dateKey) => openCreateModal(dateKey)}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Exam Modal */}
      <ExamModal
        open={modalOpen}
        editingExam={editingExam}
        subjects={subjects}
        defaultExamDate={defaultExamDate}
        onSave={handleSaveExam}
        onClose={() => {
          setModalOpen(false);
          setEditingExam(null);
          setDefaultExamDate(null);
        }}
      />

      {/* Exam Detail Modal with Syllabus Topic Linking */}
      <ExamDetailModal
        exam={viewingExam}
        subject={viewingExam?.subject_id ? subjectMap.get(viewingExam.subject_id) : undefined}
        subjects={subjects}
        topics={topics}
        linkedTopicIds={viewingExam ? linkedTopicIdsByExam.get(viewingExam.id) ?? [] : []}
        busy={Boolean(viewingExam && busyId === viewingExam.id)}
        linksBusy={linksBusy}
        onClose={() => setViewingExam(null)}
        onEdit={(target) => {
          setEditingExam(target);
          setDefaultExamDate(null);
          setModalOpen(true);
        }}
        onDelete={setDeleteTarget}
        onStatusChange={(target, nextStatus) => void handleStatusChange(target, nextStatus)}
        onLinkTopics={handleLinkTopics}
        onUnlinkTopic={handleUnlinkTopic}
      />

      {/* Delete Exam Confirmation */}
      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        loading={deleting}
        title="Are you sure you want to delete this exam?"
        description="This action cannot be undone. Any syllabus topic associations linked to this exam will also be removed, while your syllabus topics remain intact."
        confirmLabel="Delete exam"
        onConfirm={() => void handleConfirmDeleteExam()}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </DashboardShell>
  );
}

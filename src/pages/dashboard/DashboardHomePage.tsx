import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  ClipboardList,
  Clock,
  Flame,
  FolderPlus,
  MessageSquare,
  Plus,
  Send,
  Target,
  User,
  Users,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  computeAssignmentSummary,
  getDeadlineInfo,
  isAssignmentOverdue,
  sortAssignments,
} from '../../components/assignments/assignmentUtils';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardSkeleton } from '../../components/dashboard/DashboardSkeleton';
import {
  UpcomingModuleModal,
  type UpcomingActionInfo,
} from '../../components/dashboard/UpcomingModuleModal';
import { ExamCountdown } from '../../components/exams/ExamCountdown';
import { ExamTypeBadge } from '../../components/exams/ExamTypeBadge';
import {
  compareExamsByDateTime,
  computeExamSummary,
  formatExamDateShort,
  getExamCountdown,
  isExamUpcoming,
} from '../../components/exams/examUtils';
import { DashboardShell } from '../../components/layout/DashboardShell';
import {
  computeStudyStreaks,
  formatHours,
} from '../../components/study-analytics/analyticsUtils';
import { ActiveSessionCard } from '../../components/study/ActiveSessionCard';
import { EndSessionDialog } from '../../components/study/EndSessionDialog';
import {
  computeStudyAnalytics,
  formatDurationMinutes,
  formatStudyDateTime,
  getSessionTypeMeta,
} from '../../components/study/studyUtils';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { fetchSubjects } from '../../services/academicService';
import { fetchAssignments } from '../../services/assignmentService';
import { fetchExams } from '../../services/examService';
import { fetchActiveTeamsCount } from '../../services/collaborationService';
import { fetchTopicRevisions } from '../../services/revisionService';
import {
  formatGoalDate,
  formatGoalNumber,
  getGoalDeadlineInfo,
} from '../../components/study-goals/goalUtils';
import { DashboardNotificationsCard } from '../../components/notifications/DashboardNotificationsCard';
import {
  NOTIFICATIONS_CHANGED_EVENT,
  normalizeNotificationSummary,
  type NormalizedNotificationSummary,
} from '../../components/notifications/notificationUtils';
import {
  fetchNotificationSummary,
  fetchRecentNotifications,
  markNotificationAsRead,
} from '../../services/notificationService';
import { fetchStudyGoalsProgress } from '../../services/studyGoalService';
import {
  fetchOverallStudyProgress,
  fetchSubjectStudyProgress,
} from '../../services/studyProgressService';
import { endStudySession, fetchStudySessions } from '../../services/studySessionService';
import { fetchSyllabusTopics } from '../../services/syllabusService';
import type {
  AssignmentRow,
  ExamRow,
  NotificationsFeedRow,
  OverallStudyProgressRow,
  StudyGoalProgressRow,
  StudySessionRow,
  SubjectRow,
  SubjectStudyProgressRow,
  SyllabusTopicRow,
  TopicRevisionHistoryRow,
} from '../../types/database';

const SUGGESTED_PROMPTS = [
  'Outline a 7-day study schedule for two midterm exams',
  'Explain dynamic programming with a simple analogy',
  'Create a checklist for a group software engineering project',
];

const UPCOMING_ACTIONS: Record<'study-plan' | 'project', UpcomingActionInfo> = {
  'study-plan': {
    title: 'Create study plan',
    moduleName: 'Academic Management',
    moduleRoute: '/app/modules/study-planner',
    description:
      'Structured daily study blocks and semester timetable planning require the schedule and session tables planned for a future phase.',
    requiredTables: 'public.schedule_events, public.study_sessions',
  },
  project: {
    title: 'Create project',
    moduleName: 'Collaboration',
    moduleRoute: '/app/modules/projects',
    description:
      'Shared team project workspaces, task ownership, and collaborator access will launch with the Collaboration module.',
    requiredTables: 'public.projects, public.project_members',
  },
};

function getTimeGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatCurrentDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function DashboardHomePage() {
  useDocumentTitle('Dashboard');
  const { profile, user, profileLoading, profileError, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [pendingModal, setPendingModal] = useState<UpcomingActionInfo | null>(null);
  const [aiDraft, setAiDraft] = useState('');
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [examsLoading, setExamsLoading] = useState(true);
  const [examsError, setExamsError] = useState<string | null>(null);
  const [studySessions, setStudySessions] = useState<StudySessionRow[]>([]);
  const [revisions, setRevisions] = useState<TopicRevisionHistoryRow[]>([]);
  const [overallProgress, setOverallProgress] = useState<OverallStudyProgressRow | null>(null);
  const [subjectProgress, setSubjectProgress] = useState<SubjectStudyProgressRow[]>([]);
  const [topics, setTopics] = useState<SyllabusTopicRow[]>([]);
  const [studyLoading, setStudyLoading] = useState(true);
  const [studyError, setStudyError] = useState<string | null>(null);
  const [studyGoals, setStudyGoals] = useState<StudyGoalProgressRow[]>([]);
  const [goalsLoading, setGoalsLoading] = useState(true);
  const [goalsError, setGoalsError] = useState<string | null>(null);
  const [notificationSummary, setNotificationSummary] = useState<NormalizedNotificationSummary>(
    () => normalizeNotificationSummary(null),
  );
  const [recentNotifications, setRecentNotifications] = useState<NotificationsFeedRow[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [busyNotificationId, setBusyNotificationId] = useState<string | null>(null);
  const [pendingEndSession, setPendingEndSession] = useState<StudySessionRow | null>(null);
  const [completedSummarySession, setCompletedSummarySession] = useState<StudySessionRow | null>(
    null,
  );
  const [endingSession, setEndingSession] = useState(false);
  const [activeTeamsCount, setActiveTeamsCount] = useState(0);
  const [teamsLoading, setTeamsLoading] = useState(true);

  const loadAcademicSummary = useCallback(async () => {
    setAssignmentsLoading(true);
    setAssignmentsError(null);
    try {
      const [loadedAssignments, loadedSubjects] = await Promise.all([
        fetchAssignments(),
        fetchSubjects(),
      ]);
      setAssignments(loadedAssignments);
      setSubjects(loadedSubjects);
    } catch (err: unknown) {
      setAssignmentsError(
        err instanceof Error ? err.message : 'Could not load assignment summary.',
      );
    } finally {
      setAssignmentsLoading(false);
    }
  }, []);

  const loadExamSummary = useCallback(async () => {
    setExamsLoading(true);
    setExamsError(null);
    try {
      const loadedExams = await fetchExams();
      setExams(loadedExams);
    } catch (err: unknown) {
      setExamsError(err instanceof Error ? err.message : 'Could not load exams.');
    } finally {
      setExamsLoading(false);
    }
  }, []);

  const loadStudySummary = useCallback(async () => {
    setStudyLoading(true);
    setStudyError(null);
    try {
      const [loadedSessions, loadedRevisions, loadedOverall, loadedSubjectProgress, loadedTopics] =
        await Promise.all([
          fetchStudySessions(),
          fetchTopicRevisions(),
          fetchOverallStudyProgress(),
          fetchSubjectStudyProgress(),
          fetchSyllabusTopics(),
        ]);
      setStudySessions(loadedSessions);
      setRevisions(loadedRevisions);
      setOverallProgress(loadedOverall);
      setSubjectProgress(loadedSubjectProgress);
      setTopics(loadedTopics);
    } catch (err: unknown) {
      setStudyError(err instanceof Error ? err.message : 'Could not load study progress.');
    } finally {
      setStudyLoading(false);
    }
  }, []);

  const loadStudyGoals = useCallback(async () => {
    setGoalsLoading(true);
    setGoalsError(null);
    try {
      const loadedGoals = await fetchStudyGoalsProgress();
      setStudyGoals(loadedGoals);
    } catch (err: unknown) {
      setGoalsError(err instanceof Error ? err.message : 'Could not load study goals.');
    } finally {
      setGoalsLoading(false);
    }
  }, []);

  const loadNotificationsSummary = useCallback(async () => {
    setNotificationsLoading(true);
    setNotificationsError(null);
    try {
      const [summaryData, recentData] = await Promise.all([
        fetchNotificationSummary(),
        fetchRecentNotifications(5),
      ]);
      setNotificationSummary(summaryData);
      setRecentNotifications(recentData);
    } catch (err: unknown) {
      setNotificationsError(
        err instanceof Error ? err.message : 'Could not load notifications.',
      );
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  const handleDashboardMarkRead = useCallback(async (notification: NotificationsFeedRow) => {
    setBusyNotificationId(notification.notification_id);
    setNotificationsError(null);
    try {
      await markNotificationAsRead(notification.notification_id);
    } catch (err: unknown) {
      setNotificationsError(
        err instanceof Error ? err.message : 'Could not mark notification as read.',
      );
    } finally {
      setBusyNotificationId(null);
    }
  }, []);

  const loadTeamsSummary = useCallback(async () => {
    setTeamsLoading(true);
    try {
      const count = await fetchActiveTeamsCount();
      setActiveTeamsCount(count);
    } catch {
      setActiveTeamsCount(0);
    } finally {
      setTeamsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadAcademicSummary();
      void loadExamSummary();
      void loadStudySummary();
      void loadStudyGoals();
      void loadNotificationsSummary();
      void loadTeamsSummary();
    }
  }, [
    user,
    loadAcademicSummary,
    loadExamSummary,
    loadStudySummary,
    loadStudyGoals,
    loadNotificationsSummary,
    loadTeamsSummary,
  ]);

  useEffect(() => {
    if (!user) return;
    const handleNotificationsChanged = () => {
      void loadNotificationsSummary();
    };
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleNotificationsChanged);
    return () =>
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleNotificationsChanged);
  }, [user, loadNotificationsSummary]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRow>();
    for (const subject of subjects) {
      map.set(subject.id, subject);
    }
    return map;
  }, [subjects]);

  const topicMap = useMemo(() => {
    const map = new Map<string, SyllabusTopicRow>();
    for (const topic of topics) {
      map.set(topic.id, topic);
    }
    return map;
  }, [topics]);

  const studyAnalytics = useMemo(
    () => computeStudyAnalytics(studySessions, revisions),
    [studySessions, revisions],
  );

  const studyStreaks = useMemo(
    () => computeStudyStreaks(studySessions.filter((item) => item.ended_at !== null)),
    [studySessions],
  );

  const activeSubjectProgress = useMemo(
    () =>
      subjectProgress
        .filter((row) => !row.is_archived)
        .sort((a, b) => b.total_study_minutes - a.total_study_minutes)
        .slice(0, 5),
    [subjectProgress],
  );

  const activeStudySession = useMemo(
    () => studySessions.find((item) => item.ended_at === null) ?? null,
    [studySessions],
  );

  const recentStudySessions = useMemo(() => studySessions.slice(0, 5), [studySessions]);
  const recentRevisions = useMemo(() => revisions.slice(0, 3), [revisions]);

  const activeDashboardGoals = useMemo(
    () =>
      studyGoals
        .filter((goal) => goal.status === 'active')
        .sort((a, b) => (a.target_date ?? '9999-12-31').localeCompare(b.target_date ?? '9999-12-31'))
        .slice(0, 4),
    [studyGoals],
  );

  const recentlyCompletedGoals = useMemo(
    () =>
      studyGoals
        .filter((goal) => goal.status === 'completed')
        .sort(
          (a, b) =>
            new Date(b.completed_at ?? b.updated_at).getTime() -
            new Date(a.completed_at ?? a.updated_at).getTime(),
        )
        .slice(0, 3),
    [studyGoals],
  );

  const assignmentSummary = useMemo(
    () => computeAssignmentSummary(assignments),
    [assignments],
  );

  const examSummary = useMemo(() => computeExamSummary(exams), [exams]);

  const openAssignmentsCount = assignmentSummary.pending + assignmentSummary.inProgress;

  const upcomingDeadlines = useMemo(() => {
    const active = assignments.filter((item) => item.status !== 'completed');
    return sortAssignments(active, 'due_date').slice(0, 5);
  }, [assignments]);

  const now = useMemo(() => new Date(), []);

  const nextThreeExams = useMemo(() => {
    return exams
      .filter((item) => isExamUpcoming(item, now))
      .sort(compareExamsByDateTime)
      .slice(0, 3);
  }, [exams, now]);
  const greeting = getTimeGreeting(now);
  const formattedDate = formatCurrentDate(now);

  const displayName =
    profile?.full_name ||
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
    user?.email?.split('@')[0] ||
    'Student';
  const firstName = displayName.split(/\s+/)[0] || displayName;

  const academicLine = [profile?.course_or_department, profile?.year_of_study, profile?.college_name]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(' · ');

  const isProfileIncomplete =
    Boolean(profile) &&
    (!profile?.college_name || !profile?.course_or_department || !profile?.year_of_study);

  const pendingDetail = assignmentsLoading
    ? 'Loading...'
    : assignmentsError
      ? 'Unable to load'
      : assignmentSummary.overdue > 0
        ? `${assignmentSummary.overdue} overdue · ${assignmentSummary.inProgress} in progress`
        : assignmentSummary.inProgress > 0
          ? `${assignmentSummary.inProgress} in progress`
          : openAssignmentsCount === 0
            ? 'All caught up'
            : `${assignmentSummary.pending} pending`;

  const examDetail = examsLoading
    ? 'Loading...'
    : examsError
      ? 'Unable to load'
      : examSummary.nextExam
        ? `${examSummary.nextExam.title} · ${getExamCountdown(examSummary.nextExam, now).label}`
        : 'No upcoming exams';

  const overviewCards = [
    {
      label: 'Pending Assignments',
      value: assignmentsLoading ? '—' : String(openAssignmentsCount),
      detail: pendingDetail,
      icon: ClipboardList,
      route: '/app/modules/assignments',
    },
    {
      label: 'Upcoming Exams',
      value: examsLoading ? '—' : String(examSummary.upcoming),
      detail: examDetail,
      icon: BookOpenCheck,
      route: '/app/modules/exams',
    },
    {
      label: 'Active Projects',
      value: teamsLoading ? '—' : String(activeTeamsCount),
      detail: teamsLoading
        ? 'Loading...'
        : activeTeamsCount === 0
          ? 'No active teams yet'
          : `${activeTeamsCount} active ${activeTeamsCount === 1 ? 'team' : 'teams'}`,
      icon: Users,
      route: '/app/modules/projects',
    },
    {
      label: 'Study Progress',
      value: studyLoading
        ? '—'
        : studyError
          ? '—'
          : `${Math.round(overallProgress?.completion_percent ?? 0)}%`,
      detail: studyLoading
        ? 'Loading...'
        : studyError
          ? 'Unable to load'
          : overallProgress && overallProgress.total_topics > 0
            ? `${overallProgress.completed_topics} done · ${Math.max(0, overallProgress.total_topics - overallProgress.completed_topics)} left · ${overallProgress.active_subjects} active subj.`
            : `${overallProgress?.active_subjects ?? 0} active subjects · No topics yet`,
      icon: BarChart3,
      route: '/app/modules/study-sessions',
    },
  ];

  const handleConfirmEndSession = async (session: StudySessionRow) => {
    setEndingSession(true);
    setStudyError(null);
    try {
      const completed = await endStudySession(session.id);
      setPendingEndSession(null);
      setCompletedSummarySession(completed);
      await loadStudySummary();
    } catch (err: unknown) {
      setStudyError(err instanceof Error ? err.message : 'Unable to end study session.');
      setPendingEndSession(null);
    } finally {
      setEndingSession(false);
    }
  };

  const handleOpenCreateAssignment = () => {
    navigate('/app/modules/assignments', { state: { openCreate: true } });
  };

  const handleOpenCreateExam = () => {
    navigate('/app/modules/exams', { state: { openCreate: true } });
  };

  const handleAssistantSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = aiDraft.trim();
    navigate('/app/assistant', {
      state: trimmed ? { initialPrompt: trimmed } : undefined,
    });
  };

  const openSuggestedPrompt = (text: string) => {
    navigate('/app/assistant', { state: { initialPrompt: text } });
  };

  return (
    <DashboardShell title="Dashboard">
      {profileLoading && !profile ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-8">
          {/* Personalized Header / Greeting */}
          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                {formattedDate}
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                {greeting}, {firstName}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Ready to make today productive?
              </p>
              {academicLine && (
                <p className="pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {academicLine}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenCreateAssignment}
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-3.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add assignment
              </button>
              <Link
                to="/app/assistant"
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                Open AI Assistant
              </Link>
            </div>
          </section>

          {profileError && (
            <AlertBanner variant="warning" title="Profile could not be loaded">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{profileError}</span>
                <button
                  type="button"
                  onClick={() => void refreshProfile()}
                  className="text-xs font-semibold underline hover:no-underline"
                >
                  Retry
                </button>
              </div>
            </AlertBanner>
          )}

          {isProfileIncomplete && (
            <section className="flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:p-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <User className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Complete your student profile
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Add your college, course or department, and year of study to personalize your dashboard.
                  </p>
                </div>
              </div>
              <Link
                to="/app/profile"
                className="inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                Update profile
              </Link>
            </section>
          )}

          {activeStudySession && (
            <ActiveSessionCard
              session={activeStudySession}
              subject={subjectMap.get(activeStudySession.subject_id)}
              topic={
                activeStudySession.topic_id
                  ? topicMap.get(activeStudySession.topic_id)
                  : undefined
              }
              ending={endingSession}
              compact
              onEndSession={(session) => setPendingEndSession(session)}
            />
          )}

          {/* A. Overview Cards */}
          <section aria-label="Academic overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {overviewCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.label}
                  to={card.route}
                  className="group rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {card.label}
                    </span>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-4 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-slate-950 tabular-nums dark:text-white">
                    {card.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {card.detail}
                  </p>
                </Link>
              );
            })}
          </section>

          {/* D. Quick Actions */}
          <section aria-label="Quick actions" className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quick actions
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <button
                type="button"
                onClick={handleOpenCreateAssignment}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <Plus className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span className="truncate">Add Assignment</span>
              </button>

              <button
                type="button"
                onClick={() => setPendingModal(UPCOMING_ACTIONS['study-plan'])}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <CalendarDays className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
                <span className="truncate">Create Study Plan</span>
              </button>

              <button
                type="button"
                onClick={handleOpenCreateExam}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <BookOpenCheck className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span className="truncate">Add Exam</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/app/modules/projects', { state: { openCreate: true } })}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <FolderPlus className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
                <span className="truncate">Create Project</span>
              </button>

              <Link
                to="/app/assistant"
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <MessageSquare className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400" aria-hidden="true" />
                <span className="truncate">Open AI Assistant</span>
              </Link>
            </div>
          </section>

          {/* B. Today's Schedule + C. Upcoming Deadlines */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Today&apos;s Schedule
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Daily lectures, labs, and focused study blocks
                  </p>
                </div>
                <Link
                  to="/app/modules/study-planner"
                  className="whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  View module plan
                </Link>
              </div>

              <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <Clock className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-4 text-sm font-medium text-slate-900 dark:text-slate-100">
                  No scheduled activities for today
                </p>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Once the Academic Management module and schedule tables are enabled, your daily timetable and study blocks will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => setPendingModal(UPCOMING_ACTIONS['study-plan'])}
                  className="mt-5 inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  Create study plan
                </button>
              </div>
            </section>

            <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Upcoming Deadlines
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Assignments ordered by earliest due date
                  </p>
                </div>
                <Link
                  to="/app/modules/assignments"
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {assignmentsLoading ? (
                <div className="flex flex-1 flex-col justify-center gap-3 py-6">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={index}
                      className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
                    />
                  ))}
                </div>
              ) : assignmentsError ? (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <p className="text-xs text-red-700 dark:text-red-400">{assignmentsError}</p>
                  <button
                    type="button"
                    onClick={() => void loadAcademicSummary()}
                    className="mt-3 text-xs font-semibold text-blue-700 underline hover:no-underline dark:text-blue-400"
                  >
                    Retry
                  </button>
                </div>
              ) : upcomingDeadlines.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    <ClipboardList className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-4 text-sm font-medium text-slate-900 dark:text-slate-100">
                    No active deadlines
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Add your assignments to track due dates, priorities, and completion progress here.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenCreateAssignment}
                    className="mt-5 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add assignment
                  </button>
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                  {upcomingDeadlines.map((assignment) => {
                    const subject = assignment.subject_id
                      ? subjectMap.get(assignment.subject_id)
                      : undefined;
                    const deadline = getDeadlineInfo(assignment, now);
                    const overdue = isAssignmentOverdue(assignment, now);

                    return (
                      <li key={assignment.id} className="py-2.5 first:pt-1 last:pb-0">
                        <Link
                          to="/app/modules/assignments"
                          state={{ viewAssignmentId: assignment.id }}
                          className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {assignment.title}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {subject ? (
                                <>
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                                    style={{ backgroundColor: subject.color ?? '#64748B' }}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{subject.name}</span>
                                </>
                              ) : (
                                <span>No subject</span>
                              )}
                            </p>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${deadline.textClass}`}
                          >
                            {overdue && (
                              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {deadline.label}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Upcoming Exams (Next 3 Scheduled) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                  Upcoming Exams
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Your next 3 scheduled examinations
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleOpenCreateExam}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Exam
                </button>
                <Link
                  to="/app/modules/exams"
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {examsLoading ? (
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-24 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
                  />
                ))}
              </div>
            ) : examsError ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-xs text-red-700 dark:text-red-400">{examsError}</p>
                <button
                  type="button"
                  onClick={() => void loadExamSummary()}
                  className="mt-3 text-xs font-semibold text-blue-700 underline hover:no-underline dark:text-blue-400"
                >
                  Retry
                </button>
              </div>
            ) : nextThreeExams.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
                  No upcoming exams scheduled
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Schedule your midterms, finals, or quizzes to track countdowns and linked syllabus topics.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {nextThreeExams.map((exam) => {
                  const subject = exam.subject_id ? subjectMap.get(exam.subject_id) : undefined;
                  return (
                    <Link
                      key={exam.id}
                      to="/app/modules/exams"
                      state={{ viewExamId: exam.id }}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-800/50"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <ExamTypeBadge examType={exam.exam_type} />
                          <ExamCountdown exam={exam} now={now} variant="badge" />
                        </div>
                        <p className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                          {exam.title}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          {subject ? (
                            <>
                              <span
                                className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                                style={{ backgroundColor: subject.color ?? '#64748B' }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{subject.name}</span>
                            </>
                          ) : (
                            <span>No subject</span>
                          )}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums text-slate-700 dark:text-slate-300">
                          {formatExamDateShort(exam.exam_date, now.getFullYear())}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* E. Study Activity + F. AI Assistant Preview */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Study Activity
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Last 7 days recorded study time
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {studyLoading ? '—' : `${studyStreaks.currentStreak}d streak`}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Today:{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {studyLoading ? '—' : formatDurationMinutes(studyAnalytics.todayMinutes)}
                    </span>
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Week:{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {studyLoading ? '—' : formatHours(studyAnalytics.thisWeekMinutes)}
                    </span>
                  </span>
                  <Link
                    to="/app/modules/study-analytics"
                    className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Analytics
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {studyError ? (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <p className="text-xs text-red-700 dark:text-red-400">{studyError}</p>
                  <button
                    type="button"
                    onClick={() => void loadStudySummary()}
                    className="mt-3 text-xs font-semibold text-blue-700 underline hover:no-underline dark:text-blue-400"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="mt-6 flex flex-1 flex-col justify-between gap-6">
                  {(() => {
                    const maxMinutes = Math.max(
                      1,
                      ...studyAnalytics.daily7.map((item) => item.minutes),
                    );
                    const total7 = studyAnalytics.daily7.reduce((sum, item) => sum + item.minutes, 0);
                    return (
                      <>
                        <div
                          role="img"
                          aria-label={`Weekly study activity chart showing ${formatDurationMinutes(total7)} recorded over the last 7 days`}
                          className="grid h-36 grid-cols-7 items-end gap-3 border-b border-dashed border-slate-200 pb-3 dark:border-slate-800"
                        >
                          {studyAnalytics.daily7.map((day) => {
                            const heightPct =
                              day.minutes > 0
                                ? Math.max(10, Math.round((day.minutes / maxMinutes) * 100))
                                : 0;
                            return (
                              <div
                                key={day.dateKey}
                                title={`${day.label}: ${formatDurationMinutes(day.minutes)}`}
                                className="flex h-full flex-col items-center justify-end gap-1.5"
                              >
                                <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                  {day.minutes > 0 ? formatDurationMinutes(day.minutes) : '0m'}
                                </span>
                                <div className="flex w-full flex-1 items-end justify-center">
                                  <div
                                    className={`w-full max-w-[36px] rounded-t-sm transition-all ${
                                      day.minutes > 0
                                        ? 'bg-blue-600 dark:bg-blue-500'
                                        : 'bg-slate-200 dark:bg-slate-800'
                                    }`}
                                    style={{ height: day.minutes > 0 ? `${heightPct}%` : '6px' }}
                                  />
                                </div>
                                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                  {day.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {total7 === 0
                            ? 'No completed study sessions recorded in the last 7 days. Start a session in Study Sessions to populate your chart.'
                            : `${studyAnalytics.completedCount} completed ${
                                studyAnalytics.completedCount === 1 ? 'session' : 'sessions'
                              } overall · Avg ${formatDurationMinutes(
                                studyAnalytics.averageSessionMinutes,
                              )} per session.`}
                        </p>
                      </>
                    );
                  })()}
                </div>
              )}
            </section>

            <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950">
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                      AI Assistant
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Server-side Gemini integration
                    </p>
                  </div>
                </div>
                <Link
                  to="/app/assistant"
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  Open
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
                <div className="space-y-3">
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Hi {firstName}, enter a coursework question below or pick a starting prompt to open the AI Assistant workspace.
                  </p>
                  <div className="space-y-1.5">
                    {SUGGESTED_PROMPTS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => openSuggestedPrompt(item)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
                      >
                        <span className="truncate">{item}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleAssistantSubmit} className="flex items-center gap-2">
                  <label htmlFor="dashboard-ai-input" className="sr-only">
                    Ask the StudentOS AI Assistant
                  </label>
                  <input
                    id="dashboard-ai-input"
                    type="text"
                    value={aiDraft}
                    onChange={(e) => setAiDraft(e.target.value)}
                    placeholder="Ask a study question..."
                    className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  <button
                    type="submit"
                    aria-label="Open prompt in AI Assistant"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              </div>
            </section>
          </div>

          {/* Recent Study Activity + Recent Revisions */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Recent Study Activity
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Your 5 most recent study sessions
                  </p>
                </div>
                <Link
                  to="/app/modules/study-sessions"
                  state={{ tab: 'history' }}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {studyLoading ? (
                <div className="mt-4 space-y-2.5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={index}
                      className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
                    />
                  ))}
                </div>
              ) : recentStudySessions.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    No study sessions recorded yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Track your study time to build a real history of focus sessions.
                  </p>
                  <Link
                    to="/app/modules/study-sessions"
                    state={{ openStart: true }}
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Start Studying
                  </Link>
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                  {recentStudySessions.map((session) => {
                    const subject = subjectMap.get(session.subject_id);
                    const typeMeta = getSessionTypeMeta(session.session_type);
                    return (
                      <li key={session.id} className="py-2.5 first:pt-1 last:pb-0">
                        <Link
                          to="/app/modules/study-sessions"
                          state={{ tab: session.ended_at ? 'history' : 'active' }}
                          className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {session.title}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              {subject && (
                                <span
                                  className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                                  style={{ backgroundColor: subject.color ?? '#64748B' }}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{subject?.name ?? 'Unknown'}</span>
                              <span>· {typeMeta.label}</span>
                              <span className="tabular-nums">
                                · {formatStudyDateTime(session.started_at)}
                              </span>
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {session.ended_at
                              ? formatDurationMinutes(session.duration_minutes)
                              : 'Active'}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Recent Revisions
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Your 3 most recent topic revisions
                  </p>
                </div>
                <Link
                  to="/app/modules/study-sessions"
                  state={{ tab: 'revisions' }}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {studyLoading ? (
                <div className="mt-4 space-y-2.5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={index}
                      className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
                    />
                  ))}
                </div>
              ) : recentRevisions.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    No revisions logged yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Log syllabus topic revisions to track your review frequency.
                  </p>
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                  {recentRevisions.map((revision) => {
                    const topic = topicMap.get(revision.topic_id);
                    const subject = subjectMap.get(revision.subject_id);
                    return (
                      <li key={revision.id} className="py-2.5 first:pt-1 last:pb-0">
                        <Link
                          to="/app/modules/study-sessions"
                          state={{ tab: 'revisions' }}
                          className="flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {topic?.title ?? 'Syllabus topic'}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {subject?.name ?? 'Unknown'} ·{' '}
                              {formatStudyDateTime(revision.revised_at)}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                            #{revision.revision_number}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Subject Progress Overview */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                  Subject Progress Overview
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Active subjects ranked by recorded study time and syllabus completion
                </p>
              </div>
              <Link
                to="/app/modules/study-analytics"
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                Full analytics
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {studyLoading ? (
              <div className="mt-4 space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
                  />
                ))}
              </div>
            ) : activeSubjectProgress.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No active subjects yet. Add subjects in Academic Management to track progress here.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {activeSubjectProgress.map((row) => {
                  const pct = Math.max(0, Math.min(100, Math.round(row.completion_percent)));
                  const color = row.subject_color ?? '#2563EB';
                  return (
                    <div
                      key={row.subject_id}
                      className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                            style={{ backgroundColor: color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{row.subject_name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{formatHours(row.total_study_minutes)} studied</span>
                        <span>
                          {row.completed_topics} / {row.total_topics} topics
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Study Goals Overview */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                  <Target className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                    Study Goals
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Active targets, upcoming goal deadlines, and recent completions
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Link
                  to="/app/modules/study-goals"
                  state={{ openCreate: true }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-700 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Quick Add Goal
                </Link>
                <Link
                  to="/app/modules/study-goals"
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  View all
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {goalsLoading ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {Array.from({ length: 2 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-20 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
                  />
                ))}
              </div>
            ) : goalsError ? (
              <div className="mt-4">
                <AlertBanner variant="error">{goalsError}</AlertBanner>
              </div>
            ) : activeDashboardGoals.length === 0 && recentlyCompletedGoals.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No study goals created yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Set measurable targets for hours, sessions, topics, or revisions to track momentum here.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid gap-6 lg:grid-cols-12">
                {/* Active Goals & Upcoming Deadlines */}
                <div className="space-y-3 lg:col-span-8">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Active goals ({activeDashboardGoals.length})
                  </p>
                  {activeDashboardGoals.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      No active goals right now. Use Quick Add Goal to start a new target.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {activeDashboardGoals.map((goal) => {
                        const pct = Math.max(0, Math.min(100, Number(goal.progress_percent) || 0));
                        const deadline = getGoalDeadlineInfo(goal, now);
                        const isOverdue = deadline.isOverdue && !goal.is_target_reached;
                        return (
                          <Link
                            key={goal.goal_id}
                            to="/app/modules/study-goals"
                            state={{ viewGoalId: goal.goal_id }}
                            className={`space-y-2 rounded-lg border p-3.5 transition-colors hover:border-slate-300 dark:hover:border-slate-700 ${
                              isOverdue
                                ? 'border-red-200 bg-red-50/40 dark:border-red-900/60 dark:bg-red-950/20'
                                : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                                {goal.title}
                              </p>
                              <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                                {formatGoalNumber(pct)}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  isOverdue
                                    ? 'bg-red-600 dark:bg-red-500'
                                    : 'bg-blue-600 dark:bg-blue-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                              <span className="truncate text-slate-500 dark:text-slate-400">
                                {formatGoalNumber(goal.current_value)} /{' '}
                                {formatGoalNumber(goal.target_value)} {goal.unit}
                              </span>
                              <span
                                className={`shrink-0 ${
                                  isOverdue
                                    ? 'font-medium text-red-700 dark:text-red-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {deadline.label}
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Recently Completed */}
                <div className="space-y-3 lg:col-span-4">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Recently completed ({recentlyCompletedGoals.length})
                  </p>
                  {recentlyCompletedGoals.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      Completed goals will appear here as you finish them.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/60">
                      {recentlyCompletedGoals.map((goal) => (
                        <li key={goal.goal_id}>
                          <Link
                            to="/app/modules/study-goals"
                            state={{ viewGoalId: goal.goal_id }}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-900/70"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                                {goal.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {goal.completed_at
                                  ? `Completed ${new Date(goal.completed_at).toLocaleDateString()}`
                                  : formatGoalDate(goal.target_date)}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                              Done
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Notifications Overview */}
          <DashboardNotificationsCard
            summary={notificationSummary}
            notifications={recentNotifications}
            loading={notificationsLoading}
            error={notificationsError}
            busyId={busyNotificationId}
            onMarkRead={(item) => void handleDashboardMarkRead(item)}
          />
        </div>
      )}

      <EndSessionDialog
        pendingSession={pendingEndSession}
        completedSession={completedSummarySession}
        subjectMap={subjectMap}
        topicMap={topicMap}
        ending={endingSession}
        onConfirmEnd={(session) => void handleConfirmEndSession(session)}
        onClose={() => {
          setPendingEndSession(null);
          setCompletedSummarySession(null);
        }}
      />

      <UpcomingModuleModal action={pendingModal} onClose={() => setPendingModal(null)} />
    </DashboardShell>
  );
}

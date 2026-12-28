import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  History,
  LayoutGrid,
  Play,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { ConfirmDeleteDialog } from '../../components/academic/ConfirmDeleteDialog';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { ActiveSessionCard } from '../../components/study/ActiveSessionCard';
import { EndSessionDialog } from '../../components/study/EndSessionDialog';
import { ExamProgressCards } from '../../components/study/ExamProgressCards';
import { RevisionHistoryList } from '../../components/study/RevisionHistoryList';
import { RevisionModal } from '../../components/study/RevisionModal';
import { SessionDetailModal } from '../../components/study/SessionDetailModal';
import { SessionHistoryList } from '../../components/study/SessionHistoryList';
import { StartSessionModal } from '../../components/study/StartSessionModal';
import { StudySkeleton } from '../../components/study/StudySkeleton';
import { StudyStatisticsCards } from '../../components/study/StudyStatisticsCards';
import { StudyTimeChart } from '../../components/study/StudyTimeChart';
import { SubjectProgressCards } from '../../components/study/SubjectProgressCards';
import {
  computeStudyAnalytics,
  formatDurationMinutes,
  formatStudyDateTime,
  getSessionTypeMeta,
} from '../../components/study/studyUtils';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { fetchSubjects } from '../../services/academicService';
import {
  createTopicRevision,
  deleteTopicRevision,
  fetchTopicRevisions,
  updateTopicRevision,
  type CreateTopicRevisionInput,
  type UpdateTopicRevisionInput,
} from '../../services/revisionService';
import {
  fetchExamPreparationProgress,
  fetchOverallStudyProgress,
  fetchSubjectStudyProgress,
} from '../../services/studyProgressService';
import {
  createStudySession,
  deleteStudySession,
  endStudySession,
  fetchActiveStudySessions,
  fetchStudySessions,
  updateStudySession,
  type CreateStudySessionInput,
  type UpdateStudySessionInput,
} from '../../services/studySessionService';
import { fetchSyllabusTopics } from '../../services/syllabusService';
import type {
  ExamPreparationProgressRow,
  OverallStudyProgressRow,
  StudySessionRow,
  SubjectRow,
  SubjectStudyProgressRow,
  SyllabusTopicRow,
  TopicRevisionHistoryRow,
} from '../../types/database';

type TabKey = 'overview' | 'active' | 'history' | 'revisions' | 'statistics';

interface LocationState {
  tab?: TabKey;
  openStart?: boolean;
}

const TABS: Array<{ key: TabKey; label: string; icon: typeof LayoutGrid }> = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'active', label: 'Active Session', icon: Activity },
  { key: 'history', label: 'Session History', icon: Clock },
  { key: 'revisions', label: 'Revision History', icon: History },
  { key: 'statistics', label: 'Study Statistics', icon: BarChart3 },
];

export function StudySessionsPage() {
  useDocumentTitle('Study Sessions');
  const { user } = useAuth();
  const location = useLocation();
  const locationState = (location.state as LocationState | null) ?? null;

  const [activeTab, setActiveTab] = useState<TabKey>(locationState?.tab ?? 'overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [sessions, setSessions] = useState<StudySessionRow[]>([]);
  const [activeSessions, setActiveSessions] = useState<StudySessionRow[]>([]);
  const [revisions, setRevisions] = useState<TopicRevisionHistoryRow[]>([]);
  const [subjectProgress, setSubjectProgress] = useState<SubjectStudyProgressRow[]>([]);
  const [examProgress, setExamProgress] = useState<ExamPreparationProgressRow[]>([]);
  const [overallProgress, setOverallProgress] = useState<OverallStudyProgressRow | null>(null);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [topics, setTopics] = useState<SyllabusTopicRow[]>([]);

  // Modals & action state
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [pendingEndSession, setPendingEndSession] = useState<StudySessionRow | null>(null);
  const [completedSummarySession, setCompletedSummarySession] = useState<StudySessionRow | null>(
    null,
  );
  const [endingSession, setEndingSession] = useState(false);

  const [detailSession, setDetailSession] = useState<StudySessionRow | null>(null);
  const [detailInitialEdit, setDetailInitialEdit] = useState(false);
  const [savingSession, setSavingSession] = useState(false);
  const [deleteSessionTarget, setDeleteSessionTarget] = useState<StudySessionRow | null>(null);
  const [deletingSession, setDeletingSession] = useState(false);

  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [editingRevision, setEditingRevision] = useState<TopicRevisionHistoryRow | null>(null);
  const [savingRevision, setSavingRevision] = useState(false);
  const [deleteRevisionTarget, setDeleteRevisionTarget] =
    useState<TopicRevisionHistoryRow | null>(null);
  const [deletingRevision, setDeletingRevision] = useState(false);

  const loadWorkspace = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [
        loadedSessions,
        loadedActive,
        loadedRevisions,
        loadedSubjectProgress,
        loadedExamProgress,
        loadedOverall,
        loadedSubjects,
        loadedTopics,
      ] = await Promise.all([
        fetchStudySessions(),
        fetchActiveStudySessions(),
        fetchTopicRevisions(),
        fetchSubjectStudyProgress(),
        fetchExamPreparationProgress(),
        fetchOverallStudyProgress(),
        fetchSubjects(),
        fetchSyllabusTopics(),
      ]);

      setSessions(loadedSessions);
      setActiveSessions(loadedActive);
      setRevisions(loadedRevisions);
      setSubjectProgress(loadedSubjectProgress);
      setExamProgress(loadedExamProgress);
      setOverallProgress(loadedOverall);
      setSubjects(loadedSubjects);
      setTopics(loadedTopics);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load study workspace data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadWorkspace(false);
    }
  }, [user, loadWorkspace]);

  useEffect(() => {
    if (locationState?.tab) {
      setActiveTab(locationState.tab);
    }
    if (locationState?.openStart && !loading) {
      if (activeSessions.length > 0) {
        setActiveTab('active');
      } else {
        setStartModalOpen(true);
      }
      window.history.replaceState({}, '');
    }
  }, [locationState, loading, activeSessions.length]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRow>();
    for (const subject of subjects) map.set(subject.id, subject);
    return map;
  }, [subjects]);

  const topicMap = useMemo(() => {
    const map = new Map<string, SyllabusTopicRow>();
    for (const topic of topics) map.set(topic.id, topic);
    return map;
  }, [topics]);

  const analytics = useMemo(
    () => computeStudyAnalytics(sessions, revisions),
    [sessions, revisions],
  );

  const primaryActiveSession = activeSessions[0] ?? null;

  const recentSessions = useMemo(() => sessions.slice(0, 5), [sessions]);
  const recentRevisions = useMemo(() => revisions.slice(0, 3), [revisions]);

  const handleStartSession = async (input: CreateStudySessionInput) => {
    setStarting(true);
    setNotice(null);
    try {
      await createStudySession(input);
      setStartModalOpen(false);
      setActiveTab('active');
      setNotice('Study session started. Your timer is now synced to the database.');
      await loadWorkspace(true);
    } finally {
      setStarting(false);
    }
  };

  const handleConfirmEndSession = async (session: StudySessionRow) => {
    setEndingSession(true);
    setError(null);
    setNotice(null);
    try {
      const completed = await endStudySession(session.id);
      setPendingEndSession(null);
      setDetailSession(null);
      setCompletedSummarySession(completed);
      await loadWorkspace(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to end study session.');
      setPendingEndSession(null);
    } finally {
      setEndingSession(false);
    }
  };

  const handleSaveSession = async (sessionId: string, input: UpdateStudySessionInput) => {
    setSavingSession(true);
    setNotice(null);
    try {
      const updated = await updateStudySession(sessionId, input);
      setDetailSession(updated);
      setNotice('Session details updated.');
      await loadWorkspace(true);
    } finally {
      setSavingSession(false);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteSessionTarget) return;
    setDeletingSession(true);
    setError(null);
    setNotice(null);
    try {
      await deleteStudySession(deleteSessionTarget.id);
      setDeleteSessionTarget(null);
      setDetailSession(null);
      setNotice('Study session deleted.');
      await loadWorkspace(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete study session.');
    } finally {
      setDeletingSession(false);
    }
  };

  const handleCreateRevision = async (input: CreateTopicRevisionInput) => {
    setSavingRevision(true);
    setNotice(null);
    try {
      await createTopicRevision(input);
      setRevisionModalOpen(false);
      setNotice('Revision entry recorded.');
      await loadWorkspace(true);
    } finally {
      setSavingRevision(false);
    }
  };

  const handleUpdateRevision = async (revisionId: string, input: UpdateTopicRevisionInput) => {
    setSavingRevision(true);
    setNotice(null);
    try {
      await updateTopicRevision(revisionId, input);
      setRevisionModalOpen(false);
      setEditingRevision(null);
      setNotice('Revision entry updated.');
      await loadWorkspace(true);
    } finally {
      setSavingRevision(false);
    }
  };

  const handleConfirmDeleteRevision = async () => {
    if (!deleteRevisionTarget) return;
    setDeletingRevision(true);
    setError(null);
    setNotice(null);
    try {
      await deleteTopicRevision(deleteRevisionTarget.id);
      setDeleteRevisionTarget(null);
      setNotice('Revision entry deleted.');
      await loadWorkspace(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete revision entry.');
    } finally {
      setDeletingRevision(false);
    }
  };

  const openStartOrActive = () => {
    if (primaryActiveSession) {
      setActiveTab('active');
    } else {
      setStartModalOpen(true);
    }
  };

  return (
    <DashboardShell title="Study Sessions">
      <div className="space-y-6">
        {/* Page Header */}
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              Study Sessions
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Track live study sessions, review revision history, and monitor real academic progress.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadWorkspace(true)}
              aria-label="Refresh study data"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingRevision(null);
                setRevisionModalOpen(true);
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Log Revision
            </button>

            <button
              type="button"
              onClick={openStartOrActive}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {primaryActiveSession ? (
                <>
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  View Active Session
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Start Studying
                </>
              )}
            </button>
          </div>
        </section>

        {error && (
          <AlertBanner variant="error" title="Could not complete request">
            {error}
          </AlertBanner>
        )}

        {notice && (
          <AlertBanner variant="success">
            <div className="flex items-center justify-between gap-3">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs font-semibold underline hover:no-underline"
              >
                Dismiss
              </button>
            </div>
          </AlertBanner>
        )}

        {/* Workspace Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Study session workspace sections"
          className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            const badge =
              tab.key === 'active' && activeSessions.length > 0 ? activeSessions.length : null;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
                {badge !== null && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 font-mono text-[10px] font-semibold text-white">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Workspace Content */}
        {loading ? (
          <StudySkeleton />
        ) : (
          <div className="space-y-8">
            {activeTab === 'overview' && (
              <>
                {primaryActiveSession && (
                  <ActiveSessionCard
                    session={primaryActiveSession}
                    subject={subjectMap.get(primaryActiveSession.subject_id)}
                    topic={
                      primaryActiveSession.topic_id
                        ? topicMap.get(primaryActiveSession.topic_id)
                        : undefined
                    }
                    ending={endingSession}
                    onEndSession={(session) => setPendingEndSession(session)}
                  />
                )}

                <StudyStatisticsCards
                  overall={overallProgress}
                  analytics={analytics}
                  totalRevisionsFallback={revisions.length}
                />

                {/* Recent Activity & Recent Revisions */}
                <div className="grid gap-6 lg:grid-cols-12">
                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
                      <div>
                        <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                          Recent Study Sessions
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Your latest recorded study sessions
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('history')}
                        className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        View history
                      </button>
                    </div>

                    {recentSessions.length === 0 ? (
                      <div className="py-10 text-center">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          No study sessions yet
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Click &ldquo;Start Studying&rdquo; to log your first session.
                        </p>
                      </div>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                        {recentSessions.map((session) => {
                          const subject = subjectMap.get(session.subject_id);
                          const typeMeta = getSessionTypeMeta(session.session_type);
                          return (
                            <li key={session.id} className="py-3 first:pt-1 last:pb-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailInitialEdit(false);
                                  setDetailSession(session);
                                }}
                                className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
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
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
                      <div>
                        <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                          Recent Revisions
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Latest 3 topic revision logs
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('revisions')}
                        className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        View all
                      </button>
                    </div>

                    {recentRevisions.length === 0 ? (
                      <div className="py-10 text-center">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          No revisions logged yet
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Record topic revisions to keep track of recall passes.
                        </p>
                      </div>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                        {recentRevisions.map((revision) => {
                          const topic = topicMap.get(revision.topic_id);
                          const subject = subjectMap.get(revision.subject_id);
                          return (
                            <li key={revision.id} className="py-3 first:pt-1 last:pb-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                    {topic?.title ?? 'Syllabus topic'}
                                  </p>
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    {subject?.name ?? 'Unknown'} ·{' '}
                                    {formatStudyDateTime(revision.revised_at)}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                                  #{revision.revision_number}
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </div>

                <SubjectProgressCards rows={subjectProgress} />
                <ExamProgressCards rows={examProgress} subjectMap={subjectMap} />
              </>
            )}

            {activeTab === 'active' && (
              <div className="space-y-4">
                {activeSessions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      <Play className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
                      No active study session
                    </h3>
                    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      Start a live study session linked to a subject and optional syllabus topic. Your timer stays synced to PostgreSQL across page reloads.
                    </p>
                    <button
                      type="button"
                      onClick={() => setStartModalOpen(true)}
                      className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      Start Studying
                    </button>
                  </div>
                ) : (
                  activeSessions.map((session) => (
                    <ActiveSessionCard
                      key={session.id}
                      session={session}
                      subject={subjectMap.get(session.subject_id)}
                      topic={session.topic_id ? topicMap.get(session.topic_id) : undefined}
                      ending={endingSession}
                      onEndSession={(target) => setPendingEndSession(target)}
                    />
                  ))
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <SessionHistoryList
                sessions={sessions}
                subjects={subjects}
                subjectMap={subjectMap}
                topicMap={topicMap}
                onView={(session) => {
                  setDetailInitialEdit(false);
                  setDetailSession(session);
                }}
                onEdit={(session) => {
                  setDetailInitialEdit(true);
                  setDetailSession(session);
                }}
                onDelete={(session) => setDeleteSessionTarget(session)}
              />
            )}

            {activeTab === 'revisions' && (
              <RevisionHistoryList
                revisions={revisions}
                subjects={subjects}
                subjectMap={subjectMap}
                topicMap={topicMap}
                onAdd={() => {
                  setEditingRevision(null);
                  setRevisionModalOpen(true);
                }}
                onEdit={(revision) => {
                  setEditingRevision(revision);
                  setRevisionModalOpen(true);
                }}
                onDelete={(revision) => setDeleteRevisionTarget(revision)}
              />
            )}

            {activeTab === 'statistics' && (
              <div className="space-y-8">
                <StudyStatisticsCards
                  overall={overallProgress}
                  analytics={analytics}
                  totalRevisionsFallback={revisions.length}
                />
                <StudyTimeChart
                  analytics={analytics}
                  subjectMap={subjectMap}
                  totalRevisions={overallProgress?.total_revisions ?? revisions.length}
                />
                <SubjectProgressCards rows={subjectProgress} />
                <ExamProgressCards rows={examProgress} subjectMap={subjectMap} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <StartSessionModal
        open={startModalOpen}
        subjects={subjects}
        topics={topics}
        hasActiveSession={Boolean(primaryActiveSession)}
        activeSessionTitle={primaryActiveSession?.title}
        submitting={starting}
        onClose={() => setStartModalOpen(false)}
        onStart={handleStartSession}
      />

      <EndSessionDialog
        pendingSession={pendingEndSession}
        completedSession={completedSummarySession}
        subjectMap={subjectMap}
        topicMap={topicMap}
        ending={endingSession}
        onConfirmEnd={handleConfirmEndSession}
        onClose={() => {
          setPendingEndSession(null);
          setCompletedSummarySession(null);
        }}
      />

      <SessionDetailModal
        session={detailSession}
        subject={detailSession ? subjectMap.get(detailSession.subject_id) : undefined}
        topic={
          detailSession?.topic_id ? topicMap.get(detailSession.topic_id) : undefined
        }
        initialEditing={detailInitialEdit}
        saving={savingSession}
        onClose={() => setDetailSession(null)}
        onSave={handleSaveSession}
        onRequestEnd={(session) => {
          setDetailSession(null);
          setPendingEndSession(session);
        }}
        onRequestDelete={(session) => setDeleteSessionTarget(session)}
      />

      <RevisionModal
        open={revisionModalOpen}
        editingRevision={editingRevision}
        subjects={subjects}
        topics={topics}
        submitting={savingRevision}
        onClose={() => {
          setRevisionModalOpen(false);
          setEditingRevision(null);
        }}
        onCreate={handleCreateRevision}
        onUpdate={handleUpdateRevision}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteSessionTarget)}
        title="Delete Study Session"
        description={`Are you sure you want to permanently delete "${deleteSessionTarget?.title ?? ''}"? Your study time totals and subject statistics will update automatically.`}
        confirmLabel="Delete Session"
        loading={deletingSession}
        onConfirm={() => void handleConfirmDeleteSession()}
        onCancel={() => !deletingSession && setDeleteSessionTarget(null)}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteRevisionTarget)}
        title="Delete Revision Entry"
        description={`Are you sure you want to delete revision #${deleteRevisionTarget?.revision_number ?? ''}? This cannot be undone.`}
        confirmLabel="Delete Revision"
        loading={deletingRevision}
        onConfirm={() => void handleConfirmDeleteRevision()}
        onCancel={() => !deletingRevision && setDeleteRevisionTarget(null)}
      />
    </DashboardShell>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Play, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { AnalyticsSkeleton } from '../../components/study-analytics/AnalyticsSkeleton';
import { AnalyticsSummaryCards } from '../../components/study-analytics/AnalyticsSummaryCards';
import {
  ANALYTICS_RANGE_OPTIONS,
  computeFullStudyAnalytics,
  type AnalyticsDateRange,
} from '../../components/study-analytics/analyticsUtils';
import { ExamReadinessPanel } from '../../components/study-analytics/ExamReadinessPanel';
import { RevisionIntelligencePanel } from '../../components/study-analytics/RevisionIntelligencePanel';
import { StudyActivityCharts } from '../../components/study-analytics/StudyActivityCharts';
import { StudyInsightsPanel } from '../../components/study-analytics/StudyInsightsPanel';
import { SubjectAnalyticsPanel } from '../../components/study-analytics/SubjectAnalyticsPanel';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  fetchStudyAnalyticsData,
  type StudyAnalyticsRawData,
} from '../../services/studyAnalyticsService';
import type { SubjectRow, SyllabusTopicRow } from '../../types/database';

export function StudyAnalyticsPage() {
  useDocumentTitle('Study Analytics');
  const { user } = useAuth();

  const [dateRange, setDateRange] = useState<AnalyticsDateRange>('30d');
  const [rawData, setRawData] = useState<StudyAnalyticsRawData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await fetchStudyAnalyticsData();
      setRawData(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load study analytics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadAnalytics(false);
    }
  }, [user, loadAnalytics]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRow>();
    for (const subject of rawData?.subjects ?? []) {
      map.set(subject.id, subject);
    }
    return map;
  }, [rawData]);

  const topicMap = useMemo(() => {
    const map = new Map<string, SyllabusTopicRow>();
    for (const topic of rawData?.topics ?? []) {
      map.set(topic.id, topic);
    }
    return map;
  }, [rawData]);

  const analytics = useMemo(() => {
    if (!rawData) return null;
    return computeFullStudyAnalytics({
      sessions: rawData.sessions,
      revisions: rawData.revisions,
      subjects: rawData.subjects,
      topics: rawData.topics,
      subjectProgress: rawData.subjectProgress,
      examProgress: rawData.examProgress,
      overallProgress: rawData.overallProgress,
      dateRange,
    });
  }, [rawData, dateRange]);

  const isCompletelyEmpty =
    rawData !== null &&
    rawData.sessions.length === 0 &&
    rawData.revisions.length === 0 &&
    rawData.subjects.length === 0;

  return (
    <DashboardShell title="Study Analytics">
      <div className="space-y-8">
        {/* Header & Date Filter */}
        <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              Study Analytics
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Consistency trends, subject focus, revision intelligence, and exam syllabus readiness from your real study data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Analytics date range filter"
              className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900"
            >
              {ANALYTICS_RANGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setDateRange(option.value)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    dateRange === option.value
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadAnalytics(true)}
              aria-label="Refresh study analytics"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>

            <Link
              to="/app/modules/study-sessions"
              state={{ openStart: true }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Start Studying
            </Link>
          </div>
        </section>

        {error && (
          <AlertBanner variant="error" title="Could not load study analytics">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadAnalytics(false)}
                className="text-xs font-semibold underline hover:no-underline"
              >
                Retry
              </button>
            </div>
          </AlertBanner>
        )}

        {loading ? (
          <AnalyticsSkeleton />
        ) : !analytics ? null : isCompletelyEmpty ? (
          <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              <BarChart3 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-white">
              Your analytics dashboard is ready for real data
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Add subjects, syllabus topics, and complete your first study session to see real study hours, streaks, revision intelligence, and exam syllabus readiness.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/app/modules/study-planner"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Add Subjects
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                to="/app/modules/study-sessions"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Go to Study Sessions
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : (
          <div className="space-y-10">
            <AnalyticsSummaryCards analytics={analytics} />

            <StudyActivityCharts analytics={analytics} />

            <StudyInsightsPanel insights={analytics.insights} />

            <SubjectAnalyticsPanel
              activeSubjects={analytics.activeSubjectsAnalytics}
              archivedSubjects={analytics.archivedSubjectsAnalytics}
            />

            <RevisionIntelligencePanel
              intelligence={analytics.revisionIntelligence}
              revisions={rawData?.revisions ?? []}
              subjectMap={subjectMap}
              topicMap={topicMap}
            />

            <ExamReadinessPanel
              readiness={analytics.examReadiness}
              subjectMap={subjectMap}
            />
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

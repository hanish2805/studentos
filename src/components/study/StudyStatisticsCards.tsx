import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  History,
} from 'lucide-react';
import type { OverallStudyProgressRow } from '../../types/database';
import { formatDurationMinutes, type StudyAnalyticsSummary } from './studyUtils';

interface StudyStatisticsCardsProps {
  overall: OverallStudyProgressRow | null;
  analytics: StudyAnalyticsSummary;
  totalRevisionsFallback: number;
}

export function StudyStatisticsCards({
  overall,
  analytics,
  totalRevisionsFallback,
}: StudyStatisticsCardsProps) {
  const totalStudyMinutes = overall?.total_study_minutes ?? analytics.totalMinutes;
  const completedSessions = overall?.completed_sessions ?? analytics.completedCount;
  const activeSessions = overall?.active_sessions ?? analytics.activeCount;
  const totalRevisions = overall?.total_revisions ?? totalRevisionsFallback;
  const activeSubjects = overall?.active_subjects ?? 0;
  const completionPercent = overall?.completion_percent ?? 0;
  const completedTopics = overall?.completed_topics ?? 0;
  const totalTopics = overall?.total_topics ?? 0;

  const cards = [
    {
      label: 'Total Study Time',
      value: formatDurationMinutes(totalStudyMinutes),
      detail: `${formatDurationMinutes(analytics.thisWeekMinutes)} this week`,
      icon: Clock,
    },
    {
      label: 'Completed Sessions',
      value: String(completedSessions),
      detail:
        analytics.completedCount > 0
          ? `Avg ${formatDurationMinutes(analytics.averageSessionMinutes)} / session`
          : 'No completed sessions',
      icon: CheckCircle2,
    },
    {
      label: 'Active Sessions',
      value: String(activeSessions),
      detail: activeSessions > 0 ? 'Timer currently running' : 'Ready to start',
      icon: Activity,
    },
    {
      label: 'Total Revisions',
      value: String(totalRevisions),
      detail: 'Logged topic passes',
      icon: History,
    },
    {
      label: 'Active Subjects',
      value: String(activeSubjects),
      detail: 'Excludes archived subjects',
      icon: BookOpen,
    },
    {
      label: 'Syllabus Completion',
      value: `${Math.round(completionPercent)}%`,
      detail:
        totalTopics > 0
          ? `${completedTopics} / ${totalTopics} topics completed`
          : 'No syllabus topics yet',
      icon: BarChart3,
    },
  ];

  return (
    <section
      aria-label="Study statistics summary"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-400">
                {card.label}
              </span>
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight tabular-nums text-slate-950 dark:text-white">
              {card.value}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
              {card.detail}
            </p>
          </div>
        );
      })}
    </section>
  );
}

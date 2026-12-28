import {
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Timer,
  Trophy,
} from 'lucide-react';
import { formatDurationMinutes } from '../study/studyUtils';
import {
  ANALYTICS_RANGE_OPTIONS,
  formatHours,
  type ComputedStudyAnalytics,
} from './analyticsUtils';

interface AnalyticsSummaryCardsProps {
  analytics: ComputedStudyAnalytics;
}

export function AnalyticsSummaryCards({ analytics }: AnalyticsSummaryCardsProps) {
  const rangeLabel =
    ANALYTICS_RANGE_OPTIONS.find((item) => item.value === analytics.dateRange)?.label ??
    'Selected range';

  const cards = [
    {
      label: 'Total Study Hours',
      value: formatHours(analytics.rangeMinutes),
      detail:
        analytics.dateRange === 'all'
          ? 'Completed sessions only'
          : `${formatHours(analytics.totalMinutesAllTime)} all time`,
      icon: Clock,
    },
    {
      label: 'Completed Sessions',
      value: String(analytics.rangeCompletedSessions),
      detail:
        analytics.totalActiveSessions > 0
          ? `${analytics.totalActiveSessions} live (excluded)`
          : analytics.dateRange === 'all'
            ? 'All completed runs'
            : `${analytics.totalCompletedSessionsAllTime} all time`,
      icon: CheckCircle2,
    },
    {
      label: 'Avg Daily Study',
      value: formatDurationMinutes(analytics.averageDailyMinutes),
      detail: `${rangeLabel} (${analytics.rangeDaysConsidered}d)`,
      icon: Timer,
    },
    {
      label: 'Current Streak',
      value: `${analytics.streaks.currentStreak}d`,
      detail: analytics.streaks.studiedToday
        ? 'Studied today'
        : analytics.streaks.currentStreak > 0
          ? 'Study today to keep'
          : 'No active streak',
      icon: Flame,
    },
    {
      label: 'Longest Streak',
      value: `${analytics.streaks.longestStreak}d`,
      detail: `${analytics.streaks.activeStudyDays} active ${
        analytics.streaks.activeStudyDays === 1 ? 'day' : 'days'
      } total`,
      icon: Trophy,
    },
    {
      label: 'Total Revisions',
      value: String(
        analytics.dateRange === 'all'
          ? analytics.totalRevisionsAllTime
          : analytics.rangeRevisions,
      ),
      detail:
        analytics.dateRange === 'all'
          ? 'Across all topics'
          : `${analytics.totalRevisionsAllTime} all time`,
      icon: History,
    },
    {
      label: 'Syllabus Completion',
      value: `${analytics.overallCompletionPercent}%`,
      detail:
        analytics.totalTopicsAllActive > 0
          ? `${analytics.completedTopicsTotal} / ${analytics.totalTopicsAllActive} topics`
          : 'No active topics',
      icon: BarChart3,
    },
  ];

  return (
    <section
      aria-label="Study analytics key metrics"
      className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-medium leading-tight text-slate-600 dark:text-slate-400">
                {card.label}
              </span>
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight tabular-nums text-slate-950 dark:text-white">
              {card.value}
            </p>
            <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {card.detail}
            </p>
          </div>
        );
      })}
    </section>
  );
}

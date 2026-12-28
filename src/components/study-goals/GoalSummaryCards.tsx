import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  PlayCircle,
  Target,
} from 'lucide-react';
import type { GoalSummaryMetrics } from './goalUtils';

interface GoalSummaryCardsProps {
  summary: GoalSummaryMetrics;
}

export function GoalSummaryCards({ summary }: GoalSummaryCardsProps) {
  const cards = [
    {
      label: 'Total Goals',
      value: String(summary.total),
      detail:
        summary.paused > 0 || summary.cancelled > 0
          ? `${summary.paused} paused · ${summary.cancelled} cancelled`
          : 'Across all goal types',
      icon: Target,
      tone: 'default' as const,
    },
    {
      label: 'Active Goals',
      value: String(summary.active),
      detail: summary.active === 1 ? '1 currently in progress' : `${summary.active} currently in progress`,
      icon: PlayCircle,
      tone: 'info' as const,
    },
    {
      label: 'Completed Goals',
      value: String(summary.completed),
      detail:
        summary.total > 0
          ? `${Math.round((summary.completed / summary.total) * 100)}% of total goals`
          : 'No goals yet',
      icon: CheckCircle2,
      tone: 'positive' as const,
    },
    {
      label: 'Goals At Risk',
      value: String(summary.atRisk),
      detail:
        summary.overdue > 0
          ? `${summary.overdue} overdue · behind target pace`
          : summary.atRisk > 0
            ? 'Behind pace or due soon'
            : 'On track',
      icon: AlertTriangle,
      tone: summary.overdue > 0 ? ('danger' as const) : summary.atRisk > 0 ? ('warning' as const) : ('default' as const),
    },
    {
      label: 'Overall Goal Progress',
      value: `${summary.overallProgressPercent}%`,
      detail:
        summary.active + summary.completed > 0
          ? `Average across ${summary.active + summary.completed} active & completed`
          : 'Add a goal to track progress',
      icon: Gauge,
      tone: 'default' as const,
    },
  ];

  const iconToneClass = {
    default:
      'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    info:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    positive:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    warning:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
    danger:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
  };

  return (
    <section aria-label="Study goal summary" className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={`rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 ${
              index === cards.length - 1 ? 'col-span-2 lg:col-span-1' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.label}
              </p>
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconToneClass[card.tone]}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-slate-950 tabular-nums dark:text-white">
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

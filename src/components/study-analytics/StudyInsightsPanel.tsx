import { AlertTriangle, CheckCircle2, Info, Lightbulb } from 'lucide-react';
import type { StudyInsight } from './analyticsUtils';

interface StudyInsightsPanelProps {
  insights: StudyInsight[];
}

const toneStyles: Record<StudyInsight['tone'], { box: string; icon: string; badge: string }> = {
  positive: {
    box: 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/30',
    icon: 'text-emerald-700 dark:text-emerald-400',
    badge:
      'border-emerald-200 bg-white text-emerald-800 dark:border-emerald-900/70 dark:bg-slate-950 dark:text-emerald-300',
  },
  warning: {
    box: 'border-amber-200 bg-amber-50/60 dark:border-amber-900/60 dark:bg-amber-950/30',
    icon: 'text-amber-700 dark:text-amber-400',
    badge:
      'border-amber-200 bg-white text-amber-800 dark:border-amber-900/70 dark:bg-slate-950 dark:text-amber-300',
  },
  info: {
    box: 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
    icon: 'text-blue-700 dark:text-blue-400',
    badge:
      'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200',
  },
};

export function StudyInsightsPanel({ insights }: StudyInsightsPanelProps) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-slate-950 dark:text-white">
          Study Insights
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Transparent, rule-based observations calculated directly from your recorded sessions, subjects, and revisions.
        </p>
      </div>

      {insights.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <Lightbulb className="h-5 w-5 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            Not enough study data yet
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Complete a few study sessions and log topic revisions to unlock rule-based insights about your study balance and consistency.
          </p>
        </div>
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {insights.map((insight) => {
            const style = toneStyles[insight.tone];
            const Icon =
              insight.tone === 'positive'
                ? CheckCircle2
                : insight.tone === 'warning'
                  ? AlertTriangle
                  : Info;
            return (
              <div
                key={insight.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${style.box}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.icon}`} aria-hidden="true" />
                    <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
                      {insight.title}
                    </h4>
                  </div>
                  {insight.metric && (
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${style.badge}`}
                    >
                      {insight.metric}
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {insight.description}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Info,
  Lightbulb,
} from 'lucide-react';
import type { PlanningInsightItem } from './goalUtils';

interface SmartPlanningPanelProps {
  insights: PlanningInsightItem[];
  onSelectGoal?: (goalId: string) => void;
}

const TONE_CLASS: Record<PlanningInsightItem['tone'], string> = {
  danger:
    'border-red-200 bg-red-50/70 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-100',
  warning:
    'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100',
  positive:
    'border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100',
  info:
    'border-slate-200 bg-slate-50/70 text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100',
};

const ICON_CLASS: Record<PlanningInsightItem['tone'], string> = {
  danger: 'text-red-600 dark:text-red-400',
  warning: 'text-amber-600 dark:text-amber-400',
  positive: 'text-emerald-600 dark:text-emerald-400',
  info: 'text-blue-600 dark:text-blue-400',
};

function InsightIcon({ item }: { item: PlanningInsightItem }) {
  const cls = `h-4 w-4 shrink-0 mt-0.5 ${ICON_CLASS[item.tone]}`;
  if (item.kind === 'suggestion') return <Lightbulb className={cls} aria-hidden="true" />;
  if (item.tone === 'danger' || item.tone === 'warning') {
    return <AlertTriangle className={cls} aria-hidden="true" />;
  }
  if (item.tone === 'positive') return <CheckCircle2 className={cls} aria-hidden="true" />;
  return <Info className={cls} aria-hidden="true" />;
}

export function SmartPlanningPanel({ insights, onSelectGoal }: SmartPlanningPanelProps) {
  const facts = insights.filter((item) => item.kind === 'fact');
  const suggestions = insights.filter((item) => item.kind === 'suggestion');

  return (
    <section
      aria-labelledby="smart-planning-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="smart-planning-heading"
              className="text-base font-semibold text-slate-950 dark:text-white"
            >
              Smart Planning
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Rule-based facts and suggestions calculated directly from your recorded goals, study
              sessions, and subject progress — no AI predictions or guaranteed outcomes.
            </p>
          </div>
        </div>
      </div>

      {insights.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No planning alerts right now. Create active goals with target dates or log study sessions
          to see factual pacing checks and suggested focus areas.
        </p>
      ) : (
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          {/* Factual Status column */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Fact
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Observed status ({facts.length})
              </span>
            </div>

            {facts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                All active goals look on schedule with no overdue or stale flags.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {facts.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-lg border p-3 ${TONE_CLASS[item.tone]}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <InsightIcon item={item} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold">{item.title}</p>
                          {item.metric && (
                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                              {item.metric}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed opacity-90">
                          {item.description}
                        </p>
                        {item.goalId && onSelectGoal && (
                          <button
                            type="button"
                            onClick={() => onSelectGoal(item.goalId!)}
                            className="mt-1.5 inline-flex items-center gap-0.5 text-[11px] font-semibold underline-offset-2 hover:underline"
                          >
                            Open goal
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Suggestions column */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                Suggestion
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Optional next steps ({suggestions.length})
              </span>
            </div>

            {suggestions.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Add a target date within 7 days or log study sessions to surface pacing and focus
                suggestions.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {suggestions.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-lg border p-3 ${TONE_CLASS[item.tone]}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <InsightIcon item={item} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold">{item.title}</p>
                          {item.metric && (
                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                              {item.metric}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed opacity-90">
                          {item.description}
                        </p>
                        {item.goalId && onSelectGoal && (
                          <button
                            type="button"
                            onClick={() => onSelectGoal(item.goalId!)}
                            className="mt-1.5 inline-flex items-center gap-0.5 text-[11px] font-semibold underline-offset-2 hover:underline"
                          >
                            Open linked goal
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

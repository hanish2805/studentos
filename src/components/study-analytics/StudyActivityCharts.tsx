import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { formatDurationMinutes, getSessionTypeMeta } from '../study/studyUtils';
import type { ComputedStudyAnalytics, DurationBucket } from './analyticsUtils';

type Granularity = 'daily' | 'weekly' | 'monthly';

interface StudyActivityChartsProps {
  analytics: ComputedStudyAnalytics;
}

export function StudyActivityCharts({ analytics }: StudyActivityChartsProps) {
  const [granularity, setGranularity] = useState<Granularity>('daily');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hoveredSessionKey, setHoveredSessionKey] = useState<string | null>(null);

  const series: DurationBucket[] =
    granularity === 'daily'
      ? analytics.dailySeries
      : granularity === 'weekly'
        ? analytics.weeklySeries
        : analytics.monthlySeries;

  const maxMinutes = Math.max(1, ...series.map((b) => b.minutes));
  const totalMinutesInSeries = series.reduce((sum, b) => sum + b.minutes, 0);
  const maxSessions = Math.max(1, ...series.map((b) => b.sessions));
  const totalSessionsInSeries = series.reduce((sum, b) => sum + b.sessions, 0);

  const hoveredBucket = hoveredKey ? series.find((b) => b.key === hoveredKey) ?? null : null;
  const hoveredSessionBucket = hoveredSessionKey
    ? series.find((b) => b.key === hoveredSessionKey) ?? null
    : null;

  const labelStep = series.length <= 12 ? 1 : Math.ceil(series.length / 8);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Study Duration Chart (Daily / Weekly / Monthly) */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                Study Duration Over Time
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Completed sessions only ·{' '}
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {formatDurationMinutes(totalMinutesInSeries)}
                </span>{' '}
                shown
                {hoveredBucket && (
                  <span className="ml-2 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-200">
                    {hoveredBucket.label}: {formatDurationMinutes(hoveredBucket.minutes)} (
                    {hoveredBucket.sessions})
                  </span>
                )}
              </p>
            </div>

            <div
              role="group"
              aria-label="Chart granularity"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950"
            >
              {(['daily', 'weekly', 'monthly'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setGranularity(option);
                    setHoveredKey(null);
                    setHoveredSessionKey(null);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                    granularity === option
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {totalMinutesInSeries === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-950">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
                No completed study time in this period
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Active timers are intentionally excluded until ended so your duration metrics stay accurate.
              </p>
            </div>
          ) : (
            <div className="mt-6">
              <div
                role="img"
                aria-label={`${granularity} study duration bar chart totaling ${formatDurationMinutes(totalMinutesInSeries)}`}
                className={`flex h-52 items-end border-b border-dashed border-slate-200 pb-2 dark:border-slate-800 ${
                  series.length > 20 ? 'gap-[3px]' : 'gap-2'
                }`}
              >
                {series.map((bucket, index) => {
                  const pct =
                    bucket.minutes > 0
                      ? Math.max(6, Math.round((bucket.minutes / maxMinutes) * 100))
                      : 0;
                  const showLabel =
                    index % labelStep === 0 || index === series.length - 1;
                  const isHovered = hoveredKey === bucket.key;

                  return (
                    <button
                      key={bucket.key}
                      type="button"
                      onMouseEnter={() => setHoveredKey(bucket.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onFocus={() => setHoveredKey(bucket.key)}
                      onBlur={() => setHoveredKey(null)}
                      aria-label={`${bucket.label}: ${formatDurationMinutes(bucket.minutes)}, ${bucket.sessions} completed sessions`}
                      title={`${bucket.label}: ${formatDurationMinutes(bucket.minutes)} (${bucket.sessions} ${
                        bucket.sessions === 1 ? 'session' : 'sessions'
                      })`}
                      className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      <div className="flex w-full flex-1 items-end justify-center">
                        <div
                          className={`w-full rounded-t-sm transition-all ${
                            series.length > 20 ? 'max-w-[14px]' : 'max-w-[38px]'
                          } ${
                            bucket.minutes > 0
                              ? isHovered
                                ? 'bg-blue-700 dark:bg-blue-400'
                                : 'bg-blue-600 dark:bg-blue-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                          style={{ height: bucket.minutes > 0 ? `${pct}%` : '4px' }}
                        />
                      </div>
                      <span
                        className={`h-4 truncate text-[10px] font-medium text-slate-500 dark:text-slate-400 ${
                          showLabel ? 'opacity-100' : 'opacity-0'
                        }`}
                      >
                        {bucket.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Session Type Breakdown */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              By Session Type
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Distribution across completed session types
            </p>
          </div>

          {analytics.rangeCompletedSessions === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No completed sessions to categorize in this period.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {analytics.bySessionType.map((item) => {
                const meta = getSessionTypeMeta(item.type);
                return (
                  <div key={item.type} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`}
                          aria-hidden="true"
                        />
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDurationMinutes(item.minutes)} · {item.sharePercent}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${meta.barClass}`}
                        style={{ width: `${item.minutes > 0 ? Math.max(3, item.sharePercent) : 0}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.sessions} completed {item.sessions === 1 ? 'session' : 'sessions'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Completed Sessions Over Time */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              Completed Sessions Over Time
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Count of finished sessions per {granularity === 'daily' ? 'day' : granularity === 'weekly' ? 'week' : 'month'} ·{' '}
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {totalSessionsInSeries}
              </span>{' '}
              total
              {hoveredSessionBucket && (
                <span className="ml-2 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200">
                  {hoveredSessionBucket.label}: {hoveredSessionBucket.sessions}{' '}
                  {hoveredSessionBucket.sessions === 1 ? 'session' : 'sessions'}
                </span>
              )}
            </p>
          </div>
        </div>

        {totalSessionsInSeries === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No completed sessions recorded for this period.
          </p>
        ) : (
          <div
            role="img"
            aria-label={`Completed sessions count chart totaling ${totalSessionsInSeries}`}
            className={`mt-6 flex h-36 items-end border-b border-dashed border-slate-200 pb-2 dark:border-slate-800 ${
              series.length > 20 ? 'gap-[3px]' : 'gap-2'
            }`}
          >
            {series.map((bucket, index) => {
              const pct =
                bucket.sessions > 0
                  ? Math.max(10, Math.round((bucket.sessions / maxSessions) * 100))
                  : 0;
              const showLabel =
                index % labelStep === 0 || index === series.length - 1;
              const isHovered = hoveredSessionKey === bucket.key;
              return (
                <button
                  key={bucket.key}
                  type="button"
                  onMouseEnter={() => setHoveredSessionKey(bucket.key)}
                  onMouseLeave={() => setHoveredSessionKey(null)}
                  onFocus={() => setHoveredSessionKey(bucket.key)}
                  onBlur={() => setHoveredSessionKey(null)}
                  aria-label={`${bucket.label}: ${bucket.sessions} completed sessions`}
                  title={`${bucket.label}: ${bucket.sessions} completed ${
                    bucket.sessions === 1 ? 'session' : 'sessions'
                  }`}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div
                      className={`w-full rounded-t-sm transition-all ${
                        series.length > 20 ? 'max-w-[14px]' : 'max-w-[30px]'
                      } ${
                        bucket.sessions > 0
                          ? isHovered
                            ? 'bg-emerald-600 dark:bg-emerald-300'
                            : 'bg-emerald-500 dark:bg-emerald-400'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                      style={{ height: bucket.sessions > 0 ? `${pct}%` : '4px' }}
                    />
                  </div>
                  <span
                    className={`h-4 truncate text-[10px] font-medium text-slate-500 dark:text-slate-400 ${
                      showLabel ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {bucket.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { SubjectRow } from '../../types/database';
import {
  formatDurationMinutes,
  getSessionTypeMeta,
  type StudyAnalyticsSummary,
} from './studyUtils';

interface StudyTimeChartProps {
  analytics: StudyAnalyticsSummary;
  subjectMap: Map<string, SubjectRow>;
  totalRevisions: number;
}

export function StudyTimeChart({
  analytics,
  subjectMap,
  totalRevisions,
}: StudyTimeChartProps) {
  const [range, setRange] = useState<'7d' | '30d'>('7d');

  const points = range === '7d' ? analytics.daily7 : analytics.daily30;
  const maxMinutes = Math.max(1, ...points.map((point) => point.minutes));
  const rangeTotalMinutes = points.reduce((sum, point) => sum + point.minutes, 0);

  const maxTypeMinutes = Math.max(1, ...analytics.byType.map((item) => item.minutes));
  const maxSubjectMinutes = Math.max(1, ...analytics.subjectMinutes.map((item) => item.minutes));
  const maxRevisionCount = Math.max(1, ...analytics.revisionDaily14.map((item) => item.count));
  const revisionsIn14d = analytics.revisionDaily14.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-6">
      {/* Time Breakdown Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Today</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {formatDurationMinutes(analytics.todayMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">This Week</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {formatDurationMinutes(analytics.thisWeekMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">This Month</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {formatDurationMinutes(analytics.thisMonthMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Session</p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {formatDurationMinutes(analytics.averageSessionMinutes)}
          </p>
        </div>
      </div>

      {/* Daily Study Time Chart (7d / 30d toggle) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              Daily Study Time
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Completed sessions over the last {range === '7d' ? '7' : '30'} days ·{' '}
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {formatDurationMinutes(rangeTotalMinutes)}
              </span>{' '}
              total
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setRange('7d')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                range === '7d'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              7 days
            </button>
            <button
              type="button"
              onClick={() => setRange('30d')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                range === '30d'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              30 days
            </button>
          </div>
        </div>

        {rangeTotalMinutes === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-950">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
              No completed study time in this period
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Complete a study session to populate your daily study bars.
            </p>
          </div>
        ) : (
          <div className="mt-6">
            <div
              role="img"
              aria-label={`Daily study time bar chart for the last ${range === '7d' ? '7' : '30'} days`}
              className={`flex h-44 items-end border-b border-dashed border-slate-200 pb-2 dark:border-slate-800 ${
                range === '7d' ? 'gap-3' : 'gap-1'
              }`}
            >
              {points.map((point, index) => {
                const heightPct =
                  point.minutes > 0 ? Math.max(8, Math.round((point.minutes / maxMinutes) * 100)) : 0;
                const showLabel =
                  range === '7d' || index === 0 || index === points.length - 1 || index % 5 === 0;
                return (
                  <div
                    key={point.dateKey}
                    className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                    title={`${point.label}: ${formatDurationMinutes(point.minutes)} (${point.count} ${
                      point.count === 1 ? 'session' : 'sessions'
                    })`}
                  >
                    {range === '7d' && point.minutes > 0 && (
                      <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDurationMinutes(point.minutes)}
                      </span>
                    )}
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        className={`w-full rounded-t-sm transition-all ${
                          range === '7d' ? 'max-w-[40px]' : 'max-w-[16px]'
                        } ${
                          point.minutes > 0
                            ? 'bg-blue-600 group-hover:bg-blue-700 dark:bg-blue-500 dark:group-hover:bg-blue-400'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                        style={{ height: point.minutes > 0 ? `${heightPct}%` : '4px' }}
                      />
                    </div>
                    <span
                      className={`h-4 truncate text-[10px] font-medium text-slate-500 dark:text-slate-400 ${
                        showLabel ? 'opacity-100' : 'opacity-0'
                      }`}
                    >
                      {point.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Distribution by Type & Subject-wise study time */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              By Session Type
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Time and session count across completed session types
            </p>
          </div>

          {analytics.completedCount === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No completed sessions to break down yet.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {analytics.byType.map((item) => {
                const meta = getSessionTypeMeta(item.type);
                const widthPct =
                  item.minutes > 0 ? Math.max(3, Math.round((item.minutes / maxTypeMinutes) * 100)) : 0;
                return (
                  <div key={item.type} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                        <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDurationMinutes(item.minutes)} · {item.count}{' '}
                        {item.count === 1 ? 'session' : 'sessions'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${meta.barClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              Study Time by Subject
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Total recorded minutes per subject from completed sessions
            </p>
          </div>

          {analytics.subjectMinutes.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No subject study time recorded yet.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {analytics.subjectMinutes.slice(0, 8).map((entry) => {
                const subject = subjectMap.get(entry.subjectId);
                const color = subject?.color ?? '#2563EB';
                const widthPct =
                  entry.minutes > 0
                    ? Math.max(4, Math.round((entry.minutes / maxSubjectMinutes) * 100))
                    : 0;
                return (
                  <div key={entry.subjectId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex min-w-0 items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{subject?.name ?? 'Unknown subject'}</span>
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDurationMinutes(entry.minutes)} ({entry.count})
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${widthPct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Revision Activity (Last 14 Days) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              Revision Activity
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Topic revision entries logged over the last 14 days
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
            {revisionsIn14d} recent · {totalRevisions} total
          </span>
        </div>

        {revisionsIn14d === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No revisions logged in the last 14 days.
          </p>
        ) : (
          <div
            role="img"
            aria-label="Revision activity bar chart for the last 14 days"
            className="mt-6 flex h-36 items-end gap-2 border-b border-dashed border-slate-200 pb-2 dark:border-slate-800"
          >
            {analytics.revisionDaily14.map((point, index) => {
              const heightPct =
                point.count > 0 ? Math.max(12, Math.round((point.count / maxRevisionCount) * 100)) : 0;
              const showLabel = index === 0 || index === 6 || index === 13;
              return (
                <div
                  key={point.dateKey}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                  title={`${point.label}: ${point.count} ${
                    point.count === 1 ? 'revision' : 'revisions'
                  }`}
                >
                  {point.count > 0 && (
                    <span className="font-mono text-[10px] tabular-nums text-emerald-700 dark:text-emerald-400">
                      {point.count}
                    </span>
                  )}
                  <div className="flex w-full flex-1 items-end justify-center">
                    <div
                      className={`w-full max-w-[26px] rounded-t-sm transition-all ${
                        point.count > 0
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                      style={{ height: point.count > 0 ? `${heightPct}%` : '4px' }}
                    />
                  </div>
                  <span
                    className={`h-4 truncate text-[10px] font-medium text-slate-500 dark:text-slate-400 ${
                      showLabel ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {point.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

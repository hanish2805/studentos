import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDurationMinutes, formatStudyDate } from '../study/studyUtils';
import {
  formatHours,
  sortSubjectAnalytics,
  SUBJECT_SORT_OPTIONS,
  type SubjectAnalyticsItem,
  type SubjectSortKey,
} from './analyticsUtils';

interface SubjectAnalyticsPanelProps {
  activeSubjects: SubjectAnalyticsItem[];
  archivedSubjects: SubjectAnalyticsItem[];
}

export function SubjectAnalyticsPanel({
  activeSubjects,
  archivedSubjects,
}: SubjectAnalyticsPanelProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<SubjectSortKey>('most_studied');

  const sortedItems = useMemo(() => {
    const source = showArchived ? archivedSubjects : activeSubjects;
    return sortSubjectAnalytics(source, sortBy);
  }, [showArchived, archivedSubjects, activeSubjects, sortBy]);

  const maxMinutes = Math.max(1, ...sortedItems.map((item) => item.totalMinutes));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Subject Analytics
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Archived subjects are excluded from active analytics while their historical data remains accessible.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                !showArchived
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Active ({activeSubjects.length})
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                showArchived
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Archived ({archivedSubjects.length})
            </button>
          </div>

          <select
            aria-label="Sort subjects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SubjectSortKey)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {SUBJECT_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {sortedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <BookOpen className="h-5 w-5 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            {showArchived ? 'No archived subjects' : 'No active subjects yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {showArchived
              ? 'When you archive a subject, its past study time stays viewable here.'
              : 'Add subjects in Academic Management to inspect subject-level analytics.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Study Time</th>
                  <th className="px-4 py-3">Sessions</th>
                  <th className="px-4 py-3">Revisions</th>
                  <th className="px-4 py-3">Syllabus Completion</th>
                  <th className="px-4 py-3">Last Studied</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {sortedItems.map((item) => {
                  const timeBarPct =
                    item.totalMinutes > 0
                      ? Math.max(4, Math.round((item.totalMinutes / maxMinutes) * 100))
                      : 0;
                  return (
                    <tr
                      key={item.subjectId}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-950 dark:text-white">
                              {item.name}
                            </p>
                            {item.code && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {item.code}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="w-14 shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatHours(item.totalMinutes)}
                          </span>
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${timeBarPct}%`, backgroundColor: item.color }}
                            />
                          </div>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDurationMinutes(item.totalMinutes)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                        {item.completedSessions}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                        {item.totalRevisions}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${item.completionPercent}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {item.completionPercent}%
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.completedTopics} / {item.totalTopics} topics
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                        {formatStudyDate(item.lastStudiedAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <Link
                          to="/app/modules/exams"
                          state={{ tab: 'syllabus' }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                        >
                          Syllabus
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

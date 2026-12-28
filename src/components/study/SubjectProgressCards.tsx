import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SubjectStudyProgressRow } from '../../types/database';
import { formatDurationMinutes, formatStudyDate } from './studyUtils';

interface SubjectProgressCardsProps {
  rows: SubjectStudyProgressRow[];
}

export function SubjectProgressCards({ rows }: SubjectProgressCardsProps) {
  const [showArchived, setShowArchived] = useState(false);

  const activeRows = useMemo(() => rows.filter((row) => !row.is_archived), [rows]);
  const archivedRows = useMemo(() => rows.filter((row) => row.is_archived), [rows]);
  const visibleRows = showArchived ? archivedRows : activeRows;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Subject Progress
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Live syllabus completion, study time, and revisions from database progress views
          </p>
        </div>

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
            Active ({activeRows.length})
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
            Archived ({archivedRows.length})
          </button>
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <BookOpen className="h-5 w-5 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            {showArchived ? 'No archived subjects' : 'No active subjects yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {showArchived
              ? 'Archived subjects are kept separate from your active overall completion rate.'
              : 'Create subjects in Academic Management to start tracking progress.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleRows.map((row) => {
            const pct = Math.max(0, Math.min(100, Math.round(row.completion_percent)));
            const color = row.subject_color ?? '#2563EB';
            return (
              <div
                key={row.subject_id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <h4 className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                          {row.subject_name}
                        </h4>
                      </div>
                      {row.subject_code && (
                        <p className="mt-0.5 pl-5 text-xs text-slate-500 dark:text-slate-400">
                          {row.subject_code}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-base font-bold tabular-nums text-slate-950 dark:text-white">
                      {pct}%
                    </span>
                  </div>

                  {/* Progress bar from authoritative view completion_percent */}
                  <div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: color }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Not started: {row.not_started_topics}</span>
                      <span>In progress: {row.in_progress_topics}</span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Revised: {row.revised_topics}
                      </span>
                      <span className="text-blue-700 dark:text-blue-400">
                        Mastered: {row.mastered_topics}
                      </span>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-xs dark:border-slate-800 sm:grid-cols-3">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Study Time</dt>
                      <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatDurationMinutes(row.total_study_minutes)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Sessions</dt>
                      <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {row.completed_sessions}
                        {row.active_sessions > 0 ? ` (+${row.active_sessions} live)` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Revisions</dt>
                      <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {row.total_revisions}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Last Studied</dt>
                      <dd className="mt-0.5 text-slate-700 dark:text-slate-300">
                        {formatStudyDate(row.last_studied_at)}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500 dark:text-slate-400">Last Revised</dt>
                      <dd className="mt-0.5 text-slate-700 dark:text-slate-300">
                        {formatStudyDate(row.last_revised_at)}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                  <Link
                    to="/app/modules/study-planner"
                    className="font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    Manage subject
                  </Link>
                  <Link
                    to="/app/modules/exams"
                    state={{ tab: 'syllabus' }}
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    View syllabus topics
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

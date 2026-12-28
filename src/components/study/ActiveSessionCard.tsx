import { ArrowRight, Clock, Square } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StudySessionRow, SubjectRow, SyllabusTopicRow } from '../../types/database';
import { StudyTimer } from './StudyTimer';
import { formatStudyTime, getSessionTypeMeta } from './studyUtils';

interface ActiveSessionCardProps {
  session: StudySessionRow;
  subject?: SubjectRow;
  topic?: SyllabusTopicRow;
  ending?: boolean;
  compact?: boolean;
  onEndSession: (session: StudySessionRow) => void;
}

export function ActiveSessionCard({
  session,
  subject,
  topic,
  ending = false,
  compact = false,
  onEndSession,
}: ActiveSessionCardProps) {
  const typeMeta = getSessionTypeMeta(session.session_type);

  if (compact) {
    return (
      <section
        aria-label="Active study session"
        className="flex flex-col gap-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/60 dark:bg-blue-950/30 sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              Active session
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
            >
              {typeMeta.label}
            </span>
          </div>
          <p className="truncate text-sm font-semibold text-slate-950 dark:text-white">
            {session.title}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
            {subject && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                  style={{ backgroundColor: subject.color ?? '#64748B' }}
                  aria-hidden="true"
                />
                {subject.name}
              </span>
            )}
            {topic && <span className="truncate text-slate-500 dark:text-slate-400">· {topic.title}</span>}
            <span className="text-slate-500 dark:text-slate-400">
              · Started {formatStudyTime(session.started_at)}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <div className="rounded-lg border border-blue-200 bg-white px-3.5 py-2 dark:border-blue-900/70 dark:bg-slate-950">
            <StudyTimer
              startedAt={session.started_at}
              className="text-lg font-semibold text-slate-950 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/app/modules/study-sessions"
              state={{ tab: 'active' }}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              Continue
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              disabled={ending}
              onClick={() => onEndSession(session)}
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-red-600 px-3 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60 dark:hover:bg-red-500"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              {ending ? 'Ending...' : 'End'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Active study session"
      className="rounded-xl border border-blue-200 bg-white p-6 shadow-xs dark:border-blue-900/60 dark:bg-slate-900"
    >
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              Session in progress
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium ${typeMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${typeMeta.dotClass}`} aria-hidden="true" />
              {typeMeta.label}
            </span>
          </div>

          <h3 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">
            {session.title}
          </h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
            {subject && (
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-xs border border-black/10 dark:border-white/20"
                  style={{ backgroundColor: subject.color ?? '#64748B' }}
                  aria-hidden="true"
                />
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {subject.name}
                </span>
                {subject.subject_code && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    ({subject.subject_code})
                  </span>
                )}
              </span>
            )}
            {topic && (
              <span className="text-slate-500 dark:text-slate-400">Topic: {topic.title}</span>
            )}
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Started at {formatStudyTime(session.started_at)}
            </span>
          </div>

          {session.notes && (
            <p className="max-w-2xl rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {session.notes}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-start gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-center dark:border-slate-800 dark:bg-slate-950">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Elapsed Time
            </p>
            <StudyTimer
              startedAt={session.started_at}
              className="mt-1 block text-3xl font-bold text-slate-950 dark:text-white"
            />
          </div>

          <button
            type="button"
            disabled={ending}
            onClick={() => onEndSession(session)}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60 dark:hover:bg-red-500 sm:w-auto lg:w-full"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {ending ? 'Ending session...' : 'End Session'}
          </button>
        </div>
      </div>

      <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Timer is synced to your session start timestamp in the database and stays accurate if you refresh or close this tab. Total duration is calculated automatically when you end the session.
      </p>
    </section>
  );
}

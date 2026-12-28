import { useEffect } from 'react';
import { CheckCircle2, Loader2, Square, X } from 'lucide-react';
import type { StudySessionRow, SubjectRow, SyllabusTopicRow } from '../../types/database';
import { StudyTimer } from './StudyTimer';
import { formatDurationMinutes, formatStudyDateTime, getSessionTypeMeta } from './studyUtils';

interface EndSessionDialogProps {
  /** Active session awaiting confirmation to end */
  pendingSession: StudySessionRow | null;
  /** Completed session row returned by Supabase after ending */
  completedSession: StudySessionRow | null;
  subjectMap: Map<string, SubjectRow>;
  topicMap: Map<string, SyllabusTopicRow>;
  ending: boolean;
  onConfirmEnd: (session: StudySessionRow) => void;
  onClose: () => void;
}

export function EndSessionDialog({
  pendingSession,
  completedSession,
  subjectMap,
  topicMap,
  ending,
  onConfirmEnd,
  onClose,
}: EndSessionDialogProps) {
  const isOpen = Boolean(pendingSession || completedSession);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !ending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, ending, onClose]);

  if (!isOpen) return null;

  if (completedSession) {
    const subject = subjectMap.get(completedSession.subject_id);
    const topic = completedSession.topic_id ? topicMap.get(completedSession.topic_id) : undefined;
    const typeMeta = getSessionTypeMeta(completedSession.session_type);

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-complete-title"
      >
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          onClick={onClose}
          aria-hidden="true"
        />
        <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="session-complete-title"
                  className="text-base font-semibold text-slate-950 dark:text-white"
                >
                  Session Completed
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Recorded duration saved by the database
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close summary"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-center dark:border-slate-800 dark:bg-slate-950">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recorded Duration
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-slate-950 dark:text-white">
              {formatDurationMinutes(completedSession.duration_minutes)}
            </p>
          </div>

          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Session</dt>
              <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                {completedSession.title}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Subject</dt>
              <dd className="inline-flex items-center gap-1.5 text-right font-medium text-slate-900 dark:text-slate-100">
                {subject && (
                  <span
                    className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                    style={{ backgroundColor: subject.color ?? '#64748B' }}
                    aria-hidden="true"
                  />
                )}
                {subject?.name ?? 'Unknown subject'}
              </dd>
            </div>
            {topic && (
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Topic</dt>
                <dd className="text-right text-slate-800 dark:text-slate-200">{topic.title}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Type</dt>
              <dd>
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
                >
                  {typeMeta.label}
                </span>
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Started</dt>
              <dd className="text-right text-xs tabular-nums text-slate-700 dark:text-slate-300">
                {formatStudyDateTime(completedSession.started_at)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Ended</dt>
              <dd className="text-right text-xs tabular-nums text-slate-700 dark:text-slate-300">
                {formatStudyDateTime(completedSession.ended_at)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-blue-700 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  const session = pendingSession!;
  const subject = subjectMap.get(session.subject_id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="end-session-confirm-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !ending && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <h2
            id="end-session-confirm-title"
            className="text-lg font-semibold text-slate-950 dark:text-white"
          >
            End Study Session?
          </h2>
          <button
            type="button"
            disabled={ending}
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Ending <span className="font-semibold text-slate-900 dark:text-slate-100">&ldquo;{session.title}&rdquo;</span>
          {subject ? ` (${subject.name})` : ''} will stop the timer and record your elapsed study time automatically.
        </p>

        <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Current elapsed time
          </span>
          <StudyTimer
            startedAt={session.started_at}
            className="text-lg font-semibold text-slate-950 dark:text-white"
          />
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={ending}
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Keep Studying
          </button>
          <button
            type="button"
            disabled={ending}
            onClick={() => onConfirmEnd(session)}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60 dark:hover:bg-red-500"
          >
            {ending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            )}
            <span>{ending ? 'Ending...' : 'End Session'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

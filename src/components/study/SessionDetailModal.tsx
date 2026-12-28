import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Pencil, Square, Trash2, X } from 'lucide-react';
import {
  STUDY_SESSION_LIMITS,
  type UpdateStudySessionInput,
} from '../../services/studySessionService';
import type { StudySessionRow, SubjectRow, SyllabusTopicRow } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import { StudyTimer } from './StudyTimer';
import { formatDurationMinutes, formatStudyDateTime, getSessionTypeMeta } from './studyUtils';

interface SessionDetailModalProps {
  session: StudySessionRow | null;
  subject?: SubjectRow;
  topic?: SyllabusTopicRow;
  initialEditing?: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (sessionId: string, input: UpdateStudySessionInput) => Promise<void>;
  onRequestEnd: (session: StudySessionRow) => void;
  onRequestDelete: (session: StudySessionRow) => void;
}

export function SessionDetailModal({
  session,
  subject,
  topic,
  initialEditing = false,
  saving,
  onClose,
  onSave,
  onRequestEnd,
  onRequestDelete,
}: SessionDetailModalProps) {
  const [editing, setEditing] = useState(initialEditing);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    setEditing(initialEditing);
    setTitle(session.title);
    setNotes(session.notes ?? '');
    setError(null);
  }, [session, initialEditing]);

  useEffect(() => {
    if (!session) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, saving, onClose]);

  if (!session) return null;

  const isActive = !session.ended_at;
  const typeMeta = getSessionTypeMeta(session.session_type);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Session title is required.');
      return;
    }
    try {
      await onSave(session.id, { title: title.trim(), notes: notes.trim() });
      setEditing(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update session.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-detail-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !saving && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
              >
                {typeMeta.label}
              </span>
              {isActive ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                  Active
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Completed
                </span>
              )}
            </div>
            <h2
              id="session-detail-title"
              className="mt-2 truncate text-lg font-semibold text-slate-950 dark:text-white"
            >
              {editing ? 'Edit Session Details' : session.title}
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close session details"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          {error && <AlertBanner variant="error" className="mb-4">{error}</AlertBanner>}

          {editing ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-session-title"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Session title <span className="text-red-600">*</span>
                </label>
                <input
                  id="edit-session-title"
                  type="text"
                  required
                  maxLength={STUDY_SESSION_LIMITS.titleMax}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-session-notes"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Notes
                </label>
                <textarea
                  id="edit-session-notes"
                  rows={4}
                  maxLength={STUDY_SESSION_LIMITS.notesMax}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add study reflections or key takeaways..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Subject, topic, session type, timestamps, and recorded duration are locked to preserve accurate study history.
              </p>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setTitle(session.title);
                    setNotes(session.notes ?? '');
                    setError(null);
                    setEditing(false);
                  }}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Subject</dt>
                  <dd className="mt-1 flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                    {subject && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                        style={{ backgroundColor: subject.color ?? '#64748B' }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{subject?.name ?? 'Unknown subject'}</span>
                  </dd>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Duration</dt>
                  <dd className="mt-1 font-mono font-semibold tabular-nums text-slate-950 dark:text-white">
                    {isActive ? (
                      <StudyTimer startedAt={session.started_at} />
                    ) : (
                      formatDurationMinutes(session.duration_minutes)
                    )}
                  </dd>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Started</dt>
                  <dd className="mt-1 text-xs tabular-nums text-slate-800 dark:text-slate-200">
                    {formatStudyDateTime(session.started_at)}
                  </dd>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Ended</dt>
                  <dd className="mt-1 text-xs tabular-nums text-slate-800 dark:text-slate-200">
                    {isActive ? 'In progress' : formatStudyDateTime(session.ended_at)}
                  </dd>
                </div>

                <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Syllabus topic</dt>
                  <dd className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                    {topic ? topic.title : 'General subject study (no specific topic)'}
                  </dd>
                </div>
              </dl>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Notes</p>
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {session.notes || 'No notes recorded for this session.'}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onRequestDelete(session)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>

                <div className="flex items-center gap-2">
                  {isActive && (
                    <button
                      type="button"
                      onClick={() => onRequestEnd(session)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-red-700 dark:hover:bg-red-500"
                    >
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      End Session
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit title / notes
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

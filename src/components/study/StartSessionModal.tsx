import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, Play, X } from 'lucide-react';
import type { CreateStudySessionInput } from '../../services/studySessionService';
import { STUDY_SESSION_LIMITS } from '../../services/studySessionService';
import type { StudySessionType, SubjectRow, SyllabusTopicRow } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import { SESSION_TYPE_OPTIONS } from './studyUtils';

interface StartSessionModalProps {
  open: boolean;
  subjects: SubjectRow[];
  topics: SyllabusTopicRow[];
  hasActiveSession: boolean;
  activeSessionTitle?: string;
  initialSubjectId?: string;
  initialTopicId?: string;
  submitting: boolean;
  onClose: () => void;
  onStart: (input: CreateStudySessionInput) => Promise<void>;
}

export function StartSessionModal({
  open,
  subjects,
  topics,
  hasActiveSession,
  activeSessionTitle,
  initialSubjectId,
  initialTopicId,
  submitting,
  onClose,
  onStart,
}: StartSessionModalProps) {
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [sessionType, setSessionType] = useState<StudySessionType>('study');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sortedSubjects = useMemo(() => {
    return [...subjects].sort((a, b) => {
      if (a.is_archived !== b.is_archived) return a.is_archived ? 1 : -1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }, [subjects]);

  const subjectTopics = useMemo(() => {
    if (!subjectId) return [];
    return topics
      .filter((topic) => topic.subject_id === subjectId)
      .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title));
  }, [topics, subjectId]);

  useEffect(() => {
    if (!open) return;
    const defaultSubject =
      initialSubjectId ||
      sortedSubjects.find((item) => !item.is_archived)?.id ||
      sortedSubjects[0]?.id ||
      '';
    setTitle('');
    setSubjectId(defaultSubject);
    setTopicId(initialTopicId && initialSubjectId === defaultSubject ? initialTopicId : '');
    setSessionType('study');
    setNotes('');
    setError(null);
  }, [open, initialSubjectId, initialTopicId, sortedSubjects]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    setTopicId('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (hasActiveSession) {
      setError('End your current active session before starting a new one.');
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Please enter a session title.');
      return;
    }
    if (!subjectId) {
      setError('Please select a subject.');
      return;
    }

    try {
      await onStart({
        title: trimmedTitle,
        subject_id: subjectId,
        topic_id: topicId || null,
        session_type: sessionType,
        notes: notes.trim(),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start study session.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-session-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="start-session-modal-title"
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              Start Studying
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Record a live study session synced to your account.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {hasActiveSession && (
            <AlertBanner variant="warning" title="Active session already running">
              You currently have an active session
              {activeSessionTitle ? ` ("${activeSessionTitle}")` : ''}. Please end it before starting a new one.
            </AlertBanner>
          )}

          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          {sortedSubjects.length === 0 && (
            <AlertBanner variant="info" title="No subjects found">
              Add at least one subject in Academic Management before starting a study session.
            </AlertBanner>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="start-session-title"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Session title <span className="text-red-600">*</span>
            </label>
            <input
              id="start-session-title"
              type="text"
              required
              maxLength={STUDY_SESSION_LIMITS.titleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Chapter 4 Dynamic Programming Review"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="start-session-subject"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Subject <span className="text-red-600">*</span>
              </label>
              <select
                id="start-session-subject"
                required
                value={subjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Select subject...</option>
                {sortedSubjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                    {subject.is_archived ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="start-session-topic"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Syllabus topic <span className="text-xs font-normal text-slate-500">(optional)</span>
              </label>
              <select
                id="start-session-topic"
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                disabled={!subjectId || subjectTopics.length === 0}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">
                  {!subjectId
                    ? 'Choose subject first'
                    : subjectTopics.length === 0
                      ? 'No topics for this subject'
                      : 'General subject study'}
                </option>
                {subjectTopics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.parent_topic_id ? '↳ ' : ''}
                    {topic.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
              Session type
            </span>
            <div className="grid grid-cols-2 gap-2">
              {SESSION_TYPE_OPTIONS.map((option) => {
                const selected = sessionType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSessionType(option.value)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${option.dotClass}`} aria-hidden="true" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="start-session-notes"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Notes <span className="text-xs font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              id="start-session-notes"
              rows={3}
              maxLength={STUDY_SESSION_LIMITS.notesMax}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Goals, textbook pages, or questions to focus on..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || hasActiveSession || sortedSubjects.length === 0}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              )}
              <span>{submitting ? 'Starting...' : 'Start Session'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

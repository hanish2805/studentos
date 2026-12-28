import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import {
  REVISION_LIMITS,
  type CreateTopicRevisionInput,
  type UpdateTopicRevisionInput,
} from '../../services/revisionService';
import type {
  SubjectRow,
  SyllabusTopicRow,
  TopicRevisionHistoryRow,
} from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import { toLocalDateTimeInputValue } from './studyUtils';

interface RevisionModalProps {
  open: boolean;
  editingRevision: TopicRevisionHistoryRow | null;
  subjects: SubjectRow[];
  topics: SyllabusTopicRow[];
  submitting: boolean;
  onClose: () => void;
  onCreate: (input: CreateTopicRevisionInput) => Promise<void>;
  onUpdate: (revisionId: string, input: UpdateTopicRevisionInput) => Promise<void>;
}

export function RevisionModal({
  open,
  editingRevision,
  subjects,
  topics,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: RevisionModalProps) {
  const isEditing = Boolean(editingRevision);

  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [revisedAt, setRevisedAt] = useState('');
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

  const editingSubject = useMemo(
    () => (editingRevision ? subjects.find((s) => s.id === editingRevision.subject_id) : undefined),
    [editingRevision, subjects],
  );
  const editingTopic = useMemo(
    () => (editingRevision ? topics.find((t) => t.id === editingRevision.topic_id) : undefined),
    [editingRevision, topics],
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingRevision) {
      setSubjectId(editingRevision.subject_id);
      setTopicId(editingRevision.topic_id);
      setRevisedAt(toLocalDateTimeInputValue(editingRevision.revised_at));
      setNotes(editingRevision.revision_notes ?? '');
    } else {
      const firstSubjectWithTopics =
        sortedSubjects.find((s) => !s.is_archived && topics.some((t) => t.subject_id === s.id))
          ?.id ||
        sortedSubjects.find((s) => !s.is_archived)?.id ||
        sortedSubjects[0]?.id ||
        '';
      setSubjectId(firstSubjectWithTopics);
      setTopicId('');
      setRevisedAt(toLocalDateTimeInputValue(new Date()));
      setNotes('');
    }
  }, [open, editingRevision, sortedSubjects, topics]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!revisedAt) {
      setError('Please select a revision date and time.');
      return;
    }

    try {
      if (editingRevision) {
        await onUpdate(editingRevision.id, {
          revised_at: revisedAt,
          revision_notes: notes.trim(),
        });
      } else {
        if (!subjectId) {
          setError('Please select a subject.');
          return;
        }
        if (!topicId) {
          setError('Please select a syllabus topic.');
          return;
        }
        await onCreate({
          subject_id: subjectId,
          topic_id: topicId,
          revised_at: revisedAt,
          revision_notes: notes.trim(),
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save revision entry.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revision-modal-title"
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
              id="revision-modal-title"
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              {isEditing ? `Edit Revision #${editingRevision?.revision_number}` : 'Add Revision'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isEditing
                ? 'Only the revision timestamp and notes can be modified.'
                : 'Revision sequence number is assigned automatically by the database.'}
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
          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          {isEditing ? (
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-950 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Subject</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {editingSubject?.name ?? 'Unknown subject'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Topic</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {editingTopic?.title ?? 'Unknown topic'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="revision-subject"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Subject <span className="text-red-600">*</span>
                </label>
                <select
                  id="revision-subject"
                  required
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setTopicId('');
                  }}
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
                  htmlFor="revision-topic"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Syllabus topic <span className="text-red-600">*</span>
                </label>
                <select
                  id="revision-topic"
                  required
                  value={topicId}
                  onChange={(e) => setTopicId(e.target.value)}
                  disabled={!subjectId || subjectTopics.length === 0}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">
                    {!subjectId
                      ? 'Choose subject first'
                      : subjectTopics.length === 0
                        ? 'No topics yet'
                        : 'Select topic...'}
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
          )}

          {!isEditing && subjectId && subjectTopics.length === 0 && (
            <AlertBanner variant="info">
              This subject has no syllabus topics yet. Create a syllabus topic inside Exam Management first.
            </AlertBanner>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="revision-date"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Revised date &amp; time <span className="text-red-600">*</span>
            </label>
            <input
              id="revision-date"
              type="datetime-local"
              required
              value={revisedAt}
              onChange={(e) => setRevisedAt(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="revision-notes"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Notes <span className="text-xs font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              id="revision-notes"
              rows={3}
              maxLength={REVISION_LIMITS.notesMax}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Confidence level, weak subtopics, or practice problems solved..."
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
              disabled={submitting || (!isEditing && subjectTopics.length === 0)}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Log Revision'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { SYLLABUS_LIMITS, type SyllabusTopicInput } from '../../services/syllabusService';
import type {
  SubjectRow,
  SyllabusTopicDifficulty,
  SyllabusTopicRow,
  SyllabusTopicStatus,
} from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import {
  DIFFICULTY_OPTIONS,
  TOPIC_STATUS_OPTIONS,
  compareTopics,
  getInvalidParentIds,
} from './syllabusUtils';

interface SyllabusTopicModalProps {
  open: boolean;
  editingTopic: SyllabusTopicRow | null;
  subjects: SubjectRow[];
  allTopics: SyllabusTopicRow[];
  defaultSubjectId?: string | null;
  defaultParentId?: string | null;
  onSave: (input: SyllabusTopicInput) => Promise<void>;
  onClose: () => void;
}

export function SyllabusTopicModal({
  open,
  editingTopic,
  subjects,
  allTopics,
  defaultSubjectId = null,
  defaultParentId = null,
  onSave,
  onClose,
}: SyllabusTopicModalProps) {
  const [subjectId, setSubjectId] = useState('');
  const [parentTopicId, setParentTopicId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState<SyllabusTopicDifficulty>('medium');
  const [status, setStatus] = useState<SyllabusTopicStatus>('not_started');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTopic) {
      setSubjectId(editingTopic.subject_id);
      setParentTopicId(editingTopic.parent_topic_id ?? '');
      setTitle(editingTopic.title);
      setDescription(editingTopic.description ?? '');
      setDifficulty(editingTopic.difficulty);
      setStatus(editingTopic.status);
      setEstimatedMinutes(
        editingTopic.estimated_minutes !== null ? String(editingTopic.estimated_minutes) : '',
      );
      setSortOrder(String(editingTopic.sort_order));
    } else {
      const initialSubject =
        defaultSubjectId ||
        (defaultParentId
          ? allTopics.find((t) => t.id === defaultParentId)?.subject_id ?? ''
          : '') ||
        subjects.find((s) => !s.is_archived)?.id ||
        subjects[0]?.id ||
        '';
      const siblingCount = allTopics.filter(
        (t) =>
          t.subject_id === initialSubject &&
          (t.parent_topic_id ?? '') === (defaultParentId ?? ''),
      ).length;
      setSubjectId(initialSubject);
      setParentTopicId(defaultParentId ?? '');
      setTitle('');
      setDescription('');
      setDifficulty('medium');
      setStatus('not_started');
      setEstimatedMinutes('');
      setSortOrder(String(siblingCount));
    }
  }, [open, editingTopic, defaultSubjectId, defaultParentId, subjects, allTopics]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  const invalidParentIds = useMemo(
    () => getInvalidParentIds(allTopics, editingTopic?.id ?? null),
    [allTopics, editingTopic],
  );

  const parentCandidates = useMemo(() => {
    if (!subjectId) return [];
    return allTopics
      .filter((t) => t.subject_id === subjectId && !invalidParentIds.has(t.id))
      .sort(compareTopics);
  }, [allTopics, subjectId, invalidParentIds]);

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    // Clear parent if it does not belong to the newly chosen subject
    if (parentTopicId) {
      const parent = allTopics.find((t) => t.id === parentTopicId);
      if (!parent || parent.subject_id !== nextSubjectId) {
        setParentTopicId('');
      }
    }
  };

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!subjectId) {
      setError('Please select a subject for this syllabus topic.');
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Topic title is required.');
      return;
    }

    let parsedMinutes: number | null = null;
    if (estimatedMinutes.trim()) {
      const num = Number(estimatedMinutes.trim());
      if (
        !Number.isFinite(num) ||
        num < SYLLABUS_LIMITS.minutesMin ||
        num > SYLLABUS_LIMITS.minutesMax
      ) {
        setError(
          `Estimated study time must be between ${SYLLABUS_LIMITS.minutesMin} and ${SYLLABUS_LIMITS.minutesMax} minutes.`,
        );
        return;
      }
      parsedMinutes = Math.round(num);
    }

    const parsedOrder = sortOrder.trim() ? Number(sortOrder.trim()) : 0;
    if (!Number.isFinite(parsedOrder) || parsedOrder < 0) {
      setError('Sort order must be 0 or greater.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        subject_id: subjectId,
        parent_topic_id: parentTopicId || null,
        title: trimmedTitle,
        description: description.trim(),
        difficulty,
        status,
        estimated_minutes: parsedMinutes,
        sort_order: Math.floor(parsedOrder),
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save this syllabus topic.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const hasSubjects = subjects.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="syllabus-topic-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2
            id="syllabus-topic-modal-title"
            className="text-lg font-semibold text-slate-950 dark:text-white"
          >
            {editingTopic
              ? 'Edit syllabus topic'
              : defaultParentId
                ? 'Add subtopic'
                : 'Add syllabus topic'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close topic form"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {!hasSubjects && (
              <AlertBanner variant="warning" title="Create a subject first">
                Syllabus topics must belong to a subject. Add a subject under Academic Management
                before creating syllabus topics.
              </AlertBanner>
            )}

            {error && <AlertBanner variant="error">{error}</AlertBanner>}

            <div>
              <label
                htmlFor="topic-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Title <span className="text-red-600">*</span>
              </label>
              <input
                id="topic-title"
                type="text"
                required
                maxLength={SYLLABUS_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Unit 2: Dynamic Programming"
                className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="topic-subject"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Subject <span className="text-red-600">*</span>
                </label>
                <select
                  id="topic-subject"
                  required
                  value={subjectId}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  disabled={!hasSubjects}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Select subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.subject_code ? `${subject.subject_code} · ${subject.name}` : subject.name}
                      {subject.is_archived ? ' (Archived)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="topic-parent"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Parent topic (optional)
                </label>
                <select
                  id="topic-parent"
                  value={parentTopicId}
                  onChange={(e) => setParentTopicId(e.target.value)}
                  disabled={!subjectId}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">None (top-level topic)</option>
                  {parentCandidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="topic-difficulty"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Difficulty
                </label>
                <select
                  id="topic-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as SyllabusTopicDifficulty)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {DIFFICULTY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="topic-status"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Preparation status
                </label>
                <select
                  id="topic-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SyllabusTopicStatus)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {TOPIC_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="topic-minutes"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Estimated study time (minutes)
                </label>
                <input
                  id="topic-minutes"
                  type="number"
                  min={SYLLABUS_LIMITS.minutesMin}
                  max={SYLLABUS_LIMITS.minutesMax}
                  step={1}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  placeholder="e.g., 45"
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="topic-sort-order"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Sort order
                </label>
                <input
                  id="topic-sort-order"
                  type="number"
                  min={0}
                  step={1}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="topic-description"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Notes / description
              </label>
              <textarea
                id="topic-description"
                rows={3}
                maxLength={SYLLABUS_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key sub-concepts, textbook chapters, or problem sets to cover..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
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
              disabled={submitting || !hasSubjects}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {submitting
                  ? 'Saving...'
                  : editingTopic
                    ? 'Save changes'
                    : defaultParentId
                      ? 'Add subtopic'
                      : 'Add topic'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

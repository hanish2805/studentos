import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import {
  ASSIGNMENT_LIMITS,
  type AssignmentInput,
} from '../../services/assignmentService';
import type {
  AssignmentPriority,
  AssignmentRow,
  AssignmentStatus,
  SubjectRow,
} from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import {
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
  SUBMISSION_TYPE_SUGGESTIONS,
  combineFormDateTimeToIso,
  parseDueDateToFormFields,
} from './assignmentUtils';

interface AssignmentModalProps {
  open: boolean;
  editingAssignment: AssignmentRow | null;
  subjects: SubjectRow[];
  defaultDueDateKey?: string | null;
  onSave: (input: AssignmentInput) => Promise<void>;
  onClose: () => void;
}

export function AssignmentModal({
  open,
  editingAssignment,
  subjects,
  defaultDueDateKey = null,
  onSave,
  onClose,
}: AssignmentModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<AssignmentPriority>('medium');
  const [status, setStatus] = useState<AssignmentStatus>('pending');
  const [submissionType, setSubmissionType] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isEditing = Boolean(editingAssignment);

  // Show active subjects first; keep currently linked archived subject selectable when editing.
  const selectableSubjects = subjects.filter(
    (subject) => !subject.is_archived || subject.id === editingAssignment?.subject_id,
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (editingAssignment) {
      const dueParts = parseDueDateToFormFields(editingAssignment.due_date);
      setTitle(editingAssignment.title);
      setDescription(editingAssignment.description ?? '');
      setSubjectId(editingAssignment.subject_id ?? '');
      setDueDate(dueParts.date);
      setDueTime(dueParts.time);
      setPriority(editingAssignment.priority);
      setStatus(editingAssignment.status);
      setSubmissionType(editingAssignment.submission_type ?? '');
    } else {
      setTitle('');
      setDescription('');
      setSubjectId('');
      setDueDate(defaultDueDateKey ?? '');
      setDueTime('');
      setPriority('medium');
      setStatus('pending');
      setSubmissionType('');
    }
  }, [open, editingAssignment, defaultDueDateKey]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Assignment title is required.');
      return;
    }
    if (trimmedTitle.length > ASSIGNMENT_LIMITS.titleMax) {
      setError(
        `Assignment title must be ${ASSIGNMENT_LIMITS.titleMax} characters or fewer.`,
      );
      return;
    }
    if (description.length > ASSIGNMENT_LIMITS.descriptionMax) {
      setError(
        `Description must be ${ASSIGNMENT_LIMITS.descriptionMax} characters or fewer.`,
      );
      return;
    }
    if (submissionType.trim().length > ASSIGNMENT_LIMITS.submissionTypeMax) {
      setError(
        `Submission type must be ${ASSIGNMENT_LIMITS.submissionTypeMax} characters or fewer.`,
      );
      return;
    }

    if (subjectId && !selectableSubjects.some((subject) => subject.id === subjectId)) {
      setError('Please select one of your existing subjects or choose No subject.');
      return;
    }

    if (dueTime && !dueDate) {
      setError('Please select a due date before setting a due time.');
      return;
    }

    let dueDateIso: string | null = null;
    try {
      dueDateIso = combineFormDateTimeToIso(dueDate, dueTime);
    } catch (dateErr: unknown) {
      setError(dateErr instanceof Error ? dateErr.message : 'Please enter a valid due date.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: trimmedTitle,
        description,
        subject_id: subjectId || null,
        due_date: dueDateIso,
        priority,
        status,
        submission_type: submissionType,
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save this assignment. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assignment-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !saving && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="assignment-modal-title"
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              {isEditing ? 'Edit assignment' : 'New assignment'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isEditing
                ? 'Update deadline, priority, subject, or completion status.'
                : 'Add coursework details and an optional subject or deadline.'}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-4">
            {error && <AlertBanner variant="error">{error}</AlertBanner>}

            {/* Title */}
            <div>
              <label
                htmlFor="assignment-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Assignment title <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="assignment-title"
                type="text"
                required
                maxLength={ASSIGNMENT_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Operating Systems Lab 3 Report"
                className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {/* Subject */}
            <div>
              <label
                htmlFor="assignment-subject"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Subject <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
              </label>
              <select
                id="assignment-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">No subject</option>
                {selectableSubjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.subject_code ? `${subject.subject_code} — ${subject.name}` : subject.name}
                    {subject.is_archived ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Due date & Due time */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="assignment-due-date"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Due date{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      (optional)
                    </span>
                  </label>
                  {dueDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDueDate('');
                        setDueTime('');
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="assignment-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="assignment-due-time"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Due time{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    (defaults to 11:59 PM)
                  </span>
                </label>
                <input
                  id="assignment-due-time"
                  type="time"
                  value={dueTime}
                  disabled={!dueDate}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Priority & Status */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="assignment-priority"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Priority
                </label>
                <select
                  id="assignment-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as AssignmentPriority)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {PRIORITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="assignment-status"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Status
                </label>
                <select
                  id="assignment-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AssignmentStatus)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Submission type */}
            <div>
              <label
                htmlFor="assignment-submission-type"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Submission type{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
              </label>
              <input
                id="assignment-submission-type"
                type="text"
                list="assignment-submission-types"
                maxLength={ASSIGNMENT_LIMITS.submissionTypeMax}
                value={submissionType}
                onChange={(e) => setSubmissionType(e.target.value)}
                placeholder="e.g., Online Portal, PDF Report, GitHub Repository"
                className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <datalist id="assignment-submission-types">
                {SUBMISSION_TYPE_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            {/* Description */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="assignment-description"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Description{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    (optional)
                  </span>
                </label>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                  {description.length}/{ASSIGNMENT_LIMITS.descriptionMax}
                </span>
              </div>
              <textarea
                id="assignment-description"
                rows={4}
                maxLength={ASSIGNMENT_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Include rubric notes, submission links, chapters to review, or checklist items..."
                className="mt-1.5 block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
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
              <span>
                {saving
                  ? isEditing
                    ? 'Saving...'
                    : 'Creating...'
                  : isEditing
                    ? 'Save changes'
                    : 'Create assignment'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

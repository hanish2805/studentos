import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { EXAM_LIMITS, type ExamInput } from '../../services/examService';
import type { ExamRow, ExamStatus, ExamType, SubjectRow } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import {
  EXAM_STATUS_OPTIONS,
  EXAM_TYPE_OPTIONS,
  formatTimeForInput,
} from './examUtils';

interface ExamModalProps {
  open: boolean;
  editingExam: ExamRow | null;
  subjects: SubjectRow[];
  defaultExamDate?: string | null;
  onSave: (input: ExamInput) => Promise<void>;
  onClose: () => void;
}

export function ExamModal({
  open,
  editingExam,
  subjects,
  defaultExamDate = null,
  onSave,
  onClose,
}: ExamModalProps) {
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [examType, setExamType] = useState<ExamType>('midterm');
  const [examDate, setExamDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<ExamStatus>('scheduled');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isEditing = Boolean(editingExam);

  // Show active subjects; keep currently linked archived subject selectable when editing.
  const selectableSubjects = subjects.filter(
    (subject) => !subject.is_archived || subject.id === editingExam?.subject_id,
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (editingExam) {
      setTitle(editingExam.title);
      setSubjectId(editingExam.subject_id ?? '');
      setExamType(editingExam.exam_type);
      setExamDate(editingExam.exam_date);
      setStartTime(formatTimeForInput(editingExam.start_time));
      setEndTime(formatTimeForInput(editingExam.end_time));
      setLocation(editingExam.location ?? '');
      setStatus(editingExam.status);
      setDescription(editingExam.description ?? '');
    } else {
      setTitle('');
      setSubjectId('');
      setExamType('midterm');
      setExamDate(defaultExamDate ?? '');
      setStartTime('');
      setEndTime('');
      setLocation('');
      setStatus('scheduled');
      setDescription('');
    }
  }, [open, editingExam, defaultExamDate]);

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
      setError('Exam title is required.');
      return;
    }
    if (trimmedTitle.length > EXAM_LIMITS.titleMax) {
      setError(`Exam title must be ${EXAM_LIMITS.titleMax} characters or fewer.`);
      return;
    }
    if (!examDate.trim()) {
      setError('Exam date is required.');
      return;
    }
    if (subjectId && !selectableSubjects.some((subject) => subject.id === subjectId)) {
      setError('Please select one of your existing subjects or choose No subject.');
      return;
    }
    if (endTime && !startTime) {
      setError('Please enter a start time before setting an end time.');
      return;
    }
    if (startTime && endTime && endTime <= startTime) {
      setError('End time must be later than start time.');
      return;
    }
    if (location.trim().length > EXAM_LIMITS.locationMax) {
      setError(`Location must be ${EXAM_LIMITS.locationMax} characters or fewer.`);
      return;
    }
    if (description.length > EXAM_LIMITS.descriptionMax) {
      setError(`Description must be ${EXAM_LIMITS.descriptionMax} characters or fewer.`);
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: trimmedTitle,
        subject_id: subjectId || null,
        exam_type: examType,
        exam_date: examDate.trim(),
        start_time: startTime.trim() || null,
        end_time: endTime.trim() || null,
        location,
        description,
        status,
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save this exam. Please try again.',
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
      aria-labelledby="exam-modal-title"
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
              id="exam-modal-title"
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              {isEditing ? 'Edit exam' : 'New exam'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isEditing
                ? 'Update exam date, time, venue, type, or status.'
                : 'Schedule an upcoming exam with optional time, venue, and subject.'}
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
                htmlFor="exam-title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Exam title <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="exam-title"
                type="text"
                required
                maxLength={EXAM_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Data Structures Midterm"
                className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {/* Subject & Exam Type */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exam-subject"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Subject{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                </label>
                <select
                  id="exam-subject"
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

              <div>
                <label
                  htmlFor="exam-type"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Exam type
                </label>
                <select
                  id="exam-type"
                  value={examType}
                  onChange={(e) => setExamType(e.target.value as ExamType)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {EXAM_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Date & Status */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exam-date"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Exam date <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  id="exam-date"
                  type="date"
                  required
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="exam-status"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Status
                </label>
                <select
                  id="exam-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ExamStatus)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {EXAM_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Start Time & End Time */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="exam-start-time"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Start time{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      (optional)
                    </span>
                  </label>
                  {startTime && (
                    <button
                      type="button"
                      onClick={() => {
                        setStartTime('');
                        setEndTime('');
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="exam-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStartTime(next);
                    if (!next) setEndTime('');
                  }}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="exam-end-time"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  End time{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    (optional)
                  </span>
                </label>
                <input
                  id="exam-end-time"
                  type="time"
                  value={endTime}
                  disabled={!startTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Location */}
            <div>
              <label
                htmlFor="exam-location"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Location / venue{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
              </label>
              <input
                id="exam-location"
                type="text"
                maxLength={EXAM_LIMITS.locationMax}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Hall B, Room 204 or Online Exam Portal"
                className="mt-1.5 block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {/* Description / Notes */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="exam-description"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Description / notes{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                </label>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                  {description.length}/{EXAM_LIMITS.descriptionMax}
                </span>
              </div>
              <textarea
                id="exam-description"
                rows={4}
                maxLength={EXAM_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Allowed materials, room seat instructions, units covered, or examiner notes..."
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
                    : 'Create exam'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

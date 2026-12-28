import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import type {
  ExamRow,
  StudyGoalProgressRow,
  StudyGoalStatus,
  StudyGoalType,
  SubjectRow,
} from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import {
  GOAL_LIMITS,
  GOAL_STATUS_OPTIONS,
  GOAL_TYPE_OPTIONS,
  getGoalTypeMeta,
  getLocalTodayDateKey,
  validateGoalInput,
} from './goalUtils';

export interface GoalFormValues {
  title: string;
  description: string;
  goal_type: StudyGoalType;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string;
  target_date: string | null;
  subject_id: string | null;
  exam_id: string | null;
  status: StudyGoalStatus;
}

interface GoalFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialGoal?: StudyGoalProgressRow | null;
  subjects: SubjectRow[];
  exams: ExamRow[];
  submitting?: boolean;
  onSubmit: (values: GoalFormValues) => Promise<void>;
  onClose: () => void;
}

export function GoalFormModal({
  open,
  mode,
  initialGoal,
  subjects,
  exams,
  submitting = false,
  onSubmit,
  onClose,
}: GoalFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goalType, setGoalType] = useState<StudyGoalType>('study_hours');
  const [targetValue, setTargetValue] = useState('10');
  const [currentValue, setCurrentValue] = useState('0');
  const [unit, setUnit] = useState('hours');
  const [unitCustomized, setUnitCustomized] = useState(false);
  const [startDate, setStartDate] = useState(() => getLocalTodayDateKey());
  const [targetDate, setTargetDate] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [examId, setExamId] = useState('');
  const [status, setStatus] = useState<StudyGoalStatus>('active');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (mode === 'edit' && initialGoal) {
      setTitle(initialGoal.title);
      setDescription(initialGoal.description ?? '');
      setGoalType(initialGoal.goal_type);
      setTargetValue(String(initialGoal.target_value));
      setCurrentValue(String(initialGoal.current_value));
      setUnit(initialGoal.unit);
      setUnitCustomized(true);
      setStartDate(initialGoal.start_date);
      setTargetDate(initialGoal.target_date ?? '');
      setSubjectId(initialGoal.subject_id ?? '');
      setExamId(initialGoal.exam_id ?? '');
      setStatus(initialGoal.status);
    } else {
      setTitle('');
      setDescription('');
      setGoalType('study_hours');
      setTargetValue('10');
      setCurrentValue('0');
      setUnit('hours');
      setUnitCustomized(false);
      setStartDate(getLocalTodayDateKey());
      setTargetDate('');
      setSubjectId('');
      setExamId('');
      setStatus('active');
    }
  }, [open, mode, initialGoal]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  const compatibleExams = useMemo(() => {
    if (!subjectId) return exams;
    return exams.filter((exam) => !exam.subject_id || exam.subject_id === subjectId);
  }, [exams, subjectId]);

  const activeSubjects = useMemo(
    () => subjects.filter((s) => !s.is_archived || s.id === subjectId),
    [subjects, subjectId],
  );

  if (!open) return null;

  const handleGoalTypeChange = (nextType: StudyGoalType) => {
    setGoalType(nextType);
    if (mode === 'create' && !unitCustomized) {
      setUnit(getGoalTypeMeta(nextType).defaultUnit);
    }
  };

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    if (nextSubjectId && examId) {
      const selectedExam = exams.find((exam) => exam.id === examId);
      if (selectedExam?.subject_id && selectedExam.subject_id !== nextSubjectId) {
        setExamId('');
      }
    }
  };

  const handleExamChange = (nextExamId: string) => {
    setExamId(nextExamId);
    if (!subjectId && nextExamId) {
      const selectedExam = exams.find((exam) => exam.id === nextExamId);
      if (selectedExam?.subject_id) {
        setSubjectId(selectedExam.subject_id);
      }
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    try {
      const parsedTarget = Number(targetValue);
      const parsedCurrent = currentValue.trim() === '' ? 0 : Number(currentValue);

      const validated = validateGoalInput({
        title,
        description,
        goal_type: goalType,
        target_value: parsedTarget,
        current_value: parsedCurrent,
        unit,
        start_date: startDate,
        target_date: targetDate.trim() || null,
      });

      await onSubmit({
        title: validated.title,
        description: validated.description ?? '',
        goal_type: goalType,
        target_value: validated.target_value,
        current_value: validated.current_value,
        unit: validated.unit,
        start_date: validated.start_date,
        target_date: validated.target_date,
        subject_id: subjectId.trim() || null,
        exam_id: examId.trim() || null,
        status,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save study goal.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-form-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !submitting && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="goal-form-modal-title"
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              {mode === 'create' ? 'Create Study Goal' : 'Edit Study Goal'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {mode === 'create'
                ? 'Set a measurable target with optional subject and exam links.'
                : 'Progress percentages and completion timestamps update automatically in the database.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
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

            <div>
              <label
                htmlFor="goal-title"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Goal title <span className="text-red-600">*</span>
              </label>
              <input
                id="goal-title"
                type="text"
                required
                maxLength={GOAL_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Complete 20 hours of Algorithms review"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="goal-type"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Goal type <span className="text-red-600">*</span>
                </label>
                <select
                  id="goal-type"
                  value={goalType}
                  onChange={(e) => handleGoalTypeChange(e.target.value as StudyGoalType)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {GOAL_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="goal-unit"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Unit <span className="text-red-600">*</span>
                </label>
                <input
                  id="goal-unit"
                  type="text"
                  required
                  maxLength={GOAL_LIMITS.unitMax}
                  value={unit}
                  onChange={(e) => {
                    setUnit(e.target.value);
                    setUnitCustomized(true);
                  }}
                  placeholder="hours, sessions, topics..."
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="goal-target-value"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Target value <span className="text-red-600">*</span>
                </label>
                <input
                  id="goal-target-value"
                  type="number"
                  required
                  min="0.01"
                  max={GOAL_LIMITS.maxValue}
                  step="any"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-current-value"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Current value
                </label>
                <input
                  id="goal-current-value"
                  type="number"
                  min="0"
                  max={GOAL_LIMITS.maxValue}
                  step="any"
                  value={currentValue}
                  onChange={(e) => setCurrentValue(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="goal-start-date"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Start date <span className="text-red-600">*</span>
                </label>
                <input
                  id="goal-start-date"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="goal-target-date"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Target date <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="goal-target-date"
                  type="date"
                  min={startDate || undefined}
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="goal-subject"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Subject <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <select
                  id="goal-subject"
                  value={subjectId}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">No linked subject</option>
                  {activeSubjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                      {subject.subject_code ? ` (${subject.subject_code})` : ''}
                      {subject.is_archived ? ' [Archived]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="goal-exam"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Exam <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <select
                  id="goal-exam"
                  value={examId}
                  onChange={(e) => handleExamChange(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">No linked exam</option>
                  {compatibleExams.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.title} ({exam.exam_date})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {mode === 'edit' && (
              <div>
                <label
                  htmlFor="goal-status"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Status
                </label>
                <select
                  id="goal-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StudyGoalStatus)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {GOAL_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="goal-description"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Description <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="goal-description"
                rows={3}
                maxLength={GOAL_LIMITS.descriptionMax}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes on how you plan to reach this goal..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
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
              disabled={submitting}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {submitting
                  ? mode === 'create'
                    ? 'Creating...'
                    : 'Saving...'
                  : mode === 'create'
                    ? 'Create Goal'
                    : 'Save Changes'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

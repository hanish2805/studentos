import { useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Pause,
  Pencil,
  Play,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type { StudyGoalProgressRow, StudyGoalStatus } from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import { ExamTypeBadge } from '../exams/ExamTypeBadge';
import { formatExamDateShort } from '../exams/examUtils';
import {
  GOAL_LIMITS,
  formatGoalDate,
  formatGoalNumber,
  getGoalDeadlineInfo,
  getGoalStatusMeta,
  getGoalTypeMeta,
} from './goalUtils';

interface GoalDetailModalProps {
  goal: StudyGoalProgressRow | null;
  busy?: boolean;
  onClose: () => void;
  onUpdateProgress: (goal: StudyGoalProgressRow, nextValue: number) => Promise<void>;
  onStatusChange: (goal: StudyGoalProgressRow, nextStatus: StudyGoalStatus) => Promise<void>;
  onEdit: (goal: StudyGoalProgressRow) => void;
  onDelete: (goal: StudyGoalProgressRow) => void;
}

export function GoalDetailModal({
  goal,
  busy = false,
  onClose,
  onUpdateProgress,
  onStatusChange,
  onEdit,
  onDelete,
}: GoalDetailModalProps) {
  const [progressInput, setProgressInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savingProgress, setSavingProgress] = useState(false);

  useEffect(() => {
    if (goal) {
      setProgressInput(String(goal.current_value));
      setError(null);
    }
  }, [goal]);

  useEffect(() => {
    if (!goal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && !savingProgress) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goal, busy, savingProgress, onClose]);

  if (!goal) return null;

  const typeMeta = getGoalTypeMeta(goal.goal_type);
  const statusMeta = getGoalStatusMeta(goal.status);
  const deadline = getGoalDeadlineInfo(goal);
  const cappedPercent = Math.max(0, Math.min(100, Number(goal.progress_percent) || 0));
  const rawPercent = Number(goal.raw_progress_percent) || 0;
  const isOverdueActive = goal.status === 'active' && deadline.isOverdue && !goal.is_target_reached;
  const barClass = isOverdueActive ? 'bg-red-600 dark:bg-red-500' : statusMeta.barClass;

  const handleProgressSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const value = Number(progressInput);
    if (!Number.isFinite(value) || value < 0 || value > GOAL_LIMITS.maxValue) {
      setError(`Current value must be between 0 and ${GOAL_LIMITS.maxValue}.`);
      return;
    }

    setSavingProgress(true);
    try {
      await onUpdateProgress(goal, value);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update progress.');
    } finally {
      setSavingProgress(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-detail-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !busy && !savingProgress && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${typeMeta.dotClass}`} aria-hidden="true" />
                {typeMeta.label}
              </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  isOverdueActive
                    ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                    : statusMeta.badgeClass
                }`}
              >
                {isOverdueActive ? 'Overdue' : statusMeta.label}
              </span>
              {goal.is_target_reached && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  Target reached
                </span>
              )}
            </div>
            <h2
              id="goal-detail-modal-title"
              className="mt-2 text-lg font-semibold leading-snug text-slate-950 dark:text-white"
            >
              {goal.title}
            </h2>
          </div>

          <button
            type="button"
            disabled={busy || savingProgress}
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          {goal.description && (
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {goal.description}
            </p>
          )}

          {/* View-calculated progress metrics */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-semibold text-slate-950 tabular-nums dark:text-white">
                {formatGoalNumber(goal.current_value)} / {formatGoalNumber(goal.target_value)}{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">{goal.unit}</span>
              </span>
              <span className="flex items-center gap-2 font-mono text-sm font-semibold tabular-nums text-slate-950 dark:text-white">
                <span>{formatGoalNumber(cappedPercent)}%</span>
                {rawPercent > 100 && (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {formatGoalNumber(rawPercent)}% raw
                  </span>
                )}
              </span>
            </div>

            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                style={{ width: `${cappedPercent}%` }}
              />
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Remaining</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {formatGoalNumber(goal.remaining_value)} {goal.unit}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Target Reached</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {goal.is_target_reached ? 'Yes' : 'Not yet'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Deadline</dt>
                <dd
                  className={`mt-0.5 inline-flex items-center gap-1 font-semibold ${
                    isOverdueActive
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{deadline.label}</span>
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">Overdue</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {isOverdueActive ? 'Yes' : 'No'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Inline quick progress update */}
          <form
            onSubmit={(e) => void handleProgressSubmit(e)}
            className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
          >
            <label
              htmlFor="quick-progress-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Update current value ({goal.unit})
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                id="quick-progress-input"
                type="number"
                min="0"
                max={GOAL_LIMITS.maxValue}
                step="any"
                value={progressInput}
                onChange={(e) => setProgressInput(e.target.value)}
                className="h-9 w-36 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={savingProgress || busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {savingProgress && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Save progress</span>
              </button>
              <button
                type="button"
                disabled={savingProgress || busy}
                onClick={() => setProgressInput(String(goal.target_value))}
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Set to target ({formatGoalNumber(goal.target_value)})
              </button>
            </div>
          </form>

          {/* Linked records & schedule metadata */}
          <dl className="grid gap-3 rounded-xl border border-slate-200 p-4 text-xs sm:grid-cols-2 dark:border-slate-800">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Subject</dt>
              <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                {goal.subject_name ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs border border-black/10 dark:border-white/20"
                      style={{ backgroundColor: goal.subject_color ?? '#64748B' }}
                      aria-hidden="true"
                    />
                    <span>
                      {goal.subject_name}
                      {goal.subject_code ? ` (${goal.subject_code})` : ''}
                    </span>
                  </span>
                ) : (
                  <span className="font-normal text-slate-400">None</span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-slate-500 dark:text-slate-400">Linked Exam</dt>
              <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                {goal.exam_title ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{goal.exam_title}</span>
                    {goal.exam_type && <ExamTypeBadge examType={goal.exam_type} />}
                    {goal.exam_date && (
                      <span className="text-slate-500 dark:text-slate-400">
                        ({formatExamDateShort(goal.exam_date)})
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="font-normal text-slate-400">None</span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-slate-500 dark:text-slate-400">Start Date</dt>
              <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-slate-100">
                {formatGoalDate(goal.start_date)}
              </dd>
            </div>

            <div>
              <dt className="text-slate-500 dark:text-slate-400">Target Date</dt>
              <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-slate-100">
                {formatGoalDate(goal.target_date)}
              </dd>
            </div>

            {goal.completed_at && (
              <div className="sm:col-span-2">
                <dt className="text-slate-500 dark:text-slate-400">Completed At (DB managed)</dt>
                <dd className="mt-1 font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                  {new Date(goal.completed_at).toLocaleString()}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center gap-2">
            {goal.status === 'active' && (
              <>
                <button
                  type="button"
                  disabled={busy || savingProgress}
                  onClick={() => void onStatusChange(goal, 'completed')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark Completed</span>
                </button>
                <button
                  type="button"
                  disabled={busy || savingProgress}
                  onClick={() => void onStatusChange(goal, 'paused')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  disabled={busy || savingProgress}
                  onClick={() => void onStatusChange(goal, 'cancelled')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </>
            )}

            {goal.status !== 'active' && (
              <button
                type="button"
                disabled={busy || savingProgress}
                onClick={() => void onStatusChange(goal, 'active')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{goal.status === 'paused' ? 'Resume Goal' : 'Reopen as Active'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy || savingProgress}
              onClick={() => onEdit(goal)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              disabled={busy || savingProgress}
              onClick={() => onDelete(goal)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

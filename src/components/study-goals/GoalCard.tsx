import {
  Ban,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Eye,
  Pause,
  Pencil,
  Play,
  Trash2,
  Trophy,
} from 'lucide-react';
import type { StudyGoalProgressRow, StudyGoalStatus } from '../../types/database';
import {
  formatGoalDate,
  formatGoalNumber,
  getGoalDeadlineInfo,
  getGoalStatusMeta,
  getGoalTypeMeta,
} from './goalUtils';

interface GoalCardProps {
  goal: StudyGoalProgressRow;
  busy?: boolean;
  onView: (goal: StudyGoalProgressRow) => void;
  onEdit: (goal: StudyGoalProgressRow) => void;
  onStatusChange: (goal: StudyGoalProgressRow, nextStatus: StudyGoalStatus) => void;
  onDelete: (goal: StudyGoalProgressRow) => void;
}

export function GoalCard({
  goal,
  busy = false,
  onView,
  onEdit,
  onStatusChange,
  onDelete,
}: GoalCardProps) {
  const typeMeta = getGoalTypeMeta(goal.goal_type);
  const statusMeta = getGoalStatusMeta(goal.status);
  const deadline = getGoalDeadlineInfo(goal);
  const cappedPercent = Math.max(0, Math.min(100, Number(goal.progress_percent) || 0));
  const rawPercent = Number(goal.raw_progress_percent) || 0;
  const isOverdueActive = goal.status === 'active' && deadline.isOverdue && !goal.is_target_reached;

  const progressBarClass = isOverdueActive
    ? 'bg-red-600 dark:bg-red-500'
    : statusMeta.barClass;

  const deadlineToneClass = isOverdueActive
    ? 'text-red-700 dark:text-red-400 font-medium'
    : goal.status === 'active' && deadline.daysRemaining !== null && deadline.daysRemaining <= 3
      ? 'text-amber-700 dark:text-amber-400 font-medium'
      : 'text-slate-500 dark:text-slate-400';

  const cardBorderClass = isOverdueActive
    ? 'border-red-200 dark:border-red-900/60'
    : 'border-slate-200 dark:border-slate-800';

  return (
    <article
      className={`flex h-full flex-col rounded-xl border ${cardBorderClass} bg-white p-5 transition-colors hover:border-slate-300 dark:bg-slate-900 dark:hover:border-slate-700`}
    >
      {/* Top badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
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
        </div>

        {goal.is_target_reached && (
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
            <Trophy className="h-3 w-3" aria-hidden="true" />
            Target reached
          </span>
        )}
      </div>

      {/* Title & optional description */}
      <button
        type="button"
        onClick={() => onView(goal)}
        className="mt-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-950 hover:text-blue-700 dark:text-white dark:hover:text-blue-400">
          {goal.title}
        </h3>
      </button>

      {goal.description && (
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {goal.description}
        </p>
      )}

      {/* Optional subject / exam links */}
      {(goal.subject_name || goal.exam_title) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          {goal.subject_name && (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                style={{ backgroundColor: goal.subject_color ?? '#64748B' }}
                aria-hidden="true"
              />
              <span className="truncate">{goal.subject_name}</span>
            </span>
          )}
          {goal.exam_title && (
            <span className="inline-flex min-w-0 items-center gap-1 text-slate-500 dark:text-slate-400">
              <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{goal.exam_title}</span>
            </span>
          )}
        </div>
      )}

      {/* Progress block (values from public.study_goals_progress) */}
      <div className="mt-4 space-y-2">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-medium text-slate-900 tabular-nums dark:text-slate-100">
            {formatGoalNumber(goal.current_value)} / {formatGoalNumber(goal.target_value)}{' '}
            <span className="font-normal text-slate-500 dark:text-slate-400">{goal.unit}</span>
          </span>
          <span className="flex items-center gap-1.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            <span>{formatGoalNumber(cappedPercent)}%</span>
            {rawPercent > 100 && (
              <span className="rounded bg-emerald-50 px-1 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                {formatGoalNumber(rawPercent)}% raw
              </span>
            )}
          </span>
        </div>

        <div
          className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          role="progressbar"
          aria-valuenow={Math.round(cappedPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${goal.title} progress`}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${progressBarClass}`}
            style={{ width: `${cappedPercent}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
          <span className="text-slate-500 dark:text-slate-400">
            {Number(goal.remaining_value) > 0
              ? `${formatGoalNumber(goal.remaining_value)} ${goal.unit} remaining`
              : '0 remaining'}
          </span>
          <span className={`inline-flex items-center gap-1 ${deadlineToneClass}`}>
            <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{deadline.label}</span>
          </span>
        </div>

        {goal.target_date && (
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Target date: {formatGoalDate(goal.target_date)}
          </p>
        )}
      </div>

      {/* Footer actions */}
      <div className="mt-auto pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onView(goal)}
            aria-label={`View details for ${goal.title}`}
            title="View details"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Details</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(goal)}
            aria-label={`Edit ${goal.title}`}
            title="Edit goal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-950 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {goal.status === 'active' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatusChange(goal, 'completed')}
                aria-label={`Mark ${goal.title} completed`}
                title="Mark completed"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatusChange(goal, 'paused')}
                aria-label={`Pause ${goal.title}`}
                title="Pause goal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onStatusChange(goal, 'cancelled')}
                aria-label={`Cancel ${goal.title}`}
                title="Cancel goal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}

          {(goal.status === 'paused' || goal.status === 'completed' || goal.status === 'cancelled') && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStatusChange(goal, 'active')}
              aria-label={`Resume ${goal.title}`}
              title={goal.status === 'paused' ? 'Resume goal' : 'Reopen as active'}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              <span>{goal.status === 'paused' ? 'Resume' : 'Reopen'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(goal)}
            aria-label={`Delete ${goal.title}`}
            title="Delete goal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        </div>
      </div>
    </article>
  );
}

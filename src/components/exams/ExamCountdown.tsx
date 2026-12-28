import type { ExamRow } from '../../types/database';
import { getExamCountdown } from './examUtils';

interface ExamCountdownProps {
  exam: ExamRow;
  now?: Date;
  variant?: 'inline' | 'badge';
  className?: string;
}

export function ExamCountdown({
  exam,
  now,
  variant = 'inline',
  className = '',
}: ExamCountdownProps) {
  const countdown = getExamCountdown(exam, now);

  if (variant === 'badge') {
    const badgeClass =
      countdown.tone === 'urgent'
        ? 'border-red-600/30 bg-red-600/10 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300'
        : countdown.tone === 'soon' || countdown.tone === 'past'
          ? 'border-amber-600/30 bg-amber-600/10 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
          : countdown.tone === 'completed'
            ? 'border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
            : countdown.tone === 'cancelled'
              ? 'border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
              : 'border-blue-600/30 bg-blue-600/10 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300';

    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap ${badgeClass} ${className}`}
      >
        {countdown.label}
      </span>
    );
  }

  const textClass =
    countdown.tone === 'urgent'
      ? 'text-red-700 dark:text-red-400'
      : countdown.tone === 'soon' || countdown.tone === 'past'
        ? 'text-amber-700 dark:text-amber-400'
        : countdown.tone === 'completed'
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-slate-500 dark:text-slate-400';

  return (
    <span className={`text-xs font-medium tabular-nums whitespace-nowrap ${textClass} ${className}`}>
      {countdown.label}
    </span>
  );
}

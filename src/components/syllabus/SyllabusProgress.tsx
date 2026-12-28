import { Clock } from 'lucide-react';
import {
  TOPIC_STATUS_OPTIONS,
  formatEstimatedMinutes,
  type SyllabusProgressStats,
} from './syllabusUtils';

interface SyllabusProgressProps {
  stats: SyllabusProgressStats;
  label?: string;
}

export function SyllabusProgress({ stats, label = 'Syllabus progress' }: SyllabusProgressProps) {
  const { total, notStarted, inProgress, revised, mastered, completionPercent, totalMinutes } =
    stats;

  const segments = [
    {
      key: 'mastered',
      label: 'Mastered',
      count: mastered,
      barClass: TOPIC_STATUS_OPTIONS[3].barClass,
      dotClass: TOPIC_STATUS_OPTIONS[3].dotClass,
    },
    {
      key: 'revised',
      label: 'Revised',
      count: revised,
      barClass: TOPIC_STATUS_OPTIONS[2].barClass,
      dotClass: TOPIC_STATUS_OPTIONS[2].dotClass,
    },
    {
      key: 'in_progress',
      label: 'In Progress',
      count: inProgress,
      barClass: TOPIC_STATUS_OPTIONS[1].barClass,
      dotClass: TOPIC_STATUS_OPTIONS[1].dotClass,
    },
    {
      key: 'not_started',
      label: 'Not Started',
      count: notStarted,
      barClass: TOPIC_STATUS_OPTIONS[0].barClass,
      dotClass: TOPIC_STATUS_OPTIONS[0].dotClass,
    },
  ];

  return (
    <section
      aria-label={label}
      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-slate-950 tabular-nums dark:text-white">
              {completionPercent}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              revised or mastered ({revised + mastered} of {total}{' '}
              {total === 1 ? 'topic' : 'topics'})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Estimated total:{' '}
            <strong className="font-medium text-slate-800 tabular-nums dark:text-slate-200">
              {totalMinutes > 0 ? formatEstimatedMinutes(totalMinutes) : 'Not set'}
            </strong>
          </span>
        </div>
      </div>

      {/* Multi-segment progress bar */}
      <div
        role="progressbar"
        aria-valuenow={completionPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${completionPercent}% of syllabus topics revised or mastered`}
        className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
      >
        {total > 0 &&
          segments.map((segment) => {
            if (segment.count === 0) return null;
            const width = (segment.count / total) * 100;
            return (
              <div
                key={segment.key}
                className={`h-full transition-all duration-300 ${segment.barClass}`}
                style={{ width: `${width}%` }}
                title={`${segment.label}: ${segment.count}`}
              />
            );
          })}
      </div>

      {/* Counts grid */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-950 tabular-nums dark:text-white">
            {total}
          </p>
        </div>
        {segments.map((segment) => (
          <div
            key={segment.key}
            className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
          >
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span className={`h-1.5 w-1.5 rounded-full ${segment.dotClass}`} aria-hidden="true" />
              <span>{segment.label}</span>
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-950 tabular-nums dark:text-white">
              {segment.count}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

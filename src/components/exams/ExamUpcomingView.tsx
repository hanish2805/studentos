import { Calendar, Clock, MapPin } from 'lucide-react';
import type { ExamRow, SubjectRow } from '../../types/database';
import { ExamCountdown } from './ExamCountdown';
import { ExamTypeBadge } from './ExamTypeBadge';
import {
  formatExamDateDisplay,
  formatExamTimeRange,
  getExamStatusMeta,
  groupExamsForUpcomingView,
} from './examUtils';

interface ExamUpcomingViewProps {
  exams: ExamRow[];
  subjectMap: Map<string, SubjectRow>;
  now?: Date;
  onSelectExam: (exam: ExamRow) => void;
}

export function ExamUpcomingView({
  exams,
  subjectMap,
  now,
  onSelectExam,
}: ExamUpcomingViewProps) {
  const referenceNow = now ?? new Date();
  const groups = groupExamsForUpcomingView(exams, referenceNow);

  const sections: Array<{
    key: string;
    title: string;
    description: string;
    items: ExamRow[];
    muted?: boolean;
  }> = [
    {
      key: 'today',
      title: 'Today',
      description: 'Exams scheduled for today or overdue without completion',
      items: groups.today,
    },
    {
      key: 'tomorrow',
      title: 'Tomorrow',
      description: 'Coming up tomorrow',
      items: groups.tomorrow,
    },
    {
      key: 'this-week',
      title: 'This Week',
      description: 'Scheduled within the next 2–6 days',
      items: groups.thisWeek,
    },
    {
      key: 'later',
      title: 'Later',
      description: 'Scheduled a week or more from now',
      items: groups.later,
    },
    {
      key: 'done-or-cancelled',
      title: 'Completed / Cancelled',
      description: 'Past or cancelled examinations',
      items: groups.doneOrCancelled,
      muted: true,
    },
  ];

  const nonEmptySections = sections.filter((section) => section.items.length > 0);

  if (nonEmptySections.length === 0) {
    return null;
  }

  return (
    <div className="space-y-5">
      {nonEmptySections.map((section) => (
        <section
          key={section.key}
          aria-label={section.title}
          className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60 sm:px-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                {section.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{section.description}</p>
            </div>
            <span className="font-mono text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {section.items.length}
            </span>
          </div>

          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {section.items.map((exam) => {
              const subject = exam.subject_id ? subjectMap.get(exam.subject_id) : undefined;
              const statusMeta = getExamStatusMeta(exam.status);
              const isCancelled = exam.status === 'cancelled';
              const isCompleted = exam.status === 'completed';

              return (
                <li key={exam.id}>
                  <button
                    type="button"
                    onClick={() => onSelectExam(exam)}
                    className={`flex w-full flex-col gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                      section.muted ? 'opacity-85 hover:opacity-100' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`truncate text-sm font-semibold ${
                            isCancelled
                              ? 'text-slate-400 line-through dark:text-slate-500'
                              : isCompleted
                                ? 'text-slate-600 line-through dark:text-slate-400'
                                : 'text-slate-950 dark:text-white'
                          }`}
                        >
                          {exam.title}
                        </span>
                        <ExamTypeBadge examType={exam.exam_type} />
                        {exam.status !== 'scheduled' && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              aria-hidden="true"
                            />
                            {statusMeta.label}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {subject && (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-xs border border-black/10 dark:border-white/20"
                              style={{ backgroundColor: subject.color ?? '#64748B' }}
                              aria-hidden="true"
                            />
                            <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                              {subject.subject_code
                                ? `${subject.subject_code} · ${subject.name}`
                                : subject.name}
                            </span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {formatExamDateDisplay(exam.exam_date)}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {formatExamTimeRange(exam.start_time, exam.end_time)}
                        </span>
                        {exam.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{exam.location}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <ExamCountdown exam={exam} now={referenceNow} variant="badge" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

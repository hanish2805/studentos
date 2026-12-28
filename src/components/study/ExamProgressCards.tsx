import { ArrowRight, BookOpenCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ExamPreparationProgressRow, SubjectRow } from '../../types/database';
import { ExamTypeBadge } from '../exams/ExamTypeBadge';
import { formatExamDateShort } from '../exams/examUtils';

interface ExamProgressCardsProps {
  rows: ExamPreparationProgressRow[];
  subjectMap: Map<string, SubjectRow>;
}

export function ExamProgressCards({ rows, subjectMap }: ExamProgressCardsProps) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-slate-950 dark:text-white">
          Exam Preparation Progress
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Completion percentages calculated from syllabus topics linked to each exam
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <BookOpenCheck className="h-5 w-5 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            No exams scheduled yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Create exams and link syllabus topics in Exam Management to track readiness here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => {
            const subject = row.subject_id ? subjectMap.get(row.subject_id) : undefined;
            const pct = Math.max(0, Math.min(100, Math.round(row.completion_percent)));
            const remaining = Math.max(0, row.linked_topics - row.completed_topics);

            return (
              <Link
                key={row.exam_id}
                to="/app/modules/exams"
                state={{ viewExamId: row.exam_id }}
                className="group flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <ExamTypeBadge examType={row.exam_type} />
                    <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      {formatExamDateShort(row.exam_date)}
                    </span>
                  </div>

                  <div>
                    <h4 className="truncate text-sm font-semibold text-slate-950 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                      {row.exam_title}
                    </h4>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      {subject ? (
                        <>
                          <span
                            className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                            style={{ backgroundColor: subject.color ?? '#64748B' }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{subject.name}</span>
                        </>
                      ) : (
                        <span>No subject</span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      {row.linked_topics === 0
                        ? 'No topics linked'
                        : `${row.completed_topics} / ${row.linked_topics} done · ${remaining} left`}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-end pt-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                    Open exam
                    <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

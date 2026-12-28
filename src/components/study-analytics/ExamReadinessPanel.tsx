import { ArrowRight, BookOpenCheck, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SubjectRow } from '../../types/database';
import { ExamTypeBadge } from '../exams/ExamTypeBadge';
import { formatExamDateShort } from '../exams/examUtils';
import type { ExamReadinessSummary } from './analyticsUtils';

interface ExamReadinessPanelProps {
  readiness: ExamReadinessSummary;
  subjectMap: Map<string, SubjectRow>;
}

export function ExamReadinessPanel({ readiness, subjectMap }: ExamReadinessPanelProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Exam Preparation Analytics
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Actual syllabus topic completion from <code className="font-mono">exam_preparation_progress</code>
          </p>
        </div>
        <Link
          to="/app/modules/exams"
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
          Open Exam Management
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Clear distinction notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
        <p>
          Percentages below reflect <strong>completed linked syllabus topics</strong> (revised or mastered), not predicted exam scores or performance.
        </p>
      </div>

      {/* Readiness Overview Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Upcoming Exams</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {readiness.totalUpcomingExams}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {readiness.examsWithLinkedTopics} with linked topics
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Avg. Syllabus Completion
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {readiness.averageCompletionPercent}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Across linked upcoming exams
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">80%+ Completed</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {readiness.readyCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {readiness.inProgressCount} in progress (1–79%)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">0% Completed</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
            {readiness.notStartedCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Needs linked topics or revision
          </p>
        </div>
      </div>

      {/* Upcoming Exam Cards */}
      {readiness.upcomingExams.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <BookOpenCheck className="h-5 w-5 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            No upcoming scheduled exams
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Schedule exams and link syllabus topics to monitor actual preparation progress.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {readiness.upcomingExams.map((exam) => {
            const subject = exam.subject_id ? subjectMap.get(exam.subject_id) : undefined;
            const pct = Math.max(0, Math.min(100, Math.round(exam.completion_percent)));
            return (
              <Link
                key={exam.exam_id}
                to="/app/modules/exams"
                state={{ viewExamId: exam.exam_id }}
                className="group flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <ExamTypeBadge examType={exam.exam_type} />
                    <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      {formatExamDateShort(exam.exam_date)}
                    </span>
                  </div>
                  <h4 className="truncate text-sm font-semibold text-slate-950 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                    {exam.exam_title}
                  </h4>
                  <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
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
                      <span>No subject linked</span>
                    )}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      {exam.linked_topics === 0
                        ? 'No topics linked'
                        : `${exam.completed_topics} / ${exam.linked_topics} topics done`}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 80
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : pct > 0
                            ? 'bg-blue-600 dark:bg-blue-500'
                            : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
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

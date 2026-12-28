import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
} from 'lucide-react';
import type { ExamRow, SubjectRow } from '../../types/database';
import {
  EXAM_STATUS_OPTIONS,
  EXAM_TYPE_OPTIONS,
  buildExamMonthGrid,
  compareExamsByDateTime,
  formatExamDateHeading,
  formatExamTimeRange,
  formatLocalDateKey,
  getExamStatusMeta,
  getExamTypeMeta,
} from './examUtils';
import { ExamTypeBadge } from './ExamTypeBadge';

interface ExamCalendarViewProps {
  exams: ExamRow[];
  subjectMap: Map<string, SubjectRow>;
  onSelectExam: (exam: ExamRow) => void;
  onCreateOnDate: (dateKey: string) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MAX_VISIBLE_DESKTOP_ITEMS = 3;

export function ExamCalendarView({
  exams,
  subjectMap,
  onSelectExam,
  onCreateOnDate,
}: ExamCalendarViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => formatLocalDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const cells = useMemo(() => buildExamMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const examsByDate = useMemo(() => {
    const map = new Map<string, ExamRow[]>();
    for (const exam of exams) {
      const list = map.get(exam.exam_date);
      if (list) list.push(exam);
      else map.set(exam.exam_date, [exam]);
    }
    for (const list of map.values()) {
      list.sort(compareExamsByDateTime);
    }
    return map;
  }, [exams]);

  const monthExamsCount = useMemo(() => {
    let count = 0;
    for (const cell of cells) {
      if (!cell.inCurrentMonth) continue;
      count += examsByDate.get(cell.dateKey)?.length ?? 0;
    }
    return count;
  }, [cells, examsByDate]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const goToPreviousMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDateKey(formatLocalDateKey(now));
  };

  const selectedDayExams = examsByDate.get(selectedDateKey) ?? [];

  const handleDateCellClick = (dateKey: string, hasItems: boolean) => {
    setSelectedDateKey(dateKey);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (match) {
      const y = Number(match[1]);
      const m = Number(match[2]) - 1;
      if (y !== viewYear || m !== viewMonth) {
        setViewYear(y);
        setViewMonth(m);
      }
    }
    if (!hasItems) {
      onCreateOnDate(dateKey);
    }
  };

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Calendar Header Controls */}
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-3">
            <h3 className="font-[family-name:var(--font-display)] text-base font-semibold text-slate-950 dark:text-white sm:text-lg">
              {monthLabel}
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {monthExamsCount} {monthExamsCount === 1 ? 'exam' : 'exams'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goToToday}
              className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Today
            </button>
            <button
              type="button"
              onClick={goToPreviousMonth}
              aria-label="Previous month"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goToNextMonth}
              aria-label="Next month"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Weekday headings */}
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60">
          {WEEKDAY_LABELS.map((day) => (
            <div
              key={day}
              className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              <span className="hidden sm:inline">{day}</span>
              <span className="sm:hidden">{day.slice(0, 1)}</span>
            </div>
          ))}
        </div>

        {/* Month grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 border-b border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {cells.map((cell) => {
            const items = examsByDate.get(cell.dateKey) ?? [];
            const isSelected = selectedDateKey === cell.dateKey;
            const visibleItems = items.slice(0, MAX_VISIBLE_DESKTOP_ITEMS);
            const overflowCount = items.length - visibleItems.length;

            return (
              <div
                key={cell.dateKey}
                onClick={() => handleDateCellClick(cell.dateKey, items.length > 0)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleDateCellClick(cell.dateKey, items.length > 0);
                  }
                }}
                aria-label={`${formatExamDateHeading(cell.dateKey)}, ${items.length} ${items.length === 1 ? 'exam' : 'exams'}${items.length === 0 ? '. Click to schedule exam.' : ''}`}
                className={`group flex min-h-[62px] cursor-pointer flex-col p-1.5 text-left transition-colors sm:min-h-[116px] sm:p-2 ${
                  cell.inCurrentMonth
                    ? 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/40'
                    : 'bg-slate-50/70 text-slate-400 hover:bg-slate-100/70 dark:bg-slate-950/60 dark:text-slate-600 dark:hover:bg-slate-900'
                } ${
                  isSelected
                    ? 'ring-2 ring-inset ring-blue-600 dark:ring-blue-500'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
                      cell.isToday
                        ? 'bg-blue-700 text-white dark:bg-blue-600'
                        : cell.inCurrentMonth
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {cell.dayOfMonth}
                  </span>

                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelectedDateKey(cell.dateKey);
                      onCreateOnDate(cell.dateKey);
                    }}
                    aria-label={`Add exam on ${formatExamDateHeading(cell.dateKey)}`}
                    title="Schedule exam"
                    className="hidden h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-200 hover:text-slate-900 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-white sm:inline-flex"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Desktop exam chips */}
                <div className="mt-1.5 hidden flex-1 space-y-1 sm:block">
                  {visibleItems.map((exam) => {
                    const typeMeta = getExamTypeMeta(exam.exam_type);
                    const statusMeta = getExamStatusMeta(exam.status);
                    const isCompleted = exam.status === 'completed';

                    return (
                      <button
                        key={exam.id}
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedDateKey(cell.dateKey);
                          onSelectExam(exam);
                        }}
                        title={`${exam.title} · ${typeMeta.label} · ${statusMeta.label}${exam.start_time ? ` · ${formatExamTimeRange(exam.start_time, exam.end_time)}` : ''}`}
                        className={`flex w-full items-center gap-1.5 rounded border px-1.5 py-0.5 text-left text-[11px] transition-colors ${
                          exam.status === 'scheduled'
                            ? typeMeta.calendarTypeClass
                            : statusMeta.calendarClass
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            exam.status === 'scheduled' ? typeMeta.dotClass : statusMeta.dotClass
                          }`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">{exam.title}</span>
                        {isCompleted && (
                          <Check
                            className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400"
                            strokeWidth={2.5}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}

                  {overflowCount > 0 && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedDateKey(cell.dateKey);
                      }}
                      className="block w-full rounded px-1.5 py-0.5 text-left text-[10px] font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      +{overflowCount} more
                    </button>
                  )}
                </div>

                {/* Mobile indicators */}
                {items.length > 0 && (
                  <div className="mt-auto flex flex-wrap items-center justify-center gap-1 pt-1 sm:hidden">
                    {items.slice(0, 3).map((exam) => {
                      const typeMeta = getExamTypeMeta(exam.exam_type);
                      const statusMeta = getExamStatusMeta(exam.status);
                      return (
                        <span
                          key={exam.id}
                          className={`h-2 w-2 rounded-full ${
                            exam.status === 'scheduled' ? typeMeta.dotClass : statusMeta.dotClass
                          } ${exam.status !== 'scheduled' ? 'opacity-50' : ''}`}
                          aria-hidden="true"
                        />
                      );
                    })}
                    {items.length > 3 && (
                      <span className="text-[9px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                        +{items.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Type & Status Legend */}
        <div className="flex flex-col gap-2 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Type:
            </span>
            {EXAM_TYPE_OPTIONS.map((option) => (
              <span key={option.value} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${option.dotClass}`} aria-hidden="true" />
                <span>{option.label}</span>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Status:
            </span>
            {EXAM_STATUS_OPTIONS.map((option) => (
              <span key={option.value} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${option.dotClass}`} aria-hidden="true" />
                <span>{option.label}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Selected-date exam agenda */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
              {formatExamDateHeading(selectedDateKey)}
            </h4>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {selectedDayExams.length === 0
                ? 'No exams scheduled on this date'
                : `${selectedDayExams.length} ${selectedDayExams.length === 1 ? 'exam' : 'exams'} on this date`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onCreateOnDate(selectedDateKey)}
            className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add exam on this date
          </button>
        </div>

        {selectedDayExams.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CalendarIcon className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Click any empty day on the calendar or use the button above to schedule an exam.
            </p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {selectedDayExams.map((exam) => {
              const subject = exam.subject_id ? subjectMap.get(exam.subject_id) : undefined;
              const typeMeta = getExamTypeMeta(exam.exam_type);
              const statusMeta = getExamStatusMeta(exam.status);

              return (
                <li key={exam.id} className="py-2.5 first:pt-1 last:pb-0">
                  <button
                    type="button"
                    onClick={() => onSelectExam(exam)}
                    className="flex w-full flex-col gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-sm font-medium ${
                          exam.status === 'cancelled'
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : exam.status === 'completed'
                              ? 'text-slate-500 line-through dark:text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {exam.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {subject && (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-xs border border-black/10 dark:border-white/20"
                              style={{ backgroundColor: subject.color ?? '#64748B' }}
                              aria-hidden="true"
                            />
                            <span>{subject.name}</span>
                          </span>
                        )}
                        <span className="tabular-nums">
                          {formatExamTimeRange(exam.start_time, exam.end_time)}
                        </span>
                        {exam.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            <span>{exam.location}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <ExamTypeBadge examType={exam.exam_type} />
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

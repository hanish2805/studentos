import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Plus,
} from 'lucide-react';
import type { AssignmentRow, SubjectRow } from '../../types/database';
import {
  PRIORITY_OPTIONS,
  buildMonthGrid,
  formatDateKeyHeading,
  formatDueDateDisplay,
  formatLocalDateKey,
  getPriorityMeta,
  getStatusMeta,
  isAssignmentOverdue,
  sortDayAssignments,
  toLocalDateKey,
} from './assignmentUtils';

interface AssignmentCalendarViewProps {
  assignments: AssignmentRow[];
  subjectMap: Map<string, SubjectRow>;
  onSelectAssignment: (assignment: AssignmentRow) => void;
  onCreateOnDate: (dateKey: string) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MAX_VISIBLE_DESKTOP_ITEMS = 3;

export function AssignmentCalendarView({
  assignments,
  subjectMap,
  onSelectAssignment,
  onCreateOnDate,
}: AssignmentCalendarViewProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => formatLocalDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const { assignmentsByDate, undatedCount } = useMemo(() => {
    const map = new Map<string, AssignmentRow[]>();
    let noDate = 0;

    for (const assignment of assignments) {
      const dateKey = toLocalDateKey(assignment.due_date);
      if (!dateKey) {
        noDate += 1;
        continue;
      }
      const list = map.get(dateKey);
      if (list) list.push(assignment);
      else map.set(dateKey, [assignment]);
    }

    // Sort each day's assignments by priority (Urgent -> High -> Medium -> Low), then due time
    for (const [key, list] of map.entries()) {
      map.set(key, sortDayAssignments(list));
    }

    return { assignmentsByDate: map, undatedCount: noDate };
  }, [assignments]);

  const monthAssignmentsCount = useMemo(() => {
    let count = 0;
    for (const cell of cells) {
      if (!cell.inCurrentMonth) continue;
      count += assignmentsByDate.get(cell.dateKey)?.length ?? 0;
    }
    return count;
  }, [cells, assignmentsByDate]);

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

  const selectedDayAssignments = assignmentsByDate.get(selectedDateKey) ?? [];

  const handleDateCellClick = (dateKey: string, hasItems: boolean) => {
    setSelectedDateKey(dateKey);
    // Keep month in sync if user clicks an adjacent-month cell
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
              {monthAssignmentsCount} due
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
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
        </div>

        {/* Weekday headers */}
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
            const items = assignmentsByDate.get(cell.dateKey) ?? [];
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
                aria-label={`${formatDateKeyHeading(cell.dateKey)}, ${items.length} ${items.length === 1 ? 'assignment' : 'assignments'}${items.length === 0 ? '. Click to add assignment.' : ''}`}
                className={`group flex min-h-[62px] cursor-pointer flex-col p-1.5 text-left transition-colors sm:min-h-[118px] sm:p-2 ${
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
                    aria-label={`Add assignment on ${formatDateKeyHeading(cell.dateKey)}`}
                    title="Add assignment"
                    className="hidden h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-200 hover:text-slate-900 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-white sm:inline-flex"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {/* Desktop priority-tinted assignment chips */}
                <div className="mt-1.5 hidden flex-1 space-y-1 sm:block">
                  {visibleItems.map((assignment) => {
                    const priorityMeta = getPriorityMeta(assignment.priority);
                    const statusMeta = getStatusMeta(assignment.status);
                    const overdue = isAssignmentOverdue(assignment);
                    const isCompleted = assignment.status === 'completed';
                    const isInProgress = assignment.status === 'in_progress';
                    const isUrgent = assignment.priority === 'urgent';

                    const chipStyle = isCompleted
                      ? priorityMeta.completedCalendarClass
                      : priorityMeta.calendarClass;

                    const tooltipParts = [
                      assignment.title,
                      `Priority: ${priorityMeta.label}`,
                      `Status: ${statusMeta.label}`,
                    ];
                    if (overdue) tooltipParts.push('Overdue');

                    return (
                      <button
                        key={assignment.id}
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedDateKey(cell.dateKey);
                          onSelectAssignment(assignment);
                        }}
                        title={tooltipParts.join(' · ')}
                        className={`flex w-full items-center gap-1.5 rounded border px-1.5 py-0.5 text-left text-[11px] transition-colors ${chipStyle}`}
                      >
                        {/* Priority color dot (retained across all statuses including completed & overdue) */}
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${priorityMeta.dotClass} ${
                            isCompleted ? 'opacity-70' : ''
                          }`}
                          aria-hidden="true"
                        />

                        {/* Title */}
                        <span
                          className={`min-w-0 flex-1 truncate ${
                            isCompleted ? 'line-through opacity-80' : ''
                          }`}
                        >
                          {assignment.title}
                        </span>

                        {/* Compact Urgent label */}
                        {isUrgent && !isCompleted && (
                          <span className="hidden shrink-0 rounded bg-red-600/15 px-1 text-[9px] font-bold uppercase tracking-wide text-red-700 dark:bg-red-500/25 dark:text-red-200 xl:inline">
                            !
                          </span>
                        )}

                        {/* Separate status / overdue indicators */}
                        {isCompleted ? (
                          <Check
                            className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400"
                            strokeWidth={2.5}
                            aria-label="Completed"
                          />
                        ) : (
                          <>
                            {isInProgress && (
                              <CircleDot
                                className="h-3 w-3 shrink-0 opacity-80"
                                aria-label="In progress"
                              />
                            )}
                            {overdue && (
                              <AlertTriangle
                                className="h-3 w-3 shrink-0 text-red-600 dark:text-red-400"
                                aria-label="Overdue"
                              />
                            )}
                          </>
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

                {/* Mobile priority-colored dot indicators */}
                {items.length > 0 && (
                  <div className="mt-auto flex flex-wrap items-center justify-center gap-1 pt-1 sm:hidden">
                    {items.slice(0, 3).map((assignment) => {
                      const priorityMeta = getPriorityMeta(assignment.priority);
                      const isCompleted = assignment.status === 'completed';
                      const overdue = isAssignmentOverdue(assignment);
                      return (
                        <span
                          key={assignment.id}
                          className={`h-2 w-2 rounded-full ${priorityMeta.dotClass} ${
                            isCompleted ? 'opacity-45' : ''
                          } ${
                            overdue
                              ? 'ring-1 ring-red-600 ring-offset-1 ring-offset-white dark:ring-red-400 dark:ring-offset-slate-900'
                              : ''
                          }`}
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

        {/* Priority & Status Legend */}
        <div className="flex flex-col gap-2.5 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Priority:
            </span>
            {PRIORITY_OPTIONS.map((priority) => (
              <span key={priority.value} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${priority.dotClass}`}
                  aria-hidden="true"
                />
                <span>{priority.label}</span>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <CircleDot className="h-3 w-3 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              In progress
            </span>
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span className="line-through">Completed</span>
            </span>
            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Overdue
            </span>
          </div>
        </div>

        {undatedCount > 0 && (
          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800/80 dark:bg-slate-950/50 dark:text-slate-400 sm:px-5">
            {undatedCount} {undatedCount === 1 ? 'assignment' : 'assignments'} without a due date{' '}
            {undatedCount === 1 ? 'is' : 'are'} shown in List view.
          </div>
        )}
      </section>

      {/* Selected date agenda panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <h4 className="text-sm font-semibold text-slate-950 dark:text-white">
              {formatDateKeyHeading(selectedDateKey)}
            </h4>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {selectedDayAssignments.length === 0
                ? 'No assignments due on this date'
                : `${selectedDayAssignments.length} ${selectedDayAssignments.length === 1 ? 'assignment' : 'assignments'} due · sorted by priority`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onCreateOnDate(selectedDateKey)}
            className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add on this date
          </button>
        </div>

        {selectedDayAssignments.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CalendarIcon className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Click any empty day on the calendar or use the button above to schedule an
              assignment.
            </p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {selectedDayAssignments.map((assignment) => {
              const subject = assignment.subject_id
                ? subjectMap.get(assignment.subject_id)
                : undefined;
              const overdue = isAssignmentOverdue(assignment);
              const statusMeta = getStatusMeta(assignment.status);
              const priorityMeta = getPriorityMeta(assignment.priority);
              const isCompleted = assignment.status === 'completed';
              const isInProgress = assignment.status === 'in_progress';

              return (
                <li key={assignment.id} className="py-2.5 first:pt-1 last:pb-0">
                  <button
                    type="button"
                    onClick={() => onSelectAssignment(assignment)}
                    className="flex w-full flex-col gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${priorityMeta.dotClass} ${
                          isCompleted ? 'opacity-65' : ''
                        }`}
                        title={`${priorityMeta.label} priority`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-sm font-medium ${
                            isCompleted
                              ? 'text-slate-400 line-through dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {assignment.title}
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
                            {formatDueDateDisplay(assignment.due_date)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-5 sm:pl-0">
                      {/* Priority badge (retained even when overdue or completed) */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityMeta.badgeClass} ${
                          isCompleted ? 'opacity-70' : ''
                        }`}
                      >
                        {priorityMeta.label}
                      </span>

                      {/* Status badge (separate from priority) */}
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                      >
                        {isInProgress && <CircleDot className="h-3 w-3" aria-hidden="true" />}
                        {isCompleted && <Check className="h-3 w-3" aria-hidden="true" />}
                        {statusMeta.label}
                      </span>

                      {/* Separate overdue indicator */}
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Overdue
                        </span>
                      )}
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

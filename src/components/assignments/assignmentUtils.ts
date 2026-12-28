import type {
  AssignmentPriority,
  AssignmentRow,
  AssignmentStatus,
} from '../../types/database';

export type AssignmentFilterStatus = 'all' | AssignmentStatus | 'overdue';

export type AssignmentSortKey = 'due_date' | 'priority' | 'created' | 'alpha';

export interface PriorityMeta {
  value: AssignmentPriority;
  label: string;
  shortLabel: string;
  hex: string;
  rank: number;
  dotClass: string;
  badgeClass: string;
  calendarClass: string;
  completedCalendarClass: string;
}

export interface StatusMeta {
  value: AssignmentStatus;
  label: string;
  badgeClass: string;
  calendarClass: string;
  dotClass: string;
}

export const PRIORITY_OPTIONS: PriorityMeta[] = [
  {
    value: 'urgent',
    label: 'Urgent',
    shortLabel: 'Urgent',
    hex: '#DC2626',
    rank: 4,
    dotClass: 'bg-[#DC2626] dark:bg-red-500',
    badgeClass:
      'border-red-600/30 bg-red-600/10 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300',
    calendarClass:
      'border-red-600/35 bg-red-600/10 text-red-900 font-semibold hover:bg-red-600/15 dark:border-red-500/45 dark:bg-red-500/15 dark:text-red-200 dark:hover:bg-red-500/25',
    completedCalendarClass:
      'border-red-600/15 bg-red-600/[0.04] text-slate-500 hover:bg-red-600/10 dark:border-red-500/20 dark:bg-red-500/[0.06] dark:text-slate-400 dark:hover:bg-red-500/15',
  },
  {
    value: 'high',
    label: 'High',
    shortLabel: 'High',
    hex: '#EA580C',
    rank: 3,
    dotClass: 'bg-[#EA580C] dark:bg-orange-500',
    badgeClass:
      'border-orange-600/30 bg-orange-600/10 text-orange-800 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-300',
    calendarClass:
      'border-orange-600/30 bg-orange-600/10 text-orange-900 font-medium hover:bg-orange-600/15 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-200 dark:hover:bg-orange-500/25',
    completedCalendarClass:
      'border-orange-600/15 bg-orange-600/[0.04] text-slate-500 hover:bg-orange-600/10 dark:border-orange-500/20 dark:bg-orange-500/[0.06] dark:text-slate-400 dark:hover:bg-orange-500/15',
  },
  {
    value: 'medium',
    label: 'Medium',
    shortLabel: 'Med',
    hex: '#2563EB',
    rank: 2,
    dotClass: 'bg-[#2563EB] dark:bg-blue-500',
    badgeClass:
      'border-blue-600/30 bg-blue-600/10 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300',
    calendarClass:
      'border-blue-600/30 bg-blue-600/10 text-blue-900 font-medium hover:bg-blue-600/15 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25',
    completedCalendarClass:
      'border-blue-600/15 bg-blue-600/[0.04] text-slate-500 hover:bg-blue-600/10 dark:border-blue-500/20 dark:bg-blue-500/[0.06] dark:text-slate-400 dark:hover:bg-blue-500/15',
  },
  {
    value: 'low',
    label: 'Low',
    shortLabel: 'Low',
    hex: '#64748B',
    rank: 1,
    dotClass: 'bg-[#64748B] dark:bg-slate-400',
    badgeClass:
      'border-slate-500/30 bg-slate-500/10 text-slate-700 dark:border-slate-500/40 dark:bg-slate-500/15 dark:text-slate-300',
    calendarClass:
      'border-slate-500/30 bg-slate-500/10 text-slate-800 font-medium hover:bg-slate-500/15 dark:border-slate-500/40 dark:bg-slate-500/15 dark:text-slate-200 dark:hover:bg-slate-500/25',
    completedCalendarClass:
      'border-slate-500/15 bg-slate-500/[0.05] text-slate-500 hover:bg-slate-500/10 dark:border-slate-500/20 dark:bg-slate-500/[0.06] dark:text-slate-400 dark:hover:bg-slate-500/15',
  },
];

export const STATUS_OPTIONS: StatusMeta[] = [
  {
    value: 'pending',
    label: 'Pending',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    calendarClass:
      'border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
    dotClass: 'bg-slate-500 dark:bg-slate-400',
  },
  {
    value: 'in_progress',
    label: 'In progress',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    calendarClass:
      'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-900/70 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-950',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
  },
  {
    value: 'completed',
    label: 'Completed',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    calendarClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 line-through opacity-80 hover:opacity-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
];

export const OVERDUE_CALENDAR_CLASS =
  'border-red-200 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-200 dark:hover:bg-red-950';

export const SUBMISSION_TYPE_SUGGESTIONS = [
  'Online Portal',
  'PDF Report',
  'Code Repository',
  'Presentation',
  'Lab Submission',
  'Essay',
  'In-Class Paper',
];

export const SORT_OPTIONS: Array<{ value: AssignmentSortKey; label: string }> = [
  { value: 'due_date', label: 'Due date (earliest)' },
  { value: 'priority', label: 'Priority (highest)' },
  { value: 'created', label: 'Recently created' },
  { value: 'alpha', label: 'Alphabetical (A–Z)' },
];

export function getPriorityMeta(priority: AssignmentPriority): PriorityMeta {
  return PRIORITY_OPTIONS.find((item) => item.value === priority) ?? PRIORITY_OPTIONS[2];
}

export function getStatusMeta(status: AssignmentStatus): StatusMeta {
  return STATUS_OPTIONS.find((item) => item.value === status) ?? STATUS_OPTIONS[0];
}

// -----------------------------------------------------------------------------
// Timezone-safe date helpers
// All calendar grouping and form date strings use the user's local timezone.
// -----------------------------------------------------------------------------

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toLocalDateKey(isoString: string | null): string | null {
  if (!isoString) return null;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatLocalDateKey(parsed);
}

export function parseDueDateToFormFields(isoString: string | null): {
  date: string;
  time: string;
} {
  if (!isoString) {
    return { date: '', time: '' };
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { date: '', time: '' };
  }
  return {
    date: formatLocalDateKey(parsed),
    time: `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`,
  };
}

export function combineFormDateTimeToIso(
  dateStr: string,
  timeStr: string,
): string | null {
  const trimmedDate = dateStr.trim();
  if (!trimmedDate) return null;

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDate);
  if (!dateMatch) {
    throw new Error('Please choose a valid due date.');
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);

  let hours = 23;
  let minutes = 59;

  const trimmedTime = timeStr.trim();
  if (trimmedTime) {
    const timeMatch = /^(\d{2}):(\d{2})$/.exec(trimmedTime);
    if (!timeMatch) {
      throw new Error('Please choose a valid due time.');
    }
    hours = Number(timeMatch[1]);
    minutes = Number(timeMatch[2]);
    if (hours > 23 || minutes > 59) {
      throw new Error('Please choose a valid due time.');
    }
  }

  const combined = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (
    Number.isNaN(combined.getTime()) ||
    combined.getFullYear() !== year ||
    combined.getMonth() !== month - 1 ||
    combined.getDate() !== day
  ) {
    throw new Error('Please choose a valid calendar date.');
  }

  return combined.toISOString();
}

function getLocalStartOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isAssignmentOverdue(
  assignment: AssignmentRow,
  now: Date = new Date(),
): boolean {
  if (assignment.status === 'completed' || !assignment.due_date) return false;
  const due = new Date(assignment.due_date);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < now.getTime();
}

export interface DeadlineInfo {
  label: string;
  tone: 'overdue' | 'today' | 'tomorrow' | 'soon' | 'upcoming' | 'none' | 'completed';
  textClass: string;
}

export function getDeadlineInfo(
  assignment: AssignmentRow,
  now: Date = new Date(),
): DeadlineInfo {
  if (assignment.status === 'completed') {
    return {
      label: 'Completed',
      tone: 'completed',
      textClass: 'text-emerald-700 dark:text-emerald-400',
    };
  }

  if (!assignment.due_date) {
    return {
      label: 'No deadline',
      tone: 'none',
      textClass: 'text-slate-500 dark:text-slate-400',
    };
  }

  const due = new Date(assignment.due_date);
  if (Number.isNaN(due.getTime())) {
    return {
      label: 'No deadline',
      tone: 'none',
      textClass: 'text-slate-500 dark:text-slate-400',
    };
  }

  if (due.getTime() < now.getTime()) {
    return {
      label: 'Overdue',
      tone: 'overdue',
      textClass: 'text-red-700 dark:text-red-400',
    };
  }

  const todayStart = getLocalStartOfDay(now).getTime();
  const dueStart = getLocalStartOfDay(due).getTime();
  const diffDays = Math.round((dueStart - todayStart) / 86_400_000);

  if (diffDays <= 0) {
    return {
      label: 'Due today',
      tone: 'today',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  if (diffDays === 1) {
    return {
      label: 'Due tomorrow',
      tone: 'tomorrow',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  if (diffDays === 2 || diffDays === 3) {
    return {
      label: diffDays === 3 ? 'Due in 3 days' : 'Due in 2 days',
      tone: 'soon',
      textClass: 'text-blue-700 dark:text-blue-400',
    };
  }
  if (diffDays <= 7) {
    return {
      label: 'Due this week',
      tone: 'upcoming',
      textClass: 'text-slate-600 dark:text-slate-300',
    };
  }

  return {
    label: due.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: due.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    }),
    tone: 'upcoming',
    textClass: 'text-slate-600 dark:text-slate-300',
  };
}

export function formatDueDateDisplay(isoString: string | null): string {
  if (!isoString) return 'No due date';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'No due date';

  const datePart = parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

export function formatDateKeyHeading(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimestampDisplay(isoString: string | null): string {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function computeAssignmentSummary(
  assignments: AssignmentRow[],
  now: Date = new Date(),
) {
  let pending = 0;
  let inProgress = 0;
  let completed = 0;
  let overdue = 0;

  for (const item of assignments) {
    if (item.status === 'pending') pending += 1;
    else if (item.status === 'in_progress') inProgress += 1;
    else if (item.status === 'completed') completed += 1;

    if (isAssignmentOverdue(item, now)) {
      overdue += 1;
    }
  }

  return {
    total: assignments.length,
    pending,
    inProgress,
    completed,
    overdue,
  };
}

export function sortAssignments(
  list: AssignmentRow[],
  sortBy: AssignmentSortKey,
): AssignmentRow[] {
  const copy = [...list];
  copy.sort((a, b) => {
    if (sortBy === 'alpha') {
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    }

    if (sortBy === 'created') {
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }

    if (sortBy === 'priority') {
      const rankDiff = getPriorityMeta(b.priority).rank - getPriorityMeta(a.priority).rank;
      if (rankDiff !== 0) return rankDiff;
    }

    // Default due_date sort: earliest deadline first, undated at the bottom
    const aTime = a.due_date ? new Date(a.due_date).getTime() : Number.POSITIVE_INFINITY;
    const bTime = b.due_date ? new Date(b.due_date).getTime() : Number.POSITIVE_INFINITY;
    const safeA = Number.isNaN(aTime) ? Number.POSITIVE_INFINITY : aTime;
    const safeB = Number.isNaN(bTime) ? Number.POSITIVE_INFINITY : bTime;
    if (safeA !== safeB) return safeA - safeB;

    const rankDiff = getPriorityMeta(b.priority).rank - getPriorityMeta(a.priority).rank;
    if (rankDiff !== 0) return rankDiff;

    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  });
  return copy;
}

export function sortDayAssignments(list: AssignmentRow[]): AssignmentRow[] {
  const copy = [...list];
  copy.sort((a, b) => {
    // 1. Priority order: Urgent -> High -> Medium -> Low
    const rankDiff = getPriorityMeta(b.priority).rank - getPriorityMeta(a.priority).rank;
    if (rankDiff !== 0) return rankDiff;

    // 2. Within the same priority, sort by due time ascending
    const aTime = a.due_date ? new Date(a.due_date).getTime() : Number.POSITIVE_INFINITY;
    const bTime = b.due_date ? new Date(b.due_date).getTime() : Number.POSITIVE_INFINITY;
    const safeA = Number.isNaN(aTime) ? Number.POSITIVE_INFINITY : aTime;
    const safeB = Number.isNaN(bTime) ? Number.POSITIVE_INFINITY : bTime;
    if (safeA !== safeB) return safeA - safeB;

    // 3. Deterministic tie-break by title
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  });
  return copy;
}

export interface CalendarCell {
  dateKey: string;
  date: Date;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalSlots = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const todayKey = formatLocalDateKey(new Date());
  const cells: CalendarCell[] = [];

  for (let index = 0; index < totalSlots; index += 1) {
    const cellDate = new Date(year, monthIndex, 1 - startWeekday + index);
    const dateKey = formatLocalDateKey(cellDate);
    cells.push({
      dateKey,
      date: cellDate,
      dayOfMonth: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex && cellDate.getFullYear() === year,
      isToday: dateKey === todayKey,
    });
  }

  return cells;
}

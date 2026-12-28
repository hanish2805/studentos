import type {
  ExamRow,
  ExamStatus,
  ExamType,
  SubjectRow,
} from '../../types/database';

export type ExamSortKey = 'nearest' | 'latest' | 'exam_type';

export type ExamFilterStatus = 'all' | 'upcoming' | 'this_week' | ExamStatus;

export interface ExamTypeMeta {
  value: ExamType;
  label: string;
  badgeClass: string;
  calendarTypeClass: string;
  dotClass: string;
}

export interface ExamStatusMeta {
  value: ExamStatus;
  label: string;
  badgeClass: string;
  dotClass: string;
  calendarClass: string;
}

export const EXAM_TYPE_OPTIONS: ExamTypeMeta[] = [
  {
    value: 'midterm',
    label: 'Midterm',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    calendarTypeClass:
      'border-blue-600/30 bg-blue-600/10 text-blue-900 font-medium hover:bg-blue-600/15 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
  },
  {
    value: 'final',
    label: 'Final',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300',
    calendarTypeClass:
      'border-indigo-600/35 bg-indigo-600/10 text-indigo-900 font-semibold hover:bg-indigo-600/15 dark:border-indigo-500/45 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25',
    dotClass: 'bg-indigo-600 dark:bg-indigo-400',
  },
  {
    value: 'quiz',
    label: 'Quiz',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
    calendarTypeClass:
      'border-amber-600/30 bg-amber-600/10 text-amber-900 font-medium hover:bg-amber-600/15 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
  },
  {
    value: 'practical',
    label: 'Practical',
    badgeClass:
      'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300',
    calendarTypeClass:
      'border-teal-600/30 bg-teal-600/10 text-teal-900 font-medium hover:bg-teal-600/15 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-200 dark:hover:bg-teal-500/25',
    dotClass: 'bg-teal-600 dark:bg-teal-400',
  },
  {
    value: 'oral',
    label: 'Oral',
    badgeClass:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-300',
    calendarTypeClass:
      'border-violet-600/30 bg-violet-600/10 text-violet-900 font-medium hover:bg-violet-600/15 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25',
    dotClass: 'bg-violet-600 dark:bg-violet-400',
  },
  {
    value: 'other',
    label: 'Other',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    calendarTypeClass:
      'border-slate-500/30 bg-slate-500/10 text-slate-800 font-medium hover:bg-slate-500/15 dark:border-slate-500/40 dark:bg-slate-500/15 dark:text-slate-200 dark:hover:bg-slate-500/25',
    dotClass: 'bg-slate-500 dark:bg-slate-400',
  },
];

export const EXAM_STATUS_OPTIONS: ExamStatusMeta[] = [
  {
    value: 'scheduled',
    label: 'Scheduled',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
    calendarClass:
      'border-blue-600/30 bg-blue-600/10 text-blue-900 font-medium hover:bg-blue-600/15 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25',
  },
  {
    value: 'completed',
    label: 'Completed',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    calendarClass:
      'border-emerald-600/20 bg-emerald-600/[0.06] text-slate-600 line-through hover:bg-emerald-600/10 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-slate-400 dark:hover:bg-emerald-500/15',
  },
  {
    value: 'cancelled',
    label: 'Cancelled',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
    dotClass: 'bg-slate-400 dark:bg-slate-500',
    calendarClass:
      'border-slate-400/25 bg-slate-500/[0.06] text-slate-500 line-through opacity-80 hover:opacity-100 dark:border-slate-600/40 dark:bg-slate-700/25 dark:text-slate-400',
  },
];

export const EXAM_SORT_OPTIONS: Array<{ value: ExamSortKey; label: string }> = [
  { value: 'nearest', label: 'Nearest exam date' },
  { value: 'latest', label: 'Latest exam date' },
  { value: 'exam_type', label: 'Exam type' },
];

export function getExamTypeMeta(type: ExamType): ExamTypeMeta {
  return EXAM_TYPE_OPTIONS.find((item) => item.value === type) ?? EXAM_TYPE_OPTIONS[5];
}

export function getExamStatusMeta(status: ExamStatus): ExamStatusMeta {
  return EXAM_STATUS_OPTIONS.find((item) => item.value === status) ?? EXAM_STATUS_OPTIONS[0];
}

// -----------------------------------------------------------------------------
// Timezone-safe DATE & TIME helpers
// exam_date is stored as PostgreSQL DATE ('YYYY-MM-DD') and parsed strictly as
// local calendar dates so exams never shift across days in any timezone.
// -----------------------------------------------------------------------------

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKeyLocal(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function parseTimeParts(
  timeValue: string | null,
): { hours: number; minutes: number } | null {
  if (!timeValue) return null;
  const match = /^(\d{2}):(\d{2})/.exec(timeValue.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

export function formatTimeForInput(timeValue: string | null): string {
  const parts = parseTimeParts(timeValue);
  if (!parts) return '';
  return `${pad2(parts.hours)}:${pad2(parts.minutes)}`;
}

export function formatSingleTime(timeValue: string | null): string {
  const parts = parseTimeParts(timeValue);
  if (!parts) return '';
  const sample = new Date(2000, 0, 1, parts.hours, parts.minutes);
  return sample.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatExamTimeRange(
  startTime: string | null,
  endTime: string | null,
): string {
  const startLabel = formatSingleTime(startTime);
  if (!startLabel) return 'Time not set';
  const endLabel = formatSingleTime(endTime);
  return endLabel ? `${startLabel} – ${endLabel}` : startLabel;
}

export function formatExamDateDisplay(examDate: string): string {
  const local = parseDateKeyLocal(examDate);
  if (!local) return examDate;
  return local.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatExamDateShort(examDate: string, referenceYear?: number): string {
  const local = parseDateKeyLocal(examDate);
  if (!local) return examDate;
  const currentYear = referenceYear ?? new Date().getFullYear();
  return local.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: local.getFullYear() !== currentYear ? 'numeric' : undefined,
  });
}

export function formatExamDateHeading(dateKey: string): string {
  const local = parseDateKeyLocal(dateKey);
  if (!local) return dateKey;
  return local.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimestampDisplay(isoString: string): string {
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

function getLocalStartOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export interface ExamCountdown {
  label: string;
  detail: string;
  daysUntil: number;
  tone: 'urgent' | 'soon' | 'upcoming' | 'past' | 'completed' | 'cancelled';
}

export function getExamCountdown(exam: ExamRow, now: Date = new Date()): ExamCountdown {
  const examDay = parseDateKeyLocal(exam.exam_date);
  const todayStart = getLocalStartOfDay(now);

  const daysUntil = examDay
    ? Math.round((examDay.getTime() - todayStart.getTime()) / 86_400_000)
    : 0;

  if (exam.status === 'completed') {
    return {
      label: 'Completed',
      detail: formatExamDateShort(exam.exam_date, now.getFullYear()),
      daysUntil,
      tone: 'completed',
    };
  }

  if (exam.status === 'cancelled') {
    return {
      label: 'Cancelled',
      detail: formatExamDateShort(exam.exam_date, now.getFullYear()),
      daysUntil,
      tone: 'cancelled',
    };
  }

  if (!examDay) {
    return {
      label: 'Scheduled',
      detail: exam.exam_date,
      daysUntil: 0,
      tone: 'upcoming',
    };
  }

  const startParts = parseTimeParts(exam.start_time);
  const endParts = parseTimeParts(exam.end_time);

  // If the exam date is strictly in the past
  if (daysUntil < 0) {
    const absDays = Math.abs(daysUntil);
    return {
      label: absDays === 1 ? '1 day ago' : `${absDays} days ago`,
      detail: 'Past scheduled date',
      daysUntil,
      tone: 'past',
    };
  }

  // If the exam has a specific start_time, calculate exact countdown
  if (startParts) {
    const startAt = new Date(
      examDay.getFullYear(),
      examDay.getMonth(),
      examDay.getDate(),
      startParts.hours,
      startParts.minutes,
    );
    const endAt = endParts
      ? new Date(
          examDay.getFullYear(),
          examDay.getMonth(),
          examDay.getDate(),
          endParts.hours,
          endParts.minutes,
        )
      : null;

    const diffMs = startAt.getTime() - now.getTime();

    if (endAt && now.getTime() >= startAt.getTime() && now.getTime() < endAt.getTime()) {
      return {
        label: 'In progress',
        detail: `Ends at ${formatSingleTime(exam.end_time)}`,
        daysUntil: 0,
        tone: 'urgent',
      };
    }

    if (diffMs < 0) {
      return {
        label: 'Started earlier today',
        detail: `Scheduled for ${formatSingleTime(exam.start_time)}`,
        daysUntil: 0,
        tone: 'past',
      };
    }

    const totalMinutes = Math.max(1, Math.ceil(diffMs / 60_000));
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;

    if (days === 0) {
      const label = hours > 0 ? (minutes > 0 ? `In ${hours}h ${minutes}m` : `In ${hours}h`) : `In ${minutes}m`;
      return {
        label,
        detail: `Today at ${formatSingleTime(exam.start_time)}`,
        daysUntil: 0,
        tone: 'urgent',
      };
    }

    if (days === 1) {
      return {
        label: hours > 0 ? `1d ${hours}h left` : 'Tomorrow',
        detail: `Tomorrow at ${formatSingleTime(exam.start_time)}`,
        daysUntil: 1,
        tone: 'urgent',
      };
    }

    if (days <= 7) {
      return {
        label: `${days}d ${hours}h left`,
        detail: `${formatExamDateShort(exam.exam_date, now.getFullYear())} at ${formatSingleTime(exam.start_time)}`,
        daysUntil: days,
        tone: 'soon',
      };
    }

    return {
      label: `${days} days left`,
      detail: `${formatExamDateShort(exam.exam_date, now.getFullYear())} at ${formatSingleTime(exam.start_time)}`,
      daysUntil: days,
      tone: 'upcoming',
    };
  }

  // Graceful handling when exam has NO start_time stored
  if (daysUntil === 0) {
    return {
      label: 'Today',
      detail: 'Time not set',
      daysUntil: 0,
      tone: 'urgent',
    };
  }
  if (daysUntil === 1) {
    return {
      label: 'Tomorrow',
      detail: 'Time not set',
      daysUntil: 1,
      tone: 'urgent',
    };
  }
  if (daysUntil <= 7) {
    return {
      label: `In ${daysUntil} days`,
      detail: `${formatExamDateShort(exam.exam_date, now.getFullYear())} · Time not set`,
      daysUntil,
      tone: 'soon',
    };
  }

  return {
    label: `In ${daysUntil} days`,
    detail: `${formatExamDateShort(exam.exam_date, now.getFullYear())} · Time not set`,
    daysUntil,
    tone: 'upcoming',
  };
}

export function isExamUpcoming(exam: ExamRow, now: Date = new Date()): boolean {
  if (exam.status !== 'scheduled') return false;
  const todayKey = formatLocalDateKey(now);
  return exam.exam_date >= todayKey;
}

export function isExamThisWeek(exam: ExamRow, now: Date = new Date()): boolean {
  if (exam.status !== 'scheduled') return false;
  const examDay = parseDateKeyLocal(exam.exam_date);
  if (!examDay) return false;
  const todayStart = getLocalStartOfDay(now);
  const diffDays = Math.round((examDay.getTime() - todayStart.getTime()) / 86_400_000);
  return diffDays >= 0 && diffDays <= 6;
}

export function computeExamSummary(exams: ExamRow[], now: Date = new Date()) {
  let upcoming = 0;
  let thisWeek = 0;
  let completed = 0;
  let cancelled = 0;
  const upcomingCandidates: ExamRow[] = [];

  for (const exam of exams) {
    if (exam.status === 'completed') {
      completed += 1;
    } else if (exam.status === 'cancelled') {
      cancelled += 1;
    } else if (isExamUpcoming(exam, now)) {
      upcoming += 1;
      upcomingCandidates.push(exam);
      if (isExamThisWeek(exam, now)) {
        thisWeek += 1;
      }
    }
  }

  upcomingCandidates.sort(compareExamsByDateTime);

  return {
    total: exams.length,
    upcoming,
    thisWeek,
    completed,
    cancelled,
    nextExam: upcomingCandidates[0] ?? null,
  };
}

export function compareExamsByDateTime(a: ExamRow, b: ExamRow): number {
  if (a.exam_date !== b.exam_date) {
    return a.exam_date.localeCompare(b.exam_date);
  }
  const aTime = a.start_time ?? '99:99:99';
  const bTime = b.start_time ?? '99:99:99';
  if (aTime !== bTime) {
    return aTime.localeCompare(bTime);
  }
  return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
}

export function sortExams(
  list: ExamRow[],
  sortBy: ExamSortKey,
  _subjectMap?: Map<string, SubjectRow>,
): ExamRow[] {
  const copy = [...list];
  copy.sort((a, b) => {
    if (sortBy === 'latest') {
      if (a.exam_date !== b.exam_date) {
        return b.exam_date.localeCompare(a.exam_date);
      }
      const aTime = a.start_time ?? '00:00:00';
      const bTime = b.start_time ?? '00:00:00';
      if (aTime !== bTime) {
        return bTime.localeCompare(aTime);
      }
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    }
    if (sortBy === 'exam_type') {
      const cmp = getExamTypeMeta(a.exam_type).label.localeCompare(
        getExamTypeMeta(b.exam_type).label,
      );
      if (cmp !== 0) return cmp;
    }
    return compareExamsByDateTime(a, b);
  });
  return copy;
}

export interface UpcomingExamGroups {
  today: ExamRow[];
  tomorrow: ExamRow[];
  thisWeek: ExamRow[];
  later: ExamRow[];
  doneOrCancelled: ExamRow[];
}

export function groupExamsForUpcomingView(
  exams: ExamRow[],
  now: Date = new Date(),
): UpcomingExamGroups {
  const todayStart = getLocalStartOfDay(now).getTime();
  const groups: UpcomingExamGroups = {
    today: [],
    tomorrow: [],
    thisWeek: [],
    later: [],
    doneOrCancelled: [],
  };

  for (const exam of exams) {
    if (exam.status === 'completed' || exam.status === 'cancelled') {
      groups.doneOrCancelled.push(exam);
      continue;
    }
    const examDay = parseDateKeyLocal(exam.exam_date);
    if (!examDay) {
      groups.later.push(exam);
      continue;
    }
    const diffDays = Math.round((examDay.getTime() - todayStart) / 86_400_000);
    if (diffDays <= 0) groups.today.push(exam);
    else if (diffDays === 1) groups.tomorrow.push(exam);
    else if (diffDays <= 6) groups.thisWeek.push(exam);
    else groups.later.push(exam);
  }

  groups.today.sort(compareExamsByDateTime);
  groups.tomorrow.sort(compareExamsByDateTime);
  groups.thisWeek.sort(compareExamsByDateTime);
  groups.later.sort(compareExamsByDateTime);
  groups.doneOrCancelled.sort((a, b) => b.exam_date.localeCompare(a.exam_date));

  return groups;
}

export interface ExamCalendarCell {
  dateKey: string;
  date: Date;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function buildExamMonthGrid(year: number, monthIndex: number): ExamCalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalSlots = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
  const todayKey = formatLocalDateKey(new Date());

  const cells: ExamCalendarCell[] = [];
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

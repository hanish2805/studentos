import type {
  StudySessionRow,
  StudySessionType,
  TopicRevisionHistoryRow,
} from '../../types/database';

export interface SessionTypeMeta {
  value: StudySessionType;
  label: string;
  badgeClass: string;
  dotClass: string;
  barClass: string;
}

export const SESSION_TYPE_OPTIONS: SessionTypeMeta[] = [
  {
    value: 'study',
    label: 'Study',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
    barClass: 'bg-blue-600 dark:bg-blue-500',
  },
  {
    value: 'revision',
    label: 'Revision',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
  {
    value: 'practice',
    label: 'Practice',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    value: 'exam_prep',
    label: 'Exam Preparation',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300',
    dotClass: 'bg-indigo-600 dark:bg-indigo-400',
    barClass: 'bg-indigo-600 dark:bg-indigo-500',
  },
];

export function getSessionTypeMeta(type: StudySessionType): SessionTypeMeta {
  return SESSION_TYPE_OPTIONS.find((item) => item.value === type) ?? SESSION_TYPE_OPTIONS[0];
}

function pad2(value: number): string {
  return String(Math.floor(value)).padStart(2, '0');
}

export function getLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getElapsedSeconds(startedAtIso: string, nowMs: number = Date.now()): number {
  const startMs = new Date(startedAtIso).getTime();
  if (Number.isNaN(startMs)) return 0;
  return Math.max(0, Math.floor((nowMs - startMs) / 1000));
}

export function formatTimerHMS(startedAtIso: string, nowMs: number = Date.now()): string {
  const totalSeconds = getElapsedSeconds(startedAtIso, nowMs);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || minutes < 0) return '—';
  if (minutes === 0) return '0m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

export function formatStudyDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatStudyTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatStudyDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function toLocalDateTimeInputValue(dateOrIso: Date | string = new Date()): string {
  const date = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export interface DailyStudyPoint {
  dateKey: string;
  label: string;
  minutes: number;
  count: number;
}

export interface DailyRevisionPoint {
  dateKey: string;
  label: string;
  count: number;
}

export interface SessionTypeStat {
  type: StudySessionType;
  label: string;
  count: number;
  minutes: number;
}

export interface StudyAnalyticsSummary {
  todayMinutes: number;
  thisWeekMinutes: number;
  thisMonthMinutes: number;
  totalMinutes: number;
  completedCount: number;
  activeCount: number;
  averageSessionMinutes: number;
  byType: SessionTypeStat[];
  daily7: DailyStudyPoint[];
  daily30: DailyStudyPoint[];
  revisionDaily14: DailyRevisionPoint[];
  subjectMinutes: Array<{ subjectId: string; minutes: number; count: number }>;
}

function getStartOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Computes study time analytics strictly from REAL completed sessions
 * (ended_at IS NOT NULL). Active sessions never inflate completed totals.
 */
export function computeStudyAnalytics(
  sessions: StudySessionRow[],
  revisions: TopicRevisionHistoryRow[],
  now: Date = new Date(),
): StudyAnalyticsSummary {
  const todayStart = getStartOfLocalDay(now);
  const todayKey = getLocalDateKey(todayStart);

  // Start of current week (Monday = 0)
  const dayOfWeek = (todayStart.getDay() + 6) % 7;
  const weekStart = new Date(todayStart);
  weekStart.setDate(todayStart.getDate() - dayOfWeek);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  let todayMinutes = 0;
  let thisWeekMinutes = 0;
  let thisMonthMinutes = 0;
  let totalMinutes = 0;
  let completedCount = 0;
  let activeCount = 0;

  const typeCounts: Record<StudySessionType, { count: number; minutes: number }> = {
    study: { count: 0, minutes: 0 },
    revision: { count: 0, minutes: 0 },
    practice: { count: 0, minutes: 0 },
    exam_prep: { count: 0, minutes: 0 },
  };

  const dailyMinutesMap = new Map<string, { minutes: number; count: number }>();
  const subjectMap = new Map<string, { minutes: number; count: number }>();

  for (const session of sessions) {
    if (!session.ended_at) {
      activeCount += 1;
      continue;
    }

    const minutes = Math.max(0, session.duration_minutes || 0);
    const refDate = new Date(session.started_at);
    const dateKey = Number.isNaN(refDate.getTime()) ? '' : getLocalDateKey(refDate);

    completedCount += 1;
    totalMinutes += minutes;

    if (dateKey === todayKey) {
      todayMinutes += minutes;
    }
    if (!Number.isNaN(refDate.getTime()) && refDate >= weekStart) {
      thisWeekMinutes += minutes;
    }
    if (!Number.isNaN(refDate.getTime()) && refDate >= monthStart) {
      thisMonthMinutes += minutes;
    }

    typeCounts[session.session_type].count += 1;
    typeCounts[session.session_type].minutes += minutes;

    if (dateKey) {
      const prev = dailyMinutesMap.get(dateKey);
      if (prev) {
        prev.minutes += minutes;
        prev.count += 1;
      } else {
        dailyMinutesMap.set(dateKey, { minutes, count: 1 });
      }
    }

    const subPrev = subjectMap.get(session.subject_id);
    if (subPrev) {
      subPrev.minutes += minutes;
      subPrev.count += 1;
    } else {
      subjectMap.set(session.subject_id, { minutes, count: 1 });
    }
  }

  const daily7: DailyStudyPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(todayStart);
    day.setDate(todayStart.getDate() - offset);
    const dateKey = getLocalDateKey(day);
    const bucket = dailyMinutesMap.get(dateKey);
    daily7.push({
      dateKey,
      label: day.toLocaleDateString(undefined, { weekday: 'short' }),
      minutes: bucket?.minutes ?? 0,
      count: bucket?.count ?? 0,
    });
  }

  const daily30: DailyStudyPoint[] = [];
  for (let offset = 29; offset >= 0; offset -= 1) {
    const day = new Date(todayStart);
    day.setDate(todayStart.getDate() - offset);
    const dateKey = getLocalDateKey(day);
    const bucket = dailyMinutesMap.get(dateKey);
    daily30.push({
      dateKey,
      label: day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      minutes: bucket?.minutes ?? 0,
      count: bucket?.count ?? 0,
    });
  }

  const revisionCountsByDay = new Map<string, number>();
  for (const rev of revisions) {
    const parsed = new Date(rev.revised_at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = getLocalDateKey(parsed);
    revisionCountsByDay.set(key, (revisionCountsByDay.get(key) ?? 0) + 1);
  }

  const revisionDaily14: DailyRevisionPoint[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const day = new Date(todayStart);
    day.setDate(todayStart.getDate() - offset);
    const dateKey = getLocalDateKey(day);
    revisionDaily14.push({
      dateKey,
      label: day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      count: revisionCountsByDay.get(dateKey) ?? 0,
    });
  }

  const subjectMinutes = Array.from(subjectMap.entries())
    .map(([subjectId, data]) => ({ subjectId, ...data }))
    .sort((a, b) => b.minutes - a.minutes);

  return {
    todayMinutes,
    thisWeekMinutes,
    thisMonthMinutes,
    totalMinutes,
    completedCount,
    activeCount,
    averageSessionMinutes: completedCount === 0 ? 0 : Math.round(totalMinutes / completedCount),
    byType: SESSION_TYPE_OPTIONS.map((meta) => ({
      type: meta.value,
      label: meta.label,
      count: typeCounts[meta.value].count,
      minutes: typeCounts[meta.value].minutes,
    })),
    daily7,
    daily30,
    revisionDaily14,
    subjectMinutes,
  };
}

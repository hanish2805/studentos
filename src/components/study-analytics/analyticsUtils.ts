import type {
  ExamPreparationProgressRow,
  OverallStudyProgressRow,
  StudySessionRow,
  StudySessionType,
  SubjectRow,
  SubjectStudyProgressRow,
  SyllabusTopicRow,
  TopicRevisionHistoryRow,
} from '../../types/database';
import {
  formatDurationMinutes,
  getLocalDateKey,
  SESSION_TYPE_OPTIONS,
} from '../study/studyUtils';

export type AnalyticsDateRange = '7d' | '30d' | '90d' | 'all';

export type SubjectSortKey =
  | 'most_studied'
  | 'least_studied'
  | 'highest_completion'
  | 'lowest_completion';

export interface DurationBucket {
  key: string;
  label: string;
  minutes: number;
  sessions: number;
}

export interface SessionTypeBreakdownItem {
  type: StudySessionType;
  label: string;
  minutes: number;
  sessions: number;
  sharePercent: number;
}

export interface SubjectAnalyticsItem {
  subjectId: string;
  name: string;
  code: string | null;
  color: string;
  isArchived: boolean;
  totalMinutes: number;
  totalHours: number;
  completedSessions: number;
  activeSessions: number;
  totalRevisions: number;
  completionPercent: number;
  totalTopics: number;
  completedTopics: number;
  lastStudiedAt: string | null;
  lastRevisedAt: string | null;
}

export interface TopicRevisionIntelItem {
  topic: SyllabusTopicRow;
  subjectName: string;
  subjectColor: string;
  revisionCount: number;
  lastRevisedAt: string | null;
  daysSinceLastRevision: number | null;
}

export interface TopicRevisionIntelligence {
  totalActiveTopics: number;
  neverRevised: TopicRevisionIntelItem[];
  revisedOnce: TopicRevisionIntelItem[];
  multipleRevisions: TopicRevisionIntelItem[];
  mastered: TopicRevisionIntelItem[];
  notRevisedRecently: TopicRevisionIntelItem[];
  staleThresholdDays: number;
}

export interface ExamReadinessSummary {
  totalUpcomingExams: number;
  examsWithLinkedTopics: number;
  averageCompletionPercent: number;
  readyCount: number; // >= 80% syllabus completed
  inProgressCount: number; // 1% - 79% syllabus completed
  notStartedCount: number; // 0% syllabus completed
  upcomingExams: ExamPreparationProgressRow[];
}

export interface StudyInsight {
  id: string;
  tone: 'info' | 'positive' | 'warning';
  title: string;
  description: string;
  metric?: string;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  activeStudyDays: number;
  studiedToday: boolean;
}

export interface ComputedStudyAnalytics {
  dateRange: AnalyticsDateRange;
  // Core summary metrics
  totalMinutesAllTime: number;
  totalHoursAllTime: number;
  totalCompletedSessionsAllTime: number;
  totalActiveSessions: number;
  rangeMinutes: number;
  rangeHours: number;
  rangeCompletedSessions: number;
  rangeDaysConsidered: number;
  averageDailyMinutes: number;
  weeklyMinutesCurrent: number;
  weeklyMinutesPrevious: number;
  totalRevisionsAllTime: number;
  rangeRevisions: number;
  overallCompletionPercent: number;
  activeSubjectsCount: number;
  completedTopicsTotal: number;
  totalTopicsAllActive: number;
  streaks: StreakStats;
  // Activity series
  dailySeries: DurationBucket[];
  weeklySeries: DurationBucket[];
  monthlySeries: DurationBucket[];
  bySessionType: SessionTypeBreakdownItem[];
  // Subject analytics
  activeSubjectsAnalytics: SubjectAnalyticsItem[];
  archivedSubjectsAnalytics: SubjectAnalyticsItem[];
  // Topic revision intelligence
  revisionIntelligence: TopicRevisionIntelligence;
  // Exam readiness
  examReadiness: ExamReadinessSummary;
  // Rule-based insights
  insights: StudyInsight[];
}

export const ANALYTICS_RANGE_OPTIONS: Array<{ value: AnalyticsDateRange; label: string }> = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

export const SUBJECT_SORT_OPTIONS: Array<{ value: SubjectSortKey; label: string }> = [
  { value: 'most_studied', label: 'Most studied' },
  { value: 'least_studied', label: 'Least studied' },
  { value: 'highest_completion', label: 'Highest completion' },
  { value: 'lowest_completion', label: 'Lowest completion' },
];

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addLocalDays(date: Date, delta: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + delta);
  return next;
}

function diffLocalDays(a: Date, b: Date): number {
  const aUtc = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const bUtc = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((aUtc - bUtc) / 86_400_000);
}

/** Monday-anchored start of local week */
function startOfLocalWeek(date: Date): Date {
  const d = startOfLocalDay(date);
  const dow = (d.getDay() + 6) % 7;
  return addLocalDays(d, -dow);
}

function formatMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function parseDateKeyLocal(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function formatHours(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0.0h';
  const hours = minutes / 60;
  return `${hours >= 100 ? Math.round(hours) : hours.toFixed(1)}h`;
}

/**
 * Deduplicates sessions by ID and retains only completed sessions (ended_at !== null)
 * for study time and completion calculations.
 */
function getUniqueCompletedSessions(sessions: StudySessionRow[]): StudySessionRow[] {
  const seen = new Set<string>();
  const result: StudySessionRow[] = [];
  for (const session of sessions) {
    if (seen.has(session.id)) continue;
    seen.add(session.id);
    if (session.ended_at !== null) {
      const start = new Date(session.started_at);
      if (!Number.isNaN(start.getTime())) {
        result.push(session);
      }
    }
  }
  return result;
}

function getUniqueRevisions(revisions: TopicRevisionHistoryRow[]): TopicRevisionHistoryRow[] {
  const seen = new Set<string>();
  const result: TopicRevisionHistoryRow[] = [];
  for (const rev of revisions) {
    if (seen.has(rev.id)) continue;
    seen.add(rev.id);
    const parsed = new Date(rev.revised_at);
    if (!Number.isNaN(parsed.getTime())) {
      result.push(rev);
    }
  }
  return result;
}

/**
 * Calculates study streaks strictly from local calendar days that contain at least
 * one completed session (or completed duration > 0).
 */
export function computeStudyStreaks(
  completedSessions: StudySessionRow[],
  now: Date = new Date(),
): StreakStats {
  const dayKeys = new Set<string>();
  for (const session of completedSessions) {
    if ((session.duration_minutes ?? 0) <= 0 && session.ended_at === null) continue;
    const parsed = new Date(session.started_at);
    if (Number.isNaN(parsed.getTime())) continue;
    dayKeys.add(getLocalDateKey(parsed));
  }

  if (dayKeys.size === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      activeStudyDays: 0,
      studiedToday: false,
    };
  }

  const today = startOfLocalDay(now);
  const todayKey = getLocalDateKey(today);
  const yesterdayKey = getLocalDateKey(addLocalDays(today, -1));
  const studiedToday = dayKeys.has(todayKey);

  // Current streak stays alive if student studied today OR yesterday.
  let currentStreak = 0;
  let cursor = studiedToday ? today : dayKeys.has(yesterdayKey) ? addLocalDays(today, -1) : null;
  while (cursor && dayKeys.has(getLocalDateKey(cursor))) {
    currentStreak += 1;
    cursor = addLocalDays(cursor, -1);
  }

  // Longest streak across all distinct study dates.
  const sortedDates = Array.from(dayKeys)
    .map((key) => parseDateKeyLocal(key))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());

  let longestStreak = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const date of sortedDates) {
    if (prev && diffLocalDays(date, prev) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = date;
  }

  return {
    currentStreak,
    longestStreak,
    activeStudyDays: dayKeys.size,
    studiedToday,
  };
}

export function sortSubjectAnalytics(
  items: SubjectAnalyticsItem[],
  sortBy: SubjectSortKey,
): SubjectAnalyticsItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sortBy) {
      case 'most_studied':
        return b.totalMinutes - a.totalMinutes || a.name.localeCompare(b.name);
      case 'least_studied':
        return a.totalMinutes - b.totalMinutes || a.name.localeCompare(b.name);
      case 'highest_completion':
        return b.completionPercent - a.completionPercent || a.name.localeCompare(b.name);
      case 'lowest_completion':
        return a.completionPercent - b.completionPercent || a.name.localeCompare(b.name);
    }
  });
  return copy;
}

function getRangeStart(range: AnalyticsDateRange, now: Date): Date | null {
  const today = startOfLocalDay(now);
  switch (range) {
    case '7d':
      return addLocalDays(today, -6);
    case '30d':
      return addLocalDays(today, -29);
    case '90d':
      return addLocalDays(today, -89);
    case 'all':
      return null;
  }
}

export interface ComputeStudyAnalyticsParams {
  sessions: StudySessionRow[];
  revisions: TopicRevisionHistoryRow[];
  subjects: SubjectRow[];
  topics: SyllabusTopicRow[];
  subjectProgress: SubjectStudyProgressRow[];
  examProgress: ExamPreparationProgressRow[];
  overallProgress: OverallStudyProgressRow | null;
  dateRange: AnalyticsDateRange;
  now?: Date;
  staleThresholdDays?: number;
}

export function computeFullStudyAnalytics({
  sessions,
  revisions,
  subjects,
  topics,
  subjectProgress,
  examProgress,
  overallProgress,
  dateRange,
  now = new Date(),
  staleThresholdDays = 14,
}: ComputeStudyAnalyticsParams): ComputedStudyAnalytics {
  const today = startOfLocalDay(now);
  const todayKey = getLocalDateKey(today);
  const rangeStart = getRangeStart(dateRange, now);

  const uniqueCompleted = getUniqueCompletedSessions(sessions);
  const uniqueRevisions = getUniqueRevisions(revisions);
  const activeSessionsCount = sessions.reduce(
    (count, item) => (item.ended_at === null ? count + 1 : count),
    0,
  );

  // Filter sessions strictly within date range (local calendar day boundary)
  const rangeSessions = rangeStart
    ? uniqueCompleted.filter((session) => startOfLocalDay(new Date(session.started_at)) >= rangeStart)
    : uniqueCompleted;

  const rangeRevisionsList = rangeStart
    ? uniqueRevisions.filter((rev) => startOfLocalDay(new Date(rev.revised_at)) >= rangeStart)
    : uniqueRevisions;

  const subjectMap = new Map<string, SubjectRow>();
  for (const subject of subjects) {
    subjectMap.set(subject.id, subject);
  }

  // All-time totals from completed sessions (deduplicated)
  const totalMinutesAllTime = uniqueCompleted.reduce(
    (sum, item) => sum + Math.max(0, item.duration_minutes ?? 0),
    0,
  );
  const rangeMinutes = rangeSessions.reduce(
    (sum, item) => sum + Math.max(0, item.duration_minutes ?? 0),
    0,
  );

  // Days considered for average daily study time
  let rangeDaysConsidered = 1;
  if (dateRange === '7d') {
    rangeDaysConsidered = 7;
  } else if (dateRange === '30d') {
    rangeDaysConsidered = 30;
  } else if (dateRange === '90d') {
    rangeDaysConsidered = 90;
  } else if (uniqueCompleted.length > 0) {
    const earliest = uniqueCompleted.reduce<Date>((min, item) => {
      const d = startOfLocalDay(new Date(item.started_at));
      return d < min ? d : min;
    }, today);
    rangeDaysConsidered = Math.max(1, diffLocalDays(today, earliest) + 1);
  }

  const averageDailyMinutes =
    rangeSessions.length === 0 ? 0 : Math.round(rangeMinutes / rangeDaysConsidered);

  // Streaks across all completed sessions (never distorted by range filter)
  const streaks = computeStudyStreaks(uniqueCompleted, now);

  // Current week vs previous week (Monday-anchored local weeks)
  const currentWeekStart = startOfLocalWeek(today);
  const previousWeekStart = addLocalDays(currentWeekStart, -7);
  let weeklyMinutesCurrent = 0;
  let weeklyMinutesPrevious = 0;
  for (const session of uniqueCompleted) {
    const day = startOfLocalDay(new Date(session.started_at));
    const mins = Math.max(0, session.duration_minutes ?? 0);
    if (day >= currentWeekStart && day <= today) {
      weeklyMinutesCurrent += mins;
    } else if (day >= previousWeekStart && day < currentWeekStart) {
      weeklyMinutesPrevious += mins;
    }
  }

  // Daily series (for 7d, 30d, 90d, or all time capped cleanly to earliest study day)
  const dailyMap = new Map<string, { minutes: number; sessions: number }>();
  for (const session of rangeSessions) {
    const key = getLocalDateKey(new Date(session.started_at));
    const prev = dailyMap.get(key) ?? { minutes: 0, sessions: 0 };
    prev.minutes += Math.max(0, session.duration_minutes ?? 0);
    prev.sessions += 1;
    dailyMap.set(key, prev);
  }

  const dailyStart =
    rangeStart ??
    (rangeSessions.length > 0
      ? rangeSessions.reduce<Date>((min, item) => {
          const d = startOfLocalDay(new Date(item.started_at));
          return d < min ? d : min;
        }, today)
      : addLocalDays(today, -6));

  const dailySpan = Math.min(180, Math.max(1, diffLocalDays(today, dailyStart) + 1));
  const effectiveDailyStart = addLocalDays(today, -(dailySpan - 1));
  const dailySeries: DurationBucket[] = [];
  for (let i = 0; i < dailySpan; i += 1) {
    const d = addLocalDays(effectiveDailyStart, i);
    const key = getLocalDateKey(d);
    const bucket = dailyMap.get(key);
    dailySeries.push({
      key,
      label:
        dailySpan <= 7
          ? d.toLocaleDateString(undefined, { weekday: 'short' })
          : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      minutes: bucket?.minutes ?? 0,
      sessions: bucket?.sessions ?? 0,
    });
  }

  // Weekly series (Monday-anchored buckets covering range, up to 24 weeks)
  const weeklyMap = new Map<string, { minutes: number; sessions: number }>();
  for (const session of rangeSessions) {
    const ws = startOfLocalWeek(new Date(session.started_at));
    const key = getLocalDateKey(ws);
    const prev = weeklyMap.get(key) ?? { minutes: 0, sessions: 0 };
    prev.minutes += Math.max(0, session.duration_minutes ?? 0);
    prev.sessions += 1;
    weeklyMap.set(key, prev);
  }

  const weekCount =
    dateRange === '7d' ? 4 : dateRange === '30d' ? 5 : dateRange === '90d' ? 13 : 12;
  const weeklySeries: DurationBucket[] = [];
  for (let offset = weekCount - 1; offset >= 0; offset -= 1) {
    const ws = addLocalDays(currentWeekStart, -offset * 7);
    const key = getLocalDateKey(ws);
    const bucket = weeklyMap.get(key);
    weeklySeries.push({
      key,
      label: ws.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      minutes: bucket?.minutes ?? 0,
      sessions: bucket?.sessions ?? 0,
    });
  }

  // Monthly series (last 6 or 12 calendar months based on range)
  const monthlyMap = new Map<string, { minutes: number; sessions: number }>();
  for (const session of rangeSessions) {
    const key = formatMonthKey(new Date(session.started_at));
    const prev = monthlyMap.get(key) ?? { minutes: 0, sessions: 0 };
    prev.minutes += Math.max(0, session.duration_minutes ?? 0);
    prev.sessions += 1;
    monthlyMap.set(key, prev);
  }

  const monthCount = dateRange === 'all' ? 12 : 6;
  const monthlySeries: DurationBucket[] = [];
  for (let offset = monthCount - 1; offset >= 0; offset -= 1) {
    const m = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    const key = formatMonthKey(m);
    const bucket = monthlyMap.get(key);
    monthlySeries.push({
      key,
      label: m.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
      minutes: bucket?.minutes ?? 0,
      sessions: bucket?.sessions ?? 0,
    });
  }

  // Breakdown by session type (completed sessions in selected range)
  const typeTotals: Record<StudySessionType, { minutes: number; sessions: number }> = {
    study: { minutes: 0, sessions: 0 },
    revision: { minutes: 0, sessions: 0 },
    practice: { minutes: 0, sessions: 0 },
    exam_prep: { minutes: 0, sessions: 0 },
  };
  for (const session of rangeSessions) {
    typeTotals[session.session_type].minutes += Math.max(0, session.duration_minutes ?? 0);
    typeTotals[session.session_type].sessions += 1;
  }
  const bySessionType: SessionTypeBreakdownItem[] = SESSION_TYPE_OPTIONS.map((meta) => {
    const stats = typeTotals[meta.value];
    return {
      type: meta.value,
      label: meta.label,
      minutes: stats.minutes,
      sessions: stats.sessions,
      sharePercent: rangeMinutes > 0 ? Math.round((stats.minutes / rangeMinutes) * 100) : 0,
    };
  });

  // Subject analytics from authoritative subject_study_progress view
  const allSubjectItems: SubjectAnalyticsItem[] = subjectProgress.map((row) => ({
    subjectId: row.subject_id,
    name: row.subject_name,
    code: row.subject_code,
    color: row.subject_color ?? '#2563EB',
    isArchived: row.is_archived,
    totalMinutes: row.total_study_minutes,
    totalHours: Number((row.total_study_minutes / 60).toFixed(1)),
    completedSessions: row.completed_sessions,
    activeSessions: row.active_sessions,
    totalRevisions: row.total_revisions,
    completionPercent: Math.round(row.completion_percent),
    totalTopics: row.total_topics,
    completedTopics: row.completed_topics,
    lastStudiedAt: row.last_studied_at,
    lastRevisedAt: row.last_revised_at,
  }));
  const activeSubjectsAnalytics = allSubjectItems.filter((item) => !item.isArchived);
  const archivedSubjectsAnalytics = allSubjectItems.filter((item) => item.isArchived);

  // Topic revision intelligence (active subjects only)
  const revisionsByTopic = new Map<string, { count: number; lastRevisedAt: string | null }>();
  for (const rev of uniqueRevisions) {
    const existing = revisionsByTopic.get(rev.topic_id);
    if (!existing) {
      revisionsByTopic.set(rev.topic_id, { count: 1, lastRevisedAt: rev.revised_at });
    } else {
      existing.count += 1;
      if (
        !existing.lastRevisedAt ||
        new Date(rev.revised_at).getTime() > new Date(existing.lastRevisedAt).getTime()
      ) {
        existing.lastRevisedAt = rev.revised_at;
      }
    }
  }

  const activeTopics = topics.filter((topic) => {
    const subject = subjectMap.get(topic.subject_id);
    return !subject?.is_archived;
  });

  const neverRevised: TopicRevisionIntelItem[] = [];
  const revisedOnce: TopicRevisionIntelItem[] = [];
  const multipleRevisions: TopicRevisionIntelItem[] = [];
  const mastered: TopicRevisionIntelItem[] = [];
  const notRevisedRecently: TopicRevisionIntelItem[] = [];

  for (const topic of activeTopics) {
    const subject = subjectMap.get(topic.subject_id);
    const revStats = revisionsByTopic.get(topic.id);
    const revisionCount = revStats?.count ?? 0;
    const lastRevisedAt = revStats?.lastRevisedAt ?? null;
    const daysSinceLastRevision = lastRevisedAt
      ? Math.max(0, diffLocalDays(today, startOfLocalDay(new Date(lastRevisedAt))))
      : null;

    const item: TopicRevisionIntelItem = {
      topic,
      subjectName: subject?.name ?? 'Unknown subject',
      subjectColor: subject?.color ?? '#64748B',
      revisionCount,
      lastRevisedAt,
      daysSinceLastRevision,
    };

    if (topic.status === 'mastered') {
      mastered.push(item);
    }

    if (revisionCount === 0) {
      neverRevised.push(item);
    } else if (revisionCount === 1) {
      revisedOnce.push(item);
    } else {
      multipleRevisions.push(item);
    }

    if (
      topic.status !== 'mastered' &&
      daysSinceLastRevision !== null &&
      daysSinceLastRevision >= staleThresholdDays
    ) {
      notRevisedRecently.push(item);
    }
  }

  notRevisedRecently.sort(
    (a, b) => (b.daysSinceLastRevision ?? 0) - (a.daysSinceLastRevision ?? 0),
  );
  multipleRevisions.sort((a, b) => b.revisionCount - a.revisionCount);

  const revisionIntelligence: TopicRevisionIntelligence = {
    totalActiveTopics: activeTopics.length,
    neverRevised,
    revisedOnce,
    multipleRevisions,
    mastered,
    notRevisedRecently,
    staleThresholdDays,
  };

  // Exam readiness summary from authoritative exam_preparation_progress view
  const upcomingExams = examProgress
    .filter((exam) => exam.exam_status === 'scheduled' && exam.exam_date >= todayKey)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date));

  const examsWithLinkedTopics = upcomingExams.filter((exam) => exam.linked_topics > 0);
  const readyCount = examsWithLinkedTopics.filter((exam) => exam.completion_percent >= 80).length;
  const inProgressCount = examsWithLinkedTopics.filter(
    (exam) => exam.completion_percent > 0 && exam.completion_percent < 80,
  ).length;
  const notStartedCount = upcomingExams.filter((exam) => exam.completion_percent <= 0).length;
  const averageCompletionPercent =
    examsWithLinkedTopics.length > 0
      ? Math.round(
          examsWithLinkedTopics.reduce((sum, exam) => sum + exam.completion_percent, 0) /
            examsWithLinkedTopics.length,
        )
      : 0;

  const examReadiness: ExamReadinessSummary = {
    totalUpcomingExams: upcomingExams.length,
    examsWithLinkedTopics: examsWithLinkedTopics.length,
    averageCompletionPercent,
    readyCount,
    inProgressCount,
    notStartedCount,
    upcomingExams,
  };

  // Transparent, rule-based study insights (zero fabricated data)
  const insights = buildRuleBasedInsights({
    uniqueCompleted,
    activeSubjectsAnalytics,
    revisionIntelligence,
    weeklyMinutesCurrent,
    weeklyMinutesPrevious,
    streaks,
    now,
    subjectMap,
  });

  return {
    dateRange,
    totalMinutesAllTime,
    totalHoursAllTime: Number((totalMinutesAllTime / 60).toFixed(1)),
    totalCompletedSessionsAllTime: uniqueCompleted.length,
    totalActiveSessions: activeSessionsCount,
    rangeMinutes,
    rangeHours: Number((rangeMinutes / 60).toFixed(1)),
    rangeCompletedSessions: rangeSessions.length,
    rangeDaysConsidered,
    averageDailyMinutes,
    weeklyMinutesCurrent,
    weeklyMinutesPrevious,
    totalRevisionsAllTime: overallProgress?.total_revisions ?? uniqueRevisions.length,
    rangeRevisions: rangeRevisionsList.length,
    overallCompletionPercent: Math.round(overallProgress?.completion_percent ?? 0),
    activeSubjectsCount: overallProgress?.active_subjects ?? activeSubjectsAnalytics.length,
    completedTopicsTotal: overallProgress?.completed_topics ?? 0,
    totalTopicsAllActive: overallProgress?.total_topics ?? activeTopics.length,
    streaks,
    dailySeries,
    weeklySeries,
    monthlySeries,
    bySessionType,
    activeSubjectsAnalytics,
    archivedSubjectsAnalytics,
    revisionIntelligence,
    examReadiness,
    insights,
  };
}

function buildRuleBasedInsights({
  uniqueCompleted,
  activeSubjectsAnalytics,
  revisionIntelligence,
  weeklyMinutesCurrent,
  weeklyMinutesPrevious,
  streaks,
  now,
  subjectMap,
}: {
  uniqueCompleted: StudySessionRow[];
  activeSubjectsAnalytics: SubjectAnalyticsItem[];
  revisionIntelligence: TopicRevisionIntelligence;
  weeklyMinutesCurrent: number;
  weeklyMinutesPrevious: number;
  streaks: StreakStats;
  now: Date;
  subjectMap: Map<string, SubjectRow>;
}): StudyInsight[] {
  const insights: StudyInsight[] = [];

  // Only emit session-based insights when completed sessions exist
  if (uniqueCompleted.length > 0) {
    // 1. Most studied active subject this calendar month
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthBySubject = new Map<string, number>();
    for (const session of uniqueCompleted) {
      const subject = subjectMap.get(session.subject_id);
      if (subject?.is_archived) continue;
      if (new Date(session.started_at) >= monthStart) {
        monthBySubject.set(
          session.subject_id,
          (monthBySubject.get(session.subject_id) ?? 0) + Math.max(0, session.duration_minutes ?? 0),
        );
      }
    }
    if (monthBySubject.size > 0) {
      const [topSubjectId, topMinutes] = Array.from(monthBySubject.entries()).sort(
        (a, b) => b[1] - a[1],
      )[0];
      const topSubject = subjectMap.get(topSubjectId);
      if (topSubject && topMinutes > 0) {
        insights.push({
          id: 'most-studied-month',
          tone: 'positive',
          title: 'Most studied subject this month',
          description: `${topSubject.name} leads your recorded active-subject study time for ${now.toLocaleDateString(
            undefined,
            { month: 'long' },
          )}.`,
          metric: formatDurationMinutes(topMinutes),
        });
      }
    }

    // 2. Least studied active subject (only meaningful with >= 2 active subjects)
    if (activeSubjectsAnalytics.length >= 2) {
      const sortedAsc = [...activeSubjectsAnalytics].sort(
        (a, b) => a.totalMinutes - b.totalMinutes || a.name.localeCompare(b.name),
      );
      const least = sortedAsc[0];
      const most = sortedAsc[sortedAsc.length - 1];
      if (least.subjectId !== most.subjectId) {
        insights.push({
          id: 'least-studied-subject',
          tone: least.totalMinutes === 0 ? 'warning' : 'info',
          title: 'Least studied active subject',
          description:
            least.totalMinutes === 0
              ? `${least.name} has no completed study sessions recorded yet.`
              : `${least.name} has received the least total study time among your active subjects.`,
          metric: formatDurationMinutes(least.totalMinutes),
        });
      }
    }

    // 3. Most productive study day of week (based on completed session minutes)
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    const weekdayNames = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ];
    for (const session of uniqueCompleted) {
      const dow = new Date(session.started_at).getDay();
      weekdayTotals[dow] += Math.max(0, session.duration_minutes ?? 0);
    }
    const maxWeekdayMinutes = Math.max(...weekdayTotals);
    if (maxWeekdayMinutes > 0) {
      const bestIndex = weekdayTotals.indexOf(maxWeekdayMinutes);
      insights.push({
        id: 'most-productive-day',
        tone: 'info',
        title: 'Most productive study day',
        description: `Across all completed sessions, you have logged the most study time on ${weekdayNames[bestIndex]}s.`,
        metric: formatDurationMinutes(maxWeekdayMinutes),
      });
    }

    // 4. Weekly study time change (current week vs previous week)
    if (weeklyMinutesPrevious > 0 || weeklyMinutesCurrent > 0) {
      if (weeklyMinutesPrevious === 0 && weeklyMinutesCurrent > 0) {
        insights.push({
          id: 'weekly-change',
          tone: 'positive',
          title: 'Study momentum this week',
          description: `You have logged ${formatDurationMinutes(
            weeklyMinutesCurrent,
          )} so far this week with no completed sessions recorded in the prior week.`,
          metric: `+${formatDurationMinutes(weeklyMinutesCurrent)}`,
        });
      } else {
        const diff = weeklyMinutesCurrent - weeklyMinutesPrevious;
        const pct = Math.round((diff / weeklyMinutesPrevious) * 100);
        insights.push({
          id: 'weekly-change',
          tone: diff >= 0 ? 'positive' : 'warning',
          title: diff >= 0 ? 'Weekly study time is up' : 'Weekly study time is lower',
          description: `This week: ${formatDurationMinutes(
            weeklyMinutesCurrent,
          )} compared to ${formatDurationMinutes(weeklyMinutesPrevious)} last week.`,
          metric: `${diff >= 0 ? '+' : ''}${pct}%`,
        });
      }
    }

    // 5. Current streak callout
    if (streaks.currentStreak >= 2) {
      insights.push({
        id: 'streak-active',
        tone: 'positive',
        title: 'Consistent study streak',
        description: streaks.studiedToday
          ? `You have studied for ${streaks.currentStreak} consecutive days including today.`
          : `You are on a ${streaks.currentStreak}-day streak through yesterday. Complete a session today to keep it going.`,
        metric: `${streaks.currentStreak}d`,
      });
    }
  }

  // 6. Active subjects without recent activity (>= 14 days or never studied)
  const fourteenDaysAgo = addLocalDays(startOfLocalDay(now), -14).getTime();
  const inactiveSubjects = activeSubjectsAnalytics.filter((subject) => {
    if (!subject.lastStudiedAt) return true;
    const last = new Date(subject.lastStudiedAt).getTime();
    return Number.isNaN(last) || last < fourteenDaysAgo;
  });
  if (inactiveSubjects.length > 0) {
    const names = inactiveSubjects
      .slice(0, 3)
      .map((item) => item.name)
      .join(', ');
    insights.push({
      id: 'inactive-subjects',
      tone: 'warning',
      title: 'Subjects without recent activity',
      description: `${names}${
        inactiveSubjects.length > 3 ? ` and ${inactiveSubjects.length - 3} more` : ''
      } ${inactiveSubjects.length === 1 ? 'has' : 'have'} no completed study session in the last 14 days.`,
      metric: `${inactiveSubjects.length}`,
    });
  }

  // 7. Topics awaiting first revision
  if (revisionIntelligence.neverRevised.length > 0) {
    insights.push({
      id: 'topics-awaiting-revision',
      tone: 'warning',
      title: 'Topics awaiting revision',
      description: `${revisionIntelligence.neverRevised.length} active syllabus ${
        revisionIntelligence.neverRevised.length === 1 ? 'topic has' : 'topics have'
      } never been logged in revision history.`,
      metric: `${revisionIntelligence.neverRevised.length}`,
    });
  }

  // 8. Topics not revised recently
  if (revisionIntelligence.notRevisedRecently.length > 0) {
    insights.push({
      id: 'topics-stale-revision',
      tone: 'info',
      title: 'Topics not revised recently',
      description: `${revisionIntelligence.notRevisedRecently.length} non-mastered ${
        revisionIntelligence.notRevisedRecently.length === 1 ? 'topic has' : 'topics have'
      } not been revised in ${revisionIntelligence.staleThresholdDays}+ days.`,
      metric: `${revisionIntelligence.notRevisedRecently.length}`,
    });
  }

  return insights;
}

import type {
  StudyGoalProgressRow,
  StudyGoalStatus,
  StudyGoalType,
  StudySessionRow,
  SubjectStudyProgressRow,
} from '../../types/database';
import { formatDurationMinutes } from '../study/studyUtils';

export type GoalSortKey = 'deadline' | 'progress' | 'created' | 'title';
export type GoalViewTab = 'all' | StudyGoalStatus;

export interface GoalTypeMeta {
  value: StudyGoalType;
  label: string;
  defaultUnit: string;
  badgeClass: string;
  dotClass: string;
}

export interface GoalStatusMeta {
  value: StudyGoalStatus;
  label: string;
  badgeClass: string;
  barClass: string;
}

export const GOAL_TYPE_OPTIONS: GoalTypeMeta[] = [
  {
    value: 'study_hours',
    label: 'Study Hours',
    defaultUnit: 'hours',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
  },
  {
    value: 'study_sessions',
    label: 'Study Sessions',
    defaultUnit: 'sessions',
    badgeClass:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300',
    dotClass: 'bg-indigo-600 dark:bg-indigo-400',
  },
  {
    value: 'topic_completion',
    label: 'Topic Completion',
    defaultUnit: 'topics',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
  {
    value: 'revision',
    label: 'Revision',
    defaultUnit: 'revisions',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
  },
  {
    value: 'custom',
    label: 'Custom',
    defaultUnit: 'units',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    dotClass: 'bg-slate-500 dark:bg-slate-400',
  },
];

export const GOAL_STATUS_OPTIONS: GoalStatusMeta[] = [
  {
    value: 'active',
    label: 'Active',
    badgeClass:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
    barClass: 'bg-blue-600 dark:bg-blue-500',
  },
  {
    value: 'completed',
    label: 'Completed',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
  {
    value: 'paused',
    label: 'Paused',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    value: 'cancelled',
    label: 'Cancelled',
    badgeClass:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
    barClass: 'bg-slate-400 dark:bg-slate-600',
  },
];

export const GOAL_SORT_OPTIONS: Array<{ value: GoalSortKey; label: string }> = [
  { value: 'deadline', label: 'Target deadline' },
  { value: 'progress', label: 'Progress %' },
  { value: 'created', label: 'Newest created' },
  { value: 'title', label: 'Title (A–Z)' },
];

export const GOAL_LIMITS = {
  titleMax: 200,
  descriptionMax: 2000,
  unitMax: 32,
  maxValue: 100000,
} as const;

export function getGoalTypeMeta(type: StudyGoalType): GoalTypeMeta {
  return GOAL_TYPE_OPTIONS.find((item) => item.value === type) ?? GOAL_TYPE_OPTIONS[0];
}

export function getGoalStatusMeta(status: StudyGoalStatus): GoalStatusMeta {
  return GOAL_STATUS_OPTIONS.find((item) => item.value === status) ?? GOAL_STATUS_OPTIONS[0];
}

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

export function getLocalTodayDateKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function parseLocalDateKey(dateKey: string | null | undefined): Date | null {
  if (!dateKey) return null;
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

function diffLocalDays(a: Date, b: Date): number {
  const aUtc = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const bUtc = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((aUtc - bUtc) / 86_400_000);
}

/**
 * Formats numeric goal values cleanly without trailing ".00".
 */
export function formatGoalNumber(value: number | string | null | undefined): string {
  const num = typeof value === 'string' ? Number(value) : value;
  if (num === null || num === undefined || !Number.isFinite(num)) return '0';
  if (Number.isInteger(num)) return String(num);
  return num.toFixed(2).replace(/\.?0+$/, '');
}

export function formatGoalDate(dateKey: string | null | undefined): string {
  const parsed = parseLocalDateKey(dateKey);
  if (!parsed) return 'No deadline';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface GoalDeadlineLocalInfo {
  daysRemaining: number | null;
  isOverdue: boolean;
  label: string;
}

/**
 * Computes local-timezone deadline indicators for exact local midnight accuracy
 * while honoring the database view's fallback when target_date is null.
 */
export function getGoalDeadlineInfo(
  goal: Pick<StudyGoalProgressRow, 'status' | 'target_date' | 'days_remaining' | 'is_overdue'>,
  now: Date = new Date(),
): GoalDeadlineLocalInfo {
  if (!goal.target_date) {
    return {
      daysRemaining: null,
      isOverdue: false,
      label: 'No deadline',
    };
  }

  const target = parseLocalDateKey(goal.target_date);
  if (!target) {
    return {
      daysRemaining: goal.days_remaining,
      isOverdue: goal.is_overdue,
      label: goal.target_date,
    };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysRemaining = diffLocalDays(target, today);
  const isOverdue = goal.status === 'active' && daysRemaining < 0;

  if (goal.status === 'completed') {
    return {
      daysRemaining,
      isOverdue: false,
      label: `Target was ${formatGoalDate(goal.target_date)}`,
    };
  }
  if (goal.status === 'cancelled') {
    return {
      daysRemaining,
      isOverdue: false,
      label: 'Cancelled',
    };
  }

  if (daysRemaining < 0) {
    const abs = Math.abs(daysRemaining);
    return {
      daysRemaining,
      isOverdue,
      label: abs === 1 ? '1 day overdue' : `${abs} days overdue`,
    };
  }
  if (daysRemaining === 0) {
    return {
      daysRemaining: 0,
      isOverdue: false,
      label: 'Due today',
    };
  }
  if (daysRemaining === 1) {
    return {
      daysRemaining: 1,
      isOverdue: false,
      label: '1 day left',
    };
  }
  return {
    daysRemaining,
    isOverdue: false,
    label: `${daysRemaining} days left`,
  };
}

/**
 * Determines whether an active goal is behind pace:
 *  - Overdue (target_date in the past and target not yet reached), OR
 *  - At least 30% of the scheduled time window elapsed and progress % lags
 *    expected linear pace by >= 20 percentage points, OR
 *  - Due within 3 days with < 75% progress.
 */
export function isGoalBehindPace(goal: StudyGoalProgressRow, now: Date = new Date()): boolean {
  if (goal.status !== 'active' || goal.is_target_reached || !goal.target_date) {
    return false;
  }

  const start = parseLocalDateKey(goal.start_date);
  const target = parseLocalDateKey(goal.target_date);
  if (!start || !target) return false;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = diffLocalDays(target, today);
  if (daysLeft < 0) return true;

  const progress = Number(goal.progress_percent) || 0;
  if (daysLeft <= 3 && progress < 75) return true;

  const totalSpan = diffLocalDays(target, start);
  if (totalSpan > 0) {
    const elapsed = Math.max(0, Math.min(totalSpan, diffLocalDays(today, start)));
    const elapsedRatio = elapsed / totalSpan;
    if (elapsedRatio >= 0.3 && progress < elapsedRatio * 100 - 20) {
      return true;
    }
  }

  return false;
}

export interface GoalSummaryMetrics {
  total: number;
  active: number;
  completed: number;
  paused: number;
  cancelled: number;
  atRisk: number;
  overdue: number;
  overallProgressPercent: number;
}

export function computeGoalSummary(
  goals: StudyGoalProgressRow[],
  now: Date = new Date(),
): GoalSummaryMetrics {
  let active = 0;
  let completed = 0;
  let paused = 0;
  let cancelled = 0;
  let atRisk = 0;
  let overdue = 0;

  const countableForOverall: number[] = [];

  for (const goal of goals) {
    if (goal.status === 'active') {
      active += 1;
      const deadline = getGoalDeadlineInfo(goal, now);
      if (deadline.isOverdue && !goal.is_target_reached) {
        overdue += 1;
      }
      if (isGoalBehindPace(goal, now)) {
        atRisk += 1;
      }
      countableForOverall.push(Math.max(0, Math.min(100, Number(goal.progress_percent) || 0)));
    } else if (goal.status === 'completed') {
      completed += 1;
      countableForOverall.push(100);
    } else if (goal.status === 'paused') {
      paused += 1;
    } else if (goal.status === 'cancelled') {
      cancelled += 1;
    }
  }

  const overallProgressPercent =
    countableForOverall.length > 0
      ? Math.round(
          countableForOverall.reduce((sum, value) => sum + value, 0) /
            countableForOverall.length,
        )
      : 0;

  return {
    total: goals.length,
    active,
    completed,
    paused,
    cancelled,
    atRisk,
    overdue,
    overallProgressPercent,
  };
}

export interface GoalFilterCriteria {
  search: string;
  viewTab: GoalViewTab;
  statusFilter: 'all' | StudyGoalStatus;
  typeFilter: 'all' | StudyGoalType;
  subjectFilter: string;
  sortBy: GoalSortKey;
}

export function filterAndSortGoals(
  goals: StudyGoalProgressRow[],
  criteria: GoalFilterCriteria,
): StudyGoalProgressRow[] {
  const query = criteria.search.trim().toLowerCase();

  const filtered = goals.filter((goal) => {
    if (query && !goal.title.toLowerCase().includes(query)) return false;
    if (criteria.viewTab !== 'all' && goal.status !== criteria.viewTab) return false;
    if (criteria.statusFilter !== 'all' && goal.status !== criteria.statusFilter) return false;
    if (criteria.typeFilter !== 'all' && goal.goal_type !== criteria.typeFilter) return false;
    if (criteria.subjectFilter === 'none' && goal.subject_id !== null) return false;
    if (
      criteria.subjectFilter !== 'all' &&
      criteria.subjectFilter !== 'none' &&
      goal.subject_id !== criteria.subjectFilter
    ) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    switch (criteria.sortBy) {
      case 'deadline': {
        const aDate = a.target_date ?? '9999-12-31';
        const bDate = b.target_date ?? '9999-12-31';
        if (aDate !== bDate) return aDate.localeCompare(bDate);
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      }
      case 'progress':
        return Number(b.progress_percent) - Number(a.progress_percent);
      case 'created':
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      case 'title':
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    }
  });

  return filtered;
}

export interface GoalValidationInput {
  title: string;
  description: string;
  goal_type: StudyGoalType;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string;
  target_date: string | null;
}

/**
 * Validates Study Goal inputs against the exact CHECK constraints in
 * supabase/migrations/0006_study_goals.sql before sending to Supabase.
 */
export function validateGoalInput(input: GoalValidationInput): {
  title: string;
  description: string | null;
  unit: string;
  target_value: number;
  current_value: number;
  start_date: string;
  target_date: string | null;
} {
  const title = input.title.trim();
  if (!title) throw new Error('Goal title is required.');
  if (title.length > GOAL_LIMITS.titleMax) {
    throw new Error(`Goal title must be ${GOAL_LIMITS.titleMax} characters or fewer.`);
  }

  const description = input.description.trim();
  if (description.length > GOAL_LIMITS.descriptionMax) {
    throw new Error(`Description must be ${GOAL_LIMITS.descriptionMax} characters or fewer.`);
  }

  const unit = input.unit.trim();
  if (!unit) throw new Error('Measurement unit is required.');
  if (unit.length > GOAL_LIMITS.unitMax) {
    throw new Error(`Unit must be ${GOAL_LIMITS.unitMax} characters or fewer.`);
  }

  const targetValue = Number(input.target_value);
  if (!Number.isFinite(targetValue) || targetValue <= 0 || targetValue > GOAL_LIMITS.maxValue) {
    throw new Error(`Target value must be greater than 0 and at most ${GOAL_LIMITS.maxValue}.`);
  }

  const currentValue = Number(input.current_value);
  if (!Number.isFinite(currentValue) || currentValue < 0 || currentValue > GOAL_LIMITS.maxValue) {
    throw new Error(`Current value must be between 0 and ${GOAL_LIMITS.maxValue}.`);
  }

  const startDate = input.start_date.trim();
  if (!parseLocalDateKey(startDate)) {
    throw new Error('Please choose a valid start date.');
  }

  const targetDateRaw = input.target_date?.trim() || null;
  if (targetDateRaw) {
    if (!parseLocalDateKey(targetDateRaw)) {
      throw new Error('Please choose a valid target date.');
    }
    if (targetDateRaw < startDate) {
      throw new Error('Target date cannot be earlier than the start date.');
    }
  }

  return {
    title,
    description: description || null,
    unit,
    target_value: Number(targetValue.toFixed(2)),
    current_value: Number(currentValue.toFixed(2)),
    start_date: startDate,
    target_date: targetDateRaw,
  };
}

export interface PlanningInsightItem {
  id: string;
  kind: 'fact' | 'suggestion';
  tone: 'info' | 'positive' | 'warning' | 'danger';
  title: string;
  description: string;
  metric?: string;
  goalId?: string;
}

/**
 * Generates transparent, rule-based planning facts and suggestions strictly
 * from real goals, subject progress, and completed study sessions.
 */
export function generateSmartPlanningInsights({
  goals,
  sessions,
  subjectProgress,
  now = new Date(),
}: {
  goals: StudyGoalProgressRow[];
  sessions: StudySessionRow[];
  subjectProgress: SubjectStudyProgressRow[];
  now?: Date;
}): PlanningInsightItem[] {
  const items: PlanningInsightItem[] = [];
  const activeGoals = goals.filter((goal) => goal.status === 'active');

  // FACT 1: Goals approaching deadline (within 7 days) or overdue
  const approaching = activeGoals.filter((goal) => {
    const info = getGoalDeadlineInfo(goal, now);
    return info.daysRemaining !== null && info.daysRemaining >= 0 && info.daysRemaining <= 7 && !goal.is_target_reached;
  });
  const overdue = activeGoals.filter((goal) => {
    const info = getGoalDeadlineInfo(goal, now);
    return info.isOverdue && !goal.is_target_reached;
  });

  if (overdue.length > 0) {
    items.push({
      id: 'fact-overdue',
      kind: 'fact',
      tone: 'danger',
      title: 'Overdue active goals',
      description: `${overdue.length} active ${overdue.length === 1 ? 'goal has' : 'goals have'} passed the target date without reaching the target value (${overdue
        .slice(0, 2)
        .map((g) => g.title)
        .join(', ')}${overdue.length > 2 ? '…' : ''}).`,
      metric: `${overdue.length}`,
      goalId: overdue[0].goal_id,
    });
  }

  if (approaching.length > 0) {
    items.push({
      id: 'fact-approaching',
      kind: 'fact',
      tone: 'warning',
      title: 'Goals approaching deadline',
      description: `${approaching.length} active ${approaching.length === 1 ? 'goal is' : 'goals are'} due within the next 7 days.`,
      metric: `${approaching.length}`,
      goalId: approaching[0].goal_id,
    });
  }

  // FACT 2: Goals falling behind expected linear pace
  const behind = activeGoals.filter(
    (goal) => isGoalBehindPace(goal, now) && !overdue.some((o) => o.goal_id === goal.goal_id),
  );
  if (behind.length > 0) {
    items.push({
      id: 'fact-behind',
      kind: 'fact',
      tone: 'warning',
      title: 'Goals behind target pace',
      description: `${behind.length} active ${behind.length === 1 ? 'goal is' : 'goals are'} trailing linear progress relative to elapsed days (${behind
        .slice(0, 2)
        .map((g) => `${g.title} at ${Math.round(Number(g.progress_percent))}%`)
        .join(', ')}).`,
      metric: `${behind.length}`,
      goalId: behind[0].goal_id,
    });
  }

  // FACT 3: Active goals that already reached their target value
  const achieved = activeGoals.filter((goal) => goal.is_target_reached);
  if (achieved.length > 0) {
    items.push({
      id: 'fact-achieved',
      kind: 'fact',
      tone: 'positive',
      title: 'Targets already reached',
      description: `${achieved.length} active ${achieved.length === 1 ? 'goal has' : 'goals have'} met or exceeded the target value and can be marked Completed.`,
      metric: `${achieved.length}`,
      goalId: achieved[0].goal_id,
    });
  }

  // FACT 4: Active goals without recent updates (>= 7 days)
  const sevenDaysAgoMs = now.getTime() - 7 * 86_400_000;
  const stale = activeGoals.filter((goal) => {
    if (goal.is_target_reached) return false;
    const updatedMs = new Date(goal.updated_at).getTime();
    return !Number.isNaN(updatedMs) && updatedMs < sevenDaysAgoMs;
  });
  if (stale.length > 0) {
    items.push({
      id: 'fact-stale',
      kind: 'fact',
      tone: 'info',
      title: 'Goals without recent updates',
      description: `${stale.length} active ${stale.length === 1 ? 'goal has' : 'goals have'} not been updated in 7 or more days.`,
      metric: `${stale.length}`,
      goalId: stale[0].goal_id,
    });
  }

  // SUGGESTION 1: Concrete daily pace suggestion for nearest due active goal
  const nearestDue = approaching
    .filter((goal) => Number(goal.remaining_value) > 0)
    .sort((a, b) => (a.target_date ?? '').localeCompare(b.target_date ?? ''))[0];
  if (nearestDue) {
    const info = getGoalDeadlineInfo(nearestDue, now);
    const daysLeft = Math.max(1, (info.daysRemaining ?? 0) + 1);
    const dailyChunk = Number(nearestDue.remaining_value) / daysLeft;
    items.push({
      id: 'suggestion-pace',
      kind: 'suggestion',
      tone: 'info',
      title: `Suggested daily pace: ${nearestDue.title}`,
      description: `Based strictly on ${formatGoalNumber(nearestDue.remaining_value)} ${nearestDue.unit} remaining over ${daysLeft} ${
        daysLeft === 1 ? 'day' : 'days'
      }, averaging ${formatGoalNumber(Math.ceil(dailyChunk * 10) / 10)} ${nearestDue.unit}/day would meet the target date.`,
      goalId: nearestDue.goal_id,
    });
  }

  // SUGGESTION 2: Focus area derived from actual active subject study minutes (last 14 days)
  const completed14d = sessions.filter((s) => {
    if (!s.ended_at) return false;
    const t = new Date(s.started_at).getTime();
    return !Number.isNaN(t) && t >= now.getTime() - 14 * 86_400_000;
  });
  const activeSubjects = subjectProgress.filter((s) => !s.is_archived);
  if (activeSubjects.length > 0 && completed14d.length > 0) {
    const minutesBySubject = new Map<string, number>();
    for (const session of completed14d) {
      minutesBySubject.set(
        session.subject_id,
        (minutesBySubject.get(session.subject_id) ?? 0) + Math.max(0, session.duration_minutes ?? 0),
      );
    }

    const lowestSubject = [...activeSubjects]
      .map((s) => ({ row: s, mins14d: minutesBySubject.get(s.subject_id) ?? 0 }))
      .sort((a, b) => a.mins14d - b.mins14d || a.row.completion_percent - b.row.completion_percent)[0];

    if (lowestSubject) {
      const linkedGoal = activeGoals.find((g) => g.subject_id === lowestSubject.row.subject_id);
      items.push({
        id: 'suggestion-focus-subject',
        kind: 'suggestion',
        tone: 'info',
        title: `Suggested focus: ${lowestSubject.row.subject_name}`,
        description:
          lowestSubject.mins14d === 0
            ? `${lowestSubject.row.subject_name} has 0 recorded study time in the last 14 days (${Math.round(
                lowestSubject.row.completion_percent,
              )}% syllabus complete)${linkedGoal ? ` and has an active goal ("${linkedGoal.title}").` : '.'}`
            : `${lowestSubject.row.subject_name} has the lowest study time in the last 14 days (${formatDurationMinutes(
                lowestSubject.mins14d,
              )}) among your active subjects.`,
        metric: formatDurationMinutes(lowestSubject.mins14d),
        goalId: linkedGoal?.goal_id,
      });
    }
  }

  return items;
}

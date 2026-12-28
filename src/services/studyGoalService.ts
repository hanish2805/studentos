import { GOAL_LIMITS, validateGoalInput } from '../components/study-goals/goalUtils';
import { getSupabaseClient } from '../lib/supabase';
import type {
  StudyGoalProgressRow,
  StudyGoalRow,
  StudyGoalStatus,
  StudyGoalType,
} from '../types/database';

export interface CreateStudyGoalInput {
  title: string;
  description: string;
  goal_type: StudyGoalType;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string;
  target_date: string | null;
  subject_id: string | null;
  exam_id: string | null;
}

export interface UpdateStudyGoalInput {
  title: string;
  description: string;
  goal_type: StudyGoalType;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string;
  target_date: string | null;
  subject_id: string | null;
  exam_id: string | null;
  status: StudyGoalStatus;
}

const GOAL_COLUMNS =
  'id, user_id, subject_id, exam_id, title, description, goal_type, target_value, current_value, unit, start_date, target_date, status, completed_at, created_at, updated_at';

const ALLOWED_GOAL_TYPES: ReadonlySet<StudyGoalType> = new Set([
  'study_hours',
  'study_sessions',
  'topic_completion',
  'revision',
  'custom',
]);

const ALLOWED_GOAL_STATUSES: ReadonlySet<StudyGoalStatus> = new Set([
  'active',
  'completed',
  'paused',
  'cancelled',
]);

type PostgrestLikeError = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

async function getAuthenticatedContext() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return { supabase, userId: data.user.id };
}

function logSupabaseError(operation: string, error: PostgrestLikeError) {
  console.error(`[studyGoalService.${operation}]`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

function formatDatabaseError(error: PostgrestLikeError, fallback: string): string {
  if (error.code === '42501') {
    const parts = [error.message, error.details, error.hint]
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
    return parts.length > 0
      ? `Permission denied (42501): ${parts.join(' — ')}`
      : 'You do not have permission to perform this action.';
  }
  if (error.code === '23503') {
    return 'The selected subject or exam does not belong to your account or no longer exists.';
  }
  if (error.code === '23514') {
    return (
      error.message?.trim() ||
      'One or more study goal fields violate database constraints. Please review your values.'
    );
  }
  if (error.code === 'PGRST116') {
    return 'This study goal could not be found or you do not have access to it.';
  }
  if (error.code === 'PGRST205') {
    return 'Study goals objects were not found. Apply migration 0006_study_goals.sql in Supabase first.';
  }
  return error.message?.trim() || fallback;
}

async function verifyOptionalLinks(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  userId: string,
  subjectId: string | null,
  examId: string | null,
) {
  if (subjectId) {
    const { data: subject, error: subjectError } = await supabase
      .from('subjects')
      .select('id')
      .eq('id', subjectId)
      .eq('user_id', userId)
      .maybeSingle();

    if (subjectError) {
      logSupabaseError('verifyOptionalLinks.subject', subjectError);
      throw new Error(formatDatabaseError(subjectError, 'Unable to verify the selected subject.'));
    }
    if (!subject) {
      throw new Error('The selected subject does not belong to your account.');
    }
  }

  if (examId) {
    const { data: exam, error: examError } = await supabase
      .from('exams')
      .select('id, subject_id')
      .eq('id', examId)
      .eq('user_id', userId)
      .maybeSingle();

    if (examError) {
      logSupabaseError('verifyOptionalLinks.exam', examError);
      throw new Error(formatDatabaseError(examError, 'Unable to verify the selected exam.'));
    }
    if (!exam) {
      throw new Error('The selected exam does not belong to your account.');
    }
    if (subjectId && exam.subject_id && exam.subject_id !== subjectId) {
      throw new Error('Selected exam belongs to a different subject than the selected goal subject.');
    }
  }
}

function normalizeProgressRow(row: StudyGoalProgressRow): StudyGoalProgressRow {
  return {
    ...row,
    target_value: Number(row.target_value),
    current_value: Number(row.current_value),
    remaining_value: Number(row.remaining_value),
    progress_percent: Number(row.progress_percent),
    raw_progress_percent: Number(row.raw_progress_percent),
    days_remaining: row.days_remaining === null ? null : Number(row.days_remaining),
    is_target_reached: Boolean(row.is_target_reached),
    is_overdue: Boolean(row.is_overdue),
  };
}

function normalizeGoalRow(row: StudyGoalRow): StudyGoalRow {
  return {
    ...row,
    target_value: Number(row.target_value),
    current_value: Number(row.current_value),
  };
}

export async function fetchStudyGoalsProgress(): Promise<StudyGoalProgressRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('study_goals_progress')
    .select('*')
    .eq('user_id', userId)
    .order('target_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) {
    logSupabaseError('fetchStudyGoalsProgress', error);
    throw new Error(formatDatabaseError(error, 'Unable to load study goals right now.'));
  }

  return (data ?? []).map(normalizeProgressRow);
}

/**
 * Inserts a new study goal owned by the authenticated user.
 * Never sets completed_at manually — PostgreSQL trigger manages it.
 */
export async function createStudyGoal(input: CreateStudyGoalInput): Promise<StudyGoalRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!ALLOWED_GOAL_TYPES.has(input.goal_type)) {
    throw new Error('Invalid goal type selected.');
  }

  const normalized = validateGoalInput(input);
  const subjectId = input.subject_id?.trim() || null;
  const examId = input.exam_id?.trim() || null;

  await verifyOptionalLinks(supabase, userId, subjectId, examId);

  const { data, error } = await supabase
    .from('study_goals')
    .insert({
      user_id: userId,
      subject_id: subjectId,
      exam_id: examId,
      title: normalized.title,
      description: normalized.description,
      goal_type: input.goal_type,
      target_value: normalized.target_value,
      current_value: normalized.current_value,
      unit: normalized.unit,
      start_date: normalized.start_date,
      target_date: normalized.target_date,
      status: 'active',
    })
    .select(GOAL_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('createStudyGoal', error);
    throw new Error(formatDatabaseError(error, 'Could not create the study goal.'));
  }

  return normalizeGoalRow(data);
}

/**
 * Updates editable goal fields for the authenticated owner.
 * Never sends completed_at or view-computed fields.
 */
export async function updateStudyGoal(
  goalId: string,
  input: UpdateStudyGoalInput,
): Promise<StudyGoalRow> {
  if (!goalId || !goalId.trim()) {
    throw new Error('Missing study goal ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  if (!ALLOWED_GOAL_TYPES.has(input.goal_type)) {
    throw new Error('Invalid goal type selected.');
  }
  if (!ALLOWED_GOAL_STATUSES.has(input.status)) {
    throw new Error('Invalid goal status selected.');
  }

  const normalized = validateGoalInput(input);
  const subjectId = input.subject_id?.trim() || null;
  const examId = input.exam_id?.trim() || null;

  await verifyOptionalLinks(supabase, userId, subjectId, examId);

  const { data, error } = await supabase
    .from('study_goals')
    .update({
      subject_id: subjectId,
      exam_id: examId,
      title: normalized.title,
      description: normalized.description,
      goal_type: input.goal_type,
      target_value: normalized.target_value,
      current_value: normalized.current_value,
      unit: normalized.unit,
      start_date: normalized.start_date,
      target_date: normalized.target_date,
      status: input.status,
    })
    .eq('id', goalId)
    .eq('user_id', userId)
    .select(GOAL_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateStudyGoal', error);
    throw new Error(formatDatabaseError(error, 'Could not update the study goal.'));
  }

  return normalizeGoalRow(data);
}

/**
 * Updates only current_value so progress checks stay minimal and safe.
 */
export async function updateStudyGoalProgress(
  goalId: string,
  currentValue: number,
): Promise<StudyGoalRow> {
  if (!goalId || !goalId.trim()) {
    throw new Error('Missing study goal ID.');
  }

  const numericValue = Number(currentValue);
  if (
    !Number.isFinite(numericValue) ||
    numericValue < 0 ||
    numericValue > GOAL_LIMITS.maxValue
  ) {
    throw new Error(`Current value must be between 0 and ${GOAL_LIMITS.maxValue}.`);
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('study_goals')
    .update({ current_value: Number(numericValue.toFixed(2)) })
    .eq('id', goalId)
    .eq('user_id', userId)
    .select(GOAL_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateStudyGoalProgress', error);
    throw new Error(formatDatabaseError(error, 'Could not update goal progress.'));
  }

  return normalizeGoalRow(data);
}

/**
 * Transitions goal status only. sync_study_goal_completion() trigger manages completed_at.
 */
export async function updateStudyGoalStatus(
  goalId: string,
  status: StudyGoalStatus,
): Promise<StudyGoalRow> {
  if (!goalId || !goalId.trim()) {
    throw new Error('Missing study goal ID.');
  }
  if (!ALLOWED_GOAL_STATUSES.has(status)) {
    throw new Error('Invalid goal status selected.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('study_goals')
    .update({ status })
    .eq('id', goalId)
    .eq('user_id', userId)
    .select(GOAL_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateStudyGoalStatus', error);
    throw new Error(formatDatabaseError(error, 'Could not update goal status.'));
  }

  return normalizeGoalRow(data);
}

export async function deleteStudyGoal(goalId: string): Promise<void> {
  if (!goalId || !goalId.trim()) {
    throw new Error('Missing study goal ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('study_goals')
    .delete()
    .eq('id', goalId)
    .eq('user_id', userId);

  if (error) {
    logSupabaseError('deleteStudyGoal', error);
    throw new Error(formatDatabaseError(error, 'Could not delete the study goal.'));
  }
}

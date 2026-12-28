import { getSupabaseClient } from '../lib/supabase';
import type {
  ExamSyllabusTopicRow,
  SyllabusTopicDifficulty,
  SyllabusTopicRow,
  SyllabusTopicStatus,
} from '../types/database';

export interface SyllabusTopicInput {
  subject_id: string;
  parent_topic_id: string | null;
  title: string;
  description: string;
  difficulty: SyllabusTopicDifficulty;
  status: SyllabusTopicStatus;
  estimated_minutes: number | null;
  sort_order: number;
}

const TOPIC_COLUMNS =
  'id, user_id, subject_id, parent_topic_id, title, description, difficulty, status, estimated_minutes, sort_order, created_at, updated_at';

const LINK_COLUMNS = 'id, user_id, exam_id, topic_id, created_at';

const ALLOWED_DIFFICULTIES: ReadonlySet<SyllabusTopicDifficulty> = new Set([
  'easy',
  'medium',
  'hard',
]);

const ALLOWED_STATUSES: ReadonlySet<SyllabusTopicStatus> = new Set([
  'not_started',
  'in_progress',
  'revised',
  'mastered',
]);

export const SYLLABUS_LIMITS = {
  titleMax: 200,
  descriptionMax: 2000,
  minutesMin: 1,
  minutesMax: 1440,
} as const;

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

type PostgrestLikeError = {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
};

function logSupabaseError(operation: string, error: PostgrestLikeError) {
  console.error(`[syllabusService.${operation}]`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });
}

function formatDatabaseError(error: PostgrestLikeError, fallback: string): string {
  if (error.code === '42501') {
    const details = [error.message, error.details, error.hint]
      .map((part) => (typeof part === 'string' ? part.trim() : ''))
      .filter(Boolean);
    if (details.length > 0) {
      return `Permission denied (42501): ${details.join(' — ')}`;
    }
    return 'You do not have permission to perform this action.';
  }
  if (error.code === '23505') {
    return error.message
      ? `This syllabus topic is already linked to the selected exam (${error.message}).`
      : 'This syllabus topic is already linked to the selected exam.';
  }
  if (error.code === '23503') {
    return error.message
      ? `Referenced record is unavailable or belongs to another account: ${error.message}`
      : 'A referenced subject, exam, or parent topic is no longer available or does not belong to your account.';
  }
  if (error.code === '23514') {
    if (error.message && /circular|own parent|depth/i.test(error.message)) {
      return error.message;
    }
    if (error.message && /same subject|assign a subject|linked to an exam/i.test(error.message)) {
      return error.message;
    }
    return error.message
      ? `Validation error: ${error.message}`
      : 'One or more syllabus fields contain invalid values. Please review your input.';
  }
  if (error.code === 'PGRST116') {
    return 'The requested record could not be found or you do not have access to it.';
  }
  if (error.code === 'PGRST205') {
    return 'The Exam Preparation database tables were not found. Apply migration 0003_exam_preparation.sql first.';
  }
  return error.message?.trim() || fallback;
}

function validateAndNormalizeTopicInput(input: SyllabusTopicInput) {
  if (!input.subject_id || !input.subject_id.trim()) {
    throw new Error('Please choose a subject for this syllabus topic.');
  }

  const title = input.title.trim();
  if (!title) {
    throw new Error('Topic title is required.');
  }
  if (title.length > SYLLABUS_LIMITS.titleMax) {
    throw new Error(`Topic title must be ${SYLLABUS_LIMITS.titleMax} characters or fewer.`);
  }

  const description = input.description.trim();
  if (description.length > SYLLABUS_LIMITS.descriptionMax) {
    throw new Error(
      `Description must be ${SYLLABUS_LIMITS.descriptionMax} characters or fewer.`,
    );
  }

  if (!ALLOWED_DIFFICULTIES.has(input.difficulty)) {
    throw new Error('Invalid difficulty selected.');
  }

  if (!ALLOWED_STATUSES.has(input.status)) {
    throw new Error('Invalid preparation status selected.');
  }

  let estimatedMinutes: number | null = null;
  if (input.estimated_minutes !== null && input.estimated_minutes !== undefined) {
    const rounded = Math.round(input.estimated_minutes);
    if (
      !Number.isFinite(rounded) ||
      rounded < SYLLABUS_LIMITS.minutesMin ||
      rounded > SYLLABUS_LIMITS.minutesMax
    ) {
      throw new Error(
        `Estimated study time must be between ${SYLLABUS_LIMITS.minutesMin} and ${SYLLABUS_LIMITS.minutesMax} minutes.`,
      );
    }
    estimatedMinutes = rounded;
  }

  const safeOrder = Number.isFinite(input.sort_order)
    ? Math.max(0, Math.floor(input.sort_order))
    : 0;

  return {
    subject_id: input.subject_id.trim(),
    parent_topic_id: input.parent_topic_id?.trim() || null,
    title,
    description: description || null,
    difficulty: input.difficulty,
    status: input.status,
    estimated_minutes: estimatedMinutes,
    sort_order: safeOrder,
  };
}

async function verifySubjectOwnership(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  userId: string,
  subjectId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('subjects')
    .select('id')
    .eq('id', subjectId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Unable to verify subject ownership.'));
  }
  if (!data) {
    throw new Error('The selected subject does not belong to your account.');
  }
}

async function verifyParentTopic(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  userId: string,
  subjectId: string,
  parentTopicId: string | null,
  currentTopicId?: string,
): Promise<void> {
  if (!parentTopicId) return;

  if (currentTopicId && parentTopicId === currentTopicId) {
    throw new Error('A syllabus topic cannot be its own parent.');
  }

  const { data, error } = await supabase
    .from('syllabus_topics')
    .select('id, subject_id')
    .eq('id', parentTopicId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Unable to verify the selected parent topic.'));
  }
  if (!data) {
    throw new Error('The selected parent topic does not belong to your account.');
  }
  if (data.subject_id !== subjectId) {
    throw new Error('Parent topic must belong to the same subject.');
  }
}

// -----------------------------------------------------------------------------
// Syllabus Topics CRUD (public.syllabus_topics)
// -----------------------------------------------------------------------------

export async function fetchSyllabusTopics(): Promise<SyllabusTopicRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('syllabus_topics')
    .select(TOPIC_COLUMNS)
    .eq('user_id', userId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(formatDatabaseError(error, 'Unable to load syllabus topics right now.'));
  }

  return data ?? [];
}

export async function createSyllabusTopic(
  input: SyllabusTopicInput,
): Promise<SyllabusTopicRow> {
  const { supabase, userId } = await getAuthenticatedContext();
  const normalized = validateAndNormalizeTopicInput(input);

  await verifySubjectOwnership(supabase, userId, normalized.subject_id);
  await verifyParentTopic(supabase, userId, normalized.subject_id, normalized.parent_topic_id);

  const { data, error } = await supabase
    .from('syllabus_topics')
    .insert({
      user_id: userId,
      ...normalized,
    })
    .select(TOPIC_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('createSyllabusTopic', error);
    throw new Error(formatDatabaseError(error, 'Could not create the syllabus topic.'));
  }

  return data;
}

export async function updateSyllabusTopic(
  topicId: string,
  input: SyllabusTopicInput,
): Promise<SyllabusTopicRow> {
  if (!topicId || !topicId.trim()) {
    throw new Error('Missing syllabus topic ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();
  const normalized = validateAndNormalizeTopicInput(input);

  await verifySubjectOwnership(supabase, userId, normalized.subject_id);
  await verifyParentTopic(
    supabase,
    userId,
    normalized.subject_id,
    normalized.parent_topic_id,
    topicId,
  );

  const { data, error } = await supabase
    .from('syllabus_topics')
    .update(normalized)
    .eq('id', topicId)
    .eq('user_id', userId)
    .select(TOPIC_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateSyllabusTopic', error);
    throw new Error(formatDatabaseError(error, 'Could not update the syllabus topic.'));
  }

  return data;
}

export async function updateSyllabusTopicStatus(
  topicId: string,
  status: SyllabusTopicStatus,
): Promise<SyllabusTopicRow> {
  if (!ALLOWED_STATUSES.has(status)) {
    throw new Error('Invalid preparation status selected.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('syllabus_topics')
    .update({ status })
    .eq('id', topicId)
    .eq('user_id', userId)
    .select(TOPIC_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateSyllabusTopicStatus', error);
    throw new Error(formatDatabaseError(error, 'Could not update topic status.'));
  }

  return data;
}

export async function reorderSyllabusTopics(
  updates: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  if (updates.length === 0) return;
  const { supabase, userId } = await getAuthenticatedContext();

  for (const item of updates) {
    const safeOrder = Math.max(0, Math.floor(item.sort_order));
    const { error } = await supabase
      .from('syllabus_topics')
      .update({ sort_order: safeOrder })
      .eq('id', item.id)
      .eq('user_id', userId);

    if (error) {
      logSupabaseError('reorderSyllabusTopics', error);
      throw new Error(formatDatabaseError(error, 'Could not reorder syllabus topics.'));
    }
  }
}

export async function deleteSyllabusTopic(topicId: string): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('syllabus_topics')
    .delete()
    .eq('id', topicId)
    .eq('user_id', userId);

  if (error) {
    logSupabaseError('deleteSyllabusTopic', error);
    throw new Error(formatDatabaseError(error, 'Could not delete the syllabus topic.'));
  }
}

// -----------------------------------------------------------------------------
// Exam ↔ Syllabus Topic Links (public.exam_syllabus_topics)
// -----------------------------------------------------------------------------

export async function fetchExamSyllabusLinks(): Promise<ExamSyllabusTopicRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('exam_syllabus_topics')
    .select(LINK_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(
      formatDatabaseError(error, 'Unable to load exam-to-syllabus links right now.'),
    );
  }

  return data ?? [];
}

export async function linkTopicsToExam(
  examId: string,
  topicIds: string[],
): Promise<ExamSyllabusTopicRow[]> {
  const uniqueIds = Array.from(new Set(topicIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const { supabase, userId } = await getAuthenticatedContext();

  // Verify exam ownership and that exam has a subject
  const { data: exam, error: examError } = await supabase
    .from('exams')
    .select('id, subject_id')
    .eq('id', examId)
    .eq('user_id', userId)
    .maybeSingle();

  if (examError) {
    throw new Error(formatDatabaseError(examError, 'Unable to verify the selected exam.'));
  }
  if (!exam) {
    throw new Error('The selected exam does not belong to your account.');
  }
  if (!exam.subject_id) {
    throw new Error('Assign a subject to this exam before linking syllabus topics.');
  }

  // Verify all topics belong to this user and share the same subject
  const { data: topics, error: topicsError } = await supabase
    .from('syllabus_topics')
    .select('id, subject_id')
    .eq('user_id', userId)
    .in('id', uniqueIds);

  if (topicsError) {
    throw new Error(
      formatDatabaseError(topicsError, 'Unable to verify the selected syllabus topics.'),
    );
  }

  if (!topics || topics.length !== uniqueIds.length) {
    throw new Error('One or more selected topics could not be found in your account.');
  }

  if (topics.some((topic) => topic.subject_id !== exam.subject_id)) {
    throw new Error('Syllabus topics must belong to the same subject as the exam.');
  }

  const rowsToInsert = uniqueIds.map((topicId) => ({
    user_id: userId,
    exam_id: examId,
    topic_id: topicId,
  }));

  const { data, error } = await supabase
    .from('exam_syllabus_topics')
    .insert(rowsToInsert)
    .select(LINK_COLUMNS);

  if (error) {
    throw new Error(
      formatDatabaseError(error, 'Could not link the selected syllabus topics.'),
    );
  }

  return data ?? [];
}

export async function unlinkTopicFromExam(
  examId: string,
  topicId: string,
): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('exam_syllabus_topics')
    .delete()
    .eq('user_id', userId)
    .eq('exam_id', examId)
    .eq('topic_id', topicId);

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not remove the syllabus topic link.'));
  }
}

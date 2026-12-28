import { getSupabaseClient } from '../lib/supabase';
import type { TopicRevisionHistoryRow } from '../types/database';

export interface CreateTopicRevisionInput {
  subject_id: string;
  topic_id: string;
  revised_at: string;
  revision_notes: string;
}

export interface UpdateTopicRevisionInput {
  revised_at: string;
  revision_notes: string;
}

const REVISION_COLUMNS =
  'id, user_id, subject_id, topic_id, revised_at, revision_notes, revision_number, created_at';

export const REVISION_LIMITS = {
  notesMax: 2000,
} as const;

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
  console.error(`[revisionService.${operation}]`, {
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
    return 'The selected subject or syllabus topic does not belong to your account or no longer exists.';
  }
  if (error.code === '23505') {
    return 'A revision with that sequence number already exists for this topic. Please try again.';
  }
  if (error.code === '23514') {
    return error.message?.trim() || 'One or more revision fields are invalid.';
  }
  if (error.code === 'PGRST116') {
    return 'This revision entry could not be found or you do not have access to it.';
  }
  if (error.code === 'PGRST205') {
    return 'The topic_revision_history table was not found. Apply migration 0005_study_progress.sql in Supabase first.';
  }
  return error.message?.trim() || fallback;
}

function normalizeRevisedAt(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Please choose a valid revision date and time.');
  }
  return parsed.toISOString();
}

function normalizeNotes(notesRaw: string): string | null {
  const trimmed = notesRaw.trim();
  if (trimmed.length > REVISION_LIMITS.notesMax) {
    throw new Error(`Revision notes must be ${REVISION_LIMITS.notesMax} characters or fewer.`);
  }
  return trimmed || null;
}

export async function fetchTopicRevisions(): Promise<TopicRevisionHistoryRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('topic_revision_history')
    .select(REVISION_COLUMNS)
    .eq('user_id', userId)
    .order('revised_at', { ascending: false })
    .order('revision_number', { ascending: false });

  if (error) {
    logSupabaseError('fetchTopicRevisions', error);
    throw new Error(formatDatabaseError(error, 'Unable to load revision history right now.'));
  }

  return data ?? [];
}

/**
 * Inserts a new revision history entry.
 * NEVER sends revision_number — the database trigger assigns sequential numbers atomically.
 */
export async function createTopicRevision(
  input: CreateTopicRevisionInput,
): Promise<TopicRevisionHistoryRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  const subjectId = input.subject_id.trim();
  const topicId = input.topic_id.trim();
  if (!subjectId) {
    throw new Error('Please select a subject.');
  }
  if (!topicId) {
    throw new Error('Please select a syllabus topic.');
  }

  const revisedAt = normalizeRevisedAt(input.revised_at);
  const revisionNotes = normalizeNotes(input.revision_notes);

  // Verify topic ownership and matching subject
  const { data: topic, error: topicError } = await supabase
    .from('syllabus_topics')
    .select('id, subject_id')
    .eq('id', topicId)
    .eq('user_id', userId)
    .maybeSingle();

  if (topicError) {
    logSupabaseError('createTopicRevision.topicCheck', topicError);
    throw new Error(formatDatabaseError(topicError, 'Unable to verify the selected syllabus topic.'));
  }
  if (!topic) {
    throw new Error('The selected syllabus topic does not belong to your account.');
  }
  if (topic.subject_id !== subjectId) {
    throw new Error('The selected syllabus topic must belong to the chosen subject.');
  }

  const { data, error } = await supabase
    .from('topic_revision_history')
    .insert({
      user_id: userId,
      subject_id: subjectId,
      topic_id: topicId,
      revised_at: revisedAt,
      revision_notes: revisionNotes,
    })
    .select(REVISION_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('createTopicRevision', error);
    throw new Error(formatDatabaseError(error, 'Could not record the revision entry.'));
  }

  return data;
}

/**
 * Updates only revised_at and revision_notes.
 * NEVER modifies user_id, subject_id, topic_id, or revision_number.
 */
export async function updateTopicRevision(
  revisionId: string,
  input: UpdateTopicRevisionInput,
): Promise<TopicRevisionHistoryRow> {
  if (!revisionId || !revisionId.trim()) {
    throw new Error('Missing revision entry ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();
  const revisedAt = normalizeRevisedAt(input.revised_at);
  const revisionNotes = normalizeNotes(input.revision_notes);

  const { data, error } = await supabase
    .from('topic_revision_history')
    .update({
      revised_at: revisedAt,
      revision_notes: revisionNotes,
    })
    .eq('id', revisionId)
    .eq('user_id', userId)
    .select(REVISION_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateTopicRevision', error);
    throw new Error(formatDatabaseError(error, 'Could not update the revision entry.'));
  }

  return data;
}

export async function deleteTopicRevision(revisionId: string): Promise<void> {
  if (!revisionId || !revisionId.trim()) {
    throw new Error('Missing revision entry ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('topic_revision_history')
    .delete()
    .eq('id', revisionId)
    .eq('user_id', userId);

  if (error) {
    logSupabaseError('deleteTopicRevision', error);
    throw new Error(formatDatabaseError(error, 'Could not delete the revision entry.'));
  }
}

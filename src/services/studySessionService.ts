import { getSupabaseClient } from '../lib/supabase';
import type { StudySessionRow, StudySessionType } from '../types/database';

export interface CreateStudySessionInput {
  subject_id: string;
  topic_id: string | null;
  title: string;
  session_type: StudySessionType;
  notes: string;
}

export interface UpdateStudySessionInput {
  title: string;
  notes: string;
}

const SESSION_COLUMNS =
  'id, user_id, subject_id, topic_id, title, started_at, ended_at, duration_minutes, notes, session_type, created_at, updated_at';

const ALLOWED_SESSION_TYPES: ReadonlySet<StudySessionType> = new Set([
  'study',
  'revision',
  'practice',
  'exam_prep',
]);

export const STUDY_SESSION_LIMITS = {
  titleMax: 200,
  notesMax: 4000,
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
  console.error(`[studySessionService.${operation}]`, {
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
  if (error.code === '23514') {
    return error.message?.trim() || 'One or more session fields are invalid.';
  }
  if (error.code === 'PGRST116') {
    return 'This study session could not be found or you do not have access to it.';
  }
  if (error.code === 'PGRST205') {
    return 'The study_sessions table was not found. Apply migration 0005_study_progress.sql in Supabase first.';
  }
  return error.message?.trim() || fallback;
}

function validateTitleAndNotes(titleRaw: string, notesRaw: string) {
  const title = titleRaw.trim();
  if (!title) {
    throw new Error('Session title is required.');
  }
  if (title.length > STUDY_SESSION_LIMITS.titleMax) {
    throw new Error(`Session title must be ${STUDY_SESSION_LIMITS.titleMax} characters or fewer.`);
  }

  const notes = notesRaw.trim();
  if (notes.length > STUDY_SESSION_LIMITS.notesMax) {
    throw new Error(`Notes must be ${STUDY_SESSION_LIMITS.notesMax} characters or fewer.`);
  }

  return { title, notes: notes || null };
}

export async function fetchStudySessions(options?: {
  limit?: number;
  offset?: number;
}): Promise<StudySessionRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  let query = supabase
    .from('study_sessions')
    .select(SESSION_COLUMNS)
    .eq('user_id', userId)
    .order('started_at', { ascending: false });

  if (options?.limit && options.limit > 0) {
    const from = Math.max(0, options.offset ?? 0);
    const to = from + options.limit - 1;
    query = query.range(from, to);
  }

  const { data, error } = await query;
  if (error) {
    logSupabaseError('fetchStudySessions', error);
    throw new Error(formatDatabaseError(error, 'Unable to load study sessions right now.'));
  }

  return data ?? [];
}

export async function fetchActiveStudySessions(): Promise<StudySessionRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('study_sessions')
    .select(SESSION_COLUMNS)
    .eq('user_id', userId)
    .is('ended_at', null)
    .order('started_at', { ascending: false });

  if (error) {
    logSupabaseError('fetchActiveStudySessions', error);
    throw new Error(formatDatabaseError(error, 'Unable to check active study sessions.'));
  }

  return data ?? [];
}

export async function createStudySession(
  input: CreateStudySessionInput,
): Promise<StudySessionRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { title, notes } = validateTitleAndNotes(input.title, input.notes);
  if (!input.subject_id || !input.subject_id.trim()) {
    throw new Error('Please choose a subject for this study session.');
  }
  if (!ALLOWED_SESSION_TYPES.has(input.session_type)) {
    throw new Error('Invalid session type selected.');
  }

  const subjectId = input.subject_id.trim();
  const topicId = input.topic_id?.trim() || null;

  // Prevent starting another session while one is already active in the database.
  const activeSessions = await fetchActiveStudySessions();
  if (activeSessions.length > 0) {
    throw new Error(
      `You already have an active study session ("${activeSessions[0].title}"). End it before starting a new one.`,
    );
  }

  // Verify subject ownership
  const { data: subject, error: subjectError } = await supabase
    .from('subjects')
    .select('id')
    .eq('id', subjectId)
    .eq('user_id', userId)
    .maybeSingle();

  if (subjectError) {
    logSupabaseError('createStudySession.subjectCheck', subjectError);
    throw new Error(formatDatabaseError(subjectError, 'Unable to verify the selected subject.'));
  }
  if (!subject) {
    throw new Error('The selected subject does not belong to your account.');
  }

  // Verify optional topic ownership and same-subject match
  if (topicId) {
    const { data: topic, error: topicError } = await supabase
      .from('syllabus_topics')
      .select('id, subject_id')
      .eq('id', topicId)
      .eq('user_id', userId)
      .maybeSingle();

    if (topicError) {
      logSupabaseError('createStudySession.topicCheck', topicError);
      throw new Error(
        formatDatabaseError(topicError, 'Unable to verify the selected syllabus topic.'),
      );
    }
    if (!topic) {
      throw new Error('The selected syllabus topic does not belong to your account.');
    }
    if (topic.subject_id !== subjectId) {
      throw new Error('The selected syllabus topic must belong to the chosen subject.');
    }
  }

  const { data, error } = await supabase
    .from('study_sessions')
    .insert({
      user_id: userId,
      subject_id: subjectId,
      topic_id: topicId,
      title,
      session_type: input.session_type,
      notes,
      started_at: new Date().toISOString(),
      ended_at: null,
      duration_minutes: 0,
    })
    .select(SESSION_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('createStudySession', error);
    throw new Error(formatDatabaseError(error, 'Could not start the study session.'));
  }

  return data;
}

/**
 * Ends an active study session by setting ended_at ONLY.
 * NEVER overwrites duration_minutes manually — the PostgreSQL trigger
 * sync_study_session_duration() computes actual elapsed minutes authoritatively.
 */
export async function endStudySession(sessionId: string): Promise<StudySessionRow> {
  if (!sessionId || !sessionId.trim()) {
    throw new Error('Missing study session ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('study_sessions')
    .update({
      ended_at: new Date().toISOString(),
    })
    .eq('id', sessionId)
    .eq('user_id', userId)
    .is('ended_at', null)
    .select(SESSION_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('endStudySession', error);
    throw new Error(formatDatabaseError(error, 'Could not end the study session.'));
  }

  return data;
}

/**
 * Updates only permitted fields (title and notes) so ownership, subject, topic,
 * and trigger-managed duration/timestamps cannot be tampered with.
 */
export async function updateStudySession(
  sessionId: string,
  input: UpdateStudySessionInput,
): Promise<StudySessionRow> {
  if (!sessionId || !sessionId.trim()) {
    throw new Error('Missing study session ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();
  const { title, notes } = validateTitleAndNotes(input.title, input.notes);

  const { data, error } = await supabase
    .from('study_sessions')
    .update({ title, notes })
    .eq('id', sessionId)
    .eq('user_id', userId)
    .select(SESSION_COLUMNS)
    .single();

  if (error) {
    logSupabaseError('updateStudySession', error);
    throw new Error(formatDatabaseError(error, 'Could not update the study session.'));
  }

  return data;
}

export async function deleteStudySession(sessionId: string): Promise<void> {
  if (!sessionId || !sessionId.trim()) {
    throw new Error('Missing study session ID.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('study_sessions')
    .delete()
    .eq('id', sessionId)
    .eq('user_id', userId);

  if (error) {
    logSupabaseError('deleteStudySession', error);
    throw new Error(formatDatabaseError(error, 'Could not delete the study session.'));
  }
}

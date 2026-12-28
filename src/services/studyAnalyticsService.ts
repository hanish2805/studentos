import { getSupabaseClient } from '../lib/supabase';
import type {
  ExamPreparationProgressRow,
  ExamRow,
  OverallStudyProgressRow,
  StudySessionRow,
  SubjectRow,
  SubjectStudyProgressRow,
  SyllabusTopicRow,
  TopicRevisionHistoryRow,
} from '../types/database';

export interface StudyAnalyticsRawData {
  sessions: StudySessionRow[];
  revisions: TopicRevisionHistoryRow[];
  subjects: SubjectRow[];
  topics: SyllabusTopicRow[];
  exams: ExamRow[];
  subjectProgress: SubjectStudyProgressRow[];
  examProgress: ExamPreparationProgressRow[];
  overallProgress: OverallStudyProgressRow | null;
}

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
  console.error(`[studyAnalyticsService.${operation}]`, {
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
      : 'You do not have permission to view study analytics.';
  }
  if (error.code === 'PGRST205') {
    return 'Required study progress tables or views were not found. Apply migrations 0001–0005 in Supabase first.';
  }
  return error.message?.trim() || fallback;
}

/**
 * Fetches all real analytics datasets for the currently authenticated user.
 * Always derives user identity from supabase.auth.getUser() — never from client input.
 * Reuses existing tables and SECURITY INVOKER views without duplicating schema.
 */
export async function fetchStudyAnalyticsData(): Promise<StudyAnalyticsRawData> {
  const { supabase, userId } = await getAuthenticatedContext();

  const [
    sessionsRes,
    revisionsRes,
    subjectsRes,
    topicsRes,
    examsRes,
    subjectProgressRes,
    examProgressRes,
    overallProgressRes,
  ] = await Promise.all([
    supabase
      .from('study_sessions')
      .select(
        'id, user_id, subject_id, topic_id, title, started_at, ended_at, duration_minutes, notes, session_type, created_at, updated_at',
      )
      .eq('user_id', userId)
      .order('started_at', { ascending: false }),
    supabase
      .from('topic_revision_history')
      .select('id, user_id, subject_id, topic_id, revised_at, revision_notes, revision_number, created_at')
      .eq('user_id', userId)
      .order('revised_at', { ascending: false })
      .order('revision_number', { ascending: false }),
    supabase
      .from('subjects')
      .select('id, user_id, group_id, name, subject_code, description, instructor_name, color, is_archived, created_at, updated_at')
      .eq('user_id', userId)
      .order('name', { ascending: true }),
    supabase
      .from('syllabus_topics')
      .select(
        'id, user_id, subject_id, parent_topic_id, title, description, difficulty, status, estimated_minutes, sort_order, created_at, updated_at',
      )
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('exams')
      .select(
        'id, user_id, subject_id, title, exam_type, exam_date, start_time, end_time, location, description, status, created_at, updated_at',
      )
      .eq('user_id', userId)
      .order('exam_date', { ascending: true }),
    supabase
      .from('subject_study_progress')
      .select('*')
      .eq('user_id', userId)
      .order('is_archived', { ascending: true })
      .order('subject_name', { ascending: true }),
    supabase
      .from('exam_preparation_progress')
      .select('*')
      .eq('user_id', userId)
      .order('exam_date', { ascending: true }),
    supabase.from('overall_study_progress').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  const failures: Array<[string, PostgrestLikeError | null]> = [
    ['study_sessions', sessionsRes.error],
    ['topic_revision_history', revisionsRes.error],
    ['subjects', subjectsRes.error],
    ['syllabus_topics', topicsRes.error],
    ['exams', examsRes.error],
    ['subject_study_progress', subjectProgressRes.error],
    ['exam_preparation_progress', examProgressRes.error],
    ['overall_study_progress', overallProgressRes.error],
  ];

  for (const [source, err] of failures) {
    if (err) {
      logSupabaseError(source, err);
      throw new Error(formatDatabaseError(err, `Unable to load ${source.replace(/_/g, ' ')}.`));
    }
  }

  return {
    sessions: sessionsRes.data ?? [],
    revisions: revisionsRes.data ?? [],
    subjects: subjectsRes.data ?? [],
    topics: topicsRes.data ?? [],
    exams: examsRes.data ?? [],
    subjectProgress: subjectProgressRes.data ?? [],
    examProgress: examProgressRes.data ?? [],
    overallProgress: overallProgressRes.data ?? null,
  };
}

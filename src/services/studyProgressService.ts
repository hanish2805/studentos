import { getSupabaseClient } from '../lib/supabase';
import type {
  ExamPreparationProgressRow,
  OverallStudyProgressRow,
  SubjectStudyProgressRow,
} from '../types/database';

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
  console.error(`[studyProgressService.${operation}]`, {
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
      : 'You do not have permission to view study progress.';
  }
  if (error.code === 'PGRST205') {
    return 'Study progress views were not found. Apply migration 0005_study_progress.sql in Supabase first.';
  }
  return error.message?.trim() || fallback;
}

export async function fetchSubjectStudyProgress(): Promise<SubjectStudyProgressRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('subject_study_progress')
    .select('*')
    .eq('user_id', userId)
    .order('is_archived', { ascending: true })
    .order('subject_name', { ascending: true });

  if (error) {
    logSupabaseError('fetchSubjectStudyProgress', error);
    throw new Error(formatDatabaseError(error, 'Unable to load subject progress.'));
  }

  return data ?? [];
}

export async function fetchExamPreparationProgress(): Promise<ExamPreparationProgressRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('exam_preparation_progress')
    .select('*')
    .eq('user_id', userId)
    .order('exam_date', { ascending: true });

  if (error) {
    logSupabaseError('fetchExamPreparationProgress', error);
    throw new Error(formatDatabaseError(error, 'Unable to load exam preparation progress.'));
  }

  return data ?? [];
}

export async function fetchOverallStudyProgress(): Promise<OverallStudyProgressRow | null> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('overall_study_progress')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    logSupabaseError('fetchOverallStudyProgress', error);
    throw new Error(formatDatabaseError(error, 'Unable to load overall study progress.'));
  }

  return data ?? null;
}

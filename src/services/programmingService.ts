import {
  isMissingProgrammingTableError,
  parseTagsInput,
} from '../components/programming/programmingUtils';
import { getSupabaseClient } from '../lib/supabase';
import type {
  CodeSnippetRow,
  CodingPracticeLogRow,
  CodingPracticeStatus,
  ProgrammingCatalogLanguageRow,
  ProgrammingDifficulty,
  ProgrammingProblemRow,
  ProgrammingTopicProgressRow,
  ProgrammingTopicRow,
} from '../types/database';

export interface SaveSnippetInput {
  title: string;
  description: string;
  code: string;
  catalog_language_id: string | null;
  language_id?: string | null;
  topic_id?: string | null;
  tagsRaw: string;
}

export interface LogPracticeAttemptInput {
  language_id: string;
  problem_id: string | null;
  problem_title: string;
  difficulty: ProgrammingDifficulty;
  status: CodingPracticeStatus;
  submitted_code: string | null;
  passed_tests: number;
  total_tests: number;
  duration_minutes?: number | null;
  notes?: string | null;
}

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

function formatProgrammingError(err: unknown, fallback: string): Error {
  if (isMissingProgrammingTableError(err)) {
    return new Error(
      'Programming Hub database tables are not applied yet. Run migration 0010_programming_hub_upgrade.sql in Supabase first.'
    );
  }
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    const raw = (err as { message: string }).message;
    const lower = raw.toLowerCase();
    if (lower.includes('code_snippets_language_id_user_id_fkey')) {
      return new Error(
        'Cannot link a global catalog language to code_snippets.language_id. Apply migration 0013_code_snippets_catalog_language.sql in Supabase.'
      );
    }
    if (lower.includes('catalog_language_id') && lower.includes('code_snippets')) {
      return new Error(
        'Snippet catalog language column is missing. Run migration 0013_code_snippets_catalog_language.sql in Supabase first.'
      );
    }
    if (raw.trim()) return new Error(raw);
  }
  return new Error(fallback);
}

export async function fetchProgrammingLanguages(): Promise<ProgrammingCatalogLanguageRow[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('programming_catalog_languages')
    .select('id, slug, name, description, file_extension, execution_mode, accent_color, sort_order, is_active, created_at')
    .order('sort_order', { ascending: true });

  if (error) throw formatProgrammingError(error, 'Unable to load programming languages.');
  return (data ?? []) as ProgrammingCatalogLanguageRow[];
}

export async function fetchProgrammingTopics(): Promise<ProgrammingTopicRow[]> {
  const { supabase } = await getAuthenticatedContext();
  const baseColumns =
    'id, language_id, slug, title, category, difficulty, description, content, code_examples, step_by_step, estimated_minutes, sort_order, created_at';

  const isMissingColumn = (err: unknown, column?: string) => {
    if (!err || typeof err !== 'object') return false;
    const code = (err as { code?: string }).code;
    const msg = String((err as { message?: string }).message ?? '').toLowerCase();
    return (
      code === '42703' ||
      code === 'PGRST204' ||
      (column
        ? msg.includes(column)
        : msg.includes('catalog_language_id') || msg.includes('resources') || msg.includes('status'))
    );
  };

  const full = await supabase
    .from('programming_topics')
    .select(
      'id, language_id, catalog_language_id, slug, title, category, difficulty, description, content, code_examples, step_by_step, resources, status, estimated_minutes, sort_order, created_at'
    )
    .order('sort_order', { ascending: true });

  if (!full.error) {
    return (full.data ?? []) as ProgrammingTopicRow[];
  }

  if (isMissingColumn(full.error)) {
    const withCatalogAndResources = await supabase
      .from('programming_topics')
      .select(
        'id, language_id, catalog_language_id, slug, title, category, difficulty, description, content, code_examples, step_by_step, resources, estimated_minutes, sort_order, created_at'
      )
      .order('sort_order', { ascending: true });

    if (!withCatalogAndResources.error) {
      return (withCatalogAndResources.data ?? []) as ProgrammingTopicRow[];
    }

    if (isMissingColumn(withCatalogAndResources.error)) {
      const withResourcesOnly = await supabase
        .from('programming_topics')
        .select(
          'id, language_id, slug, title, category, difficulty, description, content, code_examples, step_by_step, resources, estimated_minutes, sort_order, created_at'
        )
        .order('sort_order', { ascending: true });

      if (!withResourcesOnly.error) {
        return (withResourcesOnly.data ?? []) as ProgrammingTopicRow[];
      }

      if (isMissingColumn(withResourcesOnly.error, 'resources')) {
        const legacy = await supabase
          .from('programming_topics')
          .select(baseColumns)
          .order('sort_order', { ascending: true });
        if (legacy.error) throw formatProgrammingError(legacy.error, 'Unable to load learning topics.');
        return (legacy.data ?? []) as ProgrammingTopicRow[];
      }

      throw formatProgrammingError(withResourcesOnly.error, 'Unable to load learning topics.');
    }

    throw formatProgrammingError(withCatalogAndResources.error, 'Unable to load learning topics.');
  }

  throw formatProgrammingError(full.error, 'Unable to load learning topics.');
}

export async function fetchProgrammingTopicProgress(): Promise<ProgrammingTopicProgressRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('programming_topic_progress')
    .select('id, user_id, topic_id, is_completed, completed_at, notes, created_at, updated_at')
    .eq('user_id', userId);

  if (error) throw formatProgrammingError(error, 'Unable to load topic progress.');
  return (data ?? []) as ProgrammingTopicProgressRow[];
}

export async function setTopicCompletion(
  topicId: string,
  isCompleted: boolean
): Promise<ProgrammingTopicProgressRow> {
  const { supabase, userId } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('programming_topic_progress')
    .upsert(
      {
        user_id: userId,
        topic_id: topicId,
        is_completed: isCompleted,
        completed_at: isCompleted ? new Date().toISOString() : null,
      },
      { onConflict: 'user_id,topic_id' }
    )
    .select('id, user_id, topic_id, is_completed, completed_at, notes, created_at, updated_at')
    .single();

  if (error) throw formatProgrammingError(error, 'Unable to update topic completion.');
  return data as ProgrammingTopicProgressRow;
}

export async function saveTopicNotes(
  topicId: string,
  notes: string,
  existingCompleted: boolean
): Promise<ProgrammingTopicProgressRow> {
  const trimmed = notes.trim();
  if (trimmed.length > 2000) {
    throw new Error('Topic notes must be 2,000 characters or fewer.');
  }

  const { supabase, userId } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('programming_topic_progress')
    .upsert(
      {
        user_id: userId,
        topic_id: topicId,
        is_completed: existingCompleted,
        notes: trimmed || null,
      },
      { onConflict: 'user_id,topic_id' }
    )
    .select('id, user_id, topic_id, is_completed, completed_at, notes, created_at, updated_at')
    .single();

  if (error) throw formatProgrammingError(error, 'Unable to save topic notes.');
  return data as ProgrammingTopicProgressRow;
}

export async function fetchProgrammingProblems(): Promise<ProgrammingProblemRow[]> {
  const { supabase } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('programming_problems')
    .select('id, language_id, slug, title, category, difficulty, description, examples, constraints, sample_test_cases, starter_code, function_name, hint, sort_order, created_at')
    .order('sort_order', { ascending: true });

  if (error) throw formatProgrammingError(error, 'Unable to load practice problems.');
  return (data ?? []) as ProgrammingProblemRow[];
}

const SNIPPET_COLUMNS =
  'id, user_id, language_id, catalog_language_id, topic_id, title, description, code, tags, created_at, updated_at';

const SNIPPET_LEGACY_COLUMNS =
  'id, user_id, language_id, topic_id, title, description, code, tags, created_at, updated_at';

export async function fetchCodeSnippets(): Promise<CodeSnippetRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();
  const full = await supabase
    .from('code_snippets')
    .select(SNIPPET_COLUMNS)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (!full.error) {
    return (full.data ?? []) as CodeSnippetRow[];
  }

  const code = (full.error as { code?: string }).code;
  const msg = String((full.error as { message?: string }).message ?? '').toLowerCase();
  if (code === '42703' || code === 'PGRST204' || msg.includes('catalog_language_id')) {
    const legacy = await supabase
      .from('code_snippets')
      .select(SNIPPET_LEGACY_COLUMNS)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });
    if (legacy.error) throw formatProgrammingError(legacy.error, 'Unable to load code snippets.');
    return (legacy.data ?? []) as CodeSnippetRow[];
  }

  throw formatProgrammingError(full.error, 'Unable to load code snippets.');
}

export async function createCodeSnippet(input: SaveSnippetInput): Promise<CodeSnippetRow> {
  const title = input.title.trim();
  if (title.length < 2) throw new Error('Snippet title must be at least 2 characters.');
  if (!input.code.trim()) throw new Error('Snippet code cannot be empty.');

  const { supabase, userId } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('code_snippets')
    .insert({
      user_id: userId,
      // Keep personal programming_languages FK (language_id) strictly separate from global catalog IDs.
      language_id: input.language_id ?? null,
      catalog_language_id: input.catalog_language_id || null,
      topic_id: input.topic_id || null,
      title,
      description: input.description.trim() || null,
      code: input.code,
      tags: parseTagsInput(input.tagsRaw),
    })
    .select(SNIPPET_COLUMNS)
    .single();

  if (error) throw formatProgrammingError(error, 'Unable to save code snippet.');
  return data as CodeSnippetRow;
}

export async function deleteCodeSnippet(snippetId: string): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();
  const { error } = await supabase
    .from('code_snippets')
    .delete()
    .eq('id', snippetId)
    .eq('user_id', userId);

  if (error) throw formatProgrammingError(error, 'Unable to delete snippet.');
}

export async function fetchCodingPracticeLogs(): Promise<CodingPracticeLogRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();
  const { data, error } = await supabase
    .from('coding_practice_logs')
    .select('id, user_id, language_id, problem_id, problem_title, difficulty, status, submitted_code, passed_tests, total_tests, duration_minutes, notes, practiced_at, created_at')
    .eq('user_id', userId)
    .order('practiced_at', { ascending: false })
    .limit(100);

  if (error) throw formatProgrammingError(error, 'Unable to load practice history.');
  return (data ?? []) as CodingPracticeLogRow[];
}

export async function logCodingPracticeAttempt(
  input: LogPracticeAttemptInput
): Promise<CodingPracticeLogRow> {
  const { supabase, userId } = await getAuthenticatedContext();
  const total = Math.max(0, Math.round(input.total_tests || 0));
  const passed = Math.min(total, Math.max(0, Math.round(input.passed_tests || 0)));

  const { data, error } = await supabase
    .from('coding_practice_logs')
    .insert({
      user_id: userId,
      language_id: input.language_id,
      problem_id: input.problem_id,
      problem_title: input.problem_title.trim(),
      difficulty: input.difficulty,
      status: input.status,
      submitted_code: input.submitted_code,
      passed_tests: passed,
      total_tests: total,
      duration_minutes: input.duration_minutes ?? null,
      notes: input.notes?.trim() || null,
      practiced_at: new Date().toISOString(),
    })
    .select('id, user_id, language_id, problem_id, problem_title, difficulty, status, submitted_code, passed_tests, total_tests, duration_minutes, notes, practiced_at, created_at')
    .single();

  if (error) throw formatProgrammingError(error, 'Unable to log practice attempt.');
  return data as CodingPracticeLogRow;
}

export async function deleteCodingPracticeLog(logId: string): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();
  const { error } = await supabase
    .from('coding_practice_logs')
    .delete()
    .eq('id', logId)
    .eq('user_id', userId);

  if (error) throw formatProgrammingError(error, 'Unable to delete practice submission.');
}

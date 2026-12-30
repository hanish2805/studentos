import { getSupabaseClient } from '../lib/supabase';
import type {
  AcademicGroupRow,
  AcademicGroupType,
  SubjectRow,
} from '../types/database';

export interface AcademicGroupInput {
  name: string;
  group_type: AcademicGroupType;
  academic_year: string;
  description: string;
  sort_order: number;
}

export interface SubjectInput {
  name: string;
  subject_code: string;
  description: string;
  instructor_name: string;
  group_id: string | null;
  color: string | null;
}

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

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

type ErrorContext = 'group' | 'subject-write' | 'subject-delete';

interface PostgresErrorLike {
  code?: string;
  message?: string;
  details?: string | null;
}

function isAcademicGroupConstraintError(error: PostgresErrorLike): boolean {
  const combined = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return combined.includes('subjects_group_user_fkey') || combined.includes('academic_groups');
}

function formatSubjectDeleteConstraintMessage(error: PostgresErrorLike): string {
  const combined = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  if (combined.includes('syllabus_topics')) {
    return 'Cannot delete this subject because it still has syllabus topics linked to it. Remove those syllabus topics first, or archive this subject to preserve your records.';
  }
  if (combined.includes('study_sessions')) {
    return 'Cannot delete this subject because it still has study sessions linked to it. Remove those study sessions first, or archive this subject to preserve your history.';
  }
  if (combined.includes('topic_revision_history')) {
    return 'Cannot delete this subject because it still has topic revision history linked to it. Remove that revision history first, or archive this subject to preserve your progress.';
  }
  return 'Cannot delete this subject because other records (such as syllabus topics, study sessions, or revision history) are still linked to it. Remove those linked records first, or archive this subject instead.';
}

function formatDatabaseError(
  error: PostgresErrorLike,
  fallback: string,
  context: ErrorContext = 'group',
): string {
  if (error.code === '42501') {
    return 'You do not have permission to perform this action.';
  }
  if (error.code === '23503' || error.code === '23001') {
    if (context === 'subject-delete') {
      return formatSubjectDeleteConstraintMessage(error);
    }
    if (context === 'subject-write' || isAcademicGroupConstraintError(error)) {
      return 'The selected academic group is no longer available. Please choose another group or none.';
    }
    return 'This action could not be completed because related records still reference this item.';
  }
  if (error.code === '23514') {
    return 'One or more fields contain invalid values. Please review your input and try again.';
  }
  if (error.code === 'PGRST205') {
    return 'The Academic Management database tables were not found. Apply migration 0002_academic_management.sql in Supabase first.';
  }
  return fallback;
}

function formatLinkedCount(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

async function getSubjectDeletionBlockerMessage(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  userId: string,
  subjectId: string,
  error: PostgresErrorLike,
): Promise<string> {
  try {
    const [topicsRes, sessionsRes, revisionsRes] = await Promise.all([
      supabase
        .from('syllabus_topics')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('subject_id', subjectId),
      supabase
        .from('study_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('subject_id', subjectId),
      supabase
        .from('topic_revision_history')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('subject_id', subjectId),
    ]);

    const blockers: string[] = [];
    if (!topicsRes.error && (topicsRes.count ?? 0) > 0) {
      blockers.push(formatLinkedCount(topicsRes.count ?? 0, 'syllabus topic', 'syllabus topics'));
    }
    if (!sessionsRes.error && (sessionsRes.count ?? 0) > 0) {
      blockers.push(formatLinkedCount(sessionsRes.count ?? 0, 'study session', 'study sessions'));
    }
    if (!revisionsRes.error && (revisionsRes.count ?? 0) > 0) {
      blockers.push(
        formatLinkedCount(
          revisionsRes.count ?? 0,
          'revision history entry',
          'revision history entries',
        ),
      );
    }

    if (blockers.length > 0) {
      const list =
        blockers.length === 1
          ? blockers[0]
          : blockers.length === 2
            ? `${blockers[0]} and ${blockers[1]}`
            : `${blockers.slice(0, -1).join(', ')}, and ${blockers[blockers.length - 1]}`;
      return `Cannot delete this subject because it still has ${list} linked to it. Remove those linked items first, or archive this subject to preserve your records.`;
    }
  } catch {
    // Fall back to constraint-based error parsing below
  }

  return formatSubjectDeleteConstraintMessage(error);
}

// -----------------------------------------------------------------------------
// Academic Groups CRUD (public.academic_groups)
// -----------------------------------------------------------------------------

export async function fetchAcademicGroups(): Promise<AcademicGroupRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('academic_groups')
    .select('id, user_id, name, group_type, academic_year, description, sort_order, created_at, updated_at')
    .eq('user_id', userId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(formatDatabaseError(error, 'Unable to load academic groups right now.'));
  }

  return data ?? [];
}

export async function createAcademicGroup(input: AcademicGroupInput): Promise<AcademicGroupRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  const safeOrder = Number.isFinite(input.sort_order) ? Math.max(0, Math.floor(input.sort_order)) : 0;

  const { data, error } = await supabase
    .from('academic_groups')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      group_type: input.group_type,
      academic_year: input.academic_year.trim() || null,
      description: input.description.trim() || null,
      sort_order: safeOrder,
    })
    .select('id, user_id, name, group_type, academic_year, description, sort_order, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not create the academic group.'));
  }

  return data;
}

export async function updateAcademicGroup(
  groupId: string,
  input: AcademicGroupInput,
): Promise<AcademicGroupRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  const safeOrder = Number.isFinite(input.sort_order) ? Math.max(0, Math.floor(input.sort_order)) : 0;

  const { data, error } = await supabase
    .from('academic_groups')
    .update({
      name: input.name.trim(),
      group_type: input.group_type,
      academic_year: input.academic_year.trim() || null,
      description: input.description.trim() || null,
      sort_order: safeOrder,
    })
    .eq('id', groupId)
    .eq('user_id', userId)
    .select('id, user_id, name, group_type, academic_year, description, sort_order, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not update the academic group.'));
  }

  return data;
}

export async function deleteAcademicGroup(groupId: string): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('academic_groups')
    .delete()
    .eq('id', groupId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not delete the academic group.'));
  }
}

// -----------------------------------------------------------------------------
// Subjects CRUD (public.subjects)
// -----------------------------------------------------------------------------

export async function fetchSubjects(): Promise<SubjectRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('subjects')
    .select('id, user_id, group_id, name, subject_code, description, instructor_name, color, is_archived, created_at, updated_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatDatabaseError(error, 'Unable to load subjects right now.'));
  }

  return data ?? [];
}

function normalizeColor(color: string | null): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  if (!trimmed) return null;
  return HEX_COLOR_PATTERN.test(trimmed) ? trimmed.toUpperCase() : null;
}

export async function createSubject(input: SubjectInput): Promise<SubjectRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('subjects')
    .insert({
      user_id: userId,
      group_id: input.group_id || null,
      name: input.name.trim(),
      subject_code: input.subject_code.trim() || null,
      description: input.description.trim() || null,
      instructor_name: input.instructor_name.trim() || null,
      color: normalizeColor(input.color),
      is_archived: false,
    })
    .select('id, user_id, group_id, name, subject_code, description, instructor_name, color, is_archived, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not create the subject.', 'subject-write'));
  }

  return data;
}

export async function updateSubject(subjectId: string, input: SubjectInput): Promise<SubjectRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('subjects')
    .update({
      group_id: input.group_id || null,
      name: input.name.trim(),
      subject_code: input.subject_code.trim() || null,
      description: input.description.trim() || null,
      instructor_name: input.instructor_name.trim() || null,
      color: normalizeColor(input.color),
    })
    .eq('id', subjectId)
    .eq('user_id', userId)
    .select('id, user_id, group_id, name, subject_code, description, instructor_name, color, is_archived, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not update the subject.', 'subject-write'));
  }

  return data;
}

export async function setSubjectArchived(subjectId: string, isArchived: boolean): Promise<SubjectRow> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('subjects')
    .update({ is_archived: isArchived })
    .eq('id', subjectId)
    .eq('user_id', userId)
    .select('id, user_id, group_id, name, subject_code, description, instructor_name, color, is_archived, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(
      formatDatabaseError(
        error,
        isArchived ? 'Could not archive the subject.' : 'Could not restore the subject.',
      ),
    );
  }

  return data;
}

export async function deleteSubject(subjectId: string): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('subjects')
    .delete()
    .eq('id', subjectId)
    .eq('user_id', userId)
    .select('id');

  if (error) {
    if (error.code === '23503' || error.code === '23001') {
      const message = await getSubjectDeletionBlockerMessage(supabase, userId, subjectId, error);
      throw new Error(message);
    }
    throw new Error(formatDatabaseError(error, 'Could not delete the subject.', 'subject-delete'));
  }

  if (!data || data.length === 0) {
    throw new Error('This subject could not be found or was already deleted.');
  }
}

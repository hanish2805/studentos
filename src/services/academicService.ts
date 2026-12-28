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

function formatDatabaseError(error: { code?: string; message?: string }, fallback: string): string {
  if (error.code === '42501') {
    return 'You do not have permission to perform this action.';
  }
  if (error.code === '23503') {
    return 'The selected academic group is no longer available. Please choose another group or none.';
  }
  if (error.code === '23514') {
    return 'One or more fields contain invalid values. Please review your input and try again.';
  }
  if (error.code === 'PGRST205') {
    return 'The Academic Management database tables were not found. Apply migration 0002_academic_management.sql in Supabase first.';
  }
  return fallback;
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
    throw new Error(formatDatabaseError(error, 'Could not create the subject.'));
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
    throw new Error(formatDatabaseError(error, 'Could not update the subject.'));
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

  const { error } = await supabase
    .from('subjects')
    .delete()
    .eq('id', subjectId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not delete the subject.'));
  }
}

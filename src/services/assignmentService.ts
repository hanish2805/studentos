import { getSupabaseClient } from '../lib/supabase';
import type {
  AssignmentPriority,
  AssignmentRow,
  AssignmentStatus,
} from '../types/database';

export interface AssignmentInput {
  title: string;
  description: string;
  subject_id: string | null;
  due_date: string | null;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  submission_type: string;
}

const ASSIGNMENT_COLUMNS =
  'id, user_id, subject_id, title, description, due_date, priority, status, submission_type, created_at, updated_at, completed_at';

const ALLOWED_PRIORITIES: ReadonlySet<AssignmentPriority> = new Set([
  'low',
  'medium',
  'high',
  'urgent',
]);

const ALLOWED_STATUSES: ReadonlySet<AssignmentStatus> = new Set([
  'pending',
  'in_progress',
  'completed',
]);

export const ASSIGNMENT_LIMITS = {
  titleMax: 200,
  descriptionMax: 4000,
  submissionTypeMax: 80,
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

function formatDatabaseError(
  error: { code?: string; message?: string },
  fallback: string,
): string {
  if (error.code === '42501') {
    return 'You do not have permission to perform this action.';
  }
  if (error.code === '23503') {
    return 'The selected subject is no longer available or does not belong to your account.';
  }
  if (error.code === '23514') {
    return 'One or more assignment fields are invalid. Please review your input and try again.';
  }
  if (error.code === 'PGRST116') {
    return 'This assignment could not be found or you do not have access to it.';
  }
  if (error.code === 'PGRST205') {
    return 'The assignments table was not found. Apply migration 0002_academic_management.sql in Supabase first.';
  }
  return fallback;
}

function validateAndNormalizeInput(input: AssignmentInput) {
  const title = input.title.trim();
  if (!title) {
    throw new Error('Assignment title is required.');
  }
  if (title.length > ASSIGNMENT_LIMITS.titleMax) {
    throw new Error(
      `Assignment title must be ${ASSIGNMENT_LIMITS.titleMax} characters or fewer.`,
    );
  }

  const description = input.description.trim();
  if (description.length > ASSIGNMENT_LIMITS.descriptionMax) {
    throw new Error(
      `Description must be ${ASSIGNMENT_LIMITS.descriptionMax} characters or fewer.`,
    );
  }

  const submissionType = input.submission_type.trim();
  if (submissionType.length > ASSIGNMENT_LIMITS.submissionTypeMax) {
    throw new Error(
      `Submission type must be ${ASSIGNMENT_LIMITS.submissionTypeMax} characters or fewer.`,
    );
  }

  if (!ALLOWED_PRIORITIES.has(input.priority)) {
    throw new Error('Invalid priority selected.');
  }

  if (!ALLOWED_STATUSES.has(input.status)) {
    throw new Error('Invalid status selected.');
  }

  let normalizedDueDate: string | null = null;
  if (input.due_date) {
    const parsed = new Date(input.due_date);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error('Please enter a valid due date.');
    }
    normalizedDueDate = parsed.toISOString();
  }

  return {
    title,
    description: description || null,
    subject_id: input.subject_id || null,
    due_date: normalizedDueDate,
    priority: input.priority,
    status: input.status,
    submission_type: submissionType || null,
  };
}

async function verifySubjectOwnership(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  userId: string,
  subjectId: string | null,
): Promise<void> {
  if (!subjectId) return;

  const { data, error } = await supabase
    .from('subjects')
    .select('id')
    .eq('id', subjectId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(
      formatDatabaseError(error, 'Unable to verify the selected subject right now.'),
    );
  }

  if (!data) {
    throw new Error(
      'The selected subject does not belong to your account or no longer exists.',
    );
  }
}

export async function fetchAssignments(): Promise<AssignmentRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('user_id', userId)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(
      formatDatabaseError(error, 'Unable to load assignments right now.'),
    );
  }

  return data ?? [];
}

export async function createAssignment(
  input: AssignmentInput,
): Promise<AssignmentRow> {
  const { supabase, userId } = await getAuthenticatedContext();
  const normalized = validateAndNormalizeInput(input);

  await verifySubjectOwnership(supabase, userId, normalized.subject_id);

  // Do NOT set completed_at manually; the database trigger manages it.
  const { data, error } = await supabase
    .from('assignments')
    .insert({
      user_id: userId,
      subject_id: normalized.subject_id,
      title: normalized.title,
      description: normalized.description,
      due_date: normalized.due_date,
      priority: normalized.priority,
      status: normalized.status,
      submission_type: normalized.submission_type,
    })
    .select(ASSIGNMENT_COLUMNS)
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not create the assignment.'));
  }

  return data;
}

export async function updateAssignment(
  assignmentId: string,
  input: AssignmentInput,
): Promise<AssignmentRow> {
  const { supabase, userId } = await getAuthenticatedContext();
  const normalized = validateAndNormalizeInput(input);

  await verifySubjectOwnership(supabase, userId, normalized.subject_id);

  // Do NOT set completed_at manually; the database trigger manages it.
  const { data, error } = await supabase
    .from('assignments')
    .update({
      subject_id: normalized.subject_id,
      title: normalized.title,
      description: normalized.description,
      due_date: normalized.due_date,
      priority: normalized.priority,
      status: normalized.status,
      submission_type: normalized.submission_type,
    })
    .eq('id', assignmentId)
    .eq('user_id', userId)
    .select(ASSIGNMENT_COLUMNS)
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not update the assignment.'));
  }

  return data;
}

export async function updateAssignmentStatus(
  assignmentId: string,
  status: AssignmentStatus,
): Promise<AssignmentRow> {
  if (!ALLOWED_STATUSES.has(status)) {
    throw new Error('Invalid status selected.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  // Do NOT set completed_at manually; the database trigger manages it.
  const { data, error } = await supabase
    .from('assignments')
    .update({ status })
    .eq('id', assignmentId)
    .eq('user_id', userId)
    .select(ASSIGNMENT_COLUMNS)
    .single();

  if (error) {
    throw new Error(
      formatDatabaseError(error, 'Could not update the assignment status.'),
    );
  }

  return data;
}

export async function deleteAssignment(assignmentId: string): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('assignments')
    .delete()
    .eq('id', assignmentId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not delete the assignment.'));
  }
}

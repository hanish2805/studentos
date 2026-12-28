import { getSupabaseClient } from '../lib/supabase';
import type { ExamRow, ExamStatus, ExamType } from '../types/database';

export interface ExamInput {
  title: string;
  subject_id: string | null;
  exam_type: ExamType;
  exam_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string;
  description: string;
  status: ExamStatus;
}

const EXAM_COLUMNS =
  'id, user_id, subject_id, title, exam_type, exam_date, start_time, end_time, location, description, status, created_at, updated_at';

const ALLOWED_TYPES: ReadonlySet<ExamType> = new Set([
  'midterm',
  'final',
  'quiz',
  'practical',
  'oral',
  'other',
]);

const ALLOWED_STATUSES: ReadonlySet<ExamStatus> = new Set([
  'scheduled',
  'completed',
  'cancelled',
]);

export const EXAM_LIMITS = {
  titleMax: 200,
  locationMax: 200,
  descriptionMax: 4000,
} as const;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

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
    if (error.message && /syllabus topics are linked/i.test(error.message)) {
      return "Cannot change or clear this exam's subject while syllabus topics are linked to it. Remove linked topics first.";
    }
    if (error.message && /time/i.test(error.message)) {
      return 'End time requires a start time and must be later than the start time.';
    }
    return 'One or more exam fields contain invalid values. Please review your input and try again.';
  }
  if (error.code === '22007') {
    return 'Please enter a valid exam date and time.';
  }
  if (error.code === 'PGRST116') {
    return 'This exam could not be found or you do not have access to it.';
  }
  if (error.code === 'PGRST205') {
    return 'The exams table was not found. Apply migration 0003_exam_preparation.sql in Supabase first.';
  }
  return fallback;
}

function validateDateKey(value: string): string {
  const trimmed = value.trim();
  const match = DATE_PATTERN.exec(trimmed);
  if (!match) {
    throw new Error('Please choose a valid exam date.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    throw new Error('Please choose a valid calendar date.');
  }
  return trimmed;
}

function normalizeTimeValue(value: string | null, label: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const match = TIME_PATTERN.exec(trimmed);
  if (!match) {
    throw new Error(`Please enter a valid ${label}.`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  if (hours > 23 || minutes > 59 || seconds > 59) {
    throw new Error(`Please enter a valid ${label}.`);
  }

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function validateAndNormalizeInput(input: ExamInput) {
  const title = input.title.trim();
  if (!title) {
    throw new Error('Exam title is required.');
  }
  if (title.length > EXAM_LIMITS.titleMax) {
    throw new Error(`Exam title must be ${EXAM_LIMITS.titleMax} characters or fewer.`);
  }

  if (!ALLOWED_TYPES.has(input.exam_type)) {
    throw new Error('Invalid exam type selected.');
  }

  if (!ALLOWED_STATUSES.has(input.status)) {
    throw new Error('Invalid exam status selected.');
  }

  const examDate = validateDateKey(input.exam_date);
  const startTime = normalizeTimeValue(input.start_time, 'start time');
  const endTime = normalizeTimeValue(input.end_time, 'end time');

  if (endTime && !startTime) {
    throw new Error('Please enter a start time before setting an end time.');
  }
  if (startTime && endTime && endTime <= startTime) {
    throw new Error('End time must be later than start time.');
  }

  const location = input.location.trim();
  if (location.length > EXAM_LIMITS.locationMax) {
    throw new Error(`Location must be ${EXAM_LIMITS.locationMax} characters or fewer.`);
  }

  const description = input.description.trim();
  if (description.length > EXAM_LIMITS.descriptionMax) {
    throw new Error(`Description must be ${EXAM_LIMITS.descriptionMax} characters or fewer.`);
  }

  return {
    title,
    subject_id: input.subject_id || null,
    exam_type: input.exam_type,
    exam_date: examDate,
    start_time: startTime,
    end_time: endTime,
    location: location || null,
    description: description || null,
    status: input.status,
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

export async function fetchExams(): Promise<ExamRow[]> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('exams')
    .select(EXAM_COLUMNS)
    .eq('user_id', userId)
    .order('exam_date', { ascending: true })
    .order('start_time', { ascending: true, nullsFirst: false });

  if (error) {
    throw new Error(formatDatabaseError(error, 'Unable to load exams right now.'));
  }

  return data ?? [];
}

export async function createExam(input: ExamInput): Promise<ExamRow> {
  const { supabase, userId } = await getAuthenticatedContext();
  const normalized = validateAndNormalizeInput(input);

  await verifySubjectOwnership(supabase, userId, normalized.subject_id);

  const { data, error } = await supabase
    .from('exams')
    .insert({
      user_id: userId,
      subject_id: normalized.subject_id,
      title: normalized.title,
      exam_type: normalized.exam_type,
      exam_date: normalized.exam_date,
      start_time: normalized.start_time,
      end_time: normalized.end_time,
      location: normalized.location,
      description: normalized.description,
      status: normalized.status,
    })
    .select(EXAM_COLUMNS)
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not create the exam.'));
  }

  return data;
}

export async function updateExam(examId: string, input: ExamInput): Promise<ExamRow> {
  const { supabase, userId } = await getAuthenticatedContext();
  const normalized = validateAndNormalizeInput(input);

  await verifySubjectOwnership(supabase, userId, normalized.subject_id);

  const { data, error } = await supabase
    .from('exams')
    .update({
      subject_id: normalized.subject_id,
      title: normalized.title,
      exam_type: normalized.exam_type,
      exam_date: normalized.exam_date,
      start_time: normalized.start_time,
      end_time: normalized.end_time,
      location: normalized.location,
      description: normalized.description,
      status: normalized.status,
    })
    .eq('id', examId)
    .eq('user_id', userId)
    .select(EXAM_COLUMNS)
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not update the exam.'));
  }

  return data;
}

export async function updateExamStatus(
  examId: string,
  status: ExamStatus,
): Promise<ExamRow> {
  if (!ALLOWED_STATUSES.has(status)) {
    throw new Error('Invalid exam status selected.');
  }

  const { supabase, userId } = await getAuthenticatedContext();

  const { data, error } = await supabase
    .from('exams')
    .update({ status })
    .eq('id', examId)
    .eq('user_id', userId)
    .select(EXAM_COLUMNS)
    .single();

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not update the exam status.'));
  }

  return data;
}

export async function deleteExam(examId: string): Promise<void> {
  const { supabase, userId } = await getAuthenticatedContext();

  const { error } = await supabase
    .from('exams')
    .delete()
    .eq('id', examId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(formatDatabaseError(error, 'Could not delete the exam.'));
  }
}

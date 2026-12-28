export type ThemePreference = 'light' | 'dark' | 'system';

export type YearOfStudy =
  | '1st Year'
  | '2nd Year'
  | '3rd Year'
  | '4th Year'
  | '5th Year'
  | 'Graduate / Masters'
  | 'PhD / Research'
  | 'Other';

export const YEAR_OF_STUDY_OPTIONS: YearOfStudy[] = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  '5th Year',
  'Graduate / Masters',
  'PhD / Research',
  'Other',
];

export type AcademicGroupType = 'semester' | 'year' | 'term' | 'category' | 'custom';

export type AssignmentPriority = 'low' | 'medium' | 'high' | 'urgent';

export type AssignmentStatus = 'pending' | 'in_progress' | 'completed';

export type ExamType = 'midterm' | 'final' | 'quiz' | 'practical' | 'oral' | 'other';

export type ExamStatus = 'scheduled' | 'completed' | 'cancelled';

export type SyllabusTopicDifficulty = 'easy' | 'medium' | 'hard';

export type SyllabusTopicStatus = 'not_started' | 'in_progress' | 'revised' | 'mastered';

export type StudySessionType = 'study' | 'revision' | 'practice' | 'exam_prep';

export type StudyGoalType =
  | 'study_hours'
  | 'study_sessions'
  | 'topic_completion'
  | 'revision'
  | 'custom';

export type StudyGoalStatus = 'active' | 'completed' | 'paused' | 'cancelled';

export type NotificationType =
  | 'assignment_deadline'
  | 'exam_reminder'
  | 'study_goal_deadline'
  | 'study_session_reminder'
  | 'announcement'
  | 'system';

export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export type NotificationStatus = 'unread' | 'read' | 'archived' | 'deleted';

export type NotificationEntityType = 'assignment' | 'exam' | 'study_goal' | 'study_session';

export type ReminderChannel = 'in_app' | 'email';

export type ReminderDeliveryStatus =
  | 'pending'
  | 'processing'
  | 'delivered'
  | 'failed'
  | 'cancelled';

export type ProfileRow = {
  id: string;
  full_name: string;
  email: string;
  college_name: string | null;
  course_or_department: string | null;
  year_of_study: YearOfStudy | null;
  created_at: string;
  updated_at: string;
};

export type ProfileInsert = {
  id: string;
  full_name: string;
  email: string;
  college_name?: string | null;
  course_or_department?: string | null;
  year_of_study?: YearOfStudy | null;
  created_at?: string;
  updated_at?: string;
};

export type ProfileUpdate = {
  id?: string;
  full_name?: string;
  email?: string;
  college_name?: string | null;
  course_or_department?: string | null;
  year_of_study?: YearOfStudy | null;
  created_at?: string;
  updated_at?: string;
};

export type UserPreferencesRow = {
  user_id: string;
  theme: ThemePreference;
  email_notifications: boolean;
  created_at: string;
  updated_at: string;
};

export type UserPreferencesInsert = {
  user_id: string;
  theme?: ThemePreference;
  email_notifications?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type UserPreferencesUpdate = {
  user_id?: string;
  theme?: ThemePreference;
  email_notifications?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type AcademicGroupRow = {
  id: string;
  user_id: string;
  name: string;
  group_type: AcademicGroupType;
  academic_year: string | null;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type AcademicGroupInsert = {
  id?: string;
  user_id: string;
  name: string;
  group_type?: AcademicGroupType;
  academic_year?: string | null;
  description?: string | null;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
};

export type AcademicGroupUpdate = {
  name?: string;
  group_type?: AcademicGroupType;
  academic_year?: string | null;
  description?: string | null;
  sort_order?: number;
  updated_at?: string;
};

export type SubjectRow = {
  id: string;
  user_id: string;
  group_id: string | null;
  name: string;
  subject_code: string | null;
  description: string | null;
  instructor_name: string | null;
  color: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type SubjectInsert = {
  id?: string;
  user_id: string;
  group_id?: string | null;
  name: string;
  subject_code?: string | null;
  description?: string | null;
  instructor_name?: string | null;
  color?: string | null;
  is_archived?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type SubjectUpdate = {
  group_id?: string | null;
  name?: string;
  subject_code?: string | null;
  description?: string | null;
  instructor_name?: string | null;
  color?: string | null;
  is_archived?: boolean;
  updated_at?: string;
};

export type AssignmentRow = {
  id: string;
  user_id: string;
  subject_id: string | null;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  submission_type: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

export type AssignmentInsert = {
  id?: string;
  user_id: string;
  subject_id?: string | null;
  title: string;
  description?: string | null;
  due_date?: string | null;
  priority?: AssignmentPriority;
  status?: AssignmentStatus;
  submission_type?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type AssignmentUpdate = {
  subject_id?: string | null;
  title?: string;
  description?: string | null;
  due_date?: string | null;
  priority?: AssignmentPriority;
  status?: AssignmentStatus;
  submission_type?: string | null;
  updated_at?: string;
};

export type ExamRow = {
  id: string;
  user_id: string;
  subject_id: string | null;
  title: string;
  exam_type: ExamType;
  exam_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  description: string | null;
  status: ExamStatus;
  created_at: string;
  updated_at: string;
};

export type ExamInsert = {
  id?: string;
  user_id: string;
  subject_id?: string | null;
  title: string;
  exam_type?: ExamType;
  exam_date: string;
  start_time?: string | null;
  end_time?: string | null;
  location?: string | null;
  description?: string | null;
  status?: ExamStatus;
  created_at?: string;
  updated_at?: string;
};

export type ExamUpdate = {
  subject_id?: string | null;
  title?: string;
  exam_type?: ExamType;
  exam_date?: string;
  start_time?: string | null;
  end_time?: string | null;
  location?: string | null;
  description?: string | null;
  status?: ExamStatus;
  updated_at?: string;
};

export type SyllabusTopicRow = {
  id: string;
  user_id: string;
  subject_id: string;
  parent_topic_id: string | null;
  title: string;
  description: string | null;
  difficulty: SyllabusTopicDifficulty;
  status: SyllabusTopicStatus;
  estimated_minutes: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type SyllabusTopicInsert = {
  id?: string;
  user_id: string;
  subject_id: string;
  parent_topic_id?: string | null;
  title: string;
  description?: string | null;
  difficulty?: SyllabusTopicDifficulty;
  status?: SyllabusTopicStatus;
  estimated_minutes?: number | null;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
};

export type SyllabusTopicUpdate = {
  subject_id?: string;
  parent_topic_id?: string | null;
  title?: string;
  description?: string | null;
  difficulty?: SyllabusTopicDifficulty;
  status?: SyllabusTopicStatus;
  estimated_minutes?: number | null;
  sort_order?: number;
  updated_at?: string;
};

export type ExamSyllabusTopicRow = {
  id: string;
  user_id: string;
  exam_id: string;
  topic_id: string;
  created_at: string;
};

export type ExamSyllabusTopicInsert = {
  id?: string;
  user_id: string;
  exam_id: string;
  topic_id: string;
  created_at?: string;
};

export type ExamSyllabusTopicUpdate = {
  exam_id?: string;
  topic_id?: string;
};

export type StudySessionRow = {
  id: string;
  user_id: string;
  subject_id: string;
  topic_id: string | null;
  title: string;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  notes: string | null;
  session_type: StudySessionType;
  created_at: string;
  updated_at: string;
};

export type StudySessionInsert = {
  id?: string;
  user_id: string;
  subject_id: string;
  topic_id?: string | null;
  title: string;
  started_at?: string;
  ended_at?: string | null;
  duration_minutes?: number;
  notes?: string | null;
  session_type?: StudySessionType;
  created_at?: string;
  updated_at?: string;
};

export type StudySessionUpdate = {
  subject_id?: string;
  topic_id?: string | null;
  title?: string;
  started_at?: string;
  ended_at?: string | null;
  duration_minutes?: number;
  notes?: string | null;
  session_type?: StudySessionType;
  updated_at?: string;
};

export type TopicRevisionHistoryRow = {
  id: string;
  user_id: string;
  subject_id: string;
  topic_id: string;
  revised_at: string;
  revision_notes: string | null;
  revision_number: number;
  created_at: string;
};

export type TopicRevisionHistoryInsert = {
  id?: string;
  user_id: string;
  subject_id: string;
  topic_id: string;
  revised_at?: string;
  revision_notes?: string | null;
  revision_number?: number;
  created_at?: string;
};

export type TopicRevisionHistoryUpdate = {
  revised_at?: string;
  revision_notes?: string | null;
};

export type SubjectStudyProgressRow = {
  subject_id: string;
  user_id: string;
  subject_name: string;
  subject_code: string | null;
  subject_color: string | null;
  is_archived: boolean;
  total_topics: number;
  not_started_topics: number;
  in_progress_topics: number;
  revised_topics: number;
  mastered_topics: number;
  completed_topics: number;
  completion_percent: number;
  completed_sessions: number;
  active_sessions: number;
  total_study_minutes: number;
  last_studied_at: string | null;
  total_revisions: number;
  last_revised_at: string | null;
};

export type ExamPreparationProgressRow = {
  exam_id: string;
  user_id: string;
  subject_id: string | null;
  exam_title: string;
  exam_type: ExamType;
  exam_date: string;
  exam_status: ExamStatus;
  linked_topics: number;
  not_started_topics: number;
  in_progress_topics: number;
  revised_topics: number;
  mastered_topics: number;
  completed_topics: number;
  completion_percent: number;
};

export type OverallStudyProgressRow = {
  user_id: string;
  active_subjects: number;
  total_topics: number;
  not_started_topics: number;
  in_progress_topics: number;
  revised_topics: number;
  mastered_topics: number;
  completed_topics: number;
  completion_percent: number;
  completed_sessions: number;
  active_sessions: number;
  total_study_minutes: number;
  total_revisions: number;
};

export type StudyGoalRow = {
  id: string;
  user_id: string;
  subject_id: string | null;
  exam_id: string | null;
  title: string;
  description: string | null;
  goal_type: StudyGoalType;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string;
  target_date: string | null;
  status: StudyGoalStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

// Note: completed_at is intentionally omitted because sync_study_goal_completion()
// manages it exclusively in PostgreSQL.
export type StudyGoalInsert = {
  id?: string;
  user_id: string;
  subject_id?: string | null;
  exam_id?: string | null;
  title: string;
  description?: string | null;
  goal_type?: StudyGoalType;
  target_value: number;
  current_value?: number;
  unit: string;
  start_date?: string;
  target_date?: string | null;
  status?: StudyGoalStatus;
  created_at?: string;
  updated_at?: string;
};

export type StudyGoalUpdate = {
  subject_id?: string | null;
  exam_id?: string | null;
  title?: string;
  description?: string | null;
  goal_type?: StudyGoalType;
  target_value?: number;
  current_value?: number;
  unit?: string;
  start_date?: string;
  target_date?: string | null;
  status?: StudyGoalStatus;
  updated_at?: string;
};

export type StudyGoalProgressRow = {
  goal_id: string;
  user_id: string;
  subject_id: string | null;
  subject_name: string | null;
  subject_code: string | null;
  subject_color: string | null;
  subject_is_archived: boolean | null;
  exam_id: string | null;
  exam_title: string | null;
  exam_type: ExamType | null;
  exam_date: string | null;
  exam_status: ExamStatus | null;
  title: string;
  description: string | null;
  goal_type: StudyGoalType;
  target_value: number;
  current_value: number;
  unit: string;
  start_date: string;
  target_date: string | null;
  status: StudyGoalStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  remaining_value: number;
  progress_percent: number;
  raw_progress_percent: number;
  is_target_reached: boolean;
  days_remaining: number | null;
  is_overdue: boolean;
};

export type NotificationPreferencesRow = {
  user_id: string;
  assignment_reminders_enabled: boolean;
  exam_reminders_enabled: boolean;
  study_goal_reminders_enabled: boolean;
  study_session_reminders_enabled: boolean;
  announcements_enabled: boolean;
  system_notifications_enabled: boolean;
  in_app_enabled: boolean;
  email_digest_enabled: boolean;
  assignment_lead_minutes: number;
  exam_lead_minutes: number;
  study_goal_lead_minutes: number;
  study_session_lead_minutes: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
  auto_mark_read_on_open: boolean;
  show_read_notifications: boolean;
  created_at: string;
  updated_at: string;
};

export type NotificationPreferencesInsert = {
  user_id: string;
  assignment_reminders_enabled?: boolean;
  exam_reminders_enabled?: boolean;
  study_goal_reminders_enabled?: boolean;
  study_session_reminders_enabled?: boolean;
  announcements_enabled?: boolean;
  system_notifications_enabled?: boolean;
  in_app_enabled?: boolean;
  email_digest_enabled?: boolean;
  assignment_lead_minutes?: number;
  exam_lead_minutes?: number;
  study_goal_lead_minutes?: number;
  study_session_lead_minutes?: number;
  quiet_hours_enabled?: boolean;
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
  timezone?: string;
  auto_mark_read_on_open?: boolean;
  show_read_notifications?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type NotificationPreferencesUpdate = Partial<
  Omit<NotificationPreferencesInsert, 'user_id' | 'created_at'>
>;

export type NotificationRow = {
  id: string;
  user_id: string;
  notification_type: NotificationType;
  priority: NotificationPriority;
  title: string;
  message: string;
  status: NotificationStatus;
  read_at: string | null;
  archived_at: string | null;
  deleted_at: string | null;
  assignment_id: string | null;
  exam_id: string | null;
  study_goal_id: string | null;
  study_session_id: string | null;
  action_url: string | null;
  dedupe_key: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

// Note: read_at, archived_at, and deleted_at are omitted intentionally because
// sync_notification_lifecycle() manages them exclusively in PostgreSQL.
export type NotificationInsert = {
  id?: string;
  user_id: string;
  notification_type: NotificationType;
  priority?: NotificationPriority;
  title: string;
  message: string;
  status?: NotificationStatus;
  assignment_id?: string | null;
  exam_id?: string | null;
  study_goal_id?: string | null;
  study_session_id?: string | null;
  action_url?: string | null;
  dedupe_key?: string | null;
  metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
};

export type NotificationUpdate = {
  notification_type?: NotificationType;
  priority?: NotificationPriority;
  title?: string;
  message?: string;
  status?: NotificationStatus;
  assignment_id?: string | null;
  exam_id?: string | null;
  study_goal_id?: string | null;
  study_session_id?: string | null;
  action_url?: string | null;
  dedupe_key?: string | null;
  metadata?: Record<string, unknown>;
  updated_at?: string;
};

export type ScheduledReminderRow = {
  id: string;
  user_id: string;
  reminder_type: NotificationType;
  priority: NotificationPriority;
  channel: ReminderChannel;
  title: string;
  message: string;
  scheduled_for: string;
  delivery_status: ReminderDeliveryStatus;
  delivered_at: string | null;
  cancelled_at: string | null;
  notification_id: string | null;
  assignment_id: string | null;
  exam_id: string | null;
  study_goal_id: string | null;
  study_session_id: string | null;
  action_url: string | null;
  attempt_count: number;
  max_attempts: number;
  last_attempt_at: string | null;
  next_retry_at: string | null;
  last_error: string | null;
  dedupe_key: string;
  created_at: string;
  updated_at: string;
};

export type ScheduledReminderInsert = {
  id?: string;
  user_id: string;
  reminder_type: NotificationType;
  priority?: NotificationPriority;
  channel?: ReminderChannel;
  title: string;
  message: string;
  scheduled_for: string;
  delivery_status?: ReminderDeliveryStatus;
  notification_id?: string | null;
  assignment_id?: string | null;
  exam_id?: string | null;
  study_goal_id?: string | null;
  study_session_id?: string | null;
  action_url?: string | null;
  attempt_count?: number;
  max_attempts?: number;
  last_attempt_at?: string | null;
  next_retry_at?: string | null;
  last_error?: string | null;
  dedupe_key: string;
  created_at?: string;
  updated_at?: string;
};

export type ScheduledReminderUpdate = Partial<
  Omit<ScheduledReminderInsert, 'id' | 'user_id' | 'created_at'>
>;

export type NotificationsFeedRow = {
  notification_id: string;
  user_id: string;
  notification_type: NotificationType;
  priority: NotificationPriority;
  title: string;
  message: string;
  status: NotificationStatus;
  read_at: string | null;
  archived_at: string | null;
  deleted_at: string | null;
  action_url: string | null;
  dedupe_key: string | null;
  metadata: Record<string, unknown>;
  assignment_id: string | null;
  exam_id: string | null;
  study_goal_id: string | null;
  study_session_id: string | null;
  entity_type: NotificationEntityType | null;
  entity_id: string | null;
  entity_title: string | null;
  entity_subject_id: string | null;
  entity_status: string | null;
  created_at: string;
  updated_at: string;
};

export type NotificationSummaryRow = {
  user_id: string;
  unread_count: number;
  read_count: number;
  archived_count: number;
  deleted_count: number;
  urgent_unread_count: number;
  high_unread_count: number;
  unread_assignment_count: number;
  unread_exam_count: number;
  unread_goal_count: number;
  unread_session_count: number;
  unread_announcement_count: number;
  unread_system_count: number;
  latest_unread_at: string | null;
};

export type ScheduledRemindersOverviewRow = {
  reminder_id: string;
  user_id: string;
  reminder_type: NotificationType;
  priority: NotificationPriority;
  channel: ReminderChannel;
  title: string;
  message: string;
  scheduled_for: string;
  delivery_status: ReminderDeliveryStatus;
  delivered_at: string | null;
  cancelled_at: string | null;
  notification_id: string | null;
  notification_status: NotificationStatus | null;
  action_url: string | null;
  attempt_count: number;
  max_attempts: number;
  attempts_remaining: number;
  last_attempt_at: string | null;
  next_retry_at: string | null;
  last_error: string | null;
  dedupe_key: string;
  assignment_id: string | null;
  exam_id: string | null;
  study_goal_id: string | null;
  study_session_id: string | null;
  entity_type: NotificationEntityType | null;
  entity_id: string | null;
  entity_title: string | null;
  is_due: boolean;
  created_at: string;
  updated_at: string;
};

// =============================================================================
// Shared JSON helper type
// =============================================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// =============================================================================
// Collaboration Hub Types (Migration 0009)
// =============================================================================

export type CollaborationRole = 'owner' | 'leader' | 'member';
export type CollaborationInvitableRole = 'leader' | 'member';
export type CollaborationInvitationStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'rejected'
  | 'revoked'
  | 'expired';
export type CollaborationActivityEventType =
  | 'team_created'
  | 'team_updated'
  | 'member_invited'
  | 'member_joined'
  | 'member_removed'
  | 'member_left'
  | 'member_role_updated'
  | 'invitation_declined'
  | 'invitation_rejected'
  | 'invitation_revoked';

export type CollaborationTeamRow = {
  id: string;
  name: string;
  description: string | null;
  course_code: string | null;
  owner_id: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type CollaborationTeamInsert = {
  id?: string;
  name: string;
  description?: string | null;
  course_code?: string | null;
  owner_id: string;
  is_archived?: boolean;
};

export type CollaborationTeamUpdate = {
  name?: string;
  description?: string | null;
  course_code?: string | null;
  is_archived?: boolean;
  updated_at?: string;
};

export type CollaborationTeamMemberRow = {
  id: string;
  team_id: string;
  user_id: string;
  role: CollaborationRole;
  joined_at: string;
};

export type CollaborationTeamInvitationRow = {
  id: string;
  team_id: string;
  invited_by: string;
  invited_user_id?: string | null;
  invited_email: string;
  role: CollaborationInvitableRole;
  status: CollaborationInvitationStatus;
  message: string | null;
  expires_at: string;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CollaborationTeamActivityRow = {
  id: string;
  team_id: string;
  actor_id: string | null;
  event_type: CollaborationActivityEventType;
  summary: string;
  metadata: Json;
  created_at: string;
};

export type TeamMemberProfile = {
  user_id: string;
  role: CollaborationRole;
  joined_at: string;
  full_name: string;
  email: string;
  course_or_department: string | null;
  year_of_study: string | null;
};

export type TeamSharedStudyProgress = {
  user_id: string;
  full_name: string;
  role: CollaborationRole;
  active_subjects: number;
  total_topics: number;
  completed_topics: number;
  completion_percent: number;
  completed_sessions: number;
  total_study_minutes: number;
  total_revisions: number;
};

export type IncomingTeamInvitation = {
  id: string;
  team_id: string;
  team_name: string;
  team_description: string | null;
  course_code: string | null;
  inviter_name: string;
  invited_email: string;
  role: CollaborationInvitableRole;
  status: CollaborationInvitationStatus;
  message: string | null;
  expires_at: string;
  created_at: string;
};

// =============================================================================
// Programming Hub Types (Migration 0010)
// =============================================================================

export type ProgrammingDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type ProgrammingExecutionMode = 'browser_js' | 'guided';
export type CodingPracticeStatus = 'attempted' | 'solved' | 'needs_review';

export type CodeExampleItem = {
  title: string;
  code: string;
  explanation: string;
};

export type StepExplanationItem = {
  step: number;
  title: string;
  explanation: string;
};

export type ProblemExampleItem = {
  input: string;
  output: string;
  explanation?: string;
};

export type ProblemTestCase = {
  id: string;
  label?: string;
  input: Json[];
  expectedOutput: Json;
};

// Existing user-owned table: public.programming_languages (preserved untouched)
export type ProgrammingLanguageRow = {
  id: string;
  user_id: string;
  name: string;
  proficiency: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type ProgrammingLanguageInsert = {
  id?: string;
  user_id: string;
  name: string;
  proficiency?: string | null;
  description?: string | null;
};

export type ProgrammingLanguageUpdate = {
  name?: string;
  proficiency?: string | null;
  description?: string | null;
  updated_at?: string;
};

// Separate global read-only catalog table: public.programming_catalog_languages
export type ProgrammingCatalogLanguageRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  file_extension: string;
  execution_mode: ProgrammingExecutionMode;
  accent_color: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
};

export type TopicResourceItem = {
  title: string;
  url: string;
  type: 'docs' | 'guide' | 'reference' | 'video';
  description?: string;
};

export type ProgrammingTopicRow = {
  id: string;
  language_id: string | null;
  catalog_language_id?: string | null;
  slug: string | null;
  title: string;
  category: string | null;
  difficulty: ProgrammingDifficulty | null;
  description: string | null;
  content: string | null;
  code_examples: Json;
  step_by_step: Json;
  resources?: Json;
  status?: string | null;
  estimated_minutes: number;
  sort_order: number;
  created_at: string;
};

export type ProgrammingTopicProgressRow = {
  id: string;
  user_id: string;
  topic_id: string;
  is_completed: boolean;
  completed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ProgrammingTopicProgressInsert = {
  user_id: string;
  topic_id: string;
  is_completed: boolean;
  completed_at?: string | null;
  notes?: string | null;
};

export type ProgrammingTopicProgressUpdate = {
  is_completed?: boolean;
  completed_at?: string | null;
  notes?: string | null;
  updated_at?: string;
};

export type ProgrammingProblemRow = {
  id: string;
  language_id: string;
  slug: string;
  title: string;
  category: string;
  difficulty: ProgrammingDifficulty;
  description: string;
  examples: Json;
  constraints: Json;
  sample_test_cases: Json;
  starter_code: string;
  function_name: string | null;
  hint: string | null;
  sort_order: number;
  created_at: string;
};

export type CodeSnippetRow = {
  id: string;
  user_id: string;
  language_id: string | null;
  catalog_language_id?: string | null;
  topic_id: string | null;
  title: string;
  description: string | null;
  code: string;
  tags: string[];
  created_at: string;
  updated_at: string;
};

export type CodeSnippetInsert = {
  user_id: string;
  language_id?: string | null;
  catalog_language_id?: string | null;
  topic_id?: string | null;
  title: string;
  description?: string | null;
  code: string;
  tags?: string[];
};

export type CodeSnippetUpdate = {
  language_id?: string | null;
  catalog_language_id?: string | null;
  topic_id?: string | null;
  title?: string;
  description?: string | null;
  code?: string;
  tags?: string[];
  updated_at?: string;
};

export type CodingPracticeLogRow = {
  id: string;
  user_id: string;
  language_id: string;
  problem_id: string | null;
  problem_title: string;
  difficulty: ProgrammingDifficulty;
  status: CodingPracticeStatus;
  submitted_code: string | null;
  passed_tests: number;
  total_tests: number;
  duration_minutes: number | null;
  notes: string | null;
  practiced_at: string;
  created_at: string;
};

export type CodingPracticeLogInsert = {
  user_id: string;
  language_id: string;
  problem_id?: string | null;
  problem_title: string;
  difficulty: ProgrammingDifficulty;
  status: CodingPracticeStatus;
  submitted_code?: string | null;
  passed_tests?: number;
  total_tests?: number;
  duration_minutes?: number | null;
  notes?: string | null;
  practiced_at?: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      user_preferences: {
        Row: UserPreferencesRow;
        Insert: UserPreferencesInsert;
        Update: UserPreferencesUpdate;
        Relationships: [];
      };
      academic_groups: {
        Row: AcademicGroupRow;
        Insert: AcademicGroupInsert;
        Update: AcademicGroupUpdate;
        Relationships: [];
      };
      subjects: {
        Row: SubjectRow;
        Insert: SubjectInsert;
        Update: SubjectUpdate;
        Relationships: [
          {
            foreignKeyName: 'subjects_group_user_fkey';
            columns: ['group_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'academic_groups';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      assignments: {
        Row: AssignmentRow;
        Insert: AssignmentInsert;
        Update: AssignmentUpdate;
        Relationships: [
          {
            foreignKeyName: 'assignments_subject_user_fkey';
            columns: ['subject_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subjects';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      exams: {
        Row: ExamRow;
        Insert: ExamInsert;
        Update: ExamUpdate;
        Relationships: [
          {
            foreignKeyName: 'exams_subject_user_fkey';
            columns: ['subject_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subjects';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      syllabus_topics: {
        Row: SyllabusTopicRow;
        Insert: SyllabusTopicInsert;
        Update: SyllabusTopicUpdate;
        Relationships: [
          {
            foreignKeyName: 'syllabus_topics_subject_user_fkey';
            columns: ['subject_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subjects';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'syllabus_topics_parent_user_subject_fkey';
            columns: ['parent_topic_id', 'user_id', 'subject_id'];
            isOneToOne: false;
            referencedRelation: 'syllabus_topics';
            referencedColumns: ['id', 'user_id', 'subject_id'];
          },
        ];
      };
      exam_syllabus_topics: {
        Row: ExamSyllabusTopicRow;
        Insert: ExamSyllabusTopicInsert;
        Update: ExamSyllabusTopicUpdate;
        Relationships: [
          {
            foreignKeyName: 'exam_syllabus_topics_exam_user_fkey';
            columns: ['exam_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'exams';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'exam_syllabus_topics_topic_user_fkey';
            columns: ['topic_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'syllabus_topics';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      study_sessions: {
        Row: StudySessionRow;
        Insert: StudySessionInsert;
        Update: StudySessionUpdate;
        Relationships: [
          {
            foreignKeyName: 'study_sessions_subject_user_fkey';
            columns: ['subject_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subjects';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'study_sessions_topic_user_subject_fkey';
            columns: ['topic_id', 'user_id', 'subject_id'];
            isOneToOne: false;
            referencedRelation: 'syllabus_topics';
            referencedColumns: ['id', 'user_id', 'subject_id'];
          },
        ];
      };
      topic_revision_history: {
        Row: TopicRevisionHistoryRow;
        Insert: TopicRevisionHistoryInsert;
        Update: TopicRevisionHistoryUpdate;
        Relationships: [
          {
            foreignKeyName: 'topic_revision_history_subject_user_fkey';
            columns: ['subject_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subjects';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'topic_revision_history_topic_user_subject_fkey';
            columns: ['topic_id', 'user_id', 'subject_id'];
            isOneToOne: false;
            referencedRelation: 'syllabus_topics';
            referencedColumns: ['id', 'user_id', 'subject_id'];
          },
        ];
      };
      study_goals: {
        Row: StudyGoalRow;
        Insert: StudyGoalInsert;
        Update: StudyGoalUpdate;
        Relationships: [
          {
            foreignKeyName: 'study_goals_subject_user_fkey';
            columns: ['subject_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'subjects';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'study_goals_exam_user_fkey';
            columns: ['exam_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'exams';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      notification_preferences: {
        Row: NotificationPreferencesRow;
        Insert: NotificationPreferencesInsert;
        Update: NotificationPreferencesUpdate;
        Relationships: [];
      };
      notifications: {
        Row: NotificationRow;
        Insert: NotificationInsert;
        Update: NotificationUpdate;
        Relationships: [
          {
            foreignKeyName: 'notifications_assignment_id_fkey';
            columns: ['assignment_id'];
            isOneToOne: false;
            referencedRelation: 'assignments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_exam_user_fkey';
            columns: ['exam_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'exams';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'notifications_study_goal_user_fkey';
            columns: ['study_goal_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'study_goals';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'notifications_study_session_id_fkey';
            columns: ['study_session_id'];
            isOneToOne: false;
            referencedRelation: 'study_sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      scheduled_reminders: {
        Row: ScheduledReminderRow;
        Insert: ScheduledReminderInsert;
        Update: ScheduledReminderUpdate;
        Relationships: [
          {
            foreignKeyName: 'scheduled_reminders_notification_user_fkey';
            columns: ['notification_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'notifications';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'scheduled_reminders_assignment_id_fkey';
            columns: ['assignment_id'];
            isOneToOne: false;
            referencedRelation: 'assignments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'scheduled_reminders_exam_user_fkey';
            columns: ['exam_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'exams';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'scheduled_reminders_study_goal_user_fkey';
            columns: ['study_goal_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'study_goals';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'scheduled_reminders_study_session_id_fkey';
            columns: ['study_session_id'];
            isOneToOne: false;
            referencedRelation: 'study_sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      collaboration_teams: {
        Row: CollaborationTeamRow;
        Insert: CollaborationTeamInsert;
        Update: CollaborationTeamUpdate;
        Relationships: [];
      };
      collaboration_team_members: {
        Row: CollaborationTeamMemberRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      collaboration_team_invitations: {
        Row: CollaborationTeamInvitationRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      collaboration_team_activity: {
        Row: CollaborationTeamActivityRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      programming_languages: {
        Row: ProgrammingLanguageRow;
        Insert: ProgrammingLanguageInsert;
        Update: ProgrammingLanguageUpdate;
        Relationships: [];
      };
      programming_catalog_languages: {
        Row: ProgrammingCatalogLanguageRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      programming_topics: {
        Row: ProgrammingTopicRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      programming_topic_progress: {
        Row: ProgrammingTopicProgressRow;
        Insert: ProgrammingTopicProgressInsert;
        Update: ProgrammingTopicProgressUpdate;
        Relationships: [];
      };
      programming_problems: {
        Row: ProgrammingProblemRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      code_snippets: {
        Row: CodeSnippetRow;
        Insert: CodeSnippetInsert;
        Update: CodeSnippetUpdate;
        Relationships: [];
      };
      coding_practice_logs: {
        Row: CodingPracticeLogRow;
        Insert: CodingPracticeLogInsert;
        Update: Partial<CodingPracticeLogInsert>;
        Relationships: [];
      };
    };
    Views: {
      subject_study_progress: {
        Row: SubjectStudyProgressRow;
        Relationships: [];
      };
      exam_preparation_progress: {
        Row: ExamPreparationProgressRow;
        Relationships: [];
      };
      overall_study_progress: {
        Row: OverallStudyProgressRow;
        Relationships: [];
      };
      study_goals_progress: {
        Row: StudyGoalProgressRow;
        Relationships: [];
      };
      notifications_feed: {
        Row: NotificationsFeedRow;
        Relationships: [];
      };
      notification_summary: {
        Row: NotificationSummaryRow;
        Relationships: [];
      };
      scheduled_reminders_overview: {
        Row: ScheduledRemindersOverviewRow;
        Relationships: [];
      };
    };
    Functions: {
      create_team_invitation: {
        Args: {
          p_team_id: string;
          p_invited_email: string;
          p_message?: string | null;
          p_role?: CollaborationInvitableRole;
        };
        Returns: {
          id: string;
          team_id: string;
          invited_by: string;
          invited_user_id: string | null;
          invited_email: string;
          role: string;
          status: string;
          message: string | null;
          expires_at: string;
          created_at: string;
        }[];
      };
      get_my_pending_invitations: {
        Args: Record<string, never>;
        Returns: IncomingTeamInvitation[];
      };
      respond_team_invitation: {
        Args: {
          p_invitation_id: string;
          p_decision: 'accept' | 'reject' | 'decline';
        };
        Returns: {
          id: string;
          team_id: string;
          status: string;
          responded_at: string;
        }[];
      };
      revoke_team_invitation: {
        Args: { p_invitation_id: string };
        Returns: undefined;
      };
      remove_team_member: {
        Args: { p_team_id: string; p_member_user_id: string };
        Returns: undefined;
      };
      update_team_member_role: {
        Args: {
          p_team_id: string;
          p_member_user_id: string;
          p_new_role: CollaborationInvitableRole;
        };
        Returns: undefined;
      };
      leave_collaboration_team: {
        Args: { p_team_id: string };
        Returns: undefined;
      };
      get_team_member_profiles: {
        Args: { p_team_id: string };
        Returns: TeamMemberProfile[];
      };
      get_team_shared_study_progress: {
        Args: { p_team_id: string };
        Returns: TeamSharedStudyProgress[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

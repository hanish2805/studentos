-- =============================================================================
-- StudentOS — Phase 4D.1: Notifications & Reminders Database Foundation
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Prerequisites:
--   1. supabase/migrations/0001_studentos_phase1.sql (creates public.handle_updated_at()
--      and public.user_preferences)
--   2. supabase/migrations/0002_academic_management.sql (creates public.assignments)
--   3. supabase/migrations/0003_exam_preparation.sql (creates public.exams with
--      UNIQUE (id, user_id))
--   4. supabase/migrations/0004_fix_syllabus_topics_rls.sql (recommended RLS fix)
--   5. supabase/migrations/0005_study_progress.sql (creates public.study_sessions)
--   6. supabase/migrations/0006_study_goals.sql (creates public.study_goals with
--      UNIQUE (id, user_id))
--
-- Objects created:
--   Tables:
--     1. public.notification_preferences  (per-user category, timing & UI prefs)
--     2. public.notifications             (in-app notification records & lifecycle)
--     3. public.scheduled_reminders       (scheduled delivery queue & retry state)
--
--   Views (SECURITY INVOKER — respect caller RLS):
--     1. public.notifications_feed            (non-deleted feed + entity context)
--     2. public.notification_summary          (unread/lifecycle/category counts)
--     3. public.scheduled_reminders_overview  (queue status + due/retry helpers)
--
-- Safety & design notes:
--   - Wrapped in a single transaction (BEGIN ... COMMIT) for atomic execution.
--   - Idempotent: safe to review and rerun without duplicate objects, policies,
--     triggers, indexes, or constraints.
--   - Does NOT modify or drop migrations 0001–0006 or any existing tables,
--     columns, data, triggers, views, or RLS policies (including
--     public.user_preferences, public.assignments, public.exams,
--     public.study_sessions, and public.study_goals).
--   - Zero SECURITY DEFINER functions or views. All trigger functions run as
--     SECURITY INVOKER with SET search_path = public.
--   - Explicitly qualifies all target-table columns inside RLS policies to
--     prevent ambiguous or self-referencing subquery bugs.
--   - Uses PostgreSQL 15+ column-scoped ON DELETE SET NULL (<col>) on composite
--     foreign keys so deleting an exam, goal, or notification preserves history
--     and user_id intact.
--   - Because public.assignments and public.study_sessions do not define
--     UNIQUE (id, user_id) in migrations 0002/0005 (which must not be modified),
--     their single-column FKs use ON DELETE SET NULL while owner isolation is
--     strictly enforced by BOTH RLS WITH CHECK policies and the
--     validate_notification_entity_links() BEFORE INSERT/UPDATE trigger.
--   - NOTE: Do NOT execute automatically from the app. Review and run once in
--     the Supabase Dashboard -> SQL Editor.
-- =============================================================================

begin;

-- Verify required prerequisite objects exist before proceeding.
do $$
begin
  if to_regprocedure('public.handle_updated_at()') is null then
    raise exception 'Missing prerequisite function public.handle_updated_at(). Apply 0001_studentos_phase1.sql first.';
  end if;

  if to_regclass('public.assignments') is null then
    raise exception 'Missing prerequisite table public.assignments. Apply 0002_academic_management.sql first.';
  end if;

  if to_regclass('public.exams') is null then
    raise exception 'Missing prerequisite table public.exams. Apply 0003_exam_preparation.sql first.';
  end if;

  if to_regclass('public.study_sessions') is null then
    raise exception 'Missing prerequisite table public.study_sessions. Apply 0005_study_progress.sql first.';
  end if;

  if to_regclass('public.study_goals') is null then
    raise exception 'Missing prerequisite table public.study_goals. Apply 0006_study_goals.sql first.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Shared validation trigger helper (SECURITY INVOKER)
--    Verifies that every non-null entity reference belongs to new.user_id.
--    Used by both public.notifications and public.scheduled_reminders.
-- -----------------------------------------------------------------------------
create or replace function public.validate_notification_entity_links()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'Cannot reassign ownership of a notification or reminder record.'
      using errcode = '23514';
  end if;

  if new.assignment_id is not null then
    perform 1
       from public.assignments a
      where a.id = new.assignment_id
        and a.user_id = new.user_id;
    if not found then
      raise exception 'Referenced assignment was not found for this user.'
        using errcode = '23503';
    end if;
  end if;

  if new.exam_id is not null then
    perform 1
       from public.exams e
      where e.id = new.exam_id
        and e.user_id = new.user_id;
    if not found then
      raise exception 'Referenced exam was not found for this user.'
        using errcode = '23503';
    end if;
  end if;

  if new.study_goal_id is not null then
    perform 1
       from public.study_goals g
      where g.id = new.study_goal_id
        and g.user_id = new.user_id;
    if not found then
      raise exception 'Referenced study goal was not found for this user.'
        using errcode = '23503';
    end if;
  end if;

  if new.study_session_id is not null then
    perform 1
       from public.study_sessions ss
      where ss.id = new.study_session_id
        and ss.user_id = new.user_id;
    if not found then
      raise exception 'Referenced study session was not found for this user.'
        using errcode = '23503';
    end if;
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. public.notification_preferences (1:1 with auth.users)
--    Separate from public.user_preferences so migration 0001 remains untouched.
--    Stores per-category toggles, lead-time reminder defaults, quiet hours,
--    channel preference, and read/unread display preferences.
-- -----------------------------------------------------------------------------
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,

  -- Category enable/disable toggles
  assignment_reminders_enabled boolean not null default true,
  exam_reminders_enabled boolean not null default true,
  study_goal_reminders_enabled boolean not null default true,
  study_session_reminders_enabled boolean not null default true,
  announcements_enabled boolean not null default true,
  system_notifications_enabled boolean not null default true,

  -- Channel preferences (complements existing user_preferences.email_notifications)
  in_app_enabled boolean not null default true,
  email_digest_enabled boolean not null default false,

  -- Preferred reminder lead times (minutes before event/deadline)
  assignment_lead_minutes integer not null default 1440
    check (assignment_lead_minutes between 5 and 43200),
  exam_lead_minutes integer not null default 2880
    check (exam_lead_minutes between 5 and 86400),
  study_goal_lead_minutes integer not null default 1440
    check (study_goal_lead_minutes between 5 and 43200),
  study_session_lead_minutes integer not null default 30
    check (study_session_lead_minutes between 5 and 1440),

  -- Quiet hours (optional local-time mute window)
  quiet_hours_enabled boolean not null default false,
  quiet_hours_start time,
  quiet_hours_end time,
  timezone text not null default 'UTC'
    check (char_length(trim(timezone)) between 1 and 64),

  -- Read / unread UI preferences
  auto_mark_read_on_open boolean not null default true,
  show_read_notifications boolean not null default true,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  constraint notification_preferences_quiet_hours_check check (
    (quiet_hours_enabled = false)
    or (
      quiet_hours_start is not null
      and quiet_hours_end is not null
      and quiet_hours_start <> quiet_hours_end
    )
  )
);

create index if not exists notification_preferences_updated_at_idx
  on public.notification_preferences (updated_at desc);

-- Prevent changing user_id on existing preferences row
create or replace function public.guard_notification_preferences_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'Cannot change the owner of notification preferences.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists check_notification_preferences_owner on public.notification_preferences;
create trigger check_notification_preferences_owner
  before update of user_id on public.notification_preferences
  for each row
  execute procedure public.guard_notification_preferences_owner();

drop trigger if exists set_notification_preferences_updated_at on public.notification_preferences;
create trigger set_notification_preferences_updated_at
  before update on public.notification_preferences
  for each row
  execute procedure public.handle_updated_at();

alter table public.notification_preferences enable row level security;

revoke all on table public.notification_preferences from public, anon;
grant select, insert, update, delete on table public.notification_preferences to authenticated;

drop policy if exists "Users can read their own notification preferences" on public.notification_preferences;
create policy "Users can read their own notification preferences"
  on public.notification_preferences
  for select
  to authenticated
  using (auth.uid() = notification_preferences.user_id);

drop policy if exists "Users can insert their own notification preferences" on public.notification_preferences;
create policy "Users can insert their own notification preferences"
  on public.notification_preferences
  for insert
  to authenticated
  with check (auth.uid() = notification_preferences.user_id);

drop policy if exists "Users can update their own notification preferences" on public.notification_preferences;
create policy "Users can update their own notification preferences"
  on public.notification_preferences
  for update
  to authenticated
  using (auth.uid() = notification_preferences.user_id)
  with check (auth.uid() = notification_preferences.user_id);

drop policy if exists "Users can delete their own notification preferences" on public.notification_preferences;
create policy "Users can delete their own notification preferences"
  on public.notification_preferences
  for delete
  to authenticated
  using (auth.uid() = notification_preferences.user_id);

-- -----------------------------------------------------------------------------
-- 3. public.notifications
--    Stores per-user in-app notifications covering all 6 categories and the
--    full lifecycle: unread -> read -> archived -> deleted.
--    - Supports soft-delete (status = 'deleted', deleted_at managed by trigger)
--      as well as explicit hard DELETE via owner-scoped RLS.
--    - Typed nullable entity links (at most one non-null) preserve referential
--      integrity and avoid dangling UUIDs on delete.
--    - Partial unique index on (user_id, dedupe_key) prevents duplicate records
--      including preventing deleted notifications from being re-inserted.
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  notification_type text not null check (
    notification_type in (
      'assignment_deadline',
      'exam_reminder',
      'study_goal_deadline',
      'study_session_reminder',
      'announcement',
      'system'
    )
  ),
  priority text not null default 'normal' check (
    priority in ('low', 'normal', 'high', 'urgent')
  ),
  title text not null check (char_length(trim(title)) between 1 and 200),
  message text not null check (char_length(trim(message)) between 1 and 2000),
  status text not null default 'unread' check (
    status in ('unread', 'read', 'archived', 'deleted')
  ),
  read_at timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz,

  -- Optional typed entity references (at most one non-null per row)
  assignment_id uuid references public.assignments (id) on delete set null,
  exam_id uuid,
  study_goal_id uuid,
  study_session_id uuid references public.study_sessions (id) on delete set null,

  -- Optional safe in-app relative action URL (blocks protocol-relative/javascript URIs)
  action_url text check (
    action_url is null
    or (
      char_length(action_url) <= 500
      and action_url ~ '^/([^/\\].*)?$'
    )
  ),

  -- Optional idempotency key for duplicate prevention
  dedupe_key text check (
    dedupe_key is null or char_length(trim(dedupe_key)) between 1 and 180
  ),

  -- Lightweight structured payload (object only, capped at 4 KB serialized)
  metadata jsonb not null default '{}'::jsonb check (
    jsonb_typeof(metadata) = 'object'
    and octet_length(metadata::text) <= 4096
  ),

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  constraint notifications_id_user_id_key unique (id, user_id),
  constraint notifications_exam_user_fkey
    foreign key (exam_id, user_id)
    references public.exams (id, user_id)
    on delete set null (exam_id),
  constraint notifications_study_goal_user_fkey
    foreign key (study_goal_id, user_id)
    references public.study_goals (id, user_id)
    on delete set null (study_goal_id),
  constraint notifications_single_entity_check check (
    num_nonnulls(assignment_id, exam_id, study_goal_id, study_session_id) <= 1
  ),
  constraint notifications_read_status_check check (
    (status = 'unread' and read_at is null)
    or (status = 'read' and read_at is not null)
    or status in ('archived', 'deleted')
  ),
  constraint notifications_archived_status_check check (
    (status = 'archived' and archived_at is not null)
    or (status <> 'archived' and archived_at is null)
  ),
  constraint notifications_deleted_status_check check (
    (status = 'deleted' and deleted_at is not null)
    or (status <> 'deleted' and deleted_at is null)
  )
);

-- Duplicate prevention per user when dedupe_key is provided
create unique index if not exists notifications_user_dedupe_key_idx
  on public.notifications (user_id, dedupe_key)
  where dedupe_key is not null;

-- Performance indexes for inbox queries, unread badge counts, and FK lookups
create index if not exists notifications_user_status_created_idx
  on public.notifications (user_id, status, created_at desc);
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, priority, created_at desc)
  where status = 'unread';
create index if not exists notifications_user_type_created_idx
  on public.notifications (user_id, notification_type, created_at desc);
create index if not exists notifications_assignment_id_idx
  on public.notifications (assignment_id)
  where assignment_id is not null;
create index if not exists notifications_exam_id_idx
  on public.notifications (exam_id)
  where exam_id is not null;
create index if not exists notifications_study_goal_id_idx
  on public.notifications (study_goal_id)
  where study_goal_id is not null;
create index if not exists notifications_study_session_id_idx
  on public.notifications (study_session_id)
  where study_session_id is not null;

-- Automatically synchronize read_at, archived_at, and deleted_at with status
create or replace function public.sync_notification_lifecycle()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  now_utc timestamptz := timezone('utc', now());
begin
  if new.status = 'unread' then
    new.read_at := null;
    new.archived_at := null;
    new.deleted_at := null;
  elsif new.status = 'read' then
    if tg_op = 'INSERT' or old.read_at is null then
      new.read_at := coalesce(new.read_at, now_utc);
    else
      new.read_at := old.read_at;
    end if;
    new.archived_at := null;
    new.deleted_at := null;
  elsif new.status = 'archived' then
    -- Preserve prior read_at so archiving an unread notification remains distinguishable
    if tg_op = 'UPDATE' then
      new.read_at := old.read_at;
    end if;
    if tg_op = 'INSERT' or old.status is distinct from 'archived' or new.archived_at is null then
      new.archived_at := now_utc;
    end if;
    new.deleted_at := null;
  elsif new.status = 'deleted' then
    if tg_op = 'UPDATE' then
      new.read_at := old.read_at;
    end if;
    new.archived_at := null;
    if tg_op = 'INSERT' or old.status is distinct from 'deleted' or new.deleted_at is null then
      new.deleted_at := now_utc;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists check_notification_entity_links on public.notifications;
create trigger check_notification_entity_links
  before insert or update of user_id, assignment_id, exam_id, study_goal_id, study_session_id
  on public.notifications
  for each row
  execute procedure public.validate_notification_entity_links();

drop trigger if exists set_notification_lifecycle on public.notifications;
create trigger set_notification_lifecycle
  before insert or update of status, read_at, archived_at, deleted_at
  on public.notifications
  for each row
  execute procedure public.sync_notification_lifecycle();

drop trigger if exists set_notifications_updated_at on public.notifications;
create trigger set_notifications_updated_at
  before update on public.notifications
  for each row
  execute procedure public.handle_updated_at();

alter table public.notifications enable row level security;

revoke all on table public.notifications from public, anon;
grant select, insert, update, delete on table public.notifications to authenticated;

-- RLS policies (all columns explicitly qualified as notifications.*)
drop policy if exists "Users can read their own notifications" on public.notifications;
create policy "Users can read their own notifications"
  on public.notifications
  for select
  to authenticated
  using (auth.uid() = notifications.user_id);

drop policy if exists "Users can insert their own notifications" on public.notifications;
create policy "Users can insert their own notifications"
  on public.notifications
  for insert
  to authenticated
  with check (
    auth.uid() = notifications.user_id
    and (
      notifications.assignment_id is null
      or exists (
        select 1
          from public.assignments a
         where a.id = notifications.assignment_id
           and a.user_id = auth.uid()
      )
    )
    and (
      notifications.exam_id is null
      or exists (
        select 1
          from public.exams e
         where e.id = notifications.exam_id
           and e.user_id = auth.uid()
      )
    )
    and (
      notifications.study_goal_id is null
      or exists (
        select 1
          from public.study_goals g
         where g.id = notifications.study_goal_id
           and g.user_id = auth.uid()
      )
    )
    and (
      notifications.study_session_id is null
      or exists (
        select 1
          from public.study_sessions ss
         where ss.id = notifications.study_session_id
           and ss.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can update their own notifications" on public.notifications;
create policy "Users can update their own notifications"
  on public.notifications
  for update
  to authenticated
  using (auth.uid() = notifications.user_id)
  with check (
    auth.uid() = notifications.user_id
    and (
      notifications.assignment_id is null
      or exists (
        select 1
          from public.assignments a
         where a.id = notifications.assignment_id
           and a.user_id = auth.uid()
      )
    )
    and (
      notifications.exam_id is null
      or exists (
        select 1
          from public.exams e
         where e.id = notifications.exam_id
           and e.user_id = auth.uid()
      )
    )
    and (
      notifications.study_goal_id is null
      or exists (
        select 1
          from public.study_goals g
         where g.id = notifications.study_goal_id
           and g.user_id = auth.uid()
      )
    )
    and (
      notifications.study_session_id is null
      or exists (
        select 1
          from public.study_sessions ss
         where ss.id = notifications.study_session_id
           and ss.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can delete their own notifications" on public.notifications;
create policy "Users can delete their own notifications"
  on public.notifications
  for delete
  to authenticated
  using (auth.uid() = notifications.user_id);

-- -----------------------------------------------------------------------------
-- 4. public.scheduled_reminders
--    Queue table for scheduled notifications/reminders with delivery status,
--    retry/backoff tracking, error logging, entity references, and duplicate
--    prevention.
--    - Partial unique index on (user_id, dedupe_key) WHERE delivery_status IN
--      ('pending', 'processing', 'delivered') prevents duplicate active or
--      delivered reminders while permitting deliberate rescheduling after a
--      reminder has been cancelled or permanently failed.
--    - Composite FK (notification_id, user_id) links a delivered reminder to
--      its generated notification without allowing cross-user references.
-- -----------------------------------------------------------------------------
create table if not exists public.scheduled_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reminder_type text not null check (
    reminder_type in (
      'assignment_deadline',
      'exam_reminder',
      'study_goal_deadline',
      'study_session_reminder',
      'announcement',
      'system'
    )
  ),
  priority text not null default 'normal' check (
    priority in ('low', 'normal', 'high', 'urgent')
  ),
  channel text not null default 'in_app' check (
    channel in ('in_app', 'email')
  ),
  title text not null check (char_length(trim(title)) between 1 and 200),
  message text not null check (char_length(trim(message)) between 1 and 2000),

  -- Scheduling & delivery lifecycle
  scheduled_for timestamptz not null,
  delivery_status text not null default 'pending' check (
    delivery_status in ('pending', 'processing', 'delivered', 'failed', 'cancelled')
  ),
  delivered_at timestamptz,
  cancelled_at timestamptz,

  -- Optional link to the notification created when delivered
  notification_id uuid,

  -- Optional typed entity references (at most one non-null per row)
  assignment_id uuid references public.assignments (id) on delete set null,
  exam_id uuid,
  study_goal_id uuid,
  study_session_id uuid references public.study_sessions (id) on delete set null,

  -- Optional safe in-app relative action URL
  action_url text check (
    action_url is null
    or (
      char_length(action_url) <= 500
      and action_url ~ '^/([^/\\].*)?$'
    )
  ),

  -- Retry / error tracking
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  last_attempt_at timestamptz,
  next_retry_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 1000),

  -- Duplicate prevention key (e.g., 'assignment:<id>:due:2026-12-30:lead:1440:in_app')
  dedupe_key text not null check (char_length(trim(dedupe_key)) between 1 and 180),

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),

  constraint scheduled_reminders_id_user_id_key unique (id, user_id),
  constraint scheduled_reminders_notification_user_fkey
    foreign key (notification_id, user_id)
    references public.notifications (id, user_id)
    on delete set null (notification_id),
  constraint scheduled_reminders_exam_user_fkey
    foreign key (exam_id, user_id)
    references public.exams (id, user_id)
    on delete set null (exam_id),
  constraint scheduled_reminders_study_goal_user_fkey
    foreign key (study_goal_id, user_id)
    references public.study_goals (id, user_id)
    on delete set null (study_goal_id),
  constraint scheduled_reminders_single_entity_check check (
    num_nonnulls(assignment_id, exam_id, study_goal_id, study_session_id) <= 1
  ),
  constraint scheduled_reminders_attempts_bound_check check (
    attempt_count <= max_attempts
  ),
  constraint scheduled_reminders_delivered_check check (
    (delivery_status = 'delivered' and delivered_at is not null)
    or (delivery_status <> 'delivered' and delivered_at is null)
  ),
  constraint scheduled_reminders_cancelled_check check (
    (delivery_status = 'cancelled' and cancelled_at is not null)
    or (delivery_status <> 'cancelled' and cancelled_at is null)
  ),
  constraint scheduled_reminders_retry_status_check check (
    next_retry_at is null or delivery_status in ('pending', 'failed')
  )
);

-- Duplicate prevention for active/delivered reminders per user
create unique index if not exists scheduled_reminders_active_dedupe_idx
  on public.scheduled_reminders (user_id, dedupe_key)
  where delivery_status in ('pending', 'processing', 'delivered');

-- Queue polling index for background workers (pending or retryable failed jobs)
create index if not exists scheduled_reminders_due_queue_idx
  on public.scheduled_reminders (delivery_status, coalesce(next_retry_at, scheduled_for) asc)
  where delivery_status in ('pending', 'failed');

-- User-facing listing and FK lookup indexes
create index if not exists scheduled_reminders_user_status_sched_idx
  on public.scheduled_reminders (user_id, delivery_status, scheduled_for asc);
create index if not exists scheduled_reminders_notification_id_idx
  on public.scheduled_reminders (notification_id)
  where notification_id is not null;
create index if not exists scheduled_reminders_assignment_id_idx
  on public.scheduled_reminders (assignment_id)
  where assignment_id is not null;
create index if not exists scheduled_reminders_exam_id_idx
  on public.scheduled_reminders (exam_id)
  where exam_id is not null;
create index if not exists scheduled_reminders_study_goal_id_idx
  on public.scheduled_reminders (study_goal_id)
  where study_goal_id is not null;
create index if not exists scheduled_reminders_study_session_id_idx
  on public.scheduled_reminders (study_session_id)
  where study_session_id is not null;

-- Keep delivered_at, cancelled_at, and next_retry_at consistent with delivery_status
create or replace function public.sync_scheduled_reminder_status()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  now_utc timestamptz := timezone('utc', now());
begin
  if new.delivery_status = 'delivered' then
    if tg_op = 'INSERT' or old.delivery_status is distinct from 'delivered' or new.delivered_at is null then
      new.delivered_at := now_utc;
    end if;
    new.cancelled_at := null;
    new.next_retry_at := null;
  elsif new.delivery_status = 'cancelled' then
    new.delivered_at := null;
    if tg_op = 'INSERT' or old.delivery_status is distinct from 'cancelled' or new.cancelled_at is null then
      new.cancelled_at := now_utc;
    end if;
    new.next_retry_at := null;
  elsif new.delivery_status = 'processing' then
    new.delivered_at := null;
    new.cancelled_at := null;
    new.next_retry_at := null;
  else
    -- 'pending' or 'failed'
    new.delivered_at := null;
    new.cancelled_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists check_scheduled_reminder_entity_links on public.scheduled_reminders;
create trigger check_scheduled_reminder_entity_links
  before insert or update of user_id, assignment_id, exam_id, study_goal_id, study_session_id
  on public.scheduled_reminders
  for each row
  execute procedure public.validate_notification_entity_links();

drop trigger if exists set_scheduled_reminder_status on public.scheduled_reminders;
create trigger set_scheduled_reminder_status
  before insert or update of delivery_status, delivered_at, cancelled_at, next_retry_at
  on public.scheduled_reminders
  for each row
  execute procedure public.sync_scheduled_reminder_status();

drop trigger if exists set_scheduled_reminders_updated_at on public.scheduled_reminders;
create trigger set_scheduled_reminders_updated_at
  before update on public.scheduled_reminders
  for each row
  execute procedure public.handle_updated_at();

alter table public.scheduled_reminders enable row level security;

revoke all on table public.scheduled_reminders from public, anon;
grant select, insert, update, delete on table public.scheduled_reminders to authenticated;

-- RLS policies (all columns explicitly qualified as scheduled_reminders.*)
drop policy if exists "Users can read their own scheduled reminders" on public.scheduled_reminders;
create policy "Users can read their own scheduled reminders"
  on public.scheduled_reminders
  for select
  to authenticated
  using (auth.uid() = scheduled_reminders.user_id);

drop policy if exists "Users can insert their own scheduled reminders" on public.scheduled_reminders;
create policy "Users can insert their own scheduled reminders"
  on public.scheduled_reminders
  for insert
  to authenticated
  with check (
    auth.uid() = scheduled_reminders.user_id
    and (
      scheduled_reminders.notification_id is null
      or exists (
        select 1
          from public.notifications n
         where n.id = scheduled_reminders.notification_id
           and n.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.assignment_id is null
      or exists (
        select 1
          from public.assignments a
         where a.id = scheduled_reminders.assignment_id
           and a.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.exam_id is null
      or exists (
        select 1
          from public.exams e
         where e.id = scheduled_reminders.exam_id
           and e.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.study_goal_id is null
      or exists (
        select 1
          from public.study_goals g
         where g.id = scheduled_reminders.study_goal_id
           and g.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.study_session_id is null
      or exists (
        select 1
          from public.study_sessions ss
         where ss.id = scheduled_reminders.study_session_id
           and ss.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can update their own scheduled reminders" on public.scheduled_reminders;
create policy "Users can update their own scheduled reminders"
  on public.scheduled_reminders
  for update
  to authenticated
  using (auth.uid() = scheduled_reminders.user_id)
  with check (
    auth.uid() = scheduled_reminders.user_id
    and (
      scheduled_reminders.notification_id is null
      or exists (
        select 1
          from public.notifications n
         where n.id = scheduled_reminders.notification_id
           and n.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.assignment_id is null
      or exists (
        select 1
          from public.assignments a
         where a.id = scheduled_reminders.assignment_id
           and a.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.exam_id is null
      or exists (
        select 1
          from public.exams e
         where e.id = scheduled_reminders.exam_id
           and e.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.study_goal_id is null
      or exists (
        select 1
          from public.study_goals g
         where g.id = scheduled_reminders.study_goal_id
           and g.user_id = auth.uid()
      )
    )
    and (
      scheduled_reminders.study_session_id is null
      or exists (
        select 1
          from public.study_sessions ss
         where ss.id = scheduled_reminders.study_session_id
           and ss.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can delete their own scheduled reminders" on public.scheduled_reminders;
create policy "Users can delete their own scheduled reminders"
  on public.scheduled_reminders
  for delete
  to authenticated
  using (auth.uid() = scheduled_reminders.user_id);

-- -----------------------------------------------------------------------------
-- 5. Read Views (SECURITY INVOKER — respect caller RLS)
-- -----------------------------------------------------------------------------

-- 5A. public.notifications_feed
--     Exposes non-deleted notifications enriched with unified entity context.
create or replace view public.notifications_feed
with (security_invoker = true) as
select
  n.id as notification_id,
  n.user_id,
  n.notification_type,
  n.priority,
  n.title,
  n.message,
  n.status,
  n.read_at,
  n.archived_at,
  n.deleted_at,
  n.action_url,
  n.dedupe_key,
  n.metadata,
  n.assignment_id,
  n.exam_id,
  n.study_goal_id,
  n.study_session_id,
  case
    when n.assignment_id is not null then 'assignment'
    when n.exam_id is not null then 'exam'
    when n.study_goal_id is not null then 'study_goal'
    when n.study_session_id is not null then 'study_session'
    else null
  end as entity_type,
  coalesce(n.assignment_id, n.exam_id, n.study_goal_id, n.study_session_id) as entity_id,
  coalesce(a.title, e.title, g.title, ss.title) as entity_title,
  coalesce(a.subject_id, e.subject_id, g.subject_id, ss.subject_id) as entity_subject_id,
  coalesce(a.status, e.status, g.status, case when ss.id is null then null when ss.ended_at is null then 'active' else 'completed' end) as entity_status,
  n.created_at,
  n.updated_at
from public.notifications n
left join public.assignments a
  on a.id = n.assignment_id and a.user_id = n.user_id
left join public.exams e
  on e.id = n.exam_id and e.user_id = n.user_id
left join public.study_goals g
  on g.id = n.study_goal_id and g.user_id = n.user_id
left join public.study_sessions ss
  on ss.id = n.study_session_id and ss.user_id = n.user_id
where n.status <> 'deleted';

revoke all on table public.notifications_feed from public, anon;
grant select on table public.notifications_feed to authenticated;

-- 5B. public.notification_summary
--     Per-user lifecycle, priority, and category counts (badge counters).
create or replace view public.notification_summary
with (security_invoker = true) as
select
  n.user_id,
  count(*) filter (where n.status = 'unread')::integer as unread_count,
  count(*) filter (where n.status = 'read')::integer as read_count,
  count(*) filter (where n.status = 'archived')::integer as archived_count,
  count(*) filter (where n.status = 'deleted')::integer as deleted_count,
  count(*) filter (where n.status = 'unread' and n.priority = 'urgent')::integer as urgent_unread_count,
  count(*) filter (where n.status = 'unread' and n.priority = 'high')::integer as high_unread_count,
  count(*) filter (where n.status = 'unread' and n.notification_type = 'assignment_deadline')::integer as unread_assignment_count,
  count(*) filter (where n.status = 'unread' and n.notification_type = 'exam_reminder')::integer as unread_exam_count,
  count(*) filter (where n.status = 'unread' and n.notification_type = 'study_goal_deadline')::integer as unread_goal_count,
  count(*) filter (where n.status = 'unread' and n.notification_type = 'study_session_reminder')::integer as unread_session_count,
  count(*) filter (where n.status = 'unread' and n.notification_type = 'announcement')::integer as unread_announcement_count,
  count(*) filter (where n.status = 'unread' and n.notification_type = 'system')::integer as unread_system_count,
  max(n.created_at) filter (where n.status = 'unread') as latest_unread_at
from public.notifications n
group by n.user_id;

revoke all on table public.notification_summary from public, anon;
grant select on table public.notification_summary to authenticated;

-- 5C. public.scheduled_reminders_overview
--     Enriches scheduled reminders with entity context, due readiness, and
--     remaining retry attempts.
create or replace view public.scheduled_reminders_overview
with (security_invoker = true) as
select
  r.id as reminder_id,
  r.user_id,
  r.reminder_type,
  r.priority,
  r.channel,
  r.title,
  r.message,
  r.scheduled_for,
  r.delivery_status,
  r.delivered_at,
  r.cancelled_at,
  r.notification_id,
  n.status as notification_status,
  r.action_url,
  r.attempt_count,
  r.max_attempts,
  greatest(0, r.max_attempts - r.attempt_count)::integer as attempts_remaining,
  r.last_attempt_at,
  r.next_retry_at,
  r.last_error,
  r.dedupe_key,
  r.assignment_id,
  r.exam_id,
  r.study_goal_id,
  r.study_session_id,
  case
    when r.assignment_id is not null then 'assignment'
    when r.exam_id is not null then 'exam'
    when r.study_goal_id is not null then 'study_goal'
    when r.study_session_id is not null then 'study_session'
    else null
  end as entity_type,
  coalesce(r.assignment_id, r.exam_id, r.study_goal_id, r.study_session_id) as entity_id,
  coalesce(a.title, e.title, g.title, ss.title) as entity_title,
  (
    r.delivery_status in ('pending', 'failed')
    and r.attempt_count < r.max_attempts
    and coalesce(r.next_retry_at, r.scheduled_for) <= timezone('utc', now())
  ) as is_due,
  r.created_at,
  r.updated_at
from public.scheduled_reminders r
left join public.notifications n
  on n.id = r.notification_id and n.user_id = r.user_id
left join public.assignments a
  on a.id = r.assignment_id and a.user_id = r.user_id
left join public.exams e
  on e.id = r.exam_id and e.user_id = r.user_id
left join public.study_goals g
  on g.id = r.study_goal_id and g.user_id = r.user_id
left join public.study_sessions ss
  on ss.id = r.study_session_id and ss.user_id = r.user_id;

revoke all on table public.scheduled_reminders_overview from public, anon;
grant select on table public.scheduled_reminders_overview to authenticated;

commit;

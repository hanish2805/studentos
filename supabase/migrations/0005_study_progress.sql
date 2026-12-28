-- =============================================================================
-- StudentOS — Phase 4C.1: Study Progress Database Foundation
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Prerequisites:
--   1. supabase/migrations/0001_studentos_phase1.sql (creates public.handle_updated_at())
--   2. supabase/migrations/0002_academic_management.sql (creates public.subjects
--      with UNIQUE (id, user_id))
--   3. supabase/migrations/0003_exam_preparation.sql (creates public.exams,
--      public.syllabus_topics with UNIQUE (id, user_id, subject_id), and
--      public.exam_syllabus_topics)
--   4. supabase/migrations/0004_fix_syllabus_topics_rls.sql (recommended fix
--      for syllabus_topics parent_topic_id RLS policies)
--
-- Objects created:
--   Tables:
--     1. public.study_sessions          (actual study session recording)
--     2. public.topic_revision_history  (append-ordered syllabus revision log)
--
--   Views (SECURITY INVOKER — respect caller RLS, no stored duplicate %):
--     1. public.subject_study_progress    (per-subject syllabus + session stats)
--     2. public.exam_preparation_progress (per-exam linked topic readiness)
--     3. public.overall_study_progress    (overall active-subject summary)
--
-- Safety & design notes:
--   - Wrapped in a single transaction (BEGIN ... COMMIT).
--   - Idempotent and safe to review and rerun without duplicate policies,
--     triggers, indexes, or constraints.
--   - Does NOT modify or drop existing tables, columns, data, or RLS policies.
--   - Zero SECURITY DEFINER functions or views.
--   - Explicitly qualifies all target-table columns inside RLS policies to
--     prevent self-referencing or subquery shadowing bugs.
--   - Uses PostgreSQL 15+ column-scoped ON DELETE SET NULL (topic_id) on
--     public.study_sessions so deleting a topic preserves session history.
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

  if to_regclass('public.subjects') is null then
    raise exception 'Missing prerequisite table public.subjects. Apply 0002_academic_management.sql first.';
  end if;

  if to_regclass('public.syllabus_topics') is null then
    raise exception 'Missing prerequisite table public.syllabus_topics. Apply 0003_exam_preparation.sql first.';
  end if;

  if to_regclass('public.exams') is null or to_regclass('public.exam_syllabus_topics') is null then
    raise exception 'Missing prerequisite exam tables. Apply 0003_exam_preparation.sql first.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. public.study_sessions
--    Records actual study, revision, practice, and exam-prep sessions.
--    - Supports active (in-progress) sessions where ended_at IS NULL.
--    - Duration is automatically derived by trigger from started_at/ended_at
--      when ended_at IS NOT NULL, and forced to 0 while active so incomplete
--      sessions never inflate completed study totals.
--    - subject_id uses ON DELETE RESTRICT to protect study history from
--      accidental deletion (archive subjects instead).
--    - topic_id is optional and uses 3-column composite FK
--      (topic_id, user_id, subject_id) with ON DELETE SET NULL (topic_id) so
--      deleting a topic preserves the session, user_id, and subject_id.
-- -----------------------------------------------------------------------------
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null,
  topic_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 200),
  started_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  duration_minutes integer not null default 0 check (duration_minutes between 0 and 1440),
  notes text check (notes is null or char_length(notes) <= 4000),
  session_type text not null default 'study' check (
    session_type in ('study', 'revision', 'practice', 'exam_prep')
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint study_sessions_subject_user_fkey
    foreign key (subject_id, user_id)
    references public.subjects (id, user_id)
    on delete restrict,
  constraint study_sessions_topic_user_subject_fkey
    foreign key (topic_id, user_id, subject_id)
    references public.syllabus_topics (id, user_id, subject_id)
    on delete set null (topic_id),
  constraint study_sessions_time_range_check check (
    ended_at is null or ended_at >= started_at
  )
);

-- Indexes for owner-scoped timelines, subject stats, active session lookup, and FKs
create index if not exists study_sessions_user_started_idx
  on public.study_sessions (user_id, started_at desc);
create index if not exists study_sessions_user_subject_started_idx
  on public.study_sessions (user_id, subject_id, started_at desc);
create index if not exists study_sessions_user_topic_idx
  on public.study_sessions (user_id, topic_id)
  where topic_id is not null;
create index if not exists study_sessions_user_type_started_idx
  on public.study_sessions (user_id, session_type, started_at desc);
create index if not exists study_sessions_user_active_idx
  on public.study_sessions (user_id, started_at desc)
  where ended_at is null;
create index if not exists study_sessions_topic_id_idx
  on public.study_sessions (topic_id)
  where topic_id is not null;

-- Safely calculate duration_minutes from actual start/end timestamps
create or replace function public.sync_study_session_duration()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  elapsed_seconds numeric;
  computed_minutes integer;
begin
  if new.ended_at is null then
    -- Active sessions have not finished yet; keep completed duration at 0.
    new.duration_minutes := 0;
    return new;
  end if;

  if new.ended_at < new.started_at then
    raise exception 'Study session end time cannot be earlier than start time.'
      using errcode = '23514';
  end if;

  elapsed_seconds := extract(epoch from (new.ended_at - new.started_at));
  computed_minutes := round(elapsed_seconds / 60.0)::integer;

  if computed_minutes > 1440 then
    raise exception 'Study session duration cannot exceed 1440 minutes (24 hours).'
      using errcode = '23514';
  end if;

  new.duration_minutes := greatest(0, computed_minutes);
  return new;
end;
$$;

drop trigger if exists check_study_session_duration on public.study_sessions;
create trigger check_study_session_duration
  before insert or update of started_at, ended_at, duration_minutes on public.study_sessions
  for each row
  execute procedure public.sync_study_session_duration();

-- Reuse shared updated_at trigger helper from 0001_studentos_phase1.sql
drop trigger if exists set_study_sessions_updated_at on public.study_sessions;
create trigger set_study_sessions_updated_at
  before update on public.study_sessions
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security and apply least-privilege grants
alter table public.study_sessions enable row level security;

revoke all on table public.study_sessions from public, anon;
grant select, insert, update, delete on table public.study_sessions to authenticated;

-- RLS policies (strict owner isolation + subject/topic ownership & subject match)
drop policy if exists "Users can read their own study sessions" on public.study_sessions;
create policy "Users can read their own study sessions"
  on public.study_sessions
  for select
  to authenticated
  using (auth.uid() = study_sessions.user_id);

drop policy if exists "Users can insert their own study sessions" on public.study_sessions;
create policy "Users can insert their own study sessions"
  on public.study_sessions
  for insert
  to authenticated
  with check (
    auth.uid() = study_sessions.user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = study_sessions.subject_id
         and s.user_id = auth.uid()
    )
    and (
      study_sessions.topic_id is null
      or exists (
        select 1
          from public.syllabus_topics t
         where t.id = study_sessions.topic_id
           and t.user_id = auth.uid()
           and t.subject_id = study_sessions.subject_id
      )
    )
  );

drop policy if exists "Users can update their own study sessions" on public.study_sessions;
create policy "Users can update their own study sessions"
  on public.study_sessions
  for update
  to authenticated
  using (auth.uid() = study_sessions.user_id)
  with check (
    auth.uid() = study_sessions.user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = study_sessions.subject_id
         and s.user_id = auth.uid()
    )
    and (
      study_sessions.topic_id is null
      or exists (
        select 1
          from public.syllabus_topics t
         where t.id = study_sessions.topic_id
           and t.user_id = auth.uid()
           and t.subject_id = study_sessions.subject_id
      )
    )
  );

drop policy if exists "Users can delete their own study sessions" on public.study_sessions;
create policy "Users can delete their own study sessions"
  on public.study_sessions
  for delete
  to authenticated
  using (auth.uid() = study_sessions.user_id);

-- -----------------------------------------------------------------------------
-- 2. public.topic_revision_history
--    Immutable-identity log recording each revision pass of a syllabus topic.
--    - Maintains chronological history without overwriting earlier revisions:
--      revision_number is assigned sequentially per topic under a row lock.
--    - Updating a revision cannot reassign user_id, subject_id, topic_id, or
--      revision_number; only revision_notes and revised_at can be refined.
--    - 3-column composite FK (topic_id, user_id, subject_id) ensures topic
--      belongs to both the authenticated user and the selected subject.
--    - ON DELETE CASCADE on topic_id cleans up revision rows only when the
--      owner intentionally deletes that topic.
-- -----------------------------------------------------------------------------
create table if not exists public.topic_revision_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null,
  topic_id uuid not null,
  revised_at timestamptz not null default timezone('utc', now()),
  revision_notes text check (
    revision_notes is null or char_length(revision_notes) <= 2000
  ),
  revision_number integer not null default 1 check (revision_number >= 1),
  created_at timestamptz not null default timezone('utc', now()),
  constraint topic_revision_history_unique_num unique (topic_id, revision_number),
  constraint topic_revision_history_subject_user_fkey
    foreign key (subject_id, user_id)
    references public.subjects (id, user_id)
    on delete restrict,
  constraint topic_revision_history_topic_user_subject_fkey
    foreign key (topic_id, user_id, subject_id)
    references public.syllabus_topics (id, user_id, subject_id)
    on delete cascade
);

-- Indexes for owner-scoped revision logs, subject summaries, and topic timelines
create index if not exists topic_revision_history_user_revised_idx
  on public.topic_revision_history (user_id, revised_at desc);
create index if not exists topic_revision_history_user_subject_revised_idx
  on public.topic_revision_history (user_id, subject_id, revised_at desc);
create index if not exists topic_revision_history_user_topic_num_idx
  on public.topic_revision_history (user_id, topic_id, revision_number desc);
create index if not exists topic_revision_history_topic_id_idx
  on public.topic_revision_history (topic_id);

-- Automatically assign sequential revision_number per topic under lock
create or replace function public.assign_topic_revision_number()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  next_num integer;
begin
  -- Serialize concurrent revision inserts for the same topic and validate
  -- ownership + subject match against public.syllabus_topics.
  perform 1
     from public.syllabus_topics t
    where t.id = new.topic_id
      and t.user_id = new.user_id
      and t.subject_id = new.subject_id
      for no key update;

  if not found then
    raise exception 'Referenced syllabus topic was not found for this user and subject.'
      using errcode = '23503';
  end if;

  select coalesce(max(r.revision_number), 0) + 1
    into next_num
    from public.topic_revision_history r
   where r.topic_id = new.topic_id
     and r.user_id = new.user_id;

  new.revision_number := next_num;
  return new;
end;
$$;

drop trigger if exists set_topic_revision_number on public.topic_revision_history;
create trigger set_topic_revision_number
  before insert on public.topic_revision_history
  for each row
  execute procedure public.assign_topic_revision_number();

-- Prevent overwriting revision identity or sequence number on existing history rows
create or replace function public.protect_topic_revision_identity()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'Cannot change the owner of a revision history entry.'
      using errcode = '23514';
  end if;

  if new.subject_id is distinct from old.subject_id then
    raise exception 'Cannot change the subject of a revision history entry.'
      using errcode = '23514';
  end if;

  if new.topic_id is distinct from old.topic_id then
    raise exception 'Cannot change the syllabus topic of a revision history entry.'
      using errcode = '23514';
  end if;

  if new.revision_number is distinct from old.revision_number then
    raise exception 'Cannot modify the revision number of an existing revision entry.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_topic_revision_identity on public.topic_revision_history;
create trigger guard_topic_revision_identity
  before update on public.topic_revision_history
  for each row
  execute procedure public.protect_topic_revision_identity();

-- Enable Row Level Security and apply least-privilege grants
alter table public.topic_revision_history enable row level security;

revoke all on table public.topic_revision_history from public, anon;
grant select, insert, update, delete on table public.topic_revision_history to authenticated;

-- RLS policies (strict owner isolation + subject & topic validation)
drop policy if exists "Users can read their own topic revision history" on public.topic_revision_history;
create policy "Users can read their own topic revision history"
  on public.topic_revision_history
  for select
  to authenticated
  using (auth.uid() = topic_revision_history.user_id);

drop policy if exists "Users can insert their own topic revision history" on public.topic_revision_history;
create policy "Users can insert their own topic revision history"
  on public.topic_revision_history
  for insert
  to authenticated
  with check (
    auth.uid() = topic_revision_history.user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = topic_revision_history.subject_id
         and s.user_id = auth.uid()
    )
    and exists (
      select 1
        from public.syllabus_topics t
       where t.id = topic_revision_history.topic_id
         and t.user_id = auth.uid()
         and t.subject_id = topic_revision_history.subject_id
    )
  );

drop policy if exists "Users can update their own topic revision history" on public.topic_revision_history;
create policy "Users can update their own topic revision history"
  on public.topic_revision_history
  for update
  to authenticated
  using (auth.uid() = topic_revision_history.user_id)
  with check (
    auth.uid() = topic_revision_history.user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = topic_revision_history.subject_id
         and s.user_id = auth.uid()
    )
    and exists (
      select 1
        from public.syllabus_topics t
       where t.id = topic_revision_history.topic_id
         and t.user_id = auth.uid()
         and t.subject_id = topic_revision_history.subject_id
    )
  );

drop policy if exists "Users can delete their own topic revision history" on public.topic_revision_history;
create policy "Users can delete their own topic revision history"
  on public.topic_revision_history
  for delete
  to authenticated
  using (auth.uid() = topic_revision_history.user_id);

-- -----------------------------------------------------------------------------
-- 3. Progress Calculation Views (SECURITY INVOKER — zero stored duplicate %)
--    All views pre-aggregate each child table in separate CTEs before joining
--    so multi-table joins never multiply counts or study minutes.
--    Division-by-zero is guarded with CASE WHEN total = 0 THEN 0.
-- -----------------------------------------------------------------------------

-- 3A. Subject-level syllabus progress + actual study & revision totals
create or replace view public.subject_study_progress
with (security_invoker = true) as
with topic_stats as (
  select
    t.user_id,
    t.subject_id,
    count(*)::integer as total_topics,
    count(*) filter (where t.status = 'not_started')::integer as not_started_topics,
    count(*) filter (where t.status = 'in_progress')::integer as in_progress_topics,
    count(*) filter (where t.status = 'revised')::integer as revised_topics,
    count(*) filter (where t.status = 'mastered')::integer as mastered_topics,
    count(*) filter (where t.status in ('revised', 'mastered'))::integer as completed_topics
  from public.syllabus_topics t
  group by t.user_id, t.subject_id
),
session_stats as (
  select
    ss.user_id,
    ss.subject_id,
    count(*) filter (where ss.ended_at is not null)::integer as completed_sessions,
    count(*) filter (where ss.ended_at is null)::integer as active_sessions,
    coalesce(sum(ss.duration_minutes) filter (where ss.ended_at is not null), 0)::integer as total_study_minutes,
    max(coalesce(ss.ended_at, ss.started_at)) as last_studied_at
  from public.study_sessions ss
  group by ss.user_id, ss.subject_id
),
revision_stats as (
  select
    r.user_id,
    r.subject_id,
    count(*)::integer as total_revisions,
    max(r.revised_at) as last_revised_at
  from public.topic_revision_history r
  group by r.user_id, r.subject_id
)
select
  s.id as subject_id,
  s.user_id,
  s.name as subject_name,
  s.subject_code,
  s.color as subject_color,
  s.is_archived,
  coalesce(ts.total_topics, 0) as total_topics,
  coalesce(ts.not_started_topics, 0) as not_started_topics,
  coalesce(ts.in_progress_topics, 0) as in_progress_topics,
  coalesce(ts.revised_topics, 0) as revised_topics,
  coalesce(ts.mastered_topics, 0) as mastered_topics,
  coalesce(ts.completed_topics, 0) as completed_topics,
  case
    when coalesce(ts.total_topics, 0) = 0 then 0::numeric(5,1)
    else round(
      (coalesce(ts.completed_topics, 0)::numeric / ts.total_topics::numeric) * 100,
      1
    )::numeric(5,1)
  end as completion_percent,
  coalesce(ss.completed_sessions, 0) as completed_sessions,
  coalesce(ss.active_sessions, 0) as active_sessions,
  coalesce(ss.total_study_minutes, 0) as total_study_minutes,
  ss.last_studied_at,
  coalesce(rs.total_revisions, 0) as total_revisions,
  rs.last_revised_at
from public.subjects s
left join topic_stats ts
  on ts.subject_id = s.id and ts.user_id = s.user_id
left join session_stats ss
  on ss.subject_id = s.id and ss.user_id = s.user_id
left join revision_stats rs
  on rs.subject_id = s.id and rs.user_id = s.user_id;

revoke all on table public.subject_study_progress from public, anon;
grant select on table public.subject_study_progress to authenticated;

-- 3B. Exam preparation progress based on linked syllabus topics
create or replace view public.exam_preparation_progress
with (security_invoker = true) as
select
  e.id as exam_id,
  e.user_id,
  e.subject_id,
  e.title as exam_title,
  e.exam_type,
  e.exam_date,
  e.status as exam_status,
  count(t.id)::integer as linked_topics,
  count(t.id) filter (where t.status = 'not_started')::integer as not_started_topics,
  count(t.id) filter (where t.status = 'in_progress')::integer as in_progress_topics,
  count(t.id) filter (where t.status = 'revised')::integer as revised_topics,
  count(t.id) filter (where t.status = 'mastered')::integer as mastered_topics,
  count(t.id) filter (where t.status in ('revised', 'mastered'))::integer as completed_topics,
  case
    when count(t.id) = 0 then 0::numeric(5,1)
    else round(
      (count(t.id) filter (where t.status in ('revised', 'mastered'))::numeric / count(t.id)::numeric) * 100,
      1
    )::numeric(5,1)
  end as completion_percent
from public.exams e
left join public.exam_syllabus_topics est
  on est.exam_id = e.id and est.user_id = e.user_id
left join public.syllabus_topics t
  on t.id = est.topic_id and t.user_id = e.user_id
group by e.id, e.user_id, e.subject_id, e.title, e.exam_type, e.exam_date, e.status;

revoke all on table public.exam_preparation_progress from public, anon;
grant select on table public.exam_preparation_progress to authenticated;

-- 3C. Overall active-subject progress summary (excludes archived subjects)
create or replace view public.overall_study_progress
with (security_invoker = true) as
select
  ssp.user_id,
  count(*)::integer as active_subjects,
  coalesce(sum(ssp.total_topics), 0)::integer as total_topics,
  coalesce(sum(ssp.not_started_topics), 0)::integer as not_started_topics,
  coalesce(sum(ssp.in_progress_topics), 0)::integer as in_progress_topics,
  coalesce(sum(ssp.revised_topics), 0)::integer as revised_topics,
  coalesce(sum(ssp.mastered_topics), 0)::integer as mastered_topics,
  coalesce(sum(ssp.completed_topics), 0)::integer as completed_topics,
  case
    when coalesce(sum(ssp.total_topics), 0) = 0 then 0::numeric(5,1)
    else round(
      (coalesce(sum(ssp.completed_topics), 0)::numeric / sum(ssp.total_topics)::numeric) * 100,
      1
    )::numeric(5,1)
  end as completion_percent,
  coalesce(sum(ssp.completed_sessions), 0)::integer as completed_sessions,
  coalesce(sum(ssp.active_sessions), 0)::integer as active_sessions,
  coalesce(sum(ssp.total_study_minutes), 0)::integer as total_study_minutes,
  coalesce(sum(ssp.total_revisions), 0)::integer as total_revisions
from public.subject_study_progress ssp
where ssp.is_archived = false
group by ssp.user_id;

revoke all on table public.overall_study_progress from public, anon;
grant select on table public.overall_study_progress to authenticated;

commit;

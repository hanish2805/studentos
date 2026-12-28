-- =============================================================================
-- StudentOS — Phase 4C.4A: Study Goals Database Foundation
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Prerequisites:
--   1. supabase/migrations/0001_studentos_phase1.sql (creates public.handle_updated_at())
--   2. supabase/migrations/0002_academic_management.sql (creates public.subjects
--      with UNIQUE (id, user_id))
--   3. supabase/migrations/0003_exam_preparation.sql (creates public.exams
--      with UNIQUE (id, user_id))
--   4. supabase/migrations/0004_fix_syllabus_topics_rls.sql (recommended RLS fix)
--   5. supabase/migrations/0005_study_progress.sql (study sessions & progress views)
--
-- Objects created:
--   Table:
--     1. public.study_goals             (measurable student study goals)
--
--   View (SECURITY INVOKER — respects caller RLS):
--     1. public.study_goals_progress    (enriched goal progress & deadline status)
--
-- Safety & design notes:
--   - Wrapped in a single transaction (BEGIN ... COMMIT) for atomic execution.
--   - Idempotent: safe to review and rerun without duplicate policies, triggers,
--     indexes, or constraints.
--   - Does NOT modify or drop any existing tables, migrations, triggers, views,
--     or RLS policies.
--   - Zero SECURITY DEFINER functions or views.
--   - Explicitly qualifies all target-table columns (study_goals.*) inside RLS
--     policies to prevent ambiguous or self-referencing column resolution bugs.
--   - Uses PostgreSQL 15+ column-scoped ON DELETE SET NULL (<col>) on optional
--     composite foreign keys so deleting a subject or exam preserves the goal
--     and its user_id.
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

  if to_regclass('public.exams') is null then
    raise exception 'Missing prerequisite table public.exams. Apply 0003_exam_preparation.sql first.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. public.study_goals
--    Stores measurable study goals owned by an authenticated student.
--    - Optional links to public.subjects and public.exams reuse existing tables
--      via composite foreign keys (id, user_id) without duplicating metadata.
--    - Deleting a referenced subject or exam sets only that FK column to NULL
--      while preserving the goal record and user_id.
--    - start_date and target_date use DATE (calendar day) to avoid timezone
--      drift; target_date is optional for open-ended goals and validated >=
--      start_date when provided.
--    - current_value is non-negative and may exceed target_value to represent
--      overachievement without throwing errors; progress_percent in the view is
--      capped at 100.0 while raw_progress_percent exposes the uncapped value.
--    - No separate goal progress-history table is added because study_sessions,
--      topic_revision_history, and syllabus_topics already act as the canonical
--      activity logs (avoiding duplicated historical records).
-- -----------------------------------------------------------------------------
create table if not exists public.study_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid,
  exam_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text check (
    description is null or char_length(description) <= 2000
  ),
  goal_type text not null default 'study_hours' check (
    goal_type in (
      'study_hours',
      'study_sessions',
      'topic_completion',
      'revision',
      'custom'
    )
  ),
  target_value numeric(10, 2) not null check (
    target_value > 0 and target_value <= 100000
  ),
  current_value numeric(10, 2) not null default 0 check (
    current_value >= 0 and current_value <= 100000
  ),
  unit text not null check (char_length(trim(unit)) between 1 and 32),
  start_date date not null default current_date,
  target_date date,
  status text not null default 'active' check (
    status in ('active', 'completed', 'paused', 'cancelled')
  ),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint study_goals_id_user_id_key unique (id, user_id),
  constraint study_goals_subject_user_fkey
    foreign key (subject_id, user_id)
    references public.subjects (id, user_id)
    on delete set null (subject_id),
  constraint study_goals_exam_user_fkey
    foreign key (exam_id, user_id)
    references public.exams (id, user_id)
    on delete set null (exam_id),
  constraint study_goals_date_range_check check (
    target_date is null or target_date >= start_date
  ),
  constraint study_goals_completed_status_check check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  )
);

-- Indexes for owner-scoped listings, deadline tracking, filtering, and FK lookups
create index if not exists study_goals_user_status_target_idx
  on public.study_goals (user_id, status, target_date asc nulls last);
create index if not exists study_goals_user_type_idx
  on public.study_goals (user_id, goal_type);
create index if not exists study_goals_user_subject_idx
  on public.study_goals (user_id, subject_id)
  where subject_id is not null;
create index if not exists study_goals_user_exam_idx
  on public.study_goals (user_id, exam_id)
  where exam_id is not null;
create index if not exists study_goals_user_created_idx
  on public.study_goals (user_id, created_at desc);

-- Validate that if both subject_id and exam_id are provided on a goal,
-- and the exam is assigned to a subject, both refer to the same subject.
create or replace function public.validate_study_goal_links()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  linked_exam_subject_id uuid;
begin
  if new.subject_id is null or new.exam_id is null then
    return new;
  end if;

  select e.subject_id
    into linked_exam_subject_id
    from public.exams e
   where e.id = new.exam_id
     and e.user_id = new.user_id
   for share;

  if not found then
    raise exception 'Referenced exam was not found for this user.'
      using errcode = '23503';
  end if;

  if linked_exam_subject_id is not null
     and linked_exam_subject_id is distinct from new.subject_id then
    raise exception 'Selected exam belongs to a different subject than the selected goal subject.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists check_study_goal_links on public.study_goals;
create trigger check_study_goal_links
  before insert or update of subject_id, exam_id, user_id on public.study_goals
  for each row
  execute procedure public.validate_study_goal_links();

-- Automatically maintain completed_at in sync with status transitions
create or replace function public.sync_study_goal_completion()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT'
       or old.status is distinct from 'completed'
       or new.completed_at is null then
      new.completed_at := timezone('utc', now());
    end if;
  else
    new.completed_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists set_study_goal_completion on public.study_goals;
create trigger set_study_goal_completion
  before insert or update of status, completed_at on public.study_goals
  for each row
  execute procedure public.sync_study_goal_completion();

-- Reuse shared updated_at trigger helper from 0001_studentos_phase1.sql
drop trigger if exists set_study_goals_updated_at on public.study_goals;
create trigger set_study_goals_updated_at
  before update on public.study_goals
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security and apply least-privilege grants
alter table public.study_goals enable row level security;

revoke all on table public.study_goals from public, anon;
grant select, insert, update, delete on table public.study_goals to authenticated;

-- RLS policies (strict owner isolation + optional subject/exam ownership checks)
drop policy if exists "Users can read their own study goals" on public.study_goals;
create policy "Users can read their own study goals"
  on public.study_goals
  for select
  to authenticated
  using (auth.uid() = study_goals.user_id);

drop policy if exists "Users can insert their own study goals" on public.study_goals;
create policy "Users can insert their own study goals"
  on public.study_goals
  for insert
  to authenticated
  with check (
    auth.uid() = study_goals.user_id
    and (
      study_goals.subject_id is null
      or exists (
        select 1
          from public.subjects s
         where s.id = study_goals.subject_id
           and s.user_id = auth.uid()
      )
    )
    and (
      study_goals.exam_id is null
      or exists (
        select 1
          from public.exams e
         where e.id = study_goals.exam_id
           and e.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can update their own study goals" on public.study_goals;
create policy "Users can update their own study goals"
  on public.study_goals
  for update
  to authenticated
  using (auth.uid() = study_goals.user_id)
  with check (
    auth.uid() = study_goals.user_id
    and (
      study_goals.subject_id is null
      or exists (
        select 1
          from public.subjects s
         where s.id = study_goals.subject_id
           and s.user_id = auth.uid()
      )
    )
    and (
      study_goals.exam_id is null
      or exists (
        select 1
          from public.exams e
         where e.id = study_goals.exam_id
           and e.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can delete their own study goals" on public.study_goals;
create policy "Users can delete their own study goals"
  on public.study_goals
  for delete
  to authenticated
  using (auth.uid() = study_goals.user_id);

-- -----------------------------------------------------------------------------
-- 2. public.study_goals_progress (SECURITY INVOKER view)
--    Exposes study goal rows enriched with optional subject/exam context and
--    safe, overflow-proof progress percentages and deadline indicators.
--    - Preserves caller RLS via with (security_invoker = true).
--    - Guards division by zero when target_value <= 0.
--    - Uses numeric (unbounded) for raw_progress_percent so extreme ratios
--      never overflow numeric(5,1).
--    - Note: current_date evaluates in the database session timezone (UTC by
--      default in Supabase). Client UI should compare target_date against the
--      browser's local calendar date for exact local midnight boundaries.
-- -----------------------------------------------------------------------------
create or replace view public.study_goals_progress
with (security_invoker = true) as
select
  g.id as goal_id,
  g.user_id,
  g.subject_id,
  s.name as subject_name,
  s.subject_code,
  s.color as subject_color,
  s.is_archived as subject_is_archived,
  g.exam_id,
  e.title as exam_title,
  e.exam_type,
  e.exam_date,
  e.status as exam_status,
  g.title,
  g.description,
  g.goal_type,
  g.target_value,
  g.current_value,
  g.unit,
  g.start_date,
  g.target_date,
  g.status,
  g.completed_at,
  g.created_at,
  g.updated_at,
  greatest(0::numeric, round((g.target_value - g.current_value)::numeric, 2)) as remaining_value,
  case
    when g.target_value is null or g.target_value <= 0 then 0::numeric(5, 1)
    else least(
      100::numeric(5, 1),
      round((g.current_value / g.target_value) * 100, 1)::numeric
    )::numeric(5, 1)
  end as progress_percent,
  case
    when g.target_value is null or g.target_value <= 0 then 0::numeric
    else round((g.current_value / g.target_value) * 100, 1)
  end as raw_progress_percent,
  (g.current_value >= g.target_value) as is_target_reached,
  case
    when g.target_date is null then null
    else (g.target_date - current_date)
  end as days_remaining,
  (
    g.status = 'active'
    and g.target_date is not null
    and g.target_date < current_date
  ) as is_overdue
from public.study_goals g
left join public.subjects s
  on s.id = g.subject_id and s.user_id = g.user_id
left join public.exams e
  on e.id = g.exam_id and e.user_id = g.user_id;

revoke all on table public.study_goals_progress from public, anon;
grant select on table public.study_goals_progress to authenticated;

commit;

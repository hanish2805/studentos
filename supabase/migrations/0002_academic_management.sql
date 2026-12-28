-- =============================================================================
-- StudentOS — Phase 3A: Academic Management Database Architecture
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Tables created:
--   1. public.academic_groups   (optional, flexible grouping for subjects)
--   2. public.subjects          (courses/subjects, optionally linked to a group)
--   3. public.assignments       (tasks/deadlines, optionally linked to a subject)
--
-- Safety notes:
--   - Non-destructive and safe to re-run (idempotent guards throughout).
--   - Does NOT modify or drop public.profiles, public.user_preferences, or auth.users.
--   - Reuses public.handle_updated_at() created in 0001_studentos_phase1.sql.
--   - Enforces cross-tenant link integrity at TWO layers:
--       (a) Composite foreign keys (group_id, user_id) and (subject_id, user_id)
--           using PostgreSQL 15+ column-scoped ON DELETE SET NULL (<col>) so
--           deleting a parent clears only the link column and preserves user_id.
--       (b) RLS WITH CHECK policies validating ownership of referenced rows.
--
-- How to apply:
--   Open Supabase Dashboard -> SQL Editor, paste this migration, and run once.
-- =============================================================================

-- Ensure pgcrypto is available for gen_random_uuid() (enabled by default on Supabase).
create extension if not exists "pgcrypto";

-- Verify shared updated_at helper exists (matches 0001_studentos_phase1.sql if absent).
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. public.academic_groups
--    Flexible optional containers for subjects: semester, academic year, term,
--    category/department, or custom user-defined groups.
-- -----------------------------------------------------------------------------
create table if not exists public.academic_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  group_type text not null default 'semester' check (
    group_type in ('semester', 'year', 'term', 'category', 'custom')
  ),
  academic_year text check (
    academic_year is null or char_length(trim(academic_year)) between 1 and 32
  ),
  description text check (
    description is null or char_length(description) <= 500
  ),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint academic_groups_id_user_id_key unique (id, user_id)
);

-- Indexes for owner-scoped ordering, filtering, and lookups
create index if not exists academic_groups_user_sort_idx
  on public.academic_groups (user_id, sort_order asc, created_at asc);
create index if not exists academic_groups_user_type_idx
  on public.academic_groups (user_id, group_type);
create index if not exists academic_groups_user_year_idx
  on public.academic_groups (user_id, academic_year)
  where academic_year is not null;

-- Keep updated_at current on every update
drop trigger if exists set_academic_groups_updated_at on public.academic_groups;
create trigger set_academic_groups_updated_at
  before update on public.academic_groups
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security and apply least-privilege grants
alter table public.academic_groups enable row level security;

revoke all on table public.academic_groups from public, anon;
grant select, insert, update, delete on table public.academic_groups to authenticated;

-- RLS policies (strictly owner-scoped for authenticated users)
drop policy if exists "Users can read their own academic groups" on public.academic_groups;
create policy "Users can read their own academic groups"
  on public.academic_groups
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own academic groups" on public.academic_groups;
create policy "Users can insert their own academic groups"
  on public.academic_groups
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own academic groups" on public.academic_groups;
create policy "Users can update their own academic groups"
  on public.academic_groups
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own academic groups" on public.academic_groups;
create policy "Users can delete their own academic groups"
  on public.academic_groups
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 2. public.subjects
--    Student subjects/courses. Grouping via group_id is optional (nullable).
--    Deleting a group sets subjects.group_id to NULL without deleting subjects.
--    Composite FK (group_id, user_id) guarantees a subject can never be linked
--    to another user's academic group.
-- -----------------------------------------------------------------------------
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 120),
  subject_code text check (
    subject_code is null or char_length(trim(subject_code)) between 1 and 32
  ),
  description text check (
    description is null or char_length(description) <= 1000
  ),
  instructor_name text check (
    instructor_name is null or char_length(trim(instructor_name)) between 1 and 120
  ),
  color text check (
    color is null or color ~ '^#[0-9A-Fa-f]{6}$'
  ),
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint subjects_id_user_id_key unique (id, user_id),
  constraint subjects_group_user_fkey
    foreign key (group_id, user_id)
    references public.academic_groups (id, user_id)
    on delete set null (group_id)
);

-- Indexes for owner-scoped lists, grouping, archiving, and name searches
create index if not exists subjects_user_active_idx
  on public.subjects (user_id, is_archived, created_at desc);
create index if not exists subjects_user_group_idx
  on public.subjects (user_id, group_id);
create index if not exists subjects_group_id_idx
  on public.subjects (group_id)
  where group_id is not null;
create index if not exists subjects_user_name_lower_idx
  on public.subjects (user_id, lower(name));

-- Keep updated_at current on every update
drop trigger if exists set_subjects_updated_at on public.subjects;
create trigger set_subjects_updated_at
  before update on public.subjects
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security and apply least-privilege grants
alter table public.subjects enable row level security;

revoke all on table public.subjects from public, anon;
grant select, insert, update, delete on table public.subjects to authenticated;

-- RLS policies (ownership + referenced academic group ownership validation)
drop policy if exists "Users can read their own subjects" on public.subjects;
create policy "Users can read their own subjects"
  on public.subjects
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own subjects" on public.subjects;
create policy "Users can insert their own subjects"
  on public.subjects
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      group_id is null
      or exists (
        select 1
        from public.academic_groups g
        where g.id = group_id
          and g.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can update their own subjects" on public.subjects;
create policy "Users can update their own subjects"
  on public.subjects
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      group_id is null
      or exists (
        select 1
        from public.academic_groups g
        where g.id = group_id
          and g.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can delete their own subjects" on public.subjects;
create policy "Users can delete their own subjects"
  on public.subjects
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 3. public.assignments
--    Student assignments/deadlines. Subject association via subject_id is
--    optional (nullable). Deleting a subject sets assignments.subject_id to NULL
--    without destroying assignment history.
--    Composite FK (subject_id, user_id) guarantees an assignment can never be
--    linked to another user's subject.
-- -----------------------------------------------------------------------------
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text check (
    description is null or char_length(description) <= 4000
  ),
  due_date timestamptz,
  priority text not null default 'medium' check (
    priority in ('low', 'medium', 'high', 'urgent')
  ),
  status text not null default 'pending' check (
    status in ('pending', 'in_progress', 'completed')
  ),
  submission_type text check (
    submission_type is null or char_length(trim(submission_type)) between 1 and 80
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz,
  constraint assignments_subject_user_fkey
    foreign key (subject_id, user_id)
    references public.subjects (id, user_id)
    on delete set null (subject_id),
  constraint assignments_completed_at_consistency check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  )
);

-- Automatically synchronize completed_at with status transitions
create or replace function public.handle_assignment_completed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'completed' and new.completed_at is null then
    new.completed_at = timezone('utc', now());
  elsif new.status <> 'completed' then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

drop trigger if exists set_assignments_completed_at on public.assignments;
create trigger set_assignments_completed_at
  before insert or update on public.assignments
  for each row
  execute procedure public.handle_assignment_completed_at();

-- Keep updated_at current on every update
drop trigger if exists set_assignments_updated_at on public.assignments;
create trigger set_assignments_updated_at
  before update on public.assignments
  for each row
  execute procedure public.handle_updated_at();

-- Indexes for dashboard counts, deadline sorting, status/priority filtering, and subject views
create index if not exists assignments_user_status_due_idx
  on public.assignments (user_id, status, due_date asc nulls last);
create index if not exists assignments_user_upcoming_idx
  on public.assignments (user_id, due_date asc)
  where status <> 'completed' and due_date is not null;
create index if not exists assignments_user_subject_idx
  on public.assignments (user_id, subject_id);
create index if not exists assignments_subject_id_idx
  on public.assignments (subject_id)
  where subject_id is not null;
create index if not exists assignments_user_priority_idx
  on public.assignments (user_id, priority)
  where status <> 'completed';

-- Enable Row Level Security and apply least-privilege grants
alter table public.assignments enable row level security;

revoke all on table public.assignments from public, anon;
grant select, insert, update, delete on table public.assignments to authenticated;

-- RLS policies (ownership + referenced subject ownership validation)
drop policy if exists "Users can read their own assignments" on public.assignments;
create policy "Users can read their own assignments"
  on public.assignments
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own assignments" on public.assignments;
create policy "Users can insert their own assignments"
  on public.assignments
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      subject_id is null
      or exists (
        select 1
        from public.subjects s
        where s.id = subject_id
          and s.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can update their own assignments" on public.assignments;
create policy "Users can update their own assignments"
  on public.assignments
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      subject_id is null
      or exists (
        select 1
        from public.subjects s
        where s.id = subject_id
          and s.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Users can delete their own assignments" on public.assignments;
create policy "Users can delete their own assignments"
  on public.assignments
  for delete
  to authenticated
  using (auth.uid() = user_id);

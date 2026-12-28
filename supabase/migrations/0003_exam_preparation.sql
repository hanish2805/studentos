-- =============================================================================
-- StudentOS — Phase 4A: Exam Preparation Database Foundation
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Prerequisites:
--   1. supabase/migrations/0001_studentos_phase1.sql (creates public.handle_updated_at())
--   2. supabase/migrations/0002_academic_management.sql (creates public.subjects
--      with UNIQUE (id, user_id))
--
-- Tables created:
--   1. public.exams                 (scheduled/completed/cancelled student exams)
--   2. public.syllabus_topics       (hierarchical subject syllabus topics)
--   3. public.exam_syllabus_topics  (many-to-many links between exams and topics)
--
-- Safety & design notes:
--   - Wrapped in a single transaction (BEGIN ... COMMIT) so any failure rolls
--     back cleanly with no partial schema state.
--   - Does NOT modify or drop existing tables (profiles, user_preferences,
--     academic_groups, subjects, assignments) or existing migrations.
--   - Reuses public.handle_updated_at() created in 0001_studentos_phase1.sql.
--   - Uses PostgreSQL 15+ column-scoped ON DELETE SET NULL (<col>) on
--     composite foreign keys so clearing an optional link preserves user_id
--     (and subject_id on nested syllabus topics).
--   - Enforces owner isolation at multiple layers:
--       (a) Composite foreign keys including user_id
--       (b) RLS WITH CHECK policies validating auth.uid() and referenced owners
--       (c) Least-privilege grants (revoke all from public, anon)
--   - NOTE: Do NOT apply automatically from the app. Review and run once in
--     the Supabase Dashboard -> SQL Editor.
-- =============================================================================

begin;

-- Ensure required prerequisite objects exist before proceeding.
do $$
begin
  if to_regprocedure('public.handle_updated_at()') is null then
    raise exception 'Missing prerequisite function public.handle_updated_at(). Apply 0001_studentos_phase1.sql first.';
  end if;

  if to_regclass('public.subjects') is null then
    raise exception 'Missing prerequisite table public.subjects. Apply 0002_academic_management.sql first.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. public.exams
--    Stores exams owned by an authenticated student.
--    Subject association is optional: deleting a subject clears subject_id
--    to NULL while preserving the exam record and user_id.
--    exam_date uses DATE (calendar day) to avoid timezone-shift bugs; optional
--    start_time/end_time use TIME.
-- -----------------------------------------------------------------------------
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 200),
  exam_type text not null default 'other' check (
    exam_type in ('midterm', 'final', 'quiz', 'practical', 'oral', 'other')
  ),
  exam_date date not null,
  start_time time,
  end_time time,
  location text check (
    location is null or char_length(trim(location)) between 1 and 200
  ),
  description text check (
    description is null or char_length(description) <= 4000
  ),
  status text not null default 'scheduled' check (
    status in ('scheduled', 'completed', 'cancelled')
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint exams_id_user_id_key unique (id, user_id),
  constraint exams_subject_user_fkey
    foreign key (subject_id, user_id)
    references public.subjects (id, user_id)
    on delete set null (subject_id),
  constraint exams_end_time_requires_start_check check (
    end_time is null or start_time is not null
  ),
  constraint exams_time_range_check check (
    start_time is null or end_time is null or end_time > start_time
  )
);

-- Indexes for owner-scoped lists, countdown/date ordering, subject and status views
create index if not exists exams_user_date_idx
  on public.exams (user_id, exam_date asc, start_time asc nulls last);
create index if not exists exams_user_status_date_idx
  on public.exams (user_id, status, exam_date asc);
create index if not exists exams_user_subject_idx
  on public.exams (user_id, subject_id);
create index if not exists exams_subject_id_idx
  on public.exams (subject_id)
  where subject_id is not null;

-- Reuse shared updated_at trigger helper from 0001_studentos_phase1.sql
drop trigger if exists set_exams_updated_at on public.exams;
create trigger set_exams_updated_at
  before update on public.exams
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security and apply least-privilege grants
alter table public.exams enable row level security;

revoke all on table public.exams from public, anon;
grant select, insert, update, delete on table public.exams to authenticated;

-- RLS policies (strict owner isolation + subject ownership verification)
drop policy if exists "Users can read their own exams" on public.exams;
create policy "Users can read their own exams"
  on public.exams
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own exams" on public.exams;
create policy "Users can insert their own exams"
  on public.exams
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

drop policy if exists "Users can update their own exams" on public.exams;
create policy "Users can update their own exams"
  on public.exams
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

drop policy if exists "Users can delete their own exams" on public.exams;
create policy "Users can delete their own exams"
  on public.exams
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 2. public.syllabus_topics
--    Hierarchical syllabus topics belonging to a required subject.
--    Deletion strategy for subject_id: ON DELETE RESTRICT
--      - subject_id is NOT NULL (every topic belongs to a subject).
--      - ON DELETE CASCADE would silently destroy syllabus study history.
--      - ON DELETE RESTRICT forces explicit reassignment/removal of topics
--        (or archiving the subject via subjects.is_archived) before deletion.
--    Deletion strategy for parent_topic_id: ON DELETE SET NULL (parent_topic_id)
--      - Deleting a parent topic preserves its subtopics as top-level topics
--        while keeping user_id and subject_id intact.
--    Composite FK (parent_topic_id, user_id, subject_id) guarantees a parent
--    topic always belongs to the same user AND same subject.
-- -----------------------------------------------------------------------------
create table if not exists public.syllabus_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id uuid not null,
  parent_topic_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text check (
    description is null or char_length(description) <= 2000
  ),
  difficulty text not null default 'medium' check (
    difficulty in ('easy', 'medium', 'hard')
  ),
  status text not null default 'not_started' check (
    status in ('not_started', 'in_progress', 'revised', 'mastered')
  ),
  estimated_minutes integer check (
    estimated_minutes is null or estimated_minutes between 1 and 1440
  ),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint syllabus_topics_id_user_id_key unique (id, user_id),
  constraint syllabus_topics_id_user_subject_key unique (id, user_id, subject_id),
  constraint syllabus_topics_subject_user_fkey
    foreign key (subject_id, user_id)
    references public.subjects (id, user_id)
    on delete restrict,
  constraint syllabus_topics_parent_user_subject_fkey
    foreign key (parent_topic_id, user_id, subject_id)
    references public.syllabus_topics (id, user_id, subject_id)
    on delete set null (parent_topic_id),
  constraint syllabus_topics_no_self_parent_check check (
    parent_topic_id is null or parent_topic_id <> id
  )
);

-- Indexes for owner-scoped subject trees, ordering, and preparation filtering
create index if not exists syllabus_topics_user_subject_sort_idx
  on public.syllabus_topics (user_id, subject_id, sort_order asc, created_at asc);
create index if not exists syllabus_topics_user_parent_idx
  on public.syllabus_topics (user_id, parent_topic_id);
create index if not exists syllabus_topics_subject_parent_idx
  on public.syllabus_topics (subject_id, parent_topic_id)
  where parent_topic_id is not null;
create index if not exists syllabus_topics_user_status_idx
  on public.syllabus_topics (user_id, status);
create index if not exists syllabus_topics_user_difficulty_idx
  on public.syllabus_topics (user_id, difficulty);

-- Prevent circular parent-child relationships (A -> B -> A, etc.)
create or replace function public.prevent_syllabus_topic_cycle()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  cycle_detected boolean;
  max_depth_hit boolean;
begin
  if new.parent_topic_id is null then
    return new;
  end if;

  if new.parent_topic_id = new.id then
    raise exception 'A syllabus topic cannot be its own parent.'
      using errcode = '23514';
  end if;

  with recursive ancestors(id, parent_topic_id, depth, visited) as (
    select t.id, t.parent_topic_id, 1, array[t.id]
      from public.syllabus_topics t
     where t.id = new.parent_topic_id
       and t.user_id = new.user_id
    union all
    select p.id, p.parent_topic_id, a.depth + 1, a.visited || p.id
      from public.syllabus_topics p
      join ancestors a on p.id = a.parent_topic_id
     where p.user_id = new.user_id
       and a.depth < 64
       and not (p.id = any(a.visited))
  )
  select
    exists (select 1 from ancestors where id = new.id),
    exists (select 1 from ancestors where depth >= 64 and parent_topic_id is not null)
    into cycle_detected, max_depth_hit;

  if cycle_detected then
    raise exception 'Circular parent topic relationship is not allowed.'
      using errcode = '23514';
  end if;

  if max_depth_hit then
    raise exception 'Syllabus topic nesting exceeds the maximum supported depth (64 levels).'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists check_syllabus_topic_cycle on public.syllabus_topics;
create trigger check_syllabus_topic_cycle
  before insert or update of parent_topic_id, subject_id, user_id on public.syllabus_topics
  for each row
  execute procedure public.prevent_syllabus_topic_cycle();

-- Reuse shared updated_at trigger helper from 0001_studentos_phase1.sql
drop trigger if exists set_syllabus_topics_updated_at on public.syllabus_topics;
create trigger set_syllabus_topics_updated_at
  before update on public.syllabus_topics
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security and apply least-privilege grants
alter table public.syllabus_topics enable row level security;

revoke all on table public.syllabus_topics from public, anon;
grant select, insert, update, delete on table public.syllabus_topics to authenticated;

-- RLS policies (ownership + subject ownership + parent ownership/same-subject checks)
drop policy if exists "Users can read their own syllabus topics" on public.syllabus_topics;
create policy "Users can read their own syllabus topics"
  on public.syllabus_topics
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own syllabus topics" on public.syllabus_topics;
create policy "Users can insert their own syllabus topics"
  on public.syllabus_topics
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = subject_id
         and s.user_id = auth.uid()
    )
    and (
      parent_topic_id is null
      or exists (
        select 1
          from public.syllabus_topics p
         where p.id = parent_topic_id
           and p.user_id = auth.uid()
           and p.subject_id = syllabus_topics.subject_id
      )
    )
  );

drop policy if exists "Users can update their own syllabus topics" on public.syllabus_topics;
create policy "Users can update their own syllabus topics"
  on public.syllabus_topics
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = subject_id
         and s.user_id = auth.uid()
    )
    and (
      parent_topic_id is null
      or exists (
        select 1
          from public.syllabus_topics p
         where p.id = parent_topic_id
           and p.user_id = auth.uid()
           and p.subject_id = syllabus_topics.subject_id
      )
    )
  );

drop policy if exists "Users can delete their own syllabus topics" on public.syllabus_topics;
create policy "Users can delete their own syllabus topics"
  on public.syllabus_topics
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 3. public.exam_syllabus_topics
--    Junction table linking exams and syllabus topics (many-to-many).
--    - Composite FKs ensure both exam and topic belong to user_id.
--    - UNIQUE (exam_id, topic_id) prevents duplicate associations.
--    - Deleting an exam or topic cascades and removes only the junction row.
--    - Same-subject invariant is enforced via triggers with FOR SHARE row locks
--      so concurrent updates cannot create cross-subject exam-topic links.
-- -----------------------------------------------------------------------------
create table if not exists public.exam_syllabus_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  exam_id uuid not null,
  topic_id uuid not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint exam_syllabus_topics_unique_pair unique (exam_id, topic_id),
  constraint exam_syllabus_topics_exam_user_fkey
    foreign key (exam_id, user_id)
    references public.exams (id, user_id)
    on delete cascade,
  constraint exam_syllabus_topics_topic_user_fkey
    foreign key (topic_id, user_id)
    references public.syllabus_topics (id, user_id)
    on delete cascade
);

-- Indexes for lookups from either side of the relationship
create index if not exists exam_syllabus_topics_user_exam_idx
  on public.exam_syllabus_topics (user_id, exam_id);
create index if not exists exam_syllabus_topics_user_topic_idx
  on public.exam_syllabus_topics (user_id, topic_id);
create index if not exists exam_syllabus_topics_topic_id_idx
  on public.exam_syllabus_topics (topic_id);

-- Enforce that linked exam and syllabus topic share the exact same non-null subject
create or replace function public.validate_exam_syllabus_topic_subject()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  exam_subject_id uuid;
  topic_subject_id uuid;
begin
  select e.subject_id
    into exam_subject_id
    from public.exams e
   where e.id = new.exam_id
     and e.user_id = new.user_id
   for share;

  if not found then
    raise exception 'Referenced exam was not found for this user.'
      using errcode = '23503';
  end if;

  select t.subject_id
    into topic_subject_id
    from public.syllabus_topics t
   where t.id = new.topic_id
     and t.user_id = new.user_id
   for share;

  if not found then
    raise exception 'Referenced syllabus topic was not found for this user.'
      using errcode = '23503';
  end if;

  if exam_subject_id is null then
    raise exception 'Assign a subject to the exam before linking syllabus topics.'
      using errcode = '23514';
  end if;

  if exam_subject_id is distinct from topic_subject_id then
    raise exception 'Syllabus topic must belong to the same subject as the exam.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists check_exam_syllabus_topic_subject on public.exam_syllabus_topics;
create trigger check_exam_syllabus_topic_subject
  before insert or update of exam_id, topic_id, user_id on public.exam_syllabus_topics
  for each row
  execute procedure public.validate_exam_syllabus_topic_subject();

-- Prevent changing or clearing exams.subject_id while syllabus topics are linked
-- (Note: when deleting a subject with no topics, zero links exist so exams.subject_id
--  is safely set to NULL; subjects with topics are blocked by ON DELETE RESTRICT.)
create or replace function public.validate_exam_subject_change_topics()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.subject_id is distinct from old.subject_id then
    if exists (
      select 1
        from public.exam_syllabus_topics est
       where est.exam_id = new.id
         and est.user_id = new.user_id
    ) then
      raise exception 'Cannot change or clear an exam''s subject while syllabus topics are linked to it. Remove linked topics first.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists check_exam_subject_change_topics on public.exams;
create trigger check_exam_subject_change_topics
  before update of subject_id on public.exams
  for each row
  execute procedure public.validate_exam_subject_change_topics();

-- Prevent changing syllabus_topics.subject_id while linked to an exam
create or replace function public.validate_topic_subject_change_exams()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.subject_id is distinct from old.subject_id then
    if exists (
      select 1
        from public.exam_syllabus_topics est
       where est.topic_id = new.id
         and est.user_id = new.user_id
    ) then
      raise exception 'Cannot change a syllabus topic''s subject while it is linked to an exam. Remove linked exam associations first.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists check_topic_subject_change_exams on public.syllabus_topics;
create trigger check_topic_subject_change_exams
  before update of subject_id on public.syllabus_topics
  for each row
  execute procedure public.validate_topic_subject_change_exams();

-- Enable Row Level Security and apply least-privilege grants
alter table public.exam_syllabus_topics enable row level security;

revoke all on table public.exam_syllabus_topics from public, anon;
grant select, insert, update, delete on table public.exam_syllabus_topics to authenticated;

-- RLS policies (strict owner isolation + ownership verification of both FKs)
drop policy if exists "Users can read their own exam syllabus topics" on public.exam_syllabus_topics;
create policy "Users can read their own exam syllabus topics"
  on public.exam_syllabus_topics
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own exam syllabus topics" on public.exam_syllabus_topics;
create policy "Users can insert their own exam syllabus topics"
  on public.exam_syllabus_topics
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
        from public.exams e
       where e.id = exam_id
         and e.user_id = auth.uid()
    )
    and exists (
      select 1
        from public.syllabus_topics t
       where t.id = topic_id
         and t.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update their own exam syllabus topics" on public.exam_syllabus_topics;
create policy "Users can update their own exam syllabus topics"
  on public.exam_syllabus_topics
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1
        from public.exams e
       where e.id = exam_id
         and e.user_id = auth.uid()
    )
    and exists (
      select 1
        from public.syllabus_topics t
       where t.id = topic_id
         and t.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete their own exam syllabus topics" on public.exam_syllabus_topics;
create policy "Users can delete their own exam syllabus topics"
  on public.exam_syllabus_topics
  for delete
  to authenticated
  using (auth.uid() = user_id);

commit;

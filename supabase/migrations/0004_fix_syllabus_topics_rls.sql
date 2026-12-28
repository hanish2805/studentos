-- =============================================================================
-- StudentOS — Fix RLS self-referencing column bug on public.syllabus_topics
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Root cause fixed:
--   In supabase/migrations/0003_exam_preparation.sql, both the INSERT and
--   UPDATE policies on public.syllabus_topics used an unqualified column name
--   `parent_topic_id` inside the correlated subquery:
--
--     exists (
--       select 1
--         from public.syllabus_topics p
--        where p.id = parent_topic_id          -- <-- BUG: resolves to p.parent_topic_id!
--          and p.user_id = auth.uid()
--          and p.subject_id = syllabus_topics.subject_id
--     )
--
--   Because the inner table alias `p` is also `public.syllabus_topics`,
--   unqualified `parent_topic_id` binds to `p.parent_topic_id` instead of the
--   outer candidate row `syllabus_topics.parent_topic_id`. Since a topic cannot
--   be its own parent (`p.parent_topic_id <> p.id`), that comparison was ALWAYS
--   FALSE, causing PostgreSQL to reject INSERT/UPDATE of any topic with a
--   non-null `parent_topic_id` with SQLSTATE 42501 ("new row violates
--   row-level security policy for table \"syllabus_topics\"").
--
-- Fix:
--   Explicitly qualify `syllabus_topics.user_id`, `syllabus_topics.subject_id`,
--   and `syllabus_topics.parent_topic_id` in both policies.
--
-- Safety notes:
--   - Does NOT disable RLS or broaden permissions.
--   - Does NOT modify tables, data, triggers, or unrelated policies.
--   - Drops and recreates ONLY the exact two existing policy names (no duplicates).
--   - Wrapped in BEGIN ... COMMIT for atomic execution.
--
-- How to apply:
--   Run this script once in Supabase Dashboard -> SQL Editor.
-- =============================================================================

begin;

drop policy if exists "Users can insert their own syllabus topics" on public.syllabus_topics;
create policy "Users can insert their own syllabus topics"
  on public.syllabus_topics
  for insert
  to authenticated
  with check (
    auth.uid() = syllabus_topics.user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = syllabus_topics.subject_id
         and s.user_id = auth.uid()
    )
    and (
      syllabus_topics.parent_topic_id is null
      or exists (
        select 1
          from public.syllabus_topics p
         where p.id = syllabus_topics.parent_topic_id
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
  using (auth.uid() = syllabus_topics.user_id)
  with check (
    auth.uid() = syllabus_topics.user_id
    and exists (
      select 1
        from public.subjects s
       where s.id = syllabus_topics.subject_id
         and s.user_id = auth.uid()
    )
    and (
      syllabus_topics.parent_topic_id is null
      or exists (
        select 1
          from public.syllabus_topics p
         where p.id = syllabus_topics.parent_topic_id
           and p.id <> syllabus_topics.id
           and p.user_id = auth.uid()
           and p.subject_id = syllabus_topics.subject_id
      )
    )
  );

commit;

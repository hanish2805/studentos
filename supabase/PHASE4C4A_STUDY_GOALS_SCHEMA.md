# StudentOS — Phase 4C.4A: Study Goals Database Schema

This document describes the database foundation created in `supabase/migrations/0006_study_goals.sql`.

**Migration status:** Prepared locally only. It has **not** been executed against the live Supabase project.

---

## 1. Prerequisites

Apply these migrations in order before running `0006_study_goals.sql`:

1. `supabase/migrations/0001_studentos_phase1.sql` — creates `public.handle_updated_at()`.
2. `supabase/migrations/0002_academic_management.sql` — creates `public.subjects` with `UNIQUE (id, user_id)`.
3. `supabase/migrations/0003_exam_preparation.sql` — creates `public.exams` with `UNIQUE (id, user_id)`.
4. `supabase/migrations/0004_fix_syllabus_topics_rls.sql` — recommended RLS fix for `public.syllabus_topics`.
5. `supabase/migrations/0005_study_progress.sql` — study sessions, revision history, and progress views.

The migration verifies `public.handle_updated_at()`, `public.subjects`, and `public.exams` before creating objects, and executes atomically inside `BEGIN ... COMMIT`.

---

## 2. Tables & Relationships

```
auth.users (1)
  ├──< public.subjects (N) [existing]
  │      └──< public.study_goals (N)  [optional subject_id; ON DELETE SET NULL (subject_id)]
  └──< public.exams (N)    [existing]
         └──< public.study_goals (N)  [optional exam_id; ON DELETE SET NULL (exam_id)]
```

### 2.1 `public.study_goals`

Stores measurable study goals owned by an authenticated student.

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `subject_id` | `uuid` | Yes | `null` | Composite FK `(subject_id, user_id)` → `public.subjects(id, user_id)` (`ON DELETE SET NULL (subject_id)`) |
| `exam_id` | `uuid` | Yes | `null` | Composite FK `(exam_id, user_id)` → `public.exams(id, user_id)` (`ON DELETE SET NULL (exam_id)`) |
| `title` | `text` | No | — | Trimmed length `1..200` |
| `description` | `text` | Yes | `null` | Max length `2000` |
| `goal_type` | `text` | No | `'study_hours'` | `'study_hours'`, `'study_sessions'`, `'topic_completion'`, `'revision'`, `'custom'` |
| `target_value` | `numeric(10,2)` | No | — | `> 0` and `<= 100000` |
| `current_value` | `numeric(10,2)` | No | `0` | `>= 0` and `<= 100000` (allowed to exceed `target_value` for overachievement) |
| `unit` | `text` | No | — | Trimmed length `1..32` (e.g., `'hours'`, `'sessions'`, `'topics'`, `'revisions'`) |
| `start_date` | `date` | No | `current_date` | Calendar start date (no timezone shift) |
| `target_date` | `date` | Yes | `null` | Optional deadline; must satisfy `target_date >= start_date` when non-null |
| `status` | `text` | No | `'active'` | `'active'`, `'completed'`, `'paused'`, `'cancelled'` |
| `completed_at` | `timestamptz` | Yes | `null` | Synced automatically by `set_study_goal_completion` trigger |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Creation timestamp |
| `updated_at` | `timestamptz` | No | `timezone('utc', now())` | Maintained by `public.handle_updated_at()` |

**Why no separate progress-history table?**
- Activity logs for `study_hours`, `study_sessions`, `topic_completion`, and `revision` goals already exist in `public.study_sessions`, `public.topic_revision_history`, and `public.syllabus_topics`.
- Adding a separate `study_goal_progress_history` table in this phase would duplicate existing historical records. If multi-entry manual journaling is later requested for `custom` goals, a focused `study_goal_checkpoints` table can be introduced in a future migration without touching `study_goals`.

**Why `current_value` is allowed to exceed `target_value`:**
- Real students often exceed a target (e.g., studying `11.5h` toward a `10h` goal). Rejecting values above `target_value` would cause frustrating update errors. The `study_goals_progress` view exposes both capped `progress_percent` (`0.0..100.0`) and uncapped `raw_progress_percent`.

**Deletion behavior:**
- Deleting a `subject` sets `study_goals.subject_id = NULL` (preserving `user_id` and goal history).
- Deleting an `exam` sets `study_goals.exam_id = NULL` (preserving `user_id` and goal history).
- Deleting the `auth.users` account cascades removal of the user's `study_goals`.

---

## 3. Constraints & Indexes

### Table Constraints
- `study_goals_id_user_id_key` — `UNIQUE (id, user_id)`
- `study_goals_subject_user_fkey` — composite FK `(subject_id, user_id)` → `public.subjects(id, user_id)` `ON DELETE SET NULL (subject_id)`
- `study_goals_exam_user_fkey` — composite FK `(exam_id, user_id)` → `public.exams(id, user_id)` `ON DELETE SET NULL (exam_id)`
- `study_goals_date_range_check` — `target_date IS NULL OR target_date >= start_date`
- `study_goals_completed_status_check` — `(status = 'completed' AND completed_at IS NOT NULL) OR (status <> 'completed' AND completed_at IS NULL)`
- Column-level checks on `title`, `description`, `goal_type`, `target_value`, `current_value`, `unit`, and `status`.

### Indexes
- `study_goals_user_status_target_idx` — `(user_id, status, target_date asc nulls last)`
- `study_goals_user_type_idx` — `(user_id, goal_type)`
- `study_goals_user_subject_idx` — `(user_id, subject_id)` partial `WHERE subject_id IS NOT NULL`
- `study_goals_user_exam_idx` — `(user_id, exam_id)` partial `WHERE exam_id IS NOT NULL`
- `study_goals_user_created_idx` — `(user_id, created_at desc)`

---

## 4. Triggers & Functions

All trigger functions run as `SECURITY INVOKER` (default) with `set search_path = public`. No `SECURITY DEFINER` objects are created.

1. **`check_study_goal_links`** (`BEFORE INSERT OR UPDATE OF subject_id, exam_id, user_id`) → `public.validate_study_goal_links()`
   - When both `subject_id` and `exam_id` are non-null, verifies the exam belongs to `user_id` (with `FOR SHARE` lock) and that if the exam has a non-null `subject_id`, it matches the goal's `subject_id` (otherwise raises `23514`).
2. **`set_study_goal_completion`** (`BEFORE INSERT OR UPDATE OF status, completed_at`) → `public.sync_study_goal_completion()`
   - Sets `completed_at` to `timezone('utc', now())` when `status` enters `'completed'` (preserving the original completion timestamp on subsequent metadata edits).
   - Resets `completed_at` to `NULL` when `status` is `'active'`, `'paused'`, or `'cancelled'`.
3. **`set_study_goals_updated_at`** (`BEFORE UPDATE`) → `public.handle_updated_at()`
   - Reuses the shared timestamp helper from `0001_studentos_phase1.sql`.

---

## 5. Row Level Security & Grants

- RLS is enabled on `public.study_goals`.
- Least-privilege grants:
  - `REVOKE ALL ON TABLE public.study_goals FROM public, anon;`
  - `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.study_goals TO authenticated;`
  - `REVOKE ALL ON TABLE public.study_goals_progress FROM public, anon;`
  - `GRANT SELECT ON TABLE public.study_goals_progress TO authenticated;`
- Policies (all target-table columns explicitly qualified as `study_goals.*` to prevent ambiguity):
  - `"Users can read their own study goals"` (`SELECT`) — `USING (auth.uid() = study_goals.user_id)`
  - `"Users can insert their own study goals"` (`INSERT`) — `WITH CHECK` verifies `auth.uid() = study_goals.user_id` and that non-null `subject_id` / `exam_id` belong to `auth.uid()`.
  - `"Users can update their own study goals"` (`UPDATE`) — `USING (auth.uid() = study_goals.user_id)` plus `WITH CHECK` verifying `auth.uid() = study_goals.user_id` and ownership of non-null `subject_id` / `exam_id`.
  - `"Users can delete their own study goals"` (`DELETE`) — `USING (auth.uid() = study_goals.user_id)`

No recursive self-referencing queries are used.

---

## 6. View: `public.study_goals_progress`

Defined `WITH (security_invoker = true)` so caller RLS policies apply to `study_goals`, `subjects`, and `exams`.

Exposed columns:
- All columns from `public.study_goals` (with `id` aliased as `goal_id`).
- Subject context: `subject_name`, `subject_code`, `subject_color`, `subject_is_archived`.
- Exam context: `exam_title`, `exam_type`, `exam_date`, `exam_status`.
- Derived progress & deadline fields:
  - `remaining_value` — `greatest(0, round((target_value - current_value)::numeric, 2))`
  - `progress_percent` — capped `0.0..100.0` (`numeric(5,1)`), returns `0.0` if `target_value <= 0` or `NULL`.
  - `raw_progress_percent` — uncapped `numeric`, returns `0` if `target_value <= 0` or `NULL` (overflow-proof).
  - `is_target_reached` — boolean (`current_value >= target_value`).
  - `days_remaining` — integer days (`target_date - current_date`), or `NULL` if `target_date` is null.
  - `is_overdue` — boolean (`status = 'active' AND target_date IS NOT NULL AND target_date < current_date`).

**Timezone note:** `current_date` evaluates in the PostgreSQL session timezone (typically UTC on Supabase). The Phase 4C.4B frontend should compare `target_date` against the user's local calendar date for exact local midnight overdue badges.

---

## 7. How to Apply the Migration

1. Open **Supabase Dashboard → SQL Editor**.
2. Confirm migrations `0001` through `0005` have already been applied.
3. Paste the full contents of `supabase/migrations/0006_study_goals.sql` into a new query and click **Run**.
4. Confirm `public.study_goals` appears under **Table Editor** with **RLS enabled**.
5. Confirm `public.study_goals_progress` appears under **Database → Views**.

---

## 8. Verification SQL Queries

Run these read-only checks in **Supabase Dashboard → SQL Editor** after applying the migration:

```sql
-- 1. Confirm table, RLS status, and view exist
select
  relname as object_name,
  relkind as object_type,
  relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('study_goals', 'study_goals_progress');

-- 2. Inspect policies on public.study_goals
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'study_goals'
order by cmd, policyname;

-- 3. Inspect constraints on public.study_goals
select conname, contype, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.study_goals'::regclass
order by contype, conname;

-- 4. Inspect triggers on public.study_goals
select tgname, pg_get_triggerdef(oid) as definition
from pg_trigger
where tgrelid = 'public.study_goals'::regclass
  and not tgisinternal
order by tgname;

-- 5. Verify study_goals_progress uses security_invoker = true
select relname, reloptions
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'study_goals_progress';

-- 6. Confirm zero grants for anon/public
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('study_goals', 'study_goals_progress')
  and grantee in ('anon', 'public');
```

### Functional Behavior Checklist (authenticated test user)
- Creating a goal with valid fields inserts cleanly; `completed_at` is `NULL` for `'active'`.
- Setting `target_date < start_date`, `target_value <= 0`, `current_value < 0`, or empty `title`/`unit` fails with `23514`.
- Updating `status` to `'completed'` automatically sets `completed_at`; changing back to `'active'` or `'paused'` resets `completed_at` to `NULL`.
- Linking a `study_goals` row to both a `subject_id` and an `exam_id` from a different subject raises `23514`.
- Deleting a referenced subject or exam sets only that FK column to `NULL` while preserving the goal.
- Setting `current_value > target_value` succeeds; view reports `progress_percent = 100.0`, `raw_progress_percent > 100`, `remaining_value = 0`, `is_target_reached = true`.
- Anonymous requests and a second authenticated user cannot read, insert, update, or delete the first user's goals.

---

## 9. Rollback Considerations

Only run the rollback below if you need to completely remove Phase 4C.4A objects (**this permanently deletes all study goals**):

```sql
begin;
drop view if exists public.study_goals_progress;
drop table if exists public.study_goals;
drop function if exists public.validate_study_goal_links();
drop function if exists public.sync_study_goal_completion();
commit;
```

No existing tables, views, functions, or migrations (`0001`–`0005`) are affected by this rollback.

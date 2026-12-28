# StudentOS — Phase 4C.1: Study Progress Database Schema

This document describes the database foundation created in `supabase/migrations/0005_study_progress.sql`.

**Migration status:** Prepared locally only. It has **not** been executed against the live Supabase project.

---

## 1. Prerequisites

Apply these migrations in order before running `0005_study_progress.sql`:

1. `supabase/migrations/0001_studentos_phase1.sql` — creates `public.handle_updated_at()`.
2. `supabase/migrations/0002_academic_management.sql` — creates `public.subjects` with `UNIQUE (id, user_id)`.
3. `supabase/migrations/0003_exam_preparation.sql` — creates `public.exams`, `public.syllabus_topics` (with `UNIQUE (id, user_id, subject_id)`), and `public.exam_syllabus_topics`.
4. `supabase/migrations/0004_fix_syllabus_topics_rls.sql` — fixes the self-referencing `parent_topic_id` RLS policies on `public.syllabus_topics`.

The migration begins with a prerequisite guard checking for `public.handle_updated_at()`, `public.subjects`, `public.syllabus_topics`, `public.exams`, and `public.exam_syllabus_topics`, and executes atomically inside `BEGIN ... COMMIT`.

---

## 2. Tables & Relationships

```
auth.users (1)
  └── public.subjects (N) [existing]
        ├── public.syllabus_topics (N) [existing]
        │     ├──< public.study_sessions (N)          [optional topic_id; ON DELETE SET NULL (topic_id)]
        │     └──< public.topic_revision_history (N)  [required topic_id; ON DELETE CASCADE]
        └──< public.study_sessions (N)                [required subject_id; ON DELETE RESTRICT]
```

### 2.1 `public.study_sessions`

Records actual study, revision, practice, and exam preparation sessions.

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `subject_id` | `uuid` | No | — | Composite FK `(subject_id, user_id)` → `public.subjects(id, user_id)` (`ON DELETE RESTRICT`) |
| `topic_id` | `uuid` | Yes | `null` | 3-column composite FK `(topic_id, user_id, subject_id)` → `public.syllabus_topics(id, user_id, subject_id)` (`ON DELETE SET NULL (topic_id)`) |
| `title` | `text` | No | — | Trimmed length `1..200` |
| `started_at` | `timestamptz` | No | `timezone('utc', now())` | Session start timestamp |
| `ended_at` | `timestamptz` | Yes | `null` | Nullable for active/in-progress sessions; must be `>= started_at` |
| `duration_minutes` | `integer` | No | `0` | Range `0..1440`; maintained by `sync_study_session_duration()` trigger |
| `notes` | `text` | Yes | `null` | Max length `4000` |
| `session_type` | `text` | No | `'study'` | `'study'`, `'revision'`, `'practice'`, `'exam_prep'` |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Creation timestamp |
| `updated_at` | `timestamptz` | No | `timezone('utc', now())` | Maintained by `public.handle_updated_at()` |

**Duration calculation & active session rules:**
- When `ended_at IS NULL` (active session), `sync_study_session_duration()` forces `duration_minutes := 0` so active timers never inflate completed study totals.
- When `ended_at IS NOT NULL`, the trigger validates `ended_at >= started_at` and computes `round(extract(epoch from (ended_at - started_at)) / 60.0)::integer`, rejecting sessions over `1440` minutes (24 hours) with SQLSTATE `23514`.

### 2.2 `public.topic_revision_history`

Append-ordered log preserving every revision pass of a syllabus topic.

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `subject_id` | `uuid` | No | — | Composite FK `(subject_id, user_id)` → `public.subjects(id, user_id)` (`ON DELETE RESTRICT`) |
| `topic_id` | `uuid` | No | — | 3-column composite FK `(topic_id, user_id, subject_id)` → `public.syllabus_topics(id, user_id, subject_id)` (`ON DELETE CASCADE`) |
| `revised_at` | `timestamptz` | No | `timezone('utc', now())` | Timestamp of the revision pass |
| `revision_notes` | `text` | Yes | `null` | Max length `2000` |
| `revision_number` | `integer` | No | `1` | `>= 1`; `UNIQUE (topic_id, revision_number)`; auto-assigned sequentially by trigger |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Creation timestamp |

**History preservation rules:**
- `set_topic_revision_number` (`BEFORE INSERT`) locks the parent topic row `FOR NO KEY UPDATE`, validates owner and subject match, and assigns `coalesce(max(revision_number), 0) + 1`.
- `guard_topic_revision_identity` (`BEFORE UPDATE`) rejects modifying `user_id`, `subject_id`, `topic_id`, or `revision_number` (SQLSTATE `23514`), allowing only `revision_notes` and `revised_at` to be refined without overwriting prior entries.

---

## 3. Progress Calculation Architecture

No progress percentages are stored as duplicated columns. All summaries are computed live from `public.syllabus_topics` (and aggregated study/revision logs) using three `SECURITY INVOKER` views:

1. **`public.subject_study_progress`** — Pre-aggregates `syllabus_topics`, `study_sessions`, and `topic_revision_history` in separate CTEs before left-joining to `public.subjects` (preventing join fan-out / double-counting).
   - `completed_topics = revised_topics + mastered_topics`
   - `completion_percent = CASE WHEN total_topics = 0 THEN 0.0 ELSE ROUND((completed_topics::numeric / total_topics::numeric) * 100, 1) END`
   - Includes `is_archived` so callers can filter active vs. archived subjects.
   - `total_study_minutes` sums only completed sessions (`ended_at IS NOT NULL`).
2. **`public.exam_preparation_progress`** — Computes linked topic status counts and `completion_percent` per exam via `public.exam_syllabus_topics` and `public.syllabus_topics` (division-by-zero safe).
3. **`public.overall_study_progress`** — Rolls up `subject_study_progress` strictly where `is_archived = false` so archived subjects are excluded from active overall summaries.

---

## 4. Security & RLS

- **No `SECURITY DEFINER`** functions or views are created. All trigger functions use `security invoker` (default) with `set search_path = public`. All views use PostgreSQL 15+ `with (security_invoker = true)`.
- **Least-privilege grants:** `REVOKE ALL ... FROM public, anon;` and `GRANT SELECT, INSERT, UPDATE, DELETE ... TO authenticated;` on both tables; `GRANT SELECT ... TO authenticated;` on all three views.
- **Strict owner-scoped RLS policies** (with every target-table column explicitly qualified as `study_sessions.*` or `topic_revision_history.*`):
  - `SELECT`: `auth.uid() = <table>.user_id`
  - `INSERT` / `UPDATE`: `auth.uid() = <table>.user_id` plus `EXISTS` verification that `subject_id` belongs to `auth.uid()` and (when non-null / required) `topic_id` belongs to `auth.uid()` **and** shares the exact same `subject_id`.
  - `DELETE`: `auth.uid() = <table>.user_id`
- **Defense-in-depth composite foreign keys:** Every relationship includes `user_id` (and `subject_id` where referencing a topic), preventing cross-tenant and cross-subject links at the relational layer.

---

## 5. Indexes & Triggers

### Indexes
- `study_sessions_user_started_idx` (`user_id, started_at desc`)
- `study_sessions_user_subject_started_idx` (`user_id, subject_id, started_at desc`)
- `study_sessions_user_topic_idx` (`user_id, topic_id`) partial `where topic_id is not null`
- `study_sessions_user_type_started_idx` (`user_id, session_type, started_at desc`)
- `study_sessions_user_active_idx` (`user_id, started_at desc`) partial `where ended_at is null`
- `study_sessions_topic_id_idx` (`topic_id`) partial `where topic_id is not null`
- `topic_revision_history_user_revised_idx` (`user_id, revised_at desc`)
- `topic_revision_history_user_subject_revised_idx` (`user_id, subject_id, revised_at desc`)
- `topic_revision_history_user_topic_num_idx` (`user_id, topic_id, revision_number desc`)
- `topic_revision_history_topic_id_idx` (`topic_id`)

### Triggers
- `check_study_session_duration` (`BEFORE INSERT OR UPDATE` on `public.study_sessions`) → `public.sync_study_session_duration()`
- `set_study_sessions_updated_at` (`BEFORE UPDATE` on `public.study_sessions`) → `public.handle_updated_at()`
- `set_topic_revision_number` (`BEFORE INSERT` on `public.topic_revision_history`) → `public.assign_topic_revision_number()`
- `guard_topic_revision_identity` (`BEFORE UPDATE` on `public.topic_revision_history`) → `public.protect_topic_revision_identity()`

---

## 6. How to Apply the Migration

1. Open **Supabase Dashboard** → **SQL Editor**.
2. Confirm migrations `0001`, `0002`, `0003`, and `0004` have already been applied.
3. Create a new query, paste the full contents of `supabase/migrations/0005_study_progress.sql`, and click **Run**.
4. Confirm `public.study_sessions` and `public.topic_revision_history` appear in **Table Editor** with **RLS enabled**.
5. Confirm `public.subject_study_progress`, `public.exam_preparation_progress`, and `public.overall_study_progress` appear as views under **Database → Views**.

---

## 7. Manual Verification Checklist

- Anonymous (`anon`) `SELECT`/`INSERT`/`UPDATE`/`DELETE` are denied (`401` / `42501`) on both tables and all three views.
- Authenticated user can start an active session (`ended_at = NULL`), verify `duration_minutes = 0`, then end it and verify `duration_minutes` matches elapsed minutes.
- Invalid timestamps (`ended_at < started_at`) and sessions exceeding `1440` minutes are rejected with `23514`.
- Linking a `study_session` or `topic_revision_history` row to a `topic_id` from a different `subject_id` is rejected by both RLS and the composite FK.
- Inserting multiple revisions for the same topic assigns `revision_number` `1, 2, 3...` sequentially; updating `topic_id`, `subject_id`, `user_id`, or `revision_number` is rejected with `23514`.
- Deleting a syllabus topic sets `study_sessions.topic_id = NULL` (preserving session history) and cascades removal of that topic's `topic_revision_history` rows.
- Deleting a subject that has study sessions or revision history is blocked by `ON DELETE RESTRICT`.
- Archiving a subject removes it from `overall_study_progress` while keeping its row in `subject_study_progress` (`is_archived = true`).
- Subjects with zero topics and exams with zero linked topics report `completion_percent = 0.0` with no division-by-zero error.
- A second authenticated user cannot read, update, delete, or reference the first user's sessions, revisions, or progress rows.

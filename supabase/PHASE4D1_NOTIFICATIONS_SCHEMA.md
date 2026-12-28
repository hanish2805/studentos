# StudentOS — Phase 4D.1: Notifications & Reminders Database Schema

This document describes the database foundation created in `supabase/migrations/0007_notifications.sql`.

**Migration status:** Prepared locally only. It has **not** been executed against the live Supabase project.

---

## 1. Prerequisites

Apply migrations `0001`–`0006` in order before running `0007_notifications.sql`:

1. `supabase/migrations/0001_studentos_phase1.sql` — creates `public.handle_updated_at()` and `public.user_preferences`.
2. `supabase/migrations/0002_academic_management.sql` — creates `public.assignments`.
3. `supabase/migrations/0003_exam_preparation.sql` — creates `public.exams` with `UNIQUE (id, user_id)`.
4. `supabase/migrations/0004_fix_syllabus_topics_rls.sql` — recommended RLS fix for `public.syllabus_topics`.
5. `supabase/migrations/0005_study_progress.sql` — creates `public.study_sessions`.
6. `supabase/migrations/0006_study_goals.sql` — creates `public.study_goals` with `UNIQUE (id, user_id)`.

The migration verifies all prerequisite objects inside a `DO` block and executes atomically inside `BEGIN ... COMMIT`.

No existing migrations (`0001`–`0006`), tables, columns, triggers, views, or RLS policies are modified.

---

## 2. Tables & Relationships

```
auth.users (1)
  ├── 1:1 public.notification_preferences   (separate from user_preferences)
  ├── 1:N public.notifications              (unread / read / archived / deleted)
  │         ├── assignment_id  ──> public.assignments(id)       [ON DELETE SET NULL]
  │         ├── (exam_id, user_id) ──> public.exams(id,user_id) [ON DELETE SET NULL (exam_id)]
  │         ├── (study_goal_id, user_id) ──> public.study_goals [ON DELETE SET NULL (study_goal_id)]
  │         └── study_session_id ──> public.study_sessions(id)  [ON DELETE SET NULL]
  └── 1:N public.scheduled_reminders        (queue + retry + error tracking)
            ├── (notification_id, user_id) ──> public.notifications(id,user_id) [ON DELETE SET NULL]
            ├── assignment_id  ──> public.assignments(id)       [ON DELETE SET NULL]
            ├── (exam_id, user_id) ──> public.exams(id,user_id) [ON DELETE SET NULL (exam_id)]
            ├── (study_goal_id, user_id) ──> public.study_goals [ON DELETE SET NULL (study_goal_id)]
            └── study_session_id ──> public.study_sessions(id)  [ON DELETE SET NULL]
```

**Why `notification_preferences` is separate from `user_preferences`:**
- Migration `0001_studentos_phase1.sql` owns `public.user_preferences` (`theme`, `email_notifications`). Keeping notification settings in `public.notification_preferences` avoids altering existing tables or breaking existing Phase 1–2 code.

**Why typed nullable entity FKs instead of untyped polymorphic `(entity_type, entity_id)`:**
- Referential integrity is enforced natively by PostgreSQL foreign keys.
- Deleting an assignment, exam, goal, or session safely sets only that FK column to `NULL` so historical notifications remain intact without dangling IDs.
- `CHECK (num_nonnulls(assignment_id, exam_id, study_goal_id, study_session_id) <= 1)` guarantees at most one linked entity per row.
- Note: `public.assignments` and `public.study_sessions` do not declare `UNIQUE (id, user_id)` in migrations `0002`/`0005`. Because existing migrations must remain untouched, those two columns use single-column `ON DELETE SET NULL` FKs while cross-user linkage is blocked by **both** RLS `WITH CHECK` policies and `public.validate_notification_entity_links()`.

### 2.1 `public.notification_preferences`

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `user_id` | `uuid` | No | — | PK & FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `assignment_reminders_enabled` | `boolean` | No | `true` | Category toggle |
| `exam_reminders_enabled` | `boolean` | No | `true` | Category toggle |
| `study_goal_reminders_enabled` | `boolean` | No | `true` | Category toggle |
| `study_session_reminders_enabled` | `boolean` | No | `true` | Category toggle |
| `announcements_enabled` | `boolean` | No | `true` | Category toggle |
| `system_notifications_enabled` | `boolean` | No | `true` | Category toggle |
| `in_app_enabled` | `boolean` | No | `true` | In-app delivery toggle |
| `email_digest_enabled` | `boolean` | No | `false` | Optional email digest toggle |
| `assignment_lead_minutes` | `integer` | No | `1440` | `5..43200` (5 min – 30 days) |
| `exam_lead_minutes` | `integer` | No | `2880` | `5..86400` (5 min – 60 days) |
| `study_goal_lead_minutes` | `integer` | No | `1440` | `5..43200` (5 min – 30 days) |
| `study_session_lead_minutes` | `integer` | No | `30` | `5..1440` (5 min – 24 hours) |
| `quiet_hours_enabled` | `boolean` | No | `false` | Enables quiet window |
| `quiet_hours_start` | `time` | Yes | `null` | Required & `<> quiet_hours_end` when enabled |
| `quiet_hours_end` | `time` | Yes | `null` | Required & `<> quiet_hours_start` when enabled |
| `timezone` | `text` | No | `'UTC'` | Trimmed length `1..64` |
| `auto_mark_read_on_open` | `boolean` | No | `true` | Read/unread UI behavior |
| `show_read_notifications` | `boolean` | No | `true` | Read/unread UI behavior |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Creation time |
| `updated_at` | `timestamptz` | No | `timezone('utc', now())` | Maintained by `public.handle_updated_at()` |

### 2.2 `public.notifications`

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key; `UNIQUE (id, user_id)` |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `notification_type` | `text` | No | — | `'assignment_deadline'`, `'exam_reminder'`, `'study_goal_deadline'`, `'study_session_reminder'`, `'announcement'`, `'system'` |
| `priority` | `text` | No | `'normal'` | `'low'`, `'normal'`, `'high'`, `'urgent'` |
| `title` | `text` | No | — | Trimmed length `1..200` |
| `message` | `text` | No | — | Trimmed length `1..2000` |
| `status` | `text` | No | `'unread'` | `'unread'`, `'read'`, `'archived'`, `'deleted'` |
| `read_at` | `timestamptz` | Yes | `null` | Trigger-managed lifecycle timestamp |
| `archived_at` | `timestamptz` | Yes | `null` | Trigger-managed lifecycle timestamp |
| `deleted_at` | `timestamptz` | Yes | `null` | Trigger-managed soft-delete timestamp |
| `assignment_id` | `uuid` | Yes | `null` | Optional FK → `public.assignments(id)` (`ON DELETE SET NULL`) |
| `exam_id` | `uuid` | Yes | `null` | Composite FK → `public.exams(id, user_id)` (`ON DELETE SET NULL (exam_id)`) |
| `study_goal_id` | `uuid` | Yes | `null` | Composite FK → `public.study_goals(id, user_id)` (`ON DELETE SET NULL (study_goal_id)`) |
| `study_session_id` | `uuid` | Yes | `null` | Optional FK → `public.study_sessions(id)` (`ON DELETE SET NULL`) |
| `action_url` | `text` | Yes | `null` | Max `500`, must match `^/([^/\\].*)?$` (relative paths only) |
| `dedupe_key` | `text` | Yes | `null` | Trimmed `1..180`; unique per user when non-null |
| `metadata` | `jsonb` | No | `'{}'::jsonb` | JSON object only, max `4096` bytes serialized |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Creation time |
| `updated_at` | `timestamptz` | No | `timezone('utc', now())` | Maintained by `public.handle_updated_at()` |

**Lifecycle transitions:**
- `unread` → `read`: sets `read_at = now()`, clears `archived_at` / `deleted_at`.
- `unread` / `read` → `archived`: preserves prior `read_at` (so unread-archived stays distinguishable), sets `archived_at = now()`, clears `deleted_at`.
- any → `deleted`: preserves prior `read_at`, clears `archived_at`, sets `deleted_at = now()` (soft delete). Hard `DELETE` is also permitted via owner-scoped RLS for permanent removal.
- `archived` / `deleted` → `unread`: clears `read_at`, `archived_at`, and `deleted_at`.
- `archived` / `deleted` → `read`: preserves or sets `read_at`, clears `archived_at` and `deleted_at`.

### 2.3 `public.scheduled_reminders`

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key; `UNIQUE (id, user_id)` |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `reminder_type` | `text` | No | — | Same 6 category values as `notifications` |
| `priority` | `text` | No | `'normal'` | `'low'`, `'normal'`, `'high'`, `'urgent'` |
| `channel` | `text` | No | `'in_app'` | `'in_app'`, `'email'` |
| `title` | `text` | No | — | Trimmed length `1..200` |
| `message` | `text` | No | — | Trimmed length `1..2000` |
| `scheduled_for` | `timestamptz` | No | — | UTC instant when delivery becomes due |
| `delivery_status` | `text` | No | `'pending'` | `'pending'`, `'processing'`, `'delivered'`, `'failed'`, `'cancelled'` |
| `delivered_at` | `timestamptz` | Yes | `null` | Trigger-managed (`delivered` only) |
| `cancelled_at` | `timestamptz` | Yes | `null` | Trigger-managed (`cancelled` only) |
| `notification_id` | `uuid` | Yes | `null` | Composite FK → `public.notifications(id, user_id)` (`ON DELETE SET NULL (notification_id)`) |
| `assignment_id` | `uuid` | Yes | `null` | Optional FK → `public.assignments(id)` (`ON DELETE SET NULL`) |
| `exam_id` | `uuid` | Yes | `null` | Composite FK → `public.exams(id, user_id)` (`ON DELETE SET NULL (exam_id)`) |
| `study_goal_id` | `uuid` | Yes | `null` | Composite FK → `public.study_goals(id, user_id)` (`ON DELETE SET NULL (study_goal_id)`) |
| `study_session_id` | `uuid` | Yes | `null` | Optional FK → `public.study_sessions(id)` (`ON DELETE SET NULL`) |
| `action_url` | `text` | Yes | `null` | Max `500`, must match `^/([^/\\].*)?$` |
| `attempt_count` | `integer` | No | `0` | `>= 0` and `<= max_attempts` |
| `max_attempts` | `integer` | No | `3` | `1..10` |
| `last_attempt_at` | `timestamptz` | Yes | `null` | Timestamp of most recent delivery attempt |
| `next_retry_at` | `timestamptz` | Yes | `null` | Non-null only when `delivery_status IN ('pending', 'failed')` |
| `last_error` | `text` | Yes | `null` | Max length `1000` |
| `dedupe_key` | `text` | No | — | Trimmed `1..180`; partial unique per user |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Creation time |
| `updated_at` | `timestamptz` | No | `timezone('utc', now())` | Maintained by `public.handle_updated_at()` |

---

## 3. Triggers & Indexes

### Triggers & Functions (all `SECURITY INVOKER`, `SET search_path = public`)
1. `public.notification_preferences`:
   - `check_notification_preferences_owner` → `public.guard_notification_preferences_owner()` (prevents changing `user_id`).
   - `set_notification_preferences_updated_at` → `public.handle_updated_at()`.
2. `public.notifications`:
   - `check_notification_entity_links` → `public.validate_notification_entity_links()` (prevents changing `user_id` and verifies ownership of any linked assignment/exam/goal/session).
   - `set_notification_lifecycle` → `public.sync_notification_lifecycle()` (keeps `read_at`, `archived_at`, `deleted_at` strictly synchronized with `status`).
   - `set_notifications_updated_at` → `public.handle_updated_at()`.
3. `public.scheduled_reminders`:
   - `check_scheduled_reminder_entity_links` → `public.validate_notification_entity_links()` (shared helper).
   - `set_scheduled_reminder_status` → `public.sync_scheduled_reminder_status()` (keeps `delivered_at`, `cancelled_at`, and `next_retry_at` strictly synchronized with `delivery_status`).
   - `set_scheduled_reminders_updated_at` → `public.handle_updated_at()`.

Zero `SECURITY DEFINER` functions or views are created.

### Indexes
- `notification_preferences`: `notification_preferences_updated_at_idx`.
- `notifications`:
  - `notifications_user_dedupe_key_idx` — **partial unique** `(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL`.
  - `notifications_user_status_created_idx` — `(user_id, status, created_at desc)`.
  - `notifications_user_unread_idx` — partial `(user_id, priority, created_at desc) WHERE status = 'unread'`.
  - `notifications_user_type_created_idx` — `(user_id, notification_type, created_at desc)`.
  - Partial FK indexes: `notifications_assignment_id_idx`, `notifications_exam_id_idx`, `notifications_study_goal_id_idx`, `notifications_study_session_id_idx`.
- `scheduled_reminders`:
  - `scheduled_reminders_active_dedupe_idx` — **partial unique** `(user_id, dedupe_key) WHERE delivery_status IN ('pending', 'processing', 'delivered')`.
  - `scheduled_reminders_due_queue_idx` — partial `(delivery_status, coalesce(next_retry_at, scheduled_for) asc) WHERE delivery_status IN ('pending', 'failed')`.
  - `scheduled_reminders_user_status_sched_idx` — `(user_id, delivery_status, scheduled_for asc)`.
  - Partial FK indexes: `scheduled_reminders_notification_id_idx`, `scheduled_reminders_assignment_id_idx`, `scheduled_reminders_exam_id_idx`, `scheduled_reminders_study_goal_id_idx`, `scheduled_reminders_study_session_id_idx`.

---

## 4. Row Level Security & Least-Privilege Grants

- RLS is enabled on all 3 tables: `notification_preferences`, `notifications`, `scheduled_reminders`.
- All 3 views use `WITH (security_invoker = true)`.
- Grants:
  - `REVOKE ALL ON TABLE ... FROM public, anon;` on all 3 tables and all 3 views.
  - `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ... TO authenticated;` on all 3 tables.
  - `GRANT SELECT ON TABLE ... TO authenticated;` on all 3 views.
- Policies:
  - `SELECT` / `INSERT` / `UPDATE` / `DELETE` policies exist on every table for `TO authenticated`.
  - All target-table columns are explicitly qualified (`notifications.*`, `scheduled_reminders.*`, `notification_preferences.*`).
  - `INSERT` and `UPDATE` `WITH CHECK` clauses validate both `auth.uid() = <tbl>.user_id` and ownership of every non-null referenced record (`assignments`, `exams`, `study_goals`, `study_sessions`, and `notifications`).

---

## 5. Views (`SECURITY INVOKER`)

1. **`public.notifications_feed`** — non-deleted notifications (`status <> 'deleted'`) enriched with unified `entity_type`, `entity_id`, `entity_title`, `entity_subject_id`, and `entity_status`.
2. **`public.notification_summary`** — per-user badge counts (`unread_count`, `read_count`, `archived_count`, `deleted_count`, `urgent_unread_count`, `high_unread_count`, all 6 category unread counts, and `latest_unread_at`).
3. **`public.scheduled_reminders_overview`** — reminder rows enriched with unified entity context, `attempts_remaining`, `notification_status`, and boolean `is_due`.

---

## 6. Notification Scheduling & Deduplication Architecture

- **Recommended `dedupe_key` convention:**
  - Assignment deadline: `assignment:<assignment_id>:due:<YYYY-MM-DD>:lead:<minutes>:<channel>`
  - Exam reminder: `exam:<exam_id>:date:<YYYY-MM-DD>:lead:<minutes>:<channel>`
  - Study goal deadline: `goal:<goal_id>:target:<YYYY-MM-DD>:lead:<minutes>:<channel>`
  - Study session reminder: `session:<session_id>:start:<iso_or_date>:lead:<minutes>:<channel>`
  - General announcement: `announcement:<announcement_slug>`
  - System notification: `system:<event_slug>:<entity_id_or_date>`
- **Duplicate prevention at two layers:**
  1. `scheduled_reminders_active_dedupe_idx` prevents scheduling duplicate active or delivered reminders for the same `(user_id, dedupe_key)` while allowing intentional rescheduling after cancellation or permanent failure.
  2. `notifications_user_dedupe_key_idx` prevents duplicate notifications (even after soft deletion), so retried deliveries remain idempotent when forwarding the same `dedupe_key`.
- **Worker / delivery model (future phase):**
  - A trusted server-side job (e.g., Supabase Edge Function / backend cron holding `service_role` strictly on the server — never in frontend code) polls `scheduled_reminders_due_queue_idx` using `FOR UPDATE SKIP LOCKED`, respects `notification_preferences` (category toggles, quiet hours, `timezone`), inserts into `public.notifications` with `ON CONFLICT DO NOTHING`, and updates `scheduled_reminders` (`delivery_status`, `notification_id`, `attempt_count`, `last_attempt_at`, `next_retry_at`, `last_error`).
- **Broadcast announcements & system notices:**
  - Kept strictly per-user inside `public.notifications` so RLS never exposes cross-user rows. A future server-side fan-out job can materialize broadcast announcements into per-user rows using `dedupe_key`.

---

## 7. How to Apply the Migration

1. Open **Supabase Dashboard → SQL Editor**.
2. Confirm migrations `0001` through `0006` have been applied and verified.
3. Paste the full contents of `supabase/migrations/0007_notifications.sql` into a new query and click **Run**.
4. Verify all 3 tables appear under **Table Editor** with **RLS enabled**.
5. Verify all 3 views appear under **Database → Views**.

---

## 8. Verification SQL Queries

Run these read-only queries in **Supabase Dashboard → SQL Editor** after applying `0007_notifications.sql`:

```sql
-- 1. Confirm tables, RLS status, and views exist
select
  c.relname as object_name,
  c.relkind as object_type,
  c.relrowsecurity as rls_enabled,
  c.reloptions
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'notification_preferences',
    'notifications',
    'scheduled_reminders',
    'notifications_feed',
    'notification_summary',
    'scheduled_reminders_overview'
  )
order by c.relkind, c.relname;

-- 2. Inspect RLS policies on all 3 new tables
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('notification_preferences', 'notifications', 'scheduled_reminders')
order by tablename, cmd, policyname;

-- 3. Inspect constraints on all 3 new tables
select
  c.relname as table_name,
  con.conname,
  con.contype,
  pg_get_constraintdef(con.oid) as definition
from pg_constraint con
join pg_class c on c.oid = con.conrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('notification_preferences', 'notifications', 'scheduled_reminders')
order by c.relname, con.contype, con.conname;

-- 4. Inspect triggers on all 3 new tables
select
  c.relname as table_name,
  t.tgname,
  pg_get_triggerdef(t.oid) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('notification_preferences', 'notifications', 'scheduled_reminders')
  and not t.tgisinternal
order by c.relname, t.tgname;

-- 5. Confirm zero SECURITY DEFINER functions introduced
select p.proname, p.prosecdef, p.proconfig
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'validate_notification_entity_links',
    'guard_notification_preferences_owner',
    'sync_notification_lifecycle',
    'sync_scheduled_reminder_status'
  )
order by p.proname;

-- 6. Confirm zero grants to anon/public on all 6 new objects
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'notification_preferences',
    'notifications',
    'scheduled_reminders',
    'notifications_feed',
    'notification_summary',
    'scheduled_reminders_overview'
  )
  and grantee in ('anon', 'public');

-- 7. Inspect indexes on all 3 new tables
select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('notification_preferences', 'notifications', 'scheduled_reminders')
order by tablename, indexname;
```

### Functional Behavior Checklist (authenticated test user)
- Inserting `notification_preferences` with default values succeeds; enabling `quiet_hours_enabled` with missing or equal start/end times fails with `23514`.
- Inserting a `notifications` row with `status = 'unread'` keeps `read_at`, `archived_at`, and `deleted_at` `NULL`.
- Updating `status` through `unread` → `read` → `archived` → `deleted` → `unread` keeps timestamps consistent automatically.
- Inserting a `notifications` row with two entity IDs (e.g., both `assignment_id` and `exam_id`) fails with `23514`.
- Inserting a `notifications` row with `action_url = 'javascript:alert(1)'` or `'//evil.com'` fails with `23514`.
- Inserting duplicate `(user_id, dedupe_key)` into `notifications` fails with `23505` (including after soft delete).
- Inserting duplicate active/delivered `(user_id, dedupe_key)` into `scheduled_reminders` fails with `23505`, while inserting a fresh row after cancelling the earlier one succeeds.
- Deleting a referenced assignment, exam, goal, or session clears only that FK column to `NULL` while preserving the notification/reminder row.
- Cross-user reference attempts and anonymous access fail cleanly via RLS and trigger validation.

---

## 9. Limitations & Next Steps

- **No automatic delivery daemon yet:** Phase 4D.1 builds the database schema only. Automated scheduling/delivery (Edge Function, backend cron, or email provider integration) and frontend UI belong to later phases.
- **No modifications to `assignments` or `study_sessions`:** Because those tables lack `UNIQUE (id, user_id)` in migrations `0002`/`0005`, owner integrity on `assignment_id` and `study_session_id` is enforced by RLS + `validate_notification_entity_links()` rather than composite FKs.
- **UTC timestamp evaluation:** `scheduled_reminders_overview.is_due` compares against `timezone('utc', now())`; user-facing UI and schedulers should convert timestamps using `notification_preferences.timezone` or browser local time.
- **Rollout note:** Do not start frontend development until `0007_notifications.sql` has been reviewed, applied, and verified in Supabase.

---

## 10. Rollback Considerations

Only run the rollback below if you need to completely remove Phase 4D.1 objects (**permanently deletes all notification preferences, notifications, and scheduled reminders**):

```sql
begin;
drop view if exists public.scheduled_reminders_overview;
drop view if exists public.notification_summary;
drop view if exists public.notifications_feed;
drop table if exists public.scheduled_reminders;
drop table if exists public.notifications;
drop table if exists public.notification_preferences;
drop function if exists public.sync_scheduled_reminder_status();
drop function if exists public.sync_notification_lifecycle();
drop function if exists public.guard_notification_preferences_owner();
drop function if exists public.validate_notification_entity_links();
commit;
```

Migrations `0001`–`0006` and all existing tables/data are completely unaffected by this rollback.

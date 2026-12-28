# StudentOS — Phase 4A: Exam Preparation Database Schema

This document describes the database foundation created in `supabase/migrations/0003_exam_preparation.sql`.

**Migration status:** Prepared locally only. It has **not** been applied to the live Supabase project yet.

---

## 1. Prerequisites

Apply these migrations in order before running `0003_exam_preparation.sql`:

1. `supabase/migrations/0001_studentos_phase1.sql` — creates `public.handle_updated_at()`, `public.profiles`, `public.user_preferences`.
2. `supabase/migrations/0002_academic_management.sql` — creates `public.academic_groups`, `public.subjects` (with `UNIQUE (id, user_id)`), and `public.assignments`.

The migration begins with a prerequisite guard checking for `public.handle_updated_at()` and `public.subjects`, and executes inside a single `BEGIN ... COMMIT` transaction. It does **not** recreate `handle_updated_at()` or modify any existing tables.

---

## 2. Table Purposes & Relationships

```
auth.users (1) ──< public.subjects (N) [existing]
                        │
                        ├──< public.exams (N)                   [optional subject_id; ON DELETE SET NULL (subject_id)]
                        │         │
                        │         └──< public.exam_syllabus_topics (N) [ON DELETE CASCADE]
                        │                   │
                        └──< public.syllabus_topics (N)         [required subject_id; ON DELETE RESTRICT]
                                  │         │
                                  │         └──< (self) parent_topic_id [ON DELETE SET NULL (parent_topic_id)]
                                  └─────────┘ (many-to-many via exam_syllabus_topics; ON DELETE CASCADE)
```

---

## 3. Table Specifications

### 3.1 `public.exams`
Stores examinations scheduled, completed, or cancelled by an authenticated student.

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `subject_id` | `uuid` | Yes | `null` | Composite FK `(subject_id, user_id)` → `public.subjects(id, user_id)` (`ON DELETE SET NULL (subject_id)`) |
| `title` | `text` | No | — | Trimmed length 1–200 |
| `exam_type` | `text` | No | `'other'` | `midterm`, `final`, `quiz`, `practical`, `oral`, `other` |
| `exam_date` | `date` | No | — | Calendar date (avoids timezone-shift bugs) |
| `start_time` | `time` | Yes | `null` | Optional start time |
| `end_time` | `time` | Yes | `null` | Requires `start_time IS NOT NULL`; must be `> start_time` |
| `location` | `text` | Yes | `null` | Trimmed length 1–200 when non-null |
| `description` | `text` | Yes | `null` | Max length 4000 |
| `status` | `text` | No | `'scheduled'` | `scheduled`, `completed`, `cancelled` |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Immutable creation time |
| `updated_at` | `timestamptz` | No | `timezone('utc', now())` | Maintained by `public.handle_updated_at()` trigger |

Additional constraints:
- `UNIQUE (id, user_id)` to support owner-scoped composite foreign keys.
- `exams_end_time_requires_start_check`: disallows setting `end_time` without `start_time`.
- `exams_time_range_check`: requires `end_time > start_time` when both are provided.

---

### 3.2 `public.syllabus_topics`
Stores hierarchical syllabus topics and subtopics belonging to a required subject.

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `subject_id` | `uuid` | No | — | Composite FK `(subject_id, user_id)` → `public.subjects(id, user_id)` (`ON DELETE RESTRICT`) |
| `parent_topic_id` | `uuid` | Yes | `null` | Composite FK `(parent_topic_id, user_id, subject_id)` → `public.syllabus_topics(id, user_id, subject_id)` (`ON DELETE SET NULL (parent_topic_id)`) |
| `title` | `text` | No | — | Trimmed length 1–200 |
| `description` | `text` | Yes | `null` | Max length 2000 |
| `difficulty` | `text` | No | `'medium'` | `easy`, `medium`, `hard` |
| `status` | `text` | No | `'not_started'` | `not_started`, `in_progress`, `revised`, `mastered` |
| `estimated_minutes` | `integer` | Yes | `null` | `1` to `1440` (up to 24 hours) when provided |
| `sort_order` | `integer` | No | `0` | `>= 0` |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Immutable creation time |
| `updated_at` | `timestamptz` | No | `timezone('utc', now())` | Maintained by `public.handle_updated_at()` trigger |

Additional constraints & triggers:
- `UNIQUE (id, user_id)` for junction table owner-scoped FKs.
- `UNIQUE (id, user_id, subject_id)` so parent topics are guaranteed to share **both** `user_id` and `subject_id`.
- `syllabus_topics_no_self_parent_check`: prevents `parent_topic_id = id`.
- `check_syllabus_topic_cycle` trigger (`public.prevent_syllabus_topic_cycle()`): uses a recursive CTE with a `visited` array guard to prevent arbitrary multi-hop circular chains (`A → B → A`, `A → B → C → A`, etc.) and enforces a maximum nesting depth of 64 levels.

---

### 3.3 `public.exam_syllabus_topics`
Many-to-many junction table associating exams with the syllabus topics relevant to them.

| Column | Type | Nullable | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | No | — | FK → `auth.users(id)` (`ON DELETE CASCADE`) |
| `exam_id` | `uuid` | No | — | Composite FK `(exam_id, user_id)` → `public.exams(id, user_id)` (`ON DELETE CASCADE`) |
| `topic_id` | `uuid` | No | — | Composite FK `(topic_id, user_id)` → `public.syllabus_topics(id, user_id)` (`ON DELETE CASCADE`) |
| `created_at` | `timestamptz` | No | `timezone('utc', now())` | Link creation time |

Additional constraints & triggers:
- `UNIQUE (exam_id, topic_id)` prevents duplicate exam-topic links.
- `check_exam_syllabus_topic_subject` trigger (`public.validate_exam_syllabus_topic_subject()`): locks both referenced rows `FOR SHARE` and verifies `exams.subject_id IS NOT NULL` and `exams.subject_id = syllabus_topics.subject_id` (matching `user_id`).
- `check_exam_subject_change_topics` trigger on `public.exams`: rejects changing or clearing `exams.subject_id` while `exam_syllabus_topics` rows reference that exam.
- `check_topic_subject_change_exams` trigger on `public.syllabus_topics`: rejects changing `syllabus_topics.subject_id` while `exam_syllabus_topics` rows reference that topic.

---

## 4. Foreign-Key & Deletion Behavior

| Action | Behavior | Rationale |
| --- | --- | --- |
| Delete a `subject` with **exams only** | `exams.subject_id` is set to `NULL` (`ON DELETE SET NULL (subject_id)`); exam rows and `user_id` are preserved. | Matches `public.assignments` behavior and preserves exam history. |
| Delete a `subject` with **syllabus topics** | Blocked (`ON DELETE RESTRICT`). | `syllabus_topics.subject_id` is required (`NOT NULL`). Blocking prevents silent deletion of syllabus study progress; users must delete topics intentionally or archive the subject (`is_archived = true`). |
| Delete a parent `syllabus_topic` | Child subtopics have `parent_topic_id` set to `NULL` (`ON DELETE SET NULL (parent_topic_id)`); child topics remain under the same `subject_id` and `user_id`. | Prevents accidental cascading deletion of an entire subtopic tree. |
| Delete an `exam` | Removes matching rows in `public.exam_syllabus_topics` (`ON DELETE CASCADE`). Syllabus topics remain intact. | Cleans up orphan junction records safely. |
| Delete a `syllabus_topic` | Removes matching rows in `public.exam_syllabus_topics` (`ON DELETE CASCADE`). Exams remain intact. | Cleans up orphan junction records safely. |
| Delete an `auth.users` account | Cascades to `exams`, `syllabus_topics`, and `exam_syllabus_topics` (`ON DELETE CASCADE`). | Consistent with Phases 1 and 3A. |

---

## 5. RLS Security Design

All three tables enforce defense-in-depth owner isolation:

1. **RLS enabled:** `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on `exams`, `syllabus_topics`, and `exam_syllabus_topics`.
2. **Least-privilege grants:** `REVOKE ALL ON TABLE ... FROM public, anon;` and `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ... TO authenticated;`.
3. **Owner-scoped policies (`to authenticated`):**
   - `SELECT`: `using (auth.uid() = user_id)`
   - `INSERT`: `with check (auth.uid() = user_id AND <referenced rows belong to auth.uid()>)`
   - `UPDATE`: `using (auth.uid() = user_id)` and `with check (auth.uid() = user_id AND <referenced rows belong to auth.uid()>)`
   - `DELETE`: `using (auth.uid() = user_id)`
4. **Cross-tenant link prevention at the FK layer:** Every foreign key includes `user_id` so even privileged SQL cannot accidentally link one user's exam/topic to another user's subject, parent topic, or exam.
5. **Service-layer convention (for future Phase 4B):** Future services must derive `user_id` strictly from `supabase.auth.getUser()` and never trust frontend-supplied `user_id`.

---

## 6. Design Decisions & Limitations

- **Why `exam_date` (`DATE`) + optional `start_time`/`end_time` (`TIME`) instead of `timestamptz`?** Exams happen on a calendar day regardless of the student's current timezone when viewing the app. Storing `DATE` prevents exams from shifting across days if a student travels or changes browser timezone.
- **Why trigger-based same-subject enforcement on `exam_syllabus_topics`?** Avoiding a denormalized `subject_id` column on the junction table prevents contradictory redundant state while still enforcing the invariant reliably via `FOR SHARE` row locks on both `exams` and `syllabus_topics` plus a `BEFORE UPDATE OF subject_id` guard on `exams`. Because a subject with syllabus topics cannot be deleted (`ON DELETE RESTRICT`), `ON DELETE SET NULL (subject_id)` on `exams` only ever runs when zero topics (and therefore zero links) exist for that subject.
- **Trigger `security invoker`:** All validation triggers run with caller privileges (`security invoker`, default) and locked `search_path = public`. Because RLS restricts reads to `auth.uid() = user_id`, recursive ancestor checks can only inspect the authenticated owner's own topics.
- **No midnight-crossing exams:** `end_time > start_time` assumes an exam starts and ends on the same `exam_date`.
- **PostgreSQL 15+ required:** Column-scoped `ON DELETE SET NULL (subject_id)` and `ON DELETE SET NULL (parent_topic_id)` require PostgreSQL 15+ (standard on current Supabase projects).

---

## 7. How to Apply the Migration

1. Open your **Supabase Dashboard** → **SQL Editor**.
2. Confirm migrations `0001_studentos_phase1.sql` and `0002_academic_management.sql` have already been executed.
3. Create a new SQL query, paste the full contents of `supabase/migrations/0003_exam_preparation.sql`, and click **Run**.
4. Verify in **Table Editor** that `public.exams`, `public.syllabus_topics`, and `public.exam_syllabus_topics` exist with **RLS enabled**.
5. Run the manual verification checks below before building Phase 4B UI.

---

## 8. Recommended Manual Verification After Applying

- Confirm anonymous (`anon`) `SELECT`, `INSERT`, `UPDATE`, `DELETE` are denied (`401 / 42501`) on all three tables.
- Confirm an authenticated user can create an exam with and without a subject, and that `end_time` without `start_time` or `end_time <= start_time` is rejected.
- Confirm creating a parent topic and nested subtopic succeeds, while self-parenting (`parent_topic_id = id`), cross-subject parenting, and circular chains (`A → B → A`) are rejected with `23514`.
- Confirm linking an exam and a syllabus topic from the same subject succeeds, linking across different subjects or to a subject-less exam is rejected, and duplicate links are rejected.
- Confirm deleting a subject with only an exam sets `exams.subject_id = NULL` and preserves the exam.
- Confirm deleting a subject that has syllabus topics is blocked by `ON DELETE RESTRICT`.
- Confirm deleting a parent topic keeps child subtopics with `parent_topic_id = NULL`.
- Confirm deleting an exam or a topic removes only its rows in `exam_syllabus_topics`.
- Confirm a second user cannot read, update, delete, or reference the first user's records.

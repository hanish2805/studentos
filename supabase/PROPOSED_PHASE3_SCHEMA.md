# Proposed Database Schema for Future StudentOS Phases

> **Status:** Documentation only. **Do not execute** until Phase 3+ module development begins.
> Existing Phase 1 tables (`public.profiles`, `public.user_preferences`) and all existing RLS policies remain untouched.

## Currently Live Tables (Phase 1 / Phase 2)

- **`public.profiles`** — `id`, `full_name`, `email`, `college_name`, `course_or_department`, `year_of_study`, `created_at`, `updated_at` (RLS: `auth.uid() = id`).
- **`public.user_preferences`** — `user_id`, `theme`, `email_notifications`, `created_at`, `updated_at` (RLS: `auth.uid() = user_id`).

## Proposed Tables for Dashboard Metrics & Future Modules

### 1. Academic Management (`courses`, `assignments`, `schedule_events`, `study_sessions`)

- **`public.courses`**: `id uuid PK`, `user_id uuid FK -> auth.users(id)`, `code text`, `title text`, `instructor text`, `color text`, `semester text`, `created_at timestamptz`.
  - RLS: owner-only (`auth.uid() = user_id`).
- **`public.assignments`**: `id uuid PK`, `user_id uuid FK -> auth.users(id)`, `course_id uuid FK -> public.courses(id) null`, `title text`, `description text`, `due_at timestamptz`, `priority text check in ('low','medium','high')`, `status text check in ('pending','in_progress','completed')`, `created_at timestamptz`, `updated_at timestamptz`.
  - Powers: **Pending Assignments** card and **Upcoming Deadlines** list.
  - RLS: owner-only (`auth.uid() = user_id`).
- **`public.schedule_events`**: `id uuid PK`, `user_id uuid FK -> auth.users(id)`, `course_id uuid FK -> public.courses(id) null`, `title text`, `event_type text check in ('lecture','lab','study_block','meeting','other')`, `starts_at timestamptz`, `ends_at timestamptz`, `location text`.
  - Powers: **Today's Schedule**.
  - RLS: owner-only (`auth.uid() = user_id`).
- **`public.study_sessions`**: `id uuid PK`, `user_id uuid FK -> auth.users(id)`, `course_id uuid FK -> public.courses(id) null`, `started_at timestamptz`, `ended_at timestamptz`, `duration_minutes integer check (> 0)`, `notes text`.
  - Powers: **Study Progress** card and **Study Activity** weekly chart.
  - RLS: owner-only (`auth.uid() = user_id`).

### 2. Exam Preparation (`exams`)

- **`public.exams`**: `id uuid PK`, `user_id uuid FK -> auth.users(id)`, `course_id uuid FK -> public.courses(id) null`, `title text`, `exam_date timestamptz`, `room text`, `syllabus_notes text`, `readiness_percent integer check (between 0 and 100)`.
  - Powers: **Upcoming Exams** card.
  - RLS: owner-only (`auth.uid() = user_id`).

### 3. Project Collaboration (`projects`, `project_members`)

- **`public.projects`**: `id uuid PK`, `owner_id uuid FK -> auth.users(id)`, `title text`, `description text`, `status text check in ('active','completed','archived')`, `due_at timestamptz`, `created_at timestamptz`.
  - Powers: **Active Projects** card.
- **`public.project_members`**: `project_id uuid FK -> public.projects(id)`, `user_id uuid FK -> auth.users(id)`, `role text check in ('owner','editor','viewer')`, `joined_at timestamptz`, primary key `(project_id, user_id)`.
  - RLS: accessible strictly to project members (`exists (select 1 from public.project_members where project_id = id and user_id = auth.uid())`).

### 4. Programming Learning Hub (`programming_logs`)

- **`public.programming_logs`**: `id uuid PK`, `user_id uuid FK -> auth.users(id)`, `language text`, `topic text`, `title text`, `notes text`, `code_snippet text`, `solved boolean default false`, `created_at timestamptz`.
  - RLS: owner-only (`auth.uid() = user_id`).

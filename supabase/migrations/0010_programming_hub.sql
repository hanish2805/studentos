-- =============================================================================
-- StudentOS — Migration 0010: Programming Hub (Languages, Learning Topics,
-- Topic Progress, Practice Problems, Code Snippets, Practice Logs)
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Prerequisites:
--   1. supabase/migrations/0001_studentos_phase1.sql (creates public.handle_updated_at())
--
-- Objects created:
--   Catalog tables (read-only for authenticated users):
--     1. public.programming_languages
--     2. public.programming_topics
--     3. public.programming_problems
--
--   User-owned tables (strict auth.uid() = user_id RLS):
--     4. public.programming_topic_progress
--     5. public.code_snippets
--     6. public.coding_practice_logs
--
-- Safety & design notes:
--   - Wrapped in a single transaction (BEGIN ... COMMIT) for atomic execution.
--   - Additive and idempotent (CREATE TABLE IF NOT EXISTS, ON CONFLICT DO NOTHING).
--   - Does NOT drop, truncate, or modify any table or data from migrations 0001–0009.
--   - Zero SECURITY DEFINER functions or views. All triggers run as SECURITY INVOKER
--     with locked SET search_path = public.
--   - Explicitly qualifies all target-table columns inside RLS policies and uses
--     separate SELECT / INSERT / UPDATE / DELETE policies matching StudentOS
--     conventions (migrations 0001–0007).
--   - Matches src/types/database.ts and src/services/programmingService.ts.
-- =============================================================================

begin;

create extension if not exists "pgcrypto";

-- Verify required prerequisite objects exist before proceeding.
do $$
begin
  if to_regprocedure('public.handle_updated_at()') is null then
    raise exception 'Missing prerequisite function public.handle_updated_at(). Apply 0001_studentos_phase1.sql first.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Catalog Tables (read-only for authenticated users)
-- -----------------------------------------------------------------------------

create table if not exists public.programming_languages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$' and char_length(slug) <= 40),
  name text not null check (char_length(trim(name)) between 1 and 60),
  description text check (description is null or char_length(description) <= 400),
  file_extension text not null default 'txt' check (char_length(file_extension) <= 12),
  execution_mode text not null default 'guided' check (execution_mode in ('browser_js', 'guided')),
  accent_color text check (accent_color is null or accent_color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists programming_languages_active_sort_idx
  on public.programming_languages (is_active, sort_order);

create table if not exists public.programming_topics (
  id uuid primary key default gen_random_uuid(),
  language_id uuid not null references public.programming_languages (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$' and char_length(slug) <= 80),
  title text not null check (char_length(trim(title)) between 2 and 140),
  category text not null check (char_length(trim(category)) between 2 and 80),
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  description text not null check (char_length(description) <= 600),
  content text not null,
  code_examples jsonb not null default '[]'::jsonb check (jsonb_typeof(code_examples) = 'array'),
  step_by_step jsonb not null default '[]'::jsonb check (jsonb_typeof(step_by_step) = 'array'),
  estimated_minutes integer not null default 15 check (estimated_minutes between 1 and 360),
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  constraint programming_topics_lang_slug_unique unique (language_id, slug)
);

create index if not exists programming_topics_lang_diff_idx
  on public.programming_topics (language_id, difficulty, sort_order);
create index if not exists programming_topics_category_idx
  on public.programming_topics (category, sort_order);

create table if not exists public.programming_problems (
  id uuid primary key default gen_random_uuid(),
  language_id uuid not null references public.programming_languages (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$' and char_length(slug) <= 80),
  title text not null check (char_length(trim(title)) between 2 and 140),
  category text not null check (char_length(trim(category)) between 2 and 80),
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  description text not null,
  examples jsonb not null default '[]'::jsonb check (jsonb_typeof(examples) = 'array'),
  constraints jsonb not null default '[]'::jsonb check (jsonb_typeof(constraints) = 'array'),
  sample_test_cases jsonb not null default '[]'::jsonb check (jsonb_typeof(sample_test_cases) = 'array'),
  starter_code text not null default '',
  function_name text check (function_name is null or function_name ~ '^[a-zA-Z_][a-zA-Z0-9_]*$'),
  hint text check (hint is null or char_length(hint) <= 1000),
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  constraint programming_problems_lang_slug_unique unique (language_id, slug)
);

create index if not exists programming_problems_lang_diff_idx
  on public.programming_problems (language_id, difficulty, sort_order);
create index if not exists programming_problems_category_idx
  on public.programming_problems (category, sort_order);

-- -----------------------------------------------------------------------------
-- 2. User-Owned Progress, Snippets, and Practice Log Tables
-- -----------------------------------------------------------------------------

create table if not exists public.programming_topic_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  topic_id uuid not null references public.programming_topics (id) on delete cascade,
  is_completed boolean not null default false,
  completed_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint programming_topic_progress_user_topic_unique unique (user_id, topic_id)
);

create index if not exists programming_topic_progress_user_idx
  on public.programming_topic_progress (user_id, is_completed);
create index if not exists programming_topic_progress_topic_idx
  on public.programming_topic_progress (topic_id);

create table if not exists public.code_snippets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  language_id uuid references public.programming_languages (id) on delete set null,
  topic_id uuid references public.programming_topics (id) on delete set null,
  title text not null check (char_length(trim(title)) between 2 and 140),
  description text check (description is null or char_length(description) <= 600),
  code text not null check (char_length(code) between 1 and 20000),
  tags text[] not null default '{}'::text[] check (cardinality(tags) <= 12),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists code_snippets_user_updated_idx
  on public.code_snippets (user_id, updated_at desc);
create index if not exists code_snippets_user_lang_idx
  on public.code_snippets (user_id, language_id)
  where language_id is not null;
create index if not exists code_snippets_user_topic_idx
  on public.code_snippets (user_id, topic_id)
  where topic_id is not null;
create index if not exists code_snippets_tags_gin_idx
  on public.code_snippets using gin (tags);

create table if not exists public.coding_practice_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  language_id uuid not null references public.programming_languages (id) on delete cascade,
  problem_id uuid references public.programming_problems (id) on delete set null,
  problem_title text not null check (char_length(trim(problem_title)) between 2 and 160),
  difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced')),
  status text not null check (status in ('attempted', 'solved', 'needs_review')),
  submitted_code text check (submitted_code is null or char_length(submitted_code) <= 20000),
  passed_tests integer not null default 0 check (passed_tests >= 0),
  total_tests integer not null default 0 check (total_tests >= 0 and total_tests >= passed_tests),
  duration_minutes integer check (duration_minutes is null or (duration_minutes between 1 and 600)),
  notes text check (notes is null or char_length(notes) <= 2000),
  practiced_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists coding_practice_logs_user_practiced_idx
  on public.coding_practice_logs (user_id, practiced_at desc);
create index if not exists coding_practice_logs_user_problem_idx
  on public.coding_practice_logs (user_id, problem_id, status)
  where problem_id is not null;
create index if not exists coding_practice_logs_user_lang_idx
  on public.coding_practice_logs (user_id, language_id, practiced_at desc);

-- -----------------------------------------------------------------------------
-- 3. Integrity & Updated-at Triggers (SECURITY INVOKER)
-- -----------------------------------------------------------------------------

create or replace function public.sync_programming_topic_progress()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'Cannot reassign ownership of topic progress.'
        using errcode = '23514';
    end if;
    if new.topic_id is distinct from old.topic_id then
      raise exception 'Cannot change the topic of an existing progress record.'
        using errcode = '23514';
    end if;
  end if;

  if new.is_completed then
    new.completed_at := coalesce(new.completed_at, timezone('utc', now()));
  else
    new.completed_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists check_programming_topic_progress on public.programming_topic_progress;
create trigger check_programming_topic_progress
  before insert or update on public.programming_topic_progress
  for each row
  execute procedure public.sync_programming_topic_progress();

drop trigger if exists set_programming_topic_progress_updated_at on public.programming_topic_progress;
create trigger set_programming_topic_progress_updated_at
  before update on public.programming_topic_progress
  for each row
  execute procedure public.handle_updated_at();

create or replace function public.protect_code_snippet_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'Cannot reassign ownership of a code snippet.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_code_snippet_owner on public.code_snippets;
create trigger guard_code_snippet_owner
  before update on public.code_snippets
  for each row
  execute procedure public.protect_code_snippet_owner();

drop trigger if exists set_code_snippets_updated_at on public.code_snippets;
create trigger set_code_snippets_updated_at
  before update on public.code_snippets
  for each row
  execute procedure public.handle_updated_at();

create or replace function public.validate_coding_practice_log()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_problem_lang_id uuid;
begin
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'Cannot reassign ownership of a practice log.'
      using errcode = '23514';
  end if;

  if new.problem_id is not null then
    select p.language_id
      into v_problem_lang_id
      from public.programming_problems p
     where p.id = new.problem_id;

    if not found then
      raise exception 'Referenced practice problem was not found.'
        using errcode = '23503';
    end if;

    if v_problem_lang_id <> new.language_id then
      raise exception 'Practice log language does not match the referenced problem language.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists check_coding_practice_log on public.coding_practice_logs;
create trigger check_coding_practice_log
  before insert or update on public.coding_practice_logs
  for each row
  execute procedure public.validate_coding_practice_log();

-- -----------------------------------------------------------------------------
-- 4. Row Level Security & Least-Privilege Grants
-- -----------------------------------------------------------------------------

alter table public.programming_languages enable row level security;
alter table public.programming_topics enable row level security;
alter table public.programming_problems enable row level security;
alter table public.programming_topic_progress enable row level security;
alter table public.code_snippets enable row level security;
alter table public.coding_practice_logs enable row level security;

-- Catalog tables: read-only for authenticated users (no anon access)
revoke all on table public.programming_languages from public, anon, authenticated;
grant select on table public.programming_languages to authenticated;
drop policy if exists "Authenticated users can read programming languages" on public.programming_languages;
create policy "Authenticated users can read programming languages"
  on public.programming_languages
  for select
  to authenticated
  using (programming_languages.is_active = true);

revoke all on table public.programming_topics from public, anon, authenticated;
grant select on table public.programming_topics to authenticated;
drop policy if exists "Authenticated users can read programming topics" on public.programming_topics;
create policy "Authenticated users can read programming topics"
  on public.programming_topics
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.programming_languages l
       where l.id = programming_topics.language_id
         and l.is_active = true
    )
  );

revoke all on table public.programming_problems from public, anon, authenticated;
grant select on table public.programming_problems to authenticated;
drop policy if exists "Authenticated users can read programming problems" on public.programming_problems;
create policy "Authenticated users can read programming problems"
  on public.programming_problems
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.programming_languages l
       where l.id = programming_problems.language_id
         and l.is_active = true
    )
  );

-- programming_topic_progress: strict owner-scoped CRUD
revoke all on table public.programming_topic_progress from public, anon;
grant select, insert, update, delete on table public.programming_topic_progress to authenticated;
drop policy if exists "Users manage their own topic progress" on public.programming_topic_progress;
drop policy if exists "Users can read their own topic progress" on public.programming_topic_progress;
drop policy if exists "Users can insert their own topic progress" on public.programming_topic_progress;
drop policy if exists "Users can update their own topic progress" on public.programming_topic_progress;
drop policy if exists "Users can delete their own topic progress" on public.programming_topic_progress;

create policy "Users can read their own topic progress"
  on public.programming_topic_progress
  for select
  to authenticated
  using (auth.uid() = programming_topic_progress.user_id);

create policy "Users can insert their own topic progress"
  on public.programming_topic_progress
  for insert
  to authenticated
  with check (auth.uid() = programming_topic_progress.user_id);

create policy "Users can update their own topic progress"
  on public.programming_topic_progress
  for update
  to authenticated
  using (auth.uid() = programming_topic_progress.user_id)
  with check (auth.uid() = programming_topic_progress.user_id);

create policy "Users can delete their own topic progress"
  on public.programming_topic_progress
  for delete
  to authenticated
  using (auth.uid() = programming_topic_progress.user_id);

-- code_snippets: strict owner-scoped CRUD
revoke all on table public.code_snippets from public, anon;
grant select, insert, update, delete on table public.code_snippets to authenticated;
drop policy if exists "Users manage their own code snippets" on public.code_snippets;
drop policy if exists "Users can read their own code snippets" on public.code_snippets;
drop policy if exists "Users can insert their own code snippets" on public.code_snippets;
drop policy if exists "Users can update their own code snippets" on public.code_snippets;
drop policy if exists "Users can delete their own code snippets" on public.code_snippets;

create policy "Users can read their own code snippets"
  on public.code_snippets
  for select
  to authenticated
  using (auth.uid() = code_snippets.user_id);

create policy "Users can insert their own code snippets"
  on public.code_snippets
  for insert
  to authenticated
  with check (auth.uid() = code_snippets.user_id);

create policy "Users can update their own code snippets"
  on public.code_snippets
  for update
  to authenticated
  using (auth.uid() = code_snippets.user_id)
  with check (auth.uid() = code_snippets.user_id);

create policy "Users can delete their own code snippets"
  on public.code_snippets
  for delete
  to authenticated
  using (auth.uid() = code_snippets.user_id);

-- coding_practice_logs: strict owner-scoped CRUD
revoke all on table public.coding_practice_logs from public, anon;
grant select, insert, update, delete on table public.coding_practice_logs to authenticated;
drop policy if exists "Users manage their own practice logs" on public.coding_practice_logs;
drop policy if exists "Users can read their own practice logs" on public.coding_practice_logs;
drop policy if exists "Users can insert their own practice logs" on public.coding_practice_logs;
drop policy if exists "Users can update their own practice logs" on public.coding_practice_logs;
drop policy if exists "Users can delete their own practice logs" on public.coding_practice_logs;

create policy "Users can read their own practice logs"
  on public.coding_practice_logs
  for select
  to authenticated
  using (auth.uid() = coding_practice_logs.user_id);

create policy "Users can insert their own practice logs"
  on public.coding_practice_logs
  for insert
  to authenticated
  with check (auth.uid() = coding_practice_logs.user_id);

create policy "Users can update their own practice logs"
  on public.coding_practice_logs
  for update
  to authenticated
  using (auth.uid() = coding_practice_logs.user_id)
  with check (auth.uid() = coding_practice_logs.user_id);

create policy "Users can delete their own practice logs"
  on public.coding_practice_logs
  for delete
  to authenticated
  using (auth.uid() = coding_practice_logs.user_id);

-- -----------------------------------------------------------------------------
-- 5. Idempotent Starter Catalog Seed (no mock user data)
-- -----------------------------------------------------------------------------

insert into public.programming_languages (slug, name, description, file_extension, execution_mode, accent_color, sort_order)
values
  ('javascript', 'JavaScript', 'Run code directly inside a sandboxed browser worker while mastering modern ES syntax, arrays, and algorithms.', 'js', 'browser_js', '#ca8a04', 1),
  ('python', 'Python', 'Clean syntax for data structures, scripting, problem solving, and foundational machine learning coursework.', 'py', 'guided', '#2563eb', 2),
  ('java', 'Java', 'Object-oriented programming, strong typing, collections, and classic university CS fundamentals.', 'java', 'guided', '#dc2626', 3),
  ('sql', 'SQL', 'Relational modeling, joins, aggregations, window functions, and query optimization for database systems.', 'sql', 'guided', '#0d9488', 4)
on conflict (slug) do nothing;

-- Learning Topics
with langs as (select id, slug from public.programming_languages)
insert into public.programming_topics (
  language_id, slug, title, category, difficulty, description, content, code_examples, step_by_step, estimated_minutes, sort_order
)
values
  -- JavaScript
  (
    (select id from langs where slug = 'javascript'),
    'js-variables-arrays',
    'Variables, Arrays & Higher-Order Functions',
    'Core Syntax',
    'beginner',
    'Learn how const, let, map, filter, and reduce replace verbose loops with clear data transformations.',
    'Modern JavaScript favors immutable transformations over mutating arrays in place. Use const by default, let when a binding must be reassigned, and prefer map, filter, and reduce to express intent clearly when processing lists of records.',
    '[
      {"title": "Transforming scores", "code": "const scores = [72, 88, 95, 61, 84];\nconst passing = scores.filter((s) => s >= 75);\nconst average = passing.reduce((sum, s) => sum + s, 0) / passing.length;\nconsole.log(passing, average);", "explanation": "filter keeps only scores >= 75 without changing the original array, then reduce sums them to compute the average."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Choose the right declaration", "explanation": "Default to const so accidental reassignments fail early; switch to let only for loop counters or changing values."},
      {"step": 2, "title": "Filter before transforming", "explanation": "Reducing the dataset first avoids unnecessary work in subsequent map or reduce calls."},
      {"step": 3, "title": "Always pass an initial value to reduce", "explanation": "Passing 0 or {} prevents runtime errors when the input array happens to be empty."}
    ]'::jsonb,
    20,
    1
  ),
  (
    (select id from langs where slug = 'javascript'),
    'js-hash-maps-sets',
    'Hash Maps & Sets for O(1) Lookups',
    'Data Structures',
    'intermediate',
    'Use JavaScript Map and Set to eliminate nested O(n^2) loops when counting frequencies or finding pairs.',
    'Nested loops become slow quickly on large inputs. A Map stores key-value pairs with average O(1) lookup, while a Set tracks unique values. Both preserve insertion order and handle non-string keys cleanly.',
    '[
      {"title": "Frequency counter with Map", "code": "function countWords(words) {\n  const freq = new Map();\n  for (const w of words) {\n    freq.set(w, (freq.get(w) ?? 0) + 1);\n  }\n  return freq;\n}", "explanation": "Each word is visited once, yielding O(n) time complexity instead of scanning the array repeatedly."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Spot repeated inner scans", "explanation": "Whenever you call includes or indexOf inside a loop, consider converting the lookup list to a Set or Map."},
      {"step": 2, "title": "Store needed metadata as the value", "explanation": "For index-based problems like Two Sum, store the element value as the key and its index as the value."},
      {"step": 3, "title": "Check before inserting", "explanation": "Checking map.has(complement) before map.set(value, i) prevents reusing the same element twice."}
    ]'::jsonb,
    25,
    2
  ),
  (
    (select id from langs where slug = 'javascript'),
    'js-async-promises',
    'Promises, Async/Await & Error Handling',
    'Concurrency',
    'advanced',
    'Coordinate concurrent asynchronous work safely with async/await, Promise.all, and structured try/catch blocks.',
    'Async functions always return a Promise. Sequential awaits wait for each task one by one, whereas Promise.all launches independent requests concurrently and resolves when all succeed (or rejects on the first failure).',
    '[
      {"title": "Concurrent fetch with fallback handling", "code": "async function loadDashboard(tasks) {\n  const results = await Promise.allSettled(tasks);\n  return results\n    .filter((r) => r.status === ''fulfilled'')\n    .map((r) => r.value);\n}", "explanation": "Promise.allSettled waits for every promise without letting one failure cancel the others."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Avoid accidental waterfalls", "explanation": "Kick off independent async calls before awaiting them via Promise.all or Promise.allSettled."},
      {"step": 2, "title": "Handle rejections explicitly", "explanation": "Wrap awaited calls in try/catch and surface clear error messages to users."},
      {"step": 3, "title": "Keep functions cancellable", "explanation": "Pass AbortSignal when running fetch requests inside React effects to prevent stale updates."}
    ]'::jsonb,
    30,
    3
  ),
  -- Python
  (
    (select id from langs where slug = 'python'),
    'py-list-comprehensions',
    'Lists, Tuples & Comprehensions',
    'Core Syntax',
    'beginner',
    'Write concise, readable Python transformations using list comprehensions, slicing, and unpacking.',
    'List comprehensions combine iteration, optional filtering, and transformation into a single readable expression. Tuples represent fixed collections that can also serve as dictionary keys because they are immutable.',
    '[
      {"title": "Filtering and squaring even numbers", "code": "nums = [1, 2, 3, 4, 5, 6]\neven_squares = [n * n for n in nums if n % 2 == 0]\nprint(even_squares)  # [4, 16, 36]", "explanation": "The comprehension reads left-to-right: expression, loop, and optional filter condition."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Start with a standard loop", "explanation": "If a comprehension feels cramped, write the for loop first to verify the logic."},
      {"step": 2, "title": "Keep comprehensions focused", "explanation": "Limit nesting to one or two levels so teammates can read it at a glance."},
      {"step": 3, "title": "Use generators for huge sequences", "explanation": "Replace square brackets with parentheses to stream items lazily without allocating the whole list."}
    ]'::jsonb,
    20,
    1
  ),
  (
    (select id from langs where slug = 'python'),
    'py-dicts-collections',
    'Dictionaries & Collections Module',
    'Data Structures',
    'intermediate',
    'Leverage dict, Counter, defaultdict, and deque for expressive and fast algorithm implementations.',
    'Python standard library collections reduce boilerplate and prevent common bugs. Counter tallies items in one line, defaultdict eliminates manual key-existence checks, and deque offers O(1) appends and pops from both ends.',
    '[
      {"title": "Grouping anagrams with defaultdict", "code": "from collections import defaultdict\n\ndef group_anagrams(words):\n    groups = defaultdict(list)\n    for word in words:\n        key = ''.join(sorted(word))\n        groups[key].append(word)\n    return list(groups.values())", "explanation": "Every word with identical sorted characters maps to the same list automatically."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Pick the canonical key", "explanation": "Choose an immutable representation such as a sorted string or character-count tuple."},
      {"step": 2, "title": "Use deque for BFS queues", "explanation": "list.pop(0) is O(n) in Python, whereas deque.popleft() is O(1)."},
      {"step": 3, "title": "Inspect time complexity", "explanation": "Sorting a word of length k takes O(k log k); counting characters takes O(k)."}
    ]'::jsonb,
    25,
    2
  ),
  (
    (select id from langs where slug = 'python'),
    'py-dynamic-programming',
    'Memoization & Bottom-Up Dynamic Programming',
    'Algorithms',
    'advanced',
    'Turn exponential recursive solutions into polynomial-time algorithms using lru_cache and DP tables.',
    'Dynamic programming applies when a problem exhibits overlapping subproblems and optimal substructure. Top-down memoization caches recursive calls; bottom-up tabulation fills an array iteratively from base cases.',
    '[
      {"title": "Climbing stairs with bottom-up DP", "code": "def climb_stairs(n: int) -> int:\n    if n <= 2:\n        return n\n    prev, curr = 1, 2\n    for _ in range(3, n + 1):\n        prev, curr = curr, prev + curr\n    return curr", "explanation": "Only the previous two states are needed, achieving O(n) time and O(1) space."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Define the state clearly", "explanation": "State in one sentence what dp[i] represents before writing any loop."},
      {"step": 2, "title": "Identify base cases and recurrence", "explanation": "For climbing stairs, reaching step i comes from i - 1 or i - 2."},
      {"step": 3, "title": "Optimize memory if only recent states matter", "explanation": "When dp[i] depends only on dp[i-1] and dp[i-2], replace the array with two variables."}
    ]'::jsonb,
    35,
    3
  ),
  -- Java
  (
    (select id from langs where slug = 'java'),
    'java-oop-fundamentals',
    'Classes, Encapsulation & Interfaces',
    'Object-Oriented Design',
    'beginner',
    'Design clean Java classes using private fields, constructors, interfaces, and clear responsibility boundaries.',
    'Encapsulation hides internal state behind validated methods, while interfaces define contracts that multiple classes can fulfill. Favor composition and programming to an interface over deep inheritance chains.',
    '[
      {"title": "Clean interface and implementation", "code": "public interface Gradable {\n    double calculatePercent();\n}\n\npublic class Quiz implements Gradable {\n    private final int score;\n    private final int maxScore;\n    public Quiz(int score, int maxScore) {\n        this.score = score;\n        this.maxScore = maxScore;\n    }\n    public double calculatePercent() {\n        return maxScore == 0 ? 0.0 : (score * 100.0) / maxScore;\n    }\n}", "explanation": "Using final fields prevents accidental mutation after construction."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Keep fields private", "explanation": "Expose behavior through methods rather than letting callers mutate fields directly."},
      {"step": 2, "title": "Validate constructor invariants", "explanation": "Reject invalid states early with IllegalArgumentException."},
      {"step": 3, "title": "Use interfaces for pluggable behavior", "explanation": "Callers depending on Gradable work cleanly with quizzes, labs, and exams."}
    ]'::jsonb,
    25,
    1
  ),
  (
    (select id from langs where slug = 'java'),
    'java-collections-generics',
    'Java Collections & Generics',
    'Data Structures',
    'intermediate',
    'Master ArrayList, HashMap, HashSet, and PriorityQueue with compile-time type safety.',
    'Generics allow collections to hold strongly typed values without unsafe casts. Choose ArrayList for indexed access, HashMap for key lookups, HashSet for uniqueness, and PriorityQueue for min/max heap tasks.',
    '[
      {"title": "Counting items with getOrDefault", "code": "Map<String, Integer> counts = new HashMap<>();\nfor (String topic : topics) {\n    counts.put(topic, counts.getOrDefault(topic, 0) + 1);\n}", "explanation": "getOrDefault removes the null check when inserting a key for the first time."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Declare variables with interface types", "explanation": "Use List<String> instead of ArrayList<String> on method signatures."},
      {"step": 2, "title": "Override equals and hashCode together", "explanation": "Custom objects placed in HashMap or HashSet must stay consistent across both methods."},
      {"step": 3, "title": "Pick PriorityQueue for top-k queries", "explanation": "Maintain a min-heap of size k to solve top-k problems in O(n log k) time."}
    ]'::jsonb,
    30,
    2
  ),
  (
    (select id from langs where slug = 'java'),
    'java-streams-optionals',
    'Streams API & Optional Safety',
    'Modern Java',
    'advanced',
    'Replace nested null checks and imperative loops with declarative Stream pipelines and Optional.',
    'Java Streams support lazy intermediate operations (filter, map, sorted) terminated by collect, count, or reduce. Optional signals explicitly when a method may legitimately return no value.',
    '[
      {"title": "Stream pipeline for top students", "code": "List<String> honorRoll = students.stream()\n    .filter(s -> s.getGpa() >= 3.5)\n    .sorted(Comparator.comparingDouble(Student::getGpa).reversed())\n    .map(Student::getName)\n    .toList();", "explanation": "The pipeline reads like a declarative query and produces an unmodifiable list."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Keep lambdas pure", "explanation": "Avoid mutating external lists inside map or forEach."},
      {"step": 2, "title": "Reserve Optional for return types", "explanation": "Do not use Optional as a class field or method parameter."},
      {"step": 3, "title": "Benchmark before parallelStream", "explanation": "Parallel streams add overhead and only pay off on large CPU-bound workloads."}
    ]'::jsonb,
    25,
    3
  ),
  -- SQL
  (
    (select id from langs where slug = 'sql'),
    'sql-joins-filtering',
    'SELECT, WHERE & Joins',
    'Querying',
    'beginner',
    'Combine normalized tables accurately with INNER JOIN, LEFT JOIN, and clear WHERE filters.',
    'Relational databases split data into normalized tables to reduce duplication. INNER JOIN returns only matching rows across tables, while LEFT JOIN keeps every row from the left table and fills unmatched right columns with NULL.',
    '[
      {"title": "Listing subjects with assignment counts", "code": "SELECT s.name, COUNT(a.id) AS assignment_count\nFROM subjects s\nLEFT JOIN assignments a ON a.subject_id = s.id\nGROUP BY s.id, s.name\nORDER BY assignment_count DESC;", "explanation": "Using LEFT JOIN keeps subjects that have zero assignments instead of dropping them."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Check whether unmatched rows matter", "explanation": "Use LEFT JOIN when empty groups should appear with count 0."},
      {"step": 2, "title": "Filter joined tables inside ON", "explanation": "Putting a right-table filter in WHERE turns a LEFT JOIN into an INNER JOIN."},
      {"step": 3, "title": "Count a non-null right-table column", "explanation": "Use COUNT(a.id) rather than COUNT(*) so unmatched rows contribute 0 instead of 1."}
    ]'::jsonb,
    20,
    1
  ),
  (
    (select id from langs where slug = 'sql'),
    'sql-aggregations-ctes',
    'GROUP BY, HAVING & CTEs',
    'Analytics',
    'intermediate',
    'Structure multi-step analytical queries cleanly with Common Table Expressions and HAVING filters.',
    'WHERE filters individual rows before grouping; HAVING filters grouped aggregates afterward. CTEs (WITH blocks) break complex queries into named, readable stages that simplify debugging.',
    '[
      {"title": "Subjects exceeding 5 study hours", "code": "WITH subject_hours AS (\n  SELECT subject_id, SUM(duration_minutes) / 60.0 AS hours\n  FROM study_sessions\n  WHERE ended_at IS NOT NULL\n  GROUP BY subject_id\n)\nSELECT subject_id, ROUND(hours, 1) AS total_hours\nFROM subject_hours\nWHERE hours >= 5.0\nORDER BY total_hours DESC;", "explanation": "The CTE isolates completed-session aggregation before applying the threshold filter."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Filter early with WHERE", "explanation": "Discard irrelevant rows before running GROUP BY."},
      {"step": 2, "title": "Name CTEs after what they represent", "explanation": "Clear names like weekly_totals make analytical SQL self-documenting."},
      {"step": 3, "title": "Include all non-aggregated SELECT columns in GROUP BY", "explanation": "PostgreSQL enforces strict functional grouping."}
    ]'::jsonb,
    25,
    2
  ),
  (
    (select id from langs where slug = 'sql'),
    'sql-window-functions',
    'Window Functions & Ranking',
    'Advanced SQL',
    'advanced',
    'Compute running totals, moving averages, and per-group rankings without collapsing rows.',
    'Unlike GROUP BY, window functions (OVER PARTITION BY ... ORDER BY ...) compute aggregate or ranking values across related rows while preserving every individual record in the output.',
    '[
      {"title": "Running cumulative study minutes", "code": "SELECT\n  started_at::date AS study_day,\n  duration_minutes,\n  SUM(duration_minutes) OVER (ORDER BY started_at) AS cumulative_minutes\nFROM study_sessions\nWHERE ended_at IS NOT NULL;", "explanation": "The OVER clause adds a running total column alongside each session row."}
    ]'::jsonb,
    '[
      {"step": 1, "title": "Choose PARTITION BY carefully", "explanation": "Partition by user_id or subject_id to reset rankings or totals per group."},
      {"step": 2, "title": "Know ROW_NUMBER vs RANK vs DENSE_RANK", "explanation": "ROW_NUMBER breaks ties arbitrarily; DENSE_RANK leaves no gaps after ties."},
      {"step": 3, "title": "Wrap window filters in a CTE", "explanation": "SQL cannot filter directly on a window expression inside WHERE."}
    ]'::jsonb,
    30,
    3
  )
on conflict (language_id, slug) do nothing;

-- Practice Problems
with langs as (select id, slug from public.programming_languages)
insert into public.programming_problems (
  language_id, slug, title, category, difficulty, description, examples, constraints, sample_test_cases, starter_code, function_name, hint, sort_order
)
values
  -- JavaScript (live sandboxed runner enabled via function_name)
  (
    (select id from langs where slug = 'javascript'),
    'js-two-sum',
    'Two Sum Indices',
    'Hash Maps',
    'beginner',
    'Given an array of integers nums and an integer target, return the indices [i, j] (i < j) of the two numbers that add up to target. Return [] if no valid pair exists.',
    '[
      {"input": "nums = [2, 7, 11, 15], target = 9", "output": "[0, 1]", "explanation": "nums[0] + nums[1] = 2 + 7 = 9."},
      {"input": "nums = [3, 2, 4], target = 6", "output": "[1, 2]"}
    ]'::jsonb,
    '["2 <= nums.length <= 10^4", "Each input has at most one valid pair.", "Do not reuse the same element twice."]'::jsonb,
    '[
      {"id": "tc1", "label": "Basic pair", "input": [[2, 7, 11, 15], 9], "expectedOutput": [0, 1]},
      {"id": "tc2", "label": "Non-zero start", "input": [[3, 2, 4], 6], "expectedOutput": [1, 2]},
      {"id": "tc3", "label": "Duplicate values", "input": [[3, 3], 6], "expectedOutput": [0, 1]},
      {"id": "tc4", "label": "No match", "input": [[1, 2, 3], 10], "expectedOutput": []}
    ]'::jsonb,
    E'function twoSum(nums, target) {\n  // Return [i, j] for the two numbers adding up to target\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (seen.has(need)) {\n      return [seen.get(need), i];\n    }\n    seen.set(nums[i], i);\n  }\n  return [];\n}\n',
    'twoSum',
    'Store each visited number and its index inside a Map, and look up target - nums[i] on each iteration.',
    1
  ),
  (
    (select id from langs where slug = 'javascript'),
    'js-valid-palindrome',
    'Valid Palindrome',
    'Strings',
    'beginner',
    'Return true if a string reads the same forward and backward after converting all letters to lowercase and removing non-alphanumeric characters.',
    '[
      {"input": "\"A man, a plan, a canal: Panama\"", "output": "true"},
      {"input": "\"race a car\"", "output": "false"}
    ]'::jsonb,
    '["0 <= s.length <= 10^5", "Ignore case, spaces, and punctuation."]'::jsonb,
    '[
      {"id": "tc1", "label": "Classic palindrome", "input": ["A man, a plan, a canal: Panama"], "expectedOutput": true},
      {"id": "tc2", "label": "Not a palindrome", "input": ["race a car"], "expectedOutput": false},
      {"id": "tc3", "label": "Empty string", "input": ["   "], "expectedOutput": true}
    ]'::jsonb,
    E'function isPalindrome(s) {\n  const cleaned = s.toLowerCase().replace(/[^a-z0-9]/g, '''');\n  let left = 0;\n  let right = cleaned.length - 1;\n  while (left < right) {\n    if (cleaned[left] !== cleaned[right]) return false;\n    left++;\n    right--;\n  }\n  return true;\n}\n',
    'isPalindrome',
    'Strip non-alphanumeric characters first, then compare mirrored characters using two pointers.',
    2
  ),
  (
    (select id from langs where slug = 'javascript'),
    'js-valid-parentheses',
    'Balanced Brackets',
    'Stacks',
    'intermediate',
    'Given a string containing only (), {}, and [], determine if every opening bracket is closed by the same type in the correct order.',
    '[
      {"input": "\"({[]})\"", "output": "true"},
      {"input": "\"(]\"", "output": "false"}
    ]'::jsonb,
    '["1 <= s.length <= 10^4", "Input consists only of bracket characters."]'::jsonb,
    '[
      {"id": "tc1", "label": "Nested valid", "input": ["({[]})"], "expectedOutput": true},
      {"id": "tc2", "label": "Mismatched pair", "input": ["(]"], "expectedOutput": false},
      {"id": "tc3", "label": "Unclosed opener", "input": ["((("], "expectedOutput": false},
      {"id": "tc4", "label": "Sequential valid", "input": ["()[]{}"], "expectedOutput": true}
    ]'::jsonb,
    E'function isValidBrackets(s) {\n  const pairs = { ")": "(", "]": "[", "}": "{" };\n  const stack = [];\n  for (const ch of s) {\n    if (ch === "(" || ch === "[" || ch === "{") {\n      stack.push(ch);\n    } else if (stack.pop() !== pairs[ch]) {\n      return false;\n    }\n  }\n  return stack.length === 0;\n}\n',
    'isValidBrackets',
    'Push opening brackets onto a stack; whenever a closing bracket appears, check that it matches the top of the stack.',
    3
  ),
  (
    (select id from langs where slug = 'javascript'),
    'js-max-subarray',
    'Maximum Subarray Sum',
    'Dynamic Programming',
    'advanced',
    'Find the contiguous non-empty subarray within nums that has the largest sum and return that sum (Kadane algorithm).',
    '[
      {"input": "[-2, 1, -3, 4, -1, 2, 1, -5, 4]", "output": "6", "explanation": "Subarray [4, -1, 2, 1] sums to 6."},
      {"input": "[-5, -2, -9]", "output": "-2"}
    ]'::jsonb,
    '["1 <= nums.length <= 10^5", "Numbers may be negative."]'::jsonb,
    '[
      {"id": "tc1", "label": "Mixed signs", "input": [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], "expectedOutput": 6},
      {"id": "tc2", "label": "All negative", "input": [[-5, -2, -9]], "expectedOutput": -2},
      {"id": "tc3", "label": "Single element", "input": [[7]], "expectedOutput": 7}
    ]'::jsonb,
    E'function maxSubArray(nums) {\n  let current = nums[0];\n  let best = nums[0];\n  for (let i = 1; i < nums.length; i++) {\n    current = Math.max(nums[i], current + nums[i]);\n    best = Math.max(best, current);\n  }\n  return best;\n}\n',
    'maxSubArray',
    'At each index, decide whether starting fresh at nums[i] beats extending the previous running sum.',
    4
  ),
  -- Python (guided practice — no server arbitrary Python execution)
  (
    (select id from langs where slug = 'python'),
    'py-fizz-buzz',
    'FizzBuzz Sequence',
    'Control Flow',
    'beginner',
    'Return a list of strings from 1 to n where multiples of 3 become "Fizz", multiples of 5 become "Buzz", and multiples of both become "FizzBuzz".',
    '[
      {"input": "n = 5", "output": "[\"1\", \"2\", \"Fizz\", \"4\", \"Buzz\"]"}
    ]'::jsonb,
    '["1 <= n <= 10^4"]'::jsonb,
    '[
      {"id": "tc1", "label": "n = 5", "input": [5], "expectedOutput": ["1", "2", "Fizz", "4", "Buzz"]},
      {"id": "tc2", "label": "n = 15 tail", "input": [15], "expectedOutput": "Ends with \"FizzBuzz\""}
    ]'::jsonb,
    E'def fizz_buzz(n: int) -> list[str]:\n    result = []\n    for i in range(1, n + 1):\n        if i % 15 == 0:\n            result.append("FizzBuzz")\n        elif i % 3 == 0:\n            result.append("Fizz")\n        elif i % 5 == 0:\n            result.append("Buzz")\n        else:\n            result.append(str(i))\n    return result\n',
    null,
    'Check divisibility by 15 before checking 3 or 5 individually.',
    1
  ),
  (
    (select id from langs where slug = 'python'),
    'py-group-anagrams',
    'Group Anagrams',
    'Hash Maps',
    'intermediate',
    'Given a list of lowercase words, group strings that are anagrams of each other into sublists.',
    '[
      {"input": "[\"eat\", \"tea\", \"tan\", \"ate\", \"nat\", \"bat\"]", "output": "[[\"eat\", \"tea\", \"ate\"], [\"tan\", \"nat\"], [\"bat\"]]"}
    ]'::jsonb,
    '["1 <= len(words) <= 10^4", "Words contain lowercase English letters."]'::jsonb,
    '[
      {"id": "tc1", "label": "Standard groups", "input": [["eat", "tea", "tan", "ate", "nat", "bat"]], "expectedOutput": [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]]}
    ]'::jsonb,
    E'from collections import defaultdict\n\ndef group_anagrams(words: list[str]) -> list[list[str]]:\n    # Implement grouping using a canonical key\n    groups = defaultdict(list)\n    for word in words:\n        key = tuple(sorted(word))\n        groups[key].append(word)\n    return list(groups.values())\n',
    null,
    'Two words are anagrams if their sorted letter tuple or 26-letter frequency tuple matches.',
    2
  ),
  -- Java (guided practice)
  (
    (select id from langs where slug = 'java'),
    'java-reverse-linked-list',
    'Reverse Singly Linked List',
    'Linked Lists',
    'intermediate',
    'Reverse a singly linked list iteratively and return the new head node.',
    '[
      {"input": "1 -> 2 -> 3 -> null", "output": "3 -> 2 -> 1 -> null"}
    ]'::jsonb,
    '["0 <= nodes <= 5000", "Aim for O(n) time and O(1) extra space."]'::jsonb,
    '[
      {"id": "tc1", "label": "Three nodes", "input": [[1, 2, 3]], "expectedOutput": [3, 2, 1]},
      {"id": "tc2", "label": "Empty list", "input": [[]], "expectedOutput": []}
    ]'::jsonb,
    E'class Solution {\n    public ListNode reverseList(ListNode head) {\n        ListNode prev = null;\n        ListNode curr = head;\n        while (curr != null) {\n            ListNode next = curr.next;\n            curr.next = prev;\n            prev = curr;\n            curr = next;\n        }\n        return prev;\n    }\n}\n',
    null,
    'Save curr.next before flipping the pointer to prev so you do not lose the rest of the list.',
    1
  ),
  -- SQL (guided practice)
  (
    (select id from langs where slug = 'sql'),
    'sql-top-subjects-by-time',
    'Top Subjects by Study Time',
    'Aggregations',
    'beginner',
    'Write a PostgreSQL query returning each active subject name along with its total completed study minutes, ordered highest first.',
    '[
      {"input": "Tables: subjects(id, name, is_archived), study_sessions(subject_id, duration_minutes, ended_at)", "output": "Columns: subject_name, total_minutes"}
    ]'::jsonb,
    '["Exclude archived subjects.", "Include subjects with zero completed sessions as 0."]'::jsonb,
    '[
      {"id": "tc1", "label": "Includes zero-session subject", "input": ["Active subject with no completed sessions"], "expectedOutput": "total_minutes = 0"}
    ]'::jsonb,
    E'SELECT\n  s.name AS subject_name,\n  COALESCE(SUM(ss.duration_minutes), 0) AS total_minutes\nFROM public.subjects s\nLEFT JOIN public.study_sessions ss\n  ON ss.subject_id = s.id\n AND ss.ended_at IS NOT NULL\nWHERE s.is_archived = false\nGROUP BY s.id, s.name\nORDER BY total_minutes DESC;\n',
    null,
    'Place ss.ended_at IS NOT NULL inside the LEFT JOIN ON clause rather than WHERE.',
    1
  )
on conflict (language_id, slug) do nothing;

commit;

-- =============================================================================
-- Rollback Reference (run manually ONLY if reverting 0010 completely):
--
-- drop trigger if exists check_coding_practice_log on public.coding_practice_logs;
-- drop trigger if exists set_code_snippets_updated_at on public.code_snippets;
-- drop trigger if exists guard_code_snippet_owner on public.code_snippets;
-- drop trigger if exists set_programming_topic_progress_updated_at on public.programming_topic_progress;
-- drop trigger if exists check_programming_topic_progress on public.programming_topic_progress;
-- drop function if exists public.validate_coding_practice_log();
-- drop function if exists public.protect_code_snippet_owner();
-- drop function if exists public.sync_programming_topic_progress();
-- drop table if exists public.coding_practice_logs;
-- drop table if exists public.code_snippets;
-- drop table if exists public.programming_topic_progress;
-- drop table if exists public.programming_problems;
-- drop table if exists public.programming_topics;
-- drop table if exists public.programming_languages;
-- =============================================================================

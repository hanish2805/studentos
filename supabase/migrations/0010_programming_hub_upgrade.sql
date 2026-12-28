-- =============================================================================
-- StudentOS — Migration 0010 Upgrade: Programming Hub
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Purpose:
--   Safely upgrades an existing production database that ALREADY contains:
--     - public.programming_languages   (USER-OWNED table: id, user_id, name,
--                                       proficiency, description, created_at,
--                                       updated_at — PRESERVED UNTOUCHED)
--     - public.programming_topics      (existing ownership, language_id FK,
--                                       data, and RLS — PRESERVED UNTOUCHED)
--   while migrations 0001–0008 are already applied and original draft 0009/0010
--   were NOT applied.
--
-- Strict safety guarantees:
--   - Wrapped in BEGIN ... COMMIT for atomic execution.
--   - Does NOT alter, drop, seed, or modify RLS/grants on user-owned
--     public.programming_languages.
--   - Does NOT drop, recreate, truncate, or rename public.programming_topics or
--     any existing column (including language_id), policy, trigger, constraint,
--     or row.
--   - Creates a separate global read-only catalog table:
--       public.programming_catalog_languages
--     and links programming_topics via a distinct nullable column:
--       catalog_language_id (leaving existing language_id untouched).
--   - Uses PostgreSQL dollar-quoted ($code$...$code$) literals for all starter
--     code blocks to eliminate fragile single-quote/backslash escaping.
--   - Audits existing RLS policies on public.programming_topics, never weakens
--     existing write policies, never grants write access on programming_topics,
--     and avoids exposing private user-owned rows if user_id/owner_id/created_by
--     exists.
--   - Adds only missing columns on public.programming_topics (including
--     learning resources JSONB and catalog_language_id) and creates missing
--     companion tables referencing public.programming_catalog_languages:
--       1. public.programming_catalog_languages (global read-only catalog)
--       2. public.programming_problems
--       3. public.programming_topic_progress (completion + personal study notes)
--       4. public.code_snippets
--       5. public.coding_practice_logs
--   - Strict owner-scoped RLS (auth.uid() = user_id) on all user-owned tables;
--     zero anon access.
--   - Safe and idempotent to rerun.
--   - Do NOT execute automatically against production. Review NOTICE output in
--     Supabase SQL Editor (ideally inside BEGIN ... ROLLBACK first).
-- =============================================================================

begin;

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Prerequisite, Existing Table & RLS Inspection
-- -----------------------------------------------------------------------------
do $$
declare
  v_topic_id_type text;
  v_rec record;
begin
  if to_regprocedure('public.handle_updated_at()') is null then
    raise exception 'Missing prerequisite function public.handle_updated_at(). Apply 0001_studentos_phase1.sql first.';
  end if;

  if to_regclass('public.programming_topics') is null then
    raise exception 'Expected existing production table public.programming_topics was not found.';
  end if;

  select c.data_type
    into v_topic_id_type
    from information_schema.columns c
   where c.table_schema = 'public'
     and c.table_name = 'programming_topics'
     and c.column_name = 'id';

  if v_topic_id_type is null then
    raise exception 'Expected column public.programming_topics.id was not found.';
  end if;

  if v_topic_id_type <> 'uuid' then
    raise exception 'Expected public.programming_topics.id to be uuid (found %). Adjust FK types before applying.', v_topic_id_type;
  end if;

  for v_rec in
    select policyname, cmd, roles, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and tablename = 'programming_topics'
     order by policyname
  loop
    raise notice 'Existing programming_topics policy preserved: % [%] roles=% using=(%) with_check=(%)',
      v_rec.policyname, v_rec.cmd, v_rec.roles, coalesce(v_rec.qual, ''), coalesce(v_rec.with_check, '');
    if v_rec.cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
       and ('authenticated' = any(v_rec.roles) or 'public' = any(v_rec.roles) or 'anon' = any(v_rec.roles))
       and (
         regexp_replace(lower(coalesce(v_rec.qual, '')), '[\s()]+', '', 'g') = 'true'
         or regexp_replace(lower(coalesce(v_rec.with_check, '')), '[\s()]+', '', 'g') = 'true'
       ) then
      raise notice 'WARNING: Overly permissive write policy detected on public.programming_topics: % [%]. Review manually.',
        v_rec.policyname, v_rec.cmd;
    end if;
  end loop;

  -- Read-only audit of existing user-owned public.programming_languages (never modified)
  if to_regclass('public.programming_languages') is not null then
    for v_rec in
      select c.column_name, c.data_type, c.is_nullable
        from information_schema.columns c
       where c.table_schema = 'public'
         and c.table_name = 'programming_languages'
       order by c.ordinal_position
    loop
      raise notice 'Preserved user-owned programming_languages column (untouched): % (% nullable=%)',
        v_rec.column_name, v_rec.data_type, v_rec.is_nullable;
    end loop;

    if exists (
      select 1 from pg_tables
       where schemaname = 'public'
         and tablename = 'programming_languages'
         and not rowsecurity
    ) then
      raise notice 'WARNING: Existing user-owned table public.programming_languages does not have RLS enabled. Review manually.';
    end if;

    for v_rec in
      select policyname, cmd, roles
        from pg_policies
       where schemaname = 'public'
         and tablename = 'programming_languages'
       order by policyname
    loop
      raise notice 'Preserved user-owned programming_languages policy (untouched): % [%] roles=%',
        v_rec.policyname, v_rec.cmd, v_rec.roles;
    end loop;
  end if;

  -- Warn if any companion table already existed pointing language_id at user-owned programming_languages
  for v_rec in
    select tc.table_name, tc.constraint_name, ccu.table_name as ref_table
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
      join information_schema.constraint_column_usage ccu
        on ccu.constraint_schema = tc.constraint_schema
       and ccu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.constraint_type = 'FOREIGN KEY'
       and tc.table_name in ('programming_problems', 'code_snippets', 'coding_practice_logs')
       and kcu.column_name = 'language_id'
       and ccu.table_name <> 'programming_catalog_languages'
  loop
    raise notice 'WARNING: Existing %.language_id FK (%) references % instead of programming_catalog_languages. Review before running.',
      v_rec.table_name, v_rec.constraint_name, v_rec.ref_table;
  end loop;

  -- Audit existing programming_topics.language_id, catalog_language_id, user_id, owner_id, created_by, status, difficulty
  for v_rec in
    select c.column_name, c.data_type, c.is_nullable, c.column_default
      from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name = 'programming_topics'
       and c.column_name in ('language_id', 'catalog_language_id', 'user_id', 'owner_id', 'created_by', 'status', 'difficulty')
     order by c.ordinal_position
  loop
    raise notice 'Existing programming_topics column: % (% nullable=% default=%)',
      v_rec.column_name, v_rec.data_type, v_rec.is_nullable, coalesce(v_rec.column_default, 'none');
    if v_rec.column_name = 'language_id' then
      raise notice 'NOTE: Existing programming_topics.language_id is preserved untouched; catalog linking uses catalog_language_id.';
    end if;
    if v_rec.column_name in ('user_id', 'owner_id', 'created_by') and v_rec.is_nullable = 'NO' then
      raise notice 'NOTE: programming_topics.% is NOT NULL; topics are user-owned and RLS must preserve ownership isolation.',
        v_rec.column_name;
    end if;
  end loop;

  for v_rec in
    select c.conname, c.contype, a.attname, pg_get_constraintdef(c.oid) as condef
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.programming_topics'::regclass
       and c.contype in ('c', 'f', 'u')
       and a.attname in ('language_id', 'catalog_language_id', 'user_id', 'owner_id', 'created_by', 'status', 'difficulty')
     order by a.attname, c.conname
  loop
    raise notice 'Existing programming_topics constraint on % [type=%]: % => %',
      v_rec.attname, v_rec.contype, v_rec.conname, v_rec.condef;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Separate Global Catalog Table: public.programming_catalog_languages
--    (leaves user-owned public.programming_languages completely untouched)
-- -----------------------------------------------------------------------------

create table if not exists public.programming_catalog_languages (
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

do $$
begin
  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_catalog_languages'
       and column_name in ('is_active', 'sort_order')
  ) = 2 then
    execute 'create index if not exists programming_catalog_languages_active_sort_idx on public.programming_catalog_languages (is_active, sort_order)';
  else
    raise notice 'Skipped index programming_catalog_languages_active_sort_idx (missing is_active or sort_order).';
  end if;
end;
$$;

-- Seed starter catalog languages only when slug has a unique single-column index
-- and no unexpected NOT NULL column lacks a default.
do $$
declare
  v_has_unique_slug boolean := false;
  v_has_extra_notnull boolean := false;
begin
  select exists (
    select 1
      from pg_index ix
      join pg_attribute a on a.attrelid = ix.indrelid and a.attname = 'slug'
     where ix.indrelid = 'public.programming_catalog_languages'::regclass
       and ix.indisunique
       and ix.indnatts = 1
       and ix.indpred is null
       and ix.indkey[0] = a.attnum
  ) into v_has_unique_slug;

  select exists (
    select 1
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'programming_catalog_languages'
       and is_nullable = 'NO'
       and column_default is null
       and column_name not in (
         'id', 'slug', 'name', 'description', 'file_extension',
         'execution_mode', 'accent_color', 'sort_order', 'is_active', 'created_at'
       )
  ) into v_has_extra_notnull;

  if v_has_unique_slug and not v_has_extra_notnull then
    insert into public.programming_catalog_languages (slug, name, description, file_extension, execution_mode, accent_color, sort_order)
    values
      ('javascript', 'JavaScript', 'Run code directly inside a sandboxed browser worker while mastering modern ES syntax, arrays, and algorithms.', 'js', 'browser_js', '#ca8a04', 1),
      ('python', 'Python', 'Clean syntax for data structures, scripting, problem solving, and foundational machine learning coursework.', 'py', 'guided', '#2563eb', 2),
      ('java', 'Java', 'Object-oriented programming, strong typing, collections, and classic university CS fundamentals.', 'java', 'guided', '#dc2626', 3),
      ('sql', 'SQL', 'Relational modeling, joins, aggregations, window functions, and query optimization for database systems.', 'sql', 'guided', '#0d9488', 4)
    on conflict (slug) do nothing;
  else
    raise notice 'Skipped programming_catalog_languages starter seed (unique slug=%, extra not-null=%).', v_has_unique_slug, v_has_extra_notnull;
  end if;
end;
$$;

-- HTTPS-only resource validator (rejects non-HTTPS schemes, whitespace, and embedded credentials)
create or replace function public.is_valid_https_resources(p_resources jsonb)
returns boolean
language sql
immutable
as $$
  select
    p_resources is not null
    and jsonb_typeof(p_resources) = 'array'
    and not exists (
      select 1
        from jsonb_array_elements(p_resources) as elem
       where jsonb_typeof(elem) <> 'object'
          or nullif(trim(coalesce(elem ->> 'title', '')), '') is null
          or coalesce(elem ->> 'url', '') !~* '^https://[^/\s@]+(/[^\s]*)?$'
          or (
            elem ? 'type'
            and lower(coalesce(elem ->> 'type', '')) not in ('docs', 'guide', 'reference', 'video')
          )
    );
$$;

-- -----------------------------------------------------------------------------
-- 3. Additive Upgrade of Existing public.programming_topics (NO drop/recreate)
-- -----------------------------------------------------------------------------

-- Preserves existing language_id (linked to user-owned programming_languages),
-- ownership columns, data, and constraints untouched.
alter table public.programming_topics
  add column if not exists catalog_language_id uuid references public.programming_catalog_languages (id) on delete set null,
  add column if not exists slug text,
  add column if not exists category text,
  add column if not exists difficulty text,
  add column if not exists description text,
  add column if not exists content text,
  add column if not exists code_examples jsonb not null default '[]'::jsonb,
  add column if not exists step_by_step jsonb not null default '[]'::jsonb,
  add column if not exists resources jsonb not null default '[]'::jsonb,
  add column if not exists estimated_minutes integer not null default 15,
  add column if not exists sort_order integer not null default 0,
  add column if not exists created_at timestamptz not null default timezone('utc', now());

-- Add array-type CHECK constraints only when absent, column is jsonb, and no
-- pre-existing rows violate the constraint (preserves existing constraints).
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'resources' and data_type = 'jsonb'
  ) and not exists (
    select 1 from pg_constraint
     where conrelid = 'public.programming_topics'::regclass
       and conname = 'programming_topics_resources_array_check'
  ) then
    if exists (
      select 1 from public.programming_topics
       where resources is not null and jsonb_typeof(resources) <> 'array'
    ) then
      raise notice 'Skipped programming_topics_resources_array_check because existing non-array jsonb rows were found.';
    else
      alter table public.programming_topics
        add constraint programming_topics_resources_array_check
        check (jsonb_typeof(resources) = 'array');
    end if;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'resources' and data_type = 'jsonb'
  ) and not exists (
    select 1 from pg_constraint
     where conrelid = 'public.programming_topics'::regclass
       and conname = 'programming_topics_resources_https_check'
  ) then
    if exists (
      select 1 from public.programming_topics
       where resources is not null and not public.is_valid_https_resources(resources)
    ) then
      raise notice 'Skipped programming_topics_resources_https_check because existing rows contain non-HTTPS or invalid resources.';
    else
      alter table public.programming_topics
        add constraint programming_topics_resources_https_check
        check (public.is_valid_https_resources(resources));
    end if;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'code_examples' and data_type = 'jsonb'
  ) and not exists (
    select 1 from pg_constraint
     where conrelid = 'public.programming_topics'::regclass
       and conname = 'programming_topics_code_examples_array_check'
  ) then
    if exists (
      select 1 from public.programming_topics
       where code_examples is not null and jsonb_typeof(code_examples) <> 'array'
    ) then
      raise notice 'Skipped programming_topics_code_examples_array_check because existing non-array jsonb rows were found.';
    else
      alter table public.programming_topics
        add constraint programming_topics_code_examples_array_check
        check (jsonb_typeof(code_examples) = 'array');
    end if;
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'step_by_step' and data_type = 'jsonb'
  ) and not exists (
    select 1 from pg_constraint
     where conrelid = 'public.programming_topics'::regclass
       and conname = 'programming_topics_step_by_step_array_check'
  ) then
    if exists (
      select 1 from public.programming_topics
       where step_by_step is not null and jsonb_typeof(step_by_step) <> 'array'
    ) then
      raise notice 'Skipped programming_topics_step_by_step_array_check because existing non-array jsonb rows were found.';
    else
      alter table public.programming_topics
        add constraint programming_topics_step_by_step_array_check
        check (jsonb_typeof(step_by_step) = 'array');
    end if;
  end if;
end;
$$;

create index if not exists programming_topics_catalog_lang_diff_idx
  on public.programming_topics (catalog_language_id, difficulty, sort_order);

create index if not exists programming_topics_category_idx
  on public.programming_topics (category, sort_order);

-- Backfill curated HTTPS learning resources ONLY when resources is jsonb and
-- empty ('[]'::jsonb or NULL). Never overwrites existing resources.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'resources' and data_type = 'jsonb'
  ) then
    update public.programming_topics
       set resources = '[
         {"title": "MDN: Array Methods", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array", "type": "docs", "description": "Complete reference for map, filter, reduce, and immutable array patterns."},
         {"title": "MDN: let and const", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const", "type": "guide", "description": "Block scoping and reassignment rules in modern JavaScript."}
       ]'::jsonb
     where slug = 'js-variables-arrays' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "MDN: Map Reference", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map", "type": "docs", "description": "Key-value collections with O(1) average lookup and insertion order."},
         {"title": "MDN: Set Reference", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set", "type": "docs", "description": "Store unique values and test membership efficiently."}
       ]'::jsonb
     where slug = 'js-hash-maps-sets' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "MDN: Using Promises", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises", "type": "guide", "description": "Chaining, error propagation, and concurrent promise combinators."},
         {"title": "MDN: async function", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function", "type": "docs", "description": "Syntax and control-flow behavior for async/await."}
       ]'::jsonb
     where slug = 'js-async-promises' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "Python Docs: Data Structures", "url": "https://docs.python.org/3/tutorial/datastructures.html", "type": "guide", "description": "Official tutorial covering lists, tuples, slicing, and comprehensions."}
       ]'::jsonb
     where slug = 'py-list-comprehensions' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "Python Docs: collections module", "url": "https://docs.python.org/3/library/collections.html", "type": "docs", "description": "Counter, defaultdict, deque, and namedtuple reference."}
       ]'::jsonb
     where slug = 'py-dicts-collections' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "Python Docs: functools.lru_cache", "url": "https://docs.python.org/3/library/functools.html#functools.lru_cache", "type": "reference", "description": "Memoizing recursive functions cleanly with Python standard library."}
       ]'::jsonb
     where slug = 'py-dynamic-programming' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "Oracle Java Tutorials: Classes & Objects", "url": "https://docs.oracle.com/javase/tutorial/java/javaOO/index.html", "type": "guide", "description": "Encapsulation, constructors, fields, and interfaces in Java."}
       ]'::jsonb
     where slug = 'java-oop-fundamentals' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "Oracle Java Collections Overview", "url": "https://docs.oracle.com/javase/tutorial/collections/index.html", "type": "docs", "description": "Choosing between List, Set, Map, and Queue implementations."}
       ]'::jsonb
     where slug = 'java-collections-generics' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "Oracle Docs: java.util.stream", "url": "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html", "type": "reference", "description": "Stream pipeline operations and collector API reference."}
       ]'::jsonb
     where slug = 'java-streams-optionals' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "PostgreSQL Docs: Joins Between Tables", "url": "https://www.postgresql.org/docs/current/tutorial-join.html", "type": "guide", "description": "Understanding INNER JOIN, LEFT JOIN, and relational filters."}
       ]'::jsonb
     where slug = 'sql-joins-filtering' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "PostgreSQL Docs: WITH Queries (CTEs)", "url": "https://www.postgresql.org/docs/current/queries-with.html", "type": "docs", "description": "Structuring readable multi-stage analytical queries."},
         {"title": "PostgreSQL Docs: GROUP BY & HAVING", "url": "https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUP", "type": "reference", "description": "Grouping semantics and aggregate filtering rules."}
       ]'::jsonb
     where slug = 'sql-aggregations-ctes' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;

    update public.programming_topics
       set resources = '[
         {"title": "PostgreSQL Docs: Window Functions", "url": "https://www.postgresql.org/docs/current/tutorial-window.html", "type": "guide", "description": "Running totals, PARTITION BY, ROW_NUMBER, RANK, and DENSE_RANK."}
       ]'::jsonb
     where slug = 'sql-window-functions' and coalesce(resources, '[]'::jsonb) = '[]'::jsonb;
  else
    raise notice 'Skipped programming_topics.resources backfill because column resources is not jsonb.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Missing Companion Tables: Problems, Progress (+ Notes), Snippets, Logs
-- -----------------------------------------------------------------------------

create table if not exists public.programming_problems (
  id uuid primary key default gen_random_uuid(),
  language_id uuid not null references public.programming_catalog_languages (id) on delete cascade,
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

-- User-owned learning progress + personal study notes per topic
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

-- User-owned saved code snippets
create table if not exists public.code_snippets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  language_id uuid references public.programming_catalog_languages (id) on delete set null,
  topic_id uuid references public.programming_topics (id) on delete set null,
  title text not null check (char_length(trim(title)) between 2 and 140),
  description text check (description is null or char_length(description) <= 600),
  code text not null check (char_length(code) between 1 and 20000),
  tags text[] not null default '{}'::text[] check (cardinality(tags) <= 12),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- User-owned coding practice submissions & history
create table if not exists public.coding_practice_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  language_id uuid not null references public.programming_catalog_languages (id) on delete cascade,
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

-- Inspect existing companion table columns, add only genuinely missing additive
-- columns (preserving all existing columns such as coding_practice_logs.problem_url,
-- data, constraints, and FKs), add FKs only when valid, and create indexes only
-- when every referenced column exists.
do $$
declare
  v_rec record;
  v_col_type text;
  v_ref_type text;
  v_has_fk boolean;
  v_has_orphans boolean;
begin
  -- Log existing columns for visibility on pre-existing tables
  for v_rec in
    select c.table_name, c.column_name, c.data_type, c.is_nullable
      from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name in (
         'programming_problems',
         'programming_topic_progress',
         'code_snippets',
         'coding_practice_logs'
       )
     order by c.table_name, c.ordinal_position
  loop
    raise notice 'Companion table column present: %.% (% nullable=%)',
      v_rec.table_name, v_rec.column_name, v_rec.data_type, v_rec.is_nullable;
  end loop;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'coding_practice_logs'
       and column_name = 'problem_url'
  ) then
    raise notice 'Preserved existing column public.coding_practice_logs.problem_url (untouched).';
  end if;

  -- Additive missing columns on public.programming_topic_progress
  alter table public.programming_topic_progress
    add column if not exists is_completed boolean not null default false,
    add column if not exists completed_at timestamptz,
    add column if not exists notes text,
    add column if not exists created_at timestamptz not null default timezone('utc', now()),
    add column if not exists updated_at timestamptz not null default timezone('utc', now());

  -- Additive missing columns on public.code_snippets (no inline FKs; validated below)
  alter table public.code_snippets
    add column if not exists language_id uuid,
    add column if not exists topic_id uuid,
    add column if not exists description text,
    add column if not exists tags text[] not null default '{}'::text[],
    add column if not exists created_at timestamptz not null default timezone('utc', now()),
    add column if not exists updated_at timestamptz not null default timezone('utc', now());

  -- Additive missing columns on public.coding_practice_logs (preserves problem_url and all existing columns)
  alter table public.coding_practice_logs
    add column if not exists language_id uuid,
    add column if not exists problem_id uuid,
    add column if not exists problem_title text,
    add column if not exists difficulty text,
    add column if not exists status text,
    add column if not exists submitted_code text,
    add column if not exists passed_tests integer not null default 0,
    add column if not exists total_tests integer not null default 0,
    add column if not exists duration_minutes integer,
    add column if not exists notes text,
    add column if not exists practiced_at timestamptz not null default timezone('utc', now()),
    add column if not exists created_at timestamptz not null default timezone('utc', now());

  -- Safe FK: code_snippets.topic_id -> programming_topics.id (only when types match, no FK exists, and no orphans)
  select data_type into v_col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'code_snippets' and column_name = 'topic_id';
  select data_type into v_ref_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'programming_topics' and column_name = 'id';
  select exists (
    select 1
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.table_name = 'code_snippets'
       and tc.constraint_type = 'FOREIGN KEY'
       and kcu.column_name = 'topic_id'
  ) into v_has_fk;

  if v_col_type = 'uuid' and v_ref_type = 'uuid' and not v_has_fk then
    execute $q$
      select exists (
        select 1 from public.code_snippets cs
         where cs.topic_id is not null
           and not exists (select 1 from public.programming_topics pt where pt.id = cs.topic_id)
      )
    $q$ into v_has_orphans;

    if v_has_orphans then
      raise notice 'WARNING: Skipped FK code_snippets_topic_id_fkey because existing non-null topic_id rows have no match in public.programming_topics.';
    else
      alter table public.code_snippets
        add constraint code_snippets_topic_id_fkey
        foreign key (topic_id) references public.programming_topics (id) on delete set null;
    end if;
  elsif v_col_type is not null and v_col_type <> 'uuid' then
    raise notice 'WARNING: Skipped FK code_snippets_topic_id_fkey because code_snippets.topic_id is % (expected uuid).', v_col_type;
  end if;

  -- Safe FK: code_snippets.language_id -> programming_catalog_languages.id
  -- Only added when no FK already exists (preserves any existing FK to programming_languages).
  select data_type into v_col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'code_snippets' and column_name = 'language_id';
  select data_type into v_ref_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'programming_catalog_languages' and column_name = 'id';
  select exists (
    select 1
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.table_name = 'code_snippets'
       and tc.constraint_type = 'FOREIGN KEY'
       and kcu.column_name = 'language_id'
  ) into v_has_fk;

  if v_col_type = 'uuid' and v_ref_type = 'uuid' and not v_has_fk then
    execute $q$
      select exists (
        select 1 from public.code_snippets cs
         where cs.language_id is not null
           and not exists (select 1 from public.programming_catalog_languages cl where cl.id = cs.language_id)
      )
    $q$ into v_has_orphans;

    if v_has_orphans then
      raise notice 'WARNING: Skipped FK code_snippets_language_id_catalog_fkey because existing non-null language_id rows have no match in public.programming_catalog_languages.';
    else
      alter table public.code_snippets
        add constraint code_snippets_language_id_catalog_fkey
        foreign key (language_id) references public.programming_catalog_languages (id) on delete set null;
    end if;
  elsif v_col_type is not null and v_col_type <> 'uuid' then
    raise notice 'WARNING: Skipped FK code_snippets_language_id_catalog_fkey because code_snippets.language_id is % (expected uuid).', v_col_type;
  end if;

  -- Safe FK: coding_practice_logs.problem_id -> programming_problems.id
  select data_type into v_col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'coding_practice_logs' and column_name = 'problem_id';
  select data_type into v_ref_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'programming_problems' and column_name = 'id';
  select exists (
    select 1
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.table_name = 'coding_practice_logs'
       and tc.constraint_type = 'FOREIGN KEY'
       and kcu.column_name = 'problem_id'
  ) into v_has_fk;

  if v_col_type = 'uuid' and v_ref_type = 'uuid' and not v_has_fk then
    execute $q$
      select exists (
        select 1 from public.coding_practice_logs cpl
         where cpl.problem_id is not null
           and not exists (select 1 from public.programming_problems pp where pp.id = cpl.problem_id)
      )
    $q$ into v_has_orphans;

    if v_has_orphans then
      raise notice 'WARNING: Skipped FK coding_practice_logs_problem_id_fkey because existing non-null problem_id rows have no match in public.programming_problems.';
    else
      alter table public.coding_practice_logs
        add constraint coding_practice_logs_problem_id_fkey
        foreign key (problem_id) references public.programming_problems (id) on delete set null;
    end if;
  elsif v_col_type is not null and v_col_type <> 'uuid' then
    raise notice 'WARNING: Skipped FK coding_practice_logs_problem_id_fkey because coding_practice_logs.problem_id is % (expected uuid).', v_col_type;
  end if;

  -- Safe FK: coding_practice_logs.language_id -> programming_catalog_languages.id
  -- Only added when no FK already exists (preserves any existing FK to programming_languages).
  -- Uses ON DELETE SET NULL so historical practice logs are never deleted by catalog changes.
  select data_type into v_col_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'coding_practice_logs' and column_name = 'language_id';
  select data_type into v_ref_type
    from information_schema.columns
   where table_schema = 'public' and table_name = 'programming_catalog_languages' and column_name = 'id';
  select exists (
    select 1
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.table_name = 'coding_practice_logs'
       and tc.constraint_type = 'FOREIGN KEY'
       and kcu.column_name = 'language_id'
  ) into v_has_fk;

  if v_col_type = 'uuid' and v_ref_type = 'uuid' and not v_has_fk then
    execute $q$
      select exists (
        select 1 from public.coding_practice_logs cpl
         where cpl.language_id is not null
           and not exists (select 1 from public.programming_catalog_languages cl where cl.id = cpl.language_id)
      )
    $q$ into v_has_orphans;

    if v_has_orphans then
      raise notice 'WARNING: Skipped FK coding_practice_logs_language_id_catalog_fkey because existing non-null language_id rows have no match in public.programming_catalog_languages.';
    else
      alter table public.coding_practice_logs
        add constraint coding_practice_logs_language_id_catalog_fkey
        foreign key (language_id) references public.programming_catalog_languages (id) on delete set null;
    end if;
  elsif v_col_type is not null and v_col_type <> 'uuid' then
    raise notice 'WARNING: Skipped FK coding_practice_logs_language_id_catalog_fkey because coding_practice_logs.language_id is % (expected uuid).', v_col_type;
  end if;

  -- Guarded indexes: programming_problems
  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_problems'
       and column_name in ('language_id', 'difficulty', 'sort_order')
  ) = 3 then
    execute 'create index if not exists programming_problems_lang_diff_idx on public.programming_problems (language_id, difficulty, sort_order)';
  else
    raise notice 'Skipped index programming_problems_lang_diff_idx (missing language_id, difficulty, or sort_order).';
  end if;

  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_problems'
       and column_name in ('category', 'sort_order')
  ) = 2 then
    execute 'create index if not exists programming_problems_category_idx on public.programming_problems (category, sort_order)';
  else
    raise notice 'Skipped index programming_problems_category_idx (missing category or sort_order).';
  end if;

  -- Guarded indexes: programming_topic_progress
  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topic_progress'
       and column_name in ('user_id', 'is_completed')
  ) = 2 then
    execute 'create index if not exists programming_topic_progress_user_idx on public.programming_topic_progress (user_id, is_completed)';
  else
    raise notice 'Skipped index programming_topic_progress_user_idx (missing user_id or is_completed).';
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topic_progress'
       and column_name = 'topic_id'
  ) then
    execute 'create index if not exists programming_topic_progress_topic_idx on public.programming_topic_progress (topic_id)';
  else
    raise notice 'Skipped index programming_topic_progress_topic_idx (missing topic_id).';
  end if;

  -- Guarded indexes: code_snippets
  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'code_snippets'
       and column_name in ('user_id', 'updated_at')
  ) = 2 then
    execute 'create index if not exists code_snippets_user_updated_idx on public.code_snippets (user_id, updated_at desc)';
  else
    raise notice 'Skipped index code_snippets_user_updated_idx (missing user_id or updated_at).';
  end if;

  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'code_snippets'
       and column_name in ('user_id', 'language_id')
  ) = 2 then
    execute 'create index if not exists code_snippets_user_lang_idx on public.code_snippets (user_id, language_id) where language_id is not null';
  else
    raise notice 'Skipped index code_snippets_user_lang_idx (missing user_id or language_id).';
  end if;

  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'code_snippets'
       and column_name in ('user_id', 'topic_id')
  ) = 2 then
    execute 'create index if not exists code_snippets_user_topic_idx on public.code_snippets (user_id, topic_id) where topic_id is not null';
  else
    raise notice 'Skipped index code_snippets_user_topic_idx (missing user_id or topic_id).';
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'code_snippets'
       and column_name = 'tags'
       and data_type = 'ARRAY'
       and udt_name = '_text'
  ) then
    execute 'create index if not exists code_snippets_tags_gin_idx on public.code_snippets using gin (tags)';
  else
    raise notice 'Skipped index code_snippets_tags_gin_idx (tags column missing or not text[]).';
  end if;

  -- Guarded indexes: coding_practice_logs
  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'coding_practice_logs'
       and column_name in ('user_id', 'practiced_at')
  ) = 2 then
    execute 'create index if not exists coding_practice_logs_user_practiced_idx on public.coding_practice_logs (user_id, practiced_at desc)';
  else
    raise notice 'Skipped index coding_practice_logs_user_practiced_idx (missing user_id or practiced_at).';
  end if;

  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'coding_practice_logs'
       and column_name in ('user_id', 'problem_id', 'status')
  ) = 3 then
    execute 'create index if not exists coding_practice_logs_user_problem_idx on public.coding_practice_logs (user_id, problem_id, status) where problem_id is not null';
  else
    raise notice 'Skipped index coding_practice_logs_user_problem_idx (missing user_id, problem_id, or status).';
  end if;

  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'coding_practice_logs'
       and column_name in ('user_id', 'language_id', 'practiced_at')
  ) = 3 then
    execute 'create index if not exists coding_practice_logs_user_lang_idx on public.coding_practice_logs (user_id, language_id, practiced_at desc)';
  else
    raise notice 'Skipped index coding_practice_logs_user_lang_idx (missing user_id, language_id, or practiced_at).';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Integrity & Updated-at Triggers (SECURITY INVOKER — never drops existing)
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

    if new.language_id is not null and v_problem_lang_id <> new.language_id then
      raise exception 'Practice log language does not match the referenced problem language.'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

do $$
begin
  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topic_progress'
       and column_name in ('user_id', 'topic_id', 'is_completed', 'completed_at')
  ) = 4 and not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.programming_topic_progress'::regclass
       and tgname = 'check_programming_topic_progress_upgrade'
       and not tgisinternal
  ) then
    create trigger check_programming_topic_progress_upgrade
      before insert or update on public.programming_topic_progress
      for each row execute procedure public.sync_programming_topic_progress();
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topic_progress'
       and column_name = 'updated_at'
  ) and not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.programming_topic_progress'::regclass
       and tgname = 'set_programming_topic_progress_updated_at_upgrade'
       and not tgisinternal
  ) then
    create trigger set_programming_topic_progress_updated_at_upgrade
      before update on public.programming_topic_progress
      for each row execute procedure public.handle_updated_at();
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'code_snippets'
       and column_name = 'user_id'
  ) and not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.code_snippets'::regclass
       and tgname = 'guard_code_snippet_owner_upgrade'
       and not tgisinternal
  ) then
    create trigger guard_code_snippet_owner_upgrade
      before update on public.code_snippets
      for each row execute procedure public.protect_code_snippet_owner();
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'code_snippets'
       and column_name = 'updated_at'
  ) and not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.code_snippets'::regclass
       and tgname = 'set_code_snippets_updated_at_upgrade'
       and not tgisinternal
  ) then
    create trigger set_code_snippets_updated_at_upgrade
      before update on public.code_snippets
      for each row execute procedure public.handle_updated_at();
  end if;

  if (
    select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'coding_practice_logs'
       and column_name in ('user_id', 'problem_id', 'language_id')
  ) = 3 and not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.coding_practice_logs'::regclass
       and tgname = 'check_coding_practice_log_upgrade'
       and not tgisinternal
  ) then
    create trigger check_coding_practice_log_upgrade
      before insert or update on public.coding_practice_logs
      for each row execute procedure public.validate_coding_practice_log();
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Row Level Security & Least-Privilege Grants (additive — no drops)
--    - Never weakens existing write policies on public.programming_topics.
--    - Checks for user_id / owner_id / is_published / is_active before adding
--      a SELECT policy so private user rows are never exposed.
-- -----------------------------------------------------------------------------

alter table public.programming_catalog_languages enable row level security;
alter table public.programming_topics enable row level security;
alter table public.programming_problems enable row level security;
alter table public.programming_topic_progress enable row level security;
alter table public.code_snippets enable row level security;
alter table public.coding_practice_logs enable row level security;

-- Do NOT modify grants or RLS on user-owned public.programming_languages.
revoke all on table public.programming_catalog_languages from public, anon, authenticated;
grant select on table public.programming_catalog_languages to authenticated;

-- Never grant write privileges on programming_topics; lock anon out completely.
revoke all on table public.programming_topics from anon;
grant select on table public.programming_topics to authenticated;

revoke all on table public.programming_problems from public, anon, authenticated;
grant select on table public.programming_problems to authenticated;

revoke all on table public.programming_topic_progress from public, anon;
grant select, insert, update, delete on table public.programming_topic_progress to authenticated;

revoke all on table public.code_snippets from public, anon;
grant select, insert, update, delete on table public.code_snippets to authenticated;

revoke all on table public.coding_practice_logs from public, anon;
grant select, insert, update, delete on table public.coding_practice_logs to authenticated;

do $$
declare
  v_has_user_id boolean;
  v_has_owner_id boolean;
  v_has_created_by boolean;
  v_has_is_published boolean;
  v_has_is_active boolean;
  v_has_status boolean;
  v_has_topics_select_for_auth boolean;
  v_has_open_select_policy boolean;
begin
  -- Catalog SELECT policies (only added when absent for authenticated/public)
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'programming_catalog_languages'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Authenticated users can read catalog programming languages"
      on public.programming_catalog_languages
      for select to authenticated
      using (programming_catalog_languages.is_active = true);
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'programming_problems'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Authenticated users can read programming problems"
      on public.programming_problems
      for select to authenticated
      using (
        exists (
          select 1 from public.programming_catalog_languages l
           where l.id = programming_problems.language_id
             and l.is_active = true
        )
      );
  end if;

  -- Column-aware RLS handling on existing public.programming_topics
  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics' and column_name = 'user_id'
  ) into v_has_user_id;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics' and column_name = 'owner_id'
  ) into v_has_owner_id;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics' and column_name = 'is_published'
       and data_type = 'boolean'
  ) into v_has_is_published;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics' and column_name = 'is_active'
       and data_type = 'boolean'
  ) into v_has_is_active;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'status'
  ) into v_has_status;

  select exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'programming_topics'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) into v_has_topics_select_for_auth;

  select exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'programming_topics'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles) or 'anon' = any(roles))
       and regexp_replace(lower(coalesce(qual, '')), '[\s()]+', '', 'g') = 'true'
  ) into v_has_open_select_policy;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics' and column_name = 'created_by'
  ) into v_has_created_by;

  if (v_has_user_id or v_has_owner_id or v_has_created_by) and v_has_open_select_policy then
    raise notice 'WARNING: public.programming_topics has a user_id/owner_id/created_by column AND an existing USING (true) SELECT policy. Review and tighten it manually so private topics are not exposed.';
  end if;

  if v_has_created_by then
    raise notice 'NOTE: public.programming_topics has a created_by column; verify existing SELECT policies reflect intended shared vs private visibility.';
  end if;

  if v_has_status then
    raise notice 'NOTE: public.programming_topics has a status column; verify existing SELECT policies expose only published/active topics if drafts exist.';
  end if;

  if exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'programming_topics'
       and cmd in ('SELECT', 'ALL')
       and ('anon' = any(roles) or 'public' = any(roles))
  ) then
    raise notice 'WARNING: public.programming_topics has an existing policy targeting anon/public. Review it manually (table grants revoke anon access).';
  end if;

  if not v_has_topics_select_for_auth then
    if v_has_user_id then
      execute $policy$
        create policy "Authenticated users can read shared or own programming topics"
          on public.programming_topics
          for select to authenticated
          using (
            programming_topics.user_id is null
            or programming_topics.user_id = auth.uid()
          )
      $policy$;
    elsif v_has_owner_id then
      execute $policy$
        create policy "Authenticated users can read shared or own programming topics"
          on public.programming_topics
          for select to authenticated
          using (
            programming_topics.owner_id is null
            or programming_topics.owner_id = auth.uid()
          )
      $policy$;
    elsif v_has_created_by then
      execute $policy$
        create policy "Authenticated users can read shared or own programming topics"
          on public.programming_topics
          for select to authenticated
          using (
            programming_topics.created_by is null
            or programming_topics.created_by = auth.uid()
          )
      $policy$;
    elsif v_has_is_published then
      execute $policy$
        create policy "Authenticated users can read published programming topics"
          on public.programming_topics
          for select to authenticated
          using (programming_topics.is_published = true)
      $policy$;
    elsif v_has_is_active then
      execute $policy$
        create policy "Authenticated users can read active programming topics"
          on public.programming_topics
          for select to authenticated
          using (programming_topics.is_active = true)
      $policy$;
    elsif v_has_status then
      execute $policy$
        create policy "Authenticated users can read published programming topics"
          on public.programming_topics
          for select to authenticated
          using (lower(coalesce(programming_topics.status::text, 'published')) in ('published', 'active', 'ready', 'available'))
      $policy$;
    else
      execute $policy$
        create policy "Authenticated users can read programming topics"
          on public.programming_topics
          for select to authenticated
          using (true)
      $policy$;
    end if;
  end if;

  -- programming_topic_progress (strict owner-scoped CRUD)
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topic_progress' and column_name = 'user_id'
  ) then
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'programming_topic_progress' and policyname = 'Users can read their own topic progress'
  ) then
    create policy "Users can read their own topic progress"
      on public.programming_topic_progress for select to authenticated
      using (auth.uid() = programming_topic_progress.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'programming_topic_progress' and policyname = 'Users can insert their own topic progress'
  ) then
    create policy "Users can insert their own topic progress"
      on public.programming_topic_progress for insert to authenticated
      with check (auth.uid() = programming_topic_progress.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'programming_topic_progress' and policyname = 'Users can update their own topic progress'
  ) then
    create policy "Users can update their own topic progress"
      on public.programming_topic_progress for update to authenticated
      using (auth.uid() = programming_topic_progress.user_id)
      with check (auth.uid() = programming_topic_progress.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'programming_topic_progress' and policyname = 'Users can delete their own topic progress'
  ) then
    create policy "Users can delete their own topic progress"
      on public.programming_topic_progress for delete to authenticated
      using (auth.uid() = programming_topic_progress.user_id);
  end if;

  else
    raise notice 'Skipped programming_topic_progress RLS policies (missing user_id column).';
  end if;

  -- code_snippets (strict owner-scoped CRUD)
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'code_snippets' and column_name = 'user_id'
  ) then
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'code_snippets' and policyname = 'Users can read their own code snippets'
  ) then
    create policy "Users can read their own code snippets"
      on public.code_snippets for select to authenticated
      using (auth.uid() = code_snippets.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'code_snippets' and policyname = 'Users can insert their own code snippets'
  ) then
    create policy "Users can insert their own code snippets"
      on public.code_snippets for insert to authenticated
      with check (auth.uid() = code_snippets.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'code_snippets' and policyname = 'Users can update their own code snippets'
  ) then
    create policy "Users can update their own code snippets"
      on public.code_snippets for update to authenticated
      using (auth.uid() = code_snippets.user_id)
      with check (auth.uid() = code_snippets.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'code_snippets' and policyname = 'Users can delete their own code snippets'
  ) then
    create policy "Users can delete their own code snippets"
      on public.code_snippets for delete to authenticated
      using (auth.uid() = code_snippets.user_id);
  end if;

  else
    raise notice 'Skipped code_snippets RLS policies (missing user_id column).';
  end if;

  -- coding_practice_logs (strict owner-scoped CRUD)
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'coding_practice_logs' and column_name = 'user_id'
  ) then
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'coding_practice_logs' and policyname = 'Users can read their own practice logs'
  ) then
    create policy "Users can read their own practice logs"
      on public.coding_practice_logs for select to authenticated
      using (auth.uid() = coding_practice_logs.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'coding_practice_logs' and policyname = 'Users can insert their own practice logs'
  ) then
    create policy "Users can insert their own practice logs"
      on public.coding_practice_logs for insert to authenticated
      with check (auth.uid() = coding_practice_logs.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'coding_practice_logs' and policyname = 'Users can update their own practice logs'
  ) then
    create policy "Users can update their own practice logs"
      on public.coding_practice_logs for update to authenticated
      using (auth.uid() = coding_practice_logs.user_id)
      with check (auth.uid() = coding_practice_logs.user_id);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'coding_practice_logs' and policyname = 'Users can delete their own practice logs'
  ) then
    create policy "Users can delete their own practice logs"
      on public.coding_practice_logs for delete to authenticated
      using (auth.uid() = coding_practice_logs.user_id);
  end if;
  else
    raise notice 'Skipped coding_practice_logs RLS policies (missing user_id column).';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Idempotent Starter Practice Problems (dollar-quoted starter code — zero
--    fragile quote/backslash escaping; guarded per catalog slug; no mock data)
-- -----------------------------------------------------------------------------

do $$
declare
  v_req_cols_count integer;
  v_has_unique_lang_slug boolean := false;
  v_has_extra_notnull boolean := false;
begin
  select count(*) into v_req_cols_count
    from information_schema.columns
   where table_schema = 'public'
     and table_name = 'programming_problems'
     and column_name in (
       'language_id', 'slug', 'title', 'category', 'difficulty', 'description',
       'examples', 'constraints', 'sample_test_cases', 'starter_code',
       'function_name', 'hint', 'sort_order'
     );

  select exists (
    select 1
      from pg_index ix
      join pg_attribute a1 on a1.attrelid = ix.indrelid and a1.attname = 'language_id'
      join pg_attribute a2 on a2.attrelid = ix.indrelid and a2.attname = 'slug'
     where ix.indrelid = 'public.programming_problems'::regclass
       and ix.indisunique
       and ix.indnatts = 2
       and ix.indpred is null
       and a1.attnum = any(ix.indkey::int2[])
       and a2.attnum = any(ix.indkey::int2[])
  ) into v_has_unique_lang_slug;

  select exists (
    select 1
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'programming_problems'
       and is_nullable = 'NO'
       and column_default is null
       and column_name not in (
         'id', 'language_id', 'slug', 'title', 'category', 'difficulty', 'description',
         'examples', 'constraints', 'sample_test_cases', 'starter_code',
         'function_name', 'hint', 'sort_order', 'created_at'
       )
  ) into v_has_extra_notnull;

  if v_req_cols_count <> 13 or not v_has_unique_lang_slug or v_has_extra_notnull then
    raise notice 'Skipped programming_problems starter seed (req_cols=%/13, unique_lang_slug=%, extra_notnull=%).',
      v_req_cols_count, v_has_unique_lang_slug, v_has_extra_notnull;
    return;
  end if;

  if exists (select 1 from public.programming_catalog_languages where slug = 'javascript') then
    with langs as (select id, slug from public.programming_catalog_languages)
    insert into public.programming_problems (
      language_id, slug, title, category, difficulty, description, examples, constraints, sample_test_cases, starter_code, function_name, hint, sort_order
    )
    values
      (
        (select id from langs where slug = 'javascript' limit 1),
        'js-two-sum',
        'Two Sum Indices',
        'Hash Maps',
        'beginner',
        'Given an array of integers nums and an integer target, return the indices [i, j] (i < j) of the two numbers that add up to target. Return [] if no valid pair exists.',
        '[{"input": "nums = [2, 7, 11, 15], target = 9", "output": "[0, 1]", "explanation": "nums[0] + nums[1] = 2 + 7 = 9."}, {"input": "nums = [3, 2, 4], target = 6", "output": "[1, 2]"}]'::jsonb,
        '["2 <= nums.length <= 10^4", "Each input has at most one valid pair.", "Do not reuse the same element twice."]'::jsonb,
        '[{"id": "tc1", "label": "Basic pair", "input": [[2, 7, 11, 15], 9], "expectedOutput": [0, 1]}, {"id": "tc2", "label": "Non-zero start", "input": [[3, 2, 4], 6], "expectedOutput": [1, 2]}, {"id": "tc3", "label": "Duplicate values", "input": [[3, 3], 6], "expectedOutput": [0, 1]}, {"id": "tc4", "label": "No match", "input": [[1, 2, 3], 10], "expectedOutput": []}]'::jsonb,
$code$function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}
$code$,
        'twoSum',
        'Store each visited number and its index inside a Map, and look up target - nums[i] on each iteration.',
        1
      ),
      (
        (select id from langs where slug = 'javascript' limit 1),
        'js-valid-palindrome',
        'Valid Palindrome',
        'Strings',
        'beginner',
        'Return true if a string reads the same forward and backward after converting all letters to lowercase and removing non-alphanumeric characters.',
        '[{"input": "\"A man, a plan, a canal: Panama\"", "output": "true"}, {"input": "\"race a car\"", "output": "false"}]'::jsonb,
        '["0 <= s.length <= 10^5", "Ignore case, spaces, and punctuation."]'::jsonb,
        '[{"id": "tc1", "label": "Classic palindrome", "input": ["A man, a plan, a canal: Panama"], "expectedOutput": true}, {"id": "tc2", "label": "Not a palindrome", "input": ["race a car"], "expectedOutput": false}, {"id": "tc3", "label": "Empty string", "input": ["   "], "expectedOutput": true}]'::jsonb,
$code$function isPalindrome(s) {
  const cleaned = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  let left = 0, right = cleaned.length - 1;
  while (left < right) {
    if (cleaned[left] !== cleaned[right]) return false;
    left++; right--;
  }
  return true;
}
$code$,
        'isPalindrome',
        'Strip non-alphanumeric characters first, then compare mirrored characters using two pointers.',
        2
      ),
      (
        (select id from langs where slug = 'javascript' limit 1),
        'js-valid-parentheses',
        'Balanced Brackets',
        'Stacks',
        'intermediate',
        'Given a string containing only (), {}, and [], determine if every opening bracket is closed by the same type in the correct order.',
        '[{"input": "\"({[]})\"", "output": "true"}, {"input": "\"(]\"", "output": "false"}]'::jsonb,
        '["1 <= s.length <= 10^4", "Input consists only of bracket characters."]'::jsonb,
        '[{"id": "tc1", "label": "Nested valid", "input": ["({[]})"], "expectedOutput": true}, {"id": "tc2", "label": "Mismatched pair", "input": ["(]"], "expectedOutput": false}, {"id": "tc3", "label": "Unclosed opener", "input": ["((("], "expectedOutput": false}, {"id": "tc4", "label": "Sequential valid", "input": ["()[]{}"], "expectedOutput": true}]'::jsonb,
$code$function isValidBrackets(s) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const ch of s) {
    if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);
    else if (stack.pop() !== pairs[ch]) return false;
  }
  return stack.length === 0;
}
$code$,
        'isValidBrackets',
        'Push opening brackets onto a stack; whenever a closing bracket appears, check that it matches the top of the stack.',
        3
      ),
      (
        (select id from langs where slug = 'javascript' limit 1),
        'js-max-subarray',
        'Maximum Subarray Sum',
        'Dynamic Programming',
        'advanced',
        'Find the contiguous non-empty subarray within nums that has the largest sum and return that sum (Kadane algorithm).',
        '[{"input": "[-2, 1, -3, 4, -1, 2, 1, -5, 4]", "output": "6", "explanation": "Subarray [4, -1, 2, 1] sums to 6."}, {"input": "[-5, -2, -9]", "output": "-2"}]'::jsonb,
        '["1 <= nums.length <= 10^5", "Numbers may be negative."]'::jsonb,
        '[{"id": "tc1", "label": "Mixed signs", "input": [[-2, 1, -3, 4, -1, 2, 1, -5, 4]], "expectedOutput": 6}, {"id": "tc2", "label": "All negative", "input": [[-5, -2, -9]], "expectedOutput": -2}, {"id": "tc3", "label": "Single element", "input": [[7]], "expectedOutput": 7}]'::jsonb,
$code$function maxSubArray(nums) {
  let current = nums[0], best = nums[0];
  for (let i = 1; i < nums.length; i++) {
    current = Math.max(nums[i], current + nums[i]);
    best = Math.max(best, current);
  }
  return best;
}
$code$,
        'maxSubArray',
        'At each index, decide whether starting fresh at nums[i] beats extending the previous running sum.',
        4
      )
    on conflict (language_id, slug) do nothing;
  end if;

  if exists (select 1 from public.programming_catalog_languages where slug = 'python') then
    with langs as (select id, slug from public.programming_catalog_languages)
    insert into public.programming_problems (
      language_id, slug, title, category, difficulty, description, examples, constraints, sample_test_cases, starter_code, function_name, hint, sort_order
    )
    values
      (
        (select id from langs where slug = 'python' limit 1),
        'py-fizz-buzz',
        'FizzBuzz Sequence',
        'Control Flow',
        'beginner',
        'Return a list of strings from 1 to n where multiples of 3 become "Fizz", multiples of 5 become "Buzz", and multiples of both become "FizzBuzz".',
        '[{"input": "n = 5", "output": "[\"1\", \"2\", \"Fizz\", \"4\", \"Buzz\"]"}]'::jsonb,
        '["1 <= n <= 10^4"]'::jsonb,
        '[{"id": "tc1", "label": "n = 5", "input": [5], "expectedOutput": ["1", "2", "Fizz", "4", "Buzz"]}]'::jsonb,
$code$def fizz_buzz(n: int) -> list[str]:
    result = []
    for i in range(1, n + 1):
        if i % 15 == 0:
            result.append("FizzBuzz")
        elif i % 3 == 0:
            result.append("Fizz")
        elif i % 5 == 0:
            result.append("Buzz")
        else:
            result.append(str(i))
    return result
$code$,
        null,
        'Check divisibility by 15 before checking 3 or 5 individually.',
        1
      ),
      (
        (select id from langs where slug = 'python' limit 1),
        'py-group-anagrams',
        'Group Anagrams',
        'Hash Maps',
        'intermediate',
        'Given a list of lowercase words, group strings that are anagrams of each other into sublists.',
        '[{"input": "[\"eat\", \"tea\", \"tan\", \"ate\", \"nat\", \"bat\"]", "output": "[[\"eat\", \"tea\", \"ate\"], [\"tan\", \"nat\"], [\"bat\"]]"}]'::jsonb,
        '["1 <= len(words) <= 10^4", "Words contain lowercase English letters."]'::jsonb,
        '[{"id": "tc1", "label": "Standard groups", "input": [["eat", "tea", "tan", "ate", "nat", "bat"]], "expectedOutput": [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]]}]'::jsonb,
$code$from collections import defaultdict

def group_anagrams(words: list[str]) -> list[list[str]]:
    groups = defaultdict(list)
    for word in words:
        groups[tuple(sorted(word))].append(word)
    return list(groups.values())
$code$,
        null,
        'Two words are anagrams if their sorted letter tuple or 26-letter frequency tuple matches.',
        2
      )
    on conflict (language_id, slug) do nothing;
  end if;

  if exists (select 1 from public.programming_catalog_languages where slug = 'java') then
    with langs as (select id, slug from public.programming_catalog_languages)
    insert into public.programming_problems (
      language_id, slug, title, category, difficulty, description, examples, constraints, sample_test_cases, starter_code, function_name, hint, sort_order
    )
    values
      (
        (select id from langs where slug = 'java' limit 1),
        'java-reverse-linked-list',
        'Reverse Singly Linked List',
        'Linked Lists',
        'intermediate',
        'Reverse a singly linked list iteratively and return the new head node.',
        '[{"input": "1 -> 2 -> 3 -> null", "output": "3 -> 2 -> 1 -> null"}]'::jsonb,
        '["0 <= nodes <= 5000", "Aim for O(n) time and O(1) extra space."]'::jsonb,
        '[{"id": "tc1", "label": "Three nodes", "input": [[1, 2, 3]], "expectedOutput": [3, 2, 1]}, {"id": "tc2", "label": "Empty list", "input": [[]], "expectedOutput": []}]'::jsonb,
$code$class Solution {
    public ListNode reverseList(ListNode head) {
        ListNode prev = null, curr = head;
        while (curr != null) {
            ListNode next = curr.next;
            curr.next = prev;
            prev = curr;
            curr = next;
        }
        return prev;
    }
}
$code$,
        null,
        'Save curr.next before flipping the pointer to prev so you do not lose the rest of the list.',
        1
      )
    on conflict (language_id, slug) do nothing;
  end if;

  if exists (select 1 from public.programming_catalog_languages where slug = 'sql') then
    with langs as (select id, slug from public.programming_catalog_languages)
    insert into public.programming_problems (
      language_id, slug, title, category, difficulty, description, examples, constraints, sample_test_cases, starter_code, function_name, hint, sort_order
    )
    values
      (
        (select id from langs where slug = 'sql' limit 1),
        'sql-top-subjects-by-time',
        'Top Subjects by Study Time',
        'Aggregations',
        'beginner',
        'Write a PostgreSQL query returning each active subject name along with its total completed study minutes, ordered highest first.',
        '[{"input": "Tables: subjects(id, name, is_archived), study_sessions(subject_id, duration_minutes, ended_at)", "output": "Columns: subject_name, total_minutes"}]'::jsonb,
        '["Exclude archived subjects.", "Include subjects with zero completed sessions as 0."]'::jsonb,
        '[{"id": "tc1", "label": "Includes zero-session subject", "input": ["Active subject with no completed sessions"], "expectedOutput": "total_minutes = 0"}]'::jsonb,
$code$SELECT
  s.name AS subject_name,
  COALESCE(SUM(ss.duration_minutes), 0) AS total_minutes
FROM public.subjects s
LEFT JOIN public.study_sessions ss
  ON ss.subject_id = s.id
 AND ss.ended_at IS NOT NULL
WHERE s.is_archived = false
GROUP BY s.id, s.name
ORDER BY total_minutes DESC;
$code$,
        null,
        'Place ss.ended_at IS NOT NULL inside the LEFT JOIN ON clause rather than WHERE.',
        1
      )
    on conflict (language_id, slug) do nothing;
  end if;
end;
$$;

commit;

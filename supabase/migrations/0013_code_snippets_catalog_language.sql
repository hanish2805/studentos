-- =============================================================================
-- StudentOS — Migration 0013: Add catalog_language_id to public.code_snippets
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Purpose:
--   Resolves foreign-key violation `code_snippets_language_id_user_id_fkey`
--   when saving snippets from the Programming Hub catalog languages.
--
--   - Preserves existing `public.code_snippets.language_id` and its composite
--     foreign key to user-owned `public.programming_languages (id, user_id)`.
--   - Adds a separate nullable `catalog_language_id uuid` column referencing
--     `public.programming_catalog_languages (id) on delete set null`.
--   - Never drops, renames, alters, or deletes existing foreign keys, tables,
--     policies, triggers, columns, or user records.
--   - Safe and idempotent to rerun.
--   - Do NOT execute automatically against production; review NOTICE/WARNING
--     output inside BEGIN ... ROLLBACK in the Supabase SQL Editor first.
-- =============================================================================

begin;

-- 1. Verify prerequisite tables and inspect existing language_id FKs (read-only)
do $$
declare
  v_rec record;
  v_catalog_id_type text;
begin
  if to_regclass('public.code_snippets') is null then
    raise exception 'Expected existing table public.code_snippets was not found.';
  end if;

  if to_regclass('public.programming_catalog_languages') is null then
    raise exception 'Expected table public.programming_catalog_languages was not found. Apply 0010_programming_hub_upgrade.sql first.';
  end if;

  select c.data_type
    into v_catalog_id_type
    from information_schema.columns c
   where c.table_schema = 'public'
     and c.table_name = 'programming_catalog_languages'
     and c.column_name = 'id';

  if v_catalog_id_type <> 'uuid' then
    raise exception 'Expected public.programming_catalog_languages.id to be uuid (found %).', v_catalog_id_type;
  end if;

  for v_rec in
    select tc.constraint_name,
           array_agg(kcu.column_name order by kcu.ordinal_position) as fk_cols,
           ccu.table_name as ref_table
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
      join information_schema.constraint_column_usage ccu
        on ccu.constraint_schema = tc.constraint_schema
       and ccu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.table_name = 'code_snippets'
       and tc.constraint_type = 'FOREIGN KEY'
     group by tc.constraint_name, ccu.table_name
     order by tc.constraint_name
  loop
    raise notice 'Preserved existing code_snippets FK (untouched): % (%) -> %',
      v_rec.constraint_name, array_to_string(v_rec.fk_cols, ', '), v_rec.ref_table;
  end loop;
end;
$$;

-- 2. Add nullable catalog_language_id (without inline FK so checks run first)
alter table public.code_snippets
  add column if not exists catalog_language_id uuid;

-- 3. Validate column type, existing FK constraints, and orphan records before
--    adding the foreign key to public.programming_catalog_languages (id)
do $$
declare
  v_col_type text;
  v_has_fk boolean;
  v_has_orphans boolean;
  v_has_user_id boolean;
begin
  select c.data_type
    into v_col_type
    from information_schema.columns c
   where c.table_schema = 'public'
     and c.table_name = 'code_snippets'
     and c.column_name = 'catalog_language_id';

  select exists (
    select 1
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on kcu.constraint_schema = tc.constraint_schema
       and kcu.constraint_name = tc.constraint_name
     where tc.table_schema = 'public'
       and tc.table_name = 'code_snippets'
       and tc.constraint_type = 'FOREIGN KEY'
       and kcu.column_name = 'catalog_language_id'
  ) into v_has_fk;

  if v_col_type is null then
    raise notice 'WARNING: Column public.code_snippets.catalog_language_id not found; skipped FK and index.';
    return;
  end if;

  if v_col_type <> 'uuid' then
    raise notice 'WARNING: Skipped FK code_snippets_catalog_language_id_fkey because catalog_language_id is % (expected uuid).', v_col_type;
  elsif v_has_fk then
    raise notice 'Existing FK on public.code_snippets.catalog_language_id preserved (no changes needed).';
  else
    execute $q$
      select exists (
        select 1
          from public.code_snippets cs
         where cs.catalog_language_id is not null
           and not exists (
             select 1
               from public.programming_catalog_languages cl
              where cl.id = cs.catalog_language_id
           )
      )
    $q$ into v_has_orphans;

    if v_has_orphans then
      raise notice 'WARNING: Skipped FK code_snippets_catalog_language_id_fkey because existing non-null catalog_language_id rows have no match in public.programming_catalog_languages. Clean up orphan references before adding the FK.';
    else
      alter table public.code_snippets
        add constraint code_snippets_catalog_language_id_fkey
        foreign key (catalog_language_id)
        references public.programming_catalog_languages (id)
        on delete set null;
      raise notice 'Added FK code_snippets_catalog_language_id_fkey -> public.programming_catalog_languages (id) ON DELETE SET NULL.';
    end if;
  end if;

  -- 4. Guarded partial index for fast per-user catalog language filtering
  select exists (
    select 1
      from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name = 'code_snippets'
       and c.column_name = 'user_id'
  ) into v_has_user_id;

  if v_has_user_id then
    execute 'create index if not exists code_snippets_user_catalog_lang_idx on public.code_snippets (user_id, catalog_language_id) where catalog_language_id is not null';
  else
    raise notice 'Skipped index code_snippets_user_catalog_lang_idx (missing user_id column).';
  end if;
end;
$$;

commit;

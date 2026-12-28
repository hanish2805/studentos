-- =============================================================================
-- StudentOS — Migration 0012: Standalone Additive Audit & Upgrade
--   (Collaboration Hub + Programming Hub)
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Purpose:
--   Standalone, idempotent, strictly additive migration that does NOT assume
--   migrations 0009, 0010, or 0011 were applied — and is also safe to run if
--   any of them already were. Preserves all migrations 0001–0010 untouched.
--
-- Existing production tables expected:
--   - public.collaboration_teams
--   - public.collaboration_team_members       (roles: owner, leader, member)
--   - public.collaboration_team_invitations   (invited_by, invited_user_id,
--                                              invited_email,
--                                              invitation_token_hash, status)
--   - public.programming_languages
--   - public.programming_topics               (title, description, difficulty,
--                                              status, sort_order)
--
-- Strict safety guarantees:
--   - Wrapped in BEGIN ... COMMIT for atomic execution.
--   - Does NOT drop, recreate, truncate, rename, or overwrite any existing
--     table, column, policy, trigger, constraint, or row.
--   - Preserves invited_by, invited_user_id, invited_email,
--     invitation_token_hash, and roles ('owner', 'leader', 'member').
--   - Dynamically writes 'declined' or 'rejected' in respond_team_invitation()
--     to match the live status CHECK constraint or enum without weakening it.
--   - Detects existing owner-membership triggers (including
--     collaboration_team_owner_membership) to prevent duplicate side effects.
--   - Never exposes invitation_token_hash to anon or authenticated roles.
--   - Validates HTTPS-only learning resources on programming_topics via
--     public.is_valid_https_resources(jsonb).
--   - Never weakens existing write policies or grants writes on catalog tables.
--   - Uses PostgreSQL dollar-quoted ($code$...$code$) literals for all starter
--     code blocks.
--   - Do NOT assume deployed: review NOTICE output in Supabase SQL Editor
--     (dry-run with ROLLBACK instead of COMMIT first).
-- =============================================================================

begin;

create extension if not exists "pgcrypto";

-- =============================================================================
-- PART 1: READ-ONLY PREREQUISITE & LIVE-SCHEMA DIAGNOSTIC AUDIT
-- =============================================================================
do $$
declare
  v_rec record;
  v_has_status_check boolean := false;
  v_lang_id_type text;
  v_topic_id_type text;
begin
  if to_regprocedure('public.handle_updated_at()') is null then
    raise exception 'Missing prerequisite function public.handle_updated_at(). Apply 0001_studentos_phase1.sql first.';
  end if;

  if to_regclass('public.profiles') is null then
    raise exception 'Missing prerequisite table public.profiles. Apply 0001_studentos_phase1.sql first.';
  end if;

  if to_regclass('public.overall_study_progress') is null then
    raise exception 'Missing prerequisite view public.overall_study_progress. Apply 0005_study_progress.sql first.';
  end if;

  if to_regclass('public.collaboration_teams') is null
     or to_regclass('public.collaboration_team_members') is null
     or to_regclass('public.collaboration_team_invitations') is null then
    raise exception 'Expected existing Collaboration Hub tables (collaboration_teams, collaboration_team_members, collaboration_team_invitations) were not found.';
  end if;

  if to_regclass('public.programming_languages') is null
     or to_regclass('public.programming_topics') is null then
    raise exception 'Expected existing Programming Hub tables (programming_languages, programming_topics) were not found.';
  end if;

  -- Confirm expected core collaboration columns
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_teams' and column_name = 'owner_id'
  ) then
    raise exception 'Expected column public.collaboration_teams.owner_id was not found.';
  end if;

  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_members' and column_name = 'team_id'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_members' and column_name = 'user_id'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_members' and column_name = 'role'
  ) then
    raise exception 'Expected columns (team_id, user_id, role) missing on public.collaboration_team_members.';
  end if;

  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_invitations' and column_name = 'invited_by'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_invitations' and column_name = 'invited_user_id'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_invitations' and column_name = 'invited_email'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_invitations' and column_name = 'invitation_token_hash'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_team_invitations' and column_name = 'status'
  ) then
    raise exception 'Expected invitation columns (invited_by, invited_user_id, invited_email, invitation_token_hash, status) missing on public.collaboration_team_invitations.';
  end if;

  -- Confirm UUID primary keys on programming catalog tables
  select c.data_type
    into v_lang_id_type
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'programming_languages' and c.column_name = 'id';

  if v_lang_id_type is distinct from 'uuid' then
    raise exception 'Expected public.programming_languages.id to be uuid (found %).', coalesce(v_lang_id_type, 'missing');
  end if;

  select c.data_type
    into v_topic_id_type
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'programming_topics' and c.column_name = 'id';

  if v_topic_id_type is distinct from 'uuid' then
    raise exception 'Expected public.programming_topics.id to be uuid (found %).', coalesce(v_topic_id_type, 'missing');
  end if;

  -- Read-only constraint audit
  for v_rec in
    select c.conname, pg_get_constraintdef(c.oid) as condef
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_invitations'::regclass
       and c.contype = 'c'
       and a.attname = 'status'
  loop
    v_has_status_check := true;
    raise notice 'Preserved invitation status constraint: % => %', v_rec.conname, v_rec.condef;
  end loop;

  if not v_has_status_check then
    raise notice 'No CHECK constraint found on public.collaboration_team_invitations.status.';
  end if;

  -- Read-only trigger audit
  for v_rec in
    select t.tgrelid::regclass::text as table_name, t.tgname, p.proname
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid in (
       'public.collaboration_teams'::regclass,
       'public.collaboration_team_members'::regclass,
       'public.collaboration_team_invitations'::regclass,
       'public.programming_languages'::regclass,
       'public.programming_topics'::regclass
     )
       and not t.tgisinternal
     order by table_name, t.tgname
  loop
    raise notice 'Preserved trigger: % -> % (fn: %)', v_rec.table_name, v_rec.tgname, v_rec.proname;
  end loop;

  -- Read-only programming_topics column & constraint audit (language_id, user_id, owner_id, status, difficulty)
  for v_rec in
    select c.column_name, c.data_type, c.is_nullable, c.column_default
      from information_schema.columns c
     where c.table_schema = 'public'
       and c.table_name = 'programming_topics'
       and c.column_name in ('language_id', 'user_id', 'owner_id', 'created_by', 'status', 'difficulty')
     order by c.ordinal_position
  loop
    raise notice 'Preserved programming_topics column: % (% nullable=% default=%)',
      v_rec.column_name, v_rec.data_type, v_rec.is_nullable, coalesce(v_rec.column_default, 'none');
    if v_rec.column_name = 'language_id' and v_rec.data_type <> 'uuid' then
      raise notice 'WARNING: programming_topics.language_id is % (expected uuid to match programming_languages.id).', v_rec.data_type;
    end if;
    if v_rec.column_name in ('user_id', 'owner_id') and v_rec.is_nullable = 'NO' then
      raise notice 'WARNING: programming_topics.% is NOT NULL; verify RLS policies match user-owned topic visibility.', v_rec.column_name;
    end if;
  end loop;

  for v_rec in
    select c.conname, c.contype, a.attname, pg_get_constraintdef(c.oid) as condef
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.programming_topics'::regclass
       and c.contype in ('c', 'f', 'u')
       and a.attname in ('language_id', 'user_id', 'owner_id', 'status', 'difficulty')
     order by a.attname, c.conname
  loop
    raise notice 'Preserved programming_topics constraint on % [type=%]: % => %',
      v_rec.attname, v_rec.contype, v_rec.conname, v_rec.condef;
  end loop;

  -- Read-only policy audit
  for v_rec in
    select tablename, policyname, cmd, roles, qual, with_check
      from pg_policies
     where schemaname = 'public'
       and tablename in (
         'collaboration_teams',
         'collaboration_team_members',
         'collaboration_team_invitations',
         'programming_languages',
         'programming_topics'
       )
     order by tablename, policyname
  loop
    raise notice 'Preserved policy: %.% [%] roles=% using=(%) with_check=(%)',
      v_rec.tablename, v_rec.policyname, v_rec.cmd, v_rec.roles, coalesce(v_rec.qual, ''), coalesce(v_rec.with_check, '');
    if v_rec.tablename = 'programming_topics'
       and v_rec.cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
       and ('authenticated' = any(v_rec.roles) or 'public' = any(v_rec.roles) or 'anon' = any(v_rec.roles))
       and (
         regexp_replace(lower(coalesce(v_rec.qual, '')), '[\s()]+', '', 'g') = 'true'
         or regexp_replace(lower(coalesce(v_rec.with_check, '')), '[\s()]+', '', 'g') = 'true'
       ) then
      raise notice 'WARNING: Overly permissive write policy on public.programming_topics: % [%]. Review manually.',
        v_rec.policyname, v_rec.cmd;
    end if;
  end loop;

  -- Read-only RPC overload audit
  for v_rec in
    select p.proname, count(*) as overload_count
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in (
         'create_team_invitation',
         'get_my_pending_invitations',
         'respond_team_invitation',
         'revoke_team_invitation',
         'remove_team_member',
         'update_team_member_role',
         'leave_collaboration_team',
         'get_team_member_profiles',
         'get_team_shared_study_progress'
       )
     group by p.proname
    having count(*) > 1
  loop
    raise notice 'WARNING: Function public.% has % overloads; verify PostgREST RPC resolution.',
      v_rec.proname, v_rec.overload_count;
  end loop;

  -- Read-only NOT NULL column audit (detects unexpected required columns)
  for v_rec in
    select table_name, column_name, data_type
      from information_schema.columns
     where table_schema = 'public'
       and table_name in (
         'collaboration_teams',
         'collaboration_team_members',
         'collaboration_team_invitations',
         'programming_languages',
         'programming_topics'
       )
       and is_nullable = 'NO'
       and column_default is null
       and column_name not in (
         'id', 'name', 'owner_id', 'team_id', 'user_id', 'role',
         'invited_by', 'invited_email', 'invitation_token_hash', 'status',
         'expires_at', 'slug', 'title', 'difficulty', 'sort_order'
       )
     order by table_name, ordinal_position
  loop
    raise notice 'WARNING: Extra NOT NULL column with no default: %.% (%). Verify INSERT statements supply it.',
      v_rec.table_name, v_rec.column_name, v_rec.data_type;
  end loop;
end;
$$;

-- =============================================================================
-- PART 2: COLLABORATION HUB — ADDITIVE SCHEMA, HELPERS, TRIGGERS, RLS & RPCs
-- =============================================================================

-- 2.1 Add only missing columns on existing Collaboration Hub tables
alter table public.collaboration_teams
  add column if not exists description text,
  add column if not exists course_code text,
  add column if not exists is_archived boolean not null default false,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

alter table public.collaboration_team_members
  add column if not exists joined_at timestamptz not null default timezone('utc', now());

alter table public.collaboration_team_invitations
  add column if not exists role text not null default 'member',
  add column if not exists message text,
  add column if not exists expires_at timestamptz not null default (timezone('utc', now()) + interval '14 days'),
  add column if not exists responded_at timestamptz,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

-- Add CHECK constraints ONLY when absent on that column
do $$
declare
  v_has_rejected_rows boolean := false;
  v_has_declined_rows boolean := false;
begin
  if not exists (
    select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_members'::regclass
       and c.contype = 'c'
       and a.attname = 'role'
  ) then
    alter table public.collaboration_team_members
      add constraint collaboration_team_members_role_check
      check (role in ('owner', 'leader', 'member'));
  end if;

  if not exists (
    select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_invitations'::regclass
       and c.contype = 'c'
       and a.attname = 'role'
  ) then
    alter table public.collaboration_team_invitations
      add constraint collaboration_team_invitations_role_check
      check (role in ('leader', 'member'));
  end if;

  if not exists (
    select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_invitations'::regclass
       and c.contype = 'c'
       and a.attname = 'status'
  ) then
    select exists (
      select 1 from public.collaboration_team_invitations where status::text = 'rejected'
    ) into v_has_rejected_rows;
    select exists (
      select 1 from public.collaboration_team_invitations where status::text = 'declined'
    ) into v_has_declined_rows;

    if v_has_rejected_rows and v_has_declined_rows then
      alter table public.collaboration_team_invitations
        add constraint collaboration_team_invitations_status_check
        check (status in ('pending', 'accepted', 'declined', 'rejected', 'revoked', 'expired'));
    elsif v_has_rejected_rows then
      alter table public.collaboration_team_invitations
        add constraint collaboration_team_invitations_status_check
        check (status in ('pending', 'accepted', 'rejected', 'revoked', 'expired'));
    else
      alter table public.collaboration_team_invitations
        add constraint collaboration_team_invitations_status_check
        check (status in ('pending', 'accepted', 'declined', 'revoked', 'expired'));
    end if;
  end if;

  if not exists (
    select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_invitations'::regclass
       and c.contype = 'c'
       and a.attname = 'message'
  ) then
    alter table public.collaboration_team_invitations
      add constraint collaboration_team_invitations_message_len_check
      check (message is null or char_length(message) <= 500);
  end if;
end;
$$;

-- 2.2 Companion table: public.collaboration_team_activity
create table if not exists public.collaboration_team_activity (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.collaboration_teams (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  event_type text not null check (
    event_type in (
      'team_created',
      'team_updated',
      'member_invited',
      'member_joined',
      'member_removed',
      'member_left',
      'member_role_updated',
      'invitation_declined',
      'invitation_rejected',
      'invitation_revoked'
    )
  ),
  summary text not null check (char_length(trim(summary)) between 1 and 300),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default timezone('utc', now())
);

-- Report (never drop) if pre-existing event_type CHECK omits 'invitation_declined' or 'member_role_updated'
do $$
declare
  v_condef text;
begin
  select pg_get_constraintdef(c.oid)
    into v_condef
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
   where c.conrelid = 'public.collaboration_team_activity'::regclass
     and c.contype = 'c'
     and a.attname = 'event_type'
   limit 1;

  if v_condef is not null and position('''invitation_declined''' in v_condef) = 0 then
    raise notice 'Pre-existing collaboration_team_activity.event_type omits invitation_declined (preserved): %', v_condef;
  end if;
  if v_condef is not null and position('''member_role_updated''' in v_condef) = 0 then
    raise notice 'Pre-existing collaboration_team_activity.event_type omits member_role_updated (preserved): %', v_condef;
  end if;
end;
$$;

-- 2.3 Additive indexes (order-agnostic unique check prevents duplicates)
create index if not exists collaboration_teams_owner_archived_idx
  on public.collaboration_teams (owner_id, is_archived, created_at desc);

create index if not exists collaboration_teams_archived_updated_idx
  on public.collaboration_teams (is_archived, updated_at desc);

create index if not exists collaboration_team_members_user_team_idx
  on public.collaboration_team_members (user_id, team_id);

create index if not exists collaboration_team_members_team_role_idx
  on public.collaboration_team_members (team_id, role);

do $$
begin
  if not exists (
    select 1
      from pg_index ix
      join pg_attribute a1 on a1.attrelid = ix.indrelid and a1.attname = 'team_id'
      join pg_attribute a2 on a2.attrelid = ix.indrelid and a2.attname = 'user_id'
     where ix.indrelid = 'public.collaboration_team_members'::regclass
       and ix.indisunique
       and ix.indnatts = 2
       and ix.indpred is null
       and (
         (ix.indkey[0] = a1.attnum and ix.indkey[1] = a2.attnum)
         or (ix.indkey[0] = a2.attnum and ix.indkey[1] = a1.attnum)
       )
  ) then
    if exists (
      select 1
        from public.collaboration_team_members
       group by team_id, user_id
      having count(*) > 1
    ) then
      raise notice 'Skipped unique index collaboration_team_members_team_user_unique: duplicate memberships exist.';
    else
      execute 'create unique index collaboration_team_members_team_user_unique on public.collaboration_team_members (team_id, user_id)';
    end if;
  end if;
end;
$$;

create index if not exists collaboration_team_invitations_email_status_idx
  on public.collaboration_team_invitations (lower(invited_email), status, expires_at desc);

create index if not exists collaboration_team_invitations_team_status_idx
  on public.collaboration_team_invitations (team_id, status, created_at desc);

create index if not exists collaboration_team_invitations_invited_by_idx
  on public.collaboration_team_invitations (invited_by)
  where invited_by is not null;

create index if not exists collaboration_team_invitations_invited_user_idx
  on public.collaboration_team_invitations (invited_user_id)
  where invited_user_id is not null;

do $$
begin
  if not exists (
    select 1
      from pg_indexes
     where schemaname = 'public'
       and tablename = 'collaboration_team_invitations'
       and indexdef ilike 'CREATE UNIQUE INDEX%'
       and indexdef ilike '%team_id%'
       and indexdef ilike '%invited_email%'
       and indexdef ilike '%pending%'
  ) then
    if exists (
      select 1
        from public.collaboration_team_invitations
       where status::text = 'pending'
       group by team_id, lower(invited_email)
      having count(*) > 1
    ) then
      raise notice 'Skipped unique index collaboration_team_invitations_pending_unique: duplicate pending invitations exist.';
    else
      execute 'create unique index collaboration_team_invitations_pending_unique on public.collaboration_team_invitations (team_id, lower(invited_email)) where status = ''pending''';
    end if;
  end if;
end;
$$;

create index if not exists collaboration_team_activity_team_created_idx
  on public.collaboration_team_activity (team_id, created_at desc);

create index if not exists collaboration_team_activity_actor_idx
  on public.collaboration_team_activity (actor_id)
  where actor_id is not null;

-- 2.4 Non-recursive security & status-compatibility helpers
create or replace function public.current_user_email()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  jwt_email text;
  profile_email text;
begin
  if auth.uid() is null then
    return '';
  end if;

  jwt_email := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  if jwt_email <> '' then
    return jwt_email;
  end if;

  select lower(trim(p.email))
    into profile_email
    from public.profiles p
   where p.id = auth.uid();

  return coalesce(profile_email, '');
end;
$$;

create or replace function public.is_team_member(
  p_team_id uuid,
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.collaboration_team_members m
     where m.team_id = p_team_id
       and m.user_id = p_user_id
  );
$$;

create or replace function public.is_team_owner(
  p_team_id uuid,
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.collaboration_teams t
     where t.id = p_team_id
       and t.owner_id = p_user_id
  );
$$;

create or replace function public.get_team_member_role(
  p_team_id uuid,
  p_user_id uuid default auth.uid()
)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role::text
    from public.collaboration_team_members m
   where m.team_id = p_team_id
     and m.user_id = p_user_id
   limit 1;
$$;

create or replace function public.is_team_leader_or_owner(
  p_team_id uuid,
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.collaboration_teams t
     where t.id = p_team_id
       and t.owner_id = p_user_id
  )
  or exists (
    select 1
      from public.collaboration_team_members m
     where m.team_id = p_team_id
       and m.user_id = p_user_id
       and m.role::text in ('owner', 'leader')
  );
$$;

-- Internal-only helper: inspects live enum or CHECK constraints clause-by-clause
-- (splits compound AND clauses so "<> 'x' AND = ANY (ARRAY['pending','declined'])"
-- does not falsely treat 'declined' as negated).
create or replace function public.invitation_status_allowed(p_status text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_type_oid oid;
  v_typtype char;
  v_condef text;
  v_clause text;
  v_has_check boolean := false;
  v_quoted text := '''' || p_status || '''';
begin
  select a.atttypid, t.typtype
    into v_type_oid, v_typtype
    from pg_attribute a
    join pg_type t on t.oid = a.atttypid
   where a.attrelid = 'public.collaboration_team_invitations'::regclass
     and a.attname = 'status'
     and not a.attisdropped;

  if v_typtype = 'e' then
    return exists (
      select 1
        from pg_enum e
       where e.enumtypid = v_type_oid
         and e.enumlabel = p_status
    );
  end if;

  for v_condef in
    select pg_get_constraintdef(c.oid)
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_invitations'::regclass
       and c.contype = 'c'
       and a.attname = 'status'
  loop
    v_has_check := true;

    for v_clause in
      select trim(part)
        from regexp_split_to_table(v_condef, '\mAND\M', 'i') as part
    loop
      -- Negated clause (e.g. status <> 'x', status != 'x', status NOT IN (...),
      -- or pg_get_constraintdef's "<> ALL (ARRAY[...])").
      if v_clause ~* '(\mnot\s+in\M|<>|!=)' then
        if position(v_quoted in v_clause) > 0 then
          return false;
        end if;
      -- Positive allowlist clause (e.g. status = ANY (ARRAY[...]) or status IN (...)).
      elsif v_clause ~* '(=\s*any\s*\(|\min\s*\()' then
        if position(v_quoted in v_clause) = 0 then
          return false;
        end if;
      end if;
    end loop;
  end loop;

  if not v_has_check then
    return true;
  end if;

  return true;
end;
$$;

create or replace function public.get_invitation_decline_status()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_allows_declined boolean := public.invitation_status_allowed('declined');
  v_allows_rejected boolean := public.invitation_status_allowed('rejected');
begin
  if v_allows_declined then
    return 'declined';
  elsif v_allows_rejected then
    return 'rejected';
  else
    raise exception 'Existing collaboration_team_invitations.status constraint permits neither ''declined'' nor ''rejected''.'
      using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.current_user_email() from public, anon;
revoke all on function public.is_team_member(uuid, uuid) from public, anon;
revoke all on function public.is_team_owner(uuid, uuid) from public, anon;
revoke all on function public.get_team_member_role(uuid, uuid) from public, anon;
revoke all on function public.is_team_leader_or_owner(uuid, uuid) from public, anon;
revoke all on function public.invitation_status_allowed(text) from public, anon, authenticated;
revoke all on function public.get_invitation_decline_status() from public, anon, authenticated;

grant execute on function public.current_user_email() to authenticated;
grant execute on function public.is_team_member(uuid, uuid) to authenticated;
grant execute on function public.is_team_owner(uuid, uuid) to authenticated;
grant execute on function public.get_team_member_role(uuid, uuid) to authenticated;
grant execute on function public.is_team_leader_or_owner(uuid, uuid) to authenticated;

-- 2.5 Additive triggers (detects collaboration_team_owner_membership to avoid duplicates)
create or replace function public.protect_collaboration_team_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Cannot transfer or change team ownership directly.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.log_collaboration_team_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
      from public.collaboration_team_activity a
     where a.team_id = new.id
       and a.event_type = 'team_created'
  ) then
    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      new.id,
      new.owner_id,
      'team_created',
      left('Created team "' || new.name || '"', 300),
      jsonb_build_object('team_name', new.name)
    );
  end if;
  return new;
end;
$$;

create or replace function public.handle_collaboration_team_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.collaboration_team_members (team_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (team_id, user_id) do update set role = 'owner';

  if not exists (
    select 1
      from public.collaboration_team_activity a
     where a.team_id = new.id
       and a.event_type = 'team_created'
  ) then
    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      new.id,
      new.owner_id,
      'team_created',
      left('Created team "' || new.name || '"', 300),
      jsonb_build_object('team_name', new.name)
    );
  end if;
  return new;
end;
$$;

create or replace function public.handle_collaboration_team_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.name is distinct from old.name
     or new.description is distinct from old.description
     or new.course_code is distinct from old.course_code
     or new.is_archived is distinct from old.is_archived then
    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      new.id,
      auth.uid(),
      'team_updated',
      left(
        case
          when new.is_archived and not old.is_archived then 'Archived team "' || new.name || '"'
          when not new.is_archived and old.is_archived then 'Restored team "' || new.name || '"'
          else 'Updated details for "' || new.name || '"'
        end,
        300
      ),
      jsonb_build_object('team_name', new.name, 'is_archived', new.is_archived)
    );
  end if;
  return new;
end;
$$;

do $$
declare
  v_has_owner_membership_trigger boolean := false;
  v_has_team_created_activity_trigger boolean := false;
  v_has_team_updated_activity_trigger boolean := false;
  v_has_teams_updated_at_trigger boolean := false;
  v_has_invitations_updated_at_trigger boolean := false;
  v_has_owner_guard_trigger boolean := false;
begin
  if exists (
    select 1
      from pg_trigger t
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and t.tgname = 'collaboration_team_owner_membership'
       and not ((t.tgtype & 4) <> 0 and (t.tgtype & 2) = 0 and (t.tgtype & 64) = 0)
  ) then
    raise notice 'WARNING: Trigger collaboration_team_owner_membership exists with unexpected timing/event; verify it inserts owner membership without duplicate side effects.';
  end if;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 4) <> 0   -- INSERT
       and (t.tgtype & 2) = 0    -- AFTER
       and (t.tgtype & 64) = 0   -- not INSTEAD OF
       and (
         t.tgname in ('collaboration_team_owner_membership', 'on_collaboration_team_created_upgrade', 'on_collaboration_team_created_v12', 'on_collaboration_team_created')
         or p.prosrc ilike '%collaboration_team_members%'
       )
  ) into v_has_owner_membership_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 4) <> 0
       and (t.tgtype & 2) = 0
       and (t.tgtype & 64) = 0
       and p.prosrc ilike '%collaboration_team_activity%'
  ) into v_has_team_created_activity_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0
       and (t.tgtype & 2) = 0
       and (t.tgtype & 64) = 0
       and p.prosrc ilike '%collaboration_team_activity%'
  ) into v_has_team_updated_activity_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0
       and (t.tgtype & 2) <> 0
       and (t.tgtype & 64) = 0
       and p.proname = 'handle_updated_at'
  ) into v_has_teams_updated_at_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_team_invitations'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0
       and (t.tgtype & 2) <> 0
       and (t.tgtype & 64) = 0
       and p.proname = 'handle_updated_at'
  ) into v_has_invitations_updated_at_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0
       and (t.tgtype & 2) <> 0
       and (t.tgtype & 64) = 0
       and p.prosrc ilike '%owner_id%'
  ) into v_has_owner_guard_trigger;

  if not v_has_teams_updated_at_trigger then
    create trigger set_collaboration_teams_updated_at_v12
      before update on public.collaboration_teams
      for each row execute procedure public.handle_updated_at();
  end if;

  if not v_has_invitations_updated_at_trigger then
    create trigger set_collaboration_team_invitations_updated_at_v12
      before update on public.collaboration_team_invitations
      for each row execute procedure public.handle_updated_at();
  end if;

  if not v_has_owner_guard_trigger then
    create trigger guard_collaboration_team_owner_v12
      before update on public.collaboration_teams
      for each row execute procedure public.protect_collaboration_team_owner();
  end if;

  if v_has_owner_membership_trigger then
    raise notice 'Detected existing owner-membership trigger; skipping duplicate membership insert trigger.';
    if not v_has_team_created_activity_trigger then
      create trigger on_collaboration_team_created_activity_v12
        after insert on public.collaboration_teams
        for each row execute procedure public.log_collaboration_team_created();
    end if;
  else
    create trigger on_collaboration_team_created_v12
      after insert on public.collaboration_teams
      for each row execute procedure public.handle_collaboration_team_created();
  end if;

  if not v_has_team_updated_activity_trigger then
    create trigger on_collaboration_team_updated_v12
      after update on public.collaboration_teams
      for each row execute procedure public.handle_collaboration_team_updated();
  end if;
end;
$$;

-- 2.6 Collaboration RLS & column-level least-privilege grants
alter table public.collaboration_teams enable row level security;
alter table public.collaboration_team_members enable row level security;
alter table public.collaboration_team_invitations enable row level security;
alter table public.collaboration_team_activity enable row level security;

revoke all on table public.collaboration_teams from anon;
revoke all on table public.collaboration_team_members from anon;
revoke all on table public.collaboration_team_invitations from public, anon, authenticated;
revoke all on table public.collaboration_team_activity from public, anon, authenticated;

grant select, insert, update, delete on table public.collaboration_teams to authenticated;
grant select on table public.collaboration_team_members to authenticated;
grant select on table public.collaboration_team_activity to authenticated;

-- Grant SELECT on every column of collaboration_team_invitations EXCEPT invitation_token_hash
do $$
declare
  v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into v_cols
    from information_schema.columns
   where table_schema = 'public'
     and table_name = 'collaboration_team_invitations'
     and column_name <> 'invitation_token_hash';

  if v_cols is not null and v_cols <> '' then
    execute format(
      'grant select (%s) on table public.collaboration_team_invitations to authenticated',
      v_cols
    );
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'collaboration_teams'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Members can view their teams"
      on public.collaboration_teams
      for select to authenticated
      using (
        collaboration_teams.owner_id = auth.uid()
        or public.is_team_member(collaboration_teams.id, auth.uid())
      );
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'collaboration_teams'
       and cmd in ('INSERT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Authenticated users can create own teams"
      on public.collaboration_teams
      for insert to authenticated
      with check (collaboration_teams.owner_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'collaboration_teams'
       and cmd in ('UPDATE', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Owners can update their teams"
      on public.collaboration_teams
      for update to authenticated
      using (collaboration_teams.owner_id = auth.uid())
      with check (collaboration_teams.owner_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'collaboration_teams'
       and cmd in ('DELETE', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Owners can delete their teams"
      on public.collaboration_teams
      for delete to authenticated
      using (collaboration_teams.owner_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'collaboration_team_members'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Members can view teammates"
      on public.collaboration_team_members
      for select to authenticated
      using (public.is_team_member(collaboration_team_members.team_id, auth.uid()));
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'collaboration_team_invitations'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Owners, leaders, or invitees can view invitations"
      on public.collaboration_team_invitations
      for select to authenticated
      using (
        public.is_team_leader_or_owner(collaboration_team_invitations.team_id, auth.uid())
        or collaboration_team_invitations.invited_user_id = auth.uid()
        or (
          public.current_user_email() <> ''
          and lower(collaboration_team_invitations.invited_email) = public.current_user_email()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'collaboration_team_activity'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Members can view team activity"
      on public.collaboration_team_activity
      for select to authenticated
      using (public.is_team_member(collaboration_team_activity.team_id, auth.uid()));
  end if;
end;
$$;

-- 2.7 Secure RPC functions (owner / leader / member RBAC)
create or replace function public.create_team_invitation(
  p_team_id uuid,
  p_invited_email text,
  p_message text default null,
  p_role text default 'member'
)
returns table (
  id uuid,
  team_id uuid,
  invited_by uuid,
  invited_user_id uuid,
  invited_email text,
  role text,
  status text,
  message text,
  expires_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_caller uuid := auth.uid();
  v_email text := lower(trim(coalesce(p_invited_email, '')));
  v_message text := nullif(trim(coalesce(p_message, '')), '');
  v_role text := lower(trim(coalesce(p_role, 'member')));
  v_caller_email text := public.current_user_email();
  v_is_owner boolean;
  v_is_archived boolean;
  v_invited_user_id uuid;
  v_token_hash text;
  v_invite record;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_team_id is null then
    raise exception 'Team ID is required.' using errcode = '22023';
  end if;

  if v_role not in ('member', 'leader') then
    raise exception 'Invited role must be either member or leader.' using errcode = '22023';
  end if;

  v_is_owner := public.is_team_owner(p_team_id, v_caller);

  if not public.is_team_leader_or_owner(p_team_id, v_caller) then
    raise exception 'Only the team owner or a team leader can send invitations.' using errcode = '42501';
  end if;

  if v_role = 'leader' and not v_is_owner then
    raise exception 'Only the team owner can invite someone as a team leader.' using errcode = '42501';
  end if;

  select t.is_archived
    into v_is_archived
    from public.collaboration_teams t
   where t.id = p_team_id;

  if not found then
    raise exception 'Team not found.' using errcode = 'P0002';
  end if;

  if v_is_archived then
    raise exception 'Cannot invite new members to an archived team.' using errcode = '22023';
  end if;

  if char_length(v_email) < 5 or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid student email address.' using errcode = '22023';
  end if;

  if v_email = v_caller_email then
    raise exception 'You are already a member of this team.' using errcode = '22023';
  end if;

  if v_message is not null and char_length(v_message) > 500 then
    raise exception 'Invitation message must be 500 characters or fewer.' using errcode = '22023';
  end if;

  if public.invitation_status_allowed('expired') then
    update public.collaboration_team_invitations
       set status = 'expired'
     where public.collaboration_team_invitations.team_id = p_team_id
       and lower(public.collaboration_team_invitations.invited_email) = v_email
       and public.collaboration_team_invitations.status::text = 'pending'
       and public.collaboration_team_invitations.expires_at <= timezone('utc', now());
  end if;

  if exists (
    select 1
      from public.collaboration_team_members m
      join public.profiles p on p.id = m.user_id
     where m.team_id = p_team_id
       and lower(p.email) = v_email
  ) then
    raise exception 'This student is already a member of the team.' using errcode = '23505';
  end if;

  if exists (
    select 1
      from public.collaboration_team_invitations i
     where i.team_id = p_team_id
       and lower(i.invited_email) = v_email
       and i.status::text = 'pending'
       and i.expires_at > timezone('utc', now())
  ) then
    raise exception 'A pending invitation already exists for this email.' using errcode = '23505';
  end if;

  if exists (
    select 1
      from public.collaboration_team_invitations i
     where i.team_id = p_team_id
       and lower(i.invited_email) = v_email
       and i.status::text = 'pending'
       and i.expires_at <= timezone('utc', now())
  ) then
    raise exception 'An expired pending invitation still exists for this email. Revoke it first before sending a new invitation.' using errcode = '23505';
  end if;

  select p.id
    into v_invited_user_id
    from public.profiles p
   where lower(p.email) = v_email
   limit 1;

  v_token_hash := encode(digest(gen_random_bytes(32), 'sha256'), 'hex');

  if v_role = 'leader' then
    insert into public.collaboration_team_invitations (
      team_id, invited_by, invited_user_id, invited_email, role, status,
      invitation_token_hash, message, expires_at
    )
    values (
      p_team_id, v_caller, v_invited_user_id, v_email, 'leader', 'pending',
      v_token_hash, v_message, timezone('utc', now()) + interval '14 days'
    )
    returning
      collaboration_team_invitations.id,
      collaboration_team_invitations.team_id,
      collaboration_team_invitations.invited_by,
      collaboration_team_invitations.invited_user_id,
      collaboration_team_invitations.invited_email::text,
      collaboration_team_invitations.role::text,
      collaboration_team_invitations.status::text,
      collaboration_team_invitations.message::text,
      collaboration_team_invitations.expires_at,
      collaboration_team_invitations.created_at
      into v_invite;
  else
    insert into public.collaboration_team_invitations (
      team_id, invited_by, invited_user_id, invited_email, role, status,
      invitation_token_hash, message, expires_at
    )
    values (
      p_team_id, v_caller, v_invited_user_id, v_email, 'member', 'pending',
      v_token_hash, v_message, timezone('utc', now()) + interval '14 days'
    )
    returning
      collaboration_team_invitations.id,
      collaboration_team_invitations.team_id,
      collaboration_team_invitations.invited_by,
      collaboration_team_invitations.invited_user_id,
      collaboration_team_invitations.invited_email::text,
      collaboration_team_invitations.role::text,
      collaboration_team_invitations.status::text,
      collaboration_team_invitations.message::text,
      collaboration_team_invitations.expires_at,
      collaboration_team_invitations.created_at
      into v_invite;
  end if;

  insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
  values (
    p_team_id,
    v_caller,
    'member_invited',
    left('Invited ' || v_email || ' as ' || v_role, 300),
    jsonb_build_object('invited_email', v_email, 'role', v_role)
  );

  -- Return NULL for invited_user_id until acceptance to prevent email enumeration
  return query
    select
      v_invite.id,
      v_invite.team_id,
      v_invite.invited_by,
      null::uuid,
      v_invite.invited_email,
      v_invite.role,
      v_invite.status,
      v_invite.message,
      v_invite.expires_at,
      v_invite.created_at;
end;
$$;

create or replace function public.get_my_pending_invitations()
returns table (
  id uuid,
  team_id uuid,
  team_name text,
  team_description text,
  course_code text,
  inviter_name text,
  invited_email text,
  role text,
  status text,
  message text,
  expires_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_caller_email text := public.current_user_email();
begin
  if v_caller is null then
    return;
  end if;

  return query
    select
      i.id,
      i.team_id,
      t.name::text as team_name,
      t.description::text as team_description,
      t.course_code::text as course_code,
      coalesce(p.full_name, 'Team Owner')::text as inviter_name,
      i.invited_email::text,
      i.role::text,
      i.status::text,
      i.message::text,
      i.expires_at,
      i.created_at
    from public.collaboration_team_invitations i
    join public.collaboration_teams t on t.id = i.team_id
    left join public.profiles p on p.id = i.invited_by
    where (
      i.invited_user_id = v_caller
      or (v_caller_email <> '' and lower(i.invited_email) = v_caller_email)
    )
      and t.is_archived = false
      and i.status::text = 'pending'
      and i.expires_at > timezone('utc', now())
    order by i.created_at desc;
end;
$$;

create or replace function public.respond_team_invitation(
  p_invitation_id uuid,
  p_decision text
)
returns table (
  id uuid,
  team_id uuid,
  status text,
  responded_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_caller_email text := public.current_user_email();
  v_decision text := lower(trim(coalesce(p_decision, '')));
  v_decline_status text;
  v_activity_event text;
  v_invite record;
  v_assigned_role text;
  v_team_archived boolean;
  v_display_name text;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_invitation_id is null then
    raise exception 'Invitation ID is required.' using errcode = '22023';
  end if;

  if v_decision not in ('accept', 'reject', 'decline') then
    raise exception 'Decision must be accept, reject, or decline.' using errcode = '22023';
  end if;

  select *
    into v_invite
    from public.collaboration_team_invitations i
   where i.id = p_invitation_id
   for update;

  if not found then
    raise exception 'Invitation not found.' using errcode = 'P0002';
  end if;

  if v_invite.invited_user_id is distinct from v_caller
     and (v_caller_email = '' or lower(v_invite.invited_email) <> v_caller_email) then
    raise exception 'You are not authorized to respond to this invitation.' using errcode = '42501';
  end if;

  if v_invite.status::text <> 'pending' then
    raise exception 'This invitation has already been handled.' using errcode = '22023';
  end if;

  if v_invite.expires_at <= timezone('utc', now()) then
    if public.invitation_status_allowed('expired') then
      update public.collaboration_team_invitations
         set status = 'expired'
       where public.collaboration_team_invitations.id = p_invitation_id;
    end if;
    raise exception 'This invitation has expired.' using errcode = '22023';
  end if;

  select t.is_archived
    into v_team_archived
    from public.collaboration_teams t
   where t.id = v_invite.team_id;

  if v_decision = 'accept' and v_team_archived then
    raise exception 'Cannot join an archived team.' using errcode = '22023';
  end if;

  select coalesce(p.full_name, v_caller_email, 'Student')
    into v_display_name
    from public.profiles p
   where p.id = v_caller;

  if v_decision = 'accept' then
    v_assigned_role := case when v_invite.role::text = 'leader' then 'leader' else 'member' end;

    update public.collaboration_team_invitations
       set status = 'accepted',
           invited_user_id = coalesce(invited_user_id, v_caller),
           responded_at = timezone('utc', now())
     where public.collaboration_team_invitations.id = p_invitation_id;

    if v_assigned_role = 'leader' then
      insert into public.collaboration_team_members (team_id, user_id, role)
      values (v_invite.team_id, v_caller, 'leader')
      on conflict (team_id, user_id) do nothing;
    else
      insert into public.collaboration_team_members (team_id, user_id, role)
      values (v_invite.team_id, v_caller, 'member')
      on conflict (team_id, user_id) do nothing;
    end if;

    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      v_invite.team_id,
      v_caller,
      'member_joined',
      left(coalesce(v_display_name, 'A student') || ' joined the team as ' || v_assigned_role, 300),
      jsonb_build_object('user_id', v_caller, 'role', v_assigned_role)
    );
  else
    v_decline_status := public.get_invitation_decline_status();

    if v_decline_status = 'declined' then
      update public.collaboration_team_invitations
         set status = 'declined',
             invited_user_id = coalesce(invited_user_id, v_caller),
             responded_at = timezone('utc', now())
       where public.collaboration_team_invitations.id = p_invitation_id;
    else
      update public.collaboration_team_invitations
         set status = 'rejected',
             invited_user_id = coalesce(invited_user_id, v_caller),
             responded_at = timezone('utc', now())
       where public.collaboration_team_invitations.id = p_invitation_id;
    end if;

    v_activity_event := case
      when v_decline_status = 'declined' and exists (
        select 1
          from pg_constraint c
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
         where c.conrelid = 'public.collaboration_team_activity'::regclass
           and c.contype = 'c'
           and a.attname = 'event_type'
           and position('''invitation_declined''' in pg_get_constraintdef(c.oid)) > 0
      ) then 'invitation_declined'
      else 'invitation_rejected'
    end;

    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      v_invite.team_id,
      v_caller,
      v_activity_event,
      left(coalesce(nullif(v_caller_email, ''), v_invite.invited_email) || ' declined the invitation', 300),
      jsonb_build_object('invited_email', v_invite.invited_email, 'status', v_decline_status)
    );
  end if;

  return query
    select i.id, i.team_id, i.status::text, i.responded_at
      from public.collaboration_team_invitations i
     where i.id = p_invitation_id;
end;
$$;

create or replace function public.revoke_team_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_invite record;
  v_is_owner boolean;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_invitation_id is null then
    raise exception 'Invitation ID is required.' using errcode = '22023';
  end if;

  select *
    into v_invite
    from public.collaboration_team_invitations i
   where i.id = p_invitation_id
   for update;

  if not found then
    raise exception 'Invitation not found.' using errcode = 'P0002';
  end if;

  v_is_owner := public.is_team_owner(v_invite.team_id, v_caller);

  if not public.is_team_leader_or_owner(v_invite.team_id, v_caller) then
    raise exception 'Only the team owner or a team leader can revoke invitations.' using errcode = '42501';
  end if;

  if not v_is_owner and v_invite.role::text = 'leader' then
    raise exception 'Only the team owner can revoke leader invitations.' using errcode = '42501';
  end if;

  if v_invite.status::text <> 'pending' then
    raise exception 'Only pending invitations can be revoked.' using errcode = '22023';
  end if;

  if not public.invitation_status_allowed('revoked') then
    raise exception 'Existing invitation status constraint does not allow ''revoked''.'
      using errcode = '23514';
  end if;

  update public.collaboration_team_invitations
     set status = 'revoked',
         responded_at = timezone('utc', now())
   where public.collaboration_team_invitations.id = p_invitation_id;

  insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
  values (
    v_invite.team_id,
    v_caller,
    'invitation_revoked',
    left('Revoked pending invitation for ' || v_invite.invited_email, 300),
    jsonb_build_object('invited_email', v_invite.invited_email)
  );
end;
$$;

create or replace function public.remove_team_member(
  p_team_id uuid,
  p_member_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_caller_role text;
  v_target_role text;
  v_target_name text;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_team_id is null or p_member_user_id is null then
    raise exception 'Team ID and member user ID are required.' using errcode = '22023';
  end if;

  v_caller_role := case
    when public.is_team_owner(p_team_id, v_caller) then 'owner'
    else public.get_team_member_role(p_team_id, v_caller)
  end;

  if v_caller_role is null or v_caller_role not in ('owner', 'leader') then
    raise exception 'Only the team owner or a team leader can remove members.' using errcode = '42501';
  end if;

  select m.role::text
    into v_target_role
    from public.collaboration_team_members m
   where m.team_id = p_team_id
     and m.user_id = p_member_user_id;

  if not found then
    raise exception 'Member not found in this team.' using errcode = 'P0002';
  end if;

  if v_target_role = 'owner' then
    raise exception 'The team owner cannot be removed.' using errcode = '22023';
  end if;

  if v_caller_role = 'leader' and v_target_role = 'leader' then
    raise exception 'Only the team owner can remove another team leader.' using errcode = '42501';
  end if;

  select coalesce(p.full_name, p.email, 'Member')
    into v_target_name
    from public.profiles p
   where p.id = p_member_user_id;

  delete from public.collaboration_team_members
   where team_id = p_team_id
     and user_id = p_member_user_id;

  insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
  values (
    p_team_id,
    v_caller,
    'member_removed',
    left('Removed ' || coalesce(v_target_name, 'a member') || ' from the team', 300),
    jsonb_build_object('removed_user_id', p_member_user_id, 'previous_role', v_target_role)
  );
end;
$$;

create or replace function public.update_team_member_role(
  p_team_id uuid,
  p_member_user_id uuid,
  p_new_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_role text := lower(trim(coalesce(p_new_role, '')));
  v_old_role text;
  v_target_name text;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_team_id is null or p_member_user_id is null then
    raise exception 'Team ID and member user ID are required.' using errcode = '22023';
  end if;

  if v_role not in ('leader', 'member') then
    raise exception 'Role must be either leader or member.' using errcode = '22023';
  end if;

  if not public.is_team_owner(p_team_id, v_caller) then
    raise exception 'Only the team owner can change member roles.' using errcode = '42501';
  end if;

  select m.role::text
    into v_old_role
    from public.collaboration_team_members m
   where m.team_id = p_team_id
     and m.user_id = p_member_user_id
   for update;

  if not found then
    raise exception 'Member not found in this team.' using errcode = 'P0002';
  end if;

  if v_old_role = 'owner' then
    raise exception 'The team owner role cannot be changed.' using errcode = '22023';
  end if;

  if v_old_role = v_role then
    return;
  end if;

  if v_role = 'leader' then
    update public.collaboration_team_members
       set role = 'leader'
     where team_id = p_team_id
       and user_id = p_member_user_id;
  else
    update public.collaboration_team_members
       set role = 'member'
     where team_id = p_team_id
       and user_id = p_member_user_id;
  end if;

  select coalesce(p.full_name, p.email, 'Member')
    into v_target_name
    from public.profiles p
   where p.id = p_member_user_id;

  insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
  values (
    p_team_id,
    v_caller,
    'member_role_updated',
    left('Updated ' || coalesce(v_target_name, 'a member') || ' role from ' || v_old_role || ' to ' || v_role, 300),
    jsonb_build_object('user_id', p_member_user_id, 'old_role', v_old_role, 'new_role', v_role)
  );
end;
$$;

create or replace function public.leave_collaboration_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_role text;
  v_display_name text;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_team_id is null then
    raise exception 'Team ID is required.' using errcode = '22023';
  end if;

  select m.role::text
    into v_role
    from public.collaboration_team_members m
   where m.team_id = p_team_id
     and m.user_id = v_caller;

  if not found then
    raise exception 'You are not a member of this team.' using errcode = 'P0002';
  end if;

  if v_role = 'owner' then
    raise exception 'Team owners must delete the team instead of leaving it.' using errcode = '22023';
  end if;

  select coalesce(p.full_name, p.email, 'Member')
    into v_display_name
    from public.profiles p
   where p.id = v_caller;

  delete from public.collaboration_team_members
   where team_id = p_team_id
     and user_id = v_caller;

  insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
  values (
    p_team_id,
    v_caller,
    'member_left',
    left(coalesce(v_display_name, 'A member') || ' left the team', 300),
    jsonb_build_object('user_id', v_caller)
  );
end;
$$;

create or replace function public.get_team_member_profiles(p_team_id uuid)
returns table (
  user_id uuid,
  role text,
  joined_at timestamptz,
  full_name text,
  email text,
  course_or_department text,
  year_of_study text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or p_team_id is null or not public.is_team_member(p_team_id, auth.uid()) then
    raise exception 'Access denied: you are not a member of this team.' using errcode = '42501';
  end if;

  return query
    select
      m.user_id,
      m.role::text,
      m.joined_at,
      coalesce(p.full_name, 'Student')::text as full_name,
      coalesce(p.email, '')::text as email,
      p.course_or_department::text,
      p.year_of_study::text
    from public.collaboration_team_members m
    left join public.profiles p on p.id = m.user_id
    where m.team_id = p_team_id
    order by
      case m.role::text
        when 'owner' then 0
        when 'leader' then 1
        else 2
      end,
      m.joined_at asc;
end;
$$;

create or replace function public.get_team_shared_study_progress(p_team_id uuid)
returns table (
  user_id uuid,
  full_name text,
  role text,
  active_subjects integer,
  total_topics integer,
  completed_topics integer,
  completion_percent numeric,
  completed_sessions integer,
  total_study_minutes integer,
  total_revisions integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or p_team_id is null or not public.is_team_member(p_team_id, auth.uid()) then
    raise exception 'Access denied: you are not a member of this team.' using errcode = '42501';
  end if;

  return query
    select
      m.user_id,
      coalesce(p.full_name, 'Student')::text as full_name,
      m.role::text,
      coalesce(o.active_subjects, 0)::integer as active_subjects,
      coalesce(o.total_topics, 0)::integer as total_topics,
      coalesce(o.completed_topics, 0)::integer as completed_topics,
      coalesce(o.completion_percent, 0)::numeric as completion_percent,
      coalesce(o.completed_sessions, 0)::integer as completed_sessions,
      coalesce(o.total_study_minutes, 0)::integer as total_study_minutes,
      coalesce(o.total_revisions, 0)::integer as total_revisions
    from public.collaboration_team_members m
    left join public.profiles p on p.id = m.user_id
    left join public.overall_study_progress o on o.user_id = m.user_id
    where m.team_id = p_team_id
    order by coalesce(o.total_study_minutes, 0) desc, coalesce(p.full_name, 'Student') asc;
end;
$$;

revoke all on function public.create_team_invitation(uuid, text, text, text) from public, anon;
revoke all on function public.get_my_pending_invitations() from public, anon;
revoke all on function public.respond_team_invitation(uuid, text) from public, anon;
revoke all on function public.revoke_team_invitation(uuid) from public, anon;
revoke all on function public.remove_team_member(uuid, uuid) from public, anon;
revoke all on function public.update_team_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.leave_collaboration_team(uuid) from public, anon;
revoke all on function public.get_team_member_profiles(uuid) from public, anon;
revoke all on function public.get_team_shared_study_progress(uuid) from public, anon;

grant execute on function public.create_team_invitation(uuid, text, text, text) to authenticated;
grant execute on function public.get_my_pending_invitations() to authenticated;
grant execute on function public.respond_team_invitation(uuid, text) to authenticated;
grant execute on function public.revoke_team_invitation(uuid) to authenticated;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;
grant execute on function public.update_team_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.leave_collaboration_team(uuid) to authenticated;
grant execute on function public.get_team_member_profiles(uuid) to authenticated;
grant execute on function public.get_team_shared_study_progress(uuid) to authenticated;

-- =============================================================================
-- PART 3: PROGRAMMING HUB — ADDITIVE UPGRADE OF EXISTING TABLES + COMPANIONS
-- =============================================================================

-- 3.1 Add only missing columns on existing public.programming_languages
alter table public.programming_languages
  add column if not exists slug text,
  add column if not exists name text,
  add column if not exists description text,
  add column if not exists file_extension text not null default 'txt',
  add column if not exists execution_mode text not null default 'guided',
  add column if not exists accent_color text,
  add column if not exists sort_order integer not null default 0,
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default timezone('utc', now());

create index if not exists programming_languages_active_sort_idx
  on public.programming_languages (is_active, sort_order);

-- Seed starter languages only if slug has a unique index/constraint and no
-- unexpected NOT NULL column lacks a default.
do $$
declare
  v_has_unique_slug boolean := false;
  v_has_extra_notnull boolean := false;
begin
  select exists (
    select 1
      from pg_index ix
      join pg_attribute a on a.attrelid = ix.indrelid and a.attname = 'slug'
     where ix.indrelid = 'public.programming_languages'::regclass
       and ix.indisunique
       and ix.indnatts = 1
       and ix.indpred is null
       and ix.indkey[0] = a.attnum
  ) into v_has_unique_slug;

  select exists (
    select 1
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'programming_languages'
       and is_nullable = 'NO'
       and column_default is null
       and column_name not in (
         'id', 'slug', 'name', 'description', 'file_extension',
         'execution_mode', 'accent_color', 'sort_order', 'is_active', 'created_at'
       )
  ) into v_has_extra_notnull;

  if v_has_unique_slug and not v_has_extra_notnull then
    insert into public.programming_languages (slug, name, description, file_extension, execution_mode, accent_color, sort_order)
    values
      ('javascript', 'JavaScript', 'Run code directly inside a sandboxed browser worker while mastering modern ES syntax, arrays, and algorithms.', 'js', 'browser_js', '#ca8a04', 1),
      ('python', 'Python', 'Clean syntax for data structures, scripting, problem solving, and foundational machine learning coursework.', 'py', 'guided', '#2563eb', 2),
      ('java', 'Java', 'Object-oriented programming, strong typing, collections, and classic university CS fundamentals.', 'java', 'guided', '#dc2626', 3),
      ('sql', 'SQL', 'Relational modeling, joins, aggregations, window functions, and query optimization for database systems.', 'sql', 'guided', '#0d9488', 4)
    on conflict (slug) do nothing;
  else
    raise notice 'Skipped programming_languages starter seed (unique slug=%, extra not-null=%).', v_has_unique_slug, v_has_extra_notnull;
  end if;
end;
$$;

-- 3.2 HTTPS resource validator function (used by CHECK constraint + audits)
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

-- 3.3 Add only missing columns on existing public.programming_topics
--     (preserves title, description, difficulty, status, sort_order)
alter table public.programming_topics
  add column if not exists language_id uuid references public.programming_languages (id) on delete set null,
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

-- Add CHECK constraints only when absent, jsonb, and existing rows comply
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'resources' and data_type = 'jsonb'
  ) then
    if not exists (
      select 1 from pg_constraint
       where conrelid = 'public.programming_topics'::regclass
         and conname = 'programming_topics_resources_array_check'
    ) then
      if exists (
        select 1 from public.programming_topics
         where resources is not null and jsonb_typeof(resources) <> 'array'
      ) then
        raise notice 'Skipped programming_topics_resources_array_check: non-array jsonb rows exist.';
      else
        alter table public.programming_topics
          add constraint programming_topics_resources_array_check
          check (jsonb_typeof(resources) = 'array');
      end if;
    end if;

    if not exists (
      select 1 from pg_constraint
       where conrelid = 'public.programming_topics'::regclass
         and conname = 'programming_topics_resources_https_check'
    ) then
      if exists (
        select 1 from public.programming_topics
         where resources is not null and not public.is_valid_https_resources(resources)
      ) then
        raise notice 'Skipped programming_topics_resources_https_check: existing rows contain non-HTTPS or invalid resources.';
      else
        alter table public.programming_topics
          add constraint programming_topics_resources_https_check
          check (public.is_valid_https_resources(resources));
      end if;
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
      raise notice 'Skipped programming_topics_code_examples_array_check: non-array jsonb rows exist.';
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
      raise notice 'Skipped programming_topics_step_by_step_array_check: non-array jsonb rows exist.';
    else
      alter table public.programming_topics
        add constraint programming_topics_step_by_step_array_check
        check (jsonb_typeof(step_by_step) = 'array');
    end if;
  end if;
end;
$$;

create index if not exists programming_topics_lang_diff_idx
  on public.programming_topics (language_id, difficulty, sort_order);

create index if not exists programming_topics_category_idx
  on public.programming_topics (category, sort_order);

-- Backfill curated HTTPS learning resources ONLY where empty ('[]' or NULL)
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
  end if;
end;
$$;

-- 3.4 Missing companion tables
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

-- 3.5 Integrity & updated_at triggers (SECURITY INVOKER, guarded)
create or replace function public.sync_programming_topic_progress()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'Cannot reassign ownership of topic progress.' using errcode = '23514';
    end if;
    if new.topic_id is distinct from old.topic_id then
      raise exception 'Cannot change the topic of an existing progress record.' using errcode = '23514';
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
    raise exception 'Cannot reassign ownership of a code snippet.' using errcode = '23514';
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
    raise exception 'Cannot reassign ownership of a practice log.' using errcode = '23514';
  end if;

  if new.problem_id is not null then
    select p.language_id
      into v_problem_lang_id
      from public.programming_problems p
     where p.id = new.problem_id;

    if not found then
      raise exception 'Referenced practice problem was not found.' using errcode = '23503';
    end if;

    if v_problem_lang_id <> new.language_id then
      raise exception 'Practice log language does not match the referenced problem language.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.programming_topic_progress'::regclass
       and tgname = 'check_programming_topic_progress_v12'
       and not tgisinternal
  ) then
    create trigger check_programming_topic_progress_v12
      before insert or update on public.programming_topic_progress
      for each row execute procedure public.sync_programming_topic_progress();
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.programming_topic_progress'::regclass
       and tgname = 'set_programming_topic_progress_updated_at_v12'
       and not tgisinternal
  ) then
    create trigger set_programming_topic_progress_updated_at_v12
      before update on public.programming_topic_progress
      for each row execute procedure public.handle_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.code_snippets'::regclass
       and tgname = 'guard_code_snippet_owner_v12'
       and not tgisinternal
  ) then
    create trigger guard_code_snippet_owner_v12
      before update on public.code_snippets
      for each row execute procedure public.protect_code_snippet_owner();
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.code_snippets'::regclass
       and tgname = 'set_code_snippets_updated_at_v12'
       and not tgisinternal
  ) then
    create trigger set_code_snippets_updated_at_v12
      before update on public.code_snippets
      for each row execute procedure public.handle_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.coding_practice_logs'::regclass
       and tgname = 'check_coding_practice_log_v12'
       and not tgisinternal
  ) then
    create trigger check_coding_practice_log_v12
      before insert or update on public.coding_practice_logs
      for each row execute procedure public.validate_coding_practice_log();
  end if;
end;
$$;

-- 3.6 Programming Hub RLS & least-privilege grants
alter table public.programming_languages enable row level security;
alter table public.programming_topics enable row level security;
alter table public.programming_problems enable row level security;
alter table public.programming_topic_progress enable row level security;
alter table public.code_snippets enable row level security;
alter table public.coding_practice_logs enable row level security;

-- Lock out anon; never grant writes on catalog tables
revoke all on table public.programming_languages from anon;
grant select on table public.programming_languages to authenticated;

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
  v_has_is_published boolean;
  v_has_is_active boolean;
  v_has_status boolean;
  v_has_topics_select_for_auth boolean;
  v_has_open_select_policy boolean;
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'programming_languages'
       and cmd in ('SELECT', 'ALL')
       and ('authenticated' = any(roles) or 'public' = any(roles))
  ) then
    create policy "Authenticated users can read programming languages"
      on public.programming_languages
      for select to authenticated
      using (programming_languages.is_active = true);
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
          select 1 from public.programming_languages l
           where l.id = programming_problems.language_id
             and l.is_active = true
        )
      );
  end if;

  -- Column-aware RLS audit for existing public.programming_topics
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
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'is_published' and data_type = 'boolean'
  ) into v_has_is_published;

  select exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics'
       and column_name = 'is_active' and data_type = 'boolean'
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

  if (v_has_user_id or v_has_owner_id) and v_has_open_select_policy then
    raise notice 'WARNING: public.programming_topics has user_id/owner_id AND a USING (true) SELECT policy. Review manually.';
  end if;

  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'programming_topics' and column_name = 'created_by'
  ) then
    raise notice 'NOTE: public.programming_topics has created_by; verify existing SELECT policies reflect intended visibility.';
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
    raise notice 'WARNING: public.programming_topics has an existing policy targeting anon/public (table grants revoke anon).';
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

  -- code_snippets (strict owner-scoped CRUD)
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

  -- coding_practice_logs (strict owner-scoped CRUD)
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
end;
$$;

-- 3.7 Idempotent starter practice problems (dollar-quoted; only when slugs exist)
do $$
begin
  if exists (select 1 from public.programming_languages where slug = 'javascript') then
    with langs as (select id, slug from public.programming_languages)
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

  if exists (select 1 from public.programming_languages where slug = 'python') then
    with langs as (select id, slug from public.programming_languages)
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

  if exists (select 1 from public.programming_languages where slug = 'java') then
    with langs as (select id, slug from public.programming_languages)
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

  if exists (select 1 from public.programming_languages where slug = 'sql') then
    with langs as (select id, slug from public.programming_languages)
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

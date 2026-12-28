-- =============================================================================
-- StudentOS — Migration 0009 Upgrade: Collaboration Hub
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Purpose:
--   Safely upgrades an existing production database that ALREADY contains:
--     - public.collaboration_teams
--     - public.collaboration_team_members       (roles: owner, leader, member)
--     - public.collaboration_team_invitations   (columns: invited_by,
--                                                invited_user_id, invited_email,
--                                                invitation_token_hash)
--   while migrations 0001–0008 are already applied and original draft 0009/0010
--   were NOT applied.
--
-- Strict safety guarantees:
--   - Wrapped in BEGIN ... COMMIT for atomic execution.
--   - Does NOT drop, recreate, truncate, or rename any existing table, column,
--     policy, trigger, constraint, or row.
--   - Preserves invited_by, invited_user_id, invited_email, and
--     invitation_token_hash exactly as named.
--   - Preserves existing roles: 'owner', 'leader', 'member'.
--   - Preserves existing invitation status constraints untouched and dynamically
--     writes 'declined' or 'rejected' inside respond_team_invitation() to match
--     the live constraint or enum definition.
--   - Detects existing team-creation triggers (including
--     collaboration_team_owner_membership) to avoid duplicate membership or
--     activity side effects.
--   - Never exposes invitation_token_hash to anon or authenticated roles.
--   - Safe and idempotent to rerun.
--   - Do NOT execute automatically against production. Review NOTICE output in
--     Supabase SQL Editor (ideally inside BEGIN ... ROLLBACK first).
-- =============================================================================

begin;

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Prerequisite, Existing Table, Trigger, Policy & Constraint Inspection
-- -----------------------------------------------------------------------------
do $$
declare
  v_rec record;
  v_has_status_check boolean := false;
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

  if to_regclass('public.collaboration_teams') is null then
    raise exception 'Expected existing production table public.collaboration_teams was not found.';
  end if;

  if to_regclass('public.collaboration_team_members') is null then
    raise exception 'Expected existing production table public.collaboration_team_members was not found.';
  end if;

  if to_regclass('public.collaboration_team_invitations') is null then
    raise exception 'Expected existing production table public.collaboration_team_invitations was not found.';
  end if;

  -- Confirm expected core columns on existing production tables
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'collaboration_teams' and column_name = 'owner_id'
  ) then
    raise exception 'Expected column public.collaboration_teams.owner_id was not found. Compare your live schema before running this upgrade.';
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
  ) then
    raise exception 'Expected invitation columns (invited_by, invited_user_id, invited_email, invitation_token_hash) missing on public.collaboration_team_invitations.';
  end if;

  -- Diagnostic notices for live-schema audit (read-only inspection)
  for v_rec in
    select c.conname, pg_get_constraintdef(c.oid) as condef
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_invitations'::regclass
       and c.contype = 'c'
       and a.attname = 'status'
  loop
    v_has_status_check := true;
    raise notice 'Existing invitation status constraint preserved: % => %', v_rec.conname, v_rec.condef;
  end loop;

  if not v_has_status_check then
    raise notice 'No existing CHECK constraint found on public.collaboration_team_invitations.status.';
  end if;

  for v_rec in
    select tgrelid::regclass::text as table_name, t.tgname, p.proname
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid in (
       'public.collaboration_teams'::regclass,
       'public.collaboration_team_members'::regclass,
       'public.collaboration_team_invitations'::regclass
     )
       and not t.tgisinternal
     order by table_name, t.tgname
  loop
    raise notice 'Existing trigger preserved: % -> % (fn: %)', v_rec.table_name, v_rec.tgname, v_rec.proname;
  end loop;

  for v_rec in
    select tablename, policyname, cmd, roles
      from pg_policies
     where schemaname = 'public'
       and tablename in (
         'collaboration_teams',
         'collaboration_team_members',
         'collaboration_team_invitations'
       )
     order by tablename, policyname
  loop
    raise notice 'Existing policy preserved: %.% [%] roles=%', v_rec.tablename, v_rec.policyname, v_rec.cmd, v_rec.roles;
  end loop;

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
    raise notice 'WARNING: Function public.% already has % overloads; verify PostgREST RPC resolution after applying.', v_rec.proname, v_rec.overload_count;
  end loop;

  for v_rec in
    select table_name, column_name, data_type
      from information_schema.columns
     where table_schema = 'public'
       and table_name in (
         'collaboration_teams',
         'collaboration_team_members',
         'collaboration_team_invitations'
       )
       and is_nullable = 'NO'
       and column_default is null
       and column_name not in (
         'id', 'name', 'owner_id', 'team_id', 'user_id', 'role',
         'invited_by', 'invited_email', 'invitation_token_hash', 'status', 'expires_at'
       )
     order by table_name, ordinal_position
  loop
    raise notice 'WARNING: Extra NOT NULL column with no default found: %.% (%); verify INSERT statements supply it.',
      v_rec.table_name, v_rec.column_name, v_rec.data_type;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Add Only Missing Columns on Existing Tables (never alters/drops existing)
-- -----------------------------------------------------------------------------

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
  add column if not exists status text not null default 'pending',
  add column if not exists message text,
  add column if not exists expires_at timestamptz not null default (timezone('utc', now()) + interval '14 days'),
  add column if not exists responded_at timestamptz,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

-- Add CHECK constraints ONLY if no CHECK constraint already exists on that column
-- (preserves all pre-existing production constraints completely untouched).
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

-- -----------------------------------------------------------------------------
-- 3. Create Missing Companion Table: public.collaboration_team_activity
-- -----------------------------------------------------------------------------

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

-- If collaboration_team_activity already existed without 'invitation_declined',
-- report it without dropping any existing constraint.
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
    raise notice 'Existing collaboration_team_activity.event_type constraint does not include invitation_declined (preserved untouched): %', v_condef;
  end if;
  if v_condef is not null and position('''member_role_updated''' in v_condef) = 0 then
    raise notice 'Existing collaboration_team_activity.event_type constraint does not include member_role_updated (preserved untouched): %', v_condef;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Additive Indexes (matching existing production column names)
-- -----------------------------------------------------------------------------

create index if not exists collaboration_teams_owner_archived_idx
  on public.collaboration_teams (owner_id, is_archived, created_at desc);

create index if not exists collaboration_teams_archived_updated_idx
  on public.collaboration_teams (is_archived, updated_at desc);

create index if not exists collaboration_team_members_user_team_idx
  on public.collaboration_team_members (user_id, team_id);

create index if not exists collaboration_team_members_team_role_idx
  on public.collaboration_team_members (team_id, role);

-- Ensure a unique index covers (team_id, user_id) in either column order so
-- ON CONFLICT clauses succeed safely without duplicating an existing index.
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
      raise notice 'Skipped unique index collaboration_team_members_team_user_unique because duplicate memberships already exist. Deduplicate before adding it.';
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

-- Add unique pending index only if no equivalent pending unique index exists
-- and no pre-existing duplicate pending rows conflict.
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
      raise notice 'Skipped unique index collaboration_team_invitations_pending_unique because duplicate pending invitations already exist. Clean duplicates manually before adding it.';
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

-- -----------------------------------------------------------------------------
-- 5. Non-Recursive Security & Status-Compatibility Helpers (locked search_path)
-- -----------------------------------------------------------------------------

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

-- Internal-only helper: picks 'declined' or 'rejected' to match the live
-- production enum/CHECK constraint without weakening or dropping constraints.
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
  if v_allows_declined and not v_allows_rejected then
    return 'declined';
  elsif v_allows_rejected and not v_allows_declined then
    return 'rejected';
  elsif v_allows_declined and v_allows_rejected then
    return 'declined';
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

-- -----------------------------------------------------------------------------
-- 6. Additive Triggers (detects & respects collaboration_team_owner_membership
--    and all existing triggers so zero duplicate side effects occur)
-- -----------------------------------------------------------------------------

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

-- Activity-only helper used when an existing trigger (such as
-- collaboration_team_owner_membership) already inserts the owner membership row.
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

-- Full handler used ONLY when no existing owner-membership AFTER INSERT trigger
-- is present on public.collaboration_teams.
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
  -- Warn if collaboration_team_owner_membership exists with unexpected timing/event
  if exists (
    select 1
      from pg_trigger t
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and t.tgname = 'collaboration_team_owner_membership'
       and not ((t.tgtype & 4) <> 0 and (t.tgtype & 2) = 0 and (t.tgtype & 64) = 0)
  ) then
    raise notice 'WARNING: Trigger collaboration_team_owner_membership exists with unexpected timing/event; verify it inserts owner membership without duplicating side effects.';
  end if;

  -- Check for any existing INSERT trigger that inserts owner membership
  -- (explicitly recognizing collaboration_team_owner_membership, owner_membership
  -- naming/function patterns, and v12 trigger names).
  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 4) <> 0   -- INSERT
       and (t.tgtype & 64) = 0   -- not INSTEAD OF
       and (
         t.tgname in (
           'collaboration_team_owner_membership',
           'on_collaboration_team_created_upgrade',
           'on_collaboration_team_created_v12',
           'on_collaboration_team_created'
         )
         or t.tgname ilike '%owner_membership%'
         or p.proname ilike '%owner_membership%'
         or p.prosrc ilike '%collaboration_team_members%'
       )
  ) into v_has_owner_membership_trigger;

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
         t.tgname in (
           'on_collaboration_team_created_activity_only',
           'on_collaboration_team_created_activity_v12'
         )
         or p.prosrc ilike '%collaboration_team_activity%'
       )
  ) into v_has_team_created_activity_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0  -- UPDATE
       and (t.tgtype & 2) = 0    -- AFTER
       and (t.tgtype & 64) = 0   -- not INSTEAD OF
       and p.prosrc ilike '%collaboration_team_activity%'
  ) into v_has_team_updated_activity_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0  -- UPDATE
       and (t.tgtype & 2) <> 0   -- BEFORE
       and (t.tgtype & 64) = 0   -- not INSTEAD OF
       and p.proname = 'handle_updated_at'
  ) into v_has_teams_updated_at_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_team_invitations'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0  -- UPDATE
       and (t.tgtype & 2) <> 0   -- BEFORE
       and (t.tgtype & 64) = 0   -- not INSTEAD OF
       and p.proname = 'handle_updated_at'
  ) into v_has_invitations_updated_at_trigger;

  select exists (
    select 1
      from pg_trigger t
      join pg_proc p on p.oid = t.tgfoid
     where t.tgrelid = 'public.collaboration_teams'::regclass
       and not t.tgisinternal
       and (t.tgtype & 16) <> 0  -- UPDATE
       and (t.tgtype & 2) <> 0   -- BEFORE
       and (t.tgtype & 64) = 0   -- not INSTEAD OF
       and p.prosrc ilike '%owner_id%'
  ) into v_has_owner_guard_trigger;

  if not v_has_teams_updated_at_trigger then
    create trigger set_collaboration_teams_updated_at
      before update on public.collaboration_teams
      for each row execute procedure public.handle_updated_at();
  else
    raise notice 'Skipped set_collaboration_teams_updated_at because an existing BEFORE UPDATE handle_updated_at trigger is already present.';
  end if;

  if not v_has_invitations_updated_at_trigger then
    create trigger set_collaboration_team_invitations_updated_at
      before update on public.collaboration_team_invitations
      for each row execute procedure public.handle_updated_at();
  else
    raise notice 'Skipped set_collaboration_team_invitations_updated_at because an existing BEFORE UPDATE handle_updated_at trigger is already present.';
  end if;

  if not v_has_owner_guard_trigger then
    create trigger guard_collaboration_team_owner_upgrade
      before update on public.collaboration_teams
      for each row execute procedure public.protect_collaboration_team_owner();
  else
    raise notice 'Skipped guard_collaboration_team_owner_upgrade because an existing BEFORE UPDATE owner_id trigger is already present.';
  end if;

  if v_has_owner_membership_trigger then
    raise notice 'Detected existing owner-membership trigger (e.g. collaboration_team_owner_membership). Skipping duplicate membership insert trigger.';
    if not v_has_team_created_activity_trigger then
      create trigger on_collaboration_team_created_activity_only
        after insert on public.collaboration_teams
        for each row execute procedure public.log_collaboration_team_created();
    end if;
  else
    create trigger on_collaboration_team_created_upgrade
      after insert on public.collaboration_teams
      for each row execute procedure public.handle_collaboration_team_created();
  end if;

  if not v_has_team_updated_activity_trigger then
    create trigger on_collaboration_team_updated_upgrade
      after update on public.collaboration_teams
      for each row execute procedure public.handle_collaboration_team_updated();
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security & Least-Privilege Column Grants (additive — no drops)
-- -----------------------------------------------------------------------------

alter table public.collaboration_teams enable row level security;
alter table public.collaboration_team_members enable row level security;
alter table public.collaboration_team_invitations enable row level security;
alter table public.collaboration_team_activity enable row level security;

-- Lock out anonymous access across all collaboration tables
revoke all on table public.collaboration_teams from anon;
revoke all on table public.collaboration_team_members from anon;
revoke all on table public.collaboration_team_invitations from public, anon, authenticated;
revoke all on table public.collaboration_team_activity from public, anon, authenticated;

grant select, insert, update, delete on table public.collaboration_teams to authenticated;
grant select on table public.collaboration_team_members to authenticated;
grant select on table public.collaboration_team_activity to authenticated;

-- Dynamically grant SELECT on every column of collaboration_team_invitations
-- EXCEPT invitation_token_hash so token hashes can NEVER be read by clients.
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

-- Add policies strictly when absent (never drops pre-existing production policies)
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

-- -----------------------------------------------------------------------------
-- 8. Secure RPC Functions Matching Production Columns:
--    invited_by, invited_user_id, invited_email, invitation_token_hash
--    and Roles: owner, leader, member
--    Signatures match src/services/collaborationService.ts exactly.
-- -----------------------------------------------------------------------------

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

  -- Expire stale pending invitations only if the live status constraint permits 'expired'.
  if public.invitation_status_allowed('expired') then
    update public.collaboration_team_invitations
       set status = 'expired'
     where public.collaboration_team_invitations.team_id = p_team_id
       and lower(public.collaboration_team_invitations.invited_email) = v_email
       and public.collaboration_team_invitations.status::text = 'pending'
       and public.collaboration_team_invitations.expires_at <= timezone('utc', now());
  end if;

  -- Reject if already a team member.
  if exists (
    select 1
      from public.collaboration_team_members m
      join public.profiles p on p.id = m.user_id
     where m.team_id = p_team_id
       and lower(p.email) = v_email
  ) then
    raise exception 'This student is already a member of the team.' using errcode = '23505';
  end if;

  -- Reject duplicate active (unexpired) pending invitation, and return a clear
  -- message if an expired row remains 'pending' because the live status
  -- constraint does not allow 'expired'.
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

  -- Optionally link invited_user_id if profile exists (never revealed to callers
  -- before acceptance to avoid user-existence enumeration).
  select p.id
    into v_invited_user_id
    from public.profiles p
   where lower(p.email) = v_email
   limit 1;

  -- Generate cryptographically random token and store ONLY its SHA-256 hex digest.
  v_token_hash := encode(digest(gen_random_bytes(32), 'sha256'), 'hex');

  -- Use role string literals so INSERT works cleanly for text, varchar, or enum.
  if v_role = 'leader' then
    insert into public.collaboration_team_invitations (
      team_id,
      invited_by,
      invited_user_id,
      invited_email,
      role,
      status,
      invitation_token_hash,
      message,
      expires_at
    )
    values (
      p_team_id,
      v_caller,
      v_invited_user_id,
      v_email,
      'leader',
      'pending',
      v_token_hash,
      v_message,
      timezone('utc', now()) + interval '14 days'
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
      team_id,
      invited_by,
      invited_user_id,
      invited_email,
      role,
      status,
      invitation_token_hash,
      message,
      expires_at
    )
    values (
      p_team_id,
      v_caller,
      v_invited_user_id,
      v_email,
      'member',
      'pending',
      v_token_hash,
      v_message,
      timezone('utc', now()) + interval '14 days'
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

  -- Return null for invited_user_id until acceptance to avoid user-existence enumeration.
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
    -- Write string literal matching live CHECK constraint / enum ('declined' or 'rejected').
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
    select
      i.id,
      i.team_id,
      i.status::text,
      i.responded_at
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
    raise exception 'Existing invitation status constraint does not allow ''revoked''. Inspect pg_constraint on public.collaboration_team_invitations.'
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

  -- Guard activity insert in case a pre-existing event_type CHECK omits 'member_role_updated'
  if not exists (
    select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_activity'::regclass
       and c.contype = 'c'
       and a.attname = 'event_type'
       and position('''member_role_updated''' in pg_get_constraintdef(c.oid)) = 0
  ) then
    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      p_team_id,
      v_caller,
      'member_role_updated',
      left('Updated ' || coalesce(v_target_name, 'a member') || ' role from ' || v_old_role || ' to ' || v_role, 300),
      jsonb_build_object('user_id', p_member_user_id, 'old_role', v_old_role, 'new_role', v_role)
    );
  end if;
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

commit;

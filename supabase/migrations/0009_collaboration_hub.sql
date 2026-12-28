-- =============================================================================
-- StudentOS — Migration 0009: Collaboration Hub (Teams, Members, Invitations,
-- Activity, and Scoped Shared Study Progress)
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Prerequisites:
--   1. supabase/migrations/0001_studentos_phase1.sql (creates public.handle_updated_at()
--      and public.profiles)
--   2. supabase/migrations/0005_study_progress.sql (creates public.overall_study_progress)
--
-- Objects created:
--   Tables:
--     1. public.collaboration_teams
--     2. public.collaboration_team_members
--     3. public.collaboration_team_invitations
--     4. public.collaboration_team_activity
--
--   Security & RPC functions (locked search_path):
--     1. public.current_user_email()
--     2. public.is_team_member(uuid, uuid)
--     3. public.is_team_owner(uuid, uuid)
--     4. public.create_team_invitation(uuid, text, text)
--     5. public.get_my_pending_invitations()
--     6. public.respond_team_invitation(uuid, text)
--     7. public.revoke_team_invitation(uuid)
--     8. public.remove_team_member(uuid, uuid)
--     9. public.leave_collaboration_team(uuid)
--    10. public.get_team_member_profiles(uuid)
--    11. public.get_team_shared_study_progress(uuid)
--
-- Safety & design notes:
--   - Wrapped in a single transaction (BEGIN ... COMMIT) for atomic execution.
--   - Additive and idempotent: safe to review and rerun without dropping,
--     truncating, or overwriting any table or data from migrations 0001–0008.
--   - Before applying to a live database that already has collaboration tables,
--     compare column names, constraints, and existing RLS policies against
--     supabase/COLLABORATION_AND_PROGRAMMING_SCHEMA.md.
--   - Invitation tokens are generated and SHA-256 hashed inside PostgreSQL
--     (stored strictly in token_hash). Column-level SELECT on token_hash is
--     revoked from public, anon, and authenticated so neither plaintext tokens
--     nor hashes are ever exposed to clients.
--   - get_team_member_profiles() and get_team_shared_study_progress() verify
--     team membership explicitly via is_team_member(p_team_id, auth.uid())
--     before returning scoped teammate profile fields or aggregated
--     overall_study_progress metrics (never exposing private notes, exams, or
--     assignments).
--   - Explicitly qualifies all target-table columns inside RLS policies to
--     prevent ambiguous or self-referencing subquery bugs.
-- =============================================================================

begin;

create extension if not exists "pgcrypto";

-- Verify required prerequisite objects exist before proceeding.
do $$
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
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table if not exists public.collaboration_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text check (description is null or char_length(description) <= 1000),
  course_code text check (course_code is null or char_length(course_code) <= 40),
  owner_id uuid not null references auth.users (id) on delete cascade,
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists collaboration_teams_owner_idx
  on public.collaboration_teams (owner_id, is_archived, created_at desc);
create index if not exists collaboration_teams_updated_idx
  on public.collaboration_teams (is_archived, updated_at desc);

create table if not exists public.collaboration_team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.collaboration_teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default timezone('utc', now()),
  constraint collaboration_team_members_team_user_unique unique (team_id, user_id)
);

create index if not exists collaboration_team_members_user_idx
  on public.collaboration_team_members (user_id, team_id);
create index if not exists collaboration_team_members_team_role_idx
  on public.collaboration_team_members (team_id, role);

create table if not exists public.collaboration_team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.collaboration_teams (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  invitee_email text not null check (
    char_length(trim(invitee_email)) between 5 and 254
    and invitee_email = lower(trim(invitee_email))
    and position('@' in invitee_email) > 1
  ),
  role text not null default 'member' check (role in ('member')),
  status text not null default 'pending' check (
    status in ('pending', 'accepted', 'rejected', 'revoked', 'expired')
  ),
  token_hash text not null check (char_length(token_hash) = 64),
  message text check (message is null or char_length(message) <= 500),
  expires_at timestamptz not null default (timezone('utc', now()) + interval '14 days'),
  responded_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists collaboration_team_invitations_pending_unique
  on public.collaboration_team_invitations (team_id, lower(invitee_email))
  where status = 'pending';

create index if not exists collaboration_team_invitations_email_status_idx
  on public.collaboration_team_invitations (lower(invitee_email), status, expires_at desc);
create index if not exists collaboration_team_invitations_team_status_idx
  on public.collaboration_team_invitations (team_id, status, created_at desc);
create index if not exists collaboration_team_invitations_inviter_idx
  on public.collaboration_team_invitations (inviter_id);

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
      'invitation_rejected',
      'invitation_revoked'
    )
  ),
  summary text not null check (char_length(trim(summary)) between 1 and 300),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists collaboration_team_activity_team_created_idx
  on public.collaboration_team_activity (team_id, created_at desc);
create index if not exists collaboration_team_activity_actor_idx
  on public.collaboration_team_activity (actor_id)
  where actor_id is not null;

-- -----------------------------------------------------------------------------
-- 2. Updated-at triggers (reuse public.handle_updated_at() from 0001)
-- -----------------------------------------------------------------------------

drop trigger if exists set_collaboration_teams_updated_at on public.collaboration_teams;
create trigger set_collaboration_teams_updated_at
  before update on public.collaboration_teams
  for each row
  execute procedure public.handle_updated_at();

drop trigger if exists set_collaboration_team_invitations_updated_at on public.collaboration_team_invitations;
create trigger set_collaboration_team_invitations_updated_at
  before update on public.collaboration_team_invitations
  for each row
  execute procedure public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Non-recursive Security Helper Functions (locked search_path)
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

revoke all on function public.current_user_email() from public, anon;
revoke all on function public.is_team_member(uuid, uuid) from public, anon;
revoke all on function public.is_team_owner(uuid, uuid) from public, anon;
grant execute on function public.current_user_email() to authenticated;
grant execute on function public.is_team_member(uuid, uuid) to authenticated;
grant execute on function public.is_team_owner(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Bootstrap Owner Membership, Ownership Guard & Activity Triggers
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

drop trigger if exists guard_collaboration_team_owner on public.collaboration_teams;
create trigger guard_collaboration_team_owner
  before update on public.collaboration_teams
  for each row
  execute procedure public.protect_collaboration_team_owner();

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

  insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
  values (
    new.id,
    new.owner_id,
    'team_created',
    left('Created team "' || new.name || '"', 300),
    jsonb_build_object('team_name', new.name)
  );

  return new;
end;
$$;

drop trigger if exists on_collaboration_team_created on public.collaboration_teams;
create trigger on_collaboration_team_created
  after insert on public.collaboration_teams
  for each row
  execute procedure public.handle_collaboration_team_created();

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

drop trigger if exists on_collaboration_team_updated on public.collaboration_teams;
create trigger on_collaboration_team_updated
  after update on public.collaboration_teams
  for each row
  execute procedure public.handle_collaboration_team_updated();

-- -----------------------------------------------------------------------------
-- 5. Row Level Security & Least-Privilege Grants
-- -----------------------------------------------------------------------------

alter table public.collaboration_teams enable row level security;
alter table public.collaboration_team_members enable row level security;
alter table public.collaboration_team_invitations enable row level security;
alter table public.collaboration_team_activity enable row level security;

-- collaboration_teams
revoke all on table public.collaboration_teams from public, anon;
grant select, insert, update, delete on table public.collaboration_teams to authenticated;

drop policy if exists "Members can view their teams" on public.collaboration_teams;
create policy "Members can view their teams"
  on public.collaboration_teams
  for select
  to authenticated
  using (
    collaboration_teams.owner_id = auth.uid()
    or public.is_team_member(collaboration_teams.id, auth.uid())
  );

drop policy if exists "Authenticated users can create own teams" on public.collaboration_teams;
create policy "Authenticated users can create own teams"
  on public.collaboration_teams
  for insert
  to authenticated
  with check (collaboration_teams.owner_id = auth.uid());

drop policy if exists "Owners can update their teams" on public.collaboration_teams;
create policy "Owners can update their teams"
  on public.collaboration_teams
  for update
  to authenticated
  using (collaboration_teams.owner_id = auth.uid())
  with check (collaboration_teams.owner_id = auth.uid());

drop policy if exists "Owners can delete their teams" on public.collaboration_teams;
create policy "Owners can delete their teams"
  on public.collaboration_teams
  for delete
  to authenticated
  using (collaboration_teams.owner_id = auth.uid());

-- collaboration_team_members (mutations handled strictly via RPCs & triggers)
revoke all on table public.collaboration_team_members from public, anon, authenticated;
grant select on table public.collaboration_team_members to authenticated;

drop policy if exists "Members can view teammates" on public.collaboration_team_members;
create policy "Members can view teammates"
  on public.collaboration_team_members
  for select
  to authenticated
  using (public.is_team_member(collaboration_team_members.team_id, auth.uid()));

-- collaboration_team_invitations (token_hash intentionally omitted from GRANT SELECT)
revoke all on table public.collaboration_team_invitations from public, anon, authenticated;
grant select (
  id,
  team_id,
  inviter_id,
  invitee_email,
  role,
  status,
  message,
  expires_at,
  responded_at,
  created_at,
  updated_at
) on table public.collaboration_team_invitations to authenticated;

drop policy if exists "Owners or invitees can view invitations" on public.collaboration_team_invitations;
create policy "Owners or invitees can view invitations"
  on public.collaboration_team_invitations
  for select
  to authenticated
  using (
    public.is_team_owner(collaboration_team_invitations.team_id, auth.uid())
    or (
      public.current_user_email() <> ''
      and lower(collaboration_team_invitations.invitee_email) = public.current_user_email()
    )
  );

-- collaboration_team_activity (written exclusively by triggers & RPCs)
revoke all on table public.collaboration_team_activity from public, anon, authenticated;
grant select on table public.collaboration_team_activity to authenticated;

drop policy if exists "Members can view team activity" on public.collaboration_team_activity;
create policy "Members can view team activity"
  on public.collaboration_team_activity
  for select
  to authenticated
  using (public.is_team_member(collaboration_team_activity.team_id, auth.uid()));

-- -----------------------------------------------------------------------------
-- 6. Secure RPC Functions (Invitations, Membership, Scoped Progress)
--    search_path includes extensions on create_team_invitation so pgcrypto's
--    gen_random_bytes() and digest() always resolve on Supabase.
-- -----------------------------------------------------------------------------

create or replace function public.create_team_invitation(
  p_team_id uuid,
  p_invitee_email text,
  p_message text default null
)
returns table (
  id uuid,
  team_id uuid,
  inviter_id uuid,
  invitee_email text,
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
  v_email text := lower(trim(coalesce(p_invitee_email, '')));
  v_message text := nullif(trim(coalesce(p_message, '')), '');
  v_caller_email text := public.current_user_email();
  v_is_archived boolean;
  v_token_hash text;
  v_invite record;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_team_id is null then
    raise exception 'Team ID is required.' using errcode = '22023';
  end if;

  if not public.is_team_owner(p_team_id, v_caller) then
    raise exception 'Only the team owner can send invitations.' using errcode = '42501';
  end if;

  select t.is_archived
    into v_is_archived
    from public.collaboration_teams t
   where t.id = p_team_id;

  if v_is_archived then
    raise exception 'Cannot invite new members to an archived team.' using errcode = '22023';
  end if;

  if char_length(v_email) < 5 or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid student email address.' using errcode = '22023';
  end if;

  if v_email = v_caller_email then
    raise exception 'You are already the owner of this team.' using errcode = '22023';
  end if;

  if v_message is not null and char_length(v_message) > 500 then
    raise exception 'Invitation message must be 500 characters or fewer.' using errcode = '22023';
  end if;

  -- Expire any stale pending invitations for this email on this team.
  update public.collaboration_team_invitations
     set status = 'expired'
   where public.collaboration_team_invitations.team_id = p_team_id
     and lower(public.collaboration_team_invitations.invitee_email) = v_email
     and public.collaboration_team_invitations.status = 'pending'
     and public.collaboration_team_invitations.expires_at <= timezone('utc', now());

  -- Check if user with this email is already a team member.
  if exists (
    select 1
      from public.collaboration_team_members m
      join public.profiles p on p.id = m.user_id
     where m.team_id = p_team_id
       and lower(p.email) = v_email
  ) then
    raise exception 'This student is already a member of the team.' using errcode = '23505';
  end if;

  -- Check for active pending duplicate.
  if exists (
    select 1
      from public.collaboration_team_invitations i
     where i.team_id = p_team_id
       and lower(i.invitee_email) = v_email
       and i.status = 'pending'
  ) then
    raise exception 'A pending invitation already exists for this email.' using errcode = '23505';
  end if;

  -- Generate cryptographically random token and store ONLY its SHA-256 hex digest.
  -- Neither the raw token nor the hash is ever returned to callers.
  v_token_hash := encode(digest(gen_random_bytes(32), 'sha256'), 'hex');

  insert into public.collaboration_team_invitations (
    team_id,
    inviter_id,
    invitee_email,
    role,
    status,
    token_hash,
    message,
    expires_at
  )
  values (
    p_team_id,
    v_caller,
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
    collaboration_team_invitations.inviter_id,
    collaboration_team_invitations.invitee_email,
    collaboration_team_invitations.role,
    collaboration_team_invitations.status,
    collaboration_team_invitations.message,
    collaboration_team_invitations.expires_at,
    collaboration_team_invitations.created_at
    into v_invite;

  insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
  values (
    p_team_id,
    v_caller,
    'member_invited',
    left('Invited ' || v_email || ' to join the team', 300),
    jsonb_build_object('invitee_email', v_email)
  );

  return query
    select
      v_invite.id,
      v_invite.team_id,
      v_invite.inviter_id,
      v_invite.invitee_email,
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
  invitee_email text,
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
  v_caller_email text := public.current_user_email();
begin
  if auth.uid() is null or v_caller_email = '' then
    return;
  end if;

  return query
    select
      i.id,
      i.team_id,
      t.name as team_name,
      t.description as team_description,
      t.course_code,
      coalesce(p.full_name, 'Team Owner') as inviter_name,
      i.invitee_email,
      i.role,
      i.status,
      i.message,
      i.expires_at,
      i.created_at
    from public.collaboration_team_invitations i
    join public.collaboration_teams t on t.id = i.team_id
    left join public.profiles p on p.id = i.inviter_id
    where lower(i.invitee_email) = v_caller_email
      and t.is_archived = false
      and i.status = 'pending'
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
  v_invite record;
  v_team_archived boolean;
  v_display_name text;
begin
  if v_caller is null or v_caller_email = '' then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_invitation_id is null then
    raise exception 'Invitation ID is required.' using errcode = '22023';
  end if;

  if v_decision not in ('accept', 'reject') then
    raise exception 'Decision must be either accept or reject.' using errcode = '22023';
  end if;

  select *
    into v_invite
    from public.collaboration_team_invitations i
   where i.id = p_invitation_id
   for update;

  if not found then
    raise exception 'Invitation not found.' using errcode = 'P0002';
  end if;

  if lower(v_invite.invitee_email) <> v_caller_email then
    raise exception 'You are not authorized to respond to this invitation.' using errcode = '42501';
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'This invitation has already been handled.' using errcode = '22023';
  end if;

  if v_invite.expires_at <= timezone('utc', now()) then
    update public.collaboration_team_invitations
       set status = 'expired'
     where public.collaboration_team_invitations.id = p_invitation_id;
    raise exception 'This invitation has expired.' using errcode = '22023';
  end if;

  select t.is_archived
    into v_team_archived
    from public.collaboration_teams t
   where t.id = v_invite.team_id;

  if v_decision = 'accept' and v_team_archived then
    raise exception 'Cannot join an archived team.' using errcode = '22023';
  end if;

  select coalesce(p.full_name, v_caller_email)
    into v_display_name
    from public.profiles p
   where p.id = v_caller;

  if v_decision = 'accept' then
    update public.collaboration_team_invitations
       set status = 'accepted',
           responded_at = timezone('utc', now())
     where public.collaboration_team_invitations.id = p_invitation_id;

    insert into public.collaboration_team_members (team_id, user_id, role)
    values (v_invite.team_id, v_caller, 'member')
    on conflict (team_id, user_id) do nothing;

    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      v_invite.team_id,
      v_caller,
      'member_joined',
      left(coalesce(v_display_name, 'A student') || ' joined the team', 300),
      jsonb_build_object('user_id', v_caller)
    );
  else
    update public.collaboration_team_invitations
       set status = 'rejected',
           responded_at = timezone('utc', now())
     where public.collaboration_team_invitations.id = p_invitation_id;

    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      v_invite.team_id,
      v_caller,
      'invitation_rejected',
      left(v_caller_email || ' declined the invitation', 300),
      jsonb_build_object('invitee_email', v_caller_email)
    );
  end if;

  return query
    select
      i.id,
      i.team_id,
      i.status,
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

  if not public.is_team_owner(v_invite.team_id, v_caller) then
    raise exception 'Only the team owner can revoke invitations.' using errcode = '42501';
  end if;

  if v_invite.status <> 'pending' then
    raise exception 'Only pending invitations can be revoked.' using errcode = '22023';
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
    left('Revoked pending invitation for ' || v_invite.invitee_email, 300),
    jsonb_build_object('invitee_email', v_invite.invitee_email)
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
  v_target_role text;
  v_target_name text;
begin
  if v_caller is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_team_id is null or p_member_user_id is null then
    raise exception 'Team ID and member user ID are required.' using errcode = '22023';
  end if;

  if not public.is_team_owner(p_team_id, v_caller) then
    raise exception 'Only the team owner can remove members.' using errcode = '42501';
  end if;

  select m.role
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
    jsonb_build_object('removed_user_id', p_member_user_id)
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

  select m.role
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
      m.role,
      m.joined_at,
      coalesce(p.full_name, 'Student') as full_name,
      coalesce(p.email, '') as email,
      p.course_or_department,
      p.year_of_study
    from public.collaboration_team_members m
    left join public.profiles p on p.id = m.user_id
    where m.team_id = p_team_id
    order by case when m.role = 'owner' then 0 else 1 end, m.joined_at asc;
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

  -- Note: executed by definer owner after verifying caller is a member of
  -- p_team_id, reading only aggregated overall_study_progress totals for
  -- fellow members of that same team (no private notes, exams, or tasks).
  return query
    select
      m.user_id,
      coalesce(p.full_name, 'Student') as full_name,
      m.role,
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

revoke all on function public.create_team_invitation(uuid, text, text) from public, anon;
revoke all on function public.get_my_pending_invitations() from public, anon;
revoke all on function public.respond_team_invitation(uuid, text) from public, anon;
revoke all on function public.revoke_team_invitation(uuid) from public, anon;
revoke all on function public.remove_team_member(uuid, uuid) from public, anon;
revoke all on function public.leave_collaboration_team(uuid) from public, anon;
revoke all on function public.get_team_member_profiles(uuid) from public, anon;
revoke all on function public.get_team_shared_study_progress(uuid) from public, anon;

grant execute on function public.create_team_invitation(uuid, text, text) to authenticated;
grant execute on function public.get_my_pending_invitations() to authenticated;
grant execute on function public.respond_team_invitation(uuid, text) to authenticated;
grant execute on function public.revoke_team_invitation(uuid) to authenticated;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;
grant execute on function public.leave_collaboration_team(uuid) to authenticated;
grant execute on function public.get_team_member_profiles(uuid) to authenticated;
grant execute on function public.get_team_shared_study_progress(uuid) to authenticated;

commit;

-- =============================================================================
-- Rollback Reference (run manually ONLY if reverting 0009 completely):
--
-- drop function if exists public.get_team_shared_study_progress(uuid);
-- drop function if exists public.get_team_member_profiles(uuid);
-- drop function if exists public.leave_collaboration_team(uuid);
-- drop function if exists public.remove_team_member(uuid, uuid);
-- drop function if exists public.revoke_team_invitation(uuid);
-- drop function if exists public.respond_team_invitation(uuid, text);
-- drop function if exists public.get_my_pending_invitations();
-- drop function if exists public.create_team_invitation(uuid, text, text);
-- drop trigger if exists on_collaboration_team_updated on public.collaboration_teams;
-- drop trigger if exists on_collaboration_team_created on public.collaboration_teams;
-- drop trigger if exists guard_collaboration_team_owner on public.collaboration_teams;
-- drop function if exists public.handle_collaboration_team_updated();
-- drop function if exists public.handle_collaboration_team_created();
-- drop function if exists public.protect_collaboration_team_owner();
-- drop function if exists public.is_team_owner(uuid, uuid);
-- drop function if exists public.is_team_member(uuid, uuid);
-- drop function if exists public.current_user_email();
-- drop table if exists public.collaboration_team_activity;
-- drop table if exists public.collaboration_team_invitations;
-- drop table if exists public.collaboration_team_members;
-- drop table if exists public.collaboration_teams;
-- =============================================================================

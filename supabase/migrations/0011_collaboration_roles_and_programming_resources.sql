-- =============================================================================
-- StudentOS — Migration 0011: Collaboration Team Leader Role &
-- Programming Topic Learning Resources
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Prerequisites:
--   1. supabase/migrations/0009_collaboration_hub.sql
--   2. supabase/migrations/0010_programming_hub.sql
--
-- Changes (strictly additive & idempotent — preserves all existing rows):
--   Collaboration Hub:
--     1. Widens role CHECK constraints to support 'owner', 'leader', 'member'
--        on public.collaboration_team_members and 'leader', 'member' on
--        public.collaboration_team_invitations.
--     2. Widens event_type CHECK constraint on public.collaboration_team_activity
--        to include 'member_role_updated'.
--     3. Adds non-recursive SECURITY DEFINER helpers:
--          - public.get_team_member_role(uuid, uuid)
--          - public.is_team_leader_or_owner(uuid, uuid)
--     4. Adds RPC public.update_team_member_role(uuid, uuid, text) (owner-only).
--     5. Replaces public.create_team_invitation to accept optional p_role
--        ('member' | 'leader'; owners can invite leaders or members, leaders
--        can invite members only). Drops old 3-arg signature to prevent
--        PostgREST overload ambiguity.
--     6. Updates respond_team_invitation, revoke_team_invitation,
--        remove_team_member, get_team_member_profiles, and invitation SELECT
--        RLS policy to honor the 'leader' role. token_hash stays excluded.
--
--   Programming Hub:
--     7. Adds public.programming_topics.resources jsonb NOT NULL DEFAULT '[]'
--        with jsonb_typeof(resources) = 'array' CHECK constraint.
--     8. Idempotently seeds verified HTTPS learning resources for starter
--        topics where resources is still empty ('[]'::jsonb).
--
-- Safety notes:
--   - Wrapped in BEGIN ... COMMIT for atomic execution.
--   - Never drops, truncates, or overwrites any table or user data.
-- =============================================================================

begin;

-- Verify prerequisites exist
do $$
begin
  if to_regclass('public.collaboration_teams') is null
     or to_regclass('public.collaboration_team_members') is null
     or to_regclass('public.collaboration_team_invitations') is null
     or to_regclass('public.collaboration_team_activity') is null then
    raise exception 'Missing Collaboration Hub tables. Apply 0009_collaboration_hub.sql first.';
  end if;

  if to_regclass('public.programming_topics') is null then
    raise exception 'Missing Programming Hub tables. Apply 0010_programming_hub.sql first.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Widen Collaboration Hub CHECK Constraints Safely (preserving all data)
-- -----------------------------------------------------------------------------

do $$
declare
  v_con text;
begin
  -- collaboration_team_members.role -> ('owner', 'leader', 'member')
  for v_con in
    select c.conname
      from pg_constraint c
      join pg_attribute a
        on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_members'::regclass
       and c.contype = 'c'
       and a.attname = 'role'
  loop
    execute format('alter table public.collaboration_team_members drop constraint %I', v_con);
  end loop;

  alter table public.collaboration_team_members
    add constraint collaboration_team_members_role_check
    check (role in ('owner', 'leader', 'member'));

  -- collaboration_team_invitations.role -> ('leader', 'member')
  for v_con in
    select c.conname
      from pg_constraint c
      join pg_attribute a
        on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_invitations'::regclass
       and c.contype = 'c'
       and a.attname = 'role'
  loop
    execute format('alter table public.collaboration_team_invitations drop constraint %I', v_con);
  end loop;

  alter table public.collaboration_team_invitations
    add constraint collaboration_team_invitations_role_check
    check (role in ('leader', 'member'));

  -- collaboration_team_activity.event_type -> add 'member_role_updated'
  for v_con in
    select c.conname
      from pg_constraint c
      join pg_attribute a
        on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
     where c.conrelid = 'public.collaboration_team_activity'::regclass
       and c.contype = 'c'
       and a.attname = 'event_type'
  loop
    execute format('alter table public.collaboration_team_activity drop constraint %I', v_con);
  end loop;

  alter table public.collaboration_team_activity
    add constraint collaboration_team_activity_event_type_check
    check (
      event_type in (
        'team_created',
        'team_updated',
        'member_invited',
        'member_joined',
        'member_removed',
        'member_left',
        'member_role_updated',
        'invitation_rejected',
        'invitation_revoked'
      )
    );
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Role Helper Functions (non-recursive SECURITY DEFINER, locked search_path)
-- -----------------------------------------------------------------------------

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
  select m.role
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
       and m.role in ('owner', 'leader')
  );
$$;

revoke all on function public.get_team_member_role(uuid, uuid) from public, anon;
revoke all on function public.is_team_leader_or_owner(uuid, uuid) from public, anon;
grant execute on function public.get_team_member_role(uuid, uuid) to authenticated;
grant execute on function public.is_team_leader_or_owner(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Update Invitation SELECT RLS (leaders can view team invitations; token_hash
--    remains strictly excluded from column-level GRANT SELECT from 0009)
-- -----------------------------------------------------------------------------

drop policy if exists "Owners or invitees can view invitations" on public.collaboration_team_invitations;
drop policy if exists "Owners, leaders, or invitees can view invitations" on public.collaboration_team_invitations;

create policy "Owners, leaders, or invitees can view invitations"
  on public.collaboration_team_invitations
  for select
  to authenticated
  using (
    public.is_team_leader_or_owner(collaboration_team_invitations.team_id, auth.uid())
    or (
      public.current_user_email() <> ''
      and lower(collaboration_team_invitations.invitee_email) = public.current_user_email()
    )
  );

-- -----------------------------------------------------------------------------
-- 4. Updated & New Collaboration RPCs (owner / leader / member permissions)
-- -----------------------------------------------------------------------------

-- Drop legacy 3-argument signature so PostgREST never hits overload ambiguity.
drop function if exists public.create_team_invitation(uuid, text, text);

create or replace function public.create_team_invitation(
  p_team_id uuid,
  p_invitee_email text,
  p_message text default null,
  p_role text default 'member'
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
  v_role text := lower(trim(coalesce(p_role, 'member')));
  v_caller_email text := public.current_user_email();
  v_is_owner boolean;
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

  -- Expire stale pending invitations for this email on this team.
  update public.collaboration_team_invitations
     set status = 'expired'
   where public.collaboration_team_invitations.team_id = p_team_id
     and lower(public.collaboration_team_invitations.invitee_email) = v_email
     and public.collaboration_team_invitations.status = 'pending'
     and public.collaboration_team_invitations.expires_at <= timezone('utc', now());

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

  -- Reject duplicate active pending invitation.
  if exists (
    select 1
      from public.collaboration_team_invitations i
     where i.team_id = p_team_id
       and lower(i.invitee_email) = v_email
       and i.status = 'pending'
  ) then
    raise exception 'A pending invitation already exists for this email.' using errcode = '23505';
  end if;

  -- Store strictly SHA-256 hex digest; never return plaintext token or hash.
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
    v_role,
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
    left('Invited ' || v_email || ' as ' || v_role, 300),
    jsonb_build_object('invitee_email', v_email, 'role', v_role)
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
  v_assigned_role text;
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
    v_assigned_role := case when v_invite.role = 'leader' then 'leader' else 'member' end;

    update public.collaboration_team_invitations
       set status = 'accepted',
           responded_at = timezone('utc', now())
     where public.collaboration_team_invitations.id = p_invitation_id;

    insert into public.collaboration_team_members (team_id, user_id, role)
    values (v_invite.team_id, v_caller, v_assigned_role)
    on conflict (team_id, user_id) do nothing;

    insert into public.collaboration_team_activity (team_id, actor_id, event_type, summary, metadata)
    values (
      v_invite.team_id,
      v_caller,
      'member_joined',
      left(coalesce(v_display_name, 'A student') || ' joined the team as ' || v_assigned_role, 300),
      jsonb_build_object('user_id', v_caller, 'role', v_assigned_role)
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

  if not v_is_owner and v_invite.role = 'leader' then
    raise exception 'Only the team owner can revoke leader invitations.' using errcode = '42501';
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

  select m.role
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

  update public.collaboration_team_members
     set role = v_role
   where team_id = p_team_id
     and user_id = p_member_user_id;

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
    order by
      case m.role
        when 'owner' then 0
        when 'leader' then 1
        else 2
      end,
      m.joined_at asc;
end;
$$;

revoke all on function public.create_team_invitation(uuid, text, text, text) from public, anon;
revoke all on function public.respond_team_invitation(uuid, text) from public, anon;
revoke all on function public.revoke_team_invitation(uuid) from public, anon;
revoke all on function public.remove_team_member(uuid, uuid) from public, anon;
revoke all on function public.update_team_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.get_team_member_profiles(uuid) from public, anon;

grant execute on function public.create_team_invitation(uuid, text, text, text) to authenticated;
grant execute on function public.respond_team_invitation(uuid, text) to authenticated;
grant execute on function public.revoke_team_invitation(uuid) to authenticated;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;
grant execute on function public.update_team_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.get_team_member_profiles(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Programming Hub: Add learning resources to programming_topics
-- -----------------------------------------------------------------------------

alter table public.programming_topics
  add column if not exists resources jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conrelid = 'public.programming_topics'::regclass
       and conname = 'programming_topics_resources_array_check'
  ) then
    alter table public.programming_topics
      add constraint programming_topics_resources_array_check
      check (jsonb_typeof(resources) = 'array');
  end if;
end;
$$;

-- Populate curated HTTPS documentation resources idempotently where empty.
update public.programming_topics
   set resources = '[
     {"title": "MDN: Array Methods", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array", "type": "docs", "description": "Complete reference for map, filter, reduce, and immutable array patterns."},
     {"title": "MDN: let and const", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const", "type": "guide", "description": "Block scoping and reassignment rules in modern JavaScript."}
   ]'::jsonb
 where slug = 'js-variables-arrays' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "MDN: Map Reference", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map", "type": "docs", "description": "Key-value collections with O(1) average lookup and insertion order."},
     {"title": "MDN: Set Reference", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set", "type": "docs", "description": "Store unique values and test membership efficiently."}
   ]'::jsonb
 where slug = 'js-hash-maps-sets' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "MDN: Using Promises", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises", "type": "guide", "description": "Chaining, error propagation, and concurrent promise combinators."},
     {"title": "MDN: async function", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function", "type": "docs", "description": "Syntax and control-flow behavior for async/await."}
   ]'::jsonb
 where slug = 'js-async-promises' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "Python Docs: Data Structures", "url": "https://docs.python.org/3/tutorial/datastructures.html", "type": "guide", "description": "Official tutorial covering lists, tuples, slicing, and comprehensions."}
   ]'::jsonb
 where slug = 'py-list-comprehensions' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "Python Docs: collections module", "url": "https://docs.python.org/3/library/collections.html", "type": "docs", "description": "Counter, defaultdict, deque, and namedtuple reference."}
   ]'::jsonb
 where slug = 'py-dicts-collections' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "Python Docs: functools.lru_cache", "url": "https://docs.python.org/3/library/functools.html#functools.lru_cache", "type": "reference", "description": "Memoizing recursive functions cleanly with Python standard library."}
   ]'::jsonb
 where slug = 'py-dynamic-programming' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "Oracle Java Tutorials: Classes & Objects", "url": "https://docs.oracle.com/javase/tutorial/java/javaOO/index.html", "type": "guide", "description": "Encapsulation, constructors, fields, and interfaces in Java."}
   ]'::jsonb
 where slug = 'java-oop-fundamentals' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "Oracle Java Collections Overview", "url": "https://docs.oracle.com/javase/tutorial/collections/index.html", "type": "docs", "description": "Choosing between List, Set, Map, and Queue implementations."}
   ]'::jsonb
 where slug = 'java-collections-generics' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "Oracle Docs: java.util.stream", "url": "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html", "type": "reference", "description": "Stream pipeline operations and collector API reference."}
   ]'::jsonb
 where slug = 'java-streams-optionals' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "PostgreSQL Docs: Joins Between Tables", "url": "https://www.postgresql.org/docs/current/tutorial-join.html", "type": "guide", "description": "Understanding INNER JOIN, LEFT JOIN, and relational filters."}
   ]'::jsonb
 where slug = 'sql-joins-filtering' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "PostgreSQL Docs: WITH Queries (CTEs)", "url": "https://www.postgresql.org/docs/current/queries-with.html", "type": "docs", "description": "Structuring readable multi-stage analytical queries."},
     {"title": "PostgreSQL Docs: GROUP BY & HAVING", "url": "https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUP", "type": "reference", "description": "Grouping semantics and aggregate filtering rules."}
   ]'::jsonb
 where slug = 'sql-aggregations-ctes' and resources = '[]'::jsonb;

update public.programming_topics
   set resources = '[
     {"title": "PostgreSQL Docs: Window Functions", "url": "https://www.postgresql.org/docs/current/tutorial-window.html", "type": "guide", "description": "Running totals, PARTITION BY, ROW_NUMBER, RANK, and DENSE_RANK."}
   ]'::jsonb
 where slug = 'sql-window-functions' and resources = '[]'::jsonb;

commit;

-- =============================================================================
-- Rollback Reference (manual ONLY if reverting 0011):
--   - alter table public.programming_topics drop constraint if exists programming_topics_resources_array_check;
--   - alter table public.programming_topics drop column if exists resources;
--   - drop function if exists public.update_team_member_role(uuid, uuid, text);
--   - drop function if exists public.is_team_leader_or_owner(uuid, uuid);
--   - drop function if exists public.get_team_member_role(uuid, uuid);
--   - Note: only narrow role CHECK constraints back if no 'leader' rows exist.
-- =============================================================================

-- =============================================================================
-- StudentOS — Phase 4D.4: Automated Reminder Delivery Worker RPC Functions
-- Target: Supabase PostgreSQL (PostgreSQL 15+)
--
-- Why a new migration (0008) is required instead of modifying 0001–0007:
--   1. PostgREST/Supabase JS cannot execute SELECT ... FOR UPDATE SKIP LOCKED
--      directly from an Edge Function. Atomic row claiming prevents duplicate
--      processing when multiple cron ticks or workers overlap.
--   2. Atomic notification creation + scheduled_reminders status update ensures
--      dedupe_key idempotency and exact single-row ownership preservation.
--   3. Quiet-hours deferral must restore delivery_status = 'pending' without
--      consuming the reminder's retry attempt budget.
--   4. Migrations 0001–0007, all existing tables, columns, triggers, views,
--      and RLS policies remain 100% untouched.
--
-- Security model:
--   - All functions are SECURITY INVOKER with SET search_path = public.
--   - Zero SECURITY DEFINER functions are introduced.
--   - EXECUTE is revoked from public, anon, and authenticated, and granted
--     exclusively to service_role (used solely inside the Edge Function).
--   - Every mutating worker function verifies both p_reminder_id AND p_user_id
--     so one user's reminder can never create or alter another user's record.
-- =============================================================================

begin;

do $$
begin
  if to_regclass('public.notification_preferences') is null then
    raise exception 'Missing prerequisite table public.notification_preferences. Apply 0007_notifications.sql first.';
  end if;

  if to_regclass('public.notifications') is null then
    raise exception 'Missing prerequisite table public.notifications. Apply 0007_notifications.sql first.';
  end if;

  if to_regclass('public.scheduled_reminders') is null then
    raise exception 'Missing prerequisite table public.scheduled_reminders. Apply 0007_notifications.sql first.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. claim_due_scheduled_reminders
--    Atomically claims a batch of due pending reminders, retryable failed
--    reminders, and stale processing locks using FOR UPDATE SKIP LOCKED.
--    Also marks stale processing rows that already hit max_attempts as failed
--    with next_retry_at = null so they never remain stuck in processing.
-- -----------------------------------------------------------------------------
create or replace function public.claim_due_scheduled_reminders(
  p_batch_size integer default 25,
  p_stale_lock_seconds integer default 300
)
returns setof public.scheduled_reminders
language plpgsql
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_limit integer := greatest(1, least(100, coalesce(p_batch_size, 25)));
  v_stale_secs integer := greatest(30, least(3600, coalesce(p_stale_lock_seconds, 300)));
  v_stale_cutoff timestamptz := v_now - make_interval(secs => v_stale_secs);
begin
  -- Recover any abandoned processing rows that have no retry attempts left.
  update public.scheduled_reminders r
     set delivery_status = 'failed',
         next_retry_at = null,
         last_error = coalesce(
           r.last_error,
           'Worker lease expired after reaching maximum retry attempts.'
         )
   where r.delivery_status = 'processing'
     and r.attempt_count >= r.max_attempts
     and r.last_attempt_at is not null
     and r.last_attempt_at <= v_stale_cutoff;

  return query
  with candidates as (
    select r.id
      from public.scheduled_reminders r
     where (
       (
         r.delivery_status in ('pending', 'failed')
         and r.attempt_count < r.max_attempts
         and coalesce(r.next_retry_at, r.scheduled_for) <= v_now
       )
       or (
         r.delivery_status = 'processing'
         and r.attempt_count < r.max_attempts
         and r.last_attempt_at is not null
         and r.last_attempt_at <= v_stale_cutoff
       )
     )
     order by coalesce(r.next_retry_at, r.scheduled_for) asc, r.created_at asc
     limit v_limit
     for update skip locked
  )
  update public.scheduled_reminders r
     set delivery_status = 'processing',
         attempt_count = r.attempt_count + 1,
         last_attempt_at = v_now,
         next_retry_at = null
    from candidates c
   where r.id = c.id
  returning r.*;
end;
$$;

revoke all on function public.claim_due_scheduled_reminders(integer, integer)
  from public, anon, authenticated;
grant execute on function public.claim_due_scheduled_reminders(integer, integer)
  to service_role;

-- -----------------------------------------------------------------------------
-- 2. finalize_in_app_reminder_delivery
--    Atomically creates (or deduplicates) the in-app notification for the
--    reminder's exact owner and transitions the reminder to 'delivered'.
--    Trigger sync_notification_lifecycle() and sync_scheduled_reminder_status()
--    manage read_at/archived_at/deleted_at/delivered_at/cancelled_at/next_retry_at.
-- -----------------------------------------------------------------------------
create or replace function public.finalize_in_app_reminder_delivery(
  p_reminder_id uuid,
  p_user_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns table (
  outcome text,
  notification_id uuid,
  delivery_status text
)
language plpgsql
set search_path = public
as $$
declare
  v_reminder public.scheduled_reminders%rowtype;
  v_notification_id uuid;
  v_outcome text;
  v_safe_metadata jsonb := '{}'::jsonb;
begin
  select *
    into v_reminder
    from public.scheduled_reminders r
   where r.id = p_reminder_id
     and r.user_id = p_user_id
   for update;

  if not found then
    return query select 'not_found'::text, null::uuid, null::text;
    return;
  end if;

  if v_reminder.delivery_status = 'cancelled' then
    return query select 'cancelled'::text, v_reminder.notification_id, 'cancelled'::text;
    return;
  end if;

  if v_reminder.delivery_status = 'delivered' then
    return query select 'duplicate_skipped'::text, v_reminder.notification_id, 'delivered'::text;
    return;
  end if;

  if p_metadata is not null
     and jsonb_typeof(p_metadata) = 'object'
     and octet_length(p_metadata::text) <= 4096 then
    v_safe_metadata := p_metadata;
  end if;

  insert into public.notifications (
    user_id,
    notification_type,
    priority,
    title,
    message,
    status,
    assignment_id,
    exam_id,
    study_goal_id,
    study_session_id,
    action_url,
    dedupe_key,
    metadata
  )
  values (
    v_reminder.user_id,
    v_reminder.reminder_type,
    v_reminder.priority,
    v_reminder.title,
    v_reminder.message,
    'unread',
    v_reminder.assignment_id,
    v_reminder.exam_id,
    v_reminder.study_goal_id,
    v_reminder.study_session_id,
    v_reminder.action_url,
    v_reminder.dedupe_key,
    v_safe_metadata
  )
  on conflict (user_id, dedupe_key) where dedupe_key is not null
  do nothing
  returning id into v_notification_id;

  if v_notification_id is null then
    select n.id
      into v_notification_id
      from public.notifications n
     where n.user_id = v_reminder.user_id
       and n.dedupe_key = v_reminder.dedupe_key
     limit 1;
    v_outcome := 'duplicate_skipped';
  else
    v_outcome := 'delivered';
  end if;

  update public.scheduled_reminders r
     set delivery_status = 'delivered',
         notification_id = v_notification_id,
         next_retry_at = null,
         last_error = null
   where r.id = v_reminder.id
     and r.user_id = v_reminder.user_id;

  return query select v_outcome, v_notification_id, 'delivered'::text;
end;
$$;

revoke all on function public.finalize_in_app_reminder_delivery(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.finalize_in_app_reminder_delivery(uuid, uuid, jsonb)
  to service_role;

-- -----------------------------------------------------------------------------
-- 3. defer_scheduled_reminder
--    Returns a claimed reminder to 'pending' when deferred for quiet hours,
--    restoring attempt_count so quiet hours never consume retry budget.
-- -----------------------------------------------------------------------------
create or replace function public.defer_scheduled_reminder(
  p_reminder_id uuid,
  p_user_id uuid,
  p_next_retry_at timestamptz,
  p_reason text default 'Deferred: user quiet hours active.'
)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_updated integer;
begin
  if p_next_retry_at is null then
    raise exception 'p_next_retry_at is required when deferring a reminder.'
      using errcode = '23514';
  end if;

  update public.scheduled_reminders r
     set delivery_status = 'pending',
         attempt_count = greatest(0, r.attempt_count - 1),
         next_retry_at = p_next_retry_at,
         last_error = left(coalesce(nullif(trim(p_reason), ''), 'Deferred: user quiet hours active.'), 1000)
   where r.id = p_reminder_id
     and r.user_id = p_user_id
     and r.delivery_status = 'processing';

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.defer_scheduled_reminder(uuid, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.defer_scheduled_reminder(uuid, uuid, timestamptz, text)
  to service_role;

commit;

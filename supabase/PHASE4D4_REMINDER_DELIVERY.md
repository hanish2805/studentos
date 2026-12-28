# StudentOS — Phase 4D.4: Automated In-App Reminder Delivery

This document describes the automated reminder delivery worker, database RPC migration (`0008_reminder_delivery_worker.sql`), Supabase Cron setup, required secrets, deployment steps, and manual verification checklist.

> **Important scope note:** Phase 4D.4 implements **automated in-app reminder delivery only**. Email delivery is **not** implemented because no email provider integration is configured. Reminders with `channel = 'email'` are either cancelled (when `email_digest_enabled = false`) or marked terminally failed with an explicit explanation (`Email delivery provider is not configured in Phase 4D.4 (in-app delivery only).`).

---

## 1. Architecture Overview

```
Supabase Cron (pg_cron, every minute)
        │  reads Vault secrets: project_url, reminder_worker_secret
        ▼
pg_net HTTP POST /functions/v1/process-reminders
        │  Authorization: Bearer <REMINDER_WORKER_SECRET>
        ▼
Supabase Edge Function (process-reminders)
        ├── Verifies REMINDER_WORKER_SECRET (constant-time compare)
        ├── Validates request body (batch_size, stale_lock_seconds, max_age_hours, dry_run)
        ├── Calls RPC claim_due_scheduled_reminders()   [FOR UPDATE SKIP LOCKED + stale-lock recovery]
        ├── Loads public.notification_preferences strictly for claimed user_ids
        ├── Evaluates per-reminder eligibility (strict user_id isolation):
        │     ├── Invalid / malformed / unsafe action_url  → cancel
        │     ├── Expired (> max_age_hours)                → cancel
        │     ├── Category disabled in user prefs          → cancel
        │     ├── Email channel disabled / unconfigured    → cancel / terminal failed
        │     ├── In-app channel disabled                  → cancel
        │     ├── Quiet hours active (non-urgent)          → defer_scheduled_reminder() (preserves retry count)
        │     └── Eligible in-app reminder                 → finalize_in_app_reminder_delivery()
        │           (atomic dedupe_key ON CONFLICT DO NOTHING + mark delivered)
        ├── On transient error: exponential backoff (60s → 120s → 240s → ... capped at 3600s)
        └── Emits structured JSON logs & delivery metrics (no secrets, no message bodies)
```

---

## 2. Why Migration `0008_reminder_delivery_worker.sql` Is Needed

Migrations `0001`–`0007`, all existing tables, columns, triggers, views, and RLS policies remain **completely untouched**. Migration `0008` adds **three `SECURITY INVOKER` SQL functions** granted **exclusively to `service_role`**:

1. `public.claim_due_scheduled_reminders(p_batch_size, p_stale_lock_seconds)`
   - Atomically claims due `pending`, retryable `failed`, and stale `processing` rows using `FOR UPDATE SKIP LOCKED`.
   - Recovers abandoned `processing` rows past `p_stale_lock_seconds` whose `attempt_count >= max_attempts` by marking them `failed` with `next_retry_at = null`.
2. `public.finalize_in_app_reminder_delivery(p_reminder_id, p_user_id, p_metadata)`
   - Locks the reminder row scoped to `p_user_id`.
   - Skips safely if already `cancelled` or `delivered`.
   - Inserts into `public.notifications` with `ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING` to guarantee zero duplicate notifications on retries or concurrent triggers.
   - Updates `scheduled_reminders.delivery_status = 'delivered'` and links `notification_id` (database triggers maintain `delivered_at`, `read_at`, `archived_at`, `deleted_at`, and `next_retry_at`).
3. `public.defer_scheduled_reminder(p_reminder_id, p_user_id, p_next_retry_at, p_reason)`
   - Returns a quiet-hours-deferred reminder back to `delivery_status = 'pending'`, restores `attempt_count` (`greatest(0, attempt_count - 1)`) so quiet hours never consume retry attempts, and sets `next_retry_at` to the end of the user's quiet window.

All execute privileges are revoked from `public`, `anon`, and `authenticated`.

---

## 3. Required Secrets (Server-Side Only)

| Secret | Where Stored | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | Auto-injected by Supabase Edge Functions | Never hardcode in source |
| `SUPABASE_SERVICE_ROLE_KEY` | Auto-injected by Supabase Edge Functions | **Never** expose in frontend or `.env` with `VITE_` prefix |
| `REMINDER_WORKER_SECRET` | Supabase Edge Function Secret + Supabase Vault (`reminder_worker_secret`) | Generate a strong random value (min 16 chars, e.g., `openssl rand -hex 32`) |
| `project_url` | Supabase Vault | `https://<YOUR_PROJECT_REF>.supabase.co` |

---

## 4. Deployment Steps

1. **Apply migration `0008_reminder_delivery_worker.sql`:**
   - Open **Supabase Dashboard → SQL Editor**, paste the contents of `supabase/migrations/0008_reminder_delivery_worker.sql`, and run it.
   - Confirm migrations `0001`–`0007` are already applied.
2. **Generate and set the worker secret:**
   ```bash
   supabase secrets set REMINDER_WORKER_SECRET="$(openssl rand -hex 32)"
   ```
3. **Deploy the Edge Function:**
   ```bash
   supabase functions deploy process-reminders --no-verify-jwt
   ```
   `--no-verify-jwt` is safe here because `index.ts` rejects any request lacking a valid constant-time-matched `REMINDER_WORKER_SECRET` with HTTP `401`.
4. **Configure Supabase Vault & Cron:**
   - Follow `supabase/cron/schedule_process_reminders.sql` in **Supabase Dashboard → SQL Editor**.
   - Create the `project_url` and `reminder_worker_secret` Vault secrets with your real project values, then run the `cron.schedule(...)` block.
5. **Verify Cron execution:**
   - Inspect `cron.job_run_details` and `net._http_response` queries included at the bottom of `supabase/cron/schedule_process_reminders.sql`.

---

## 5. Manual Invocation & Verification Checklist

1. **Unauthorized request check (expect `401`):**
   ```bash
   curl -i -X POST "https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/process-reminders"
   ```
2. **Invalid body check (expect `400`):**
   ```bash
   curl -i -X POST "https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/process-reminders" \
     -H "Authorization: Bearer $REMINDER_WORKER_SECRET" \
     -H "Content-Type: application/json" \
     -d '{"batch_size": 999}'
   ```
3. **Dry-run check (expect `200`, no DB mutations):**
   ```bash
   curl -i -X POST "https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/process-reminders" \
     -H "Authorization: Bearer $REMINDER_WORKER_SECRET" \
     -H "Content-Type: application/json" \
     -d '{"dry_run": true}'
   ```
4. **Live in-app delivery test:**
   - Schedule a due `in_app` reminder in `/app/modules/notification-settings?tab=reminders`.
   - Wait 1 minute (or invoke `process-reminders` manually with `dry_run: false`).
   - Confirm `delivery_status = 'delivered'`, `delivered_at` is populated, `notification_id` is linked, and the notification appears in `/app/modules/notifications` and the header bell popover.
5. **Duplicate-delivery protection:**
   - Re-run `finalize_in_app_reminder_delivery` for the same reminder (or schedule a duplicate key after delivery) and confirm no duplicate notification row is created.
6. **Quiet hours & timezone deferral:**
   - Enable quiet hours covering the user's current local time (e.g., `00:00`–`23:59` or overnight `22:00`–`07:00`) in their timezone.
   - Trigger delivery for a `normal` priority reminder → confirm `delivery_status` returns to `pending`, `attempt_count` is preserved, and `next_retry_at` equals the quiet window end in UTC.
   - Trigger delivery for an `urgent` reminder → confirm it delivers immediately even during quiet hours.
7. **Category & channel isolation (2 users):**
   - Disable `assignment_reminders_enabled` for User A while keeping it enabled for User B.
   - Schedule due assignment reminders for both users → confirm User A's reminder is `cancelled` and User B's reminder is `delivered`.
8. **Email channel honesty test:**
   - Schedule an `email` reminder with `email_digest_enabled = false` → verify it is `cancelled`.
   - Schedule an `email` reminder with `email_digest_enabled = true` → verify it is marked `failed` (terminal, `next_retry_at = null`) stating email provider is not configured.
9. **Concurrency test:**
   - Fire two simultaneous `POST /functions/v1/process-reminders` requests with due reminders → confirm total `delivered` equals the number of eligible reminders with zero duplicates.
10. **Grant verification SQL:**
    ```sql
    select routine_name, grantee, privilege_type
      from information_schema.role_routine_grants
     where routine_schema = 'public'
       and routine_name in (
         'claim_due_scheduled_reminders',
         'finalize_in_app_reminder_delivery',
         'defer_scheduled_reminder'
       )
     order by routine_name, grantee;
    ```
    Confirm `anon`, `authenticated`, and `PUBLIC` have **zero** `EXECUTE` grants on all three functions.

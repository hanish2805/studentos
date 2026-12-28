import { createClient } from '@supabase/supabase-js';
import {
  parseWorkerRequestOptions,
  processReminderBatch,
  verifyWorkerAuthToken,
  type DeliveryAdapter,
  type NotificationPreferencesRecord,
  type ScheduledReminderRecord,
} from './deliveryCore.ts';

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

const PREF_SELECT_COLUMNS =
  'user_id, assignment_reminders_enabled, exam_reminders_enabled, study_goal_reminders_enabled, study_session_reminders_enabled, announcements_enabled, system_notifications_enabled, in_app_enabled, email_digest_enabled, quiet_hours_enabled, quiet_hours_start, quiet_hours_end, timezone';

const REMINDER_SELECT_COLUMNS =
  'id, user_id, reminder_type, priority, channel, title, message, scheduled_for, delivery_status, notification_id, assignment_id, exam_id, study_goal_id, study_session_id, action_url, attempt_count, max_attempts, last_attempt_at, next_retry_at, last_error, dedupe_key';

Deno.serve(async (req: Request): Promise<Response> => {
  const runId = crypto.randomUUID();

  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed. Use POST.' });
  }

  // Strictly validate worker shared secret from Supabase Edge Function secrets.
  // Never accept anonymous keys or unauthenticated requests.
  const workerSecret = Deno.env.get('REMINDER_WORKER_SECRET');
  const authResult = verifyWorkerAuthToken(
    req.headers.get('authorization'),
    req.headers.get('x-worker-secret'),
    workerSecret,
  );
  if (!authResult.authorized) {
    console.warn(
      JSON.stringify({
        level: 'warn',
        event: 'worker_unauthorized',
        run_id: runId,
        reason: authResult.reason,
        timestamp: new Date().toISOString(),
      }),
    );
    return jsonResponse(401, { error: 'Unauthorized.' });
  }

  // Parse and validate optional JSON body parameters.
  let rawBody: unknown = undefined;
  const contentType = req.headers.get('content-type') ?? '';
  const bodyText = await req.text();
  if (bodyText.trim().length > 0) {
    if (bodyText.length > 4096) {
      return jsonResponse(400, { error: 'Request payload is too large.' });
    }
    if (!contentType.toLowerCase().includes('application/json')) {
      return jsonResponse(415, { error: 'Content-Type must be application/json.' });
    }
    try {
      rawBody = JSON.parse(bodyText);
    } catch {
      return jsonResponse(400, { error: 'Malformed JSON request body.' });
    }
  }

  const parsedOptions = parseWorkerRequestOptions(rawBody);
  if (!parsedOptions.ok) {
    return jsonResponse(400, { error: parsedOptions.error });
  }
  const options = parsedOptions.options;

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'worker_misconfigured',
        run_id: runId,
        reason: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY secret.',
        timestamp: new Date().toISOString(),
      }),
    );
    return jsonResponse(500, { error: 'Worker environment is not configured.' });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const nowUtc = new Date();
  let claimedReminders: ScheduledReminderRecord[] = [];

  if (options.dryRun) {
    // Dry-run inspects due reminders read-only without claiming or mutating rows.
    const { data, error } = await supabase
      .from('scheduled_reminders')
      .select(REMINDER_SELECT_COLUMNS)
      .in('delivery_status', ['pending', 'failed'])
      .lte('scheduled_for', nowUtc.toISOString())
      .order('scheduled_for', { ascending: true })
      .limit(options.batchSize);

    if (error) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'worker_dry_run_query_failed',
          run_id: runId,
          code: error.code,
          reason: error.message,
          timestamp: new Date().toISOString(),
        }),
      );
      return jsonResponse(500, { error: 'Failed to inspect due reminders.' });
    }

    claimedReminders = ((data ?? []) as ScheduledReminderRecord[]).filter(
      (r) =>
        r.attempt_count < r.max_attempts &&
        new Date(r.next_retry_at ?? r.scheduled_for).getTime() <= nowUtc.getTime(),
    );
  } else {
    // Concurrency-safe atomic claiming via FOR UPDATE SKIP LOCKED RPC (migration 0008).
    const { data, error } = await supabase.rpc('claim_due_scheduled_reminders', {
      p_batch_size: options.batchSize,
      p_stale_lock_seconds: options.staleLockSeconds,
    });

    if (error) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'worker_claim_failed',
          run_id: runId,
          code: error.code,
          reason: error.message,
          timestamp: new Date().toISOString(),
        }),
      );
      return jsonResponse(500, { error: 'Failed to claim due reminders.' });
    }

    claimedReminders = (data ?? []) as ScheduledReminderRecord[];
  }

  // Fetch preferences strictly for the distinct user_ids in this batch.
  const prefsByUserId = new Map<string, NotificationPreferencesRecord>();
  const distinctUserIds = Array.from(new Set(claimedReminders.map((r) => r.user_id)));

  if (distinctUserIds.length > 0) {
    const { data: prefsRows, error: prefsError } = await supabase
      .from('notification_preferences')
      .select(PREF_SELECT_COLUMNS)
      .in('user_id', distinctUserIds);

    if (prefsError) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'worker_preferences_load_failed',
          run_id: runId,
          code: prefsError.code,
          reason: prefsError.message,
          timestamp: new Date().toISOString(),
        }),
      );
      return jsonResponse(500, { error: 'Failed to load user notification preferences.' });
    }

    for (const row of (prefsRows ?? []) as NotificationPreferencesRecord[]) {
      prefsByUserId.set(row.user_id, row);
    }
  }

  const adapter: DeliveryAdapter = {
    async finalizeInAppDelivery(reminder, metadata) {
      const { data, error } = await supabase.rpc('finalize_in_app_reminder_delivery', {
        p_reminder_id: reminder.id,
        p_user_id: reminder.user_id,
        p_metadata: metadata,
      });

      if (error) {
        throw new Error(error.message || 'Database error finalizing in-app delivery.');
      }

      const row = Array.isArray(data) ? data[0] : data;
      return {
        outcome: (row?.outcome ?? 'not_found') as
          | 'delivered'
          | 'duplicate_skipped'
          | 'cancelled'
          | 'not_found',
        notificationId: (row?.notification_id ?? null) as string | null,
      };
    },

    async deferReminder(reminder, nextRetryAtIso, reason) {
      const { error } = await supabase.rpc('defer_scheduled_reminder', {
        p_reminder_id: reminder.id,
        p_user_id: reminder.user_id,
        p_next_retry_at: nextRetryAtIso,
        p_reason: reason,
      });
      if (error) {
        throw new Error(error.message || 'Failed to defer reminder for quiet hours.');
      }
    },

    async cancelReminder(reminder, reason) {
      const { error } = await supabase
        .from('scheduled_reminders')
        .update({
          delivery_status: 'cancelled',
          last_error: reason.slice(0, 1000),
        })
        .eq('id', reminder.id)
        .eq('user_id', reminder.user_id)
        .eq('delivery_status', 'processing');

      if (error) {
        throw new Error(error.message || 'Failed to cancel reminder.');
      }
    },

    async markRetryableFailure(reminder, nextRetryAtIso, errorMessage) {
      const { error } = await supabase
        .from('scheduled_reminders')
        .update({
          delivery_status: 'failed',
          next_retry_at: nextRetryAtIso,
          last_error: errorMessage.slice(0, 1000),
        })
        .eq('id', reminder.id)
        .eq('user_id', reminder.user_id)
        .eq('delivery_status', 'processing');

      if (error) {
        throw new Error(error.message || 'Failed to schedule retry.');
      }
    },

    async markTerminalFailure(reminder, errorMessage) {
      const { error } = await supabase
        .from('scheduled_reminders')
        .update({
          delivery_status: 'failed',
          attempt_count: reminder.max_attempts,
          next_retry_at: null,
          last_error: errorMessage.slice(0, 1000),
        })
        .eq('id', reminder.id)
        .eq('user_id', reminder.user_id)
        .eq('delivery_status', 'processing');

      if (error) {
        throw new Error(error.message || 'Failed to record terminal failure.');
      }
    },
  };

  const metrics = await processReminderBatch({
    runId,
    reminders: claimedReminders,
    prefsByUserId,
    adapter,
    nowUtc,
    maxAgeHours: options.maxAgeHours,
    dryRun: options.dryRun,
  });

  console.log(
    JSON.stringify({
      level: 'info',
      event: 'worker_run_completed',
      run_id: runId,
      metrics,
      timestamp: new Date().toISOString(),
    }),
  );

  return jsonResponse(200, {
    ok: true,
    run_id: runId,
    metrics,
  });
});

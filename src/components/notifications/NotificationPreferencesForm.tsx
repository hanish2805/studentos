import { useState, type FormEvent } from 'react';
import {
  Bell,
  BookOpenCheck,
  CalendarClock,
  ClipboardList,
  Clock,
  Eye,
  Loader2,
  Mail,
  Megaphone,
  Moon,
  RotateCcw,
  Save,
  ShieldAlert,
  Target,
  Timer,
} from 'lucide-react';
import { AlertBanner } from '../common/AlertBanner';
import {
  LEAD_TIME_BOUNDS,
  LEAD_TIME_PRESETS,
  formatLeadMinutes,
  formatQuietHoursSummary,
  getTimezoneOptions,
  hasPreferenceChanges,
  validateNotificationPreferences,
  type NotificationPreferencesDraft,
  type PreferenceValidationResult,
} from './notificationSettingsUtils';

interface SwitchRowProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  icon: typeof Bell;
  iconClass: string;
  title: string;
  description: string;
  onChange: (next: boolean) => void;
}

function SwitchRow({
  id,
  checked,
  disabled = false,
  icon: Icon,
  iconClass,
  title,
  description,
  onChange,
}: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5 first:pt-1 last:pb-1">
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconClass}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <label
            htmlFor={id}
            className="block cursor-pointer text-sm font-medium text-slate-900 dark:text-slate-100"
          >
            {title}
          </label>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {description}
          </p>
        </div>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60 ${
          checked
            ? 'border-blue-700 bg-blue-700 dark:border-blue-600 dark:bg-blue-600'
            : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

interface LeadTimeFieldProps {
  id: string;
  label: string;
  rangeLabel: string;
  min: number;
  max: number;
  value: number;
  presets: Array<{ minutes: number; label: string }>;
  error?: string;
  disabled?: boolean;
  onChange: (minutes: number) => void;
}

function LeadTimeField({
  id,
  label,
  rangeLabel,
  min,
  max,
  value,
  presets,
  error,
  disabled = false,
  onChange,
}: LeadTimeFieldProps) {
  const matchedPreset = presets.some((p) => p.minutes === value);

  return (
    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-sm font-medium text-slate-900 dark:text-slate-100"
        >
          {label}
        </label>
        <span className="font-mono text-[11px] font-medium text-blue-700 dark:text-blue-400">
          {Number.isFinite(value) && value >= min && value <= max
            ? `${formatLeadMinutes(value)} before`
            : rangeLabel}
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <select
          aria-label={`${label} preset`}
          disabled={disabled}
          value={matchedPreset ? String(value) : 'custom'}
          onChange={(e) => {
            if (e.target.value !== 'custom') {
              onChange(Number(e.target.value));
            }
          }}
          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {presets.map((preset) => (
            <option key={preset.minutes} value={String(preset.minutes)}>
              {preset.label}
            </option>
          ))}
          <option value="custom">Custom (minutes)</option>
        </select>

        <div className="relative">
          <input
            id={id}
            type="number"
            min={min}
            max={max}
            step={1}
            disabled={disabled}
            value={Number.isNaN(value) ? '' : value}
            onChange={(e) => {
              const raw = e.target.value;
              onChange(raw === '' ? Number.NaN : Number(raw));
            }}
            className={`h-9 w-full rounded-lg border bg-white px-3 pr-12 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-900 dark:text-slate-100 ${
              error
                ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
            }`}
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
            min
          </span>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Allowed range: {rangeLabel} ({min}–{max.toLocaleString()} minutes)
      </p>
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

interface NotificationPreferencesFormProps {
  draft: NotificationPreferencesDraft;
  savedSnapshot: NotificationPreferencesDraft;
  isNewRecord: boolean;
  saving: boolean;
  resetting: boolean;
  saveError: string | null;
  saveSuccess: string | null;
  onChange: (next: NotificationPreferencesDraft) => void;
  onSave: () => void;
  onRevert: () => void;
  onResetDefaults: () => void;
}

export function NotificationPreferencesForm({
  draft,
  savedSnapshot,
  isNewRecord,
  saving,
  resetting,
  saveError,
  saveSuccess,
  onChange,
  onSave,
  onRevert,
  onResetDefaults,
}: NotificationPreferencesFormProps) {
  const [validation, setValidation] = useState<PreferenceValidationResult>({
    valid: true,
    errors: {},
  });

  const busy = saving || resetting;
  const dirty = hasPreferenceChanges(draft, savedSnapshot);
  const timezoneOptions = getTimezoneOptions(draft.timezone);
  const quietSummary = formatQuietHoursSummary(
    draft.quiet_hours_enabled,
    draft.quiet_hours_start,
    draft.quiet_hours_end,
    draft.timezone,
  );

  const updateField = <K extends keyof NotificationPreferencesDraft>(
    key: K,
    value: NotificationPreferencesDraft[K],
  ) => {
    const next = { ...draft, [key]: value };
    onChange(next);
    if (Object.keys(validation.errors).length > 0) {
      setValidation(validateNotificationPreferences(next));
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const result = validateNotificationPreferences(draft);
    setValidation(result);
    if (!result.valid) return;
    onSave();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {isNewRecord && (
        <AlertBanner variant="info" title="Using default notification preferences">
          You have not saved custom preferences yet. Adjust any settings below and click{' '}
          <strong>Save Preferences</strong> to persist them to your account.
        </AlertBanner>
      )}

      {saveError && <AlertBanner variant="error">{saveError}</AlertBanner>}
      {saveSuccess && <AlertBanner variant="success">{saveSuccess}</AlertBanner>}

      {/* Category Toggles */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Notification Categories
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Choose which academic and system events you want to receive alerts for.
          </p>
        </div>

        <div className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
          <SwitchRow
            id="pref-assignment-reminders"
            checked={draft.assignment_reminders_enabled}
            disabled={busy}
            icon={ClipboardList}
            iconClass="border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
            title="Assignment deadlines"
            description="Alerts before upcoming assignment due dates and overdue tasks."
            onChange={(next) => updateField('assignment_reminders_enabled', next)}
          />
          <SwitchRow
            id="pref-exam-reminders"
            checked={draft.exam_reminders_enabled}
            disabled={busy}
            icon={BookOpenCheck}
            iconClass="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
            title="Exam reminders"
            description="Advance preparation reminders for midterms, finals, quizzes, and practicals."
            onChange={(next) => updateField('exam_reminders_enabled', next)}
          />
          <SwitchRow
            id="pref-goal-reminders"
            checked={draft.study_goal_reminders_enabled}
            disabled={busy}
            icon={Target}
            iconClass="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
            title="Study goal deadlines"
            description="Reminders as target dates approach for your active study goals."
            onChange={(next) => updateField('study_goal_reminders_enabled', next)}
          />
          <SwitchRow
            id="pref-session-reminders"
            checked={draft.study_session_reminders_enabled}
            disabled={busy}
            icon={Timer}
            iconClass="border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
            title="Study session reminders"
            description="Short-notice nudges before scheduled study and revision blocks."
            onChange={(next) => updateField('study_session_reminders_enabled', next)}
          />
          <SwitchRow
            id="pref-announcements"
            checked={draft.announcements_enabled}
            disabled={busy}
            icon={Megaphone}
            iconClass="border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-300"
            title="Announcements"
            description="General workspace updates and new feature announcements."
            onChange={(next) => updateField('announcements_enabled', next)}
          />
          <SwitchRow
            id="pref-system"
            checked={draft.system_notifications_enabled}
            disabled={busy}
            icon={ShieldAlert}
            iconClass="border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title="System notifications"
            description="Important account, security, and platform status notices."
            onChange={(next) => updateField('system_notifications_enabled', next)}
          />
        </div>
      </section>

      {/* Delivery Channels */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Delivery Channels
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Control where notifications are delivered. Automated background delivery and email
            sending will be connected in a later phase.
          </p>
        </div>

        <div className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
          <SwitchRow
            id="pref-in-app"
            checked={draft.in_app_enabled}
            disabled={busy}
            icon={Bell}
            iconClass="border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
            title="In-app notifications"
            description="Show reminders and alerts in the StudentOS Notification Center and header bell."
            onChange={(next) => updateField('in_app_enabled', next)}
          />
          <SwitchRow
            id="pref-email-digest"
            checked={draft.email_digest_enabled}
            disabled={busy}
            icon={Mail}
            iconClass="border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title="Email digest"
            description="Store your preference to receive periodic email summaries once email delivery launches."
            onChange={(next) => updateField('email_digest_enabled', next)}
          />
        </div>
      </section>

      {/* Lead Times */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex items-start gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-slate-950 dark:text-white">
              Default Reminder Lead Times
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              How far in advance reminders should be scheduled before an upcoming deadline or
              event.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <LeadTimeField
            id="pref-lead-assignment"
            label={LEAD_TIME_BOUNDS.assignment.label}
            rangeLabel={LEAD_TIME_BOUNDS.assignment.rangeLabel}
            min={LEAD_TIME_BOUNDS.assignment.min}
            max={LEAD_TIME_BOUNDS.assignment.max}
            value={draft.assignment_lead_minutes}
            presets={LEAD_TIME_PRESETS.assignment}
            error={validation.errors.assignment_lead_minutes}
            disabled={busy}
            onChange={(minutes) => updateField('assignment_lead_minutes', minutes)}
          />
          <LeadTimeField
            id="pref-lead-exam"
            label={LEAD_TIME_BOUNDS.exam.label}
            rangeLabel={LEAD_TIME_BOUNDS.exam.rangeLabel}
            min={LEAD_TIME_BOUNDS.exam.min}
            max={LEAD_TIME_BOUNDS.exam.max}
            value={draft.exam_lead_minutes}
            presets={LEAD_TIME_PRESETS.exam}
            error={validation.errors.exam_lead_minutes}
            disabled={busy}
            onChange={(minutes) => updateField('exam_lead_minutes', minutes)}
          />
          <LeadTimeField
            id="pref-lead-goal"
            label={LEAD_TIME_BOUNDS.study_goal.label}
            rangeLabel={LEAD_TIME_BOUNDS.study_goal.rangeLabel}
            min={LEAD_TIME_BOUNDS.study_goal.min}
            max={LEAD_TIME_BOUNDS.study_goal.max}
            value={draft.study_goal_lead_minutes}
            presets={LEAD_TIME_PRESETS.study_goal}
            error={validation.errors.study_goal_lead_minutes}
            disabled={busy}
            onChange={(minutes) => updateField('study_goal_lead_minutes', minutes)}
          />
          <LeadTimeField
            id="pref-lead-session"
            label={LEAD_TIME_BOUNDS.study_session.label}
            rangeLabel={LEAD_TIME_BOUNDS.study_session.rangeLabel}
            min={LEAD_TIME_BOUNDS.study_session.min}
            max={LEAD_TIME_BOUNDS.study_session.max}
            value={draft.study_session_lead_minutes}
            presets={LEAD_TIME_PRESETS.study_session}
            error={validation.errors.study_session_lead_minutes}
            disabled={busy}
            onChange={(minutes) => updateField('study_session_lead_minutes', minutes)}
          />
        </div>
      </section>

      {/* Quiet Hours & Timezone */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Quiet Hours &amp; Timezone
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Define a daily local-time window when non-urgent reminders should be muted.
          </p>
        </div>

        <div className="mt-3 space-y-4">
          <SwitchRow
            id="pref-quiet-hours"
            checked={draft.quiet_hours_enabled}
            disabled={busy}
            icon={Moon}
            iconClass="border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
            title="Enable quiet hours"
            description="Supports overnight windows (for example, 22:00 to 07:00)."
            onChange={(next) => updateField('quiet_hours_enabled', next)}
          />

          <div className="grid gap-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50 sm:grid-cols-3">
            <div>
              <label
                htmlFor="pref-quiet-start"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Start time
              </label>
              <input
                id="pref-quiet-start"
                type="time"
                disabled={busy || !draft.quiet_hours_enabled}
                value={draft.quiet_hours_start}
                onChange={(e) => updateField('quiet_hours_start', e.target.value)}
                className={`h-9 w-full rounded-lg border bg-white px-3 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100 ${
                  validation.errors.quiet_hours_start
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                }`}
              />
              {validation.errors.quiet_hours_start && (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {validation.errors.quiet_hours_start}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="pref-quiet-end"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                End time
              </label>
              <input
                id="pref-quiet-end"
                type="time"
                disabled={busy || !draft.quiet_hours_enabled}
                value={draft.quiet_hours_end}
                onChange={(e) => updateField('quiet_hours_end', e.target.value)}
                className={`h-9 w-full rounded-lg border bg-white px-3 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100 ${
                  validation.errors.quiet_hours_end
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                }`}
              />
              {validation.errors.quiet_hours_end && (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {validation.errors.quiet_hours_end}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="pref-timezone"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Timezone
              </label>
              <select
                id="pref-timezone"
                disabled={busy}
                value={draft.timezone}
                onChange={(e) => updateField('timezone', e.target.value)}
                className={`h-9 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-900 dark:text-slate-100 ${
                  validation.errors.timezone
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                }`}
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              {validation.errors.timezone && (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {validation.errors.timezone}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 sm:col-span-3">
              <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>{quietSummary}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Read / Unread Display Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-950 dark:text-white">
            Display Preferences
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Configure how read and unread notifications behave across your Notification Center.
          </p>
        </div>

        <div className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
          <SwitchRow
            id="pref-auto-mark-read"
            checked={draft.auto_mark_read_on_open}
            disabled={busy}
            icon={Eye}
            iconClass="border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
            title="Auto-mark as read on open"
            description="Automatically mark a notification as read when you open its linked destination."
            onChange={(next) => updateField('auto_mark_read_on_open', next)}
          />
          <SwitchRow
            id="pref-show-read"
            checked={draft.show_read_notifications}
            disabled={busy}
            icon={Bell}
            iconClass="border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title="Show read notifications"
            description="Keep previously read notifications visible in your default notification feed."
            onChange={(next) => updateField('show_read_notifications', next)}
          />
        </div>
      </section>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onResetDefaults}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {resetting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Reset to defaults</span>
          </button>

          {dirty && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setValidation({ valid: true, errors: {} });
                onRevert();
              }}
              className="inline-flex h-9 items-center rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              Discard changes
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {dirty && (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
              Unsaved changes
            </span>
          )}
          <button
            type="submit"
            disabled={busy || (!dirty && !isNewRecord)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}

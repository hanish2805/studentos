import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarClock, Loader2, Sparkles, X } from 'lucide-react';
import type {
  AssignmentRow,
  ExamRow,
  NotificationPriority,
  NotificationType,
  ReminderChannel,
  ScheduledRemindersOverviewRow,
  StudyGoalProgressRow,
  StudySessionRow,
} from '../../types/database';
import { AlertBanner } from '../common/AlertBanner';
import {
  REMINDER_CHANNEL_OPTIONS,
  buildReminderDedupeKey,
  computeScheduledForFromEntity,
  fromDateTimeLocalInputValue,
  getEntityActionUrl,
  getEntityTypeForReminderType,
  getLeadMinutesForReminderType,
  reminderRowToDraft,
  toDateTimeLocalInputValue,
  validateScheduledReminderDraft,
  type NotificationPreferencesDraft,
  type ReminderValidationResult,
  type ScheduledReminderDraft,
} from './notificationSettingsUtils';
import { NOTIFICATION_PRIORITY_OPTIONS, NOTIFICATION_TYPE_OPTIONS } from './notificationUtils';

export interface ReminderEntityOptions {
  assignments: AssignmentRow[];
  exams: ExamRow[];
  studyGoals: StudyGoalProgressRow[];
  studySessions: StudySessionRow[];
}

interface ScheduledReminderModalProps {
  open: boolean;
  editingReminder: ScheduledRemindersOverviewRow | null;
  preferences: NotificationPreferencesDraft;
  entityOptions: ReminderEntityOptions;
  entityOptionsLoading: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (draft: ScheduledReminderDraft) => void;
}

function getDefaultDraft(): ScheduledReminderDraft {
  const defaultTime = new Date(Date.now() + 60 * 60 * 1000);
  defaultTime.setSeconds(0, 0);
  return {
    reminder_type: 'assignment_deadline',
    priority: 'normal',
    channel: 'in_app',
    title: '',
    message: '',
    scheduled_for_local: toDateTimeLocalInputValue(defaultTime.toISOString()),
    entity_type: 'assignment',
    entity_id: null,
    action_url: '/app/modules/assignments',
    dedupe_key: '',
  };
}

export function ScheduledReminderModal({
  open,
  editingReminder,
  preferences,
  entityOptions,
  entityOptionsLoading,
  saving,
  error,
  onClose,
  onSubmit,
}: ScheduledReminderModalProps) {
  const [draft, setDraft] = useState<ScheduledReminderDraft>(() => getDefaultDraft());
  const [validation, setValidation] = useState<ReminderValidationResult>({
    valid: true,
    errors: {},
  });

  useEffect(() => {
    if (!open) return;
    setValidation({ valid: true, errors: {} });
    if (editingReminder) {
      setDraft(reminderRowToDraft(editingReminder));
    } else {
      setDraft(getDefaultDraft());
    }
  }, [open, editingReminder]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  const entityChoices = useMemo(() => {
    const entityType = getEntityTypeForReminderType(draft.reminder_type);
    if (entityType === 'assignment') {
      return entityOptions.assignments.map((item) => ({
        id: item.id,
        label: item.title,
        subtitle: item.due_date ? `Due ${item.due_date}` : 'No due date',
        dateRef: item.due_date,
        startTime: null,
      }));
    }
    if (entityType === 'exam') {
      return entityOptions.exams.map((item) => ({
        id: item.id,
        label: item.title,
        subtitle: item.exam_date,
        dateRef: item.exam_date,
        startTime: item.start_time,
      }));
    }
    if (entityType === 'study_goal') {
      return entityOptions.studyGoals.map((item) => ({
        id: item.goal_id,
        label: item.title,
        subtitle: item.target_date ? `Target ${item.target_date}` : 'No target date',
        dateRef: item.target_date,
        startTime: null,
      }));
    }
    if (entityType === 'study_session') {
      return entityOptions.studySessions.map((item) => ({
        id: item.id,
        label: item.title,
        subtitle: item.started_at ? new Date(item.started_at).toLocaleDateString() : 'Session',
        dateRef: item.started_at,
        startTime: null,
      }));
    }
    return [];
  }, [draft.reminder_type, entityOptions]);

  const selectedEntity = useMemo(
    () => entityChoices.find((item) => item.id === draft.entity_id) ?? null,
    [entityChoices, draft.entity_id],
  );

  const generatedDedupePreview = useMemo(() => {
    const iso = fromDateTimeLocalInputValue(draft.scheduled_for_local);
    if (!iso) return '';
    return buildReminderDedupeKey({
      reminderType: draft.reminder_type,
      channel: draft.channel,
      scheduledForIso: iso,
      entityType: draft.entity_type,
      entityId: draft.entity_id,
      leadMinutes: getLeadMinutesForReminderType(draft.reminder_type, preferences),
    });
  }, [draft, preferences]);

  if (!open) return null;

  const entityType = getEntityTypeForReminderType(draft.reminder_type);
  const leadMinutes = getLeadMinutesForReminderType(draft.reminder_type, preferences);
  const canSuggestTime = Boolean(selectedEntity?.dateRef);

  const handleReminderTypeChange = (nextType: NotificationType) => {
    const nextEntityType = getEntityTypeForReminderType(nextType);
    setDraft((prev) => ({
      ...prev,
      reminder_type: nextType,
      entity_type: nextEntityType,
      entity_id: null,
      action_url: getEntityActionUrl(nextEntityType) ?? '',
    }));
  };

  const handleApplySuggestedTime = () => {
    if (!selectedEntity?.dateRef) return;
    const suggestedIso = computeScheduledForFromEntity(
      selectedEntity.dateRef,
      leadMinutes,
      selectedEntity.startTime,
    );
    if (!suggestedIso) return;
    setDraft((prev) => ({
      ...prev,
      scheduled_for_local: toDateTimeLocalInputValue(suggestedIso),
      title: prev.title.trim() ? prev.title : `Reminder: ${selectedEntity.label}`,
      message: prev.message.trim()
        ? prev.message
        : `Upcoming reminder for "${selectedEntity.label}" (${selectedEntity.subtitle}).`,
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalizedDraft: ScheduledReminderDraft = {
      ...draft,
      entity_type: draft.entity_id ? entityType : null,
      entity_id: draft.entity_id || null,
    };
    const result = validateScheduledReminderDraft(normalizedDraft);
    setValidation(result);
    if (!result.valid) return;
    onSubmit(normalizedDraft);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scheduled-reminder-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={() => !saving && onClose()}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="scheduled-reminder-modal-title"
                className="text-base font-semibold text-slate-950 dark:text-white"
              >
                {editingReminder ? 'Edit Scheduled Reminder' : 'Schedule Reminder'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Queue a reminder in your private schedule for future delivery.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-4">
            {error && <AlertBanner variant="error">{error}</AlertBanner>}

            {/* Category, Priority, Channel */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="reminder-type"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Category
                </label>
                <select
                  id="reminder-type"
                  disabled={saving}
                  value={draft.reminder_type}
                  onChange={(e) => handleReminderTypeChange(e.target.value as NotificationType)}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {NOTIFICATION_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="reminder-priority"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Priority
                </label>
                <select
                  id="reminder-priority"
                  disabled={saving}
                  value={draft.priority}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      priority: e.target.value as NotificationPriority,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {NOTIFICATION_PRIORITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="reminder-channel"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Channel
                </label>
                <select
                  id="reminder-channel"
                  disabled={saving}
                  value={draft.channel}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      channel: e.target.value as ReminderChannel,
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {REMINDER_CHANNEL_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional linked record */}
            {entityType && (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="reminder-entity"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Link to record (optional)
                  </label>
                  {canSuggestTime && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleApplySuggestedTime}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline disabled:opacity-50 dark:text-blue-400"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Apply {leadMinutes}m lead time
                    </button>
                  )}
                </div>

                <select
                  id="reminder-entity"
                  disabled={saving || entityOptionsLoading}
                  value={draft.entity_id ?? ''}
                  onChange={(e) => {
                    const nextId = e.target.value || null;
                    setDraft((prev) => ({
                      ...prev,
                      entity_type: nextId ? entityType : null,
                      entity_id: nextId,
                      action_url: nextId
                        ? getEntityActionUrl(entityType) ?? prev.action_url
                        : prev.action_url,
                    }));
                  }}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">
                    {entityOptionsLoading
                      ? 'Loading your records...'
                      : entityChoices.length === 0
                        ? 'No matching records found'
                        : 'No linked record'}
                  </option>
                  {entityChoices.map((choice) => (
                    <option key={choice.id} value={choice.id}>
                      {choice.label} ({choice.subtitle})
                    </option>
                  ))}
                </select>
                {validation.errors.entity_id && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {validation.errors.entity_id}
                  </p>
                )}
              </div>
            )}

            {/* Title */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="reminder-title"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Title <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {draft.title.trim().length}/200
                </span>
              </div>
              <input
                id="reminder-title"
                type="text"
                maxLength={200}
                disabled={saving}
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g., Submit Database Systems Lab Report"
                className={`h-9 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 ${
                  validation.errors.title
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                }`}
              />
              {validation.errors.title && (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {validation.errors.title}
                </p>
              )}
            </div>

            {/* Message */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="reminder-message"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Message <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {draft.message.trim().length}/2000
                </span>
              </div>
              <textarea
                id="reminder-message"
                rows={3}
                maxLength={2000}
                disabled={saving}
                value={draft.message}
                onChange={(e) => setDraft((prev) => ({ ...prev, message: e.target.value }))}
                placeholder="Include any helpful details or next steps..."
                className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 ${
                  validation.errors.message
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                }`}
              />
              {validation.errors.message && (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {validation.errors.message}
                </p>
              )}
            </div>

            {/* Schedule date/time & Action URL */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reminder-scheduled-for"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Scheduled for <span className="text-red-600">*</span>
                </label>
                <input
                  id="reminder-scheduled-for"
                  type="datetime-local"
                  disabled={saving}
                  value={draft.scheduled_for_local}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, scheduled_for_local: e.target.value }))
                  }
                  className={`h-9 w-full rounded-lg border bg-white px-3 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 ${
                    validation.errors.scheduled_for_local
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                  }`}
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Stored in UTC; displayed in your local time.
                </p>
                {validation.errors.scheduled_for_local && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {validation.errors.scheduled_for_local}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reminder-action-url"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  In-app destination (optional)
                </label>
                <input
                  id="reminder-action-url"
                  type="text"
                  maxLength={500}
                  disabled={saving}
                  value={draft.action_url}
                  onChange={(e) => setDraft((prev) => ({ ...prev, action_url: e.target.value }))}
                  placeholder="/app/modules/assignments"
                  className={`h-9 w-full rounded-lg border bg-white px-3 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 ${
                    validation.errors.action_url
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                  }`}
                />
                {validation.errors.action_url && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {validation.errors.action_url}
                  </p>
                )}
              </div>
            </div>

            {/* Dedupe key */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="reminder-dedupe-key"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Duplicate-prevention key (optional)
                </label>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {draft.dedupe_key.trim().length}/180
                </span>
              </div>
              <input
                id="reminder-dedupe-key"
                type="text"
                maxLength={180}
                disabled={saving}
                value={draft.dedupe_key}
                onChange={(e) => setDraft((prev) => ({ ...prev, dedupe_key: e.target.value }))}
                placeholder={generatedDedupePreview || 'Auto-generated from reminder details'}
                className={`h-9 w-full rounded-lg border bg-white px-3 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 ${
                  validation.errors.dedupe_key
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20 dark:border-red-700'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-slate-700'
                }`}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Leave blank to auto-generate a unique key per schedule slot and channel.
              </p>
              {validation.errors.dedupe_key && (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {validation.errors.dedupe_key}
                </p>
              )}
            </div>
          </div>

          {/* Footer actions */}
          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {saving
                  ? editingReminder
                    ? 'Updating...'
                    : 'Scheduling...'
                  : editingReminder
                    ? 'Save Changes'
                    : 'Schedule Reminder'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

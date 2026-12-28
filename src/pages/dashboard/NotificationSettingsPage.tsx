import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, SlidersHorizontal } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { NotificationPreferencesForm } from '../../components/notifications/NotificationPreferencesForm';
import {
  detectBrowserTimezone,
  getDefaultNotificationPreferencesDraft,
  preferencesRowToDraft,
  type NotificationPreferencesDraft,
} from '../../components/notifications/notificationSettingsUtils';
import { ScheduledRemindersSection } from '../../components/notifications/ScheduledRemindersSection';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  fetchNotificationPreferences,
  resetNotificationPreferences,
  saveNotificationPreferences,
} from '../../services/notificationService';

type SettingsTab = 'preferences' | 'reminders';

export function NotificationSettingsPage() {
  useDocumentTitle('Notification Settings');
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: SettingsTab =
    searchParams.get('tab') === 'reminders' ? 'reminders' : 'preferences';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const [draft, setDraft] = useState<NotificationPreferencesDraft>(() =>
    getDefaultNotificationPreferencesDraft(detectBrowserTimezone()),
  );
  const [savedSnapshot, setSavedSnapshot] = useState<NotificationPreferencesDraft>(() =>
    getDefaultNotificationPreferencesDraft(detectBrowserTimezone()),
  );

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const loadPreferences = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const row = await fetchNotificationPreferences();
      if (row) {
        const nextDraft = preferencesRowToDraft(row);
        setDraft(nextDraft);
        setSavedSnapshot(nextDraft);
        setIsNewRecord(false);
      } else {
        const defaults = getDefaultNotificationPreferencesDraft(detectBrowserTimezone());
        setDraft(defaults);
        setSavedSnapshot(defaults);
        setIsNewRecord(true);
      }
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load notification preferences.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadPreferences();
    }
  }, [user, loadPreferences]);

  useEffect(() => {
    const paramTab = searchParams.get('tab') === 'reminders' ? 'reminders' : 'preferences';
    setActiveTab(paramTab);
  }, [searchParams]);

  const handleSelectTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'reminders' ? { tab: 'reminders' } : {}, { replace: true });
  };

  const handleSave = async () => {
    if (saving || resetting) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const saved = await saveNotificationPreferences(draft);
      const nextDraft = preferencesRowToDraft(saved);
      setDraft(nextDraft);
      setSavedSnapshot(nextDraft);
      setIsNewRecord(false);
      setSaveSuccess('Notification preferences saved.');
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : 'Could not save notification preferences.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = () => {
    setDraft(savedSnapshot);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleResetDefaults = async () => {
    if (saving || resetting) return;
    setResetting(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const saved = await resetNotificationPreferences();
      const nextDraft = preferencesRowToDraft(saved);
      setDraft(nextDraft);
      setSavedSnapshot(nextDraft);
      setIsNewRecord(false);
      setSaveSuccess('Notification preferences reset to defaults.');
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : 'Could not reset notification preferences.',
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <DashboardShell title="Notification Settings">
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
              Notification Settings
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Manage alert categories, lead times, quiet hours, display preferences, and scheduled
              reminders.
            </p>
          </div>

          <Link
            to="/app/modules/notifications"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Notification Center</span>
          </Link>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Notification settings sections"
          className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preferences'}
            onClick={() => handleSelectTab('preferences')}
            className={`inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'preferences'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Preferences</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reminders'}
            onClick={() => handleSelectTab('reminders')}
            className={`inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === 'reminders'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            <span>Scheduled Reminders</span>
          </button>
        </div>

        {activeTab === 'preferences' ? (
          loading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                />
              ))}
            </div>
          ) : loadError ? (
            <AlertBanner variant="error" title="Unable to load notification preferences">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={() => void loadPreferences()}
                  className="inline-flex h-8 items-center rounded-lg border border-red-300 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                >
                  Retry
                </button>
              </div>
            </AlertBanner>
          ) : (
            <NotificationPreferencesForm
              draft={draft}
              savedSnapshot={savedSnapshot}
              isNewRecord={isNewRecord}
              saving={saving}
              resetting={resetting}
              saveError={saveError}
              saveSuccess={saveSuccess}
              onChange={(next) => {
                setDraft(next);
                if (saveSuccess) setSaveSuccess(null);
                if (saveError) setSaveError(null);
              }}
              onSave={() => void handleSave()}
              onRevert={handleRevert}
              onResetDefaults={() => void handleResetDefaults()}
            />
          )
        ) : (
          <ScheduledRemindersSection preferences={draft} />
        )}
      </div>
    </DashboardShell>
  );
}

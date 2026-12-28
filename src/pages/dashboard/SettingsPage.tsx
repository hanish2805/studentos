import { useState } from 'react';
import { ArrowRight, Loader2, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../../components/common/AlertBanner';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { ThemePreference } from '../../types/database';

export function SettingsPage() {
  useDocumentTitle('Settings');
  const {
    user,
    preferences,
    syncThemePreference,
    syncEmailNotifications,
    signOut,
  } = useAuth();
  const { preference } = useTheme();
  const navigate = useNavigate();

  const [themeStatus, setThemeStatus] = useState<string | null>(null);
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const emailNotificationsEnabled = preferences?.email_notifications ?? true;

  const themeOptions: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  const handleThemeSelect = async (next: ThemePreference) => {
    setThemeStatus(null);
    await syncThemePreference(next);
    setThemeStatus(`Theme saved as ${next}.`);
  };

  const handleToggleEmailNotifications = async () => {
    setNotifError(null);
    setNotifStatus(null);
    setNotifSaving(true);
    try {
      const next = !emailNotificationsEnabled;
      await syncEmailNotifications(next);
      setNotifStatus(next ? 'Email notifications enabled.' : 'Email notifications paused.');
    } catch (err: unknown) {
      setNotifError(
        err instanceof Error ? err.message : 'Unable to save notification preference.',
      );
    } finally {
      setNotifSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <DashboardShell title="Settings">
      <div className="max-w-3xl space-y-6">
        {/* Appearance */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-7">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              Appearance
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Choose how StudentOS looks on your devices. Synced with your Supabase user preferences.
            </p>
          </div>

          <div className="mt-5 space-y-3">
            <div
              role="radiogroup"
              aria-label="Interface theme"
              className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
            >
              {themeOptions.map((option) => {
                const Icon = option.icon;
                const active = preference === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void handleThemeSelect(option.value)}
                    className={`inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {option.label}
                  </button>
                );
              })}
            </div>

            {themeStatus && (
              <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
                {themeStatus}
              </p>
            )}
          </div>
        </section>

        {/* Notifications */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-7">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              Notifications
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Manage your email preference for future assignment and exam reminders.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            {notifError && <AlertBanner variant="error">{notifError}</AlertBanner>}

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Email notifications
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Stored in your private preferences table for upcoming modules.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={emailNotificationsEnabled}
                aria-label="Toggle email notifications"
                disabled={notifSaving || !preferences}
                onClick={() => void handleToggleEmailNotifications()}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60 ${
                  emailNotificationsEnabled
                    ? 'border-blue-700 bg-blue-700 dark:border-blue-600 dark:bg-blue-600'
                    : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    emailNotificationsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {notifSaving && (
              <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Saving preference...
              </p>
            )}
            {notifStatus && (
              <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
                {notifStatus}
              </p>
            )}

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <Link
                to="/app/modules/notification-settings"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                <span>Configure categories, lead times, quiet hours &amp; scheduled reminders</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* Account & Session */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-7">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              Account session
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Currently signed in as <span className="font-medium text-slate-900 dark:text-slate-100">{user?.email}</span>.
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Signing out ends your session on this browser.
            </p>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}

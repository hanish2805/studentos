import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Monitor, Moon, Sun } from 'lucide-react';
import { AlertBanner } from '../../components/common/AlertBanner';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import { DashboardShell } from '../../components/layout/DashboardShell';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  YEAR_OF_STUDY_OPTIONS,
  type ThemePreference,
  type YearOfStudy,
} from '../../types/database';

function formatJoinedDate(iso: string | undefined): string {
  if (!iso) return 'Not available';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function ProfilePage() {
  useDocumentTitle('Profile & settings');
  const { profile, user, profileLoading, profileError, saveProfile, syncThemePreference, refreshProfile } =
    useAuth();
  const { preference } = useTheme();

  const [fullName, setFullName] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [courseOrDepartment, setCourseOrDepartment] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState<YearOfStudy | ''>('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [themeMessage, setThemeMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setCollegeName(profile.college_name || '');
      setCourseOrDepartment(profile.course_or_department || '');
      setYearOfStudy(profile.year_of_study || '');
    } else if (user) {
      const metaName =
        typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
      setFullName(metaName);
    }
  }, [profile, user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters long.');
      return;
    }
    if (trimmedName.length > 120) {
      setError('Full name must be 120 characters or fewer.');
      return;
    }
    if (collegeName.trim().length > 160) {
      setError('College name must be 160 characters or fewer.');
      return;
    }
    if (courseOrDepartment.trim().length > 160) {
      setError('Course or department must be 160 characters or fewer.');
      return;
    }

    setSaving(true);
    try {
      await saveProfile({
        full_name: trimmedName,
        college_name: collegeName.trim(),
        course_or_department: courseOrDepartment.trim(),
        year_of_study: yearOfStudy,
      });
      setSuccess('Your profile has been updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save your profile right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleThemeSelect = async (next: ThemePreference) => {
    setThemeMessage(null);
    await syncThemePreference(next);
    setThemeMessage(`Theme updated to ${next}.`);
  };

  const themeOptions: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <DashboardShell title="Profile & settings">
      {profileLoading && !profile ? (
        <LoadingScreen fullScreen={false} message="Loading your profile..." />
      ) : (
        <div className="max-w-3xl space-y-8">
          {profileError && (
            <AlertBanner variant="warning" title="Database profile sync issue">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{profileError}</span>
                <button
                  type="button"
                  onClick={() => void refreshProfile()}
                  className="text-xs font-semibold underline hover:no-underline"
                >
                  Retry
                </button>
              </div>
            </AlertBanner>
          )}

          {/* Profile Details Form */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
                Student profile
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Only you can view and update these private details.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              {error && <AlertBanner variant="error">{error}</AlertBanner>}
              {success && <AlertBanner variant="success">{success}</AlertBanner>}

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="profile-full-name"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Full name
                  </label>
                  <input
                    id="profile-full-name"
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="profile-email"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Email address
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    readOnly
                    value={profile?.email || user?.email || ''}
                    className="block h-11 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="profile-college"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    College or university <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="profile-college"
                    type="text"
                    maxLength={160}
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="e.g. University of Toronto"
                    className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-course"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Course or department <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <input
                    id="profile-course"
                    type="text"
                    maxLength={160}
                    value={courseOrDepartment}
                    onChange={(e) => setCourseOrDepartment(e.target.value)}
                    placeholder="e.g. Computer Science"
                    className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-year"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Year of study <span className="font-normal text-slate-500">(optional)</span>
                  </label>
                  <select
                    id="profile-year"
                    value={yearOfStudy}
                    onChange={(e) => setYearOfStudy(e.target.value as YearOfStudy | '')}
                    className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Select year</option>
                    {YEAR_OF_STUDY_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800 sm:flex-row sm:items-center">
                <dl className="text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <dt>Profile created:</dt>
                    <dd className="tabular-nums text-slate-700 dark:text-slate-300">
                      {formatJoinedDate(profile?.created_at || user?.created_at)}
                    </dd>
                  </div>
                </dl>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{saving ? 'Saving...' : 'Save changes'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Theme Preferences */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
                Appearance
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Choose your preferred interface theme. Your selection is saved across visits.
              </p>
            </div>

            <div className="mt-6 space-y-4">
              <div
                role="radiogroup"
                aria-label="Theme preference"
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

              {themeMessage && (
                <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
                  {themeMessage}
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </DashboardShell>
  );
}

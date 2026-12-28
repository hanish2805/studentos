import { getSupabaseClient } from '../lib/supabase';
import type {
  ProfileRow,
  ProfileUpdate,
  ThemePreference,
  UserPreferencesRow,
  YearOfStudy,
} from '../types/database';

function getRequiredClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured yet.');
  }
  return client;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  const supabase = getRequiredClient();

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, college_name, course_or_department, year_of_study, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error('Unable to load your profile right now.');
  }

  return data;
}

/**
 * Reads the profile row created automatically by the `on_auth_user_created` database trigger.
 * Retries briefly to allow newly created signup transactions to become visible without ever
 * manually inserting duplicate rows into `public.profiles`.
 */
export async function fetchProfileWithRetry(
  userId: string,
  attempts = 3,
  intervalMs = 350,
): Promise<ProfileRow | null> {
  for (let i = 0; i < attempts; i += 1) {
    const profile = await fetchProfile(userId);
    if (profile) {
      return profile;
    }
    if (i < attempts - 1) {
      await delay(intervalMs);
    }
  }
  return null;
}

export async function updateProfile(
  userId: string,
  values: {
    full_name: string;
    college_name: string;
    course_or_department: string;
    year_of_study: YearOfStudy | '';
  },
): Promise<ProfileRow> {
  const supabase = getRequiredClient();

  const payload: ProfileUpdate = {
    full_name: values.full_name.trim(),
    college_name: values.college_name.trim() || null,
    course_or_department: values.course_or_department.trim() || null,
    year_of_study: values.year_of_study || null,
  };

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('id, full_name, email, college_name, course_or_department, year_of_study, created_at, updated_at')
    .single();

  if (error) {
    throw new Error('Could not save your profile changes. Please check your details and try again.');
  }

  return data;
}

export async function fetchUserPreferences(userId: string): Promise<UserPreferencesRow | null> {
  const supabase = getRequiredClient();

  const { data, error } = await supabase
    .from('user_preferences')
    .select('user_id, theme, email_notifications, created_at, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return null;
  }

  return data;
}

export async function fetchUserPreferencesWithRetry(
  userId: string,
  attempts = 3,
  intervalMs = 350,
): Promise<UserPreferencesRow | null> {
  for (let i = 0; i < attempts; i += 1) {
    const prefs = await fetchUserPreferences(userId);
    if (prefs) {
      return prefs;
    }
    if (i < attempts - 1) {
      await delay(intervalMs);
    }
  }
  return null;
}

export async function saveThemePreference(userId: string, theme: ThemePreference): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  await supabase
    .from('user_preferences')
    .update({ theme })
    .eq('user_id', userId);
}

export async function saveEmailNotificationsPreference(
  userId: string,
  enabled: boolean,
): Promise<UserPreferencesRow> {
  const supabase = getRequiredClient();

  const { data, error } = await supabase
    .from('user_preferences')
    .update({ email_notifications: enabled })
    .eq('user_id', userId)
    .select('user_id, theme, email_notifications, created_at, updated_at')
    .single();

  if (error) {
    throw new Error('Unable to update notification preferences right now.');
  }

  return data;
}

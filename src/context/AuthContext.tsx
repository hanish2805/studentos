import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { env } from '../config/env';
import { getSupabaseClient } from '../lib/supabase';
import {
  sendPasswordResetEmail,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  updateUserPassword,
  type SignUpResult,
} from '../services/authService';
import {
  fetchProfileWithRetry,
  fetchUserPreferencesWithRetry,
  saveEmailNotificationsPreference,
  saveThemePreference,
  updateProfile,
} from '../services/profileService';
import type { ProfileFormValues, SignInInput, SignUpInput } from '../types/auth';
import type { ProfileRow, ThemePreference, UserPreferencesRow } from '../types/database';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  preferences: UserPreferencesRow | null;
  loading: boolean;
  profileLoading: boolean;
  profileError: string | null;
  isConfigured: boolean;
  isPasswordRecovery: boolean;
  signUp: (input: SignUpInput) => Promise<SignUpResult>;
  signIn: (input: SignInInput) => Promise<void>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  completePasswordReset: (password: string) => Promise<void>;
  saveProfile: (values: ProfileFormValues) => Promise<ProfileRow>;
  syncThemePreference: (theme: ThemePreference) => Promise<void>;
  syncEmailNotifications: (enabled: boolean) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setTheme } = useTheme();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [preferences, setPreferences] = useState<UserPreferencesRow | null>(null);
  const [loading, setLoading] = useState<boolean>(env.isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  const loadUserRecords = useCallback(
    async (activeUser: User) => {
      setProfileLoading(true);
      setProfileError(null);
      try {
        const [loadedProfile, loadedPrefs] = await Promise.all([
          fetchProfileWithRetry(activeUser.id),
          fetchUserPreferencesWithRetry(activeUser.id),
        ]);

        if (!loadedProfile) {
          setProfile(null);
          setProfileError(
            'Your profile record was not found yet. Confirm the signup database trigger is installed and click Retry.',
          );
        } else {
          setProfile(loadedProfile);
        }

        setPreferences(loadedPrefs);

        if (loadedPrefs?.theme && (loadedPrefs.theme === 'light' || loadedPrefs.theme === 'dark')) {
          setTheme(loadedPrefs.theme);
        }
      } catch (err: unknown) {
        setProfileError(
          err instanceof Error
            ? err.message
            : 'Unable to load your profile information from Supabase.',
        );
      } finally {
        setProfileLoading(false);
      }
    },
    [setTheme],
  );

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        setLoading(false);
        if (data.session?.user) {
          void loadUserRecords(data.session.user);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setUser(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setPreferences(null);
        setProfileError(null);
        setIsPasswordRecovery(false);
      } else if (nextSession?.user && (event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
        void loadUserRecords(nextSession.user);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserRecords]);

  const signUp = useCallback(
    async (input: SignUpInput): Promise<SignUpResult> => {
      const result = await signUpWithEmail(input);
      if (result.user && result.session) {
        setSession(result.session);
        setUser(result.user);
        await loadUserRecords(result.user);
      }
      return result;
    },
    [loadUserRecords],
  );

  const signIn = useCallback(async (input: SignInInput): Promise<void> => {
    const { session: nextSession, user: nextUser } = await signInWithEmail(input);
    setSession(nextSession);
    setUser(nextUser);
    setIsPasswordRecovery(false);
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    await signOutUser();
    setSession(null);
    setUser(null);
    setProfile(null);
    setPreferences(null);
    setProfileError(null);
    setIsPasswordRecovery(false);
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<void> => {
    await sendPasswordResetEmail(email);
  }, []);

  const completePasswordReset = useCallback(async (password: string): Promise<void> => {
    await updateUserPassword(password);
    setIsPasswordRecovery(false);
  }, []);

  const saveProfile = useCallback(
    async (values: ProfileFormValues): Promise<ProfileRow> => {
      if (!user) {
        throw new Error('You must be signed in to update your profile.');
      }
      const updated = await updateProfile(user.id, values);
      setProfile(updated);
      setProfileError(null);
      return updated;
    },
    [user],
  );

  const syncThemePreference = useCallback(
    async (nextTheme: ThemePreference): Promise<void> => {
      setTheme(nextTheme);
      if (user && env.isSupabaseConfigured) {
        await saveThemePreference(user.id, nextTheme);
        setPreferences((prev) => (prev ? { ...prev, theme: nextTheme } : prev));
      }
    },
    [setTheme, user],
  );

  const syncEmailNotifications = useCallback(
    async (enabled: boolean): Promise<void> => {
      if (!user) {
        throw new Error('You must be signed in to update notification preferences.');
      }
      const updated = await saveEmailNotificationsPreference(user.id, enabled);
      setPreferences(updated);
    },
    [user],
  );

  const refreshProfile = useCallback(async (): Promise<void> => {
    if (!user) return;
    await loadUserRecords(user);
  }, [loadUserRecords, user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      preferences,
      loading,
      profileLoading,
      profileError,
      isConfigured: env.isSupabaseConfigured,
      isPasswordRecovery,
      signUp,
      signIn,
      signOut,
      requestPasswordReset,
      completePasswordReset,
      saveProfile,
      syncThemePreference,
      syncEmailNotifications,
      refreshProfile,
    }),
    [
      session,
      user,
      profile,
      preferences,
      loading,
      profileLoading,
      profileError,
      isPasswordRecovery,
      signUp,
      signIn,
      signOut,
      requestPasswordReset,
      completePasswordReset,
      saveProfile,
      syncThemePreference,
      syncEmailNotifications,
      refreshProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

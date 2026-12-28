import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase';
import type { SignInInput, SignUpInput } from '../types/auth';

const SUPABASE_NOT_CONFIGURED_MSG =
  'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment before signing in.';

function getRequiredClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(SUPABASE_NOT_CONFIGURED_MSG);
  }
  return client;
}

export function formatAuthError(error: unknown): string {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('invalid login credentials')) {
      return 'Incorrect email or password. Please check your credentials and try again.';
    }
    if (msg.includes('email not confirmed')) {
      return 'Please verify your email address using the link sent to your inbox before signing in.';
    }
    if (msg.includes('user already registered')) {
      return 'An account with this email already exists. Try signing in or resetting your password.';
    }
    if (msg.includes('rate limit') || msg.includes('too many requests')) {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    if (msg.includes('password should be at least')) {
      return 'Password must be at least 8 characters long.';
    }
    if (msg.includes('same password')) {
      return 'Choose a new password that is different from your current password.';
    }
    return error.message;
  }
  return 'Something went wrong while communicating with the authentication service.';
}

export interface SignUpResult {
  user: User | null;
  session: Session | null;
  needsEmailConfirmation: boolean;
}

export async function signUpWithEmail(input: SignUpInput): Promise<SignUpResult> {
  const supabase = getRequiredClient();
  const redirectTo = `${window.location.origin}/login`;

  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: input.fullName.trim(),
      },
    },
  });

  if (error) {
    throw new Error(formatAuthError(error));
  }

  return {
    user: data.user,
    session: data.session,
    needsEmailConfirmation: Boolean(data.user && !data.session),
  };
}

export async function signInWithEmail(input: SignInInput): Promise<{ user: User; session: Session }> {
  const supabase = getRequiredClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  });

  if (error) {
    throw new Error(formatAuthError(error));
  }

  if (!data.user || !data.session) {
    throw new Error('Authentication succeeded without an active session. Please try again.');
  }

  return { user: data.user, session: data.session };
}

export async function signOutUser(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(formatAuthError(error));
  }
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const supabase = getRequiredClient();
  const redirectTo = `${window.location.origin}/reset-password`;

  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
  });

  if (error) {
    throw new Error(formatAuthError(error));
  }
}

export async function updateUserPassword(newPassword: string): Promise<void> {
  const supabase = getRequiredClient();

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    throw new Error(formatAuthError(error));
  }
}

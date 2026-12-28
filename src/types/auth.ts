import type { Session, User } from '@supabase/supabase-js';
import type { ProfileRow, UserPreferencesRow, YearOfStudy } from './database';

export interface AuthState {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  preferences: UserPreferencesRow | null;
  loading: boolean;
  profileLoading: boolean;
  isConfigured: boolean;
}

export interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
}

export interface SignInInput {
  email: string;
  password: string;
}

export interface ProfileFormValues {
  full_name: string;
  college_name: string;
  course_or_department: string;
  year_of_study: YearOfStudy | '';
}

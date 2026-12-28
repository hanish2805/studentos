-- =============================================================================
-- StudentOS — Phase 1: Foundation Database Schema & Row Level Security (RLS)
-- Target: Supabase PostgreSQL
--
-- How to run:
--   1. Open your Supabase project dashboard -> SQL Editor.
--   2. Paste and run this migration once.
--   3. Verify both tables appear under Table Editor with RLS enabled.
-- =============================================================================

-- Ensure pgcrypto is available for gen_random_uuid() (enabled by default on Supabase).
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Shared updated_at trigger helper
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. User profiles table (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2 and char_length(full_name) <= 120),
  email text not null check (char_length(trim(email)) >= 3 and char_length(email) <= 254),
  college_name text check (college_name is null or char_length(college_name) <= 160),
  course_or_department text check (course_or_department is null or char_length(course_or_department) <= 160),
  year_of_study text check (
    year_of_study is null
    or year_of_study in (
      '1st Year',
      '2nd Year',
      '3rd Year',
      '4th Year',
      '5th Year',
      'Graduate / Masters',
      'PhD / Research',
      'Other'
    )
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Indexes for fast lookups and uniqueness
create unique index if not exists profiles_email_idx on public.profiles (lower(email));
create index if not exists profiles_created_at_idx on public.profiles (created_at desc);

-- Updated timestamp trigger
drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security (MANDATORY)
alter table public.profiles enable row level security;

-- Revoke broad defaults and grant least-privilege access to authenticated users
revoke all on table public.profiles from anon;
grant select, insert, update on table public.profiles to authenticated;

-- RLS policies: users can ONLY read, insert, and update their own profile
drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- -----------------------------------------------------------------------------
-- 3. User preferences table (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  email_notifications boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Index for preference queries
create index if not exists user_preferences_updated_at_idx on public.user_preferences (updated_at desc);

-- Updated timestamp trigger
drop trigger if exists set_user_preferences_updated_at on public.user_preferences;
create trigger set_user_preferences_updated_at
  before update on public.user_preferences
  for each row
  execute procedure public.handle_updated_at();

-- Enable Row Level Security (MANDATORY)
alter table public.user_preferences enable row level security;

-- Revoke broad defaults and grant least-privilege access to authenticated users
revoke all on table public.user_preferences from anon;
grant select, insert, update on table public.user_preferences to authenticated;

-- RLS policies: users can ONLY read, insert, and update their own preferences
drop policy if exists "Users can read their own preferences" on public.user_preferences;
create policy "Users can read their own preferences"
  on public.user_preferences
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own preferences" on public.user_preferences;
create policy "Users can insert their own preferences"
  on public.user_preferences
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own preferences" on public.user_preferences;
create policy "Users can update their own preferences"
  on public.user_preferences
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 4. Automatic profile & preference bootstrap on Auth signup
--    Uses SECURITY DEFINER with locked search_path so email confirmation flows
--    always have a consistent profile record created immediately upon signup.
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  derived_name text;
begin
  derived_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Student'
  );

  if char_length(derived_name) < 2 then
    derived_name := 'Student';
  end if;

  insert into public.profiles (id, full_name, email)
  values (new.id, left(derived_name, 120), coalesce(new.email, ''))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id, theme)
  values (new.id, 'system')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute procedure public.handle_new_user();

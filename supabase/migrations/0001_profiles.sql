-- ============================================================
-- SkillBridge · Step 1 of the database: user profiles
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query ->
-- paste this whole file -> click "Run". Run it ONCE only.
--
-- What it does, in plain words:
--   1. Creates a "profiles" table: one row per person, with their name
--      and whether they're a client or a freelancer.
--   2. Adds safety rules (Row Level Security):
--        - anyone can view profiles (they're public, like on Fiverr)
--        - people can only edit THEIR OWN name/photo
--        - nobody can change their role or someone else's profile
--   3. Adds an automatic helper: whenever someone signs up, their
--      profile row is created for them.
-- ============================================================

-- The two kinds of users.
create type public.user_role as enum ('client', 'freelancer');

-- 1. The table
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  role        public.user_role not null,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2. Safety rules
alter table public.profiles enable row level security;

create policy "Profiles are viewable by everyone"
  on public.profiles for select
  using (true);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Newer Supabase projects don't open new tables to the website
-- automatically, so allow reading (the rules above still apply).
grant select on public.profiles to anon, authenticated;

-- Only name and photo may be edited; role and id are locked.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- (No "insert" rule on purpose: rows are created only by the helper below.)

-- 3. Automatic profile creation on sign-up
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'client')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Keep updated_at current whenever a profile changes.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

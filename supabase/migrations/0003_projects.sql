-- ============================================================
-- SkillBridge · Step 3 of the database: projects posted by clients.
-- Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   projects        a job a client posts: title, description, budget,
--                   deadline, experience wanted, status
--   project_skills  the skills a project needs (used for AI matching)
--
-- Safety rules:
--   - everyone can VIEW projects (except cancelled ones, which only
--     their owner sees)
--   - only clients can post projects, and only as themselves
--   - only the client who posted a project can edit it or its skills
--   - nobody can move a project to a different owner
-- ============================================================

create type public.budget_type as enum ('fixed', 'hourly');
create type public.experience_level as enum ('entry', 'intermediate', 'expert');
create type public.project_status as enum ('open', 'in_progress', 'completed', 'cancelled');

create table public.projects (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references public.profiles (id) on delete cascade,
  title            text not null check (char_length(title) between 5 and 120),
  description      text not null check (char_length(description) between 30 and 5000),
  category_id      smallint references public.categories (id) on delete set null,
  budget_type      public.budget_type not null default 'fixed',
  budget_min       numeric(10, 2) not null check (budget_min >= 1),
  budget_max       numeric(10, 2) not null check (budget_max <= 1000000),
  experience_level public.experience_level not null default 'intermediate',
  deadline         date,
  status           public.project_status not null default 'open',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (budget_max >= budget_min)
);
create index projects_client_id_idx on public.projects (client_id);
create index projects_status_created_idx on public.projects (status, created_at desc);
create index projects_category_id_idx on public.projects (category_id);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute procedure public.set_updated_at();

create table public.project_skills (
  project_id uuid not null references public.projects (id) on delete cascade,
  skill_id   integer not null references public.skills (id) on delete cascade,
  primary key (project_id, skill_id)
);
create index project_skills_skill_id_idx on public.project_skills (skill_id);

-- ---------- Helpers ----------
create function public.is_client()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'client'
  );
$$;

create function public.owns_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects
    where id = p_project_id and client_id = (select auth.uid())
  );
$$;

-- ---------- Safety rules ----------
alter table public.projects enable row level security;
alter table public.project_skills enable row level security;

create policy "Projects are viewable by everyone, cancelled ones by their owner"
  on public.projects for select
  using (status <> 'cancelled' or client_id = (select auth.uid()));

create policy "Clients can post projects as themselves"
  on public.projects for insert to authenticated
  with check (client_id = (select auth.uid()) and (select public.is_client()));

create policy "Clients can update their own projects"
  on public.projects for update to authenticated
  using (client_id = (select auth.uid()))
  with check (client_id = (select auth.uid()));

create policy "Project skills are viewable by everyone"
  on public.project_skills for select
  using (true);

create policy "Project owners can add skills"
  on public.project_skills for insert to authenticated
  with check ((select public.owns_project(project_id)));

create policy "Project owners can remove skills"
  on public.project_skills for delete to authenticated
  using ((select public.owns_project(project_id)));

-- Reading is open; writing only where the rules above allow.
-- (client_id, id and created_at can never be changed after posting.)
grant select on public.projects, public.project_skills to anon, authenticated;
grant insert on public.projects to authenticated;
grant update (title, description, category_id, budget_type, budget_min, budget_max,
              experience_level, deadline, status)
  on public.projects to authenticated;
grant insert, delete on public.project_skills to authenticated;

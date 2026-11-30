-- ============================================================
-- SkillBridge · Step 5 of the database: saved AI match explanations.
-- Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   When a client asks "why is this freelancer a good match?", Claude
--   writes a short explanation. We save it here so we don't pay to ask
--   Claude again every time the page is opened. We also save the match
--   score it was written for: if the score changes later (for example
--   the freelancer updates their profile), the explanation is redone.
--
-- Safety rules:
--   - only the client who owns the project can see, save or remove
--     explanations for that project
-- ============================================================

create table public.match_explanations (
  project_id    uuid not null references public.projects (id) on delete cascade,
  freelancer_id uuid not null references public.freelancer_details (id) on delete cascade,
  score         smallint not null check (score between 0 and 100),
  explanation   text not null check (char_length(explanation) between 1 and 600),
  created_at    timestamptz not null default now(),
  primary key (project_id, freelancer_id)
);

alter table public.match_explanations enable row level security;

create policy "Project owners can view their match explanations"
  on public.match_explanations for select to authenticated
  using ((select public.owns_project(project_id)));

create policy "Project owners can save match explanations"
  on public.match_explanations for insert to authenticated
  with check ((select public.owns_project(project_id)));

create policy "Project owners can replace match explanations"
  on public.match_explanations for update to authenticated
  using ((select public.owns_project(project_id)))
  with check ((select public.owns_project(project_id)));

grant select, insert, update on public.match_explanations to authenticated;

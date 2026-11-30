-- ============================================================
-- SkillBridge · Step 4 of the database: proposals (freelancers
-- applying to projects). Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   proposals   a freelancer's application to a project: a cover
--               letter, their price, how many days they need, and a
--               status (pending / accepted / rejected / withdrawn)
--
-- Safety rules:
--   - a proposal is private: only the freelancer who sent it and the
--     client who owns the project can see it
--   - only freelancers WITH a profile can apply, only to OPEN projects,
--     and only once per project
--   - a freelancer can withdraw their own pending proposal
--   - the project's client can reject a pending proposal, or accept one
--     (accepting hires that freelancer: the project becomes
--     "in progress" and the other pending proposals are declined)
-- ============================================================

create type public.proposal_status as enum ('pending', 'accepted', 'rejected', 'withdrawn');

create table public.proposals (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  freelancer_id uuid not null references public.freelancer_details (id) on delete cascade,
  cover_letter  text not null check (char_length(cover_letter) between 50 and 3000),
  bid_amount    numeric(10, 2) not null check (bid_amount >= 1 and bid_amount <= 1000000),
  delivery_days smallint check (delivery_days is null or delivery_days between 1 and 365),
  status        public.proposal_status not null default 'pending',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (project_id, freelancer_id) -- one proposal per freelancer per project
);
create index proposals_freelancer_id_idx on public.proposals (freelancer_id);

create trigger proposals_set_updated_at
  before update on public.proposals
  for each row execute procedure public.set_updated_at();

-- ---------- Helper: is this project open for proposals? ----------
create function public.project_is_open(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects where id = p_project_id and status = 'open'
  );
$$;

-- ---------- Safety rules ----------
alter table public.proposals enable row level security;

create policy "Freelancers and project owners can view proposals"
  on public.proposals for select to authenticated
  using (freelancer_id = (select auth.uid()) or (select public.owns_project(project_id)));

create policy "Freelancers can apply to open projects"
  on public.proposals for insert to authenticated
  with check (
    freelancer_id = (select auth.uid())
    and (select public.is_freelancer())
    and (select public.project_is_open(project_id))
  );

create policy "Freelancers can withdraw their pending proposals"
  on public.proposals for update to authenticated
  using (freelancer_id = (select auth.uid()) and status = 'pending')
  with check (freelancer_id = (select auth.uid()) and status = 'withdrawn');

create policy "Clients can reject pending proposals on their projects"
  on public.proposals for update to authenticated
  using ((select public.owns_project(project_id)) and status = 'pending')
  with check ((select public.owns_project(project_id)) and status = 'rejected');

-- New proposals always start as "pending"; only the status can change later.
grant select on public.proposals to authenticated;
grant insert (project_id, freelancer_id, cover_letter, bid_amount, delivery_days)
  on public.proposals to authenticated;
grant update (status) on public.proposals to authenticated;

-- ---------- Accepting a proposal (all steps happen together) ----------
create function public.accept_proposal(p_proposal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
begin
  -- Find the proposal, and lock its project so two accepts can't clash.
  select pr.project_id into v_project_id
  from public.proposals pr
  join public.projects p on p.id = pr.project_id
  where pr.id = p_proposal_id
    and pr.status = 'pending'
    and p.status = 'open'
    and p.client_id = (select auth.uid())
  for update of p;

  if v_project_id is null then
    raise exception 'This proposal can no longer be accepted.';
  end if;

  update public.proposals set status = 'accepted' where id = p_proposal_id;

  update public.proposals set status = 'rejected'
  where project_id = v_project_id and id <> p_proposal_id and status = 'pending';

  update public.projects set status = 'in_progress' where id = v_project_id;
end;
$$;

revoke execute on function public.accept_proposal(uuid) from public, anon;
grant execute on function public.accept_proposal(uuid) to authenticated;

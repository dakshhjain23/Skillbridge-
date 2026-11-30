-- ============================================================
-- SkillBridge · Step 6 of the database: contracts, messages, reviews.
-- Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   contracts          created automatically when a client accepts a
--                      proposal. Tracks the work:
--                      active -> delivered -> completed
--                      (the client can send it back from "delivered"
--                      to "active" to ask for changes)
--   contract_messages  chat between the client and the freelancer on
--                      a contract
--   reviews            after a contract is completed, each side can
--                      rate the other (1–5 stars) once
--
-- Safety rules:
--   - contracts and messages are private to the two people involved
--   - status changes go through special functions that check who is
--     asking and that the step is allowed (e.g. only the freelancer can
--     mark work delivered, only the client can approve it)
--   - reviews are public, but only allowed once per person per
--     completed contract, and only about the other person on it
-- ============================================================

-- ---------- Contracts ----------
create type public.contract_status as enum ('active', 'delivered', 'completed', 'cancelled');

create table public.contracts (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null unique references public.projects (id) on delete cascade,
  proposal_id   uuid not null unique references public.proposals (id) on delete cascade,
  client_id     uuid not null references public.profiles (id) on delete cascade,
  freelancer_id uuid not null references public.freelancer_details (id) on delete cascade,
  amount        numeric(10, 2) not null,
  budget_type   public.budget_type not null,
  status        public.contract_status not null default 'active',
  delivered_at  timestamptz,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index contracts_client_id_idx on public.contracts (client_id);
create index contracts_freelancer_id_idx on public.contracts (freelancer_id);

create trigger contracts_set_updated_at
  before update on public.contracts
  for each row execute procedure public.set_updated_at();

create function public.is_contract_party(p_contract_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contracts
    where id = p_contract_id
      and (client_id = (select auth.uid()) or freelancer_id = (select auth.uid()))
  );
$$;

alter table public.contracts enable row level security;

create policy "The client and freelancer can view their contract"
  on public.contracts for select to authenticated
  using (client_id = (select auth.uid()) or freelancer_id = (select auth.uid()));

-- No direct insert/update: contracts are created by accept_proposal and
-- changed only by the contract_* functions below.
grant select on public.contracts to authenticated;

-- ---------- Accepting a proposal now also creates the contract ----------
create or replace function public.accept_proposal(p_proposal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
begin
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

  insert into public.contracts (project_id, proposal_id, client_id, freelancer_id, amount, budget_type)
  select p.id, pr.id, p.client_id, pr.freelancer_id, pr.bid_amount, p.budget_type
  from public.proposals pr
  join public.projects p on p.id = pr.project_id
  where pr.id = p_proposal_id;
end;
$$;

-- Proposals accepted before this step get their contract now.
insert into public.contracts (project_id, proposal_id, client_id, freelancer_id, amount, budget_type)
select p.id, pr.id, p.client_id, pr.freelancer_id, pr.bid_amount, p.budget_type
from public.proposals pr
join public.projects p on p.id = pr.project_id
where pr.status = 'accepted'
on conflict do nothing;

-- ---------- Moving a contract forward ----------
-- Freelancer: "I've delivered the work" (active -> delivered)
create function public.contract_mark_delivered(p_contract_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.contracts
  set status = 'delivered', delivered_at = now()
  where id = p_contract_id and freelancer_id = (select auth.uid()) and status = 'active';
  if not found then
    raise exception 'Only the freelancer can mark an active contract as delivered.';
  end if;
end;
$$;

-- Client: "Please make some changes" (delivered -> active)
create function public.contract_request_changes(p_contract_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.contracts
  set status = 'active', delivered_at = null
  where id = p_contract_id and client_id = (select auth.uid()) and status = 'delivered';
  if not found then
    raise exception 'Only the client can ask for changes on delivered work.';
  end if;
end;
$$;

-- Client: "Approve the work" (delivered -> completed; project completed too)
create function public.contract_complete(p_contract_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
begin
  update public.contracts
  set status = 'completed', completed_at = now()
  where id = p_contract_id and client_id = (select auth.uid()) and status = 'delivered'
  returning project_id into v_project_id;
  if v_project_id is null then
    raise exception 'Only the client can approve delivered work.';
  end if;
  update public.projects set status = 'completed' where id = v_project_id;
end;
$$;

revoke execute on function public.contract_mark_delivered(uuid) from public, anon;
revoke execute on function public.contract_request_changes(uuid) from public, anon;
revoke execute on function public.contract_complete(uuid) from public, anon;
grant execute on function public.contract_mark_delivered(uuid) to authenticated;
grant execute on function public.contract_request_changes(uuid) to authenticated;
grant execute on function public.contract_complete(uuid) to authenticated;

-- ---------- Messages ----------
create table public.contract_messages (
  id          uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index contract_messages_contract_created_idx on public.contract_messages (contract_id, created_at);

alter table public.contract_messages enable row level security;

create policy "The two people on a contract can read its messages"
  on public.contract_messages for select to authenticated
  using ((select public.is_contract_party(contract_id)));

create policy "The two people on a contract can send messages as themselves"
  on public.contract_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and (select public.is_contract_party(contract_id)));

grant select on public.contract_messages to authenticated;
grant insert (contract_id, sender_id, body) on public.contract_messages to authenticated;

-- ---------- Reviews ----------
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  reviewee_id uuid not null references public.profiles (id) on delete cascade,
  rating      smallint not null check (rating between 1 and 5),
  comment     text not null default '' check (char_length(comment) <= 1000),
  created_at  timestamptz not null default now(),
  unique (contract_id, reviewer_id) -- one review per person per contract
);
create index reviews_reviewee_id_idx on public.reviews (reviewee_id);

-- Is the logged-in person allowed to review p_reviewee_id on this contract?
-- (The contract must be completed and the two must be its client/freelancer.)
create function public.can_review(p_contract_id uuid, p_reviewee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contracts c
    where c.id = p_contract_id
      and c.status = 'completed'
      and (
        (c.client_id = (select auth.uid()) and c.freelancer_id = p_reviewee_id)
        or (c.freelancer_id = (select auth.uid()) and c.client_id = p_reviewee_id)
      )
  );
$$;

alter table public.reviews enable row level security;

create policy "Reviews are viewable by everyone"
  on public.reviews for select using (true);

create policy "People can review the other side of a completed contract"
  on public.reviews for insert to authenticated
  with check (reviewer_id = (select auth.uid()) and (select public.can_review(contract_id, reviewee_id)));

grant select on public.reviews to anon, authenticated;
grant insert (contract_id, reviewer_id, reviewee_id, rating, comment) on public.reviews to authenticated;

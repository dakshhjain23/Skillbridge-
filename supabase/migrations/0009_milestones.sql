-- ============================================================
-- SkillBridge · Step 9 of the database: milestones.
-- Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   A fixed-price contract can be split into parts ("milestones"),
--   e.g. "Design" $500, "Build" $1,000, "Launch" $300.
--     1. The client writes the plan (up to 10 parts). The parts must
--        add up to the agreed price.
--     2. The freelancer accepts the plan. From then on it's locked.
--     3. The freelancer delivers one part at a time, in order. The
--        client approves it or asks for changes.
--     4. When the last part is approved, the whole contract completes
--        (exactly like approving a contract without milestones), so
--        reviews, track records and KPIs keep working.
--   Contracts without milestones work exactly as before.
--   No money moves yet: amounts are the agreed value of each part.
--
-- Safety rules:
--   - milestones are private to the client and freelancer
--   - every change goes through a function below that checks who is
--     asking and whether the step is allowed; nobody can edit the table
--     directly
-- ============================================================

create type public.milestone_status as enum ('pending', 'delivered', 'approved');

-- When the freelancer accepted the plan (null = no plan, or not agreed yet).
alter table public.contracts add column if not exists milestones_agreed_at timestamptz;

create table public.contract_milestones (
  id              uuid primary key default gen_random_uuid(),
  contract_id     uuid not null references public.contracts (id) on delete cascade,
  position        smallint not null,
  title           text not null check (char_length(title) between 3 and 120),
  amount          numeric(10, 2) not null check (amount >= 1 and amount <= 1000000),
  due_date        date,
  status          public.milestone_status not null default 'pending',
  change_requests smallint not null default 0,
  delivered_at    timestamptz,
  approved_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (contract_id, position)
);

create trigger contract_milestones_set_updated_at
  before update on public.contract_milestones
  for each row execute procedure public.set_updated_at();

alter table public.contract_milestones enable row level security;

create policy "The two people on a contract can view its milestones"
  on public.contract_milestones for select to authenticated
  using ((select public.is_contract_party(contract_id)));

-- Reading only: all changes go through the functions below.
grant select on public.contract_milestones to authenticated;

-- ---------- 1. Client writes the plan ----------
create function public.milestone_add(p_contract_id uuid, p_title text, p_amount numeric, p_due_date date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count int;
  v_title text := btrim(coalesce(p_title, ''));
begin
  -- Lock the contract so the plan can't change while it's being accepted.
  perform 1 from public.contracts
  where id = p_contract_id and client_id = (select auth.uid())
    and status = 'active' and budget_type = 'fixed' and milestones_agreed_at is null
  for update;
  if not found then
    raise exception 'Milestones can only be added by the client, on an active fixed-price contract, before the plan is accepted.';
  end if;

  select count(*) into v_count from public.contract_milestones where contract_id = p_contract_id;
  if v_count >= 10 then
    raise exception 'A contract can have at most 10 milestones.';
  end if;
  if char_length(v_title) < 3 or char_length(v_title) > 120 then
    raise exception 'Give the milestone a name of 3 to 120 characters.';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000 then
    raise exception 'The amount must be at least $1.';
  end if;
  if p_due_date is not null and p_due_date < current_date then
    raise exception 'The due date must be today or later.';
  end if;

  insert into public.contract_milestones (contract_id, position, title, amount, due_date)
  select p_contract_id, coalesce(max(position), 0) + 1, v_title, round(p_amount, 2), p_due_date
  from public.contract_milestones where contract_id = p_contract_id
  returning id into v_id;
  return v_id;
end;
$$;

create function public.milestone_remove(p_milestone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
begin
  select c.id into v_contract_id
  from public.contract_milestones m
  join public.contracts c on c.id = m.contract_id
  where m.id = p_milestone_id and c.client_id = (select auth.uid()) and c.milestones_agreed_at is null
  for update of c;
  if v_contract_id is null then
    raise exception 'Milestones can only be removed by the client, before the plan is accepted.';
  end if;
  delete from public.contract_milestones where id = p_milestone_id;
end;
$$;

-- ---------- 2. Freelancer accepts the plan ----------
create function public.milestone_accept_plan(p_contract_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount numeric;
  v_total numeric;
  v_count int;
begin
  select amount into v_amount from public.contracts
  where id = p_contract_id and freelancer_id = (select auth.uid())
    and status = 'active' and milestones_agreed_at is null
  for update;
  if v_amount is null then
    raise exception 'Only the freelancer can accept a milestone plan that is still waiting.';
  end if;

  select count(*), coalesce(sum(amount), 0) into v_count, v_total
  from public.contract_milestones where contract_id = p_contract_id;
  if v_count < 2 then
    raise exception 'A milestone plan needs at least 2 milestones.';
  end if;
  if v_total <> v_amount then
    raise exception 'The milestones add up to %, but the agreed price is %.', v_total, v_amount;
  end if;

  update public.contracts set milestones_agreed_at = now() where id = p_contract_id;
end;
$$;

-- ---------- 3. Delivering and approving, one milestone at a time ----------
-- Freelancer: "this part is done". Only the next unfinished part.
create function public.milestone_deliver(p_milestone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_position smallint;
begin
  select c.id, m.position into v_contract_id, v_position
  from public.contract_milestones m
  join public.contracts c on c.id = m.contract_id
  where m.id = p_milestone_id and m.status = 'pending'
    and c.freelancer_id = (select auth.uid())
    and c.status = 'active' and c.milestones_agreed_at is not null
  for update of c;
  if v_contract_id is null then
    raise exception 'Only the freelancer can deliver a milestone that is in progress.';
  end if;
  if exists (
    select 1 from public.contract_milestones
    where contract_id = v_contract_id and position < v_position and status <> 'approved'
  ) then
    raise exception 'Please finish the earlier milestones first.';
  end if;

  update public.contract_milestones set status = 'delivered', delivered_at = now() where id = p_milestone_id;
end;
$$;

-- Client: "please change something" (delivered -> back in progress).
create function public.milestone_request_changes(p_milestone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
begin
  select c.id into v_contract_id
  from public.contract_milestones m
  join public.contracts c on c.id = m.contract_id
  where m.id = p_milestone_id and m.status = 'delivered' and c.client_id = (select auth.uid())
  for update of c;
  if v_contract_id is null then
    raise exception 'Only the client can ask for changes on a delivered milestone.';
  end if;

  update public.contract_milestones
  set status = 'pending', delivered_at = null, change_requests = change_requests + 1
  where id = p_milestone_id;
  -- Counted on the contract too, for the "contracts needing changes" KPI.
  update public.contracts set change_requests = change_requests + 1 where id = v_contract_id;
end;
$$;

-- Client: "approved". The last approval completes the whole contract.
create function public.milestone_approve(p_milestone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_project_id uuid;
  v_delivered_at timestamptz;
begin
  select c.id, c.project_id, m.delivered_at into v_contract_id, v_project_id, v_delivered_at
  from public.contract_milestones m
  join public.contracts c on c.id = m.contract_id
  where m.id = p_milestone_id and m.status = 'delivered'
    and c.client_id = (select auth.uid()) and c.status = 'active'
  for update of c;
  if v_contract_id is null then
    raise exception 'Only the client can approve a delivered milestone.';
  end if;

  update public.contract_milestones set status = 'approved', approved_at = now() where id = p_milestone_id;

  if not exists (
    select 1 from public.contract_milestones where contract_id = v_contract_id and status <> 'approved'
  ) then
    update public.contracts
    set status = 'completed', delivered_at = v_delivered_at, completed_at = now()
    where id = v_contract_id;
    update public.projects set status = 'completed' where id = v_project_id;
  end if;
end;
$$;

-- ---------- Contracts with an agreed plan are delivered part by part ----------
create or replace function public.contract_mark_delivered(p_contract_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.contracts
  set status = 'delivered', delivered_at = now()
  where id = p_contract_id and freelancer_id = (select auth.uid()) and status = 'active'
    and milestones_agreed_at is null;
  if not found then
    raise exception 'Only the freelancer can mark an active contract as delivered (contracts with milestones are delivered one milestone at a time).';
  end if;
end;
$$;

revoke execute on function public.milestone_add(uuid, text, numeric, date) from public, anon;
revoke execute on function public.milestone_remove(uuid) from public, anon;
revoke execute on function public.milestone_accept_plan(uuid) from public, anon;
revoke execute on function public.milestone_deliver(uuid) from public, anon;
revoke execute on function public.milestone_request_changes(uuid) from public, anon;
revoke execute on function public.milestone_approve(uuid) from public, anon;
grant execute on function public.milestone_add(uuid, text, numeric, date) to authenticated;
grant execute on function public.milestone_remove(uuid) to authenticated;
grant execute on function public.milestone_accept_plan(uuid) to authenticated;
grant execute on function public.milestone_deliver(uuid) to authenticated;
grant execute on function public.milestone_request_changes(uuid) to authenticated;
grant execute on function public.milestone_approve(uuid) to authenticated;

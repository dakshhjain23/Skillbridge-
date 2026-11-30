-- ============================================================
-- SkillBridge · Step 10 of the database: "done when" lists.
-- Run ONCE in Supabase -> SQL Editor (after step 9, milestones).
--
-- In plain words:
--   Most disputes start with vague scope ("make it look good").
--   So every milestone gets clear finish lines, e.g.
--     "Done when the homepage loads in under 2 seconds on mobile".
--   - The client writes 1–8 "done when" points per milestone while
--     writing the milestone plan.
--   - A plan can only be accepted once every milestone has at least one.
--     Accepting the plan locks the points too.
--   - Asking for changes now needs a reason: which points aren't met
--     and/or a short note. These are kept as a record, which is what
--     matters if the two sides ever disagree.
--
-- Safety rules:
--   - points and change requests are private to the client and
--     freelancer
--   - every change goes through a function below
-- ============================================================

-- ---------- Helper: is the logged-in person on this milestone's contract? ----------
create function public.is_milestone_party(p_milestone_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contract_milestones m
    join public.contracts c on c.id = m.contract_id
    where m.id = p_milestone_id
      and (c.client_id = (select auth.uid()) or c.freelancer_id = (select auth.uid()))
  );
$$;

-- ---------- "Done when" points ----------
create table public.milestone_criteria (
  id           uuid primary key default gen_random_uuid(),
  milestone_id uuid not null references public.contract_milestones (id) on delete cascade,
  position     smallint not null,
  text         text not null check (char_length(text) between 5 and 300),
  created_at   timestamptz not null default now(),
  unique (milestone_id, position)
);

alter table public.milestone_criteria enable row level security;
create policy "The two people on a contract can view its done-when points"
  on public.milestone_criteria for select to authenticated
  using ((select public.is_milestone_party(milestone_id)));
grant select on public.milestone_criteria to authenticated;

-- ---------- Change requests, with their reasons ----------
create table public.milestone_change_requests (
  id            uuid primary key default gen_random_uuid(),
  milestone_id  uuid not null references public.contract_milestones (id) on delete cascade,
  unmet_criteria uuid[] not null default '{}',  -- which "done when" points weren't met
  note          text not null default '' check (char_length(note) <= 1000),
  created_at    timestamptz not null default now()
);
create index milestone_change_requests_milestone_idx on public.milestone_change_requests (milestone_id);

alter table public.milestone_change_requests enable row level security;
create policy "The two people on a contract can view its change requests"
  on public.milestone_change_requests for select to authenticated
  using ((select public.is_milestone_party(milestone_id)));
grant select on public.milestone_change_requests to authenticated;

-- ---------- Client: add or remove a point (before the plan is accepted) ----------
create function public.criterion_add(p_milestone_id uuid, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_count int;
  v_text text := btrim(coalesce(p_text, ''));
  v_id uuid;
begin
  select c.id into v_contract_id
  from public.contract_milestones m
  join public.contracts c on c.id = m.contract_id
  where m.id = p_milestone_id and c.client_id = (select auth.uid())
    and c.status = 'active' and c.milestones_agreed_at is null
  for update of c;
  if v_contract_id is null then
    raise exception 'Done-when points can only be added by the client, before the plan is accepted.';
  end if;

  select count(*) into v_count from public.milestone_criteria where milestone_id = p_milestone_id;
  if v_count >= 8 then
    raise exception 'A milestone can have at most 8 done-when points.';
  end if;
  if char_length(v_text) < 5 or char_length(v_text) > 300 then
    raise exception 'Write each done-when point in 5 to 300 characters.';
  end if;

  insert into public.milestone_criteria (milestone_id, position, text)
  select p_milestone_id, coalesce(max(position), 0) + 1, v_text
  from public.milestone_criteria where milestone_id = p_milestone_id
  returning id into v_id;
  return v_id;
end;
$$;

create function public.criterion_remove(p_criterion_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
begin
  select c.id into v_contract_id
  from public.milestone_criteria k
  join public.contract_milestones m on m.id = k.milestone_id
  join public.contracts c on c.id = m.contract_id
  where k.id = p_criterion_id and c.client_id = (select auth.uid()) and c.milestones_agreed_at is null
  for update of c;
  if v_contract_id is null then
    raise exception 'Done-when points can only be removed by the client, before the plan is accepted.';
  end if;
  delete from public.milestone_criteria where id = p_criterion_id;
end;
$$;

-- ---------- Accepting a plan now needs a done-when list on every milestone ----------
create or replace function public.milestone_accept_plan(p_contract_id uuid)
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
  if exists (
    select 1 from public.contract_milestones m
    where m.contract_id = p_contract_id
      and not exists (select 1 from public.milestone_criteria k where k.milestone_id = m.id)
  ) then
    raise exception 'Every milestone needs at least one done-when point.';
  end if;

  update public.contracts set milestones_agreed_at = now() where id = p_contract_id;
end;
$$;

-- ---------- Asking for changes now needs a reason ----------
drop function public.milestone_request_changes(uuid);

create function public.milestone_request_changes(
  p_milestone_id uuid,
  p_unmet uuid[] default '{}',
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_unmet uuid[] := coalesce(p_unmet, '{}');
  v_note text := btrim(coalesce(p_note, ''));
begin
  select c.id into v_contract_id
  from public.contract_milestones m
  join public.contracts c on c.id = m.contract_id
  where m.id = p_milestone_id and m.status = 'delivered' and c.client_id = (select auth.uid())
  for update of c;
  if v_contract_id is null then
    raise exception 'Only the client can ask for changes on a delivered milestone.';
  end if;

  if cardinality(v_unmet) > 0 and exists (
    select 1 from unnest(v_unmet) as u(id)
    where not exists (select 1 from public.milestone_criteria k where k.id = u.id and k.milestone_id = p_milestone_id)
  ) then
    raise exception 'Those done-when points don''t belong to this milestone.';
  end if;
  if cardinality(v_unmet) = 0 and char_length(v_note) < 5 then
    raise exception 'Tick the done-when points that aren''t met, or explain what needs changing.';
  end if;
  if char_length(v_note) > 1000 then
    raise exception 'Keep the note under 1,000 characters.';
  end if;

  insert into public.milestone_change_requests (milestone_id, unmet_criteria, note)
  values (p_milestone_id, v_unmet, v_note);

  update public.contract_milestones
  set status = 'pending', delivered_at = null, change_requests = change_requests + 1
  where id = p_milestone_id;
  -- Counted on the contract too, for the "contracts needing changes" KPI.
  update public.contracts set change_requests = change_requests + 1 where id = v_contract_id;
end;
$$;

revoke execute on function public.criterion_add(uuid, text) from public, anon;
revoke execute on function public.criterion_remove(uuid) from public, anon;
revoke execute on function public.milestone_request_changes(uuid, uuid[], text) from public, anon;
grant execute on function public.criterion_add(uuid, text) to authenticated;
grant execute on function public.criterion_remove(uuid) to authenticated;
grant execute on function public.milestone_request_changes(uuid, uuid[], text) to authenticated;

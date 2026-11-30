-- ============================================================
-- SkillBridge · Step 8 of the database: anti-ghosting.
-- Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   - A proposal nobody answers for 14 days is closed ("expired"), so
--     the freelancer stops waiting and knows where they stand.
--   - If a client hasn't answered ANY proposal on a project and the
--     oldest one has waited 14 days, the project closes automatically
--     (so no more freelancers waste time applying to it).
--   - When a client closes a project themselves, proposals still
--     waiting are closed too, instead of "waiting" forever.
--   - Freelancers who applied can still see a closed project (to know
--     what happened to their proposal).
--   - Each client's reply rate is public: "replies to 9 of 10
--     proposals within 7 days". Counts only, nothing private.
--
-- Safety rules:
--   - nobody can set "closed_reason" themselves; only the database does
--   - the closing job only ever does what the 14-day rule says, so it is
--     safe for any visitor's page load to trigger it
-- ============================================================

-- ---------- New proposal status: closed without a reply ----------
alter type public.proposal_status add value if not exists 'expired';

-- Why a project was closed (null = still open, or closed by the client).
alter table public.projects
  add column if not exists closed_reason text
  check (closed_reason is null or closed_reason = 'no_response');

-- ---------- Freelancers can see closed projects they applied to ----------
create function public.has_applied(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.proposals
    where project_id = p_project_id and freelancer_id = (select auth.uid())
  );
$$;
grant execute on function public.has_applied(uuid) to anon, authenticated;

drop policy "Projects are viewable by everyone, cancelled ones by their owner" on public.projects;
create policy "Projects are viewable by everyone, closed ones by their owner and applicants"
  on public.projects for select
  using (
    status <> 'cancelled'
    or client_id = (select auth.uid())
    or public.has_applied(id)
  );

-- ---------- When a project is closed or reopened ----------
-- Closing: proposals still waiting are closed too.
-- Reopening: forget why it was closed.
create function public.project_status_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status = 'open' then
    update public.proposals set status = 'expired'
    where project_id = new.id and status = 'pending';
  end if;
  if new.status = 'open' then
    new.closed_reason := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.project_status_changed() from public, anon, authenticated;

create trigger projects_status_changed
  before update of status on public.projects
  for each row execute procedure public.project_status_changed();

-- ---------- The 14-day rule ----------
-- Called when pages load (cheap: it only touches rows that are due).
create function public.close_unanswered_proposals()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- 1. Projects where the client hasn't answered anyone and the oldest
  --    waiting proposal is 14 days old: close the project. (The trigger
  --    above then closes all of its waiting proposals.)
  update public.projects p
  set closed_reason = 'no_response', status = 'cancelled'
  where p.status = 'open'
    and exists (
      select 1 from public.proposals pr
      where pr.project_id = p.id and pr.status = 'pending'
        and pr.created_at <= now() - interval '14 days'
    )
    and not exists (
      select 1 from public.proposals pr
      where pr.project_id = p.id and pr.status in ('accepted', 'rejected')
    );

  -- 2. Any other proposal that has waited 14 days is closed on its own
  --    (the project stays open, because the client is answering others).
  update public.proposals set status = 'expired'
  where status = 'pending' and created_at <= now() - interval '14 days';
end;
$$;
revoke execute on function public.close_unanswered_proposals() from public;
grant execute on function public.close_unanswered_proposals() to anon, authenticated;

-- ---------- Public reply rates (counts only) ----------
-- Same rule as the "client response rate" KPI: proposals at least 7 days
-- old (or already answered), and how many were accepted or declined
-- within 7 days. Withdrawn proposals don't count.
create function public.client_reply_rates(p_client_ids uuid[])
returns table (client_id uuid, proposals_counted int, answered_in_7d int)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    count(pr.id)::int,
    count(pr.id) filter (
      where pr.status in ('accepted', 'rejected')
        and pr.updated_at <= pr.created_at + interval '7 days'
    )::int
  from unnest(p_client_ids[1:100]) as c(id)
  left join public.projects p on p.client_id = c.id
  left join public.proposals pr
    on pr.project_id = p.id
    and pr.status <> 'withdrawn'
    and (pr.created_at <= now() - interval '7 days' or pr.status in ('accepted', 'rejected'))
  group by c.id;
$$;
revoke execute on function public.client_reply_rates(uuid[]) from public;
grant execute on function public.client_reply_rates(uuid[]) to anon, authenticated;

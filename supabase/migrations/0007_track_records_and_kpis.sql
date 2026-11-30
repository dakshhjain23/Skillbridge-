-- ============================================================
-- SkillBridge · Step 7 of the database: track records + KPI data.
-- Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   1. Contracts now count how many times the client asked for changes.
--   2. "admins": a private list of people allowed to see marketplace
--      KPIs. Nobody can read or edit it through the website or API; you
--      add yourself with one line of SQL (see the end of this file).
--   3. freelancer_track_records(): a freelancer's PUBLIC track record,
--      counts only (projects completed, on time, repeat clients,
--      reviews, skills proven on real projects). Used by the match
--      score and shown on profiles. No private details are exposed.
--   4. admin_marketplace_kpis() and admin_matching_data(): numbers for
--      the Insights dashboard. They refuse to run for non-admins.
-- ============================================================

-- ---------- 1. Count "ask for changes" on each contract ----------
alter table public.contracts add column change_requests smallint not null default 0;

create or replace function public.contract_request_changes(p_contract_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.contracts
  set status = 'active', delivered_at = null, change_requests = change_requests + 1
  where id = p_contract_id and client_id = (select auth.uid()) and status = 'delivered';
  if not found then
    raise exception 'Only the client can ask for changes on delivered work.';
  end if;
end;
$$;

-- ---------- 2. Admins ----------
create table public.admins (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
-- Safety rules on, and no rules that allow anything: invisible to the API.
alter table public.admins enable row level security;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- 3. Public track records (counts only) ----------
create function public.freelancer_track_records(p_ids uuid[])
returns table (
  freelancer_id       uuid,
  finished_count      int,      -- contracts that ended (completed or cancelled)
  completed_count     int,
  on_time_count       int,      -- completed and delivered by the project deadline
  with_deadline_count int,      -- completed contracts whose project had a deadline
  distinct_clients    int,
  repeat_clients      int,      -- clients who completed 2+ contracts with them
  review_count        int,
  avg_rating          numeric,
  proven_skill_ids    int[]     -- their skills used on completed projects
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    f.id,
    coalesce(cs.finished, 0),
    coalesce(cs.completed, 0),
    coalesce(cs.on_time, 0),
    coalesce(cs.with_deadline, 0),
    coalesce(cs.clients, 0),
    coalesce(rc.repeat_clients, 0),
    coalesce(rv.cnt, 0),
    rv.avg_rating,
    coalesce(sk.skill_ids, '{}')
  from public.freelancer_details f
  left join lateral (
    select
      count(*) filter (where c.status in ('completed', 'cancelled'))::int as finished,
      count(*) filter (where c.status = 'completed')::int as completed,
      count(*) filter (
        where c.status = 'completed' and p.deadline is not null and c.delivered_at is not null
          and (c.delivered_at at time zone 'UTC')::date <= p.deadline
      )::int as on_time,
      count(*) filter (where c.status = 'completed' and p.deadline is not null)::int as with_deadline,
      count(distinct c.client_id) filter (where c.status = 'completed')::int as clients
    from public.contracts c
    join public.projects p on p.id = c.project_id
    where c.freelancer_id = f.id
  ) cs on true
  left join lateral (
    select count(*)::int as repeat_clients
    from (
      select c.client_id
      from public.contracts c
      where c.freelancer_id = f.id and c.status = 'completed'
      group by c.client_id
      having count(*) >= 2
    ) x
  ) rc on true
  left join lateral (
    select count(*)::int as cnt, round(avg(r.rating), 2) as avg_rating
    from public.reviews r
    where r.reviewee_id = f.id
  ) rv on true
  left join lateral (
    select array_agg(distinct ps.skill_id) as skill_ids
    from public.contracts c
    join public.project_skills ps on ps.project_id = c.project_id
    join public.freelancer_skills fs on fs.freelancer_id = f.id and fs.skill_id = ps.skill_id
    where c.freelancer_id = f.id and c.status = 'completed'
  ) sk on true
  where f.id = any (p_ids);
$$;
grant execute on function public.freelancer_track_records(uuid[]) to anon, authenticated;

-- ---------- 4. KPI numbers for admins ----------
create function public.admin_marketplace_kpis()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can see marketplace KPIs.';
  end if;

  with proj as (
    select
      p.id, p.created_at, p.category_id,
      (select min(pr.created_at) from public.proposals pr where pr.project_id = p.id) as first_proposal_at,
      (select count(*) from public.proposals pr
        where pr.project_id = p.id and pr.created_at <= p.created_at + interval '48 hours') as proposals_48h,
      (select count(*) from public.proposals pr
        where pr.project_id = p.id and pr.created_at <= p.created_at + interval '72 hours') as proposals_72h,
      (select c.created_at from public.contracts c where c.project_id = p.id) as hired_at
    from public.projects p
  ),
  fill as (
    -- A project counts once 14 days have passed, or as soon as it's filled.
    select *, (hired_at is not null and hired_at <= created_at + interval '14 days') as filled_14d
    from proj
    where created_at <= now() - interval '14 days' or hired_at is not null
  ),
  props as (
    select pr.*
    from public.proposals pr
    where pr.status <> 'withdrawn'
      and (pr.created_at <= now() - interval '7 days' or pr.status in ('accepted', 'rejected'))
  ),
  first_contracts as (
    select client_id, min(created_at) as first_at from public.contracts group by client_id
  ),
  weeks as (
    select generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') as week_start
  )
  select jsonb_build_object(
    'generated_at', now(),
    'totals', jsonb_build_object(
      'projects', (select count(*) from proj),
      'proposals', (select count(*) from public.proposals),
      'contracts', (select count(*) from public.contracts),
      'clients', (select count(*) from public.profiles where role = 'client'),
      'freelancers', (select count(*) from public.profiles where role = 'freelancer')
    ),
    'fill_14d', jsonb_build_object(
      'eligible', (select count(*) from fill),
      'filled', (select count(*) from fill where filled_14d)
    ),
    'fill_14d_by_category', coalesce((
      select jsonb_agg(jsonb_build_object('category', coalesce(cat.name, 'Other'), 'eligible', x.eligible, 'filled', x.filled) order by x.eligible desc)
      from (
        select category_id, count(*) as eligible, count(*) filter (where filled_14d) as filled
        from fill group by category_id
      ) x
      left join public.categories cat on cat.id = x.category_id
    ), '[]'::jsonb),
    'zero_proposals_72h', jsonb_build_object(
      'eligible', (select count(*) from proj where created_at <= now() - interval '72 hours'),
      'count', (select count(*) from proj where created_at <= now() - interval '72 hours' and proposals_72h = 0)
    ),
    'three_plus_proposals_48h', jsonb_build_object(
      'eligible', (select count(*) from proj where created_at <= now() - interval '48 hours'),
      'count', (select count(*) from proj where created_at <= now() - interval '48 hours' and proposals_48h >= 3)
    ),
    'median_hours_to_first_proposal', (
      select round((percentile_cont(0.5) within group (order by extract(epoch from first_proposal_at - created_at) / 3600))::numeric, 1)
      from proj where first_proposal_at is not null
    ),
    'median_hours_to_hire', (
      select round((percentile_cont(0.5) within group (order by extract(epoch from hired_at - created_at) / 3600))::numeric, 1)
      from proj where hired_at is not null
    ),
    'client_response_7d', jsonb_build_object(
      'eligible', (select count(*) from props),
      'responded', (select count(*) from props
        where status in ('accepted', 'rejected') and updated_at <= created_at + interval '7 days')
    ),
    'completed_contracts_by_week', (
      select jsonb_agg(jsonb_build_object(
        'week_start', w.week_start::date,
        'count', (select count(*) from public.contracts c
                  where c.completed_at >= w.week_start and c.completed_at < w.week_start + interval '1 week'),
        'value', (select coalesce(sum(c.amount), 0) from public.contracts c
                  where c.completed_at >= w.week_start and c.completed_at < w.week_start + interval '1 week')
      ) order by w.week_start)
      from weeks w
    ),
    'supply_30d', jsonb_build_object(
      'active_freelancers', (select count(distinct freelancer_id) from public.proposals
                             where created_at >= now() - interval '30 days'),
      'with_active_contract', (select count(distinct pr.freelancer_id) from public.proposals pr
                               where pr.created_at >= now() - interval '30 days'
                                 and exists (select 1 from public.contracts c
                                             where c.freelancer_id = pr.freelancer_id
                                               and c.status in ('active', 'delivered')))
    ),
    'repeat_clients_90d', jsonb_build_object(
      'clients_who_hired', (select count(*) from first_contracts),
      'hired_again_within_90d', (select count(*) from first_contracts fc
        where exists (select 1 from public.contracts c
                      where c.client_id = fc.client_id and c.created_at > fc.first_at
                        and c.created_at <= fc.first_at + interval '90 days'))
    ),
    'contract_quality', jsonb_build_object(
      'finished', (select count(*) from public.contracts where status in ('completed', 'cancelled')),
      'completed', (select count(*) from public.contracts where status = 'completed'),
      'cancelled', (select count(*) from public.contracts where status = 'cancelled'),
      'completed_with_deadline', (select count(*) from public.contracts c join public.projects p on p.id = c.project_id
                                  where c.status = 'completed' and p.deadline is not null),
      'on_time', (select count(*) from public.contracts c join public.projects p on p.id = c.project_id
                  where c.status = 'completed' and p.deadline is not null and c.delivered_at is not null
                    and (c.delivered_at at time zone 'UTC')::date <= p.deadline),
      'with_change_requests', (select count(*) from public.contracts where status = 'completed' and change_requests > 0)
    )
  ) into result;

  return result;
end;
$$;
revoke execute on function public.admin_marketplace_kpis() from public, anon;
grant execute on function public.admin_marketplace_kpis() to authenticated;

-- The raw inputs needed to recompute match scores for every proposal,
-- so the dashboard can check whether higher scores lead to more hires.
create function public.admin_matching_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can see matching data.';
  end if;

  return jsonb_build_object(
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'category_id', p.category_id, 'budget_type', p.budget_type,
        'budget_min', p.budget_min, 'budget_max', p.budget_max, 'experience_level', p.experience_level,
        'skill_ids', coalesce((select array_agg(ps.skill_id) from public.project_skills ps where ps.project_id = p.id), '{}')
      ))
      from public.projects p
    ), '[]'::jsonb),
    'freelancers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'category_id', f.category_id, 'hourly_rate', f.hourly_rate,
        'years_experience', f.years_experience, 'is_available', f.is_available,
        'skill_ids', coalesce((select array_agg(fs.skill_id) from public.freelancer_skills fs where fs.freelancer_id = f.id), '{}')
      ))
      from public.freelancer_details f
    ), '[]'::jsonb),
    'proposals', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', pr.project_id, 'freelancer_id', pr.freelancer_id, 'status', pr.status))
      from public.proposals pr
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.admin_matching_data() from public, anon;
grant execute on function public.admin_matching_data() to authenticated;

-- ---------- Make yourself an admin (run separately, with YOUR email) ----------
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'you@example.com';

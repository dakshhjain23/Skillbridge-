-- ============================================================
-- SkillBridge · Step 11 of the database: public trust numbers.
-- Run ONCE in Supabase -> SQL Editor.
--
-- In plain words:
--   The public /trust page shows how the marketplace is really doing:
--   how many projects find someone, whether clients reply, whether work
--   is finished on time. No other big platform publishes these.
--
-- Safety rules:
--   - totals and percentages only: never names, projects or amounts
--     of any one person
--   - each rate is only revealed once it's based on at least 20 cases,
--     so a handful of early users can't be singled out or make the
--     numbers misleading (below that, only "how many so far" is shown)
--   - the definitions match the admin Insights page (step 7)
-- ============================================================

create function public.public_marketplace_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  min_sample constant int := 20;
  result jsonb;
begin
  with proj as (
    select
      p.id, p.created_at,
      (select min(pr.created_at) from public.proposals pr where pr.project_id = p.id) as first_proposal_at,
      (select c.created_at from public.contracts c where c.project_id = p.id) as hired_at
    from public.projects p
  ),
  fill as (
    -- A project counts once 14 days have passed, or as soon as it's filled.
    select (hired_at is not null and hired_at <= created_at + interval '14 days') as filled
    from proj
    where created_at <= now() - interval '14 days' or hired_at is not null
  ),
  props as (
    select pr.status, pr.created_at, pr.updated_at
    from public.proposals pr
    where pr.status <> 'withdrawn'
      and (pr.created_at <= now() - interval '7 days' or pr.status in ('accepted', 'rejected'))
  ),
  finished as (
    select c.status, c.delivered_at, p.deadline
    from public.contracts c join public.projects p on p.id = c.project_id
    where c.status in ('completed', 'cancelled')
  ),
  dated as (
    select (delivered_at is not null and (delivered_at at time zone 'UTC')::date <= deadline) as on_time
    from finished
    where status = 'completed' and deadline is not null
  ),
  first_waits as (
    select extract(epoch from first_proposal_at - created_at) / 3600 as hours
    from proj where first_proposal_at is not null
  ),
  m as (
    select
      (select count(*) from fill) as fill_n,
      (select count(*) from fill where filled) as fill_k,
      (select count(*) from props) as reply_n,
      (select count(*) from props
        where status in ('accepted', 'rejected') and updated_at <= created_at + interval '7 days') as reply_k,
      (select count(*) from finished) as done_n,
      (select count(*) from finished where status = 'completed') as done_k,
      (select count(*) from dated) as ontime_n,
      (select count(*) from dated where on_time) as ontime_k,
      (select count(*) from first_waits) as wait_n,
      (select round((percentile_cont(0.5) within group (order by hours))::numeric, 1) from first_waits) as wait_median
  )
  select jsonb_build_object(
    'generated_at', now(),
    'min_sample', min_sample,
    'totals', jsonb_build_object(
      'projects', (select count(*) from public.projects),
      'completed_contracts', (select count(*) from public.contracts where status = 'completed'),
      'freelancers', (select count(*) from public.freelancer_details)
    ),
    -- For each rate: how many cases so far, and the result only once
    -- there are enough cases (otherwise null).
    'fill_14d', jsonb_build_object('sample', m.fill_n,
      'count', case when m.fill_n >= min_sample then m.fill_k end),
    'client_reply_7d', jsonb_build_object('sample', m.reply_n,
      'count', case when m.reply_n >= min_sample then m.reply_k end),
    'completion', jsonb_build_object('sample', m.done_n,
      'count', case when m.done_n >= min_sample then m.done_k end),
    'on_time', jsonb_build_object('sample', m.ontime_n,
      'count', case when m.ontime_n >= min_sample then m.ontime_k end),
    'first_proposal_hours', jsonb_build_object('sample', m.wait_n,
      'median', case when m.wait_n >= min_sample then m.wait_median end)
  ) into result
  from m;

  return result;
end;
$$;

revoke execute on function public.public_marketplace_stats() from public;
grant execute on function public.public_marketplace_stats() to anon, authenticated;

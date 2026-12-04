-- Analytics comparison: the last N days / weeks / months side by side (Pakistan time).
-- Used by /admin/analytics "Compare periods". Weeks start on Monday.
create or replace function public.analytics_compare(p_unit text, p_count int default 12)
returns table (
  period date, visitors bigint, sessions bigint, pageviews bigint, product_views bigint,
  checkouts bigint, purchases bigint, orders bigint, revenue numeric, ad_spend numeric
)
language plpgsql stable security definer set search_path = public
as $$
declare
  u text := case when p_unit in ('day','week','month') then p_unit else 'day' end;
  step interval := ('1 ' || u)::interval;
  n int := least(greatest(coalesce(p_count, 12), 1), 60);
  last_p date := date_trunc(u, (now() at time zone 'Asia/Karachi'))::date;
  first_p date := (last_p - step * (n - 1))::date;
  t0 timestamptz := (first_p::timestamp at time zone 'Asia/Karachi');
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  with ps as (select generate_series(first_p, last_p, step)::date p),
  ev as (
    select date_trunc(u, created_at at time zone 'Asia/Karachi')::date p,
           count(distinct visitor_id) v, count(distinct session_id) s,
           count(*) filter (where type = 'pageview') pv,
           count(distinct session_id) filter (where type = 'view_item') vi,
           count(distinct session_id) filter (where type = 'begin_checkout') bc,
           count(distinct session_id) filter (where type = 'purchase') pu
    from analytics_events where created_at >= t0 group by 1
  ),
  o as (
    select date_trunc(u, created_at at time zone 'Asia/Karachi')::date p, count(*) c, sum(total) r
    from orders where created_at >= t0 and status <> 'cancelled' group by 1
  ),
  a as (
    select date_trunc(u, day)::date p, sum(spend) sp from ad_spend_daily where day >= first_p group by 1
  )
  select ps.p, coalesce(ev.v,0), coalesce(ev.s,0), coalesce(ev.pv,0), coalesce(ev.vi,0), coalesce(ev.bc,0), coalesce(ev.pu,0),
         coalesce(o.c,0), coalesce(o.r,0), coalesce(a.sp,0)
  from ps left join ev on ev.p = ps.p left join o on o.p = ps.p left join a on a.p = ps.p
  order by ps.p desc;
end $$;

revoke all on function public.analytics_compare(text, int) from public, anon;
grant execute on function public.analytics_compare(text, int) to authenticated;

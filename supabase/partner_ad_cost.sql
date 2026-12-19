-- 19 Dec 2026: ad cost in the partner portal (/partner), only for the partner's own category, plus 5% tax.
-- ad_spend_daily holds one total for the whole ad account, so spend is now also kept per campaign.
-- Each campaign gets a category once, from its name, when it is first seen (skincare words -> 'Skincare', else null).
-- Wrong or missing category? update public.ad_campaigns set category = 'Skincare' where campaign_id = '...';
create table if not exists public.ad_campaigns (
  campaign_id text primary key,
  name text not null,
  category text,
  first_seen timestamptz not null default now()
);
create table if not exists public.ad_campaign_spend_daily (
  day date not null,
  campaign_id text not null references public.ad_campaigns(campaign_id) on delete cascade,
  spend numeric(12,2) not null default 0,
  synced_at timestamptz not null default now(),
  primary key (campaign_id, day)
);
alter table public.ad_campaigns enable row level security;
alter table public.ad_campaign_spend_daily enable row level security;
revoke all on public.ad_campaigns, public.ad_campaign_spend_daily from anon, authenticated;

create or replace function public.meta_campaign_sync(p_days integer default 3)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare tok text; r extensions.http_response; body jsonb; x jsonb; n int := 0; today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not (public.is_admin() or session_user in ('postgres', 'supabase_admin')) then raise exception 'not allowed'; end if;
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'meta_ads_token';
  if tok is null then raise exception 'Meta token not configured'; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '25');
  r := extensions.http_get('https://graph.facebook.com/v23.0/act_1469400392041921/insights?level=campaign&time_increment=1&limit=500&fields=campaign_id,campaign_name,spend'
      || '&time_range=%7B%22since%22:%22' || (today - greatest(p_days, 1)) || '%22,%22until%22:%22' || today || '%22%7D&access_token=' || tok);
  if r.status <> 200 then return jsonb_build_object('ok', false, 'status', r.status, 'body', left(r.content, 300)); end if;
  body := r.content::jsonb;
  for x in select * from jsonb_array_elements(coalesce(body->'data', '[]')) loop
    insert into ad_campaigns (campaign_id, name, category)
    values (x->>'campaign_id', x->>'campaign_name',
            case when x->>'campaign_name' ~* '(folli|neutec|forsvar|miracle|ragazza|shampoo|sun ?screen|sun ?block|face ?wash|melasma|acne|skin)' then 'Skincare' end)
    on conflict (campaign_id) do update set name = excluded.name;   -- category is never overwritten
    insert into ad_campaign_spend_daily (day, campaign_id, spend)
    values ((x->>'date_start')::date, x->>'campaign_id', coalesce((x->>'spend')::numeric, 0))
    on conflict (campaign_id, day) do update set spend = excluded.spend, synced_at = now();
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'rows', n, 'more_pages', (body->'paging'->>'next') is not null);
end $$;
revoke all on function public.meta_campaign_sync(integer) from public, anon, authenticated;

-- partner_summary: the live 16 Dec function plus 'ads' and 'ads_tax_rate'
CREATE OR REPLACE FUNCTION public.partner_summary(p_from timestamp with time zone, p_to timestamp with time zone, p_category text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cat text := partner_scope(p_category);
begin
  return jsonb_build_object(
    'category', cat,
    'by_status', coalesce((select jsonb_object_agg(status, n) from (
        select o.status, count(distinct o.id) n from orders o
        join order_items oi on oi.order_id = o.id join products p on p.id = oi.product_id
        where p.category = cat and o.created_at >= p_from and o.created_at < p_to group by o.status) s), '{}'::jsonb),
    'products', coalesce((select jsonb_agg(x order by (x->>'units')::int desc) from (
        select jsonb_build_object('name', p.name, 'slug', p.slug, 'stock', p.stock,
          'orders', count(distinct o.id) filter (where o.status <> 'cancelled'),
          'units', coalesce(sum(oi.quantity) filter (where o.status <> 'cancelled'), 0),
          'sales', coalesce(sum(oi.line_total) filter (where o.status <> 'cancelled'), 0),
          'delivered_units', coalesce(sum(oi.quantity) filter (where o.status = 'delivered'), 0),
          'views', (select count(*) from analytics_events e where e.product_id = p.id and e.type = 'view_item' and e.created_at >= p_from and e.created_at < p_to),
          'visitors', (select count(distinct visitor_id) from analytics_events e where e.product_id = p.id and e.type = 'view_item' and e.created_at >= p_from and e.created_at < p_to)) x
        from products p
        left join order_items oi on oi.product_id = p.id
        left join orders o on o.id = oi.order_id and o.created_at >= p_from and o.created_at < p_to
        where p.category = cat and (oi.id is null or o.id is not null)
        group by p.id) y), '[]'::jsonb),
    'funnel', (select jsonb_build_object(
        'visitors', count(distinct visitor_id) filter (where type = 'view_item'),
        'view_item', count(*) filter (where type = 'view_item'),
        'add_to_cart', count(distinct session_id) filter (where type = 'add_to_cart'),
        'begin_checkout', count(distinct session_id) filter (where type = 'begin_checkout'),
        'purchase', count(distinct session_id) filter (where type = 'purchase'))
      from analytics_events e join products p on p.id = e.product_id
      where p.category = cat and e.created_at >= p_from and e.created_at < p_to),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'orders', n, 'units', u) order by d) from (
        select to_char(o.created_at at time zone 'Asia/Karachi', 'YYYY-MM-DD') as d, count(distinct o.id) as n, sum(oi.quantity) as u
        from orders o join order_items oi on oi.order_id = o.id join products p on p.id = oi.product_id
        where p.category = cat and o.status <> 'cancelled' and o.created_at >= p_from and o.created_at < p_to
        group by 1) z), '[]'::jsonb),
    'delivery', coalesce((select sum(coalesce(o.shipping_fee, 0)) from orders o
        where o.status <> 'cancelled' and o.created_at >= p_from and o.created_at < p_to
        and exists (select 1 from order_items oi join products p on p.id = oi.product_id where oi.order_id = o.id and p.category = cat)), 0),
    -- Meta ad spend of this category's campaigns only (before tax); the portal adds ads_tax_rate on top
    'ads', coalesce((select sum(s.spend) from ad_campaign_spend_daily s join ad_campaigns c on c.campaign_id = s.campaign_id
        where c.category = cat and s.day >= (p_from at time zone 'Asia/Karachi')::date and s.day < (p_to at time zone 'Asia/Karachi')::date), 0),
    'ads_tax_rate', 0.05,
    'abandoned_open', (select count(*) from checkout_leads l where l.status = 'open' and l.updated_at < now() - interval '10 minutes'
        and l.created_at >= p_from and l.created_at < p_to
        and exists (select 1 from jsonb_array_elements(l.items) i join products p on p.id::text = i->>'product_id' where p.category = cat)));
end $function$;

select cron.schedule('meta-campaign-sync', '9 * * * *', $c$select public.meta_campaign_sync(3)$c$);
-- First fill (run once): select public.meta_campaign_sync(50);

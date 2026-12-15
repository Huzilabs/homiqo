-- Partner portal (16 Dec 2026): read-only, category-limited view at /partner
-- for the skincare supplier. A partner is NOT an admin (is_admin() = false), so
-- table RLS keeps every table closed to them; they only get the rows these
-- SECURITY DEFINER functions return, always limited to their own category.
-- Admins may call the same functions (category defaults to 'Skincare').

create table if not exists public.partners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  category text not null,
  name text,
  created_at timestamptz not null default now()
);
alter table public.partners enable row level security;
revoke all on public.partners from anon, authenticated;

-- Resolves which category the caller may see; raises for anyone else.
create or replace function public.partner_scope(p_category text default null)
returns text language plpgsql stable security definer set search_path = public as $$
declare c text;
begin
  select category into c from partners where user_id = auth.uid();
  if c is not null then return c; end if;          -- partners: always their own category
  if is_admin() then return coalesce(nullif(p_category, ''), 'Skincare'); end if;
  raise exception 'not allowed' using errcode = '42501';
end $$;

create or replace function public.partner_me()
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from partners where user_id = auth.uid())
      then (select jsonb_build_object('role', 'partner', 'category', category, 'name', name) from partners where user_id = auth.uid())
    when is_admin() then jsonb_build_object('role', 'admin', 'category', 'Skincare', 'name', 'Admin')
    else null end;
$$;

-- Orders that contain at least one product of the category; only those lines are returned.
create or replace function public.partner_orders(p_from timestamptz, p_to timestamptz, p_status text default null, p_category text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cat text := partner_scope(p_category);
begin
  return coalesce((
    select jsonb_agg(r order by r->>'created_at' desc) from (
      select jsonb_build_object(
        'order_number', o.order_number, 'created_at', o.created_at, 'status', o.status,
        'customer_name', o.customer_name, 'phone', o.phone, 'city', o.city,
        'courier', o.courier, 'tracking_number', o.tracking_number,
        'items', (select jsonb_agg(jsonb_build_object('name', oi.product_name, 'quantity', oi.quantity, 'line_total', oi.line_total))
                  from order_items oi join products p on p.id = oi.product_id
                  where oi.order_id = o.id and p.category = cat),
        'category_total', (select sum(oi.line_total) from order_items oi join products p on p.id = oi.product_id
                           where oi.order_id = o.id and p.category = cat),
        'shipping_fee', coalesce(o.shipping_fee, 0), 'order_total', o.total) r
      from orders o
      where o.created_at >= p_from and o.created_at < p_to
        and (p_status is null or o.status = p_status)
        and exists (select 1 from order_items oi join products p on p.id = oi.product_id where oi.order_id = o.id and p.category = cat)
      limit 1000) x), '[]'::jsonb);
end $$;

-- Abandoned checkouts whose cart holds a product of the category (older than 10 min).
create or replace function public.partner_leads(p_status text default 'open', p_category text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cat text := partner_scope(p_category);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'created_at', l.created_at, 'customer_name', l.customer_name, 'phone', l.phone, 'city', l.city,
      'status', l.status, 'items', (select jsonb_agg(i) from jsonb_array_elements(l.items) i
                                     join products p on p.id::text = i->>'product_id' where p.category = cat),
      'order_number', (select order_number from orders where id = l.order_id)) order by l.created_at desc)
    from (select * from checkout_leads l
          where l.status = coalesce(p_status, 'open')
            and (l.status <> 'open' or l.updated_at < now() - interval '10 minutes')
            and exists (select 1 from jsonb_array_elements(l.items) i join products p on p.id::text = i->>'product_id' where p.category = cat)
          order by l.created_at desc limit 300) l), '[]'::jsonb);
end $$;

-- Headline numbers, per-product sales and the shopper funnel for the category.
create or replace function public.partner_summary(p_from timestamptz, p_to timestamptz, p_category text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
    'abandoned_open', (select count(*) from checkout_leads l where l.status = 'open' and l.updated_at < now() - interval '10 minutes'
        and l.created_at >= p_from and l.created_at < p_to
        and exists (select 1 from jsonb_array_elements(l.items) i join products p on p.id::text = i->>'product_id' where p.category = cat)));
end $$;

revoke all on function public.partner_scope(text), public.partner_me(),
  public.partner_orders(timestamptz, timestamptz, text, text), public.partner_leads(text, text),
  public.partner_summary(timestamptz, timestamptz, text) from public, anon;
grant execute on function public.partner_scope(text), public.partner_me(),
  public.partner_orders(timestamptz, timestamptz, text, text), public.partner_leads(text, text),
  public.partner_summary(timestamptz, timestamptz, text) to authenticated;

-- 16 Dec 2026: partner login created (directly in auth.users + auth.identities, password
-- given to the owner, not stored here): skincare@homiqoofficial.site -> partners(category 'Skincare').
-- Add another partner: create the auth user, then
--   insert into public.partners (user_id, category, name) values ('<uuid>', '<Category>', '<name>');

-- 16 Dec 2026: owner wants sales shown WITH the delivery fee. partner_summary adds 'delivery'
-- (sum of shipping_fee of non-cancelled orders that contain the category) and partner_orders
-- adds 'shipping_fee'; the portal shows products + delivery.

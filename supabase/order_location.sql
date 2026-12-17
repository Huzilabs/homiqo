-- 17 Dec 2026: customer's location on the order form (fewer returns from incomplete addresses).
-- The order sheet (components/QuickOrder.tsx) and /checkout have an optional "📍 Apni current location add karein" button
-- (browser geolocation, only on tap). lat/lng/accuracy go in the customer object → /api/checkout → place_order(), which keeps
-- them only when they are a real fix inside Pakistan (lat 23.5–37.2, lng 60.8–77.9, accuracy < 5000 m). A duplicate order
-- (17 Dec guard) copies a newly shared location onto the existing order. Abandoned leads keep it too (save_checkout_lead),
-- and an order the admin creates from a lead copies it over (app/api/admin/orders/route.ts).
-- Admin: order page + board card show "📍 Map" (Google Maps link), Copy location, and on the order page a one-click
-- OpenStreetMap lookup ("Find area", admin only) cached in geo_address.
-- Courier: Run Courier's CreateOrder has no receiver coordinate/landmark field, so booking is unchanged. The location is
-- NOT put in orders.notes (notes print on the airway bill).

alter table public.orders
  add column if not exists geo_lat double precision,
  add column if not exists geo_lng double precision,
  add column if not exists geo_accuracy integer,       -- metres
  add column if not exists geo_address text;           -- approx. area, filled by the admin lookup

alter table public.checkout_leads
  add column if not exists geo_lat double precision,
  add column if not exists geo_lng double precision,
  add column if not exists geo_accuracy integer;

CREATE OR REPLACE FUNCTION public.place_order(customer jsonb, items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_order_id   uuid;
  v_number     text;
  v_subtotal   numeric(12,2) := 0;
  v_shipping   numeric(12,2);
  v_discount   numeric(12,2) := 0;
  v_units      integer := 0;
  v_offer_disc numeric(12,2) := 0;
  v_bundle     numeric(12,2) := 0;
  v_combo      numeric(12,2) := 0;
  v_offer_id   uuid;
  v_item       jsonb;
  v_qty        integer;
  v_product    products%rowtype;
  v_comp       products%rowtype;
  v_cid        uuid;
  v_qmap       jsonb := '{}'::jsonb;
  v_bmap       jsonb := '{}'::jsonb;
  v_c          record;
  v_n          integer;
  v_price      numeric(12,2);
  v_addon      boolean;
  v_free_ship  boolean := false; -- any non-skincare item in the order = free delivery
  v_name       text := trim(coalesce(customer->>'customer_name', ''));
  v_phone      text := trim(coalesce(customer->>'phone', ''));
  v_address    text := trim(coalesce(customer->>'address', ''));
  v_city       text := trim(coalesce(customer->>'city', ''));
  v_payment    text := case when customer->>'payment_method' = 'bank_transfer' then 'bank_transfer' else 'cod' end;
  v_dup        orders%rowtype;
  v_want       jsonb;
  -- optional location shared on the order form (14–17 Dec 2026): kept only when it is a real fix inside Pakistan
  v_lat        double precision := case when customer->>'geo_lat' ~ '^-?[0-9]{1,3}(\.[0-9]{1,10})?$' then (customer->>'geo_lat')::double precision end;
  v_lng        double precision := case when customer->>'geo_lng' ~ '^-?[0-9]{1,3}(\.[0-9]{1,10})?$' then (customer->>'geo_lng')::double precision end;
  v_acc        integer := case when customer->>'geo_accuracy' ~ '^[0-9]{1,6}(\.[0-9]+)?$' then round((customer->>'geo_accuracy')::numeric)::integer end;
begin
  if v_lat is null or v_lng is null or v_acc is null
     or v_lat not between 23.5 and 37.2 or v_lng not between 60.8 and 77.9 or v_acc >= 5000 then
    v_lat := null; v_lng := null; v_acc := null;
  end if;
  if length(v_name) < 2 then raise exception 'Please enter your full name'; end if;
  if not public.is_pk_mobile(v_phone) then raise exception 'Please enter a complete mobile number, e.g. 0300 1234567'; end if;
  if length(v_address) < 5 then raise exception 'Please enter your complete address'; end if;
  if length(v_city) < 2 then raise exception 'Please enter your city'; end if;
  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then
    raise exception 'Your cart is empty';
  end if;
  if jsonb_array_length(items) > 50 then raise exception 'Too many items'; end if;

  -- Duplicate guard (owner, 17 Dec 2026): customers went Back to the product page and tapped "Place order" again
  -- (details are pre-filled), creating the same order twice. Same phone + same products/quantities within 3 hours
  -- and still open → return the existing order. A changed name/address is copied onto it while it is still pending,
  -- otherwise noted in order_events for the admin. Admin-created orders are not affected.
  if not coalesce(public.is_admin(), false) then
    perform pg_advisory_xact_lock(hashtext('place_order:' || right(regexp_replace(v_phone, '\D', '', 'g'), 10)));
    select coalesce(jsonb_object_agg(pid, q), '{}'::jsonb) into v_want from (
      select x->>'product_id' pid, sum(coalesce((x->>'quantity')::int, 0)) q
      from jsonb_array_elements(items) x group by 1) t;
    select o.* into v_dup from orders o
    where right(regexp_replace(o.phone, '\D', '', 'g'), 10) = right(regexp_replace(v_phone, '\D', '', 'g'), 10)
      and o.status in ('pending', 'confirmed', 'packed')
      and o.created_at > now() - interval '3 hours'
      and (select coalesce(jsonb_object_agg(pid, q), '{}'::jsonb) from (
             select i.product_id::text pid, sum(i.quantity) q from order_items i where i.order_id = o.id group by 1) t) = v_want
    order by o.created_at desc limit 1;
    if found then
      -- a location shared this time is copied onto the existing order (it only helps the rider)
      if v_lat is not null and (v_dup.geo_lat is distinct from v_lat or v_dup.geo_lng is distinct from v_lng) then
        update orders set geo_lat = v_lat, geo_lng = v_lng, geo_accuracy = v_acc, geo_address = null where id = v_dup.id;
        insert into order_events (order_id, status, note) values (v_dup.id, v_dup.status, 'Customer shared their location (±' || v_acc || ' m)');
      end if;
      if lower(v_address) <> lower(v_dup.address) or lower(v_city) <> lower(v_dup.city) or lower(v_name) <> lower(v_dup.customer_name) then
        if v_dup.status = 'pending' then
          update orders set customer_name = v_name, address = v_address, city = v_city where id = v_dup.id;
          insert into order_events (order_id, status, note) values (v_dup.id, v_dup.status,
            'Customer placed the same order again — details updated (was: ' || v_dup.customer_name || ', ' || v_dup.address || ', ' || v_dup.city || ')');
        else
          insert into order_events (order_id, status, note) values (v_dup.id, v_dup.status,
            'Customer placed the same order again with different details — check before shipping: ' || v_name || ', ' || v_address || ', ' || v_city);
        end if;
      else
        insert into order_events (order_id, status, note) values (v_dup.id, v_dup.status, 'Customer placed the same order again — duplicate blocked');
      end if;
      return jsonb_build_object('order_number', v_dup.order_number, 'total', v_dup.total, 'payment_method', v_dup.payment_method,
                                'offer_discount', v_dup.offer_discount, 'bundle_discount', v_dup.bundle_discount,
                                'combo_discount', v_dup.combo_discount, 'duplicate', true);
    end if;
  end if;

  -- running order numbers HC-500, HC-501, ... (owner, 12 Dec 2026; before that random 6-letter codes)
  loop
    v_number := 'HC-' || nextval('public.order_number_seq');
    exit when not exists (select 1 from orders where order_number = v_number);
  end loop;

  insert into orders (order_number, customer_name, phone, email, address, city, notes,
                      payment_method, postal_code, subtotal, shipping_fee, total, geo_lat, geo_lng, geo_accuracy)
  values (v_number, v_name, v_phone, nullif(trim(customer->>'email'), ''), v_address, v_city,
          nullif(trim(customer->>'notes'), ''), v_payment,
          nullif(left(regexp_replace(coalesce(customer->>'postal_code', ''), '\D', '', 'g'), 5), ''), 0, 0, 0, v_lat, v_lng, v_acc)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(items) loop
    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    if v_qty < 1 or v_qty > 20 then raise exception 'Invalid quantity'; end if;

    select * into v_product from products
    where id = (v_item->>'product_id')::uuid and is_active
    for update;
    if not found then raise exception 'A product in your cart is no longer available'; end if;

    -- order-form add-on: one piece at the special add-on price, only together with another product,
    -- and kept out of the Buy-2 / combo maps so it never gets a second discount
    v_addon := coalesce((v_item->>'addon')::boolean, false) and v_product.addon_price is not null
               and jsonb_array_length(items) > 1 and v_qty = 1;
    v_price := case when v_addon then v_product.addon_price else v_product.price end;

    if coalesce(array_length(v_product.components, 1), 0) > 0 then
      foreach v_cid in array v_product.components loop
        select * into v_comp from products where id = v_cid for update;
        if not found then
          raise exception 'Only % left in stock for "%"', coalesce(v_comp.stock, 0), v_product.name;
        end if;
        update products set stock = stock - v_qty where id = v_cid;
      end loop;
      update products set stock = (select coalesce(min(p.stock), 0) from products p where p.id = any(v_product.components))
      where id = v_product.id;
    else
      -- backorders allowed: stock may go below 0
      update products set stock = stock - v_qty where id = v_product.id;
      if not v_addon then
      v_qmap := jsonb_set(v_qmap, array[v_product.id::text], to_jsonb(coalesce((v_qmap->>v_product.id::text)::int, 0) + v_qty));
      v_bmap := jsonb_set(v_bmap, array[v_product.id::text], to_jsonb(coalesce(v_product.bundle_save, 0)));
      end if;
    end if;

    insert into order_items (order_id, product_id, product_name, product_image, unit_price, quantity, line_total)
    values (v_order_id, v_product.id, v_product.name, v_product.images[1], v_price, v_qty, v_price * v_qty);

    v_subtotal := v_subtotal + v_price * v_qty;
    v_units := v_units + v_qty;
    if coalesce(v_product.category, '') <> 'Skincare' then v_free_ship := true; end if;
  end loop;

  for v_c in
    select c.price, c.components,
           (select sum(p.price) from products p where p.id = any(c.components)) as parts
    from products c
    where c.is_active and coalesce(array_length(c.components, 1), 0) > 0
  loop
    select min(coalesce((v_qmap->>x::text)::int, 0)) into v_n from unnest(v_c.components) x;
    if coalesce(v_n, 0) > 0 and v_c.parts > v_c.price then
      v_combo := v_combo + v_n * (v_c.parts - v_c.price);
      foreach v_cid in array v_c.components loop
        v_qmap := jsonb_set(v_qmap, array[v_cid::text], to_jsonb((v_qmap->>v_cid::text)::int - v_n));
      end loop;
    end if;
  end loop;

  select coalesce(sum(floor((value::text)::int / 2) * coalesce((v_bmap->>key)::numeric, 0)), 0)
    into v_bundle from jsonb_each(v_qmap);

  if v_payment = 'bank_transfer' then
    v_discount := round(v_subtotal * 0.05);
  end if;
  -- free delivery, except Rs 250 when the order has only skincare items (owner, 11 Dec 2026). Keep in sync with lib/config.ts
  v_shipping := case when v_free_ship then 0 else 250 end;

  if coalesce(customer->>'flash_offer', '') ~ '^[0-9a-fA-F-]{36}$' then
    select id into v_offer_id from flash_offers
    where id = (customer->>'flash_offer')::uuid and used_at is null and expires_at + interval '1 minute' > now()
    for update;
    if v_offer_id is not null and not exists (
      select 1 from orders where offer_discount > 0 and status <> 'cancelled' and id <> v_order_id
        and right(regexp_replace(phone, '\D', '', 'g'), 10) = right(regexp_replace(v_phone, '\D', '', 'g'), 10)) then
      v_offer_disc := round(v_subtotal * 0.05);
      update flash_offers set used_at = now(), order_id = v_order_id where id = v_offer_id;
    end if;
  end if;
  v_discount := v_discount + v_offer_disc + v_bundle + v_combo;

  update orders set subtotal = v_subtotal, shipping_fee = v_shipping, discount = v_discount, offer_discount = v_offer_disc,
                    bundle_discount = v_bundle, combo_discount = v_combo,
                    total = v_subtotal - v_discount + v_shipping
  where id = v_order_id;

  return jsonb_build_object('order_number', v_number, 'total', v_subtotal - v_discount + v_shipping,
                            'payment_method', v_payment, 'offer_discount', v_offer_disc,
                            'bundle_discount', v_bundle, 'combo_discount', v_combo);
end $function$;


create or replace function public.save_checkout_lead(p_id uuid, p_lead jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := left(trim(coalesce(p_lead->>'phone', '')), 20);
  v_lat double precision := case when p_lead->>'geo_lat' ~ '^-?[0-9]{1,3}(\.[0-9]{1,10})?$' then (p_lead->>'geo_lat')::double precision end;
  v_lng double precision := case when p_lead->>'geo_lng' ~ '^-?[0-9]{1,3}(\.[0-9]{1,10})?$' then (p_lead->>'geo_lng')::double precision end;
  v_acc integer := case when p_lead->>'geo_accuracy' ~ '^[0-9]{1,6}(\.[0-9]+)?$' then round((p_lead->>'geo_accuracy')::numeric)::integer end;
begin
  if p_id is null or length(regexp_replace(v_phone, '\D', '', 'g')) < 10 then return; end if;
  if v_lat is null or v_lng is null or v_acc is null
     or v_lat not between 23.5 and 37.2 or v_lng not between 60.8 and 77.9 or v_acc >= 5000 then
    v_lat := null; v_lng := null; v_acc := null;
  end if;
  insert into checkout_leads (id, session_id, customer_name, phone, city, address, items, subtotal, utm_campaign, geo_lat, geo_lng, geo_accuracy)
  values (p_id, left(p_lead->>'session_id', 64), left(nullif(trim(p_lead->>'customer_name'), ''), 80), v_phone,
          left(nullif(trim(p_lead->>'city'), ''), 60), left(nullif(trim(p_lead->>'address'), ''), 300),
          coalesce(case when jsonb_typeof(p_lead->'items') = 'array' then p_lead->'items' end, '[]'::jsonb),
          coalesce((p_lead->>'subtotal')::numeric, 0), left(nullif(p_lead->>'utm_campaign', ''), 120), v_lat, v_lng, v_acc)
  on conflict (id) do update set
    customer_name = coalesce(excluded.customer_name, checkout_leads.customer_name),
    phone = excluded.phone,
    city = coalesce(excluded.city, checkout_leads.city),
    address = coalesce(excluded.address, checkout_leads.address),
    items = excluded.items,
    subtotal = excluded.subtotal,
    geo_lat = coalesce(excluded.geo_lat, checkout_leads.geo_lat),
    geo_lng = coalesce(excluded.geo_lng, checkout_leads.geo_lng),
    geo_accuracy = coalesce(excluded.geo_accuracy, checkout_leads.geo_accuracy),
    updated_at = now()
  where checkout_leads.status <> 'converted';
end $$;
grant execute on function public.save_checkout_lead(uuid, jsonb) to anon, authenticated;

-- Customer shares their location later, from the order page (/order/<number>?phone=…; the admin's "Ask for location"
-- WhatsApp message adds &loc=1). Same phone check as track_order (last 10 digits). Only open orders; Pakistan only.
create or replace function public.customer_share_location(p_order_number text, p_phone text, p_lat double precision,
                                                          p_lng double precision, p_accuracy double precision)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare o orders%rowtype; v_acc integer := round(p_accuracy)::integer;
begin
  select * into o from orders
  where order_number = upper(trim(p_order_number))
    and right(regexp_replace(phone, '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)
    and length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 10;
  if not found then return jsonb_build_object('ok', false, 'error', 'Order not found'); end if;
  if o.status not in ('pending', 'confirmed', 'packed', 'shipped') then return jsonb_build_object('ok', false, 'error', 'Order is closed'); end if;
  if p_lat is null or p_lng is null or v_acc is null or p_lat not between 23.5 and 37.2 or p_lng not between 60.8 and 77.9
     or v_acc < 0 or v_acc >= 5000 then
    return jsonb_build_object('ok', false, 'error', 'Location not usable');
  end if;
  update orders set geo_lat = p_lat, geo_lng = p_lng, geo_accuracy = v_acc, geo_address = null where id = o.id;
  insert into order_events (order_id, status, note) values (o.id, o.status, 'Customer shared their location from the order page (±' || v_acc || ' m)');
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.customer_share_location(text, text, double precision, double precision, double precision) from public;
grant execute on function public.customer_share_location(text, text, double precision, double precision, double precision) to anon, authenticated;

-- track_order also says whether the order has a location yet (the order page shows "📍 Location bhejein" until it does).
-- Same as the live 17 Dec function plus 'has_location'.
CREATE OR REPLACE FUNCTION public.track_order(p_order_number text, p_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_order orders%rowtype;
begin
  select * into v_order from orders
  where order_number = upper(trim(p_order_number))
    and right(regexp_replace(phone, '\D', '', 'g'), 10) = right(regexp_replace(p_phone, '\D', '', 'g'), 10);
  if not found then return null; end if;
  return jsonb_build_object(
    'order_number', v_order.order_number,
    'customer_name', v_order.customer_name,
    'city', v_order.city,
    'status', v_order.status,
    'courier', v_order.courier,
    'tracking_number', v_order.tracking_number,
    'postex_status', v_order.postex_status,
    'postex_attempt_reason', v_order.postex_attempt_reason,
    'customer_confirmed_at', v_order.customer_confirmed_at,
    'customer_response', v_order.customer_response,
    'subtotal', v_order.subtotal,
    'shipping_fee', v_order.shipping_fee,
    'discount', v_order.discount,
    'total', v_order.total,
    'payment_method', v_order.payment_method,
    'created_at', v_order.created_at,
    'has_location', v_order.geo_lat is not null,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                 'product_name', product_name, 'product_image', product_image,
                 'unit_price', unit_price, 'quantity', quantity, 'line_total', line_total))
               from order_items where order_id = v_order.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'note', note, 'created_at', created_at) order by created_at)
               from order_events where order_id = v_order.id), '[]'::jsonb)
  );
end $function$;

-- Return-risk flags (admin). Live 26 Nov flags (blocked, refused_before, duplicate) unchanged; address and new signals:
--  short_address  short address (as before) but only while there is NO shared location
--  vague_address  no house # / street / mohalla / landmark (same word list as components/ShareLocation.tsx) and no location
--  risky_city     the city's parcels came back ≥ 50% of the time (≥ 4 delivered/returned in 120 days; overall ≈ 35% on 17 Dec)
--  many_orders    3+ other orders from this number in the last 30 days (not customer-cancelled)
-- The level (🔴 high / 🟠 check) is worked out in components/admin/OrderBadges.tsx (riskLevel).
CREATE OR REPLACE FUNCTION public.order_risk_flags(p_ids uuid[])
 RETURNS TABLE(order_id uuid, flags text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with o as (
    select id, right(regexp_replace(phone, '\D', '', 'g'), 10) p, address, lower(trim(city)) c, created_at, geo_lat
    from orders where id = any(p_ids)
  ),
  city_rate as (
    select lower(trim(x.city)) c,
           count(*) filter (where x.postex_status ~* '^return' or x.postex_attempt_reason = 'Refused to receive')::numeric / count(*) rate
    from orders x
    where x.created_at > now() - interval '120 days' and lower(trim(x.city)) in (select c from o)
      and (x.status = 'delivered' or x.postex_status ~* '^return' or x.postex_attempt_reason = 'Refused to receive')
    group by 1 having count(*) >= 4
  )
  select o.id, array_remove(array[
    case when exists (select 1 from blocked_phones b where b.phone10 = o.p) then 'blocked' end,
    case when exists (
      select 1 from orders x where right(regexp_replace(x.phone, '\D', '', 'g'), 10) = o.p and x.id <> o.id and x.created_at < o.created_at
        and (x.postex_status ~* '^return' or x.postex_attempt_reason = 'Refused to receive' or (x.status = 'cancelled' and coalesce(x.customer_response,'') <> 'cancelled'))
    ) then 'refused_before' end,
    case when o.geo_lat is null and (length(regexp_replace(coalesce(o.address,''), '\s+', ' ', 'g')) < 20 or array_length(regexp_split_to_array(trim(coalesce(o.address,'')), '\s+'), 1) < 4) then 'short_address' end,
    case when o.geo_lat is null and coalesce(o.address,'') !~* '[0-9۰-۹]|\m(h\s*#|h\.?\s*no|house|ghar|makan|street|st|gali|galli|mohalla|mohallah|muhalla|block|sector|phase|colony|town|society|plot|flat|apartment|floor|chak|village|gaon|goth|basti|near|nazd|nazdeek|qareeb|opposite|samne|masjid|mosque|school|college|hospital|shop|dukan|dukaan|store|chowk|chowrangi|road|rd|bazar|bazaar|market|stop|adda|park|tower|plaza|post office|dakhana|dak khana)\M|مکان|گھر|گلی|محلہ|بلاک|سیکٹر|کالونی|ٹاؤن|چک|گاؤں|بستی|نزد|قریب|مسجد|سکول|اسکول|ہسپتال|دکان|چوک|روڈ|بازار|مارکیٹ|اڈہ|ڈاکخانہ'
         then 'vague_address' end,
    case when exists (select 1 from city_rate r where r.c = o.c and r.rate >= 0.5) then 'risky_city' end,
    case when exists (
      select 1 from orders x where right(regexp_replace(x.phone, '\D', '', 'g'), 10) = o.p and x.id <> o.id and x.status <> 'cancelled'
        and abs(extract(epoch from (x.created_at - o.created_at))) < 3 * 86400
    ) then 'duplicate' end,
    case when (select count(*) from orders x where right(regexp_replace(x.phone, '\D', '', 'g'), 10) = o.p and x.id <> o.id
                 and coalesce(x.customer_response,'') <> 'cancelled' and x.created_at > o.created_at - interval '30 days' and x.created_at <= o.created_at + interval '30 days') >= 3
         then 'many_orders' end
  ], null)
  from o
  where public.is_admin() or session_user in ('postgres','supabase_admin')
$function$;

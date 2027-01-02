-- 2 Jan 2027 (owner): extra 10% off for (a) visitors who add to cart and order within 1 minute,
-- (b) visitors who try to leave (exit popup, 3 minutes). Same flash_offers row/claim flow as the 5% Meta offer.
alter table public.flash_offers add column if not exists pct numeric not null default 5;

create or replace function public.start_flash_offer(p_source text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare r flash_offers%rowtype; s text := left(coalesce(p_source, ''), 40);
begin
  insert into flash_offers (source, pct, expires_at)
  values (s,
          case when s in ('cart', 'exit') then 10 else 5 end,
          now() + case s when 'cart' then interval '1 minute' when 'exit' then interval '3 minutes' else interval '2 minutes' end)
  returning * into r;
  return jsonb_build_object('id', r.id, 'expires_at', r.expires_at, 'claimed', false, 'pct', r.pct, 'direct', s in ('cart', 'exit'));
end $function$;

-- cart / exit offers are not "claimed" (no 30-minute extension): the order itself must be placed in time
create or replace function public.claim_flash_offer(p_id uuid)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare r flash_offers%rowtype;
begin
  select * into r from flash_offers where id = p_id and used_at is null for update;
  if not found then return jsonb_build_object('ok', false); end if;
  if r.source in ('cart', 'exit') then
    return jsonb_build_object('ok', r.expires_at > now(), 'id', r.id, 'expires_at', r.expires_at, 'claimed', false, 'pct', r.pct, 'direct', true);
  end if;
  if r.claimed_at is null then
    if r.expires_at + interval '10 seconds' < now() then return jsonb_build_object('ok', false, 'expired', true); end if;
    update flash_offers set claimed_at = now(), expires_at = now() + interval '30 minutes' where id = p_id returning * into r;
  end if;
  return jsonb_build_object('ok', r.expires_at > now(), 'id', r.id, 'expires_at', r.expires_at, 'claimed', true, 'pct', r.pct);
end $function$;

-- place_order: offer discount now uses flash_offers.pct (was a fixed 5%)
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
  v_offer_pct  numeric := 5;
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
    select id, coalesce(pct, 5) into v_offer_id, v_offer_pct from flash_offers
    where id = (customer->>'flash_offer')::uuid and used_at is null and expires_at + interval '1 minute' > now()
    for update;
    if v_offer_id is not null and not exists (
      select 1 from orders where offer_discount > 0 and status <> 'cancelled' and id <> v_order_id
        and right(regexp_replace(phone, '\D', '', 'g'), 10) = right(regexp_replace(v_phone, '\D', '', 'g'), 10)) then
      v_offer_disc := round(v_subtotal * v_offer_pct / 100.0); -- 5% Meta offer, 10% add-to-cart / exit offer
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

-- 2026-12-21: Runzo only delivers inside Lahore up to these edge places (owner's list):
--   Kala Shah Kaku · Al Rehman Garden Ph 1-2 (Shahdara) · Batapur (Jallo Mor) · Rashid Latif (Ferozepur Rd)
--   · Bahria Town (Maraka, Multan Rd) · Bahria Orchard (Raiwind Rd)
-- A Lahore order beyond them is booked on Run Courier instead.
--
-- public.runzo_zone(city, address, lat, lng)  true = book on Runzo
--   * city must be Lahore (is_lahore)
--   * shared location (orders.geo_lat/geo_lng) outside the ring below → Run Courier
--   * address naming a town beyond the ring (Muridke, Sheikhupura, Kasur, Raiwind city, Manga Mandi, Wagah …)
--     → Run Courier ("Raiwind Road", "Sheikhupura Road" … stay Runzo)
--   * otherwise Runzo
-- Ring (lat, lng), clockwise from Kala Shah Kaku; the point east of DHA keeps DHA Ph 6-8 / Bedian Rd inside.
-- Positions from OpenStreetMap, except Al Rehman Garden and Rashid Latif (no OSM match, set by hand).
-- postex_book_order(id, city, pickup, p_courier): p_courier = 'Run Courier' lets the admin send a Lahore order
-- with Run Courier by hand. Keep lib/courier.ts (RUNZO_RING, OUTSIDE_RUNZO, runzoZone) in step with this file.

create or replace function public.runzo_zone(p_city text, p_address text, p_lat double precision default null, p_lng double precision default null)
returns boolean language plpgsql immutable as $$
declare
  ring double precision[][] := array[
    [31.735, 74.275],  -- Kala Shah Kaku
    [31.605, 74.505],  -- Batapur / Jallo Mor
    [31.455, 74.545],  -- east of DHA Ph 7-8
    [31.400, 74.470],  -- Bedian Rd
    [31.355, 74.375],  -- Rashid Latif, Ferozepur Rd
    [31.295, 74.200],  -- Bahria Orchard, Raiwind Rd
    [31.383, 74.145],  -- Bahria Town / Maraka, Multan Rd
    [31.640, 74.230]]; -- Al Rehman Garden Ph 1-2, Shahdara
  n int := array_length(ring, 1); i int; j int; inside boolean := false;
begin
  if not public.is_lahore(p_city) then return false; end if;
  if lower(coalesce(p_address, '')) ~ '\m(muridke|sheikhupura|sheikupura|shekhupura|sharaqpur|sharakpur|kasur|qasur|pattoki|chunian|manga mandi|waga|wagah|wagha|jamber|bhai pheru|phool ?nagar|kot radha kishan|nankana|narang mandi|lalyani|raiwind)\M(?!\s*(road|rd)\M)' then
    return false;
  end if;
  if p_lat is null or p_lng is null then return true; end if;
  j := n;
  for i in 1..n loop
    if ((ring[i][1] > p_lat) <> (ring[j][1] > p_lat))
       and p_lng < (ring[j][2] - ring[i][2]) * (p_lat - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][2] then
      inside := not inside;
    end if;
    j := i;
  end loop;
  return inside;
end $$;

drop function if exists public.runcourier_book_order(uuid, text);
CREATE OR REPLACE FUNCTION public.runcourier_book_order(p_order_id uuid, p_city text DEFAULT NULL::text, p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders%rowtype; pick jsonb; phone text; descr text; pcs int; res jsonb; tracking text; msg text; v_note text;
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status in ('cancelled', 'delivered') then return jsonb_build_object('ok', false, 'error', 'This order is ' || o.status || '.'); end if;
  if o.courier = 'Run Courier' and o.tracking_number is not null and coalesce(o.postex_status,'') !~* '^cancel' then
    return jsonb_build_object('ok', false, 'error', 'Already booked on Run Courier (' || o.tracking_number || ').');
  end if;

  -- Lahore inside the Runzo ring goes to Runzo (runzo_zone); outside it, or sent by hand (p_force), stays here
  if not p_force and public.runzo_zone(coalesce(p_city, o.city), o.address, o.geo_lat, o.geo_lng) then return public.runzo_book_order(p_order_id); end if;
  pick := coalesce(public.runcourier_pick(p_city), public.runcourier_pick(o.city));
  if pick is null then
    return jsonb_build_object('ok', false, 'needs_city', true,
      'error', 'City "' || coalesce(p_city, o.city) || '" is not on Leopards'' city list. Open the order and pick the nearest Leopards city.');
  end if;

  phone := regexp_replace(o.phone, '\D', '', 'g');
  if phone like '92%' then phone := '0' || substr(phone, 3); end if;
  if phone !~ '^03\d{9}$' then
    return jsonb_build_object('ok', false, 'error', 'Run Courier needs an 11-digit mobile number starting with 03 (this order has ' || o.phone || ').');
  end if;
  select left(string_agg(quantity || 'x ' || product_name, ', ' order by product_name), 250), coalesce(sum(quantity), 1)
    into descr, pcs from order_items where order_id = o.id;

  res := private.runcourier_call('CreateOrder.php', jsonb_build_object(
    'service_type', pick->>'service', 'product', 'Overnight', 'profile_id', '24676', 'origin', 'Lahore',
    'receiver_phone', phone, 'destination', pick->>'city',
    'receiver_name', left(o.customer_name, 100), 'receiver_email', coalesce(o.email, ''),
    'receiver_address', left(trim(o.address) || case when o.address ilike '%' || o.city || '%' then '' else ', ' || o.city end, 300),
    'pieces', least(greatest(pcs, 1), 50), 'tracking_no', '', 'weight', 0.5,
    'order_date', to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI:SS'),
    'collection_amount', (case when o.payment_method = 'bank_transfer' then 0 else round(o.total) end)::text,
    'product_description', coalesce(descr, 'Homiqo order'),
    'special_instruction', left('Parcel allowed to open. Call Homiqo 0305 4471454 before cancelling.' || coalesce(' ' || public.rider_note(o.notes), ''), 250),
    'order_id', o.order_number,
    'api_vendor', pick->>'code'));
  tracking := case when jsonb_typeof(res->'body') = 'object' then nullif(res->'body'->>'tracking_no', '') end;

  if (res->>'status')::int = 200 and tracking is not null then
    v_note := 'Booked on Run Courier (' || coalesce(res->'body'->>'thirdparty_name', pick->>'title') || ') · ' || tracking;
    update orders set
      status = case when status = 'pending' then 'confirmed' else status end,
      courier = 'Run Courier', tracking_number = tracking,
      postex_status = 'New Booked', postex_city = pick->>'city',
      postex_history = res->'body' || jsonb_build_object('vendor', coalesce(res->'body'->>'thirdparty_name', pick->>'title')),
      postex_error = null, postex_synced_at = now(),
      postex_attempt_reason = null, postex_attempt_at = null, postex_alert_key = null
    where id = p_order_id;
    if o.status = 'pending' then
      update order_events set note = v_note
      where id = (select max(id) from order_events where order_id = p_order_id and status = 'confirmed');
      if not found then insert into order_events (order_id, status, note) values (p_order_id, 'confirmed', v_note); end if;
    else
      insert into order_events (order_id, status, note) values (p_order_id, o.status, v_note);
    end if;
    return jsonb_build_object('ok', true, 'courier', 'Run Courier', 'vendor', pick->>'title', 'tracking_number', tracking);
  end if;

  msg := case when jsonb_typeof(res->'body') = 'object' then coalesce(res->'body'->>'message', res->'body'->>'error', (res->'body')::text)
              else res->>'body' end;
  update orders set postex_error = 'Run Courier (' || (pick->>'title') || '): ' || left(msg, 300) where id = p_order_id;
  return jsonb_build_object('ok', false, 'error', 'Run Courier (' || (pick->>'title') || '): ' || left(msg, 300), 'http_status', res->>'status');
end $function$;

drop function if exists public.postex_book_order(uuid, text, text);
create or replace function public.postex_book_order(p_order_id uuid, p_city text default null, p_pickup_code text default null, p_courier text default null)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare o orders%rowtype;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  if o.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'This order is cancelled.'); end if;
  if o.tracking_number is not null and o.courier in ('PostEx','Runzo','Run Courier') and coalesce(o.postex_status,'') !~* '^cancel' then
    return jsonb_build_object('ok', false, 'error', 'Already booked on ' || o.courier || ' (' || o.tracking_number || ').');
  end if;
  if p_courier = 'Run Courier' then return public.runcourier_book_order(p_order_id, p_city, true); end if;
  if public.runzo_zone(coalesce(p_city, o.city), o.address, o.geo_lat, o.geo_lng) then return public.runzo_book_order(p_order_id); end if;
  return public.runcourier_book_order(p_order_id, p_city);
end $function$;

-- 2026-12-21 (owner): Leopards only, no Trax / TCS fallback. A city Leopards doesn't list, or a booking Leopards
-- refuses, now returns the reason to the admin and the order stays unbooked.
CREATE OR REPLACE FUNCTION public.runcourier_pick(p_city text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select private.runcourier_vendor(vendor) || jsonb_build_object('vendor', vendor, 'city', name)
  from runcourier_vendor_cities
  where active and vendor = 'leopard' and (upper(name) = upper(trim(p_city))
     or private.rc_key(name) = nullif(private.rc_key(p_city), '')
     or (length(private.rc_skel(p_city)) >= 5 and private.rc_skel(name) = private.rc_skel(p_city)
         and abs(length(private.rc_key(name)) - length(private.rc_key(p_city))) <= 1)
     -- Leopard's city list cuts names at 15 characters ("Dera murad jama" = Dera Murad Jamali)
     or (vendor = 'leopard' and length(name) = 15 and length(private.rc_key(name)) >= 10
         and private.rc_key(p_city) like private.rc_key(name) || '%')
     -- short spelling variants (Satiana = Satiyana, Lalian = Laliyan): same consonant skeleton,
     -- length within 1, same first two and last letter (keeps Petaro ≠ Pithoro, Rojhan ≠ Rajana)
     or (length(private.rc_skel(p_city)) between 3 and 4 and length(private.rc_key(p_city)) >= 6
         and private.rc_skel(name) = private.rc_skel(p_city)
         and abs(length(private.rc_key(name)) - length(private.rc_key(p_city))) <= 1
         and right(private.rc_key(name), 1) = right(private.rc_key(p_city), 1)
         and left(private.rc_key(name), 2) = left(private.rc_key(p_city), 2))
     -- doubled letters (Buner = Bunner, Mitthi = Mithi); both names 5+ letters (keeps Thul ≠ Thull, Halla ≠ Hala)
     or (least(length(private.rc_key(name)), length(private.rc_key(p_city))) >= 5
         and regexp_replace(private.rc_key(name), '(.)\1+', '\1', 'g') = regexp_replace(private.rc_key(p_city), '(.)\1+', '\1', 'g')))
  order by (private.runcourier_vendor(vendor)->>'rank')::int,
           upper(name) = upper(trim(p_city)) desc, private.rc_key(name) = private.rc_key(p_city) desc, length(name)
  limit 1
$function$;

create or replace function public.runcourier_match_city(p_city text) returns text
 language sql stable security definer set search_path to 'public' as $function$
  select public.runcourier_pick(p_city)->>'city'
$function$;

-- same rights as before (dropping the functions cleared them)
revoke all on function public.runcourier_book_order(uuid, text, boolean) from public, anon;
revoke all on function public.postex_book_order(uuid, text, text, text) from public, anon;
grant execute on function public.runcourier_book_order(uuid, text, boolean) to authenticated, service_role;
grant execute on function public.postex_book_order(uuid, text, text, text) to authenticated, service_role;

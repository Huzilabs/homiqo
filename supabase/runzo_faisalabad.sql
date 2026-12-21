-- 2026-12-21: Runzo also delivers in Faisalabad (own hub since 7 Dec 2026, Rs 144 like Lahore, overnight from Lahore).
-- Owner's edge places: Makuana bypass (Jaranwala Rd), Khanuana bypass (Satiana Rd), Samundri Rd bypass, Sadhar bypass
--   (Jhang Rd), City Housing (Sargodha Rd), Small Industrial Estate (Daewoo Rd), Aminpur Bangla / Narwala Rd, Chak 117 JB,
--   Ghati 202 RB, Bhaiwala 202 RB (dry port), Canal Rd 208 Chak, Wapda City.
-- Map box 31.325-31.525 / 72.92-73.22: traced with Runzo price quotes (POST /rates), west side widened to Sadhar bypass.
-- runzo_zone() decides; if Runzo answers "outside" the order goes to Leopards. Latest version of runzo_zone / postex_book_order
-- (replaces those in runzo_zone.sql). Copy of the rule in lib/courier.ts (runzoZone).

create or replace function public.is_faisalabad(p_city text) returns boolean language sql immutable as $$
  select lower(trim(coalesce(p_city, ''))) ~ '^(fais[ae]?l ?a?bad|fais[ae]?la ?bad|faysalabad|fsd|lyallpur|فیصل ?آباد)([^a-z]|$)'
$$;

CREATE OR REPLACE FUNCTION public.runzo_zone(p_city text, p_address text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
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
  if public.is_faisalabad(p_city) then
    -- towns beyond Runzo's Faisalabad area ("Jaranwala Road", "Samundri bypass" … are inside)
    if lower(coalesce(p_address, '')) ~ '\m(jhumra|jhumraj|khurr?ianwala|jaranwala|samundri|tandlianwala|dijkot|satiana|satyana|painsra|pansra|gojra|chiniot)\M(?!\s*(road|rd|by ?pass|by-pass)\M)' then return false; end if;
    if p_lat is not null and p_lng is not null then
      return p_lat between 31.325 and 31.525 and p_lng between 72.92 and 73.22;
    end if;
    -- a numbered village (84 JB, 275-JB …) other than the ones Runzo confirmed: unknown, so Run Courier
    return not exists (select 1 from regexp_matches(lower(coalesce(p_address, '')), '(\d{1,3})\s*-?\s*([jrg])\.?\s?b\M', 'g') m
                       where m[1] || m[2] not in ('117j', '202r', '208r'));
  end if;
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
end $function$;

drop function if exists public.runzo_book_order(uuid);
CREATE OR REPLACE FUNCTION public.runzo_book_order(p_order_id uuid, p_city text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders%rowtype; res jsonb; pick text; area text; phone text; addr text; descr text; pcs int; tracking text; msg text; v_city text;
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'This order is cancelled.'); end if;
  if o.courier = 'Runzo' and o.tracking_number is not null and coalesce(o.postex_status,'') !~* '^cancel' then
    return jsonb_build_object('ok', false, 'error', 'Already booked on Runzo (' || o.tracking_number || ').');
  end if;

  res := private.runzo_call('GET', 'pickup-locations');
  pick := res->'body'->0->>'id';
  if pick is null then return jsonb_build_object('ok', false, 'error', 'Runzo: no pickup location on the account'); end if;

  v_city := case when public.is_faisalabad(coalesce(p_city, o.city)) then 'Faisalabad' when public.is_lahore(coalesce(p_city, o.city)) then 'Lahore' end;
  if v_city is null then return jsonb_build_object('ok', false, 'error', 'Runzo only delivers in Lahore and Faisalabad.'); end if;

  -- area (Lahore only: Runzo's list is Lahore's, and Samanabad / Wapda Town exist in Faisalabad too): the longest Runzo area name found in the address (optional, helps the rider)
  res := private.runzo_call('GET', 'areas');
  select a->>'name' into area from jsonb_array_elements(coalesce(res->'body','[]')) a
   where v_city = 'Lahore' and o.address ilike '%' || (a->>'name') || '%' order by length(a->>'name') desc limit 1;

  phone := regexp_replace(o.phone, '\D', '', 'g');
  if phone like '92%' then phone := '0' || substr(phone, 3); end if;
  if phone !~ '^03\d{9}$' then
    return jsonb_build_object('ok', false, 'error', 'Runzo needs an 11-digit mobile number starting with 03 (this order has ' || o.phone || ').');
  end if;
  addr := trim(o.address);
  if addr !~* v_city then addr := addr || ', ' || v_city; end if;

  select left(string_agg(quantity || ' x ' || product_name, ', ' order by product_name), 500), coalesce(sum(quantity),1)
    into descr, pcs from order_items where order_id = o.id;

  res := private.runzo_call('POST', 'bookings', jsonb_strip_nulls(jsonb_build_object(
    'order_ref', o.order_number,
    'customer', jsonb_build_object('name', left(o.customer_name, 120), 'phone', phone),
    'address', left(addr, 300),
    'area', area,
    'city', v_city,
    'cod_amount', round(o.total),
    'pieces', least(greatest(pcs,1),50),
    'description', descr,
    'notes', left('Parcel allowed to open. Call Homiqo 0305 4471454 before cancelling.' || coalesce(' ' || public.rider_note(o.notes), ''), 300),
    'pickup_location_id', pick,
    'service', 'next_day', -- Same Day is switched off on the Homiqo account (Dec 2026); Overnight ≈ Rs 144
    'ready', false)));
  tracking := res->'body'->>'tracking_no';

  -- never let a parcel travel to the wrong city: cancel it at once if Runzo filed it elsewhere
  if tracking is not null and coalesce(res->'body'->>'city', v_city) <> v_city then
    msg := 'Runzo filed ' || tracking || ' under ' || (res->'body'->>'city') || ' instead of ' || v_city;
    res := private.runzo_call('POST', 'bookings/' || tracking || '/cancel', jsonb_build_object('reason', 'Filed under the wrong city'));
    msg := msg || case when (res->>'status')::int in (200, 201) then ' - that booking was cancelled.' else ' - CANCEL IT on the Runzo portal.' end;
    update orders set postex_error = msg where id = p_order_id;
    return jsonb_build_object('ok', false, 'error', msg);
  end if;

  if (res->>'status')::int in (200, 201) and tracking is not null then
    update orders set
      status = case when status = 'pending' then 'confirmed' else status end,
      courier = 'Runzo', tracking_number = tracking,
      postex_status = coalesce(res->'body'->>'status_label', 'Booked'),
      postex_history = res->'body', postex_city = v_city,
      postex_error = null, postex_synced_at = now(),
      postex_attempt_reason = null, postex_attempt_at = null, postex_alert_key = null
    where id = p_order_id;
    if o.status = 'pending' then
      update order_events set note = 'Booked on Runzo · ' || tracking
      where id = (select max(id) from order_events where order_id = p_order_id and status = 'confirmed');
      if not found then insert into order_events (order_id, status, note) values (p_order_id, 'confirmed', 'Booked on Runzo · ' || tracking); end if;
    else
      insert into order_events (order_id, status, note) values (p_order_id, o.status, 'Booked on Runzo · ' || tracking);
    end if;
    return jsonb_build_object('ok', true, 'courier', 'Runzo', 'tracking_number', tracking, 'fee', res->'body'->'fee', 'tracking_url', res->'body'->>'tracking_url');
  end if;

  msg := coalesce(res->'body'->>'message', left(res->>'body', 300));
  if res->'body' ? 'issues' then msg := msg || ': ' || (select string_agg((i->>'path') || ' ' || (i->>'message'), '; ') from jsonb_array_elements(res->'body'->'issues') i); end if;
  update orders set postex_error = 'Runzo: ' || msg where id = p_order_id;
  return jsonb_build_object('ok', false, 'error', 'Runzo: ' || msg, 'http_status', res->>'status');
end $function$;

CREATE OR REPLACE FUNCTION public.postex_book_order(p_order_id uuid, p_city text DEFAULT NULL::text, p_pickup_code text DEFAULT NULL::text, p_courier text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders%rowtype; r jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  if o.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'This order is cancelled.'); end if;
  if o.tracking_number is not null and o.courier in ('PostEx','Runzo','Run Courier') and coalesce(o.postex_status,'') !~* '^cancel' then
    return jsonb_build_object('ok', false, 'error', 'Already booked on ' || o.courier || ' (' || o.tracking_number || ').');
  end if;
  if p_courier = 'Run Courier' then return public.runcourier_book_order(p_order_id, p_city, true); end if;
  if public.runzo_zone(coalesce(p_city, o.city), o.address, o.geo_lat, o.geo_lng) then
    r := public.runzo_book_order(p_order_id, p_city);
    -- Runzo says the address is outside its area: send it with Leopards instead
    if not coalesce((r->>'ok')::boolean, false) and r->>'error' ~* 'other city rate|is not served|give an area or a point' then
      return public.runcourier_book_order(p_order_id, p_city, true);
    end if;
    return r;
  end if;
  return public.runcourier_book_order(p_order_id, p_city);
end $function$;

revoke all on function public.runzo_book_order(uuid, text) from public, anon;
grant execute on function public.runzo_book_order(uuid, text) to authenticated, service_role;

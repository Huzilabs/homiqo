-- 2027-01-02: owner: every Gujranwala order goes to Runzo directly, like Faisalabad.
-- Runzo quoted Gujranwala as a next-day hub city (Rs 168 with fuel, same as Faisalabad) on 2 Jan 2027.
-- Before this, Run Courier's Leopards route (28|1) handed Gujranwala parcels to Runzo itself (HC-838, HC-857).
-- Keep lib/courier.ts (isGujranwala, runzoZone) in step.

create or replace function public.is_gujranwala(p_city text) returns boolean language sql immutable as $$
  select lower(trim(coalesce(p_city, ''))) ~ '^(gujranwala|gujranawala|gujrawala|gujranwala cantt|grw|گوجرانوالہ)([^a-z]|$)'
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
    [31.285, 74.150],  -- Sunder Industrial Estate / Bhai Kot, Sundar-Raiwind Rd (owner 1 Jan 2027)
    [31.383, 74.145],  -- Bahria Town / Maraka, Multan Rd
    [31.640, 74.230]]; -- Al Rehman Garden Ph 1-2, Shahdara
  n int := array_length(ring, 1); i int; j int; inside boolean := false;
begin
  -- owner 24 Dec 2026: every Faisalabad order goes to Runzo directly (if Runzo itself says outside → Leopards)
  if public.is_faisalabad(p_city) then return true; end if;
  -- owner 2 Jan 2027: every Gujranwala order goes to Runzo directly too (Runzo hub, next day)
  if public.is_gujranwala(p_city) then return true; end if;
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

  v_city := case when public.is_faisalabad(coalesce(p_city, o.city)) then 'Faisalabad' when public.is_gujranwala(coalesce(p_city, o.city)) then 'Gujranwala' when public.is_lahore(coalesce(p_city, o.city)) then 'Lahore' end;
  if v_city is null then return jsonb_build_object('ok', false, 'error', 'Runzo only delivers in Lahore, Faisalabad and Gujranwala.'); end if;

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

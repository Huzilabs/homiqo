-- 2027-01-01: Run Courier bookings must end up on Leopards. The 28|1 route hands some destinations
-- (Lahore, Gujranwala) to its RUNZO partner; such a booking is cancelled straight away and the admin is told.
-- Same function as lahore_outside_town.sql otherwise.

CREATE OR REPLACE FUNCTION public.runcourier_book_order(p_order_id uuid, p_city text DEFAULT NULL::text, p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders%rowtype; pick jsonb; phone text; descr text; pcs int; res jsonb; tracking text; msg text; v_note text; v_town text; cxl jsonb;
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
  -- A Lahore order whose address names a town beyond Runzo's ring (runzo_zone) books to that town.
  -- Sent as "Lahore", Run Courier hands it to Runzo, which doesn't go there (HC-810 Manga Mandi, 30 Dec).
  if p_city is null and public.is_lahore(o.city) then
    v_town := substring(lower(coalesce(o.address, '')) from '\m(muridke|sheikhupura|sheikupura|shekhupura|sharaqpur|sharakpur|kasur|qasur|pattoki|chunian|manga mandi|waga|wagah|wagha|jamber|bhai pheru|phool ?nagar|kot radha kishan|nankana|narang mandi|lalyani|raiwind)\M(?!\s*(road|rd)\M)');
    if v_town is not null then
      v_town := case v_town when 'qasur' then 'Kasur' when 'sharakpur' then 'Sharaqpur shari' when 'sharaqpur' then 'Sharaqpur shari'
                            when 'nankana' then 'Nankana sahib' else v_town end;
      pick := public.runcourier_pick(v_town);
      if pick is null then
        return jsonb_build_object('ok', false, 'needs_city', true,
          'error', 'The address is in ' || initcap(v_town) || ', outside Runzo''s area, and Leopards doesn''t list it. Open the order and pick the nearest Leopards city.');
      end if;
    end if;
  end if;
  pick := coalesce(pick, public.runcourier_pick(p_city), public.runcourier_pick(o.city));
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
    -- Owner 1 Jan 2027: outside Runzo's area means Leopards. The Run Courier route sometimes hands a parcel
    -- to its RUNZO partner instead (HC-843 Lahore, HC-838 Gujranwala); cancel that at once and say so.
    if coalesce(res->'body'->>'thirdparty_name', '') ~* 'runzo' or tracking ~* '^RZ-' then
      cxl := private.runcourier_get('CancelOrder.php', jsonb_build_object('tracking_no', tracking));
      msg := coalesce(cxl->'body'->>'message', cxl->'body'->>'error', cxl->>'body', '');
      msg := case when (cxl->>'status')::int = 200 and msg ~* 'cancel' and msg !~* 'not|invalid|unable|fail'
                  then 'Run Courier gave this to Runzo (' || tracking || '), not Leopards, so it was cancelled. Pick the Leopards city by hand, or ask Run Courier to stop sending ' || coalesce(pick->>'city', o.city) || ' to Runzo.'
                  else 'Run Courier gave this to Runzo (' || tracking || ') and cancelling it FAILED: ' || left(msg, 150) || ' Cancel it in the Run Courier portal.' end;
      update orders set postex_error = msg where id = p_order_id;
      insert into order_events (order_id, status, note) values (p_order_id, o.status, msg);
      return jsonb_build_object('ok', false, 'error', msg);
    end if;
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

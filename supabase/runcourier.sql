-- 2026-12-07: Run Courier (portal.runcourier.com) with the Trax service replaces PostEx for new bookings.
-- Lahore orders still go to Runzo. Old PostEx parcels keep syncing (postex_sync) and keep their costs on the dashboard.
-- Auth key in vault 'runcourier_auth_key' (never commit it). Account: client code 1000017995, shipper profile 24676 (Lahore).
-- Trax = api_vendor '6|0' (from getThirdpartyApiAndGateways + the account's api_default_vendor). Service/product "Overnight".
-- Run Courier orders use courier = 'Run Courier' and reuse tracking_number / postex_* columns (like Runzo).
--
-- private.runcourier_call(path, body)      POST JSON to https://portal.runcourier.com/API/<path> (auth_key + client_code added)
-- public.runcourier_cities                 Trax delivery cities (GetCitiesByApi api_id 6), refreshed daily
-- public.runcourier_refresh_cities()       cron 'runcourier-cities' 27 3 * * *
-- public.runcourier_match_city(city)       exact (case-insensitive) Trax city name, else null
-- public.runcourier_book_order(id, city)   CreateOrder.php; saves tracking, label_pdf, invoice_link in postex_history
-- public.runcourier_cancel_order(id)       CancelOrder.php
-- public.runcourier_sync()                 GetOrderList.php → status mapping, fees (delivery_charges → postex_history.transactionFee),
--                                          failed attempts → Issues tab + push. Also LINKS orders the owner booked by hand on the
--                                          portal (matched by order number = order_id): courier/tracking switch to Run Courier and
--                                          the old tracking is noted in order_events. Cron 'runcourier-sync' */15.
-- Routing: postex_book_order() → Lahore: runzo_book_order(), everything else: runcourier_book_order() (PostEx no longer booked).
--          postex_cancel_order() → courier 'Run Courier': runcourier_cancel_order().

create table if not exists public.runcourier_cities (
  name text primary key,
  rc_id text,
  is_delivery boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.runcourier_cities enable row level security;
drop policy if exists "anyone reads runcourier cities" on public.runcourier_cities;
create policy "anyone reads runcourier cities" on public.runcourier_cities for select using (true);

create or replace function private.runcourier_call(p_path text, p_body jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare r extensions.http_response; k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'runcourier_auth_key';
  if k is null then raise exception 'Run Courier auth key is not configured'; end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '30');
  r := extensions.http(('POST', 'https://portal.runcourier.com/API/' || p_path, null, 'application/json',
        (coalesce(p_body, '{}'::jsonb) || jsonb_build_object('auth_key', k, 'client_code', '1000017995'))::text)::extensions.http_request);
  return jsonb_build_object('status', r.status,
    'body', case when r.content ~ '^\s*[\{\[]' then r.content::jsonb else to_jsonb(r.content) end);
end $$;
revoke all on function private.runcourier_call(text, jsonb) from public, anon, authenticated;

create or replace function public.runcourier_refresh_cities()
returns int language plpgsql security definer set search_path to 'public' as $$
declare res jsonb; n int;
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  res := private.runcourier_call('GetCitiesByApi.php', '{"api_id": 6}');
  if jsonb_array_length(coalesce(res->'body'->'data', '[]')) < 100 then return 0; end if;
  insert into runcourier_cities (name, rc_id, is_delivery, updated_at)
  select distinct on (upper(trim(c->>'city_name'))) trim(c->>'city_name'), c->>'id', true, now()
  from jsonb_array_elements(res->'body'->'data') c where trim(coalesce(c->>'city_name','')) <> ''
  order by upper(trim(c->>'city_name'))
  on conflict (name) do update set rc_id = excluded.rc_id, is_delivery = true, updated_at = now();
  get diagnostics n = row_count;
  update runcourier_cities set is_delivery = false where updated_at < now() - interval '1 minute';
  return n;
end $$;

create or replace function public.runcourier_match_city(p_city text)
returns text language sql stable security definer set search_path to 'public' as $$
  select name from runcourier_cities
  where is_delivery and (upper(name) = upper(trim(p_city))
     or regexp_replace(upper(name), '[^A-Z]', '', 'g') = nullif(regexp_replace(upper(p_city), '[^A-Z]', '', 'g'), ''))
  order by upper(name) = upper(trim(p_city)) desc, length(name) limit 1
$$; -- also ignores spaces/punctuation: "Khanpur" → "Khan Pur", "Hasil Pur" → "Hasilpur"

create or replace function public.runcourier_book_order(p_order_id uuid, p_city text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o orders%rowtype; v_city text; phone text; descr text; pcs int; res jsonb; tracking text; msg text;
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'This order is cancelled.'); end if;
  if o.courier = 'Run Courier' and o.tracking_number is not null and coalesce(o.postex_status,'') !~* '^cancel' then
    return jsonb_build_object('ok', false, 'error', 'Already booked on Run Courier (' || o.tracking_number || ').');
  end if;

  v_city := public.runcourier_match_city(coalesce(p_city, o.postex_city, o.city));
  if v_city is null then v_city := public.runcourier_match_city(o.city); end if;
  if v_city is null then
    return jsonb_build_object('ok', false, 'needs_city', true,
      'error', 'City "' || coalesce(p_city, o.city) || '" is not on Trax''s delivery list. Pick the matching Trax city.');
  end if;

  phone := regexp_replace(o.phone, '\D', '', 'g');
  if phone like '92%' then phone := '0' || substr(phone, 3); end if;
  if phone !~ '^03\d{9}$' then
    return jsonb_build_object('ok', false, 'error', 'Run Courier needs an 11-digit mobile number starting with 03 (this order has ' || o.phone || ').');
  end if;
  select left(string_agg(quantity || 'x ' || product_name, ', ' order by product_name), 250), coalesce(sum(quantity), 1)
    into descr, pcs from order_items where order_id = o.id;

  res := private.runcourier_call('CreateOrder.php', jsonb_build_object(
    'service_type', 'Overnight', 'product', 'Overnight', 'profile_id', '24676', 'origin', 'Lahore',
    'receiver_phone', phone, 'destination', v_city,
    'receiver_name', left(o.customer_name, 100), 'receiver_email', coalesce(o.email, ''),
    'receiver_address', left(trim(o.address) || case when o.address ilike '%' || o.city || '%' then '' else ', ' || o.city end, 300),
    'pieces', least(greatest(pcs, 1), 50), 'tracking_no', '', 'weight', 0.5,
    'order_date', to_char(now() at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI:SS'),
    'collection_amount', (case when o.payment_method = 'bank_transfer' then 0 else round(o.total) end)::text,
    'product_description', coalesce(descr, 'Homiqo order'),
    'special_instruction', left('Parcel allowed to open. Call Homiqo 0305 4471454 before cancelling.' || coalesce(' ' || public.rider_note(o.notes), ''), 250),
    'order_id', o.order_number,
    'api_vendor', '6|0'));
  tracking := nullif(res->'body'->>'tracking_no', '');

  if (res->>'status')::int = 200 and tracking is not null then
    update orders set
      status = case when status = 'pending' then 'confirmed' else status end,
      courier = 'Run Courier', tracking_number = tracking,
      postex_status = 'New Booked', postex_city = v_city,
      postex_history = res->'body' || jsonb_build_object('vendor', coalesce(res->'body'->>'thirdparty_name', 'Trax')),
      postex_error = null, postex_synced_at = now(),
      postex_attempt_reason = null, postex_attempt_at = null, postex_alert_key = null
    where id = p_order_id;
    if o.status = 'pending' then
      update order_events set note = 'Booked on Run Courier (Trax) · ' || tracking
      where id = (select max(id) from order_events where order_id = p_order_id and status = 'confirmed');
      if not found then insert into order_events (order_id, status, note) values (p_order_id, 'confirmed', 'Booked on Run Courier (Trax) · ' || tracking); end if;
    else
      insert into order_events (order_id, status, note) values (p_order_id, o.status, 'Booked on Run Courier (Trax) · ' || tracking);
    end if;
    return jsonb_build_object('ok', true, 'courier', 'Run Courier', 'tracking_number', tracking, 'label_pdf', res->'body'->>'label_pdf');
  end if;

  msg := coalesce(res->'body'->>'message', res->'body'->>'error', left((res->'body')::text, 300));
  update orders set postex_error = 'Run Courier: ' || msg where id = p_order_id;
  return jsonb_build_object('ok', false, 'error', 'Run Courier: ' || msg, 'http_status', res->>'status');
end $$;

-- CancelOrder.php only accepts GET (POST answers "Invalid Authentication Key")
create or replace function private.runcourier_get(p_path text, p_params jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare r extensions.http_response; k text; q text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'runcourier_auth_key';
  if k is null then raise exception 'Run Courier auth key is not configured'; end if;
  select string_agg(key || '=' || extensions.urlencode(value), '&') into q
  from jsonb_each_text(coalesce(p_params, '{}'::jsonb) || jsonb_build_object('auth_key', k, 'client_code', '1000017995'));
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '30');
  r := extensions.http_get('https://portal.runcourier.com/API/' || p_path || '?' || q);
  return jsonb_build_object('status', r.status,
    'body', case when r.content ~ '^\s*[\{\[]' then r.content::jsonb else to_jsonb(r.content) end);
end $$;
revoke all on function private.runcourier_get(text, jsonb) from public, anon, authenticated;

create or replace function public.runcourier_cancel_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o orders%rowtype; res jsonb; msg text;
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  if o.courier is distinct from 'Run Courier' or o.tracking_number is null then return jsonb_build_object('ok', true, 'skipped', true); end if;
  res := private.runcourier_get('CancelOrder.php', jsonb_build_object('tracking_no', o.tracking_number));
  msg := coalesce(res->'body'->>'message', res->'body'->>'error', res->>'body');
  if (res->>'status')::int = 200 and msg ~* 'cancel' and msg !~* 'not|invalid|unable|fail' then
    update orders set postex_status = 'Cancelled', postex_error = null, postex_synced_at = now() where id = p_order_id;
    return jsonb_build_object('ok', true);
  end if;
  update orders set postex_error = 'Run Courier: ' || left(msg, 300) where id = p_order_id;
  return jsonb_build_object('ok', false, 'error', 'Run Courier: ' || left(msg, 300));
end $$;

create or replace function public.runcourier_sync()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare res jsonb; x jsonb; o orders%rowtype; st text; s text; new_status text; k text; fee numeric;
  checked int := 0; updated int := 0; linked int := 0;
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  res := private.runcourier_call('GetOrderList.php');
  if (res->>'status')::int <> 200 or jsonb_typeof(res->'body') <> 'array' then
    return jsonb_build_object('checked', 0, 'updated', 0, 'errors', jsonb_build_array(left(res::text, 300)));
  end if;

  -- oldest first: a cancelled booking is marked before a newer re-booking of the same order takes over
  for x in select e from jsonb_array_elements(res->'body') e order by e->>'order_date', (e->>'id')::bigint loop
    st := coalesce(x->>'status', '');
    s := lower(st);
    select * into o from orders where courier = 'Run Courier' and tracking_number = x->>'tracking_no';
    if not found then
      -- a booking made by hand on the portal: link it to our order (only live bookings, only once)
      if s ~ 'cancel' or coalesce(x->>'order_id', '') !~ '^HC-' then continue; end if;
      select * into o from orders where order_number = x->>'order_id' and status not in ('cancelled', 'delivered')
        and (courier is distinct from 'Run Courier' or coalesce(postex_status, '') ~* '^cancel') for update;
      if not found then continue; end if;
      update orders set courier = 'Run Courier', tracking_number = x->>'tracking_no', postex_city = x->>'destination',
        postex_attempt_reason = null, postex_attempt_at = null, postex_alert_key = null, postex_error = null
      where id = o.id;
      insert into order_events (order_id, status, note) values (o.id, o.status,
        'Booked on Run Courier · ' || (x->>'tracking_no') || coalesce(' (replaces ' || o.courier || ' ' || o.tracking_number || ')', ''));
      linked := linked + 1;
      select * into o from orders where id = o.id;
    end if;
    checked := checked + 1;

    new_status := case
      when s ~ 'cancel' then o.status -- a cancelled booking doesn't cancel the order (it may be re-booked)
      when s = 'delivered' then 'delivered'
      when s ~ '^(return|parcel return)|returned|refused|lost' then 'cancelled'
      when s in ('new booked', 'pick up in progress', '') then 'confirmed'
      else 'shipped' end;
    if o.status in ('delivered','cancelled')
       or array_position(array['pending','confirmed','shipped','delivered','cancelled'], new_status)
          <= array_position(array['pending','confirmed','shipped','delivered','cancelled'], o.status) then
      new_status := o.status;
    end if;
    fee := nullif(x->>'delivery_charges', '')::numeric;

    update orders set
      postex_status = case when s ~ '^(return|parcel return)|returned' then 'Returning: ' || st
                           when s ~ 'cancel' then 'Cancelled' else st end,
      postex_history = coalesce(postex_history, '{}'::jsonb) || jsonb_build_object('order', x, 'transactionFee', fee, 'transactionTax', 0),
      postex_synced_at = now(), postex_error = null, status = new_status
    where id = o.id;
    if new_status <> o.status then
      updated := updated + 1;
      insert into order_events (order_id, status, note) values (o.id, new_status, 'Run Courier: ' || st);
    end if;

    -- failed delivery attempt → Issues tab + phone alert (once per status change)
    if s in ('delivery unsuccessful', 're-attempt', 'shipper advice', 'refused to accept', 'hold for self collection') then
      k := 'rc|' || s || '|' || coalesce(x->>'status_date', '');
      if k is distinct from o.postex_alert_key then
        update orders set postex_alert_key = k, postex_attempt_reason = st,
          postex_attempt_at = coalesce((x->>'status_date')::timestamp at time zone 'Asia/Karachi', now()) where id = o.id;
        begin
          perform net.http_post(
            url := 'https://izvgbhubnvcyyqsugvzl.supabase.co/functions/v1/order-push',
            headers := jsonb_build_object('Content-Type','application/json','x-hook-secret',(select decrypted_secret from vault.decrypted_secrets where name='push_hook_secret')),
            body := jsonb_build_object('attempt_order_id', o.id), timeout_milliseconds := 8000);
        exception when others then null; end;
      end if;
    end if;
  end loop;
  return jsonb_build_object('checked', checked, 'updated', updated, 'linked', linked, 'errors', '[]'::jsonb);
end $$;

-- Routing: Lahore → Runzo, everything else → Run Courier (Trax). PostEx is no longer booked.
create or replace function public.postex_book_order(p_order_id uuid, p_city text default null, p_pickup_code text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o orders%rowtype;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  if o.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'This order is cancelled.'); end if;
  if o.tracking_number is not null and o.courier in ('PostEx','Runzo','Run Courier') and coalesce(o.postex_status,'') !~* '^cancel' then
    return jsonb_build_object('ok', false, 'error', 'Already booked on ' || o.courier || ' (' || o.tracking_number || ').');
  end if;
  if public.is_lahore(coalesce(p_city, o.city)) then return public.runzo_book_order(p_order_id); end if;
  return public.runcourier_book_order(p_order_id, p_city);
end $$;

create or replace function public.postex_cancel_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o orders%rowtype; res jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id;
  if not found then raise exception 'Order not found'; end if;
  if o.courier = 'Runzo' then return public.runzo_cancel_order(p_order_id); end if;
  if o.courier = 'Run Courier' then return public.runcourier_cancel_order(p_order_id); end if;
  if o.courier is distinct from 'PostEx' or o.tracking_number is null then
    return jsonb_build_object('ok', true, 'skipped', true);
  end if;
  res := private.postex_call('PUT', 'v1/cancel-order', jsonb_build_object('trackingNumber', o.tracking_number));
  if (res->>'status')::int = 200 and coalesce(res->'body'->>'statusCode', '200') = '200' then
    update orders set postex_status = 'Cancelled', postex_error = null, postex_synced_at = now() where id = p_order_id;
    return jsonb_build_object('ok', true);
  end if;
  update orders set postex_error = coalesce(res->'body'->>'statusMessage', left(res->>'body', 300)) where id = p_order_id;
  return jsonb_build_object('ok', false, 'error', 'PostEx: ' || coalesce(res->'body'->>'statusMessage', res->>'body'));
end $$;

revoke all on function public.runcourier_book_order(uuid, text), public.runcourier_cancel_order(uuid), public.runcourier_sync(),
  public.runcourier_refresh_cities() from public, anon;

select cron.schedule('runcourier-sync', '*/15 * * * *', $c$select public.runcourier_sync()$c$);
select cron.schedule('runcourier-cities', '27 3 * * *', $c$select public.runcourier_refresh_cities()$c$);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2026-12-07 (2): courier fallback inside Run Courier — Trax first, else Leopard, else TCS.
--   Trax    api_vendor '6|0'   cities: GetCitiesByApi {"api_id":6}                  service Overnight
--   Leopard api_vendor '38|11' cities: GetCitiesByApi {"api_id":38,"gateway_id":11} service Overnight
--   TCS     api_vendor '13|0'  cities: GetCitiesByApi {"api_id":13}                 service "TCS Overnight" (product Overnight)
-- runcourier_vendor_cities holds each courier's own spelling; runcourier_cities = union for the admin city picker.
-- Airway bill: https://portal.runcourier.com/invoicehtml.php?order_id=<run courier id>&booking=1 (works for hand bookings too;
-- the label_pdf link Run Courier returns is an empty stub). The RC id is postex_history->>'id' (API) or ->'order'->>'id' (sync).
-- Linking hand bookings now skips delivered orders (a stray booking must not relabel a delivered order).

create table if not exists public.runcourier_vendor_cities (
  vendor text not null,             -- trax | leopard | tcs
  name text not null,
  rc_id text,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (vendor, name)
);
alter table public.runcourier_vendor_cities enable row level security;
drop policy if exists "anyone reads runcourier vendor cities" on public.runcourier_vendor_cities;
create policy "anyone reads runcourier vendor cities" on public.runcourier_vendor_cities for select using (true);

create or replace function private.runcourier_vendor(p_vendor text)
returns jsonb language sql immutable as $$
  select case p_vendor
    when 'trax'    then '{"code":"6|0","title":"Trax","service":"Overnight","rank":1}'::jsonb
    when 'leopard' then '{"code":"38|11","title":"Leopard","service":"Overnight","rank":2}'::jsonb
    when 'tcs'     then '{"code":"13|0","title":"TCS","service":"TCS Overnight","rank":3}'::jsonb
  end
$$;

create or replace function public.runcourier_refresh_cities()
returns int language plpgsql security definer set search_path to 'public' as $$
declare res jsonb; v record; n int := 0; started timestamptz := clock_timestamp();
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  for v in select * from (values ('trax', '{"api_id":6}'::jsonb), ('leopard', '{"api_id":38,"gateway_id":11}'), ('tcs', '{"api_id":13}')) t(vendor, params) loop
    res := private.runcourier_call('GetCitiesByApi.php', v.params);
    if jsonb_array_length(coalesce(res->'body'->'data', '[]')) < 100 then continue; end if;  -- keep the old list on a bad answer
    insert into runcourier_vendor_cities (vendor, name, rc_id, active, updated_at)
    select distinct on (upper(trim(c->>'city_name'))) v.vendor, trim(c->>'city_name'), c->>'id', true, clock_timestamp()
    from jsonb_array_elements(res->'body'->'data') c where trim(coalesce(c->>'city_name','')) <> ''
    order by upper(trim(c->>'city_name'))
    on conflict (vendor, name) do update set rc_id = excluded.rc_id, active = true, updated_at = excluded.updated_at;
    update runcourier_vendor_cities set active = false where vendor = v.vendor and updated_at < started;
  end loop;
  -- picker list: one row per city (normalised), the best courier's spelling
  insert into runcourier_cities (name, rc_id, is_delivery, updated_at)
  select distinct on (regexp_replace(upper(name), '[^A-Z]', '', 'g')) name, rc_id, true, clock_timestamp()
  from runcourier_vendor_cities where active and regexp_replace(upper(name), '[^A-Z]', '', 'g') <> ''
  order by regexp_replace(upper(name), '[^A-Z]', '', 'g'), (private.runcourier_vendor(vendor)->>'rank')::int
  on conflict (name) do update set rc_id = excluded.rc_id, is_delivery = true, updated_at = excluded.updated_at;
  get diagnostics n = row_count;
  update runcourier_cities set is_delivery = false where updated_at < started;
  return n;
end $$;

-- best courier for a city: Trax, else Leopard, else TCS (exact spelling first, then ignoring spaces/punctuation)
create or replace function public.runcourier_pick(p_city text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select private.runcourier_vendor(vendor) || jsonb_build_object('vendor', vendor, 'city', name)
  from runcourier_vendor_cities
  where active and (upper(name) = upper(trim(p_city))
     or regexp_replace(upper(name), '[^A-Z]', '', 'g') = nullif(regexp_replace(upper(coalesce(p_city, '')), '[^A-Z]', '', 'g'), ''))
  order by (private.runcourier_vendor(vendor)->>'rank')::int, upper(name) = upper(trim(p_city)) desc, length(name)
  limit 1
$$;

create or replace function public.runcourier_match_city(p_city text)
returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select name from runcourier_cities where is_delivery and upper(name) = upper(trim(p_city)) limit 1),
    public.runcourier_pick(p_city)->>'city')
$$;

create or replace function public.runcourier_book_order(p_order_id uuid, p_city text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o orders%rowtype; pick jsonb; phone text; descr text; pcs int; res jsonb; tracking text; msg text; v_note text;
begin
  if not (public.is_admin() or session_user in ('postgres','supabase_admin')) then raise exception 'not allowed'; end if;
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status in ('cancelled', 'delivered') then return jsonb_build_object('ok', false, 'error', 'This order is ' || o.status || '.'); end if;
  if o.courier = 'Run Courier' and o.tracking_number is not null and coalesce(o.postex_status,'') !~* '^cancel' then
    return jsonb_build_object('ok', false, 'error', 'Already booked on Run Courier (' || o.tracking_number || ').');
  end if;

  -- Lahore never goes through Run Courier: booked directly on Runzo (owner's rule)
  if public.is_lahore(coalesce(p_city, o.city)) then return public.runzo_book_order(p_order_id); end if;
  pick := coalesce(public.runcourier_pick(p_city), public.runcourier_pick(o.city));
  if pick is null then
    return jsonb_build_object('ok', false, 'needs_city', true,
      'error', 'City "' || coalesce(p_city, o.city) || '" is not on the Trax, Leopard or TCS list. Pick the matching city.');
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
end $$;

revoke all on function public.runcourier_book_order(uuid, text) from public, anon;

-- 2026-12-08: owner wants Leopard first — Leopard → Trax → TCS (ranks only; runcourier_pick orders by rank).
-- The 12 confirmed Trax bookings not yet picked up were cancelled and rebooked on Leopard the same day.
create or replace function private.runcourier_vendor(p_vendor text) returns jsonb language sql immutable as $f$
  select case p_vendor
    when 'leopard' then '{"code":"38|11","title":"Leopard","service":"Overnight","rank":1}'::jsonb
    when 'trax'    then '{"code":"6|0","title":"Trax","service":"Overnight","rank":2}'::jsonb
    when 'tcs'     then '{"code":"13|0","title":"TCS","service":"TCS Overnight","rank":3}'::jsonb
  end
$f$;

-- 2026-12-09: Run Courier's server (LiteSpeed reCAPTCHA "Bot Verification", HTTP 403) started blocking our
-- database server (egress IP 13.193.86.234). Responses now go through private.runcourier_clean(), which turns that
-- page into a short readable message (the raw page also echoed our auth key in a form URL) and caps other non-JSON bodies.
create or replace function private.runcourier_clean(p_status int, p_content text) returns jsonb language sql immutable as $f$
  select jsonb_build_object('status', p_status, 'body',
    case when p_content ~* 'Bot Verification|lsrecaptcha' then jsonb_build_object('message', 'Run Courier is blocking our server with a robot check (bot verification) - book this order on the Run Courier portal for now')
         when p_status = 403 and p_content !~ '^\s*[\{\[]' then jsonb_build_object('message', 'Run Courier has blocked our server (403 Forbidden) - book this order on the Run Courier portal for now')
         when p_content ~ '^\s*[\{\[]' then p_content::jsonb else to_jsonb(left(p_content, 500)) end)
$f$;
-- (later the same day the captcha turned into a plain 403 Forbidden page — handled by the 403 branch above)
-- private.runcourier_call / private.runcourier_get: unchanged except they now `return private.runcourier_clean(r.status, r.content);`

-- 12 Dec 2026: runcourier_pick() also matches spelling variants, so Leopard isn't skipped for a spelling difference
-- (HC-WW94JZ "Liaquatpur" went to Trax "Liaquat Pur" although Leopard serves "Liaqatpur").
--   private.rc_key(text)  = upper, letters only
--   private.rc_skel(text) = first letter + consonants (no AEIOUYH), doubled letters collapsed
--   loose match = same skeleton (>= 5 letters) and keys differ by at most 1 letter in length
--   (keeps Kohat/Kota, Karianwala/Khurrianwala, Mansar Camp/Manshera camp apart).
-- Still ordered by vendor rank first (Leopard → Trax → TCS), then exact name, then exact key.

-- 16 Dec 2026: Run Courier put a LiteSpeed "Bot Verification" (reCAPTCHA) in front of portal.runcourier.com.
-- Our server gets 403 on invoicehtml.php AND on the /API/ endpoints (booking + sync), so the airway page
-- now falls back to iframes / "Open on Run Courier" links that load in the owner's own browser.
-- Until Run Courier whitelists us, book non-Lahore orders by hand on the portal (sync links them by order no.
-- once the API answers again).

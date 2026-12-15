-- Real profit (16 Dec 2026). One calculation used by the dashboard, the profit page and the
-- Sadqa tab, so every screen shows the same rupee amount.
--
--   delivered  = orders.status 'delivered'          -> revenue = orders.total (what the customer paid:
--                products − all discounts + any delivery fee charged), product cost = Σ unit_cost × qty
--   returned   = status 'cancelled' after the courier picked it up (tracking number and the courier
--                status is not a cancel / un-assign) -> no revenue, no product cost, courier fee still paid
--   cancelled before pickup -> nothing
--   on the way = pending / confirmed / packed / shipped -> not in profit yet (shown separately)
--   courier fee = the fee stored on the booking (Run Courier transactionFee, Runzo fee, PostEx
--                transaction + reversal fee + tax); if none was stored: PostEx 240, Run Courier 159, Runzo 144
--   ads        = Meta spend per Pakistan day from ad_spend_daily (synced hourly)
--   profit     = revenue − product cost − courier fees − ads

create or replace function public.order_courier_fee(o public.orders)
returns numeric language sql immutable set search_path = public as $$
  select case when x > 0 then x else case o.courier when 'Run Courier' then 159 when 'Runzo' then 144 else 240 end end
  from (select case when o.courier = 'Runzo'
      then coalesce(nullif(o.postex_history->>'fee', '')::numeric, 0)
      else coalesce(nullif(o.postex_history->>'transactionFee', '')::numeric, 0) + coalesce(nullif(o.postex_history->>'transactionTax', '')::numeric, 0)
         + coalesce(nullif(o.postex_history->>'reversalFee', '')::numeric, 0) + coalesce(nullif(o.postex_history->>'reversalTax', '')::numeric, 0)
    end x) f;
$$;

create or replace function public.order_fee_is_estimate(o public.orders)
returns boolean language sql immutable set search_path = public as $$
  select case when o.courier = 'Runzo' then coalesce(nullif(o.postex_history->>'fee', '')::numeric, 0) <= 0
    else coalesce(nullif(o.postex_history->>'transactionFee', '')::numeric, 0) + coalesce(nullif(o.postex_history->>'reversalFee', '')::numeric, 0) <= 0 end;
$$;

create or replace function public.order_outcome(o public.orders)
returns text language sql immutable set search_path = public as $$
  select case
    when o.status = 'delivered' then 'delivered'
    when o.status = 'cancelled' and coalesce(o.tracking_number, '') <> ''
         and coalesce(o.postex_status, '') !~* '^(cancel|un-assigned|unbooked)' then 'returned'
    when o.status = 'cancelled' then 'cancelled'
    else 'open' end;
$$;

create or replace function public.admin_profit(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  with o as (
    select x.*, order_outcome(x) outcome, order_courier_fee(x) fee, order_fee_is_estimate(x) est,
      (select coalesce(sum(i.unit_cost * i.quantity), 0) from order_items i where i.order_id = x.id) cost,
      (select count(*) from order_items i where i.order_id = x.id and i.unit_cost is null) no_cost
    from orders x where x.created_at >= p_from and x.created_at < p_to)
  select jsonb_build_object(
    'delivered_orders', count(*) filter (where outcome = 'delivered'),
    'revenue', coalesce(sum(total) filter (where outcome = 'delivered'), 0),
    'discounts', coalesce(sum(discount) filter (where outcome = 'delivered'), 0),
    'delivery_charged', coalesce(sum(shipping_fee) filter (where outcome = 'delivered'), 0),
    'product_cost', coalesce(sum(cost) filter (where outcome = 'delivered'), 0),
    'lines_without_cost', coalesce(sum(no_cost) filter (where outcome = 'delivered'), 0),
    'returned_orders', count(*) filter (where outcome = 'returned'),
    'returned_value', coalesce(sum(total) filter (where outcome = 'returned'), 0),
    'courier_delivered', coalesce(sum(fee) filter (where outcome = 'delivered'), 0),
    'courier_returned', coalesce(sum(fee) filter (where outcome = 'returned'), 0),
    'courier_estimated', coalesce(sum(fee) filter (where outcome in ('delivered', 'returned') and est), 0),
    'open_orders', count(*) filter (where outcome = 'open'),
    'open_value', coalesce(sum(total) filter (where outcome = 'open'), 0),
    'cancelled_orders', count(*) filter (where outcome = 'cancelled'),
    -- confirmed / packed / shipped (booked, not finished yet); pending is not counted
    'confirmed_orders', count(*) filter (where outcome = 'open' and status <> 'pending'),
    'confirmed_value', coalesce(sum(total) filter (where outcome = 'open' and status <> 'pending'), 0),
    'confirmed_gross', coalesce(sum(total - cost) filter (where outcome = 'open' and status <> 'pending'), 0),
    'confirmed_courier', coalesce(sum(fee) filter (where outcome = 'open' and status <> 'pending'), 0),
    'ads', (select coalesce(sum(spend), 0) from ad_spend_daily
            where day >= (p_from at time zone 'Asia/Karachi')::date and day < (p_to at time zone 'Asia/Karachi')::date))
  into r from o;
  -- delivery rate = delivered ÷ (delivered + returned) in this period, else all time, else 100%
  r := r || jsonb_build_object('delivery_rate', coalesce(
    nullif((r->>'delivered_orders')::numeric, 0) / nullif((r->>'delivered_orders')::numeric + (r->>'returned_orders')::numeric, 0),
    (select count(*) filter (where order_outcome(x) = 'delivered')::numeric
            / nullif(count(*) filter (where order_outcome(x) in ('delivered', 'returned')), 0) from orders x),
    1));
  r := r || jsonb_build_object('profit',
    (r->>'revenue')::numeric - (r->>'product_cost')::numeric - (r->>'courier_delivered')::numeric
    - (r->>'courier_returned')::numeric - (r->>'ads')::numeric);
  -- expected profit: every confirmed/packed/shipped order counted in full (as if delivered); when one is
  -- returned it drops out by itself (its sale and product cost leave, its courier fee stays)
  return r || jsonb_build_object('expected_profit', round(
    (r->>'profit')::numeric + (r->>'confirmed_gross')::numeric - (r->>'confirmed_courier')::numeric, 2));
end $$;

-- Real profit per Pakistan calendar month, for the Sadqa tab (4% of profit).
create or replace function public.admin_profit_monthly()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m date; out jsonb := '[]'; first date;
begin
  if not is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select date_trunc('month', least(
           coalesce((select min(created_at at time zone 'Asia/Karachi') from orders), now() at time zone 'Asia/Karachi'),
           coalesce((select min(day)::timestamp from ad_spend_daily), now() at time zone 'Asia/Karachi')))::date into first;
  m := first;
  while m <= (now() at time zone 'Asia/Karachi')::date loop
    out := out || jsonb_build_array(jsonb_build_object('month', to_char(m, 'YYYY-MM')) ||
      admin_profit((m::timestamp at time zone 'Asia/Karachi'), ((m + interval '1 month')::timestamp at time zone 'Asia/Karachi')));
    m := (m + interval '1 month')::date;
  end loop;
  return out;
end $$;

revoke all on function public.admin_profit(timestamptz, timestamptz), public.admin_profit_monthly() from public, anon;
grant execute on function public.admin_profit(timestamptz, timestamptz), public.admin_profit_monthly() to authenticated;

-- 16 Dec 2026: owner confirmed Run Courier and Runzo charge NO extra fee on a returned parcel,
-- so a return costs exactly one booking fee (Run Courier 159, Runzo 144) — as calculated above.

-- 16 Dec 2026: owner asked to count confirmed orders too. admin_profit adds confirmed_* (confirmed/
-- packed/shipped, not pending), delivery_rate and expected_profit = profit + rate × (their total −
-- product cost) − their courier fees. Real profit (and Sadqa) stay on finished orders only.

-- 16 Dec 2026 (later): owner wants confirmed orders counted in FULL, not at the delivery rate.
-- expected_profit = profit + Σ(total − product cost − courier fee) of confirmed/packed/shipped orders.

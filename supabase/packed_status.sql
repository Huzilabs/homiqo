-- 2026-12-07: new order status 'packed' between confirmed and shipped.
-- Owner marks orders Packed after packing; the courier sync moves them to Shipped once picked up.
-- Sync functions (postex_sync, runzo_sync, runcourier_sync) rank: pending, confirmed, packed, shipped, delivered, cancelled,
-- so "New Booked" (= confirmed) never pulls a packed order back.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status = any (array['pending','confirmed','packed','shipped','delivered','cancelled']));

-- patch the rank arrays / status lists in place
do $$
declare f record; def text; newdef text;
begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('postex_sync','runzo_sync','runcourier_sync','admin_delete_order','admin_update_order','admin_customers') loop
    def := pg_get_functiondef(f.oid);
    newdef := replace(def, 'array[''pending'',''confirmed'',''shipped''', 'array[''pending'',''confirmed'',''packed'',''shipped''');
    newdef := replace(newdef, 'o.status in (''pending'', ''confirmed'')', 'o.status in (''pending'', ''confirmed'', ''packed'')');
    newdef := replace(newdef, 'o.status not in (''pending'',''confirmed'')', 'o.status not in (''pending'',''confirmed'',''packed'')');
    newdef := replace(newdef, 'Only pending or confirmed orders can be edited', 'Only pending, confirmed or packed orders can be edited');
    newdef := replace(newdef, 'o.status in (''pending'',''confirmed'',''shipped'')', 'o.status in (''pending'',''confirmed'',''packed'',''shipped'')');
    if newdef <> def then execute newdef; end if;
  end loop;
end $$;

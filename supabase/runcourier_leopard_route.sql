-- 28-29 Dec 2026: Leopards via Run Courier books on api_vendor '28|1' ("RunCourier-leopard",
-- booking_api_id 17), confirmed by Run Courier. The old '38|11' ("RC-leopard") refuses every city
-- since 26 Dec ("does not service the selected destination city or service type").
-- City list (runcourier_vendor_cities, vendor 'leopard') is unchanged.
create or replace function private.runcourier_vendor(p_vendor text)
 returns jsonb
 language sql
 immutable
as $function$
  select case p_vendor
    when 'leopard' then '{"code":"28|1","title":"Leopard","service":"Overnight","rank":1}'::jsonb
    when 'trax'    then '{"code":"6|0","title":"Trax","service":"Overnight","rank":2}'::jsonb
    when 'tcs'     then '{"code":"13|0","title":"TCS","service":"TCS Overnight","rank":3}'::jsonb
  end
$function$;

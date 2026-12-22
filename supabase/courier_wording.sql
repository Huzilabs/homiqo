-- 22 Dec 2026: the customer-cancel note no longer says PostEx (orders now go by Run Courier / Runzo)
CREATE OR REPLACE FUNCTION public.customer_respond_order(p_order_number text, p_phone text, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orders%rowtype;
begin
  select * into o from orders
  where order_number = upper(trim(p_order_number))
    and right(regexp_replace(phone, '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  if not found then return jsonb_build_object('ok', false, 'error', 'Order not found'); end if;
  if o.status not in ('pending', 'confirmed') then return jsonb_build_object('ok', false, 'error', 'This order can no longer be changed online. Please call us.'); end if;
  if p_action = 'confirm' then
    update orders set customer_confirmed_at = coalesce(customer_confirmed_at, now()), customer_response = 'confirmed' where id = o.id;
    insert into order_events (order_id, status, note) values (o.id, o.status, 'Customer confirmed the order online');
  elsif p_action = 'cancel' then
    if o.status = 'pending' then
      update orders set status = 'cancelled', customer_response = 'cancelled' where id = o.id;
      update order_events set note = 'Cancelled by the customer online' where id = (select max(id) from order_events where order_id = o.id and status = 'cancelled');
    else
      update orders set customer_response = 'cancel_requested' where id = o.id;
      insert into order_events (order_id, status, note) values (o.id, o.status, 'Customer asked to cancel (already booked — cancel the courier booking)');
    end if;
  else
    return jsonb_build_object('ok', false, 'error', 'Unknown action');
  end if;
  -- push only for cancels: confirms now arrive as a WhatsApp message, and a push on every confirm
  -- doubled the notifications (Chrome started marking the site's notifications as spam)
  if p_action = 'cancel' then
    begin
      perform net.http_post(
        url := 'https://izvgbhubnvcyyqsugvzl.supabase.co/functions/v1/order-push',
        headers := jsonb_build_object('Content-Type','application/json','x-hook-secret',(select decrypted_secret from vault.decrypted_secrets where name='push_hook_secret')),
        body := jsonb_build_object('customer_response_order_id', o.id, 'action', p_action),
        timeout_milliseconds := 8000);
    exception when others then null;
    end;
  end if;
  return jsonb_build_object('ok', true, 'action', p_action, 'status', (select status from orders where id = o.id));
end $function$;

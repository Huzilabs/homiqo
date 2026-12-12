-- 12 Dec 2026: order numbers are now running numbers HC-500, HC-501, ... (owner's request).
-- Older orders keep their random 6-letter codes (e.g. HC-QVTRJ3).
create sequence if not exists public.order_number_seq start with 500 minvalue 500;
-- In public.place_order() the random-code loop was replaced by:
--   loop
--     v_number := 'HC-' || nextval('public.order_number_seq');
--     exit when not exists (select 1 from orders where order_number = v_number);
--   end loop;
-- Note: nextval is not rolled back, so a failed/test order skips a number. To restart: select setval('public.order_number_seq', 500, false);

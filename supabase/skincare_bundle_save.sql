-- 20 Dec 2026 (owner): skincare "Buy 2 of the same product" saves Rs 150, not Rs 300. Other categories stay at Rs 300.
-- place_order / admin_update_order read products.bundle_save, so no function change. Combos (bundle_save 0) unchanged.
-- New skincare products: set bundle_save = 150.
update public.products set bundle_save = 150 where category = 'Skincare' and components is null and bundle_save = 300;

-- 2026-11-30: new "Skincare" category with 5 products (price = MRP, stock 10 placeholder, Buy-2 saves Rs 100).
-- Buying prices in product_costs: Folli-Grow 360, Forsvar SPF100 321, Miracle Anti Melasma 417,
-- Miracle Anti Acne Face Wash 340, Ragazza Brightening Face Wash 340 (MRP 890 used; owner also mentioned 1090 / 417).
-- Images: public/products/{folli-grow-shampoo,forsvar-sunscreen-spf100,miracle-anti-melasma-cream,
--   miracle-anti-acne-face-wash,ragazza-brightening-face-wash}.jpg (cropped from the owner's photos).

-- 2026-11-30: two skincare combos (components = the single products, stock follows the lowest part):
--   sunblock-anti-melasma-cream-combo  Forsvar SPF100 + Miracle Anti Melasma   Rs 1,699 (parts 1,930) cost 738
--   acne-brightening-face-wash-combo   Miracle Anti Acne + Ragazza Brightening Rs 1,549 (parts 1,780) cost 680
-- Buying both parts separately gets the same combo price automatically (place_order combo logic).

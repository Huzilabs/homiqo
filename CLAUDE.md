# Homiqo — notes for Claude

Pakistani cash-on-delivery store **homiqoofficial.site** (Electric Coffee Beater, Portable Mesh Nebulizer, food choppers) + admin panel at `/admin` (installable phone app "Homiqo Admin").

## Working rules (from the owner)
- After every change: build/type-check, **commit and push to `main`** (Vercel auto-deploys from GitHub `Huzilabs/homiqo`). No need to ask first.
- Owner writes short, informal messages, often with screenshots. WhatsApp order screenshots = "create this order" (usually mark **Confirmed**; then they book PostEx themselves).
- Customer-facing WhatsApp text is Roman Urdu; admin UI is English.
- Ask before spending money or changing ad budgets / pausing ads; reading data is fine.

## Stack
- Next.js 15 App Router + Tailwind, TypeScript (`npx tsc --noEmit -p .`). Store pages in `app/(store)`, admin in `app/admin/(panel)`, admin components in `components/admin`.
- **Supabase** project `izvgbhubnvcyyqsugvzl` in org `scxvmhhtvoexltgfhnce` (Mumbai; moved here 14 Dec 2026 after the old project `pzekxtnuucfufhntstrp` was blocked for egress — the Supabase MCP may only reach the old org, so use the Management API `POST /v1/projects/{ref}/database/query` with a personal access token). Business logic lives in SQL functions: `place_order`, `admin_update_order`, `admin_delete_order`, `postex_*` (book/cancel/sync), `submit_review`, `submit_open_review`, `start_flash_offer`, `save_checkout_lead`. SQL change notes are kept in `supabase/*.sql` (record every DB change there).
- Secrets are in Supabase Vault (e.g. `meta_ads_token`, PostEx) and Vercel env — never commit them.
- **Run Courier** (portal.runcourier.com, since 7 Dec 2026) books every non-Lahore order: confirming (or marking Packed) calls `postex_book_order` → `runcourier_book_order`, which picks **Leopard** (`38|11`) first (owner's choice since 8 Dec 2026), else **Trax** (`6|0`), else **TCS** (`13|0`, service "TCS Overnight") by the city lists in `runcourier_vendor_cities` (`runcourier_pick(city)`). `courier = 'Run Courier'`, reuses the `postex_*` columns; `postex_history->>'vendor'` = Trax/Leopard/TCS. Picker list `runcourier_cities`. `runcourier_sync` every 15 min (also links bookings made by hand on the portal via order number). Airway bills: Run Courier's `invoicehtml.php?order_id=<RC id>&booking=1` combined by `/api/admin/orders/runcourier-airway` (their `label_pdf` is an empty stub). Key in vault `runcourier_auth_key`; notes in `supabase/runcourier.sql`. CancelOrder is GET-only; other endpoints POST JSON.
- **PostEx**: no longer booked; old parcels still sync (`postex_sync`) and keep their fees on the profit page.
- **Runzo** courier for **Lahore** orders (city starts with Lahore): `postex_book_order` hands them to `runzo_book_order` (overnight service; Same Day is off on the account). Key in vault `runzo_api_key`; `runzo_sync` every 15 min; notes in `supabase/runzo.sql`. Runzo orders have `courier = 'Runzo'` and reuse the `postex_*` columns.
- Push notifications: `orders_push_notify` trigger → edge function `order-push` → Web Push; service worker `public/admin-sw.js`.

## Orders
- Order numbers: HC-500, HC-501, … from `order_number_seq` (since 12 Dec 2026; older orders have random 6-letter codes). Notes: `supabase/order_numbers.sql`.
- `orders.status`: pending → confirmed (booked with the courier) → packed (owner packed it) → shipped (courier picked up, set by sync) → delivered / cancelled. Notes: `supabase/packed_status.sql`.
- `orders.source`: website | whatsapp | abandoned. `offer_discount > 0` = Meta-offer customer.
- `orders.call_status` (website-only): no_answer, whatsapp_sent, address_pending.
- **Never put internal info (WhatsApp/Meta ad source, "resend of") in `orders.notes`** — notes print on the courier airway bill. Put it in `order_events`. (`rider_note()` strips known tags as a safety net.)
- Creating an order by SQL: `select place_order(customer jsonb, items jsonb)`, then in a **separate** statement set `status='confirmed'`, `source='whatsapp'` and insert an `order_events` note. Check the phone for an existing order first (duplicates happened). Match the city to `postex_cities`.
- **Vercel free plan: 10 GB/month Fast Origin Transfer** (every page built on the server counts). Order changes do NOT rebuild the store any more: `lib/store-refresh.ts` refreshes the cached pages only when a product of the order drops to ≤5 stock; store pages otherwise refresh every 3 h (`revalidate = 10800`) or when a product is saved. Keep admin queries to the columns a page needs (e.g. no `postex_history` on the board).
- Admin links use `components/admin/AdminLink` (no prefetch — saves Vercel CPU). Board columns load 25 orders each (`n_<status>` param, more on scroll). "Sync couriers" calls the `*_sync` RPCs from the browser (`lib/courier-sync.ts`), no Vercel route.
- Delivery-guide WhatsApp message: `lib/delivery-guide.ts` (popup after a single confirm, not bulk).
- **Customer location (17 Dec 2026, fewer returns)**: optional "📍 Apni current location add karein" under the address on the order sheet + /checkout (`components/ShareLocation.tsx`, lazy-loaded with the form; browser geolocation only on tap) → hidden inputs `geo_lat/geo_lng/geo_accuracy` → `place_order` saves them (Pakistan box, accuracy < 5000 m) in `orders.geo_*`; leads keep it (`save_checkout_lead`). Soft address hint (no house # / gali / landmark) stops the order **once** at most. Admin: "📍 Map" + Copy location (board card + order page), "Find area" = one OpenStreetMap lookup on click (admin only) cached in `geo_address`; "Ask for location" WhatsApp button → customer's order page `?loc=1` → one tap → rpc `customer_share_location`. Never put the location in `orders.notes` (airway bill); Run Courier's CreateOrder has no coordinate field. Notes: `supabase/order_location.sql`.
- **Return-risk badge**: `order_risk_flags(uuid[])` → flags (refused_before, blocked, duplicate, short_address, vague_address, risky_city, many_orders) → `riskLevel()` in `components/admin/OrderBadges.tsx` (🔴 high / 🟠 check), shown on board cards, list and order page for pending/confirmed orders.

## Marketing
- Meta ad account **1469400392041921** (PKR). Meta Ads connector (mcp.facebook.com/ads) may be connected; otherwise read Graph API via SQL `http_get` with the vault token.
- Live campaigns: "Coffee Beater & Milk Frother | Sales | 3 Ad Sets | Rs 800 each" and "Nebulizer | Sales | 3 Ad Sets | 13 Nov" (only Ad Set 3 Broad active).
- Meta-ad visitors get a popup after 10 s: extra **5%** off if they order within 2 min (`FLASH_OFFER` in `lib/config.ts`, DB `place_order` uses 0.05). Test link: `/product/<slug>?offer=test`.
- Buy now = order form sheet on the product page (won the A/B test; `lib/ab.ts`).
- Site analytics: browser → Supabase rpc `track_event` (no Vercel function; `supabase/track_event.sql`) → `analytics_events` table (pageview, view_item, begin_checkout, purchase, engaged_10s, scroll_50, video_play, checkout_error).

## Local testing
- A mock Supabase + `next start -p 3100` setup was used for screenshots (Playwright, Chromium preinstalled). Don't commit screenshots.
- **Product media lives on Vercel, not Supabase Storage**: `public/media/img/*.webp` and `public/media/video/*.mp4` (videos compressed to ~1–3 MB, 540–720p, faststart). Serving media from the free Supabase project used up its 5 GB egress quota and blocked the whole store (14 Dec 2026). Add new product videos here (compressed), not through the admin upload, which still stores in the `product-media` bucket.
- Folli-Grow campaign `52559539535774` (3 ad sets × 3 ads, Rs 700 each, from 15 Dec 00:10 PKT) — IDs in `supabase/meta-campaigns.sql`. The vault Meta token can't create creatives (dev-mode app); use the Meta Ads connector. The `vegetable-chopper-16-in-1` video is still on the old blocked storage (no local original found).
- **Partner portal** `/partner` (read-only, category-limited): Skincare supplier logs in at `/admin/login` with `skincare@homiqoofficial.site` and lands on `/partner` (overview/analytics, orders, abandoned). Partners are rows in `partners` (user_id, category), not admins; data only via SECURITY DEFINER RPCs `partner_summary/orders/leads` scoped by `partner_scope()`. Admins see it from the nav ("Skincare partner view"). Notes: `supabase/partner_portal.sql`.
- **Real profit** = delivered orders' `total` (after discounts) − product cost − courier fees of delivered **and returned** parcels − Meta ads (`ad_spend_daily`), over Pakistan calendar days. One SQL source: `admin_profit(from,to)` / `admin_profit_monthly()` (`supabase/real_profit.sql`), used by the dashboard, `/admin/profit` totals and `/admin/sadqa` (4% of all-time real profit). Orders on the way are not counted until delivered/returned.

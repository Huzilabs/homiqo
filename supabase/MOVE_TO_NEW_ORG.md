# Moving the store to a new Supabase organization (Dec 2026)

## Why
14 Dec 2026: old project `pzekxtnuucfufhntstrp` ("Home", org "Huzilabs's Org" `yavfebjtweigpelogkmb`, free plan)
was restricted with `exceed_cached_egress_quota`. The REST API, auth and storage all return 402, so admin login and
website orders fail. The cause is product videos (26 mp4, 132 MB) and PNGs served from the `product-media` bucket to ad traffic.
The free quota is per organization and resets around the 5th of each month.

## State
- The old project's database can still be read and written through the Supabase Management API / MCP `execute_sql`.
  Storage files can't be downloaded (402).
- "Huzilabs's Project" (`loupqrjrhmegdljhmfkp`) was paused to free a free-project slot.
- New free org created by the owner: `scxvmhhtvoexltgfhnce` (empty, no project yet).
- The Supabase MCP connector is authorized only for the old org. Use a personal access token
  (environment Network secret for host `api.supabase.com`) with the Management API from the container:
  - `POST https://api.supabase.com/v1/projects` with `{"name":"Homiqo","organization_id":"scxvmhhtvoexltgfhnce","region":"ap-south-1","db_pass":<random>}`
  - `POST /v1/projects/{ref}/database/query` with `{"query":"..."}` runs SQL on either project
  - `GET /v1/projects/{ref}/api-keys` for the anon and service_role keys
- No direct Postgres (5432) from the container. Move data through the query API and write results to files,
  not into the chat context.

## Steps
1. Create the new project (Mumbai `ap-south-1`) and wait for ACTIVE_HEALTHY.
2. Enable extensions the old DB uses (`select extname from pg_extension`): pg_cron, pg_net, http, pgcrypto, etc.
3. Schema: build DDL from the old catalog (tables/columns/defaults/constraints, sequences incl. `order_number_seq`
   current value, indexes, views, `public`+`private` functions via `pg_get_functiondef`, triggers, RLS policies,
   grants, storage buckets + policies) and run it on the new project. `supabase/*.sql` are change notes and may be incomplete.
4. Data: copy every table in `public` (analytics_events is about 38k rows / 15 MB, so do it in chunks), keeping ids and setting sequences.
5. auth: copy `auth.users` + `auth.identities` rows (keeps the admin email/password hash) and the `public.admins` table.
6. Vault secrets (`vault.decrypted_secrets`: meta_ads_token, runcourier_auth_key, runzo_api_key, PostEx, push keys…):
   re-create with `vault.create_secret`. Never print the values.
7. pg_cron jobs (`cron.job`): runcourier_sync, runzo_sync, postex_sync etc. Re-create them, fixing any URLs that contain the old project ref.
8. Edge functions (`order-push`, etc.): redeploy to the new project. Search the DB for URLs containing the old ref
   (trigger `orders_push_notify`) and point them at the new ref.
9. Media: images/videos can't be downloaded from the old storage. Recover images from the site's
   `/_next/image?url=...` cache where possible. Ask the owner for the original videos and compress them (ffmpeg, about 1–2 MB).
   Host them on Vercel (`public/media/...`) or Cloudflare R2, not Supabase storage, and update `products.images/videos` URLs.
10. Vercel env (project homiqo): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
    (check `filter_project_envs` for the exact names). Update, redeploy, and test an order plus the admin login.
11. Update CLAUDE.md (project ref) and remove this file.

## Also pending from the old chat
- Folli-Grow Meta campaign `52559236125574` with 3 empty ad sets (`52559236365574`, `52559236377774`, `52559236381974`).
  Creatives and ads still need making. The Meta API token's app is in development mode and can't create creatives;
  the owner must reconnect the Meta Ads connector. Copy and IDs are in `supabase/meta-campaigns.sql`.

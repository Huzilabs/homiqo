-- Meta Graph API writes from SQL (13 Dec 2026)
-- private.meta_post(path, params jsonb): POSTs form-urlencoded to
-- https://graph.facebook.com/v21.0/<path> with the vault token meta_ads_token.
-- Returns {status, body}. Revoked from public/anon/authenticated.
--
-- Limits of the token's app (it is in development mode):
--   * campaigns, ad sets and video uploads (advideos) work
--   * targeting.subscriber_universe (WhatsApp subscribers) is refused -> leave it out
--   * ad creatives are refused ("created by an app that is in development mode")
--     -> make creatives/ads in Ads Manager or via the Meta Ads connector.
--
-- Folli-Grow campaign (built 13 Dec 2026, starts 15 Dec 2026 00:10 PKT):
--   campaign 52559236125574  "Folli-Grow Shampoo | Sales | 3 Ad Sets | Rs 700 each | 15 Dec"
--   ad set 1 52559236365574  Detailed Targeting (18-55, hair care/shampoo/cosmetics interests)
--   ad set 2 52559236377774  Advantage+ Audience
--   ad set 3 52559236381974  Broad (18-65)
--   each daily_budget 70000 (= Rs 700), OFFSITE_CONVERSIONS on pixel PURCHASE
--   Meta videos: 1695334465331250 (v1), 1760058932202006 (v2)
--   Ad media in storage: product-media/ads/folli-grow-{v1.mp4,v2.mp4,square.jpg,banner.jpg}
--
-- 14 Dec 2026, 22:51 PKT: the owner archived campaign 52559236125574 in Ads Manager
-- (it had no ads). Rebuilt the same night as v2 (same settings; no WhatsApp
-- subscriber_universe because the token can't set it):
--   campaign 52559539535774  "Folli-Grow Shampoo | Sales | 3 Ad Sets | Rs 700 each | 15 Dec v2"
--   ad set 1 52559539568574  Detailed Targeting   ad set 2 52559539597774  Advantage+
--   ad set 3 52559539632974  Broad    (each Rs 700/day, start 2026-12-15 00:10 PKT)
--   creatives (Meta Ads connector; 5 primary texts / 5 headlines / 5 descriptions, SHOP_NOW,
--   WhatsApp wa.link/4pye79 in every primary text, image = /products/folli-grow-shampoo-hd.jpg):
--     1778659386942300 Video 1, 2049635122384472 Video 2, 1624862009665415 Image
--   ads: Detailed 52559539761774 / 52559539761974 / 52559539780974
--        Advantage+ 52559539781174 / 52559539796774 / 52559539816574
--        Broad 52559539816774 / 52559539833574 / 52559539836374
--   15 Dec 17:25 PKT: owner asked for all-new text with NO price. New creatives
--   (5 primary texts / 5 headlines / 5 descriptions, no Rs amount), swapped on all 9 ads:
--     1470736098443732 Video 1, 1159252303694608 Video 2, 1134926252687553 Image
--   (campaign + ad sets were paused by the owner at 01:54 PKT on 15 Dec; left paused)
--   15 Dec evening: v3 creatives (emoji headlines/descriptions, third-person primary texts,
--   no price, no "free delivery" since Skincare pays Rs 250):
--     2620721148449953 Video 1, 1169672685991554 Video 2, 1805801637146969 Image
--   Published on the Detailed ad set's 3 ads only. The Advantage+ (52559539597774) and
--   Broad (52559539632974) ad sets have a staged targeting edit adding the WhatsApp
--   subscriber pool "Homiqo" (1928779664751667); Meta blocks publishing their ads with
--   "Messaging Customer Base Access Denied" (4017143). Owner said remove it: re-staged both
--   ad sets' targeting without subscriber_universe and published all 6 ads -> all 9 ads now
--   on v3 (verified). Graph still shows messaging_customer_base_for_whatsapp on the two ad
--   sets (Meta seems to attach it itself); it no longer blocks publishing.

create or replace function private.meta_post(p_path text, p_params jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare k text; body text; r extensions.http_response;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'meta_ads_token';
  select string_agg(key || '=' || extensions.urlencode(case when jsonb_typeof(value) = 'string' then value #>> '{}' else value::text end), '&')
    into body from jsonb_each(p_params || jsonb_build_object('access_token', k));
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '120');
  r := extensions.http(('POST', 'https://graph.facebook.com/v21.0/' || p_path, null, 'application/x-www-form-urlencoded', body)::extensions.http_request);
  return jsonb_build_object('status', r.status, 'body', case when left(r.content,1) in ('{','[') then r.content::jsonb else to_jsonb(left(r.content, 500)) end);
end $function$;
revoke all on function private.meta_post(text, jsonb) from public, anon, authenticated;

-- Nebulizer campaign #2, 29 Dec 2026 01:40 PKT (ABO, 3 x Rs 700/day, Sales, pixel 1461422069206467 PURCHASE)
-- Campaign 52563507505174 "Nebulizer | Sales | 3 Ad Sets | Rs 700 each | 29 Dec"
--   Ad Set 1 Detailed (parenting/childcare/baby food, healthcare industry, pharmacy, pulmonology; 22-55; A+A off) 52563507517974
--   Ad Set 2 Advantage+ Audience (suggestion 22-55)                                                    52563507542374
--   Ad Set 3 Broad (PK 18-65, A+A off)                                                                 52563507543374
-- Creatives (same 5 texts / 5 headlines / 5 descriptions, WhatsApp wa.link/tosfij, SHOP_NOW, display homiqoofficial.site, utm url_tags):
--   Video 4 Unboxing 1225797873206696 | Video 5 Demo 1210030944799197 | Video 6 Baby Winter 1217156790643435
-- Ads: AS1 52563507735974 / 52563507735774 / 52563507739774; AS2 52563507739974 / 52563507746374 / 52563507748374;
--      AS3 52563507748174 / 52563507748774 / 52563507748974
-- Old Nebulizer campaign 52554586595774 was already paused when this one was built.
-- 28 Dec update (owner: remove price from all text): new no-price creatives
--   Video 4 1728756035508702 | Video 5 1224601247166558 | Video 6 1800165688781830 (swapped onto AS1 + AS2 ads)
--   Old Broad ad set 52563507543374 PAUSED (Meta refused the creative swap there: "Messaging Customer Base Access Denied")
--   New Broad ad set 52563511881774 "Ad Set 3 | Broad (Nebulizer) | PK v2" (same targeting, Rs 700) ads 52563511896974 / 52563511896774 / 52563511904574
--   Leftover unpublished drafts in the old Broad ad set (3 creative swaps + 3 "v2" ads 52563511807774/807974/808374) can be discarded in Ads Manager.
-- 28 Dec (owner: emojis in headlines + descriptions too): v3 creatives V4 2841873249561720 | V5 3814685645358651 | V6 1825796665390290
--   Live on AS1 + AS2 (6 ads). Broad v2 ads stay on the no-price v2 creatives: Meta refuses any edit there via the API
--   ("Messaging Customer Base Access Denied"); the v3 swap is left staged as a draft on those 3 ads for Ads Manager.
-- 28 Dec: Nebulizer RETARGETING campaign 52563527625974 "Nebulizer | Retargeting | Winning Video 3 | Rs 300" (Sales, CBO Rs 300/day, Purchase)
--   Ad set 52563527633174: PK, Advantage+ audience OFF; include RT Website visitors 30d 52550733639974, RT Checkout 14d 52550536581374,
--   RT FB Page engagers 60d 52550147696774, RT IG engagers 60d 52550147713174; exclude EX Purchasers 30d 52550727932174.
--   Ad 52563527634774 = the winning Video 3 post 1396317066896934_122121127131511206 (old campaign 52554586595774, ~Rs 55k spent, ROAS 3.3-4.1).
--   Note: a Nebulizer-page URL audience (52563527603974) is BLOCKED by Meta as health data -> can't retarget by product page.
-- 28 Dec (owner: "you dont give headlines"): RT ad 52563527634774 now uses creative 1810912916875186 =
--   Video 3 (1539110411383677) + 5 primary texts + 5 emoji headlines + 5 emoji descriptions, WhatsApp wa.link/tosfij, no price,
--   "FREE delivery" claim dropped. (Was the boosted post 1396317066896934_122121127131511206, which carries only 1 headline.)

-- Toothbrush X-3 campaign, built 1 Jan 2027 (ABO, 3 x Rs 700/day, Sales, pixel 1461422069206467 PURCHASE, starts 2 Jan 00:10 PKT)
-- Campaign 52564390983374 "Toothbrush X-3 | Sales | 3 Ad Sets | Rs 700 each | 2 Jan"
--   AS1 Detailed 52564390990574: PK 20-50, A+A off; interests electric toothbrush 6002959320320, toothbrush 6004175997295,
--       Oral-B 6003584428038, Colgate toothpaste 6003161786033, Sensodyne 6003287355000, Mouthwash 6003379757181,
--       Personal care (toiletries) 6003135449040, Daraz Online Shopping 429633153865508
--   AS2 Advantage+ 52564390991174: PK, A+A on, age suggestion 20-50
--   AS3 Broad 52564390991374: PK 18-65, A+A off
-- Media: public/media/ads/toothbrush-ad-video-1.mp4 (owner's UGC video + end card) -> video 1212090467926678,
--        toothbrush-ad-video-2.mp4 (starts at the box reveal, skips the stained-teeth shot, free-delivery banner + end card) -> 1183161154461593,
--        toothbrush-ad-image.jpg (logo + FREE DELIVERY ALL OVER PAKISTAN) -> hash 77e0d1289b1caa1a9d0466a4ee439bb7
-- Creatives (same 5 primary / 5 headlines / 5 descriptions, emojis, no price, WhatsApp wa.link/0f2mbu, SHOP_NOW,
--   display homiqoofficial.site, url_tags utm_source=facebook&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_adset={{adset.name}}&utm_content={{ad.name}}&hq_as={{adset.id}}):
--   Video 1 1233882549600473 | Video 2 1859664818573645 | Image 2472379776912512
-- Ads: AS1 52564391052574 / 52564391052774 / 52564391054574; AS2 52564391054774 / 52564391055574 / 52564391056174;
--      AS3 52564391056374 / 52564391056574 / 52564391056774  (published; in review on 1 Jan)

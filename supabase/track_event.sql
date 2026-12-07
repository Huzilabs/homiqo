-- 2026-12-07: visitor tracking goes straight from the browser to Supabase (no Vercel function → saves Active CPU on the free plan).
-- lib/visits.ts POSTs {p: payload} to /rest/v1/rpc/track_event with the anon key. Same validation as the old /api/track route
-- (kept for a while for pages cached with the old script). Country from Cloudflare's cf-ipcountry header, device from user-agent.
create or replace function public.track_event(p jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare h jsonb; ua text; t text := p->>'type'; path text := left(nullif(p->>'path', ''), 300);
begin
  if t is null or t not in ('pageview','view_item','add_to_cart','begin_checkout','purchase','engaged_10s','engaged_30s','scroll_50','video_play','checkout_error') then return; end if;
  if coalesce(p->>'vid', '') = '' or coalesce(p->>'sid', '') = '' or path like '/admin%' then return; end if;
  begin h := current_setting('request.headers', true)::jsonb; exception when others then h := '{}'; end;
  ua := coalesce(h->>'user-agent', '');
  if ua ~* 'bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|pingdom|monitor' then return; end if;
  insert into analytics_events (type, visitor_id, session_id, path, product_id, referrer, utm_source, utm_medium, utm_campaign, device, country, value, label)
  values (t, left(p->>'vid', 64), left(p->>'sid', 64), path,
    case when p->>'pid' ~* '^[0-9a-f-]{36}$' then (p->>'pid')::uuid end,
    left(nullif(p->>'ref', ''), 300), left(nullif(p->>'us', ''), 100), left(nullif(p->>'um', ''), 100), left(nullif(p->>'uc', ''), 150),
    case when ua ~* 'ipad|tablet' then 'tablet' when ua ~* 'mobi|android|iphone' then 'mobile' else 'desktop' end,
    nullif(upper(left(coalesce(h->>'cf-ipcountry', h->>'x-country', p->>'cc', ''), 2)), ''),
    case when jsonb_typeof(p->'val') = 'number' then (p->>'val')::numeric end,
    left(nullif(p->>'label', ''), 200));
end $$;
revoke all on function public.track_event(jsonb) from public;
grant execute on function public.track_event(jsonb) to anon, authenticated;

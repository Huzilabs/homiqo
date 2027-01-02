-- 2 Jan 2027: admin Marketing page reads Meta Ads insights through the DB (the token stays in the vault;
-- no META_ACCESS_TOKEN env var on Cloudflare needed). Admin only. Ad account 1469400392041921.
create or replace function public.admin_meta_insights(p_params jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare
  v_url text := 'https://graph.facebook.com/v21.0/act_1469400392041921/insights?access_token='
    || (select decrypted_secret from vault.decrypted_secrets where name = 'meta_ads_token');
  k text; v text; r record; out jsonb; rows jsonb := '[]'::jsonb; n int := 0;
begin
  if not (public.is_admin() or session_user in ('postgres', 'supabase_admin')) then raise exception 'not allowed'; end if;
  for k, v in select * from jsonb_each_text(p_params) loop
    if k not in ('fields', 'time_range', 'level', 'time_increment', 'limit') then continue; end if;
    v_url := v_url || '&' || k || '=' || replace(replace(replace(replace(v, '{', '%7B'), '}', '%7D'), '"', '%22'), ',', '%2C');
  end loop;
  loop
    select status, content into r from extensions.http_get(v_url);
    out := r.content::jsonb;
    if out ? 'error' then return jsonb_build_object('error', out->'error'->>'message'); end if;
    rows := rows || coalesce(out->'data', '[]'::jsonb);
    v_url := out->'paging'->>'next';
    n := n + 1;
    exit when v_url is null or n >= 10;
  end loop;
  return jsonb_build_object('data', rows);
end $function$;
revoke all on function public.admin_meta_insights(jsonb) from public, anon;
grant execute on function public.admin_meta_insights(jsonb) to authenticated;

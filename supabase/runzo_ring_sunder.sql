-- 2027-01-01: Runzo area widened on the Raiwind Road side to take in Sunder Industrial Estate and Bhai Kot
-- (owner, after HC-843 at 31.3044, 74.1708 went to Run Courier). Keep lib/courier.ts RUNZO_RING in step.

CREATE OR REPLACE FUNCTION public.runzo_zone(p_city text, p_address text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare
  ring double precision[][] := array[
    [31.735, 74.275],  -- Kala Shah Kaku
    [31.605, 74.505],  -- Batapur / Jallo Mor
    [31.455, 74.545],  -- east of DHA Ph 7-8
    [31.400, 74.470],  -- Bedian Rd
    [31.355, 74.375],  -- Rashid Latif, Ferozepur Rd
    [31.295, 74.200],  -- Bahria Orchard, Raiwind Rd
    [31.285, 74.150],  -- Sunder Industrial Estate / Bhai Kot, Sundar-Raiwind Rd (owner 1 Jan 2027)
    [31.383, 74.145],  -- Bahria Town / Maraka, Multan Rd
    [31.640, 74.230]]; -- Al Rehman Garden Ph 1-2, Shahdara
  n int := array_length(ring, 1); i int; j int; inside boolean := false;
begin
  -- owner 24 Dec 2026: every Faisalabad order goes to Runzo directly (if Runzo itself says outside → Leopards)
  if public.is_faisalabad(p_city) then return true; end if;
  if not public.is_lahore(p_city) then return false; end if;
  if lower(coalesce(p_address, '')) ~ '\m(muridke|sheikhupura|sheikupura|shekhupura|sharaqpur|sharakpur|kasur|qasur|pattoki|chunian|manga mandi|waga|wagah|wagha|jamber|bhai pheru|phool ?nagar|kot radha kishan|nankana|narang mandi|lalyani|raiwind)\M(?!\s*(road|rd)\M)' then
    return false;
  end if;
  if p_lat is null or p_lng is null then return true; end if;
  j := n;
  for i in 1..n loop
    if ((ring[i][1] > p_lat) <> (ring[j][1] > p_lat))
       and p_lng < (ring[j][2] - ring[i][2]) * (p_lat - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][2] then
      inside := not inside;
    end if;
    j := i;
  end loop;
  return inside;
end $function$;

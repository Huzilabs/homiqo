-- 14 Dec 2026: city matching for Run Courier. Leopard's list cuts names at 15 characters and spells some towns
-- differently (Satiyana, Laliyan), so those orders fell through to Trax/TCS. Checked against every order city and
-- every courier city name: 22 picks change, all correct spellings; Petaro/Pithoro and Rojhan/Rajana stay apart.
create or replace function public.runcourier_pick(p_city text) returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select private.runcourier_vendor(vendor) || jsonb_build_object('vendor', vendor, 'city', name)
  from runcourier_vendor_cities
  where active and (upper(name) = upper(trim(p_city))
     or private.rc_key(name) = nullif(private.rc_key(p_city), '')
     or (length(private.rc_skel(p_city)) >= 5 and private.rc_skel(name) = private.rc_skel(p_city)
         and abs(length(private.rc_key(name)) - length(private.rc_key(p_city))) <= 1)
     -- Leopard's city list cuts names at 15 characters ("Dera murad jama" = Dera Murad Jamali)
     or (vendor = 'leopard' and length(name) = 15 and length(private.rc_key(name)) >= 10
         and private.rc_key(p_city) like private.rc_key(name) || '%')
     -- short spelling variants (Satiana = Satiyana, Lalian = Laliyan): same consonant skeleton,
     -- length within 1, same first two and last letter (keeps Petaro ≠ Pithoro, Rojhan ≠ Rajana)
     or (length(private.rc_skel(p_city)) between 3 and 4 and length(private.rc_key(p_city)) >= 6
         and private.rc_skel(name) = private.rc_skel(p_city)
         and abs(length(private.rc_key(name)) - length(private.rc_key(p_city))) <= 1
         and right(private.rc_key(name), 1) = right(private.rc_key(p_city), 1)
         and left(private.rc_key(name), 2) = left(private.rc_key(p_city), 2)))
  order by (private.runcourier_vendor(vendor)->>'rank')::int,
           upper(name) = upper(trim(p_city)) desc, private.rc_key(name) = private.rc_key(p_city) desc, length(name)
  limit 1
$f$;

-- 18 Dec 2026: doubled letters count as one (Leopard spells Buner "Bunner", so HC-574 went to TCS). Both names need
-- 5+ letters. Checked against every order city and courier city name: 7 spellings change (Buner, Darora, Ellah Abbad,
-- Jhudo, Mitthi, Wagan). This replaces the version above.
CREATE OR REPLACE FUNCTION public.runcourier_pick(p_city text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select private.runcourier_vendor(vendor) || jsonb_build_object('vendor', vendor, 'city', name)
  from runcourier_vendor_cities
  where active and (upper(name) = upper(trim(p_city))
     or private.rc_key(name) = nullif(private.rc_key(p_city), '')
     or (length(private.rc_skel(p_city)) >= 5 and private.rc_skel(name) = private.rc_skel(p_city)
         and abs(length(private.rc_key(name)) - length(private.rc_key(p_city))) <= 1)
     -- Leopard's city list cuts names at 15 characters ("Dera murad jama" = Dera Murad Jamali)
     or (vendor = 'leopard' and length(name) = 15 and length(private.rc_key(name)) >= 10
         and private.rc_key(p_city) like private.rc_key(name) || '%')
     -- short spelling variants (Satiana = Satiyana, Lalian = Laliyan): same consonant skeleton,
     -- length within 1, same first two and last letter (keeps Petaro ≠ Pithoro, Rojhan ≠ Rajana)
     or (length(private.rc_skel(p_city)) between 3 and 4 and length(private.rc_key(p_city)) >= 6
         and private.rc_skel(name) = private.rc_skel(p_city)
         and abs(length(private.rc_key(name)) - length(private.rc_key(p_city))) <= 1
         and right(private.rc_key(name), 1) = right(private.rc_key(p_city), 1)
         and left(private.rc_key(name), 2) = left(private.rc_key(p_city), 2))
     -- doubled letters (Buner = Bunner, Mitthi = Mithi); both names 5+ letters (keeps Thul ≠ Thull, Halla ≠ Hala)
     or (least(length(private.rc_key(name)), length(private.rc_key(p_city))) >= 5
         and regexp_replace(private.rc_key(name), '(.)\1+', '\1', 'g') = regexp_replace(private.rc_key(p_city), '(.)\1+', '\1', 'g')))
  order by (private.runcourier_vendor(vendor)->>'rank')::int,
           upper(name) = upper(trim(p_city)) desc, private.rc_key(name) = private.rc_key(p_city) desc, length(name)
  limit 1
$function$;

-- Cintillo de Equipos (targetType 'teams'): los corredores de featuredRiderIds con
-- nombre, miniatura y los colores de cabecera de su equipo (regla del mercado de
-- season_teams), en el orden de la lista. Sin foto, la web y las apps pintan las
-- iniciales con esos colores. El equipo es el de la última afiliación regular
-- hasta la temporada siguiente a la actual.
CREATE OR REPLACE FUNCTION public.cintillo_featured_riders(p_ids text[])
RETURNS TABLE (
  "riderId" text,
  "riderGender" text,
  "firstName" text,
  "lastName" text,
  "photoThumbUrl" text,
  "teamId" text,
  "headerBg" text,
  "headerText" text
)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  WITH r AS (
    SELECT m.id, 'male'::text AS g, m."firstName", m."lastName", m."photoThumbUrl"
      FROM public.riders_men m WHERE m.id = ANY (p_ids)
    UNION ALL
    SELECT w.id, 'female'::text, w."firstName", w."lastName", w."photoThumbUrl"
      FROM public.riders_women w WHERE w.id = ANY (p_ids)
  ), a AS (
    SELECT DISTINCT ON (x."riderId", x."riderGender") x."riderId", x."riderGender", x."teamId", x.year
      FROM public.rider_team_affiliations x
     WHERE x."riderId" = ANY (p_ids)
       AND x."affiliationType" = 'regular'
       AND x.year <= extract(year FROM (now() AT TIME ZONE 'Europe/Madrid'))::int + 1
     ORDER BY x."riderId", x."riderGender", x.year DESC, x."dateFrom" DESC NULLS LAST
  )
  SELECT r.id, r.g, r."firstName", r."lastName", r."photoThumbUrl", a."teamId", t."headerBg", t."headerText"
    FROM r
    LEFT JOIN a ON a."riderId" = r.id AND a."riderGender" = r.g
    LEFT JOIN LATERAL (
      SELECT s."headerBg", s."headerText" FROM public.season_teams(a.year) s WHERE s."teamId" = a."teamId"
    ) t ON true
   ORDER BY array_position(p_ids, r.id), r.g
$$;

REVOKE EXECUTE ON FUNCTION public.cintillo_featured_riders(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cintillo_featured_riders(text[])
TO anon, authenticated, cc_agent, cc_publicador;

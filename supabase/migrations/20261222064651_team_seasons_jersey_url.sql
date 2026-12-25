-- Maillot dibujado del equipo por temporada (docs/plans/maillots-ficha-equipo.md).
-- Guarda la URL pública en R2 de la vista frontal de 1024 px; la miniatura de
-- 256 px comparte clave cambiando el sufijo `-1024.webp` por `-256.webp`.
-- No se hereda de temporadas anteriores: sin maillot de la temporada, NULL.

ALTER TABLE public.team_seasons
  ADD COLUMN IF NOT EXISTS "jerseyUrl" text;

COMMENT ON COLUMN public.team_seasons."jerseyUrl" IS
  'URL pública en R2 de la ilustración frontal del maillot del equipo para esa temporada (1024 px; la versión de 256 px sustituye -1024.webp por -256.webp).';

GRANT SELECT ("jerseyUrl") ON public.team_seasons TO anon, authenticated, cc_publicador;
GRANT SELECT ("jerseyUrl"), UPDATE ("jerseyUrl") ON public.team_seasons TO cc_agent;

DROP FUNCTION public.season_teams(integer);

CREATE FUNCTION public.season_teams(p_season integer)
RETURNS TABLE(
  "teamId" text, name text, category text, gender text, "countryCode" text, "uciCode" text,
  "colorsYear" integer, "headerBg" text, "headerText" text,
  "badgeTorsoSides" text, "badgeTorsoCenter" text, "badgeShorts" text, "badgeInnerCircle" text,
  "riderCount" integer, "jerseyUrl" text)
LANGUAGE sql STABLE
SET search_path TO ''
AS $$
  select ts."teamId", ts.name, ts.category, ts.gender, t."countryCode", ts."uciCode",
         c.year, c."headerBg", c."headerText", c."badgeTorsoSides", c."badgeTorsoCenter", c."badgeShorts", c."badgeInnerCircle",
         (select count(distinct a."riderId") from public.rider_team_affiliations a
          where a."teamId" = ts."teamId" and a.year = ts.year and a."affiliationType" = 'regular')::int,
         ts."jerseyUrl"
  from public.team_seasons ts
  left join public.teams t on t.id = ts."teamId"
  left join lateral (
    select s.* from public.team_seasons s
    where s."teamId" = ts."teamId"
      and ((ts."badgeVisible" and s.year = ts.year)
           or (ts."badgeVisible" is not true and ts."prevColorsHidden" is not true and s.year = ts.year - 1))) c on true
  where ts.year = p_season and ts.category in ('WT', 'PT', 'WWT', 'PRW')
  order by array_position(array['WT', 'PT', 'WWT', 'PRW'], ts.category), ts.name
$$;

REVOKE ALL ON FUNCTION public.season_teams(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.season_teams(integer)
  TO anon, authenticated, cc_agent, cc_publicador;

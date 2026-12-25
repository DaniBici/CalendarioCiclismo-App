-- Maillot en ediciones especiales y selecciones nacionales (`teams."jerseyUrl"`)
-- y conmutador circunstancial (`teams."showInTeams"`) para mostrar el maillot de
-- una edición especial en la sección Equipos mientras dure el evento (p. ej.
-- un maillot especial del Tour de Francia) sin perder el maillot regular de
-- `team_seasons`.
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS "jerseyUrl" text,
  ADD COLUMN IF NOT EXISTS "showInTeams" boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.teams."jerseyUrl" IS
  'URL pública en R2 de la ilustración frontal del maillot (1024 px; -256.webp para miniatura) en ediciones especiales o selecciones nacionales.';
COMMENT ON COLUMN public.teams."showInTeams" IS
  'Solo para specialEdition=true con parentTeamId y jerseyUrl: cuando es true, season_teams() devuelve este maillot en lugar del maillot regular de team_seasons.';

GRANT SELECT ("jerseyUrl", "showInTeams") ON public.teams TO anon, authenticated, cc_publicador;
GRANT SELECT ("jerseyUrl", "showInTeams"), UPDATE ("jerseyUrl", "showInTeams") ON public.teams TO cc_agent;

CREATE OR REPLACE FUNCTION public.season_teams(p_season integer)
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
         coalesce(
           (select se."jerseyUrl" from public.teams se
             where se."specialEdition" is true
               and se."parentTeamId" = ts."teamId"
               and se."showInTeams" is true
               and se."jerseyUrl" is not null
             order by se.id limit 1),
           ts."jerseyUrl"
         )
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

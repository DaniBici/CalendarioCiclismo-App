-- Enlaces oficiales y redes sociales del equipo por temporada: web oficial,
-- Instagram, X y TikTok (se omiten en la cabecera cuando son NULL).

ALTER TABLE public.team_seasons
  ADD COLUMN IF NOT EXISTS "websiteUrl" text,
  ADD COLUMN IF NOT EXISTS "instagramUrl" text,
  ADD COLUMN IF NOT EXISTS "xUrl" text,
  ADD COLUMN IF NOT EXISTS "tiktokUrl" text;

COMMENT ON COLUMN public.team_seasons."websiteUrl" IS
  'URL HTTPS oficial del equipo para esa temporada (NULL si no tiene o no verificada).';
COMMENT ON COLUMN public.team_seasons."instagramUrl" IS
  'URL HTTPS del perfil oficial de Instagram del equipo para esa temporada.';
COMMENT ON COLUMN public.team_seasons."xUrl" IS
  'URL HTTPS del perfil oficial de X (Twitter) del equipo para esa temporada.';
COMMENT ON COLUMN public.team_seasons."tiktokUrl" IS
  'URL HTTPS del perfil oficial de TikTok del equipo para esa temporada.';

GRANT SELECT ("websiteUrl", "instagramUrl", "xUrl", "tiktokUrl") ON public.team_seasons TO anon, authenticated, cc_publicador;
GRANT SELECT ("websiteUrl", "instagramUrl", "xUrl", "tiktokUrl"),
      INSERT ("websiteUrl", "instagramUrl", "xUrl", "tiktokUrl"),
      UPDATE ("websiteUrl", "instagramUrl", "xUrl", "tiktokUrl") ON public.team_seasons TO cc_agent;

DROP FUNCTION public.season_teams(integer);

CREATE FUNCTION public.season_teams(p_season integer)
RETURNS TABLE(
  "teamId" text, name text, category text, gender text, "countryCode" text, "uciCode" text,
  "colorsYear" integer, "headerBg" text, "headerText" text,
  "badgeTorsoSides" text, "badgeTorsoCenter" text, "badgeShorts" text, "badgeInnerCircle" text,
  "riderCount" integer, "jerseyUrl" text,
  "websiteUrl" text, "instagramUrl" text, "xUrl" text, "tiktokUrl" text)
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
         ),
         ts."websiteUrl", ts."instagramUrl", ts."xUrl", ts."tiktokUrl"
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

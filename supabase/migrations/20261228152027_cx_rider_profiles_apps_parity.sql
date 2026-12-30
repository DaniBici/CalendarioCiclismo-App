-- Paridad de fichas de corredor CX para apps (iOS/Android) y web:
-- 1. Añade los tres colores de equipo (badgeTorsoSides/Center/Shorts) a
--    cx_rider_profile y cx_season_riders para evitar consultas extra de cx_teams.
-- 2. Ordena cx_rider_tournament_standings por puesto ascendente (rank ASC)
--    manteniendo la prioridad de torneo como desempate.

DROP FUNCTION IF EXISTS public.cx_rider_profile(text, text);
CREATE FUNCTION public.cx_rider_profile(p_rider_id text, p_season_key text DEFAULT NULL)
RETURNS TABLE(
  "riderId" text,
  gender text,
  "firstName" text,
  "lastName" text,
  nationality text,
  "birthDate" date,
  "birthDatePrecision" text,
  "birthPlace" text,
  "birthPlaceCountry" text,
  "heightCm" integer,
  "weightKg" integer,
  "photoUrl" text,
  "photoThumbUrl" text,
  "photoSeason" integer,
  "photoCredit" text,
  "teamId" text,
  "teamName" text,
  "teamCategory" text,
  "roadRiderId" text,
  "hasRoadPage" boolean,
  "hasCxPage" boolean,
  "badgeTorsoSides" text,
  "badgeTorsoCenter" text,
  "badgeShorts" text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH latest_season AS (
    SELECT COALESCE(
      p_season_key,
      (SELECT r."seasonKey" FROM public.cx_races r ORDER BY r."seasonStartYear" DESC LIMIT 1)
    ) AS sk
  ),
  road_year AS (
    SELECT sk,
      CASE
        WHEN sk ~ '^[0-9]{4}-[0-9]{2}$' THEN split_part(sk, '-', 1)::integer + 1
        WHEN sk ~ '^[0-9]{4}$' THEN sk::integer
        ELSE NULL
      END AS yr
    FROM latest_season
  ),
  base AS (
    SELECT m.id, 'male'::text AS gender, m."firstName", m."lastName", m.nationality,
           m."birthDate", m."birthDatePrecision", m."birthPlace", m."birthPlaceCountry",
           m."heightCm", m."weightKg", m."photoUrl", m."photoThumbUrl", m."photoSeason", m."photoCredit",
           m."currentTeamId", m."roadRiderId",
           rd."birthDate" AS r_birth_date, rd."birthPlace" AS r_birth_place,
           rd."birthPlaceCountry" AS r_birth_place_country, rd."heightCm" AS r_height_cm,
           rd."weightKg" AS r_weight_kg, rd."photoUrl" AS r_photo_url,
           rd."photoThumbUrl" AS r_photo_thumb_url, rd."photoSeason" AS r_photo_season,
           rd."photoCredit" AS r_photo_credit
    FROM public.cx_riders_men m
    LEFT JOIN public.riders_men rd ON rd.id = m."roadRiderId"
    WHERE m.id = p_rider_id
    UNION ALL
    SELECT w.id, 'female'::text AS gender, w."firstName", w."lastName", w.nationality,
           w."birthDate", w."birthDatePrecision", w."birthPlace", w."birthPlaceCountry",
           w."heightCm", w."weightKg", w."photoUrl", w."photoThumbUrl", w."photoSeason", w."photoCredit",
           w."currentTeamId", w."roadRiderId",
           rd."birthDate" AS r_birth_date, rd."birthPlace" AS r_birth_place,
           rd."birthPlaceCountry" AS r_birth_place_country, rd."heightCm" AS r_height_cm,
           rd."weightKg" AS r_weight_kg, rd."photoUrl" AS r_photo_url,
           rd."photoThumbUrl" AS r_photo_thumb_url, rd."photoSeason" AS r_photo_season,
           rd."photoCredit" AS r_photo_credit
    FROM public.cx_riders_women w
    LEFT JOIN public.riders_women rd ON rd.id = w."roadRiderId"
    WHERE w.id = p_rider_id
  )
  SELECT b.id AS "riderId",
         b.gender,
         b."firstName",
         b."lastName",
         b.nationality,
         CASE
           WHEN b."birthDate" IS NOT NULL AND b."birthDatePrecision" = 'day' THEN b."birthDate"
           WHEN b.r_birth_date IS NOT NULL THEN b.r_birth_date
           ELSE b."birthDate"
         END AS "birthDate",
         CASE
           WHEN b."birthDate" IS NOT NULL AND b."birthDatePrecision" = 'day' THEN 'day'
           WHEN b.r_birth_date IS NOT NULL THEN 'day'
           ELSE b."birthDatePrecision"
         END AS "birthDatePrecision",
         COALESCE(b."birthPlace", b.r_birth_place) AS "birthPlace",
         COALESCE(b."birthPlaceCountry", b.r_birth_place_country) AS "birthPlaceCountry",
         COALESCE(b."heightCm", b.r_height_cm)::integer AS "heightCm",
         COALESCE(b."weightKg", b.r_weight_kg)::integer AS "weightKg",
         COALESCE(b."photoUrl", b.r_photo_url) AS "photoUrl",
         COALESCE(b."photoThumbUrl", CASE WHEN b."photoUrl" IS NULL THEN b.r_photo_thumb_url END) AS "photoThumbUrl",
         COALESCE(b."photoSeason", CASE WHEN b."photoUrl" IS NULL THEN b.r_photo_season END)::integer AS "photoSeason",
         COALESCE(b."photoCredit", CASE WHEN b."photoUrl" IS NULL THEN b.r_photo_credit END) AS "photoCredit",
         t.id AS "teamId",
         t.name AS "teamName",
         t.category AS "teamCategory",
         b."roadRiderId",
         (b."roadRiderId" IS NOT NULL AND ry.yr IS NOT NULL AND public.has_rider_page(b."roadRiderId", ry.yr)) AS "hasRoadPage",
         (ry.sk IS NOT NULL AND public.has_cx_rider_page(b.id, ry.sk)) AS "hasCxPage",
         t."badgeTorsoSides",
         t."badgeTorsoCenter",
         t."badgeShorts"
  FROM base b
  LEFT JOIN public.cx_teams t ON t.id = b."currentTeamId"
  CROSS JOIN road_year ry;
$$;

DROP FUNCTION IF EXISTS public.cx_season_riders(text);
CREATE FUNCTION public.cx_season_riders(p_season_key text)
RETURNS TABLE(
  "riderId" text,
  gender text,
  "firstName" text,
  "lastName" text,
  nationality text,
  "birthDate" date,
  "birthDatePrecision" text,
  "birthPlace" text,
  "birthPlaceCountry" text,
  "heightCm" integer,
  "weightKg" integer,
  "photoUrl" text,
  "photoThumbUrl" text,
  "photoSeason" integer,
  "photoCredit" text,
  "teamId" text,
  "teamName" text,
  "teamCategory" text,
  "roadRiderId" text,
  "hasRoadPage" boolean,
  "badgeTorsoSides" text,
  "badgeTorsoCenter" text,
  "badgeShorts" text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH road_year AS (
    SELECT CASE
      WHEN p_season_key ~ '^[0-9]{4}-[0-9]{2}$' THEN split_part(p_season_key, '-', 1)::integer + 1
      WHEN p_season_key ~ '^[0-9]{4}$' THEN p_season_key::integer
      ELSE NULL
    END AS yr
  ),
  road_pages AS (
    SELECT DISTINCT a."riderId"
    FROM public.rider_team_affiliations a
    JOIN public.team_seasons ts ON ts."teamId" = a."teamId" AND ts.year = a.year
    CROSS JOIN road_year ry
    WHERE ry.yr IS NOT NULL
      AND a.year = ry.yr
      AND a."affiliationType" = 'regular'
      AND ts.category IN ('WT', 'PT', 'WWT', 'PRW')
  ),
  result_eligible AS (
    SELECT DISTINCT x."globalRiderId" AS id
    FROM public.cx_results x
    JOIN public.cx_races rc ON rc.id = x."raceId"
    WHERE rc."seasonKey" = p_season_key
      AND x."globalRiderId" IS NOT NULL
      AND x.category IN ('ME', 'WE')
      AND x.rank IS NOT NULL
      AND (
        (rc.class = 'CDM' AND x.rank <= 25)
        OR (rc.class = 'C1' AND x.rank <= 10)
        OR (rc.class = 'CN' AND x.rank = 1)
      )
  ),
  all_cx AS (
    SELECT m.id, 'male'::text AS gender, m."firstName", m."lastName", m.nationality,
           m."birthDate", m."birthDatePrecision", m."birthPlace", m."birthPlaceCountry",
           m."heightCm", m."weightKg", m."photoUrl", m."photoThumbUrl", m."photoSeason", m."photoCredit",
           m."currentTeamId", m."roadRiderId",
           rd."birthDate" AS r_birth_date, rd."birthPlace" AS r_birth_place,
           rd."birthPlaceCountry" AS r_birth_place_country, rd."heightCm" AS r_height_cm,
           rd."weightKg" AS r_weight_kg, rd."photoUrl" AS r_photo_url,
           rd."photoThumbUrl" AS r_photo_thumb_url, rd."photoSeason" AS r_photo_season,
           rd."photoCredit" AS r_photo_credit
    FROM public.cx_riders_men m
    LEFT JOIN public.riders_men rd ON rd.id = m."roadRiderId"
    UNION ALL
    SELECT w.id, 'female'::text AS gender, w."firstName", w."lastName", w.nationality,
           w."birthDate", w."birthDatePrecision", w."birthPlace", w."birthPlaceCountry",
           w."heightCm", w."weightKg", w."photoUrl", w."photoThumbUrl", w."photoSeason", w."photoCredit",
           w."currentTeamId", w."roadRiderId",
           rd."birthDate" AS r_birth_date, rd."birthPlace" AS r_birth_place,
           rd."birthPlaceCountry" AS r_birth_place_country, rd."heightCm" AS r_height_cm,
           rd."weightKg" AS r_weight_kg, rd."photoUrl" AS r_photo_url,
           rd."photoThumbUrl" AS r_photo_thumb_url, rd."photoSeason" AS r_photo_season,
           rd."photoCredit" AS r_photo_credit
    FROM public.cx_riders_women w
    LEFT JOIN public.riders_women rd ON rd.id = w."roadRiderId"
  )
  SELECT b.id AS "riderId",
         b.gender,
         b."firstName",
         b."lastName",
         b.nationality,
         CASE
           WHEN b."birthDate" IS NOT NULL AND b."birthDatePrecision" = 'day' THEN b."birthDate"
           WHEN b.r_birth_date IS NOT NULL THEN b.r_birth_date
           ELSE b."birthDate"
         END AS "birthDate",
         CASE
           WHEN b."birthDate" IS NOT NULL AND b."birthDatePrecision" = 'day' THEN 'day'
           WHEN b.r_birth_date IS NOT NULL THEN 'day'
           ELSE b."birthDatePrecision"
         END AS "birthDatePrecision",
         COALESCE(b."birthPlace", b.r_birth_place) AS "birthPlace",
         COALESCE(b."birthPlaceCountry", b.r_birth_place_country) AS "birthPlaceCountry",
         COALESCE(b."heightCm", b.r_height_cm)::integer AS "heightCm",
         COALESCE(b."weightKg", b.r_weight_kg)::integer AS "weightKg",
         COALESCE(b."photoUrl", b.r_photo_url) AS "photoUrl",
         COALESCE(b."photoThumbUrl", CASE WHEN b."photoUrl" IS NULL THEN b.r_photo_thumb_url END) AS "photoThumbUrl",
         COALESCE(b."photoSeason", CASE WHEN b."photoUrl" IS NULL THEN b.r_photo_season END)::integer AS "photoSeason",
         COALESCE(b."photoCredit", CASE WHEN b."photoUrl" IS NULL THEN b.r_photo_credit END) AS "photoCredit",
         t.id AS "teamId",
         t.name AS "teamName",
         t.category AS "teamCategory",
         b."roadRiderId",
         (rp."riderId" IS NOT NULL) AS "hasRoadPage",
         t."badgeTorsoSides",
         t."badgeTorsoCenter",
         t."badgeShorts"
  FROM all_cx b
  LEFT JOIN public.cx_teams t ON t.id = b."currentTeamId"
  LEFT JOIN road_pages rp ON rp."riderId" = b."roadRiderId"
  LEFT JOIN result_eligible re ON re.id = b.id
  WHERE t.category = 'UCI'
     OR rp."riderId" IS NOT NULL
     OR re.id IS NOT NULL
  ORDER BY b.gender, b."lastName", b."firstName", b.id;
$$;

CREATE OR REPLACE FUNCTION public.cx_rider_tournament_standings(p_rider_id text, p_season_key text)
RETURNS TABLE(
  "tournamentId" text,
  slug text,
  name text,
  "nameEn" text,
  "logoUrl" text,
  "colorHex" text,
  category text,
  rank integer,
  points numeric,
  "timeSeconds" bigint,
  "leaderTimeSeconds" bigint,
  mode text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s."tournamentId",
         tr.slug,
         tr.name,
         tr."nameEn",
         tr."logoUrl",
         tr."colorHex",
         s.category,
         s.rank,
         s.points,
         s."timeSeconds",
         (
           SELECT min(s2."timeSeconds")
           FROM public.cx_tournament_standings s2
           WHERE s2."tournamentId" = s."tournamentId"
             AND s2."seasonKey" = s."seasonKey"
             AND s2.category = s.category
             AND s2.rank = 1
         ) AS "leaderTimeSeconds",
         CASE
           WHEN s."timeSeconds" IS NOT NULL AND s.points IS NULL THEN 'time'
           ELSE 'points'
         END AS mode
  FROM public.cx_tournament_standings s
  JOIN public.cx_tournaments tr ON tr.id = s."tournamentId"
  WHERE s."globalRiderId" = p_rider_id
    AND s."seasonKey" = p_season_key
  ORDER BY
    s.rank ASC NULLS LAST,
    CASE
      WHEN tr.slug ILIKE '%world-cup%' OR tr.slug ILIKE '%copa-del-mundo%' THEN 1
      WHEN tr.slug ILIKE '%superprestige%' THEN 2
      WHEN tr.slug ILIKE '%x2o%' THEN 3
      ELSE 4
    END,
    tr.name,
    s.category;
$$;

REVOKE ALL ON FUNCTION public.cx_rider_profile(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cx_season_riders(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cx_rider_tournament_standings(text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.cx_rider_profile(text, text) TO anon, authenticated, cc_agent, cc_publicador;
GRANT EXECUTE ON FUNCTION public.cx_season_riders(text) TO anon, authenticated, cc_agent, cc_publicador;
GRANT EXECUTE ON FUNCTION public.cx_rider_tournament_standings(text, text) TO anon, authenticated, cc_agent, cc_publicador;

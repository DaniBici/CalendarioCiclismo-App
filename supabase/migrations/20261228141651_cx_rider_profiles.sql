-- Fichas de corredor de ciclocross (Fase 1):
-- Columnas aditivas de biografía, foto y enlace a carretera ("roadRiderId") en
-- cx_riders_men y cx_riders_women, índices de apoyo, criterio determinista
-- has_cx_rider_page (Opción B) y RPCs de consulta con herencia COALESCE(cx, road).

ALTER TABLE public.cx_riders_men
  ADD COLUMN IF NOT EXISTS "roadRiderId" text REFERENCES public.riders_men(id) ON UPDATE CASCADE ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "birthPlace" text,
  ADD COLUMN IF NOT EXISTS "birthPlaceCountry" text,
  ADD COLUMN IF NOT EXISTS "heightCm" smallint,
  ADD COLUMN IF NOT EXISTS "weightKg" smallint,
  ADD COLUMN IF NOT EXISTS "photoUrl" text,
  ADD COLUMN IF NOT EXISTS "photoThumbUrl" text,
  ADD COLUMN IF NOT EXISTS "photoSeason" smallint,
  ADD COLUMN IF NOT EXISTS "photoCredit" text,
  ADD COLUMN IF NOT EXISTS "profileSource" jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.cx_riders_women
  ADD COLUMN IF NOT EXISTS "roadRiderId" text REFERENCES public.riders_women(id) ON UPDATE CASCADE ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "birthPlace" text,
  ADD COLUMN IF NOT EXISTS "birthPlaceCountry" text,
  ADD COLUMN IF NOT EXISTS "heightCm" smallint,
  ADD COLUMN IF NOT EXISTS "weightKg" smallint,
  ADD COLUMN IF NOT EXISTS "photoUrl" text,
  ADD COLUMN IF NOT EXISTS "photoThumbUrl" text,
  ADD COLUMN IF NOT EXISTS "photoSeason" smallint,
  ADD COLUMN IF NOT EXISTS "photoCredit" text,
  ADD COLUMN IF NOT EXISTS "profileSource" jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS cx_riders_men_road_rider_id_uidx
  ON public.cx_riders_men ("roadRiderId") WHERE "roadRiderId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS cx_riders_women_road_rider_id_uidx
  ON public.cx_riders_women ("roadRiderId") WHERE "roadRiderId" IS NOT NULL;

CREATE INDEX IF NOT EXISTS cx_results_global_rider_idx
  ON public.cx_results ("globalRiderId") WHERE "globalRiderId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS cx_startlist_riders_global_rider_idx
  ON public.cx_startlist_riders ("globalRiderId") WHERE "globalRiderId" IS NOT NULL;

GRANT SELECT ON public.cx_riders_men, public.cx_riders_women TO cc_publicador;

-- Criterio determinista y monótono (Opción B) para activar una ficha de corredor CX
-- en una temporada (p. ej. '2026-27'), independiente de si tiene foto o no:
--   1) Pertenece a un equipo UCI CX (cx_teams.category = 'UCI'), o
--   2) Corredor dual con roadRiderId cuya ficha de carretera tiene has_rider_page, o
--   3) Top 25 Élite (ME/WE) en Copa del Mundo (CDM), o
--   4) Top 10 Élite (ME/WE) en C1, o
--   5) Campeón/a nacional Élite (CN, 1.º).
CREATE OR REPLACE FUNCTION public.has_cx_rider_page(p_rider_id text, p_season_key text)
RETURNS boolean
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
  rider AS (
    SELECT r.id, r."currentTeamId", r."roadRiderId"
    FROM public.cx_riders_men r
    WHERE r.id = p_rider_id
    UNION ALL
    SELECT r.id, r."currentTeamId", r."roadRiderId"
    FROM public.cx_riders_women r
    WHERE r.id = p_rider_id
  )
  SELECT EXISTS (
    SELECT 1
    FROM rider r
    LEFT JOIN public.cx_teams t ON t.id = r."currentTeamId"
    CROSS JOIN road_year ry
    WHERE t.category = 'UCI'
       OR (r."roadRiderId" IS NOT NULL AND ry.yr IS NOT NULL AND public.has_rider_page(r."roadRiderId", ry.yr))
       OR EXISTS (
         SELECT 1
         FROM public.cx_results x
         JOIN public.cx_races rc ON rc.id = x."raceId"
         WHERE x."globalRiderId" = r.id
           AND rc."seasonKey" = p_season_key
           AND x.category IN ('ME', 'WE')
           AND x.rank IS NOT NULL
           AND (
             (rc.class = 'CDM' AND x.rank <= 25)
             OR (rc.class = 'C1' AND x.rank <= 10)
             OR (rc.class = 'CN' AND x.rank = 1)
           )
       )
  );
$$;

-- Ficha resuelta de un corredor CX con herencia COALESCE(cx, road) para foto y biografía.
CREATE OR REPLACE FUNCTION public.cx_rider_profile(p_rider_id text, p_season_key text DEFAULT NULL)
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
  "hasCxPage" boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH eff_season AS (
    SELECT COALESCE(
      p_season_key,
      (SELECT max(rc."seasonKey") FROM public.cx_races rc WHERE rc."editorialStatus" = 'published')
    ) AS sk
  ),
  road_year AS (
    SELECT es.sk,
           CASE
             WHEN es.sk ~ '^[0-9]{4}-[0-9]{2}$' THEN split_part(es.sk, '-', 1)::integer + 1
             WHEN es.sk ~ '^[0-9]{4}$' THEN es.sk::integer
             ELSE NULL
           END AS yr
    FROM eff_season es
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
         (ry.sk IS NOT NULL AND public.has_cx_rider_page(b.id, ry.sk)) AS "hasCxPage"
  FROM base b
  LEFT JOIN public.cx_teams t ON t.id = b."currentTeamId"
  CROSS JOIN road_year ry;
$$;

-- Conjunto completo de corredores con ficha CX activa en una temporada (Opción B),
-- con biografía y foto resueltas vía COALESCE(cx, road).
CREATE OR REPLACE FUNCTION public.cx_season_riders(p_season_key text)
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
  "hasRoadPage" boolean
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
         (rp."riderId" IS NOT NULL) AS "hasRoadPage"
  FROM all_cx b
  LEFT JOIN public.cx_teams t ON t.id = b."currentTeamId"
  LEFT JOIN road_pages rp ON rp."riderId" = b."roadRiderId"
  LEFT JOIN result_eligible re ON re.id = b.id
  WHERE t.category = 'UCI'
     OR rp."riderId" IS NOT NULL
     OR re.id IS NOT NULL
  ORDER BY b.gender, b."lastName", b."firstName", b.id;
$$;

-- Resultados de una temporada CX para un corredor.
CREATE OR REPLACE FUNCTION public.cx_rider_season_results(p_rider_id text, p_season_key text)
RETURNS TABLE(
  "raceId" text,
  slug text,
  "slugEn" text,
  name text,
  "nameEn" text,
  "dateKey" date,
  "endDateKey" date,
  class text,
  category text,
  "countryCode" text,
  "logoUrl" text,
  "colorHex" text,
  "tournamentId" text,
  "tournamentName" text,
  "tournamentNameEn" text,
  "tournamentSlug" text,
  rank integer,
  "rankText" text,
  "rankTie" text,
  irm text,
  "timeText" text,
  "gapText" text,
  "timeSeconds" bigint,
  points numeric,
  "bonusPoints" numeric,
  "bonusSeconds" integer,
  "teamName" text,
  "resultsStatus" text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT rc.id AS "raceId",
         rc.slug,
         rc."slugEn",
         rc.name,
         rc."nameEn",
         COALESCE(cat."dateKey", rc."dateKey") AS "dateKey",
         rc."endDateKey",
         rc.class,
         x.category,
         rc."countryCode",
         COALESCE(rc."logoUrl", tr."logoUrl") AS "logoUrl",
         COALESCE(rc."colorHex", tr."colorHex") AS "colorHex",
         rc."tournamentId",
         tr.name AS "tournamentName",
         tr."nameEn" AS "tournamentNameEn",
         tr.slug AS "tournamentSlug",
         x.rank,
         x."rankText",
         x."rankTie",
         x.irm,
         x."timeText",
         x."gapText",
         x."timeSeconds",
         x.points,
         x."bonusPoints",
         x."bonusSeconds",
         x."teamName",
         cat."resultsStatus"
  FROM public.cx_results x
  JOIN public.cx_races rc ON rc.id = x."raceId"
  JOIN public.cx_race_categories cat ON cat."raceId" = x."raceId" AND cat.category = x.category
  LEFT JOIN public.cx_tournaments tr ON tr.id = rc."tournamentId"
  WHERE x."globalRiderId" = p_rider_id
    AND rc."seasonKey" = p_season_key
    AND rc."editorialStatus" = 'published'
    AND rc."isCancelled" IS NOT TRUE
    AND cat."isCancelled" IS NOT TRUE
    AND cat."resultsStatus" IN ('official', 'provisional')
  ORDER BY COALESCE(cat."dateKey", rc."dateKey") DESC, rc.name, x."sortOrder";
$$;

-- Próximas pruebas CX donde figura inscrito un corredor (excluyendo mangas ya con resultado publicado).
CREATE OR REPLACE FUNCTION public.cx_rider_upcoming_races(p_rider_id text, p_from date DEFAULT NULL)
RETURNS TABLE(
  "raceId" text,
  slug text,
  "slugEn" text,
  name text,
  "nameEn" text,
  "dateKey" date,
  "endDateKey" date,
  class text,
  category text,
  "countryCode" text,
  "logoUrl" text,
  "colorHex" text,
  "tournamentId" text,
  "tournamentName" text,
  "tournamentNameEn" text,
  "tournamentSlug" text,
  bib text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT sub.*
  FROM (
    SELECT DISTINCT ON (rc.id, sr.category)
           rc.id AS "raceId",
           rc.slug,
           rc."slugEn",
           rc.name,
           rc."nameEn",
           COALESCE(cat."dateKey", rc."dateKey") AS "dateKey",
           rc."endDateKey",
           rc.class,
           sr.category,
           rc."countryCode",
           COALESCE(rc."logoUrl", tr."logoUrl") AS "logoUrl",
           COALESCE(rc."colorHex", tr."colorHex") AS "colorHex",
           rc."tournamentId",
           tr.name AS "tournamentName",
           tr."nameEn" AS "tournamentNameEn",
           tr.slug AS "tournamentSlug",
           sr.bib
    FROM public.cx_startlist_riders sr
    JOIN public.cx_races rc ON rc.id = sr."raceId"
    LEFT JOIN public.cx_race_categories cat ON cat."raceId" = sr."raceId" AND cat.category = sr.category
    LEFT JOIN public.cx_tournaments tr ON tr.id = rc."tournamentId"
    WHERE sr."globalRiderId" = p_rider_id
      AND rc."editorialStatus" = 'published'
      AND rc."isCancelled" IS NOT TRUE
      AND COALESCE(cat."isCancelled", false) IS NOT TRUE
      AND COALESCE(cat."dateKey", rc."endDateKey", rc."dateKey") >= COALESCE(p_from, (now() AT TIME ZONE 'Europe/Madrid')::date)
      AND COALESCE(cat."resultsStatus", 'none') NOT IN ('official', 'provisional')
    ORDER BY rc.id, sr.category, sr."sortOrder"
  ) sub
  ORDER BY sub."dateKey" ASC, sub.name, sub.category;
$$;

-- Generales de torneos CX activas de un corredor en una temporada (incluyendo tiempo del líder para X2O).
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
    CASE
      WHEN tr.slug ILIKE '%world-cup%' OR tr.slug ILIKE '%copa-del-mundo%' THEN 1
      WHEN tr.slug ILIKE '%superprestige%' THEN 2
      WHEN tr.slug ILIKE '%x2o%' THEN 3
      ELSE 4
    END,
    tr.name,
    s.category;
$$;

REVOKE ALL ON FUNCTION public.has_cx_rider_page(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cx_rider_profile(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cx_season_riders(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cx_rider_season_results(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cx_rider_upcoming_races(text, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cx_rider_tournament_standings(text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.has_cx_rider_page(text, text) TO anon, authenticated, cc_agent, cc_publicador;
GRANT EXECUTE ON FUNCTION public.cx_rider_profile(text, text) TO anon, authenticated, cc_agent, cc_publicador;
GRANT EXECUTE ON FUNCTION public.cx_season_riders(text) TO anon, authenticated, cc_agent, cc_publicador;
GRANT EXECUTE ON FUNCTION public.cx_rider_season_results(text, text) TO anon, authenticated, cc_agent, cc_publicador;
GRANT EXECUTE ON FUNCTION public.cx_rider_upcoming_races(text, date) TO anon, authenticated, cc_agent, cc_publicador;
GRANT EXECUTE ON FUNCTION public.cx_rider_tournament_standings(text, text) TO anon, authenticated, cc_agent, cc_publicador;

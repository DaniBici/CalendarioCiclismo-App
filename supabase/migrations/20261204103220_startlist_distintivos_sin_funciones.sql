-- Inscritos: distintivos calculados con subconsultas SQL en lugar de dos funciones por fila.
-- startlist_riders_resolved llamaba por cada corredor a private.startlist_team_role (PL/pgSQL,
-- varias consultas) y a private.startlist_is_trainee. Leer los inscritos de 100 carreras pasaba
-- de 0,08 s a 1,8 s y la API (statement_timeout de anon: 3 s) cortaba el prerender de inscritos:
-- el sitio base del VPS fallaba desde el 2026-12-03 a las 18:21 UTC.
-- Misma regla y mismas columnas. teams y team_development_links se leen por dos vistas internas
-- con permisos de su propietario (como las funciones SECURITY DEFINER): la RLS de teams oculta a
-- anon los equipos historicalCatalogOnly y la de team_development_links solo deja leer al panel.
-- No se exponen por la API: el esquema private no está publicado y anon no tiene USAGE sobre él.
CREATE VIEW private.distintivo_equipos AS
  SELECT t.id, t."specialEdition", t."parentTeamId", t.category FROM public.teams t;
CREATE VIEW private.distintivo_filiales AS
  SELECT l."developmentTeamId", l."mainTeamId", l.year FROM public.team_development_links l;
REVOKE ALL ON private.distintivo_equipos, private.distintivo_filiales FROM PUBLIC;
GRANT SELECT ON private.distintivo_equipos, private.distintivo_filiales
  TO anon, authenticated, service_role, cc_agent, cc_publicador;
COMMENT ON VIEW private.distintivo_equipos IS
  'Columnas de teams para los distintivos de startlist_riders_resolved, sin la RLS de teams.';
COMMENT ON VIEW private.distintivo_filiales IS
  'team_development_links para los distintivos de startlist_riders_resolved, sin su RLS.';

CREATE OR REPLACE VIEW public.startlist_riders_resolved WITH (security_invoker = true) AS
 SELECT sr.id,
    sr."teamId",
    sr."raceId",
    sr.dorsal,
    COALESCE(NULLIF(hist."firstName", ''::text), NULLIF(
        CASE
            WHEN resolved.gender = 'male'::text THEN rm."firstName"
            WHEN resolved.gender = 'female'::text THEN rw."firstName"
            ELSE NULL::text
        END, ''::text), sr."firstName") AS "firstName",
    COALESCE(NULLIF(hist."lastName", ''::text), NULLIF(
        CASE
            WHEN resolved.gender = 'male'::text THEN rm."lastName"
            WHEN resolved.gender = 'female'::text THEN rw."lastName"
            ELSE NULL::text
        END, ''::text), sr."lastName") AS "lastName",
    sr."createdAt",
        CASE
            WHEN r."uciCategory" = 'CN'::text THEN COALESCE(NULLIF(
            CASE
                WHEN resolved.gender = 'male'::text THEN rm.nationality
                WHEN resolved.gender = 'female'::text THEN rw.nationality
                ELSE NULL::text
            END, ''::text), NULLIF(sr."countryCode", ''::text))
            ELSE COALESCE(NULLIF(sr."countryCode", ''::text),
            CASE
                WHEN resolved.gender = 'male'::text THEN rm.nationality
                WHEN resolved.gender = 'female'::text THEN rw.nationality
                ELSE NULL::text
            END)
        END AS "countryCode",
    sr."globalRiderId",
    COALESCE(
        CASE
            WHEN resolved.gender = 'male'::text THEN rm.verified
            WHEN resolved.gender = 'female'::text THEN rw.verified
            ELSE NULL::boolean
        END, false) AS verified,
    COALESCE(
        CASE
            WHEN resolved.gender = 'male'::text THEN rm.source
            WHEN resolved.gender = 'female'::text THEN rw.source
            ELSE NULL::text
        END, 'snapshot_only'::text) AS source,
    NULL::date AS "birthDate",
        CASE
            WHEN resolved.gender = 'male'::text THEN rm."currentTeamId"
            WHEN resolved.gender = 'female'::text THEN rw."currentTeamId"
            ELSE NULL::text
        END AS "currentTeamId",
    resolved.gender AS race_gender,
    COALESCE(
        CASE
            WHEN resolved.gender = 'male'::text THEN rm."birthYear"
            WHEN resolved.gender = 'female'::text THEN rw."birthYear"
            ELSE NULL::smallint
        END >= r."youthBirthYearFrom", false) AS "youthEligible",
        CASE
            WHEN sr."globalRiderId" IS NULL OR resolved.gender IS NULL OR r.year IS NULL
              OR NULLIF(r."startDate", ''::text) IS NULL OR matriz.clase IS NULL THEN NULL::text
            -- Con afiliación regular al equipo inscrito no hay distintivo.
            WHEN EXISTS (
              SELECT 1 FROM public.rider_team_affiliations a
                JOIN private.distintivo_equipos t ON t.id = a."teamId"
              WHERE a."riderId" = sr."globalRiderId" AND a."riderGender" = resolved.gender AND a.year = r.year
                AND a."affiliationType" = 'regular'::text AND a.source IS DISTINCT FROM 'startlist_club'::text
                AND (a."dateFrom" IS NULL OR a."dateFrom" <= NULLIF(r."startDate", ''::text)::date)
                AND (a."dateTo" IS NULL OR a."dateTo" >= NULLIF(r."startDate", ''::text)::date)
                AND CASE WHEN t."specialEdition" THEN t."parentTeamId" ELSE t.id END = inscrito.team) THEN NULL::text
            WHEN EXISTS (
              SELECT 1 FROM public.rider_team_affiliations a
                JOIN private.distintivo_equipos t ON t.id = a."teamId"
              WHERE a."riderId" = sr."globalRiderId" AND a."riderGender" = resolved.gender AND a.year = r.year
                AND a."affiliationType" = 'regular'::text
                AND (a."dateFrom" IS NULL OR a."dateFrom" <= NULLIF(r."startDate", ''::text)::date)
                AND (a."dateTo" IS NULL OR a."dateTo" >= NULLIF(r."startDate", ''::text)::date)
                AND (CASE WHEN t."specialEdition" THEN t."parentTeamId" ELSE t.id END = estructura.otro
                  OR (estructura.papel = 'development'::text AND EXISTS (
                    SELECT 1 FROM private.distintivo_filiales l
                    WHERE l.year = r.year AND l."mainTeamId" = inscrito.team
                      AND l."developmentTeamId" = CASE WHEN t."specialEdition" THEN t."parentTeamId" ELSE t.id END))))
            THEN CASE WHEN estructura.papel = 'main'::text THEN matriz.clase ELSE 'development'::text END
            ELSE NULL::text
        END AS "teamRole",
    (sr."globalRiderId" IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.startlist_teams st
        JOIN private.distintivo_equipos et ON et.id = st."teamId"
        JOIN public.rider_team_affiliations a
          ON a."teamId" = et.id OR (et."specialEdition" AND a."teamId" = et."parentTeamId")
      WHERE st.id = sr."teamId"
        AND a."riderId" = sr."globalRiderId" AND a."riderGender" = resolved.gender AND a.year = r.year
        AND a."affiliationType" = 'trainee'::text
        AND a."dateFrom" <= NULLIF(r."startDate", ''::text)::date
        AND a."dateTo" >= NULLIF(r."startDate", ''::text)::date)) AS "isTrainee"
   FROM startlist_riders sr
     JOIN races r ON r.id = sr."raceId"
     LEFT JOIN riders_men rm ON (r.gender = 'male'::text OR r.gender IS NULL) AND rm.id = sr."globalRiderId"
     LEFT JOIN riders_women rw ON (r.gender = 'female'::text OR r.gender IS NULL) AND rw.id = sr."globalRiderId"
     CROSS JOIN LATERAL ( SELECT COALESCE(r.gender, sr."riderGender",
                CASE
                    WHEN rm.id IS NOT NULL AND rw.id IS NULL THEN 'male'::text
                    WHEN rw.id IS NOT NULL AND rm.id IS NULL THEN 'female'::text
                    ELSE NULL::text
                END) AS gender) resolved
     LEFT JOIN LATERAL ( SELECT h."firstName",
            h."lastName"
           FROM rider_name_history h
          WHERE h."riderId" = sr."globalRiderId" AND h."riderGender" = resolved.gender AND to_char(h."validTo"::timestamp with time zone, 'YYYY-MM-DD'::text) >= r."startDate"
          ORDER BY h."validTo"
         LIMIT 1) hist ON true
     -- Equipo inscrito, normalizado si es una edición especial.
     LEFT JOIN LATERAL ( SELECT CASE WHEN et."specialEdition" THEN et."parentTeamId" ELSE et.id END AS team
           FROM public.startlist_teams st
             JOIN private.distintivo_equipos et ON et.id = st."teamId"
          WHERE st.id = sr."teamId") inscrito ON true
     -- Inscrito con la filial (papel main, matriz y equipo con el que comparar) o con la matriz
     -- de una filial (papel development). Una filial tiene una sola matriz al año.
     LEFT JOIN LATERAL ( SELECT f."mainTeamId" AS matriz, f."mainTeamId" AS otro, 'main'::text AS papel
           FROM private.distintivo_filiales f
          WHERE f.year = r.year AND f."developmentTeamId" = inscrito.team
        UNION ALL
         SELECT inscrito.team, NULL::text, 'development'::text
          WHERE NOT EXISTS (SELECT 1 FROM private.distintivo_filiales f
                             WHERE f.year = r.year AND f."developmentTeamId" = inscrito.team)
            AND EXISTS (SELECT 1 FROM private.distintivo_filiales f
                         WHERE f.year = r.year AND f."mainTeamId" = inscrito.team)
         LIMIT 1) estructura ON true
     -- Categoría de la matriz en la temporada de la carrera.
     LEFT JOIN LATERAL ( SELECT
                CASE WHEN COALESCE(s.category, m.category) = ANY (ARRAY['WT'::text, 'WWT'::text]) THEN 'worldteam'::text
                     WHEN COALESCE(s.category, m.category) = ANY (ARRAY['PT'::text, 'PRW'::text]) THEN 'proteam'::text
                END AS clase
           FROM private.distintivo_equipos m
             LEFT JOIN public.team_seasons s ON s."teamId" = m.id AND s.year = r.year
          WHERE m.id = estructura.matriz) matriz ON true;

COMMENT ON FUNCTION private.startlist_team_role(text,text,text,integer,text) IS
  'Regla de referencia de teamRole. startlist_riders_resolved la calcula con subconsultas (migración startlist_distintivos_sin_funciones); mantener las dos iguales.';
COMMENT ON FUNCTION private.startlist_is_trainee(text,text,text,integer,text) IS
  'Regla de referencia de isTrainee. startlist_riders_resolved la calcula con subconsultas (migración startlist_distintivos_sin_funciones); mantener las dos iguales.';

-- Comprobación: mismos valores que las funciones en todas las filas, también leyendo como anon.
DO $$
DECLARE v_diff integer; v_anon text; v_ref text;
BEGIN
  SELECT count(*) INTO v_diff
  FROM public.startlist_riders_resolved v
    JOIN public.startlist_riders sr ON sr.id = v.id
    JOIN public.races r ON r.id = sr."raceId"
  WHERE v."teamRole" IS DISTINCT FROM private.startlist_team_role(sr."teamId", sr."globalRiderId", v.race_gender, r.year, r."startDate")
     OR v."isTrainee" IS DISTINCT FROM private.startlist_is_trainee(sr."teamId", sr."globalRiderId", v.race_gender, r.year, r."startDate");
  IF v_diff > 0 THEN RAISE EXCEPTION 'startlist_riders_resolved: % filas con distintivos distintos de las funciones', v_diff; END IF;
  -- anon solo lee la vista; el resumen se compara con el de las funciones.
  SET LOCAL ROLE anon;
  SELECT md5(string_agg(v.id || '|' || coalesce(v."teamRole", '-') || '|' || v."isTrainee"::text, ',' ORDER BY v.id))
    INTO v_anon FROM public.startlist_riders_resolved v;
  RESET ROLE;
  SELECT md5(string_agg(sr.id || '|' || coalesce(private.startlist_team_role(sr."teamId", sr."globalRiderId", v.race_gender, r.year, r."startDate"), '-')
           || '|' || private.startlist_is_trainee(sr."teamId", sr."globalRiderId", v.race_gender, r.year, r."startDate")::text, ',' ORDER BY sr.id))
    INTO v_ref
  FROM public.startlist_riders_resolved v
    JOIN public.startlist_riders sr ON sr.id = v.id
    JOIN public.races r ON r.id = sr."raceId";
  IF v_anon IS DISTINCT FROM v_ref THEN RAISE EXCEPTION 'startlist_riders_resolved como anon: distintivos distintos de las funciones'; END IF;
END $$;

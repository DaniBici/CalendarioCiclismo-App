-- Distintivos de la lista de inscritos, segunda parte:
-- 1) teamRole también para las estructuras ProTeam con filial: `proteam` (distintivo P) para el
--    corredor del ProTeam inscrito con su filial; `development` (D) vale para WorldTeam y ProTeam.
-- 2) isTrainee (distintivo S): stagiaire del equipo con el que está inscrito, con la afiliación
--    `trainee` vigente el primer día de la carrera.
CREATE OR REPLACE FUNCTION private.startlist_team_role(
  p_startlist_team_id text, p_rider_id text, p_gender text, p_year integer, p_start_date text)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_team text; v_other text; v_role text; v_main text; v_class text;
  v_date date := NULLIF(p_start_date, '')::date;
BEGIN
  IF p_rider_id IS NULL OR p_gender IS NULL OR p_year IS NULL OR v_date IS NULL THEN
    RETURN NULL;
  END IF;
  -- parentTeamId solo normaliza una edición especial. No implica filiación.
  SELECT CASE WHEN t."specialEdition" THEN t."parentTeamId" ELSE t.id END INTO v_team
  FROM public.startlist_teams st JOIN public.teams t ON t.id = st."teamId"
  WHERE st.id = p_startlist_team_id;
  IF v_team IS NULL THEN RETURN NULL; END IF;

  -- Inscrito con la filial: ¿es de la matriz? Una filial tiene una sola matriz al año.
  SELECT l."mainTeamId", l."mainTeamId", 'main' INTO v_other, v_main, v_role
  FROM public.team_development_links l
  WHERE l.year = p_year AND l."developmentTeamId" = v_team;
  IF NOT FOUND THEN
    v_main := v_team; v_role := 'development';
    PERFORM 1 FROM public.team_development_links l WHERE l.year = p_year AND l."mainTeamId" = v_team;
    IF NOT FOUND THEN RETURN NULL; END IF;
  END IF;

  -- Categoría de la matriz en la temporada de la carrera.
  SELECT CASE WHEN COALESCE(s.category, m.category) IN ('WT', 'WWT') THEN 'worldteam'
              WHEN COALESCE(s.category, m.category) IN ('PT', 'PRW') THEN 'proteam' END
    INTO v_class
  FROM public.teams m
  LEFT JOIN public.team_seasons s ON s."teamId" = m.id AND s.year = p_year
  WHERE m.id = v_main;
  IF v_class IS NULL THEN RETURN NULL; END IF;
  IF v_role = 'main' THEN v_role := v_class; END IF;

  -- Cuenta la afiliación regular vigente el primer día de la carrera; un stagiaire sigue
  -- siendo de su equipo. Con afiliación regular al equipo inscrito no hay distintivo.
  IF EXISTS (
    SELECT 1 FROM public.rider_team_affiliations a JOIN public.teams t ON t.id = a."teamId"
    WHERE a."riderId" = p_rider_id AND a."riderGender" = p_gender AND a.year = p_year
      AND a."affiliationType" = 'regular' AND a.source IS DISTINCT FROM 'startlist_club'
      AND (a."dateFrom" IS NULL OR a."dateFrom" <= v_date)
      AND (a."dateTo" IS NULL OR a."dateTo" >= v_date)
      AND CASE WHEN t."specialEdition" THEN t."parentTeamId" ELSE t.id END = v_team
  ) THEN RETURN NULL; END IF;

  IF EXISTS (
    SELECT 1 FROM public.rider_team_affiliations a JOIN public.teams t ON t.id = a."teamId"
    WHERE a."riderId" = p_rider_id AND a."riderGender" = p_gender AND a.year = p_year
      AND a."affiliationType" = 'regular'
      AND (a."dateFrom" IS NULL OR a."dateFrom" <= v_date)
      AND (a."dateTo" IS NULL OR a."dateTo" >= v_date)
      AND (CASE WHEN t."specialEdition" THEN t."parentTeamId" ELSE t.id END = v_other
        OR (v_role = 'development' AND EXISTS (
          SELECT 1 FROM public.team_development_links l
          WHERE l.year = p_year AND l."mainTeamId" = v_team
            AND l."developmentTeamId" = CASE WHEN t."specialEdition" THEN t."parentTeamId" ELSE t.id END)))
  ) THEN RETURN v_role; END IF;
  RETURN NULL;
END;
$$;
COMMENT ON FUNCTION private.startlist_team_role(text,text,text,integer,text) IS
  'worldteam / proteam: corredor de la matriz (WT/WWT o PT/PRW en la temporada) inscrito con su filial. development: corredor de la filial inscrito con la matriz. NULL: ninguno. La usa startlist_riders_resolved.';

CREATE FUNCTION private.startlist_is_trainee(
  p_startlist_team_id text, p_rider_id text, p_gender text, p_year integer, p_start_date text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_rider_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.startlist_teams st
    JOIN public.teams et ON et.id = st."teamId"
    JOIN public.rider_team_affiliations a
      ON a."teamId" IN (et.id, CASE WHEN et."specialEdition" THEN et."parentTeamId" END)
    WHERE st.id = p_startlist_team_id
      AND a."riderId" = p_rider_id AND a."riderGender" = p_gender AND a.year = p_year
      AND a."affiliationType" = 'trainee'
      AND a."dateFrom" <= NULLIF(p_start_date, '')::date
      AND a."dateTo" >= NULLIF(p_start_date, '')::date)
$$;
REVOKE ALL ON FUNCTION private.startlist_is_trainee(text,text,text,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.startlist_is_trainee(text,text,text,integer,text)
  TO anon, authenticated, service_role, cc_agent, cc_publicador;
COMMENT ON FUNCTION private.startlist_is_trainee(text,text,text,integer,text) IS
  'Stagiaire del equipo inscrito (afiliación trainee vigente el primer día de la carrera). La usa startlist_riders_resolved.';

-- 3) Vista: mismas columnas y una nueva al final, isTrainee.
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
    private.startlist_team_role(sr."teamId", sr."globalRiderId", resolved.gender, r.year, r."startDate") AS "teamRole",
    private.startlist_is_trainee(sr."teamId", sr."globalRiderId", resolved.gender, r.year, r."startDate") AS "isTrainee"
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
         LIMIT 1) hist ON true;

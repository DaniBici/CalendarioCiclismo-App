-- Inscritos y resultados CX: vigencia temporal al enlazar el equipo de la ficha.
-- 1) private.cx_startlist_team_link() comprueba la fecha de la manga en su zona
--    horaria (respaldo Europe/Madrid): una lista de inscritos de fecha futura
--    nunca adelanta ni sobrescribe currentTeamId en cx_riders_*.
-- 2) private.cx_link_rider_team() recibe la fecha de la manga (p_manga_date):
--    - Nunca modifica la ficha si la manga es anterior a currentTeamSince.
--    - Cuando enlaza equipo (ficha vacía o sustitución CLUB -> UCI) en un año
--      natural posterior al historial previo del corredor (resultados o
--      inscritos en un año anterior), fija currentTeamSince = p_manga_date
--      para impedir que el equipo nuevo se retroaplique a mangas anteriores.
-- 3) private.cx_results_team_link() pasa la fecha de la manga a
--    cx_link_rider_team() para mantener paridad completa entre inscritos y
--    resultados. No se modifican las RPC de cabecera de ficha CX.

DROP FUNCTION IF EXISTS private.cx_link_rider_team(boolean, text, text);

CREATE OR REPLACE FUNCTION private.cx_link_rider_team(
  p_male boolean,
  p_rider_id text,
  p_team_id text,
  p_manga_date date DEFAULT NULL
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uci boolean := false;
  v_cur_team text;
  v_cur_since date;
  v_cur_club boolean := false;
  v_has_prev_year boolean := false;
  v_new_since date;
BEGIN
  IF p_rider_id IS NULL OR p_team_id IS NULL THEN
    RETURN;
  END IF;

  SELECT category = 'UCI' INTO v_uci
    FROM public.cx_teams
   WHERE id = p_team_id;
  v_uci := coalesce(v_uci, false);

  IF p_male THEN
    SELECT "currentTeamId", "currentTeamSince"
      INTO v_cur_team, v_cur_since
      FROM public.cx_riders_men
     WHERE id = p_rider_id;
  ELSE
    SELECT "currentTeamId", "currentTeamSince"
      INTO v_cur_team, v_cur_since
      FROM public.cx_riders_women
     WHERE id = p_rider_id;
  END IF;

  IF NOT FOUND OR v_cur_team IS NOT DISTINCT FROM p_team_id THEN
    RETURN;
  END IF;

  -- Una manga anterior a la vigencia del equipo actual nunca modifica la ficha.
  IF p_manga_date IS NOT NULL AND v_cur_since IS NOT NULL AND p_manga_date < v_cur_since THEN
    RETURN;
  END IF;

  -- Solo rellenar un equipo vacío o sustituir un CLUB por un equipo UCI.
  IF v_cur_team IS NOT NULL THEN
    SELECT category = 'CLUB' INTO v_cur_club
      FROM public.cx_teams
     WHERE id = v_cur_team;
    IF NOT (v_uci AND coalesce(v_cur_club, false)) THEN
      RETURN;
    END IF;
  END IF;

  -- Si el corredor ya tiene historial en un año natural anterior, fijar
  -- currentTeamSince a la fecha de esta manga para no retroaplicar hacia atrás.
  v_new_since := v_cur_since;
  IF p_manga_date IS NOT NULL
     AND (v_new_since IS NULL OR extract(year FROM v_new_since) < extract(year FROM p_manga_date)) THEN
    SELECT EXISTS (
      SELECT 1
        FROM public.cx_results res
        JOIN public.cx_races rc ON rc.id = res."raceId"
        LEFT JOIN public.cx_race_categories cat
          ON cat."raceId" = rc.id AND cat.category = res.category
       WHERE res."globalRiderId" = p_rider_id
         AND (left(res.category, 1) = 'M') = p_male
         AND extract(year FROM coalesce(cat."dateKey", rc."dateKey")) < extract(year FROM p_manga_date)
      UNION ALL
      SELECT 1
        FROM public.cx_startlist_riders sr
        JOIN public.cx_races rc ON rc.id = sr."raceId"
        LEFT JOIN public.cx_race_categories cat
          ON cat."raceId" = rc.id AND cat.category = sr.category
       WHERE sr."globalRiderId" = p_rider_id
         AND (left(sr.category, 1) = 'M') = p_male
         AND extract(year FROM coalesce(cat."dateKey", rc."dateKey")) < extract(year FROM p_manga_date)
    ) INTO v_has_prev_year;

    IF v_has_prev_year THEN
      v_new_since := p_manga_date;
    END IF;
  END IF;

  IF p_male THEN
    UPDATE public.cx_riders_men
       SET "currentTeamId" = p_team_id,
           "currentTeamSince" = v_new_since,
           "updatedAt" = now()
     WHERE id = p_rider_id;
  ELSE
    UPDATE public.cx_riders_women
       SET "currentTeamId" = p_team_id,
           "currentTeamSince" = v_new_since,
           "updatedAt" = now()
     WHERE id = p_rider_id;
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION private.cx_startlist_team_link()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_manga date;
  v_today date;
BEGIN
  IF NEW."globalRiderId" IS NULL OR NEW."teamId" IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW."teamId" IS NOT DISTINCT FROM OLD."teamId"
     AND NEW."globalRiderId" IS NOT DISTINCT FROM OLD."globalRiderId" THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(c."dateKey", r."dateKey"),
         (now() AT TIME ZONE coalesce(nullif(btrim(r.timezone), ''), 'Europe/Madrid'))::date
    INTO v_manga, v_today
    FROM public.cx_races r
    LEFT JOIN public.cx_race_categories c
      ON c."raceId" = r.id AND c.category = NEW.category
   WHERE r.id = NEW."raceId";

  -- Inscritos de una manga futura (o sin fecha) nunca adelantan el equipo de la ficha.
  IF v_manga IS NULL OR v_manga > v_today THEN
    RETURN NEW;
  END IF;

  PERFORM private.cx_link_rider_team(
    left(NEW.category, 1) = 'M',
    NEW."globalRiderId",
    NEW."teamId",
    v_manga
  );
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION private.cx_results_team_link()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_male boolean := left(NEW.category,1) = 'M'; v_team_id text; v_source text; v_canon text;
  v_selection boolean; v_ficha_team text; v_since date; v_manga date; v_before_since boolean := false;
  v_startlist_team text;
BEGIN
  v_selection := nullif(btrim(NEW."teamName"),'') IS NOT NULL
    AND lower(NEW."teamName") ~ '(national|nationalmannschaft|nationale ploeg|selecci[oó]n|s[eé]lection)';
  IF nullif(btrim(NEW."teamName"),'') IS NOT NULL AND private.cx_is_no_team(NEW."teamName") AND NOT v_selection THEN
    NEW."teamName" := NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."teamName" IS NOT DISTINCT FROM OLD."teamName"
     AND NEW."globalRiderId" IS NOT DISTINCT FROM OLD."globalRiderId" THEN
    RETURN NEW;
  END IF;
  -- Ficha con equipo: su nombre sustituye al de la fuente desde "currentTeamSince".
  IF NEW."globalRiderId" IS NOT NULL AND NOT v_selection THEN
    IF v_male THEN
      SELECT t.name, r."currentTeamSince" INTO v_ficha_team, v_since FROM public.cx_riders_men r
        JOIN public.cx_teams t ON t.id = r."currentTeamId" WHERE r.id = NEW."globalRiderId";
    ELSE
      SELECT t.name, r."currentTeamSince" INTO v_ficha_team, v_since FROM public.cx_riders_women r
        JOIN public.cx_teams t ON t.id = r."currentTeamId" WHERE r.id = NEW."globalRiderId";
    END IF;
    IF v_ficha_team IS NOT NULL AND v_since IS NOT NULL THEN
      SELECT coalesce(c."dateKey", r."dateKey") INTO v_manga
        FROM public.cx_races r LEFT JOIN public.cx_race_categories c
          ON c."raceId" = r.id AND c.category = NEW.category
       WHERE r.id = NEW."raceId";
      v_before_since := v_manga IS NOT NULL AND v_manga < v_since;
    END IF;
    IF v_ficha_team IS NOT NULL AND NOT v_before_since THEN
      NEW."teamName" := v_ficha_team;
      RETURN NEW;
    END IF;
    -- Manga anterior a "currentTeamSince" sin equipo en la fuente: conservar el de
    -- la lista de inscritos de esa manga sin alterar el equipo futuro de la ficha.
    IF v_before_since AND nullif(btrim(NEW."teamName"),'') IS NULL THEN
      SELECT t.name INTO v_startlist_team
        FROM public.cx_startlist_riders sr
        JOIN public.cx_teams t ON t.id = sr."teamId"
       WHERE sr."raceId" = NEW."raceId"
         AND sr.category = NEW.category
         AND sr."globalRiderId" = NEW."globalRiderId"
       LIMIT 1;
      IF v_startlist_team IS NOT NULL THEN
        NEW."teamName" := v_startlist_team;
        RETURN NEW;
      END IF;
    END IF;
  END IF;
  IF nullif(btrim(NEW."teamName"),'') IS NOT NULL THEN
    SELECT coalesce(c."resultsSourceUrl", r."websiteUrl"),
           coalesce(c."dateKey", r."dateKey")
      INTO v_source, v_manga
      FROM public.cx_races r LEFT JOIN public.cx_race_categories c
        ON c."raceId" = r.id AND c.category = NEW.category
     WHERE r.id = NEW."raceId";
    v_team_id := private.cx_ensure_team(NEW."teamName", CASE WHEN v_male THEN 'male' ELSE 'female' END,
      NEW."isoCode2", NEW."raceId", v_source);
    -- Texto en mayúsculas de la fuente (DataRide, ACN): la fila enlazada toma el
    -- nombre canónico del equipo resuelto por nombre plegado o por alias.
    IF NEW."teamName" = upper(NEW."teamName") AND NEW."teamName" <> lower(NEW."teamName") THEN
      SELECT name INTO v_canon FROM public.cx_teams WHERE id = v_team_id;
      IF v_canon IS NOT NULL THEN
        NEW."teamName" := v_canon;
      END IF;
    END IF;
    -- Una manga anterior a la vigencia no cambia el equipo de la ficha.
    IF NOT v_before_since THEN
      v_team_id := private.cx_team_for_rider(v_team_id, v_male, NEW."globalRiderId", NEW."raceId");
      PERFORM private.cx_link_rider_team(v_male, NEW."globalRiderId", v_team_id, v_manga);
    END IF;
  END IF;
  RETURN NEW;
END $function$;

REVOKE ALL ON FUNCTION private.cx_link_rider_team(boolean, text, text, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.cx_startlist_team_link() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.cx_results_team_link() FROM PUBLIC, anon, authenticated;

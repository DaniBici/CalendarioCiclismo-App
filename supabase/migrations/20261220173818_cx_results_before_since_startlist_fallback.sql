-- Resultados CX: si la manga es anterior a "currentTeamSince" y la fuente no
-- envía equipo (p. ej. DataRide deja vacío el campo), conservar el equipo de la
-- lista de inscritos de esa manga sin modificar el equipo futuro de la ficha.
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
    SELECT coalesce(c."resultsSourceUrl", r."websiteUrl") INTO v_source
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
      PERFORM private.cx_link_rider_team(v_male, NEW."globalRiderId", v_team_id);
    END IF;
  END IF;
  RETURN NEW;
END $function$;

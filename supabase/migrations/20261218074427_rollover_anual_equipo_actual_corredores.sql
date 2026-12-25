-- `riders_*.currentTeamId` solo se recalcula cuando alguien edita una afiliación:
-- ninguna tarea lo hacía al cambiar el año, así que el 1-ene los corredores con
-- afiliación del año nuevo seguían con el equipo del anterior. Esta función
-- recalcula SOLO a los corredores con una afiliación regular del año en curso
-- ya vigente. No toca al resto: un recálculo global dejaría sin equipo a los
-- corredores con equipo actual y sin afiliación del año nuevo.
CREATE OR REPLACE FUNCTION private.rollover_current_team()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_year integer := extract(year from now())::int;
  r record;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT DISTINCT a."riderId" AS rider_id, a."riderGender" AS gender
    FROM public.rider_team_affiliations a
    WHERE a.year = v_year
      AND a."affiliationType" = 'regular'
      AND (a."dateFrom" IS NULL OR a."dateFrom" <= CURRENT_DATE)
      AND (a."dateTo" IS NULL OR a."dateTo" >= CURRENT_DATE)
  LOOP
    PERFORM public.recompute_current_team(r.rider_id, r.gender);
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION private.rollover_current_team() FROM PUBLIC, anon, authenticated;

-- 00:05 UTC del 1-ene (01:05 en Madrid). Debe ser después de las 00:00 UTC:
-- `now()` es UTC y antes seguiría calculando el año anterior.
SELECT cron.schedule('rollover-anual-equipo-actual', '5 0 1 1 *', 'SELECT private.rollover_current_team();');

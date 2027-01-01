-- Regresión de vigencia temporal en private.cx_startlist_team_link() y
-- private.cx_link_rider_team(). Ejecutar siempre con --rollback:
--   node scripts/db/sql.mjs --rollback --file supabase/tests/cx_startlist_team_link.sql
DO $$
DECLARE
  v_tag text := 'cc-cx-tl-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
  v_today date := (now() AT TIME ZONE 'Europe/Madrid')::date;
  v_future date := v_today + 3;
  v_past date := v_today - 10;
  v_prev_year date := make_date(extract(year FROM v_today)::int - 1, 11, 15);
  v_season_cur int := CASE WHEN extract(month FROM v_today) >= 8
    THEN extract(year FROM v_today)::int ELSE extract(year FROM v_today)::int - 1 END;
  v_season_prev int := extract(year FROM v_prev_year)::int;

  v_team_club_old text := v_tag || '_club_old';
  v_team_club_new text := v_tag || '_club_new';
  v_team_uci_old text := v_tag || '_uci_old';
  v_team_uci_new text := v_tag || '_uci_new';

  v_race_future text := v_tag || '_race_future';
  v_race_today text := v_tag || '_race_today';
  v_race_past text := v_tag || '_race_past';
  v_race_prev_year text := v_tag || '_race_prev_year';

  v_r_club_future text := v_tag || '_r_club_future';
  v_r_null_future text := v_tag || '_r_null_future';
  v_r_before_since text := v_tag || '_r_before_since';
  v_r_year_upgrade text := v_tag || '_r_year_upgrade';
  v_r_same_year text := v_tag || '_r_same_year';
  v_r_res_year text := v_tag || '_r_res_year';

  v_got_team text;
  v_got_since date;
  v_got_res_team text;
BEGIN
  INSERT INTO public.cx_teams (id, name, "nameAliases", gender, "countryCode", "uciCode", "colorHex", category)
  VALUES
    (v_team_club_old, 'Club Viejo ' || v_tag, ARRAY[]::text[], 'mixed', 'BE', 'CVO', '#ffffff', 'CLUB'),
    (v_team_club_new, 'Club Nuevo ' || v_tag, ARRAY[]::text[], 'mixed', 'BE', 'CVN', '#ffffff', 'CLUB'),
    (v_team_uci_old,  'UCI Viejo '  || v_tag, ARRAY[]::text[], 'mixed', 'BE', 'UVO', '#ffffff', 'UCI'),
    (v_team_uci_new,  'UCI Nuevo '  || v_tag, ARRAY[]::text[], 'mixed', 'BE', 'UVN', '#ffffff', 'UCI');

  INSERT INTO public.cx_races (id, name, slug, "seasonKey", "seasonStartYear", "dateKey", class, timezone)
  VALUES
    (v_race_future,    'Futura '   || v_tag, v_race_future,    v_season_cur || '-' || right((v_season_cur + 1)::text, 2), v_season_cur, v_future,    'C2', 'Europe/Madrid'),
    (v_race_today,     'Hoy '      || v_tag, v_race_today,     v_season_cur || '-' || right((v_season_cur + 1)::text, 2), v_season_cur, v_today,     'C2', 'Europe/Madrid'),
    (v_race_past,      'Pasada '   || v_tag, v_race_past,      v_season_cur || '-' || right((v_season_cur + 1)::text, 2), v_season_cur, v_past,      'C2', 'Europe/Madrid'),
    (v_race_prev_year, 'Anterior ' || v_tag, v_race_prev_year, v_season_prev || '-' || right((v_season_prev + 1)::text, 2), v_season_prev, v_prev_year, 'C2', 'Europe/Madrid');

  INSERT INTO public.cx_race_categories ("raceId", category, "dateKey")
  VALUES
    (v_race_future,    'ME', v_future),
    (v_race_today,     'ME', v_today),
    (v_race_past,      'ME', v_past),
    (v_race_prev_year, 'ME', v_prev_year),
    (v_race_future,    'WE', v_future);

  INSERT INTO public.cx_riders_men (id, "firstName", "lastName", "currentTeamId", "currentTeamSince")
  VALUES
    (v_r_club_future,  'Test', 'ClubFuture',  v_team_club_old, NULL),
    (v_r_before_since, 'Test', 'BeforeSince', v_team_club_new, v_today),
    (v_r_year_upgrade, 'Test', 'YearUpgrade', v_team_club_old, NULL),
    (v_r_same_year,    'Test', 'SameYear',    NULL,            NULL),
    (v_r_res_year,     'Test', 'ResYear',     NULL,            NULL);

  INSERT INTO public.cx_riders_women (id, "firstName", "lastName", "currentTeamId", "currentTeamSince")
  VALUES
    (v_r_null_future, 'Test', 'NullFuture', NULL, NULL);

  -- 1. Inscrito en manga futura (CLUB -> UCI): no debe adelantar el equipo futuro en la ficha.
  INSERT INTO public.cx_startlist_riders ("raceId", category, "firstName", "lastName", "globalRiderId", "teamId", "sortOrder")
  VALUES (v_race_future, 'ME', 'Test', 'ClubFuture', v_r_club_future, v_team_uci_new, 1);

  SELECT "currentTeamId", "currentTeamSince" INTO v_got_team, v_got_since
    FROM public.cx_riders_men WHERE id = v_r_club_future;
  IF v_got_team IS DISTINCT FROM v_team_club_old OR v_got_since IS NOT NULL THEN
    RAISE EXCEPTION 'Caso 1 fallo: manga futura adelantó equipo (team=%, since=%)', v_got_team, v_got_since;
  END IF;

  -- 2. Inscrita en manga futura (NULL -> UCI): no debe rellenar la ficha antes de la fecha.
  INSERT INTO public.cx_startlist_riders ("raceId", category, "firstName", "lastName", "globalRiderId", "teamId", "sortOrder")
  VALUES (v_race_future, 'WE', 'Test', 'NullFuture', v_r_null_future, v_team_uci_new, 1);

  SELECT "currentTeamId", "currentTeamSince" INTO v_got_team, v_got_since
    FROM public.cx_riders_women WHERE id = v_r_null_future;
  IF v_got_team IS NOT NULL OR v_got_since IS NOT NULL THEN
    RAISE EXCEPTION 'Caso 2 fallo: manga futura rellenó ficha vacía (team=%, since=%)', v_got_team, v_got_since;
  END IF;

  -- 3. Inscrito en manga anterior a currentTeamSince (CLUB nuevo con vigencia hoy, manga pasada con UCI):
  --    no debe sobrescribir el equipo más reciente de la ficha.
  INSERT INTO public.cx_startlist_riders ("raceId", category, "firstName", "lastName", "globalRiderId", "teamId", "sortOrder")
  VALUES (v_race_past, 'ME', 'Test', 'BeforeSince', v_r_before_since, v_team_uci_old, 1);

  SELECT "currentTeamId", "currentTeamSince" INTO v_got_team, v_got_since
    FROM public.cx_riders_men WHERE id = v_r_before_since;
  IF v_got_team IS DISTINCT FROM v_team_club_new OR v_got_since IS DISTINCT FROM v_today THEN
    RAISE EXCEPTION 'Caso 3 fallo: manga anterior a vigencia alteró la ficha (team=%, since=%)', v_got_team, v_got_since;
  END IF;

  -- 4. Corredor con resultado en año natural anterior que recibe equipo UCI en manga de hoy:
  --    actualiza currentTeamId y fija currentTeamSince = v_today para no contaminar el año anterior.
  INSERT INTO public.cx_results ("raceId", category, rank, "riderDisplay", "globalRiderId", "teamName", "sortOrder")
  VALUES (v_race_prev_year, 'ME', 1, 'Test YearUpgrade', v_r_year_upgrade, 'Club Viejo ' || v_tag, 1);

  INSERT INTO public.cx_startlist_riders ("raceId", category, "firstName", "lastName", "globalRiderId", "teamId", "sortOrder")
  VALUES (v_race_today, 'ME', 'Test', 'YearUpgrade', v_r_year_upgrade, v_team_uci_new, 1);

  SELECT "currentTeamId", "currentTeamSince" INTO v_got_team, v_got_since
    FROM public.cx_riders_men WHERE id = v_r_year_upgrade;
  IF v_got_team IS DISTINCT FROM v_team_uci_new OR v_got_since IS DISTINCT FROM v_today THEN
    RAISE EXCEPTION 'Caso 4 fallo: cambio de año natural sin currentTeamSince (team=%, since=%)', v_got_team, v_got_since;
  END IF;

  -- Re-tocar el resultado del año anterior conserva el equipo viejo gracias a currentTeamSince.
  UPDATE public.cx_results
     SET "teamName" = 'Club Viejo ' || v_tag
   WHERE "raceId" = v_race_prev_year AND category = 'ME' AND "globalRiderId" = v_r_year_upgrade;
  SELECT "teamName" INTO v_got_res_team
    FROM public.cx_results
   WHERE "raceId" = v_race_prev_year AND category = 'ME' AND "globalRiderId" = v_r_year_upgrade;
  IF v_got_res_team IS DISTINCT FROM ('Club Viejo ' || v_tag) THEN
    RAISE EXCEPTION 'Caso 4b fallo: resultado del año anterior contaminado (%)', v_got_res_team;
  END IF;

  -- 5. Ficha vacía sin historial de año anterior en manga de hoy: enlaza normalmente con currentTeamSince NULL.
  INSERT INTO public.cx_startlist_riders ("raceId", category, "firstName", "lastName", "globalRiderId", "teamId", "sortOrder")
  VALUES (v_race_today, 'ME', 'Test', 'SameYear', v_r_same_year, v_team_club_new, 2);

  SELECT "currentTeamId", "currentTeamSince" INTO v_got_team, v_got_since
    FROM public.cx_riders_men WHERE id = v_r_same_year;
  IF v_got_team IS DISTINCT FROM v_team_club_new OR v_got_since IS NOT NULL THEN
    RAISE EXCEPTION 'Caso 5 fallo: enlace normal del mismo año alterado (team=%, since=%)', v_got_team, v_got_since;
  END IF;

  -- 6. Resultados CX: corredor sin equipo en año anterior que aparece con equipo en manga de hoy
  --    fija currentTeamSince = v_today y no retroaplica hacia atrás.
  INSERT INTO public.cx_results ("raceId", category, rank, "riderDisplay", "globalRiderId", "teamName", "sortOrder")
  VALUES (v_race_prev_year, 'ME', 2, 'Test ResYear', v_r_res_year, NULL, 2);

  INSERT INTO public.cx_results ("raceId", category, rank, "riderDisplay", "globalRiderId", "teamName", "sortOrder")
  VALUES (v_race_today, 'ME', 1, 'Test ResYear', v_r_res_year, 'Club Nuevo ' || v_tag, 1);

  SELECT "currentTeamId", "currentTeamSince" INTO v_got_team, v_got_since
    FROM public.cx_riders_men WHERE id = v_r_res_year;
  IF v_got_team IS DISTINCT FROM v_team_club_new OR v_got_since IS DISTINCT FROM v_today THEN
    RAISE EXCEPTION 'Caso 6 fallo: resultado de nuevo año sin currentTeamSince (team=%, since=%)', v_got_team, v_got_since;
  END IF;
END $$;

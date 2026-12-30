-- Orden automático de equipos en listas de inscritos sin dorsales oficiales:
-- prioridad por categoría UCI de la temporada (WT/WWT -> PT/PRW -> CT/CTW ->
-- selecciones NTM/NTW -> clubes y resto) + orden alfabético insensible a
-- mayúsculas y tildes del nombre oficial, con st.id como último desempate.
-- Los equipos con algún corredor con dorsal > 0 van siempre primero por su
-- dorsal mínimo, sin alterar el orden oficial por dorsales.
SET lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.reorder_startlist_teams_by_category(p_race_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_updated integer := 0;
BEGIN
  IF p_race_id IS NULL OR btrim(p_race_id) = '' THEN
    RETURN 0;
  END IF;

  WITH race_ctx AS (
    SELECT r.id, r.year
    FROM public.races r
    WHERE r.id = p_race_id
  ),
  dorsal_by_team AS (
    SELECT sr."teamId" AS sl_team_id,
           MIN(sr.dorsal) FILTER (WHERE sr.dorsal > 0) AS min_dorsal
    FROM public.startlist_riders sr
    WHERE sr."raceId" = p_race_id
    GROUP BY sr."teamId"
  ),
  ranked AS (
    SELECT
      st.id,
      (ROW_NUMBER() OVER (
        ORDER BY
          (d.min_dorsal IS NULL) ASC,
          d.min_dorsal ASC NULLS LAST,
          CASE UPPER(COALESCE(NULLIF(btrim(ts.category), ''), NULLIF(btrim(t.category), ''), ''))
            WHEN 'WT'    THEN 1
            WHEN 'WWT'   THEN 1
            WHEN 'PT'    THEN 2
            WHEN 'PRW'   THEN 2
            WHEN 'CT'    THEN 3
            WHEN 'CTW'   THEN 3
            WHEN 'NTM'   THEN 4
            WHEN 'NTW'   THEN 4
            WHEN 'CLUBM' THEN 5
            WHEN 'CLUBW' THEN 5
            ELSE CASE WHEN t."teamKind" = 'selection' THEN 4 ELSE 5 END
          END ASC,
          public.fold_name(
            COALESCE(NULLIF(btrim(ts.name), ''), NULLIF(btrim(t.name), ''), NULLIF(btrim(st."teamName"), ''), '')
          ) COLLATE "C" ASC,
          lower(
            COALESCE(NULLIF(btrim(ts.name), ''), NULLIF(btrim(t.name), ''), NULLIF(btrim(st."teamName"), ''), '')
          ) COLLATE "C" ASC,
          st.id ASC
      ) - 1)::integer AS new_sort_order
    FROM public.startlist_teams st
    JOIN race_ctx rc ON rc.id = st."raceId"
    LEFT JOIN dorsal_by_team d ON d.sl_team_id = st.id
    LEFT JOIN public.teams t ON t.id = st."teamId"
    LEFT JOIN public.team_seasons ts ON ts."teamId" = st."teamId" AND ts.year = rc.year
    WHERE st."raceId" = p_race_id
  )
  UPDATE public.startlist_teams st
  SET "sortOrder" = ranked.new_sort_order
  FROM ranked
  WHERE st.id = ranked.id
    AND st."sortOrder" IS DISTINCT FROM ranked.new_sort_order;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

COMMENT ON FUNCTION public.reorder_startlist_teams_by_category(text) IS
  'Renumera startlist_teams."sortOrder" (0, 1, 2, ...) de una carrera: primero equipos con dorsal > 0 por dorsal mínimo; sin dorsales, por categoría UCI de la temporada (WT/WWT, PT/PRW, CT/CTW, NTM/NTW, clubes/resto) y orden alfabético del nombre oficial.';

REVOKE ALL ON FUNCTION public.reorder_startlist_teams_by_category(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_startlist_teams_by_category(text) TO service_role, cc_agent, cc_results_worker;

CREATE OR REPLACE FUNCTION public.apply_startlist_import(p_import_id uuid, p_overrides jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_job private.startlist_imports%ROWTYPE; v_plan jsonb; v_doc jsonb;
  v_team jsonb; v_row jsonb; v_patch jsonb; v_teams jsonb := '[]'; v_rows jsonb;
  v_team_rows jsonb := '[]'; v_rider_rows jsonb := '[]'; v_result jsonb;
  v_team_id text; v_sl_team_id text; v_sl_rider_id text; v_requested_sl_rider_id text; v_gender text;
  v_resolution record; v_rider_resolution record; v_idx integer := 0;
  v_team_ids text[] := '{}'; v_rider_ids text[] := '{}';
  v_created_riders integer := 0; v_created_teams integer := 0; v_override_key text;
  v_override_matches integer; v_birth date;
BEGIN
  PERFORM private.assert_startlist_import_admin();
  SELECT * INTO STRICT v_job FROM private.startlist_imports WHERE id=p_import_id FOR UPDATE;
  IF v_job.status = 'applied' THEN RETURN v_job.result || jsonb_build_object('alreadyApplied',true); END IF;
  PERFORM 1 FROM public.races WHERE id=v_job.race_id FOR UPDATE;
  IF private.startlist_import_snapshot(v_job.race_id) IS DISTINCT FROM v_job.before_state THEN
    RAISE EXCEPTION 'La lista ha cambiado desde la preparación. Vuelve a prepararla antes de aplicar.' USING ERRCODE='40001';
  END IF;
  IF jsonb_typeof(p_overrides) IS DISTINCT FROM 'object'
     OR (p_overrides - ARRAY['riders','teams']) <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Correcciones inválidas: se admiten riders y teams';
  END IF;
  IF (p_overrides ? 'riders' AND jsonb_typeof(p_overrides->'riders') <> 'object')
     OR (p_overrides ? 'teams' AND jsonb_typeof(p_overrides->'teams') <> 'object') THEN
    RAISE EXCEPTION 'Las correcciones se identifican por dorsal/rowKey e índice de equipo';
  END IF;
  FOR v_override_key IN SELECT jsonb_object_keys(COALESCE(p_overrides->'riders','{}')) LOOP
    SELECT count(*) INTO v_override_matches
    FROM jsonb_array_elements(v_job.document->'teams') t,
      jsonb_array_elements(t->'riders') r
    WHERE r->>'rowKey'=v_override_key OR r->>'dorsal'=v_override_key;
    IF v_override_matches <> 1 THEN
      RAISE EXCEPTION 'Identificador de corredor ajeno o ambiguo en el borrador: %',v_override_key;
    END IF;
  END LOOP;
  FOR v_override_key IN SELECT jsonb_object_keys(COALESCE(p_overrides->'teams','{}')) LOOP
    IF v_override_key !~ '^(0|[1-9][0-9]{0,4})$'
       OR v_override_key::int >= jsonb_array_length(v_job.document->'teams') THEN
      RAISE EXCEPTION 'Índice de equipo ajeno al borrador: %',v_override_key;
    END IF;
  END LOOP;
  FOR v_team IN SELECT value FROM jsonb_array_elements(v_job.document->'teams') LOOP
    v_patch := COALESCE(p_overrides->'teams'->v_idx::text,'{}'::jsonb);
    IF jsonb_typeof(v_patch) IS DISTINCT FROM 'object' OR (v_patch - ARRAY['teamId','teamName']) <> '{}'::jsonb THEN RAISE EXCEPTION 'Campos de equipo no admitidos'; END IF;
    v_team := v_team || v_patch; v_rows := '[]';
    FOR v_row IN SELECT value FROM jsonb_array_elements(v_team->'riders') LOOP
      v_patch := COALESCE(p_overrides->'riders'->(v_row->>'rowKey'),
        p_overrides->'riders'->(v_row->>'dorsal'),'{}'::jsonb);
      IF jsonb_typeof(v_patch) IS DISTINCT FROM 'object' OR (v_patch - ARRAY['firstName','lastName','globalRiderId','countryCode','birthDate','otherNames','uciProfileId','sourceUrl','riderGender','rejectedCandidateIds']) <> '{}'::jsonb THEN
        RAISE EXCEPTION 'Campos de corredor no admitidos';
      END IF;
      v_rows := v_rows || (v_row || v_patch);
    END LOOP;
    v_teams := v_teams || (v_team || jsonb_build_object('riders',v_rows)); v_idx := v_idx + 1;
  END LOOP;
  v_doc := v_job.document || jsonb_build_object('teams',v_teams);
  v_plan := private.plan_startlist_import(v_job.race_id,v_doc,v_job.provisional);
  UPDATE private.startlist_imports SET document=v_doc,plan=v_plan,updated_at=now() WHERE id=p_import_id;
  IF NOT (v_plan->>'ready')::boolean THEN
    RETURN (v_plan-'document') || jsonb_build_object('importId',p_import_id,'status','prepared');
  END IF;
  SELECT gender INTO v_gender FROM public.races WHERE id=v_job.race_id;
  FOR v_team IN SELECT value FROM jsonb_array_elements(v_plan->'document'->'teams') LOOP
    v_team_id := NULLIF(v_team->>'teamId','');
    IF v_team_id IS NULL THEN
      SELECT * INTO v_resolution FROM public.ensure_startlist_team(v_job.race_id,v_team->>'teamName',v_gender);
      IF v_resolution.action NOT IN ('created','reused','ignored') THEN RAISE EXCEPTION 'Equipo pendiente: %',v_team->>'teamName'; END IF;
      v_team_id := v_resolution.team_id;
      IF v_resolution.action='created' THEN v_created_teams := v_created_teams+1; END IF;
    END IF;
    SELECT id INTO v_sl_team_id FROM public.startlist_teams
    WHERE "raceId"=v_job.race_id AND NOT(id=ANY(v_team_ids))
      AND ("teamId"=v_team_id OR public.fold_team_name("teamName")=public.fold_team_name(v_team->>'teamName'))
    ORDER BY ("sortOrder"=(v_team->>'sortOrder')::integer) DESC,id LIMIT 1;
    v_sl_team_id := COALESCE(v_sl_team_id,gen_random_uuid()::text);
    v_team_ids := array_append(v_team_ids,v_sl_team_id);
    v_team_rows := v_team_rows || jsonb_build_object('id',v_sl_team_id,'raceId',v_job.race_id,
      'teamName',COALESCE((SELECT name FROM public.teams WHERE id=v_team_id),v_team->>'teamName'),
      'teamId',v_team_id,'sortOrder',(v_team->>'sortOrder')::integer,
      'isConfirmed',COALESCE((v_team->>'isConfirmed')::boolean,false));
    FOR v_row IN SELECT value FROM jsonb_array_elements(v_team->'riders') LOOP
      IF v_row->>'globalRiderId' IS NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended(v_gender || public.compute_identity_key(v_row->>'firstName',v_row->>'lastName'),0));
        SELECT * INTO v_rider_resolution FROM public.resolve_riders(v_gender,jsonb_build_array(v_row || jsonb_build_object('idx',0)));
        IF v_rider_resolution.matched_id IS NULL THEN RAISE EXCEPTION 'No se pudo crear la ficha de la fila %',v_row->>'rowKey'; END IF;
        IF v_rider_resolution.created THEN
          IF v_gender='male' THEN
            UPDATE public.riders_men SET "birthDate"=(v_row->>'birthDate')::date,
              "otherNames"=NULLIF(v_row->>'otherNames',''),"uciProfileId"=NULLIF(v_row->>'uciProfileId',''),source='startlist_import'
            WHERE id=v_rider_resolution.matched_id;
          ELSE
            UPDATE public.riders_women SET "birthDate"=(v_row->>'birthDate')::date,
              "otherNames"=NULLIF(v_row->>'otherNames',''),"uciProfileId"=NULLIF(v_row->>'uciProfileId',''),source='startlist_import'
            WHERE id=v_rider_resolution.matched_id;
          END IF;
          v_created_riders := v_created_riders+1;
        ELSE
          SELECT "birthDate" INTO v_birth FROM (
            SELECT id,"birthDate" FROM public.riders_men WHERE v_gender='male'
            UNION ALL SELECT id,"birthDate" FROM public.riders_women WHERE v_gender='female'
          ) c WHERE id=v_rider_resolution.matched_id;
          IF v_birth IS DISTINCT FROM (v_row->>'birthDate')::date THEN
            RAISE EXCEPTION 'La ficha ha cambiado durante la importación; vuelve a preparar la fila %',v_row->>'rowKey' USING ERRCODE='40001';
          END IF;
        END IF;
        v_row := v_row || jsonb_build_object('globalRiderId',v_rider_resolution.matched_id);
      END IF;
      v_requested_sl_rider_id := NULLIF(v_row->>'startlistRiderId','');
      v_sl_rider_id := NULL;
      IF v_requested_sl_rider_id IS NOT NULL THEN
        SELECT sr.id INTO v_sl_rider_id FROM public.startlist_riders sr
        WHERE sr.id=v_requested_sl_rider_id AND sr."raceId"=v_job.race_id
          AND NOT(sr.id=ANY(v_rider_ids));
      ELSIF (v_row->>'dorsal')::integer > 0 THEN
        SELECT sr.id INTO v_sl_rider_id FROM public.startlist_riders sr
        WHERE sr."raceId"=v_job.race_id AND sr.dorsal=(v_row->>'dorsal')::int
          AND NOT(sr.id=ANY(v_rider_ids)) ORDER BY sr.id LIMIT 1;
      ELSE
        SELECT sr.id INTO v_sl_rider_id FROM public.startlist_riders sr
        WHERE sr."raceId"=v_job.race_id AND sr."globalRiderId"=v_row->>'globalRiderId'
          AND NOT(sr.id=ANY(v_rider_ids)) ORDER BY sr.id LIMIT 1;
      END IF;
      v_sl_rider_id := COALESCE(v_sl_rider_id,gen_random_uuid()::text);
      v_rider_ids := array_append(v_rider_ids,v_sl_rider_id);
      v_rider_rows := v_rider_rows || (v_row || jsonb_build_object('id',v_sl_rider_id,'raceId',v_job.race_id,'teamId',v_sl_team_id));
    END LOOP;
  END LOOP;
  DELETE FROM public.startlist_riders WHERE "raceId"=v_job.race_id AND NOT(id=ANY(v_rider_ids));
  INSERT INTO public.startlist_teams(id,"raceId","teamName","teamId","sortOrder","isConfirmed")
  SELECT x.id,x."raceId",x."teamName",x."teamId",x."sortOrder",x."isConfirmed"
  FROM jsonb_to_recordset(v_team_rows) AS x(id text,"raceId" text,"teamName" text,"teamId" text,"sortOrder" int,"isConfirmed" boolean)
  ON CONFLICT(id) DO UPDATE SET "teamName"=EXCLUDED."teamName","teamId"=EXCLUDED."teamId",
    "sortOrder"=EXCLUDED."sortOrder","isConfirmed"=EXCLUDED."isConfirmed"
  WHERE (startlist_teams."teamName",startlist_teams."teamId",startlist_teams."sortOrder",startlist_teams."isConfirmed")
    IS DISTINCT FROM (EXCLUDED."teamName",EXCLUDED."teamId",EXCLUDED."sortOrder",EXCLUDED."isConfirmed");
  INSERT INTO public.startlist_riders(id,"raceId","teamId",dorsal,"firstName","lastName","countryCode","globalRiderId","riderGender")
  SELECT x.id,x."raceId",x."teamId",x.dorsal,x."firstName",x."lastName",x."countryCode",x."globalRiderId",x."riderGender"
  FROM jsonb_to_recordset(v_rider_rows) AS x(id text,"raceId" text,"teamId" text,dorsal int,"firstName" text,"lastName" text,"countryCode" text,"globalRiderId" text,"riderGender" text)
  ON CONFLICT(id) DO UPDATE SET "teamId"=EXCLUDED."teamId",dorsal=EXCLUDED.dorsal,
    "firstName"=EXCLUDED."firstName","lastName"=EXCLUDED."lastName",
    "countryCode"=EXCLUDED."countryCode","globalRiderId"=EXCLUDED."globalRiderId","riderGender"=EXCLUDED."riderGender"
  WHERE (startlist_riders."teamId",startlist_riders.dorsal,startlist_riders."firstName",startlist_riders."lastName",startlist_riders."countryCode",startlist_riders."globalRiderId",startlist_riders."riderGender")
    IS DISTINCT FROM (EXCLUDED."teamId",EXCLUDED.dorsal,EXCLUDED."firstName",EXCLUDED."lastName",EXCLUDED."countryCode",EXCLUDED."globalRiderId",EXCLUDED."riderGender");
  DELETE FROM public.startlist_teams WHERE "raceId"=v_job.race_id AND NOT(id=ANY(v_team_ids));
  IF (SELECT count(*) FROM public.startlist_riders WHERE "raceId"=v_job.race_id) <> cardinality(v_rider_ids)
     OR (SELECT count(DISTINCT "globalRiderId") FROM public.startlist_riders WHERE "raceId"=v_job.race_id) <> cardinality(v_rider_ids)
     OR EXISTS(SELECT 1 FROM public.startlist_riders WHERE "raceId"=v_job.race_id AND ("globalRiderId" IS NULL OR "countryCode" IS NULL)) THEN
    RAISE EXCEPTION 'No se cumple la integridad de la lista enriquecida';
  END IF;
  PERFORM public.sync_startlist_riders_to_canonical(v_job.race_id);
  PERFORM public.reorder_startlist_teams_by_category(v_job.race_id);
  PERFORM public.resolve_uci_results(v_job.race_id);
  UPDATE public.races SET "startlistImportedAt"=now(),"startlistProvisional"=v_job.provisional WHERE id=v_job.race_id;
  v_result := jsonb_build_object('importId',p_import_id,'status','applied','ready',true,'raceId',v_job.race_id,
    'teams',cardinality(v_team_ids),'riders',cardinality(v_rider_ids),'createdTeams',v_created_teams,'createdRiders',v_created_riders,'importedAt',now());
  UPDATE private.startlist_imports SET status='applied',result=v_result,updated_at=now() WHERE id=p_import_id;
  RETURN v_result;
END;
$function$;

-- Reordenar las carreras >= 2027 ya cargadas sin dorsales oficiales.
DO $$
DECLARE
  v_race_id text;
BEGIN
  FOR v_race_id IN
    SELECT r.id
    FROM public.races r
    WHERE r.year >= 2027
      AND EXISTS (
        SELECT 1
        FROM public.startlist_teams st
        WHERE st."raceId" = r.id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.startlist_riders sr
        WHERE sr."raceId" = r.id
          AND sr.dorsal > 0
      )
    ORDER BY r.id
  LOOP
    PERFORM public.reorder_startlist_teams_by_category(v_race_id);
  END LOOP;
END;
$$;

-- Catálogo UCI: observar una temporada con parte de las divisiones publicadas.
--
-- La UCI publica primero las divisiones superiores de la temporada nueva y las
-- continentales semanas después. La observación exigía las seis, así que ningún
-- run de enero habría llegado a guardarse. Ahora admite las publicadas, con una
-- barrera equivalente: no puede faltar una división que ya tenga equipos
-- asociados en `uci_catalog_team_links` para esa temporada. En 2026 siguen
-- siendo obligatorias las seis.
-- Sin objetos nuevos: la función conserva propietario, `SECURITY DEFINER` y
-- privilegios; no requiere `GRANT`.

CREATE OR REPLACE FUNCTION private.uci_catalog_observe(p_run uuid, p_token uuid, p_snapshot jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_year integer; v_count integer; v_item record;
BEGIN
  PERFORM private.uci_catalog_lease(p_run,p_token);
  SELECT season INTO v_year FROM private.uci_catalog_control WHERE singleton;
  IF p_snapshot->>'complete' IS DISTINCT FROM 'true' OR p_snapshot->>'version' IS DISTINCT FROM '1'
    OR (p_snapshot->>'year')::integer<>v_year OR octet_length(p_snapshot::text)>16000000
    OR jsonb_typeof(p_snapshot->'records') IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_snapshot->'teams') IS DISTINCT FROM 'object'
    OR p_snapshot->>'collectedAt' IS NULL OR p_snapshot->>'startedAt' IS NULL
    OR (p_snapshot->>'collectedAt')::timestamptz NOT BETWEEN clock_timestamp()-interval '15 minutes' AND clock_timestamp()+interval '1 minute'
    OR (p_snapshot->>'startedAt')::timestamptz NOT BETWEEN clock_timestamp()-interval '130 minutes' AND (p_snapshot->>'collectedAt')::timestamptz
    THEN RAISE EXCEPTION 'invalid_snapshot'; END IF;
  SELECT count(*) INTO v_count FROM jsonb_object_keys(p_snapshot->'records');
  IF v_count NOT BETWEEN 6 AND 6000 THEN RAISE EXCEPTION 'invalid_record_count'; END IF;
  SELECT count(*) INTO v_count FROM jsonb_object_keys(p_snapshot->'teams');
  IF v_count NOT BETWEEN 6 AND 1000 THEN RAISE EXCEPTION 'invalid_team_count'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(p_snapshot->'teams')
      WHERE COALESCE(value->>'category','') NOT IN ('WT','PT','CT','WWT','PRW','CTW'))
    OR EXISTS(SELECT 1 FROM private.uci_catalog_team_links l WHERE l.season=v_year
      AND NOT EXISTS(SELECT 1 FROM jsonb_each(p_snapshot->'teams') t WHERE t.value->>'category'=l.category))
    THEN RAISE EXCEPTION 'incomplete_divisions'; END IF;
  FOR v_item IN SELECT * FROM jsonb_each(p_snapshot->'records') LOOP
    IF v_item.key!~'^[0-9]{1,10}$' OR v_item.value->>'gender' NOT IN ('male','female')
      OR jsonb_typeof(v_item.value->'regular') IS DISTINCT FROM 'array'
      OR jsonb_typeof(v_item.value->'trainees') IS DISTINCT FROM 'array'
      OR v_item.value->'evidence' IS DISTINCT FROM jsonb_build_object('gender',v_item.value->'gender',
        'bio',v_item.value->'bio','regular',v_item.value->'regular','trainees',v_item.value->'trainees',
        'panels',v_item.value->'panels','conflict',v_item.value->'conflict') THEN RAISE EXCEPTION 'invalid_source_record'; END IF;
  END LOOP;
  UPDATE private.uci_catalog_runs SET snapshot=p_snapshot,observed_at=clock_timestamp()
    WHERE id=p_run AND snapshot IS NULL AND status='running';
  IF NOT FOUND THEN RAISE EXCEPTION 'snapshot_already_recorded'; END IF;
  -- Adoptar únicamente las relaciones actuales que ya coinciden con la fuente.
  INSERT INTO private.uci_catalog_baselines(season,gender,profile,team_id)
    SELECT v_year,r.gender,r.profile,l.team_id FROM (
      SELECT 'male' AS gender,"uciProfileId" AS profile,"currentTeamId" AS team FROM public.riders_men
      UNION ALL SELECT 'female',"uciProfileId","currentTeamId" FROM public.riders_women
    ) r JOIN private.uci_catalog_team_links l ON l.season=v_year AND l.gender=r.gender AND l.team_id=r.team
    WHERE p_snapshot->'records'->r.profile->'regular'=jsonb_build_array(l.profile)
      AND p_snapshot->'records'->r.profile->>'conflict'='false'
      AND p_snapshot->'teams'->l.profile->>'name'=l.source_name
    ON CONFLICT DO NOTHING;
END;
$function$;

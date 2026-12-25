-- Wiclax: la manga terminada pasa a oficial en cuanto el cronometrador no la marca como provisional.
--
-- El archivo .clax lleva `prov="1"` en <Epreuve> mientras el cronometrador da la clasificación por provisional (el visor
-- G-Live muestra «Clasificación provisional»). Sin esa marca y con el recorrido terminado (`finito=1`), la clasificación
-- es la del cronometrador. El worker sigue importando provisional (cx_ingest_results no cambia) y, tras importar,
-- llama a esta función para las categorías sin la marca. Solo cambia el estado de categorías provisionales cuyo
-- proveedor es Wiclax: filas, fuente, importación y bloqueo permanecen. Cada promoción queda en
-- private.cx_change_log ('results_auto_official', regla wiclax_timekeeper_final).

CREATE FUNCTION private.cx_promote_wiclax_final(p_race_id text, p_categories text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor text:=coalesce(nullif(nullif(current_setting('role',true),'none'),''),session_user);
  rec record; changed jsonb:='[]'::jsonb; n integer:=0;
BEGIN
  IF actor<>'cc_results_worker' THEN RAISE EXCEPTION 'Worker CX no autorizado' USING ERRCODE='42501'; END IF;
  IF p_race_id IS NULL OR p_categories IS NULL OR cardinality(p_categories)=0
    OR EXISTS(SELECT 1 FROM unnest(p_categories) v WHERE v IS NULL OR v NOT IN ('ME','WE','MU','WU','MJ','WJ')) THEN
    RAISE EXCEPTION 'Categorías CX inválidas' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('cc-cx-auto-official'));
  FOR rec IN SELECT c."raceId" AS race_id,c.category,coalesce(c."dateKey",r."dateKey") AS date_key
    FROM public.cx_race_categories c JOIN public.cx_races r ON r.id=c."raceId"
    WHERE c."raceId"=p_race_id AND c.category=ANY(p_categories)
      AND c."resultsStatus"='provisional' AND c."resultsProvider"='wiclax'
      AND r."editorialStatus"='published' AND NOT r."isCancelled" AND NOT c."isCancelled"
      AND EXISTS(SELECT 1 FROM public.cx_results x WHERE x."raceId"=c."raceId" AND x.category=c.category)
    ORDER BY c.category FOR UPDATE OF c LOOP
    UPDATE public.cx_race_categories SET "resultsStatus"='official' WHERE "raceId"=rec.race_id AND category=rec.category;
    INSERT INTO private.cx_change_log("actorRole",operation,"raceId",category,before,after,evidence)
      VALUES(actor,'results_auto_official',rec.race_id,rec.category,jsonb_build_object('status','provisional'),
        jsonb_build_object('status','official'),
        jsonb_build_object('rule','wiclax_timekeeper_final','dateKey',rec.date_key));
    changed:=changed||jsonb_build_object('raceId',rec.race_id,'category',rec.category,'dateKey',rec.date_key);
    n:=n+1;
  END LOOP;
  RETURN jsonb_build_object('promoted',n,'categories',changed);
END $$;

REVOKE ALL ON FUNCTION private.cx_promote_wiclax_final(text,text[]) FROM PUBLIC,anon,authenticated,service_role,cc_results_worker;
GRANT EXECUTE ON FUNCTION private.cx_promote_wiclax_final(text,text[]) TO cc_results_worker;
COMMENT ON FUNCTION private.cx_promote_wiclax_final(text,text[]) IS
  'Pasa a oficial las categorías CX provisionales de Wiclax que el cronometrador ya no marca como provisionales (prov); solo cc_results_worker.';

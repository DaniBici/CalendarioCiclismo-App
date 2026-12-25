-- Permite listas provisionales de solo equipos (expectedRiderCount = 0, teams >= 1),
-- manteniendo la exigencia de al menos un corredor en listas oficiales definitivas.
DO $$
DECLARE
  plan_def text;
  prep_def text;
  apply_def text;
  old_sig text := 'CREATE OR REPLACE FUNCTION private.plan_startlist_import(p_race_id text, p_document jsonb)';
  new_sig text := 'CREATE OR REPLACE FUNCTION private.plan_startlist_import(p_race_id text, p_document jsonb, p_provisional boolean DEFAULT false)';
  old_check text := $check$IF COALESCE(p_document->>'expectedRiderCount','') !~ '^[1-9][0-9]*$'
     OR (p_document->>'expectedRiderCount')::integer <> v_count THEN$check$;
  new_check text := $check$IF COALESCE(p_document->>'expectedRiderCount','') !~ (CASE WHEN p_provisional THEN '^(0|[1-9][0-9]*)$' ELSE '^[1-9][0-9]*$' END)
     OR (p_document->>'expectedRiderCount')::integer <> v_count THEN$check$;
BEGIN
  plan_def := pg_get_functiondef('private.plan_startlist_import(text,jsonb)'::regprocedure);
  IF strpos(plan_def, old_sig) = 0 OR strpos(plan_def, old_check) = 0 THEN
    RAISE EXCEPTION 'No se encontró la firma o validación esperada en plan_startlist_import';
  END IF;
  plan_def := replace(replace(plan_def, old_sig, new_sig), old_check, new_check);
  EXECUTE plan_def;

  prep_def := pg_get_functiondef('public.prepare_startlist_import(text,jsonb,boolean)'::regprocedure);
  IF strpos(prep_def, 'private.plan_startlist_import(p_race_id,p_document)') = 0 THEN
    RAISE EXCEPTION 'No se encontró la llamada esperada en prepare_startlist_import';
  END IF;
  EXECUTE replace(
    prep_def,
    'private.plan_startlist_import(p_race_id,p_document)',
    'private.plan_startlist_import(p_race_id,p_document,p_provisional)'
  );

  apply_def := pg_get_functiondef('public.apply_startlist_import(uuid,jsonb)'::regprocedure);
  IF strpos(apply_def, 'private.plan_startlist_import(v_job.race_id,v_doc)') = 0 THEN
    RAISE EXCEPTION 'No se encontró la llamada esperada en apply_startlist_import';
  END IF;
  EXECUTE replace(
    apply_def,
    'private.plan_startlist_import(v_job.race_id,v_doc)',
    'private.plan_startlist_import(v_job.race_id,v_doc,v_job.provisional)'
  );

  DROP FUNCTION private.plan_startlist_import(text, jsonb);
END;
$$;

REVOKE ALL ON FUNCTION private.plan_startlist_import(text, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.plan_startlist_import(text, jsonb, boolean) TO service_role;

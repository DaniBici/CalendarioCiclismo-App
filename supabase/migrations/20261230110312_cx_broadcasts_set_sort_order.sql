-- Permite al sincronizador de emisiones CX (cc_broadcasts_worker) renumerar
-- sortOrder de una carrera completa cuando inserta filas antes de emisiones
-- manuales (FloBikes, Play Sports, Pickx+ Sports, RTVE, ČT sport), sin ampliar
-- el permiso UPDATE sobre url, hora ni el resto de columnas de canales ajenos.

CREATE OR REPLACE FUNCTION private.cx_broadcasts_set_sort_order(
  p_race_id text,
  p_ids text[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_expected integer;
  v_distinct integer;
  v_updated integer;
BEGIN
  IF p_race_id IS NULL OR p_ids IS NULL OR coalesce(array_length(p_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Carrera u orden de emisiones inválido' USING ERRCODE = '22023';
  END IF;

  SELECT count(DISTINCT id) INTO v_distinct FROM unnest(p_ids) AS t(id);
  IF v_distinct <> array_length(p_ids, 1) THEN
    RAISE EXCEPTION 'El orden de emisiones contiene IDs duplicados' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_expected
    FROM public.cx_broadcasts
   WHERE "raceId" = p_race_id;

  IF v_expected <> v_distinct THEN
    RAISE EXCEPTION 'El orden no coincide con las emisiones actuales de la carrera %', p_race_id
      USING ERRCODE = '40001';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM unnest(p_ids) AS t(id)
      LEFT JOIN public.cx_broadcasts b ON b.id = t.id AND b."raceId" = p_race_id
     WHERE b.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Algún ID no pertenece a la carrera %', p_race_id
      USING ERRCODE = '40001';
  END IF;

  WITH ordered AS (
    SELECT id, (ord - 1)::integer AS new_sort_order
      FROM unnest(p_ids) WITH ORDINALITY AS t(id, ord)
  )
  UPDATE public.cx_broadcasts b
     SET "sortOrder" = o.new_sort_order
    FROM ordered o
   WHERE b.id = o.id
     AND b."raceId" = p_race_id
     AND b."sortOrder" IS DISTINCT FROM o.new_sort_order;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$function$;

REVOKE ALL ON FUNCTION private.cx_broadcasts_set_sort_order(text, text[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cx_broadcasts_set_sort_order(text, text[])
  TO cc_broadcasts_worker;

COMMENT ON FUNCTION private.cx_broadcasts_set_sort_order(text, text[]) IS
  'Renumera sortOrder (0..n-1) de las emisiones CX de una carrera sin modificar otras columnas.';

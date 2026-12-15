-- Sede de las carreras de ciclocross en inglés. NULL: la web y las apps usan
-- venue también en inglés (mismo criterio que race_days."startLocationEn").
-- Ejemplo: venue «Amberes», "venueEn" «Antwerpen».
-- Los permisos de cx_races son de tabla: anon, authenticated, cc_agent y los
-- roles de lectura leen la columna nueva sin GRANT adicional.
ALTER TABLE public.cx_races ADD COLUMN "venueEn" text
  CONSTRAINT cx_races_venue_en_check CHECK ("venueEn" IS NULL OR btrim("venueEn") <> '');

-- cx_save_race guarda la sede en inglés; sin la clave en p_race conserva la
-- vigente, como tvStatus.
CREATE OR REPLACE FUNCTION public.cx_save_race(p_race jsonb, p_categories jsonb, p_allow_category_removal boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r public.cx_races; c public.cx_race_categories; payload jsonb; previous jsonb;
BEGIN
  PERFORM public.cx_require_admin();
  r:=jsonb_populate_record(NULL::public.cx_races,p_race);
  IF jsonb_typeof(p_categories) IS DISTINCT FROM 'array' OR jsonb_array_length(p_categories)=0
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_categories) v GROUP BY v->>'category' HAVING count(*)>1) THEN
    RAISE EXCEPTION 'Seleccionar categorías únicas' USING ERRCODE='22023';
  END IF;
  IF r.timezone IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=r.timezone) THEN
    RAISE EXCEPTION 'Zona IANA no reconocida' USING ERRCODE='22023';
  END IF;
  r.id:=coalesce(r.id,gen_random_uuid()::text);
  SELECT to_jsonb(x)||jsonb_build_object('categories',coalesce((SELECT jsonb_agg(to_jsonb(y)) FROM public.cx_race_categories y WHERE y."raceId"=r.id),'[]'::jsonb)) INTO previous FROM public.cx_races x WHERE id=r.id FOR UPDATE;
  INSERT INTO public.cx_races(id,name,"nameEn",slug,"slugEn","seasonKey","seasonStartYear","dateKey","endDateKey",class,"countryCode",venue,"venueEn","websiteUrl","tournamentId","colorHex","logoUrl","isCancelled","editorialStatus",timezone,"tvStatus")
    VALUES(r.id,r.name,r."nameEn",r.slug,r."slugEn",r."seasonKey",r."seasonStartYear",r."dateKey",r."endDateKey",r.class,r."countryCode",r.venue,r."venueEn",r."websiteUrl",r."tournamentId",r."colorHex",r."logoUrl",coalesce(r."isCancelled",false),coalesce(r."editorialStatus",'published'),r.timezone,r."tvStatus")
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,"nameEn"=excluded."nameEn",slug=excluded.slug,"slugEn"=excluded."slugEn",
      "seasonKey"=excluded."seasonKey","seasonStartYear"=excluded."seasonStartYear","dateKey"=excluded."dateKey","endDateKey"=excluded."endDateKey",class=excluded.class,
      "countryCode"=excluded."countryCode",venue=excluded.venue,
      "venueEn"=CASE WHEN p_race ? 'venueEn' THEN excluded."venueEn" ELSE cx_races."venueEn" END,"websiteUrl"=excluded."websiteUrl","tournamentId"=excluded."tournamentId","colorHex"=excluded."colorHex","logoUrl"=excluded."logoUrl",
      "isCancelled"=excluded."isCancelled","editorialStatus"=excluded."editorialStatus",timezone=excluded.timezone,
      "tvStatus"=CASE WHEN p_race ? 'tvStatus' THEN excluded."tvStatus" ELSE cx_races."tvStatus" END,"updatedAt"=now();
  IF EXISTS(SELECT 1 FROM public.cx_race_categories x WHERE "raceId"=r.id
    AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_categories) v WHERE v->>'category'=x.category)) THEN
    IF NOT coalesce(p_allow_category_removal,false) THEN
      RAISE EXCEPTION 'Eliminar categorías requiere confirmación explícita; elimina sus datos asociados' USING ERRCODE='22023';
    END IF;
    DELETE FROM public.cx_race_categories x WHERE "raceId"=r.id
      AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_categories) v WHERE v->>'category'=x.category);
  END IF;
  FOR payload IN SELECT value FROM jsonb_array_elements(p_categories) LOOP
    c:=jsonb_populate_record(NULL::public.cx_race_categories,payload);
    IF coalesce(c."dateKey",r."dateKey") NOT BETWEEN r."dateKey" AND coalesce(r."endDateKey",r."dateKey")
      OR (c."startTimeUtc" IS NOT NULL AND (r.timezone IS NULL OR (c."startTimeUtc" AT TIME ZONE r.timezone)::date<>coalesce(c."dateKey",r."dateKey"))) THEN
      RAISE EXCEPTION 'Horario/fecha de categoría fuera de la carrera o sin zona verificada' USING ERRCODE='22023';
    END IF;
    INSERT INTO public.cx_race_categories("raceId",category,"startTimeUtc","dateKey","sortOrder","isCancelled","durationFormat","durationRuleVersion")
      VALUES(r.id,c.category,c."startTimeUtc",c."dateKey",coalesce(c."sortOrder",0),coalesce(c."isCancelled",false),c."durationFormat",c."durationRuleVersion")
      ON CONFLICT("raceId",category) DO UPDATE SET "startTimeUtc"=excluded."startTimeUtc","dateKey"=excluded."dateKey","sortOrder"=excluded."sortOrder","isCancelled"=excluded."isCancelled",
        "durationFormat"=CASE WHEN payload?'durationFormat' THEN excluded."durationFormat" ELSE cx_race_categories."durationFormat" END,
        "durationRuleVersion"=CASE WHEN payload?'durationRuleVersion' THEN excluded."durationRuleVersion" ELSE cx_race_categories."durationRuleVersion" END;
  END LOOP;
  INSERT INTO private.cx_change_log(operation,"raceId",before,after) VALUES('save_race',r.id,previous,jsonb_build_object('race',p_race,'categories',p_categories,'allowCategoryRemoval',p_allow_category_removal));
  RETURN r.id;
END $function$;

-- Cambiar la sede en inglés no altera las generales: no reencola clasificaciones.
CREATE OR REPLACE FUNCTION private.cx_standings_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE old_row jsonb; new_row jsonb; race_id text; target text; source_category text;
BEGIN
  IF TG_OP<>'INSERT' THEN old_row:=to_jsonb(OLD); END IF;
  IF TG_OP<>'DELETE' THEN new_row:=to_jsonb(NEW); END IF;
  IF TG_TABLE_NAME='cx_tournaments' THEN
    IF TG_OP='UPDATE' AND old_row->'pointsScheme' IS NOT DISTINCT FROM new_row->'pointsScheme' THEN RETURN NULL; END IF;
    FOR source_category IN SELECT key FROM jsonb_each(coalesce(old_row#>'{pointsScheme,categories}','{}'))
      WHERE key IN ('ME','WE','MU','WU','MJ','WJ') AND NOT coalesce(new_row#>'{pointsScheme,categories}','{}') ? key LOOP
      target:=coalesce(new_row,old_row)->>'id';
      DELETE FROM public.cx_tournament_standings WHERE "tournamentId"=target AND category=source_category AND source='computed';
      UPDATE public.cx_standings_state SET status=CASE WHEN status='manual' THEN 'manual' ELSE 'pending' END,
        "inputDigest"=NULL,"updatedAt"=now() WHERE "tournamentId"=target AND category=source_category;
      INSERT INTO private.cx_standings_queue("tournamentId",category) VALUES(target,source_category)
        ON CONFLICT ("tournamentId",category) DO UPDATE SET status='pending',generation=cx_standings_queue.generation+1,
          "requestedAt"=now(),"claimedAt"=NULL,"finishedAt"=NULL,"lastError"=NULL;
    END LOOP;
    PERFORM private.cx_enqueue_standings(coalesce(new_row,old_row)->>'id');
  ELSIF TG_TABLE_NAME='cx_races' THEN
    IF TG_OP='UPDATE' AND (old_row - ARRAY['name','nameEn','slug','slugEn','abbrev','colorHex','logoUrl','venue','venueEn','websiteUrl','timezone','tvStatus'])
      IS NOT DISTINCT FROM (new_row - ARRAY['name','nameEn','slug','slugEn','abbrev','colorHex','logoUrl','venue','venueEn','websiteUrl','timezone','tvStatus']) THEN RETURN NULL; END IF;
    PERFORM private.cx_enqueue_standings(old_row->>'tournamentId');
    IF new_row->>'tournamentId' IS DISTINCT FROM old_row->>'tournamentId' THEN PERFORM private.cx_enqueue_standings(new_row->>'tournamentId'); END IF;
    PERFORM private.cx_enqueue_external_round(coalesce(new_row,old_row)->>'id');
  ELSIF TG_TABLE_NAME IN ('cx_riders_men','cx_riders_women') THEN
    IF TG_OP='UPDATE' AND old_row->'birthDate' IS NOT DISTINCT FROM new_row->'birthDate'
      AND old_row->'verified' IS NOT DISTINCT FROM new_row->'verified' THEN RETURN NULL; END IF;
    FOR target,source_category IN SELECT DISTINCT r."tournamentId",x.category FROM public.cx_results x
      JOIN public.cx_races r ON r.id=x."raceId" WHERE r."tournamentId" IS NOT NULL
      AND x."globalRiderId"=coalesce(new_row,old_row)->>'id'
      AND left(x.category,1)=CASE WHEN TG_TABLE_NAME='cx_riders_men' THEN 'M' ELSE 'W' END LOOP
      PERFORM private.cx_enqueue_standings(target,source_category);
    END LOOP;
    FOR race_id,source_category IN SELECT DISTINCT x."raceId",x.category FROM public.cx_results x
      WHERE x."globalRiderId"=coalesce(new_row,old_row)->>'id'
      AND left(x.category,1)=CASE WHEN TG_TABLE_NAME='cx_riders_men' THEN 'M' ELSE 'W' END LOOP
      PERFORM private.cx_enqueue_external_round(race_id,source_category);
    END LOOP;
  ELSE
    IF TG_TABLE_NAME='cx_race_categories' AND TG_OP='UPDATE' AND
      (old_row - ARRAY['startlistImportedAt','winnerName','durationFormat','durationMinutes','durationRuleVersion','durationRuleSourceUrl','scheduleSourceUrl','resultsLockedAt','resultsProvider','resultsInputDigest'])
      IS NOT DISTINCT FROM (new_row - ARRAY['startlistImportedAt','winnerName','durationFormat','durationMinutes','durationRuleVersion','durationRuleSourceUrl','scheduleSourceUrl','resultsLockedAt','resultsProvider','resultsInputDigest']) THEN RETURN NULL; END IF;
    FOR race_id,source_category IN SELECT DISTINCT v.race,v.category FROM
      (VALUES (old_row->>'raceId',old_row->>'category'),(new_row->>'raceId',new_row->>'category')) v(race,category)
      WHERE v.race IS NOT NULL AND v.category IS NOT NULL LOOP
      SELECT "tournamentId" INTO target FROM public.cx_races WHERE id=race_id;
      PERFORM private.cx_enqueue_standings(target,source_category);
      PERFORM private.cx_enqueue_external_round(race_id,source_category);
    END LOOP;
  END IF;
  RETURN NULL;
END $function$;

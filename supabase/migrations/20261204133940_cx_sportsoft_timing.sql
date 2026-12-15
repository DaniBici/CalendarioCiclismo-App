-- SportSoft Timing (vysledky.sportsoft.cz; Janev Cup y otras pruebas checas) como fuente automática de resultados
-- CX del worker.
--
-- cx_race_timing_links admite provider='sportsoft' con "sourceUrl" = portada de la carrera
-- (https://vysledky.sportsoft.cz/race/<id>), "eventId" y ctx NULL y "categoryKeys" obligatorio {rótulo de la
-- competición en la portada («Women / Ženy»): categoría CX}. Los identificadores de competición cambian en cada
-- edición y la portada solo los enlaza cuando hay resultados: el colector los resuelve por el rótulo.
-- cx_ingest_results acepta source='sportsoft' solo con evidence.sportsoft.sourceUrl igual al del enlace y
-- evidence.sportsoft.competition asignada a la manga. El worker publica solo `provisional`, cuando el ganador ha
-- cruzado la meta y la tabla deja de cambiar, y nunca sobre una categoría oficial ni bloqueada. La fuente aporta
-- nacionalidad, año de nacimiento y UCI ID por corredor (resolución y alta de fichas como EQ Timing).
--
-- Sin objetos nuevos: CREATE OR REPLACE conserva los privilegios de cx_ingest_results, y cc_agent ya tiene
-- INSERT/UPDATE sobre cx_race_timing_links para crear el enlace.

ALTER TABLE public.cx_race_categories DROP CONSTRAINT "cx_race_categories_resultsProvider_check";
ALTER TABLE public.cx_race_categories ADD CONSTRAINT "cx_race_categories_resultsProvider_check"
  CHECK (("resultsProvider" = ANY (ARRAY['dataride'::text, 'pdf'::text, 'manual'::text, 'acn'::text, 'wiclax'::text, 'kbwb'::text, 'smartweb'::text, 'golazo'::text, 'zone4'::text, 'chronorace_xco'::text, 'fotofiniss'::text, 'raceresult'::text, 'eqtiming'::text, 'sportsoft'::text])));

ALTER TABLE public.cx_race_timing_links
  DROP CONSTRAINT cx_race_timing_links_provider_check,
  DROP CONSTRAINT cx_race_timing_links_source_check,
  ADD CONSTRAINT cx_race_timing_links_provider_check CHECK (provider = ANY (ARRAY['acn'::text, 'wiclax'::text, 'kbwb'::text, 'smartweb'::text, 'golazo'::text, 'zone4'::text, 'chronorace_xco'::text, 'fotofiniss'::text, 'raceresult'::text, 'eqtiming'::text, 'sportsoft'::text])),
  ADD CONSTRAINT cx_race_timing_links_source_check CHECK ((((provider = 'acn'::text) AND (ctx ~ '^[A-Za-z0-9_.-]{3,80}$'::text) AND ("sourceUrl" IS NULL) AND (("eventId" ~ '^[1-9][0-9]{5,19}$'::text) OR (("eventId" IS NULL) AND (ctx ~ '^[0-9]{8}_[a-z0-9]{2,20}$'::text)))) OR ((provider = 'wiclax'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" ~ '^https://\S+$'::text) AND ("categoryKeys" <> '{}'::jsonb)) OR ((provider = 'kbwb'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" IS NULL) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?((!(@."key" like_regex "^[1-9][0-9]{0,9}$") || @."value".type() != "string") || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath))) OR ((provider = 'smartweb'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" ~ '^https://[a-z0-9.-]+/index\.php/smartweb/inscripciones/clasificacion/[1-9][0-9]*$'::text) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?(@."value".type() != "string" || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath))) OR ((provider = 'golazo'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" ~ '^https://[a-z0-9.-]+/$'::text) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?((!(@."key" like_regex "^uitslagen-[a-z0-9-]+$") || @."value".type() != "string") || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath))) OR ((provider = 'zone4'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" IS NULL) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?((!(@."key" like_regex "^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9a-f]{8}/[^ ].*$") || @."value".type() != "string") || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath))) OR ((provider = 'chronorace_xco'::text) AND ("eventId" IS NULL) AND (ctx ~ '^[0-9]{8}_[a-z0-9]{2,20}$'::text) AND ("sourceUrl" IS NULL) AND ("categoryKeys" = '{}'::jsonb)) OR ((provider = 'fotofiniss'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" ~ '^https://fotofiniss\.lv/sacensibas/[a-z0-9][a-z0-9-]*/rezultati$'::text) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?(@."value".type() != "string" || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath))) OR ((provider = 'raceresult'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" ~ '^https://my\.raceresult\.com/[1-9][0-9]{3,9}/$'::text) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?((!(@."key" like_regex "^[1-9][0-9]{0,3}(/[1-9][0-9]{0,2})?$") || @."value".type() != "string") || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath))) OR ((provider = 'eqtiming'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" ~ '^https://live\.eqtiming\.com/[1-9][0-9]{4,9}$'::text) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?((!(@."key" like_regex "^[^ ].{0,58}$") || @."value".type() != "string") || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath)))) OR ((provider = 'sportsoft'::text) AND ("eventId" IS NULL) AND (ctx IS NULL) AND ("sourceUrl" ~ '^https://vysledky\.sportsoft\.cz/race/[1-9][0-9]{0,6}$'::text) AND ("categoryKeys" <> '{}'::jsonb) AND (NOT jsonb_path_exists("categoryKeys", '$.keyvalue()?((!(@."key" like_regex "^[^ ].{0,79}$") || @."value".type() != "string") || !(@."value" like_regex "^(ME|WE|MU|WU|MJ|WJ)$"))'::jsonpath))));

DO $c$
BEGIN
  EXECUTE format('COMMENT ON TABLE public.cx_race_timing_links IS %L',
    obj_description('public.cx_race_timing_links'::regclass,'pg_class')
    || ' SportSoft (vysledky.sportsoft.cz): competiciones de la portada por rótulo, con UCI ID, año de nacimiento y nacionalidad por corredor.');
  EXECUTE format('COMMENT ON COLUMN public.cx_race_timing_links."categoryKeys" IS %L',
    col_description('public.cx_race_timing_links'::regclass,(SELECT attnum FROM pg_attribute WHERE attrelid='public.cx_race_timing_links'::regclass AND attname='categoryKeys'))
    || ' SportSoft: obligatorio {rótulo de la competición en la portada: categoría CX}.');
END $c$;

CREATE OR REPLACE FUNCTION public.cx_ingest_results(p_race_id text, p_category text, p_rows jsonb, p_status text, p_evidence jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE race public.cx_races; manga public.cx_race_categories; link public.cx_race_uci_links; tlink public.cx_race_timing_links;
  date_key date; source text; digest text; result jsonb; identity jsonb; expected_identity jsonb; male boolean;
  rowv jsonb; rows_resolved jsonb:='[]'::jsonb; riders_linked integer:=0; riders_created integer:=0;
  f_first text; f_last text; cand_id text; cand_count integer; compat_count integer; nat text; dob date; new_id text; overlap integer;
  lic text; prof text; yr integer; uci_state text;
BEGIN
  IF current_user<>'cc_results_worker' THEN PERFORM public.cx_require_admin(); END IF;
  SELECT * INTO manga FROM public.cx_race_categories WHERE "raceId"=p_race_id AND category=p_category FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Manga CX no encontrada' USING ERRCODE='22023'; END IF;
  SELECT * INTO race FROM public.cx_races WHERE id=p_race_id;
  date_key:=coalesce(manga."dateKey",race."dateKey"); source:=p_evidence->>'inputSource';
  IF race."editorialStatus"<>'published' OR race."isCancelled" OR manga."isCancelled"
    OR extract(month FROM race."dateKey") NOT IN (8,9,10,11,12,1,2)
    OR extract(month FROM coalesce(race."endDateKey",race."dateKey")) NOT IN (8,9,10,11,12,1,2)
    OR extract(month FROM date_key) NOT IN (8,9,10,11,12,1,2)
    OR race."dateKey"<make_date(race."seasonStartYear",8,1)
    OR coalesce(race."endDateKey",race."dateKey")>=make_date(race."seasonStartYear"+1,3,1)
    OR date_key NOT BETWEEN race."dateKey" AND coalesce(race."endDateKey",race."dateKey")
    OR p_evidence->>'seasonKey' IS DISTINCT FROM race."seasonKey"
    OR p_evidence->>'dateKey' IS DISTINCT FROM date_key::text
    OR source IS NULL OR source NOT IN ('dataride','pdf','manual','acn','wiclax','kbwb','smartweb','golazo','zone4','chronorace_xco','fotofiniss','raceresult','eqtiming','sportsoft') THEN
    RAISE EXCEPTION 'Carrera/manga no disponible o documento sin correspondencia de fecha/temporada' USING ERRCODE='22023';
  END IF;
  IF current_user='cc_results_worker' AND manga."resultsLockedAt" IS NOT NULL THEN
    RAISE EXCEPTION 'Resultados bloqueados por revisión administrativa' USING ERRCODE='55000'; END IF;
  IF p_status='official' AND (p_evidence->'officialReviewed' IS DISTINCT FROM 'true'::jsonb
    OR coalesce(p_evidence->>'officialReviewSourceUrl','') !~ '^https?://') THEN
    RAISE EXCEPTION 'Oficialización sin revisión explícita y fuente oficial' USING ERRCODE='22023'; END IF;
  IF source='dataride' THEN
    SELECT * INTO link FROM public.cx_race_uci_links WHERE "raceId"=p_race_id;
    IF NOT FOUND OR link."disciplineId"<>3 OR link."seasonId" IS NULL OR link."seasonId"<=0
      OR p_evidence#>>'{dataRide,disciplineId}' IS DISTINCT FROM '3'
      OR p_evidence#>>'{dataRide,competitionId}' IS DISTINCT FROM link."competitionId"::text
      OR p_evidence#>>'{dataRide,seasonId}' IS DISTINCT FROM link."seasonId"::text
      OR coalesce(p_evidence#>>'{dataRide,uciRaceId}','') !~ '^[1-9][0-9]*$'
      OR (link."uciRaceId">0 AND p_evidence#>>'{dataRide,uciRaceId}' IS DISTINCT FROM link."uciRaceId"::text)
      OR coalesce(p_evidence#>>'{dataRide,eventId}','') !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION 'Enlace DataRide CX no corresponde a los identificadores verificados' USING ERRCODE='22023';
    END IF;
  END IF;
  IF source IN ('acn','wiclax','kbwb','smartweb','golazo','zone4','chronorace_xco','fotofiniss','raceresult','eqtiming','sportsoft') THEN
    -- Chronorace xco es el cronometraje oficial de los campeonatos UEC: su meta publica resultados oficiales.
    IF current_user='cc_results_worker' AND p_status<>'provisional' AND source<>'chronorace_xco' THEN
      RAISE EXCEPTION 'El cronometraje (ACN Timing, Wiclax, KBWB, smartweb, Golazo, Zone4, fotofiniss, RaceResult, EQ Timing, SportSoft) solo publica resultados provisionales' USING ERRCODE='22023'; END IF;
    -- Una carrera admite un enlace de cronometraje y, además, el de Golazo: cada fuente acredita el suyo.
    SELECT * INTO tlink FROM public.cx_race_timing_links WHERE "raceId"=p_race_id AND provider=source;
    IF source='acn' AND (NOT FOUND OR tlink.provider<>'acn'
      OR p_evidence#>>'{acn,eventId}' IS DISTINCT FROM tlink."eventId"
      OR p_evidence#>>'{acn,ctx}' IS DISTINCT FROM tlink.ctx) THEN
      RAISE EXCEPTION 'Enlace ACN Timing CX no corresponde a los identificadores verificados' USING ERRCODE='22023';
    END IF;
    IF source='wiclax' AND (NOT FOUND OR tlink.provider<>'wiclax'
      OR p_evidence#>>'{wiclax,sourceUrl}' IS DISTINCT FROM tlink."sourceUrl") THEN
      RAISE EXCEPTION 'Enlace Wiclax CX no corresponde a la URL verificada' USING ERRCODE='22023';
    END IF;
    IF source='kbwb' AND (NOT FOUND OR tlink.provider<>'kbwb'
      OR tlink."categoryKeys"->>(p_evidence#>>'{kbwb,raceId}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace KBWB CX no corresponde a la prueba verificada' USING ERRCODE='22023';
    END IF;
    IF source='smartweb' AND (NOT FOUND OR tlink.provider<>'smartweb'
      OR p_evidence#>>'{smartweb,sourceUrl}' IS DISTINCT FROM tlink."sourceUrl"
      OR tlink."categoryKeys"->>(p_evidence#>>'{smartweb,label}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace smartweb CX no corresponde a la clasificación verificada' USING ERRCODE='22023';
    END IF;
    IF source='golazo' AND (NOT FOUND OR tlink.provider<>'golazo'
      OR p_evidence#>>'{golazo,sourceUrl}' IS DISTINCT FROM tlink."sourceUrl"
      OR tlink."categoryKeys"->>(p_evidence#>>'{golazo,page}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace Golazo CX no corresponde a la página verificada' USING ERRCODE='22023';
    END IF;
    IF source='zone4' AND (NOT FOUND OR tlink.provider<>'zone4'
      OR tlink."categoryKeys"->>(p_evidence#>>'{zone4,key}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace Zone4 CX no corresponde al grupo verificado' USING ERRCODE='22023';
    END IF;
    IF source='chronorace_xco' AND (NOT FOUND OR tlink.provider<>'chronorace_xco'
      OR p_evidence#>>'{chronoraceXco,ctx}' IS DISTINCT FROM tlink.ctx
      OR p_evidence#>>'{chronoraceXco,category}' IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace Chronorace xco CX no corresponde al contexto verificado' USING ERRCODE='22023';
    END IF;
    IF source='fotofiniss' AND (NOT FOUND OR tlink.provider<>'fotofiniss'
      OR p_evidence#>>'{fotofiniss,sourceUrl}' IS DISTINCT FROM tlink."sourceUrl"
      OR tlink."categoryKeys"->>(p_evidence#>>'{fotofiniss,group}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace fotofiniss CX no corresponde al grupo verificado' USING ERRCODE='22023';
    END IF;
    IF source='raceresult' AND (NOT FOUND OR tlink.provider<>'raceresult'
      OR p_evidence#>>'{raceresult,sourceUrl}' IS DISTINCT FROM tlink."sourceUrl"
      OR tlink."categoryKeys"->>(p_evidence#>>'{raceresult,contest}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace RaceResult CX no corresponde al concurso verificado' USING ERRCODE='22023';
    END IF;
    IF source='eqtiming' AND (NOT FOUND OR tlink.provider<>'eqtiming'
      OR p_evidence#>>'{eqtiming,sourceUrl}' IS DISTINCT FROM tlink."sourceUrl"
      OR tlink."categoryKeys"->>(p_evidence#>>'{eqtiming,class}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace EQ Timing CX no corresponde a la clase verificada' USING ERRCODE='22023';
    END IF;
    IF source='sportsoft' AND (NOT FOUND OR tlink.provider<>'sportsoft'
      OR p_evidence#>>'{sportsoft,sourceUrl}' IS DISTINCT FROM tlink."sourceUrl"
      OR tlink."categoryKeys"->>(p_evidence#>>'{sportsoft,competition}') IS DISTINCT FROM p_category) THEN
      RAISE EXCEPTION 'Enlace SportSoft CX no corresponde a la competición verificada' USING ERRCODE='22023';
    END IF;
    -- Una categoría oficial (DataRide o promovida por cx_promote_provisional_results)
    -- no la degrada una lectura provisional del cronometraje. Chronorace xco sí corrige
    -- la clasificación oficial que publicó él mismo (descalificaciones posteriores).
    IF current_user='cc_results_worker' AND manga."resultsStatus"='official'
      AND NOT (source='chronorace_xco' AND p_status='official' AND manga."resultsProvider"='chronorace_xco') THEN
      RETURN jsonb_build_object('raceId',p_race_id,'category',p_category,'status','official','unchanged',true,
        'rows',jsonb_array_length(p_rows),
        'skipped',CASE WHEN manga."resultsProvider"='dataride' THEN 'dataride_official' ELSE 'official' END);
    END IF;
    -- Golazo es la fuente de menor prioridad: el worker no sustituye con ella resultados de otra fuente
    -- (KBWB, DataRide, otro cronometraje o una carga administrativa).
    IF current_user='cc_results_worker' AND source='golazo' AND manga."resultsStatus"<>'pending'
      AND manga."resultsProvider" IS DISTINCT FROM 'golazo' THEN
      RETURN jsonb_build_object('raceId',p_race_id,'category',p_category,'status',manga."resultsStatus",'unchanged',true,
        'rows',jsonb_array_length(p_rows),'skipped','higher_priority','resultsProvider',manga."resultsProvider");
    END IF;
  END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(p_evidence->'identityEvidence') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Filas o evidencia de identidad inválidas' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_populate_recordset(NULL::public.cx_results,p_rows) x WHERE
      (x.rank IS NULL AND x.irm IS NULL) OR (x.rank IS NOT NULL AND x.rank<=0)
      OR (x.irm IS NOT NULL AND x.irm NOT IN ('DNS','DNF','LAP','DSQ','OTL','ABD'))
      OR (x.irm IS NOT NULL AND (x."timeSeconds" IS NOT NULL OR (x.irm<>'LAP' AND x.rank IS NOT NULL))))
    OR EXISTS(SELECT 1 FROM jsonb_populate_recordset(NULL::public.cx_results,p_rows) x WHERE x.rank IS NOT NULL GROUP BY x.rank HAVING count(*)>1) THEN
    RAISE EXCEPTION 'Puesto/estado duplicado o inválido; un IRM no aporta tiempo real de meta' USING ERRCODE='22023'; END IF;
  male:=left(p_category,1)='M';
  FOR identity IN SELECT value FROM jsonb_array_elements(p_rows) WHERE value->>'globalRiderId' IS NOT NULL LOOP
    SELECT to_jsonb(r) INTO expected_identity FROM (
      SELECT id,"firstName","lastName",nationality,"birthDate",verified FROM public.cx_riders_men WHERE male AND id=identity->>'globalRiderId'
      UNION ALL SELECT id,"firstName","lastName",nationality,"birthDate",verified FROM public.cx_riders_women WHERE NOT male AND id=identity->>'globalRiderId'
    ) r;
    IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_evidence->'identityEvidence') e WHERE e=expected_identity) THEN
      RAISE EXCEPTION 'La identidad CX cambió desde la preparación; volver a resolver' USING ERRCODE='40001'; END IF;
  END LOOP;
  IF current_user='cc_results_worker' AND source='dataride' AND p_status='provisional' AND manga."resultsStatus"='official'
    AND manga."resultsSourceUrl" IS NOT DISTINCT FROM p_evidence->>'sourceUrl'
    AND private.cx_results_payload_digest(p_rows)=(SELECT private.cx_results_payload_digest(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x."sortOrder"),'[]'))
      FROM public.cx_results x WHERE x."raceId"=p_race_id AND x.category=p_category) THEN
    RETURN jsonb_build_object('raceId',p_race_id,'category',p_category,'status','official','unchanged',true,'rows',jsonb_array_length(p_rows));
  END IF;
  IF p_status<>'pending' THEN
    FOR rowv IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
      IF rowv->>'globalRiderId' IS NOT NULL
        OR coalesce(btrim(rowv->>'firstName'),'')='' OR coalesce(btrim(rowv->>'lastName'),'')='' THEN
        rows_resolved:=rows_resolved||rowv; CONTINUE;
      END IF;
      nat:=nullif(btrim(coalesce(rowv->>'isoCode2','')),'');
      IF nat IS NULL OR nat!~'^[A-Z]{2}$' THEN rows_resolved:=rows_resolved||rowv; CONTINUE; END IF;
      BEGIN dob:=nullif(btrim(coalesce(rowv->>'birthDate','')),'')::date; EXCEPTION WHEN OTHERS THEN dob:=NULL; END;
      IF dob IS NOT NULL AND (dob<'1900-01-01'::date OR dob>current_date) THEN rows_resolved:=rows_resolved||rowv; CONTINUE; END IF;
      f_first:=public.fold_name(rowv->>'firstName'); f_last:=public.fold_name(rowv->>'lastName');
      IF f_first='' OR f_last='' THEN rows_resolved:=rows_resolved||rowv; CONTINUE; END IF;
      -- ID UCI de licencia y año de nacimiento de la fuente (EQ Timing y otros): resuelven la ficha antes que el
      -- nombre y completan la que se crea. Un ID compartido por varias fichas deja la fila sin enlazar ni crear.
      lic:=nullif(regexp_replace(coalesce(rowv->>'uciLicenseId',''),'\s','','g'),'');
      IF lic IS NOT NULL AND lic!~'^[0-9]{11}$' THEN lic:=NULL; END IF;
      prof:=CASE WHEN lic IS NULL THEN NULL ELSE nullif(ltrim(substr(lic,3,7),'0'),'') END;
      BEGIN yr:=nullif(btrim(coalesce(rowv->>'birthYear','')),'')::integer; EXCEPTION WHEN OTHERS THEN yr:=NULL; END;
      IF yr IS NOT NULL AND (yr<1900 OR yr>extract(year FROM current_date)::integer) THEN yr:=NULL; END IF;
      uci_state:=NULL;
      IF lic IS NOT NULL THEN
        IF male THEN
          SELECT count(*), min(id) INTO STRICT cand_count, cand_id FROM public.cx_riders_men
            WHERE verified AND ("uciLicenseId"=lic OR "uciProfileId"=prof) AND (nationality IS NULL OR nationality=nat);
        ELSE
          SELECT count(*), min(id) INTO STRICT cand_count, cand_id FROM public.cx_riders_women
            WHERE verified AND ("uciLicenseId"=lic OR "uciProfileId"=prof) AND (nationality IS NULL OR nationality=nat);
        END IF;
        IF cand_count=1 THEN uci_state:='linked'; riders_linked:=riders_linked+1;
        ELSIF cand_count>1 THEN uci_state:='ambiguous'; cand_id:=NULL;
        END IF;
      END IF;
      IF uci_state IS NULL THEN
      IF male THEN
        SELECT count(*), min(id) INTO STRICT cand_count, cand_id FROM public.cx_riders_men
          WHERE public.cx_rider_name_matches("firstName","lastName","otherNames",rowv->>'firstName',rowv->>'lastName');
        IF cand_count=1 THEN
          SELECT count(*) INTO STRICT compat_count FROM public.cx_riders_men
            WHERE public.cx_rider_name_matches("firstName","lastName","otherNames",rowv->>'firstName',rowv->>'lastName')
              AND verified AND (nationality IS NULL OR nationality=nat) AND (dob IS NULL OR "birthDate" IS NULL OR "birthDate"=dob OR ("birthDatePrecision"='year' AND date_part('year',"birthDate")=date_part('year',dob)));
          IF compat_count=1 THEN
            SELECT id INTO STRICT cand_id FROM public.cx_riders_men
              WHERE public.cx_rider_name_matches("firstName","lastName","otherNames",rowv->>'firstName',rowv->>'lastName')
                AND verified AND (nationality IS NULL OR nationality=nat) AND (dob IS NULL OR "birthDate" IS NULL OR "birthDate"=dob OR ("birthDatePrecision"='year' AND date_part('year',"birthDate")=date_part('year',dob)));
          ELSE cand_id:=NULL;
          END IF;
        END IF;
        IF cand_count=0 THEN
          new_id:=replace(f_last,' ','-')||'-'||replace(f_first,' ','-'); overlap:=0;
          WHILE EXISTS(SELECT 1 FROM public.cx_riders_men WHERE id=new_id) OR EXISTS(SELECT 1 FROM public.cx_riders_women WHERE id=new_id) LOOP overlap:=overlap+1; new_id:=replace(f_last,' ','-')||'-'||replace(f_first,' ','-')||'-'||overlap; END LOOP;
          INSERT INTO public.cx_riders_men(id,"firstName","lastName",nationality,"birthDate","birthDatePrecision","uciLicenseId","uciProfileId",source,verified)
            VALUES(new_id,initcap(lower(btrim(rowv->>'firstName'))),initcap(lower(btrim(rowv->>'lastName'))),nat,
              coalesce(dob,CASE WHEN yr IS NOT NULL THEN make_date(yr,1,1) END),CASE WHEN dob IS NULL AND yr IS NOT NULL THEN 'year' ELSE 'day' END,
              lic,prof,'results_'||source,true);
          cand_id:=new_id; riders_created:=riders_created+1;
        ELSIF cand_count=1 AND cand_id IS NOT NULL THEN
          riders_linked:=riders_linked+1;
        END IF;
      ELSE
        SELECT count(*), min(id) INTO STRICT cand_count, cand_id FROM public.cx_riders_women
          WHERE public.cx_rider_name_matches("firstName","lastName","otherNames",rowv->>'firstName',rowv->>'lastName');
        IF cand_count=1 THEN
          SELECT count(*) INTO STRICT compat_count FROM public.cx_riders_women
            WHERE public.cx_rider_name_matches("firstName","lastName","otherNames",rowv->>'firstName',rowv->>'lastName')
              AND verified AND (nationality IS NULL OR nationality=nat) AND (dob IS NULL OR "birthDate" IS NULL OR "birthDate"=dob OR ("birthDatePrecision"='year' AND date_part('year',"birthDate")=date_part('year',dob)));
          IF compat_count=1 THEN
            SELECT id INTO STRICT cand_id FROM public.cx_riders_women
              WHERE public.cx_rider_name_matches("firstName","lastName","otherNames",rowv->>'firstName',rowv->>'lastName')
                AND verified AND (nationality IS NULL OR nationality=nat) AND (dob IS NULL OR "birthDate" IS NULL OR "birthDate"=dob OR ("birthDatePrecision"='year' AND date_part('year',"birthDate")=date_part('year',dob)));
          ELSE cand_id:=NULL;
          END IF;
        END IF;
        IF cand_count=0 THEN
          new_id:=replace(f_last,' ','-')||'-'||replace(f_first,' ','-'); overlap:=0;
          WHILE EXISTS(SELECT 1 FROM public.cx_riders_men WHERE id=new_id) OR EXISTS(SELECT 1 FROM public.cx_riders_women WHERE id=new_id) LOOP overlap:=overlap+1; new_id:=replace(f_last,' ','-')||'-'||replace(f_first,' ','-')||'-'||overlap; END LOOP;
          INSERT INTO public.cx_riders_women(id,"firstName","lastName",nationality,"birthDate","birthDatePrecision","uciLicenseId","uciProfileId",source,verified)
            VALUES(new_id,initcap(lower(btrim(rowv->>'firstName'))),initcap(lower(btrim(rowv->>'lastName'))),nat,
              coalesce(dob,CASE WHEN yr IS NOT NULL THEN make_date(yr,1,1) END),CASE WHEN dob IS NULL AND yr IS NOT NULL THEN 'year' ELSE 'day' END,
              lic,prof,'results_'||source,true);
          cand_id:=new_id; riders_created:=riders_created+1;
        ELSIF cand_count=1 AND cand_id IS NOT NULL THEN
          riders_linked:=riders_linked+1;
        END IF;
      END IF;
      END IF;
      IF cand_id IS NOT NULL THEN rowv:=jsonb_set(rowv,'{globalRiderId}',to_jsonb(cand_id)); END IF;
      rows_resolved:=rows_resolved||rowv;
    END LOOP;
    p_rows:=rows_resolved;
  END IF;
  digest:=md5(jsonb_build_object('rows',p_rows,'status',p_status,'evidence',p_evidence-ARRAY['fetchedAt','lockAutomatic'])::text);
  IF manga."resultsInputDigest"=digest AND manga."resultsStatus"=p_status THEN
    IF current_user<>'cc_results_worker' AND ((p_evidence->'lockAutomatic'='false'::jsonb AND manga."resultsLockedAt" IS NOT NULL)
      OR (p_evidence->'lockAutomatic' IS DISTINCT FROM 'false'::jsonb AND manga."resultsLockedAt" IS NULL)) THEN
      UPDATE public.cx_race_categories SET "resultsLockedAt"=CASE WHEN p_evidence->'lockAutomatic'='false'::jsonb THEN NULL ELSE now() END
        WHERE "raceId"=p_race_id AND category=p_category;
      INSERT INTO private.cx_change_log(operation,"raceId",category,before,after,evidence) VALUES('results_lock',p_race_id,p_category,
        to_jsonb(manga."resultsLockedAt"),jsonb_build_object('locked',p_evidence->'lockAutomatic' IS DISTINCT FROM 'false'::jsonb),p_evidence);
    END IF;
    RETURN jsonb_build_object('raceId',p_race_id,'category',p_category,'status',p_status,'unchanged',true,'rows',jsonb_array_length(p_rows),'ridersLinked',riders_linked,'ridersCreated',riders_created);
  END IF;
  result:=public.cx_replace_results(p_race_id,p_category,p_rows,p_status,p_evidence);
  UPDATE public.cx_race_categories SET "resultsInputDigest"=digest WHERE "raceId"=p_race_id AND category=p_category;
  RETURN result||jsonb_build_object('unchanged',false,'digest',digest,'ridersLinked',riders_linked,'ridersCreated',riders_created);
END $function$;

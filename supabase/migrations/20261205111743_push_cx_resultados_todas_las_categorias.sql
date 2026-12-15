-- Ciclocross: un solo aviso de resultados por carrera y día, cuando todas las
-- categorías de ese día (sin cancelar) tienen resultados oficiales. Título con
-- la sede («Ruddervoorde») y texto «Resultados oficiales». La hora de origen es
-- la oficialización de la última categoría; el aviso caduca 12 horas después.
-- El registro usa como clave la primera categoría del día, que es también el
-- ancla del enlace. Los avisos por categoría pendientes se cancelan en la
-- siguiente pasada del worker, porque su fuente deja de existir.

CREATE OR REPLACE FUNCTION private.cx_auto_push_results_source(p_race_id text, p_category text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH ancla AS (
    SELECT coalesce(c."dateKey", r."dateKey") AS dia
    FROM public.cx_race_categories c JOIN public.cx_races r ON r.id = c."raceId"
    WHERE c."raceId" = p_race_id AND c.category = p_category AND NOT c."isCancelled"
  ), dia AS (
    SELECT c.category, c."sortOrder", private.cx_auto_push_source(p_race_id, c.category, 'results') AS src
    FROM public.cx_race_categories c JOIN public.cx_races r ON r.id = c."raceId"
    JOIN ancla a ON coalesce(c."dateKey", r."dateKey") = a.dia
    WHERE c."raceId" = p_race_id AND NOT c."isCancelled"
  )
  SELECT CASE WHEN bool_and(src IS NOT NULL)
               AND (array_agg(category ORDER BY "sortOrder", category))[1] = p_category THEN
      private.cx_auto_push_source(p_race_id, p_category, 'results') || jsonb_build_object(
        'sourceTimeUtc', to_char(max((src->>'sourceTimeUtc')::timestamptz) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'categories', jsonb_agg(src ORDER BY "sortOrder", category))
    END
  FROM dia;
$function$;
REVOKE ALL ON FUNCTION private.cx_auto_push_results_source(text, text) FROM PUBLIC, anon, authenticated, service_role, cc_results_worker;
GRANT EXECUTE ON FUNCTION private.cx_auto_push_results_source(text, text) TO service_role;

-- Comprobación previa al envío: los resultados son el aviso conjunto del día.
CREATE OR REPLACE FUNCTION public.cx_auto_push_is_available(p_notification_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT EXISTS(SELECT 1 FROM private.cx_push_auto_dispatch d
    JOIN public.scheduled_push_notifications n ON n.id=d."scheduledNotificationId"
    CROSS JOIN LATERAL (SELECT CASE d."eventType"
        WHEN 'tv' THEN private.cx_auto_push_tv_source(d."raceId",d.category,d."countryGroup")
        WHEN 'results' THEN private.cx_auto_push_results_source(d."raceId",d.category) END AS src) s
    WHERE n.id=p_notification_id AND n."createdBy"='cx_auto_dispatch' AND n.status IN('pending','processing')
      AND n."cxRaceId"=d."raceId" AND n."raceId" IS NULL AND n."raceDayId" IS NULL AND n.category='cyclocross'
      AND n."deepLink"='cxRace/'||d."raceId"||'#'||d.category AND n."targetLanguages"=ARRAY[d.language]
      AND n."scheduledAt"<=now() AND d."validUntil">now()
      AND d."eventType" IN ('results','tv')
      AND (d."eventType"<>'tv' OR (n."targetCountryGroups"=ARRAY[d."countryGroup"] AND n.kind='tv'
        AND (s.src->>'sourceTimeUtc')::timestamptz<=now()+interval '5 minutes'))
      AND d."sourceDigest"=md5(s.src::text));
$function$;
REVOKE ALL ON FUNCTION public.cx_auto_push_is_available(text) FROM PUBLIC, anon, authenticated, service_role, cc_results_worker;
GRANT EXECUTE ON FUNCTION public.cx_auto_push_is_available(text) TO service_role;

CREATE OR REPLACE FUNCTION private.cx_enqueue_automatic_pushes(p_now timestamp with time zone DEFAULT now(), p_race_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor text:=coalesce(nullif(nullif(current_setting('role',true),'none'),''),session_user);
  rec record; lang text; payload jsonb; digest text; existing private.cx_push_auto_dispatch; queue_status text;
  notification_id text; deadline timestamptz; scheduled_for timestamptz; source_time timestamptz; v_minutes integer;
  v_title text; v_subtitle text; found_count integer:=0; scheduled_count integer:=0; updated_count integer:=0; cancelled_count integer:=0;
  v_today date:=(p_now AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
  IF actor<>'cc_results_worker' THEN RAISE EXCEPTION 'Worker CX no autorizado' USING ERRCODE='42501'; END IF;
  IF p_now IS NULL OR NOT isfinite(p_now) THEN RAISE EXCEPTION 'Fecha inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('cc-cx-push-auto'));
  -- Retirar solo avisos automáticos pendientes. No modificar avisos manuales ni procesados.
  FOR rec IN SELECT d.*,n.status FROM private.cx_push_auto_dispatch d JOIN public.scheduled_push_notifications n ON n.id=d."scheduledNotificationId"
    WHERE n.status='pending' AND n."createdBy"='cx_auto_dispatch' AND (p_race_id IS NULL OR d."raceId"=p_race_id) LOOP
    payload:=CASE rec."eventType"
      WHEN 'tv' THEN private.cx_auto_push_tv_source(rec."raceId",rec.category,rec."countryGroup")
      WHEN 'results' THEN private.cx_auto_push_results_source(rec."raceId",rec.category) END;
    source_time:=(payload->>'sourceTimeUtc')::timestamptz;
    IF payload IS NULL OR (CASE WHEN rec."eventType"='tv' THEN source_time ELSE source_time+interval '12 hours' END)<=p_now THEN
      UPDATE public.scheduled_push_notifications
        SET status='cancelled',"errorMessage"=CASE WHEN rec."eventType"='start' THEN 'Aviso de salida CX retirado' ELSE 'Evento CX vencido o retirado' END
        WHERE id=rec."scheduledNotificationId" AND status='pending';
      IF FOUND THEN cancelled_count:=cancelled_count+1; END IF;
    END IF;
  END LOOP;
  FOR rec IN
    -- Resultados: uno por carrera y día, con la primera categoría del día como ancla.
    SELECT r.id AS race_id,(array_agg(c.category ORDER BY c."sortOrder",c.category))[1] AS category,'results'::text AS kind,''::text AS grp
    FROM public.cx_races r JOIN public.cx_race_categories c ON c."raceId"=r.id
    WHERE (p_race_id IS NULL OR r.id=p_race_id) AND r."editorialStatus"='published' AND NOT r."isCancelled" AND NOT c."isCancelled"
      AND coalesce(c."dateKey",r."dateKey") BETWEEN v_today-1 AND v_today
    GROUP BY r.id,coalesce(c."dateKey",r."dateKey")
    UNION ALL
    SELECT r.id,f.category,'tv',f.country_group
    FROM public.cx_races r CROSS JOIN LATERAL private.cx_tv_first_broadcasts(r.id) f
    WHERE (p_race_id IS NULL OR r.id=p_race_id) AND r."editorialStatus"='published' AND NOT r."isCancelled"
      AND r."dateKey"<=v_today+3 AND coalesce(r."endDateKey",r."dateKey")>=v_today-1
      AND f.category IS NOT NULL AND f.source_time>p_now AND f.source_time<=p_now+interval '48 hours'
    ORDER BY 1,2,3,4 LOOP
    payload:=CASE WHEN rec.kind='tv' THEN private.cx_auto_push_tv_source(rec.race_id,rec.category,rec.grp)
      ELSE private.cx_auto_push_results_source(rec.race_id,rec.category) END;
    IF payload IS NULL THEN CONTINUE; END IF;
    digest:=md5(payload::text);source_time:=(payload->>'sourceTimeUtc')::timestamptz;
    IF rec.kind='tv' THEN
      IF source_time<=p_now THEN CONTINUE; END IF;
      deadline:=source_time;
      scheduled_for:=greatest(source_time-interval '5 minutes',p_now);
      v_minutes:=floor(extract(epoch FROM source_time-scheduled_for)/60)::integer;
      IF v_minutes<1 THEN CONTINUE; END IF;
    ELSE
      -- La última categoría del día se oficializó en las últimas 12 horas.
      IF source_time>p_now OR source_time<p_now-interval '12 hours' THEN CONTINUE; END IF;
      deadline:=source_time+interval '12 hours';
      scheduled_for:=p_now;
    END IF;
    FOREACH lang IN ARRAY ARRAY['es','en'] LOOP
      found_count:=found_count+1;
      IF rec.kind='tv' THEN
        v_title:=CASE WHEN lang='es' THEN payload->>'name' ELSE payload->>'nameEn' END;
        v_subtitle:=(payload->>'channel')||CASE WHEN lang='es' THEN ' en ' ELSE ' in ' END||v_minutes||' min';
      ELSE
        v_title:=CASE WHEN lang='es' THEN payload->>'name' ELSE payload->>'nameEn' END;
        v_subtitle:=CASE WHEN lang='es' THEN 'Resultados oficiales' ELSE 'Official results' END;
      END IF;
      SELECT * INTO existing FROM private.cx_push_auto_dispatch
        WHERE "raceId"=rec.race_id AND category=rec.category AND "eventType"=rec.kind AND language=lang AND "countryGroup"=rec.grp;
      IF FOUND THEN
        SELECT status INTO queue_status FROM public.scheduled_push_notifications WHERE id=existing."scheduledNotificationId";
        -- Una cancelación administrativa, fallo o envío previo conserva prioridad. No rearmar ni reenviar.
        IF queue_status IS DISTINCT FROM 'pending' THEN CONTINUE; END IF;
        IF existing."sourceDigest"=digest THEN CONTINUE; END IF;
        UPDATE public.scheduled_push_notifications SET title=v_title,subtitle=v_subtitle,"scheduledAt"=scheduled_for
          WHERE id=existing."scheduledNotificationId" AND status='pending' AND "createdBy"='cx_auto_dispatch';
        IF NOT FOUND THEN CONTINUE; END IF;
        UPDATE private.cx_push_auto_dispatch SET "sourceDigest"=digest,"validUntil"=deadline,"updatedAt"=p_now
          WHERE "raceId"=rec.race_id AND category=rec.category AND "eventType"=rec.kind AND language=lang AND "countryGroup"=rec.grp;
        updated_count:=updated_count+1;
      ELSE
        notification_id:=gen_random_uuid()::text;
        INSERT INTO public.scheduled_push_notifications(id,title,subtitle,"deepLink","cxRaceId",category,"targetCountryGroups","targetLanguages","scheduledAt",status,"createdBy",kind)
          VALUES(notification_id,v_title,v_subtitle,'cxRace/'||rec.race_id||'#'||rec.category,rec.race_id,'cyclocross',
            CASE WHEN rec.kind='tv' THEN ARRAY[rec.grp] END,ARRAY[lang],scheduled_for,'pending','cx_auto_dispatch',
            CASE WHEN rec.kind='tv' THEN 'tv' END);
        INSERT INTO private.cx_push_auto_dispatch("raceId",category,"eventType",language,"countryGroup","scheduledNotificationId","sourceDigest","validUntil")
          VALUES(rec.race_id,rec.category,rec.kind,lang,rec.grp,notification_id,digest,deadline);
        scheduled_count:=scheduled_count+1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('found',found_count,'scheduled',scheduled_count,'updated',updated_count,'cancelled',cancelled_count);
END $function$
;


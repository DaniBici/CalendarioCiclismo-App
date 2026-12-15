-- Avisos automáticos sin punto centrado y con el nombre de la categoría CX.
-- Títulos de carretera: «Carrera, etapa N». Texto: estado y, tras punto y
-- seguido, recorrido y distancia separados por coma. Ciclocross: «Carrera,
-- Elite masculina» en lugar del código de categoría. Los pendientes de la cola
-- se reescriben con el mismo formato.

CREATE OR REPLACE FUNCTION private.cx_push_category_label(p_category text, p_lang text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN p_lang='en' THEN
    CASE p_category WHEN 'ME' THEN 'Men Elite' WHEN 'WE' THEN 'Women Elite' WHEN 'MU' THEN 'Men Under 23'
      WHEN 'WU' THEN 'Women Under 23' WHEN 'MJ' THEN 'Men Junior' WHEN 'WJ' THEN 'Women Junior' ELSE p_category END
  ELSE
    CASE p_category WHEN 'ME' THEN 'Elite masculina' WHEN 'WE' THEN 'Elite femenina' WHEN 'MU' THEN 'Sub23 masculina'
      WHEN 'WU' THEN 'Sub23 femenina' WHEN 'MJ' THEN 'Júnior masculina' WHEN 'WJ' THEN 'Júnior femenina' ELSE p_category END
  END;
$function$;

REVOKE ALL ON FUNCTION private.cx_push_category_label(text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.auto_dispatch_premium_pushes(window_hours integer DEFAULT 48)
 RETURNS TABLE(action text, event_key text, category text, scheduled_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_now           TIMESTAMPTZ := NOW();
  v_window_end    TIMESTAMPTZ := NOW() + (window_hours::TEXT || ' hours')::INTERVAL;
  rec             RECORD;
  v_event_key     TEXT;
  v_scheduled_for TIMESTAMPTZ;
  v_existing_id   TEXT;
  v_existing_src  TIMESTAMPTZ;
  v_new_id        TEXT;
  v_lang          TEXT;
  v_title         TEXT;
  v_subtitle      TEXT;
  v_route_es      TEXT;
  v_route_en      TEXT;
  v_stage_label_es TEXT;
  v_stage_label_en TEXT;
  v_distance_txt  TEXT;
  v_start_loc     TEXT;
  v_finish_loc    TEXT;
  v_start_loc_en  TEXT;
  v_finish_loc_en TEXT;
BEGIN
  -- ── 1. race_start: T-30 min de neutralStartTimeUtc ────────────
  FOR rec IN
    SELECT rd.id AS race_day_id, r.id AS race_id,
           rd."neutralStartTimeUtc" AS source_time,
           r.name AS race_name, r."nameEn" AS race_name_en,
           rd."stageNumber" AS stage_number,
           rd."startLocation" AS start_loc, rd."finishLocation" AS finish_loc,
           rd."startLocationEn" AS start_loc_en, rd."finishLocationEn" AS finish_loc_en,
           rd."distanceKm" AS distance_km
    FROM race_days rd JOIN races r ON r.id = rd."raceId"
    WHERE rd."neutralStartTimeUtc" IS NOT NULL
      AND rd."isRestDay" = false AND rd."isCancelledDay" = false
      AND r."isCancelled" = false
      AND rd."neutralStartTimeUtc" BETWEEN v_now AND v_window_end
  LOOP
    v_scheduled_for := rec.source_time - INTERVAL '30 minutes';
    IF v_scheduled_for <= v_now THEN CONTINUE; END IF;

    v_start_loc     := NULLIF(btrim(rec.start_loc),     '');
    v_finish_loc    := NULLIF(btrim(rec.finish_loc),    '');
    v_start_loc_en  := NULLIF(btrim(rec.start_loc_en),  '');
    v_finish_loc_en := NULLIF(btrim(rec.finish_loc_en), '');

    IF v_start_loc IS NOT NULL AND v_finish_loc IS NOT NULL THEN
      v_route_es := v_start_loc || ' → ' || v_finish_loc;
    ELSE
      v_route_es := NULL;
    END IF;
    IF COALESCE(v_start_loc_en, v_start_loc) IS NOT NULL
       AND COALESCE(v_finish_loc_en, v_finish_loc) IS NOT NULL THEN
      v_route_en := COALESCE(v_start_loc_en, v_start_loc) || ' → ' ||
                    COALESCE(v_finish_loc_en, v_finish_loc);
    ELSE
      v_route_en := NULL;
    END IF;
    IF rec.distance_km IS NOT NULL THEN
      v_distance_txt := round(rec.distance_km)::TEXT || ' km';
    ELSE
      v_distance_txt := NULL;
    END IF;
    v_stage_label_es := CASE WHEN rec.stage_number IS NOT NULL
                              THEN ', etapa ' || rec.stage_number ELSE '' END;
    v_stage_label_en := CASE WHEN rec.stage_number IS NOT NULL
                              THEN ', stage ' || rec.stage_number ELSE '' END;

    FOREACH v_lang IN ARRAY ARRAY['es', 'en'] LOOP
      v_event_key := 'racestart-' || rec.race_day_id || '-' || v_lang;

      IF v_lang = 'es' THEN
        v_title := rec.race_name || v_stage_label_es;
        v_subtitle := 'Salen en 30 min'
          || COALESCE('. ' || NULLIF(concat_ws(', ', v_route_es, v_distance_txt), ''), '');
      ELSE
        v_title := COALESCE(rec.race_name_en, rec.race_name) || v_stage_label_en;
        v_subtitle := 'Starts in 30 min'
          || COALESCE('. ' || NULLIF(concat_ws(', ', v_route_en, v_distance_txt), ''), '');
      END IF;

      SELECT pad."scheduledNotificationId", pad."sourceTimeUtc" INTO v_existing_id, v_existing_src
        FROM push_auto_dispatch pad
        WHERE pad."eventKey" = v_event_key AND pad.category = 'race_start';
      IF v_existing_id IS NULL THEN
        v_new_id := gen_random_uuid()::TEXT;
        INSERT INTO scheduled_push_notifications (
          id, title, subtitle, "deepLink", "raceId", "raceDayId",
          category, "targetLanguages", "scheduledAt", status, "createdBy"
        ) VALUES (
          v_new_id, v_title, v_subtitle, 'stage/' || rec.race_day_id,
          rec.race_id, rec.race_day_id, 'race_start',
          ARRAY[v_lang], v_scheduled_for, 'pending', 'auto_dispatch'
        );
        INSERT INTO push_auto_dispatch (
          "eventKey", category, "scheduledNotificationId", "sourceTimeUtc", "raceId"
        ) VALUES (v_event_key, 'race_start', v_new_id, rec.source_time, rec.race_id);
        action := 'inserted'; event_key := v_event_key; category := 'race_start'; scheduled_at := v_scheduled_for;
        RETURN NEXT;
      ELSIF v_existing_src IS DISTINCT FROM rec.source_time THEN
        UPDATE scheduled_push_notifications
          SET "scheduledAt" = v_scheduled_for, title = v_title, subtitle = v_subtitle
          WHERE id = v_existing_id AND status = 'pending';
        UPDATE push_auto_dispatch SET "sourceTimeUtc" = rec.source_time, "updatedAt" = v_now
          WHERE "eventKey" = v_event_key AND push_auto_dispatch.category = 'race_start';
        action := 'rescheduled'; event_key := v_event_key; category := 'race_start'; scheduled_at := v_scheduled_for;
        RETURN NEXT;
      END IF;
    END LOOP;
  END LOOP;

  -- ── 2. tv_start: 1 por (jornada, grupo fino, idioma) ──────────
  FOR rec IN
    SELECT b."raceDayId" AS race_day_id, r.id AS race_id,
           r.name AS race_name, r."nameEn" AS race_name_en,
           rd."stageNumber" AS stage_number,
           rd."startLocation" AS start_loc, rd."finishLocation" AS finish_loc,
           rd."startLocationEn" AS start_loc_en, rd."finishLocationEn" AS finish_loc_en,
           gp.user_group,
           MIN(b."startTimeUtc") FILTER (WHERE b.country = ANY(gp.visible_groups)) AS source_time,
           rd."neutralStartTimeUtc" AS neutral_start,
           (SELECT b2.channel
              FROM broadcasts b2
              WHERE b2."raceDayId" = b."raceDayId"
                AND b2.country = ANY(gp.visible_groups)
                AND b2."startTimeUtc" IS NOT NULL
              ORDER BY b2."startTimeUtc" ASC
              LIMIT 1) AS min_channel
    FROM broadcasts b
    JOIN race_days rd ON rd.id = b."raceDayId"
    JOIN races r ON r.id = rd."raceId"
    CROSS JOIN (VALUES
      ('ES',       ARRAY['ALL','EUROPA','ES']::TEXT[]),
      ('PT',       ARRAY['ALL','EUROPA','PT']::TEXT[]),
      ('FR',       ARRAY['ALL','EUROPA','FR']::TEXT[]),
      ('BE',       ARRAY['ALL','EUROPA','BE']::TEXT[]),
      ('NL',       ARRAY['ALL','EUROPA','NL']::TEXT[]),
      ('IT',       ARRAY['ALL','EUROPA','IT']::TEXT[]),
      ('DE_AT_CH', ARRAY['ALL','EUROPA','DE_AT_CH']::TEXT[]),
      ('UK_IE',    ARRAY['ALL','UK_IE']::TEXT[]),
      ('SCANDI',   ARRAY['ALL','EUROPA','SCANDI']::TEXT[]),
      ('EE',       ARRAY['ALL','EUROPA','EE']::TEXT[]),
      ('NORTEAM',  ARRAY['ALL','NORTEAM']::TEXT[]),
      ('LATAM',    ARRAY['ALL','LATAM']::TEXT[]),
      ('ASIAPAC',  ARRAY['ALL','ASIAPAC']::TEXT[]),
      ('MENA',     ARRAY['ALL','MENA']::TEXT[]),
      ('AFRICA',   ARRAY['ALL','AFRICA']::TEXT[])
    ) AS gp(user_group, visible_groups)
    WHERE b."startTimeUtc" IS NOT NULL
      AND rd."isRestDay" = false AND rd."isCancelledDay" = false
      AND r."isCancelled" = false
      AND b.country = ANY(gp.visible_groups)
    GROUP BY b."raceDayId", r.id, r.name, r."nameEn",
             rd."stageNumber", rd."startLocation", rd."finishLocation",
             rd."startLocationEn", rd."finishLocationEn",
             gp.user_group, gp.visible_groups, rd."neutralStartTimeUtc"
    HAVING MIN(b."startTimeUtc") FILTER (WHERE b.country = ANY(gp.visible_groups))
           BETWEEN v_now AND v_window_end
  LOOP
    IF rec.neutral_start IS NOT NULL
       AND rec.source_time - rec.neutral_start <= INTERVAL '30 minutes' THEN
      FOREACH v_lang IN ARRAY ARRAY['es', 'en'] LOOP
        v_event_key := 'tvstart-' || rec.race_day_id || '-' || lower(rec.user_group) || '-' || v_lang;
        SELECT pad."scheduledNotificationId" INTO v_existing_id
          FROM push_auto_dispatch pad
          WHERE pad."eventKey" = v_event_key AND pad.category = 'tv_start';
        IF v_existing_id IS NOT NULL THEN
          UPDATE scheduled_push_notifications SET status = 'cancelled'
            WHERE id = v_existing_id AND status = 'pending';
          DELETE FROM push_auto_dispatch
            WHERE "eventKey" = v_event_key AND push_auto_dispatch.category = 'tv_start';
          action := 'cancelled'; event_key := v_event_key; category := 'tv_start'; scheduled_at := NULL;
          RETURN NEXT;
        END IF;
      END LOOP;
      CONTINUE;
    END IF;

    v_scheduled_for := rec.source_time - INTERVAL '5 minutes';
    IF v_scheduled_for <= v_now THEN CONTINUE; END IF;

    v_start_loc     := NULLIF(btrim(rec.start_loc),     '');
    v_finish_loc    := NULLIF(btrim(rec.finish_loc),    '');
    v_start_loc_en  := NULLIF(btrim(rec.start_loc_en),  '');
    v_finish_loc_en := NULLIF(btrim(rec.finish_loc_en), '');

    IF v_start_loc IS NOT NULL AND v_finish_loc IS NOT NULL THEN
      v_route_es := v_start_loc || ' → ' || v_finish_loc;
    ELSE
      v_route_es := NULL;
    END IF;
    IF COALESCE(v_start_loc_en, v_start_loc) IS NOT NULL
       AND COALESCE(v_finish_loc_en, v_finish_loc) IS NOT NULL THEN
      v_route_en := COALESCE(v_start_loc_en, v_start_loc) || ' → ' ||
                    COALESCE(v_finish_loc_en, v_finish_loc);
    ELSE
      v_route_en := NULL;
    END IF;
    v_stage_label_es := CASE WHEN rec.stage_number IS NOT NULL
                              THEN ', etapa ' || rec.stage_number ELSE '' END;
    v_stage_label_en := CASE WHEN rec.stage_number IS NOT NULL
                              THEN ', stage ' || rec.stage_number ELSE '' END;

    FOREACH v_lang IN ARRAY ARRAY['es', 'en'] LOOP
      v_event_key := 'tvstart-' || rec.race_day_id || '-' || lower(rec.user_group) || '-' || v_lang;

      IF v_lang = 'es' THEN
        v_title := rec.race_name || v_stage_label_es;
        v_subtitle := COALESCE('Empieza la emisión en ' || rec.min_channel,
                               'Empieza la emisión por televisión')
          || COALESCE('. ' || v_route_es, '');
      ELSE
        v_title := COALESCE(rec.race_name_en, rec.race_name) || v_stage_label_en;
        v_subtitle := COALESCE('Broadcast starts on ' || rec.min_channel,
                               'Broadcast starting')
          || COALESCE('. ' || v_route_en, '');
      END IF;

      SELECT pad."scheduledNotificationId", pad."sourceTimeUtc" INTO v_existing_id, v_existing_src
        FROM push_auto_dispatch pad WHERE pad."eventKey" = v_event_key AND pad.category = 'tv_start';
      IF v_existing_id IS NULL THEN
        v_new_id := gen_random_uuid()::TEXT;
        INSERT INTO scheduled_push_notifications (
          id, title, subtitle, "deepLink", "raceId", "raceDayId", category,
          "targetCountryGroups", "targetLanguages", "scheduledAt", status, "createdBy"
        ) VALUES (
          v_new_id, v_title, v_subtitle, 'stage/' || rec.race_day_id,
          rec.race_id, rec.race_day_id, 'tv_start',
          ARRAY[rec.user_group], ARRAY[v_lang], v_scheduled_for, 'pending', 'auto_dispatch'
        );
        INSERT INTO push_auto_dispatch (
          "eventKey", category, "scheduledNotificationId", "sourceTimeUtc", "raceId"
        ) VALUES (v_event_key, 'tv_start', v_new_id, rec.source_time, rec.race_id);
        action := 'inserted'; event_key := v_event_key; category := 'tv_start'; scheduled_at := v_scheduled_for;
        RETURN NEXT;
      ELSIF v_existing_src IS DISTINCT FROM rec.source_time THEN
        UPDATE scheduled_push_notifications
          SET "scheduledAt" = v_scheduled_for, title = v_title, subtitle = v_subtitle
          WHERE id = v_existing_id AND status = 'pending';
        UPDATE push_auto_dispatch SET "sourceTimeUtc" = rec.source_time, "updatedAt" = v_now
          WHERE "eventKey" = v_event_key AND push_auto_dispatch.category = 'tv_start';
        action := 'rescheduled'; event_key := v_event_key; category := 'tv_start'; scheduled_at := v_scheduled_for;
        RETURN NEXT;
      END IF;
    END LOOP;
  END LOOP;

  RETURN;
END;
$function$
;

CREATE OR REPLACE FUNCTION private.trg_road_results_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_day            public.race_days;
  v_race           public.races;
  v_day_id         text;
  v_lang           text;
  v_event_key      text;
  v_title          text;
  v_subtitle       text;
  v_stage_label_es text;
  v_stage_label_en text;
  v_route_es       text;
  v_route_en       text;
  v_start_loc      text;
  v_finish_loc     text;
  v_start_loc_en   text;
  v_finish_loc_en  text;
  v_new_id         text;
BEGIN
  IF COALESCE(NEW."rowCount", 0) <= 0 THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND COALESCE(OLD."rowCount", 0) > 0 THEN RETURN NEW; END IF;

  BEGIN
    SELECT * INTO v_race FROM public.races WHERE id = NEW."raceId";
    IF NOT FOUND OR COALESCE(v_race."isCancelled", false) THEN RETURN NEW; END IF;

    v_day_id := NEW."raceDayId";
    IF v_day_id IS NULL AND NEW."stageNumber" IS NOT NULL THEN
      SELECT id INTO v_day_id FROM public.race_days
      WHERE "raceId" = NEW."raceId" AND "stageNumber" = NEW."stageNumber"
      ORDER BY "neutralStartTimeUtc" ASC NULLS LAST, id ASC LIMIT 1;
    END IF;
    IF v_day_id IS NULL THEN
      SELECT id INTO v_day_id FROM public.race_days
      WHERE "raceId" = NEW."raceId" AND NOT "isRestDay" AND NOT "isCancelledDay"
      ORDER BY "dateKey" DESC, "neutralStartTimeUtc" DESC NULLS LAST, id DESC LIMIT 1;
    END IF;
    IF v_day_id IS NULL THEN RETURN NEW; END IF;

    SELECT * INTO v_day FROM public.race_days WHERE id = v_day_id;
    IF NOT FOUND OR v_day."isRestDay" OR v_day."isCancelledDay" THEN RETURN NEW; END IF;

    IF v_day."dateKey" IS NULL
       OR v_day."dateKey" < to_char((now() AT TIME ZONE 'Europe/Madrid') - interval '1 day', 'YYYY-MM-DD')
       OR v_day."dateKey" > to_char((now() AT TIME ZONE 'Europe/Madrid') + interval '1 day', 'YYYY-MM-DD') THEN
      RETURN NEW;
    END IF;

    IF EXISTS (SELECT 1 FROM public.push_auto_dispatch pad
               WHERE pad.category = 'results'
                 AND pad."eventKey" IN ('results-' || v_day_id || '-es',
                                        'results-' || v_day_id || '-en')) THEN
      RETURN NEW;
    END IF;

    v_start_loc     := NULLIF(btrim(v_day."startLocation"), '');
    v_finish_loc    := NULLIF(btrim(v_day."finishLocation"), '');
    v_start_loc_en  := NULLIF(btrim(v_day."startLocationEn"), '');
    v_finish_loc_en := NULLIF(btrim(v_day."finishLocationEn"), '');
    IF v_start_loc IS NOT NULL AND v_finish_loc IS NOT NULL THEN
      v_route_es := v_start_loc || ' → ' || v_finish_loc;
    END IF;
    IF COALESCE(v_start_loc_en, v_start_loc) IS NOT NULL
       AND COALESCE(v_finish_loc_en, v_finish_loc) IS NOT NULL THEN
      v_route_en := COALESCE(v_start_loc_en, v_start_loc) || ' → ' ||
                    COALESCE(v_finish_loc_en, v_finish_loc);
    END IF;
    v_stage_label_es := CASE WHEN v_day."stageNumber" IS NOT NULL
                              THEN ', etapa ' || v_day."stageNumber" ELSE '' END;
    v_stage_label_en := CASE WHEN v_day."stageNumber" IS NOT NULL
                              THEN ', stage ' || v_day."stageNumber" ELSE '' END;

    FOREACH v_lang IN ARRAY ARRAY['es', 'en'] LOOP
      v_event_key := 'results-' || v_day_id || '-' || v_lang;
      IF v_lang = 'es' THEN
        v_title := v_race.name || v_stage_label_es;
        v_subtitle := 'Resultados disponibles' || COALESCE('. ' || v_route_es, '');
      ELSE
        v_title := COALESCE(v_race."nameEn", v_race.name) || v_stage_label_en;
        v_subtitle := 'Results available' || COALESCE('. ' || v_route_en, '');
      END IF;

      v_new_id := gen_random_uuid()::text;
      INSERT INTO public.scheduled_push_notifications (
        id, title, subtitle, "deepLink", "raceId", "raceDayId",
        category, "targetLanguages", "scheduledAt", status, "createdBy"
      ) VALUES (
        v_new_id, v_title, v_subtitle, 'stage/' || v_day_id,
        v_race.id, v_day_id, 'results', ARRAY[v_lang], now(), 'pending', 'auto_dispatch'
      );
      INSERT INTO public.push_auto_dispatch (
        "eventKey", category, "scheduledNotificationId", "sourceTimeUtc", "raceId"
      ) VALUES (v_event_key, 'results', v_new_id, now(), v_race.id);
    END LOOP;

    BEGIN
      PERFORM public.process_scheduled_push_notifications();
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING '[results-push] no se pudo disparar el procesador: %', SQLERRM;
    END;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[results-push] %', SQLERRM;
  END;

  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION private.cx_enqueue_automatic_pushes(p_now timestamp with time zone DEFAULT now(), p_race_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor text:=coalesce(nullif(nullif(current_setting('role',true),'none'),''),session_user);
  rec record; lang text; payload jsonb; digest text; existing private.cx_push_auto_dispatch; queue_status text;
  notification_id text; deadline timestamptz; scheduled_for timestamptz; source_time timestamptz;
  v_title text; v_subtitle text; found_count integer:=0; scheduled_count integer:=0; updated_count integer:=0; cancelled_count integer:=0;
BEGIN
  IF actor<>'cc_results_worker' THEN RAISE EXCEPTION 'Worker CX no autorizado' USING ERRCODE='42501'; END IF;
  IF p_now IS NULL OR NOT isfinite(p_now) THEN RAISE EXCEPTION 'Fecha inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('cc-cx-push-auto'));
  -- Retirar solo avisos automáticos pendientes. No modificar avisos manuales ni procesados.
  FOR rec IN SELECT d.*,n.status FROM private.cx_push_auto_dispatch d JOIN public.scheduled_push_notifications n ON n.id=d."scheduledNotificationId"
    WHERE n.status='pending' AND n."createdBy"='cx_auto_dispatch' AND (p_race_id IS NULL OR d."raceId"=p_race_id) LOOP
    payload:=private.cx_auto_push_source(rec."raceId",rec.category,rec."eventType");
    source_time:=(payload->>'sourceTimeUtc')::timestamptz;
    IF payload IS NULL OR (CASE WHEN rec."eventType"='start' THEN source_time ELSE source_time+interval '12 hours' END)<=p_now THEN
      UPDATE public.scheduled_push_notifications SET status='cancelled',"errorMessage"='Evento CX vencido o retirado'
        WHERE id=rec."scheduledNotificationId" AND status='pending';
      IF FOUND THEN cancelled_count:=cancelled_count+1; END IF;
    END IF;
  END LOOP;
  FOR rec IN SELECT r.id AS race_id,c.category,k.kind FROM public.cx_races r JOIN public.cx_race_categories c ON c."raceId"=r.id
    CROSS JOIN (VALUES('start'),('results')) k(kind)
    WHERE (p_race_id IS NULL OR r.id=p_race_id) AND r."editorialStatus"='published' AND NOT r."isCancelled" AND NOT c."isCancelled"
      AND r."dateKey">=make_date(r."seasonStartYear",8,1) AND coalesce(r."endDateKey",r."dateKey")<make_date(r."seasonStartYear"+1,3,1)
      AND extract(month FROM coalesce(c."dateKey",r."dateKey")) IN(8,9,10,11,12,1,2)
      AND coalesce(c."dateKey",r."dateKey") BETWEEN r."dateKey" AND coalesce(r."endDateKey",r."dateKey")
      AND ((k.kind='start' AND c."startTimeUtc">p_now AND c."startTimeUtc"<=p_now+interval '48 hours')
        OR (k.kind='results' AND c."resultsImportedAt" BETWEEN p_now-interval '12 hours' AND p_now
          AND coalesce(c."dateKey",r."dateKey") BETWEEN (p_now AT TIME ZONE 'Europe/Madrid')::date-1 AND (p_now AT TIME ZONE 'Europe/Madrid')::date))
    ORDER BY r.id,c.category,k.kind LOOP
    payload:=private.cx_auto_push_source(rec.race_id,rec.category,rec.kind);
    IF payload IS NULL THEN CONTINUE; END IF;
    digest:=md5(payload::text);source_time:=(payload->>'sourceTimeUtc')::timestamptz;
    deadline:=CASE WHEN rec.kind='start' THEN source_time ELSE source_time+interval '12 hours' END;
    scheduled_for:=CASE WHEN rec.kind='start' THEN greatest(source_time-interval '30 minutes',p_now) ELSE p_now END;
    FOREACH lang IN ARRAY ARRAY['es','en'] LOOP
      found_count:=found_count+1;
      v_title:=CASE WHEN lang='es' THEN payload->>'name' ELSE payload->>'nameEn' END||', '||private.cx_push_category_label(rec.category,lang);
      v_subtitle:=CASE WHEN rec.kind='start' THEN CASE WHEN lang='es' THEN 'Salida próxima' ELSE 'Starting soon' END
        ELSE CASE WHEN lang='es' THEN 'Resultados oficiales disponibles' ELSE 'Official results available' END END;
      SELECT * INTO existing FROM private.cx_push_auto_dispatch WHERE "raceId"=rec.race_id AND category=rec.category AND "eventType"=rec.kind AND language=lang;
      IF FOUND THEN
        SELECT status INTO queue_status FROM public.scheduled_push_notifications WHERE id=existing."scheduledNotificationId";
        -- Una cancelación administrativa, fallo o envío previo conserva prioridad. No rearmar ni reenviar.
        IF queue_status IS DISTINCT FROM 'pending' THEN CONTINUE; END IF;
        IF existing."sourceDigest"=digest THEN CONTINUE; END IF;
        UPDATE public.scheduled_push_notifications SET title=v_title,subtitle=v_subtitle,"scheduledAt"=scheduled_for
          WHERE id=existing."scheduledNotificationId" AND status='pending' AND "createdBy"='cx_auto_dispatch';
        IF NOT FOUND THEN CONTINUE; END IF;
        UPDATE private.cx_push_auto_dispatch SET "sourceDigest"=digest,"validUntil"=deadline,"updatedAt"=p_now
          WHERE "raceId"=rec.race_id AND category=rec.category AND "eventType"=rec.kind AND language=lang;
        updated_count:=updated_count+1;
      ELSE
        notification_id:=gen_random_uuid()::text;
        INSERT INTO public.scheduled_push_notifications(id,title,subtitle,"deepLink","cxRaceId",category,"targetLanguages","scheduledAt",status,"createdBy")
          VALUES(notification_id,v_title,v_subtitle,'cxRace/'||rec.race_id||'#'||rec.category,rec.race_id,'cyclocross',ARRAY[lang],scheduled_for,'pending','cx_auto_dispatch');
        INSERT INTO private.cx_push_auto_dispatch("raceId",category,"eventType",language,"scheduledNotificationId","sourceDigest","validUntil")
          VALUES(rec.race_id,rec.category,rec.kind,lang,notification_id,digest,deadline);
        scheduled_count:=scheduled_count+1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('found',found_count,'scheduled',scheduled_count,'updated',updated_count,'cancelled',cancelled_count);
END $function$
;

UPDATE public.scheduled_push_notifications
SET title = replace(replace(title, ' · Etapa ', ', etapa '), ' · Stage ', ', stage '),
    subtitle = replace(regexp_replace(subtitle, ' · ', '. '), ' · ', ', ')
WHERE status = 'pending' AND "createdBy" = 'auto_dispatch'
  AND (title LIKE '% · %' OR subtitle LIKE '% · %');

UPDATE public.scheduled_push_notifications
SET title = regexp_replace(title, ' · [A-Z]{2}$', '') || ', '
  || private.cx_push_category_label(substring(title FROM ' · ([A-Z]{2})$'), "targetLanguages"[1])
WHERE status = 'pending' AND "createdBy" = 'cx_auto_dispatch' AND title ~ ' · [A-Z]{2}$';

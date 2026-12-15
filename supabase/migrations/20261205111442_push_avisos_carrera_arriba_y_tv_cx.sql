-- Avisos automáticos con la carrera en el título y un solo dato en el texto.
--
-- Carretera. Salida: «Salida en 30 min. Lebu → San Pedro de la Paz, 152 km»;
-- sin meta cargada, solo la salida («Lieja, 260 km»). Emisión: «Eurosport
-- (HBO Max) en 5 min», sin recorrido. Resultados: «Resultados de la etapa» o
-- «Resultados de la carrera».
--
-- Ciclocross. Se retira el aviso de salida de cada manga. Se añade el de la
-- primera emisión del día por grupo de países, 5 minutos antes: título con la
-- sede («Ruddervoorde») y texto «Canal en 5 min». Resultados: «Ruddervoorde,
-- Elite masculina» y «Resultados oficiales».
--
-- scheduled_push_notifications.kind = 'tv' marca los avisos de emisión:
-- send-push añade el icono de TV en Android y la miniatura en iOS.

ALTER TABLE public.scheduled_push_notifications
  ADD COLUMN kind text CONSTRAINT chk_scheduled_push_kind CHECK (kind IN ('tv'));
COMMENT ON COLUMN public.scheduled_push_notifications.kind IS
  'Estilo del aviso. tv: aviso de emisión, con icono de TV en las apps.';

-- Registro CX: el aviso de emisión lleva grupo de países en la clave.
ALTER TABLE private.cx_push_auto_dispatch
  ADD COLUMN "countryGroup" text NOT NULL DEFAULT '';
ALTER TABLE private.cx_push_auto_dispatch
  DROP CONSTRAINT "cx_push_auto_dispatch_eventType_check",
  ADD CONSTRAINT "cx_push_auto_dispatch_eventType_check"
    CHECK ("eventType" IN ('start','results','tv')),
  ADD CONSTRAINT "cx_push_auto_dispatch_countryGroup_check"
    CHECK (("eventType" = 'tv') = ("countryGroup" <> '')),
  DROP CONSTRAINT cx_push_auto_dispatch_pkey,
  ADD PRIMARY KEY ("raceId", category, "eventType", language, "countryGroup");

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
    v_start_loc_en  := COALESCE(NULLIF(btrim(rec.start_loc_en),  ''), v_start_loc);
    v_finish_loc_en := COALESCE(NULLIF(btrim(rec.finish_loc_en), ''), v_finish_loc);

    -- Sin meta cargada, el recorrido es solo la salida («Lieja, 260 km»).
    v_route_es := CASE WHEN v_finish_loc IS NOT NULL AND v_start_loc IS NOT NULL
                       THEN v_start_loc || ' → ' || v_finish_loc ELSE v_start_loc END;
    v_route_en := CASE WHEN v_finish_loc_en IS NOT NULL AND v_start_loc_en IS NOT NULL
                       THEN v_start_loc_en || ' → ' || v_finish_loc_en ELSE v_start_loc_en END;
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
        v_subtitle := 'Salida en 30 min'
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

    v_stage_label_es := CASE WHEN rec.stage_number IS NOT NULL
                              THEN ', etapa ' || rec.stage_number ELSE '' END;
    v_stage_label_en := CASE WHEN rec.stage_number IS NOT NULL
                              THEN ', stage ' || rec.stage_number ELSE '' END;

    FOREACH v_lang IN ARRAY ARRAY['es', 'en'] LOOP
      v_event_key := 'tvstart-' || rec.race_day_id || '-' || lower(rec.user_group) || '-' || v_lang;

      IF v_lang = 'es' THEN
        v_title := rec.race_name || v_stage_label_es;
        v_subtitle := COALESCE(NULLIF(btrim(rec.min_channel), ''), 'Emisión') || ' en 5 min';
      ELSE
        v_title := COALESCE(rec.race_name_en, rec.race_name) || v_stage_label_en;
        v_subtitle := COALESCE(NULLIF(btrim(rec.min_channel), ''), 'Broadcast') || ' in 5 min';
      END IF;

      SELECT pad."scheduledNotificationId", pad."sourceTimeUtc" INTO v_existing_id, v_existing_src
        FROM push_auto_dispatch pad WHERE pad."eventKey" = v_event_key AND pad.category = 'tv_start';
      IF v_existing_id IS NULL THEN
        v_new_id := gen_random_uuid()::TEXT;
        INSERT INTO scheduled_push_notifications (
          id, title, subtitle, "deepLink", "raceId", "raceDayId", category,
          "targetCountryGroups", "targetLanguages", "scheduledAt", status, "createdBy", kind
        ) VALUES (
          v_new_id, v_title, v_subtitle, 'stage/' || rec.race_day_id,
          rec.race_id, rec.race_day_id, 'tv_start',
          ARRAY[rec.user_group], ARRAY[v_lang], v_scheduled_for, 'pending', 'auto_dispatch', 'tv'
        );
        INSERT INTO push_auto_dispatch (
          "eventKey", category, "scheduledNotificationId", "sourceTimeUtc", "raceId"
        ) VALUES (v_event_key, 'tv_start', v_new_id, rec.source_time, rec.race_id);
        action := 'inserted'; event_key := v_event_key; category := 'tv_start'; scheduled_at := v_scheduled_for;
        RETURN NEXT;
      ELSIF v_existing_src IS DISTINCT FROM rec.source_time THEN
        UPDATE scheduled_push_notifications
          SET "scheduledAt" = v_scheduled_for, title = v_title, subtitle = v_subtitle, kind = 'tv'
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

    v_stage_label_es := CASE WHEN v_day."stageNumber" IS NOT NULL
                              THEN ', etapa ' || v_day."stageNumber" ELSE '' END;
    v_stage_label_en := CASE WHEN v_day."stageNumber" IS NOT NULL
                              THEN ', stage ' || v_day."stageNumber" ELSE '' END;

    FOREACH v_lang IN ARRAY ARRAY['es', 'en'] LOOP
      v_event_key := 'results-' || v_day_id || '-' || v_lang;
      IF v_lang = 'es' THEN
        v_title := v_race.name || v_stage_label_es;
        v_subtitle := CASE WHEN v_day."stageNumber" IS NOT NULL
                           THEN 'Resultados de la etapa' ELSE 'Resultados de la carrera' END;
      ELSE
        v_title := COALESCE(v_race."nameEn", v_race.name) || v_stage_label_en;
        v_subtitle := CASE WHEN v_day."stageNumber" IS NOT NULL
                           THEN 'Stage results' ELSE 'Race results' END;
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

CREATE OR REPLACE FUNCTION private.cx_auto_push_source(p_race_id text, p_category text, p_event_type text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN p_event_type='start' AND c."startTimeUtc" IS NOT NULL AND c."durationMinutes" IS NOT NULL
      AND c."durationRuleVersion"='2026-07-01' THEN
      jsonb_build_object('sourceTimeUtc',to_char(c."startTimeUtc" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'format',c."durationFormat",'rule',c."durationRuleVersion")
    WHEN p_event_type='results' AND c."resultsStatus"='official' AND c."resultsImportedAt" IS NOT NULL
      AND c."resultsSourceUrl" ~ '^https?://' AND EXISTS(SELECT 1 FROM public.cx_results x WHERE x."raceId"=r.id
        AND x.category=c.category AND x.rank=1 AND x.irm IS NULL) THEN
      jsonb_build_object('sourceTimeUtc',to_char(c."resultsImportedAt" AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'sourceUrl',c."resultsSourceUrl",'resultsDigest',(SELECT md5(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x."sortOrder",x.id),'[]')::text)
          FROM public.cx_results x WHERE x."raceId"=r.id AND x.category=c.category))
    -- Emisión: la hora y el canal los añade cx_auto_push_tv_source por grupo de países.
    WHEN p_event_type='tv' THEN '{}'::jsonb
    ELSE NULL END || jsonb_build_object('raceId',r.id,'category',c.category,'eventType',p_event_type,
      'dateKey',coalesce(c."dateKey",r."dateKey"),'name',r.name,'nameEn',coalesce(nullif(btrim(r."nameEn"),''),r.name))
  FROM public.cx_races r
  JOIN public.cx_race_categories c ON c."raceId"=r.id AND c.category=p_category
  LEFT JOIN public.cx_tournaments t ON t.id=r."tournamentId"
  WHERE r.id=p_race_id AND r."editorialStatus"='published' AND NOT r."isCancelled" AND NOT c."isCancelled"
    AND (
      r.class IN('CM','CC','CDM')
      OR regexp_replace(lower(coalesce(t.slug,'')||' '||coalesce(t.name,'')),'[^a-z0-9]','','g')
         ~ '(superprestige|x2o|worldcup|copadelmundo)'
    )
    AND r."dateKey">=make_date(r."seasonStartYear",8,1) AND coalesce(r."endDateKey",r."dateKey")<make_date(r."seasonStartYear"+1,3,1)
    AND extract(month FROM r."dateKey") IN(8,9,10,11,12,1,2)
    AND extract(month FROM coalesce(r."endDateKey",r."dateKey")) IN(8,9,10,11,12,1,2)
    AND coalesce(c."dateKey",r."dateKey") BETWEEN r."dateKey" AND coalesce(r."endDateKey",r."dateKey")
    AND extract(month FROM coalesce(c."dateKey",r."dateKey")) IN(8,9,10,11,12,1,2);
$function$;
REVOKE ALL ON FUNCTION private.cx_auto_push_source(text,text,text) FROM PUBLIC,anon,authenticated,service_role,cc_results_worker;
GRANT EXECUTE ON FUNCTION private.cx_auto_push_source(text,text,text) TO service_role;

-- Primera emisión de cada día (Europe/Madrid) por grupo de países, con los
-- mismos grupos visibles que el aviso de emisión de carretera. Una emisión sin
-- categoría cubre el día: se enlaza a la primera manga de esa fecha.
CREATE OR REPLACE FUNCTION private.cx_tv_first_broadcasts(p_race_id text)
 RETURNS TABLE(country_group text, category text, source_time timestamptz, channel text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH grupos(user_group, visible) AS (VALUES
    ('ES',       ARRAY['ALL','EUROPA','ES']),
    ('PT',       ARRAY['ALL','EUROPA','PT']),
    ('FR',       ARRAY['ALL','EUROPA','FR']),
    ('BE',       ARRAY['ALL','EUROPA','BE']),
    ('NL',       ARRAY['ALL','EUROPA','NL']),
    ('IT',       ARRAY['ALL','EUROPA','IT']),
    ('DE_AT_CH', ARRAY['ALL','EUROPA','DE_AT_CH']),
    ('UK_IE',    ARRAY['ALL','UK_IE']),
    ('SCANDI',   ARRAY['ALL','EUROPA','SCANDI']),
    ('EE',       ARRAY['ALL','EUROPA','EE']),
    ('NORTEAM',  ARRAY['ALL','NORTEAM']),
    ('LATAM',    ARRAY['ALL','LATAM']),
    ('ASIAPAC',  ARRAY['ALL','ASIAPAC']),
    ('MENA',     ARRAY['ALL','MENA']),
    ('AFRICA',   ARRAY['ALL','AFRICA'])
  ), candidatas AS (
    SELECT g.user_group, b."startTimeUtc", b.channel, b."sortOrder", b.id,
           (b."startTimeUtc" AT TIME ZONE 'Europe/Madrid')::date AS dia,
           coalesce(b.category, (
             SELECT c.category FROM public.cx_race_categories c JOIN public.cx_races r ON r.id = c."raceId"
             WHERE c."raceId" = b."raceId" AND NOT c."isCancelled"
               AND coalesce(c."dateKey", r."dateKey") = (b."startTimeUtc" AT TIME ZONE 'Europe/Madrid')::date
             ORDER BY c."startTimeUtc" NULLS LAST, c."sortOrder", c.category LIMIT 1)) AS category
    FROM public.cx_broadcasts b
    JOIN grupos g ON b.country = ANY(g.visible)
    WHERE b."raceId" = p_race_id AND b."startTimeUtc" IS NOT NULL
      AND btrim(coalesce(b.channel, '')) <> ''
      AND (b.category IS NULL OR EXISTS (SELECT 1 FROM public.cx_race_categories c
             WHERE c."raceId" = b."raceId" AND c.category = b.category AND NOT c."isCancelled"))
  )
  SELECT DISTINCT ON (user_group, dia) user_group, category, "startTimeUtc", btrim(channel)
  FROM candidatas
  ORDER BY user_group, dia, "startTimeUtc", "sortOrder", channel, id;
$function$;
REVOKE ALL ON FUNCTION private.cx_tv_first_broadcasts(text) FROM PUBLIC, anon, authenticated, service_role, cc_results_worker;
GRANT EXECUTE ON FUNCTION private.cx_tv_first_broadcasts(text) TO service_role;

-- Fuente del aviso de emisión: la base de cx_auto_push_source (elegibilidad,
-- nombre y fecha) más la hora y el canal de la primera emisión del grupo.
-- Nula si esa categoría ya no abre la emisión del día para el grupo.
CREATE OR REPLACE FUNCTION private.cx_auto_push_tv_source(p_race_id text, p_category text, p_country_group text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT private.cx_auto_push_source(p_race_id, p_category, 'tv') || jsonb_build_object(
      'sourceTimeUtc', to_char(f.source_time AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'channel', f.channel, 'countryGroup', f.country_group)
  FROM private.cx_tv_first_broadcasts(p_race_id) f
  WHERE f.country_group = p_country_group AND f.category = p_category
  ORDER BY f.source_time
  LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION private.cx_auto_push_tv_source(text, text, text) FROM PUBLIC, anon, authenticated, service_role, cc_results_worker;
GRANT EXECUTE ON FUNCTION private.cx_auto_push_tv_source(text, text, text) TO service_role;

-- Comprobación previa al envío. La salida de manga ya no se envía.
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
        WHEN 'results' THEN private.cx_auto_push_source(d."raceId",d.category,d."eventType") END AS src) s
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
      WHEN 'results' THEN private.cx_auto_push_source(rec."raceId",rec.category,rec."eventType") END;
    source_time:=(payload->>'sourceTimeUtc')::timestamptz;
    IF payload IS NULL OR (CASE WHEN rec."eventType"='tv' THEN source_time ELSE source_time+interval '12 hours' END)<=p_now THEN
      UPDATE public.scheduled_push_notifications
        SET status='cancelled',"errorMessage"=CASE WHEN rec."eventType"='start' THEN 'Aviso de salida CX retirado' ELSE 'Evento CX vencido o retirado' END
        WHERE id=rec."scheduledNotificationId" AND status='pending';
      IF FOUND THEN cancelled_count:=cancelled_count+1; END IF;
    END IF;
  END LOOP;
  FOR rec IN
    SELECT r.id AS race_id,c.category,'results'::text AS kind,''::text AS grp
    FROM public.cx_races r JOIN public.cx_race_categories c ON c."raceId"=r.id
    WHERE (p_race_id IS NULL OR r.id=p_race_id) AND r."editorialStatus"='published' AND NOT r."isCancelled" AND NOT c."isCancelled"
      AND r."dateKey">=make_date(r."seasonStartYear",8,1) AND coalesce(r."endDateKey",r."dateKey")<make_date(r."seasonStartYear"+1,3,1)
      AND extract(month FROM coalesce(c."dateKey",r."dateKey")) IN(8,9,10,11,12,1,2)
      AND coalesce(c."dateKey",r."dateKey") BETWEEN r."dateKey" AND coalesce(r."endDateKey",r."dateKey")
      AND c."resultsImportedAt" BETWEEN p_now-interval '12 hours' AND p_now
      AND coalesce(c."dateKey",r."dateKey") BETWEEN v_today-1 AND v_today
    UNION ALL
    SELECT r.id,f.category,'tv',f.country_group
    FROM public.cx_races r CROSS JOIN LATERAL private.cx_tv_first_broadcasts(r.id) f
    WHERE (p_race_id IS NULL OR r.id=p_race_id) AND r."editorialStatus"='published' AND NOT r."isCancelled"
      AND r."dateKey"<=v_today+3 AND coalesce(r."endDateKey",r."dateKey")>=v_today-1
      AND f.category IS NOT NULL AND f.source_time>p_now AND f.source_time<=p_now+interval '48 hours'
    ORDER BY 1,2,3,4 LOOP
    payload:=CASE WHEN rec.kind='tv' THEN private.cx_auto_push_tv_source(rec.race_id,rec.category,rec.grp)
      ELSE private.cx_auto_push_source(rec.race_id,rec.category,rec.kind) END;
    IF payload IS NULL THEN CONTINUE; END IF;
    digest:=md5(payload::text);source_time:=(payload->>'sourceTimeUtc')::timestamptz;
    IF rec.kind='tv' THEN
      IF source_time<=p_now THEN CONTINUE; END IF;
      deadline:=source_time;
      scheduled_for:=greatest(source_time-interval '5 minutes',p_now);
      v_minutes:=floor(extract(epoch FROM source_time-scheduled_for)/60)::integer;
      IF v_minutes<1 THEN CONTINUE; END IF;
    ELSE
      deadline:=source_time+interval '12 hours';
      scheduled_for:=p_now;
    END IF;
    FOREACH lang IN ARRAY ARRAY['es','en'] LOOP
      found_count:=found_count+1;
      IF rec.kind='tv' THEN
        v_title:=CASE WHEN lang='es' THEN payload->>'name' ELSE payload->>'nameEn' END;
        v_subtitle:=(payload->>'channel')||CASE WHEN lang='es' THEN ' en ' ELSE ' in ' END||v_minutes||' min';
      ELSE
        v_title:=CASE WHEN lang='es' THEN payload->>'name' ELSE payload->>'nameEn' END||', '||private.cx_push_category_label(rec.category,lang);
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

-- Pendientes de la cola con el formato nuevo.
UPDATE public.scheduled_push_notifications
SET subtitle = 'Salida en 30 min' || substring(subtitle FROM length('Salen en 30 min') + 1)
WHERE status = 'pending' AND "createdBy" = 'auto_dispatch' AND category = 'race_start'
  AND subtitle LIKE 'Salen en 30 min%';

UPDATE public.scheduled_push_notifications
SET kind = 'tv',
    subtitle = CASE
      WHEN subtitle LIKE 'Empieza la emisión en %'
        THEN regexp_replace(subtitle, '^Empieza la emisión en (.+?)(\. .*)?$', '\1') || ' en 5 min'
      WHEN subtitle LIKE 'Empieza la emisión por televisión%' THEN 'Emisión en 5 min'
      WHEN subtitle LIKE 'Broadcast starts on %'
        THEN regexp_replace(subtitle, '^Broadcast starts on (.+?)(\. .*)?$', '\1') || ' in 5 min'
      WHEN subtitle LIKE 'Broadcast starting%' THEN 'Broadcast in 5 min'
      ELSE subtitle END
WHERE status = 'pending' AND "createdBy" = 'auto_dispatch' AND category = 'tv_start';

UPDATE public.scheduled_push_notifications n
SET status = 'cancelled', "errorMessage" = 'Aviso de salida CX retirado'
FROM private.cx_push_auto_dispatch d
WHERE d."scheduledNotificationId" = n.id AND d."eventType" = 'start'
  AND n.status = 'pending' AND n."createdBy" = 'cx_auto_dispatch';

UPDATE public.scheduled_push_notifications
SET subtitle = CASE subtitle WHEN 'Resultados oficiales disponibles' THEN 'Resultados oficiales'
                             WHEN 'Official results available' THEN 'Official results' END
WHERE status = 'pending' AND "createdBy" = 'cx_auto_dispatch'
  AND subtitle IN ('Resultados oficiales disponibles', 'Official results available');

-- Tiempo en carrera, fase 1: ubicaciones de salida y meta, previsión por jornada
-- y rol de trabajo del VPS (cc_weather_worker). Diseño: docs/plans/meteorologia-en-carrera.md.
--
-- Propiedad de los datos:
--   race_locations   escribe el VPS (cc_weather_worker); cc_agent solo filas source='manual'.
--   race_weather     escribe solo el VPS; lectura pública (la leen web y apps).
--   private.*        cola de revisión de geocodificación y contador de peticiones a MET.

-- Rol del VPS. Sin LOGIN: se activa al aprovisionar la credencial
-- (scripts/db/prepare-worker-credential.mjs y rotate-worker-credential.mjs).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cc_weather_worker') THEN
    CREATE ROLE cc_weather_worker
      NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT;
  END IF;
END
$$;

-- Ubicaciones de cada jornada de carretera (start, finish) o carrera de
-- ciclocross (venue). Sin lectura anónima: los clientes reciben el tiempo ya
-- calculado.
CREATE TABLE public.race_locations (
  "raceDayId"  text REFERENCES public.race_days(id) ON DELETE CASCADE,
  "cxRaceId"   text REFERENCES public.cx_races(id) ON DELETE CASCADE,
  role         text NOT NULL CHECK (role IN ('start', 'finish', 'venue')),
  lat          double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon          double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  "elevationM" numeric,
  timezone     text,
  source       text NOT NULL CHECK (source IN ('gpx', 'geocoded', 'manual')),
  precision    text NOT NULL CHECK (precision IN ('exact', 'locality', 'approx')),
  reliability  text NOT NULL DEFAULT 'high' CHECK (reliability IN ('high', 'medium', 'low')),
  "queryText"  text,
  "sourceRef"  text,
  "updatedAt"  timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls("raceDayId", "cxRaceId") = 1),
  CHECK (("raceDayId" IS NOT NULL AND role IN ('start', 'finish'))
      OR ("cxRaceId" IS NOT NULL AND role = 'venue'))
);
CREATE UNIQUE INDEX race_locations_race_day_role ON public.race_locations ("raceDayId", role)
  WHERE "raceDayId" IS NOT NULL;
CREATE UNIQUE INDEX race_locations_cx_race_role ON public.race_locations ("cxRaceId", role)
  WHERE "cxRaceId" IS NOT NULL;

COMMENT ON TABLE public.race_locations IS
  'Coordenadas de salida, meta o sede de cada jornada o carrera de CX. source=gpx: primer y último punto del GPX (exact); geocoded: topónimo geocodificado (locality); manual: corrección de un agente. reliability resume la validación automática.';

-- Previsión resumida por jornada o carrera de CX. Una fila por jornada.
CREATE TABLE public.race_weather (
  "raceDayId"        text REFERENCES public.race_days(id) ON DELETE CASCADE,
  "cxRaceId"         text REFERENCES public.cx_races(id) ON DELETE CASCADE,
  "windowStartUtc"   timestamptz,
  "windowEndUtc"     timestamptz,
  status             text NOT NULL CHECK (status IN ('forecast', 'final')),
  summary            jsonb NOT NULL,
  segments           jsonb,
  points             jsonb,
  "forecastIssuedAt" timestamptz,
  "inputDigest"      text,
  "responseDigest"   text,
  "fetchedAt"        timestamptz NOT NULL,
  "updatedAt"        timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls("raceDayId", "cxRaceId") = 1)
);
CREATE UNIQUE INDEX race_weather_race_day ON public.race_weather ("raceDayId")
  WHERE "raceDayId" IS NOT NULL;
CREATE UNIQUE INDEX race_weather_cx_race ON public.race_weather ("cxRaceId")
  WHERE "cxRaceId" IS NOT NULL;

COMMENT ON TABLE public.race_weather IS
  'Previsión de MET Norway por jornada. summary: valor único de la tarjeta Horario (icono, temperatura, viento). segments y points quedan para la fase 2 (mapa). Horas en UTC. Solo escribe cc_weather_worker.';
COMMENT ON COLUMN public.race_weather.segments IS
  'Fase 2. Cuando varios pasos de la carrera coinciden sobre la misma geometría (circuitos, tramos repetidos, ida y vuelta; tolerancia de 30 m o menos confirmada por Dani, sin considerar el sentido), solo se escribe el dato del último paso, el más cercano a la meta. Aplica igual a points y a los marcadores.';
COMMENT ON COLUMN public.race_weather.points IS
  'Fase 2. Misma regla que segments: un solo dato por geometría repetida, el del último paso.';
COMMENT ON COLUMN public.race_weather."forecastIssuedAt" IS
  'Hora de actualización del modelo según MET (properties.meta.updated_at); es la hora de la previsión que muestra el panel de créditos.';
COMMENT ON COLUMN public.race_weather."responseDigest" IS
  'Huella de los valores redondeados que se escriben; si no cambia, la fila no se toca.';

-- Casos ambiguos de geocodificación que esperan revisión.
CREATE TABLE private.race_location_issues (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "raceDayId"  text REFERENCES public.race_days(id) ON DELETE CASCADE,
  "cxRaceId"   text REFERENCES public.cx_races(id) ON DELETE CASCADE,
  role         text NOT NULL CHECK (role IN ('start', 'finish', 'venue')),
  "queryText"  text NOT NULL,
  reason       text NOT NULL,
  candidates   jsonb,
  "createdAt"  timestamptz NOT NULL DEFAULT now(),
  "updatedAt"  timestamptz NOT NULL DEFAULT now(),
  "resolvedAt" timestamptz,
  CHECK (num_nonnulls("raceDayId", "cxRaceId") = 1)
);
CREATE UNIQUE INDEX race_location_issues_race_day_role ON private.race_location_issues ("raceDayId", role)
  WHERE "raceDayId" IS NOT NULL;
CREATE UNIQUE INDEX race_location_issues_cx_race_role ON private.race_location_issues ("cxRaceId", role)
  WHERE "cxRaceId" IS NOT NULL;

-- Peticiones a MET por día, para los topes propios del trabajo.
CREATE TABLE private.weather_usage (
  day      date PRIMARY KEY,
  requests integer NOT NULL DEFAULT 0 CHECK (requests >= 0),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

-- cc_agent solo corrige ubicaciones con source='manual'; el privilegio de
-- tabla no distingue filas y cc_agent no pasa por RLS.
CREATE FUNCTION private.race_locations_agent_manual_only() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF session_user = 'cc_agent' AND (
       (TG_OP IN ('UPDATE', 'DELETE') AND OLD.source <> 'manual')
    OR (TG_OP IN ('INSERT', 'UPDATE') AND NEW.source <> 'manual')) THEN
    RAISE EXCEPTION 'cc_agent solo escribe filas de race_locations con source = manual'
      USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
CREATE TRIGGER race_locations_agent_manual_only
  BEFORE INSERT OR UPDATE OR DELETE ON public.race_locations
  FOR EACH ROW EXECUTE FUNCTION private.race_locations_agent_manual_only();

ALTER TABLE public.race_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.race_weather ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.race_location_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.weather_usage ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.race_locations, public.race_weather,
  private.race_location_issues, private.weather_usage
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.race_locations_agent_manual_only()
  FROM PUBLIC, anon, authenticated, service_role;

-- Rol del VPS: lectura del calendario y escritura solo de sus tablas.
GRANT CONNECT ON DATABASE postgres TO cc_weather_worker;
GRANT USAGE ON SCHEMA public, private TO cc_weather_worker;
GRANT SELECT ON TABLE public.races, public.race_days, public.cx_races,
  public.cx_race_categories, public.cx_category_timing TO cc_weather_worker;
GRANT SELECT, INSERT, UPDATE ON TABLE public.race_locations, public.race_weather TO cc_weather_worker;
GRANT DELETE ON TABLE public.race_locations TO cc_weather_worker;
GRANT SELECT, INSERT, UPDATE ON TABLE private.race_location_issues, private.weather_usage TO cc_weather_worker;
GRANT USAGE ON SEQUENCE private.race_location_issues_id_seq TO cc_weather_worker;

-- Los agentes leen todo y corrigen ubicaciones manuales y la cola.
GRANT SELECT ON TABLE public.race_locations, public.race_weather,
  private.race_location_issues, private.weather_usage TO cc_agent;
GRANT INSERT, UPDATE, DELETE ON TABLE public.race_locations TO cc_agent;
GRANT UPDATE ("resolvedAt", "updatedAt") ON TABLE private.race_location_issues TO cc_agent;

-- La web publicada lee la previsión.
GRANT SELECT ON TABLE public.race_weather TO anon, authenticated, cc_publicador;

-- Políticas. Las tablas del calendario ya tienen lectura pública; el rol del
-- VPS necesita las suyas para las tablas que lee sin ser público.
CREATE POLICY race_weather_public_read ON public.race_weather
  FOR SELECT TO anon, authenticated, cc_publicador USING (true);
CREATE POLICY race_weather_worker_read ON public.race_weather
  FOR SELECT TO cc_weather_worker USING (true);
CREATE POLICY race_weather_worker_insert ON public.race_weather
  FOR INSERT TO cc_weather_worker WITH CHECK (true);
CREATE POLICY race_weather_worker_update ON public.race_weather
  FOR UPDATE TO cc_weather_worker USING (true) WITH CHECK (true);

CREATE POLICY race_locations_worker_read ON public.race_locations
  FOR SELECT TO cc_weather_worker USING (true);
CREATE POLICY race_locations_worker_insert ON public.race_locations
  FOR INSERT TO cc_weather_worker WITH CHECK (true);
CREATE POLICY race_locations_worker_update ON public.race_locations
  FOR UPDATE TO cc_weather_worker USING (true) WITH CHECK (true);
CREATE POLICY race_locations_worker_delete ON public.race_locations
  FOR DELETE TO cc_weather_worker USING (true);

CREATE POLICY race_location_issues_worker_all ON private.race_location_issues
  FOR ALL TO cc_weather_worker USING (true) WITH CHECK (true);
CREATE POLICY weather_usage_worker_all ON private.weather_usage
  FOR ALL TO cc_weather_worker USING (true) WITH CHECK (true);

CREATE POLICY cc_weather_worker_read_races ON public.races
  FOR SELECT TO cc_weather_worker USING (true);
CREATE POLICY cc_weather_worker_read_race_days ON public.race_days
  FOR SELECT TO cc_weather_worker USING (true);
CREATE POLICY cc_weather_worker_read_cx_races ON public.cx_races
  FOR SELECT TO cc_weather_worker USING (true);
CREATE POLICY cc_weather_worker_read_cx_race_categories ON public.cx_race_categories
  FOR SELECT TO cc_weather_worker USING (true);

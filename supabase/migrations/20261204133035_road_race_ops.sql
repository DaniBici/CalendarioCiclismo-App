-- Ficha operativa de las carreras de carretera para las tareas programadas
-- (cc-tareas-programadas, sección Carretera). La escriben las pasadas de dossier
-- (D-14) y reafirmación (D-7) y la leen la planificación semanal y las tareas de
-- la semana de carrera, que empiezan sin memoria. Solo datos de operación que no
-- tienen columna pública: reunión de directores, fuentes previstas de la lista,
-- de los resultados y de los vídeos. No se publica: sin acceso para anon ni
-- authenticated; cc_agent (BYPASSRLS) la opera por GRANT.
CREATE TABLE private.road_race_ops (
  "raceId" text PRIMARY KEY REFERENCES public.races(id) ON DELETE CASCADE,
  "directorsMeetingAt" timestamptz,
  "directorsMeetingPlace" text,
  "directorsMeetingSourceUrl" text CHECK ("directorsMeetingSourceUrl" IS NULL OR "directorsMeetingSourceUrl" ~ '^https?://'),
  "startlistSourceKind" text CHECK ("startlistSourceKind" IS NULL OR "startlistSourceKind" IN ('organizer', 'timing', 'uci', 'uec', 'federation', 'external', 'other')),
  "startlistSourceUrl" text CHECK ("startlistSourceUrl" IS NULL OR "startlistSourceUrl" ~ '^https?://'),
  "invitedTeamsSourceUrl" text CHECK ("invitedTeamsSourceUrl" IS NULL OR "invitedTeamsSourceUrl" ~ '^https?://'),
  "resultsProvider" text,
  "resultsProviderStatus" text CHECK ("resultsProviderStatus" IS NULL OR "resultsProviderStatus" IN ('dataride_auto', 'linked', 'permission_pending', 'manual', 'unknown')),
  "resultsSourceUrl" text CHECK ("resultsSourceUrl" IS NULL OR "resultsSourceUrl" ~ '^https?://'),
  "youtubeChannelIds" text[] NOT NULL DEFAULT '{}',
  "liveTextUrl" text CHECK ("liveTextUrl" IS NULL OR "liveTextUrl" ~ '^https?://'),
  notes text,
  "dossierCheckedAt" timestamptz,
  "reaffirmedAt" timestamptz,
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE private.road_race_ops IS
  'Ficha operativa de carretera para las tareas programadas (cc-tareas-programadas). Escritura por cc_agent; sin acceso público.';
COMMENT ON COLUMN private.road_race_ops."resultsProviderStatus" IS
  'dataride_auto: DataRide se enlazará solo el día de carrera; linked: fuente enlazada en race_uci_links; permission_pending: fuente nueva que espera el permiso de Dani; manual: carga manual; unknown: sin fuente identificada.';

ALTER TABLE private.road_race_ops ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.road_race_ops TO cc_agent;

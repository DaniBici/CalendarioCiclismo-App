-- Aviso CX a todo el público: categoría general con destino CX en el deep link
-- (`cxRace/<id>[#ancla]` o `cyclocross`) y sin cxRaceId, que limitaría el
-- público a quien sigue la carrera. Sin la marca, send-push sigue normalizando
-- una categoría general con destino CX a cyclocross. Ver
-- docs/runbooks/cc-cx-push.md.
--
-- Orden de despliegue: esta migración antes que send-push, que lee la columna
-- al procesar los avisos programados.
ALTER TABLE public.scheduled_push_notifications
  ADD COLUMN "cxBroadcast" boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT chk_scheduled_push_notifications_cx_broadcast CHECK (
    NOT "cxBroadcast" OR (
      category = 'general'
      AND "cxRaceId" IS NULL
      AND "raceId" IS NULL
      AND "raceDayId" IS NULL
      AND ("deepLink" = 'cyclocross' OR "deepLink" LIKE 'cxRace/%')
    )
  );

COMMENT ON COLUMN public.scheduled_push_notifications."cxBroadcast" IS
  'Aviso CX a todo el público (categoría general, destino CX en deepLink, sin cxRaceId).';

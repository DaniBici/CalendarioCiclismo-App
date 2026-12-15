-- La web retira el 2026-12-08 el formulario «Reportar cambios» de las jornadas
-- y la Edge Function report-jornada que lo recibía. Los avisos guardados no
-- tienen otra finalidad: se borran con la tabla y su limpieza diaria.
select cron.unschedule('cleanup-old-privacy-reports');

drop table public.reports;

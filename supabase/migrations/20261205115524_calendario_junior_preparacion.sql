-- Preparación del calendario júnior UCI de carretera (apps y web 5.3).
-- Las pruebas júnior no pueden escribirse en public.races hasta cerrar la
-- fase 1 del plan docs/plans/calendario-nacional-sub23.md: las apps publicadas
-- y la web actual muestran toda categoría sin nivel cuando el filtro tiene
-- todos los niveles marcados, y el widget, los avisos y los calendarios iCal
-- recorren races sin mirar la categoría. Hasta entonces las fichas esperan en
-- estas tres copias privadas, con la forma exacta de las públicas, y la tarea
-- del calendario UCI las mantiene al día. Al cerrar la fase 1 se vuelcan a
-- race_series, races y race_days con la lista de columnas de estas tablas y se
-- vacían. Categorías: sufijo J sobre la clase UCI (1.1J, 2.1J, 1.NcupJ,
-- 2.NcupJ) y sobre los campeonatos (WCJ, CCJ, CNJ). No se publican: sin acceso
-- para anon ni authenticated; cc_agent (BYPASSRLS) las opera por GRANT.
CREATE TABLE private.junior_race_series (LIKE public.race_series INCLUDING ALL);

CREATE TABLE private.junior_races (LIKE public.races INCLUDING ALL);

CREATE TABLE private.junior_race_days (LIKE public.race_days INCLUDING ALL);

ALTER TABLE private.junior_race_days
  ADD CONSTRAINT junior_race_days_race_fkey
  FOREIGN KEY ("raceId") REFERENCES private.junior_races(id) ON DELETE CASCADE;

ALTER TABLE private.junior_races
  ADD CONSTRAINT junior_races_categoria_junior
  CHECK ("uciCategory" ~ 'J$');

COMMENT ON TABLE private.junior_race_series IS
  'Series nuevas del calendario júnior UCI en espera de la fase 1 de la 5.3. Copia de public.race_series.';
COMMENT ON TABLE private.junior_races IS
  'Fichas del calendario júnior UCI en espera de la fase 1 de la 5.3. Copia de public.races; uciCategory con sufijo J. Las mantiene la tarea calendario-uci-carretera-2027.';
COMMENT ON TABLE private.junior_race_days IS
  'Jornadas de las fichas de private.junior_races (campeonatos por prueba). Copia de public.race_days.';

ALTER TABLE private.junior_race_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.junior_races ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.junior_race_days ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.junior_race_series TO cc_agent;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.junior_races TO cc_agent;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.junior_race_days TO cc_agent;

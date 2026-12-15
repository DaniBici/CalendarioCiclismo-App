-- Cuentas de X que publican la llegada de una carrera de carretera (organización,
-- televisión o radio de la carrera, medios locales en la meta). Las anota el
-- dossier y las lee la pasada de X de la vigilancia de la llegada
-- (cc-resultados-pdf, references/provisionales-x.md), que sigue sus líneas de
-- tiempo porque la búsqueda de X omite publicaciones. Nombre de usuario sin @.
ALTER TABLE private.road_race_ops
  ADD COLUMN "xAccounts" text[] NOT NULL DEFAULT '{}'
  CHECK (array_to_string("xAccounts", ',') ~ '^([A-Za-z0-9_]{1,15}(,|$))*$');

COMMENT ON COLUMN private.road_race_ops."xAccounts" IS
  'Cuentas de X que publican la llegada (organización, televisión o radio, medios locales), sin @. Las lee la pasada de X de la vigilancia de la llegada.';

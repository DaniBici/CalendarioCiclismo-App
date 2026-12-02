-- Mediapista (mediapista.com), cronometrador chileno, publica en HTML la llegada
-- y las acumuladas de cada etapa. El código es el identificador de la edición
-- (https://mediapista.com/es/ruta/edicion/<código>); p. ej. 16, Vuelta del
-- Biobío 2026. Solo añade una columna: los privilegios de tabla existentes la cubren.
ALTER TABLE public.race_uci_links
  ADD COLUMN IF NOT EXISTS "mediapistaCode" text;

ALTER TABLE public.race_uci_links
  DROP CONSTRAINT IF EXISTS race_uci_links_source_check;

ALTER TABLE public.race_uci_links
  ADD CONSTRAINT race_uci_links_source_check
  CHECK (source = ANY (ARRAY['uci'::text, 'tissot'::text, 'pdf'::text, 'matsport'::text,
    'sportstiming'::text, 'manual_timing'::text, 'raceresult'::text, 'sts'::text,
    'domtel'::text, 'livetiming'::text, 'classificacoes'::text, 'infocity'::text,
    'sportsoft'::text, 'eqtiming'::text, 'colombia'::text, 'burgos'::text,
    'chronorace'::text, 'timing.ee'::text, 'belgiancycling'::text, 'evodata'::text,
    'chronohr'::text, 'maneffic'::text, 'istanbul'::text, 'southbohemia'::text,
    'ASO'::text, 'bornan'::text, 'atresults'::text, 'mikatiming'::text, 'ficr'::text,
    'lapclip'::text, 'kyushu'::text, 'acn'::text, 'mediapista'::text]));

ALTER TABLE public.race_uci_links
  DROP CONSTRAINT IF EXISTS chk_race_uci_links_mediapista_code;

-- Admite NULL: el upsert propone la fila sin código antes del ON CONFLICT.
ALTER TABLE public.race_uci_links
  ADD CONSTRAINT chk_race_uci_links_mediapista_code
  CHECK (source <> 'mediapista' OR "mediapistaCode" ~ '^[0-9]+$');

COMMENT ON COLUMN public.race_uci_links."mediapistaCode" IS
  'Mediapista: identificador de la edición; p. ej. 16 (Vuelta del Biobío 2026).';

-- AusCycling (results.auscycling.org.au, metarace.report JSON) y Cronochip
-- (cronochip.com.mx, tablas HTML estáticas) como fuentes automáticas de
-- resultados de carretera. Solo añaden columnas y amplían el CHECK de source:
-- los privilegios de tabla existentes las cubren.
ALTER TABLE public.race_uci_links
  ADD COLUMN IF NOT EXISTS "auscyclingCode" text,
  ADD COLUMN IF NOT EXISTS "cronochipCode" text;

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
    'lapclip'::text, 'kyushu'::text, 'acn'::text, 'mediapista'::text,
    'auscycling'::text, 'cronochip'::text]));

ALTER TABLE public.race_uci_links
  DROP CONSTRAINT IF EXISTS chk_race_uci_links_auscycling_code;

ALTER TABLE public.race_uci_links
  ADD CONSTRAINT chk_race_uci_links_auscycling_code
  CHECK (source <> 'auscycling' OR "auscyclingCode" ~ '^20[0-9]{2}/[A-Za-z0-9_/-]+_result\.json(#[A-Za-z0-9]+)?$');

ALTER TABLE public.race_uci_links
  DROP CONSTRAINT IF EXISTS chk_race_uci_links_cronochip_code;

ALTER TABLE public.race_uci_links
  ADD CONSTRAINT chk_race_uci_links_cronochip_code
  CHECK (source <> 'cronochip' OR "cronochipCode" ~ '^20[0-9]{2}/[A-Za-z0-9_./-]+\.php(#[A-Za-z0-9_ -]+)?$');

COMMENT ON COLUMN public.race_uci_links."auscyclingCode" IS
  'AusCycling: ruta relativa a /Road/ con filtro de categoría opcional; p. ej. 2027/RoadNats/RR/WE_RR_result.json#W23.';

COMMENT ON COLUMN public.race_uci_links."cronochipCode" IS
  'Cronochip: ruta relativa a /resultados/ con filtro de categoría opcional; p. ej. 2026/2026-09-13_UCMEX/ucmex.php#ELITE VARONIL.';

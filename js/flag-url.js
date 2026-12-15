// URL de la bandera para un código ISO, autoalojada en /flags/: flag-icons 7.2.3
// (4x3) y las comunidades autónomas de España que flag-icons no incluye
// (scripts/flags/README.md). Las de escudo complejo, que en SVG pesan de 8 a
// 750 KB, se sirven en WebP de 128×96 px, más que el mayor tamaño al que se
// muestran (2em, Campeonatos Nacionales) en una pantalla de densidad 3.
// Módulo sin dependencias para poder probarlo.

const RASTER_FLAG_CODES = new Set([
  'ad', 'af', 'arab', 'as', 'bo', 'bt', 'bz', 'do', 'es', 'es-an', 'es-ar', 'es-cb', 'es-cn',
  'es-ex', 'es-ml', 'es-nc', 'es-ri', 'fj', 'fk', 'gs', 'gt', 'hr', 'je', 'ky', 'me', 'mx', 'rs',
  'sh-ac', 'sh-hl', 'sh-ta', 'sv', 'tm', 'va'
]);

export function flagIconUrl(code) {
  const c = String(code || '').toLowerCase();
  if (!c) return '';
  const base = (typeof CONFIG !== 'undefined' && CONFIG.basePath) || '';
  return `${base}/flags/${c}.${RASTER_FLAG_CODES.has(c) ? 'webp' : 'svg'}`;
}

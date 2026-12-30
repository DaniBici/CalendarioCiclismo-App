// @ts-check
import { flagIconUrl } from '../flag-url.js';
import { getLang } from '../i18n.js';
import { esc } from './html.js';

// ── Bandera desde código ISO ─────────────────────────────────────
// Autoalojadas en /flags/ (js/flag-url.js).
// `outline`: filete tenue (css/app.css, `.flag-img--outlined`) para las banderas de Hoy y de
// Últimos resultados; sin él, la bandera no cambia.
// Carga diferida por defecto: una bandera no se pide hasta conocer su posición, después del CSS
// que bloquea el primer pintado. Con decenas de banderas (Calendario, Últimos resultados) la
// descarga competía con ese CSS y retrasaba el primer pintado en torno a un segundo en móvil.
// El tamaño va en el estilo: la carga tardía no mueve nada.
/** @param {string|null|undefined} code */
export function countryFlag(code, { lazy = true, outline = false, alt = '' } = {}) {
  // Sin país asignado (vacío o un marcador como «--» de DataRide), sin bandera.
  const c = String(code || '').toLowerCase();
  if (!/^[a-z]{2}(-[a-z0-9]+)?$/.test(c)) return '';
  return `<img src="${flagIconUrl(c)}" width="20" height="15" alt="${esc(alt)}"${outline ? ' class="flag-img--outlined"' : ''}${lazy ? ' loading="lazy" decoding="async"' : ''} style="width:1.2em;height:0.9em;object-fit:cover;border-radius:2px;vertical-align:-0.05em;display:inline-block">`;
}

// ── País efectivo (override de jornada > carrera) ────────────────
// Override puramente cosmético: solo afecta a la bandera mostrada,
// nunca a los filtros de país de las distintas vistas.
/**
 * @param {RaceDay|null|undefined} rd
 * @param {Race|null|undefined} race
 */
export function effectiveCountryCode(rd, race) {
  return (rd && rd.countryCode) || (race && race.countryCode) || null;
}

// Nombre del país en el idioma de la página; sin soporte del navegador, vacío.
/** @type {Intl.DisplayNames|null} */
let _regionNames = null;
let _regionLang = '';
export function regionName(code) {
  if (!code) return '';
  try {
    if (!_regionNames || _regionLang !== getLang()) { _regionLang = getLang(); _regionNames = new Intl.DisplayNames([_regionLang], { type: 'region' }); }
    return _regionNames.of(String(code).toUpperCase()) || '';
  } catch { return ''; }
}

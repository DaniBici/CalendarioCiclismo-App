import { arrowHtml, installScrollRail } from './scroll-rail.js';
import { flagIconUrl } from './flag-url.js';
// ─────────────────────────────────────────────────────────────────
//  SHARED — funciones y constantes compartidas entre módulos
// ─────────────────────────────────────────────────────────────────

import { getSupabaseClient } from './supabase-client.js';
import { t, getLang, getLocale } from './i18n.js';
import { isTourDelPorvenir } from './category-filter.js';
import { extractYouTubeId } from './broadcast-embed.js';
import { hasRenderableElevationProfile } from './stage/profile-availability.js';
import { firstTechnicalGuide, hasCalendarForYear, stageSiblings } from './services/races.js';
import { LOGO_ONERROR, logoPlaceholderHtml } from './components/logo-placeholder.js';
import { fixedDecimal } from './fixed-number.js';
export { extractYouTubeId };
export { isNoTeamPlaceholderTeam } from './no-team-placeholder.js';

// ── Supabase singleton ───────────────────────────────────────────
// Cliente ligero de solo lectura en las páginas públicas; el panel y el login
// reciben el completo según su HTML (js/supabase-client.js).
const supabase = getSupabaseClient();
export { supabase };

// ── Caché de documentos de races ─────────────────────────────────
const _raceCache = new Map();
const _technicalGuideCache = new Map();

export function setCachedRace(id, data) { _raceCache.set(id, data); }

export function bulkCacheRaces(raceMap) {
  for (const [id, data] of Object.entries(raceMap)) {
    _raceCache.set(id, data);
  }
}

// La guía técnica pertenece a toda la competición. `assets` conserva la FK a
// una jornada por compatibilidad, pero se reutiliza en cada etapa sin duplicar
// filas ni ficheros. Una sola consulta: la jornada embebida aporta la carrera
// y la fecha que ordena las guías.
export async function loadRaceTechnicalGuide(raceId) {
  if (!raceId) return null;
  if (_technicalGuideCache.has(raceId)) return _technicalGuideCache.get(raceId);
  const pending = (async () => {
    const { data: guides, error } = await supabase
      .from('assets').select('*,race_days!inner(dateKey)')
      .eq('race_days.raceId', raceId).eq('type', 'technicalGuide').order('id');
    return error ? null : firstTechnicalGuide(guides);
  })();
  _technicalGuideCache.set(raceId, pending);
  return pending;
}

// ── Resolución de identificadores ────────────────────────────────
// Filtro `.or()` de PostgREST que busca un mismo valor en varias columnas.
// El valor va entre comillas dobles para que comas, puntos o paréntesis no
// alteren la sintaxis del filtro.
export function orEqFilter(columns, value) {
  const quoted = `"${String(value).replace(/["\\]/g, '\\$&')}"`;
  return columns.map(column => `${column}.eq.${quoted}`).join(',');
}

// Primera fila que coincide con `value`, por orden de preferencia de columnas.
export function pickByPreference(rows, columns, value) {
  for (const column of columns) {
    const row = (rows || []).find(candidate => candidate?.[column] === value);
    if (row) return row;
  }
  return null;
}

// Identificador incrustado por el build en las páginas pre-renderizadas
// (`<meta name="cc:race-day-id">`, `cc:race-id`, `cc:cx-race-id`).
export function embeddedId(name) {
  if (typeof document === 'undefined') return null;
  return document.querySelector(`meta[name="cc:${name}"]`)?.content || null;
}

export function withRaceTechnicalGuide(assets = [], technicalGuide = null) {
  const withoutGuide = assets.filter(asset => asset.type !== 'technicalGuide');
  return technicalGuide ? [technicalGuide, ...withoutGuide] : withoutGuide;
}

// ── Constantes ───────────────────────────────────────────────────
export { UCI_ORDER, categoryRank, genderRank, grandTourRank, tsSeconds } from './services/race-order.js';

// TYPE_LABELS: proxy que devuelve la etiqueta en el idioma activo
export const TYPE_LABELS = new Proxy({}, {
  get(_, key) { return t(`types.${key}`) || key; },
});

// ── Helpers de fecha ─────────────────────────────────────────────
export function toDateKey(date) {
  return date.toLocaleDateString('sv-SE');
}

// «Miércoles, 8 de abril» / «Wednesday 8 April»: igual que toLocaleDateString
// con { weekday: 'long', day: 'numeric', month: 'long' }, con tablas fijas (la
// lista del torneo CX se genera en el build y el render de Google degrada ICU).
export function formatDateLabel(dateKey) {
  const lang = _seoLang();
  const label = lang === 'en' ? seoWeekdayDayMonth(dateKey, 'en') : seoWeekdayDayMonth(dateKey, 'es').replace(' ', ', ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// Fecha de la franja de Hoy y Ciclocross: «Miércoles, 21 de octubre». El día
// de la semana va aparte para ocultarlo en móvil cuando la fecha comparte fila
// con los desplegables, como en las apps («21 de octubre»).
export function agendaDateHtml(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const parts = new Intl.DateTimeFormat(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' })
    .formatToParts(new Date(y, m - 1, d));
  const split = parts.findIndex(part => part.type !== 'weekday' && part.type !== 'literal');
  const text = list => list.map(part => part.value).join('');
  const weekday = text(parts.slice(0, split));
  return `<span class="agenda-date__wd">${esc(weekday.charAt(0).toUpperCase() + weekday.slice(1))}</span>${esc(text(parts.slice(split)))}`;
}

// ── Fechas SEO sin ICU (blindadas contra Googlebot) ──────────────
// El Chrome headless de Googlebot arrastra ICU sin datos de locale completos,
// así que `toLocaleDateString('es-ES', …)` cae a inglés en su render. Para las
// fechas que se embeben en <title>/description/og:* de páginas pre-renderizadas
// (jornada, competición, inscritos) NO se puede usar toLocaleDateString: hay que
// construir el string a mano desde tablas fijas. Así el snippet de Google sale
// siempre en el idioma correcto. Ver docs/memory/seo-og-pages.md.
const _SEO_MONTHS = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const _SEO_WEEKDAYS = {
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

function _seoLang() { return getLang() === 'en' ? 'en' : 'es'; }

/**
 * «GMT» en las páginas EN para un visitante en una zona sin desplazamiento en
 * todo el año: el build pinta esas páginas en esa zona, con la etiqueta, y el
 * visitante conserva el mismo HTML. En cualquier otro caso, null.
 */
export function visitorTimeZoneLabel() {
  if (getLang() !== 'en') return null;
  const year = new Date().getFullYear();
  return [0, 6].every(month => !new Date(year, month, 1).getTimezoneOffset()) ? 'GMT' : null;
}

// dateKey "YYYY-MM-DD" → {y, mIdx, d, dow} en hora local mediodía (sin saltos de TZ).
function _seoParts(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return { y, mIdx: m - 1, d, dow };
}

// "lunes, 1 de junio de 2026" / "Monday, 1 June 2026"  (weekday + día + mes + año)
export function seoLongDateWeekday(dateKey, lang = _seoLang()) {
  const { y, mIdx, d, dow } = _seoParts(dateKey);
  const wd = _SEO_WEEKDAYS[lang][dow];
  const mo = _SEO_MONTHS[lang][mIdx];
  return lang === 'en' ? `${wd}, ${d} ${mo} ${y}` : `${wd}, ${d} de ${mo} de ${y}`;
}

// "1 de junio de 2026" / "1 June 2026"  (día + mes + año, sin weekday)
export function seoLongDate(dateKey, lang = _seoLang()) {
  const { y, mIdx, d } = _seoParts(dateKey);
  const mo = _SEO_MONTHS[lang][mIdx];
  return lang === 'en' ? `${d} ${mo} ${y}` : `${d} de ${mo} de ${y}`;
}

// "1 de junio" / "1 June"  (día + mes, sin año)
export function seoDayMonth(dateKey, lang = _seoLang()) {
  const { mIdx, d } = _seoParts(dateKey);
  const mo = _SEO_MONTHS[lang][mIdx];
  return lang === 'en' ? `${d} ${mo}` : `${d} de ${mo}`;
}

// "miércoles 24 de junio" / "Wednesday 24 June"  (weekday + día + mes, sin coma
// ni año): igual que toLocaleDateString('es-ES' | 'en-GB', { weekday: 'long',
// day: 'numeric', month: 'long' }) sin la coma del español.
export function seoWeekdayDayMonth(dateKey, lang = _seoLang()) {
  const { dow } = _seoParts(dateKey);
  return `${_SEO_WEEKDAYS[lang][dow]} ${seoDayMonth(dateKey, lang)}`;
}

// Mes abreviado: igual que toLocaleDateString('es-ES' | 'en-GB', { month: 'short' }).
const _SEO_SHORT_MONTHS = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'],
};
export function seoShortMonth(monthIndex, lang = _seoLang()) {
  return _SEO_SHORT_MONTHS[lang][monthIndex];
}

// "mié, 7 ene" / "Wed 7 Jan": igual que toLocaleDateString('es-ES' | 'en-GB',
// { weekday: 'short', day: 'numeric', month: 'short' }).
const _SEO_SHORT_WEEKDAYS = {
  es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};
export function seoShortDate(dateKey, lang = _seoLang()) {
  const { mIdx, d, dow } = _seoParts(dateKey);
  const wd = _SEO_SHORT_WEEKDAYS[lang][dow], mo = _SEO_SHORT_MONTHS[lang][mIdx];
  return lang === 'en' ? `${wd} ${d} ${mo}` : `${wd}, ${d} ${mo}`;
}

// Artículo para el nombre de una carrera: «el Tour…», «la Vuelta…», «los Juegos…».
// Femenino por defecto («la París-Tours», «la Milán-San Remo»: clásica);
// masculinos por primera palabra o por patrón. Devuelve 'el' | 'la' | 'los' | 'las'.
// Paridad: articulo_nombre() en tools/site/gen_og_pages.py. Única heurística de
// jornada, competición, inscritos, orden de salida, perfil, mapa y resultados.
export function articuloNombre(name) {
  const norm = (name || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const firstWord = norm.split(/\s+/)[0] || '';
  const masculinos = [
    'tour', 'giro', 'gran', 'grande', 'campeonato', 'criterium',
    'circuito', 'circuit', 'grand', 'trofeo', 'trophee',
    'memorial', 'premio', 'prix', 'open', 'paris', 'eschborn', 'o', 'gp',
    'chrono', 'omloop', 'kuurne-bruselas-kuurne'
  ];
  // Plurales: «los Juegos del Mediterráneo», «los Cuatro Días de Dunkerque».
  if (firstWord === 'juegos' || /^(dos|tres|cuatro|cinco|seis|siete) dias\b/.test(norm)) return 'los';
  if (masculinos.includes(firstWord)) return 'el';
  // «X Tour» (UAE Tour, Renewi Tour…), «X Omloop» (EPZ Omloop van Borsele),
  // «X GP» / «X Grand Prix» (Rhodes GP, Orlen Nations Grand Prix) y
  // «Grote Prijs» / «Velika Nagrada» (gran premio): masculino aunque la
  // palabra clave no vaya primera.
  if (/\b(tour|omloop)\b|\b(gp|grand prix)$|^(grote prijs|velika nagrada)\b/.test(norm)) return 'el';
  return 'la';
}

// Nombres que ya empiezan por artículo («La Vuelta», «Il Lombardia»): la
// descripción no antepone otro («de la La Vuelta»). Paridad: lleva_articulo/
// con_articulo/de_articulo en tools/site/gen_og_pages.py. `art` fuerza el
// artículo cuando la página usa otra heurística que articuloNombre.
function llevaArticulo(name) {
  const first = (name || '').trim().toLowerCase().split(/\s+/)[0];
  return ['la', 'el', 'las', 'los', 'il'].includes(first);
}

export function conArticulo(name, label = name, art) {
  return llevaArticulo(name) ? label : `${art || articuloNombre(name)} ${label}`;
}

// Nombre original para mostrar entre paréntesis, o '' si repite el nombre propio
// («Il Lombardia (Il Lombardia)»). Se repite cuando, sin tildes, mayúsculas ni
// signos, el original es igual al nombre o está contenido en él. Paridad:
// nombre_original_distinto() en tools/site/gen_og_pages.py.
const claveNombre = (text) => String(text || '').toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '');

export function originalNameDistinto(name, original) {
  const orig = String(original || '').trim();
  const key = claveNombre(orig);
  return !key || claveNombre(name).includes(key) ? '' : orig;
}

const DE_ARTICULO = { el: 'del', la: 'de la', los: 'de los', las: 'de las' };

export function deArticulo(name, art) {
  if (llevaArticulo(name)) return 'de';
  return DE_ARTICULO[art || articuloNombre(name)] || 'de la';
}

// Nombre con el que se busca la carrera cuando difiere del nombre de marca.
// Clave: slug sin sufijo de año. Paridad: NOMBRE_BUSQUEDA en gen_og_pages.py.
const NOMBRE_BUSQUEDA = {
  'la-vuelta': 'Vuelta a España',
  'la-vuelta-femenina': 'Vuelta a España Femenina',
};

export function raceSearchName(race, fallbackName) {
  const base = String(race?.slug || '').replace(/-\d{4}$/, '');
  return NOMBRE_BUSQUEDA[base] || fallbackName || race?.name || '';
}

// ── Helpers de hora ──────────────────────────────────────────────
// Convierte segundos Unix o ISO string a un objeto {seconds, toDate}
// para compatibilidad con el código que usa .seconds y .toDate()
export function formatTime(ts) {
  if (!ts) return null;
  const d = typeof ts === 'string' ? new Date(ts) : (ts.toDate ? ts.toDate() : new Date(ts));
  return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
}

// Formateadores de formatTimeUser por zona: equivalen a toLocaleTimeString
// ('es-ES', hora y minutos) y a toLocaleString('en-US') con esa zona, sin
// crear uno nuevo en cada llamada (cada hora de cada página, también en el
// build).
const _timeFormatters = new Map();
function _timeFormatter(kind, timeZone) {
  const key = `${kind}|${timeZone}`;
  let formatter = _timeFormatters.get(key);
  if (!formatter) {
    formatter = kind === 'time'
      ? new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone })
      : kind === 'date'
        ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone })
        : new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', timeZone });
    _timeFormatters.set(key, formatter);
  }
  return formatter;
}

// Fecha AAAA-MM-DD de un instante en una zona.
function _dateKeyIn(d, timeZone) {
  const p = Object.fromEntries(_timeFormatter('date', timeZone).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Abreviatura del día de la semana («sáb.», «Sat») de una fecha AAAA-MM-DD.
function _weekdayAbbr(dateKey) {
  return t('days.abbr')[new Date(`${dateKey}T12:00:00Z`).getUTCDay()];
}

// Hora de la zona del visitante; si difiere de Madrid, `tooltip` lleva la de
// Madrid. Con `dateKey` (fecha en que aparece la jornada), `day` es la
// abreviatura del día cuando la hora, en la zona del visitante, cae en otra
// fecha (salida de Asia u Oceanía la víspera en Europa, llegada pasada la
// medianoche).
export function formatTimeUser(ts, dateKey = null) {
  if (!ts) return null;
  const d = typeof ts === 'string' ? new Date(ts) : (ts.toDate ? ts.toDate() : new Date(ts));
  const invalid = Number.isNaN(d.getTime());
  const userTZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Fecha inválida: Intl.DateTimeFormat#format lanza; toLocale* devuelve «Invalid Date».
  const time = timeZone => (invalid ? d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone }) : _timeFormatter('time', timeZone).format(d));
  const wall = timeZone => new Date(invalid ? d.toLocaleString('en-US', { timeZone }) : _timeFormatter('wall', timeZone).format(d)).getTime();
  // Día solo en la zona del visitante, frente a la fecha en que aparece la jornada.
  const withDay = () => {
    if (!dateKey) return {};
    if (invalid) return { day: null };
    const key = _dateKeyIn(d, userTZ);
    return { day: key === dateKey ? null : _weekdayAbbr(key) };
  };
  const madridStr = time('Europe/Madrid');
  if (Math.round((wall(userTZ) - wall('Europe/Madrid')) / 60000) === 0) return { display: madridStr, tooltip: null, ...withDay() };
  return { display: time(userTZ), tooltip: madridStr, ...withDay() };
}

// Línea «(sáb.)» bajo una hora de los bloques de horario, dentro de
// .route-block__place para que comparta su tooltip.
export function routeBlockDayHtml(tu) {
  return tu?.day ? `<div class="route-block__day">(${esc(tu.day)})</div>` : '';
}

// Hora de formatTimeUser con el día entre paréntesis cuando es otra fecha, en
// una sola línea («22:45 (sáb.)»).
export function timeWithDay(tu) {
  if (!tu?.display) return null;
  return tu.day ? `${tu.display} (${tu.day})` : tu.display;
}

// Etiquetas de salida/meta de una jornada: en CRI/CRE ("salida neutralizada"/
// "llegada prevista" no tienen sentido — cada corredor/equipo sale y llega en
// un momento distinto) se sustituyen por "salida 1º corredor/equipo" y
// "meta último corredor/equipo". `rd` necesita `primaryType`; `race` (opcional)
// aporta el género para la variante femenina de corredor.
export function startFinishLabels(rd, race) {
  const isITT = rd.primaryType === 'itt';
  const isTTT = rd.primaryType === 'ttt';
  const fem   = race?.gender === 'female';
  const startLabel  = isITT ? (fem ? t('stage.startFirstRiderF') : t('stage.startFirstRider'))
                     : isTTT ? t('stage.startFirstTeam')
                     : t('stage.neutralStart');
  const finishLabel = isITT ? (fem ? t('stage.finishLastRiderF') : t('stage.finishLastRider'))
                     : isTTT ? t('stage.finishLastTeam')
                     : t('stage.estimatedFinish');
  return { startLabel, finishLabel };
}

// ── Orden y ranking UCI ──────────────────────────────────────────
export function stageLabel(n, suffix, isFinal = false) {
  const finalStr = isFinal ? ' (Final)' : '';
  if (n === 0 || n === '0') return t('stage.prologue') + (suffix ? ` ${suffix}` : '') + finalStr;
  return n ? `${t('stage.stage')} ${n}${suffix || ''}${finalStr}` : '';
}

// ── Bandera desde código ISO ─────────────────────────────────────
// Autoalojadas en /flags/ (js/flag-url.js).
// `outline`: filete tenue (css/app.css, `.flag-img--outlined`) para las banderas de Hoy y de
// Últimos resultados; sin él, la bandera no cambia.
// Carga diferida por defecto: una bandera no se pide hasta conocer su posición, después del CSS
// que bloquea el primer pintado. Con decenas de banderas (Calendario, Últimos resultados) la
// descarga competía con ese CSS y retrasaba el primer pintado en torno a un segundo en móvil.
// El tamaño va en el estilo: la carga tardía no mueve nada.
export function countryFlag(code, { lazy = true, outline = false } = {}) {
  // Sin país asignado (vacío o un marcador como «--» de DataRide), sin bandera.
  const c = String(code || '').toLowerCase();
  if (!/^[a-z]{2}(-[a-z0-9]+)?$/.test(c)) return '';
  return `<img src="${flagIconUrl(c)}" alt="${c}"${outline ? ' class="flag-img--outlined"' : ''}${lazy ? ' loading="lazy" decoding="async"' : ''} style="width:1.2em;height:0.9em;object-fit:cover;border-radius:2px;vertical-align:-0.05em;display:inline-block">`;
}

// ── País efectivo (override de jornada > carrera) ────────────────
// Override puramente cosmético: solo afecta a la bandera mostrada,
// nunca a los filtros de país de las distintas vistas.
export function effectiveCountryCode(rd, race) {
  return (rd && rd.countryCode) || (race && race.countryCode) || null;
}

// ── Grupo regional del usuario (por zona horaria) ─────────────────
// Devuelve { group, isEuropean }:
//   - group: el grupo de broadcasts.country que aplica al usuario
//     (ES, PT, FR, BE, NL, IT, DE_AT_CH, UK_IE, SCANDI, EE,
//      LATAM, NORTEAM, ASIAPAC, AFRICA, MENA) o null si no detectable.
//   - isEuropean: true si el usuario está en Europa (cubierto o no por un
//     grupo fino). Determina si ve también EUROPA (pan-europeo).
const _COUNTRY_TZ_MAP = new Map([
  // Europa cubierta por grupo fino
  ['Europe/Madrid', 'ES'], ['Atlantic/Canary', 'ES'], ['Africa/Ceuta', 'ES'],
  ['Europe/Lisbon', 'PT'], ['Atlantic/Azores', 'PT'], ['Atlantic/Madeira', 'PT'],
  ['Europe/Paris', 'FR'], ['Europe/Monaco', 'FR'],
  ['Europe/Brussels', 'BE'],
  ['Europe/Amsterdam', 'NL'],
  ['Europe/Rome', 'IT'], ['Europe/Vatican', 'IT'], ['Europe/San_Marino', 'IT'], ['Europe/Malta', 'IT'],
  ['Europe/Berlin', 'DE_AT_CH'], ['Europe/Busingen', 'DE_AT_CH'],
  ['Europe/Vienna', 'DE_AT_CH'],
  ['Europe/Zurich', 'DE_AT_CH'], ['Europe/Vaduz', 'DE_AT_CH'],
  ['Europe/London', 'UK_IE'], ['Europe/Belfast', 'UK_IE'], ['Europe/Guernsey', 'UK_IE'],
  ['Europe/Jersey', 'UK_IE'], ['Europe/Isle_of_Man', 'UK_IE'], ['Europe/Gibraltar', 'UK_IE'],
  ['Europe/Dublin', 'UK_IE'],
  ['Europe/Copenhagen', 'SCANDI'], ['Atlantic/Faroe', 'SCANDI'],
  ['Europe/Oslo', 'SCANDI'], ['Arctic/Longyearbyen', 'SCANDI'],
  ['Europe/Stockholm', 'SCANDI'],
  ['Europe/Helsinki', 'SCANDI'], ['Europe/Mariehamn', 'SCANDI'],
  ['Atlantic/Reykjavik', 'SCANDI'],
  ['Europe/Warsaw', 'EE'], ['Europe/Prague', 'EE'], ['Europe/Bratislava', 'EE'],
  ['Europe/Ljubljana', 'EE'], ['Europe/Zagreb', 'EE'], ['Europe/Budapest', 'EE'],
  ['Europe/Bucharest', 'EE'], ['Europe/Sofia', 'EE'], ['Europe/Tallinn', 'EE'],
  ['Europe/Riga', 'EE'], ['Europe/Vilnius', 'EE'], ['Europe/Belgrade', 'EE'],
  ['Europe/Sarajevo', 'EE'], ['Europe/Skopje', 'EE'], ['Europe/Podgorica', 'EE'],
  ['Europe/Tirane', 'EE'], ['Europe/Chisinau', 'EE'], ['Europe/Kiev', 'EE'],
  ['Europe/Kyiv', 'EE'], ['Europe/Uzhgorod', 'EE'], ['Europe/Zaporozhye', 'EE'],
  ['Europe/Simferopol', 'EE'], ['Europe/Minsk', 'EE'],
  ['Europe/Athens', 'EE'], ['Asia/Nicosia', 'EE'], ['Europe/Nicosia', 'EE'],
  ['Europe/Istanbul', 'EE'], ['Asia/Istanbul', 'EE'], ['Turkey', 'EE'],
]);

// Mapeo a grupos extracontinentales por prefijo de TZ (más fiable que listar
// todos los TZ de la zona).
function _extracontinentalGroup(tz) {
  // América del Norte
  if (tz === 'America/New_York' || tz === 'America/Chicago' || tz === 'America/Denver'
      || tz === 'America/Los_Angeles' || tz === 'America/Phoenix' || tz === 'America/Anchorage'
      || tz === 'America/Adak' || tz === 'America/Toronto' || tz === 'America/Vancouver'
      || tz === 'America/Edmonton' || tz === 'America/Winnipeg' || tz === 'America/Halifax'
      || tz === 'America/St_Johns' || tz === 'America/Detroit' || tz === 'America/Indianapolis'
      || tz === 'America/Boise' || tz === 'America/Juneau' || tz === 'Pacific/Honolulu'
      || tz === 'America/Regina') return 'NORTEAM';
  // América Latina (todo el resto de America/*)
  if (tz.startsWith('America/')) return 'LATAM';
  // MENA: Norte de África + Oriente Medio
  if (tz === 'Africa/Cairo' || tz === 'Africa/Algiers' || tz === 'Africa/Tunis'
      || tz === 'Africa/Casablanca' || tz === 'Africa/El_Aaiun' || tz === 'Africa/Tripoli'
      || tz === 'Africa/Khartoum' || tz === 'Asia/Riyadh' || tz === 'Asia/Dubai'
      || tz === 'Asia/Qatar' || tz === 'Asia/Kuwait' || tz === 'Asia/Bahrain'
      || tz === 'Asia/Muscat' || tz === 'Asia/Baghdad' || tz === 'Asia/Tehran'
      || tz === 'Asia/Jerusalem' || tz === 'Asia/Tel_Aviv' || tz === 'Asia/Beirut'
      || tz === 'Asia/Damascus' || tz === 'Asia/Amman' || tz === 'Asia/Aden'
      || tz === 'Asia/Hebron' || tz === 'Asia/Gaza') return 'MENA';
  // África subsahariana (resto de Africa/*)
  if (tz.startsWith('Africa/')) return 'AFRICA';
  // Asia / Pacífico
  if (tz.startsWith('Asia/') || tz.startsWith('Pacific/') || tz.startsWith('Australia/')
      || tz === 'Indian/Christmas' || tz === 'Indian/Cocos') return 'ASIAPAC';
  return null;
}

const _EUROPE_EXTRA = new Set(['Atlantic/Azores', 'Atlantic/Madeira', 'Atlantic/Faroe',
  'Arctic/Longyearbyen', 'Atlantic/Canary', 'Africa/Ceuta', 'Atlantic/Reykjavik']);

function _detectUserGroup() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  // Europa cubierta por grupo fino
  const fine = _COUNTRY_TZ_MAP.get(tz);
  if (fine) return { group: fine, isEuropean: true };
  // Europa no cubierta (pan-europeo)
  if (tz.startsWith('Europe/') || _EUROPE_EXTRA.has(tz)) {
    return { group: null, isEuropean: true };
  }
  // Fuera de Europa
  return { group: _extracontinentalGroup(tz), isEuropean: false };
}
const { group: _userCountryGroup, isEuropean: _userIsEuropean } = _detectUserGroup();

// Filtra broadcasts según el país del usuario.
// Reglas:
//   Usuario europeo (cualquier país, cubierto o no):
//     → ALL + EUROPA + (su grupo si está cubierto)
//   Usuario fuera de Europa:
//     → ALL + (su grupo si está cubierto)
//   broadcasts sin `country` se consideran globales (compatibilidad).
//
// Excepción `EUROPA` ↔ `UK_IE`: la marca paneuropea (Eurosport / HBO Max)
// no opera en Reino Unido ni Irlanda, donde su lugar lo ocupa TNT Sports
// (que ya pertenece al grupo `UK_IE`). Por eso, a los usuarios de `UK_IE`
// no se les muestran los broadcasts marcados como `EUROPA`.
// Etiqueta corta de la región de una emisión ajena (carretera y ciclocross).
export function broadcastRegionBadgeLabel(country) {
  if (!country || country === 'ALL') return '';
  if (getLang() !== 'en') {
    return {
      UK_IE: 'GB / IRL',
      SCANDI: 'ESCANDI',
    }[country] || country;
  }
  return {
    EUROPA: 'EUROPE',
    UK_IE: 'UK / IRL',
    NORTEAM: 'NORTH AM.',
  }[country] || country;
}

export function filterBroadcastsByRegion(broadcasts) {
  if (!broadcasts || !broadcasts.length) return broadcasts;
  return broadcasts.filter(b => {
    if (!b.country || b.country === 'ALL') return true;
    if (b.country === 'EUROPA') return _userIsEuropean && _userCountryGroup !== 'UK_IE';
    if (_userCountryGroup && b.country === _userCountryGroup) return true;
    return false;
  });
}

// ── Tipo de etapa ────────────────────────────────────────────────
function typeLabel(t) { return TYPE_LABELS[t] || t || ''; }

// El tipo es un dato fijo de la jornada: texto en seminegrita con el color de
// su terreno, nunca un distintivo.
const TYPE_COLOR = {
  flat: 'flat', cobbles: 'cobbles',
  rolling: 'rolling',
  cotas: 'cotas',
  medium_mountain: 'medium', monopuerto: 'high',
  high_mountain: 'high', summit_finish: 'high', uphill_finish: 'uphill',
  itt: 'chrono', ttt: 'chrono', chrono_climb: 'chrono',
  sterrato: 'sterra', ribinou: 'sterra',
};

function typeText(type) {
  const cls = TYPE_COLOR[type];
  return cls ? `<span class="stage-type stage-type--${cls}">${typeLabel(type)}</span>` : '';
}

/** Tipo de etapa como texto de color; dos tipos, unidos por el separador. */
export function stageTypesHtml(primary, secondary, countryCode) {
  let parts;
  if (primary === 'sterrato' && countryCode?.toUpperCase() === 'FR') parts = [typeText('ribinou')];
  else if (primary === 'flat' && secondary === 'summit_finish') parts = [typeText('monopuerto')];
  else if (primary === 'itt' && (secondary === 'chrono_climb' || secondary === 'summit_finish')) parts = [typeText('chrono_climb')];
  else parts = [typeText(primary), secondary ? typeText(secondary) : ''];
  const html = parts.filter(Boolean).join(SEP);
  return html ? `<span class="stage-types">${html}</span>` : '';
}

// ── Badge de categoría UCI (color por tier) ──────────────────────
export function categoryBadge(uci, isFemale) {
  const WT  = ['1.UWT','2.UWT','1.WWT','2.WWT'];
  const PRO = ['1.Pro','2.Pro','1.1','2.1'];
  const WC  = ['WC','JO','CC','JC','JR'];
  const MINOR = ['1.2','2.2','1.2U','2.2U'];
  const cls = WC.includes(uci)    ? 'wc'
            : WT.includes(uci)    ? 'wt'
            : PRO.includes(uci)   ? 'pro'
            : MINOR.includes(uci) ? '2'
            : uci                 ? '1'
            : null;
  const uciBadge  = cls ? `<span class="badge badge--${cls}">${uci}</span>` : '';
  // La categoría WWT ya indica que la prueba es femenina.
  const genBadge  = isFemale && !/WWT$/.test(uci || '') ? `<span class="badge badge--female" title="Femenino"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="9" y1="18" x2="15" y2="18"/></svg></span>` : '';
  return uciBadge + genBadge;
}

// ── Nombre legible de la categoría UCI ──────────────────────────
// Las siglas sin contexto (CC, WC) se escriben completas en las cabeceras;
// las clases numéricas (2.2, 1.Pro) se leen con el prefijo UCI.
const UCI_CATEGORY_NAMES = {
  es: { CC: 'Campeonato continental', WC: 'Campeonato del mundo', NC: 'Campeonato nacional',
        JO: 'Juegos Olímpicos', JC: 'Juegos continentales', JR: 'Juegos regionales',
        UWT: 'UCI WorldTour', WWT: 'UCI Women\u2019s WorldTour', Pro: 'UCI ProSeries' },
  en: { CC: 'Continental Championships', WC: 'World Championships', NC: 'National Championships',
        JO: 'Olympic Games', JC: 'Continental Games', JR: 'Regional Games',
        UWT: 'UCI WorldTour', WWT: 'UCI Women\u2019s WorldTour', Pro: 'UCI ProSeries' },
};
function uciCategoryName(uci) {
  if (!uci) return '';
  const names = UCI_CATEGORY_NAMES[getLang()] || UCI_CATEGORY_NAMES.es;
  if (names[uci]) return names[uci];
  const tier = uci.split('.')[1];
  if (names[tier]) return names[tier];
  return /^\d\./.test(uci) ? `UCI ${uci}` : uci;
}

// ── Nombre de carrera según idioma ──────────────────────────────
export function raceName(race) {
  if (!race) return '';
  if (getLang() === 'en' && race.nameEn) return race.nameEn;
  return race.name || '';
}

// ── Localidad de salida/llegada según idioma ─────────────────────
// field: 'startLocation' | 'finishLocation'
export function rdLocation(rd, field) {
  if (!rd) return '';
  const enField = field + 'En';
  if (getLang() === 'en' && rd[enField]) return rd[enField];
  return rd[field] || '';
}

// ── URL helpers ──────────────────────────────────────────────────

// Prefijo de ruta para páginas EN: '/en' (calendariociclismo.app/en/). Si CONFIG.enDomain
// vuelve a tener un dominio EN dedicado y coincide con el hostname, devuelve '' (raíz = en/).
// Usa CONFIG.enDomain > window.EN_DOMAIN para máxima compatibilidad con ES modules
export function enBase() {
  const enDomain = (typeof CONFIG !== 'undefined' && CONFIG.enDomain)
    || (typeof window !== 'undefined' && window.EN_DOMAIN)
    || null;
  return (enDomain && window.location.hostname === enDomain) ? '' : '/en';
}
function _enBase() { return enBase(); }

export function jornadaUrl(rd, extra = {}) {
  if (getLang() === 'en') {
    const base = _enBase();
    if (rd.slugEn) return `${base}/stage/${encodeURIComponent(rd.slugEn)}/`;
    const qs = new URLSearchParams({ id: rd.id });
    Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
    // Con dominio EN dedicado el SPA de stage vive en /stage/ (base==''); en /en/ usamos jornada.html?lang=en
    if (base === '') return `/stage/?${qs.toString()}`;
    qs.set('lang', 'en');
    return `/jornada.html?${qs.toString()}`;
  }
  if (rd.slug) return `/jornada/${encodeURIComponent(rd.slug)}/`;
  const qs = new URLSearchParams({ id: rd.id });
  Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
  return `/jornada.html?${qs.toString()}`;
}

export function raceUrl(race, extra = {}) {
  if (getLang() === 'en') {
    const base = _enBase();
    const s = race.slugEn || race.slug;
    if (s) return `${base}/race/${encodeURIComponent(s)}/`;
    const qs = new URLSearchParams({ id: race.id });
    Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
    return `${base}/race/?${qs.toString()}`;
  }
  if (race.slug) return `/competicion/${encodeURIComponent(race.slug)}/`;
  const qs = new URLSearchParams({ id: race.id });
  Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
  return `/competicion.html?${qs.toString()}`;
}

export function startlistUrl(race) {
  if (getLang() === 'en') {
    const base = enBase();
    const s = race.slugEn || race.slug;
    if (s) return `${base}/startlist/${encodeURIComponent(s)}/`;
    return `${base}/startlist/?race=${race.id}`;
  }
  if (race.slug) return `${CONFIG.basePath}/inscritos/${encodeURIComponent(race.slug)}/`;
  return `${CONFIG.basePath}/inscritos.html?race=${race.id}`;
}

// Edad en años a partir de una fecha de nacimiento ('YYYY-MM-DD' o Date).
// Devuelve null si no hay fecha válida — el llamador decide omitir la edad
// (nunca inventarla). Cálculo por fecha de calendario, no por días/365.
function riderAge(birthDate, ref = new Date()) {
  if (!birthDate) return null;
  const b = (birthDate instanceof Date) ? birthDate : new Date(birthDate + 'T00:00:00');
  if (isNaN(b.getTime())) return null;
  let age = ref.getFullYear() - b.getFullYear();
  const m = ref.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < b.getDate())) age--;
  return (age >= 0 && age < 130) ? age : null;
}

// Las fichas públicas de corredor (/corredor/) y de equipo (/equipo/) se
// retiraron. Estas funciones se conservan SOLO como stubs que devuelven null
// para que los call-sites (inscritos, resultados, orden-salida) sigan siendo
// null-safe y muestren nombre/equipo como texto plano, sin enlace.
export function teamLinkUrl(_team) { return null; }
export function riderLinkUrl(_riderId, _team) { return null; }

export function startOrderUrl(rd) {
  if (getLang() === 'en') {
    const base = enBase();
    const s = rd?.slugEn || rd?.slug;
    if (s) return `${base}/start-order/${encodeURIComponent(s)}/`;
    if (rd?.id) return `${base}/start-order/?id=${rd.id}`;
    return null;
  }
  if (rd?.slug) return `/orden-salida/${encodeURIComponent(rd.slug)}/`;
  if (rd?.id) return `/orden-salida.html?id=${rd.id}`;
  return null;
}

// ── SEO helpers ──────────────────────────────────────────────────
// Las páginas /en/ se sirven traducidas (decisión de Dani, 2026-09-30): el SPA
// escribe su SEO en inglés.

export function setMeta(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) { el = document.createElement('meta'); el.name = name; document.head.appendChild(el); }
  el.content = content;
}

export function setMetaProperty(property, content) {
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute('property', property); document.head.appendChild(el); }
  el.content = content;
}

// Temporada 2025 archivada: noindex en todas las páginas de carrera.
// Espejo de tools/site/archived_seasons.py (páginas pre-renderizadas).
const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
function isArchivedSeason(year) {
  const y = Number(year);
  return Number.isInteger(y) && y === 2025;
}
export function setRaceRobots(race) {
  let el = document.querySelector('meta[name="robots"]');
  if (!el) { el = document.createElement('meta'); el.name = 'robots'; document.head.appendChild(el); }
  el.content = isArchivedSeason(race?.year) ? 'noindex, follow' : ROBOTS_INDEX;
}

// Alternativas hreflang de una pareja ES/EN, iguales en ambas versiones:
// x-default siempre es la URL ES. Sin URL EN se retira el enlace en.
export function setHreflangPair(esUrl, enUrl) {
  for (const [lang, href] of [['es', esUrl], ['en', enUrl], ['x-default', esUrl]]) {
    let el = document.querySelector(`link[rel="alternate"][hreflang="${lang}"]`);
    if (!href) { el?.remove(); continue; }
    if (!el) { el = document.createElement('link'); el.rel = 'alternate'; el.hreflang = lang; document.head.appendChild(el); }
    el.href = href;
  }
}

// ── Escape HTML ──────────────────────────────────────────────────
/**
 * Separador de datos de las líneas secundarias: un filete vertical (`.sep` en
 * `css/app.css`). El «·» se queda en el texto para copiar y leer sin estilos.
 */
export const SEP = ' <span class="sep" aria-hidden="true">·</span> ';

/** Escapa un texto y dibuja sus « · » como filetes (`SEP`). */
export function sepHtml(text) {
  return esc(text).split(' · ').join(SEP);
}

export function esc(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
            .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ── Accesibilidad ───────────────────────────────────────────────

// Estado de un botón de filtro. La clase pinta; aria-pressed es lo único
// que un lector de pantalla puede anunciar (WCAG 4.1.2).
export function setPressed(btn, on) {
  if (!btn) return;
  btn.classList.toggle('tcat-btn--active', on);
  btn.setAttribute('aria-pressed', String(on));
}

// Región activa compartida: un solo nodo por página, creado a demanda.
// Se vacía antes de escribir para que dos mensajes iguales seguidos
// también se anuncien.
export function announce(msg) {
  if (!msg) return;
  let el = document.getElementById('ccStatus');
  if (!el) {
    el = document.createElement('p');
    el.id = 'ccStatus';
    el.className = 'sr-only';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

// El símbolo ♀ solo: un lector lo lee «signo femenino» o lo calla del todo.
// El texto oculto lo dice; el glifo queda decorativo (WCAG 1.1.1 y 1.4.1).
export function femaleMark({ style = '', cls = '' } = {}) {
  const label = getLang() === 'en' ? 'Women' : 'Femenino';
  const attrs = (cls ? ` class="${cls}"` : '') + (style ? ` style="${style}"` : '');
  return ` <span${attrs} aria-hidden="true">♀</span>` +
         `<span class="sr-only">${label}</span>`;
}

// apps-modal.js es un script clásico (no módulo) y no puede importar: se le
// expone el aviso para lectores de pantalla por window.
if (typeof window !== 'undefined') {
  window.ccAnnounce = (...a) => announce(...a);
}

// ── Modal móvil para data-ph-tooltip ────────────────────────────
export { initPhTooltip, openPhBanner, wirePhDescriptions } from './ph-tooltip.js';

// Chincheta de la disciplina predeterminada (js/components/discipline-switch.js).
export const PIN_SVG_FILLED  = '<svg class="tcat-pin__svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"/></svg>';
export const PIN_SVG_OUTLINE = '<svg class="tcat-pin__svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M14 4v5c0 1.12.37 2.16 1 3H9c.65-.86 1-1.9 1-3V4h4m3-2H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3V4h1c.55 0 1-.45 1-1s-.45-1-1-1z"/></svg>';


// ── Equipos (colores + matching) ───────────────────────────────────
const TEAM_STOPWORDS = new Set([
  'pro','procycling','cycling','team','teams','squad','uci','worldteam',
  'wt','women','womens','féminin','feminin','femenino','féminine',
  'continental','development','presented','by','the','de','la','el','of','&','and',
]);

/** Normaliza un nombre de equipo para matching: minúsculas, sin acentos,
 *  solo letras/números, sin stopwords comunes. */
export function normalizeTeamName(s) {
  if (!s) return '';
  const base = String(s)
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!base) return '';
  const tokens = base.split(' ').filter(t => t && !TEAM_STOPWORDS.has(t));
  return tokens.join(' ').trim();
}

// Nombres normalizados de un equipo (nombre y alias), por su texto: las tablas
// largas buscan el equipo de cada fila entre ~1.200 equipos.
const _teamMatchNames = new Map();
function teamMatchNames(t) {
  const key = `${t.name ?? ''}\u0000${t.nameAliases ?? ''}`;
  let names = _teamMatchNames.get(key);
  if (!names) {
    names = [t.name, ...((t.nameAliases || '').split('\n'))].map(n => normalizeTeamName(n)).filter(Boolean);
    _teamMatchNames.set(key, names);
  }
  return names;
}

/** Busca un equipo en `teams` que corresponda al nombre `teamName`.
 *  Estrategia: coincidencia exacta normalizada (name + aliases) → subcadena. */
export function findMatchingTeam(teamName, teams) {
  if (!teamName || !Array.isArray(teams) || teams.length === 0) return null;
  const target = normalizeTeamName(teamName);
  if (!target) return null;
  for (const t of teams) {
    if (teamMatchNames(t).includes(target)) return t;
  }
  // Fallback: contención (al menos 4 caracteres para evitar ruido).
  if (target.length >= 4) {
    for (const t of teams) {
      const names = teamMatchNames(t).filter(n => n.length >= 4);
      if (names.some(n => n === target || n.includes(target) || target.includes(n))) return t;
    }
  }
  return null;
}

// ── Formato de fecha largo ───────────────────────────────────────
// Cabecera de carrera: tablas fijas (seoLongDateWeekday), no ICU, para que la
// jornada generada en el build y el render de Google salgan en su idioma.
export function formatDateKeyLong(dateKey) {
  if (!dateKey) return '';
  const str = seoLongDateWeekday(dateKey);
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ── URL del perfil de elevación ──────────────────────────────────
export function perfilUrl(rd) {
  if (getLang() === 'en') {
    const base = _enBase();
    const s = rd.slugEn || rd.slug;
    if (s) return `${base}/profile/${encodeURIComponent(s)}/`;
    return `${base}/profile/?id=${rd.id}`;
  }
  if (rd.slug) return `/perfil/${encodeURIComponent(rd.slug)}/`;
  return `/perfil.html?id=${rd.id}`;
}

// ── Acceso a la competición desde la cabecera (móvil) ─────────────
// El mismo botón que llevan las apps arriba a la derecha de una jornada o de
// sus clasificaciones: lista de etapas, con el dibujo de `CompetitionMilestones`
// (iOS) e `ic_competition_milestones` (Android). En móvil sustituye al selector
// de etapas; en escritorio no se muestra (css/app.css).
export function competitionLinkHtml(raceHref, className = 'hero-competition-link') {
  if (!raceHref) return '';
  const label = esc(t('stage.viewAll'));
  return `<a class="${className}" href="${esc(raceHref)}" aria-label="${label}" title="${label}"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M4.4 5v14" stroke-width="1.6"/><circle cx="4.4" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="4.4" cy="12" r="2.6" fill="currentColor" stroke="none"/><circle cx="4.4" cy="19" r="2.6" fill="currentColor" stroke="none"/><path d="M11 5h10M11 12h10M11 19h10" stroke-width="2.8"/></svg></a>`;
}

const TOPBAR_ACTION_ICONS = {
  search: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  download: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>',
};

// ── Barra superior de las fichas en móvil ────────────────────────
// HTML del título y de las acciones derechas (solo el acceso a la
// competición): lo escriben también el build y el publicador en la cabecera,
// para que la barra exista sin el JS de la página; mountMobileTopbar la rehace.
export function mobileTopbarHtml({ title = '', competitionHref = '' } = {}) {
  return `<span class="site-header__title">${sepHtml(title)}</span>`
    + `<span class="site-header__trailing"${competitionHref ? '' : ' aria-hidden="true"'}>${competitionLinkHtml(competitionHref, 'site-header__competition')}</span>`;
}

/** Título («Carrera · Etapa N») y acceso a la competición de la barra de una ficha de etapa. */
export function stageTopbarParts(rd, race) {
  const oneDay = race?.raceFormat === 'one_day';
  return {
    title: [raceName(race), oneDay ? '' : stageLabel(rd?.stageNumber, rd?._stageSuffix ?? rd?.stageSuffix)].filter(Boolean).join(' · '),
    competitionHref: oneDay || !race ? '' : raceUrl(race),
  };
}

// En móvil, la cabecera del sitio de una ficha (jornada, clasificaciones,
// inscritos, orden de salida, equipo de fichajes, ciclocross) hace de barra
// superior como la de las apps: volver, el título de la vista y las acciones
// derechas (búsqueda, PDF, competición). En escritorio no cambia nada.
export function mountMobileTopbar({ title = '', competitionHref = '', actions = [] } = {}) {
  if (typeof document === 'undefined') return;
  const apply = () => {
    const inner = document.querySelector('#siteHeader .site-header__inner');
    if (!inner) return false;
    inner.querySelectorAll('.site-header__title, .site-header__competition, .site-header__trailing').forEach(el => el.remove());
    const trailing = document.createElement('span');
    trailing.className = 'site-header__trailing';
    for (const action of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'site-header__action';
      btn.setAttribute('aria-label', action.label || '');
      btn.title = action.label || '';
      btn.innerHTML = TOPBAR_ACTION_ICONS[action.icon] || '';
      if (action.onClick) btn.addEventListener('click', action.onClick);
      trailing.appendChild(btn);
    }
    if (competitionHref) {
      trailing.insertAdjacentHTML('beforeend', competitionLinkHtml(competitionHref, 'site-header__competition'));
    }
    if (!trailing.childElementCount) {
      trailing.setAttribute('aria-hidden', 'true');
    }
    const titleEl = document.createElement('span');
    titleEl.className = 'site-header__title';
    titleEl.innerHTML = sepHtml(title);
    inner.append(titleEl, trailing);
    document.documentElement.classList.add('has-mobile-topbar');
    const header = document.getElementById('siteHeader');
    if (header) {
      const sticky = getComputedStyle(header).position === 'sticky';
      document.documentElement.style.setProperty('--site-header-h', `${sticky ? header.getBoundingClientRect().height : 0}px`);
    }
    return true;
  };
  if (apply() || typeof MutationObserver === 'undefined') return;
  const observer = new MutationObserver(() => { if (apply()) observer.disconnect(); });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

export function unmountMobileTopbar() {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.remove('has-mobile-topbar');
  document.querySelectorAll('#siteHeader .site-header__title, #siteHeader .site-header__competition, #siteHeader .site-header__trailing').forEach(el => el.remove());
  const header = document.getElementById('siteHeader');
  if (header) {
    const sticky = getComputedStyle(header).position === 'sticky';
    document.documentElement.style.setProperty('--site-header-h', `${sticky ? header.getBoundingClientRect().height : 0}px`);
  }
}

// ── Lista de etapas de la columna lateral (escritorio) ───────────
// El CSS la oculta por debajo de 1360px; la lista de etapas queda a un toque:
// «Ficha de la carrera» en la tira de la tarjeta y, en móvil, el botón de
// competición de la barra superior.
// URL de la página de resultados PROPIA (in-house, tablas race_uci_*).
// Espejo del enrutado de js/resultados.js (ES /resultados/<slug>/etapa-N/ · EN /en/results/…).
export function inhouseResultsUrl(race, stageNumber, suffix = '') {
  const isEn = getLang() === 'en';
  const slug = isEn ? (race.slugEn || race.slug) : race.slug;
  if (!slug) return null;
  const base = isEn ? `${enBase()}/results/` : '/resultados/';
  const sfx = (suffix || '').toLowerCase();   // doble sector: 3A → etapa-3a
  let seg = '';
  if (stageNumber === 0) seg = isEn ? 'prologue/' : 'prologo/';
  else if (stageNumber != null) seg = isEn ? `stage-${stageNumber}${sfx}/` : `etapa-${stageNumber}${sfx}/`;
  return `${base}${encodeURIComponent(slug)}/${seg}`;
}

/**
 * Pestaña «Clasificaciones» de las páginas de una jornada (jornada, perfil, mapa
 * y orden de salida): `resultsUrl` y `resultsHighlighted` de buildActionButtons().
 * La jornada con clasificaciones propias, o cancelada, enlaza a las suyas; en su
 * defecto, a la general de la etapa anterior, sin destacar. `inhouseStages`:
 * buildInhouseResultsMatcher(). `siblings`: etapas de la carrera, que no se
 * modifican; los dobles sectores se marcan en una copia.
 */
export function stageResultsLink(race, rd, siblings, inhouseStages) {
  if (!race) return { resultsUrl: null, resultsHighlighted: false };
  const all = stageSiblings((siblings || []).map(s => ({ ...s })));
  const suffix = rd._stageSuffix || all.find(s => s.id === rd.id)?._stageSuffix;
  const hasOwn = inhouseStages.has(rd);
  if (hasOwn || rd.isCancelledDay) return { resultsUrl: inhouseResultsUrl(race, rd.stageNumber, suffix), resultsHighlighted: true };
  const stages = all.filter(s => !s.isRestDay && !s.isCancelledDay);
  const prev = stages[stages.findIndex(s => s.id === rd.id) - 1];
  const prevUrl = prev && inhouseStages.has(prev) ? inhouseResultsUrl(race, prev.stageNumber, prev._stageSuffix) : null;
  return { resultsUrl: prevUrl && `${prevUrl}#gc`, resultsHighlighted: false };
}

/**
 * Lista lateral de etapas, la misma en todas las páginas de una vuelta por
 * etapas salvo inscritos (jornada, resultados, perfil, mapa, orden de salida
 * y competición): las etapas (sin descansos), «Clasificación general» y «Ver
 * todas las etapas». Cada etapa enlaza dentro de la sección en curso
 * (`href(day)`, por defecto su jornada); la general, a la pestaña General de
 * /resultados/<carrera>/ (la última publicada; la final al acabar). Solo
 * depende de las jornadas: el build y el navegador pintan lo mismo.
 *   currentId  la etapa de la página (aria-current)
 *   gcCurrent  la página es la clasificación final
 *   allCurrent la página es la de la carrera (Competición)
 *   gcFinal    ¿existe ya la clasificación general final? true: enlace; false:
 *              fila desactivada; null (desconocido): desactivada y marcada con
 *              data-gc-final-check para que race-gc-final.js la active en el
 *              navegador si existe (mismo marcado en build y navegador).
 * Una jornada con `_disabled` (aún sin resultados) se pinta sin enlace.
 */
export function raceSideStageList(race, days, { currentId = null, href = jornadaUrl, gcCurrent = false, allCurrent = false, gcFinal = null } = {}) {
  if (!race || race.raceFormat === 'one_day') return '';
  // Por número de etapa y, sin él, por fecha; orden estable (el de llegada en
  // el empate, que es el mismo en el build y en el navegador).
  const stages = (days || []).filter(d => !d.isRestDay).sort((a, b) =>
    (a.stageNumber != null && b.stageNumber != null && a.stageNumber !== b.stageNumber)
      ? a.stageNumber - b.stageNumber
      : (a.dateKey || '').localeCompare(b.dateKey || ''));
  const gcUrl = inhouseResultsUrl(race, null);
  // La general final solo existe al acabar la carrera: antes, la fila va
  // desactivada (la página de la carrera abre en la última etapa disputada).
  const gc = gcUrl ? { href: gcUrl, label: t('stage.gcRow'), note: '', current: gcCurrent && gcFinal === true,
    disabled: gcFinal !== true, check: gcFinal == null ? String(race.id ?? '') : null } : null;
  return buildStageList(stages, currentId, href, raceUrl(race), gc, { allCurrent });
}

// Fila «Clasificación general final»: enlace, o span desactivado. Con `check`
// (id de carrera) queda a la espera de race-gc-final.js, que la activa.
function buildGcRow(gc) {
  const inner = `<span class="stage-list__n">${esc(gc.label)}</span>${gc.note ? `<span class="stage-list__route">${esc(gc.note)}</span>` : ''}`;
  if (gc.disabled) {
    const chk = gc.check ? ` data-gc-final-check data-race-id="${esc(gc.check)}" data-gc-href="${esc(gc.href)}"` : '';
    return `<span class="stage-list__item stage-list__gc stage-list__item--disabled" aria-disabled="true"${chk}>${inner}</span>`;
  }
  return `<a class="stage-list__item stage-list__gc" href="${esc(gc.href)}"${gc.current ? ' aria-current="page"' : ''}>${inner}</a>`;
}

export function buildStageList(navSiblings, currentRdId, urlBuilder, raceHref, gc = null, { allCurrent = false } = {}) {
  if (navSiblings.length <= 1) return '';
  const items = navSiblings.map(s => {
    const label = (s.stageNumber != null) ? stageLabel(s.stageNumber, s._stageSuffix) : (s.dateKey || s.id);
    const route = s.startLocation
      ? (!s.finishLocation || s.startLocation === s.finishLocation
          ? rdLocation(s, 'startLocation')
          : `${rdLocation(s, 'startLocation')} › ${rdLocation(s, 'finishLocation')}`)
      : '';
    const current = s.id === currentRdId;
    const inner = `<span class="stage-list__n">${esc(label)}</span>${route ? `<span class="stage-list__route">${esc(route)}</span>` : ''}`;
    // Evento que aún no ha ocurrido: fila sin enlace (mismo alto que las demás).
    if (s._disabled && !current) return `<li><span class="stage-list__item stage-list__item--disabled" aria-disabled="true">${inner}</span></li>`;
    return `<li><a class="stage-list__item" href="${esc(urlBuilder(s))}"${current ? ' aria-current="page"' : ''}>${inner}</a></li>`;
  }).join('');
  // Solo en escritorio (CSS): en móvil la navegación es el selector de etapas.
  return `<nav class="stage-list" aria-label="${esc(t('stage.pickStage'))}">
    <ol>${items}</ol>
    ${gc ? buildGcRow(gc) : ''}
    <a class="stage-list__all" href="${esc(raceHref)}"${allCurrent ? ' aria-current="page"' : ''}>${t('stage.viewAll')}</a>
  </nav>`;
}

// ── Lista de rondas de un torneo de ciclocross (columna lateral) ──
// Mismo marcado y clases que buildStageList, para heredar su CSS: «3/4» y el
// nombre de la ronda. items = [{ id, n, total, name, href }]; sin href (ronda
// oculta en este idioma) la fila es texto. La ronda actual lleva aria-current.
export function buildCxRoundList(items, currentId, label) {
  if (!items || items.length <= 1) return '';
  const rows = items.map(item => {
    const inner = `<span class="stage-list__n">${esc(`${item.n}/${item.total}`)}</span><span class="stage-list__route">${esc(item.name)}</span>`;
    const current = item.id === currentId;
    return `<li>${item.href
      ? `<a class="stage-list__item" href="${esc(item.href)}"${current ? ' aria-current="page"' : ''}>${inner}</a>`
      : `<span class="stage-list__item"${current ? ' aria-current="page"' : ''}>${inner}</span>`}</li>`;
  }).join('');
  return `<nav class="stage-list" aria-label="${esc(label)}"><ol>${rows}</ol></nav>`;
}

// ── Rango de fechas de una carrera: «13 - 18 octubre 2026» ───────
// Misma tabla fija de meses que las fechas SEO (sin ICU). Un solo día: «20
// octubre 2026»; meses distintos: «29 septiembre - 4 octubre 2026».
export function raceDateRangeText(startKey, endKey, lang = _seoLang()) {
  if (!startKey) return '';
  const months = _SEO_MONTHS[lang] || _SEO_MONTHS.es;
  const s = _seoParts(String(startKey).slice(0, 10));
  if (!endKey || String(endKey).slice(0, 10) === String(startKey).slice(0, 10)) return `${s.d} ${months[s.mIdx]} ${s.y}`;
  const e = _seoParts(String(endKey).slice(0, 10));
  if (s.y === e.y && s.mIdx === e.mIdx) return `${s.d} - ${e.d} ${months[e.mIdx]} ${e.y}`;
  if (s.y === e.y) return `${s.d} ${months[s.mIdx]} - ${e.d} ${months[e.mIdx]} ${e.y}`;
  return `${s.d} ${months[s.mIdx]} ${s.y} - ${e.d} ${months[e.mIdx]} ${e.y}`;
}

// Rango corto para cabeceras de competición e inscritos en móvil («22 ago – 13 sept»),
// como `DateFormatting.formatDateRange` en iOS y Android.
export function raceDateRangeShortText(startKey, endKey, lang = _seoLang()) {
  if (!startKey) return '';
  const months = _SEO_SHORT_MONTHS[lang] || _SEO_SHORT_MONTHS.es;
  const s = _seoParts(String(startKey).slice(0, 10));
  if (!endKey || String(endKey).slice(0, 10) === String(startKey).slice(0, 10)) return `${s.d} ${months[s.mIdx]}`;
  const e = _seoParts(String(endKey).slice(0, 10));
  if (s.y === e.y && s.mIdx === e.mIdx) return `${s.d}–${e.d} ${months[e.mIdx]}`;
  if (s.y === e.y) return `${s.d} ${months[s.mIdx]} – ${e.d} ${months[e.mIdx]}`;
  return `${s.d} ${months[s.mIdx]} ${s.y} – ${e.d} ${months[e.mIdx]} ${e.y}`;
}

// Primer y último día de la carrera con los datos que cada página ya tiene:
// las fechas de la propia carrera y, en su defecto, las de sus jornadas (sin
// descansos). Devuelve claves YYYY-MM-DD o '' si no hay ninguna.
export function raceDateKeys(race, days = []) {
  const keys = (days || []).filter(d => d && !d.isRestDay && d.dateKey).map(d => d.dateKey).sort();
  const start = race?.startDate || keys[0] || '';
  const end = race?.endDate || keys[keys.length - 1] || start;
  return { start, end };
}

// Nombre del país en el idioma de la página; sin soporte del navegador, vacío.
let _regionNames = null, _regionLang = '';
export function regionName(code) {
  if (!code) return '';
  try {
    if (!_regionNames || _regionLang !== getLang()) { _regionLang = getLang(); _regionNames = new Intl.DisplayNames([_regionLang], { type: 'region' }); }
    return _regionNames.of(String(code).toUpperCase()) || '';
  } catch { return ''; }
}

// ── Marco de la ficha de carrera (escritorio) ──────────────────────
// El marco es HTML puro (sin DOM): lo generan los constructores de página
// (jornada, resultados, inscritos, orden de salida…) y por eso es idéntico en
// el build y en el navegador. Por debajo de 1360px el CSS lo deja en una
// columna; desde ahí, la tarjeta de cabecera ocupa todo el ancho, como en los
// demás anchos, y debajo van dos columnas:
//   card  → tarjeta de cabecera, como en las apps: la cabecera de la carrera
//           (`headerHtml`) y lo que la vista ponga dentro (`cardHtml`: tira de
//           acciones y, en la jornada, lugares y datos).
//   side  → lista de etapas o de pruebas (`sideHtml`). Sin ella no hay columna
//           lateral y la principal ocupa todo el ancho.
//   main  → migas de pan (si la vista las lleva) y el resto de la página, en su orden.
export function raceLayoutHtml({ headerHtml = '', cardHtml = '', sideHtml = '', crumbsHtml = '', mainHtml = '' } = {}) {
  const card = headerHtml || cardHtml ? `<div class="race-headcard">${headerHtml}${cardHtml}</div>` : '';
  const side = sideHtml ? `<aside class="race-layout__side">${sideHtml}</aside>` : '';
  return `<div class="race-layout">${card}${side}<div class="race-layout__main">${crumbsHtml}${mainHtml}</div></div>`;
}

// ── Panel de botones de acción (web oficial + inscritos + recorrido) ──
// Fuente ÚNICA de verdad del panel `.asset-links`. Lo usan jornada, inscritos,
// orden de salida y resultados, para que las cuatro vistas muestren la misma
// fila de botones que la jornada. Cada vista pasa su `view` para que su propia
// pestaña salga marcada como actual, en el mismo sitio que en las demás.
//
// Salvedad de INSCRITOS (decisión Dani): en una prueba de UN DÍA se muestran
// todos los botones de recorrido (rutómetro/perfil/puertos/mapa/live texto);
// en una VUELTA POR ETAPAS solo se muestra "Ir a la carrera" junto a la web
// oficial (los demás botones se omiten, porque la startlist es de la carrera
// entera, no de una etapa).
//
// La primera pestaña, «Ficha de la carrera», lleva a la jornada; en las vistas de
// la carrera entera de una vuelta por etapas, a la competición.
const _ACT_STERRATO_SVG = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="7" cy="15" rx="4.5" ry="3"/><ellipse cx="17" cy="15" rx="4" ry="2.8"/><ellipse cx="12.5" cy="9" rx="4.5" ry="3"/></svg>';
const _ACT_SVGS = {
  website:    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  startlist:  '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="1"/><path d="M10.7 10.6 12.6 9.2v6.3"/><g fill="currentColor" stroke="none"><circle cx="6.3" cy="7.8" r="1"/><circle cx="17.7" cy="7.8" r="1"/><circle cx="6.3" cy="16.2" r="1"/><circle cx="17.7" cy="16.2" r="1"/></g></svg>',
  cursor:     '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 4 7.07 17 2.51-7.39L21 11.07 4 4z"/><path d="m13.17 13.17 4.66 4.66"/></svg>',
  startOrder: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M12 5V3"/><path d="M10 2h4"/></svg>',
  roadbook:   '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>',
  technicalGuide: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h11l5 5v13H4z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h6"/></svg>',
  profile:    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
  profileOfficial:    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
  profileInteractive: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
  ports:      '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3-4 4 4 4"/><path d="m16 3 4 4-4 4"/><line x1="4" y1="7" x2="20" y2="7"/><path d="m8 17-4 4 4 4"/><path d="m16 17 4 4-4 4"/><line x1="4" y1="21" x2="20" y2="21"/></svg>',
  pave:       '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>',
  sterrato:   _ACT_STERRATO_SVG,
  calendar:   '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  ribinou:    _ACT_STERRATO_SVG,
  map:        '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.645v12.21a1 1 0 0 1-.553.894l-4 2a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.355V7.145a1 1 0 0 1 .553-.894l4-2a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15M9 3.236v15"/></svg>',
  live_text:  '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m14 14-4-4-4 4 4 4"/><path d="M5 7H3v14h14v-2"/></svg>',
  classifications: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg>',
};
// Las dos variantes de mapa comparten el mismo pictograma, como los perfiles.
_ACT_SVGS.mapOfficial = _ACT_SVGS.map;
_ACT_SVGS.mapInteractive = _ACT_SVGS.map;
const _actLabel = (key) => `${_ACT_SVGS[key] || ''}<span class="asset-btn__label">${t(`assets.${key}`) || key}</span>`;

// startlistUrl ya está definida arriba en este archivo (devuelve la URL de
// /inscritos/ según idioma y slug). Aquí construimos su versión de botón.
function _startlistHref(race) {
  const isEn = getLang() === 'en';
  const slug = isEn ? (race.slugEn || race.slug) : race.slug;
  const enB  = isEn ? enBase() : null;
  const base = isEn ? `${enB}/startlist/` : `${CONFIG.basePath}/inscritos/`;
  return slug ? `${base}${encodeURIComponent(slug)}/` : `${CONFIG.basePath}/inscritos.html?race=${race.id}`;
}

/**
 * Construye la fila `.asset-links` (web oficial + inscritos + "ir a la carrera"
 * + rutómetro/perfil/puertos/mapa/live texto). Devuelve '' si no hay botones.
 *
 * @param {object}  o
 * @param {object}  o.race        carrera
 * @param {object}  o.rd          race_day de la etapa (assets, perfil, etc.)
 * @param {string}  o.view        'jornada' | 'resultados' | 'perfil' | 'mapa' | 'startOrder' |
 *                  'inscritos' | 'competicion'. La pestaña de la propia vista va en su
 *                  sitio con aria-current: las demás no se mueven al pasar de una a otra.
 * @param {Array}   o.assets      filas de la tabla `assets` de esta jornada
 * @param {boolean} o.hasStartlist  si la carrera tiene inscritos
 * @param {boolean} o.navOnly     solo navegación (web oficial + "Ir a la
 *                  etapa/carrera"): sin inscritos ni botones de recorrido.
 *                  Lo usa Resultados.
 * @param {string}  o.style       estilos inline extra para el contenedor
 * @param {string}  o.resultsUrl  URL de clasificaciones propias (in-house) de la
 *                  jornada (stageResultsLink): añade el botón "Clasificaciones"
 *                  al principio de la barra. En Resultados, la propia dirección.
 * @param {boolean} o.resultsHighlighted  si el botón de clasificaciones debe
 *                  usar el destacado azul; la general arrastrada de la jornada
 *                  anterior se muestra como acción secundaria.
 */
export function buildActionButtons({ race, rd = {}, view, assets = [], hasStartlist = false, navOnly = false, style = '', standalone = false, resultsUrl = null, resultsHighlighted = true } = {}) {
  const isEn = getLang() === 'en';
  const isOneDay = race?.raceFormat === 'one_day';
  const isJornada = view === 'jornada';
  // Vistas de la carrera entera (competición e inscritos de una vuelta): de los
  // documentos, solo el común de la competición.
  const isRaceView = view === 'competicion' || (view === 'inscritos' && !isOneDay);
  // navOnly (Resultados): nunca botones de recorrido.
  const showRouteButtons = !navOnly && (!isRaceView || assets.some(asset => asset.type === 'technicalGuide'));

  // ── Clasificaciones propias (in-house) — al principio de la barra ──
  // El fondo azul de marca lo aplica `.asset-btn--results` (claro y oscuro).
  // La pestaña se llama «Clasificaciones» (stage.classificationsTab); stage.results
  // sigue siendo «Resultados» en el resto de vistas. En la propia vista de
  // resultados no se muestra.
  let resultsBtn = '';
  if (resultsUrl && view !== 'resultados') {
    const resultsClass = resultsHighlighted ? ' asset-btn--results' : '';
    resultsBtn = `<a class="asset-btn${resultsClass}" href="${esc(resultsUrl)}">${_ACT_SVGS.classifications}<span class="asset-btn__label">${t('stage.classificationsTab')}</span></a>`;
  }

  // ── Web oficial — siempre primero si existe ──
  let websiteBtn = '';
  if (race?.websiteUrl) {
    websiteBtn = `<a class="asset-btn" href="${race.websiteUrl}" target="_blank" rel="noopener">${_ACT_SVGS.website}<span class="asset-btn__label">${t('stage.websiteLabel')}</span></a>`;
  }

  // ── «Ficha de la carrera» / «Ir a la etapa» ──
  // - Jornada e inscritos: «Ficha de la carrera» → la competición (lista de
  //   etapas); en una prueba de un día, su jornada. Hace en escritorio lo que el
  //   botón de competición de la barra superior en móvil, donde no se muestra.
  // - Competición (y jornada de una prueba de un día): es la propia página y no
  //   se muestra.
  // - Vistas de una etapa (perfil, mapa, orden de salida, clasificaciones):
  //   «Ir a la etapa» → la jornada; en una prueba de un día, «Ir a la carrera».
  let raceBtn = '';
  const oneDayUrl = () => jornadaUrl(rd?.id ? rd : { id: race?.id, slug: race?.slug, slugEn: race?.slugEn, dateKey: rd?.dateKey });
  const sheetBtn = href =>
    `<a class="asset-btn asset-btn--race-sheet" href="${href}">${_ACT_SVGS.cursor}<span class="asset-btn__label">${t('stage.raceSheet')}</span></a>`;
  const goBtn = (href, label) =>
    `<a class="asset-btn" href="${href}">${_ACT_SVGS.cursor}<span class="asset-btn__label">${label}</span></a>`;
  if (view === 'competicion' || (isJornada && isOneDay)) {
    raceBtn = '';
  } else if (isJornada || view === 'inscritos') {
    raceBtn = isOneDay ? sheetBtn(oneDayUrl()) : race?.id ? sheetBtn(raceUrl(race)) : '';
  } else if (isOneDay) {
    raceBtn = goBtn(oneDayUrl(), t('videos.goRace'));
  } else if (rd?.id) {
    raceBtn = goBtn(jornadaUrl(rd), t('videos.goStage'));
  } else if (race?.id) {
    raceBtn = sheetBtn(raceUrl(race));
  }

  // ── Inscritos (no en navOnly; nunca en su propia vista) ──
  let startlistBtn = '';
  if (hasStartlist && !navOnly && view !== 'inscritos') {
    const startlistLabel = race.startlistProvisional
      ? t('startlist.provisional')
      : (race.gender === 'female' ? t('startlist.labelFemale') : t('startlist.label'));
    startlistBtn = `<a class="asset-btn" href="${_startlistHref(race)}">${_ACT_SVGS.startlist}<span class="asset-btn__label">${startlistLabel}</span></a>`;
  }

  // ── Libro de ruta y botones de recorrido (assets de la jornada) ──
  // Orden común de las tres plataformas (docs/plans/web-tableta.md, «Tira de
  // botones»): Orden de salida · Rutómetro · Perfil oficial · Perfil
  // interactivo · Mapa · Mapa 3D · Puertos. Rótulos como en las apps: con el
  // perfil oficial y el GPX, «Perfil oficial» y «Perfil interactivo»; con uno
  // solo, «Perfil». Igual con el mapa: «Mapa» y «Mapa 3D», o «Mapa». El botón
  // de la vista actual no se muestra.
  let technicalGuideBtn = '';
  let routeBtns = [];
  if (showRouteButtons) {
    let validAssets = (assets || []).filter(a => a.url || a.filePath);
    // En las vistas de la carrera entera, solo sobrevive el documento común de
    // la competición: el resto pertenece a una etapa concreta.
    if (isRaceView) validAssets = validAssets.filter(a => a.type === 'technicalGuide');
    const assetOf = type => validAssets.find(a => a.type === type) || null;

    // Documentos: el mismo enlace en todos los dispositivos (las jornadas se
    // generan en el build). Los propios llevan data-asset-viewer y en
    // escritorio los abre en el visor el manejador delegado de openAssetModal.
    const docLink = (asset, labelKey) => {
      const url = asset.url || asset.filePath;
      const own = url.startsWith('https://assets.calendariociclismo.app');
      return `<a class="asset-btn" href="${esc(url)}" target="_blank" rel="noopener"${own ? ' data-asset-viewer' : ''}>${_actLabel(labelKey)}</a>`;
    };
    const pageLink = (href, labelKey) => `<a class="asset-btn" href="${href}">${_actLabel(labelKey)}</a>`;

    const guide = assetOf('technicalGuide');
    technicalGuideBtn = guide ? docLink(guide, 'technicalGuide') : '';

    // Orden de salida: deriva de startOrderImportedAt aunque falte la fila asset.
    const hasStartOrder = !isRaceView && (!!assetOf('startOrder') || !!rd.startOrderImportedAt);
    const roadbook = assetOf('roadbook');
    // Perfil oficial: el asset, salvo que la jornada marque el perfil como no visible.
    const profileAsset = rd.profileNotViewable ? null : assetOf('profile');
    const portsAsset = assetOf('ports');
    const mapAsset = assetOf('map');

    // Perfil interactivo (GPX) y mapa 3D, en sus páginas propias.
    const enB = isEn ? enBase() : null;
    const routeSlug = isEn ? (rd.slugEn || rd.slug) : rd.slug;
    const dynProfileUrl = hasRenderableElevationProfile(rd)
      ? (routeSlug ? `${isEn ? `${enB}/profile/` : '/perfil/'}${encodeURIComponent(routeSlug)}/` : (isEn ? `${enB}/profile/?id=${rd.id}` : `/perfil.html?id=${rd.id}`))
      : null;
    const dynMapUrl = rd.routeGpxUrl
      ? (routeSlug ? `${isEn ? `${enB}/route-map/` : '/mapa/'}${encodeURIComponent(routeSlug)}/` : (isEn ? `${enB}/route-map/?id=${rd.id}` : `/mapa.html?id=${rd.id}`))
      : null;
    const bothProfiles = !!(dynProfileUrl && profileAsset);
    const bothMaps = !!(dynMapUrl && mapAsset);
    const portsKey = rd.primaryType === 'sterrato'
      ? (race?.countryCode?.toLowerCase() === 'fr' ? 'ribinou' : 'sterrato')
      : 'ports';

    routeBtns = [
      hasStartOrder && view !== 'startOrder' ? pageLink(startOrderUrl(rd), 'startOrder') : '',
      roadbook ? docLink(roadbook, 'roadbook') : '',
      profileAsset ? docLink(profileAsset, bothProfiles ? 'profileOfficial' : 'profile') : '',
      dynProfileUrl && view !== 'perfil' ? pageLink(dynProfileUrl, bothProfiles ? 'profileInteractive' : 'profile') : '',
      mapAsset ? docLink(mapAsset, 'map') : '',
      dynMapUrl && view !== 'mapa' ? pageLink(dynMapUrl, bothMaps ? 'mapInteractive' : 'map') : '',
      portsAsset ? docLink(portsAsset, portsKey) : '',
    ];
  }

  // ── Añadir al calendario — al final, como en las apps: jornada, orden de
  // salida e inscritos de una prueba de un día (js/stage/ical-modal.js abre
  // el modal desde `[data-ical-open]`). ──
  const calendarView = isJornada || view === 'startOrder' || (view === 'inscritos' && isOneDay);
  const calendarBtn = calendarView && hasCalendarForYear(race?.year) && !!rd?.slug && !rd.isRestDay && !rd.isCancelledDay
    ? `<button type="button" class="asset-btn" data-ical-open>${_ACT_SVGS.calendar}<span class="asset-btn__label">${t('stage.addToCalendar')}</span></button>`
    : '';
  const parts = [raceBtn, resultsBtn, websiteBtn, technicalGuideBtn, startlistBtn, ...routeBtns, calendarBtn].filter(Boolean);
  const all = parts.join('');
  if (!all) return '';
  const styleAttr = style ? ` style="${style}"` : '';
  const nextLabel = isEn ? 'More actions' : 'Más acciones';
  return `<div class="asset-links-wrap${standalone ? ' cc-assets-standalone' : ''}"${styleAttr}><div class="asset-links" data-scroll-rail>${all}</div>${arrowHtml('prev', isEn ? 'Previous actions' : 'Acciones anteriores', 'hidden')}${arrowHtml('next', nextLabel, 'hidden')}</div>`;
}

if (typeof document !== 'undefined') {
  const install = root => {
    if (root.matches?.('.asset-links-wrap')) installScrollRail(root);
    root.querySelectorAll?.('.asset-links-wrap').forEach(node => installScrollRail(node));
  };
  install(document);
  new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => { if (node.nodeType === 1) install(node); });
      record.removedNodes.forEach(node => {
        if (node.isConnected) return;
        node._ccRailCleanup?.();
        node.querySelectorAll?.('.asset-links-wrap').forEach(el => el._ccRailCleanup?.());
      });
    }
  }).observe(document.body, { childList:true, subtree:true });
}

// ── Detecta si el nombre de la carrera ya implica género femenino ─
export const nameImpliesFemale = n => /femenino|femenina|féminas|femeninos|f[eé]minin[e]?|femmes|women|ladies|donne|dames|elite women/i.test(n);

// ♀ explícito solo cuando nada más lo indica: ni el nombre, ni la categoría
// WWT ni el filtro femenino/WWT activo (misma regla que categoryBadge).
export function needsFemaleMark({ gender, name, uciCategory } = {}, activeCat = '') {
  return gender === 'female' && !nameImpliesFemale(name || '') && !/WWT$/.test(uciCategory || '')
    && activeCat !== 'female' && activeCat !== 'wwt';
}

// Con el filtro femenino/WWT activo el nombre prescinde del sufijo femenino,
// salvo en las pruebas cuyo nombre propio lo contiene.
export function cleanFeminineName(name, activeCat) {
  if (activeCat !== 'female' && activeCat !== 'wwt') return name;
  if (/women cycling pro|sanremo women|tour de feminin/i.test(name)) return name;
  const cleaned = name
    .replace(/\s*\b(women'?s?\s+elite|femenino|femenina|féminas|femeninos|féminin|féminine|femmes|women'?s?|ladies|donne|dames|elite women|emakumeen|pour dames)\b\s*/gi, ' ')
    .trim().replace(/\s{2,}/g, ' ').replace(/^[\s\-–]+|[\s\-–]+$/g, '');
  return cleaned || name;
}

// ── Hero de carrera (logo, bandera, nombre, categoría, fecha) ────
// Wrapper sobre buildRaceHeader para la vista de jornada: detalle = etapa ·
// categoría, más la fecha larga y, si procede, el banner de jornada anulada.
// `stage` sustituye al texto de etapa calculado desde la jornada (resultados,
// donde la etapa activa puede ser la clasificación final; competición e
// inscritos, el número de etapas) y `date`, a la fecha de la jornada.
// Es la cabecera de todas las vistas de una carrera de carretera: las mismas
// líneas en el mismo orden, para que nada se mueva al pasar de una a otra. Lo
// propio de una vista va en la columna principal (raceViewHeadHtml). Inscritos
// prescinde de la categoría (`showCategory: false`) para aligerar la cabecera,
// como las apps.
export function buildRaceHero(rd, race, { showCancelledBanner = false, stage: stageText, date, shortDate = '', nameHref, asideHtml = '', showCategory = true, stageHeader = Boolean(rd?.dateKey), facts = '' } = {}) {
  const showFlag = !(race?.hideFlag && !rd.countryCode);
  const stage = stageText !== undefined ? stageText : stageLabel(rd.stageNumber, rd._stageSuffix);
  const uci = showCategory ? (race?.uciCategory || '') : '';
  const catName = uciCategoryName(uci);

  const cancelledHtml = showCancelledBanner && rd.isCancelledDay
    ? `<div class="jornada-cancelled-banner">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
        ${race?.raceFormat === 'one_day' ? t('race.cancelled') : t('race.stageCancelled')}
      </div>`
    : '';

  return buildRaceHeader({
    race,
    countryCode: effectiveCountryCode(rd, race || {}),
    hideFlag: !showFlag,
    stage: stageHeader ? stage : '',
    category: stageHeader ? catName : '',
    compStages: stageHeader ? '' : stage,
    compCategory: stageHeader ? '' : catName,
    date: date ?? (rd.dateKey ? formatDateKeyLong(rd.dateKey) : ''),
    shortDate: stageHeader ? '' : shortDate,
    nameHref,
    extraHtml: cancelledHtml,
    asideHtml,
    facts,
  });
}

/** Número de etapas de una vuelta («5 etapas»), para buildRaceHero; '' en una prueba de un día. */
export function stagesCountText(race, days) {
  const n = (days || []).filter(day => !day.isRestDay && day.dateKey).length;
  return race?.raceFormat === 'one_day' || !n ? '' : t(n === 1 ? 'stage.stagesCount_one' : 'stage.stagesCount_other', { n });
}

/**
 * Fila propia de una vista de carrera (dorsales, orden de salida), bajo la
 * barra de pestañas: `label` destacado, `detail`, `stats` y `action` (HTML) a la
 * derecha. Va aquí y no en la cabecera, que es igual en todas las vistas.
 */
export function raceViewHeadHtml({ label, detail = '', stats = '', action = '' }) {
  const rest = [detail, stats].filter(Boolean).map(text => `${SEP}${sepHtml(text)}`).join('');
  return `<div class="race-view-head"><p class="race-view-head__text"><strong>${esc(label)}</strong>${rest}</p>${action}</div>`;
}

/**
 * Cabecera de carrera unificada (web). En carretera la usa buildRaceHero, igual
 * en todas las vistas; en ciclocross, la ficha y el torneo.
 *
 * El nombre se muestra TAL CUAL está en la BD (caja normal — la BD ya
 * guarda la grafía canónica: "Strade Bianche", "E3 Saxo Classic"…).
 *
 * Opciones:
 *  - race          objeto de carrera (logoUrl, name/nameEn, gender, colorHex…)
 *  - countryCode   código ISO-2 para la bandera (override de race.countryCode)
 *  - hideFlag      true para ocultar la bandera
 *  - nameHref      si se pasa, el nombre enlaza ahí; por defecto enlaza a la
 *                  competición salvo carreras de un día (one_day)
 *  - detail        línea de detalle (partes ya unidas por " · ")
 *  - date          línea de fecha (debajo del subtítulo)
 *  - extraHtml     HTML extra al final (p.ej. banner de carrera anulada)
 *  - asideHtml     bloque a la derecha, centrado en vertical (nota de la lista
 *                  en inscritos, js/startlist/level.js)
 *  - facts         datos del torneo de ciclocross (cxTournamentFactsHtml)
 */
export function buildRaceHeader({
  race,
  countryCode,
  hideFlag = false,
  nameHref = undefined,
  stage = '',
  category = '',
  compStages = '',
  compCategory = '',
  detail = '',
  date = '',
  shortDate = '',
  extraHtml = '',
  asideHtml = '',
  logoHtml: logoOverride = null,
  facts = '',
} = {}) {
  const r = race || {};
  const name = raceName(r) || '';
  const female = needsFemaleMark({ gender: r.gender, name, uciCategory: r.uciCategory })
    ? femaleMark({ style: 'font-size:0.55em;opacity:0.7;font-weight:400;vertical-align:0.15em' })
    : '';
  const flag = countryFlag(countryCode != null ? countryCode : r.countryCode || '');
  const showFlag = !hideFlag;
  // `logoHtml`: un logo propio (ficha CX, con fuente de respaldo) en lugar del de la carrera.
  // Sin logo (o si no carga), el hueco de la marca; nunca en los Nacionales.
  const national = r.uciCategory === 'CN';
  const logoHtml = logoOverride ?? (r.logoUrl
    ? `<img class="race-header__logo" src="${r.logoUrl}" alt="${esc(name)}" loading="lazy" ${national ? `onerror="this.style.display='none'"` : LOGO_ONERROR}>`
    : (national || !r.id ? '' : logoPlaceholderHtml('race-header__logo')));

  // Resolución del enlace del nombre: explícito → o competición (no one_day) → o sin enlace
  const href = nameHref !== undefined
    ? nameHref
    : (r.raceFormat !== 'one_day' && r.id ? raceUrl(r) : '');
  // El nombre de la carrera es el título real de la página: va en <h1>, no en
  // un <div> con estilos. Sin él la navegación por encabezados de estas
  // páginas —las más profundas del sitio— empezaba en nivel 2 (WCAG 1.3.1).
  const nameHtml = name
    ? (href
        ? `<h1 class="race-header__name"><a href="${href}" style="text-decoration:none;display:block;color:inherit">${esc(name)}${female}</a></h1>`
        : `<h1 class="race-header__name">${esc(name)}${female}</h1>`)
    : '';

  const colorVar = r.colorHex ? ` style="--card-color:${r.colorHex}"` : '';
  // Cuando llegan `stage` o `category` separados (buildRaceHero, CX), se marcan
  // por separado para que en móvil el nombre vaya con la categoría junto al
  // logo y la etapa o fecha baje tras un separador, como en las apps; en
  // escritorio siguen en línea separados por el filete. En Competición e
  // Inscritos (`compStages` / `compCategory`), escritorio mantiene «N etapas |
  // categoría» y móvil los ordena como `RaceHeaderCard` de iOS.
  let subtitleHtml = '';
  if (stage || category) {
    const pieces = [];
    if (stage) pieces.push(`<span class="race-header__stage">${esc(stage)}</span>`);
    if (category) pieces.push(`<span class="race-header__category">${esc(category)}</span>`);
    if (detail) pieces.push(`<span class="race-header__detail">${sepHtml(detail)}</span>`);
    subtitleHtml = `<div class="race-header__subtitle">${pieces.join(' <span class="sep race-header__sub-sep" aria-hidden="true">·</span> ')}</div>`;
  } else if (compStages || compCategory) {
    const pieces = [];
    if (compStages) pieces.push(`<span class="race-header__comp-stages">${esc(compStages)}</span>`);
    if (compCategory) pieces.push(`<span class="race-header__comp-cat">${esc(compCategory)}</span>`);
    subtitleHtml = `<div class="race-header__subtitle">${pieces.join(' <span class="sep race-header__comp-sep" aria-hidden="true">·</span> ')}</div>`;
  } else if (detail) {
    subtitleHtml = `<div class="race-header__subtitle">${sepHtml(detail)}</div>`;
  }

  const dateHtml = date
    ? (shortDate
        ? `<div class="race-header__date"><span class="race-header__date-long">${date}</span><span class="race-header__date-short">${esc(shortDate)}</span></div>`
        : `<div class="race-header__date">${date}</div>`)
    : '';

  return `<div class="race-header"${colorVar}>
    <div class="race-header__inner">
      <div class="race-header__main">
        ${logoHtml
          ? `<div class="race-header__brand">
               ${logoHtml}
               ${showFlag ? `<span class="race-header__flag">${flag}</span>` : ''}
             </div>`
          : (showFlag ? `<div class="race-header__flag race-header__flag--solo">${flag}</div>` : '')
        }
        <div class="race-header__text">
          ${nameHtml}
          ${subtitleHtml}
          ${dateHtml}
          ${facts || ''}
        </div>
      </div>
      ${asideHtml || ''}
    </div>
    ${extraHtml || ''}
  </div>`;
}

// ── Visor de documentos (escritorio) ─────────────────────────────
// <dialog> único para rutómetros, perfiles y PDF; race-assets.js lo reutiliza
// para el perfil dinámico. Con showModal() el navegador lleva el foco dentro,
// deja inerte el resto de la página, lo cierra con Escape y devuelve el foco.
export function assetModal() {
  let overlay = document.getElementById('assetModalOverlay');
  if (!overlay) {
    overlay = document.createElement('dialog');
    overlay.id = 'assetModalOverlay';
    overlay.setAttribute('aria-labelledby', 'assetModalTitle');
    overlay.innerHTML = `
      <div class="asset-modal" id="assetModal">
        <div class="asset-modal__bar">
          <span class="asset-modal__title" id="assetModalTitle"></span>
          <div style="display:flex;align-items:center;gap:0.5rem">
            <a class="asset-modal__external" id="assetModalExternal" target="_blank" rel="noopener">↗ ${getLang() === 'en' ? 'New tab' : 'Nueva pestaña'}</a>
            <button class="asset-modal__close" onclick="closeAssetModal()" aria-label="${getLang() === 'en' ? 'Close' : 'Cerrar'}"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14px" height="14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-0.15em"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </div>
        </div>
        <div class="asset-modal__body" id="assetModalBody"></div>
      </div>
    `;
    overlay.addEventListener('click', e => { if (e.target === overlay) closeAssetModal(); });
    // Vacía el visor al cerrar (detiene PDF e iframes), salvo si se ha vuelto
    // a abrir entretanto.
    overlay.addEventListener('close', () => {
      setTimeout(() => {
        const body = document.getElementById('assetModalBody');
        if (body && !overlay.open) body.innerHTML = '';
      }, 250);
    });
    document.body.appendChild(overlay);
  }
  return overlay;
}

function openAssetModal(url, label) {
  const overlay = assetModal();
  const isImage = /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(url);
  const isPdf   = /\.pdf(\?|$)/i.test(url);

  const cleanLabel = label.replace(/^\p{Emoji}\s*/u, '');
  document.getElementById('assetModalTitle').textContent = cleanLabel;
  document.getElementById('assetModalExternal').href = url;

  const body = document.getElementById('assetModalBody');
  const modal = document.querySelector('.asset-modal');
  if (isImage) {
    body.innerHTML = `<img src="${url}" alt="${esc(cleanLabel)}" style="width:100%;height:auto;display:block">`;
    modal.classList.add('asset-modal--image');
    modal.classList.remove('asset-modal--document');
  } else if (isPdf) {
    body.innerHTML = `<embed src="${url}" type="application/pdf" style="width:100%;height:100%;border:none">`;
    modal.classList.add('asset-modal--document');
    modal.classList.remove('asset-modal--image');
  } else {
    body.innerHTML = `<iframe src="${url}" style="width:100%;height:100%;border:none" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>`;
    modal.classList.add('asset-modal--document');
    modal.classList.remove('asset-modal--image');
  }

  if (!overlay.open) overlay.showModal();
}
window.openAssetModal = openAssetModal;

// Documentos propios de buildActionButtons (data-asset-viewer): enlace real en
// todos los dispositivos; en escritorio (≥ 768 px) se abren en el visor. Con
// tecla modificadora o botón central se respeta la acción del navegador.
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => {
    const link = e.target.closest?.('a[data-asset-viewer]');
    if (!link || window.innerWidth < 768 || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openAssetModal(link.href, link.textContent.trim());
  });
}

function closeAssetModal() {
  const overlay = document.getElementById('assetModalOverlay');
  if (overlay?.open) overlay.close();
}
window.closeAssetModal = closeAssetModal;

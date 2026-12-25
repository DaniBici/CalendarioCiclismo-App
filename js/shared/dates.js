// @ts-check
import { getLang } from '../i18n.js';

// ── Helpers de fecha ─────────────────────────────────────────────
/** @param {Date} date */
export function toDateKey(date) {
  return date.toLocaleDateString('sv-SE');
}

// «Miércoles, 8 de abril» / «Wednesday 8 April»: igual que toLocaleDateString
// con { weekday: 'long', day: 'numeric', month: 'long' }, con tablas fijas (la
// lista del torneo CX se genera en el build y el render de Google degrada ICU).
/** @param {string} dateKey */
export function formatDateLabel(dateKey) {
  const lang = seoLang();
  const label = lang === 'en' ? seoWeekdayDayMonth(dateKey, 'en') : seoWeekdayDayMonth(dateKey, 'es').replace(' ', ', ');
  return label.charAt(0).toUpperCase() + label.slice(1);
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

export function seoLang() { return getLang() === 'en' ? 'en' : 'es'; }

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
/** @param {string} dateKey */
function _seoParts(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return { y, mIdx: m - 1, d, dow };
}

// "lunes, 1 de junio de 2026" / "Monday, 1 June 2026"  (weekday + día + mes + año)
/** @param {string} dateKey */
export function seoLongDateWeekday(dateKey, lang = seoLang()) {
  const { y, mIdx, d, dow } = _seoParts(dateKey);
  const wd = _SEO_WEEKDAYS[lang][dow];
  const mo = _SEO_MONTHS[lang][mIdx];
  return lang === 'en' ? `${wd}, ${d} ${mo} ${y}` : `${wd}, ${d} de ${mo} de ${y}`;
}

// "1 de junio de 2026" / "1 June 2026"  (día + mes + año, sin weekday)
/** @param {string} dateKey */
export function seoLongDate(dateKey, lang = seoLang()) {
  const { y, mIdx, d } = _seoParts(dateKey);
  const mo = _SEO_MONTHS[lang][mIdx];
  return lang === 'en' ? `${d} ${mo} ${y}` : `${d} de ${mo} de ${y}`;
}

// "1 de junio" / "1 June"  (día + mes, sin año)
/** @param {string} dateKey */
export function seoDayMonth(dateKey, lang = seoLang()) {
  const { mIdx, d } = _seoParts(dateKey);
  const mo = _SEO_MONTHS[lang][mIdx];
  return lang === 'en' ? `${d} ${mo}` : `${d} de ${mo}`;
}

// "miércoles 24 de junio" / "Wednesday 24 June"  (weekday + día + mes, sin coma
// ni año): igual que toLocaleDateString('es-ES' | 'en-GB', { weekday: 'long',
// day: 'numeric', month: 'long' }) sin la coma del español.
/** @param {string} dateKey */
export function seoWeekdayDayMonth(dateKey, lang = seoLang()) {
  const { dow } = _seoParts(dateKey);
  return `${_SEO_WEEKDAYS[lang][dow]} ${seoDayMonth(dateKey, lang)}`;
}

// Mes abreviado: igual que toLocaleDateString('es-ES' | 'en-GB', { month: 'short' }).
const _SEO_SHORT_MONTHS = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'],
};
/** @param {number} monthIndex */
export function seoShortMonth(monthIndex, lang = seoLang()) {
  return _SEO_SHORT_MONTHS[lang][monthIndex];
}

// "mié, 7 ene" / "Wed 7 Jan": igual que toLocaleDateString('es-ES' | 'en-GB',
// { weekday: 'short', day: 'numeric', month: 'short' }).
const _SEO_SHORT_WEEKDAYS = {
  es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};
/** @param {string} dateKey */
export function seoShortDate(dateKey, lang = seoLang()) {
  const { mIdx, d, dow } = _seoParts(dateKey);
  const wd = _SEO_SHORT_WEEKDAYS[lang][dow], mo = _SEO_SHORT_MONTHS[lang][mIdx];
  return lang === 'en' ? `${wd} ${d} ${mo}` : `${wd}, ${d} ${mo}`;
}

// ── Formato de fecha largo ───────────────────────────────────────
// Cabecera de carrera: tablas fijas (seoLongDateWeekday), no ICU, para que la
// jornada generada en el build y el render de Google salgan en su idioma.
/** @param {string|null|undefined} dateKey */
export function formatDateKeyLong(dateKey) {
  if (!dateKey) return '';
  const str = seoLongDateWeekday(dateKey);
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ── Rango de fechas de una carrera: «13 - 18 octubre 2026» ───────
// Misma tabla fija de meses que las fechas SEO (sin ICU). Un solo día: «20
// octubre 2026»; meses distintos: «29 septiembre - 4 octubre 2026».
export function raceDateRangeText(startKey, endKey, lang = seoLang()) {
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
export function raceDateRangeShortText(startKey, endKey, lang = seoLang()) {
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
/**
 * @param {Race|null|undefined} race
 * @param {RaceDay[]} [days]
 */
export function raceDateKeys(race, days = []) {
  const keys = (days || []).filter(d => d && !d.isRestDay && d.dateKey).map(d => d.dateKey).sort();
  const start = race?.startDate || keys[0] || '';
  const end = race?.endDate || keys[keys.length - 1] || start;
  return { start, end };
}

// ─────────────────────────────────────────────────────────────────
//  VUELTA ATRÁS EN SECCIONES INTERIORES DE CARRETERA
//  Evita que el botón atrás (#backBtn) de una página interior de carretera
//  vuelva a Próximas o Hoy de ciclocross (/, /proximas/, /hoy/, /ciclocross/...).
// ─────────────────────────────────────────────────────────────────
import { writeCalendarParams } from '../calendario-query.js';

const CX_AGENDA_PATHS = [
  /^\/(?:en\/?)?$/,
  /^\/(?:proximas|en\/upcoming)\/?$/,
  /^\/(?:hoy|en\/today)\/?$/,
  /^\/(?:hoy\/ciclocross|en\/today\/cyclocross)(?:\/|$)/,
  /^\/(?:ciclocross|en\/cyclocross)(?:\/|$)/,
];
const HOY_CX_PATHS = [
  /^\/(?:hoy|en\/today)\/?$/,
  /^\/(?:hoy\/ciclocross|en\/today\/cyclocross)(?:\/|$)/,
];
const CALENDAR_PATHS = /^\/(?:en\/)?(?:calendario|calendar)\/?$/;
const ROAD_TODAY_PATHS = /^\/(?:en\/)?(?:hoy\/carretera|today\/road)\/?$/;

export const roadUpcomingUrl = lang => (lang === 'en' ? '/en/road/' : '/carretera/');
export const roadTodayUrl = (lang, dateKey = '') => {
  const base = lang === 'en' ? '/en/today/road/' : '/hoy/carretera/';
  return dateKey ? `${base}?date=${encodeURIComponent(dateKey)}` : base;
};
export const roadCalendarUrl = lang => (lang === 'en' ? '/en/calendar/' : '/calendario/');
export const roadResultsUrl = lang => (lang === 'en' ? '/en/results/' : '/resultados/');

/** True si la ruta es o puede abrir Próximas/Hoy de ciclocross. */
export function isCxAgendaPath(pathname) {
  const path = String(pathname || '');
  return CX_AGENDA_PATHS.some(re => re.test(path));
}

function isHoyCxPath(pathname) {
  const path = String(pathname || '');
  return HOY_CX_PATHS.some(re => re.test(path));
}

/**
 * Resuelve el destino del botón «volver» de una página interior de carretera.
 * Nunca devuelve una ruta de Próximas o Hoy de ciclocross ni usa history.back()
 * cuando el referente es ciclocross o las rutas ambiguas `/`, `/proximas/`, `/hoy/`.
 */
export function resolveRoadBack({
  lang = 'es',
  referrer = '',
  origin = '',
  currentPathname = '',
  fallback = '',
  fallbackLabel = null,
  avoid = null,
  urlParams = null,
  navState = null,
  dateKey = '',
  preferCalendar = false,
} = {}) {
  const calendarBase = roadCalendarUrl(lang);

  let refUrl = null;
  if (referrer) {
    try {
      const parsed = new URL(referrer, origin || 'https://calendariociclismo.app');
      if (!origin || parsed.origin === origin) refUrl = parsed;
    } catch { /* referente inválido */ }
  }
  const refPath = refUrl?.pathname || '';
  const refIsCalendar = CALENDAR_PATHS.test(refPath);
  const refIsRoadToday = ROAD_TODAY_PATHS.test(refPath);

  // 1. Estado explícito de Calendario o Hoy carretera por URL o cc_nav
  //    cuando coincide con la procedencia real (evita cc_nav obsoleto).
  const urlFrom = urlParams?.get?.('from') || '';
  const stateFrom = navState?.from || '';
  const fromVal = urlFrom || (
    (stateFrom === 'mes' || stateFrom === 'temporada') && (!refPath || refIsCalendar)
      ? stateFrom
      : (stateFrom === 'dia' && (!refPath || refIsRoadToday) ? 'dia' : '')
  );

  if (fromVal === 'temporada') {
    const qs = new URLSearchParams();
    writeCalendarParams(qs, lang, { view: 'temporada' });
    const year = urlParams?.get?.('year') || navState?.year || '';
    const cat = urlParams?.get?.('cat') || navState?.cat || '';
    if (year) qs.set('year', year);
    if (cat) qs.set('cat', cat);
    return { href: `${calendarBase}?${qs}`, label: null, useHistoryBack: false };
  }
  if (fromVal === 'mes') {
    const monthParam = urlParams?.get?.('month');
    let month = null;
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      month = monthParam;
    } else {
      const mRaw = urlParams?.get?.('month') ?? navState?.month;
      const yRaw = urlParams?.get?.('year') ?? navState?.year;
      if (yRaw != null && mRaw != null) {
        month = `${Number(yRaw)}-${String(Number(mRaw) + 1).padStart(2, '0')}`;
      }
    }
    const qs = writeCalendarParams(new URLSearchParams(), lang, { view: 'mes', month });
    return { href: `${calendarBase}?${qs}`, label: null, useHistoryBack: false };
  }
  if (fromVal === 'dia') {
    const date = urlParams?.get?.('date') || navState?.date || dateKey || '';
    return { href: roadTodayUrl(lang, date), label: null, useHistoryBack: false };
  }

  // 2. Referente válido del mismo origen que no sea la propia página,
  //    no esté en `avoid` y no sea una ruta de Próximas/Hoy de ciclocross.
  if (refUrl && refPath !== currentPathname && !avoid?.test(refPath) && !isCxAgendaPath(refPath)) {
    return { href: referrer, label: null, useHistoryBack: true };
  }

  // 3. Fallback explícito de la sección (competición, jornada, resultados, equipos, calendario).
  if (fallback) {
    return { href: fallback, label: fallbackLabel, useHistoryBack: false };
  }

  // 4. Sin fallback propio: si se vino desde Hoy CX → Hoy carretera; si no,
  //    Calendario (si aplica) o Próximas carretera.
  if (refPath && isHoyCxPath(refPath)) {
    return { href: roadTodayUrl(lang, dateKey), label: fallbackLabel, useHistoryBack: false };
  }
  if (preferCalendar) {
    return { href: calendarBase, label: fallbackLabel, useHistoryBack: false };
  }
  if (dateKey && !refPath) {
    return { href: roadTodayUrl(lang, dateKey), label: fallbackLabel, useHistoryBack: false };
  }
  return { href: roadUpcomingUrl(lang), label: fallbackLabel, useHistoryBack: false };
}

/** Aplica resolveRoadBack sobre el botón `#backBtn` de forma idempotente. */
export function bindRoadBack(button, options = {}) {
  if (!button) return;
  let navState = options.navState;
  if (navState === undefined) {
    try { navState = JSON.parse(sessionStorage.getItem('cc_nav') || '{}'); } catch { navState = {}; }
  }
  const resolved = resolveRoadBack({
    lang: options.lang || (document.documentElement.lang === 'en' ? 'en' : 'es'),
    referrer: document.referrer || '',
    origin: location.origin,
    currentPathname: location.pathname,
    urlParams: options.urlParams || new URLSearchParams(location.search),
    navState,
    ...options,
  });
  if (button._ccBackClick) {
    button.removeEventListener('click', button._ccBackClick);
    button._ccBackClick = null;
  }
  button.href = resolved.href;
  if (resolved.label) button.setAttribute('aria-label', resolved.label);
  if (resolved.useHistoryBack) {
    const onClick = event => {
      if (history.length < 2 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.back();
    };
    button._ccBackClick = onClick;
    button.addEventListener('click', onClick);
  }
}

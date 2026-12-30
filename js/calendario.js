// ─────────────────────────────────────────────────────────────────
//  CALENDARIO — calendario/ (+ EN /en/calendar/)
//  Fusión de las antiguas vistas Mes y Temporada en una sola página con
//  toggle, espejo del CalendarScreen de las apps 3.1 (Android
//  ui/calendar/CalendarScreen.kt): subvista persistida (localStorage
//  cc-cal-subview ≙ DataStore calendarSubview) y deep-link por idioma
//  (?vista=mes|temporada en ES, ?view=month|season en EN; js/calendario-query.js).
//
//  Cada subvista se importa de forma diferida al activarse:
//   · temporada → js/temporada.js (se auto-inicializa al importarse, igual
//     que cuando era página propia; sus IDs #temporadaFilters/#temporadaContent
//     viven en esta página).
//   · mes → js/calendario-mes.js (agenda mensual, port del MonthScreen de
//     las apps; la rejilla antigua de mes.html se retiró el 2026-06-12).
//
//  Overlay de carga (js/page-loading.js): el marcador .loading estático es
//  hijo directo de #calMain, de modo que el observer cubre las dos subvistas;
//  aquí se inyecta el .loading de la subvista activa ANTES de retirar el
//  estático para que no haya hueco sin marcador.
// ─────────────────────────────────────────────────────────────────

import { getLang } from './i18n.js';
import { readCalendarView, readCalendarMonth, writeCalendarParams } from './calendario-query.js';
import { retireStaticText } from './static-text.js';

const SUBVIEW_KEY = 'cc-cal-subview';
const VALID = new Set(['mes', 'temporada']);

const LOADING_HTML = `<div class="loading"><div class="loading__icons"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg></div><p class="loading__text"></p><div class="loading__dots"><span></span><span></span><span></span></div></div>`;

let _seasonLoaded = false;
let _mesLoaded = false;
let _mesNavMounted = false;
let _current = null;

// Navegación explícita ‹ › por los 12 meses en Mes (esencial en móvil).
function mountMesMonthArrows() {
  if (_mesNavMounted) return;
  const chips = document.getElementById('mesChips');
  if (!chips || !chips.parentElement) return;
  _mesNavMounted = true;
  const isEn = getLang() === 'en';
  const wrap = document.createElement('div');
  wrap.className = 'cal-month-nav';
  const mkBtn = (dir, label, path) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cal-month-step';
    btn.dataset.monthStep = String(dir);
    btn.setAttribute('aria-label', label);
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    btn.addEventListener('click', () => {
      const list = [...chips.querySelectorAll('.cal-month-chip')];
      const idx = list.findIndex(el => el.classList.contains('cal-month-chip--active'));
      const target = list[idx + dir];
      if (target) target.click();
    });
    return btn;
  };
  const prev = mkBtn(-1, isEn ? 'Previous month' : 'Mes anterior', 'm15 18-6-6 6-6');
  const next = mkBtn(1, isEn ? 'Next month' : 'Mes siguiente', 'm9 18 6-6-6-6');
  const sync = () => {
    const list = [...chips.querySelectorAll('.cal-month-chip')];
    const idx = list.findIndex(el => el.classList.contains('cal-month-chip--active'));
    prev.disabled = idx <= 0;
    next.disabled = idx < 0 || idx >= list.length - 1;
  };
  chips.before(wrap);
  wrap.append(prev, chips, next);
  new MutationObserver(sync).observe(chips, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  sync();
}

function resolveInitialSubview() {
  const p = new URLSearchParams(location.search);
  const fromUrl = readCalendarView(p);
  if (fromUrl) return fromUrl;
  // Mes sin vista (incluidas las URLs legacy de mes.html con ?month=YYYY-MM)
  if (readCalendarMonth(p)) return 'mes';
  const stored = localStorage.getItem(SUBVIEW_KEY);
  if (VALID.has(stored)) return stored;
  // Por defecto Temporada (decisión Dani 2026-10-21, como las apps desde la
  // 5.1.2): la primera visita abre la panorámica del año; Mes queda a un toggle.
  return 'temporada';
}

function setHidden(view, hidden) {
  const ids = view === 'mes'
    ? ['mesBar', 'mesContent']
    : ['temporadaFilters', 'temporadaContent'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.hidden = hidden;
  });
  if (view === 'temporada') {
    const intro = document.getElementById('temporadaIntro');
    if (intro) intro.hidden = hidden;
  }
}

function resetCanonical() {
  // La subvista mes reescribe el canonical por mes; al volver a temporada
  // se restaura el canónico de la página.
  const origin = (typeof CONFIG !== 'undefined' && CONFIG.webOrigin) || window.location.origin;
  const canonEl = document.querySelector('link[rel="canonical"]');
  if (canonEl) canonEl.href = origin + location.pathname;
}

async function activate(view, { first = false } = {}) {
  if (_current === view) return;
  _current = view;
  try { localStorage.setItem(SUBVIEW_KEY, view); } catch (_) {}
  setHidden(view === 'mes' ? 'temporada' : 'mes', true);
  setHidden(view, false);

  if (!first) {
    const qs = new URLSearchParams(location.search);
    writeCalendarParams(qs, getLang(), { view });
    history.replaceState(null, '', `${location.pathname}?${qs}`);
  }

  if (view === 'temporada') {
    if (!_seasonLoaded) {
      _seasonLoaded = true;
      const content = document.getElementById('temporadaContent');
      content.innerHTML = LOADING_HTML;
      removeStaticLoading();
      await import('./temporada.js'); // se auto-inicializa y renderiza
    } else {
      resetCanonical();
      dispatchEvent(new Event('cc-calendario-temporada'));
    }
  } else {
    if (!_mesLoaded) {
      _mesLoaded = true;
      const content = document.getElementById('mesContent');
      content.innerHTML = LOADING_HTML;
      removeStaticLoading();
      const mod = await import('./calendario-mes.js');
      await mod.initMesView();
      mountMesMonthArrows();
    } else {
      const mod = await import('./calendario-mes.js');
      await mod.initMesView(); // re-render (estado conservado en el módulo)
      mountMesMonthArrows();
    }
  }
}

function removeStaticLoading() {
  // El .static-prerender también es marcador del overlay de carga
  // (page-loading.js MARKER_SEL) y aquí es hijo permanente de #calMain:
  // hay que retirarlo o el overlay nunca cierra por observer. El .loading
  // de la subvista ya está inyectado, así que no queda hueco sin marcador.
  // Su <h1> queda en su lugar como título de la página (js/static-text.js).
  document.getElementById('calStaticLoading')?.remove();
  const block = document.querySelector('#calMain .static-prerender');
  retireStaticText(block, title => block.before(title));
}

// Toggle (botón en cada barra de filtros, como el action del TopAppBar en apps)
document.querySelectorAll('[data-cal-switch]').forEach(btn => {
  btn.addEventListener('click', () => activate(btn.dataset.calSwitch));
});

activate(resolveInitialSubview(), { first: true });

// ─────────────────────────────────────────────────────────────────
//  TEMPORADA — temporada.html
// ─────────────────────────────────────────────────────────────────

import { supabase } from './shared/supabase.js';
import { setMeta, setMetaProperty } from './shared/page-meta.js';
import { initPhTooltip } from './ph-tooltip.js';
import { bindMenuButtons } from './components/menu-button.js';
import { bindFilterMenu } from './components/filter-menu.js';
import { patchHtml as patchFilterMenu } from './dom-patch.js';
import { ROAD_FILTER_GROUPS, ROAD_FILTERS_KEY, sharedRoadFilters, setSharedRoadFilters, roadFiltersActive, filterLabels } from './race-filters.js';
import { S, _getFilteredData, tCountryName, temporadaCountries, temporadaListHtml } from './temporada-html.js';
import { t, initI18n, getLang } from './i18n.js';
import { readCalendarMonth } from './calendario-query.js';
import { seasonCalendarYear } from './services/today-season.js';
import { fetchSeasonBundle } from './services/page-snapshots.js';
import { staleWhileRevalidate } from './services/local-cache.js';
// Diccionario EN: se pide al cargar el módulo y se espera antes del primer
// pintado (filtros, países y meses), como en la subvista Mes.
const i18nReady = initI18n();
import { openRaceDataModal } from './race-data-modal.js';
import { isOnChampionshipsPage } from './campeonatos-config.js';

// Desplazamiento suave salvo con «Reducir movimiento».
const smoothOrInstant = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');




// ── Estado ───────────────────────────────────────────────────────
const _navOnLoad = JSON.parse(sessionStorage.getItem('cc_nav') || '{}');
S.expandedChallenges = new Set(_navOnLoad.from === 'temporada' ? _navOnLoad.expanded : []);
// Año por defecto: el siguiente tras el cierre de la temporada de carretera
// (services/today-season.js).
const _now = new Date();
S.activeYear = seasonCalendarYear(`${_now.getFullYear()}-${String(_now.getMonth() + 1).padStart(2, '0')}-${String(_now.getDate()).padStart(2, '0')}`);
window._icalYear = S.activeYear;
S.filters = sharedRoadFilters();

let _pendingMonth  = null;
let _filterMenu    = null;       // menú «Filtros» (bindFilterMenu)       // ?mes= / ?month=: mes al que se desplaza la primera pintura

// ── Carga inicial ────────────────────────────────────────────────
async function init() {
  await i18nReady;
  // Leer año y filtro de categoría de la URL si vienen como parámetros
  const params = new URLSearchParams(location.search);
  if (params.get('year')) S.activeYear = parseInt(params.get('year'));
  // Mes de la URL (compartido con la subvista Mes): fija el año si no viene
  // ?year y desplaza la primera pintura a ese mes.
  const mesParam = readCalendarMonth(params);
  if (mesParam) {
    _pendingMonth = mesParam;
    if (!params.get('year')) S.activeYear = Number(mesParam.slice(0, 4));
  }

  // Actualizar el label del nav con el año activo
  document.querySelectorAll('#navTemporadaLabel').forEach(el => {
    el.textContent = S.activeYear;
  });

  // Poblar selector de años (rango fijo para evitar consulta extra)
  const currentYear = new Date().getFullYear();
  const years = [currentYear + 1, currentYear, currentYear - 1].filter(y => y >= 2026).sort((a, b) => b - a);
  if (!years.includes(S.activeYear)) years.unshift(S.activeYear);
  years.sort((a, b) => b - a);
  const yearSel = document.getElementById('filterYear');
  years.forEach(y => {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    if (y === S.activeYear) opt.selected = true;
    yearSel.appendChild(opt);
  });

  yearSel.addEventListener('change', async () => {
    S.activeYear = parseInt(yearSel.value);
  window._icalYear = S.activeYear;
    document.querySelectorAll('#navTemporadaLabel').forEach(el => el.textContent = S.activeYear);
    await reloadYear();
  });

  // Fila de meses: deja solo el mes elegido, como en la app («Todos», el año
  // entero), y vuelve al principio de la lista.
  // Conserva el mes que ya marcó la isla del publicador antes de cargar este código.
  const monthWrap = document.getElementById('filterMonth');
  _activeMonth = monthWrap.querySelector('.cal-month-chip--active')?.dataset.month || '';
  const syncMonthAria = () => {
    monthWrap.querySelectorAll('.cal-month-chip').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.classList.contains('cal-month-chip--active')));
    });
  };
  syncMonthAria();
  monthWrap.addEventListener('click', event => {
    const chip = event.target.closest('.cal-month-chip');
    if (!chip) return;
    _activeMonth = chip.dataset.month;
    monthWrap.querySelectorAll('.cal-month-chip').forEach(other => other.classList.toggle('cal-month-chip--active', other === chip));
    syncMonthAria();
    applyMonthFilter();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });

  // Filtros de carretera, compartidos con la subvista Mes (js/race-filters.js).
  bindMenuButtons();
  _filterMenu = bindFilterMenu(document.getElementById('filterCats'), {
    idPrefix: 'temporadaFilter', activeClass: 'tcat-btn--active',
    groups: ROAD_FILTER_GROUPS, clearLabel: filterLabels().clearLabel, storageKey: ROAD_FILTERS_KEY,
    getFilters: sharedRoadFilters,
    setFilters: setSharedRoadFilters,
    patch: patchFilterMenu,
    onChange: () => render(),
  });
  _filterMenu.render();
  // Al volver desde Mes (js/calendario.js), con lo que se haya marcado allí.
  addEventListener('cc-calendario-temporada', () => { _filterMenu.render(); render({ refresh: true }); });

  const filterCountrySel = document.getElementById('filterCountry');
  if (filterCountrySel) {
    filterCountrySel.addEventListener('change', () => {
      S.activeCountry = filterCountrySel.value;
      render();
    });
  }

  // Delegación de clics para filas de clásicas con datos pero sin jornada clicable
  document.getElementById('temporadaContent').addEventListener('click', e => {
    const el = e.target.closest('.t-race--modal');
    if (!el) return;
    const rdId   = el.dataset.rdid;
    const raceId = el.dataset.raceid;
    if (!rdId || !raceId) return;
    const raceObj = S.allRaces.find(r => r.id === raceId);
    if (raceObj) openRaceDataModal(rdId, raceObj);
  });

  // Desplegar o plegar un challenge
  document.getElementById('temporadaContent').addEventListener('click', e => {
    const el = e.target.closest('.t-race--challenge');
    if (el) toggleChallenge(el);
  });

  // Guardar estado de navegación (incluido scroll) al salir a una carrera
  document.getElementById('temporadaContent').addEventListener('click', e => {
    if (e.target.closest('.t-race:not(.t-race--challenge)')) {
      sessionStorage.setItem('cc_nav', JSON.stringify({
        from: 'temporada', year: S.activeYear,
        scrollY: Math.round(window.scrollY),
        expanded: [...S.expandedChallenges],
      }));
    }
  });

  await loadYear();
}



function updateTemporadaCountrySelector(races) {
  const sel = document.getElementById('filterCountry');
  if (!sel) return;
  const codes = temporadaCountries(races);
  const prev = sel.value;
  sel.innerHTML = `<option value="">${t('season.countryPlaceholder')}</option>`;
  codes.forEach(code => {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = tCountryName(code);
    sel.appendChild(opt);
  });
  if (prev && codes.includes(prev)) sel.value = prev;
  else if (prev) S.activeCountry = '';
}

// ── Recarga datos al cambiar de año ──────────────────────────────
async function reloadYear() {
  window.__spaDrivenAnalytics = true; // Cancelar fallback de analytics.js — disparamos manualmente
  const content = document.getElementById('temporadaContent');
  content.innerHTML = `<div class="loading"><div class="loading__icons"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg></div><p class="loading__text">${t('loading.season')}</p><div class="loading__dots"><span></span><span></span><span></span></div></div>`;

  await loadYear();
}

// ── Carga del año: carreras, todas sus jornadas y challenges ──
// La respuesta de PostgREST tiene un tope de filas: carreras y jornadas se
// paginan con orden estable. Se pinta desde la copia local y se revalida
// contra la red.
// Vuelca un lote en el estado.
function applySeasonBundle({ races, days, groups }) {
  const daysByRace = {};
  days.forEach(day => {
    if (day.raceId) (daysByRace[day.raceId] ||= []).push(day);
  });
  races.forEach(r => { r._days = daysByRace[r.id] || []; });

  // Incluir races con jornadas publicadas, con startDate/endDate definidos, o placeholders
  S.allRaces = races.filter(r => r._days.length > 0 || r.startDate || r.isPlaceholder === true);

  // Challenge_groups con las races que ya tenemos en memoria
  S.allChallengeGroups = groups.map(d => {
    const raceIds = Array.isArray(d.raceIds) ? d.raceIds : [];
    return { ...d, _races: S.allRaces.filter(r => raceIds.includes(r.id)) };
  }).filter(cg => cg._races.length > 0);
}

async function loadYear() {
  const year = S.activeYear;
  let painted = false;
  let appliedRaw = null;
  // Un mismo bundle no se repinta dos veces tras la revalidación.
  const apply = bundle => {
    if (year !== S.activeYear) return;
    const raw = JSON.stringify(bundle);
    if (raw === appliedRaw) return;
    applySeasonBundle(bundle);
    appliedRaw = raw;
    render({ refresh: painted });
    painted = true;
  };
  await staleWhileRevalidate(`temporada:${year}`, () => fetchSeasonBundle(supabase, year), bundle => {
    apply(bundle);
  });
}

// ── Render ───────────────────────────────────────────────────────
// `refresh`: repintado por revalidación en segundo plano; conserva el scroll
// y no repite el desplazamiento inicial ni la analítica.
// Mes elegido en la fila de meses ('' = todos) y su aplicación sobre la lista.
let _activeMonth = '';
function syncTemporadaIntro() {
  const intro = document.getElementById('temporadaIntro');
  if (!intro) return;
  const isEn = getLang() === 'en';
  const titleEl = document.getElementById('temporadaTitle') || intro.querySelector('.temporada-intro__title');
  if (titleEl) {
    titleEl.textContent = isEn ? `Cycling calendar ${S.activeYear}` : `Calendario de ciclismo ${S.activeYear}`;
  }
  const hitos = document.getElementById('temporadaHitos') || intro.querySelector('.temporada-hitos');
  if (hitos) {
    const sameYear = Number(S.activeYear) === Number(intro.dataset.anioIntro);
    const isGlobal = sameYear && !S.activeCountry && !_activeMonth && !roadFiltersActive(S.filters);
    hitos.hidden = !isGlobal;
  }
}

function applyMonthFilter() {
  syncTemporadaIntro();
  const content = document.getElementById('temporadaContent');
  const target = _activeMonth ? `mes-${S.activeYear}-${_activeMonth}` : null;
  let visible = 0;
  content.querySelectorAll('.temporada-month').forEach(el => {
    el.hidden = !!target && el.id !== target;
    if (!el.hidden) visible++;
  });
  content.querySelector('[data-month-empty]')?.remove();
  if (target && !visible) {
    content.insertAdjacentHTML('beforeend', `<div class="empty-state" data-month-empty><p class="empty-state__text">${t('season.monthEmpty')}</p></div>`);
  }
}

function render({ refresh = false } = {}) {
  S.filters = sharedRoadFilters();
  const content = document.getElementById('temporadaContent');
  const keepScrollY = refresh ? window.scrollY : null;

  // Poblar selector de país con las carreras del año (antes del filtro de país)
  updateTemporadaCountrySelector(S.allRaces.filter(r => (r.year || 0) === S.activeYear && !isOnChampionshipsPage(r)));
  syncTemporadaIntro();

  const { standaloneRaces, challengeGroups } = _getFilteredData();

  if (!standaloneRaces.length && !challengeGroups.length) {
    content.innerHTML = '<div class="empty-state"><p class="empty-state__text">No hay carreras para los filtros seleccionados.</p></div>';
    return;
  }

  const html = temporadaListHtml();
  content.innerHTML = html;

  // Altura de los filtros para el sticky de mes; la cabecera la aporta --site-header-h,
  // que vale 0 cuando la cabecera se desplaza con la página (móvil).
  function updateMonthStickyTop() {
    const filters = document.getElementById('temporadaFilters');
    const fH = filters ? filters.offsetHeight : 0;
    document.documentElement.style.setProperty('--temporada-filters-h', `${fH}px`);
  }
  updateMonthStickyTop();
  applyMonthFilter();
  // Recalcular si cambia tamaño (wrap de filtros en móvil)
  if (window._temporadaResizeObs) window._temporadaResizeObs.disconnect();
  const filtersEl = document.getElementById('temporadaFilters');
  if (filtersEl && window.ResizeObserver) {
    window._temporadaResizeObs = new ResizeObserver(updateMonthStickyTop);
    window._temporadaResizeObs.observe(filtersEl);
  }

  if (refresh) {
    window.scrollTo({ top: keepScrollY, behavior: 'instant' });
    return;
  }

  // ── Restaurar scroll o scroll inteligente ────────────────────────
  const navState = JSON.parse(sessionStorage.getItem('cc_nav') || '{}');
  const savedScrollY = navState.from === 'temporada' && typeof navState.scrollY === 'number'
    ? navState.scrollY : null;

  // Limpiar scrollY del estado para que solo se restaure una vez
  if (savedScrollY !== null) {
    const cleaned = { ...navState };
    delete cleaned.scrollY;
    sessionStorage.setItem('cc_nav', JSON.stringify(cleaned));
  }

  // El mes de la URL solo se aplica una vez: los re-render por filtro
  // conservan el comportamiento habitual.
  const pendingMonth = _pendingMonth;
  _pendingMonth = null;

  if (savedScrollY !== null) {
    window.scrollTo({ top: savedScrollY, behavior: 'instant' });
  } else if (pendingMonth && document.getElementById(`mes-${pendingMonth}`)) {
    const el = document.getElementById(`mes-${pendingMonth}`);
    const stickyH = document.querySelector('.temporada-filters')?.offsetHeight || 0;
    const headerH = document.querySelector('.site-header')?.offsetHeight || 0;
    const top = el.getBoundingClientRect().top + window.scrollY - headerH - stickyH - 8;
    window.scrollTo({ top, behavior: 'instant' });
  } else if (S.activeYear === new Date().getFullYear()) {
    // Al día de hoy, en el año en curso.
    const todayFull = new Date().toISOString().slice(0, 10);
    const header     = document.querySelector('.site-header');
    const filters    = document.getElementById('temporadaFilters');
    const monthTitle = document.querySelector('.temporada-month__title');
    const isMobile   = window.innerWidth < 600;
    const offset  = (header     ? header.offsetHeight     : 0)
                  + (filters    ? filters.offsetHeight    : 0)
                  + (monthTitle ? monthTitle.offsetHeight : 0)
                  + (isMobile ? 4 : 8);
    const target = [...content.querySelectorAll('[data-sortkey]')].find(el => (el.dataset.endkey || el.dataset.sortkey) >= todayFull)
      || document.getElementById(`mes-${todayFull.slice(0, 7)}`);
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: smoothOrInstant() });
  }

  updateSeoTemporada(S.activeYear);
  if (window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation(), page_title: document.title });
}


// Despliega o pliega un grupo sin repintar la lista.
function toggleChallenge(button) {
  const id = button.dataset.cgid;
  const open = !S.expandedChallenges.has(id);
  if (open) S.expandedChallenges.add(id); else S.expandedChallenges.delete(id);
  button.setAttribute('aria-expanded', String(open));
  const panel = document.getElementById(button.getAttribute('aria-controls'));
  if (panel) panel.hidden = !open;
}

initPhTooltip();


init().then(() => {
}).catch(err => {
  document.getElementById('temporadaContent').innerHTML =
    `<div class="empty-state"><p class="empty-state__text">Error al cargar la temporada.</p></div>`;
  console.error(err);
});

// ── SEO ──────────────────────────────────────────────────────────
function updateSeoTemporada(year) {
  const BASE_KW = 'calendario ciclismo, ciclismo donde echan, ciclismo por TV, ciclismo streaming, Danibici, Dani Sánchez, calendario ciclismo app, calendario ciclista, horarios carrera ciclismo';

  const isEn        = getLang() === 'en';
  const title       = isEn
    ? `Cycling Calendar ${year}: UCI WorldTour dates, Grand Tours & TV - ${t('seo.siteName')}`
    : `Calendario ciclismo ${year}: fechas UCI WorldTour, Grandes Vueltas y TV - ${t('seo.siteName')}`;
  const description = isEn
    ? `Complete ${year} professional cycling calendar, men's and women's: all UCI WorldTour dates, Giro d'Italia, Tour de France, Worlds, Vuelta a España, Monuments, routes, schedules and how to watch on TV.`
    : `Calendario de ciclismo ${year} completo, masculino y femenino: todas las fechas del UCI WorldTour, Giro de Italia, Tour de Francia, Mundial, Vuelta a España, Monumentos, recorridos, horarios y cómo ver por TV.`;
  const keywords    = [BASE_KW, `calendario ciclismo ${year}`, `temporada ${year}`, `ciclismo ${year}`, `carreras ciclismo ${year}`, `worldtour ${year}`, String(year)].join(', ');

  syncTemporadaIntro();

  document.title = title;
  setMeta('description', description);
  setMeta('keywords', keywords);
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setMetaProperty('og:title', title);
  setMetaProperty('og:description', description);
}

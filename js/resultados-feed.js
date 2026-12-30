// ─────────────────────────────────────────────────────────────────
//  ÚLTIMOS RESULTADOS — motor compartido de filas de resultados
//
//  Consumidor: renderResultsFeed(content), las páginas de Últimos resultados
//  (results/feed-pages.js: /resultados/, /resultados/ciclocross/, Victorias y
//  el ránking UCI; lo monta resultados.js): cronología inversa agrupada por
//  fecha + "Cargar más" de 14 en 14 días. Cambiar de vista pone su URL sin recargar.
//
//  Reglas de las filas (espec Dani 2026-06-11):
//   · Etapas de vueltas y pruebas de un día (estas SIN etiqueta) + las
//     GENERALES FINALES de las vueltas, pegadas a su carrera y POR DELANTE
//     de la etapa correspondiente.
//   · Dentro de cada día, el MISMO orden canónico que las cards de Hoy
//     (grandes vueltas → nivel pro → género → categoría UCI → hora → nombre).
//   · Card con el tinte del color de la carrera (como las cards de Hoy; las
//     generales, ligeramente más fuerte): nombre / "Etapa X" en negrita +
//     etapa · km · desnivel + badge de tipo solo para contrarrelojes / ganador en negrita con
//     nombre canónico de la ficha (fallback al winnerName crudo; CRE → crudo).
//   · stageDate puede venir NULL (volcados PDF, migración 090) → la fecha se
//     resuelve por raceDayId→race_days.dateKey o por las fechas de la carrera.
//   · El feed solo publica clasificaciones propias.
// ─────────────────────────────────────────────────────────────────

import { fetchResultEntries as fetchEntries } from './services/result-feed-entries.js';
import { cxDaysHtml, cxEmptyHtml, feedDaysHtml, feedEmptyHtml, feedHeroHtml, feedMoreHtml, feedTabsHtml, feedViews, rankingBodyHtml } from './resultados-feed-html.js';
import { bindRankingRows, packCxDays, packFeaturedEntries } from './resultados-feed-layout.js';
import { resolveCxWinnerTeams } from './services/result-feed-context.js';
import { esc, SEP } from './shared/html.js';
import { supabase } from './shared/supabase.js';
import { riderLinkUrl, setLinkAlcance, teamLinkUrl } from './shared/urls.js';
import { setMeta, setMetaProperty } from './shared/page-meta.js';
import { cargarAlcance } from './equipos-alcance.js';
import { feedPageFromPath, feedPageMeta, feedPagePath, pageGender, pagePeriod, pageView, viewPage } from './results/feed-pages.js';
import { WINS_FILTER_GROUPS, compactWinRows, fallbackWinsSeason, newWinsState, winsBodyHtml, winsStateAfter } from './results/wins.js';
import { uciRankingSeasonYear } from './results/uci-team-ranking.js';
import { getLang, t } from './i18n.js';
import { filterMenuHtml, filtersActive, bindFilterMenu, saveFilters } from './components/filter-menu.js';
import { bindMenuButtons } from './components/menu-button.js';
import { patchHtml } from './dom-patch.js';
import { fadeView } from './view-fade.js';
import { ROAD_FILTER_GROUPS, ROAD_FILTERS_KEY, CX_FILTERS_KEY, cxFilterGroups, loadRoadFilters, loadCxFilters, roadRaceMatches, cxRaceMatches, filterLabels } from './race-filters.js';
import { cyclocrossAvailable, cyclocrossHome, roadPinned, setRoadPinned, seasonCalendarYear } from './services/today-season.js';
import { cxSeasonRows, cxSeasonRounds, cxListedInAgenda } from './services/cx-data.js';
import { cxSeason } from './cx/presentation.js';
import { cxResultEntries, cxFeedNeedsReload, CX_FULL_REFRESH_MS } from './cx/results-feed.js';
import {
  RESULTS_SEASON_START,
  initialResultsFromKey,
  previousResultsWindow,
  RESULTS_MIN_DAYS,
  resultDayCount,
  resultsStartKey,
  fillResultsWindow,
  shownStartKey,
} from './services/result-feed-pagination.js';

function toDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Última modificación de una clasificación del feed posterior a la marca de
// agua, o null. Una fila basta para decidir si se recarga el feed completo.
async function latestResultChange(watermark) {
  const { data, error } = await supabase.from('race_uci_stages').select('updatedAt')
    .eq('keepForWeb', true).gt('rowCount', 0).in('classKind', ['stage', 'gc'])
    .gt('updatedAt', watermark).order('updatedAt', { ascending: false }).limit(1);
  if (error) throw error;
  return data?.[0]?.updatedAt || null;
}

// Última importación de resultados de ciclocross (cx_race_categories). La
// escribe cx_replace_results en cada categoría, también en las correcciones.
async function latestCxImport() {
  const { data, error } = await supabase.from('cx_race_categories').select('resultsImportedAt')
    .not('resultsImportedAt', 'is', null).order('resultsImportedAt', { ascending: false }).limit(1);
  if (error) throw error;
  return data?.[0]?.resultsImportedAt || null;
}

// Indicador de carga con iconos y puntos, el mismo de Hoy, Calendario y
// Ciclocross: el cambio de pestaña descarga la temporada y tarda.
const LOADING_ICONS = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>';
const loadingHtml = text => `<div class="loading" role="status" aria-live="polite"><div class="loading__icons">${LOADING_ICONS}</div><p class="loading__text">${esc(text)}</p><div class="loading__dots"><span></span><span></span><span></span></div></div>`;

// ── Índice /resultados/ · /en/results/ ─────────────────────────────
export function renderResultsFeed(content) {
  const _isEn = getLang() === 'en';
  const locale = _isEn ? 'en-GB' : 'es-ES';
  const todayKey = toDateKey(new Date());
  // `fromKey`: inicio de lo cargado en vivo, completo hasta hoy; `windowKey`:
  // la ventana anclada, sin ampliar por los filtros.
  let fromKey = initialResultsFromKey(todayKey);
  let windowKey = fromKey;
  // Ciclocross es la primera vista mientras la home es Ciclocross (del día
  // siguiente a la Chrono des Nations al domingo anterior al primer lunes del
  // año; services/today-season.js) y la segunda, tras Carretera, hasta el
  // primer lunes de marzo y desde el tercer lunes de agosto; entre esas fechas
  // solo figura en su propia página. Mientras la home es Ciclocross, Carretera
  // abre por defecto si está fijada con su chincheta.
  const cxTab = cyclocrossHome(todayKey);
  const lang = _isEn ? 'en' : 'es';
  // Página de la URL. La portada (/resultados/) abre en la primera vista:
  // Ciclocross mientras la home es Ciclocross, salvo con Carretera fijada, y
  // Carretera el resto del año.
  let page = feedPageFromPath(location.pathname) || 'latest';
  const views = feedViews(cxTab, cyclocrossAvailable(todayKey) || page === 'cx');
  const roadHash = /^#(carretera|road)$/i.test(location.hash);
  let activeView = page === 'latest' ? (cxTab && (roadPinned() || roadHash) ? 'latest' : views[0]) : pageView(page);
  let rankingGender = pageGender(page);
  let rankingPeriod = pagePeriod(page);
  let winsState = newWinsState();
  let winsSeasonChosen = false;
  let feedEntries = null;
  let rankingRows = null;
  let triennialRows = null;
  const winRows = new Map();
  const currentPage = () => viewPage(activeView, rankingGender, rankingPeriod);

  // ── SEO: título, descripción, canonical y hreflang de la página ──
  const origin = (typeof CONFIG !== 'undefined' && CONFIG.webOrigin) ? CONFIG.webOrigin : location.origin;
  const pageMeta = () => feedPageMeta(page, lang, {
    cxSeason: cxSeason(),
    rankingSeason: rankingRows?.length ? uciRankingSeasonYear(rankingRows.find(row => row.gender === 'male') || rankingRows[0]) : seasonCalendarYear(todayKey),
  });
  function applyPageMeta() {
    const meta = pageMeta();
    document.title = meta.title;
    setMeta('description', meta.description);
    setMetaProperty('og:title', meta.title);
    setMetaProperty('og:description', meta.description);
    setMetaProperty('og:url', origin + feedPagePath(page, lang));
    let canonEl = document.querySelector('link[rel="canonical"]');
    if (!canonEl) { canonEl = document.createElement('link'); canonEl.rel = 'canonical'; document.head.appendChild(canonEl); }
    canonEl.href = origin + feedPagePath(page, lang);
    for (const [hreflang, target] of [['es', 'es'], ['en', 'en'], ['x-default', 'es']]) {
      document.querySelector(`link[rel="alternate"][hreflang="${hreflang}"]`)?.setAttribute('href', origin + feedPagePath(page, target));
    }
    const h1 = content.querySelector('.feed-hero > h1');
    if (h1) h1.textContent = meta.h1;
  }
  applyPageMeta();
  if (window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation?.() ?? location.href, page_title: document.title });

  // Cambio de vista sin recarga: URL de la vista y su <head>. La portada puede
  // mostrar Ciclocross o Carretera; el historial guarda la vista.
  function goToPage(next) {
    const changed = next !== page;
    page = next;
    const state = { view: activeView, gender: rankingGender, period: rankingPeriod };
    const previous = history.state;
    if (changed || previous?.view !== activeView || previous?.gender !== rankingGender || previous?.period !== rankingPeriod) history.pushState(state, '', feedPagePath(next, lang));
    applyPageMeta();
    if (changed && window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation?.() ?? location.href, page_title: document.title });
  }
  history.replaceState({ view: activeView, gender: rankingGender, period: rankingPeriod }, '', location.href);
  const opensElsewhere = event => event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

  const tabsHtml = () => feedTabsHtml({ views, activeView, pinnable: cxTab, pinned: roadPinned(), isEn: _isEn });

  // Filtros de carreras: la misma selección de Hoy y Calendario (js/race-filters.js),
  // por disciplina. Victorias usa el nivel de los de carretera y el Ránking UCI
  // no lleva filtros.
  const cxGroups = cxFilterGroups();
  let roadFilters = loadRoadFilters();
  let cxFilters = loadCxFilters(cxGroups);
  const FILTER_MENUS = {
    latest: { idPrefix: 'resultsRoadFilter', groups: ROAD_FILTER_GROUPS, storageKey: ROAD_FILTERS_KEY, get: () => roadFilters, set: filters => { roadFilters = filters; } },
    // Comparte la selección de carretera: al guardar conserva el género.
    wins: { idPrefix: 'resultsWinsFilter', groups: WINS_FILTER_GROUPS, get: () => roadFilters, set: filters => { roadFilters = { ...roadFilters, ...filters }; } },
    cx: { idPrefix: 'resultsCxFilter', groups: cxGroups, storageKey: CX_FILTERS_KEY, get: () => cxFilters, set: filters => { cxFilters = filters; } },
  };
  const FILTER_ACTIVE_CLASS = 'agenda-filter-btn--active';
  const filterSlotHtml = () => {
    const menu = FILTER_MENUS[activeView];
    if (!menu) return '';
    return `<div class="agenda-filter-slot feed-filter-slot">${filterMenuHtml(menu.groups, menu.get(), { idPrefix: menu.idPrefix, activeClass: FILTER_ACTIVE_CLASS, ...filterLabels(), buttonClass: 'agenda-filter-btn' })}</div>`;
  };
  const roadVisible = entries => entries.filter(entry => roadRaceMatches(entry.race, roadFilters));
  const cxVisible = entries => entries.filter(entry => cxRaceMatches(entry.race, cxFilters, cxGroups));
  const filteredEmptyHtml = () => `<div class="startlist-empty">${esc(t('filter.resultsEmpty'))}</div>`;

  const shell = body => `${feedHeroHtml(tabsHtml() + filterSlotHtml(), pageMeta().h1)}
      <div id="resultsFeedPanel">${body}</div>`;
  // Con la cabecera de la vista ya pintada solo cambia el panel: un filtro no
  // cierra su menú ni mueve la burbuja.
  function paint(body) {
    const panel = content.querySelector('#resultsFeedPanel');
    if (panel && content.dataset.view === activeView) {
      panel.innerHTML = body;
      return;
    }
    content.innerHTML = shell(body);
    content.dataset.view = activeView;
    bindViewTabs();
  }
  bindMenuButtons();
  for (const [view, menu] of Object.entries(FILTER_MENUS)) {
    bindFilterMenu(content, {
      idPrefix: menu.idPrefix, groups: menu.groups, storageKey: menu.storageKey, activeClass: FILTER_ACTIVE_CLASS,
      clearLabel: filterLabels().clearLabel, getFilters: menu.get, setFilters: menu.set, patch: patchHtml,
      onChange: () => {
        if (view === 'wins') saveFilters(ROAD_FILTERS_KEY, ROAD_FILTER_GROUPS, roadFilters);
        if (activeView !== view) return;
        if (view === 'latest' && feedEntries) refilterFeed();
        if (view === 'wins') renderWinsOrLoad();
        // Equipos de los ganadores que el filtro deja a la vista, antes de pintar.
        if (view === 'cx' && cxEntries) loadCxTeams().catch(() => false).then(() => { if (activeView === 'cx') renderCx(cxEntries); });
      },
    });
  }

  function bindViewTabs() {
    content.querySelector('.feed-view-switch')?.addEventListener('click', (event) => {
      if (!event.target.closest('button.discipline-switch__pin')) return;
      setRoadPinned(!roadPinned());
      content.querySelector('.feed-view-switch').outerHTML = tabsHtml();
      bindViewTabs();
      (content.querySelector('button.discipline-switch__pin') || content.querySelector('[data-results-view="latest"]'))?.focus();
    });
    content.querySelectorAll('[data-results-view]').forEach((button) => {
      button.addEventListener('click', (event) => {
        if (opensElsewhere(event)) return;
        event.preventDefault();
        if (button.dataset.resultsView === activeView) { goToPage(currentPage()); return; }
        // La vista nueva entra con el fundido de las páginas (js/view-fade.js).
        fadeView(() => {
          showView(button.dataset.resultsView);
          goToPage(currentPage());
        });
      });
    });
  }

  function showView(next) {
    if (next === activeView) return;
    activeView = next;
    if (activeView === 'ranking') {
      renderRankingOrLoad();
    } else if (activeView === 'wins') {
      renderWinsOrLoad();
    } else if (activeView === 'cx') {
      // Se pinta lo cargado y se sondea enseguida, como al volver a la
      // pestaña: no se espera al siguiente ciclo de 60 s.
      if (cxEntries) { renderCx(cxEntries); refreshCx(); } else loadCx();
    } else if (feedEntries) {
      renderFeed(feedEntries, { pending: feedLoading });
      refreshFeed();
    } else {
      loadFeed();
    }
  }

  window.addEventListener('popstate', ({ state }) => {
    const next = feedPageFromPath(location.pathname);
    if (!next || !content.isConnected) return;
    page = next;
    const view = state?.view || pageView(next);
    rankingGender = state?.gender || pageGender(next);
    rankingPeriod = state?.period || pagePeriod(next);
    if (view !== activeView) fadeView(() => showView(view));
    else if (view === 'ranking') renderRankingOrLoad();
    else if (view === 'wins') renderWinsOrLoad();
    applyPageMeta();
  });

  // `pending`: la carga en vivo sigue en marcha. Si a lo pintado le faltan
  // días que pasen los filtros, se espera a ella en vez de avisar de que no
  // hay resultados.
  function feedBodyHtml(entries, shownFrom, loaded) {
    const { start, visible } = feedView(entries, shownFrom, loaded);
    let html = visible.length ? feedDaysHtml(visible, _isEn, locale)
      : entries.length && filtersActive(ROAD_FILTER_GROUPS, roadFilters) ? filteredEmptyHtml() : feedEmptyHtml(_isEn);
    if (start > RESULTS_SEASON_START) html += feedMoreHtml('feedMoreBtn', _isEn);
    return html;
  }
  // Lista pintada (null con el indicador de carga): la carga en vivo solo
  // repinta si la suya es otra.
  let paintedFeedHtml = null;
  function paintFeedLoading() {
    paintedFeedHtml = null;
    paint(loadingHtml(_isEn ? 'Loading results' : 'Cargando resultados'));
  }
  function renderFeed(entries, { pending = false } = {}) {
    if (pending && roadDays(entries) < RESULTS_MIN_DAYS && fillResultsWindow(loadedFrom())) {
      paintFeedLoading();
      return;
    }
    const html = feedBodyHtml(entries, shownWindow(), loadedFrom());
    paint(html);
    paintedFeedHtml = html;
    packFeaturedEntries(content);

    const moreBtn = content.querySelector('#feedMoreBtn');
    if (moreBtn) {
      moreBtn.addEventListener('click', loadMoreFeed);
    }
  }

  let feedRequest=0, feedLoading=false, moreLoading=false, feedWatermark=null, pendingWatermark=null, feedProbing=false;
  // Inicio fijado por «Cargar más»: se muestra al menos desde él.
  let shownMin = null;
  const loadedFrom = () => fromKey;
  const shownWindow = () => windowKey;
  // Lo que se pinta: las entradas que pasan los filtros desde el inicio mostrado
  // (shownStartKey).
  function feedView(entries, shownFrom, loaded) {
    const matching = roadVisible(entries);
    let start = shownStartKey(matching.map(e => e.date).filter(Boolean), shownFrom, loaded);
    if (shownMin && shownMin < start) start = shownMin;
    return { start, visible: matching.filter(e => !e.date || e.date >= start) };
  }
  // La ventana inicial cuenta 14 días desde el último día con resultados (como
  // mucho, hoy), no desde hoy: un periodo sin carreras no deja la lista vacía.
  let windowAnchored=false;

  async function anchorFeedWindow(today) {
    if (windowAnchored) return;
    const { data, error } = await supabase.from('race_uci_stages').select('stageDate')
      .eq('keepForWeb', true).gt('rowCount', 0).in('classKind', ['stage', 'gc'])
      .lte('stageDate', today).order('stageDate', { ascending: false }).limit(1);
    // Si la consulta falla, la ventana cuenta desde hoy y la siguiente carga lo reintenta.
    if (error) return;
    anchorWindowAt(data?.[0]?.stageDate, today);
  }
  function anchorWindowAt(last, today) {
    windowAnchored = true;
    if (!last) return;
    // Nunca acorta la ventana (el ancla es como mucho hoy).
    const anchored = initialResultsFromKey(last < today ? last : today);
    if (anchored < fromKey) fromKey = anchored;
    if (anchored < windowKey) windowKey = anchored;
  }

  // Con menos de RESULTS_MIN_DAYS días que pasen los filtros, lo cargado se
  // amplía hacia atrás por tramos (fillResultsWindow). Devuelve las entradas
  // ampliadas, o null si otra carga más reciente la sustituye.
  const roadDays = entries => resultDayCount(roadVisible(entries).map(e => e.date));
  // Con un filtro estrecho los días que faltan pueden quedar meses atrás: una
  // consulta ligera de fechas sitúa el inicio y las entradas se piden en un
  // solo tramo, en vez de ir hacia atrás de 14 en 14 días.
  const PROBE_ROWS = 1000;
  // Fecha y carrera de las clasificaciones hasta `toKey` (incluido con
  // `inclusive`), de la más reciente a la más antigua. Null si falla.
  async function probeFeedDates(toKey, inclusive) {
    const query = supabase.from('race_uci_stages')
      .select('stageDate, race:races!inner(uciCategory, gender, name)')
      .eq('keepForWeb', true).gt('rowCount', 0).in('classKind', ['stage', 'gc']);
    const { data, error } = await (inclusive ? query.lte('stageDate', toKey) : query.lt('stageDate', toKey))
      .gte('stageDate', RESULTS_SEASON_START)
      .order('stageDate', { ascending: false }).limit(PROBE_ROWS);
    return error || !data ? null : data;
  }
  // Día en que se reúnen `days` días que pasan los filtros en `rows`. Con una
  // página completa sin bastantes, hasta donde llega: el bucle sigue después.
  function probeStart(rows, days) {
    const matching = [...new Set(rows.filter(row => roadRaceMatches(row.race, roadFilters)).map(row => row.stageDate))];
    if (matching.length >= days) return matching[days - 1];
    return rows.length < PROBE_ROWS ? RESULTS_SEASON_START : (rows.at(-1)?.stageDate || null);
  }
  async function filteredFillStart(beforeKey, missingDays) {
    const rows = await probeFeedDates(beforeKey, false);
    return rows ? probeStart(rows, missingDays) : null;
  }
  async function fillMinDays(entries, request) {
    let loaded = entries;
    const missing = RESULTS_MIN_DAYS - roadDays(loaded);
    if (missing > 0 && fillResultsWindow(fromKey)) {
      const start = await filteredFillStart(fromKey, missing);
      if (request !== feedRequest) return null;
      if (start && start < fromKey) {
        const { entries: older } = await fetchEntries(start, previousResultsWindow(fromKey).toKey, _isEn);
        if (request !== feedRequest) return null;
        loaded = [...loaded, ...older];
        fromKey = start;
      }
    }
    for (let range = fillResultsWindow(fromKey); range && roadDays(loaded) < RESULTS_MIN_DAYS; range = fillResultsWindow(fromKey)) {
      const { entries: older } = await fetchEntries(range.fromKey, range.toKey, _isEn);
      if (request !== feedRequest) return null;
      loaded = [...loaded, ...older];
      fromKey = range.fromKey;
    }
    return loaded;
  }

  // Cambio de filtro: si faltan días, se cargan antes de pintar.
  async function refilterFeed() {
    if (roadDays(feedEntries) >= RESULTS_MIN_DAYS || !fillResultsWindow(fromKey)) { renderFeed(feedEntries); return; }
    const request = ++feedRequest;
    feedLoading = true;
    paintFeedLoading();
    try {
      const loaded = await fillMinDays(feedEntries, request);
      if (!loaded) return;
      feedEntries = loaded;
    } catch (error) {
      console.error('[resultados-feed] filtros', error);
    } finally {
      if (request === feedRequest) {
        feedLoading = false;
        if (activeView === 'latest') renderFeed(feedEntries);
      }
    }
  }

  function setMoreButtonLoading(loading) {
    const button = content.querySelector('#feedMoreBtn');
    if (!button) return;
    button.disabled = loading;
    button.setAttribute('aria-busy', String(loading));
    button.textContent = loading
      ? (_isEn ? 'Loading…' : 'Cargando…')
      : (_isEn ? 'Load more results' : 'Cargar más resultados');
  }

  // Tres días más antes de lo mostrado; solo se piden los que no están cargados.
  async function loadMoreFeed() {
    if (moreLoading) return;
    const range = previousResultsWindow(feedView(feedEntries || [], windowKey, fromKey).start);
    if (!range) return;
    const y = window.scrollY;
    if (range.fromKey >= fromKey) {
      shownMin = range.fromKey;
      if (activeView === 'latest') { renderFeed(feedEntries); window.scrollTo(0, y); }
      return;
    }

    const request = ++feedRequest;
    moreLoading = true;
    feedLoading = true;
    setMoreButtonLoading(true);

    try {
      const { entries: olderEntries } = await fetchEntries(range.fromKey, previousResultsWindow(fromKey).toKey, _isEn);
      if (request !== feedRequest) return;
      fromKey = range.fromKey;
      shownMin = range.fromKey;
      feedEntries = [...(feedEntries || []), ...olderEntries];
      moreLoading = false;
      if (activeView === 'latest') {
        renderFeed(feedEntries);
        window.scrollTo(0, y);
      }
    } catch (error) {
      if (request !== feedRequest) return;
      console.error('[resultados-feed] load more', error);
      const wrap = content.querySelector('.feed-more-wrap');
      if (wrap) {
        const note = document.createElement('div');
        note.className = 'res-update-note';
        note.setAttribute('role', 'status');
        note.textContent = _isEn
          ? 'Unable to load more results. Try again.'
          : 'No se pudieron cargar más resultados. Inténtalo de nuevo.';
        wrap.append(note);
      }
    } finally {
      if (request === feedRequest) {
        moreLoading = false;
        feedLoading = false;
        setMoreButtonLoading(false);
      }
    }
  }

  async function loadFeed({refresh=false}={}) {
    const request=++feedRequest;
    feedLoading=true;
    if (!refresh && !feedEntries) {
      paintFeedLoading();
    }
    try {
      const today = toDateKey(new Date());
      // Una sola consulta de fechas da el ancla de la ventana y, con filtros,
      // el inicio que reúne los días mínimos: las entradas se piden de una vez.
      const rows = await probeFeedDates(today, true);
      if (request!==feedRequest) return;
      if (rows) anchorWindowAt(rows[0]?.stageDate, today);
      else await anchorFeedWindow(today);
      if (request!==feedRequest) return;
      const start = rows && probeStart(rows, RESULTS_MIN_DAYS);
      if (start && start < fromKey) fromKey = start;
      const { entries: fetched, watermark } = await fetchEntries(fromKey,today,_isEn);
      if (request!==feedRequest) return;
      const next = await fillMinDays(fetched, request);
      if (!next) return;
      // La marca de agua solo avanza: incluye el cambio que disparó la recarga
      // aunque quede fuera de la ventana del feed.
      feedWatermark = [watermark, pendingWatermark, feedWatermark].filter(Boolean).sort().at(-1)
        || new Date(Date.now() - 5 * 60_000).toISOString();
      pendingWatermark = null;
      // Se repinta solo si cambia lo que se ve.
      const changed = feedBodyHtml(next, windowKey, fromKey) !== paintedFeedHtml;
      feedEntries=next;
      if (activeView==='latest' && changed) {
        const focused=document.activeElement?.closest('a')?.getAttribute('href');
        renderFeed(feedEntries);
        if (focused) [...content.querySelectorAll('a')].find(a=>a.getAttribute('href')===focused)?.focus({preventScroll:true});
      }
    } catch (error) {
      if (request!==feedRequest || activeView!=='latest') return;
      console.error('[resultados-feed] latest',error);
      if(feedEntries) renderFeed(feedEntries);
      else paint('');
      // Con el aviso pintado, la siguiente lectura correcta repinta y lo quita.
      paintedFeedHtml=null;
      const note=document.createElement('div'); note.className='res-update-note'; note.setAttribute('role','status');
      note.innerHTML=`${feedEntries ? (_isEn?`Unable to update${SEP}Saved results`:`No se pudo actualizar${SEP}Datos conservados`) : (_isEn?'Unable to load results':'No se pudieron cargar los resultados')} <button type="button">${_isEn?'Retry':'Reintentar'}</button>`;
      content.append(note);
      note.querySelector('button').onclick=()=>loadFeed({refresh:true});
    } finally { if(request===feedRequest) feedLoading=false; }
  }
  let packFrame=0;
  const repackFeed=()=> {
    cancelAnimationFrame(packFrame);
    packFrame=requestAnimationFrame(()=> {
      if(activeView==='latest') packFeaturedEntries(content);
      else if(activeView==='cx') packCxDays(content);
    });
  };
  window.addEventListener('resize',repackFeed);
  document.fonts?.ready.then(repackFeed);
  // Sondeo ligero: solo se recarga el feed si alguna clasificación cambió
  // desde la última lectura.
  const refreshFeed=async()=> {
    if(document.hidden || activeView!=='latest' || feedLoading || feedProbing || !content.isConnected) return;
    if(!feedWatermark) { loadFeed({refresh:true}); return; }
    feedProbing=true;
    try {
      const newest=await latestResultChange(feedWatermark);
      if(newest && !feedLoading) { pendingWatermark=newest; loadFeed({refresh:true}); }
    }
    catch { /* Sin red: se conserva el feed visible hasta la siguiente lectura. */ }
    finally { feedProbing=false; }
  };
  const feedTimer=setInterval(refreshFeed,60000);
  document.addEventListener('visibilitychange',refreshFeed);
  window.addEventListener('pagehide',()=> {clearInterval(feedTimer);document.removeEventListener('visibilitychange',refreshFeed);window.removeEventListener('resize',repackFeed);},{once:true});

  // Género y periodo de Victorias y del ránking: cada uno, su página.
  content.addEventListener('click', (event) => {
    const { rankingGender: gender, rankingPeriod: period } = event.target.closest('[data-ranking-gender],[data-ranking-period]')?.dataset || {};
    if (gender || period) {
      if (opensElsewhere(event)) return;
      event.preventDefault();
      rankingGender = gender || rankingGender;
      rankingPeriod = period || rankingPeriod;
      if (activeView === 'wins') renderWinsOrLoad(); else renderRankingOrLoad();
      goToPage(currentPage());
      return;
    }
    const next = activeView === 'wins' && winsStateAfter(event.target, winsState);
    if (!next) return;
    if (next.season !== winsState.season) winsSeasonChosen = true;
    winsState = next;
    renderWinsOrLoad();
  });

  async function renderWinsOrLoad() {
    const { season } = winsState;
    const show = () => paint(winsBodyHtml(winRows.get(season) ?? null, { gender: rankingGender, state: winsState, levels: roadFilters.level, isEn: _isEn }));
    show();
    if (winRows.has(season)) return;
    try {
      const [{ data, error }, alcance] = await Promise.all([supabase.rpc('season_win_ranking', { p_season: season }), cargarAlcance()]);
      if (error) throw error;
      setLinkAlcance(alcance);
      const rows = compactWinRows(data || [], row => (row.entity === 'team' ? teamLinkUrl(row.id) : riderLinkUrl(row.id)));
      winRows.set(season, rows);
      if (activeView === 'wins' && winsState.season === season) {
        const fallback = !winsSeasonChosen && fallbackWinsSeason(season, rows);
        if (fallback) {
          winsState = { ...winsState, season: fallback, shown: winsState.shown };
          return renderWinsOrLoad();
        }
        show();
      }
    } catch (error) {
      console.error('[resultados-feed] victorias', error);
      if (activeView === 'wins') content.querySelector('.wins .startlist-empty')?.replaceChildren(_isEn ? 'The wins ranking could not be loaded.' : 'No se pudo cargar el ránking de victorias.');
    }
  }

  async function renderRankingOrLoad() {
    const show = () => {
      paint(rankingBodyHtml(rankingPeriod === 'triennial' ? triennialRows : rankingRows, rankingGender, _isEn, rankingPeriod));
      bindRankingRows(content);
    };
    if (rankingRows) { show(); return; }
    paint(loadingHtml(_isEn ? 'Loading UCI ranking' : 'Cargando ránking UCI'));
    try {
      const [annual, triennial, alcance] = await Promise.all([
        supabase.from('uci_team_rankings')
          .select('gender,rank,previousRank,uciTeamId,teamId,teamCategory,sourceName,displayName,teamCode,countryCode,points,rankingDate,sourceUrl,seasonYear,officialPoints,provisionalPoints,penaltyPoints,officialRankingDate,mandatoryInvitations,syncedAt')
          .order('gender', { ascending: true }).order('rank', { ascending: true }),
        supabase.from('uci_team_triennial_rankings').select('*').order('gender', { ascending: true }).order('rank', { ascending: true }),
        cargarAlcance(),
      ]);
      if (annual.error || triennial.error) throw annual.error || triennial.error;
      setLinkAlcance(alcance);
      rankingRows = annual.data || [];
      triennialRows = triennial.data || [];
      if (pageView(page) === 'ranking') applyPageMeta();
      if (activeView === 'ranking') show();
    } catch (error) {
      console.error('[resultados-feed] ranking', error);
      if (activeView === 'ranking') {
        paint(`<div class="startlist-empty">${_isEn
          ? 'The UCI ranking could not be loaded.'
          : 'No se pudo cargar el ránking UCI.'}</div>`);
      }
    }
  }

  // ── Ciclocross ──────────────────────────────────────────────────
  // La temporada CX en curso se lee de una vez; «Cargar más» amplía en
  // memoria la ventana de días mostrados, como el feed de carretera.
  const CX_WINDOW_DAYS = 14;
  const addDays = (key, days) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  let cxRounds = null, cxEntries = null, cxFromKey = addDays(todayKey, -(CX_WINDOW_DAYS - 1)), cxRequest = 0, cxLoading = false;
  // Como en carretera: la primera lectura ancla la ventana en el último día
  // con resultados (como mucho, hoy).
  let cxAnchored = false;
  // Sondeo: marca de agua = última importación de resultados leída antes de
  // descargar la temporada (como `feedWatermark` en carretera).
  let cxWatermark = null, cxLoadedAt = 0, cxProbing = false;
  // Equipo del ganador de cada categoría (`${raceId}:${category}`), leído de
  // cx_results con UNA consulta por lotes antes de pintar las pruebas de la
  // ventana: ganadores y equipos aparecen a la vez.
  const cxTeams = new Map(), cxTeamsAsked = new Set();

  // Inicio de lo que se muestra: la ventana o, si deja menos de RESULTS_MIN_DAYS
  // días que pasen los filtros, el día número RESULTS_MIN_DAYS más reciente.
  const cxStartKey = entries => resultsStartKey(cxVisible(entries || []).map(e => e.date), cxFromKey);

  function renderCx(entries) {
    const matching = cxVisible(entries);
    const start = cxStartKey(entries);
    const visible = matching.filter(e => e.date >= start);
    let html = visible.length ? cxDaysHtml(visible, cxRounds, _isEn, locale, cxTeams)
      : entries.length && filtersActive(cxGroups, cxFilters) ? filteredEmptyHtml() : cxEmptyHtml(entries.length > 0, _isEn);
    if (matching.some(e => e.date < start)) html += feedMoreHtml('cxMoreBtn', _isEn);
    paint(html);
    packCxDays(content);
    content.querySelector('#cxMoreBtn')?.addEventListener('click', async () => {
      cxFromKey = addDays(cxStartKey(cxEntries), -CX_WINDOW_DAYS);
      await loadCxTeams();
      if (activeView !== 'cx' || !content.isConnected) return;
      const y = window.scrollY;
      renderCx(cxEntries);
      window.scrollTo(0, y);
    });
  }

  // Equipos de los ganadores de la ventana que aún no se han pedido; quien
  // llama pinta después. Un fallo deja las tarjetas sin equipo.
  async function loadCxTeams() {
    // Clave por ganador: si un refresco cambia el ganador de una categoría, se
    // vuelve a pedir su equipo.
    const askKey = (e, c) => `${e.race.id}:${c.category}#${c.winnerName}`;
    const start = cxStartKey(cxEntries);
    const pending = (cxEntries || []).filter(e => e.date >= start && e.categories.some(c => !cxTeamsAsked.has(askKey(e, c))));
    if (!pending.length) return false;
    // Lo pintado antes (también desde la instantánea): solo hay cambio si el
    // equipo final de alguna categoría difiere de él.
    const before = new Map();
    pending.forEach(e => e.categories.forEach(c => {
      if (cxTeamsAsked.has(askKey(e, c))) return;
      cxTeamsAsked.add(askKey(e, c));
      const key = `${e.race.id}:${c.category}`;
      before.set(key, cxTeams.get(key));
      cxTeams.delete(key);   // el equipo del ganador anterior ya no vale
    }));
    const found = await resolveCxWinnerTeams(supabase, pending, _isEn);
    found.forEach((team, key) => cxTeams.set(key, team));
    return [...before].some(([key, team]) => cxTeams.get(key) !== team);
  }

  // Ventana inicial: los CX_WINDOW_DAYS días que acaban en el último con
  // resultados hasta hoy.
  function anchorCx(entries) {
    if (cxAnchored) return;
    cxAnchored = true;
    const last = entries.reduce((max, entry) => (entry.date <= todayKey && entry.date > max ? entry.date : max), '');
    if (last) cxFromKey = addDays(last, -(CX_WINDOW_DAYS - 1));
  }

  async function loadCx({ refresh = false } = {}) {
    const request = ++cxRequest;
    cxLoading = true;
    if (!refresh && !cxEntries) {
      paint(loadingHtml(_isEn ? 'Loading results' : 'Cargando resultados'));
    }
    try {
      const season = cxSeason();
      // La marca de agua se pide a la vez que las filas y sale antes que ellas:
      // una importación posterior queda por encima y la recoge el siguiente
      // sondeo. Esperarla antes costaba un viaje más al cargar.
      const [imported, allRows, rounds] = await Promise.all([
        latestCxImport().catch(() => null),
        cxSeasonRows(supabase, season),
        cxSeasonRounds(supabase, season).catch(() => null),
      ]);
      const rows = allRows.filter(race => cxListedInAgenda(race, _isEn ? 'en' : 'es'));
      if (request !== cxRequest) return;
      cxWatermark = imported;
      cxLoadedAt = Date.now();
      cxRounds = rounds;
      const next = cxResultEntries(rows);
      anchorCx(next);
      const changed = !cxEntries || JSON.stringify(next) !== JSON.stringify(cxEntries);
      cxEntries = next;
      // Equipos de la ventana antes de pintar: llegan con los ganadores.
      const teamsChanged = await loadCxTeams();
      if (request !== cxRequest) return;
      if (activeView === 'cx' && (changed || teamsChanged)) renderCx(cxEntries);
    } catch (error) {
      if (request !== cxRequest || activeView !== 'cx') return;
      console.error('[resultados-feed] ciclocross', error);
      if (cxEntries) renderCx(cxEntries);
      else paint('');
      const note = document.createElement('div'); note.className = 'res-update-note'; note.setAttribute('role', 'status');
      note.innerHTML = `${cxEntries ? (_isEn ? `Unable to update${SEP}Saved results` : `No se pudo actualizar${SEP}Datos conservados`) : (_isEn ? 'Unable to load results' : 'No se pudieron cargar los resultados')} <button type="button">${_isEn ? 'Retry' : 'Reintentar'}</button>`;
      content.append(note);
      note.querySelector('button').onclick = () => loadCx({ refresh: true });
    } finally { if (request === cxRequest) cxLoading = false; }
  }
  // Sondeo ligero, como en carretera: la temporada solo se recarga si hubo una
  // importación de resultados posterior a la última lectura o, como red de
  // seguridad ante cambios sin importación (cancelaciones, altas), pasados
  // CX_FULL_REFRESH_MS.
  async function refreshCx() {
    if (document.hidden || activeView !== 'cx' || cxLoading || cxProbing || !content.isConnected) return;
    cxProbing = true;
    try {
      const now = Date.now();
      const stale = !cxEntries || now - cxLoadedAt >= CX_FULL_REFRESH_MS;
      const newest = stale ? null : await latestCxImport();
      if (cxFeedNeedsReload({ watermark: cxWatermark, newest, loadedAt: cxLoadedAt, now: Date.now() }) && !cxLoading) loadCx({ refresh: true });
    } catch { /* Sin red: se conserva el feed visible hasta la siguiente lectura. */ }
    finally { cxProbing = false; }
  }
  if (views.includes('cx')) {
    const cxTimer = setInterval(refreshCx, 60000);
    document.addEventListener('visibilitychange', refreshCx);
    window.addEventListener('pagehide', () => { clearInterval(cxTimer); document.removeEventListener('visibilitychange', refreshCx); }, { once: true });
  }

  if (activeView === 'cx') loadCx();
  else if (activeView === 'ranking') renderRankingOrLoad();
  else if (activeView === 'wins') renderWinsOrLoad();
  else loadFeed();
}

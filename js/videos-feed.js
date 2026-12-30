// ─────────────────────────────────────────────────────────────────
//  VÍDEOS — /videos/ y /en/videos/ (docs/plans/videos-5-2.md, fase 5)
//
//  Vídeos de jornadas de carretera y de pruebas de ciclocross por día, en
//  orden cronológico inverso, con la estructura de Últimos resultados y el
//  conmutador Ciclocross / Carretera de Resultados: Ciclocross primero mientras
//  la home es Ciclocross (salvo Carretera fijada con su chincheta), Carretera el
//  resto del año. Cada vista tiene su ventana de 14 días anclada a su último
//  día con vídeos y «Cargar más vídeos» hasta RESULTS_SEASON_START (carretera,
//  por la red; ciclocross, de la temporada en memoria). Con filtros, cada vista
//  amplía la ventana hasta RESULTS_MIN_DAYS días con vídeos que los pasen, como
//  Últimos resultados, y espera a tenerlos antes de pintar. Sondeo de 60 s con
//  la marca de services/video-feed-data.js y recarga completa cada
//  CX_FULL_REFRESH_MS para lo que esa marca no cubre en la lectura desde
//  Supabase (emisiones, sin updatedAt, y la temporada CX). La página llega con
//  las dos vistas pintadas (tools/site/prerender-videos.mjs): el conmutador
//  cambia a la otra sin esperar a los datos.
//
//  Los datos entran solo por services/video-feed-data.js: Supabase en la página
//  del sitio base y archivos ya escritos en la publicada por el VPS
//  (tools/publicacion/cliente/videos-datos-estaticos.js).
// ─────────────────────────────────────────────────────────────────
import { esc } from './shared/html.js';
import { filterBroadcastsByRegion } from './shared/broadcast-region.js';
import { setMetaProperty } from './shared/page-meta.js';
import { getLang, t, initI18n } from './i18n.js';
import { filtersActive, bindFilterMenu } from './components/filter-menu.js';
import { bindMenuButtons } from './components/menu-button.js';
import { patchHtml } from './dom-patch.js';
import { fadeView } from './view-fade.js';
import { ROAD_FILTER_GROUPS, ROAD_FILTERS_KEY, CX_FILTERS_KEY, cxFilterGroups, loadRoadFilters, loadCxFilters, roadRaceMatches, cxRaceMatches, filterLabels } from './race-filters.js';
import { roadVideoEntries, cxVideoEntries, videoFeedDays, latestVideoDate } from './services/video-feed-entries.js';
import { videoDaysHtml, videosEmptyHtml, videosHeroHtml, videosMoreHtml, videosSwitchHtml, videosFilterSlotHtml } from './videos-feed-html.js';
import { bindVideoCards } from './stage/videos-panel.js';
import { videoFeedMark, videoFeedSource } from './services/video-feed-data.js';
import { cxSeason } from './cx/presentation.js';
import { CX_FULL_REFRESH_MS } from './cx/results-feed.js';
import { cyclocrossAvailable, cyclocrossHome, roadPinned, setRoadPinned } from './services/today-season.js';
import { RESULTS_SEASON_START, RESULTS_MIN_DAYS, initialResultsFromKey, resultsStartKey, shownStartKey } from './services/result-feed-pagination.js';
import { htmlFingerprint } from './html-fingerprint.js';

const MORE_DAYS = 7;
function shiftKey(key, days) {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}
// Semana anterior a `fromKey`, sin pasar del principio de la temporada.
function olderWindow(fromKey) {
  if (fromKey <= RESULTS_SEASON_START) return null;
  const start = shiftKey(fromKey, -MORE_DAYS);
  return { fromKey: start < RESULTS_SEASON_START ? RESULTS_SEASON_START : start, toKey: shiftKey(fromKey, -1) };
}

const toDateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const LOADING = text => `<div class="loading" role="status" aria-live="polite"><p class="loading__text">${esc(text)}</p><div class="loading__dots"><span></span><span></span><span></span></div></div>`;

// Se cumple cuando la página atiende el conmutador, las tarjetas y «Cargar más
// vídeos»: la isla publicada repite entonces lo pulsado antes de cargar este módulo.
let markBound;
export const videosBound = new Promise(done => { markBound = done; });

async function init() {
  window.__spaDrivenAnalytics = true;
  // «Filtros» responde desde el primer toque, sin esperar a las traducciones.
  bindMenuButtons();
  await initI18n();
  const isEn = getLang() === 'en';
  const locale = isEn ? 'en-GB' : 'es-ES';
  const content = document.getElementById('videosContent');
  let todayKey = toDateKey(new Date());

  const title = isEn ? 'Cycling Highlights Today: Videos and Replays - Calendario Ciclismo' : 'Resúmenes de ciclismo hoy: vídeos y repeticiones - Calendario Ciclismo';
  document.title = title;
  if (window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation?.() ?? location.href, page_title: title });
  setMetaProperty('og:title', title);

  // Vista inicial: Ciclocross mientras la home es Ciclocross, salvo con
  // Carretera fijada. Del primer lunes de marzo al tercer lunes de agosto no
  // hay conmutador y la vista es Carretera (services/today-season.js).
  const initialView = () => (cyclocrossHome(todayKey) && !roadPinned() ? 'cx' : 'road');
  const switchHtml = () => (cyclocrossAvailable(todayKey) ? videosSwitchHtml({ view, pinned: roadPinned(), isEn, cxHome: cyclocrossHome(todayKey) }) : '');
  // Con el conmutador pulsado antes de cargar este módulo, la vista que puso el script en línea.
  let view = window.ccVideosVista || initialView();
  // Vista inicial pintada en el build (tools/site/prerender-videos.mjs): se
  // conserva sin capa de carga y, si los datos vivos dan el mismo HTML, sin
  // repintar.
  let prerendered = content.dataset.prerendered || null;
  // La otra vista del build, con su huella: el conmutador la pone mientras no
  // hay datos de esa vista. El script en línea de videos/index.html ya ha
  // cambiado de vista o puesto la chincheta antes del primer pintado; la
  // reserva de carretera que no ha usado sobra.
  const builtViews = new Map();
  for (const tpl of content.querySelectorAll('template[data-videos-view]')) {
    builtViews.set(tpl.dataset.videosView, { node: tpl.content, prerendered: tpl.dataset.prerendered || null });
    tpl.remove();
  }
  content.querySelector('template[data-videos-pin]')?.remove();
  content.querySelectorAll('#videosFeedPanel > .feed-day[hidden]').forEach(day => day.remove());
  // El conmutador del build lleva la chincheta solo en Carretera.
  const builtSwitch = prerendered && content.querySelector('.feed-view-switch');
  if (builtSwitch) builtSwitch.outerHTML = switchHtml();
  // `from.road`: inicio de lo cargado en vivo, completo hasta hoy; `roadWindow`:
  // la ventana anclada, sin ampliar por los filtros.
  const from = { road: null, cx: null };
  let roadWindow = null;
  // Inicio fijado por «Cargar más vídeos»: se muestra al menos desde él.
  let roadShownMin = null;
  let roadDays = [];
  let cxRaces = [];
  let cxRounds = null;
  // Lecturas de la carga en curso (services/video-feed-data.js) y su marca.
  let source = null;
  let mark = null;
  let loadedAt = 0;
  // Vistas con datos ya leídos: la activa se pinta sin esperar a la otra.
  const loaded = { road: false, cx: false };
  // Vista pintada por render() con los datos en memoria.
  let renderedView = null;
  // «Cargar más vídeos» pulsado en esta vista antes de tener sus datos.
  let moreWanted = null;
  let busy = false;

  // Filtros de carreras: la misma selección de Hoy, Calendario y Resultados
  // (js/race-filters.js), por disciplina.
  const cxGroups = cxFilterGroups();
  let roadFilters = loadRoadFilters();
  let cxFilters = loadCxFilters(cxGroups);
  const FILTER_MENUS = {
    road: { idPrefix: 'videosRoadFilter', groups: ROAD_FILTER_GROUPS, storageKey: ROAD_FILTERS_KEY, get: () => roadFilters, set: filters => { roadFilters = filters; } },
    cx: { idPrefix: 'videosCxFilter', groups: cxGroups, storageKey: CX_FILTERS_KEY, get: () => cxFilters, set: filters => { cxFilters = filters; } },
  };
  const FILTER_ACTIVE_CLASS = 'agenda-filter-btn--active';
  const filterSlotHtml = () => videosFilterSlotHtml(view, FILTER_MENUS[view].get());
  const filteredEmptyHtml = () => `<div class="startlist-empty">${esc(t('filter.resultsEmpty'))}</div>`;

  const cxEntries = () => cxVideoEntries(cxRaces, filterBroadcastsByRegion);
  const roadEntries = days => roadVideoEntries(days, filterBroadcastsByRegion);
  const visibleEntries = (entries, which) => entries.filter(entry => which === 'cx'
    ? cxRaceMatches(entry.race, cxFilters, cxGroups) : roadRaceMatches(entry.race, roadFilters));
  const filtersOn = which => which === 'cx' ? filtersActive(cxGroups, cxFilters) : filtersActive(ROAD_FILTER_GROUPS, roadFilters);
  // Carretera: la ventana o, si en ella hay menos de RESULTS_MIN_DAYS días que
  // pasen los filtros, los RESULTS_MIN_DAYS más recientes (shownStartKey).
  const roadLoadedFrom = () => from.road;
  const roadVisibleDates = () => visibleEntries(roadEntries(roadDays), 'road').map(entry => entry.date)
    .filter(date => date >= roadLoadedFrom() && date <= todayKey);
  function roadStart() {
    const start = shownStartKey(roadVisibleDates(), roadWindow, roadLoadedFrom());
    return roadShownMin && roadShownMin < start ? roadShownMin : start;
  }
  const roadFeedDays = () => videoFeedDays(visibleEntries(roadEntries(roadDays), 'road'), [], { fromKey: roadStart(), toKey: todayKey });

  // Desde 761 px la lista lleva un panel a la derecha (css/resultados.css): la
  // primera carrera queda abierta para que el panel no esté vacío, como el
  // detalle del iPad. Su primer vídeo se carga sin reproducirse.
  const wide = matchMedia('(min-width: 761px)');
  const openFirstCard = () => {
    if (!wide.matches || content.querySelector('details.video-card[open]')) return;
    const first = content.querySelector('#videosFeedPanel details.video-card');
    if (first) first.open = true;
  };
  wide.addEventListener('change', openFirstCard);
  const filterMenus = {};

  function render({ panelOnly = false } = {}) {
    // Ciclocross tiene la temporada en memoria: la ventana llega sin esperas
    // hasta el día número RESULTS_MIN_DAYS que pasa los filtros.
    if (view === 'cx' && from.cx) from.cx = resultsStartKey(visibleEntries(cxEntries(), 'cx').map(entry => entry.date), from.cx);
    const days = view === 'cx'
      ? videoFeedDays([], visibleEntries(cxEntries(), 'cx'), { fromKey: from.cx, toKey: todayKey })
      : roadFeedDays();
    let body = days.length ? videoDaysHtml(days, { isEn, locale, rounds: cxRounds })
      : filtersOn(view) ? filteredEmptyHtml() : videosEmptyHtml(isEn, view === 'cx');
    if ((view === 'cx' ? from.cx : roadStart()) > RESULTS_SEASON_START) body += videosMoreHtml(isEn);
    // Con la cabecera ya pintada, un filtro solo cambia el panel: su menú sigue abierto.
    const panel = content.querySelector('#videosFeedPanel');
    if (panelOnly && panel && panel.dataset.view === view) {
      panel.innerHTML = body;
      content.querySelector('#videosMoreBtn')?.addEventListener('click', loadMore);
      openFirstCard();
      return;
    }
    const html = `${videosHeroHtml(switchHtml(), filterSlotHtml())}<div id="videosFeedPanel" data-view="${view}">${body}</div>`;
    if (prerendered && htmlFingerprint(html) !== prerendered) {
      // Vista del build con otros datos o filtros: se actualiza el panel sobre lo
      // pintado, sin recrear la cabecera, y el menú de «Filtros» (que el visitante
      // puede tener abierto) conserva su nodo.
      if (panel && panel.dataset.view === view) {
        panel.querySelector('.videos-wait__loading')?.remove();
        patchHtml(panel, body);
        // El menú del build sale con todo marcado.
        filterMenus[view]?.render();
      } else content.innerHTML = html;
    } else if (!prerendered) content.innerHTML = html;
    prerendered = null;
    renderedView = view;
    delete content.dataset.prerendered;
    content.querySelector('.videos-wait__loading')?.remove();
    document.documentElement.classList.remove('videos-wait');
    const more = content.querySelector('#videosMoreBtn');
    more?.addEventListener('click', loadMore);
    openFirstCard();
    if (moreWanted === view && more) {
      more.disabled = false;
      more.click();
    }
    moreWanted = null;
  }

  for (const [which, menu] of Object.entries(FILTER_MENUS)) {
    filterMenus[which] = bindFilterMenu(content, {
      idPrefix: menu.idPrefix, groups: menu.groups, storageKey: menu.storageKey, activeClass: FILTER_ACTIVE_CLASS,
      clearLabel: filterLabels().clearLabel, getFilters: menu.get, setFilters: menu.set, patch: patchHtml,
      // Antes de tener los datos, la selección solo se guarda: la usa el primer pintado.
      onChange: () => {
        if (!loaded[which] || view !== which) return;
        if (which !== 'road' || !roadShort()) { render({ panelOnly: true }); return; }
        // Faltan días con este filtro: se cargan antes de pintar.
        paintPanelLoading();
        fillRoad().catch(error => { console.error('[videos] filtros', error); return true; })
          .then(current => { if (current && view === 'road') render({ panelOnly: true }); });
      },
    });
  }

  // Vista con datos vivos listos para pintarla.
  const viewReady = which => loaded[which];
  // Cambio de vista: con datos, se pinta; sin ellos, la vista del build
  // (filtrada por el script en línea, como al cargar) o la capa de carga, y la
  // pinta onViewReady cuando llegan.
  function showView(previous) {
    if (viewReady(view)) { render(); return; }
    const built = builtViews.get(view);
    builtViews.delete(view);
    // La vista que se deja, si es la del build y aún no tiene datos, se guarda para volver a ella.
    if (prerendered && !viewReady(previous) && !document.documentElement.classList.contains('videos-wait')) {
      const node = document.createDocumentFragment();
      node.append(...content.childNodes);
      builtViews.set(previous, { node, prerendered });
    }
    document.documentElement.classList.remove('videos-wait');
    renderedView = null;
    if (!built) {
      prerendered = null;
      delete content.dataset.prerendered;
      content.innerHTML = `${videosHeroHtml(switchHtml(), filterSlotHtml())}<div id="videosFeedPanel" data-view="${view}">${LOADING(isEn ? 'Loading videos' : 'Cargando vídeos')}</div>`;
      return;
    }
    content.replaceChildren(built.node);
    prerendered = built.prerendered;
    if (prerendered) content.dataset.prerendered = prerendered;
    const viewSwitch = content.querySelector('.feed-view-switch');
    if (viewSwitch) viewSwitch.outerHTML = switchHtml();
    content.querySelectorAll('#videosFeedPanel .videos-wait__loading').forEach(node => node.remove());
    // Con un filtro que deja menos días de los que trae el build, se espera a los datos.
    if (window.ccVideosPreparar?.(content)) {
      paintPanelLoading();
      prerendered = null;
      delete content.dataset.prerendered;
    }
    content.querySelectorAll('#videosFeedPanel > .feed-day[hidden]').forEach(day => day.remove());
    filterMenus[view]?.render();
    content.querySelector('#videosMoreBtn')?.addEventListener('click', loadMore);
    openFirstCard();
  }

  // Conmutador y chincheta, delegados: el contenido se repinta entero.
  content.addEventListener('click', event => {
    // Con la vista del build, «Cargar más vídeos» espera a los datos vivos (render()).
    const more = event.target.closest('#videosMoreBtn');
    if (more && !viewReady(view)) {
      moreWanted = view;
      more.disabled = true;
      return;
    }
    if (event.target.closest('button.discipline-switch__pin')) {
      setRoadPinned(!roadPinned());
      content.querySelector('.feed-view-switch').outerHTML = switchHtml();
      content.querySelector('button.discipline-switch__pin')?.focus();
      return;
    }
    const option = event.target.closest('[data-videos-view]');
    if (!option || option.dataset.videosView === view) return;
    // La vista nueva entra con el fundido de las páginas (js/view-fade.js).
    fadeView(() => {
      const previous = view;
      view = option.dataset.videosView;
      showView(previous);
      content.querySelector(`[data-videos-view="${view}"]`)?.focus();
    });
  });
  // Desde aquí el conmutador es de este módulo, no del script en línea.
  window.ccVideosListo = true;
  bindVideoCards(content);
  markBound();

  // Carretera con un filtro estrecho: los días que faltan pueden quedar meses
  // atrás. Una consulta ligera de las jornadas con vídeo sitúa el inicio y los
  // días se piden de una vez; después se completa por semanas si aún faltan.
  const roadFilteredDays = () => new Set(visibleEntries(roadEntries(roadDays), 'road')
    .filter(entry => entry.date >= from.road && entry.date <= todayKey).map(entry => entry.date)).size;
  const roadShort = () => from.road != null && !!olderWindow(from.road) && roadFilteredDays() < RESULTS_MIN_DAYS;
  async function roadProbeStart(beforeKey, missing) {
    const probe = await source.roadProbe(beforeKey);
    if (!probe) return null;
    const matching = [...new Set(probe.rows.filter(row => roadRaceMatches(row.race, roadFilters)).map(row => row.dateKey))];
    if (matching.length >= missing) return matching[missing - 1];
    return probe.complete ? RESULTS_SEASON_START : (probe.rows.at(-1)?.dateKey || null);
  }
  // Devuelve false si otra ampliación posterior la sustituye.
  let fillRun = 0;
  async function fillRoad() {
    const run = ++fillRun;
    if (!roadShort()) return true;
    const start = await roadProbeStart(from.road, RESULTS_MIN_DAYS - roadFilteredDays()).catch(() => null);
    if (run !== fillRun) return false;
    if (start && start < from.road) {
      const older = await source.roadDays(start, shiftKey(from.road, -1));
      if (run !== fillRun) return false;
      roadDays = [...roadDays, ...older];
      from.road = start;
    }
    while (roadShort()) {
      const slot = olderWindow(from.road);
      const older = await source.roadDays(slot.fromKey, slot.toKey);
      if (run !== fillRun) return false;
      roadDays = [...roadDays, ...older];
      from.road = slot.fromKey;
    }
    return true;
  }
  function paintPanelLoading() {
    const panel = content.querySelector('#videosFeedPanel');
    if (panel) panel.innerHTML = LOADING(isEn ? 'Loading videos' : 'Cargando vídeos');
  }

  async function loadCx() {
    const { races, rounds } = await source.cxSeason(cxSeason(), isEn ? 'en' : 'es');
    cxRaces = races;
    cxRounds = rounds;
  }

  // Carretera: el ancla (último día con vídeos) fija la ventana de 14 días.
  // La ventana que acaba hoy se pide a la vez que el ancla y vale siempre que
  // haya vídeos hoy, que es lo habitual; si no, se pide la ventana correcta.
  async function loadRoad() {
    let guess = null;
    if (from.road == null) {
      const guessKey = initialResultsFromKey(todayKey);
      guess = { key: guessKey, days: source.roadDays(guessKey, todayKey) };
      guess.days.catch(() => {});
      const anchor = await source.roadAnchor(todayKey);
      from.road = initialResultsFromKey(latestVideoDate(anchor, [], todayKey) || todayKey);
    }
    roadWindow ??= from.road;
    const fresh = guess?.key === from.road ? await guess.days : await source.roadDays(from.road, todayKey);
    roadDays = fresh;
    try { await fillRoad(); } catch (error) { console.error('[videos] filtros', error); }
    loaded.road = true;
    return true;
  }

  async function loadCxView() {
    await loadCx();
    from.cx ??= initialResultsFromKey(latestVideoDate([], cxEntries(), todayKey) || todayKey);
    loaded.cx = true;
    return true;
  }

  // Las dos vistas y la marca de agua van en paralelo; `onViewReady` recibe
  // cada vista en cuanto llegan sus datos, sin esperar a la otra (la temporada
  // CX pesa ~95 KB y Carretera no la usa).
  async function loadAll({ onViewReady } = {}) {
    source = videoFeedSource();
    const markRead = videoFeedMark().catch(() => null);
    const loads = { road: loadRoad(), cx: loadCxView() };
    if (onViewReady) for (const [which, load] of Object.entries(loads)) load.then(changed => onViewReady(which, changed), () => {});
    const settled = await Promise.allSettled(Object.values(loads));
    const failed = settled.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
    mark = await markRead;
    loadedAt = Date.now();
  }

  // Días anteriores de la vista activa, añadidos al final sin repintar lo que
  // ya se ve (el desplazamiento no se mueve). Retrocede hasta encontrar algún
  // día con carreras o llegar al principio de la temporada.
  async function loadMore(event) {
    const button = event.currentTarget;
    const wrap = button.closest('.feed-more-wrap');
    const panelView = view;
    // Con la vista del build, el oyente de `content` lo deja pedido.
    if (!viewReady(panelView)) return;
    button.disabled = true;
    try {
      let days = [];
      let start = panelView === 'road' ? roadStart() : from.cx;
      while (!days.length) {
        const slot = olderWindow(start);
        if (!slot) break;
        const { fromKey } = slot;
        if (panelView === 'road') {
          // Solo se piden los días que no están cargados.
          if (fromKey < from.road) {
            const older = await source.roadDays(fromKey, shiftKey(from.road, -1));
            roadDays = [...roadDays, ...older];
            from.road = fromKey;
          }
          days = videoFeedDays(visibleEntries(roadEntries(roadDays), 'road'), [], { fromKey, toKey: slot.toKey });
          roadShownMin = fromKey;
        } else {
          days = videoFeedDays([], visibleEntries(cxEntries(), 'cx'), { fromKey, toKey: slot.toKey });
          from.cx = fromKey;
        }
        start = fromKey;
      }
      if (view !== panelView) return;
      if (days.length) wrap.insertAdjacentHTML('beforebegin', videoDaysHtml(days, { isEn, locale, rounds: cxRounds }));
      if (start > RESULTS_SEASON_START) button.disabled = false;
      else wrap.remove();
    } catch (error) {
      console.error('[videos] cargar más', error);
      button.disabled = false;
    }
  }

  async function refresh() {
    // Una tarjeta abierta no se repinta: su vídeo seguiría sonando o se perdería.
    if (document.hidden || busy || content.querySelector('details.video-card[open]')) return;
    busy = true;
    try {
      const nowKey = toDateKey(new Date());
      const dayChanged = nowKey !== todayKey;
      if (dayChanged) {
        const seasonChanged = cyclocrossHome(nowKey) !== cyclocrossHome(todayKey)
          || cyclocrossAvailable(nowKey) !== cyclocrossAvailable(todayKey);
        todayKey = nowKey;
        if (seasonChanged) view = initialView();
      }
      const next = await videoFeedMark();
      if (!dayChanged && next === mark && Date.now() - loadedAt < CX_FULL_REFRESH_MS) return;
      await loadAll();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } catch (error) {
      console.error('[videos] sondeo', error);
    } finally {
      busy = false;
    }
  }

  if (!prerendered) content.innerHTML = `${videosHeroHtml(switchHtml())}${LOADING(isEn ? 'Loading videos' : 'Cargando vídeos')}`;
  try {
    // La vista activa se pinta al llegar sus datos vivos (render() compara huella con el build).
    await loadAll({ onViewReady: which => {
      if (which !== view) return;
      if (renderedView !== which) render();
    } });
  } catch (error) {
    console.error('[videos]', error);
  }
  // Con la vista activa ya pintada, un fallo de la otra lo reintenta el sondeo
  // (loadedAt sigue a 0).
  if (!viewReady(view)) {
    content.querySelector('.videos-wait__loading')?.remove();
    document.documentElement.classList.remove('videos-wait');
    // Sin red, la vista del build se conserva.
    if (!prerendered) content.innerHTML = `${videosHeroHtml()}<div class="startlist-empty">${isEn ? 'Videos could not be loaded.' : 'No se han podido cargar los vídeos.'}</div>`;
  }
  const timer = setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
  addEventListener('pagehide', () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); }, { once: true });
}

init();

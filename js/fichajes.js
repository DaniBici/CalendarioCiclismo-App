// ─────────────────────────────────────────────────────────────────
//  FICHAJES — /fichajes/ (+ EN /en/transfers/)
//  Mercado de fichajes de la temporada 2027 (tabla rider_transfers, mig. 122).
//
//  Estructura de la página (pantalla única; el detalle de equipo la sustituye):
//   MERCADO
//   1. Filtros (categoría y división), en el menú del botón «Filtros», como en
//      las apps: opciones que empiezan TODAS marcadas; dentro de un grupo es
//      OR y entre grupos AND. Un grupo con todas sus opciones marcadas no
//      filtra (así siguen visibles los movimientos con un dato desconocido).
//   2. Dos columnas de CONFIRMACIONES en orden cronológico inverso (fichajes y
//      renovaciones; los rumores y las dudas NO aparecen aquí), cortadas con un
//      presupuesto de altura y con «Cargar más». Un movimiento con la fecha
//      oculta (dateVisible=false, mig. 123) tampoco: la carga inicial mete de
//      golpe anuncios de hace semanas que poblarían el feed de días viejos.
//   EQUIPOS
//   3. Botones de división (WT · PT · WWT · PRW) + losetas de equipos 2027,
//      cada una con su división y su país (teams.countryCode).
//      Los equipos salen de team_seasons[2027] → los renombres de sponsor y
//      los ascensos/descensos se editan en el panel sin tocar `teams`.
//      El cuadrado muestra los colores 2027 si team_seasons.badgeVisible; si aún
//      no (colores 2027 sin publicar), muestra los colores ANTIGUOS del equipo
//      (temporada en curso, 2026) — o nada si es un equipo NUEVO nacido en 2027
//      (sin fila 2026, mig. 129) o si la fila 2027 tiene prevColorsHidden
//      (denominación sin confirmar). continuityDoubt → chip + aviso (el equipo
//      mismo puede no tener sponsor para 2027).
//   4. Vista de equipo (sustituye al listado de una vez, con volver): plantilla
//      (los que continúan más las llegadas confirmadas) / en duda / se marchan /
//      llegan. Regla del rumor (decisión Dani): una salida rumoreada saca al
//      corredor de la plantilla y lo pinta como baja·Rumor (y como alta·Rumor en
//      el destino). Regla de la duda: una renovación en duda (status='doubt',
//      solo en renewal) lo saca también de la plantilla y lo lleva a su propia
//      sección.
//
//  La portada (filtros, feed y losetas de equipo) y la vista de
//  equipo salen de js/fichajes-html.js, común con el build:
//  tools/site/prerender-fichajes.mjs escribe la portada en el HTML y aquí se
//  conserva si su huella coincide (js/html-fingerprint.js).
//
//  Estado compartible por URL: ?div=WT|WWT|PT|PRW (sin él, WT) y ?team=<slug>
//  (bilingüe ES/EN; ?equipo= antiguo se sigue leyendo por retrocompatibilidad),
//  sin recarga. Un ?vista=equipos antiguo se ignora: la pantalla es única. Cambiar
//  de división es replaceState (no apila). Abrir un equipo apila una entrada de
//  historial (pushState): el botón atrás del navegador vuelve a la pantalla única
//  o al equipo anterior, no a la home global; el listener popstate sincroniza la
//  pantalla con la URL. Los filtros viven solo en memoria.
// ─────────────────────────────────────────────────────────────────

import { supabase } from './shared/supabase.js';
import { setLinkAlcance } from './shared/urls.js';
import { mountMobileTopbar, unmountMobileTopbar } from './shared/mobile-topbar.js';
import { cargarAlcance } from './equipos-alcance.js';
import { fetchMarket as loadMarket } from './services/page-snapshots.js';
import { staleWhileRevalidate, writeCache } from './services/local-cache.js';
import { applyPrerenderedHtml } from './html-fingerprint.js';
import { patchHtml, slideIn } from './dom-patch.js';
import { fadeView } from './view-fade.js';
import { t, initI18n } from './i18n.js';
import { refreshSplitSectionTitles } from './fichajes-columnas.js';
import { initFlippableJersey } from './jersey-flip.js';
import { bindMenuButtons } from './components/menu-button.js';
import {
  SEASON, DIVISIONS, ROSTER_COLUMNS,
  FILTER_GROUPS, esc, buildMarket, hasTeamView,
  rosterGender, rosterFromRows, teamViewHtml, feedColumnsHtml, feedButtonsHtml, filterMenuItemsHtml,
  FILTER_MENU, TRANSFER_FILTERS_KEY, divButtonsHtml, teamGridHtml, marketHomeHtml,
} from './fichajes-html.js';
import { newFilters, filtersActive, toggleFilter as toggleFilterOption, loadFilters, saveFilters } from './components/filter-menu.js';

const CACHE_KEY = `fichajes:${SEASON}`;

let _market = null;                 // buildMarket() de las lecturas (js/fichajes-html.js)
let _activeDiv = 'WT';
let _activeFeed = 'signings';
let _filters = loadFilters(TRANSFER_FILTERS_KEY, FILTER_GROUPS); // grupo → Set de valores activos (recordados)
let _rosterCache = new Map();       // teamId → [{ ...ficha }]
let _squadOrder = 'contract';       // orden de la plantilla: 'contract' | 'alpha' (solo en memoria)

const $ = (id) => document.getElementById(id);

// ── Carga inicial ─────────────────────────────────────────────────
// Lectura del mercado compartida con el prerender
// (js/services/page-snapshots.js): temporadas 2027 y 2026, movimientos con su
// ficha y nombres de equipos fuera de ambas temporadas. El resultado se guarda
// en la copia local (stale-while-revalidate).
async function fetchMarket() { return loadMarket(supabase); }

function applyMarket(market) {
  _market = buildMarket(market);
  // Publicación por página: las plantillas llegan con el mercado.
  if (market.rosters) _rosterCache = new Map(Object.entries(market.rosters));
}

// Feed, botones, filtros y equipos se actualizan sobre lo pintado
// (js/dom-patch.js): con datos nuevos solo cambian las filas afectadas y los
// movimientos nuevos entran deslizándose; el botón pulsado conserva el foco.
const patchMarket = (el, html) => patchHtml(el, html, { enter: slideIn });

function renderFeed() {
  const box = $('trFeed');
  if (box) patchMarket(box, feedColumnsHtml(_market, _activeFeed, _filters));
}

function renderFeedButtons() {
  const box = $('trFeedBtns');
  if (box) patchHtml(box, feedButtonsHtml(_activeFeed));
}

// ── Filtros ───────────────────────────────────────────────────────
// Se repintan las opciones del menú (conservan su nodo y el foco del teclado,
// js/dom-patch.js) y el estado del botón. El menú en sí no se repinta: su
// posición y su apertura son del componente (js/components/menu-button.js).
function renderFilters() {
  const menu = $(`${FILTER_MENU.idPrefix}Menu`);
  if (menu) patchHtml(menu, filterMenuItemsHtml(_filters));
  $(`${FILTER_MENU.idPrefix}Btn`)?.classList.toggle(FILTER_MENU.activeClass, filtersActive(FILTER_GROUPS, _filters));
}

function filtersChanged() {
  saveFilters(TRANSFER_FILTERS_KEY, FILTER_GROUPS, _filters);
  renderFilters();
  renderFeed();
}

function clearFilters() {
  _filters = newFilters(FILTER_GROUPS);
  filtersChanged();
}

function toggleFilter(groupKey, rawValue) {
  if (toggleFilterOption(FILTER_GROUPS, _filters, groupKey, rawValue)) filtersChanged();
}

// ── Divisiones + lista de equipos ─────────────────────────────────
function renderTeams() {
  const btns = $('trDivBtns');
  const grid = $('trTeamGrid');
  if (!btns || !grid) return;
  patchHtml(btns, divButtonsHtml(_activeDiv));
  patchHtml(grid, teamGridHtml(_market, _activeDiv));
}

// ── Vista de equipo ───────────────────────────────────────────────
// La plantilla incluye a los corredores que YA estaban en el equipo en la temporada en curso
// (currentTeamId = equipo) y siguen para el mercado — se materializan como una
// afiliación al año del mercado (year=SEASON) al marcarlos "continúa" en el
// panel. Los afiliados cuyo currentTeamId es OTRO equipo son fichajes (llegan de
// fuera): tienen afiliación pero NO continúan → los separa openTeam por origen.
// El año de contrato efectivo viene de la afiliación, no de riders_*.
async function loadRoster(teamId) {
  if (_rosterCache.has(teamId)) return _rosterCache.get(teamId);
  const gender = rosterGender(_market, teamId);

  const { data: affs, error: affErr } = await supabase.from('rider_team_affiliations')
    .select('riderId, riderGender, dateTo')
    .eq('affiliationType', 'regular')
    .eq('year', SEASON)
    .eq('teamId', teamId);
  if (affErr) throw affErr;
  const affRows = affs || [];
  if (affRows.length === 0) { _rosterCache.set(teamId, []); return []; }

  // Hidratar fichas por id (el riderGender de la afiliación decide la tabla; sin
  // él, el género del equipo). Se trae currentTeamId para distinguir continúa
  // (venía ya del equipo) de llegada (venía de fuera).
  const menIds = affRows.filter(a => (a.riderGender || gender) === 'male').map(a => a.riderId);
  const womenIds = affRows.filter(a => (a.riderGender || gender) === 'female').map(a => a.riderId);
  const [men, women] = await Promise.all([
    menIds.length   ? supabase.from('riders_men').select(ROSTER_COLUMNS).in('id', menIds).then(r => r.data || [])     : Promise.resolve([]),
    womenIds.length ? supabase.from('riders_women').select(ROSTER_COLUMNS).in('id', womenIds).then(r => r.data || []) : Promise.resolve([]),
  ]);
  const roster = rosterFromRows(affRows, men, women);
  _rosterCache.set(teamId, roster);
  return roster;
}

// Abre un equipo de una sola vez: la plantilla se lee antes de pintar, porque
// «Plantilla» va delante de las demás secciones y las empujaría al llegar. Hasta
// entonces sigue a la vista lo que había. `keepScroll`: datos nuevos sobre el
// equipo abierto; se actualiza lo que difiere sin mover la página. `fade`: el
// visitante cambia de vista (clic, atrás o adelante) y la nueva entra con el
// fundido de las páginas (js/view-fade.js); la carga inicial ya lo tiene.
let _teamRequest = 0;

// Precarga el maillot de cabecera para que entre ya decodificado en el fundido
// al abrir un equipo (tope corto para no retener la navegación si R2 tarda).
function preloadJersey(url, maxMs = 1200) {
  if (!url) return Promise.resolve();
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  const ready = img.complete && img.naturalWidth > 0
    ? (img.decode ? img.decode() : Promise.resolve())
    : new Promise(resolve => {
        const done = () => {
          if (img.naturalWidth > 0 && img.decode) img.decode().then(resolve, resolve);
          else resolve();
        };
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
  return Promise.race([
    Promise.resolve(ready).catch(() => {}),
    new Promise(resolve => setTimeout(resolve, maxMs)),
  ]);
}

async function openTeam(teamId, { push = true, keepScroll = false, fade = false } = {}) {
  const season = _market.seasonsByTeamId.get(teamId);
  if (!season) return;
  const request = ++_teamRequest;

  if (push) {
    const qs = new URLSearchParams(location.search);
    qs.delete('equipo');   // limpia el param ES antiguo si venía en la URL
    qs.set('team', _market.teamIdToSlug.get(teamId) || teamId);   // slug legible, bilingüe
    // pushState (no replaceState): abrir un equipo apila una entrada de
    // historial → el botón atrás del navegador vuelve a la pantalla única (o al
    // equipo anterior si se saltó de equipo a equipo), no a la home global. La
    // sincronización pantalla↔URL al usar atrás/adelante la hace el listener
    // popstate (ver más abajo). El estado guarda el teamId para que popstate
    // resuelva la vista sin depender de parsear la URL.
    history.pushState({ trTeam: teamId }, '', `${location.pathname}?${qs}`);
  }

  // La plantilla = corredores que YA estaban en el equipo en la temporada en
  // curso; sin ella, esa sección lleva el aviso y las demás se pintan. En
  // paralelo precargamos el maillot para que entre ya cargado en la vista.
  let rosterError = false;
  const [roster] = await Promise.all([
    loadRoster(teamId).catch(err => {
      console.error('[fichajes] roster', err);
      rosterError = true;
      return [];
    }),
    keepScroll ? Promise.resolve() : preloadJersey(season.jerseyUrl),
  ]);
  if (request !== _teamRequest) return;   // ya se pidió otra vista

  const html = teamViewHtml(_market, teamId, roster, { rosterError, squadOrder: _squadOrder });
  const view = $('trTeamView');
  const update = () => {
    if (keepScroll && !view.hidden) {
      patchMarket(view, html);
    } else {
      view.innerHTML = html;
      view.hidden = false;
      $('trHome').hidden = true;
      // El scroll del sitio vive en <body> (overflow-y auto), no en window.
      window.scrollTo(0, 0);
      document.body.scrollTop = 0;
      document.documentElement.scrollTop = 0;
    }
    showTeamBack();
    mountMobileTopbar({ title: t('transfers.heading', { season: SEASON }) });
    // (El clic en filas de corredor enlazadas se delega UNA vez en init sobre
    // #trTeamView, que persiste entre aperturas — no se cablea aquí para no
    // acumular handlers en cada openTeam, que con pushState apilaría varias
    // entradas de historial por clic.)
    refreshSplitSectionTitles();
    initFlippableJersey(view);
  };
  if (fade && !keepScroll) fadeView(update);
  else update();
}

// Cambio de orden de la plantilla: posición de cada fila antes de repintar y,
// después, desplazamiento de cada una desde su sitio anterior al nuevo (FLIP),
// como la animación de iOS. Sin movimiento si el sistema lo pide.
function squadRowTops() {
  return new Map([...document.querySelectorAll('#trStaying > [data-key]')]
    .map(row => [row.dataset.key, row.getBoundingClientRect().top]));
}

function animateSquadMoves(before) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('#trStaying > [data-key]').forEach(row => {
    const top = before.get(row.dataset.key);
    const dy = top == null ? 0 : top - row.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
      { duration: 350, easing: 'cubic-bezier(0.42, 0, 0.58, 1)' });
  });
}

// El "volver a todos los equipos" vive en el botón ← del header (aparece solo
// dentro de un equipo y cierra la vista sin recargar). Hace lo MISMO que el
// botón atrás del navegador (history.back): así el historial no acumula basura y
// ambos caminos convergen en el listener popstate, que repinta la pantalla única.
function showTeamBack() {
  if (typeof window.ccHeaderBack === 'function') {
    window.ccHeaderBack({ onClick: () => history.back(), label: t('transfers.back') });
  }
}

window.addEventListener('resize', refreshSplitSectionTitles);

// Muestra la pantalla única (oculta el detalle de equipo). Es SOLO visual: NO
// toca el historial. Lo dispara el listener popstate cuando la URL ya no lleva
// ?team= (por el botón atrás del navegador o el ← del header, que hace back()).
function closeTeam() {
  _teamRequest++;   // una plantilla en camino ya no abre su equipo
  const view = $('trTeamView');
  if (!view.hidden) {
    view.hidden = true;
    view.innerHTML = '';
    $('trHome').hidden = false;
    // En la lista de equipos, el ← del header es el de la sección: solo en móvil.
    if (typeof window.ccHeaderBack === 'function') window.ccHeaderBack({ movil: true });
    unmountMobileTopbar();
    window.scrollTo(0, 0);
  }
}

// Resuelve un teamId desde el valor de ?team=/?equipo= (slug legible bilingüe,
// su variante anterior con -me o el teamId antiguo team_...). Devuelve null si no casa.
function resolveTeamParam(value) {
  if (!value) return null;
  const teamId = _market.slugToTeamId.get(value)
    || _market.slugToTeamId.get(value.replace(/-me$/, ''))
    || value;
  return hasTeamView(_market, teamId) ? teamId : null;
}

// ── Sincronización con el botón atrás/adelante del navegador ───────
// openTeam apila una entrada con pushState; el ← del header hace history.back().
// Aquí reaccionamos al cambio de historial: si la nueva URL lleva ?team= abrimos
// ese equipo (sin volver a apilar), y si no, se muestra la pantalla única.
// Con esto, atrás desde un equipo vuelve a ella (o al equipo
// anterior si se saltó de equipo a equipo), no a la home global, y adelante
// rehace el camino.
window.addEventListener('popstate', (e) => {
  // El mercado aún no está cargado (navegación muy temprana; la portada
  // generada en el build ya lleva #trTeamView): lo resuelve init.
  if (!_market || !$('trTeamView')) return;
  const qs = new URLSearchParams(location.search);
  // Sin ?div= la división es WT: la lista vuelve a como estaba en esa entrada.
  const div = (qs.get('div') || '').toUpperCase();
  _activeDiv = DIVISIONS.includes(div) ? div : 'WT';
  const teamId = (e.state && e.state.trTeam)
    || resolveTeamParam(qs.get('team') || qs.get('equipo'));
  if (teamId && hasTeamView(_market, teamId)) {
    renderTeams();
    openTeam(teamId, { push: false, fade: true });   // sin pushState: no duplica historial
  } else if (!$('trTeamView').hidden) {
    fadeView(() => { renderTeams(); closeTeam(); });
  } else {
    renderTeams();
  }
});

// ── Bootstrap ─────────────────────────────────────────────────────
async function init() {
  // El diccionario EN se carga a la vez que el mercado.
  const i18nReady = Promise.all([initI18n(), cargarAlcance().then(setLinkAlcance)]);

  const content = $('transfersContent');
  const main = $('fichajesMain');
  const prerendered = content.hasAttribute('data-prerendered');

  // Un mismo mercado no se aplica dos veces.
  let mounted = false, mounting = null, appliedRaw = null;
  const apply = market => {
    if (!market) return;
    const raw = JSON.stringify(market);
    if (raw === appliedRaw) return;
    appliedRaw = raw;
    applyMarket(market);
    if (!mounted) {
      mounted = true;
      mounting = i18nReady.then(mountMarket);
      return;
    }
    mounting.then(refreshMarketViews);
  };

  // Sin portada generada, se pinta desde la copia local, si existe, y se
  // revalida contra la red; la revalidación solo repinta si los datos cambian.
  // Con portada generada se espera a la red: la copia local puede ser anterior.
  try {
    if (prerendered) {
      const market = await fetchMarket();
      writeCache(CACHE_KEY, market);
      apply(market);
    } else {
      await staleWhileRevalidate(CACHE_KEY, fetchMarket, market => {
        apply(market);
      });
    }
  } catch (err) {
    console.error('[fichajes] load', err);
    if (mounted) {
      await mounting;
      return;
    }
    await i18nReady;
    main.querySelector('#trStaticLoading')?.remove();
    content.hidden = false;
    // La portada generada en el build se conserva con los datos de ese build.
    if (prerendered) return;
    content.innerHTML = `<div class="tr-empty" style="padding:2rem 0">${esc(t('transfers.loadError'))}</div>`;
    main.querySelector('.static-prerender')?.remove();
    return;
  }
  await mounting;
}

// Repinta feed, filtros y lista con los datos revalidados; si hay un equipo abierto, su
// vista se actualiza sobre lo pintado, sin mover el scroll.
function refreshMarketViews() {
  renderFeed();
  renderTeams();
  const view = $('trTeamView');
  if (!view || view.hidden) return;
  const qs = new URLSearchParams(location.search);
  const teamId = resolveTeamParam(qs.get('team') || qs.get('equipo'));
  if (teamId) openTeam(teamId, { push: false, keepScroll: true });
}

/**
 * Vuelve a leer el mercado y actualiza lo que difiere sobre lo pintado.
 * @public la isla de la publicación por página (tools/publicacion/cliente/isla-fichajes.js).
 */
export async function refreshMarket() {
  if (!_market) return;
  const market = await fetchMarket();
  applyMarket(market);
  refreshMarketViews();
}

// Monta la portada del mercado y, con ?team=, la vista de equipo.
async function mountMarket() {
  const content = $('transfersContent');
  const main = $('fichajesMain');

  const qs = new URLSearchParams(location.search);
  if (DIVISIONS.includes((qs.get('div') || '').toUpperCase())) {
    _activeDiv = qs.get('div').toUpperCase();
  }

  // ?team= (bilingüe ES/EN) acepta el slug legible (visma-lease-a-bike) o,
  // retrocompatible, el teamId antiguo (team_...). El ?equipo= previo se sigue
  // leyendo para no romper enlaces ya compartidos.
  const teamId = resolveTeamParam(qs.get('team') || qs.get('equipo'));
  if (teamId) {
    const cat = _market.seasonsByTeamId.get(teamId)?.category;
    if (DIVISIONS.includes(cat)) _activeDiv = cat;
  }
  // Publicación por página: el documento de un equipo ya lo trae pintado.
  const teamPainted = Boolean(teamId) && content.dataset.paintedTeam === teamId;
  const teamHtml = teamPainted ? teamViewHtml(_market, teamId, await loadRoster(teamId), { squadOrder: _squadOrder }) : null;

  // La portada generada en el build con el mismo HTML se conserva
  // (js/html-fingerprint.js); con otra división en la URL o datos nuevos desde
  // el build, se actualiza solo lo que difiere.
  applyPrerenderedHtml(content, marketHomeHtml(_market, { activeDiv: _activeDiv, activeFeed: _activeFeed, filters: _filters, teamHtml }), patchMarket);
  // Enlace a un equipo: la portada no llega a verse mientras se lee su plantilla.
  if (teamId && !teamPainted) $('trHome').hidden = true;
  content.hidden = false;

  // Chips, botones y tarjetas se delegan en sus contenedores, que persisten
  // entre repintados (renderFeed, renderTeams): sirven igual sobre la portada
  // generada que sobre la pintada aquí.
  // Menú de filtros: apertura, cierre y teclado del componente; las opciones
  // y «Limpiar filtros» se atienden aquí.
  bindMenuButtons();
  $('trFilters').addEventListener('click', (e) => {
    const option = e.target.closest('[data-group]');
    if (option) { toggleFilter(option.dataset.group, option.dataset.value); return; }
    if (e.target.closest(`#${FILTER_MENU.idPrefix}Clear`)) clearFilters();
  });

  $('trFeedBtns').addEventListener('click', (e) => {
    const button = e.target.closest('[data-feed]');
    if (!button) return;
    _activeFeed = button.dataset.feed;
    renderFeedButtons();
    renderFeed();
  });

  $('trDivBtns').addEventListener('click', (e) => {
    const button = e.target.closest('[data-div]');
    if (!button) return;
    _activeDiv = button.dataset.div;
    const params = new URLSearchParams(location.search);
    params.delete('vista');   // barre el param del antiguo interruptor
    if (_activeDiv === 'WT') params.delete('div'); else params.set('div', _activeDiv);
    params.delete('team');
    params.delete('equipo');   // barre también el param ES antiguo
    const query = params.toString();
    history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}`);
    renderTeams();
  });

  // Las tarjetas son enlaces reales (?team=): el clic normal navega sin recarga.
  $('trTeamGrid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-team]');
    if (!card) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // abrir en pestaña nueva
    e.preventDefault();
    openTeam(card.dataset.team, { fade: true });
  });

  // Clic en fila de corredor enlazada (Llegan → equipo de origen; Se marchan →
  // equipo destino): navegación interna a ese equipo, sin recarga. Delegado UNA
  // vez sobre #trTeamView, que persiste entre aperturas (su innerHTML se
  // reemplaza pero el nodo no) → no se acumulan handlers. La <a> lleva href real
  // para accesibilidad/copiar-enlace; interceptamos el clic normal.
  $('trTeamView').addEventListener('click', (e) => {
    // Conmutador de orden de la plantilla: año de contrato ↔ alfabético. El
    // repintado conserva las filas (data-key) y el foco del botón; cada fila
    // se desplaza desde su sitio anterior, como en iOS.
    if (e.target.closest('[data-squad-order]')) {
      _squadOrder = _squadOrder === 'alpha' ? 'contract' : 'alpha';
      const qs = new URLSearchParams(location.search);
      const teamId = resolveTeamParam(qs.get('team') || qs.get('equipo'));
      if (!teamId) return;
      const before = squadRowTops();
      openTeam(teamId, { push: false, keepScroll: true }).then(() => animateSquadMoves(before));
      return;
    }
    if (e.target.closest('a.tr-row__entity')) return;
    const link = e.target.closest('.tr-row--link[data-team]');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // abrir en pestaña nueva
    e.preventDefault();
    openTeam(link.dataset.team, { fade: true });
  });

  // El feed también lleva a la ficha del equipo de DESTINO del fichaje. Usa la
  // misma navegación interna que las filas de la ficha de equipo, conservando
  // el href real para accesibilidad y para abrir el destino en otra pestaña.
  $('trFeed').addEventListener('click', (e) => {
    if (e.target.closest('a.tr-row__entity')) return;
    const link = e.target.closest('.tr-row--link[data-team]');
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    openTeam(link.dataset.team, { fade: true });
  });

  if (teamId) {
    if (teamPainted) {
      showTeamBack();
  mountMobileTopbar({ title: t('transfers.heading', { season: SEASON }) });
      refreshSplitSectionTitles();
      initFlippableJersey($('trTeamView'));
    } else {
      await openTeam(teamId, { push: false });
    }
    // Deep link a un equipo: sembramos el teamId en el estado de ESTA entrada de
    // historial (la de entrada al sitio). Así, si el usuario navega dentro y
    // luego vuelve, popstate reconstruye la vista de equipo sin reparsear.
    history.replaceState({ trTeam: teamId }, '', location.href);
  }

  // Retirar los marcadores del overlay de carga (page-loading.js) una vez
  // el contenido real está montado.
  main.querySelector('#trStaticLoading')?.remove();
  main.querySelector('.static-prerender')?.remove();
}

/** @public la isla de la publicación por página (tools/publicacion/cliente/isla-fichajes.js). */
export const marketReady = init();

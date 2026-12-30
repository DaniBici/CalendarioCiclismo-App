// Isla de Últimos resultados, Ciclocross, Victorias y el ránking UCI: el HTML ya está completo.
// Cambia de vista con las plantillas de la página y pone la URL de la vista
// (js/results/feed-pages.js) sin recargar, trae días anteriores de los archivos por mes, pinta
// Victorias con el filtro y la temporada elegidos (js/results/wins.js) y comprueba si hay una
// versión nueva. Sin lecturas de Supabase.
// Pantalla de carga de marca si la página tarda: se monta sin marcador y se retira al terminar
// load y asentar fuentes e imágenes (js/page-loading.js).
import { cabeceraFija } from './comun.js';
import { bindRankingRows, packCxDays, packFeaturedEntries } from '../../../js/resultados-feed-layout.js';
import { RESULTS_SEASON_START, previousResultsWindow } from '../../../js/services/result-feed-pagination.js';
import { roadPinned, setRoadPinned } from '../../../js/services/today-season.js';
import { patchHtml } from '../../../js/dom-patch.js';
import { initI18n } from '../../../js/i18n.js';
import { bindFilterMenu, filtersActive, saveFilters } from '../../../js/components/filter-menu.js';
import { bindMenuButtons } from '../../../js/components/menu-button.js';
import { ROAD_FILTER_GROUPS, ROAD_FILTERS_KEY, CX_FILTERS_KEY, cxFilterGroups, loadRoadFilters, loadCxFilters, filterLabels } from '../../../js/race-filters.js';
import { aplicarFiltros } from './filtros-resultados.js';
import { feedPageFromPath, pageGender, pagePeriod, pageView, viewPage } from '../../../js/results/feed-pages.js';
import { WINS_FILTER_GROUPS, WINS_SEASONS, fallbackWinsSeason, newWinsState, winsBodyHtml, winsStateAfter } from '../../../js/results/wins.js';

const COMPROBACION_MS = 60_000;
const CX_VENTANA = 14;
const sumarDias = (clave, dias) => { const d = new Date(`${clave}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); };

cabeceraFija();

const main = document.getElementById('resultsContent');
const panel = document.getElementById('resultsFeedPanel');
const clave = document.querySelector('meta[name="cc:clave"]').content;
const metaVersion = document.querySelector('meta[name="cc:v"]');
const lang = main.dataset.lang;

let vista = panel.dataset.view;
let genero = panel.dataset.genero || 'male';
let periodo = panel.dataset.periodo || 'annual';
// Página de cada URL: título, descripción, h1 y rutas ES y EN.
let paginas = JSON.parse(document.getElementById('feedPages').textContent);
let pagina = main.dataset.pagina;
let desde = main.dataset.desde;
let cxDesde = main.dataset.cxDesde;
// Lo pintado de cada vista al salir de ella: conserva los días ya cargados.
const guardadas = new Map();
const archivos = new Map();

// Victorias y los ránkings se traen aparte: sin esperar a usarlos, para que cambiar de pestaña
// sea inmediato. Cada panel lleva el nombre de su página (viewPage).
let aparte = null;
function cargarAparte() {
  aparte ||= fetch(`/f/resultados-${lang}/aparte.html`, { cache: 'no-cache' }).then(respuesta => {
    if (!respuesta.ok) throw new Error(`Ránkings: ${respuesta.status}`);
    return respuesta.text();
  }).then(html => {
    document.querySelectorAll('template[data-aparte]').forEach(nodo => nodo.remove());
    document.querySelector('.site-footer').insertAdjacentHTML('beforebegin', html);
  }).catch(error => { aparte = null; throw error; });
  return aparte;
}
const alReposar = window.requestIdleCallback || (hecho => setTimeout(hecho, 1500));
addEventListener('load', () => alReposar(() => cargarAparte().catch(() => {})), { once: true });

const plantilla = selector => document.querySelector(`template[${selector}]`);
const panelDe = nombre => plantilla(`data-panel="${nombre}"`)?.content.cloneNode(true) ?? null;
const conGenero = nombre => nombre === 'wins' || nombre === 'ranking';
const panelActual = () => viewPage(vista, genero, periodo);

// En las páginas con género, el panel de la página viaja a la vista y el del otro, en su plantilla.
if (conGenero(vista) && !plantilla(`data-panel="${panelActual()}"`)) {
  const propia = document.createElement('template');
  propia.dataset.panel = panelActual();
  propia.dataset.aparte = '';
  propia.innerHTML = panel.innerHTML;
  document.querySelector('.site-footer').before(propia);
}

// Filtros de carretera, los de Hoy y Calendario: una sola selección para Carretera y Victorias,
// que solo muestra el nivel.
const filtrosRuta = loadRoadFilters();

// Victorias: temporada, corredores o equipos y filas a la vista. El historial lo guarda para volver
// de una ficha a la misma lista.
const winsSeasonInicial = Number(main.dataset.winsSeason) || WINS_SEASONS[0];
const winsDePartida = () => newWinsState(winsSeasonInicial);
let victorias = history.state?.victorias ?? winsDePartida();
let temporadaVictoriasElegida = Boolean(history.state?.victorias);
const filasVictorias = new Map();
async function leerVictorias(temporada) {
  if (!filasVictorias.has(temporada)) {
    const respuesta = await fetch(`/f/resultados-${lang}/victorias-${temporada}.json`, { cache: 'no-cache' });
    if (!respuesta.ok) throw new Error(`Victorias: ${respuesta.status}`);
    filasVictorias.set(temporada, await respuesta.json());
  }
}
const victoriasDePartida = () => JSON.stringify(victorias) === JSON.stringify(winsDePartida());
const htmlVictorias = () => winsBodyHtml(filasVictorias.get(victorias.season) ?? null, { gender: genero, state: victorias, levels: filtrosRuta.level, isEn: lang === 'en' });

// Con las filas ya leídas pinta al momento. Mientras llegan, la vista de partida sin filtros es la
// del servidor; en las demás, los botones ya elegidos.
async function mostrarVictorias({ esperar = false } = {}) {
  const { season } = victorias;
  if (!filasVictorias.has(season)) {
    const servidor = victoriasDePartida() && !filtersActive(WINS_FILTER_GROUPS, filtrosRuta) && panelDe(panelActual());
    if (servidor) panel.replaceChildren(servidor);
    else if (!esperar) patchHtml(panel, htmlVictorias());
    try { await leerVictorias(season); } catch (error) {
      console.error('[resultados] victorias', error);
      if (vista === 'wins' && !servidor && !esperar) panel.querySelector('.startlist-empty')?.replaceChildren(main.dataset.error);
      return;
    }
    if (vista !== 'wins' || victorias.season !== season) return;
  }
  const respaldo = !temporadaVictoriasElegida && fallbackWinsSeason(season, filasVictorias.get(season));
  if (respaldo) {
    victorias = { ...victorias, season: respaldo };
    return mostrarVictorias({ esperar });
  }
  patchHtml(panel, htmlVictorias());
}

// <head> y h1 de la página `nueva`: lo que lee un buscador al llegar a su URL.
function ponerCabeza(nueva) {
  const datos = paginas[nueva];
  if (!datos) return;
  // El del <head> publicado, también si la página se sirve con www.
  const origen = new URL(document.querySelector('link[rel="canonical"]').href).origin;
  document.title = datos.title;
  const poner = (selector, atributo, valor) => document.head.querySelector(selector)?.setAttribute(atributo, valor);
  poner('meta[name="description"]', 'content', datos.description);
  poner('link[rel="canonical"]', 'href', origen + datos.path);
  poner('link[hreflang="es"]', 'href', origen + datos.es);
  poner('link[hreflang="en"]', 'href', origen + datos.en);
  poner('link[hreflang="x-default"]', 'href', origen + datos.es);
  poner('meta[property="og:title"]', 'content', datos.title);
  poner('meta[property="og:description"]', 'content', datos.description);
  poner('meta[property="og:url"]', 'content', origen + datos.path);
  poner('meta[name="twitter:title"]', 'content', datos.title);
  poner('meta[name="twitter:description"]', 'content', datos.description);
  const h1 = main.querySelector('.feed-hero > h1');
  if (h1) h1.textContent = datos.h1;
}

// URL de la vista visible. La portada (/resultados/) puede mostrar Ciclocross o Carretera: el
// estado del historial guarda la vista para volver a ella con «atrás». `victorias`, solo si no es
// la de partida: el script previo al primer pintado espera entonces a sus datos.
const estadoActual = () => ({ vista, genero, periodo, ...(vista === 'wins' && !victoriasDePartida() ? { victorias } : {}) });
function irA(nueva) {
  const cambiaUrl = nueva !== pagina;
  pagina = nueva;
  const previo = history.state;
  if (cambiaUrl || previo?.vista !== vista || previo?.genero !== genero || previo?.periodo !== periodo) history.pushState(estadoActual(), '', paginas[nueva].path);
  ponerCabeza(nueva);
  if (cambiaUrl && window.gtag) window.gtag('event', 'page_view', { page_location: window.gaLocation?.() ?? location.href, page_title: document.title });
}
history.replaceState(estadoActual(), '', location.href);

// Panel de Victorias o del ránking con el género y el periodo en curso.
async function mostrarConGenero() {
  const pedido = panelActual();
  panel.dataset.genero = genero;
  panel.dataset.periodo = periodo;
  if (vista === 'wins') { await mostrarVictorias(); return; }
  if (!plantilla(`data-panel="${pedido}"`)) {
    try { await cargarAparte(); } catch { return; }
    if (panelActual() !== pedido) return;
  }
  panel.replaceChildren(panelDe(pedido));
  bindRankingRows(panel);
}

addEventListener('popstate', ({ state }) => {
  const nueva = feedPageFromPath(location.pathname);
  if (!nueva) return;
  pagina = nueva;
  const destino = state?.vista || pageView(nueva);
  genero = state?.genero || pageGender(nueva);
  periodo = state?.periodo || pagePeriod(nueva);
  victorias = state?.victorias ?? winsDePartida();
  temporadaVictoriasElegida = Boolean(state?.victorias);
  if (destino !== vista) mostrar(destino);
  else if (conGenero(vista)) mostrarConGenero();
  ponerCabeza(nueva);
});

function colocar() {
  aplicarFiltros(main, panel, vista);
  if (vista === 'latest') packFeaturedEntries(main);
  else if (vista === 'cx') packCxDays(main);
}

function pintarPestanas() {
  const actual = main.querySelector('.feed-hero > .feed-view-switch');
  const nueva = plantilla(`data-pestanas="${vista}-${roadPinned() ? 1 : 0}"`);
  if (actual && nueva) actual.replaceWith(nueva.content.cloneNode(true));
}

function mostrar(nombre) {
  if (nombre === vista) return;
  const fragmento = document.createDocumentFragment();
  fragmento.append(...panel.childNodes);
  guardadas.set(vista, fragmento);
  vista = nombre;
  panel.dataset.view = nombre;
  pintarPestanas();
  aplicarFiltros(main, panel, nombre);
  if (conGenero(nombre)) {
    // Lo anterior sigue a la vista si el panel nuevo aún no ha llegado.
    if (nombre === 'ranking' && !plantilla(`data-panel="${panelActual()}"`)) panel.append(fragmento.cloneNode(true));
    mostrarConGenero();
    return;
  }
  delete panel.dataset.genero;
  delete panel.dataset.periodo;
  panel.replaceChildren(guardadas.get(nombre) ?? panelDe(nombre) ?? '');
  colocar();
}

// Días de `carpeta` entre dos fechas, del más reciente al más antiguo.
async function diasEntre(carpeta, inicio, fin) {
  const claves = [];
  for (let mes = fin.slice(0, 7); mes >= inicio.slice(0, 7);) {
    claves.push(mes);
    const [a, m] = mes.split('-').map(Number);
    mes = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
  }
  const dias = [];
  for (const mes of claves) {
    const ruta = `/f/resultados-${lang}/${carpeta}/${mes}.html`;
    if (!archivos.has(ruta)) {
      const respuesta = await fetch(ruta, { cache: 'no-cache' });
      if (!respuesta.ok && respuesta.status !== 404) throw new Error(`${ruta}: ${respuesta.status}`);
      const contenedor = document.createElement('template');
      contenedor.innerHTML = respuesta.ok ? await respuesta.text() : '';
      archivos.set(ruta, contenedor);
    }
    for (const dia of archivos.get(ruta).content.querySelectorAll('template[data-dk]')) {
      if (dia.dataset.dk >= inicio && dia.dataset.dk <= fin) dias.push(dia);
    }
  }
  return dias.sort((a, b) => b.dataset.dk.localeCompare(a.dataset.dk));
}

// Días leídos de los archivos por mes. El panel puede traer ya, de reserva, días de ese tramo con
// solo algunas filas (las de otros filtros): se sustituyen por el día completo, en su sitio.
function insertarDias(boton, dias) {
  const envoltura = boton.closest('.feed-more-wrap');
  for (const dia of dias) {
    const dk = dia.dataset.dk;
    panel.querySelectorAll(`.feed-day[data-dk="${dk}"]`).forEach(nodo => nodo.remove());
    const contenido = dia.content.cloneNode(true);
    for (const bloque of contenido.querySelectorAll('.feed-day')) bloque.dataset.anterior = '';
    const anterior = [...panel.querySelectorAll(':scope > .feed-day[data-dk]')].find(nodo => nodo.dataset.dk < dk);
    (anterior || envoltura).before(contenido);
  }
}

async function cargarMas(boton, siguiente) {
  boton.disabled = true;
  boton.setAttribute('aria-busy', 'true');
  boton.textContent = main.dataset.cargando;
  const envoltura = boton.closest('.feed-more-wrap');
  envoltura.querySelector('.res-update-note')?.remove();
  try {
    await siguiente();
  } catch (error) {
    console.error('[resultados] cargar más', error);
    const nota = document.createElement('div');
    nota.className = 'res-update-note';
    nota.setAttribute('role', 'status');
    nota.textContent = main.dataset.error;
    envoltura.append(nota);
  } finally {
    boton.disabled = false;
    boton.setAttribute('aria-busy', 'false');
    boton.textContent = main.dataset.mas;
  }
}

// «Cargar más» sigue desde el inicio de lo que se ve, que con filtros puede ser anterior a la
// ventana (al menos 15 días con resultados; cliente/filtros-resultados.js).
const masCarretera = boton => cargarMas(boton, async () => {
  const tramo = previousResultsWindow(main.dataset.inicio || desde);
  if (!tramo) return;
  insertarDias(boton, await diasEntre('dias', tramo.fromKey, tramo.toKey));
  desde = tramo.fromKey;
  main.dataset.desde = desde;
  if (desde <= RESULTS_SEASON_START) boton.closest('.feed-more-wrap').remove();
  colocar();
});

const masCiclocross = boton => cargarMas(boton, async () => {
  const visible = main.dataset.cxInicio || cxDesde;
  const inicio = sumarDias(visible, -CX_VENTANA);
  const dias = await diasEntre('cx', inicio, sumarDias(visible, -1));
  if (dias.length) panel.querySelector(':scope > .startlist-empty')?.remove();
  insertarDias(boton, dias);
  cxDesde = inicio;
  main.dataset.cxDesde = cxDesde;
  if (cxDesde <= main.dataset.cxPrimera) boton.closest('.feed-more-wrap').remove();
  colocar();
});

main.addEventListener('click', evento => {
  const objetivo = evento.target;
  if (objetivo.closest('button.discipline-switch__pin')) {
    setRoadPinned(!roadPinned());
    pintarPestanas();
    (main.querySelector('button.discipline-switch__pin') || main.querySelector('[data-results-view="latest"]'))?.focus();
    return;
  }
  // Enlaces de vista y de género: sin recargar, salvo para abrirlos en otra pestaña.
  const nuevaVentana = evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey;
  const pestana = objetivo.closest('[data-results-view]');
  if (pestana) {
    if (nuevaVentana) return;
    evento.preventDefault();
    mostrar(pestana.dataset.resultsView);
    irA(panelActual());
    return;
  }
  const { rankingGender, rankingPeriod } = objetivo.closest('[data-ranking-gender],[data-ranking-period]')?.dataset || {};
  if (rankingGender || rankingPeriod) {
    if (nuevaVentana) return;
    evento.preventDefault();
    const previo = panelActual();
    genero = rankingGender || genero;
    periodo = rankingPeriod || periodo;
    if (panelActual() !== previo) mostrarConGenero();
    irA(panelActual());
    return;
  }
  const nuevas = vista === 'wins' && winsStateAfter(objetivo, victorias);
  if (nuevas) {
    if (nuevas.season !== victorias.season) temporadaVictoriasElegida = true;
    victorias = nuevas;
    mostrarVictorias();
    history.replaceState(estadoActual(), '', location.href);
    return;
  }
  const mas = objetivo.closest('#feedMoreBtn');
  if (mas) { masCarretera(mas); return; }
  const masCx = objetivo.closest('#cxMoreBtn');
  if (masCx) masCiclocross(masCx);
});

// Versión nueva: plantillas nuevas y la vista visible parcheada, con los días ya cargados.
let comprobando = false;
async function comprobar() {
  if (document.hidden || comprobando) return;
  comprobando = true;
  try {
    const respuesta = await fetch(`/v/${clave}.txt`, { cache: 'no-cache' });
    if (!respuesta.ok) return;
    const version = (await respuesta.text()).trim();
    if (version === metaVersion.content) return;
    const pagina = await fetch(location.pathname, { cache: 'no-cache' });
    if (!pagina.ok) return;
    aparte = null;
    await cargarAparte();
    filasVictorias.clear();
    if (vista === 'wins') await leerVictorias(victorias.season);
    const nuevo = new DOMParser().parseFromString(await pagina.text(), 'text/html');
    const nuevoMain = nuevo.getElementById('resultsContent');
    const nuevoPanel = nuevo.getElementById('resultsFeedPanel');
    const mismoDia = nuevoMain.dataset.hoy === main.dataset.hoy;
    document.querySelectorAll('template[data-panel]:not([data-aparte]),template[data-pestanas]').forEach(nodo => nodo.remove());
    const pie = document.querySelector('.site-footer');
    nuevo.querySelectorAll('template[data-panel]:not([data-aparte]),template[data-pestanas]').forEach(nodo => pie.before(document.adoptNode(nodo)));
    const nuevasPaginas = nuevo.getElementById('feedPages');
    if (nuevasPaginas) {
      paginas = JSON.parse(nuevasPaginas.textContent);
      document.getElementById('feedPages').textContent = nuevasPaginas.textContent;
      ponerCabeza(pagina);
    }
    if (nuevoPanel.dataset.view !== vista && !conGenero(nuevoPanel.dataset.view)) {
      const inicial = document.createElement('template');
      inicial.dataset.panel = nuevoPanel.dataset.view;
      inicial.innerHTML = nuevoPanel.innerHTML;
      pie.before(inicial);
    }
    // La vista inicial llega en el panel de la página; las demás, en sus plantillas.
    const contenidoDe = nombre => {
      if (nombre === 'wins') return htmlVictorias();
      if (nombre === nuevoPanel.dataset.view && !conGenero(nombre)) return nuevoPanel.innerHTML;
      const fuente = plantilla(`data-panel="${nombre === 'ranking' ? panelActual() : nombre}"`);
      if (!fuente) return '';
      const caja = document.createElement('div');
      caja.append(fuente.content.cloneNode(true));
      return caja.innerHTML;
    };
    const anterioresNodos = mismoDia ? [...panel.querySelectorAll(':scope > [data-anterior]')] : [];
    // Un día ya leído entero que el panel nuevo trae de reserva (solo con algunas filas) se queda
    // con la versión entera.
    const leidos = new Set(anterioresNodos.map(nodo => nodo.dataset.dk));
    const caja = document.createElement('template');
    caja.innerHTML = contenidoDe(vista);
    caja.content.querySelectorAll('.feed-day[data-dk]').forEach(nodo => { if (leidos.has(nodo.dataset.dk)) nodo.remove(); });
    const html = caja.innerHTML;
    const anteriores = anterioresNodos.map(nodo => nodo.outerHTML).join('');
    const corte = html.lastIndexOf('<div class="feed-more-wrap">');
    const conAnteriores = corte < 0 ? html + anteriores : html.slice(0, corte) + anteriores + html.slice(corte);
    guardadas.clear();
    patchHtml(panel, conAnteriores);
    // Días de reserva más antiguos que los ya leídos: cada día, en su sitio.
    const envoltura = panel.querySelector(':scope > .feed-more-wrap');
    [...panel.querySelectorAll(':scope > .feed-day[data-dk]')].sort((a, b) => b.dataset.dk.localeCompare(a.dataset.dk))
      .forEach(nodo => (envoltura ? envoltura.before(nodo) : panel.append(nodo)));
    if (!mismoDia) { desde = nuevoMain.dataset.desde; cxDesde = nuevoMain.dataset.cxDesde; }
    for (const atributo of ['publicada', 'hoy', 'desde', 'cxDesde', 'cxPrimera']) main.dataset[atributo] = nuevoMain.dataset[atributo];
    metaVersion.content = version;
    archivos.clear();
    if (vista === 'ranking') bindRankingRows(panel);
    colocar();
  } catch { /* Sin red: se conserva lo visible hasta la siguiente comprobación. */ } finally {
    comprobando = false;
  }
}

if (vista === 'ranking') bindRankingRows(panel);

let marco = 0;
const recolocar = () => { cancelAnimationFrame(marco); marco = requestAnimationFrame(colocar); };
addEventListener('resize', recolocar);
document.fonts?.ready.then(recolocar);
setInterval(comprobar, COMPROBACION_MS);
document.addEventListener('visibilitychange', comprobar);
// «Filtros»: la selección de Hoy y Calendario, que el menú guarda; las filas se filtran
// leyéndola de nuevo (cliente/filtros-resultados.js). Las etiquetas en inglés esperan a su
// diccionario.
initI18n().then(async () => {
  const cxGrupos = cxFilterGroups(lang);
  const menus = [
    { idPrefix: 'resultsRoadFilter', groups: ROAD_FILTER_GROUPS, filtros: filtrosRuta, guardar: [ROAD_FILTERS_KEY, ROAD_FILTER_GROUPS] },
    { idPrefix: 'resultsWinsFilter', groups: WINS_FILTER_GROUPS, filtros: filtrosRuta, guardar: [ROAD_FILTERS_KEY, ROAD_FILTER_GROUPS] },
    { idPrefix: 'resultsCxFilter', groups: cxGrupos, filtros: loadCxFilters(cxGrupos), guardar: [CX_FILTERS_KEY, cxGrupos] },
  ];
  bindMenuButtons();
  for (const menu of menus) {
    menu.render = bindFilterMenu(main, {
      idPrefix: menu.idPrefix, groups: menu.groups, activeClass: 'agenda-filter-btn--active',
      clearLabel: filterLabels().clearLabel, getFilters: () => menu.filtros, setFilters: filtros => Object.assign(menu.filtros, filtros), patch: patchHtml,
      onChange: () => {
        saveFilters(...menu.guardar, menu.filtros);
        menus.filter(otro => otro !== menu && otro.filtros === menu.filtros).forEach(otro => otro.render());
        if (vista === 'wins') mostrarVictorias();
        colocar();
      },
    }).render;
    menu.render();
  }
  // Victorias con un filtro o una temporada guardados: sus datos, antes de enseñar la lista.
  if (vista === 'wins') await mostrarVictorias({ esperar: true });
  // La chincheta de la 5.2.3 ya está convertida: la lista se pinta con su selección.
  panel.style.visibility = '';
  colocar();
});

if (window.gtag) window.gtag('event', 'page_view', { page_location: window.gaLocation?.() ?? location.href, page_title: document.title });

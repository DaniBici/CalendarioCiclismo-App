// Portada de resultados pintada en el servidor con el HTML y las lecturas del navegador
// (js/resultados-feed-html.js, js/services/result-feed-entries.js). Depende de la hora:
// se vuelve a pintar cada minuto y solo se publica si cambia.
//
// Una página por vista (Últimos resultados, Ciclocross, Victorias y el ránking UCI, anual y del
// trienio, de cada género; js/results/feed-pages.js). Cada una lleva su vista y, en plantillas, las
// demás: cambiar de pestaña no espera a la red y la isla cambia la URL. «Cargar más» lee los días de
// archivos por mes, y Victorias, sus filas de un archivo por temporada para filtrarlas en el navegador.
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clienteEstatico } from './cliente/cliente-estatico.js';
import { RESERVA_ANDROID } from './reserva-android.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const load = file => import(pathToFileURL(join(ROOT, file)).href);
const hoyLocal = (ahora = new Date()) => `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
const CX_VENTANA = 14;
const sumarDias = (clave, dias) => { const d = new Date(`${clave}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10); };
const mesDe = clave => clave.slice(0, 7);
const finDeMes = mes => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
const firma = valor => createHash('sha1').update(JSON.stringify(valor)).digest('hex');
const attr = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Cada combinación de filtros: en cada grupo, cualquier subconjunto no vacío de sus opciones.
function combinaciones(grupos) {
  let salida = [{}];
  for (const grupo of grupos) {
    const valores = grupo.options.map(opcion => opcion.value);
    const subconjuntos = Array.from({ length: (1 << valores.length) - 1 }, (_, mascara) => new Set(valores.filter((__, i) => (mascara + 1) & (1 << i))));
    salida = salida.flatMap(combinacion => subconjuntos.map(subconjunto => ({ ...combinacion, [grupo.key]: subconjunto })));
  }
  return salida;
}

// Lo que el panel publica: con cualquier combinación de filtros se ven al menos 15 días
// (resultsStartKey). `visibles`, lo que se ve sin filtros; `filas`, también las de reserva para
// las demás combinaciones, que llegan ocultas y muestra el script previo al primer pintado
// (cliente/filtros-resultados.js).
function conReserva(entradas, desde, grupos, pasa, resultsStartKey) {
  const incluidas = new Set();
  let visibles = null;
  for (const filtros of combinaciones(grupos)) {
    const coinciden = entradas.filter(entrada => pasa(entrada, filtros));
    const inicio = resultsStartKey(coinciden.map(entrada => entrada.date), desde);
    const corte = coinciden.filter(entrada => entrada.date >= inicio);
    corte.forEach(entrada => incluidas.add(entrada));
    if (grupos.every(grupo => filtros[grupo.key].size === grupo.options.length)) visibles = new Set(corte);
  }
  const filas = entradas.filter(entrada => incluidas.has(entrada));
  return { filas, visibles, ocultas: new Set(filas.filter(entrada => !visibles.has(entrada))) };
}

function meses(desde, hasta) {
  const salida = [];
  let [a, m] = desde.split('-').map(Number);
  const [fa, fm] = hasta.split('-').map(Number);
  while (a < fa || (a === fa && m <= fm)) {
    salida.push(`${a}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { a++; m = 1; }
  }
  return salida;
}

// Último día con resultados hasta `hoy` (incluido); sin ninguno, `hoy`.
function ultimoDia(entradas, hoy) {
  let ultimo = '';
  for (const { date } of entradas) if (date && date <= hoy && date > ultimo) ultimo = date;
  return ultimo || hoy;
}

export async function crearFamiliaResultados({ lang, headerHtml, pie, huella }) {
  const { supabase } = await load('js/shared.js');
  const { fetchResultEntries } = await load('js/services/result-feed-entries.js');
  const H = await load('js/resultados-feed-html.js');
  const { cyclocrossAvailable, cyclocrossHome, seasonCalendarYear } = await load('js/services/today-season.js');
  const { FEED_PAGES, feedPageMeta, feedPagePath, pageGender, pagePeriod, pageView, viewPage } = await load('js/results/feed-pages.js');
  const { WINS_FILTER_GROUPS, WINS_SEASONS, compactWinRows, defaultWinsSeason, newWinsState, winsBodyHtml } = await load('js/results/wins.js');
  const { riderLinkUrl, teamLinkUrl } = await load('js/shared/urls.js');
  const { uciRankingSeasonYear } = await load('js/results/uci-team-ranking.js');
  const { feedPageHead } = await load('tools/site/results-views.mjs');
  // Temporada del ránking publicado; sin filas, la de la fecha.
  const temporadaRanking = (filas, hoy) => {
    const fila = filas.find(row => row.gender === 'male') || filas[0];
    return fila ? uciRankingSeasonYear(fila) : seasonCalendarYear(hoy);
  };
  const { RESULTS_SEASON_START, initialResultsFromKey, resultsStartKey } = await load('js/services/result-feed-pagination.js');
  const { cxResultEntries } = await load('js/cx/results-feed.js');
  const { cxSeason } = await load('js/cx/presentation.js');
  const { cxListedInAgenda, cxTournamentRounds } = await load('js/services/cx-data.js');
  const { resolveCxWinnerTeams } = await load('js/services/result-feed-context.js');
  const { filterMenuHtml, newFilters } = await load('js/components/filter-menu.js');
  const { ROAD_FILTER_GROUPS, cxFilterGroups, filterLabels, roadRaceMatches, cxRaceMatches } = await load('js/race-filters.js');

  const isEn = lang === 'en';
  const locale = isEn ? 'en-GB' : 'es-ES';
  // Entradas por mes: solo se recalculan los meses con clasificaciones o jornadas cambiadas.
  const porMes = new Map();

  async function entradasDe(datos, mes, hoy) {
    const sinFecha = datos.race_uci_stages.filter(fila => !fila.stageDate);
    const prefijo = `${mes}-`;
    const huellaMes = firma([
      datos.race_uci_stages.filter(fila => fila.stageDate?.startsWith(prefijo)),
      datos.race_days.filter(fila => fila.dateKey?.startsWith(prefijo)),
      sinFecha, datos.featured.filter(fila => fila.dateKey?.startsWith(prefijo)),
    ]);
    const previo = porMes.get(mes);
    if (previo?.huella === huellaMes) return previo.entradas;
    const fin = finDeMes(mes);
    const { entries } = await fetchResultEntries(`${mes}-01`, fin < hoy ? fin : hoy, isEn);
    porMes.set(mes, { huella: huellaMes, entradas: entries });
    return entries;
  }

  return async function componerResultados(item, activos) {
    const { feed, portada } = item.input;
    const hoy = hoyLocal();
    const original = { from: supabase.from, rpc: supabase.rpc };
    const cliente = clienteEstatico(async () => feed);
    supabase.from = cliente.from;
    supabase.rpc = cliente.rpc;
    const mesesFeed = meses(RESULTS_SEASON_START, hoy);
    const entradasPorMes = new Map();
    try {
      for (const mes of mesesFeed) entradasPorMes.set(mes, await entradasDe(feed, mes, hoy));
    } finally {
      supabase.from = original.from;
      supabase.rpc = original.rpc;
    }

    // Carretera: ventana inicial y, por mes, los días para «Cargar más». La
    // ventana cuenta 14 días desde el último día con resultados (como mucho,
    // hoy): un periodo sin carreras no deja la portada vacía.
    const todas = mesesFeed.toReversed().flatMap(mes => entradasPorMes.get(mes));
    const desde = initialResultsFromKey(ultimoDia(todas, hoy));
    const reservaRuta = conReserva(todas, desde, ROAD_FILTER_GROUPS, (entrada, filtros) => roadRaceMatches(entrada.race, filtros), resultsStartKey);
    const recientes = [...reservaRuta.visibles];
    const hayMas = desde > RESULTS_SEASON_START;
    const panelLatest = (reservaRuta.filas.length ? H.feedDaysHtml(reservaRuta.filas, isEn, locale, reservaRuta.ocultas) : H.feedEmptyHtml(isEn))
      + (hayMas ? H.feedMoreHtml('feedMoreBtn', isEn) : '');

    // Ciclocross: la temporada en curso, leída como la agenda.
    const temporada = cxSeason();
    const destacadas = new Set(portada.featured.map(fila => fila.cxRaceId));
    const filasCx = portada.agenda.filter(race => race.seasonKey === temporada && cxListedInAgenda(race, lang)).map(race => ({ ...race, featured: destacadas.has(race.id) }));
    const rondas = cxTournamentRounds(portada.rondas.filter(race => race.seasonKey === temporada), temporada, portada.rondas_externas?.[temporada]);
    const entradasCx = cxResultEntries(filasCx);
    // Equipo del ganador de cada categoría, como `cxTeams` de js/resultados-feed.js: cx_results rank 1.
    const equiposCx = await resolveCxWinnerTeams(cliente, entradasCx, isEn);
    const cxTab = cyclocrossHome(hoy);
    const cxDesde = sumarDias(ultimoDia(entradasCx, hoy), -(CX_VENTANA - 1));
    const gruposCx = cxFilterGroups(lang);
    const reservaCx = conReserva(entradasCx, cxDesde, gruposCx, (entrada, filtros) => cxRaceMatches(entrada.race, filtros, gruposCx), resultsStartKey);
    const visiblesCx = [...reservaCx.visibles];
    const panelCx = (reservaCx.filas.length ? H.cxDaysHtml(reservaCx.filas, rondas, isEn, locale, equiposCx, reservaCx.ocultas) : H.cxEmptyHtml(entradasCx.length > 0, isEn))
      + (entradasCx.some(entrada => entrada.date < cxDesde) ? H.feedMoreHtml('cxMoreBtn', isEn) : '');

    // Una página por vista (js/results/feed-pages.js), todas con las mismas plantillas: cambiar de
    // pestaña no espera a la red. Ciclocross va primera mientras la home es Ciclocross y segunda,
    // tras Carretera, mientras está disponible; del primer lunes de marzo al tercer lunes de
    // agosto solo figura en su propia página.
    const vistasDe = pagina => H.feedViews(cxTab, cyclocrossAvailable(hoy) || pagina === 'cx');
    const temporadas = { cxSeason: temporada, rankingSeason: temporadaRanking(feed.uci_team_rankings, hoy) };
    const metas = Object.fromEntries(FEED_PAGES.map(pagina => [pagina, { ...feedPageMeta(pagina, lang, temporadas),
      path: feedPagePath(pagina, lang), es: feedPagePath(pagina, 'es'), en: feedPagePath(pagina, 'en') }]));
    const paneles = { latest: panelLatest, cx: panelCx };
    // Victorias de cada temporada: el servidor pinta la vista de partida y la isla el resto.
    const victorias = Object.fromEntries(WINS_SEASONS.map(anio => [anio, compactWinRows(
      feed.victorias.filter(fila => fila.season === anio), fila => (fila.entity === 'team' ? teamLinkUrl(fila.id) : riderLinkUrl(fila.id)))]));
    // Victorias y los ránkings pesan más que el resto de la página: fuera de la suya van aparte y se
    // traen sin esperar a usarlos. Cada panel lleva el nombre de su página.
    const winsSeasonInicial = defaultWinsSeason(victorias);
    const aparte = {};
    for (const genero of ['male', 'female']) {
      aparte[viewPage('wins', genero)] = winsBodyHtml(victorias[winsSeasonInicial], { gender: genero, state: newWinsState(winsSeasonInicial), isEn });
      aparte[viewPage('ranking', genero)] = H.rankingBodyHtml(feed.uci_team_rankings, genero, isEn);
      aparte[viewPage('ranking', genero, 'triennial')] = H.rankingBodyHtml(feed.uci_team_triennial_rankings, genero, isEn, 'triennial');
    }
    const plantillaAparte = pagina => `<template data-panel="${pagina}" data-aparte>${aparte[pagina]}</template>`;
    const version = huella(JSON.stringify({ paneles, aparte, victorias, metas, cxTab }));

    const archivos = { [`f/resultados-${lang}/aparte.html`]: Object.keys(aparte).map(plantillaAparte).join('') };
    for (const anio of WINS_SEASONS) archivos[`f/resultados-${lang}/victorias-${anio}.json`] = JSON.stringify(victorias[anio]);
    for (const mes of mesesFeed) {
      const dias = new Map();
      for (const entrada of entradasPorMes.get(mes)) (dias.get(entrada.date) || dias.set(entrada.date, []).get(entrada.date)).push(entrada);
      archivos[`f/resultados-${lang}/dias/${mes}.html`] = [...dias].map(([dia, filas]) => `<template data-dk="${dia}">${H.feedDaysHtml(filas, isEn, locale)}</template>`).join('');
    }
    const diasCx = new Map();
    for (const entrada of entradasCx) (diasCx.get(entrada.date) || diasCx.set(entrada.date, []).get(entrada.date)).push(entrada);
    const porMesCx = new Map();
    for (const [dia, filas] of diasCx) {
      const mes = mesDe(dia);
      porMesCx.set(mes, `${porMesCx.get(mes) || ''}<template data-dk="${dia}">${H.cxDaysHtml(filas, rondas, isEn, locale, equiposCx)}</template>`);
    }
    for (const [mes, html] of porMesCx) archivos[`f/resultados-${lang}/cx/${mes}.html`] = html;

    const shell = activos.resultados.paginas[lang];
    const cabecera = `<header class="site-header" id="siteHeader">${headerHtml({ lang, hasBack: false, active: 'results' })}</header>`;
    const datosPaginas = `<script type="application/json" id="feedPages">${JSON.stringify(metas).replace(/</g, '\\u003c')}</script>`;

    return FEED_PAGES.map((pagina, indice) => {
      // La portada abre en la primera vista: Ciclocross mientras la home es Ciclocross, salvo con
      // Carretera fijada (cliente/pre-pintado-resultados.js), y Carretera el resto del año.
      const vistas = vistasDe(pagina);
      const inicial = pagina === 'latest' ? vistas[0] : pageView(pagina);
      const genero = pageGender(pagina);
      const periodo = pagePeriod(pagina);
      const pestanas = activa => H.feedTabsHtml({ views: vistas, activeView: activa, pinnable: cxTab, pinned: false, isEn });
      const plantillas = [
        ...vistas.flatMap(vista => [false, true].map(fijada =>
          `<template data-pestanas="${vista}-${fijada ? 1 : 0}">${H.feedTabsHtml({ views: vistas, activeView: vista, pinnable: cxTab, pinned: fijada, isEn })}</template>`)),
        ...vistas.filter(vista => paneles[vista] !== undefined && vista !== inicial).map(vista => `<template data-panel="${vista}">${paneles[vista]}</template>`),
        ...(aparte[pagina] ? [plantillaAparte(viewPage(inicial, genero === 'male' ? 'female' : 'male', periodo))] : []),
      ].join('');
      const panelInicial = aparte[pagina] ?? paneles[inicial];

      // «Filtros» de cada vista con todo marcado; el script previo al primer pintado muestra el de
      // la vista y aplica la selección guardada (cliente/filtros-resultados.js).
      const menuFiltros = (vista, idPrefix, grupos) => `<div class="agenda-filter-slot feed-filter-slot" data-filtros="${vista}"${vista === inicial ? '' : ' hidden'}>`
        + `${filterMenuHtml(grupos, newFilters(grupos), { idPrefix, activeClass: 'agenda-filter-btn--active', ...filterLabels(), buttonClass: 'agenda-filter-btn' })}</div>`;
      const filtros = menuFiltros('latest', 'resultsRoadFilter', ROAD_FILTER_GROUPS) + menuFiltros('wins', 'resultsWinsFilter', WINS_FILTER_GROUPS)
        + (vistas.includes('cx') ? menuFiltros('cx', 'resultsCxFilter', gruposCx) : '');
      const contenido = `${H.feedHeroHtml(pestanas(inicial) + filtros, metas[pagina].h1)}\n      <div id="resultsFeedPanel" data-view="${inicial}"${aparte[pagina] ? ` data-genero="${genero}" data-periodo="${periodo}"` : ''}>${panelInicial}</div>`;

      const clave = `resultados-${lang}/${pagina === 'latest' ? 'feed' : pagina}`;
      const head = feedPageHead(shell.head, pagina, lang, temporadas).replace('</head>', `<style>#resultsContent[data-fijada] #resultsFeedPanel{visibility:hidden}@media(min-width:761px){#resultsContent:not([data-colocado]) #resultsFeedPanel{visibility:hidden}}</style><noscript><style>#resultsContent #resultsFeedPanel{visibility:visible!important}</style></noscript><meta name="cc:clave" content="${clave}"><meta name="cc:v" content="${version}"></head>`);
      const atributos = `id="resultsContent" data-publicada="${version}" data-hoy="${hoy}" data-lang="${lang}" data-pagina="${pagina}"${pagina === 'latest' ? ' data-portada' : ''}`
        + ` data-desde="${desde}" data-cx-desde="${cxDesde}" data-cx-primera="${attr(entradasCx.at(-1)?.date || '')}" data-wins-season="${winsSeasonInicial}"`
        + ` data-filtro-vacio="${attr(isEn ? 'No results with these filters in this period.' : 'No hay resultados con estos filtros en este periodo.')}"`
        + ` data-mas="${attr(isEn ? 'Load more results' : 'Cargar más resultados')}" data-cargando="${attr(isEn ? 'Loading…' : 'Cargando…')}"`
        + ` data-error="${attr(isEn ? 'Unable to load more results. Try again.' : 'No se pudieron cargar más resultados. Inténtalo de nuevo.')}"`;
      const html = `${head}<body>\n${RESERVA_ANDROID}\n${cabecera}\n<main ${atributos}>${contenido}<script>${activos.resultados.prePintado}</script></main>\n`
        + `${plantillas}${datosPaginas}<script>ccMontarFijada()</script>\n${pie()}\n<script defer src="${activos.clasicos}"></script>\n<script type="module" src="${activos.resultados.isla}"></script>\n</body>\n</html>\n`;
      return {
        slug: pagina === 'latest' ? 'feed' : pagina, clave, version, pagina: html, raceId: null, dayId: 'feed', fragmento: null, datos: null,
        ruta: metas[pagina].path.replace(/^\/|\/$/g, ''), archivos: indice === 0 ? archivos : {}, filas: recientes.length, filasCx: visiblesCx.length,
      };
    });
  };
}

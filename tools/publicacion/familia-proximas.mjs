// Próximas carreras pintadas en el servidor, con las funciones que usa js/proximas.js: `/`,
// `/proximas/`, `/ciclocross/` y `/carretera/`, y sus equivalentes en inglés. Dependen de la hora
// (cuenta atrás, «Hoy»): el HTML corresponde al día de la zona del proceso y se vuelve a pintar
// cada minuto con la portada. Solo se publica si cambia. docs/plans/proximas-carreras-home.md.
//
// Las pinta `componerPortada` (familia-portada.mjs) para los destinos `prox-*`. `/` es Próximas
// mientras no se fije CC_PORTADA=hoy: en enero, con la temporada de carretera, ese interruptor
// manual deja `/` a Hoy de carretera (familia-hoy.mjs) sin tocar el resto.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const load = file => import(pathToFileURL(join(ROOT, file)).href);
const pad = valor => String(valor).padStart(2, '0');
const hoyLocal = (ahora = new Date()) => `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`;

export const DESTINOS_PROXIMAS = ['prox-home', 'prox-hub', 'prox-cx', 'prox-road', 'prox-pcx', 'prox-proad'];
// Ruta de cada destino, en español e inglés.
const RUTAS = { 'prox-home': ['', 'en'], 'prox-hub': ['proximas', 'en/upcoming'], 'prox-cx': ['ciclocross', 'en/cyclocross'], 'prox-road': ['carretera', 'en/road'], 'prox-pcx': ['proximas/ciclocross', 'en/upcoming/cyclocross'], 'prox-proad': ['proximas/carretera', 'en/upcoming/road'] };

// SEO de `/ciclocross/`: el de la disciplina, distinto del de `/proximas/ciclocross/`.
const SEO_CICLOCROSS = {
  es: {
    title: 'Ciclocross: calendario, horarios y TV de las próximas carreras - Calendario Ciclismo App',
    desc: 'Calendario de ciclocross UCI 2026-27: próximas carreras con horarios por categoría, dorsales, libro de ruta, mapa y TV. Copa del Mundo, Superprestige, X2O y Copa de España.',
  },
  en: {
    title: 'Cyclocross: Calendar, Schedule and TV for Upcoming Races - Calendario Ciclismo App',
    desc: 'UCI cyclocross calendar 2026-27: upcoming races with schedules by category, startlists, technical guide, map and TV. World Cup, Superprestige, X2O and Spanish Cup.',
  },
};
const escAttr = texto => texto.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** Sustituye título y descripción (y sus copias para redes) del `<head>`. */
function conSeo(head, { title, desc }) {
  const atributo = (nombre, valor) => new RegExp(`(<meta (?:name|property)="${nombre}"[^>]*content=")[^"]*"`);
  return head
    .replace(/<title[^>]*>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(atributo('description'), (_, a) => `${a}${escAttr(desc)}"`)
    .replace(atributo('og:description'), (_, a) => `${a}${escAttr(desc)}"`)
    .replace(atributo('twitter:description'), (_, a) => `${a}${escAttr(desc)}"`)
    .replace(atributo('og:title'), (_, a) => `${a}${escAttr(title)}"`)
    .replace(atributo('twitter:title'), (_, a) => `${a}${escAttr(title)}"`);
}

/** El `<head>` de la home con la identidad propia de cada página (canonical, og:url y hreflang). */
function seoDeLaHome(headHome, headPropio) {
  let head = headHome;
  const propio = (patron, indice = 1) => patron.exec(headPropio)?.[indice];
  const cambiar = (patron, formar, valor) => { if (valor != null) head = head.replace(patron, (_, a, b) => formar(a, valor, b)); };
  cambiar(/(<link rel="canonical" href=")[^"]*(")/, (a, v, b) => `${a}${v}${b}`, propio(/<link rel="canonical" href="([^"]*)"/));
  cambiar(/(<meta property="og:url" content=")[^"]*(")/, (a, v, b) => `${a}${v}${b}`, propio(/<meta property="og:url" content="([^"]*)"/));
  for (const idioma of ['es', 'en', 'x-default']) {
    cambiar(new RegExp(`(<link rel="alternate" hreflang="${idioma}" href=")[^"]*(")`), (a, v, b) => `${a}${v}${b}`, propio(new RegExp(`<link rel="alternate" hreflang="${idioma}" href="([^"]*)"`)));
  }
  return head;
}

export async function crearFamiliaProximas({ lang, t, headerHtml, pie, huella, reservaAndroid, cintillo }) {
  const { cxSeason, cxEsc: esc } = await load('js/cx/presentation.js');
  const { cxTournamentRounds } = await load('js/services/cx-data.js');
  const { proximasCx } = await load('js/services/proximas.js');
  const { proximasRoad } = await load('js/services/proximas-road.js');
  const { proximasCxHtml } = await load('js/proximas-cx.js');
  const { proximasRoadHtml } = await load('js/proximas-road.js');
  const { disciplineSwitchHtml } = await load('js/components/discipline-switch.js');
  const { agendaDateLinkHtml, agendaDateTextHtml } = await load('js/shared.js');
  const { cyclocrossHome, homeIsToday } = await load('js/services/today-season.js');
  const { filterMenuHtml, newFilters } = await load('js/components/filter-menu.js');
  const { filterLabels } = await load('js/race-filters.js');
  const vista = await load('js/proximas-vista.js');
  const en = lang === 'en';

  return async function componerProximas(item, activos) {
    const { destino, input } = item;
    const hoy = hoyLocal();
    // `/` deja de ser Próximas desde el primer lunes de 2027 o con CC_PORTADA=hoy: la pinta Hoy de carretera.
    if (destino === 'prox-home' && (process.env.CC_PORTADA === 'hoy' || homeIsToday(hoy))) return [];
    // `/` y `/proximas/`: la disciplina de la temporada; las demás, la suya.
    const disciplina = ['prox-cx', 'prox-pcx'].includes(destino) ? 'cyclocross' : ['prox-road', 'prox-proad'].includes(destino) ? 'road' : (cyclocrossHome(hoy) ? 'cyclocross' : 'road');
    const cx = disciplina === 'cyclocross';
    const options = {
      lang, todayKey: hoy,
      // «Calendario completo»: en ciclocross, la agenda de Hoy de ciclocross; en carretera, Calendario.
      calendarHref: cx ? (en ? '/en/today/cyclocross/' : '/hoy/ciclocross/') : (en ? '/en/calendar/' : '/calendario/'),
      resultsHref: cx ? (en ? '/en/results/cyclocross/' : '/resultados/ciclocross/') : (en ? '/en/results/' : '/resultados/'),
    };
    let cuerpo, franja;
    if (cx) {
      const season = cxSeason();
      const filas = input.agenda.filter(race => race.seasonKey === season);
      franja = await cintillo({ ...input, cx_races: filas }, ['cx', 'road']);
      options.rounds = cxTournamentRounds(input.rondas.filter(race => race.seasonKey === season), season, input.rondas_externas?.[season]);
      cuerpo = proximasCxHtml(proximasCx(filas, hoy, lang), options);
    } else {
      cuerpo = proximasRoadHtml(proximasRoad(input.ruta || [], hoy), options);
      franja = await cintillo({ ...input, cx_races: [] }, ['road']);
    }
    const titulo = t(cx ? 'next.title' : 'next.titleRoad');
    const kind = cx ? 'cx' : 'road';
    const filtros = vista.proximasFiltros(kind, lang);
    // Menú «Filtros» con todo marcado: la selección guardada la aplica la isla (descarga los datos solo entonces).
    const menu = filterMenuHtml(filtros.groups, newFilters(filtros.groups), { ...vista.PROXIMAS_FILTER_MENU, ...filterLabels(), buttonClass: 'agenda-filter-btn' });
    const barra = `<section class="agenda-filters" aria-label="${esc(titulo)}"><div class="agenda-filters__inner">${disciplineSwitchHtml(disciplina, hoy, 'proximas')}`
      + `${(cx ? agendaDateTextHtml : agendaDateLinkHtml)(hoy)}<div class="agenda-filter-slot" id="proxFilterSlot">${menu}</div></div></section>`;
    // Con filtros guardados la lista publicada, sin filtrar, se oculta hasta que la isla pinta la filtrada (nunca más de 4 s).
    const esperaFiltros = `<script>try{if(localStorage.getItem(${JSON.stringify(filtros.storageKey)})){var b=document.getElementById('proxBody');b.style.visibility='hidden';var f=document.getElementById('proxFilterBtn');f&&f.classList.add('agenda-filter-btn--active');setTimeout(function(){b.style.visibility=''},4000)}}catch(e){}</script>`;
    const contenido = `<h2 class="sr-only">${esc(titulo)}</h2>${barra}<div id="proxBody">${cuerpo}</div>${esperaFiltros}`;
    const shell = activos.portada.paginas[`${lang}-${destino}`];
    const clave = `proximas-${lang}/${destino}`;
    const version = huella(contenido + franja);
    // `/` y `/carretera/` llevan el SEO por defecto, el de la home (título, descripción, redes, datos estructurados);
    // `/ciclocross/` y `/proximas/…` llevan el suyo. Cada página conserva su canonical, su og:url y sus hreflang.
    const deLaHome = ['prox-home', 'prox-road'].includes(destino);
    const base = deLaHome ? seoDeLaHome(activos.portada.paginas[`${lang}-prox-home`].head, shell.head)
      : destino === 'prox-cx' ? conSeo(shell.head, SEO_CICLOCROSS[lang]) : shell.head;
    const h1 = deLaHome ? activos.portada.paginas[`${lang}-prox-home`].h1 : shell.h1;
    // El `<head>` viene de la portada y precarga su isla: Próximas precarga la suya.
    // `/` y `/proximas/` se publican con la disciplina de la temporada (Ciclocross): con Carretera fijada con la chincheta, llevan a la página de carretera.
    const aRuta = cx && ['prox-home', 'prox-hub'].includes(destino)
      ? `<script>!function(){try{if(localStorage.getItem('cc_default_discipline')==='road')location.replace('${RUTAS['prox-road'][en ? 1 : 0].replace(/^/, '/')}/'+location.search)}catch(e){}}()</script>` : '';
    const head = base.replace(/<link rel="modulepreload"[^>]*>/g, `<link rel="modulepreload" fetchpriority="low" href="${activos.proximas.isla}">`).replace('</head>', `${aRuta}<meta name="cc:clave" content="${clave}"><meta name="cc:v" content="${version}"></head>`);
    const cabecera = `<header class="site-header" id="siteHeader">${headerHtml({ lang, hasBack: false, active: 'upcoming' }).replace('href="#main"', 'href="#proxContent"')}</header>`;
    const pagina = `${head}<body>\n${reservaAndroid}\n${cabecera}\n<div id="giroCountdown" class="giro-countdown"${franja ? '' : ' hidden'}>${franja}</div>\n${h1 || `<h1 class="sr-only">${esc(titulo)}</h1>`}`
      + `<main id="proxContent" class="prox" tabindex="-1" data-disciplina="${disciplina === 'cyclocross' ? 'cx' : 'road'}" data-publicada="${version}">${contenido}</main>\n${pie()}\n`
      + `<script defer src="${activos.clasicos}"></script>\n<script type="module" src="${activos.proximas.isla}"></script>\n</body>\n</html>\n`;
    return {
      slug: destino, clave, version, pagina, raceId: null, dayId: destino, fragmento: null, datos: null,
      ruta: RUTAS[destino][en ? 1 : 0], disciplina,
    };
  };
}

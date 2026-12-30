// Hoy de carretera (`/hoy/carretera/`, `/hoy/` y, en enero, `/`) pintado en el servidor: un documento por día de la ventana publicada, con las
// tarjetas que pinta el navegador (js/today-agenda-html.js). Zona, región y día del visitante se
// resuelven antes del primer pintado (cliente/pre-pintado-hoy.js); nginx sirve el del día con
// ?date=. Depende de la hora: se vuelve a pintar cada minuto y solo se publica si cambia.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { piezasBase } from './base-html.mjs';
import { RESERVA_ANDROID } from './reserva-android.mjs';
import { crearCintillo } from './cintillo.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const load = file => import(pathToFileURL(join(ROOT, file)).href);
const attr = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const pad = valor => String(valor).padStart(2, '0');
const hoyLocal = (ahora = new Date()) => `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`;
export const DUEÑO_HOY = 'hoy';

export async function crearFamiliaHoy({ lang, t, headerHtml, pie, huella, grupos, visiblePara }) {
  const { agendaDateLinkHtml } = await load('js/shared.js');
  const { agendaTodayButtonHtml } = await load('js/shared/agenda-date.js');
  const { agendaCardHtml, dateBarHtml, emptyDayHtml } = await load('js/today-agenda-html.js');
  const { agendaPlaceholders, findNextDayWithRaces, prepareAgendaDays } = await load('js/services/today-nav.js');
  const { sortAgenda } = await load('js/services/today-agenda-order.js');
  const { cyclocrossLanding, homeIsToday } = await load('js/services/today-season.js');
  const { isChampWeekFilterLock } = await load('js/campeonatos-config.js');
  const { disciplineSwitchHtml } = await load('js/components/discipline-switch.js');
  const cintillo = await crearCintillo();
  // Hoy de carretera vive en /hoy/carretera/; /hoy/ lo es fuera de la temporada de ciclocross y `/` lo es cuando
  // se fija CC_PORTADA=hoy (el cambio manual de enero).
  const dirRuta = lang === 'en' ? 'en/today/road' : 'hoy/carretera';
  const dirHoy = lang === 'en' ? 'en/today' : 'hoy';
  const dirRaiz = lang === 'en' ? 'en' : '';
  const BASE = grupos.find(grupo => grupo.clave === 'ES');

  // El resto de grupos de una jornada, agrupados por las emisiones y los vídeos que ven.
  function variantes(rd) {
    const todas = rd._allBroadcasts || [];
    const todos = rd._allVideos || [];
    const porEmisiones = new Map();
    for (const grupo of grupos) {
      if (grupo === BASE) continue;
      const broadcasts = todas.filter(b => visiblePara(b, grupo));
      const videos = todos.filter(v => visiblePara(v, grupo));
      const firma = `${broadcasts.map(b => b.id).join()}|${videos.map(v => v.id).join()}`;
      if (!porEmisiones.has(firma)) porEmisiones.set(firma, { claves: [], broadcasts, videos, blocked: todas.length > 0 && broadcasts.length === 0 });
      porEmisiones.get(firma).claves.push(grupo.clave);
    }
    return [...porEmisiones.values()];
  }

  function contenidoDia(dia, input, ahora) {
    const datos = input.dias[dia] || { rows: [], activas: [], featured: [] };
    const featured = new Map([[dia, new Set(datos.featured)]]);
    const { raceDays } = prepareAgendaDays(structuredClone(datos.rows), { dateKey: dia, featured, filterBroadcasts: lista => lista.filter(b => visiblePara(b, BASE)) });
    const placeholders = agendaPlaceholders(datos.activas, raceDays, dia);
    const items = [...raceDays, ...placeholders.map(ph => ({ _placeholder: true, _race: ph, _phRace: ph }))];
    if (items.length) {
      const orden = sortAgenda(items, 'level');
      return { dia, html: orden.map(item => agendaCardHtml(item, { agendaCat: 'all', agendaSort: 'level', variantes, now: ahora })).join('') };
    }
    // Sin carreras: como en el navegador, el siguiente día con carreras de ese año.
    const siguiente = findNextDayWithRaces(dia, null, input.anios[dia.slice(0, 4)] || []);
    if (siguiente && input.dias[siguiente]) return contenidoDia(siguiente, input, ahora);
    return siguiente ? null : { dia, html: emptyDayHtml(t('today.noRaces'), null) };
  }

  return async function componerHoy(item, activos) {
    const { input } = item;
    const ahora = Date.now();
    const hoy = hoyLocal();
    // Sitio base aún sin la página (código nuevo antes de reconstruirlo): la plantilla del código.
    const rutaBase = lang === 'en' ? 'en/today/road/index.html' : 'hoy/carretera/index.html';
    const fuente = readFileSync(existsSync(join(activos.base, rutaBase)) ? join(activos.base, rutaBase) : join(ROOT, rutaBase), 'utf8');
    const partes = piezasBase(fuente, { tema: activos.tema, fuente: activos.fuente, css: activos.hoy.css, isla: activos.hoy.isla });
    if (!partes) throw new Error('Hoy de carretera del sitio base sin la estructura esperada');
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(fuente.slice(fuente.indexOf('<main')))?.[1];
    const franja = await cintillo({ ...input.cintillo, cx_races: [] }, 'road');
    const conmutador = disciplineSwitchHtml('road', hoy);
    const cabecera = `<header class="site-header" id="siteHeader">${headerHtml({ lang, hasBack: false, active: 'today' }).replace('href="#main"', 'href="#raceList"')}</header>`;

    const documento = (slug, ruta, contenido) => {
      const version = huella(contenido.html + franja + contenido.dia + hoy);
      const entre = partes.entre
        .replace(/<div id="giroCountdown"[^>]*><\/div>/, () => `<div id="giroCountdown" class="giro-countdown"${franja ? '' : ' hidden'}>${franja}</div>`)
        .replace(/(<div class="date-bar" id="dateBar">)[\s\S]*?(<\/div>)/, (_, abre, cierra) => `${abre}${dateBarHtml(contenido.dia, hoy)}${cierra}`)
        .replace(/<(span|a) class="agenda-date" id="agendaDate"[^>]*><\/\1>/, () => agendaDateLinkHtml(contenido.dia, { id: 'agendaDate' }) + agendaTodayButtonHtml(t('today.todayBtn'), contenido.dia !== hoy, { id: 'agendaTodayBtn' }))
        .replace('<div class="agenda-filters__inner">', () => `<div class="agenda-filters__inner">${conmutador}`);
      const sirve = /^\d{4}-/.test(slug) ? slug : '';
      const atributos = ` class="race-list" id="raceList" tabindex="-1" data-dia="${attr(contenido.dia)}" data-sirve="${attr(sirve)}" data-hoy="${attr(hoy)}" data-dias="${attr(t('days.abbr').join())}"`;
      const pagina = `${partes.head.replace('</head>', `<meta name="cc:v" content="${version}"></head>`)}<body>\n${RESERVA_ANDROID}\n${partes.antes}${cabecera}\n${entre}\n`
        + `${h1 ? `<h1 class="sr-only">${h1}</h1>\n` : ''}<main${atributos}>${contenido.html}</main>\n<script>${activos.hoy.prePintado}</script>\n${pie()}\n`
        + `<script defer src="${activos.clasicos}"></script>\n<script type="module" src="${activos.hoy.isla}"></script>\n</body>\n</html>\n`;
      return { slug, clave: `hoy-${lang}/${slug}`, version, pagina, raceId: DUEÑO_HOY, dayId: slug, fragmento: null, datos: null, ruta };
    };

    // El mismo documento sale en /hoy/carretera/, /hoy/ y, en enero, en `/`: cada copia con su canonical y sus hreflang.
    const ORIGEN = 'https://calendariociclismo.app';
    const rutaHoySeo = lang === 'en' ? 'en/today/index.html' : 'hoy/index.html';
    const fuenteHoySeo = readFileSync(existsSync(join(activos.base, rutaHoySeo)) ? join(activos.base, rutaHoySeo) : join(ROOT, rutaHoySeo), 'utf8');
    const seoHoy = {
      title: /<title[^>]*>([^<]*)<\/title>/.exec(fuenteHoySeo)?.[1],
      desc: /<meta name="description"[^>]*content="([^"]*)"/.exec(fuenteHoySeo)?.[1],
    };
    const comoRuta = (doc, es, enRuta, seo = null) => {
      const propia = ORIGEN + (lang === 'en' ? enRuta : es);
      let pagina = doc.pagina
        .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${propia}$2`)
        .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${propia}$2`)
        .replace(/(<link rel="alternate" hreflang="es" href=")[^"]*(")/, `$1${ORIGEN + es}$2`)
        .replace(/(<link rel="alternate" hreflang="en" href=")[^"]*(")/, `$1${ORIGEN + enRuta}$2`)
        .replace(/(<link rel="alternate" hreflang="x-default" href=")[^"]*(")/, `$1${ORIGEN + es}$2`);
      if (seo?.title) {
        pagina = pagina
          .replace(/<title[^>]*>[^<]*<\/title>/, () => `<title>${seo.title}</title>`)
          .replace(/(<meta property="og:title"[^>]*content=")[^"]*(")/, (_, a, b) => `${a}${seo.title}${b}`)
          .replace(/(<meta name="twitter:title"[^>]*content=")[^"]*(")/, (_, a, b) => `${a}${seo.title}${b}`);
      }
      if (seo?.desc) {
        pagina = pagina
          .replace(/(<meta name="description"[^>]*content=")[^"]*(")/, (_, a, b) => `${a}${seo.desc}${b}`)
          .replace(/(<meta property="og:description"[^>]*content=")[^"]*(")/, (_, a, b) => `${a}${seo.desc}${b}`)
          .replace(/(<meta name="twitter:description"[^>]*content=")[^"]*(")/, (_, a, b) => `${a}${seo.desc}${b}`);
      }
      return { ...doc, pagina };
    };
    const salida = [];
    const fechas = input.solo ? input.solo.filter(dia => input.todas.includes(dia)) : input.todas;
    for (const dia of fechas) {
      // La semana de Campeonatos fuerza filtros: la resuelve el navegador, como hoy.
      if (isChampWeekFilterLock(dia)) continue;
      const contenido = contenidoDia(dia, input, ahora);
      if (contenido) salida.push(documento(dia, `f/hoy-${lang}/${dia}`, contenido));
    }
    if (!isChampWeekFilterLock(hoy)) {
      const contenido = contenidoDia(hoy, input, ahora);
      if (contenido) {
        salida.push(documento('hoy', `f/hoy-${lang}/hoy`, contenido));
        // Hoy de carretera siempre en /hoy/carretera/; en /hoy/ con la temporada de carretera; y en `/` solo con el
        // primer lunes de 2027 (`homeIsToday`) o con el interruptor CC_PORTADA=hoy.
        salida.push(documento('carretera', dirRuta, contenido));
        if (!cyclocrossLanding(hoy)) salida.push(comoRuta(documento('raiz', dirHoy, contenido), '/hoy/', '/en/today/', seoHoy));
        if (process.env.CC_PORTADA === 'hoy' || homeIsToday(hoy)) salida.push(comoRuta(documento('portada', dirRaiz, contenido), '/', '/en/'));
      }
    }
    return salida;
  };
}

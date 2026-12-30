// Calendario pintado en el servidor con el HTML y los filtros del navegador
// (js/temporada-html.js): la temporada del año por defecto, con todas sus jornadas,
// cabecera SEO específica («Calendario ciclismo <año>»), resumen desplegable de
// grandes citas y datos estructurados JSON-LD (CollectionPage + SportsEvent).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RESERVA_ANDROID } from './reserva-android.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const load = file => import(pathToFileURL(join(ROOT, file)).href);
const hoyLocal = (ahora = new Date()) => `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
const BASE_ORIGIN = 'https://calendariociclismo.app';
const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const attr = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const escHtml = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const quitarScripts = html => html.replace(/<script\b[^>]*\bsrc="[^"]*"[^>]*><\/script>\s*/g, '');

// Grandes Vueltas (M/F), Mundial y los 5 Monumentos (M/F) para el índice superior.
const HITOS_SLUG_RE = /^(?:milan-san-remo|sanremo-women|tour-de-flandes(?:-femenino)?|paris-roubaix(?:-femenina)?|lieja-bastona-lieja(?:-femenina)?|giro-de-italia(?:-femenino)?|tour-de-francia(?:-femenino)?|campeonatos-del-mundo|la-vuelta(?:-femenina)?|il-lombardia)-\d{4}$/;
const JSONLD_CATS = new Set(['1.UWT', '2.UWT', '1.WWT', '2.WWT', 'WC', 'CC']);

function isoCountry2(code) {
  if (!code) return '';
  const base = String(code).trim().split('-')[0].toUpperCase();
  return /^[A-Z]{2}$/.test(base) ? base : '';
}

export function selectTemporadaHitos(anio, allRaces, { isEn, raceCanonicalPath, championshipBaseName, championshipGroupId }) {
  const matched = allRaces.filter(r => !r.isCancelled && r.startDate && HITOS_SLUG_RE.test(r.slug || ''));
  const hitos = matched.map(race => {
    const start = race.startDate;
    const end = race.raceFormat === 'one_day' ? start : (race.endDate || start);
    return {
      nombre: (isEn && race.nameEn) ? race.nameEn : race.name,
      start,
      end,
      gender: race.gender ?? null,
      path: raceCanonicalPath(race) || `#mes-${start.slice(0, 7)}`,
    };
  });
  // Si el Mundial ya está desglosado en pruebas individuales (WC) y no existe
  // la fila genérica «campeonatos-del-mundo-<año>», sintetizamos un único hito
  // que enlaza directamente al grupo del Mundial en el listado (o a la prueba
  // si solo hubiera una).
  const hasWorldHito = matched.some(r => r.uciCategory === 'WC' || /^campeonatos-del-mundo-\d{4}$/.test(r.slug || ''));
  if (!hasWorldHito) {
    const wcRaces = allRaces.filter(r => !r.isCancelled && r.uciCategory === 'WC' && r.startDate);
    if (wcRaces.length) {
      const starts = wcRaces.map(r => r.startDate).sort();
      const ends = wcRaces.map(r => (r.raceFormat === 'one_day' ? r.startDate : (r.endDate || r.startDate))).sort();
      const start = starts[0];
      const end = ends[ends.length - 1] || start;
      const baseEs = championshipBaseName(wcRaces[0].name) || 'Campeonato del Mundo';
      const baseEn = championshipBaseName(wcRaces[0].nameEn) || 'World Championships';
      const path = wcRaces.length > 1
        ? `#cg-${championshipGroupId(wcRaces[0].year ?? anio, 'WC', wcRaces[0].name)}`
        : (raceCanonicalPath(wcRaces[0]) || `#mes-${start.slice(0, 7)}`);
      hitos.push({
        nombre: isEn ? baseEn : baseEs,
        start,
        end,
        gender: null,
        path,
      });
    }
  }
  return hitos.sort((a, b) => a.start.localeCompare(b.start) || (a.gender === 'female' ? 1 : -1));
}

function shortDateRange(startKey, endKey, monthsShort) {
  if (!startKey) return '';
  const fmt = key => {
    const [, m, d] = key.split('-').map(Number);
    return `${d} ${monthsShort[m - 1] || ''}`.trim();
  };
  if (!endKey || endKey === startKey) return fmt(startKey);
  const [, m1, d1] = startKey.split('-').map(Number);
  const [, m2, d2] = endKey.split('-').map(Number);
  return m1 === m2 ? `${d1}–${d2} ${monthsShort[m2 - 1] || ''}`.trim() : `${fmt(startKey)} – ${fmt(endKey)}`;
}

export async function crearFamiliaCalendario({ lang, t, headerHtml, pie, huella }) {
  const { S, temporadaCountries, temporadaListHtml, tCountryName } = await load('js/temporada-html.js');
  const { seasonCalendarYear } = await load('js/services/today-season.js');
  const { isOnChampionshipsPage, championshipBaseName, championshipGroupId } = await load('js/campeonatos-config.js');
  const { ROAD_FILTERS_KEY } = await load('js/race-filters.js');
  const { hasRenderableElevationProfile } = await load('js/stage/profile-availability.js');
  const isEn = lang === 'en';
  const clave = `calendario-${lang}/temporada`;

  function raceCanonicalPath(race) {
    const hasDays = Array.isArray(race._days) && race._days.length > 0;
    if (hasDays) {
      if (race.raceFormat === 'one_day') {
        const firstDay = [...race._days].sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''))[0];
        const profileOk = hasRenderableElevationProfile(firstDay) || Boolean(firstDay.profilePoint);
        if (!race.isNoClickable && (profileOk || firstDay.hasAssets === true)) {
          const s = isEn ? (firstDay.slugEn || firstDay.slug) : firstDay.slug;
          if (s) return isEn ? `/en/stage/${encodeURIComponent(s)}/` : `/jornada/${encodeURIComponent(s)}/`;
        }
      } else {
        const s = isEn ? (race.slugEn || race.slug) : race.slug;
        if (s) return isEn ? `/en/race/${encodeURIComponent(s)}/` : `/competicion/${encodeURIComponent(s)}/`;
      }
    }
    if (!race.isCancelled && race.startlistImportedAt) {
      const s = isEn ? (race.slugEn || race.slug) : race.slug;
      if (s) return isEn ? `/en/startlist/${encodeURIComponent(s)}/` : `/inscritos/${encodeURIComponent(s)}/`;
    }
    return null;
  }

  function buildIntroHtml(anio, allRaces) {
    const monthsShort = t('months.short');
    const hitos = selectTemporadaHitos(anio, allRaces, {
      isEn,
      raceCanonicalPath,
      championshipBaseName,
      championshipGroupId,
    });
    const itemsHtml = hitos.map(hito => {
      const fechas = shortDateRange(hito.start, hito.end, monthsShort);
      return `<li class="temporada-hitos__li"><a class="temporada-hitos__link" href="${attr(hito.path)}"><span class="temporada-hitos__name">${escHtml(hito.nombre)}</span><span class="temporada-hitos__date">${escHtml(fechas)}</span></a></li>`;
    }).join('');
    const h1Text = isEn ? `Cycling calendar ${anio}` : `Calendario de ciclismo ${anio}`;
    const sumText = isEn
      ? `Key ${anio} dates: Giro, Tour, Worlds, Vuelta & Monuments`
      : `Grandes citas ${anio}: Giro, Tour, Mundial, Vuelta y Monumentos`;
    const descText = isEn
      ? `Full ${anio} UCI WorldTour, Women's WorldTour and ProSeries schedule.`
      : `Temporada ${anio} completa (UCI WorldTour, Women's WorldTour, ProSeries y calendario internacional).`;
    const navLinks = isEn
      ? `<a href="/en/teams/">${anio} Teams</a><a href="/en/transfers/">${anio} Transfers</a><a href="/en/subscription/">iCal subscription</a>`
      : `<a href="/equipos/">Equipos ${anio}</a><a href="/fichajes/">Fichajes ${anio}</a><a href="/suscripcion/">Suscripción iCal</a>`;
    const details = itemsHtml
      ? `<details class="temporada-hitos" id="temporadaHitos"><summary class="temporada-hitos__sum"><span>${escHtml(sumText)}</span><svg class="temporada-hitos__chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="temporada-hitos__body"><ul class="temporada-hitos__list">${itemsHtml}</ul><div class="temporada-hitos__foot"><span>${escHtml(descText)}</span><nav class="temporada-hitos__nav" aria-label="${isEn ? 'Related sections' : 'Secciones relacionadas'}">${navLinks}</nav></div></div></details>`
      : '';
    return `<section class="temporada-intro" id="temporadaIntro" data-anio-intro="${anio}"><h1 class="temporada-intro__title" id="temporadaTitle">${escHtml(h1Text)}</h1>${details}</section>`;
  }

  function buildJsonLd(anio, allRaces, titulo, descripcion) {
    const pageUrl = isEn ? `${BASE_ORIGIN}/en/calendar/` : `${BASE_ORIGIN}/calendario/`;
    const homeUrl = isEn ? `${BASE_ORIGIN}/en/` : `${BASE_ORIGIN}/`;
    const breadcrumbs = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: isEn ? 'Home' : 'Inicio', item: homeUrl },
        { '@type': 'ListItem', position: 2, name: isEn ? `Cycling Calendar ${anio}` : `Calendario ciclismo ${anio}`, item: pageUrl },
      ],
    };
    const wtRaces = [...allRaces]
      .filter(r => r.startDate && (JSONLD_CATS.has(r.uciCategory) || HITOS_SLUG_RE.test(r.slug || '')))
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || String(a.slug || '').localeCompare(String(b.slug || '')));
    const listElements = [];
    for (const r of wtRaces) {
      const rawCc = r.countryCode || r._days?.[0]?.countryCode || '';
      const cc = isoCountry2(rawCc);
      if (!cc) continue;
      const placeName = tCountryName(cc.toLowerCase()) || cc;
      const start = r.startDate;
      const end = r.raceFormat === 'one_day' ? start : (r.endDate && r.endDate >= start ? r.endDate : start);
      const path = raceCanonicalPath(r);
      const event = {
        '@type': 'SportsEvent',
        name: (isEn && r.nameEn) ? r.nameEn : r.name,
        sport: 'Cycling',
        startDate: start,
        endDate: end,
        eventStatus: r.isCancelled ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
        image: 'https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg',
        location: {
          '@type': 'Place',
          name: placeName,
          address: { '@type': 'PostalAddress', addressCountry: cc },
        },
      };
      if (path) event.url = `${BASE_ORIGIN}${path}`;
      listElements.push({ '@type': 'ListItem', position: listElements.length + 1, item: event });
    }
    const ogImage = 'https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg';
    const collection = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: titulo,
      description: descripcion,
      url: pageUrl,
      inLanguage: isEn ? 'en' : 'es',
      image: ogImage,
      primaryImageOfPage: {
        '@type': 'ImageObject',
        url: ogImage,
        width: 1200,
        height: 630,
      },
      isPartOf: { '@type': 'WebSite', name: 'Calendario Ciclismo', url: `${BASE_ORIGIN}/` },
      mainEntity: {
        '@type': 'ItemList',
        name: isEn ? `${anio} UCI WorldTour & Major Cycling Races` : `Calendario UCI WorldTour y grandes carreras ${anio}`,
        numberOfItems: listElements.length,
        itemListElement: listElements,
      },
    };
    const serializar = obj => JSON.stringify(obj).replace(/<\//g, '<\\/');
    return `<script type="application/ld+json" id="jsonld-breadcrumbs">${serializar(breadcrumbs)}</script>`
      + `<script type="application/ld+json" id="jsonld-main">${serializar(collection)}</script>`;
  }

  return async function componerCalendario(item, activos) {
    const { races, race_days: dias, challenge_groups: grupos } = item.input.temporada;
    const hoy = hoyLocal();
    const anio = seasonCalendarYear(hoy);
    const porCarrera = new Map();
    for (const dia of dias) (porCarrera.get(dia.raceId) || porCarrera.set(dia.raceId, []).get(dia.raceId)).push(dia);
    const filas = races.filter(race => race.year === anio).map(race => ({ ...race, _days: porCarrera.get(race.id) || [] }));
    S.activeYear = anio;
    S.filters = null;
    S.activeCountry = '';
    S.expandedChallenges = new Set();
    S.allRaces = filas.filter(race => race._days.length > 0 || race.startDate || race.isPlaceholder === true);
    S.allChallengeGroups = grupos.map(grupo => ({ ...grupo, _races: S.allRaces.filter(race => (Array.isArray(grupo.raceIds) ? grupo.raceIds : []).includes(race.id)) })).filter(grupo => grupo._races.length > 0);
    const listaHtml = temporadaListHtml();
    const introHtml = buildIntroHtml(anio, S.allRaces);

    const actual = new Date().getFullYear();
    const anios = [...new Set([actual + 1, actual, actual - 1, anio])].filter(valor => valor >= 2026).sort((a, b) => b - a);
    const opcionesAnio = anios.map(valor => `<option value="${valor}"${valor === anio ? ' selected' : ''}>${valor}</option>`).join('');
    const paises = temporadaCountries(S.allRaces.filter(race => !isOnChampionshipsPage(race)));
    const opcionesPais = `<option value="">${attr(t('season.countryPlaceholder'))}</option>${paises.map(code => `<option value="${code}">${attr(tCountryName(code))}</option>`).join('')}`;

    const shell = activos.calendario.paginas[lang];
    const filtros = filtrosBase(activos.base, lang, shell.filtros)
      .replace('id="temporadaFilters" hidden', 'id="temporadaFilters"')
      .replace(/(<select[^>]*id="filterYear"[^>]*>)<\/select>/, `$1${opcionesAnio}`.concat('</select>'))
      .replace(/(<select[^>]*id="filterCountry"[^>]*>)[\s\S]*?<\/select>/, `$1${opcionesPais}</select>`)
      .replace(/<button type="button" aria-pressed="true" class="tcat-btn tcat-btn--active"/g, '<button type="button" aria-pressed="false" class="tcat-btn"')
      .replace(/<button type="button" aria-pressed="false" class="tcat-btn" data-cat="all"/g, '<button type="button" aria-pressed="true" class="tcat-btn tcat-btn--active" data-cat="all"');
    const titulo = isEn
      ? `Cycling Calendar ${anio}: UCI WorldTour dates, Grand Tours & TV - ${t('seo.siteName')}`
      : `Calendario ciclismo ${anio}: fechas UCI WorldTour, Grandes Vueltas y TV - ${t('seo.siteName')}`;
    const descripcion = isEn
      ? `Complete ${anio} professional cycling calendar, men's and women's: all UCI WorldTour dates, Giro d'Italia, Tour de France, Worlds, Vuelta a España, Monuments, routes, schedules and how to watch on TV.`
      : `Calendario de ciclismo ${anio} completo, masculino y femenino: todas las fechas del UCI WorldTour, Giro de Italia, Tour de Francia, Mundial, Vuelta a España, Monumentos, recorridos, horarios y cómo ver por TV.`;
    const jsonLd = buildJsonLd(anio, S.allRaces, titulo, descripcion);
    const version = huella(listaHtml + opcionesPais + introHtml);

    let head = shell.head.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>\s*/gi, '');
    if (/<meta name="robots"[^>]*>/i.test(head)) {
      head = head.replace(/(<meta name="robots" content=")[^"]*/, `$1${ROBOTS_INDEX}`);
    } else {
      head = head.replace('<title>', `<meta name="robots" content="${ROBOTS_INDEX}">\n  <title>`);
    }
    head = head
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escHtml(titulo)}</title>`)
      .replace(/(<meta name="description" content=")[^"]*/, `$1${attr(descripcion)}`)
      .replace(/(<meta property="og:title" content=")[^"]*/, `$1${attr(titulo)}`)
      .replace(/(<meta property="og:description" content=")[^"]*/, `$1${attr(descripcion)}`)
      .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${attr(titulo)}`)
      .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${attr(descripcion)}`)
      .replace('</head>', `${jsonLd}<style>#temporadaContent[data-pendiente]{visibility:hidden}</style><meta name="cc:clave" content="${clave}"><meta name="cc:v" content="${version}"></head>`);
    const cabecera = `<header class="site-header" id="siteHeader">${headerHtml({ lang, hasBack: false, active: 'calendar' })}</header>`;
    const pagina = `${head}<body>\n${RESERVA_ANDROID}\n${shell.antes}${cabecera}\n${filtros}\n<main class="temporada-main" id="calMain">${introHtml}`
      + `<div id="temporadaContent" data-anio="${anio}" data-filtros-clave="${attr(ROAD_FILTERS_KEY)}">${listaHtml}</div><div id="mesContent" hidden></div>`
      + `<script>${activos.calendario.prePintado}</script></main>\n${pie()}\n<script defer src="${activos.clasicos}"></script>\n<script type="module" src="${activos.calendario.isla}"></script>\n</body>\n</html>\n`;
    return { slug: 'temporada', clave, version, pagina, raceId: null, dayId: 'temporada', fragmento: null, datos: null, ruta: isEn ? 'en/calendar' : 'calendario', anio, filas: S.allRaces.length };
  };
}

/**
 * Barras de Temporada y Mes del sitio base, que se rehace con cada código nuevo (vps/base.sh). La
 * página publicada solo sirve de reserva: en el VPS se descarga una vez y conservaría las barras
 * de entonces.
 */
function filtrosBase(base, lang, reserva) {
  const file = base && join(base, lang === 'en' ? 'en/calendar/index.html' : 'calendario/index.html');
  if (!file || !existsSync(file)) return reserva;
  const html = readFileSync(file, 'utf8');
  const cierraCabecera = html.indexOf('</header>');
  const abreMain = html.indexOf('<main', cierraCabecera);
  if (cierraCabecera < 0 || abreMain < 0) return reserva;
  return quitarScripts(html.slice(cierraCabecera + '</header>'.length, abreMain)).trim();
}

/** Lo que el calendario conserva de su página publicada. */
export function shellCalendario(html, activos) {
  const inicio = html.indexOf('<body');
  if (inicio < 0) throw new Error('Calendario publicado sin <body>');
  const cuerpo = html.indexOf('>', inicio) + 1;
  const abreCabecera = html.indexOf('<header class="site-header"', cuerpo);
  const cierraCabecera = html.indexOf('</header>', abreCabecera) + '</header>'.length;
  const abreMain = html.indexOf('<main', cierraCabecera);
  if (abreCabecera < 0 || abreMain < 0) throw new Error('Calendario publicado sin la estructura esperada');
  let enlaces = false;
  const head = html.slice(0, inicio)
    .replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
    .replace(/<link rel="preconnect" href="https:\/\/[^"]*supabase\.co"[^>]*>\s*/g, '')
    .replace(/<script src="[^"]*theme\.js[^"]*"><\/script>/, `<script src="${activos.tema}"></script>`)
    .replace(/<link rel="stylesheet" href="[^"]*">\s*/g, () => {
      if (enlaces) return '';
      enlaces = true;
      return `<link rel="stylesheet" href="${activos.fuente}"><link rel="stylesheet" href="${activos.calendario.css}"><link rel="modulepreload" fetchpriority="low" href="${activos.calendario.isla}">`;
    });
  if (!enlaces) throw new Error('Calendario publicado sin hoja de estilos');
  const titulo = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html.slice(abreMain))?.[1];
  return {
    head,
    antes: quitarScripts(html.slice(cuerpo, abreCabecera)).trim(),
    filtros: quitarScripts(html.slice(cierraCabecera, abreMain)).trim(),
    h1: titulo ? `<h1 class="sr-only">${titulo}</h1>` : '',
  };
}

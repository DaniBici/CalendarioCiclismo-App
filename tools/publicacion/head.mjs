// <head> de jornadas e inscritos, ES y EN, sin Python: traslado de sus tramos de
// tools/site/gen_og_pages.py. `publicacion.mjs head` lo coteja con esa salida.
// Depende de las ayudas de js/shared.js, ya espejo de las de Python, que el
// trabajador recibe tras instalar el entorno de navegador.
import { stageDescriptionTail, stageVideoObjects, videosJsonLdPayload } from '../../js/shared/video-schema.js';
const BASE = 'https://calendariociclismo.app';
const BASE_EN = `${BASE}/en`;
const IMAGEN = 'https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg';
const IMAGEN_ALT = 'Calendario Ciclismo';
const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const TIPOS_ES = {
  flat: 'Llana', rolling: 'Sinuosa', cotas: 'Cotas', medium_mountain: 'Media montaña', high_mountain: 'Alta montaña',
  cobbles: 'Adoquines', sterrato: 'Sterrato', itt: 'CRI', ttt: 'CRE', summit_finish: 'Final en alto',
  uphill_finish: 'Final en repecho', chrono_climb: 'Cronoescalada', monopuerto: 'Monopuerto', ribinou: 'Ribinou',
};
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TEMA = '<meta name="color-scheme" content="light dark">\n<script>!function(){var t;try{t=localStorage.getItem("cc-theme")}catch(e){}var l="light"===t||"dark"!==t&&window.matchMedia("(prefers-color-scheme: light)").matches,d=document.documentElement;d.classList.toggle("light",l);d.classList.toggle("dark",!l);d.style.backgroundColor=l?"#eef1f5":"#0b0c0f";d.style.colorScheme="light"===t?"light only":"dark"===t?"dark":"light dark"}()</script>';

const esc = value => (value == null ? '' : String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;'));
const texto = value => value ?? '';
const url = value => encodeURIComponent(value);

function partesFecha(clave) {
  const [y, m, d] = String(clave).split('-').map(Number);
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}
function fechaLargaEs(clave) {
  if (!clave) return '';
  const { y, m, d, dow } = partesFecha(clave);
  return Number.isFinite(dow) ? `${DIAS[dow]} ${d} de ${MESES[m - 1]} de ${y}` : clave;
}
function fechaLargaEn(clave) {
  const { y, m, d, dow } = partesFecha(clave);
  return Number.isFinite(dow) ? `${WEEKDAYS[dow]} ${d} ${MONTHS[m - 1]} ${y}` : clave;
}
function fechaDiaMesEs(clave) {
  if (!clave) return '';
  const { m, d } = partesFecha(clave);
  return m >= 1 && m <= 12 && Number.isFinite(d) ? `${d} de ${MESES[m - 1]}` : '';
}
function fechaDiaMesEn(clave) {
  if (!clave) return '';
  const { m, d } = partesFecha(clave);
  return m >= 1 && m <= 12 && Number.isFinite(d) ? `${d} ${MONTHS[m - 1]}` : '';
}

// Grupo canónico: slugs de una misma jornada; el más corto es el maestro.
function normalizar(value) {
  return String(value || '').normalize('NFKD').replace(/[^\x00-\x7F]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function grupo(rd) {
  return [rd.raceId ?? '', rd.stageNumber ?? '', rd.dateKey ?? '', normalizar(rd.startLocation), normalizar(rd.finishLocation)].join('|');
}
/** La jornada maestra de `rd` entre las publicadas de su carrera. */
export function jornadaMaestra(rd, dias) {
  const clave = grupo(rd);
  const iguales = dias.filter(dia => dia.slug && grupo(dia) === clave);
  const [maestra] = [...iguales].sort((a, b) => a.slug.length - b.slug.length || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return maestra || rd;
}

function migas(items) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, item], at) => ({ '@type': 'ListItem', position: at + 1, name, ...(item ? { item } : {}) })),
  };
}

function evento({ name, start, end, url: enlace, description, lugar, pais, cancelada, publicada = null, modificada = null, organizador = null, web = null, igualA = null, deporte = 'Ciclismo en ruta' }) {
  if (!(name && start && end && lugar && pais)) return null;
  return {
    '@context': 'https://schema.org', '@type': 'SportsEvent', name, url: enlace, description, sport: deporte,
    eventStatus: cancelada ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(organizador && web ? { organizer: { '@type': 'Organization', name: organizador, url: web } } : {}),
    startDate: start, endDate: end,
    ...(publicada ? { datePublished: publicada } : {}),
    ...(modificada ? { dateModified: modificada } : {}),
    image: IMAGEN,
    location: { '@type': 'Place', name: lugar, address: { '@type': 'PostalAddress', addressCountry: pais } },
    mainEntityOfPage: { '@type': 'WebPage', '@id': enlace },
    ...(igualA ? { sameAs: igualA } : {}),
  };
}

const robots = race => {
  const year = Number(race.year);
  return Number.isInteger(year) && year === 2025 ? 'noindex, follow' : ROBOTS_INDEX;
};

function lugarEvento(misma, inicio, fin) {
  if (misma && inicio) return inicio;
  if (inicio && fin) return `${inicio} → ${fin}`;
  return inicio || null;
}

/** Campos del <head> ES. `ayudas`: articuloNombre, conArticulo, deArticulo, originalNameDistinto, raceSearchName. */
function camposEs(rd, race, dias, ayudas, media = {}) {
  const nombre = texto(race.name);
  const original = ayudas.originalNameDistinto(nombre, race.originalName);
  const conOriginal = original ? `${nombre} (${original})` : nombre;
  const year = texto(race.year);
  const unDia = race.raceFormat === 'one_day';
  const numero = rd.stageNumber;
  const inicio = rd.startLocation || '';
  const fin = rd.finishLocation || '';
  const misma = !fin || inicio === fin;
  const km = rd.distanceKm;
  const fecha = rd.dateKey || '';
  const descanso = !!rd.isRestDay;
  const larga = fechaLargaEs(fecha);
  const etiqueta = numero == null ? '' : Number(numero) === 0 ? 'Prólogo' : `Etapa ${Number(numero)}`;
  const tipo = (rd.primaryType || rd.secondaryType || '').trim();
  const kmTexto = km ? `${String(km).replace('.', ',')} km` : '';
  const ruta = misma ? inicio : `${inicio} › ${fin}`;
  const SUFIJO = ' - Calendario Ciclismo';
  const detalle = [ruta, kmTexto].filter(Boolean).join(', ');
  let titulo;
  let visible;
  if (unDia) {
    titulo = `${nombre}${year ? ` ${year}` : ''}: recorrido, horarios y TV${SUFIJO}`;
    visible = `${nombre}${year ? ` ${year}` : ''}`;
  } else if (descanso) {
    titulo = `${nombre} ${year}, ${etiqueta || 'Descanso'}: jornada de descanso${SUFIJO}`;
    visible = `${nombre} ${year} - ${etiqueta || 'Descanso'}`;
  } else {
    const busqueda = ayudas.raceSearchName(race, nombre);
    const cabeza = (etiqueta ? `${etiqueta} ${ayudas.deArticulo(busqueda)} ${busqueda} ${year}` : `${busqueda} ${year}`).trim();
    titulo = `${cabeza}: ${detalle || 'recorrido, horarios y TV'}${SUFIJO}`;
    visible = etiqueta ? `${nombre} ${year} - ${etiqueta}` : `${nombre} ${year}`;
    if (ruta && etiqueta) visible = `${visible} - ${ruta}`;
  }
  const fechaCorta = fechaDiaMesEs(fecha);
  const fechaPar = fechaCorta ? ` (${fechaCorta})` : '';
  const art = ayudas.articuloNombre(nombre);
  const conArt = ayudas.conArticulo(nombre, conOriginal, art);
  const deArt = ayudas.deArticulo(nombre, art);
  const COLA = stageDescriptionTail({ rd, race, broadcasts: media.broadcasts || [], lang: 'es' });
  let descripcion;
  if (descanso) {
    descripcion = `Jornada de descanso ${deArt} ${conOriginal} ${year}${larga ? ` (${larga})` : ''}.`;
  } else if (unDia) {
    const headDesc = `${conArt[0].toUpperCase()}${conArt.slice(1)}${year ? ` ${year}` : ''}${fechaPar}`;
    descripcion = detalle ? `${headDesc}: ${detalle}. ${COLA}` : `${headDesc}. ${COLA}`;
  } else {
    const slDesc = etiqueta || 'Jornada';
    const headDesc = `${slDesc} ${deArt} ${conOriginal}${year ? ` ${year}` : ''}${fechaPar}`;
    descripcion = detalle ? `${headDesc}: ${detalle}. ${COLA}` : `${headDesc}. ${COLA}`;
  }
  const tituloOg = unDia ? `${nombre} ${year}` : titulo.replace(SUFIJO, '');
  const maestra = jornadaMaestra(rd, dias);
  const canonica = `${BASE}/jornada/${url(maestra.slug || rd.slug)}/`;
  const alterna = maestra.slugEn && (race.nameEn || race.name) ? `${BASE_EN}/stage/${url(maestra.slugEn)}/` : null;
  const crumbs = [['Inicio', `${BASE}/`]];
  if (year) crumbs.push([`Temporada ${year}`, `${BASE}/calendario/?year=${year}`]);
  if (race.slug && !unDia) crumbs.push([year ? `${nombre} ${year}` : nombre, `${BASE}/competicion/${url(race.slug)}/`]);
  if (unDia) {
    crumbs.push([visible, null]);
  } else {
    let final = etiqueta || inicio || visible;
    if (!misma && fin) final = etiqueta ? `${etiqueta}: ${inicio} › ${fin}` : `${inicio} › ${fin}`;
    else if (inicio && etiqueta) final = `${etiqueta}: ${inicio}`;
    crumbs.push([final, null]);
  }
  const actualizada = (rd.updatedAt || '').slice(0, 10) || null;
  const pais = String(rd.countryCode || race.countryCode || '').toUpperCase() || null;
  const ld = [];
  if (!descanso) {
    const start = rd.neutralStartTimeUtc || fecha || null;
    const principal = evento({
      name: tituloOg, start, end: rd.estimatedFinishTimeUtc || start, url: canonica, description: descripcion, lugar: lugarEvento(misma, inicio, fin),
      pais, cancelada: !!rd.isCancelledDay || !!race.isCancelled, publicada: fecha || null, modificada: actualizada || fecha || null,
      organizador: nombre, web: race.websiteUrl || null, igualA: race.websiteUrl || null,
    });
    if (principal) {
      const sobre = [];
      if (TIPOS_ES[tipo]) sobre.push({ '@type': 'Thing', name: `Tipo de etapa: ${TIPOS_ES[tipo]}` });
      if (ruta) sobre.push({ '@type': 'Thing', name: `Recorrido: ${ruta}` });
      if (kmTexto) sobre.push({ '@type': 'Thing', name: `Distancia: ${kmTexto}` });
      if (sobre.length) principal.about = sobre;
      ld.push(principal);
    }
  }
  const videosLd = videosJsonLdPayload(stageVideoObjects({
    rd, race, videos: media.videos || [], broadcasts: media.visibleBroadcasts || media.broadcasts || [], hasResults: Boolean(media.hasActualResults), lang: 'es',
  }));
  if (videosLd) ld.push(videosLd);
  ld.push(migas(crumbs));
  return { titulo, descripcion, canonica, alterna, ld, publicada: fecha || null, modificada: actualizada || fecha || null };
}

function camposEn(rd, race, dias, media = {}) {
  const nombre = race.nameEn || race.name || '';
  const year = race.year || '';
  const unDia = race.raceFormat === 'one_day';
  const descanso = !!rd.isRestDay;
  const cancelada = !!rd.isCancelledDay || !!race.isCancelled;
  let canonica = `${BASE_EN}/stage/${url(rd.slugEn)}/`;
  let alterna = null;
  if (rd.slug) {
    const maestra = jornadaMaestra(rd, dias);
    alterna = `${BASE}/jornada/${url(maestra.slug)}/`;
    if (maestra.slugEn) canonica = `${BASE_EN}/stage/${url(maestra.slugEn)}/`;
  }
  const propia = rd.translations?.en?.description;
  const valorPropio = propia && typeof propia === 'object' ? propia.value : null;
  const numero = rd.stageNumber;
  const etiqueta = numero === 0 ? 'Prologue' : numero ? `Stage ${numero}` : '';
  const fecha = rd.dateKey || '';
  const inicio = rd.startLocationEn || rd.startLocation || '';
  const fin = rd.finishLocationEn || rd.finishLocation || '';
  const misma = !fin || inicio === fin;
  const km = rd.distanceKm;
  const kmTexto = km ? `${km} km` : '';
  const ruta = misma ? inicio : `${inicio} › ${fin}`;
  const SUFIJO_EN = ' - Calendario Ciclismo';
  const base = year ? `${nombre} ${year}`.trim() : nombre;
  const detalle = [ruta, kmTexto].filter(Boolean).join(', ');
  let titulo;
  if (descanso) {
    titulo = `${base}, ${etiqueta || 'Rest day'}: Rest day${SUFIJO_EN}`;
  } else if (unDia) {
    titulo = `${base}: route, schedule and TV${SUFIJO_EN}`;
  } else {
    const headEn = etiqueta ? `${base} ${etiqueta}`.trim() : base;
    titulo = `${headEn}: ${detalle || 'route, schedule and TV'}${SUFIJO_EN}`;
  }
  const fechaCorta = fechaDiaMesEn(fecha);
  const fechaPar = fechaCorta ? ` (${fechaCorta})` : '';
  const COLA_EN = stageDescriptionTail({ rd, race, broadcasts: media.broadcasts || [], lang: 'en' });
  let descripcion;
  if (descanso) {
    const largaEn = fecha ? fechaLargaEn(fecha) : '';
    descripcion = `Rest day of ${base}${largaEn ? ` (${largaEn})` : ''}.`;
  } else if (unDia) {
    const headDesc = `${base}${fechaPar}`;
    descripcion = valorPropio || (detalle ? `${headDesc}: ${detalle}. ${COLA_EN}` : `${headDesc}. ${COLA_EN}`);
  } else {
    const headDesc = `${etiqueta || 'Stage'} of ${base}${fechaPar}`;
    descripcion = valorPropio || (detalle ? `${headDesc}: ${detalle}. ${COLA_EN}` : `${headDesc}. ${COLA_EN}`);
  }
  const crumbs = [['Home', `${BASE_EN}/`]];
  if (year) crumbs.push([`${year} season`, `${BASE_EN}/season/`]);
  const slugCarrera = race.slugEn || race.slug || '';
  if (slugCarrera && !unDia) crumbs.push([year ? `${nombre} ${year}`.trim() : nombre, `${BASE_EN}/race/${url(slugCarrera)}/`]);
  crumbs.push([unDia ? base : etiqueta || titulo, null]);
  const ld = [];
  if (!descanso) {
    const start = rd.neutralStartTimeUtc || fecha || null;
    const principal = evento({
      name: unDia ? base : titulo.replace(SUFIJO_EN, ''), start, end: rd.estimatedFinishTimeUtc || start, url: canonica, description: descripcion,
      lugar: lugarEvento(misma, inicio, fin), pais: String(rd.countryCode || race.countryCode || '').toUpperCase() || null, cancelada,
      organizador: nombre, web: race.websiteUrl || null, deporte: 'Road cycling',
    });
    if (principal) ld.push(principal);
  }
  const videosLd = videosJsonLdPayload(stageVideoObjects({
    rd, race, videos: media.videos || [], broadcasts: media.visibleBroadcasts || media.broadcasts || [], hasResults: Boolean(media.hasActualResults), lang: 'en',
  }));
  if (videosLd) ld.push(videosLd);
  ld.push(migas(crumbs));
  const actualizada = (rd.updatedAt || '').slice(0, 10) || null;
  return { titulo, descripcion, canonica, alterna, ld, publicada: fecha || null, modificada: actualizada || fecha || null };
}

// `conPagina`: la carrera tiene jornadas publicadas. Sin ellas no hay
// competición a la que ir y las migas la omiten (gen_og_pages.py, igual).
function camposInscritosEs(race, recuentos, ayudas, conPagina = true) {
  const nombre = texto(race.name);
  const original = ayudas.originalNameDistinto(nombre, race.originalName);
  const conOriginal = original ? `${nombre} (${original})` : nombre;
  const year = texto(race.year);
  const art = ayudas.articuloNombre(nombre);
  const femenina = race.gender === 'female';
  const provisional = !!race.startlistProvisional;
  const etiqueta = provisional ? 'Lista provisional' : 'Dorsales';
  const nota = provisional ? ' (provisional, sujeta a cambios)' : '';
  const corredores = femenina ? 'corredoras inscritas' : 'corredores inscritos';
  const conArt = ayudas.conArticulo(nombre, conOriginal, art);
  const descripcion = recuentos.teams > 0 && recuentos.riders > 0
    ? `Lista de ${recuentos.teams} equipos y ${recuentos.riders} ${corredores} en ${conArt} ${year}${nota}. Dorsales y participantes.`
    : `Lista de equipos y ${corredores} en ${conArt} ${year}${nota}. Dorsales y participantes.`;
  const cola = provisional ? 'lista provisional de inscritos' : `dorsales y ${corredores}`;
  const titulo = `${ayudas.raceSearchName(race, nombre)} ${year}: ${cola} - Calendario Ciclismo`;
  const canonica = `${BASE}/inscritos/${url(race.slug)}/`;
  const alterna = race.slugEn && (race.nameEn || race.name) ? `${BASE_EN}/startlist/${url(race.slugEn)}/` : null;
  const ld = [migas([
    ['Inicio', `${BASE}/`],
    [year ? `Temporada ${year}` : 'Temporada', `${BASE}/calendario/${year ? `?year=${year}` : ''}`],
    ...(conPagina ? [[year ? `${nombre} ${year}` : nombre, `${BASE}/competicion/${url(race.slug)}/`]] : []),
    [etiqueta, null],
  ])];
  const indexacion = recuentos.teams > 0 ? robots(race) : 'noindex, follow';
  return { titulo, descripcion, canonica, alterna, ld, publicada: null, modificada: null, robots: indexacion };
}

function camposInscritosEn(race, recuentos = { teams: 0, riders: 0 }, conPagina = true) {
  const nombre = race.nameEn || race.name || '';
  const year = race.year || '';
  const hero = year ? `${nombre} ${year}`.trim() : nombre;
  const provisional = !!race.startlistProvisional;
  const etiqueta = provisional ? 'Provisional startlist' : 'Startlist';
  const nota = provisional ? ' (provisional, subject to change)' : '';
  const cola = provisional ? 'provisional startlist' : 'startlist and race numbers';
  const titulo = `${hero}: ${cola} - Calendario Ciclismo`;
  const descripcion = recuentos.teams > 0 && recuentos.riders > 0
    ? `Startlist of ${recuentos.teams} teams and ${recuentos.riders} riders for ${hero}${nota}. Race numbers and participants.`
    : recuentos.teams > 0
      ? `Startlist of ${recuentos.teams} teams for ${hero}${nota}. Race numbers and participants.`
      : `Startlist of teams and riders for ${hero}${nota}. Race numbers and participants.`;
  const crumbs = [
    ['Home', `${BASE_EN}/`],
    [year ? `${year} season` : 'Season', `${BASE_EN}/season/`],
    ...(conPagina ? [[hero, `${BASE_EN}/race/${url(race.slugEn)}/`]] : []),
    [etiqueta, null],
  ];
  const indexacion = recuentos.teams > 0 ? robots(race) : 'noindex, follow';
  return {
    titulo, descripcion,
    canonica: `${BASE_EN}/startlist/${url(race.slugEn)}/`, alterna: race.slug ? `${BASE}/inscritos/${url(race.slug)}/` : null,
    ld: [migas(crumbs)], publicada: null, modificada: null, robots: indexacion,
  };
}

/** <head> completo, hasta `</head>`. `activos`: rutas de tema, CSS y fuente. `extra`: etiquetas finales. */
function cabezaHtml(lang, campos, race, ids, activos, extra) {
  const en = lang === 'en';
  const { titulo, descripcion, canonica, alterna, ld, publicada, modificada } = campos;
  // Fichas de Equipos (cabezaPagina): robots e imagen propios; el resto, los de la carrera.
  const indexacion = campos.robots ?? robots(race);
  const imagen = campos.imagen ?? { url: IMAGEN, ancho: 1200, alto: 630, alt: IMAGEN_ALT };
  const tarjeta = imagen.ancho >= 600 ? 'summary_large_image' : 'summary';
  const alternativas = en
    ? `<link rel="alternate" hreflang="en" href="${esc(canonica)}"/>${alterna ? `\n<link rel="alternate" hreflang="es" href="${esc(alterna)}"/>\n<link rel="alternate" hreflang="x-default" href="${esc(alterna)}"/>` : ''}
<link rel="alternate" type="application/atom+xml" title="Calendario Ciclismo" href="${BASE}/atom.xml">`
    : `<link rel="alternate" hreflang="es" href="${esc(canonica)}">${alterna ? `\n<link rel="alternate" hreflang="en" href="${esc(alterna)}">` : ''}
<link rel="alternate" hreflang="x-default" href="${esc(canonica)}">
<link rel="alternate" type="application/atom+xml" title="Calendario Ciclismo - Próximas jornadas" href="${BASE}/atom.xml">
<link rel="alternate" type="text/plain" title="LLMs.txt" href="${BASE}/llms.txt">`;
  const ldId = obj => {
    if (obj['@type'] === 'BreadcrumbList') return 'jsonld-breadcrumbs';
    if (obj['@type'] === 'VideoObject' || (Array.isArray(obj['@graph']) && obj['@graph'].every(n => n?.['@type'] === 'VideoObject'))) return 'jsonld-videos';
    return 'jsonld-main';
  };
  const scripts = ld.map(obj => `\n<script type="application/ld+json" id="${ldId(obj)}">${JSON.stringify(obj).replace(/<\//g, '<\\/')}</script>`).join('');
  const metaIds = Object.entries(ids).map(([nombre, valor]) => `\n<meta name="cc:${nombre}" content="${esc(valor)}">`).join('');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
${TEMA}
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#222429" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="robots" content="${esc(indexacion)}">
<meta name="apple-itunes-app" content="app-id=6761902611">${publicada ? `<meta name="date" content="${esc(publicada)}">` : ''}${modificada ? `<meta name="last-modified" content="${esc(modificada)}">` : ''}
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
<link rel="canonical" href="${esc(canonica)}">
${alternativas}${activos.conSupabase ? '\n<link rel="preconnect" href="https://bcecwlkynpgovnzhbpah.supabase.co" crossorigin>\n<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>' : ''}
<link rel="preconnect" href="https://assets.calendariociclismo.app">${metaIds}
<meta property="og:type" content="website">
<meta property="og:locale" content="${en ? 'en_GB' : 'es_ES'}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${esc(canonica)}">
<meta property="og:image" content="${esc(imagen.url)}">
<meta property="og:image:width" content="${imagen.ancho}">
<meta property="og:image:height" content="${imagen.alto}">
<meta property="og:image:alt" content="${esc(imagen.alt)}">
<meta property="og:site_name" content="Calendario Ciclismo">
<meta name="twitter:card" content="${tarjeta}">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(descripcion)}">
<meta name="twitter:image" content="${esc(imagen.url)}">
<meta name="twitter:image:alt" content="${esc(imagen.alt)}">${scripts}
<script src="${activos.tema}"></script>${activos.fuente ? `\n<link rel="stylesheet" href="${activos.fuente}">` : ''}
<link rel="stylesheet" href="${activos.css}">
<link rel="icon" type="image/x-icon" href="/favicon.ico">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
${extra}
</head>`;
}

/**
 * <head> de una página sin carrera (Equipos y Corredores). `campos`: titulo, descripcion, canonica, alterna,
 * ld (objetos JSON-LD), robots (por defecto, indexable) e imagen ({ url, ancho, alto, alt }; por defecto, la
 * del sitio). Sin la regla de temporada archivada.
 */
export function cabezaPagina(lang, campos, activos, extra = '') {
  return cabezaHtml(lang, { publicada: null, modificada: null, ld: [], robots: ROBOTS_INDEX, ...campos }, {}, {}, activos, extra);
}

/** BreadcrumbList de schema.org: [[nombre, url | null], …]. */
export const migasPagina = migas;
export { BASE, BASE_EN };

export function cabezaJornada(lang, rd, race, dias, activos, ayudas, extra = '', media = {}) {
  const campos = lang === 'en' ? camposEn(rd, race, dias, media) : camposEs(rd, race, dias, ayudas, media);
  return cabezaHtml(lang, campos, race, { 'race-day-id': rd.id, 'race-id': rd.raceId }, activos, extra);
}

export function cabezaInscritos(lang, race, recuentos, activos, ayudas, extra = '', { conPagina = true } = {}) {
  const campos = lang === 'en' ? camposInscritosEn(race, recuentos, conPagina) : camposInscritosEs(race, recuentos, ayudas, conPagina);
  return cabezaHtml(lang, campos, race, { 'race-id': race.id }, activos, extra);
}

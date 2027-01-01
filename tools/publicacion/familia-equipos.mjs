// Equipos y Corredores (6.0): la portada de Equipos con las cuatro divisiones, una página por equipo y una por
// corredor de la temporada, enteras en el HTML (el navegador no compone nada). Reglas en
// docs/memory/equipos-corredores.md. Datos: tools/publicacion/equipos.mjs.
//
// Claves `equipos-<lang>/portada`, `equipos-<lang>/equipo/<slug>`, `equipos-<lang>/corredor/<id>` y
// `equipos-<lang>/_404` (la página que nginx sirve con estado 404 a un corredor o equipo sin página).
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RESERVA_ANDROID } from './familia-portada.mjs';
import { BASE, BASE_EN, cabezaPagina, migasPagina } from './head.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const load = file => import(pathToFileURL(join(ROOT, file)).href);
const attr = value => String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export const DUEÑO_EQUIPOS = 'equipos';

const DIVISIONES_PLURAL = { WT: 'UCI WorldTeams', PT: 'UCI ProTeams', WWT: 'UCI Women\u2019s WorldTeams', PRW: 'UCI Women\u2019s ProTeams' };

/**
 * URLs oficiales o de Wikidata presentes en los datos ya leídos de un equipo o corredor
 * (sin inventar enlaces ni incluir fuentes secundarias de estadísticas).
 */
export function entidadSameAs(entidad) {
  if (!entidad || typeof entidad !== 'object') return [];
  const urls = [];
  const add = raw => {
    if (typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (/^https?:\/\/\S+$/i.test(trimmed) && !urls.includes(trimmed)) urls.push(trimmed);
  };
  for (const field of ['websiteUrl', 'officialUrl', 'instagramUrl', 'xUrl', 'tiktokUrl', 'wikidataUrl']) add(entidad[field]);
  if (typeof entidad.wikidataId === 'string' && /^Q\d+$/.test(entidad.wikidataId.trim())) {
    add(`https://www.wikidata.org/wiki/${entidad.wikidataId.trim()}`);
  }
  if (Array.isArray(entidad.sameAs)) entidad.sameAs.forEach(add);
  else add(entidad.sameAs);
  const src = entidad.profileSource;
  if (src && typeof src === 'object') {
    for (const entry of Object.values(src)) {
      const candidate = typeof entry === 'string' ? entry : entry?.url;
      if (typeof candidate === 'string' && /^https?:\/\/(?:www\.)?wikidata\.org\/wiki\/Q\d+\/?$/i.test(candidate.trim())) {
        add(candidate.trim().replace(/^http:/i, 'https:').replace(/\/+$/, ''));
      }
    }
  }
  return urls;
}

const TEXTOS = {
  es: {
    sitio: 'Calendario Ciclismo', inicio: 'Inicio', equipos: 'Equipos', portada: season => `Equipos ${season}`,
    portadaTitulo: season => `Equipos de ciclismo ${season}: WorldTeams, ProTeams y equipos femeninos`,
    portadaDescripcion: (season, n) => `Los ${n} equipos UCI WorldTeam y ProTeam de ${season}, masculinos y femeninos: plantilla, próximas carreras y resultados de cada equipo y de cada corredor.`,
    equipoTitulo: (nombre, season) => `${nombre} ${season}: plantilla, próximas carreras y resultados`,
    equipoDescripcion: (nombre, division, season, n) => `Plantilla ${season} de ${nombre} (${division}) con sus ${n} ciclistas, próximas carreras y resultados de la temporada.`,
    corredorTitulo: (nombre, equipo) => `${nombre} (${equipo}): resultados y próximas carreras`,
    corredorDescripcion: (nombre, equipo, anios) => `Ficha de ${nombre}, de ${equipo}: datos personales, próximas carreras y resultados de ${anios} con cada etapa, clasificaciones y puntos UCI.`,
    ciclistas: n => (n === 1 ? 'ciclista' : 'ciclistas'),
    plantilla: season => `Plantilla ${season}`, proximasEquipo: 'Calendario previsto', disputadas: 'Pruebas disputadas', proximasCorredor: 'Calendario previsto',
    victorias: season => `Victorias ${season}`, movimientos: 'Altas y bajas', trayectoria: 'Trayectoria', desde: anio => `Desde ${anio}`,
    ordenAlfa: 'Ordenar alfabéticamente', ordenRanking: 'Ordenar por ránking UCI', ordenEdad: 'Ordenar por edad',
    verCorredores: (n, femenina = false) => (femenina ? `Ver las ${n} corredoras` : `Ver los ${n} corredores`), verTodas: 'Ver todas', verTodos: 'Ver todos', mas: 'Más', menos: 'Menos',
    sinDisputadas: 'Todavía sin pruebas disputadas.', sinResultados: 'Todavía sin resultados.',
    resultados: 'Resultados', resultadosDe: anio => `Resultados ${anio}`,
    temporadaDe: anio => `Temporada ${anio}`,
    diasCorto: 'Días de carrera', puntosUciCorto: 'Puntos UCI', victoriasLbl: n => (n === 1 ? 'Victoria' : 'Victorias'),
    carrerasCxLbl: 'Carreras', podiosCxLbl: n => (n === 1 ? 'Podio' : 'Podios'),
    dias: n => `${n} ${n === 1 ? 'día' : 'días'} de carrera`, puntos: p => `${p} puntos UCI`,
    datosCorredor: 'Datos del corredor', datosCorredora: 'Datos de la corredora',
    equipo: 'Equipo', nacimiento: ['Fecha', ' de nacimiento'], lugar: ['Lugar', ' de nacimiento'], altura: 'Altura', peso: 'Peso',
    edadLarga: n => `${n} años`, rankingLargo: puesto => `ránking UCI ${puesto}`,
    fecha: 'Fecha', pos: 'Pos.', posLargo: 'Posición', carrera: 'Carrera', cat: 'Cat.', catLargo: 'Categoría', uci: 'UCI', uciLargo: 'Puntos UCI',
    general: 'General', cgCorto: 'CG', generalTras: p => `General tras la etapa: ${p}`, desglose: (etapa, lider) => `${etapa} por la etapa + ${lider} por el liderato`,
    clases: { points: 'Puntos', kom: 'Montaña', youth: 'Jóvenes' },
    volverEquipos: 'Volver a Equipos', volverEquipo: 'Volver al equipo',
    verAlineacion: nombre => `Ver corredores de ${nombre}`, ocultarAlineacion: nombre => `Ocultar corredores de ${nombre}`,
    alineacionConfirmada: 'Alineación confirmada', previsionProvisional: 'Previsión provisional', verInscritos: 'Ver inscritos',
    maillotAbrir: nombre => `Ver en grande el maillot de ${nombre}`,
    maillotFrente: nombre => `Maillot de ${nombre}, vista delantera`,
    maillotEspalda: nombre => `Maillot de ${nombre}, vista trasera`,
    maillotAnuncioFrente: nombre => `Vista delantera del maillot de ${nombre}`,
    maillotAnuncioEspalda: nombre => `Vista trasera del maillot de ${nombre}`,
    maillotVerEspalda: 'Ver espalda', maillotVerFrente: 'Ver frente', cerrar: 'Cerrar',
    redWeb: nombre => `Web oficial de ${nombre}`,
    redInstagram: nombre => `Instagram de ${nombre}`,
    redX: nombre => `X de ${nombre}`,
    redTiktok: nombre => `TikTok de ${nombre}`,
    redesEquipo: nombre => `Enlaces oficiales de ${nombre}`,
    fotoAmpliar: nombre => `Ampliar foto de ${nombre}`,
    noEncontrado: 'Página no encontrada', noEncontradoTexto: season => `Este corredor o equipo no tiene página en Equipos. Hay una por cada WorldTeam y ProTeam de ${season}, masculino y femenino, y por cada uno de sus corredores.`,
    irEquipos: season => `Ver los equipos de ${season}`,
    ciclocross: 'Ciclocross', ruta: 'Ruta', disciplina: 'Disciplina',
    volverCx: 'Volver a Ciclocross',
    corredorCxTitulo: (nombre, season) => `${nombre}: ciclocross ${season}, resultados y próximas carreras`,
    corredorCxDescripcion: (nombre, season) => `Ficha de ciclocross de ${nombre} en ${season}: datos personales, generales de torneos, próximas citas y resultados.`,
    generalesDe: season => `Generales ${season}`,
    tiempo: 'Tiempo', tiempoLargo: 'Tiempo o diferencia',
    ptsCorto: 'pts',
    carrerasCx: n => `${n} ${n === 1 ? 'carrera' : 'carreras'}`,
    victoriasCortas: n => `${n} ${n === 1 ? 'victoria' : 'victorias'}`,
    podiosCortos: n => `${n} ${n === 1 ? 'podio' : 'podios'}`,
  },
  en: {
    sitio: 'Calendario Ciclismo', inicio: 'Home', equipos: 'Teams', portada: season => `${season} Teams`,
    portadaTitulo: season => `${season} cycling teams: WorldTeams, ProTeams and women's teams`,
    portadaDescripcion: (season, n) => `All ${n} UCI WorldTeams and ProTeams of ${season}, men's and women's: roster, upcoming races and results for every team and rider.`,
    equipoTitulo: (nombre, season) => `${nombre} ${season}: roster, upcoming races and results`,
    equipoDescripcion: (nombre, division, season, n) => `${season} roster of ${nombre} (${division}) with its ${n} riders, upcoming races and season results.`,
    corredorTitulo: (nombre, equipo) => `${nombre} (${equipo}): results and upcoming races`,
    corredorDescripcion: (nombre, equipo, anios) => `${nombre}, ${equipo}: personal details, upcoming races and ${anios} results with every stage, classifications and UCI points.`,
    ciclistas: n => (n === 1 ? 'rider' : 'riders'),
    plantilla: season => `${season} roster`, proximasEquipo: 'Planned schedule', disputadas: 'Races ridden', proximasCorredor: 'Planned schedule',
    victorias: season => `${season} wins`, movimientos: 'Ins and outs', trayectoria: 'Team history', desde: year => `Since ${year}`,
    ordenAlfa: 'Sort alphabetically', ordenRanking: 'Sort by UCI ranking', ordenEdad: 'Sort by age',
    verCorredores: n => `See all ${n} riders`, verTodas: 'See all', verTodos: 'See all', mas: 'More', menos: 'Less',
    sinDisputadas: 'No races ridden yet.', sinResultados: 'No results yet.',
    resultados: 'Results', resultadosDe: anio => `${anio} results`,
    temporadaDe: anio => `${anio} season`,
    diasCorto: 'Race days', puntosUciCorto: 'UCI points', victoriasLbl: n => (n === 1 ? 'Win' : 'Wins'),
    carrerasCxLbl: 'Races', podiosCxLbl: n => (n === 1 ? 'Podium' : 'Podiums'),
    dias: n => `${n} race ${n === 1 ? 'day' : 'days'}`, puntos: p => `${p} UCI points`,
    datosCorredor: 'Rider details', datosCorredora: 'Rider details',
    equipo: 'Team', nacimiento: ['Date', ' of birth'], lugar: ['Place', ' of birth'], altura: 'Height', peso: 'Weight',
    edadLarga: n => `age ${n}`, rankingLargo: puesto => `UCI rank ${puesto}`,
    fecha: 'Date', pos: 'Pos.', posLargo: 'Position', carrera: 'Race', cat: 'Cat.', catLargo: 'Category', uci: 'UCI', uciLargo: 'UCI points',
    general: 'GC', cgCorto: 'GC', generalTras: p => `GC after the stage: ${p}`, desglose: (etapa, lider) => `${etapa} for the stage + ${lider} for the lead`,
    clases: { points: 'Points', kom: 'Mountains', youth: 'Youth' },
    volverEquipos: 'Back to Teams', volverEquipo: 'Back to the team',
    verAlineacion: nombre => `Show riders for ${nombre}`, ocultarAlineacion: nombre => `Hide riders for ${nombre}`,
    alineacionConfirmada: 'Confirmed lineup', previsionProvisional: 'Provisional lineup', verInscritos: 'Startlist',
    maillotAbrir: nombre => `Enlarge ${nombre} jersey`,
    maillotFrente: nombre => `${nombre} jersey, front view`,
    maillotEspalda: nombre => `${nombre} jersey, back view`,
    maillotAnuncioFrente: nombre => `Front view of ${nombre} jersey`,
    maillotAnuncioEspalda: nombre => `Back view of ${nombre} jersey`,
    maillotVerEspalda: 'Show back', maillotVerFrente: 'Show front', cerrar: 'Close',
    redWeb: nombre => `${nombre} official website`,
    redInstagram: nombre => `${nombre} on Instagram`,
    redX: nombre => `${nombre} on X`,
    redTiktok: nombre => `${nombre} on TikTok`,
    redesEquipo: nombre => `${nombre} official links`,
    fotoAmpliar: nombre => `Enlarge photo of ${nombre}`,
    noEncontrado: 'Page not found', noEncontradoTexto: season => `This rider or team has no page in Teams. There is one for every men's and women's WorldTeam and ProTeam of ${season} and for each of their riders.`,
    irEquipos: season => `See the ${season} teams`,
    ciclocross: 'Cyclocross', ruta: 'Road', disciplina: 'Discipline',
    volverCx: 'Back to Cyclocross',
    corredorCxTitulo: (nombre, season) => `${nombre}: ${season} cyclocross results and upcoming races`,
    corredorCxDescripcion: (nombre, season) => `${season} cyclocross profile for ${nombre}: personal details, series standings, upcoming races and results.`,
    generalesDe: season => `${season} standings`,
    tiempo: 'Time', tiempoLargo: 'Time or gap',
    ptsCorto: 'pts',
    carrerasCx: n => `${n} ${n === 1 ? 'race' : 'races'}`,
    victoriasCortas: n => `${n} ${n === 1 ? 'win' : 'wins'}`,
    podiosCortos: n => `${n} ${n === 1 ? 'podium' : 'podiums'}`,
  },
};

export async function crearFamiliaEquipos({ lang, headerHtml, pie, huella }) {
  const en = lang === 'en';
  const T = TEXTOS[en ? 'en' : 'es'];
  const { DIVISIONS, buildMarket, divButtonsHtml, divisionName, marketStripesHtml, teamColors, teamGridHtml } = await load('js/fichajes-html.js');
  const { teamMarkHtml, teamStripes } = await load('js/team-appearance.js');
  const { BACK_ICON } = await load('js/header-html.js');
  const { SEP, categoryBadge, cleanFeminineName, countryFlag, esc, inhouseResultsUrl, mobileTopbarHtml, placeholderStartlistUrl, raceName, raceUrl, regionName, stageLabel, startlistUrl } = await load('js/shared.js');
  const { isRedundantTimeTrialType } = await load('js/shared/stage-labels.js');
  const { jornadaUrl } = await load('js/shared/urls.js');
  const { designsMap, riderJerseyHtml } = await load('js/jerseys.js');
  const { riderMark } = await load('js/startlist/marks.js');
  const { irmDescription, irmLabel } = await load('js/results/uci-irm.js');
  const { t } = await load('js/i18n.js');
  const { TEMPORADA_EQUIPOS, cxRiderPathFromId, riderPathFromId, teamPathFromSlug, teamsHomeUrl } = await load('js/equipos-alcance.js');
  const { cxClassLabel, cxRaceName, cxRacePageUrl, cxResultCell, cxTournamentPageUrl } = await load('js/cx/presentation.js');
  const { cxDuration, cxPoints } = await load('js/cx/editor-logic.js');
  const { secondsToGap } = await load('js/results/time.js');
  const SEASON = TEMPORADA_EQUIPOS;
  const ANIOS = [SEASON, SEASON - 1];
  const ABS = en ? BASE_EN : BASE;
  const OTRO = en ? BASE : BASE_EN;
  const ruta = url => url.replace(/^\/|\/$/g, '');
  const portadaUrl = teamsHomeUrl(en);
  const equipoUrl = slug => teamPathFromSlug(slug, en);
  const fichajesUrl = slug => `${en ? '/en/transfers/' : '/fichajes/'}?team=${encodeURIComponent(slug)}`;
  const corredorUrl = id => riderPathFromId(id, en);
  const cxCorredorUrl = id => cxRiderPathFromId(id, en);
  const cxPortadaUrl = en ? '/en/cyclocross/' : '/ciclocross/';
  const locale = en ? 'en-GB' : 'es-ES';
  // URL absoluta de la otra lengua: /en/teams/x/ ↔ /equipos/x/.
  const absoluta = url => `${BASE}${url}`;
  const alterna = (url, otra) => `${BASE}${otra}`;

  // ── Fechas y números ─────────────────────────────────────────────
  const partes = iso => String(iso).slice(0, 10).split('-').map(Number);
  const fecha = iso => { const [, m, d] = partes(iso); return `${d}/${m}`; };
  const fechaCorta = iso => { const [y, m, d] = partes(iso); return `${d}.${m}.${y}`; };
  const rango = (a, b) => {
    if (!b || a === b) return fecha(a);
    const [, ma, da] = partes(a), [, mb, db] = partes(b);
    return ma === mb ? `${da}-${db}/${mb}` : `${fecha(a)}-${fecha(b)}`;
  };
  const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' });
  const edad = nacimiento => {
    if (!nacimiento) return null;
    const [y, m, d] = partes(nacimiento), [hy, hm, hd] = partes(hoy());
    return hy - y - (hm < m || (hm === m && hd < d) ? 1 : 0);
  };
  // «1.º»; en equipos femeninos y corredoras, «1.ª».
  const ord = (p, femenina = false) => {
    if (!en) return `${p}.${femenina ? 'ª' : 'º'}`;
    const resto = p % 100;
    const sufijo = resto >= 11 && resto <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[p % 10] || 'th');
    return `${p}${sufijo}`;
  };
  const decimal = en ? '.' : ',';
  const num = valor => {
    if (valor == null || valor === '') return '';
    const n = Number(valor);
    if (!Number.isFinite(n) || n === 0) return n === 0 ? '' : '';
    return String(Math.round(n * 10) / 10).replace('.', decimal);
  };
  const miles = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, en ? ',' : '.');

  // ── Piezas comunes ───────────────────────────────────────────────
  const bandera = (codigo, outline = false, alt = '') => countryFlag(codigo, { outline, alt });
  const nombreCompleto = r => [r.firstName, r.lastName].filter(Boolean).join(' ');
  const iniciales = r => {
    const apellido = String(r.lastName || '').replace(/^(de la |de los |de |del |van der |van den |van |von |da |di |le )/i, '');
    return `${String(r.firstName || '').charAt(0)}${apellido.charAt(0)}`.toUpperCase();
  };
  const colores = equipo => teamColors({ prevColorsByTeamId: new Map(equipo.colores.prev ? [[equipo.teamId, equipo.colores.prev]] : []) }, equipo.colores.season || { teamId: equipo.teamId });
  const estilo = c => `background:${c.background};color:${c.text}`;
  // Cuadro de tres franjas del equipo, como en Fichajes y Resultados; sin colores publicados, vacío.
  const franjas = equipo => marketStripesHtml({ prevColorsByTeamId: new Map(equipo.colores.prev ? [[equipo.teamId, equipo.colores.prev]] : []) }, equipo.colores.season || { teamId: equipo.teamId });
  // Marca visual unificada (20 px por defecto): maillot mini -256.webp si existe, o .team-stripes como respaldo (nunca ambos).
  const marcaEquipo = (equipo, size = 'md') => (equipo?.jerseyUrl
    ? teamMarkHtml({ jerseyUrl: equipo.jerseyUrl }, { size })
    : franjas(equipo));
  // Miniatura de 256 px del maillot del equipo (misma clave que la de 1024 px).
  const maillotThumb = url => (url ? url.replace(/-1024\.webp$/, '-256.webp') : null);
  // Vista trasera del maillot (1024 px): solo si la URL frontal sigue la convención `-frente-1024.webp`.
  const maillotEspalda = url => (url && /-frente-1024\.webp$/.test(url) ? url.replace(/-frente-1024\.webp$/, '-espalda-1024.webp') : null);
  const avatar = (r, c, tamano, foto = null) => {
    const src = foto || r.photoThumbUrl;
    if (src) return `<img class="eq-avatar eq-avatar--${tamano}" src="${attr(src)}" alt="" loading="lazy" decoding="async" data-ini="${attr(iniciales(r))}">`;
    const colorStyle = c && c.background ? ` style="${estilo(c)}"` : '';
    return `<span class="eq-avatar eq-avatar--${tamano} eq-avatar--ini"${colorStyle} aria-hidden="true">${esc(iniciales(r))}</span>`;
  };
  const avatarGrande = (r, c) => {
    const src = r.photoUrl || r.photoThumbUrl;
    if (!src) return avatar(r, c, 'lg');
    const nombre = nombreCompleto(r);
    return `<button type="button" class="eq-avatar-btn" data-rider-photo data-photo-src="${attr(src)}" data-photo-name="${attr(nombre)}" data-close-label="${attr(T.cerrar)}" aria-label="${attr(T.fotoAmpliar(nombre))}">${avatar(r, c, 'lg', src)}</button>`;
  };
  const masBtn = texto => `<div class="eq-more"><button class="feed-more" type="button">${esc(texto)}</button></div>`;
  // «Más» / «Menos» junto al titular de un bloque.
  const masCabecera = () => `<button type="button" class="eq-head-more" data-proximas-toggle aria-expanded="false" data-mas="${attr(T.mas)}" data-menos="${attr(T.menos)}">${esc(T.mas)}</button>`;
  const vacio = texto => `<div class="tr-empty">${esc(texto)}</div>`;
  // Los Campeonatos Nacionales van sin logo ni hueco de logo, igual que en Calendario.
  const logoMini = x => (x.uciCategory === 'CN' ? '' : x.logoUrl
    ? `<img class="race-logo-img eq-logo" src="${attr(x.logoUrl)}" alt="" loading="lazy" decoding="async">`
    : '<span class="race-logo-img logo-ph eq-logo" aria-hidden="true"></span>');
  const banderaCarrera = x => (x.hideFlag ? '' : bandera(x.countryCode, true));
  const carrera = x => ({ id: x.raceId, slug: x.slug, slugEn: x.slugEn, name: x.name, nameEn: x.nameEn });
  const nombreCarrera = (x, femenina = false) => cleanFeminineName(raceName(carrera(x)), femenina ? 'female' : '');
  const raceCell = (x, femenina = false, detalle = '') => `<span class="eq-line__race">${logoMini(x)}${banderaCarrera(x)}<span class="eq-line__name">${esc(nombreCarrera(x, femenina))}</span>${detalle}</span>`;
  const fechaCelda = (x, desde = x.startDate, hasta = x.endDate) => `<span class="eq-line__date">${rango(desde, hasta)}</span>`;
  const crono = (tt, nombre = '') => (tt && !isRedundantTimeTrialType(tt, null, nombre)
    ? ` <span class="stage-type stage-type--chrono">${esc(t(`types.${tt}`))}</span>` : '');
  const badge = (x, femenina = false) => categoryBadge(x.uciCategory, !femenina && x.gender === 'female');
  const resultados = (x, n = null, sufijo = '', clase = '') => {
    const url = inhouseResultsUrl(carrera(x), n, sufijo);
    return url ? `${url}${clase ? `#${clase}` : ''}` : null;
  };
  const enlace = (url, html, cls = '', titulo = '') => (url
    ? `<a${cls ? ` class="${cls}"` : ''} href="${attr(url)}"${titulo ? ` title="${attr(titulo)}" aria-label="${attr(titulo)}"` : ''}>${html}</a>`
    : `<span${cls ? ` class="${cls}"` : ''}${titulo ? ` title="${attr(titulo)}" aria-label="${attr(titulo)}"` : ''}>${html}</span>`);
  const posTxt = (p, irm, femenina = false) => (irm ? esc(irmLabel(irm, lang)) : p == null ? '—' : ord(p, femenina));
  const posCls = (p, irm) => (irm ? ' is-irm' : p === 1 ? ' is-win' : p != null && p <= 3 ? ' is-podium' : '');
  const posTitulo = (irm, female) => (irm ? irmDescription(irm, lang, female) : '');

  // Lista compacta: `max` filas a la vista y el resto ocultas tras el botón; con `anios`, una cabecera por año.
  function lineas(items, fila, max, { anios = false } = {}) {
    let html = '';
    let anio = null;
    items.forEach((x, at) => {
      const oculto = at >= max ? ' hidden' : '';
      if (anios && x.anio !== anio) { html += `<div class="eq-line-year"${oculto}>${x.anio}</div>`; anio = x.anio; }
      html += fila(x, oculto);
    });
    return `<div class="eq-lines">${html}</div>`;
  }
  const ICONO_CONFIRMADO = '<svg class="eq-confirm__svg" width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true"><rect width="18" height="18" rx="4" fill="var(--accent)"/><path d="M5 9.5L7.5 12L13 6.5" stroke="var(--btn-primary-text)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICONO_CORREDORES = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  const ICONO_FLECHA = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  const upcomingUrl = x => {
    const obj = { ...carrera(x), isCancelled: x.isCancelled, startlistImportedAt: x.startlistImportedAt };
    if (x.hasDays === false) return placeholderStartlistUrl(obj);
    if (x.raceFormat === 'one_day' && x.firstDay) return jornadaUrl(x.firstDay);
    return raceUrl(obj);
  };
  const raceLine = (x, oculto = '', femenina = false) => {
    const url = upcomingUrl(x);
    const cuerpo = `${fechaCelda(x)}${raceCell(x, femenina)}<span class="eq-line__cat">${badge(x, femenina)}</span>`;
    return url ? `<a class="eq-line" href="${attr(url)}"${oculto}>${cuerpo}</a>` : `<div class="eq-line"${oculto}>${cuerpo}</div>`;
  };
  const teamRaceLine = (x, oculto = '', { femenina = false, coloresEquipo, hayAlineaciones = false } = {}) => {
    const obj = { ...carrera(x), isCancelled: x.isCancelled, startlistImportedAt: x.startlistImportedAt };
    const url = upcomingUrl(x);
    const urlInscritos = x.hasDays === false ? placeholderStartlistUrl(obj) : startlistUrl(obj);
    const riders = Array.isArray(x.riders) ? x.riders : [];
    const confirmada = Boolean(x.isConfirmed || (x.isProvisional === false && riders.length > 0));
    const nombre = nombreCarrera(x, femenina);
    const principal = `${fechaCelda(x)}${raceCell(x, femenina)}`;
    const zonaEnlace = url
      ? `<a class="eq-line__main" href="${attr(url)}">${principal}</a>`
      : `<div class="eq-line__main">${principal}</div>`;
    const tic = confirmada
      ? `<span class="eq-confirm" title="${attr(T.alineacionConfirmada)}" aria-label="${attr(T.alineacionConfirmada)}">${ICONO_CONFIRMADO}</span>`
      : '';
    const panelId = `eq-lineup-${String(x.raceId || '').replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const botonAlineacion = riders.length
      ? `<button type="button" class="eq-lineup-btn" data-lineup-toggle aria-expanded="false" aria-controls="${attr(panelId)}" title="${attr(T.verAlineacion(nombre))}" aria-label="${attr(T.verAlineacion(nombre))}" data-abrir="${attr(T.verAlineacion(nombre))}" data-cerrar="${attr(T.ocultarAlineacion(nombre))}">${ICONO_CORREDORES}</button>`
      : '';
    const cola = `<span class="eq-line__tail">${tic}<span class="eq-line__cat">${badge(x, femenina)}</span>${hayAlineaciones ? `<span class="eq-lineup-slot">${botonAlineacion}</span>` : ''}</span>`;
    let panel = '';
    if (riders.length) {
      const conDorsal = riders.some(r => r.dorsal > 0);
      const conFotos = riders.some(r => r.photoThumbUrl);
      const filas = riders.map(r => {
        const rNombre = nombreCompleto(r);
        const rUrl = r.ficha && r.riderId ? corredorUrl(r.riderId) : null;
        const inner = (conDorsal ? `<span class="eq-lineup__dorsal">${r.dorsal > 0 ? r.dorsal : ''}</span>` : '')
          + (conFotos ? avatar(r, coloresEquipo, 'xs') : '')
          + (r.countryCode ? bandera(r.countryCode, true) : '')
          + `<span class="eq-lineup__name" translate="no">${esc(rNombre)}</span>`;
        return rUrl
          ? `<a class="eq-lineup__rider eq-lineup__rider--link" href="${attr(rUrl)}">${inner}</a>`
          : `<div class="eq-lineup__rider">${inner}</div>`;
      }).join('');
      const piePanel = `<div class="eq-lineup__foot"><span class="eq-lineup__status">${esc(confirmada ? T.alineacionConfirmada : T.previsionProvisional)}</span>${urlInscritos ? `<a class="eq-lineup__more" href="${attr(urlInscritos)}">${esc(T.verInscritos)}${ICONO_FLECHA}</a>` : ''}</div>`;
      panel = `<div class="eq-lineup" id="${attr(panelId)}" hidden><div class="eq-lineup__riders">${filas}</div>${piePanel}</div>`;
    }
    return `<div class="eq-line-wrap"${oculto}><div class="eq-line eq-line--team">${zonaEnlace}${cola}</div>${panel}</div>`;
  };
  const teamResultLine = (x, oculto = '', femenina = false) => {
    const url = resultados(x, null, '', x.raceFormat === 'stage_race' ? 'gc' : '');
    const nombre = nombreCompleto({ firstName: x.riderFirstName, lastName: x.riderLastName });
    const cuerpo = `${fechaCelda(x)}${raceCell(x, femenina)}<span class="eq-line__rider" title="${attr(nombre)}" translate="no">${esc(x.riderLastName || nombre)}</span><span class="eq-line__pos${posCls(x.rank)}">${posTxt(x.rank, null, femenina)}</span>`;
    return url ? `<a class="eq-line eq-line--res" href="${attr(url)}"${oculto}>${cuerpo}</a>` : `<div class="eq-line eq-line--res"${oculto}>${cuerpo}</div>`;
  };

  // Victorias de la temporada (season_wins): etapa, general final o prueba de un día. En la página del equipo, con
  // el apellido de quien ganó; una contrarreloj por equipos es de todos.
  const winLine = (x, oculto = '', { femenina = false, conCorredor = false } = {}) => {
    const url = x.kind === 'stage' ? resultados(x, x.stageNumber, x.stageSuffix || '', 'stage') : resultados(x, null, '', x.kind === 'gc' ? 'gc' : '');
    const que = x.kind === 'stage' ? `${esc(stageLabel(x.stageNumber, x.stageSuffix || ''))}${crono(x.timeTrial)}` : x.kind === 'gc' ? esc(T.general) : '';
    const nombre = nombreCompleto({ firstName: x.riderFirstName, lastName: x.riderLastName });
    const cuerpo = `${fechaCelda(x, x.winDate, x.winDate)}${raceCell(x, femenina, que ? `<span class="eq-line__what">${que}</span>` : '')}`
      + (conCorredor ? `<span class="eq-line__rider"${nombre ? ` title="${attr(nombre)}"` : ''} translate="no">${esc(x.riderLastName || nombre)}</span>` : `<span class="eq-line__cat">${badge(x, femenina)}</span>`);
    return url ? `<a class="eq-line eq-line--win" href="${attr(url)}"${oculto}>${cuerpo}</a>` : `<div class="eq-line eq-line--win"${oculto}>${cuerpo}</div>`;
  };
  const bloqueVictorias = (victorias, opciones) => {
    if (!victorias.length) return '';
    const mas = victorias.length > 5 ? masCabecera() : '';
    return `<section class="eq-list"><div class="tr-section-head"><h2 class="tr-section-title">${esc(T.victorias(SEASON))}${SEP}<span>${victorias.length}</span></h2>${mas}</div>${lineas(victorias, (x, o) => winLine(x, o, opciones), 5)}</section>\n`;
  };

  // ── Cabecera, pie y documento ────────────────────────────────────
  function documento({ slug, url, otra, campos, html, titulo, volver = null, clase = '', fondo = null, robots = null, active = 'teams', topbarTrailing = '', preloadImagen = null, preloadJerseys = false }) {
    const clave = `equipos-${lang}/${slug}`;
    const version = huella(html);
    const { equipos: activos } = ACTIVOS;
    const extraHead = `<meta name="cc:clave" content="${attr(clave)}"><meta name="cc:v" content="${version}"><link rel="modulepreload" fetchpriority="low" href="${activos.isla}">`
      + (preloadImagen ? `<link rel="preload" as="image" href="${attr(preloadImagen)}" fetchpriority="high">` : '')
      + ((preloadImagen || preloadJerseys) ? `<script>document.documentElement.classList.add('cc-booting')</script>` : '');
    const head = cabezaPagina(lang, {
      titulo: `${campos.titulo} - ${T.sitio}`, descripcion: campos.descripcion,
      canonica: absoluta(url), alterna: otra ? alterna(url, otra) : null,
      ld: campos.ld || [], ...(campos.imagen ? { imagen: campos.imagen } : {}), ...(robots ? { robots } : {}),
    }, { tema: ACTIVOS.tema, fuente: ACTIVOS.fuente, css: activos.css, conSupabase: false }, extraHead);
    const topbar = volver || topbarTrailing ? mobileTopbarHtml({ title: titulo, trailingHtml: topbarTrailing }) : '';
    let cabecera = headerHtml({ lang, hasBack: Boolean(volver), active, topbar });
    // La portada usa la cabecera principal completa también en móvil (como Resultados y Vídeos).
    // Sin JS, la flecha lleva a su destino propio (al equipo o a Equipos), no a la portada del sitio.
    if (volver) cabecera = cabecera.replace(/<a class="back-btn" id="backBtn" href="[^"]*" aria-label="[^"]*">/, `<a class="back-btn" id="backBtn" href="${attr(volver.url)}" aria-label="${attr(volver.etiqueta)}">`);
    const atributos = [`id="main"`, `class="tr-main${clase ? ` ${clase}` : ''}"`, 'tabindex="-1"', `data-clave="${attr(clave)}"`,
      volver ? `data-volver="${attr(volver.url)}" data-volver-etiqueta="${attr(volver.etiqueta)}"` : '',
      fondo ? `data-fondo="${attr(fondo.background)}" data-texto="${attr(fondo.text)}"` : ''].filter(Boolean).join(' ');
    const pagina = `${head}<body>\n${RESERVA_ANDROID}\n<header class="site-header" id="siteHeader"${volver ? ' data-back' : ''}>${cabecera}</header>\n<main ${atributos}>\n${html}\n</main>\n${pie()}\n`
      + `<script defer src="${ACTIVOS.clasicos}"></script>\n<script type="module" src="${activos.isla}"></script>\n</body>\n</html>\n`;
    return { slug, clave, version, pagina, raceId: DUEÑO_EQUIPOS, dayId: slug, fragmento: null, datos: null, ruta: ruta(url) };
  }
  let ACTIVOS = null;
  const migasBase = () => [[T.inicio, `${ABS}/`], [T.equipos, absoluta(portadaUrl)]];

  // ── Portada ──────────────────────────────────────────────────────
  function portada(item) {
    const market = buildMarket({ seasons: item.mercado.seasons, prevSeasons: item.mercado.prevSeasons, transfers: [], extraTeams: [], teamCountries: item.mercado.teamCountries });
    const conPagina = new Set(item.equipos);
    const maillots = item.maillots || {};
    const href = s => (conPagina.has(s.teamId) ? equipoUrl(market.teamIdToSlug.get(s.teamId)) : portadaUrl);
    const leading = s => {
      const full = maillots[s.teamId];
      const thumb = maillotThumb(full);
      if (!thumb) return '';
      const back = maillotEspalda(full);
      return `<span class="eq-tile-jersey" role="button" tabindex="0" aria-label="${attr(T.maillotAbrir(s.name))}" data-jersey-front="${attr(full)}" data-jersey-name="${attr(s.name)}"${back ? ` data-jersey-back="${attr(back)}"` : ''} data-label-front="${attr(T.maillotFrente(s.name))}" data-label-back="${attr(T.maillotEspalda(s.name))}" data-announce-front="${attr(T.maillotAnuncioFrente(s.name))}" data-announce-back="${attr(T.maillotAnuncioEspalda(s.name))}" data-show-back="${attr(T.maillotVerEspalda)}" data-show-front="${attr(T.maillotVerFrente)}" data-close-label="${attr(T.cerrar)}"><img src="${attr(thumb)}" alt="" loading="eager" decoding="sync" data-wait-paint></span>`;
    };
    const bloques = DIVISIONS.map((div, at) => `<section class="eq-div-block" role="tabpanel" data-div="${div}"${at ? ' hidden' : ''}><h2 class="tr-section-title">${esc(DIVISIONES_PLURAL[div])}</h2><div class="tr-team-grid">${teamGridHtml(market, div, { href, leading })}</div></section>`).join('');
    const titulo = T.portada(SEASON);
    const html = `<div class="eq-home__head"><h1 class="tr-heading eq-portada-titulo">${esc(titulo)}</h1><div class="tr-div-btns" id="trDivBtns" role="tablist">${divButtonsHtml(DIVISIONS[0]).replace(/<button /g, '<button type="button" ')}</div></div>\n<div id="eqBloques">${bloques}</div>`;
    const total = item.equipos.length;
    const campos = {
      titulo: T.portadaTitulo(SEASON), descripcion: T.portadaDescripcion(SEASON, total),
      ld: [migasPagina(migasBase())],
    };
    const otra = teamsHomeUrl(!en);
    const paginas = [documento({ slug: 'portada', url: portadaUrl, otra, campos, html, titulo, clase: 'eq-home', preloadJerseys: Object.keys(maillots).length > 0 })];
    // 404 de Equipos y Corredores: con estado 404 (nginx), sin indexar.
    const html404 = `<section class="eq-404"><h1 class="tr-heading">${esc(T.noEncontrado)}</h1><p>${esc(T.noEncontradoTexto(SEASON))}</p><p><a class="feed-more" href="${attr(portadaUrl)}">${esc(T.irEquipos(SEASON))}</a></p></section>`;
    const pagina404 = documento({ slug: '_404', url: `${portadaUrl}_404/`, otra: null, campos: { titulo: T.noEncontrado, descripcion: T.noEncontradoTexto(SEASON) }, html: html404, titulo: T.equipos, clase: 'eq-home', robots: 'noindex, follow', volver: { url: portadaUrl, etiqueta: T.volverEquipos } });
    // La 404 (noindex) no lleva canónica ni versiones por idioma: su dirección es la que pidió el visitante.
    pagina404.pagina = pagina404.pagina.replace(/\n<link rel="(?:canonical|alternate)" (?:hreflang="[^"]*" )?href="[^"]*"\/?>(?=\n)/g, '')
      .replace(/\n<meta property="og:url" content="[^"]*">/, '');
    paginas.push(pagina404);
    return paginas;
  }

  // ── Equipo ───────────────────────────────────────────────────────
  const ICONO_RED_WEB = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>';
  const ICONO_RED_INSTAGRAM = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>';
  const ICONO_RED_X = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  const ICONO_RED_TIKTOK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>';
  const REDES_EQUIPO = [
    ['websiteUrl', 'redWeb', ICONO_RED_WEB],
    ['instagramUrl', 'redInstagram', ICONO_RED_INSTAGRAM],
    ['xUrl', 'redX', ICONO_RED_X],
    ['tiktokUrl', 'redTiktok', ICONO_RED_TIKTOK],
  ];

  function enlacesEquipoHtml(equipo) {
    const enlaces = REDES_EQUIPO.flatMap(([campo, claveTexto, icono]) => {
      const raw = typeof equipo[campo] === 'string' ? equipo[campo].trim() : '';
      if (!/^https?:\/\/\S+$/i.test(raw)) return [];
      const titulo = T[claveTexto](equipo.name);
      return [`<a class="eq-social-link eq-social-link--${campo}" href="${attr(raw)}" target="_blank" rel="noopener noreferrer" aria-label="${attr(titulo)}" title="${attr(titulo)}">${icono}</a>`];
    });
    return enlaces.length
      ? `<nav class="eq-team-links" aria-label="${attr(T.redesEquipo(equipo.name))}">${enlaces.join('')}</nav>`
      : '';
  }

  function cabeceraEquipo(equipo, c, n) {
    const espalda = maillotEspalda(equipo.jerseyUrl);
    const maillot = equipo.jerseyUrl
      ? `<button type="button" class="eq-team-jersey" aria-label="${attr(T.maillotAbrir(equipo.name))}" data-jersey-front="${attr(equipo.jerseyUrl)}" data-jersey-name="${attr(equipo.name)}"${espalda ? ` data-jersey-back="${attr(espalda)}"` : ''} data-label-front="${attr(T.maillotFrente(equipo.name))}" data-label-back="${attr(T.maillotEspalda(equipo.name))}" data-announce-front="${attr(T.maillotAnuncioFrente(equipo.name))}" data-announce-back="${attr(T.maillotAnuncioEspalda(equipo.name))}" data-show-back="${attr(T.maillotVerEspalda)}" data-show-front="${attr(T.maillotVerFrente)}" data-close-label="${attr(T.cerrar)}"><img src="${attr(equipo.jerseyUrl)}" alt="" width="797" height="1024" fetchpriority="high" decoding="sync" data-wait-paint></button>`
      : '';
    const facts = [
      equipo.countryCode ? `<span class="tr-team-country">${bandera(equipo.countryCode)}<span>${esc(regionName(equipo.countryCode))}</span></span>` : '',
      `<span class="tr-team-header__cat">${esc(equipo.category)}</span>`,
      `<span class="tr-team-header__season">${SEASON}</span>`,
      `<span class="tr-team-header__count"><strong>${n}</strong> ${esc(T.ciclistas(n))}</span>`,
    ].filter(Boolean).join(SEP);
    const redes = enlacesEquipoHtml(equipo);
    return `<div class="tr-team-header${maillot ? ' tr-team-header--jersey' : ''}${redes ? ' tr-team-header--links' : ''}" style="${estilo(c)}">${maillot}<div class="tr-team-header__text"><div class="tr-team-header__top"><h1 class="tr-team-header__name" translate="no">${esc(equipo.name)}</h1></div>`
      + `<div class="tr-team-header__facts">${facts}</div></div>${redes}</div>`;
  }

  // Conmutador de orden de la plantilla, en ciclo de tres estados: Alfabético → Ránking UCI → Edad → Alfabético.
  // Lo enseña la isla; la lista (vistas anchas) viene de la A a la Z, las celdas (móvil) por ránking, y cada una lleva su puesto en los tres órdenes.
  const ICONO_AZ = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M20 8h-5"/><path d="M15 10V6.5a2.5 2.5 0 0 1 5 0V10"/><path d="M15 14h5l-5 6h5"/></svg>';
  const ICONO_RANKING = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><rect x="15" y="4" width="4" height="6" ry="2"/><path d="M17 20v-6h-2"/><path d="M15 20h4"/></svg>';
  const ICONO_EDAD = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
  const ordenBoton = () => `<button type="button" class="tr-sort-toggle eq-sort" data-squad-order data-orden="az" data-titulo-az="${attr(T.ordenAlfa)}" data-titulo-uci="${attr(T.ordenRanking)}" data-titulo-age="${attr(T.ordenEdad)}" aria-label="${attr(T.ordenRanking)}" title="${attr(T.ordenRanking)}" hidden>`
    + `<span data-icono="uci">${ICONO_RANKING}</span><span data-icono="age" hidden>${ICONO_EDAD}</span><span data-icono="az" hidden>${ICONO_AZ}</span></button>`;

  function equipoPagina(item) {
    const { equipo } = item;
    const c = colores(equipo);
    const femenina = equipo.gender === 'female' || equipo.category === 'WWT' || equipo.category === 'PRW';
    const orden = (a, b) => (a.lastName || '').localeCompare(b.lastName || '', 'es', { sensitivity: 'base' }) || (a.firstName || '').localeCompare(b.firstName || '', 'es', { sensitivity: 'base' });
    // Un corredor con dos afiliaciones de la temporada en el mismo equipo sale una vez.
    const vistos = new Set();
    const plantilla = item.plantilla.filter(r => !vistos.has(r.riderId) && vistos.add(r.riderId)).sort(orden);
    // Por ránking UCI individual, el mejor primero; sin puesto, detrás y de la A a la Z.
    const porRanking = [...plantilla].sort((a, b) => (a.uciRank ?? Infinity) - (b.uciRank ?? Infinity) || orden(a, b));
    const puestoRanking = new Map(porRanking.map((r, at) => [r.riderId, at]));
    // Por edad, el más veterano primero (fecha de nacimiento más antigua); sin fecha, detrás y de la A a la Z.
    const porEdad = [...plantilla].sort((a, b) => String(a.birthDate || '9999-99-99').localeCompare(String(b.birthDate || '9999-99-99')) || orden(a, b));
    const puestoEdad = new Map(porEdad.map((r, at) => [r.riderId, at]));
    const n = plantilla.length;
    const sinFotos = !plantilla.some(r => r.photoThumbUrl);
    const href = r => (r.ficha ? corredorUrl(r.riderId) : null);
    const ordenAttr = r => `data-az="${plantilla.indexOf(r)}" data-uci="${puestoRanking.get(r.riderId)}" data-age="${puestoEdad.get(r.riderId)}"`;
    const modalId = r => `eq-photo-modal-${String(r.riderId || '').replace(/[^a-zA-Z0-9_-]/g, '-')}`;
    const modalFotoUrl = r => r.photoUrl || r.photoThumbUrl?.replace(/-64\.webp$/, '-256.webp') || r.photoThumbUrl || null;
    const avatarPlantilla = (r, tamano, srcThumb) => {
      if (!srcThumb) return avatar(r, c, tamano);
      const nombre = nombreCompleto(r);
      const fullSrc = modalFotoUrl(r) || srcThumb;
      return `<button type="button" class="eq-avatar-btn eq-avatar-btn--roster" data-rider-photo data-photo-src="${attr(fullSrc)}" data-photo-name="${attr(nombre)}" data-modal-target="${attr(modalId(r))}" data-close-label="${attr(T.cerrar)}" aria-label="${attr(T.fotoAmpliar(nombre))}">${avatar(r, c, tamano, srcThumb)}</button>`;
    };
    const etiquetaCorredor = (r, anos) => [
      nombreCompleto(r),
      anos != null && T.edadLarga(anos),
      r.uciRank != null && T.rankingLargo(ord(r.uciRank, femenina)),
    ].filter(Boolean).join(', ');
    const fila = r => {
      const anos = edad(r.birthDate);
      const cuerpo = `<span class="eq-rank">${posTxt(r.uciRank, null, femenina)}</span>${avatarPlantilla(r, 'sm', r.photoThumbUrl)}<span class="tr-row__flag">${bandera(r.nationality)}</span><span class="tr-row__body"><strong translate="no">${esc(nombreCompleto(r))}</strong></span><span class="eq-age">${anos ?? ''}</span>`;
      return href(r)
        ? `<div class="tr-row tr-row--team tr-row--link tr-row--stretched eq-roster-row" ${ordenAttr(r)}><a class="tr-row__cover" href="${attr(href(r))}" aria-label="${attr(etiquetaCorredor(r, anos))}"></a>${cuerpo}</div>`
        : `<div class="tr-row tr-row--team eq-roster-row" ${ordenAttr(r)}>${cuerpo}</div>`;
    };
    // Celda de móvil, con la edad o, en el orden por ránking, el puesto UCI (css/equipos.css): la foto va a 40 px, así que lleva la de 256 (se sube junto a la miniatura, con la misma clave).
    const celda = r => {
      const anos = edad(r.birthDate);
      const foto = r.photoThumbUrl?.replace(/-64\.webp$/, '-256.webp') || r.photoThumbUrl || null;
      const cuerpo = `${avatarPlantilla(r, 'md', foto)}<span class="eq-tile__body"><span class="eq-tile__top">${bandera(r.nationality)}<span class="eq-tile__first" translate="no">${esc(r.firstName || '')}</span><span class="eq-age">${anos ?? ''}</span><span class="eq-tile__rank">${posTxt(r.uciRank, null, femenina)}</span></span><strong class="eq-tile__last" translate="no">${esc(r.lastName || '')}</strong></span>`;
      return href(r)
        ? `<div class="eq-tile eq-tile--link" ${ordenAttr(r)}><a class="tr-row__cover" href="${attr(href(r))}" aria-label="${attr(etiquetaCorredor(r, anos))}"></a>${cuerpo}</div>`
        : `<div class="eq-tile" ${ordenAttr(r)}>${cuerpo}</div>`;
    };
    const modalesPlantilla = plantilla.filter(r => modalFotoUrl(r)).map(r => {
      const nombre = nombreCompleto(r);
      return `<template id="${attr(modalId(r))}"><span class="eq-card__name">${bandera(r.nationality, false, regionName(r.nationality) || '')} <span translate="no">${esc(nombre)}</span></span>${factsFilasCorredor(r, equipo)}</template>`;
    }).join('');
    const proximas = item.proximas;
    const hayAlineaciones = proximas.some(x => Array.isArray(x.riders) && x.riders.length > 0);
    const disputadas = ANIOS.flatMap(anio => (item.disputadas[anio] || []).map(x => ({ ...x, anio })));
    const fichajesSlug = equipo.marketSlug || equipo.slug.replace(/-\d{4}$/, '');
    const html = `<div id="trTeamView">${cabeceraEquipo(equipo, c, n)}
<div class="tr-team-sections">
<div class="tr-team-col"><section class="eq-roster${sinFotos ? ' eq-roster--sin-fotos' : ''}"><div class="tr-section-head"><h2 class="tr-section-title">${esc(T.plantilla(SEASON))}</h2><span class="eq-head-actions"><a class="eq-head-more" href="${attr(fichajesUrl(fichajesSlug))}">${esc(T.movimientos)}</a>${n > 1 ? ordenBoton() : ''}</span></div>
<div class="eq-roster-list" data-orden="az">${plantilla.map(fila).join('')}</div>
<div class="eq-roster-tiles" data-orden="uci">${porRanking.map(celda).join('')}</div>
${n > 12 ? `<div class="eq-roster-more">${masBtn(T.verCorredores(n, femenina))}</div>` : ''}</section></div>
<div class="tr-team-col">
${proximas.length ? `<section class="eq-list"><div class="tr-section-head"><h2 class="tr-section-title">${esc(T.proximasEquipo)}</h2></div>
${lineas(proximas, (x, o) => teamRaceLine(x, o, { femenina, coloresEquipo: c, hayAlineaciones }), 10)}${proximas.length > 10 ? masBtn(T.verTodas) : ''}</section>\n` : ''}${bloqueVictorias(item.victorias, { femenina, conCorredor: true })}<section class="eq-list"><div class="tr-section-head"><h2 class="tr-section-title">${esc(T.disputadas)}</h2></div>
${disputadas.length ? `${lineas(disputadas, (x, o) => teamResultLine(x, o, femenina), 16, { anios: true })}${disputadas.length > 16 ? masBtn(T.verTodas) : ''}` : vacio(T.sinDisputadas)}</section>
</div>
</div>${modalesPlantilla ? `<div class="eq-roster-modals" hidden>${modalesPlantilla}</div>` : ''}</div>`;
    const url = equipoUrl(equipo.slug);
    const division = divisionName(equipo);
    // Equipos femeninos con el mismo nombre que el masculino (Movistar Team, Lidl-Trek…):
    // en el SEO se diferencian con «femenino» / «Women» para no duplicar título ni datos estructurados.
    const nombreSeo = equipo.femeninoRepetido ? (en ? `${equipo.name} Women` : `${equipo.name} femenino`) : equipo.name;
    const equipoSameAs = entidadSameAs(equipo);
    const ld = [
      migasPagina([...migasBase(), [nombreSeo, absoluta(url)]]),
      {
        '@context': 'https://schema.org', '@type': 'SportsTeam', name: nombreSeo, sport: en ? 'Road cycling' : 'Ciclismo en ruta', url: absoluta(url),
        ...(equipo.countryCode ? { location: { '@type': 'Country', name: regionName(equipo.countryCode) } } : {}),
        ...(equipoSameAs.length ? { sameAs: equipoSameAs.length === 1 ? equipoSameAs[0] : equipoSameAs } : {}),
        athlete: plantilla.filter(r => r.ficha).map(r => ({ '@type': 'Person', name: nombreCompleto(r), url: absoluta(corredorUrl(r.riderId)) })),
      },
    ];
    return documento({
      slug: `equipo/${equipo.slug}`, url, otra: teamPathFromSlug(equipo.slug, !en), html, titulo: equipo.name, clase: 'eq-team', fondo: c,
      campos: { titulo: T.equipoTitulo(nombreSeo, SEASON), descripcion: T.equipoDescripcion(nombreSeo, division, SEASON, n), ld },
      volver: { url: portadaUrl, etiqueta: T.volverEquipos },
      preloadImagen: equipo.jerseyUrl || null,
    });
  }

  // ── Corredor ─────────────────────────────────────────────────────
  // Trayectoria: al final de la tarjeta en vistas anchas; en móvil, plegada tras el botón de la cabecera.
  // Un tramo, en dos cifras (’22-25), abierto si no tiene final (’26-); un año suelto, con las cuatro.
  const tramo = x => {
    if (x.yearFrom === x.yearTo) return x.yearTo;
    const cifras = anio => (anio ? String(anio).slice(2) : '');
    return `<span aria-hidden="true">’${cifras(x.yearFrom)}-${cifras(x.yearTo)}</span><span class="sr-only">${x.yearTo ? `${x.yearFrom}-${x.yearTo}` : T.desde(x.yearFrom)}</span>`;
  };
  function listaTrayectoria(trayectoria, femenina) {
    if (!trayectoria.length) return '';
    const marca = riderMark('trainee', femenina);
    return `<div class="eq-career" id="eqCareer"><h2 class="eq-career__title">${esc(T.trayectoria)}</h2><ul class="eq-career__list">${trayectoria.map(x => {
      const nombre = `<span class="eq-career__name" translate="no">${esc(x.teamName)}</span>`;
      return `<li><span class="eq-career__years">${tramo(x)}</span>${x.slug ? `<a href="${attr(equipoUrl(x.slug))}">${nombre}</a>` : nombre}`
        + `${x.isTrainee ? `<button type="button" class="rider-mark rider-mark--trainee" aria-label="${attr(marca.label)}"><span>${esc(marca.letter)}</span></button>` : ''}</li>`;
    }).join('')}</ul></div>`;
  }

  const ICONO_DESPLEGAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  function factsFilasCorredor(r, equipo) {
    const anos = edad(r.birthDate);
    const altura = r.heightCm ? `${(r.heightCm / 100).toFixed(2).replace('.', decimal)} m` : '';
    const peso = r.weightKg ? `${Math.round(r.weightKg)} kg` : '';
    // Sin repetir la bandera del nombre: con otro país de nacimiento, su bandera delante de la ciudad.
    const otroPais = r.birthPlaceCountry && String(r.birthPlaceCountry).toUpperCase() !== String(r.nationality || '').toUpperCase();
    const lugar = r.birthPlace ? (otroPais ? `<span class="eq-place">${bandera(r.birthPlaceCountry)}<span>${esc(r.birthPlace)}</span></span>` : esc(r.birthPlace)) : '';
    const url = equipoUrl(equipo.slug);
    const cuadro = marcaEquipo(equipo, 'md');
    const nacTexto = r.birthDate ? (anos != null ? `${fechaCorta(r.birthDate)} (${T.edadLarga(anos)})` : fechaCorta(r.birthDate)) : '';
    const filas = [
      [T.equipo, `<a class="eq-team-link" href="${attr(url)}">${cuadro}<strong translate="no">${esc(equipo.name)}</strong></a>`],
      nacTexto && [T.nacimiento, nacTexto],
      lugar && [T.lugar, lugar],
      altura && [T.altura, `<strong>${altura}</strong>`],
      peso && [T.peso, `<strong>${peso}</strong>`],
    ].filter(Boolean);
    return `<dl class="eq-facts">${filas.map(([k, v]) => `<div class="eq-facts__row"><dt>${Array.isArray(k) ? `${esc(k[0])}<span class="sr-only">${esc(k[1])}</span>` : esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }

  function fichaCorredor(r, equipo, c, trayectoria, switchHtml = '') {
    const anos = edad(r.birthDate);
    const altura = r.heightCm ? `${(r.heightCm / 100).toFixed(2).replace('.', decimal)} m` : '';
    const peso = r.weightKg ? `${Math.round(r.weightKg)} kg` : '';
    // Sin repetir la bandera del nombre: con otro país de nacimiento, su bandera delante de la ciudad.
    const otroPais = r.birthPlaceCountry && String(r.birthPlaceCountry).toUpperCase() !== String(r.nationality || '').toUpperCase();
    const lugar = r.birthPlace ? (otroPais ? `<span class="eq-place">${bandera(r.birthPlaceCountry)}<span>${esc(r.birthPlace)}</span></span>` : esc(r.birthPlace)) : '';
    const url = equipoUrl(equipo.slug);
    const cuadro = marcaEquipo(equipo, 'md');
    // Cabecera compacta móvil neutra (lámina 03): equipo con maillot 20 px; edad | altura | peso | lugar; Trayectoria ⌄.
    const sepCompacto = '<span class="sep eq-card__sep" aria-hidden="true">·</span>';
    const linea = trozos => {
      const partes = trozos.filter(Boolean);
      return partes.length ? `<p class="eq-card__line">${partes.join(sepCompacto)}</p>` : '';
    };
    const metaCompacta = [
      anos != null && `<span class="eq-card__fixed">${esc(T.edadLarga(anos))}</span>`,
      altura && `<span class="eq-card__fixed">${esc(altura)}</span>`,
      peso && `<span class="eq-card__fixed">${esc(peso)}</span>`,
      lugar && `<span class="eq-card__shrink">${lugar}</span>`,
    ];
    const compacta = `<div class="eq-card__compact">${linea([`<span class="eq-card__shrink"><a class="eq-card__team" href="${attr(url)}">${cuadro}<strong translate="no">${esc(equipo.name)}</strong></a></span>`])}`
      + `${linea(metaCompacta)}${trayectoria.length ? `<button type="button" class="eq-card__career" data-career-toggle aria-expanded="false" aria-controls="eqCareer">${esc(T.trayectoria)}${ICONO_DESPLEGAR}</button>` : ''}</div>`;
    const conColor = Boolean(c && c.background && c.background !== 'var(--bg-card)');
    const estiloCard = conColor ? ` style="--eq-bg:${attr(c.background)};--eq-fg:${attr(c.text)}"` : '';
    return `<section class="eq-card${conColor ? ' eq-card--colored' : ''}"${estiloCard} aria-label="${attr(r.gender === 'female' ? T.datosCorredora : T.datosCorredor)}">
<div class="eq-card__head">${avatarGrande(r, c)}
<div class="eq-card__id"><h1 class="eq-card__name">${bandera(r.nationality, false, regionName(r.nationality) || '')} <span translate="no">${esc(nombreCompleto(r))}</span></h1>${switchHtml}${compacta}</div></div>
${factsFilasCorredor(r, equipo)}${listaTrayectoria(trayectoria, r.gender === 'female')}
</section>`;
  }

  // Tabla de resultados del corredor: una fila por carrera y, en vueltas, sus clasificaciones y etapas debajo.
  function tablaResultados(items, max, contexto, { anios = false, todos = items } = {}) {
    const { designs, gender, riderId } = contexto;
    const female = gender === 'female';
    const conPuntos = items.some(x =>
      num(x.uciPoints) !== ''
      || (x.classifications || []).some(cl => num(cl.uciPoints) !== '')
      || (x.stages || []).some(st => num(st.uciPoints) !== ''));
    let anio = null;
    let uid = 0;
    // Solo maillots de líder: los de campeón (nacional, mundial, europeo) no se repiten en cada resultado.
    const maillot = (m, prefijo) => (m && m.jerseyKind !== 'champion' ? riderJerseyHtml({ ...m, globalRiderId: riderId }, { designs, lang, gender, idPrefix: prefijo }) : '');
    const cuerpos = items.map((x, at) => {
      const oculto = at >= max ? ' hidden' : '';
      const cabAnio = anios && x.anio !== anio
        ? `<tbody class="eq-res__year"${oculto}><tr><td colspan="${conPuntos ? 5 : 4}"><span class="eq-res__year-n">${(anio = x.anio)}</span>${resumen(todos.filter(y => y.anio === x.anio))}</td></tr></tbody>`
        : '';
      const vuelta = x.raceFormat === 'stage_race';
      const k = `r${uid++}-`;
      const final = resultados(x, null, '', vuelta ? 'gc' : '');
      // El IRM de una etapa va solo en esa etapa y no se repite en la fila de la carrera; en clásicas, sí.
      const irmDeEtapa = vuelta && x.rank == null && (x.irmStageNumber != null || (x.stages || []).some(st => st.irm && st.irm === x.irm));
      const raceIrm = irmDeEtapa ? null : x.irm;
      const sinPuestoVuelta = vuelta && x.rank == null && !raceIrm;
      const nombreTxt = nombreCarrera(x, female);
      const nombre = `<span class="eq-res__race-cell">${logoMini(x)}${banderaCarrera(x)}${enlace(final, esc(nombreTxt))}${vuelta ? '' : crono(x.timeTrial, nombreTxt)}${x.irm ? '' : maillot(x.jersey, k)}</span>`;
      const tituloPos = posTitulo(raceIrm, female);
      const raceWin = x.rank === 1 && !raceIrm;
      const cab = `<tr class="eq-res__race${vuelta ? ' eq-res__race--stage' : ''}${final ? ' is-link' : ''}${raceWin ? ' is-win' : ''}"${final ? ` data-href="${attr(final)}"` : ''}><td class="eq-res__date">${rango(x.startDate, x.endDate)}</td>`
        + `<td class="eq-res__pos${posCls(x.rank, raceIrm)}">${sinPuestoVuelta ? '' : enlace(final, posTxt(x.rank, raceIrm, female), '', tituloPos)}</td><td class="eq-res__name">${nombre}</td>`
        + `<td class="eq-res__cat">${badge(x, female)}</td>${conPuntos ? `<td class="eq-res__num eq-res__pts">${num(x.uciPoints)}</td>` : ''}</tr>`;
      const clases = (x.classifications || []).filter(cl => T.clases[cl.classKind] && (cl.rank != null || cl.irm));
      const subClases = clases.map((cl, j) => {
        const url = resultados(x, null, '', cl.classKind);
        const clWin = cl.rank === 1 && !cl.irm;
        return `<tr class="eq-res__sub eq-res__sub--clasif${url ? ' is-link' : ''}${clWin ? ' is-win' : ''}"${url ? ` data-href="${attr(url)}"` : ''}><td class="eq-res__date"></td><td class="eq-res__pos${posCls(cl.rank, cl.irm)}">${enlace(url, posTxt(cl.rank, cl.irm, female), '', posTitulo(cl.irm, female))}</td>`
          + `<td class="eq-res__name"><span class="eq-res__sub-cell"><span class="eq-res__sub-body"><span class="eq-res__sub-top">${enlace(url, esc(T.clases[cl.classKind]))}${cl.irm ? '' : maillot(cl.jersey, `${k}c${j}-`)}</span></span></span></td><td class="eq-res__cat"></td>${conPuntos ? `<td class="eq-res__num eq-res__pts">${num(cl.uciPoints)}</td>` : ''}</tr>`;
      }).join('');
      // Dobles sectores: mismo número de etapa, sufijo a/b por fecha.
      const etapas = vuelta ? x.stages || [] : [];
      const porNumero = new Map();
      for (const st of etapas) (porNumero.get(st.stageNumber) || porNumero.set(st.stageNumber, []).get(st.stageNumber)).push(st);
      const sufijo = st => {
        const grupo = porNumero.get(st.stageNumber);
        if (grupo.length < 2) return '';
        const ordenados = [...grupo].sort((a, b) => String(a.stageDate).localeCompare(String(b.stageDate)));
        return 'abcdefgh'.charAt(ordenados.indexOf(st));
      };
      const subEtapas = etapas.map((st, j) => {
        const sfx = sufijo(st);
        const urlEtapa = resultados(x, st.stageNumber, sfx, 'stage');
        const urlGeneral = resultados(x, st.stageNumber, sfx, 'gc');
        const etiqueta = stageLabel(st.stageNumber, sfx);
        const stJersey = st.irm ? '' : maillot(st.jersey, `${k}s${j}-`);
        const gcLabel = st.gcRank ? `${T.cgCorto} ${ord(st.gcRank, female)}` : '';
        const gcBadge = st.gcRank
          ? `<span class="eq-res__gc-badge${st.gcRank === 1 ? ' is-leader' : ''}">${stJersey}${enlace(urlGeneral, esc(gcLabel), `eq-res__gcpos${st.gcRank === 1 ? ' is-leader' : ''}`, T.generalTras(ord(st.gcRank, female)))}</span>`
          : '';
        const topJersey = st.gcRank ? '' : stJersey;
        const recorrido = en ? st.routeEn || st.route : st.route;
        const desglose = st.leaderUciPoints ? ` title="${attr(T.desglose(num(st.stageUciPoints) || 0, num(st.leaderUciPoints)))}"` : '';
        const stWin = st.rank === 1 && !st.irm;
        return `<tr class="eq-res__sub${urlEtapa ? ' is-link' : ''}${stWin ? ' is-win' : ''}"${urlEtapa ? ` data-href="${attr(urlEtapa)}"` : ''}><td class="eq-res__date">${st.stageDate ? fecha(st.stageDate) : ''}</td><td class="eq-res__pos${posCls(st.rank, st.irm)}">${enlace(urlEtapa, posTxt(st.rank, st.irm, female), '', posTitulo(st.irm, female))}</td>`
          + `<td class="eq-res__name"><span class="eq-res__sub-cell"><span class="eq-res__sub-body"><span class="eq-res__sub-top">${enlace(urlEtapa, esc(etiqueta))}${crono(st.timeTrial)}${topJersey}</span>${recorrido ? `<span class="eq-res__route"><span class="sep" aria-hidden="true">·</span>${esc(recorrido)}</span>` : ''}</span>${gcBadge}</span></td>`
          + `<td class="eq-res__cat"></td>${conPuntos ? `<td class="eq-res__num eq-res__pts"${desglose}>${num(st.uciPoints)}</td>` : ''}</tr>`;
      }).join('');
      return `${cabAnio}<tbody${oculto}>${cab}${subClases}${subEtapas}</tbody>`;
    }).join('');
    return `<div class="eq-res-wrap"><table class="eq-res"><thead><tr><th scope="col" class="eq-res__date">${esc(T.fecha)}</th><th scope="col" class="eq-res__pos" abbr="${attr(T.posLargo)}">${esc(T.pos)}</th><th scope="col" class="eq-res__name">${esc(T.carrera)}</th><th scope="col" class="eq-res__cat" abbr="${attr(T.catLargo)}">${esc(T.cat)}</th>${conPuntos ? `<th scope="col" class="eq-res__num eq-res__pts" abbr="${attr(T.uciLargo)}">${esc(T.uci)}</th>` : ''}</tr></thead>${cuerpos}</table></div>`;
  }
  const dias = v => v.reduce((n, x) => n + (Number(x.raceDays) || 0), 0);
  const puntos = v => v.reduce((n, x) => n + (Number(x.totalUciPoints) || 0), 0);
  const esSub23Camp = x => ['CN', 'CC', 'WC'].includes(x.uciCategory) && /sub ?-?23/i.test(String(x.name || ''));
  const victoriasAnio = v => {
    const fechaHoy = hoy();
    return v.reduce((total, x) => {
      if (esSub23Camp(x)) return total;
      const vuelta = x.raceFormat === 'stage_race';
      const irmDeEtapa = vuelta && x.rank == null && (x.irmStageNumber != null || (x.stages || []).some(st => st.irm && st.irm === x.irm));
      const raceIrm = irmDeEtapa ? null : x.irm;
      let n = 0;
      if (!vuelta) {
        if (x.rank === 1 && !raceIrm) n += 1;
      } else {
        if (x.rank === 1 && !raceIrm && (!x.endDate || String(x.endDate).slice(0, 10) <= fechaHoy)) n += 1;
        for (const st of x.stages || []) if (st.rank === 1 && !st.irm) n += 1;
      }
      return total + n;
    }, 0);
  };
  function resumen(v, extra = '') {
    const pts = Math.round(puntos(v));
    const partes = [`<strong>${esc(T.dias(dias(v)))}</strong>`];
    if (pts > 0) partes.push(`<strong>${esc(T.puntos(miles(pts)))}</strong>`);
    return `<span class="eq-years-sum"${extra}>${partes.join(SEP)}</span>`;
  }
  function tarjetaTemporada(anio, metricas) {
    if (!metricas.length) return '';
    const cols = metricas.map(([valor, etiqueta]) =>
      `<div class="eq-kpi"><div class="eq-kpi__val">${esc(valor)}</div><div class="eq-kpi__lbl">${esc(etiqueta)}</div></div>`
    ).join('');
    return `<div class="eq-season-block"><h2 class="tr-section-title">${esc(T.temporadaDe(anio))}</h2><div class="eq-season-card">${cols}</div></div>`;
  }
  const metricasRuta = v => {
    const pts = Math.round(puntos(v));
    const vic = victoriasAnio(v);
    const cols = [[String(dias(v)), T.diasCorto]];
    if (pts > 0) cols.push([miles(pts), T.puntosUciCorto]);
    if (vic > 0) cols.push([String(vic), T.victoriasLbl(vic)]);
    return cols;
  };

  function bloqueResultados(porAnio, contexto, max = 12) {
    const items = ANIOS.flatMap(anio => (porAnio[anio] || []).map(x => ({ ...x, anio })));
    const anios = ANIOS.filter(anio => (porAnio[anio] || []).length);
    if (!anios.length) return `<h2 class="tr-section-title">${esc(T.resultados)}</h2>${vacio(T.sinResultados)}`;
    // Temporada recién empezada (menos de 5 días de carrera): las dos en la misma tabla, sin pestañas.
    if (anios.length > 1 && dias(items.filter(x => x.anio === anios[0])) < 5) {
      return `${tarjetaTemporada(anios[0], metricasRuta(items.filter(x => x.anio === anios[0])))}<h2 class="tr-section-title">${esc(T.resultados)}</h2>${tablaResultados(items, max, contexto, { anios: true })}${items.length > max ? masBtn(T.verTodos) : ''}`;
    }
    if (anios.length < 2) {
      return `${tarjetaTemporada(anios[0], metricasRuta(items))}<h2 class="tr-section-title">${esc(T.resultadosDe(anios[0]))}</h2>${tablaResultados(items, max, contexto)}${items.length > max ? masBtn(T.verTodos) : ''}`;
    }
    const pestanas = anios.map((a, i) => `<button class="tr-div-btn${i ? '' : ' tr-div-btn--active'}" type="button" role="tab" aria-selected="${i ? 'false' : 'true'}" data-anio="${a}">${a}</button>`).join('');
    const paneles = anios.map((a, i) => {
      const v = items.filter(x => x.anio === a);
      return `<div class="eq-year-panel" data-anio="${a}" role="tabpanel"${i ? ' hidden' : ''}>${tarjetaTemporada(a, metricasRuta(v))}<h2 class="tr-section-title">${esc(T.resultadosDe(a))}</h2>${tablaResultados(v, max, contexto)}${v.length > max ? masBtn(T.verTodos) : ''}</div>`;
    }).join('');
    return `<div class="eq-years-bar"><div class="tr-div-btns eq-years" role="tablist">${pestanas}</div></div>${paneles}`;
  }

  function conmutadorDisciplina({ activa, cxId, roadId, topbar = false, card = false }) {
    if (!cxId || !roadId) return '';
    const cxHref = cxCorredorUrl(cxId);
    const roadHref = corredorUrl(roadId);
    const cls = `eq-switch${topbar ? ' eq-switch--topbar' : ''}${card ? ' eq-switch--card' : ''}`;
    const itemCx = activa === 'cx'
      ? '<span class="eq-switch__item is-active" aria-current="page">CX</span>'
      : `<a class="eq-switch__item" href="${attr(cxHref)}">CX</a>`;
    const itemRuta = activa === 'road'
      ? `<span class="eq-switch__item is-active" aria-current="page">${esc(T.ruta)}</span>`
      : `<a class="eq-switch__item" href="${attr(roadHref)}">${esc(T.ruta)}</a>`;
    return `<nav class="${cls}" aria-label="${attr(T.disciplina)}">${itemRuta}${itemCx}</nav>`;
  }

  function corredorPagina(item) {
    const { ficha, equipo } = item;
    const c = colores(equipo);
    const nombre = nombreCompleto(ficha);
    const contexto = { designs: designsMap(item.disenos), gender: ficha.gender, riderId: ficha.id };
    const proximas = item.proximas;
    const btnProximas = proximas.length > 3 ? masCabecera() : '';
    const switchCard = item.cxRiderId ? conmutadorDisciplina({ activa: 'road', cxId: item.cxRiderId, roadId: ficha.id, card: true }) : '';
    const switchTop = item.cxRiderId ? conmutadorDisciplina({ activa: 'road', cxId: item.cxRiderId, roadId: ficha.id, topbar: true }) : '';
    const html = `<div class="eq-rider">
<div class="eq-rider__side">${fichaCorredor(ficha, equipo, c, item.trayectoria, switchCard)}</div>
<div class="eq-rider__main">
${proximas.length ? `<section class="eq-list"><div class="tr-section-head"><h2 class="tr-section-title">${esc(T.proximasCorredor)}</h2>${btnProximas}</div>${lineas(proximas, (x, o) => raceLine(x, o, ficha.gender === 'female'), 3)}</section>\n` : ''}${bloqueVictorias(item.victorias, { femenina: ficha.gender === 'female' })}<section class="eq-list">${bloqueResultados(item.resultados, contexto)}</section>
</div>
</div>`;
    const url = corredorUrl(ficha.id);
    const urlEquipo = equipoUrl(equipo.slug);
    const conResultados = ANIOS.filter(anio => (item.resultados[anio] || []).length).sort();
    const anios = (conResultados.length ? conResultados : [SEASON - 1, SEASON]).join(en ? ' and ' : ' y ');
    const foto = ficha.photoUrl || null;
    const corredorSameAs = entidadSameAs(ficha);
    const ld = [
      migasPagina([...migasBase(), [equipo.name, absoluta(urlEquipo)], [nombre, absoluta(url)]]),
      {
        '@context': 'https://schema.org', '@type': 'Person', name: nombre, givenName: ficha.firstName || undefined, familyName: ficha.lastName || undefined, url: absoluta(url),
        ...(ficha.birthDate ? { birthDate: ficha.birthDate } : {}),
        ...(ficha.birthPlace ? { birthPlace: { '@type': 'Place', name: ficha.birthPlace } } : {}),
        ...(ficha.nationality ? { nationality: { '@type': 'Country', name: regionName(ficha.nationality) } } : {}),
        ...(ficha.heightCm ? { height: { '@type': 'QuantitativeValue', value: ficha.heightCm, unitCode: 'CMT' } } : {}),
        ...(ficha.weightKg ? { weight: { '@type': 'QuantitativeValue', value: ficha.weightKg, unitCode: 'KGM' } } : {}),
        ...(foto ? { image: foto } : {}),
        ...(corredorSameAs.length ? { sameAs: corredorSameAs.length === 1 ? corredorSameAs[0] : corredorSameAs } : {}),
        memberOf: { '@type': 'SportsTeam', name: equipo.name, url: absoluta(urlEquipo) },
      },
    ];
    return documento({
      slug: `corredor/${ficha.id}`, url, otra: riderPathFromId(ficha.id, !en), html, titulo: nombre, fondo: c,
      campos: {
        titulo: T.corredorTitulo(nombre, equipo.name), descripcion: T.corredorDescripcion(nombre, equipo.name, anios), ld,
        ...(foto ? { imagen: { url: foto, ancho: 256, alto: 256, alt: nombre } } : {}),
      },
      volver: { url: urlEquipo, etiqueta: T.volverEquipo },
      topbarTrailing: switchTop,
    });
  }

  // ── Corredor de ciclocross ───────────────────────────────────────
  function fichaCorredorCx(r, switchHtml = '', isDual = false) {
    const exacto = r.birthDate && r.birthDatePrecision !== 'year';
    const anos = exacto ? edad(r.birthDate) : null;
    const nacTexto = r.birthDate
      ? (exacto ? `${fechaCorta(r.birthDate)} (${T.edadLarga(anos)})` : String(r.birthDate).slice(0, 4))
      : '';
    const nacCompacto = r.birthDate
      ? (exacto ? `${fechaCorta(r.birthDate)} (${anos})` : String(r.birthDate).slice(0, 4))
      : '';
    const altura = r.heightCm ? `${(r.heightCm / 100).toFixed(2).replace('.', decimal)} m` : '';
    const peso = r.weightKg ? `${Math.round(r.weightKg)} kg` : '';
    const otroPais = r.birthPlaceCountry && String(r.birthPlaceCountry).toUpperCase() !== String(r.nationality || '').toUpperCase();
    const lugar = r.birthPlace ? (otroPais ? `<span class="eq-place">${bandera(r.birthPlaceCountry)}<span>${esc(r.birthPlace)}</span></span>` : esc(r.birthPlace)) : '';
    const franjasCx = teamMarkHtml(r, { size: 'md' });
    const filas = [
      r.teamName && [T.equipo, `<span class="eq-team-plain">${franjasCx}<strong translate="no">${esc(r.teamName)}</strong></span>`],
      nacTexto && [T.nacimiento, nacTexto],
      lugar && [T.lugar, lugar],
      altura && [T.altura, `<strong>${altura}</strong>`],
      peso && [T.peso, `<strong>${peso}</strong>`],
    ].filter(Boolean);
    const sepCompacto = '<span class="sep eq-card__sep" aria-hidden="true">·</span>';
    const linea = trozos => {
      const partes = trozos.filter(Boolean);
      return partes.length ? `<p class="eq-card__line">${partes.join(sepCompacto)}</p>` : '';
    };
    const metaCompacta = [
      anos != null ? `<span class="eq-card__fixed">${esc(T.edadLarga(anos))}</span>` : (nacCompacto ? `<span class="eq-card__fixed">${esc(nacCompacto)}</span>` : ''),
      altura && `<span class="eq-card__fixed">${esc(altura)}</span>`,
      peso && `<span class="eq-card__fixed">${esc(peso)}</span>`,
      lugar && `<span class="eq-card__shrink">${lugar}</span>`,
    ];
    const compacta = `<div class="eq-card__compact">${linea([r.teamName && `<span class="eq-card__shrink"><span class="eq-card__team">${franjasCx}<strong translate="no">${esc(r.teamName)}</strong></span></span>`])}`
      + `${linea(metaCompacta)}</div>`;
    const avatarHtml = avatarGrande(r, null);
    const cxCardCls = isDual ? 'eq-card eq-card--cx eq-card--cx-dual' : 'eq-card eq-card--cx eq-card--cx-only';
    return `<section class="${cxCardCls}" aria-label="${attr(r.gender === 'female' ? T.datosCorredora : T.datosCorredor)}">
<div class="eq-card__head">${avatarHtml}
<div class="eq-card__id"><h1 class="eq-card__name">${bandera(r.nationality, false, regionName(r.nationality) || '')} <span translate="no">${esc(nombreCompleto(r))}</span></h1>${switchHtml}${compacta}</div></div>
<dl class="eq-facts">${filas.map(([k, v]) => `<div class="eq-facts__row"><dt>${Array.isArray(k) ? `${esc(k[0])}<span class="sr-only">${esc(k[1])}</span>` : esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
</section>`;
  }

  function valorGeneralCx(g) {
    if (g.mode === 'time') {
      if (g.rank === 1 || g.leaderTimeSeconds == null || g.timeSeconds == null) {
        return { text: g.timeSeconds != null ? cxDuration(Number(g.timeSeconds)) : '—', leader: g.rank === 1 };
      }
      const gap = Number(g.timeSeconds) - Number(g.leaderTimeSeconds);
      if (gap < 0) return { text: cxDuration(Number(g.timeSeconds)), leader: false };
      if (gap === 0) return { text: en ? 's.t.' : 'm.t.', leader: false };
      return { text: secondsToGap(gap), leader: false };
    }
    return { text: g.points != null ? `${cxPoints(g.points, locale)} ${T.ptsCorto}` : '—', leader: g.rank === 1 };
  }

  function sufijoCatCx(category) {
    if (category === 'MU' || category === 'WU') return en ? 'U23' : 'Sub23';
    if (category === 'MJ' || category === 'WJ') return en ? 'Junior' : 'Júnior';
    return '';
  }

  function bloqueGeneralesCx(generales, seasonKey, femenina) {
    if (!generales.length) return '';
    // Mejor puesto primero; a igualdad de puesto mantiene la prioridad de torneo del RPC.
    const ordenadas = [...generales].sort((a, b) => (Number(a.rank) || Infinity) - (Number(b.rank) || Infinity));
    const filas = ordenadas.map(g => {
      const url = cxTournamentPageUrl({ slug: g.slug }, lang, 'general', g.category);
      const nombre = en && g.nameEn ? g.nameEn : g.name;
      const catSuf = sufijoCatCx(g.category);
      const catHtml = catSuf ? `<span class="eq-line__what">${esc(catSuf)}</span>` : '';
      const val = valorGeneralCx(g);
      return `<a class="eq-line eq-line--cx-standing" href="${attr(url)}">`
        + `<span class="eq-line__pos${posCls(g.rank, null)}">${ord(g.rank, femenina)}</span>`
        + `<span class="eq-line__race">${logoMini({ logoUrl: g.logoUrl })}<span class="eq-line__name">${esc(nombre)}</span>${catHtml}</span>`
        + `<span class="eq-line__val${val.leader ? ' is-leader' : ''}">${esc(val.text)}</span>`
        + '</a>';
    }).join('');
    return `<section class="eq-list"><h2 class="tr-section-title">${esc(T.generalesDe(seasonKey))}</h2><div class="eq-lines">${filas}</div></section>
`;
  }

  function bloqueProximasCx(proximas) {
    if (!proximas.length) return '';
    const btn = proximas.length > 3 ? masCabecera() : '';
    const fila = (x, oculto) => {
      const url = cxRacePageUrl({ slug: x.slug, slugEn: x.slugEn }, lang, 'startlist', x.category);
      const catBadge = categoryBadge(cxClassLabel(x.class, lang));
      const catSuf = sufijoCatCx(x.category);
      const catHtml = catSuf ? `<span class="eq-line__what">${esc(catSuf)}</span>` : '';
      const raceInfo = `<span class="eq-line__race">${logoMini({ uciCategory: x.class, logoUrl: x.logoUrl })}${banderaCarrera({ countryCode: x.countryCode, hideFlag: false })}<span class="eq-line__name">${esc(cxRaceName(x, lang))}</span>${catHtml}</span>`;
      return `<a class="eq-line" href="${attr(url)}"${oculto}>${fechaCelda(x, x.dateKey, x.dateKey)}${raceInfo}<span class="eq-line__cat">${catBadge}</span></a>`;
    };
    return `<section class="eq-list"><div class="tr-section-head"><h2 class="tr-section-title">${esc(T.proximasCorredor)}</h2>${btn}</div>${lineas(proximas, fila, 3)}</section>
`;
  }

  function bloqueResultadosCx(items, seasonKey, femenina, max = 12) {
    if (!items.length) return `<section class="eq-list"><h2 class="tr-section-title">${esc(T.resultadosDe(seasonKey))}</h2>${vacio(T.sinResultados)}</section>`;
    const disputadas = items.filter(x => x.irm !== 'DNS').length;
    const victorias = items.filter(x => x.rank === 1 && !x.irm).length;
    const podios = items.filter(x => x.rank != null && x.rank <= 3 && !x.irm).length;
    const metricasCx = [[String(disputadas), T.carrerasCxLbl]];
    if (podios > 0) metricasCx.push([String(podios), T.podiosCxLbl(podios)]);
    if (victorias > 0) metricasCx.push([String(victorias), T.victoriasLbl(victorias)]);
    const temporadaHtml = tarjetaTemporada(seasonKey, metricasCx);
    const cuerpos = items.map((x, at) => {
      const oculto = at >= max ? ' hidden' : '';
      const url = cxRacePageUrl({ slug: x.slug, slugEn: x.slugEn }, lang, 'results', x.category);
      const raceWin = x.rank === 1 && !x.irm;
      const cell = raceWin ? null : cxResultCell(x);
      const tiempoTxt = !cell ? '' : cell.text === '+0"' ? (en ? 's.t.' : 'm.t.') : cell.text;
      const catSuf = sufijoCatCx(x.category);
      const catHtml = catSuf ? `<span class="eq-line__what">${esc(catSuf)}</span>` : '';
      const nombre = `<span class="eq-res__race-cell">${logoMini({ uciCategory: x.class, logoUrl: x.logoUrl })}${banderaCarrera({ countryCode: x.countryCode, hideFlag: false })}${enlace(url, esc(cxRaceName(x, lang)))}${catHtml}</span>`;
      return `<tbody${oculto}><tr class="eq-res__race is-link${raceWin ? ' is-win' : ''}" data-href="${attr(url)}">`
        + `<td class="eq-res__date">${fecha(x.dateKey)}</td>`
        + `<td class="eq-res__pos${posCls(x.rank, x.irm)}">${enlace(url, posTxt(x.rank, x.irm, femenina), '', posTitulo(x.irm, femenina))}</td>`
        + `<td class="eq-res__name">${nombre}</td>`
        + `<td class="eq-res__cat">${categoryBadge(cxClassLabel(x.class, lang))}</td>`
        + `<td class="eq-res__num eq-res__pts">${esc(tiempoTxt)}</td>`
        + '</tr></tbody>';
    }).join('');
    const tabla = `<div class="eq-res-wrap"><table class="eq-res"><thead><tr>`
      + `<th scope="col" class="eq-res__date">${esc(T.fecha)}</th>`
      + `<th scope="col" class="eq-res__pos" abbr="${attr(T.posLargo)}">${esc(T.pos)}</th>`
      + `<th scope="col" class="eq-res__name">${esc(T.carrera)}</th>`
      + `<th scope="col" class="eq-res__cat" abbr="${attr(T.catLargo)}">${esc(T.cat)}</th>`
      + `<th scope="col" class="eq-res__num eq-res__pts" abbr="${attr(T.tiempoLargo)}">${esc(T.tiempo)}</th>`
      + `</tr></thead>${cuerpos}</table></div>`;
    return `<section class="eq-list">${temporadaHtml}<h2 class="tr-section-title">${esc(T.resultadosDe(seasonKey))}</h2>${tabla}${items.length > max ? masBtn(T.verTodos) : ''}</section>`;
  }

  function corredorCxPagina(item) {
    const { ficha, seasonKey } = item;
    const nombre = nombreCompleto(ficha);
    const femenina = ficha.gender === 'female';
    const dualRoadId = ficha.hasRoadPage && ficha.roadRiderId ? ficha.roadRiderId : null;
    const switchCard = dualRoadId ? conmutadorDisciplina({ activa: 'cx', cxId: ficha.id, roadId: dualRoadId, card: true }) : '';
    const switchTop = dualRoadId ? conmutadorDisciplina({ activa: 'cx', cxId: ficha.id, roadId: dualRoadId, topbar: true }) : '';
    const html = `<div class="eq-rider">
<div class="eq-rider__side">${fichaCorredorCx(ficha, switchCard, Boolean(dualRoadId))}</div>
<div class="eq-rider__main">
${bloqueGeneralesCx(item.generales || [], seasonKey, femenina)}${bloqueProximasCx(item.proximas || [])}${bloqueResultadosCx(item.resultados || [], seasonKey, femenina)}
</div>
</div>`;
    const url = cxCorredorUrl(ficha.id);
    const foto = ficha.photoUrl || null;
    const cxSameAs = entidadSameAs(ficha);
    const ld = [
      migasPagina([[T.inicio, `${ABS}/`], [T.ciclocross, absoluta(cxPortadaUrl)], [nombre, absoluta(url)]]),
      {
        '@context': 'https://schema.org', '@type': 'Person', name: nombre, givenName: ficha.firstName || undefined, familyName: ficha.lastName || undefined, url: absoluta(url),
        ...(ficha.birthDate ? { birthDate: ficha.birthDate } : {}),
        ...(ficha.birthPlace ? { birthPlace: { '@type': 'Place', name: ficha.birthPlace } } : {}),
        ...(ficha.nationality ? { nationality: { '@type': 'Country', name: regionName(ficha.nationality) } } : {}),
        ...(ficha.heightCm ? { height: { '@type': 'QuantitativeValue', value: ficha.heightCm, unitCode: 'CMT' } } : {}),
        ...(ficha.weightKg ? { weight: { '@type': 'QuantitativeValue', value: ficha.weightKg, unitCode: 'KGM' } } : {}),
        ...(foto ? { image: foto } : {}),
        ...(cxSameAs.length ? { sameAs: cxSameAs.length === 1 ? cxSameAs[0] : cxSameAs } : {}),
        ...(ficha.teamName ? { memberOf: { '@type': 'SportsTeam', name: ficha.teamName } } : {}),
      },
    ];
    return documento({
      slug: `cx-corredor/${ficha.id}`,
      url,
      otra: cxRiderPathFromId(ficha.id, !en),
      html,
      titulo: nombre,
      active: 'today',
      topbarTrailing: switchTop,
      campos: {
        titulo: T.corredorCxTitulo(nombre, seasonKey),
        descripcion: T.corredorCxDescripcion(nombre, seasonKey),
        ld,
        ...(foto ? { imagen: { url: foto, ancho: 256, alto: 256, alt: nombre } } : {}),
      },
      volver: { url: cxPortadaUrl, etiqueta: T.volverCx },
    });
  }

  return function componerEquipos(item, activos) {
    ACTIVOS = activos;
    const { input } = item;
    if (input.tipo === 'portada') return portada(input);
    if (input.tipo === 'equipo') return equipoPagina(input);
    if (input.tipo === 'corredor') return corredorPagina(input);
    if (input.tipo === 'corredor-cx') return corredorCxPagina(input);
    throw new Error(`Equipos: tipo desconocido ${input.tipo}`);
  };
}

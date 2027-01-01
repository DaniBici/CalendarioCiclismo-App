// HTML de Últimos resultados: filas de carretera y de ciclocross, ránking y
// pestañas. Sin DOM: lo usan el navegador y el servidor que publica la página.
import { esc, SEP } from './shared/html.js';
import { raceName as getRaceName, needsFemaleMark, femaleMark } from './shared/race-name.js';
import { stageTypesHtml } from './shared/stage-labels.js';
import { countryFlag, effectiveCountryCode } from './shared/countries.js';
import { flagIconUrl } from './flag-url.js';
import { teamLinkUrl } from './shared/urls.js';
import { t } from './i18n.js';
import { roadRaceLevel, roadRaceGenders } from './category-filter.js';
import { cxRaceLevel } from './race-filters.js';
import { classificationLabel, classificationColor } from './services/race-presentation.js';
import { roadPinButtonHtml } from './components/discipline-switch.js';
import { cxRaceName, cxVenueLabel, cxRacePageUrl, cxRoundBadge, cxClassLabel } from './cx/presentation.js';
import { categoryBadge } from './shared/uci-category.js';
import { decorateUciRanking, formatUciRankingUpdated, formatUciRankingUpdatedAt, UciRankingTier, uciRankingInvitationYear, uciRankingRuleText, uciRankingUpdatedAt } from './results/uci-team-ranking.js';
import { LOGO_ONERROR, logoPlaceholderHtml } from './components/logo-placeholder.js';
import { feedPagePath, viewPage } from './results/feed-pages.js';
import { tieLabel, tieFeedLabel } from './results/rank-tie.js';

// Nivel y género de la fila (js/category-filter.js): con ellos la página publicada
// aplica los filtros recordados sobre las filas ya pintadas (tools/publicacion).
const filterAttrs = race => race ? ` data-level="${esc(roadRaceLevel(race) || '')}" data-genders="${esc(roadRaceGenders(race).join(' '))}"` : '';

const TROPHY_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>';

// Color del tinte de la card (espejo de safeCardColor en app.js): oscurece los
// colores demasiado claros para que el tinte/borde sea visible en ambos temas.
function safeCardColor(hex) {
  if (!hex || !/^#[0-9a-fA-F]{3,6}$/.test(hex)) return '#888';
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum > 210) {
    const darken = v => Math.round(v * 0.6).toString(16).padStart(2, '0');
    return '#' + darken(r) + darken(g) + darken(b);
  }
  return '#' + full;
}

function stageLabel(sn, isEn, suffix = '') {
  if (sn === 0) return isEn ? 'Prologue' : 'Prólogo';
  if (sn != null) return isEn ? `Stage ${sn}${suffix}` : `Etapa ${sn}${suffix}`;
  return '';   // pruebas de un día: sin etiqueta (decisión 2026-06-11)
}

// Bandera sola en la columna del logo (Campeonatos Nacionales sin logo):
// mismo tamaño (28 × 21 px) y sin style en línea, como en Próximas.
function soloFlagHtml(code) {
  const c = String(code || '').toLowerCase();
  if (!/^[a-z]{2}(-[a-z0-9]+)?$/.test(c)) return '';
  return `<img class="flag-img--outlined" width="28" height="21" src="${esc(flagIconUrl(c))}" alt="" loading="lazy" decoding="async">`;
}

// ── Piezas de una fila de carretera ────────────────────────────────
// Las comparte la sección Vídeos (js/videos-feed-html.js).
/** Columna izquierda (logo y bandera), nombre con el símbolo femenino y color de la fila. */
export function roadRowHead(race, rd) {
  // País efectivo: la jornada puede transcurrir en un país distinto al de la
  // carrera (etapa que sale de otro país) → prevalece el de la jornada.
  const flagCc = effectiveCountryCode(rd, race);
  // Todas las filas reservan la misma columna para el logo y la bandera.
  // Sin logo (o si no carga), el hueco de la marca; nunca en los Nacionales.
  const national = race.uciCategory === 'CN';
  const flagSolo = national && !race.logoUrl;
  const flagImg = flagCc ? (flagSolo ? soloFlagHtml(flagCc) : countryFlag(flagCc, { outline: true })) : '';
  const flag = flagImg && !flagSolo ? `<span class="feed-row__flag">${flagImg}</span>` : '';
  const logo = race.logoUrl
    ? `<img class="race-logo-img" src="${esc(race.logoUrl)}" alt="" loading="lazy" ${national ? `onerror="this.style.display='none'"` : LOGO_ONERROR}>`
    : (national ? '' : logoPlaceholderHtml('race-logo-img'));
  const logoCol = flagSolo ? `<span class="feed-row__flag">${flagImg}</span>` : logo;
  const fem = needsFemaleMark(race) ? femaleMark() : '';
  // Logo 36×36 a la izquierda y bandera en línea junto al nombre (CN sin logo: bandera 28×21 en el hueco).
  return {
    leftCol: `<span class="feed-row__logo">${logoCol}</span>`,
    name: `<span class="feed-row__race-name">${esc(getRaceName(race))}</span>${flag}${fem}`,
    color: safeCardColor(race.colorHex),
  };
}

/** Línea secundaria de una jornada: etapa, tipo (solo CRI/CRE/cronoescalada, en texto de color), km y desnivel. Un día: sin etiqueta. */
export function roadRowSubHtml(rd, race, { sn, suffix = '', isEn, locale }) {
  const km = rd?.distanceKm
    ? `${Number(rd.distanceKm).toLocaleString(locale)} km` : '';
  const gain = rd?.elevationGain;
  const elevation = gain != null
    // Separador de millares también con cuatro cifras («+1.810 m»), como en Hoy:
    // es-ES no agrupa por defecto por debajo de 10.000.
    ? `+${Number(Math.round(gain / 10) * 10).toLocaleString(locale, { useGrouping: 'always' })} m`
    : '';
  const stagePart = stageLabel(sn, isEn, suffix || '');
  const showType = rd?.primaryType === 'itt' || rd?.primaryType === 'ttt';
  const resultSecondary = rd?.primaryType === 'itt' && ['chrono_climb', 'summit_finish'].includes(rd?.secondaryType)
    ? rd.secondaryType : null;
  const seg = [];
  if (stagePart) seg.push(`<strong>${esc(stagePart)}</strong>`);
  if (showType) seg.push(stageTypesHtml(rd.primaryType, resultSecondary, race.countryCode, getRaceName(race)));
  if (km) seg.push(`<strong>${esc(km)}</strong>`);
  if (elevation) seg.push(esc(elevation));
  return seg.filter(Boolean).join(SEP);
}

// ── Render de una fila ─────────────────────────────────────────────
// Rótulo gris del empate en la primera plaza, al final de la línea del ganador.
const tieHtml = (kind, isEn) => kind
  ? `<span class="feed-row__tie" title="${esc(tieLabel(kind, isEn ? 'en' : 'es'))}">${esc(tieFeedLabel(kind, isEn ? 'en' : 'es'))}</span>` : '';

function entryRowHtml(e, isEn, locale, hidden = false) {
  const gcFinalLabel = t('stage.gcRow');
  const { leftCol, name, color } = roadRowHead(e.race, e.rd);

  // Línea 2: etapa, tipo (solo CRI/CRE/cronoescalada), km y desnivel.
  // Las generales finales solo llevan su etiqueta. Un
  // día: sin etiqueta.
  const subHtml = e.isGcFinal
    ? `<span class="feed-row__gclabel">${esc(gcFinalLabel)}</span>`
    : roadRowSubHtml(e.rd, e.race, { sn: e.sn, suffix: e.suffix, isEn, locale });

  // Equipo sin paréntesis, separado por filete fino tras el nombre.
  const teamHtml = team => team ? `<span class="feed-row__team" translate="no">${esc(team)}</span>` : '';
  const winnerHtml = e.winner
    ? `<span class="feed-row__winner">${TROPHY_SVG} <strong>${esc(e.winner)}</strong>${teamHtml(e.winnerTeam)}${tieHtml(e.winnerTie, isEn)}</span>` : '';

  // Destacada (espejo de FeedRowView en iOS/Android): la misma fila con sus
  // clasificaciones complementarias debajo. Solo las vueltas por etapas las
  // tienen; una destacada sin complementarias se pinta como fila normal.
  const leaders = e._featured ? (e.leaders || []).map(c => {
    const dot = classificationColor(c)
      ? `<span class="feed-row__leader-dot" style="background:${classificationColor(c)}"></span>` : '';
    const winners = c.winners.map(w => esc(w.name) + teamHtml(w.team)).join(' / ');
    return `<span class="feed-row__leader">${dot}<span class="feed-row__leader-label">${esc(classificationLabel(c, isEn ? 'en' : 'es'))}</span>${winners ? `<span class="feed-row__leader-name" translate="no">${winners}</span>` : ''}</span>`;
  }).join('') : '';

  const rowCls = `feed-row${e.isGcFinal ? ' feed-row--gc' : ''}${leaders ? ' feed-row--featured' : ''}`;
  const rowContent = `
        ${leftCol}
        <span class="feed-row__main"><span class="feed-row__race">${name}</span>
          ${subHtml ? `<span class="feed-row__sub">${subHtml}</span>` : ''}
          ${winnerHtml}${leaders ? `<span class="feed-row__leaders">${leaders}</span>` : ''}</span>
        <span class="feed-row__chevron" aria-hidden="true">›</span>`;
  return `
      <a class="${rowCls}" style="--card-color:${esc(color)}" href="${esc(e.href)}"${filterAttrs(e.race)}${hidden ? ' hidden' : ''}>${rowContent}
      </a>`;
}

// ── Fila de ciclocross ─────────────────────────────────────────────
// Prueba CX con la estructura de la destacada de carretera: en lugar de las
// clasificaciones complementarias, una línea de ganador por categoría con el
// mismo marcado que el ganador de carretera. La línea secundaria identifica
// torneo, manga y sede, como la tarjeta de Hoy de Ciclocross.
/**
 * Logo, bandera, nombre y línea secundaria (torneo, manga y sede) de una prueba CX. Las comparte la sección Vídeos.
 * `strong`: torneo y número de manga en negrita (Últimos resultados); Vídeos los deja en peso normal.
 */
export function cxRowHead(race, isEn, rounds, strong = false) {
  const lang = isEn ? 'en' : 'es';
  const tournament = race.cx_tournaments;
  const logoUrl = race.logoUrl || tournament?.logoUrl;
  const national = race.class === 'CN';
  const flagSolo = national && !logoUrl;
  const logo = logoUrl
    ? `<img class="race-logo-img" src="${esc(logoUrl)}" alt="" loading="lazy" ${national ? `onerror="this.style.display='none'"` : LOGO_ONERROR}>`
    : (national ? '' : logoPlaceholderHtml('race-logo-img'));
  const flagImg = race.countryCode ? (flagSolo ? soloFlagHtml(race.countryCode) : countryFlag(race.countryCode, { outline: true })) : '';
  const flag = flagImg ? `<span class="feed-row__flag">${flagImg}</span>` : '';
  const name = cxRaceName(race, lang);
  const tournamentName = tournament ? esc(cxRaceName(tournament, lang)) : '';
  const sub = [strong && tournamentName ? `<span class="feed-row__tournament">${tournamentName}</span>` : tournamentName, cxRoundBadge(rounds?.get(race.id), strong), esc(cxVenueLabel(race, lang))].filter(Boolean).join(SEP);
  return { logo, flag, flagSolo, name, sub };
}

function cxEntryRowHtml(e, isEn, rounds, teams, hidden = false) {
  const lang = isEn ? 'en' : 'es';
  const race = e.race;
  const { logo, flag, flagSolo, name, sub } = cxRowHead(race, isEn, rounds, true);
  // Ganador de cada categoría con columna tabular fija (ME/WE/MU/MJ/WJ),
  // nombre en negrita (14 px) y equipo sin paréntesis con separador fino.
  const winners = e.categories.map(c => {
    const team = c.winnerTie ? '' : teams?.get(`${race.id}:${c.category}`);
    return `<span class="feed-row__winner"><span class="feed-row__cat" title="${esc(t(`cx.category.${c.category}`))}">${esc(c.category)}</span><strong>${esc(c.winnerName)}</strong>${team ? `<span class="feed-row__team" translate="no">${esc(team)}</span>` : ''}${tieHtml(c.winnerTie, isEn)}</span>`;
  }).join('');
  const classBadge = categoryBadge(cxClassLabel(race.class, lang));
  return `
      <a class="feed-row feed-row--featured feed-row--cx" href="${esc(cxRacePageUrl(race, lang, 'results', e.categories[0].category))}" data-level="${cxRaceLevel(race)}"${hidden ? ' hidden' : ''}>
        <span class="feed-row__logo">${flagSolo ? flag : logo}</span>
        <span class="feed-row__main"><span class="feed-row__race"><span class="feed-row__race-name">${esc(name)}</span>${flagSolo ? '' : flag}${classBadge}</span>
          ${sub ? `<span class="feed-row__sub">${sub}</span>` : ''}
          ${winners}</span>
        <span class="feed-row__chevron" aria-hidden="true">›</span>
      </a>`;
}

export const dayHeaderText = (dk, locale) => {
  const [y, m, d] = dk.split('-').map(Number);
  const s = new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// Un día sin filas visibles de `hidden` (entradas de reserva de la página publicada) va oculto.
const dayHiddenAttr = (entries, date, hidden) =>
  hidden && entries.every(e => e.date !== date || hidden.has(e)) ? ' hidden' : '';

/** Días de carretera, en el orden de `entries`. `hidden`: entradas que van ocultas. */
export function feedDaysHtml(entries, isEn, locale, hidden = null) {
  let html = '';
  let curDate = null;
  for (const e of entries) {
    if (e.date !== curDate) {
      if (curDate !== null) html += '</div>';
      curDate = e.date;
      html += `<div class="feed-day" data-dk="${esc(e.date)}"${dayHiddenAttr(entries, e.date, hidden)}><div class="feed-day__hdr">${esc(dayHeaderText(e.date, locale))}</div>`;
    }
    html += entryRowHtml(e, isEn, locale, Boolean(hidden?.has(e)));
  }
  if (curDate !== null) html += '</div>';
  return html;
}

/** Días de ciclocross, en el orden de `entries`. `hidden`: entradas que van ocultas. */
export function cxDaysHtml(entries, rounds, isEn, locale, teams, hidden = null) {
  let html = '';
  let curDate = null;
  for (const e of entries) {
    if (e.date !== curDate) {
      if (curDate !== null) html += '</div></div>';
      curDate = e.date;
      html += `<div class="feed-day feed-day--cx" data-dk="${esc(e.date)}"${dayHiddenAttr(entries, e.date, hidden)}><div class="feed-day__hdr">${esc(dayHeaderText(e.date, locale))}</div><div class="feed-day__cx-grid">`;
    }
    html += cxEntryRowHtml(e, isEn, rounds, teams, Boolean(hidden?.has(e)));
  }
  if (curDate !== null) html += '</div></div>';
  return html;
}

export const feedEmptyHtml = isEn => `<div class="startlist-empty">${isEn
  ? 'No results in this period.' : 'No hay resultados en este periodo.'}</div>`;

export const cxEmptyHtml = (hasEntries, isEn) => `<div class="startlist-empty">${hasEntries
  ? (isEn ? 'No cyclocross results in this period.' : 'No hay resultados de ciclocross en este periodo.')
  : (isEn ? 'No cyclocross results this season.' : 'No hay resultados de ciclocross en esta temporada.')}</div>`;

export const feedMoreHtml = (id, isEn) => `<div class="feed-more-wrap"><button class="feed-more" id="${id}">${isEn ? 'Load more results' : 'Cargar más resultados'}</button></div>`;

// Vistas de Resultados (services/today-season.js): Ciclocross / Carretera /
// Victorias / Ránking mientras la home es Ciclocross (`cxHome`); Carretera /
// Ciclocross / Victorias / Ránking mientras Ciclocross está disponible
// (`cxAvailable`), y Últimos resultados / Victorias / Ránking del primer lunes
// de marzo al tercer lunes de agosto. Cada vista es un enlace a su página
// (results/feed-pages.js): la página publicada cambia de vista sin recargar.
// Carretera lleva la chincheta, como en Hoy, mientras la home es Ciclocross
// (`pinnable`): en contorno si está activa y llena si está fijada.
export const feedViews = (cxHome, cxAvailable) => [
  ...(cxHome ? ['cx', 'latest'] : cxAvailable ? ['latest', 'cx'] : ['latest']), 'wins', 'ranking'];

export function feedTabsHtml({ views, activeView, pinnable = false, pinned = false, isEn }) {
  const withCx = views.includes('cx');
  const lang = isEn ? 'en' : 'es';
  const labels = {
    cx: [isEn ? 'Cyclocross' : 'Ciclocross', 'CX'],
    latest: withCx ? [isEn ? 'Road' : 'Carretera', isEn ? 'Road' : 'Ruta'] : [isEn ? 'Latest results' : 'Últimos resultados', isEn ? 'Results' : 'Resultados'],
    wins: [isEn ? 'Wins' : 'Victorias', isEn ? 'Wins' : 'Victorias'],
    ranking: [isEn ? 'UCI ranking' : 'Ránking UCI', isEn ? 'Ranking' : 'Ránking'],
  };
  return `<nav class="discipline-switch feed-view-switch" aria-label="${isEn ? 'Results view' : 'Vista de resultados'}">${views.map((view) => {
    const active = activeView === view;
    const cls = `discipline-switch__option${active ? ' discipline-switch__option--active' : ''}`;
    const link = className => `<a class="${className}" href="${feedPagePath(view, lang)}"${active ? ' aria-current="page"' : ''} data-results-view="${view}"><span class="btn-label-full">${labels[view][0]}</span><span class="btn-label-short">${labels[view][1]}</span></a>`;
    if (view !== 'latest' || !pinnable) return link(cls);
    return `<span class="${cls}">${link('discipline-switch__select')}${active || pinned ? roadPinButtonHtml(pinned) : ''}</span>`;
  }).join('')}</nav>`;
}

/** Cabecera de la vista: el h1 (oculto) de la página y las pestañas. */
export const feedHeroHtml = (tabs, h1) => `
      <div class="feed-hero">
        <h1 class="sr-only">${esc(h1)}</h1>
        ${tabs}
      </div>`;

function tierClass(row) {
  switch (row.invitationTier) {
    case UciRankingTier.WORLD_TOUR: return 'uci-ranking-row--wt';
    case UciRankingTier.ALL_WORLD_TOUR:
    case UciRankingTier.WOMENS_WORLD_TOUR: return 'uci-ranking-row--orange';
    case UciRankingTier.PRO_SERIES: return 'uci-ranking-row--green';
    default: return '';
  }
}

/** Cuerpo del ránking UCI de un género: el anual o, con `period` 'triennial', el del trienio. */
export function rankingBodyHtml(rows, gender, isEn, period = 'annual') {
  return period === 'triennial' ? triennialBodyHtml(rows, gender, isEn) : annualBodyHtml(rows, gender, isEn);
}

// Selector de periodo y de género, fecha, explicación y tabla: lo común del
// ránking anual y del trienio.
function rankingSectionHtml(selected, { gender, period, keyTitle, keyItems, rowAttrs, isEn }) {
  const lang = isEn ? 'en' : 'es';
  // Con syncedAt, fecha y hora en números (UTC aquí; bindRankingRows la pasa a
  // la hora local); sin él, la fecha larga del ránking.
  const updatedAt = uciRankingUpdatedAt(selected);
  const updatedHtml = updatedAt
    ? `<time datetime="${esc(new Date(updatedAt).toISOString())}" data-uci-updated="${lang}">${esc(formatUciRankingUpdatedAt(updatedAt, isEn, 'UTC'))}</time>`
    : esc(formatUciRankingUpdated(selected[0]?.rankingDate, isEn));
  // Puntos enteros con separador de millares siempre: las cifras se alinean.
  const pointsFormat = new Intl.NumberFormat(isEn ? 'en-GB' : 'es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
  const link = (active, page, attr, label) => `
    <a class="discipline-switch__option${active ? ' discipline-switch__option--active' : ''}"
       href="${feedPagePath(page, lang)}"${active ? ' aria-current="page"' : ''} ${attr}>${label}</a>`;
  const periods = [['annual', isEn ? 'Annual' : 'Anual'], ['triennial', isEn ? 'Three-year' : 'Trienio']]
    .map(([value, label]) => link(value === period, viewPage('ranking', gender, value), `data-ranking-period="${value}"`, label)).join('');
  const genders = [['male', isEn ? 'Men' : 'Masculino'], ['female', isEn ? 'Women' : 'Femenino']]
    .map(([value, label]) => link(value === gender, viewPage('ranking', value, period), `data-ranking-gender="${value}"`, label)).join('');
  const keyHtml = keyItems.length ? `<aside class="uci-ranking-key">
      <h3 class="uci-ranking-key__title">${keyTitle}</h3>
      ${keyItems.map(([cls, label, text]) => `<div class="uci-ranking-key__item">${label ? `<span class="uci-ranking-legend__item uci-ranking-legend__item--${cls}">${label}</span>` : ''}<p>${text}</p></div>`).join('')}
    </aside>` : '';
  const rowsHtml = selected.map((row) => {
    const { classes, rule } = rowAttrs(row);
    const label = esc(row.displayName || row.sourceName);
    const href = row.teamId ? teamLinkUrl(row.teamId) : null;
    return `
      <div class="${['uci-ranking-row', ...classes, rule ? 'uci-ranking-row--explained' : ''].filter(Boolean).join(' ')}"${rule ? ` tabindex="0" role="button" aria-expanded="false" data-tooltip="${esc(rule)}"` : ''}>
        <span class="uci-ranking-row__rank">${esc(String(row.rank))}</span>
        <span class="uci-ranking-row__flag">${countryFlag(row.countryCode)}</span>
        ${href ? `<a class="so-link uci-ranking-row__team" translate="no" href="${esc(href)}">${label}</a>` : `<span class="uci-ranking-row__team" translate="no">${label}</span>`}
        <span class="uci-ranking-row__category">${esc(row.teamCategory || '')}</span>
        <span class="uci-ranking-row__points">${esc(pointsFormat.format(Number(row.points)))}</span>
      </div>`;
  }).join('');
  const name = period === 'triennial'
    ? (isEn ? 'UCI three-year team ranking' : 'Ránking UCI de equipos del trienio')
    : (isEn ? 'UCI team ranking' : 'Ránking UCI por equipos');
  return `
    <section class="uci-ranking">
      <h2 class="sr-only">${name}</h2>
      <div class="uci-ranking-bar">
        <nav class="discipline-switch" aria-label="${isEn ? 'Ranking period' : 'Periodo del ránking'}">${periods}
        </nav>
        <nav class="discipline-switch" aria-label="${isEn ? 'Ranking gender' : 'Género del ránking'}">${genders}
        </nav>
        <p class="uci-ranking-updated">${updatedHtml}</p>
      </div>
      <div class="uci-ranking-layout">
      ${keyHtml}
      <!-- Sin role="table": las filas son <div> sin role="row"/"cell" y
           además llevan botones e imágenes dentro, así que el rol prometía
           una estructura de tabla que el marcado no cumple y el lector la
           anunciaba rota. Se conserva el nombre accesible como grupo. -->
      <div class="uci-ranking-table" role="group" aria-label="${name}">
        <div class="uci-ranking-table__head">
          <span>#</span><span></span><span>${isEn ? 'Team' : 'Equipo'}</span><span>Cat.</span><span>${isEn ? 'Points' : 'Puntos'}</span>
        </div>
        ${rowsHtml || `<div class="startlist-empty">${isEn ? 'Ranking not available.' : 'Ránking no disponible.'}</div>`}
      </div>
      </div>
    </section>`;
}

function annualBodyHtml(rows, gender, isEn) {
  const selected = decorateUciRanking(rows, gender);
  // Explicación de cada etiqueta de puesto (columna izquierda en escritorio):
  // solo los niveles presentes en el ránking seleccionado.
  const year = uciRankingInvitationYear(selected[0]);
  const keyItems = [
    ['wt', UciRankingTier.WORLD_TOUR, isEn ? 'WorldTour licence' : 'Licencia WorldTour',
      isEn ? 'Entitled and required to ride every UCI WorldTour race.' : 'Derecho y obligación de correr todas las pruebas UCI WorldTour.'],
    ['orange', UciRankingTier.ALL_WORLD_TOUR, isEn ? 'All WorldTour' : 'Todo el WorldTour',
      isEn ? `Invitation to every ${year} UCI WorldTour race, Grand Tours included, and every UCI ProSeries race.` : `Invitación a todas las pruebas UCI WorldTour de ${year}, Grandes Vueltas incluidas, y a todas las UCI ProSeries.`],
    ['orange', UciRankingTier.WOMENS_WORLD_TOUR, "Women's WorldTour",
      isEn ? `Invitation to every ${year} UCI Women's WorldTour race.` : `Invitación a todas las pruebas UCI Women's WorldTour de ${year}.`],
    ['green', UciRankingTier.PRO_SERIES, 'ProSeries',
      isEn ? `Invitation to every ${year} UCI ProSeries race.` : `Invitación a todas las pruebas UCI ProSeries de ${year}.`],
  ].filter(([, tier]) => selected.some(row => row.invitationTier === tier)).map(([cls, , label, text]) => [cls, label, text]);
  if (selected.some(row => row.grandTourExcluded)) {
    keyItems.push(['excluded', isEn ? 'No Grand Tours' : 'Sin Grandes Vueltas',
      isEn ? `Outside the overall top 30: not eligible for a ${year} Grand Tour wildcard.` : `Fuera del top-30 absoluto: sin opción a invitación para una Gran Vuelta de ${year}.`]);
  }
  return rankingSectionHtml(selected, {
    gender, period: 'annual', isEn, keyItems,
    keyTitle: isEn ? `Invitations ${year}` : `Invitaciones ${year}`,
    rowAttrs: row => ({ classes: [tierClass(row), row.grandTourExcluded ? 'uci-ranking-row--excluded' : ''], rule: uciRankingRuleText(row, isEn) }),
  });
}

// Trienio: el criterio deportivo de las licencias WorldTour
// (public.uci_team_triennial_rankings). El corte va tras el último puesto que
// lo cumple; la licencia pide además los otros requisitos de la UCI.
function triennialBodyHtml(rows, gender, isEn) {
  const selected = rows.filter(row => row.gender === gender).sort((a, b) => Number(a.rank) - Number(b.rank));
  const { licencePlaces: places, cycleStart: start } = selected[0] || {};
  const riders = gender === 'female' ? 10 : 20;
  const keyItems = selected.length ? [
    ['wt', isEn ? `Top ${places}` : `${places} primeros`,
      isEn ? `They meet the sporting criterion for the licences from ${start + 3}, among the teams that apply and fulfil the other UCI requirements.`
        : `Cumplen el criterio deportivo de las licencias desde ${start + 3}, entre los equipos que pidan licencia y reúnan los demás requisitos de la UCI.`],
    ['', '', isEn ? `Points of the best ${riders} riders of each team in every season: ${start}, ${start + 1} and ${start + 2}.`
      : `Suman ${gender === 'female' ? 'las' : 'los'} ${riders} mejores de cada equipo en cada temporada: ${start}, ${start + 1} y ${start + 2}.`],
  ] : [];
  return rankingSectionHtml(selected, {
    gender, period: 'triennial', isEn, keyItems,
    keyTitle: gender === 'female' ? (isEn ? "Women's WorldTour licences" : "Licencias Women's WorldTour") : (isEn ? 'WorldTour licences' : 'Licencias WorldTour'),
    rowAttrs: row => ({ classes: [row.rank <= places ? 'uci-ranking-row--wt' : '', row.rank === places ? 'uci-ranking-row--cut' : ''], rule: '' }),
  });
}

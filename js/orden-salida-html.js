// ─────────────────────────────────────────────────────────────────
//  ORDEN DE SALIDA — HTML del contenido de /orden-salida/, sin DOM
//  Lo usan js/orden-salida.js (pintado en el navegador) y el paso de build
//  tools/site/prerender-auxiliares.mjs. Misma regla de marcado que
//  js/jornada-html.js: las horas dependen de la zona del visitante (el build
//  ES las pinta en Europe/Madrid) y nada más del dispositivo, del ancho, de
//  localStorage ni del momento de carga; decimales con tablas fijas.
// ─────────────────────────────────────────────────────────────────

import { riderJerseyHtml } from './jerseys.js';
import { esc } from './shared/html.js';
import { startOrderUrl, teamLinkUrl, riderLinkUrl } from './shared/urls.js';
import { findMatchingTeam } from './shared/team-match.js';
import { stageResultsLink, raceSideStageList } from './shared/stage-lists.js';
import { buildActionButtons } from './shared/action-buttons.js';
import { buildRaceHero, raceHeadcardRouteHtml, raceViewHeadHtml, raceLayoutHtml } from './shared/race-header.js';
import { PERFIL_SIBLING_COLUMNS, buildInhouseResultsMatcher } from './services/races.js';
import { getLang } from './i18n.js';
import { fixedDecimal } from './fixed-number.js';
import { flagIconUrl } from './flag-url.js';
import { stageContextHtml, stageContextTitle } from './stage/context.js';
import { stageProfileHtml } from './stage/profile.js';
import { resultTeamMark, mixesNationalSelections, splitStartlistTeams } from './team-appearance.js';
import { localizedTeamName } from './services/national-team-name.js';
import { startOrderConversion, startOrderShowsSeconds, formatStartTime } from './orden-salida-zona.js';
import { pdfButtonHtml } from './pdf-button.js';

export const STAGE_TYPE_LABELS = {
  itt: { es: 'CRI', en: 'ITT' },
  ttt: { es: 'CRE', en: 'TTT' },
};

/** Aviso de la jornada sin filas de orden de salida. */
export function ordenSalidaEmptyHtml() {
  return `<div class="startlist-empty">${getLang() === 'en' ? 'No start order data available for this stage.' : 'No hay datos de orden de salida para esta jornada.'}</div>`;
}

const visitorTimeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } };

// Columnas de las etapas hermanas de la lista lateral: las del perfil y si la
// etapa tiene orden de salida. Las leen el navegador (js/orden-salida.js) y el
// build (tools/site/prerender-auxiliares.mjs).
export const ORDEN_SIBLING_COLUMNS = `${PERFIL_SIBLING_COLUMNS},startOrderImportedAt`;

/**
 * HTML de #startOrderContent y si lleva los filtros Todos/Contrarrelojistas/
 * General. `entries`: filas de start_order_entries_resolved por sortOrder e
 * id; `startlistRows`: respuesta de startlistTeamsQuery (por id); `assets`:
 * documentos de la jornada con la guía técnica; `uci`: clasificaciones
 * publicadas de la carrera (raceId, raceDayId, stageNumber). Las horas se convierten a la
 * zona del visitante (`userTz`) si difiere de la de la jornada; el panel del
 * perfil lleva el gráfico vacío que dibuja mountStageProfile sobre #soProfile.
 */
/**
 * Equipo de la startlist por el nombre de una fila del orden de salida, con
 * una búsqueda por nombre distinto (hasta ~190 filas). También para el PDF.
 */
export function startOrderTeamResolver(startlistRows, year) {
  const raceTeams = splitStartlistTeams(startlistRows, year).teams;
  const teamsByName = new Map();
  const resolve = teamName => {
    if (!teamName) return null;
    if (!teamsByName.has(teamName)) teamsByName.set(teamName, findMatchingTeam(teamName, raceTeams));
    return teamsByName.get(teamName);
  };
  resolve.mixed = mixesNationalSelections(raceTeams);
  return resolve;
}

/** Rótulos de la jornada: etapa, tipo (CRI, CRE o Contrarreloj) y distancia. También para el PDF. */
export function startOrderLabels(rd, isEn) {
  const stageLabel = rd.stageNumber === 0
    ? (isEn ? 'Prologue' : 'Prólogo')
    : rd.stageNumber != null
      ? (isEn ? `Stage ${rd.stageNumber}` : `Etapa ${rd.stageNumber}`)
      : '';
  const typeEntry = STAGE_TYPE_LABELS[rd.primaryType];
  const typeLabel = typeEntry ? typeEntry[isEn ? 'en' : 'es'] : (isEn ? 'Time trial' : 'Contrarreloj');
  const distLabel = rd.distanceKm ? `${fixedDecimal(rd.distanceKm, { lang: isEn ? 'en' : 'es' })} km` : '';
  return { stageLabel, typeLabel, distLabel };
}

const SEARCH_ICON = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
const CLOSE_ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';

// Botón «Buscar» junto al PDF y campo de la banda de filtros; los cablea
// js/orden-salida-busqueda.js.
function searchButtonHtml(isEn) {
  const label = isEn ? 'Search' : 'Buscar';
  return `<button type="button" class="btn-ical" id="btnBuscarOrden" aria-expanded="false" aria-controls="soSearch" aria-label="${isEn ? 'Search the start order' : 'Buscar en el orden de salida'}">${SEARCH_ICON}<span class="btn-ical__label">${label}</span></button>`;
}

function searchFieldHtml({ isEn, isTtt, isFemale }) {
  const placeholder = isTtt
    ? (isEn ? 'Team' : 'Equipo')
    : isEn ? 'Rider, team or bib' : `${isFemale ? 'Corredora' : 'Corredor'}, equipo o dorsal`;
  return `<div class="so-search" id="soSearch" hidden>`
    + `<label class="so-search__field">${SEARCH_ICON}<input class="so-search__input" id="soSearchInput" type="text" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${placeholder}" aria-label="${placeholder}"></label>`
    + `<button type="button" class="so-search__close" aria-label="${isEn ? 'Close search' : 'Cerrar la búsqueda'}">${CLOSE_ICON}</button></div>`;
}

function searchEmptyText({ isEn, isTtt, isFemale }) {
  if (isEn) return isTtt ? 'No team matches your search.' : 'No rider matches your search.';
  return `${isTtt ? 'Ningún equipo' : isFemale ? 'Ninguna corredora' : 'Ningún corredor'} coincide con la búsqueda.`;
}

// `jerseys` (opcional): { byRiderId, designs } con los maillots que se llevan en
// la jornada (filas 'day:<raceDayId>' de race_jerseys), por id de la fila de
// inscritos (`riderId` de start_order_entries_resolved).
export function ordenSalidaHtml({ rd, race, entries, startlistRows = [], assets = [], siblings = [], uci = [], jerseys = null, globalRiderIds = null, userTz = visitorTimeZone() }) {
  const _isEn = getLang() === 'en';
  const teamFor = startOrderTeamResolver(startlistRows, race?.year);

  // CRE (contrarreloj por equipos): salen equipos, no corredores. La vista
  // muestra solo Salida + Equipo (sin dorsal, sin bandera, sin corredor) y sin
  // los filtros Contrarrelojistas/General (que se basan en dorsales de corredor).
  const isTtt = rd.primaryType === 'ttt';
  const ttDorsals = new Set(rd.startOrderTtDorsals || []);
  const gcDorsals = new Set(rd.startOrderGcDorsals || []);
  const hasFilters = !isTtt && (ttDorsals.size > 0 || gcDorsals.size > 0);

  const { stageLabel, typeLabel, distLabel } = startOrderLabels(rd, _isEn);
  const startLoc = (_isEn ? rd.startLocationEn : null) || rd.startLocation;
  const isFemale = race?.gender === 'female';
  const ridersLabel = isTtt ? (_isEn ? 'teams' : 'equipos') : (_isEn ? 'riders' : (isFemale ? 'corredoras' : 'corredores'));

  const headerHtml = buildRaceHero(rd, race, { stage: race.raceFormat === 'one_day' ? '' : stageLabel });
  const actionsHtml = buildActionButtons({
    race, rd, view: 'startOrder', assets,
    hasStartlist: !!race.startlistImportedAt,
    style: 'margin:0 auto 0.85rem', standalone: true,
    ...stageResultsLink(race, rd, siblings, buildInhouseResultsMatcher(uci)),
  });
  // Columna principal (tras la cabecera): botones, filtros y tabla.
  let html = raceViewHeadHtml({
    label: _isEn ? 'Start order' : 'Orden de salida',
    detail: [typeLabel, distLabel].filter(Boolean).join(' · '),
    stats: `${entries.length} ${ridersLabel}`,
    action: `<span class="race-view-head__actions">${searchButtonHtml(_isEn)}${pdfButtonHtml()}</span>`,
  }) + `<div class="res-layout res-layout--context"><div class="res-main">
    <div class="so-filters" id="soFilters"${hasFilters ? '' : ' hidden'}>
      <div class="so-filters__inner">
        ${hasFilters ? `<div class="res-stages" role="group" aria-label="${_isEn ? 'Filter' : 'Filtro'}"><div class="res-stages__inner">
          <button type="button" class="res-stage-btn so-filter-btn res-stage-btn--active" aria-pressed="true" data-filter="all">${_isEn ? 'All' : 'Todos'}</button>
          ${ttDorsals.size > 0 ? `<button type="button" class="res-stage-btn so-filter-btn" aria-pressed="false" data-filter="tt">${_isEn ? 'TT Specialists' : 'Contrarrelojistas'}</button>` : ''}
          ${gcDorsals.size > 0 ? `<button type="button" class="res-stage-btn so-filter-btn" aria-pressed="false" data-filter="gc">${_isEn ? 'GC' : 'General'}</button>` : ''}
        </div></div>` : ''}
        ${searchFieldHtml({ isEn: _isEn, isTtt, isFemale })}
      </div>
    </div>`;

  // ── Conversión a hora del usuario (si la jornada tiene timezone) ──
  const raceTz = rd.timezone || null;
  // Fecha de referencia para la conversión: `dateKey` es el campo canónico y
  // NUNCA es null; `date` es legacy y puede faltar (rompía la conversión → se
  // mostraba la hora cruda sin pasar a la zona del usuario).
  const rdDate = rd.dateKey || rd.date;
  const locName = startLoc || (raceTz ? raceTz.split('/').pop().replace(/_/g, ' ') : '');
  // Segundos solo si alguna salida no cae en minuto exacto.
  const withSeconds = startOrderShowsSeconds(entries.map(e => e.startTime));
  const conversion = startOrderConversion({ rdDate, raceTz, userTz, firstTime: entries[0]?.startTime, place: locName, isEn: _isEn, withSeconds });
  if (conversion) html += conversion.noteHtml();

  // Filas sin sangrado y bandera sin estilo en línea (tamaño en
  // `.so-flag > img`, css/app.css), diferida: una CRI lleva hasta ~190 filas y
  // sus banderas competirían con el CSS y el JS al cargar la página.
  let rows = '';
  entries.forEach(e => {
    const code = String(e.countryCode || '').toLowerCase();
    const flagHtml = code ? `<span class="so-flag"><img src="${flagIconUrl(code)}" alt="${esc(code)}" loading="lazy"></span>` : '';
    const jerseyEntry = e.riderId ? jerseys?.byRiderId?.get(e.riderId) : null;
    const jersey = jerseyEntry ? riderJerseyHtml(jerseyEntry, { designs: jerseys.designs, lang: _isEn ? 'en' : 'es', gender: race?.gender, idPrefix: 'so-' }) : '';
    // Con maillot, como en Resultados: el nombre se recorta antes del maillot.
    const globalRiderId = e.globalRiderId || (e.riderId && globalRiderIds
      ? (globalRiderIds instanceof Map ? globalRiderIds.get(e.riderId) : globalRiderIds[e.riderId])
      : null) || e.riderId;
    const riderHref = riderLinkUrl(globalRiderId);
    const riderInner = !e.riderName ? '' : (riderHref ? `<a class="so-link" href="${esc(riderHref)}">${esc(e.riderName)}</a>` : esc(e.riderName));
    const name = !e.riderName ? `<span style="opacity:0.45">-</span>`
      : jersey ? `<span class="res-rider-line"><span class="res-rider-name">${riderInner}</span>${jersey}</span>`
        : riderInner;
    // El casado usa el nombre de la vista; solo el texto visible se traduce.
    const teamObj = teamFor(e.teamName);
    const mixedTeams = Boolean(teamFor.mixed);
    const teamLabel = e.teamName ? localizedTeamName(e.teamName, teamObj, _isEn) : '';
    const teamHref = teamLinkUrl(teamObj);
    const teamText = teamHref ? `<a class="so-link" href="${esc(teamHref)}">${esc(teamLabel)}</a>` : esc(teamLabel);
    const team = teamLabel ? `${teamObj ? resultTeamMark(teamObj, mixedTeams, 'md') : ''}${teamText}` : '';
    const teamSub = teamLabel ? `<span class="so-rider-team" translate="no">${teamObj ? resultTeamMark(teamObj, mixedTeams, 'sm') : ''}${teamText}</span>` : '';
    const isTt = ttDorsals.has(e.dorsal);
    const isGc = gcDorsals.has(e.dorsal);

    const timeCell = conversion ? conversion.cellHtml(e.startTime) : esc(formatStartTime(e.startTime, withSeconds));

    if (isTtt) {
      // CRE: solo hora + equipo (sin dorsal, sin bandera, sin corredor).
      rows += `<tr class="so-row"><td class="so-td so-td--time">${timeCell}</td>`
        + `<td class="so-td so-td--team" translate="no">${e.teamName ? team : `<span style="opacity:0.45">-</span>`}</td></tr>`;
    } else {
      rows += `<tr class="so-row"${isTt ? ' data-is-tt="1"' : ''}${isGc ? ' data-is-gc="1"' : ''}><td class="so-td so-td--time">${timeCell}</td>`
        + `<td class="so-td so-td--dorsal"><span class="startlist-rider__dorsal">${e.dorsal}</span></td><td class="so-td so-td--rider" translate="no">${flagHtml}<span class="so-rider-main">${name}${teamSub}</span></td>`
        + `<td class="so-td so-td--team" translate="no"${teamLabel ? ` title="${esc(teamLabel)}"` : ''}>${team}</td></tr>`;
    }
  });

  // Ancho del horario: con segundos o con el aviso de día (+1d) la columna crece.
  const hasShift = rows.includes('so-day-shift');
  html += `
    <div class="so-table-wrap">
      <table class="so-table res-table${isTtt ? ' so-table--teams' : ''}${withSeconds ? ' so-table--secs' : ''}${hasShift ? ' so-table--shift' : ''}">
        <thead>
          <tr>
            <th class="so-th so-th--time">${_isEn ? 'Start' : 'Salida'}</th>
            ${isTtt ? '' : `<th class="so-th so-th--dorsal">${_isEn ? 'Bib' : 'Dor.'}</th>
            <th class="so-th so-th--rider">${_isEn ? 'Rider' : (isFemale ? 'Corredora' : 'Corredor')}</th>`}
            <th class="so-th so-th--team">${_isEn ? 'Team' : 'Equipo'}</th>
          </tr>
        </thead>
        <tbody>
  `;

  html += rows;
  html += `
        </tbody>
      </table>
    </div>
    <div class="so-search-empty" hidden>${searchEmptyText({ isEn: _isEn, isTtt, isFemale })}</div>
    </div>${stageContextHtml(rd, 'soProfile', { hideNeutralStart: true, profile: stageProfileHtml(rd, race, assets, { title: stageContextTitle() }) })}</div>
  `;
  html = raceLayoutHtml({
    headerHtml,
    cardHtml: raceHeadcardRouteHtml(rd, race) + actionsHtml,
    // La lista lateral enlaza al orden de salida solo en las etapas con el orden
    // importado (startOrderImportedAt); las demás aparecen desactivadas, sin enlace.
    sideHtml: raceSideStageList(race, siblings.map(day => (day.startOrderImportedAt ? day : { ...day, _disabled: true })), {
      currentId: rd.id,
      href: startOrderUrl,
    }),
    mainHtml: html,
  });
  return { html, hasFilters };
}

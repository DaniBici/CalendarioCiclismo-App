// ─────────────────────────────────────────────────────────────────
//  INSCRITOS — HTML de la lista de equipos y corredores, sin DOM
//  Lo usan js/inscritos.js (pintado en el navegador) y el paso de build que
//  escribe las páginas de inscritos (tools/site/prerender-inscritos.mjs). El
//  marcado no puede depender del dispositivo, del ancho de pantalla, de
//  localStorage ni del momento de carga: el navegador compara su huella con
//  la del HTML del build (js/html-fingerprint.js).
// ─────────────────────────────────────────────────────────────────

import { teamHeaderColors } from './team-appearance.js';
import { esc, buildRaceHero, stageResultsLink, raceViewHeadHtml, stagesCountText, raceDateRangeText, raceDateRangeShortText, formatDateKeyLong, buildActionButtons, raceDateKeys, stageLabel,
         raceLayoutHtml, isNoTeamPlaceholderTeam, SEP, sepHtml } from './shared.js';
import { flagIconUrl } from './flag-url.js';
import { t, getLang } from './i18n.js';
import { startlistHeroInfo } from './startlist/data.js';
import { buildInhouseResultsMatcher } from './services/races.js';
import { riderOutText } from './startlist/out-text.js';
import { riderMarks } from './startlist/marks.js';
import { startlistLevelHtml } from './startlist/level.js';
import { pdfButtonHtml } from './pdf-button.js';
import { riderJerseyHtml } from './jerseys.js';

export { pdfButtonInner } from './pdf-button.js';

const CONFIRMED_ICON = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><rect width="18" height="18" rx="4" fill="var(--accent)"/><path d="M5 9.5L7.5 12L13 6.5" stroke="var(--btn-primary-text)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PENDING_ICON = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><rect width="18" height="18" rx="4" fill="#6b7280"/><path d="M6 6L12 12M12 6L6 12" stroke="white" stroke-width="1.8" stroke-linecap="round"/></svg>';

// Distintivos junto al nombre (js/startlist/marks.js). El texto del aviso va
// en aria-label; js/rider-tooltip.js lo muestra.
// El maillot (si lo hay) va primero, en el mismo grupo que los distintivos:
// pegado al nombre y centrado en la fila como ellos.
function riderMarksHtml(r, race, jersey = '') {
  const marks = riderMarks(r, race.gender);
  if (!marks.length && !jersey) return '';
  return `<span class="startlist-rider__marks">${jersey}${marks.map(({ kind, letter, label }) =>
    `<button type="button" class="rider-mark rider-mark--${kind}" aria-label="${esc(label)}"><span>${esc(letter)}</span></button>`).join('')}</span>`;
}

// Fila de corredor, siempre en una línea: dorsal, bandera, nombre (recortado
// con «…»), distintivos y, a la derecha, el motivo si está fuera de carrera.
// La bandera toma el tamaño de `.startlist-rider__flag img` (css/app.css) en
// lugar del estilo en línea de countryFlag(): una lista grande lleva ~180 filas.
// `jerseys` (opcional): { byRider, designs } con el estado de Inscritos de
// race_jerseys (campeones y, durante una vuelta, los líderes vigentes).
function riderHtml(r, riderOutMap, race, jerseys) {
  const code = r.countryCode ? r.countryCode.toLowerCase() : '';
  const flag = code ? `<span class="startlist-rider__flag"><img src="${flagIconUrl(code)}" alt="${code}"></span>` : '';
  // Fuera de carrera: si tiene globalRiderId y está en el mapa de abandonos.
  // La clase --out tacha el nombre.
  const out = r.globalRiderId ? riderOutMap.get(r.globalRiderId) : null;
  const entry = r.globalRiderId ? jerseys?.byRider?.get(r.globalRiderId) : null;
  const jersey = entry ? riderJerseyHtml(entry, { designs: jerseys.designs, lang: getLang(), gender: race.gender, idPrefix: 'sl-' }) : '';
  return `<div class="startlist-rider${out ? ' startlist-rider--out' : ''}">`
    + `<span class="startlist-rider__dorsal">${r.dorsal || ''}</span>${flag}`
    + `<span class="startlist-rider__name" translate="no">${esc(r.firstName)} ${esc(r.lastName)}</span>${riderMarksHtml(r, race, jersey)}`
    + `${out ? `<span class="startlist-rider__out">${sepHtml(riderOutText(out))}</span>` : ''}</div>`;
}

function teamHtml(race, team, data) {
  // Estado sin equipo → ocultación cosmética: los corredores se listan, pero
  // la tarjeta va SIN cabecera de equipo (ni nombre, ni cuadrado de colores).
  let header = '';
  if (!isNoTeamPlaceholderTeam(team)) {
    const gTeam = team.teamId ? data.globalTeamById[team.teamId] : null;
    const colors = teamHeaderColors(gTeam);
    // Nombre del equipo como texto plano (las fichas públicas de equipo se retiraron).
    const confirm = race.startlistProvisional
      ? `<span class="startlist-team__confirm${team.isConfirmed ? ' startlist-team__confirm--yes' : ''}" title="${team.isConfirmed ? 'Confirmado' : 'Pendiente de confirmar'}">${team.isConfirmed ? CONFIRMED_ICON : PENDING_ICON}</span>`
      : '';
    header = `<div class="startlist-team__header${gTeam ? ' startlist-team__header--enriched' : ''}" style="background:${colors.background};color:${colors.text}">`
      + `<span class="startlist-team__name" translate="no">${esc(team.displayName)}</span>${confirm}</div>`;
  }
  const riders = (data.ridersByTeam[team.id] || []).map(r => riderHtml(r, data.riderOutMap, race, data.jerseys)).join('');
  return `<div class="startlist-team">${header}<div class="startlist-team__riders">${riders}</div></div>`;
}

/**
 * HTML de #inscritosContent / #startlistContent. `data`: prepareStartlistData()
 * (js/startlist/data.js). En carreras de un día, `oneDayRd` (su jornada) y
 * `assets` (sus documentos y la guía técnica, withRaceTechnicalGuide) dan los
 * botones del recorrido; en vueltas por etapas, solo la guía técnica.
 * `atStage`: número de la etapa de la lista (?etapa=N), solo para la
 * cabecera.
 */
export function inscritosHtml(race, data, { oneDayRd = null, assets = [], atStage = null } = {}) {
  const isEn = getLang() === 'en';
  const { heroLabel } = startlistHeroInfo(race, data.raceDays);
  // Panel de botones (web oficial · "Ir a la carrera" · recorrido en un día),
  // fuente única en shared.buildActionButtons. En vueltas por etapas solo salen
  // web oficial + "Ir a la carrera"; en un día, todo el recorrido de la jornada.
  const actionButtonsHtml = buildActionButtons({
    race,
    rd: oneDayRd || { id: race.id, slug: race.slug, slugEn: race.slugEn },
    view: 'inscritos',
    assets,
    hasStartlist: true,
    style: 'margin:0 auto 0.85rem', standalone: true,
    // Clasificaciones de la prueba de un día: vienen con su jornada.
    ...(oneDayRd ? stageResultsLink(race, oneDayRd, [], buildInhouseResultsMatcher(oneDayRd.races?.race_uci_stages)) : {}),
  });
  const pdfAction = pdfButtonHtml();
  // Sin equipos reales no se muestra "0 equipos": solo el total de corredores.
  const { totalTeams, totalRiders } = data;
  const ridersWord = isEn
    ? (totalRiders === 1 ? 'rider' : 'riders')
    : (race.gender === 'female' ? (totalRiders === 1 ? 'corredora' : 'corredoras') : (totalRiders === 1 ? 'corredor' : 'corredores'));
  const teamsWord = isEn ? (totalTeams === 1 ? 'team' : 'teams') : (totalTeams === 1 ? 'equipo' : 'equipos');
  const statsLine = totalTeams > 0
    ? `${totalTeams} ${teamsWord} · ${totalRiders} ${ridersWord}`
    : `${totalRiders} ${ridersWord}`;
  // Recuento dentro de la cabecera en móvil, como `StartlistCounts` en iOS y
  // Android: cifras en negrita y en el color principal, rótulos en gris.
  const countsHtml = totalTeams > 0
    ? `<div class="race-header__startlist-counts"><strong>${totalTeams}</strong> ${teamsWord}${SEP}<strong>${totalRiders}</strong> ${ridersWord}</div>`
    : `<div class="race-header__startlist-counts"><strong>${totalRiders}</strong> ${ridersWord}</div>`;
  const provisional = race.startlistProvisional
    ? `<div class="startlist-toolbar"><span class="startlist-disclaimer startlist-disclaimer--provisional">${isEn
      ? '<strong>Provisional Startlist</strong>; not considered final until the team managers meeting. This notice will disappear once it is official.'
      : '<strong>Lista provisional</strong>; no se considera definitiva hasta la reunión de directores. Esta indicación desaparecerá cuando sea oficial.'}</span></div>`
    : '';
  // Sin lista lateral de etapas (decisión de Dani): en escritorio, cabecera,
  // botones y lista de equipos ocupan todo el ancho.
  const { start, end } = raceDateKeys(race, data.raceDays);
  const atStageDay = atStage != null ? (data.raceDays || []).find(day => day.stageNumber === atStage) : null;
  const stage = atStage != null ? stageLabel(atStage) : stagesCountText(race, data.raceDays);
  const dayKey = atStageDay?.dateKey || (race.raceFormat === 'one_day' ? start : '');
  return raceLayoutHtml({
    headerHtml: buildRaceHero(oneDayRd || {}, race, { stage, date: dayKey ? formatDateKeyLong(dayKey) : raceDateRangeText(start, end), shortDate: dayKey ? '' : raceDateRangeShortText(start, end), asideHtml: startlistLevelHtml(race), showCategory: false, stageHeader: false, facts: countsHtml }),
    cardHtml: actionButtonsHtml,
    mainHtml: raceViewHeadHtml({ label: heroLabel, stats: statsLine, action: pdfAction }) + provisional
      + `<div class="startlist-grid">${data.teams.map(team => teamHtml(race, team, data)).join('')}</div>`,
  });
}

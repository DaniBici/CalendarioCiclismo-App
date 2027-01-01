// ─────────────────────────────────────────────────────────────────
//  COMPETICIÓN — HTML de la página y de sus tarjetas de jornada, sin DOM
//  Lo usan js/competicion.js (competición y challenge) y el paso de build que
//  escribe /competicion/<slug>/ y /en/race/<slugEn>/
//  (tools/site/prerender-competicion.mjs).
//
//  Lo que en la tarjeta depende del momento, de la zona o de la región
//  (insignias de tipo, cancelación, TV y orden de salida; horario, espera o
//  resultados; aviso sin información) se escribe con `dynamic: true`; con
//  `dynamic: false` queda vacío y paintCompetitionCard() lo pone en su sitio.
//  La huella de la página (js/html-fingerprint.js) es la de esa versión, que no
//  depende de la hora, la zona ni la región. El miniperfil (~10 KB por
//  tarjeta) no va en el HTML: su banda tiene el alto reservado y la llena
//  paintCompetitionCard().
// ─────────────────────────────────────────────────────────────────

import { todayRaceState, resultsTrophyHtml } from './services/race-presentation.js';
import { esc, SEP, sepHtml } from './shared/html.js';
import { raceDateRangeText, raceDateRangeShortText, seoShortDate } from './shared/dates.js';
import { formatTimeUser } from './shared/times.js';
import { stageTypesHtml, rdLocation } from './shared/stage-labels.js';
import { jornadaUrl, startOrderUrl } from './shared/urls.js';
import { raceSideStageList } from './shared/stage-lists.js';
import { buildActionButtons } from './shared/action-buttons.js';
import { buildRaceHero, stagesCountText, raceLayoutHtml } from './shared/race-header.js';
import { t, getLang } from './i18n.js';
import { raceCardHtml, safeCardColor } from './components/race-card.js';
import { noExtraInfoMessage, stageRouteText, formatStageMetrics, stageSubHtml, stageIsClickable,
         startOrderBadgeHtml, scheduleHtml, finishedVideoActionHtml } from './components/stage-card.js';
import { agendaMetaState } from './services/today-agenda-layout.js';
import { buildElevationSparkline } from './stage/elevation-profile.js';
import { profileThemeName } from './stage/profile-theme.js';
import { hasModalData } from './race-data-modal.js';
import { tvBadge } from './race-assets.js';

const lang2 = () => (getLang() === 'en' ? 'en' : 'es');

// Fecha de la tarjeta («Mié, 7 ene» / «Wed 7 Jan»), con tablas fijas.
function formatDateShort(dk) {
  if (!dk) return '';
  const str = seoShortDate(dk, lang2());
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Miniperfil de la jornada (banda inferior), o null si no tiene. Completo con
// el color de la carrera en cualquier estado, como en las apps: el avance
// temporal se pinta en Hoy y en la jornada.
function sparkline(rd, color, race = null) {
  const theme = profileThemeName(race?.slug || race?.slugEn ? race : rd);
  return rd.elevationProfile && !rd.profileNotViewable && !rd.isCancelledDay
    ? buildElevationSparkline(rd.elevationProfile, 1, rd.id, color, rd.profileSummits ?? [], rd.profileWaypoints ?? [], { theme })
    : null;
}

// Resultados y la acción de vídeo (Revive, Resumen o el menú con ambos) en la
// columna derecha de una jornada terminada. Los clics los atiende el manejador
// delegado de js/competicion.js (data-card-results, data-card-revive-yt, menú).
function resultsActionsHtml(rd) {
  const label = esc(t('stage.results'));
  const html = `<button type="button" class="badge badge--results badge--icon" title="${label}" aria-label="${label}" data-card-results>${resultsTrophyHtml}<span class="badge__label">${label}</span></button>`;
  return html + finishedVideoActionHtml(rd, { broadcasts: rd._broadcasts || [], videos: rd._videos || [], ytAttr: 'data-card-revive-yt' });
}

/**
 * Piezas de la tarjeta que dependen del momento, de la zona o de la región,
 * y el miniperfil, que no va en el HTML:
 * { finished, badges, meta, profile, tooltip } (profile null sin miniperfil;
 * tooltip, el aviso de una jornada sin página ni datos).
 */
function competitionCardDynamic(rd, { race }) {
  const color = safeCardColor(race.colorHex);
  const startTU = formatTimeUser(rd.neutralStartTimeUtc, rd.dateKey);
  const finishTU = formatTimeUser(rd.estimatedFinishTimeUtc, rd.dateKey);
  const state = todayRaceState(rd);
  const showResults = state === 'results';
  const waiting = state === 'waiting';
  const isTimeTrial = rd.primaryType === 'itt' || rd.primaryType === 'ttt';
  const metaState = agendaMetaState(state, { start: startTU?.display, finish: finishTU?.display, lang: getLang(), isTimeTrial });
  // Fila de badges bajo el nombre (paridad iOS): Cancelada → TV → Orden de
  // salida. Una jornada cancelada no tiene emisión. El tipo va como texto en
  // la línea de datos (competitionCardHtml).
  const profile = sparkline(rd, color, race);
  const tvHtml = (showResults || waiting || rd.isCancelledDay) ? ''
    : tvBadge(rd.tvStatus, rd._broadcasts, rd.neutralStartTimeUtc, rd._assets?.find(a => a.type === 'live_text')?.url || null, rd.id, rd._tvBlocked);
  const startOrderHtml = isTimeTrial && rd._assets?.some(a => a.url && a.type === 'startOrder') && !rd.isCancelledDay && !showResults && !waiting
    ? startOrderBadgeHtml(startOrderUrl(rd)) : '';
  return {
    finished: showResults,
    badges: `${rd.isCancelledDay ? `<span class="badge badge--cancelled-day">${t('stage.stageCancelledBadge')}</span>` : ''}${tvHtml}${startOrderHtml}`,
    meta: showResults ? resultsActionsHtml(rd) : rd.isCancelledDay ? '' : scheduleHtml(metaState, startTU, finishTU),
    profile,
    tooltip: rd.isCancelledDay ? t('stage.stageCancelledTooltip') : noExtraInfoMessage(rd.dateKey),
  };
}

/**
 * Tarjeta de jornada: estructura común de components/race-card.js sin logo
 * (la cabecera ya identifica la carrera). El nombre es «Etapa · fecha»; en un
 * challenge, la etapa o la carrera de cada jornada. `dynamic`: con las piezas
 * de competitionCardDynamic() (si no, vacías para paintCompetitionCard()).
 */
export function competitionCardHtml(rd, { race, title, flag, tooltipName }, { dynamic = true } = {}) {
  const date = formatDateShort(rd.dateKey);
  // En el título (texto corrido) el separador lleva su margen propio: el gap
  // del flex solo existe en la línea de datos. Título y fecha van en piezas
  // propias para que la tableta los ordene como el iPad (css/app.css).
  const name = `<span>${title ? `<span class="race-card__title">${title}</span>${SEP}` : ''}<span class="race-card__day">${date}</span></span>`;
  // Etapa corta («E3», «Pról»), en la columna izquierda en tableta, como
  // `stageLabelShort` en iOS; oculta en los demás anchos.
  const shortLabel = rd.stageNumber == null || rd.stageNumber === '' ? ''
    : (Number(rd.stageNumber) === 0 ? t('stage.prologueShort') : `${t('stage.stageShort')}${rd.stageNumber}`) + (rd._stageSuffix || '');
  const stageShort = shortLabel ? `<span class="race-card__stage-short" aria-hidden="true">${esc(shortLabel)}</span>` : '';
  const color = safeCardColor(race.colorHex);
  if (rd.isRestDay) {
    const city = rd.startLocation ? `<span class="race-card__sep">·</span><span class="race-card__route">${rdLocation(rd, 'startLocation')}</span>` : '';
    return `<div class="race-card race-card--rest-day" style="--card-color:${color}">${raceCardHtml({ name: `<span>${date}</span>`, sub: `<span class="race-card__stage">${t('stage.restDay')}</span>${city}` })}</div>`;
  }
  const { km, elev } = formatStageMetrics(rd);
  const parts = dynamic ? competitionCardDynamic(rd, { race }) : null;
  const hasProfile = !!sparkline(rd, color);
  // Tipo de etapa como texto tras el nombre de la línea de datos: sin
  // miniperfil comunica el terreno; con él, solo CRI/CRE.
  const isTimeTrial = rd.primaryType === 'itt' || rd.primaryType === 'ttt';
  const type = !rd.isCancelledDay && rd.primaryType && (!hasProfile || isTimeTrial)
    ? stageTypesHtml(rd.primaryType, rd.secondaryType, race.countryCode, getLang() === 'en' && race.nameEn ? race.nameEn : race.name) : '';
  // Activación: página de la jornada, modal de datos o aviso sin información
  // (activateStageCard de components/stage-card.js). Sin página, un enlace
  // oculto (visible al recibir el foco) conserva la URL indexable.
  const label = esc([tooltipName, title, date].filter(Boolean).join(', '));
  const clickable = stageIsClickable(rd, race.isNoClickable);
  const modal = !clickable && hasModalData(rd);
  const tooltip = !clickable && !modal;
  const attrs = clickable ? ` role="link" tabindex="0" aria-label="${label}" data-href="${esc(jornadaUrl(rd))}"`
    : modal ? ` role="button" tabindex="0" aria-label="${label}" data-card-modal`
      : `${parts ? ` data-ph-tooltip="${esc(parts.tooltip)}"` : ''} data-ph-name="${esc(tooltipName)}" data-ph-flag="${esc(flag)}" data-ph-sub="${esc(title ? `${title} · ${date}` : date)}"`;
  const classes = `race-card${hasProfile ? ' race-card--elevation' : ''}${parts?.finished ? ' race-card--finished' : ''}`;
  const seoLink = clickable ? '' : `<a href="${esc(jornadaUrl(rd))}" class="race-card__seo-link">${sepHtml([tooltipName, title].filter(Boolean).join(' · '))}</a>`;
  return `<div class="${classes}" style="--card-color:${color}${tooltip ? ';cursor:default' : ''}" data-day-id="${esc(rd.id)}"${attrs}>`
    + raceCardHtml({
      logo: stageShort,
      name,
      sub: stageSubHtml({ type, route: stageRouteText(rd, rdLocation), km, elev }),
      badges: parts?.badges || '',
      meta: parts?.meta || '',
    })
    + (hasProfile ? '<div class="race-card__profile"></div>' : '')
    + seoLink
    + '</div>';
}

/**
 * Pone en la tarjeta (DOM) las piezas de competitionCardDynamic(): clase de
 * terminada, badges, columna derecha, miniperfil y aviso.
 */
export function paintCompetitionCard(card, rd, options) {
  const parts = competitionCardDynamic(rd, options);
  card.classList.toggle('race-card--finished', parts.finished);
  const badges = card.querySelector('.race-card__badges'), meta = card.querySelector('.race-card__meta-top');
  const profile = card.querySelector('.race-card__profile');
  if (badges) badges.innerHTML = parts.badges;
  if (meta) meta.innerHTML = parts.meta;
  if (profile) profile.innerHTML = parts.profile || '';
  if ('phName' in card.dataset) card.dataset.phTooltip = parts.tooltip;
}

// Barra de pestañas de la competición. La guía técnica se guarda una
// vez en los documentos de cualquier etapa.
function actionsHtml(race, days) {
  const guide = days.flatMap(day => day._assets || []).find(asset => asset.type === 'technicalGuide' && (asset.url || asset.filePath));
  return buildActionButtons({ race, view: 'competicion', assets: guide ? [guide] : [], hasStartlist: !!race.startlistImportedAt, style: 'margin-bottom:0.85rem' });
}

/**
 * HTML de #competicionContent: columna lateral (cabecera con nº de etapas ·
 * categoría, fechas y datos de la carrera, botones y lista de etapas) y
 * principal (migas, botones y tarjetas de jornada).
 * La fila «Clasificación general final» de la lista lateral sale desactivada y
 * marcada (gcFinal null): js/race-gc-final.js la activa en el navegador. `days`: jornadas ordenadas, con
 * `_broadcasts`, `_tvBlocked`, `_assets` y `_hasInhouse`; `card(rd)`:
 * opciones de competitionCardHtml() de cada jornada.
 */
export function competitionPageHtml(race, days, card, { dynamic = true } = {}) {
  const raceDaysOnly = days.filter(d => !d.isRestDay && d.dateKey);
  const first = raceDaysOnly[0]?.dateKey || null, last = raceDaysOnly.at(-1)?.dateKey || null;
  const stage = stagesCountText(race, days);
  const headerHtml = buildRaceHero({}, race, { stage, date: raceDateRangeText(first || '', last || ''), shortDate: raceDateRangeShortText(first || '', last || ''), nameHref: '' });
  const actions = actionsHtml(race, days);
  let html = '<div style="padding:0 0 3rem">';
  if (!days.length) {
    html += `<div class="empty-state" style="padding:3rem 0">
        <div class="empty-state__icon"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-0.15em"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg></div>
        <div class="empty-state__text">${t('stage.noStages')}</div></div>`;
  } else {
    html += `<div class="stage-list" data-stage-list>${days.map(rd => competitionCardHtml(rd, card(rd), { dynamic })).join('')}</div>`;
  }
  return raceLayoutHtml({
    headerHtml,
    cardHtml: actions,
    // La página actual es «Ver todas las etapas».
    sideHtml: raceSideStageList(race, days, { allCurrent: true }),
    mainHtml: html + '</div>',
  });
}

/** Orden de las jornadas de la competición: etapa y hora de salida; sin etapa, fecha. */
export function sortCompetitionDays(days) {
  return days.sort((a, b) => {
    if ((a.stageNumber !== null && a.stageNumber !== undefined) && (b.stageNumber !== null && b.stageNumber !== undefined)) {
      if (a.stageNumber !== b.stageNumber) return a.stageNumber - b.stageNumber;
      const tA = a.neutralStartTimeUtc ? new Date(a.neutralStartTimeUtc).getTime() : Infinity;
      const tB = b.neutralStartTimeUtc ? new Date(b.neutralStartTimeUtc).getTime() : Infinity;
      return tA - tB;
    }
    return (a.dateKey || '').localeCompare(b.dateKey || '');
  });
}

// ─────────────────────────────────────────────────────────────────
//  PERFIL Y MAPA — HTML del contenido de /perfil/ y /mapa/, sin DOM
//  Lo usan js/perfil-pub.js y js/mapa-pub.js (pintado en el navegador) y el
//  paso de build tools/site/prerender-auxiliares.mjs. Misma regla de marcado
//  que js/jornada-html.js: nada que dependa del dispositivo, del ancho, de
//  localStorage ni del momento de carga, y decimales con tablas fijas
//  (js/fixed-number.js). El navegador compara su huella con la del HTML del
//  build (js/html-fingerprint.js).
// ─────────────────────────────────────────────────────────────────

import { perfilUrl, raceUrl, enBase } from './shared/urls.js';
import { raceSideStageList, stageResultsLink } from './shared/stage-lists.js';
import { buildActionButtons } from './shared/action-buttons.js';
import { buildRaceHero, raceHeadcardRouteHtml, raceLayoutHtml } from './shared/race-header.js';
import { effectiveCountryCode, countryFlag } from './shared/countries.js';
import { raceName, needsFemaleMark, femaleMark } from './shared/race-name.js';
import { stageLabel, stageTypesHtml, rdLocation } from './shared/stage-labels.js';
import { uciCategoryName } from './shared/uci-category.js';
import { esc, SEP } from './shared/html.js';
import { fixedDecimal } from './fixed-number.js';
import { LOGO_ONERROR } from './components/logo-placeholder.js';
import { t, getLang } from './i18n.js';
import { stageKeyPointsHtml, stageProfileHtml } from './stage/profile.js';
import { buildInhouseResultsMatcher } from './services/races.js';
import { stageScheduleHtml } from './stage/schedule-html.js';

const MAP_CHEVRON_LEFT = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';
const MAP_CHEVRON_RIGHT = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
const MAP_CHEVRON_DOWN = '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
const MAP_LIST_ICON = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>';
const MAP_PANEL_CLOSE = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';

/** Aviso en lugar del contenido (perfil no visible, mapa no disponible…). */
export function stagePageNoticeHtml(key) {
  return `<p class="pfe-loading">${t(key)}</p>`;
}

// URL de la página de mapa (ruta limpia ES/EN), espejo de perfilUrl.
function mapaUrl(rd) {
  if (getLang() === 'en') {
    const s = rd.slugEn || rd.slug;
    return s ? `${enBase()}/route-map/${encodeURIComponent(s)}/` : `${enBase()}/route-map/?id=${rd.id}`;
  }
  return rd.slug ? `/mapa/${encodeURIComponent(rd.slug)}/` : `/mapa.html?id=${rd.id}`;
}

// Página completa con la composición de la ficha de jornada: tarjeta de
// cabecera (carrera, lugares y datos, pestañas), lista de etapas en la columna
// lateral desde 1360 px y `bodyHtml` en la principal.
// `uci`: clasificaciones publicadas de la carrera (raceId, raceDayId, stageNumber).
// `view`: 'perfil' o 'mapa' (buildActionButtons omite la pestaña de la propia vista).
function stagePageHtml({ rd, race, siblings, assets, uci, view, urlBuilder, bodyHtml, timeZoneLabel = null }) {
  const navSiblings = siblings.filter(s => !s.isRestDay);
  const r = race || {};
  const bar = race ? buildActionButtons({
    race, rd, view, assets, hasStartlist: !!race.startlistImportedAt, style: 'margin-bottom:0.85rem', standalone: true,
    ...stageResultsLink(race, rd, siblings, buildInhouseResultsMatcher(uci)),
  }) : '';
  return raceLayoutHtml({
    headerHtml: buildRaceHero(rd, race),
    cardHtml: raceHeadcardRouteHtml(rd, r, { showEmptyRoute: true }) + bar,
    sideHtml: raceSideStageList(race, navSiblings, { currentId: rd.id, href: urlBuilder }),
    mainHtml: stageScheduleHtml(rd, r, { timeZoneLabel }) + bodyHtml,
  });
}

/**
 * HTML de #perfilEtapaContent. El perfil y los puntos clave salen de
 * stageProfileHtml(), con el gráfico vacío que dibuja mountStageProfile sobre
 * #pfeProfile; sin perfil que mostrar, el aviso de que no hay elevación.
 */
export function perfilHtml({ rd, race, siblings = [], assets = [], uci = [], timeZoneLabel = null }) {
  const profile = stageProfileHtml(rd, race || {}, assets, { points: true, timeZoneLabel });
  const profileHtml = profile
    ? `<div id="pfeProfile" class="${profile.className}">${profile.html}</div>`
    : stagePageNoticeHtml('profile.noElevation');
  return stagePageHtml({ rd, race, siblings, assets, uci, view: 'perfil', urlBuilder: perfilUrl, bodyHtml: profileHtml, timeZoneLabel });
}

// Selector compacto de etapas dentro de la cabecera flotante del mapa (solo
// escritorio, en vueltas por etapas con más de una jornada no de descanso).
function mapStageSwitcherHtml(rd, navSiblings) {
  if (navSiblings.length <= 1) return '';
  const isEn = getLang() === 'en';
  const idx = navSiblings.findIndex(s => s.id === rd.id);
  const prev = idx > 0 ? navSiblings[idx - 1] : null;
  const next = idx >= 0 && idx < navSiblings.length - 1 ? navSiblings[idx + 1] : null;
  const current = stageLabel(rd.stageNumber, rd._stageSuffix) || (isEn ? 'Stage' : 'Etapa');
  const prevHtml = prev
    ? `<a class="cc-map-stage-nav__btn" href="${esc(mapaUrl(prev))}" aria-label="${esc(stageLabel(prev.stageNumber, prev._stageSuffix) || (isEn ? 'Previous stage' : 'Etapa anterior'))}">${MAP_CHEVRON_LEFT}</a>`
    : `<span class="cc-map-stage-nav__btn is-disabled" aria-hidden="true">${MAP_CHEVRON_LEFT}</span>`;
  const nextHtml = next
    ? `<a class="cc-map-stage-nav__btn" href="${esc(mapaUrl(next))}" aria-label="${esc(stageLabel(next.stageNumber, next._stageSuffix) || (isEn ? 'Next stage' : 'Etapa siguiente'))}">${MAP_CHEVRON_RIGHT}</a>`
    : `<span class="cc-map-stage-nav__btn is-disabled" aria-hidden="true">${MAP_CHEVRON_RIGHT}</span>`;
  const items = navSiblings.map(s => {
    const label = stageLabel(s.stageNumber, s._stageSuffix) || '';
    const start = rdLocation(s, 'startLocation');
    const finish = rdLocation(s, 'finishLocation');
    const route = start && finish && start !== finish ? `${start} › ${finish}` : (start || finish || '');
    const active = s.id === rd.id;
    return `<a class="cc-map-stage-menu__item${active ? ' is-active' : ''}" href="${esc(mapaUrl(s))}"${active ? ' aria-current="page"' : ''}><span class="cc-map-stage-menu__label">${esc(label)}</span>${route ? `<span class="cc-map-stage-menu__route">${esc(route)}</span>` : ''}</a>`;
  }).join('');
  return `<div class="cc-map-stage-nav">${prevHtml}<details class="cc-map-stage-menu" data-cc-map-stage-menu><summary class="cc-map-stage-menu__trigger"><span>${esc(current)}</span>${MAP_CHEVRON_DOWN}</summary><div class="cc-map-stage-menu__list" role="menu">${items}</div></details>${nextHtml}</div>`;
}

// Cabecera flotante compacta sobre el mapa a pantalla completa (espejo de
// `MapCompactHeader` en iOS y Android; en escritorio añade recorrido, terreno,
// selector compacto de etapa y acciones rápidas).
function mapFloatingHeaderHtml({ rd, race, siblings, assets, uci }) {
  const isEn = getLang() === 'en';
  const r = race || {};
  const navSiblings = siblings.filter(s => !s.isRestDay);
  const name = raceName(r);
  const isOneDay = r.raceFormat === 'one_day';
  const nameHref = !isOneDay && r.id ? raceUrl(r) : null;
  const logoHtml = r.logoUrl
    ? `<img class="cc-map-head__logo" src="${esc(r.logoUrl)}" alt="" width="32" height="32" onerror="${LOGO_ONERROR}">`
    : '';
  const showFlag = !(r.hideFlag && !rd.countryCode);
  const code = showFlag ? effectiveCountryCode(rd, r) : '';
  const flagHtml = code ? `<span class="cc-map-head__flag">${countryFlag(code, { outline: true })}</span>` : '';
  const femaleHtml = needsFemaleMark(r) ? femaleMark(r) : '';
  const catName = uciCategoryName(r.uciCategory || '');
  const catHtml = catName ? `<span class="cc-map-head__cat">${esc(catName)}</span>` : '';
  const titleHtml = nameHref
    ? `<a class="cc-map-head__name" translate="no" href="${esc(nameHref)}">${esc(name)}</a>`
    : `<span class="cc-map-head__name" translate="no">${esc(name)}</span>`;

  const stageTxt = !isOneDay ? stageLabel(rd.stageNumber, rd._stageSuffix) : '';
  const startName = rdLocation(rd, 'startLocation');
  const finishName = rdLocation(rd, 'finishLocation');
  const routeTxt = startName && finishName && startName !== finishName
    ? `${startName} → ${finishName}`
    : (startName || finishName || '');
  const kmTxt = rd.distanceKm ? `${fixedDecimal(rd.distanceKm, { lang: isEn ? 'en' : 'es' })}${isEn ? 'km' : ' km'}` : '';
  const elevGain = rd.elevationProfile?.elevationGain;
  const elevTxt = elevGain != null
    ? `+${String(Math.round(elevGain / 10) * 10).replace(/\B(?=(\d{3})+(?!\d))/g, isEn ? ',' : '.')} m`
    : '';
  const typesHtml = rd.primaryType ? stageTypesHtml(rd.primaryType, rd.secondaryType, r.countryCode) : '';

  // Línea compacta (móvil: etapa | km | desnivel; escritorio: añade recorrido y terreno).
  const metaParts = [];
  if (stageTxt) metaParts.push(`<span class="cc-map-head__stage">${esc(stageTxt)}</span>`);
  if (routeTxt) metaParts.push(`<span class="cc-map-head__route">${esc(routeTxt)}</span>`);
  if (kmTxt) metaParts.push(`<span class="cc-map-head__num">${esc(kmTxt)}</span>`);
  if (elevTxt) metaParts.push(`<span class="cc-map-head__num">${esc(elevTxt)}</span>`);
  if (typesHtml) metaParts.push(`<span class="cc-map-head__type">${typesHtml}</span>`);
  const metaHtml = metaParts.length ? `<div class="cc-map-head__meta">${metaParts.join(SEP)}</div>` : '';

  const switcherHtml = mapStageSwitcherHtml(rd, navSiblings);
  const actionsHtml = race ? buildActionButtons({
    race, rd, view: 'mapa', assets, hasStartlist: !!race.startlistImportedAt, standalone: false,
    ...stageResultsLink(race, rd, siblings, buildInhouseResultsMatcher(uci)),
  }) : '';

  return `<header class="cc-map-head" data-cc-map-head>`
    + `<div class="cc-map-head__top">${logoHtml}<div class="cc-map-head__info"><div class="cc-map-head__title-row">${titleHtml}${flagHtml}${femaleHtml}${catHtml}</div>${metaHtml}</div>${switcherHtml}</div>`
    + (actionsHtml ? `<div class="cc-map-head__actions">${actionsHtml}</div>` : '')
    + `</header>`;
}

/**
 * HTML de #mapaEtapaContent: mapa a pantalla completa (estética de las apps),
 * cabecera flotante compacta arriba y Puntos clave como panel lateral plegable
 * en escritorio / hoja inferior deslizable en móvil.
 */
export function mapaHtml({ rd, race, siblings = [], assets = [], uci = [], timeZoneLabel = null }) {
  const isEn = getLang() === 'en';
  const points = stageKeyPointsHtml(rd, race || {}, { timeZoneLabel });
  const sheetHtml = points
    ? `<aside class="cc-map-sheet" data-cc-map-sheet>`
      + `<button type="button" class="cc-map-sheet__handle" data-cc-map-sheet-toggle aria-expanded="false" aria-label="${esc(isEn ? 'Expand key points' : 'Ampliar puntos clave')}"><span class="cc-map-sheet__grab" aria-hidden="true"></span></button>`
      + `<button type="button" class="cc-map-sheet__collapse" data-cc-map-panel-toggle aria-expanded="true" title="${esc(isEn ? 'Hide key points' : 'Ocultar puntos clave')}" aria-label="${esc(isEn ? 'Hide key points' : 'Ocultar puntos clave')}">${MAP_PANEL_CLOSE}</button>`
      + `<div class="stage-side">${points}</div>`
      + `</aside>`
      + `<button type="button" class="cc-map-sheet-reopen" data-cc-map-panel-toggle hidden aria-expanded="false">${MAP_LIST_ICON}<span>${esc(isEn ? 'Key points' : 'Puntos clave')}</span></button>`
    : '';
  return `<div class="cc-map-stage${points ? ' cc-map-stage--points' : ''}" data-cc-map-stage>`
    + `<div class="cc-map-wrap" id="ccRouteMapWrap"></div>`
    + mapFloatingHeaderHtml({ rd, race, siblings, assets, uci })
    + sheetHtml
    + `</div>`;
}

// ─────────────────────────────────────────────────────────────────
//  PERFIL Y MAPA — HTML del contenido de /perfil/ y /mapa/, sin DOM
//  Lo usan js/perfil-pub.js y js/mapa-pub.js (pintado en el navegador) y el
//  paso de build tools/site/prerender-auxiliares.mjs. Misma regla de marcado
//  que js/jornada-html.js: nada que dependa del dispositivo, del ancho, de
//  localStorage ni del momento de carga, y decimales con tablas fijas
//  (js/fixed-number.js). El navegador compara su huella con la del HTML del
//  build (js/html-fingerprint.js).
// ─────────────────────────────────────────────────────────────────

import { stageTypesHtml, rdLocation } from './shared/stage-labels.js';
import { perfilUrl, enBase } from './shared/urls.js';
import { raceSideStageList, stageResultsLink } from './shared/stage-lists.js';
import { buildActionButtons } from './shared/action-buttons.js';
import { buildRaceHero, raceLayoutHtml } from './shared/race-header.js';
import { fixedDecimal } from './fixed-number.js';
import { t, getLang } from './i18n.js';
import { stageKeyPointsHtml, stageProfileHtml } from './stage/profile.js';
import { buildInhouseResultsMatcher } from './services/races.js';
import { stageScheduleHtml } from './stage/schedule-html.js';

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

const ARROW_SVG = `<svg class="route-arrow" viewBox="0 0 14 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><line x1="7" y1="0" x2="7" y2="17" stroke-width="1.5" stroke-linecap="round"/><polyline points="3,13 7,19 11,13" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
const PIN_SVG = '<svg class="route-block__pin" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';

// Lugares, tipo, distancia y desnivel dentro de la tarjeta de cabecera, como
// en la jornada y en las apps (css/app.css, `.race-headcard__route`). El
// horario va en su tarjeta (stageScheduleHtml), como en la jornada.
function routeCardHtml(rd, race) {
  const isEn = getLang() === 'en';
  const startName  = rdLocation(rd, 'startLocation');
  const finishName = rdLocation(rd, 'finishLocation');
  const sameLocation = startName && (!finishName || startName === finishName);
  const recorridoHtml = !startName
    ? `<div class="route-block__note route-block__note--empty">${t('stage.noData')}</div>`
    : sameLocation
      ? `${PIN_SVG}<div class="route-block__place route-block__place--solo">${startName}</div><div class="route-block__note">${t('search.startAndFinish')}</div>`
      : `${PIN_SVG}<div class="route-block__place">${startName}</div>${ARROW_SVG}<div class="route-block__place">${finishName || '-'}</div>`;
  const kmHtml = rd.distanceKm
    ? `<div class="route-block__km">${fixedDecimal(rd.distanceKm, { lang: isEn ? 'en' : 'es' })}${isEn ? 'km' : ' km'}</div>`
    : '';
  const elevGain = rd.elevationProfile?.elevationGain;
  const elevHtml = elevGain != null
    ? `<div class="route-block__elev">+${String(Math.round(elevGain / 10) * 10).replace(/\B(?=(\d{3})+(?!\d))/g, isEn ? ',' : '.')} m</div>`
    : '';
  const tipoHtml = rd.primaryType
    ? `<div class="route-block__type">${stageTypesHtml(rd.primaryType, rd.secondaryType, race?.countryCode)}</div>`
    : '';
  return `<div class="race-headcard__route">
      <div class="route-grid__block">
        <div class="route-grid__title">${t('stage.route')}</div>
        <div class="route-grid__body route-grid__body--route">${recorridoHtml}</div>
      </div>
      <div class="route-grid__block route-grid__block--type">
        <div class="route-grid__title">${t('stage.distanceAndType')}</div>
        <div class="route-grid__body">${kmHtml}${elevHtml}${tipoHtml}</div>
      </div>
    </div>`;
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
    cardHtml: routeCardHtml(rd, r) + bar,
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

/**
 * HTML de #mapaEtapaContent: el contenedor del mapa va vacío (lo monta
 * mountStageMap, con alto reservado en css/app.css) y, al lado o debajo, el
 * mismo panel de Puntos clave de la jornada.
 */
export function mapaHtml({ rd, race, siblings = [], assets = [], uci = [], timeZoneLabel = null }) {
  const points = stageKeyPointsHtml(rd, race || {}, { timeZoneLabel });
  return stagePageHtml({ rd, race, siblings, assets, uci, view: 'mapa', urlBuilder: mapaUrl, timeZoneLabel,
    bodyHtml: `<div class="stage-profile-layout stage-map-layout${points ? ' stage-profile-layout--points' : ''}"><div class="cc-map-wrap" id="ccRouteMapWrap"></div>${points ? `<div class="stage-side">${points}</div>` : ''}</div>` });
}

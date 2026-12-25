import { esc } from '../shared/html.js';
import { formatTimeUser, timeWithDay } from '../shared/times.js';
import { rdLocation } from '../shared/stage-labels.js';
import { getLang } from '../i18n.js';
import { fixedDecimal } from '../fixed-number.js';
import { formatDurationSeconds, hasValidTimeLimit } from '../services/race-presentation.js';

// Datos compartidos por Resultados y Orden de Salida, incluidos sus refrescos.
// Sin DOM: el build escribe el mismo HTML que el navegador (decimales con
// tablas fijas, js/fixed-number.js; hora de salida en la zona del proceso).
export function stageMetricsHtml(day, { hideNeutralStart = false, timeZoneLabel = null } = {}) {
  const en = getLang() === 'en';
  const lang = en ? 'en' : 'es';
  // Mismo formato que el resto de la web: decimales del idioma y desnivel
  // positivo redondeado a la decena, con millares también con cuatro cifras.
  const gain = day.elevationProfile?.elevationGain;
  const start = rdLocation(day, 'startLocation');
  const finish = rdLocation(day, 'finishLocation');
  const sameStartFinish = !finish || finish === start;
  const route = start && sameStartFinish
    ? [[en ? 'Start and finish' : 'Salida y llegada', start]]
    : [start ? [en ? 'Start' : 'Salida', start] : null, finish ? [en ? 'Finish' : 'Llegada', finish] : null];
  const neutralTime = day.neutralStartTimeUtc && !hideNeutralStart ? timeWithDay(formatTimeUser(day.neutralStartTimeUtc, day.dateKey)) : null;
  const neutralStart = neutralTime && timeZoneLabel ? `${neutralTime} ${timeZoneLabel}` : neutralTime;
  const metrics = [
    ...route,
    day.distanceKm ? [en ? 'Distance' : 'Distancia', `${fixedDecimal(day.distanceKm, { lang })} km`] : null,
    gain != null ? [en ? 'Elevation gain' : 'Desnivel', `+${fixedDecimal(Math.round(gain / 10) * 10, { lang, useGrouping: 'always' })} m`] : null,
    neutralStart ? [en ? 'Neutral start' : 'Salida neutralizada', neutralStart, day.neutralStartTimeUtc] : null,
    Number(day.averageSpeedKmh) > 0 ? [en ? 'Average speed' : 'Velocidad media', `${fixedDecimal(day.averageSpeedKmh, { lang, maximumFractionDigits: 2 })} km/h`] : null,
    hasValidTimeLimit(day) ? [en ? 'Time limit' : 'Fuera de control', formatDurationSeconds(day.timeLimitSeconds)] : null,
  ].filter(Boolean);
  return metrics.map(([label, value, datetime]) => `<div><dt>${label}</dt><dd>${datetime ? `<time datetime="${esc(datetime)}">${esc(value)}</time>` : esc(value)}</dd></div>`).join('');
}

/** Título del panel que reúne perfil y datos en la columna lateral. */
export function stageContextTitle() {
  return getLang() === 'en' ? 'Profile and data' : 'Perfil y datos';
}

/**
 * Columna lateral: perfil (`profileId`) y datos de la jornada. Con perfil, los
 * dos van en una sola tarjeta, como «Perfil y datos» en las apps (el panel lo
 * titula stageContextTitle(); «Datos de la jornada» queda para lectores). `profile`
 * (stageProfileHtml()) escribe el panel del perfil con el gráfico vacío, que
 * mountStageProfile dibuja después; sin él, el contenedor queda vacío.
 * `videosHtml` (stageVideosContextHtml()) va tras los datos. Con
 * `metrics: false`, la lista de datos queda vacía para rellenarla aparte
 * (resultados: depende de la zona del visitante).
 */
export function stageContextHtml(day, profileId, { profile = undefined, metrics = true, videosHtml = '', ...options } = {}) {
  const host = profile === undefined ? `<div id="${esc(profileId)}"></div>`
    : profile ? `<div id="${esc(profileId)}" class="${esc(profile.className)}">${profile.html}</div>`
    : `<div id="${esc(profileId)}" hidden></div>`;
  const heading = getLang() === 'en' ? 'Stage data' : 'Datos de la jornada';
  const data = `<section class="res-stage-data"><h2${profile ? ' class="sr-only"' : ''}>${heading}</h2><dl>${metrics ? stageMetricsHtml(day, options) : ''}</dl></section>`;
  const body = profile ? `<div class="res-context-card">${host}${data}</div>` : `${host}${data}`;
  return `<aside class="res-context">${body}${videosHtml}</aside>`;
}

import { esc } from '../shared/html.js';
import { formatTimeUser, routeBlockDayHtml, startFinishLabels } from '../shared/times.js';
import { t } from '../i18n.js';

// Tarjeta «Horario» de la jornada, del perfil y del mapa: salida neutralizada
// y llegada prevista con su rótulo (css/app.css, `.jornada-section--schedule`).
// Sin DOM: el build escribe el mismo HTML que el navegador. Las horas llevan su
// instante en <time datetime> (buscadores y asistentes); el texto, en la zona
// del visitante, o en la de `timeZoneLabel` escrita junto a cada una.
// Una jornada cancelada no lleva horario. Sin horas, `emptyNote` decide si la
// tarjeta sale con el aviso «Sin horarios» (jornada) o no sale (perfil, mapa).
const ARROW_SVG = `<svg class="route-arrow" viewBox="0 0 14 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><line x1="7" y1="0" x2="7" y2="17" stroke-width="1.5" stroke-linecap="round"/><polyline points="3,13 7,19 11,13" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;

export function stageScheduleHtml(rd, race, { timeZoneLabel = null, emptyNote = false } = {}) {
  if (rd.isCancelledDay) return '';
  const zoned = text => timeZoneLabel ? `${text} ${timeZoneLabel}` : text;
  const timeTag = (iso, text) => iso ? `<time datetime="${esc(iso)}">${zoned(text)}</time>` : zoned(text);
  const startTU  = formatTimeUser(rd.neutralStartTimeUtc, rd.dateKey);
  const finishTU = formatTimeUser(rd.estimatedFinishTimeUtc, rd.dateKey);
  const start  = startTU?.display  ?? null;
  const finish = finishTU?.display ?? null;
  if (!start && !finish && !emptyNote) return '';
  // Hora en otra fecha que la jornada: el día, debajo de la hora.
  const startDay  = routeBlockDayHtml(startTU);
  const finishDay = routeBlockDayHtml(finishTU);
  const tzDiffers = !!(startTU?.tooltip || finishTU?.tooltip);
  const { startLabel, finishLabel } = startFinishLabels(rd, race);
  // Si el visitante está en otra zona que Madrid, la sugerencia da la hora de Madrid.
  const startTipText  = tzDiffers ? `${startLabel}, Madrid: ${startTU?.tooltip ?? start}`  : startLabel;
  const finishTipText = tzDiffers ? `${finishLabel}, Madrid: ${finishTU?.tooltip ?? finish}` : finishLabel;
  // Con las dos horas, el rótulo va bajo cada una (css/app.css) y, como texto
  // con `sr-only`, para lectores de pantalla y para quien lea sin CSS.
  const rotulo = texto => `<span class="route-block__label">${texto}<span class="sr-only">: </span></span>`;
  let body;
  if (start && finish) {
    body = `<div class="route-block__place" data-tooltip="${startTipText}">${rotulo(startLabel)}${timeTag(rd.neutralStartTimeUtc, start)}${startDay}</div>
        ${ARROW_SVG}
        <div class="route-block__place" data-tooltip="${finishTipText}">${rotulo(finishLabel)}${timeTag(rd.estimatedFinishTimeUtc, finish)}${finishDay}</div>`;
  } else if (start) {
    body = `<div class="route-block__place" data-tooltip="${startTipText}">${timeTag(rd.neutralStartTimeUtc, start)}${startDay}</div>
        <div class="route-block__note">${startLabel}</div>`;
  } else if (finish) {
    body = `<div class="route-block__place" data-tooltip="${finishTipText}">${timeTag(rd.estimatedFinishTimeUtc, finish)}${finishDay}</div>
        <div class="route-block__note">${finishLabel}</div>`;
  } else {
    body = `<div class="route-block__note route-block__note--empty">${t('stage.noSchedule')}</div>`;
  }
  // La zona: escrita junto a cada hora con `timeZoneLabel`; si no, en la
  // sugerencia del título y, como texto, en un `sr-only`.
  const zonaTexto = tzDiffers ? t('stage.yourTimezone') : t('stage.madridTimezone');
  const zonaSr = !timeZoneLabel && (start || finish) ? `<span class="sr-only"> (${zonaTexto})</span>` : '';
  return `<div class="jornada-section jornada-section--route-grid jornada-section--schedule">
      <div class="route-grid">
        <div class="route-grid__block">
          <div class="route-grid__title" data-tooltip="${timeZoneLabel || zonaTexto}">${t('stage.schedule')}${zonaSr}</div>
          <div class="route-grid__body route-grid__body--route">
            ${body}
          </div>
        </div>
      </div>
    </div>`;
}

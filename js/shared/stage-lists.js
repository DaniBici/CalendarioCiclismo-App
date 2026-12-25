// @ts-check
import { t } from '../i18n.js';
import { stageSiblings } from '../services/races.js';
import { esc } from './html.js';
import { stageLabel, rdLocation } from './stage-labels.js';
import { inhouseResultsUrl, jornadaUrl, raceUrl } from './urls.js';

// ── Lista de etapas de la columna lateral (escritorio) ───────────
// El CSS la oculta por debajo de 1360px; la lista de etapas queda a un toque:
// «Ficha de la carrera» en la tira de la tarjeta y, en móvil, el botón de
// competición de la barra superior.

/**
 * Pestaña «Clasificaciones» de las páginas de una jornada (jornada, perfil, mapa
 * y orden de salida): `resultsUrl` y `resultsHighlighted` de buildActionButtons().
 * La jornada con clasificaciones propias, o cancelada, enlaza a las suyas; en su
 * defecto, a la general de la etapa anterior, sin destacar. `inhouseStages`:
 * buildInhouseResultsMatcher(). `siblings`: etapas de la carrera, que no se
 * modifican; los dobles sectores se marcan en una copia.
 *
 * @param {Race|null|undefined} race
 * @param {RaceDay} rd
 * @param {RaceDay[]|null|undefined} siblings
 * @param {{ has(day: RaceDay): boolean }} inhouseStages
 */
export function stageResultsLink(race, rd, siblings, inhouseStages) {
  if (!race) return { resultsUrl: null, resultsHighlighted: false };
  const all = stageSiblings((siblings || []).map(s => ({ ...s })));
  const suffix = rd._stageSuffix || all.find(s => s.id === rd.id)?._stageSuffix;
  const hasOwn = inhouseStages.has(rd);
  if (hasOwn || rd.isCancelledDay) return { resultsUrl: inhouseResultsUrl(race, rd.stageNumber, suffix), resultsHighlighted: true };
  const stages = all.filter(s => !s.isRestDay && !s.isCancelledDay);
  const prev = stages[stages.findIndex(s => s.id === rd.id) - 1];
  const prevUrl = prev && inhouseStages.has(prev) ? inhouseResultsUrl(race, prev.stageNumber, prev._stageSuffix) : null;
  return { resultsUrl: prevUrl && `${prevUrl}#gc`, resultsHighlighted: false };
}

/**
 * Lista lateral de etapas, la misma en todas las páginas de una vuelta por
 * etapas salvo inscritos (jornada, resultados, perfil, mapa, orden de salida
 * y competición): las etapas (sin descansos), «Clasificación general» y «Ver
 * todas las etapas». Cada etapa enlaza dentro de la sección en curso
 * (`href(day)`, por defecto su jornada); la general, a la pestaña General de
 * /resultados/<carrera>/ (la última publicada; la final al acabar). Solo
 * depende de las jornadas: el build y el navegador pintan lo mismo.
 *   currentId  la etapa de la página (aria-current)
 *   gcCurrent  la página es la clasificación final
 *   allCurrent la página es la de la carrera (Competición)
 *   gcFinal    ¿existe ya la clasificación general final? true: enlace; false:
 *              fila desactivada; null (desconocido): desactivada y marcada con
 *              data-gc-final-check para que race-gc-final.js la active en el
 *              navegador si existe (mismo marcado en build y navegador).
 * Una jornada con `_disabled` (aún sin resultados) se pinta sin enlace.
 *
 * @param {Race|null|undefined} race
 * @param {RaceDay[]|null|undefined} days
 * @param {{ currentId?: string|null, href?: (day: RaceDay) => string, gcCurrent?: boolean,
 *           allCurrent?: boolean, gcFinal?: boolean|null }} [opciones]
 */
export function raceSideStageList(race, days, { currentId = null, href = jornadaUrl, gcCurrent = false, allCurrent = false, gcFinal = null } = {}) {
  if (!race || race.raceFormat === 'one_day') return '';
  // Por número de etapa y, sin él, por fecha; orden estable (el de llegada en
  // el empate, que es el mismo en el build y en el navegador).
  const stages = (days || []).filter(d => !d.isRestDay).sort((a, b) =>
    (a.stageNumber != null && b.stageNumber != null && a.stageNumber !== b.stageNumber)
      ? a.stageNumber - b.stageNumber
      : (a.dateKey || '').localeCompare(b.dateKey || ''));
  const gcUrl = inhouseResultsUrl(race, null);
  // La general final solo existe al acabar la carrera: antes, la fila va
  // desactivada (la página de la carrera abre en la última etapa disputada).
  const gc = gcUrl ? { href: gcUrl, label: t('stage.gcRow'), note: '', current: gcCurrent && gcFinal === true,
    disabled: gcFinal !== true, check: gcFinal == null ? String(race.id ?? '') : null } : null;
  return buildStageList(stages, currentId, href, raceUrl(race), gc, { allCurrent });
}

// Fila «Clasificación general final»: enlace, o span desactivado. Con `check`
// (id de carrera) queda a la espera de race-gc-final.js, que la activa.
/** @typedef {{ href: string, label: string, note: string, current: boolean, disabled: boolean, check: string|null }} GcRow */

/** @param {GcRow} gc */
function buildGcRow(gc) {
  const inner = `<span class="stage-list__n">${esc(gc.label)}</span>${gc.note ? `<span class="stage-list__route">${esc(gc.note)}</span>` : ''}`;
  if (gc.disabled) {
    const chk = gc.check ? ` data-gc-final-check data-race-id="${esc(gc.check)}" data-gc-href="${esc(gc.href)}"` : '';
    return `<span class="stage-list__item stage-list__gc stage-list__item--disabled" aria-disabled="true"${chk}>${inner}</span>`;
  }
  return `<a class="stage-list__item stage-list__gc" href="${esc(gc.href)}"${gc.current ? ' aria-current="page"' : ''}>${inner}</a>`;
}

/**
 * @param {RaceDay[]} navSiblings
 * @param {string|null} currentRdId
 * @param {(day: RaceDay) => string} urlBuilder
 * @param {string} raceHref
 * @param {GcRow|null} [gc]
 */
export function buildStageList(navSiblings, currentRdId, urlBuilder, raceHref, gc = null, { allCurrent = false } = {}) {
  if (navSiblings.length <= 1) return '';
  const items = navSiblings.map(s => {
    const label = (s.stageNumber != null) ? stageLabel(s.stageNumber, s._stageSuffix) : (s.dateKey || s.id);
    const route = s.startLocation
      ? (!s.finishLocation || s.startLocation === s.finishLocation
          ? rdLocation(s, 'startLocation')
          : `${rdLocation(s, 'startLocation')} › ${rdLocation(s, 'finishLocation')}`)
      : '';
    const current = s.id === currentRdId;
    const inner = `<span class="stage-list__n">${esc(label)}</span>${route ? `<span class="stage-list__route">${esc(route)}</span>` : ''}`;
    // Evento que aún no ha ocurrido: fila sin enlace (mismo alto que las demás).
    if (s._disabled && !current) return `<li><span class="stage-list__item stage-list__item--disabled" aria-disabled="true">${inner}</span></li>`;
    return `<li><a class="stage-list__item" href="${esc(urlBuilder(s))}"${current ? ' aria-current="page"' : ''}>${inner}</a></li>`;
  }).join('');
  // Solo en escritorio (CSS): en móvil la navegación es el selector de etapas.
  return `<nav class="stage-list" aria-label="${esc(t('stage.pickStage'))}">
    <ol>${items}</ol>
    ${gc ? buildGcRow(gc) : ''}
    <a class="stage-list__all" href="${esc(raceHref)}"${allCurrent ? ' aria-current="page"' : ''}>${t('stage.viewAll')}</a>
  </nav>`;
}

// ── Lista de rondas de un torneo de ciclocross (columna lateral) ──
// Mismo marcado y clases que buildStageList, para heredar su CSS: «3/4» y el
// nombre de la ronda. items = [{ id, n, total, name, href }]; sin href (ronda
// oculta en este idioma) la fila es texto. La ronda actual lleva aria-current.
export function buildCxRoundList(items, currentId, label) {
  if (!items || items.length <= 1) return '';
  const rows = items.map(item => {
    const inner = `<span class="stage-list__n">${esc(`${item.n}/${item.total}`)}</span><span class="stage-list__route">${esc(item.name)}</span>`;
    const current = item.id === currentId;
    return `<li>${item.href
      ? `<a class="stage-list__item" href="${esc(item.href)}"${current ? ' aria-current="page"' : ''}>${inner}</a>`
      : `<span class="stage-list__item"${current ? ' aria-current="page"' : ''}>${inner}</span>`}</li>`;
  }).join('');
  return `<nav class="stage-list" aria-label="${esc(label)}"><ol>${rows}</ol></nav>`;
}

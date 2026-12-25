// Nota de la lista de salida (docs/plans/nivel-listas-ranking-uci.md): nivel
// S–F y puntuación con el ránking UCI individual, calculados por la base
// (races.startlistGrade y races.startlistScore). Va a la derecha de la cabecera
// de la carrera en la página de inscritos; la ayuda sale con data-ph-tooltip
// (js/ph-tooltip.js): al pasar el ratón en escritorio y, con data-ph-anchor,
// junto a la nota al tocar en móvil.
import { esc } from '../shared/html.js';
import { t, getLang } from '../i18n.js';
import { fixedDecimal } from '../fixed-number.js';

const GRADES = ['S', 'A', 'B', 'C', 'D', 'E', 'F'];

export function startlistLevelHtml(race) {
  const grade = race?.startlistGrade;
  const score = Number(race?.startlistScore);
  if (!GRADES.includes(grade) || !Number.isFinite(score)) return '';
  const points = fixedDecimal(score, { lang: getLang(), maximumFractionDigits: 0, useGrouping: 'always' });
  const tooltip = t(race.gender === 'female' ? 'startlist.levelTooltipFemale' : 'startlist.levelTooltip');
  const label = t('startlist.levelAria', { grade, score: points });
  return `<div class="sl-level" role="img" tabindex="0" aria-label="${esc(label)}" data-ph-tooltip="${esc(tooltip)}" data-ph-anchor>`
    + `<span class="sl-level__grade sl-level__grade--${grade}" aria-hidden="true">${grade}</span>`
    + `<span class="sl-level__score" aria-hidden="true">${points}</span></div>`;
}

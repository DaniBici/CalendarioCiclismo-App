// Relegaciones de los comisarios (race_result_relegations): el corredor cruzó la meta en
// `fromRank` y la clasificación oficial lo sitúa más atrás. Se pintan solo si la fila del
// corredor ya está por detrás de `fromRank`: una anotación anterior a la clasificación
// corregida, o una relegación revocada, no muestra nada.
import { isAbandonIrm } from './uci-irm.js';

const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>';

const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Ordinal del puesto: «144.º» en castellano, «144th» en inglés. */
function rankOrdinal(rank, isEn) {
  if (!isEn) return `${rank}.º`;
  const mod100 = rank % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[rank % 10] || 'th');
  return `${rank}${suffix}`;
}

/**
 * Relegaciones de la clasificación `stageRow` que ya reflejan sus filas: { index → relegación }
 * con el índice de la fila del corredor y `before`, el índice de la fila ante la que va el aviso.
 */
export function relegationsFor(rows, stageRow, relegations) {
  const found = new Map();
  if (!relegations?.length || !rows?.length) return found;
  const stageNumber = stageRow.stageNumber ?? null;
  const own = relegations
    .filter(g => g.classKind === stageRow.classKind && (g.stageNumber ?? null) === stageNumber && g.fromRank != null)
    .sort((a, b) => a.fromRank - b.fromRank);
  for (const g of own) {
    let index = g.globalRiderId ? rows.findIndex(r => r.globalRiderId === g.globalRiderId) : -1;
    if (index < 0 && g.bib != null) index = rows.findIndex(r => r.bib != null && String(r.bib) === String(g.bib));
    if (index < 0 || found.has(index)) continue;
    const row = rows[index];
    if (row.rank == null || isAbandonIrm(row.irm) || row.rank <= g.fromRank) continue;
    const before = rows.findIndex((r, at) => at !== index && r.rank != null && r.rank >= g.fromRank);
    if (before < 0) continue;
    found.set(index, { ...g, rank: row.rank, before, n: found.size + 1 });
  }
  return found;
}

/**
 * Fila de aviso, en dos variantes: con la columna Equipo a la vista y sin ella (móvil y
 * vista con columna lateral), porque un colspan que cruza una columna oculta la vuelve a
 * abrir. El CSS muestra la que corresponde.
 */
export function relegationMarkHtml(g, { riderName, teamName, showUciPoints, isEn, female }) {
  const ordinal = rankOrdinal(g.rank, isEn);
  const verb = isEn ? 'relegated to' : (female ? 'relegada al' : 'relegado al');
  const label = isEn
    ? `${riderName}, relegated to ${ordinal}. Go to their row`
    : `${riderName}, ${female ? 'relegada' : 'relegado'} al puesto ${g.rank}. Ir a su fila`;
  const text = `<a class="res-rel-mark__link" href="#res-rel-${g.n}" data-rel-go="${g.n}" aria-label="${esc(label)}"><b translate="no">${esc(riderName)}</b> ${verb} ${ordinal}</a>`;
  const tr = (variant, span) => `<tr class="res-rel-mark res-rel-mark--${variant}" data-rel="${g.n}" data-team="${esc(teamName)}">`
    + `<td class="res-rel-mark__icon">${ARROW}</td><td class="res-rel-mark__text" colspan="${span}">${text}</td></tr>`;
  const rest = (showUciPoints ? 1 : 0) + 1;
  return tr('wide', 2 + rest) + tr('narrow', 1 + rest);
}

/** Celda de valor de la fila relegada: la flecha y el puesto en meta junto al valor. */
export function relegationValueHtml(g, valueHtml, isEn) {
  const title = isEn ? `Crossed the line in ${rankOrdinal(g.fromRank, true)}` : `Cruzó la meta en el puesto ${g.fromRank}`;
  return `<span class="res-rel-value"><a class="res-rel-from" href="#res-rel-${g.n}-mark" data-rel-back="${g.n}" title="${esc(title)}" aria-label="${esc(title)}">${ARROW}${rankOrdinal(g.fromRank, isEn)}</a>${valueHtml}</span>`;
}

/** Con el filtro de equipos, el aviso solo se ve si el relegado pasa el filtro. */
export function applyRelegationFilter(tableWrap, teamFilter) {
  tableWrap.querySelectorAll('tr.res-rel-mark').forEach(tr => {
    const display = !teamFilter || tr.dataset.team === teamFilter ? '' : 'none';
    if (tr.style.display !== display) tr.style.display = display;
  });
}

const HIT_MS = 1500;
function flash(row) {
  row.classList.remove('res-rel-hit', 'res-rel-hit--out');
  void row.offsetWidth;
  row.classList.add('res-rel-hit');
  clearTimeout(row._relTimer);
  row._relTimer = setTimeout(() => {
    row.classList.add('res-rel-hit--out');
    row._relTimer = setTimeout(() => row.classList.remove('res-rel-hit', 'res-rel-hit--out'), 400);
  }, HIT_MS);
}
const visible = el => !!el && el.getClientRects().length > 0;

/** Pulsar el aviso lleva a la fila del relegado; pulsar «↓ 17.º», de vuelta al aviso. */
export function bindRelegations(tableWrap) {
  tableWrap?.addEventListener('click', event => {
    const back = event.target.closest('[data-rel-back]');
    const mark = back ? null : event.target.closest('tr.res-rel-mark');
    const target = back
      ? [...tableWrap.querySelectorAll(`tr.res-rel-mark[data-rel="${back.dataset.relBack}"]`)].find(visible)
      : mark && tableWrap.querySelector(`#res-rel-${mark.dataset.rel}`);
    if (!target) return;
    event.preventDefault();
    // El resaltado empieza al llegar: un desplazamiento largo tarda más de un segundo.
    let done = false;
    const arrive = () => { if (done) return; done = true; window.removeEventListener('scrollend', arrive); flash(target); };
    const rect = target.getBoundingClientRect();
    if (Math.abs(rect.top + rect.height / 2 - innerHeight / 2) < 8) { arrive(); return; }
    window.addEventListener('scrollend', arrive);
    setTimeout(arrive, 1600);
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}

// Puestos iguales en una clasificación: ex aequo («=» delante del número) o
// foto-finish (el puesto se tapa con FF, PF en inglés). La BD guarda el mismo
// rank en las dos filas y `rankTie` decide la lectura; sin marca, dos filas con
// el mismo puesto se leen como ex aequo (fetchers y fuentes automáticas).
// Plan: docs/plans/ex-aequo-photo-finish.md.
export const TIE_EX_AEQUO = 'ex_aequo';
export const TIE_PHOTO_FINISH = 'photo_finish';

const LABELS = {
  [TIE_EX_AEQUO]: { es: 'Ex aequo', en: 'Tie' },
  [TIE_PHOTO_FINISH]: { es: 'Foto-finish', en: 'Photo finish' },
};
const SHORT = { es: 'FF', en: 'PF' };
// Rótulo del empate de la primera plaza en Últimos resultados.
const FEED_LABELS = {
  [TIE_EX_AEQUO]: { es: 'ex aequo', en: 'tie' },
  [TIE_PHOTO_FINISH]: { es: 'foto-finish', en: 'photo finish' },
};

export const tieLabel = (kind, lang) => (LABELS[kind] || LABELS[TIE_EX_AEQUO])[lang === 'en' ? 'en' : 'es'];
export const tieFeedLabel = (kind, lang) => (FEED_LABELS[kind] || FEED_LABELS[TIE_EX_AEQUO])[lang === 'en' ? 'en' : 'es'];

const validKind = kind => (kind === TIE_EX_AEQUO || kind === TIE_PHOTO_FINISH ? kind : null);

// Lectura del empate de cada fila: Map fila → 'ex_aequo' | 'photo_finish'. Una
// marca explícita se respeta siempre; sin marca solo cuentan las parejas (dos
// filas con el mismo puesto y sin IRM), porque más filas con el mismo puesto
// son una contrarreloj por equipos.
export function rankTies(rows) {
  const out = new Map();
  const count = new Map();
  for (const r of rows) if (r.rank != null && !r.irm) count.set(r.rank, (count.get(r.rank) || 0) + 1);
  for (const r of rows) {
    if (r.rank == null || r.irm) continue;
    const marked = validKind(r.rankTie);
    if (marked && count.get(r.rank) > 1) out.set(r, marked);
    else if (!marked && count.get(r.rank) === 2) out.set(r, TIE_EX_AEQUO);
  }
  return out;
}

// Celda de la columna #. `escape` es el escapador del llamador.
export function rankTieCellHtml(rank, kind, lang, escape) {
  const title = escape(tieLabel(kind, lang));
  if (kind === TIE_PHOTO_FINISH) return `<span class="res-rank-dnf res-rank-tie" title="${title}">${SHORT[lang === 'en' ? 'en' : 'es']}</span>`;
  return `<span class="res-rank-eq" title="${title}"><i aria-hidden="true">=</i>${escape(String(rank))}</span>`;
}

// Lectura del empate de la primera plaza a partir de las filas rank = 1 (ya
// sin IRM de abandono): null si no hay empate.
export function winnerTie(rank1Rows) {
  if (!rank1Rows || rank1Rows.length < 2) return null;
  return rank1Rows.every(r => r.rankTie === TIE_PHOTO_FINISH) ? TIE_PHOTO_FINISH : TIE_EX_AEQUO;
}

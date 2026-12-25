// @ts-check
// ── Resolución de identificadores ────────────────────────────────
// Filtro `.or()` de PostgREST que busca un mismo valor en varias columnas.
// El valor va entre comillas dobles para que comas, puntos o paréntesis no
// alteren la sintaxis del filtro.
/** @param {string[]} columns */
export function orEqFilter(columns, value) {
  const quoted = `"${String(value).replace(/["\\]/g, '\\$&')}"`;
  return columns.map(column => `${column}.eq.${quoted}`).join(',');
}

// Primera fila que coincide con `value`, por orden de preferencia de columnas.
/**
 * @template {object} T
 * @param {T[]|null|undefined} rows
 * @param {string[]} columns
 * @returns {T|null}
 */
export function pickByPreference(rows, columns, value) {
  for (const column of columns) {
    const row = (rows || []).find(candidate => candidate?.[column] === value);
    if (row) return row;
  }
  return null;
}

// Identificador incrustado por el build en las páginas pre-renderizadas
// (`<meta name="cc:race-day-id">`, `cc:race-id`, `cc:cx-race-id`).
/** @param {string} name */
export function embeddedId(name) {
  if (typeof document === 'undefined') return null;
  /** @type {HTMLMetaElement|null} */
  const meta = document.querySelector(`meta[name="cc:${name}"]`);
  return meta?.content || null;
}

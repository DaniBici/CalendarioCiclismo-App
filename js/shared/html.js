// @ts-check
// ── Escape HTML ──────────────────────────────────────────────────
/**
 * Separador de datos de las líneas secundarias: un filete vertical (`.sep` en
 * `css/app.css`). El «·» se queda en el texto para copiar y leer sin estilos.
 */
export const SEP = ' <span class="sep" aria-hidden="true">·</span> ';

/**
 * Escapa un texto y dibuja sus « · » como filetes (`SEP`).
 * @param {string|null|undefined} text
 */
export function sepHtml(text) {
  return esc(text).split(' · ').join(SEP);
}

/** @param {string|null|undefined} str */
export function esc(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
            .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

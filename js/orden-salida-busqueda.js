// ─────────────────────────────────────────────────────────────────
//  BÚSQUEDA DEL ORDEN DE SALIDA — filtra las filas ya pintadas
//  El botón #btnBuscarOrden abre el campo en la banda fija de filtros
//  (#soFilters, js/orden-salida-html.js). Con letras busca en el corredor y
//  el equipo, sin acentos ni mayúsculas (cada palabra tecleada empieza una
//  palabra del nombre: «pog», «tadej pog»); con cifras, dorsales que empiezan
//  por ellas. Mientras está abierta sustituye a los filtros Contrarrelojistas
//  y General, que vuelven al cerrarla. Trabaja sobre el DOM: la usan la página
//  del navegador (js/orden-salida.js) y la isla publicada
//  (tools/publicacion/cliente/isla-etapa.js).
// ─────────────────────────────────────────────────────────────────
import { foldName } from './name-fold.js';

const rowTexts = new WeakMap();
const FILTER_CLASSES = ['so-filter--tt', 'so-filter--gc'];

function rowText(row) {
  if (!rowTexts.has(row)) {
    const cells = row.querySelectorAll('.so-td--rider, .so-td--team');
    rowTexts.set(row, ` ${foldName([...cells].map(cell => cell.textContent).join(' '))}`);
  }
  return rowTexts.get(row);
}

/** Predicado de fila para la consulta; null si está vacía. */
function matcher(query) {
  const raw = query.trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    const bib = raw.replace(/^0+(?=\d)/, '');
    return row => (row.querySelector('.so-td--dorsal')?.textContent.trim() || '').startsWith(bib);
  }
  const words = foldName(raw).split(' ').filter(Boolean);
  if (!words.length) return null;
  // Cada palabra de la consulta empieza una palabra del corredor o del equipo.
  return row => {
    const text = rowText(row);
    return words.every(word => text.includes(` ${word}`));
  };
}

const parts = root => ({
  band: root.querySelector('#soFilters'),
  box: root.querySelector('#soSearch'),
  input: root.querySelector('#soSearchInput'),
  button: root.querySelector('#btnBuscarOrden'),
  wrap: root.querySelector('.so-table-wrap'),
  empty: root.querySelector('.so-search-empty'),
});

function syncBandHeight(band) {
  const height = band && !band.hidden ? Math.ceil(band.getBoundingClientRect().height) : 0;
  document.documentElement.style.setProperty('--res-tabs-h', `${height}px`);
}

function apply(root) {
  const { input, wrap, empty, band } = parts(root);
  if (!input || !wrap) return;
  const test = matcher(input.value);
  let shown = 0;
  for (const row of wrap.querySelectorAll('.so-row')) {
    const hit = !test || test(row);
    row.hidden = !hit;
    if (hit) shown += 1;
  }
  if (empty) empty.hidden = !test || shown > 0;
  // Con la banda fija y la tabla ya pasada, la tabla vuelve a empezar bajo ella.
  if (test && band) {
    const bandBottom = band.getBoundingClientRect().bottom;
    const tableTop = wrap.getBoundingClientRect().top;
    if (tableTop < bandBottom) window.scrollBy({ top: tableTop - bandBottom });
  }
}

function open(root) {
  const { band, box, input, button, wrap } = parts(root);
  if (!band || !box || !input) return;
  band.dataset.searchWasHidden = band.hidden ? '1' : '';
  band.hidden = false;
  band.classList.add('so-filters--search');
  box.hidden = false;
  if (wrap) {
    wrap.dataset.searchFilter = FILTER_CLASSES.find(name => wrap.classList.contains(name)) || '';
    wrap.classList.remove(...FILTER_CLASSES);
  }
  button?.setAttribute('aria-expanded', 'true');
  syncBandHeight(band);
  input.focus({ preventScroll: true });
}

function close(root) {
  const { band, box, input, button, wrap } = parts(root);
  if (!band || !box || box.hidden) return;
  if (input) input.value = '';
  apply(root);
  box.hidden = true;
  band.classList.remove('so-filters--search');
  band.hidden = band.dataset.searchWasHidden === '1';
  if (wrap?.dataset.searchFilter) wrap.classList.add(wrap.dataset.searchFilter);
  button?.setAttribute('aria-expanded', 'false');
  syncBandHeight(band);
}

/** Cablea la búsqueda por delegación en `root` (sobrevive a repintados del contenido). */
export function wireStartOrderSearch(root) {
  if (!root) return;
  root.addEventListener('click', event => {
    if (event.target.closest('#btnBuscarOrden')) {
      const { box } = parts(root);
      if (box?.hidden) open(root); else close(root);
    } else if (event.target.closest('.so-search__close')) {
      close(root);
      parts(root).button?.focus();
    }
  });
  root.addEventListener('input', event => {
    if (event.target.id === 'soSearchInput') apply(root);
  });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.target.id !== 'soSearchInput') return;
    event.preventDefault();
    close(root);
    parts(root).button?.focus();
  });
}

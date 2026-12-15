// ─────────────────────────────────────────────────────────────────
//  Buscador de la cabecera: lupa y atajos. Lo cablean js/header.js (páginas del
//  sitio) y tools/publicacion/cliente/comun.js (páginas publicadas).
//  El popup (js/buscador.js) es un <dialog> sobre la página en curso. Se
//  descarga la primera vez que se abre o cuando el cursor o el foco llegan a la
//  lupa, para que las páginas no lo paguen si no se usa. Atajos: «/» y
//  Cmd/Ctrl+K, salvo escribiendo en un campo o con otro diálogo abierto.
// ─────────────────────────────────────────────────────────────────
let searchModule;
const loadSearch = () => (searchModule ||= import('./buscador.js'));
const openSearch = () => loadSearch().then(module => module.openSearch());

function typingTarget(target) {
  return !!target?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}

/** Enlaza la lupa de `header` (si existe) y los atajos de teclado del documento. */
export function bindSearch(header) {
  const button = header.querySelector('#navSearchBtn');
  if (button) {
    button.addEventListener('click', openSearch);
    ['pointerenter', 'focus'].forEach(type => button.addEventListener(type, loadSearch, { once: true }));
  }
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey) return;
    const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    const chord = (event.key === 'k' || event.key === 'K') && (event.ctrlKey || event.metaKey) && !event.shiftKey;
    if (!slash && !chord) return;
    if (slash && typingTarget(event.target)) return;
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    openSearch();
  });
}

// @ts-check
import { getLang } from '../i18n.js';
import { esc } from './html.js';

// ── Visor de documentos (escritorio) ─────────────────────────────
// <dialog> único para rutómetros, perfiles y PDF; race-assets.js lo reutiliza
// para el perfil dinámico. Con showModal() el navegador lleva el foco dentro,
// deja inerte el resto de la página, lo cierra con Escape y devuelve el foco.
export function assetModal() {
  const existing = /** @type {HTMLDialogElement|null} */ (document.getElementById('assetModalOverlay'));
  if (existing) return existing;
  const overlay = document.createElement('dialog');
  overlay.id = 'assetModalOverlay';
  overlay.setAttribute('aria-labelledby', 'assetModalTitle');
  overlay.innerHTML = `
      <div class="asset-modal" id="assetModal">
        <div class="asset-modal__bar">
          <span class="asset-modal__title" id="assetModalTitle"></span>
          <div style="display:flex;align-items:center;gap:0.5rem">
            <a class="asset-modal__external" id="assetModalExternal" target="_blank" rel="noopener">↗ ${getLang() === 'en' ? 'New tab' : 'Nueva pestaña'}</a>
            <button class="asset-modal__close" onclick="closeAssetModal()" aria-label="${getLang() === 'en' ? 'Close' : 'Cerrar'}"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="14px" height="14px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-0.15em"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </div>
        </div>
        <div class="asset-modal__body" id="assetModalBody"></div>
      </div>
    `;
  overlay.addEventListener('click', e => { if (e.target === overlay) closeAssetModal(); });
  // Vacía el visor al cerrar (detiene PDF e iframes), salvo si se ha vuelto
  // a abrir entretanto.
  overlay.addEventListener('close', () => {
    setTimeout(() => {
      const body = document.getElementById('assetModalBody');
      if (body && !overlay.open) body.innerHTML = '';
    }, 250);
  });
  document.body.appendChild(overlay);
  return overlay;
}

/**
 * @param {string} url
 * @param {string} label
 */
function openAssetModal(url, label) {
  const overlay = assetModal();
  const isImage = /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(url);
  const isPdf   = /\.pdf(\?|$)/i.test(url);

  const cleanLabel = label.replace(/^\p{Emoji}\s*/u, '');
  const title = /** @type {HTMLElement} */ (document.getElementById('assetModalTitle'));
  const external = /** @type {HTMLAnchorElement} */ (document.getElementById('assetModalExternal'));
  const body = /** @type {HTMLElement} */ (document.getElementById('assetModalBody'));
  const modal = /** @type {HTMLElement} */ (document.querySelector('.asset-modal'));
  title.textContent = cleanLabel;
  external.href = url;

  if (isImage) {
    body.innerHTML = `<img src="${url}" alt="${esc(cleanLabel)}" style="width:100%;height:auto;display:block">`;
    modal.classList.add('asset-modal--image');
    modal.classList.remove('asset-modal--document');
  } else if (isPdf) {
    body.innerHTML = `<embed src="${url}" type="application/pdf" style="width:100%;height:100%;border:none">`;
    modal.classList.add('asset-modal--document');
    modal.classList.remove('asset-modal--image');
  } else {
    body.innerHTML = `<iframe src="${url}" style="width:100%;height:100%;border:none" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>`;
    modal.classList.add('asset-modal--document');
    modal.classList.remove('asset-modal--image');
  }

  if (!overlay.open) overlay.showModal();
}
window.openAssetModal = openAssetModal;

// Documentos propios de buildActionButtons (data-asset-viewer): enlace real en
// todos los dispositivos; en escritorio (≥ 768 px) se abren en el visor. Con
// tecla modificadora o botón central se respeta la acción del navegador.
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', e => {
    const target = /** @type {Element} */ (e.target);
    /** @type {HTMLAnchorElement|null|undefined} */
    const link = target.closest?.('a[data-asset-viewer]');
    if (!link || window.innerWidth < 768 || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openAssetModal(link.href, link.textContent.trim());
  });
}

function closeAssetModal() {
  const overlay = /** @type {HTMLDialogElement|null} */ (document.getElementById('assetModalOverlay'));
  if (overlay?.open) overlay.close();
}
window.closeAssetModal = closeAssetModal;

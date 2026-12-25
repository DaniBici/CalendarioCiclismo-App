// @ts-check
// ── Accesibilidad ───────────────────────────────────────────────

// Estado de un botón de filtro. La clase pinta; aria-pressed es lo único
// que un lector de pantalla puede anunciar (WCAG 4.1.2).
/**
 * @param {Element|null|undefined} btn
 * @param {boolean} on
 */
export function setPressed(btn, on) {
  if (!btn) return;
  btn.classList.toggle('tcat-btn--active', on);
  btn.setAttribute('aria-pressed', String(on));
}

// Región activa compartida: un solo nodo por página, creado a demanda.
// Se vacía antes de escribir para que dos mensajes iguales seguidos
// también se anuncien.
/** @param {string} msg */
export function announce(msg) {
  if (!msg) return;
  let el = document.getElementById('ccStatus');
  if (!el) {
    el = document.createElement('p');
    el.id = 'ccStatus';
    el.className = 'sr-only';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

// apps-modal.js es un script clásico (no módulo) y no puede importar: se le
// expone el aviso para lectores de pantalla por window.
if (typeof window !== 'undefined') {
  window.ccAnnounce = (...a) => announce(...a);
}

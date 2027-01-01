// Visor ampliado del retrato de corredor (Equipos y Corredores: Ruta y CX).
// Solo se abre si el retrato real cargó en el botón `.eq-avatar-btn`.

const ICON_CLOSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

let activeModal = null;

function closeActiveModal() {
  if (!activeModal) return;
  const { overlay, onKey, trigger } = activeModal;
  activeModal = null;
  document.removeEventListener('keydown', onKey);
  document.documentElement.classList.remove('eq-jersey-modal-open');
  overlay.remove();
  if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
}

function openRiderPhotoModal(trigger) {
  closeActiveModal();

  const img = trigger.querySelector('img');
  const photoSrc = trigger.dataset.photoSrc || img?.getAttribute('src') || '';
  if (!photoSrc) return;
  const card = trigger.closest('.eq-card');
  const modalTarget = trigger.dataset.modalTarget;
  const modalTemplate = modalTarget ? document.getElementById(modalTarget) : null;
  const sourceRoot = modalTemplate?.content || card;
  if (!sourceRoot) return;

  const isEn = /^\/en(?:\/|$)/.test(location.pathname) || document.documentElement.lang === 'en';
  const riderName = trigger.dataset.photoName || sourceRoot.querySelector('.eq-card__name')?.textContent?.trim() || '';
  const closeLabel = trigger.dataset.closeLabel || (isEn ? 'Close' : 'Cerrar');

  const overlay = document.createElement('div');
  overlay.className = 'eq-rider-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  if (riderName) overlay.setAttribute('aria-label', riderName);

  const dialog = document.createElement('div');
  dialog.className = 'eq-rider-modal__dialog';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'eq-rider-modal__close';
  closeBtn.setAttribute('aria-label', closeLabel);
  closeBtn.innerHTML = ICON_CLOSE;

  const photo = document.createElement('img');
  photo.className = 'eq-rider-modal__photo';
  photo.src = photoSrc;
  photo.alt = riderName;
  photo.decoding = 'async';

  const info = document.createElement('div');
  info.className = 'eq-rider-modal__info';

  const head = document.createElement('div');
  head.className = 'eq-rider-modal__head';
  const title = document.createElement('h2');
  title.className = 'eq-rider-modal__name';
  const sourceName = sourceRoot.querySelector('.eq-card__name');
  if (sourceName) {
    for (const node of sourceName.childNodes) title.append(node.cloneNode(true));
  } else {
    title.setAttribute('translate', 'no');
    title.textContent = riderName;
  }
  head.append(title, closeBtn);
  info.append(head);

  const sourceFacts = sourceRoot.querySelector('.eq-facts');
  if (sourceFacts && sourceFacts.children.length > 0) {
    const facts = document.createElement('dl');
    facts.className = 'eq-rider-modal__facts';
    for (const row of sourceFacts.children) facts.append(row.cloneNode(true));
    info.append(facts);
  }

  dialog.append(photo, info);
  overlay.append(dialog);
  document.body.append(overlay);
  document.documentElement.classList.add('eq-jersey-modal-open');

  const onKey = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeActiveModal();
    }
  };
  document.addEventListener('keydown', onKey);
  closeBtn.addEventListener('click', closeActiveModal);
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeActiveModal();
  });

  activeModal = { overlay, onKey, trigger };
  closeBtn.focus({ preventScroll: true });
}

export function initRiderPhotoModal(root) {
  if (!root || root.dataset?.riderPhotoModalBound) return;
  if (root.dataset) root.dataset.riderPhotoModalBound = '1';

  root.addEventListener('click', e => {
    const trigger = e.target.closest?.('.eq-avatar-btn[data-rider-photo]');
    if (!trigger || !root.contains(trigger)) return;
    const img = trigger.querySelector('img');
    if (!img || (img.complete && img.naturalWidth === 0)) return;
    e.preventDefault();
    e.stopPropagation();
    openRiderPhotoModal(trigger);
  });
}

// Visor ampliado del maillot de equipo (Equipos y Fichajes).
// En el listado y en la cabecera de equipo el maillot no gira: al pulsarlo
// se abre en grande y, solo ahí (si existe y carga la espalda), se habilita
// el giro frente ↔ espalda por botón, toque o deslizamiento horizontal.

const ICON_CLOSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
const ICON_FLIP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>';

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

function openJerseyModal(trigger) {
  closeActiveModal();

  const img = trigger.querySelector('img');
  const rawSrc = img?.getAttribute('src') || '';
  const frontUrl = trigger.dataset.jerseyFront || rawSrc.replace(/-256\.webp$/, '-1024.webp');
  if (!frontUrl) return;
  const backUrl = trigger.dataset.jerseyBack
    || (/-frente-1024\.webp$/.test(frontUrl) ? frontUrl.replace(/-frente-1024\.webp$/, '-espalda-1024.webp') : '');
  const teamName = trigger.dataset.jerseyName || '';
  const isEn = /^\/en(?:\/|$)/.test(location.pathname) || document.documentElement.lang === 'en';
  const closeLabel = trigger.dataset.closeLabel || (isEn ? 'Close' : 'Cerrar');
  const showBackText = trigger.dataset.showBack || (isEn ? 'Show back' : 'Ver espalda');
  const showFrontText = trigger.dataset.showFront || (isEn ? 'Show front' : 'Ver frente');
  const labelFront = trigger.dataset.labelFront || (isEn ? `${teamName} jersey, front view` : `Maillot de ${teamName}, vista delantera`);
  const labelBack = trigger.dataset.labelBack || (isEn ? `${teamName} jersey, back view` : `Maillot de ${teamName}, vista trasera`);
  const announceFront = trigger.dataset.announceFront || labelFront;
  const announceBack = trigger.dataset.announceBack || labelBack;

  const overlay = document.createElement('div');
  overlay.className = 'eq-jersey-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  if (teamName) overlay.setAttribute('aria-label', teamName);

  const dialog = document.createElement('div');
  dialog.className = 'eq-jersey-modal__dialog';

  const head = document.createElement('div');
  head.className = 'eq-jersey-modal__head';
  const title = document.createElement('h2');
  title.className = 'eq-jersey-modal__title';
  title.setAttribute('translate', 'no');
  title.textContent = teamName;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'eq-jersey-modal__close';
  closeBtn.setAttribute('aria-label', closeLabel);
  closeBtn.innerHTML = ICON_CLOSE;
  head.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'eq-jersey-modal__body';

  const stage = document.createElement('div');
  stage.className = 'eq-jersey-modal__stage';
  const card = document.createElement('div');
  card.className = 'eq-jersey-modal__card';
  const faceFront = document.createElement('div');
  faceFront.className = 'eq-jersey-modal__face eq-jersey-modal__face--front';
  const frontImg = document.createElement('img');
  frontImg.src = frontUrl;
  frontImg.alt = labelFront;
  frontImg.width = 797;
  frontImg.height = 1024;
  frontImg.decoding = 'async';
  faceFront.append(frontImg);
  card.append(faceFront);
  stage.append(card);
  body.append(stage);

  const live = document.createElement('span');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');

  dialog.append(head, body, live);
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

  if (backUrl) {
    const backImg = new Image();
    backImg.width = 797;
    backImg.height = 1024;
    backImg.decoding = 'async';
    backImg.alt = labelBack;
    backImg.addEventListener('load', () => {
      if (!overlay.isConnected) return;
      const faceBack = document.createElement('div');
      faceBack.className = 'eq-jersey-modal__face eq-jersey-modal__face--back';
      faceBack.append(backImg);
      card.append(faceBack);
      stage.classList.add('is-flippable');

      const foot = document.createElement('div');
      foot.className = 'eq-jersey-modal__foot';
      const flipBtn = document.createElement('button');
      flipBtn.type = 'button';
      flipBtn.className = 'eq-jersey-modal__flip-btn';
      flipBtn.setAttribute('aria-pressed', 'false');
      flipBtn.innerHTML = `${ICON_FLIP}<span>${showBackText}</span>`;
      foot.append(flipBtn);
      dialog.append(foot);

      let isBack = false;
      let angle = 0;
      let lastGesture = 0;
      const flip = (dir = 1) => {
        isBack = !isBack;
        angle += dir >= 0 ? 180 : -180;
        card.style.setProperty('--flip', `${angle}deg`);
        stage.classList.toggle('is-back', isBack);
        flipBtn.setAttribute('aria-pressed', String(isBack));
        flipBtn.querySelector('span').textContent = isBack ? showFrontText : showBackText;
        live.textContent = isBack ? announceBack : announceFront;
      };

      flipBtn.addEventListener('click', () => flip(1));
      stage.addEventListener('click', () => {
        if (Date.now() - lastGesture < 350) return;
        flip(1);
      });

      let start = null;
      stage.addEventListener('pointerdown', e => {
        if (e.button && e.button !== 0) return;
        start = { id: e.pointerId, x: e.clientX, y: e.clientY };
      });
      const end = e => {
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        start = null;
        if (Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          lastGesture = Date.now();
          flip(dx > 0 ? 1 : -1);
        }
      };
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', () => { start = null; });
    }, { once: true });
    backImg.src = backUrl;
  }
}

export function initFlippableJersey(root) {
  if (!root || root.dataset?.jerseyViewerBound) return;
  if (root.dataset) root.dataset.jerseyViewerBound = '1';

  root.addEventListener('click', e => {
    const trigger = e.target.closest?.('.eq-team-jersey, .eq-tile-jersey');
    if (!trigger || !root.contains(trigger)) return;
    const img = trigger.querySelector('img');
    if (!img?.getAttribute('src') && !trigger.dataset.jerseyFront) return;
    e.preventDefault();
    e.stopPropagation();
    openJerseyModal(trigger);
  });

  // Accesibilidad por teclado para los contenedores en línea que aún no son <button>.
  root.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const trigger = e.target.closest?.('.eq-team-jersey, .eq-tile-jersey');
    if (!trigger || !root.contains(trigger) || trigger.tagName === 'BUTTON') return;
    e.preventDefault();
    e.stopPropagation();
    openJerseyModal(trigger);
  });
}

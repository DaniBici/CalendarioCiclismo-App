// Giro del maillot del equipo (frente ↔ espalda) en la cabecera de la ficha de equipo
// (Equipos y Fichajes). La espalda se precarga sin retrasar el frente; solo si carga
// se habilita el botón, el deslizamiento horizontal y el aviso accesible.
export function initFlippableJersey(root) {
  const box = root?.querySelector?.('.eq-team-jersey[data-jersey-back]');
  if (!box || box.dataset.jerseyBound) return;
  const frontImg = box.querySelector('img');
  const backUrl = box.dataset.jerseyBack;
  if (!frontImg || !backUrl) return;
  box.dataset.jerseyBound = '1';

  const labelFront = box.dataset.labelFront || '';
  const labelBack = box.dataset.labelBack || '';
  const announceFront = box.dataset.announceFront || '';
  const announceBack = box.dataset.announceBack || '';

  const backImg = new Image();
  backImg.decoding = 'async';
  backImg.alt = '';
  backImg.addEventListener('load', () => {
    if (!box.isConnected) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'eq-team-jersey-btn';
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', labelFront);

    const stage = document.createElement('span');
    stage.className = 'eq-team-jersey-stage';
    const card = document.createElement('span');
    card.className = 'eq-team-jersey-card';
    const faceFront = document.createElement('span');
    faceFront.className = 'eq-team-jersey-face eq-team-jersey-face--front';
    const faceBack = document.createElement('span');
    faceBack.className = 'eq-team-jersey-face eq-team-jersey-face--back';

    faceFront.append(frontImg);
    faceBack.append(backImg);
    card.append(faceFront, faceBack);
    stage.append(card);

    const hint = document.createElement('span');
    hint.className = 'eq-team-jersey-hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>';

    const live = document.createElement('span');
    live.className = 'sr-only';
    live.setAttribute('aria-live', 'polite');

    btn.append(stage, hint);
    box.classList.add('eq-team-jersey--flippable');
    box.replaceChildren(btn, live);

    let isBack = false;
    let angle = 0;
    let lastGesture = 0;
    const flip = (dir = 1) => {
      isBack = !isBack;
      angle += dir >= 0 ? 180 : -180;
      card.style.setProperty('--flip', `${angle}deg`);
      btn.classList.toggle('is-back', isBack);
      btn.setAttribute('aria-pressed', String(isBack));
      btn.setAttribute('aria-label', isBack ? labelBack : labelFront);
      live.textContent = isBack ? announceBack : announceFront;
    };

    btn.addEventListener('click', () => {
      if (Date.now() - lastGesture < 350) return;
      flip(1);
    });

    let start = null;
    btn.addEventListener('pointerdown', e => {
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
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', () => { start = null; });
  }, { once: true });
  backImg.src = backUrl;
}

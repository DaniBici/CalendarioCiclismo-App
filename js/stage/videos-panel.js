// Acordeón de vídeos de la jornada y de la columna de clasificaciones
// (docs/plans/videos-5-2.md, D10). Al abrir una fila aparece la miniatura del
// vídeo; el reproductor se crea al pulsarla y arranca entonces
// (js/video-facade.js). Plegar la fila retira la miniatura o el reproductor,
// para que el vídeo deje de sonar. Abrir una fila pliega la abierta:
// <details name> lo hace en los navegadores que lo admiten y este oyente, en el
// resto. El primero nace abierto con su miniatura y el «toggle» inicial no la
// recrea. Un panel que el usuario ha tocado lleva data-touched: la jornada no
// lo repinta mientras tanto.
// Lo carga también la isla de la jornada del publicador.
import { bindVideoFacades, videoFacade } from '../video-facade.js';

// Miniatura con botón de videoFrameHtml() (js/stage/videos-html.js); el reproductor se crea al pulsarla.
function videoFrame(src, title) {
  return videoFacade(src, title);
}

const PLATFORMS = [
  [/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)rtve\.es$/, 'rtve_play'],
  [/(^|\.)(etbon\.eus|eitb\.eus)$/, 'etb_on'],
  [/(^|\.)raiplay\.it$/, 'raiplay'],
  [/(^|\.)rtbf\.be$/, 'auvio'],
  [/(^|\.)cyltvplay\.es$/, 'cyltv'],
  [/(^|\.)ndr\.de$/, 'ndr'],
];
function platformOf(url) {
  let host = '';
  try { host = new URL(url, location.href).hostname.toLowerCase(); } catch { return 'other'; }
  return PLATFORMS.find(([pattern]) => pattern.test(host))?.[1] || 'other';
}

// Apertura de un vídeo: mismo evento y parámetros en web y apps
// (docs/memory/analytics.md).
function trackOpen(kind, url) {
  if (typeof window.gtag !== 'function') return;
  window.gtag('event', 'video_open', { platform: platformOf(url), video_kind: kind || 'other' });
}

const bound = new WeakSet();

export function bindStageVideos(root) {
  if (!root || bound.has(root)) return;
  bound.add(root);
  bindVideoFacades(root);
  root.addEventListener('click', event => {
    const link = event.target.closest?.('.video-row--external .video-link, .video-card__full');
    if (link) trackOpen(link.closest('.video-row')?.dataset.kind || 'full', link.href);
  });
  root.addEventListener('toggle', event => {
    const fold = event.target;
    if (!fold?.classList?.contains('video-fold')) return;
    const body = fold.querySelector('.video-fold__body');
    if (!body) return;
    const frame = body.firstElementChild;
    if (fold.open) {
      root.querySelectorAll('details.video-fold[open]').forEach(other => { if (other !== fold) other.open = false; });
      if (frame || !fold.dataset.src) return;
      body.replaceChildren(videoFrame(fold.dataset.src, fold.dataset.title || ''));
      trackOpen(fold.dataset.kind, fold.dataset.src);
    } else if (frame) {
      body.replaceChildren();
    } else {
      return;
    }
    fold.closest('.video-panel')?.setAttribute('data-touched', '');
  }, true);
}

/**
 * Vídeos de la columna de clasificaciones: oculta las filas de un grupo
 * regional que el visitante no ve (`visible(country)`) y la sección si no
 * queda ninguna. Si la fila abierta queda oculta, abre la primera visible
 * insertable, sin arrancarla. Misma regla en cliente/pre-pintado-carrera.js.
 */
export function applyVideoRegion(root, visible) {
  root?.querySelectorAll('.res-videos').forEach(section => {
    const rows = [...section.querySelectorAll('.video-list > :is(.video-fold, .video-row)')];
    rows.forEach(row => { row.hidden = !!row.dataset.country && !visible(row.dataset.country); });
    section.hidden = rows.every(row => row.hidden);
    const folds = rows.filter(row => row.classList.contains('video-fold'));
    folds.filter(fold => fold.hidden && fold.open).forEach(fold => {
      fold.querySelector('.video-fold__body')?.replaceChildren();
      fold.open = false;
    });
    const first = folds.find(fold => !fold.hidden);
    if (first && !folds.some(fold => fold.open)) {
      first.querySelector('.video-fold__body')?.replaceChildren(videoFrame(first.dataset.src, first.dataset.title || ''));
      first.open = true;
    }
  });
}

/**
 * Tarjetas de la sección Vídeos (<details class="video-card">): al
 * desplegarse, abren su primer vídeo insertable con el reproductor, sin
 * arrancarlo; al plegarse, retiran sus reproductores para que dejen de sonar.
 * Una sola tarjeta abierta (<details name> y, sin él, este oyente).
 */
const boundCards = new WeakSet();

export function bindVideoCards(root) {
  if (!root || boundCards.has(root)) return;
  boundCards.add(root);
  bindStageVideos(root);
  const wide = typeof matchMedia === 'function' ? matchMedia('(min-width: 761px)') : { matches: false };
  let observedPanel = null;
  const syncPanelHeight = () => {
    const openCard = wide.matches ? root.querySelector('details.video-card[open]') : null;
    const panel = openCard?.querySelector('.video-card__panel') || null;
    if (panel !== observedPanel) {
      if (observedPanel) panelObserver?.unobserve(observedPanel);
      observedPanel = panel;
      if (panel) panelObserver?.observe(panel);
    }
    if (!panel) {
      document.documentElement?.style.removeProperty('--videos-open-h');
      return;
    }
    const bodyTop = panel.parentElement?.offsetTop || 0;
    document.documentElement?.style.setProperty('--videos-open-h', `${Math.ceil(bodyTop + panel.offsetHeight + 24)}px`);
  };
  const panelObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncPanelHeight) : null;
  wide.addEventListener?.('change', () => {
    if (!wide.matches) root.querySelectorAll('details.video-card--single[open]').forEach(card => { card.open = false; });
    syncPanelHeight();
  });
  root.addEventListener('click', event => {
    const summary = event.target.closest?.('details.video-card > summary');
    if (!summary || event.target.closest?.('a')) return;
    const card = summary.parentElement;
    // En móvil, la tarjeta de emisión única no despliega cuerpo; desde 761 px,
    // volver a pulsar la carrera activa la mantiene abierta en el panel derecho.
    if ((!wide.matches && card.classList.contains('video-card--single')) || (wide.matches && card.open)) {
      event.preventDefault();
    }
  });
  const openFirstFold = card => {
    const first = card.querySelector('details.video-fold:not([hidden])');
    if (!first || card.querySelector('details.video-fold[open]')) return;
    first.querySelector('.video-fold__body')?.replaceChildren(videoFrame(first.dataset.src, first.dataset.title || ''));
    first.open = true;
  };
  root.addEventListener('toggle', event => {
    const card = event.target;
    if (card?.classList?.contains('video-card')) {
      if (card.open) {
        root.querySelectorAll('details.video-card[open]').forEach(other => { if (other !== card) other.open = false; });
        openFirstFold(card);
      } else {
        card.querySelectorAll('details.video-fold').forEach(fold => {
          fold.querySelector('.video-fold__body')?.replaceChildren();
          fold.open = false;
        });
      }
      syncPanelHeight();
    } else if (card?.classList?.contains('video-fold')) {
      syncPanelHeight();
    }
  }, true);
  // La abierta antes de llegar este oyente: su «toggle» ya pasó.
  root.querySelectorAll('details.video-card[open]').forEach(openFirstFold);
  syncPanelHeight();
}

/** Con #videos en la dirección, lleva el panel a la vista cuando lo pinta el navegador. */
export function revealStageVideos(root) {
  if (location.hash !== '#videos') return;
  root?.querySelector('#videos')?.scrollIntoView({ block: 'start' });
}

// Aviso de las filas sin enlace ([data-ph-tooltip]): al pasar el ratón en escritorio y
// al tocar en móvil. Sin dependencias.
import { COMPACT_VIEWPORT_QUERY } from './viewport-query.js';

const esc = texto => String(texto ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// Los « · » del subtítulo se dibujan como filetes: mismo marcado que `SEP` de
// js/shared/html.js.
const SEP = ' <span class="sep" aria-hidden="true">·</span> ';
const ICON_CLOSE = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

function _closePhBanner() {
  const b = document.getElementById('ph-banner');
  if (b?.open) b.close();
}

let _phTooltipWired = false; // guard: en /calendario/ pueden inicializar las dos subvistas

export function initPhTooltip({ skipMobileMes = false } = {}) {
  if (_phTooltipWired) return;
  _phTooltipWired = true;
  const isMobile = () => window.matchMedia(COMPACT_VIEWPORT_QUERY).matches;

  // Desktop: tooltip al hover
  document.addEventListener('mouseover', e => {
    if (isMobile()) return;
    const el = e.target.closest('[data-ph-tooltip]');
    let tip = document.getElementById('ph-tooltip');
    if (el) {
      if (!tip) {
        tip = document.createElement('div');
        tip.id = 'ph-tooltip';
        document.body.appendChild(tip);
      }
      tip.textContent = el.dataset.phTooltip;
      tip.style.display = 'block';
    } else if (tip) {
      tip.style.display = 'none';
    }
  });
  document.addEventListener('mousemove', e => {
    if (isMobile()) return;
    if (!e.target.closest('[data-ph-tooltip]')) return;
    const tip = document.getElementById('ph-tooltip');
    if (tip) {
      tip.style.left = _fitLeft(tip, e.clientX + 14) + 'px';
      tip.style.top  = (e.clientY + 14) + 'px';
    }
  });

  // Móvil: modal centrado al pulsar; con data-ph-anchor (nota de la lista de
  // inscritos), aviso junto al elemento, que se cierra al tocar fuera o al
  // desplazar la página.
  document.addEventListener('click', e => {
    if (!isMobile()) return;
    const banner = document.getElementById('ph-banner');
    if (e.target.closest('#ph-banner button')) {
      _closePhBanner();
      return;
    }
    if (banner && e.target === banner) {
      _closePhBanner();
      return;
    }
    const el = e.target.closest('[data-ph-tooltip]');
    if (el && el.classList.contains('tcat-btn')) return;
    if (!el || !el.hasAttribute('data-ph-anchor')) _hideAnchoredTip();
    if (!el) {
      _closePhBanner();
      return;
    }
    if (el.hasAttribute('data-ph-anchor')) {
      e.preventDefault();
      const tip = document.getElementById('ph-tooltip');
      if (tip?.classList.contains('ph-tooltip--anchored') && tip.style.display === 'block') _hideAnchoredTip();
      else _showPhTooltipFor(el, { anchored: true });
      return;
    }
    if (skipMobileMes && (el.closest('.month-grid') || el.closest('.temporada-filters'))) return;
    // Los enlaces y botones de la tarjeta (TV, inscritos…) conservan su acción.
    const control = e.target.closest('a, button');
    if (control && control !== el && el.contains(control)) return;
    if (el.tagName !== 'A') e.preventDefault();
    openPhBanner(el);
  });

  // El tooltip solo existía para el ratón: con teclado no había forma de
  // leerlo (WCAG 1.4.13). Con el foco se muestra anclado al elemento, y
  // Escape lo cierra sin mover el foco.
  document.addEventListener('focusin', e => {
    const el = e.target.closest?.('[data-ph-tooltip]');
    const tip = document.getElementById('ph-tooltip');
    if (!el) { if (tip) tip.style.display = 'none'; return; }
    if (isMobile()) return;
    _showPhTooltipFor(el);
  });
  document.addEventListener('focusout', () => {
    const tip = document.getElementById('ph-tooltip');
    if (tip) tip.style.display = 'none';
  });
  window.addEventListener('scroll', _hideAnchoredTip, { passive: true });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const tip = document.getElementById('ph-tooltip');
    if (tip && tip.style.display === 'block') tip.style.display = 'none';
  });

  // Los filtros existen ya al cargar; el resto se cablea al repintar.
  wirePhDescriptions();
}

export function openPhBanner(el) {
  const msg     = el.dataset.phMsg || el.dataset.phTooltip || '';
  // flagHtml: HTML del <img> de countryFlag() — se inyecta sin escaping
  const flagHtml = el.dataset.phFlag
    || el.querySelector('.t-race__flag')?.innerHTML?.trim()
    || '';
  const name = el.dataset.phName
    || el.querySelector('.t-race__name')?.textContent?.trim()
    || '';
  const sub  = el.dataset.phSub || [
    el.querySelector('.t-race__dates')?.textContent?.trim(),
    el.querySelector('.t-race__cat')?.textContent?.trim(),
  ].filter(Boolean).join(' · ');

  const isEn = typeof window !== 'undefined' && (window.location.pathname.startsWith('/en/') || window.location.pathname === '/en');
  const closeLabel = isEn ? 'Close' : 'Cerrar';
  const flagSpan = flagHtml ? `<span class="ph-banner__flag">${flagHtml}</span>` : '';
  const barContent = name
    ? `<div class="ph-banner__header-text"><div class="ph-banner__title-row">${flagSpan}<span class="ph-banner__name">${esc(name)}</span></div>${sub ? `<div class="ph-banner__sub">${esc(sub).split(' · ').join(SEP)}</div>` : ''}</div>`
    : `<span class="ph-banner__name">${esc(msg)}</span>`;
  const bodyHTML = name ? `<div class="ph-banner__body"><p>${esc(msg)}</p></div>` : '';

  let b = /** @type {HTMLDialogElement|null} */ (document.getElementById('ph-banner'));
  if (!b || b.tagName !== 'DIALOG') {
    if (b) b.remove();
    b = document.createElement('dialog');
    b.id = 'ph-banner';
    b.className = 'rd-modal-overlay';
    b.addEventListener('click', e => {
      if (e.target === b || e.target.closest('#ph-banner button')) _closePhBanner();
    });
    document.body.appendChild(b);
  }
  b.setAttribute('aria-label', name || msg);
  b.innerHTML = `<div id="ph-banner-box" class="rd-modal"><div class="rd-modal__bar">${barContent}<button type="button" class="rd-modal__close" aria-label="${closeLabel}">${ICON_CLOSE}</button></div>${bodyHTML}</div>`;
  if (!b.open) b.showModal();
}

// ── Tooltip (desktop) / Modal (móvil) para data-ph-tooltip ──────

// El tooltip visual no lo ve un lector de pantalla. Se copia el texto a un
// nodo oculto enlazado con aria-describedby, que sí se anuncia al enfocar.
export function wirePhDescriptions(root = document) {
  let n = 0;
  root.querySelectorAll('[data-ph-tooltip]').forEach(el => {
    if (el.getAttribute('aria-describedby')) return;
    const txt = el.dataset.phTooltip;
    if (!txt) return;
    const id = 'phd-' + (++_phDescSeq);
    const desc = document.createElement('span');
    desc.id = id;
    desc.className = 'sr-only';
    desc.textContent = txt;
    el.appendChild(desc);
    el.setAttribute('aria-describedby', id);
    n++;
  });
  return n;
}
let _phDescSeq = 0;

// Muestra el tooltip anclado bajo el elemento (no bajo el puntero).
function _showPhTooltipFor(el, { anchored = false } = {}) {
  let tip = document.getElementById('ph-tooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'ph-tooltip';
    document.body.appendChild(tip);
  }
  tip.textContent = el.dataset.phTooltip || '';
  tip.classList.toggle('ph-tooltip--anchored', anchored);
  tip.style.display = 'block';
  const r = el.getBoundingClientRect();
  // Anclado: bajo el elemento y alineado a su borde derecho.
  tip.style.left = _fitLeft(tip, anchored ? r.right - tip.offsetWidth : r.left) + 'px';
  tip.style.top  = (r.bottom + 8) + 'px';
}

function _hideAnchoredTip() {
  const tip = document.getElementById('ph-tooltip');
  if (tip?.classList.contains('ph-tooltip--anchored')) {
    tip.style.display = 'none';
    tip.classList.remove('ph-tooltip--anchored');
  }
}

// Sin salirse por la derecha: junto al borde (nota de la lista de inscritos),
// el aviso se desplaza a la izquierda.
function _fitLeft(tip, left) {
  return Math.max(8, Math.min(left, window.innerWidth - tip.offsetWidth - 8));
}


// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Conmutador Métricas / Notificaciones
// ─────────────────────────────────────────────────────────────────

import { setupAnalyticsView } from './analytics.js';
import { setupNotificationsView } from './notifications.js';

// La primera es la vista inicial cuando el hash no selecciona otra
// (también el logo). Cualquier otro hash, incluidos los de las vistas
// retiradas, abre Métricas.
const TABS = ['analytics', 'notifications'];
const HOME_TAB = TABS[0];

const VIEW_IDS = {
  analytics: 'analyticsView',
  notifications: 'notificationsView',
};

export function initTabs() {
  document.querySelectorAll('[data-tab]').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  document.getElementById('logoHome')?.addEventListener('click', e => {
    e.preventDefault();
    switchTab(HOME_TAB);
  });

  window.addEventListener('hashchange', () => {
    const tab = tabFromHash();
    if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
    switchTab(tab, { updateHash: false });
  });
}

export function tabFromHash() {
  const hash = location.hash.slice(1);
  return TABS.includes(hash) ? hash : HOME_TAB;
}

export function switchTab(tab, { updateHash = true } = {}) {
  if (!TABS.includes(tab)) tab = HOME_TAB;
  document.querySelectorAll('[data-tab]').forEach(t => {
    const on = t.dataset.tab === tab;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  for (const [key, id] of Object.entries(VIEW_IDS)) {
    const node = document.getElementById(id);
    if (node) node.style.display = tab === key ? 'flex' : 'none';
  }
  if (tab === 'analytics') setupAnalyticsView();
  if (tab === 'notifications') setupNotificationsView();
  if (updateHash && location.hash !== '#' + tab) history.pushState(null, '', '#' + tab);
}

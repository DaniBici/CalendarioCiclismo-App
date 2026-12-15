// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Navegación entre vistas (rail lateral y hash)
// ─────────────────────────────────────────────────────────────────

import { closeDrawer } from '../components/drawer.js';
import { setupAnalyticsView } from './analytics.js';
import { setupNotificationsView } from './notifications.js';
import { setupFichajesView } from './fichajes.js';

// Vistas en el orden del rail; la primera es la vista inicial cuando el hash
// no selecciona otra (también el logo). `agenda` es la vista Resultados.
const TABS = ['analytics', 'fichajes', 'notifications', 'agenda'];
const HOME_TAB = TABS[0];

// Contenedor de cada vista en panel/app.html.
const VIEW_IDS = {
  analytics: 'analyticsView',
  fichajes: 'fichajesView',
  notifications: 'notificationsView',
};

export function initTabs() {
  document.querySelectorAll('.rail-item[data-tab]').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  document.getElementById('logoHome')?.addEventListener('click', e => {
    e.preventDefault();
    switchTab(HOME_TAB);
  });

  // Navegación con botones atrás/adelante del navegador. Un hash desconocido
  // (incluidas las vistas retiradas) se sustituye por el de la vista inicial.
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
  closeDrawer(1);
  document.querySelectorAll('.rail-item').forEach(t =>
    t.classList.toggle('active', t.dataset.tab === tab)
  );
  document.querySelector('.panel-body').style.display = tab === 'agenda' ? 'flex' : 'none';
  for (const [key, id] of Object.entries(VIEW_IDS)) {
    document.getElementById(id).style.display = tab === key ? 'flex' : 'none';
  }
  if (tab === 'analytics')     setupAnalyticsView();
  if (tab === 'notifications') setupNotificationsView();
  if (tab === 'fichajes')      setupFichajesView();
  if (updateHash) history.pushState(null, '', '#' + tab);
}

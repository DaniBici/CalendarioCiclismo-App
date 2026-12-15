// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Punto de entrada: guard de autenticación e inicialización del panel
// ─────────────────────────────────────────────────────────────────
//
// El panel tiene cuatro secciones: Métricas, Fichajes, Notificaciones y
// Resultados (vista Agenda). El resto de la gestión de datos se hace con los
// agentes y las skills `cc-*` (docs/memory/panel-alcance.md).

import {
  panelDayNavigationHtml, wirePanelDayNavigation,
} from './catalog-ui.js';
import { supabase } from '../shared.js';
import { madridDateKey } from '../services/timezone.js';
import { panelState } from './state.js';
import { initTabs, switchTab, tabFromHash } from './navigation.js';
import {
  ensureRaceYearLoaded, loadRaces, loadSidebar, raceYearFromDateKey,
} from './agenda.js';
import { openEditor } from './jornada-editor.js';

// ── Guard de autenticación ────────────────────────────────────────
// Antes de expulsar al login, conservar el deep-link (?edit=…, #analytics…)
// para que login.js (devReturnUrl) vuelva aquí tras autenticarse.
function _gotoLogin() {
  const target = location.pathname + location.search + location.hash;
  if (location.search || (location.hash && location.hash !== '#agenda')) {
    sessionStorage.setItem('devReturnUrl', target);
  }
  window.location.href = CONFIG.basePath + '/panel/index.html';
}

supabase.auth.getSession().then(async ({ data: { session } }) => {
  if (!session?.user) {
    _gotoLogin();
    return;
  }
  document.getElementById('userEmail').textContent = 'Dani Sánchez';
  await initPanel();
  const overlay = document.getElementById('panelOverlay');
  if (overlay) {
    overlay.classList.add('panel-overlay--hidden');
    overlay.addEventListener('transitionend', () => overlay.remove(), { once: true });
  }
});

supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT' || !session?.user) {
    _gotoLogin();
  }
});

document.getElementById('logoutBtn').addEventListener('click', () => supabase.auth.signOut());

// ── Init panel ────────────────────────────────────────────────────
async function initPanel() {
  document.querySelector('#sidebar .sidebar__header').innerHTML=panelDayNavigationHtml({pickerId:'agendaDate',previousId:'prevDayBtn',nextId:'nextDayBtn',todayId:'todayBtn',title:'Resultados'});
  const datePicker = document.getElementById('agendaDate');
  wirePanelDayNavigation({
    picker:datePicker, previous:document.getElementById('prevDayBtn'),
    next:document.getElementById('nextDayBtn'), today:document.getElementById('todayBtn'),
  }, {
    getDate:()=>panelState.currentDateKey, todayDate:()=>madridDateKey(new Date()),
    onChange:date=>{panelState.currentDateKey=date;loadSidebar();},
  });

  await loadRaces();

  // Enlace profundo ?edit=<raceDayId> (botón «Editar» de la jornada pública):
  // abre el editor de la jornada en Resultados.
  const _editId = new URLSearchParams(location.search).get('edit');
  if (_editId) {
    try {
      const { data: rdData } = await supabase.from('race_days').select('dateKey').eq('id', _editId).single();
      if (rdData?.dateKey) {
        panelState.currentDateKey = rdData.dateKey;
        datePicker.value = rdData.dateKey;
        await ensureRaceYearLoaded(raceYearFromDateKey(rdData.dateKey));
      }
    } catch (_) {}
  }

  // Limpiar los query params del deep-link conservando el hash: tabFromHash()
  // se lee más abajo y los marcadores (#analytics…) deben sobrevivir.
  history.replaceState(null, '', location.pathname + location.hash);

  initTabs();
  loadSidebar();
  if (_editId) {
    switchTab('agenda', { updateHash: false });
    history.replaceState(null, '', '#agenda');
    openEditor(_editId);
  } else {
    const initialTab = tabFromHash();
    switchTab(initialTab, { updateHash: false });
    history.replaceState(null, '', '#' + initialTab);
  }
}

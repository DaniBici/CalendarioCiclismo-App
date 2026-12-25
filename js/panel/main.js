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
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === 'aal2' && aal?.currentLevel !== 'aal2') {
    _gotoLogin();
    return;
  }
  document.getElementById('userEmail').textContent = 'Dani Sánchez';
  initMfaDialog();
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

// ── Verificación en dos pasos (TOTP) ─────────────────────────────
function initMfaDialog() {
  const btn = document.getElementById('mfaBtn');
  const label = document.getElementById('mfaBtnLabel');
  const dialog = document.getElementById('mfaDialog');
  const body = document.getElementById('mfaDialogBody');
  const closeBtn = document.getElementById('mfaDialogClose');
  if (!btn || !dialog || !body) return;

  async function refreshBadge() {
    const { data } = await supabase.auth.mfa.listFactors();
    const hasTotp = Boolean(data?.totp?.some(f => f.status === 'verified'));
    if (label) label.textContent = hasTotp ? '2FA ✓' : '2FA';
    return hasTotp;
  }

  refreshBadge();
  closeBtn?.addEventListener('click', () => dialog.close());

  btn.addEventListener('click', async () => {
    body.textContent = 'Comprobando…';
    dialog.showModal();
    const { data: listed } = await supabase.auth.mfa.listFactors();
    const verified = listed?.totp?.find(f => f.status === 'verified');
    if (verified) {
      body.innerHTML = '<p style="margin:0;font-size:0.95rem">La verificación en dos pasos (TOTP) está <strong>activa</strong> en tu cuenta.</p>';
      return;
    }
    // Limpiar intentos previos sin verificar para evitar error de factor duplicado
    for (const stale of (listed?.all || []).filter(f => f.factor_type === 'totp' && f.status === 'unverified')) {
      await supabase.auth.mfa.unenroll({ factorId: stale.id });
    }
    const { data: enrolled, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      issuer: 'Calendario Ciclismo',
      friendlyName: 'Panel Calendario Ciclismo',
    });
    if (error || !enrolled?.totp) {
      body.textContent = 'No se pudo iniciar el alta de 2FA: ' + (error?.message || 'error desconocido');
      return;
    }
    body.innerHTML = '';
    const p = document.createElement('p');
    p.style.cssText = 'margin:0 0 0.75rem;font-size:0.9rem';
    p.textContent = 'Escanea este código QR con tu app autenticadora e introduce el código de 6 dígitos para activarlo.';
    const img = document.createElement('img');
    img.src = enrolled.totp.qr_code;
    img.alt = 'Código QR para app autenticadora';
    img.style.cssText = 'display:block;width:200px;height:200px;margin:0 auto 0.75rem;background:#fff;padding:8px;border-radius:8px';
    const secretBox = document.createElement('div');
    secretBox.style.cssText = 'font-family:monospace;font-size:0.8rem;text-align:center;word-break:break-all;margin-bottom:0.75rem;opacity:0.85';
    secretBox.textContent = enrolled.totp.secret;
    const form = document.createElement('form');
    const errEl = document.createElement('div');
    errEl.className = 'alert alert--error';
    errEl.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.maxLength = 6;
    input.placeholder = '000000';
    input.autocomplete = 'one-time-code';
    input.style.cssText = 'width:100%;box-sizing:border-box;padding:0.55rem 0.7rem;margin:0.5rem 0;border:1px solid var(--border,#ccc);border-radius:8px;font-size:1rem;text-align:center;letter-spacing:0.2em';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn btn--primary btn--full';
    submit.textContent = 'Confirmar y activar 2FA';
    form.append(errEl, input, submit);
    body.append(p, img, secretBox, form);
    input.focus();

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const code = (input.value || '').replace(/\s+/g, '');
      if (!/^\d{6}$/.test(code)) {
        errEl.textContent = 'Introduce los 6 dígitos del código.';
        errEl.style.display = 'block';
        return;
      }
      submit.disabled = true;
      submit.textContent = 'Verificando…';
      errEl.style.display = 'none';
      const { error: verErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrolled.id,
        code,
      });
      if (verErr) {
        submit.disabled = false;
        submit.textContent = 'Confirmar y activar 2FA';
        errEl.textContent = 'Código incorrecto o caducado. Inténtalo de nuevo.';
        errEl.style.display = 'block';
        return;
      }
      await refreshBadge();
      body.innerHTML = '<p style="margin:0;font-size:0.95rem"><strong>2FA activado.</strong> En los próximos accesos el panel te pedirá el código de 6 dígitos.</p>';
    });
  });
}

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

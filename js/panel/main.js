// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Acceso e inicialización
// ─────────────────────────────────────────────────────────────────
//
// El panel tiene dos secciones: Métricas y Notificaciones. El resto de
// la gestión de datos se hace con los agentes y las skills `cc-*`
// (docs/memory/panel-alcance.md).

import { supabase } from '../shared.js';
import { initTabs, switchTab, tabFromHash } from './navigation.js';

function _gotoLogin() {
  const target = location.pathname + location.search + location.hash;
  if (location.search || location.hash) {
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
  initPanel();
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
// supabase-js 2.117 (`mfa.enroll` / `mfa.unenroll` / `mfa.listFactors`):
// no hay sustitución de un factor. `listFactors().totp` solo trae los
// verificados; los pendientes están en `all`. Se puede dar de alta otro
// TOTP con otro `friendlyName` mientras el anterior sigue activo. El
// nuevo se confirma con `challengeAndVerify` y solo entonces se da de
// baja el anterior (`DELETE /factors/:id`), con la sesión ya en aal2
// porque el panel no abre si falta el segundo factor. Así un alta a
// medias no deja la cuenta sin el código que ya funcionaba.

function initMfaDialog() {
  const btn = document.getElementById('mfaBtn');
  const label = document.getElementById('mfaBtnLabel');
  const dialog = document.getElementById('mfaDialog');
  const body = document.getElementById('mfaDialogBody');
  const closeBtn = document.getElementById('mfaDialogClose');
  if (!btn || !dialog || !body) return;

  async function listTotp() {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) throw error;
    const all = data?.all || [];
    return {
      verified: all.filter(f => f.factor_type === 'totp' && f.status === 'verified'),
      unverified: all.filter(f => f.factor_type === 'totp' && f.status === 'unverified'),
    };
  }

  async function refreshBadge() {
    const { verified } = await listTotp();
    const on = verified.length > 0;
    if (label) label.textContent = on ? '2FA activo' : '2FA';
    btn.title = on ? 'Verificación en dos pasos activa' : 'Verificación en dos pasos';
    return verified;
  }

  function paragraph(text) {
    const p = document.createElement('p');
    p.className = 'mfa-status';
    p.textContent = text;
    return p;
  }

  function actionsRow(...buttons) {
    const row = document.createElement('div');
    row.className = 'mfa-actions';
    row.append(...buttons);
    return row;
  }

  function button(text, className) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = text;
    return node;
  }

  async function dropFactors(factors) {
    for (const factor of factors) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) return error;
    }
    return null;
  }

  function ask(message, { confirmText, danger = false, onCancel }) {
    body.replaceChildren();
    const yes = button(confirmText, danger ? 'btn btn--danger btn--full' : 'btn btn--primary btn--full');
    const no = button('Cancelar', 'btn btn--ghost btn--full');
    body.append(paragraph(message), actionsRow(yes, no));
    yes.addEventListener('click', () => yes.dispatchEvent(new Event('confirm')));
    return new Promise(resolve => {
      yes.addEventListener('confirm', () => resolve(true), { once: true });
      no.addEventListener('click', () => { onCancel?.(); resolve(false); }, { once: true });
    });
  }

  function renderActive(verified) {
    body.replaceChildren();
    const regen = button('Regenerar código', 'btn btn--primary btn--full');
    const off = button('Desactivar', 'btn btn--danger btn--full');
    body.append(
      paragraph('La verificación en dos pasos está activa. En cada acceso el panel pide el código de 6 dígitos.'),
      actionsRow(regen, off),
    );
    regen.addEventListener('click', async () => {
      const ok = await ask(
        'Se creará un código nuevo. El actual seguirá valiendo hasta que confirmes el nuevo.',
        { confirmText: 'Continuar', onCancel: () => renderActive(verified) },
      );
      if (!ok || !dialog.open) return;
      await renderEnroll(verified);
    });
    off.addEventListener('click', () => disableFactors(verified));
  }

  async function disableFactors(verified) {
    const ok = await ask(
      'El panel dejará de pedir el código de 6 dígitos al entrar. Puedes volver a activarlo después.',
      { confirmText: 'Desactivar', danger: true, onCancel: () => renderActive(verified) },
    );
    if (!ok || !dialog.open) return;
    body.replaceChildren(paragraph('Desactivando…'));
    const error = await dropFactors(verified);
    if (error) {
      body.replaceChildren(paragraph('No se pudo desactivar: ' + error.message));
      return;
    }
    await refreshBadge();
    const again = button('Activar de nuevo', 'btn btn--primary btn--full');
    body.replaceChildren(
      paragraph('La verificación en dos pasos está desactivada.'),
      actionsRow(again),
    );
    again.addEventListener('click', () => renderEnroll([]));
  }

  async function renderEnroll(previous) {
    body.replaceChildren(paragraph('Preparando el código…'));
    const listed = await listTotp();
    const staleError = await dropFactors(listed.unverified);
    if (staleError) {
      body.replaceChildren(paragraph('No se pudo limpiar un alta a medias: ' + staleError.message));
      return;
    }
    const { data: enrolled, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      issuer: 'Calendario Ciclismo',
      friendlyName: `Panel ${new Date().toISOString()}`,
    });
    if (error || !enrolled?.id || !enrolled.totp?.qr_code) {
      const retry = previous.length ? button('Volver', 'btn btn--ghost btn--full') : null;
      body.replaceChildren(paragraph('No se pudo preparar el código: ' + (error?.message || 'error desconocido')));
      if (retry) {
        body.append(actionsRow(retry));
        retry.addEventListener('click', () => renderActive(previous));
      }
      return;
    }
    paintEnrollForm(enrolled, previous);
  }

  function paintEnrollForm(enrolled, previous) {
    body.replaceChildren();
    const lead = paragraph(previous.length
      ? 'Escanea el código nuevo con tu app autenticadora. El anterior sigue activo hasta que este quede confirmado.'
      : 'Escanea este código con tu app autenticadora e introduce el código de 6 dígitos para activarlo.');
    const img = document.createElement('img');
    img.className = 'mfa-qr';
    img.src = enrolled.totp.qr_code;
    img.alt = 'Código QR para la app autenticadora';
    const secret = document.createElement('div');
    secret.className = 'mfa-secret';
    secret.textContent = enrolled.totp.secret || '';
    const form = document.createElement('form');
    const errEl = document.createElement('div');
    errEl.className = 'alert alert--error';
    errEl.hidden = true;
    const input = document.createElement('input');
    input.className = 'mfa-code';
    input.type = 'text';
    input.inputMode = 'numeric';
    input.maxLength = 6;
    input.placeholder = '000000';
    input.autocomplete = 'one-time-code';
    input.setAttribute('aria-label', 'Código de 6 dígitos');
    const submit = button('Confirmar y activar', 'btn btn--primary btn--full');
    submit.type = 'submit';
    form.append(errEl, input, submit);
    body.append(lead, img, secret, form);
    input.focus();

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const code = (input.value || '').replace(/\s+/g, '');
      if (!/^\d{6}$/.test(code)) {
        errEl.textContent = 'Introduce los 6 dígitos del código.';
        errEl.hidden = false;
        return;
      }
      submit.disabled = true;
      submit.textContent = 'Verificando…';
      errEl.hidden = true;
      const { error: verErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrolled.id,
        code,
      });
      if (verErr) {
        submit.disabled = false;
        submit.textContent = 'Confirmar y activar';
        errEl.textContent = 'Código incorrecto o caducado. Inténtalo de nuevo.';
        errEl.hidden = false;
        return;
      }
      const dropErr = previous.length ? await dropFactors(previous) : null;
      await refreshBadge();
      if (dropErr) {
        const retry = button('Quitar el código anterior', 'btn btn--danger btn--full');
        body.replaceChildren(
          paragraph('El código nuevo ya está activo, pero el anterior no se ha podido quitar: ' + dropErr.message),
          actionsRow(retry),
        );
        retry.addEventListener('click', async () => {
          retry.disabled = true;
          const again = await dropFactors(previous);
          if (again) {
            body.prepend(paragraph('Sigue sin poder quitarse: ' + again.message));
            retry.disabled = false;
            return;
          }
          await refreshBadge();
          body.replaceChildren(paragraph('Listo. Solo queda el código nuevo. En los próximos accesos el panel lo pedirá.'));
        });
        return;
      }
      body.replaceChildren(paragraph(previous.length
        ? 'Código nuevo activado. El anterior ya no vale. En los próximos accesos el panel pedirá el código de 6 dígitos.'
        : 'Verificación en dos pasos activada. En los próximos accesos el panel pedirá el código de 6 dígitos.'));
    });
  }

  refreshBadge().catch(() => {});
  closeBtn?.addEventListener('click', () => dialog.close());

  btn.addEventListener('click', async () => {
    body.replaceChildren(paragraph('Comprobando…'));
    if (!dialog.open) dialog.showModal();
    try {
      let listed = await listTotp();
      if (listed.unverified.length) {
        const staleError = await dropFactors(listed.unverified);
        if (staleError) throw staleError;
        listed = await listTotp();
      }
      if (listed.verified.length) renderActive(listed.verified);
      else await renderEnroll([]);
    } catch (error) {
      body.replaceChildren(paragraph('No se pudo consultar la verificación en dos pasos: ' + (error?.message || 'error desconocido')));
    }
  });
}

function initPanel() {
  history.replaceState(null, '', location.pathname + location.hash);
  initTabs();
  const initialTab = tabFromHash();
  switchTab(initialTab, { updateHash: false });
  history.replaceState(null, '', '#' + initialTab);
}

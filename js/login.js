// ─────────────────────────────────────────────────────────────────
//  LOGIN
// ─────────────────────────────────────────────────────────────────

import { supabase } from './shared/supabase.js';

// Marcar que el módulo está activo
document.getElementById('loginBtn').dataset.moduleLoaded = '1';

const loginForm    = document.getElementById('loginForm');
const loginBtn     = document.getElementById('loginBtn');
const mfaForm      = document.getElementById('mfaForm');
const mfaCodeInput = document.getElementById('mfaCode');
const mfaVerifyBtn = document.getElementById('mfaVerifyBtn');
const mfaCancelBtn = document.getElementById('mfaCancelBtn');
const errorDiv     = document.getElementById('loginError');

let _pendingFactorId = null;

function showError(msg) {
  errorDiv.textContent = msg;
  errorDiv.style.display = 'block';
}

function redirectToPanel() {
  const returnUrl = sessionStorage.getItem('devReturnUrl');
  if (returnUrl) {
    sessionStorage.removeItem('devReturnUrl');
    window.location.href = returnUrl;
  } else {
    window.location.href = CONFIG.basePath + '/panel/app.html';
  }
}

async function needsMfaChallenge() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
}

async function showMfaStep() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  const factor = data?.totp?.find(f => f.status === 'verified');
  if (error || !factor) {
    showError('No se ha encontrado un autenticador configurado.');
    return;
  }
  _pendingFactorId = factor.id;
  errorDiv.style.display = 'none';
  loginForm.style.display = 'none';
  mfaForm.style.display = 'block';
  mfaCodeInput.value = '';
  mfaCodeInput.focus();
}

// Si ya hay sesión activa, comprobar si falta el segundo factor o redirigir
supabase.auth.getSession().then(async ({ data: { session } }) => {
  if (!session?.user) return;
  if (await needsMfaChallenge()) {
    await showMfaStep();
  } else {
    redirectToPanel();
  }
});

async function doLogin() {
  // FormData lee los valores reales del formulario, incluidos los
  // autocompletados por iOS/Chrome que no siempre sincronizan .value
  const fd       = new FormData(loginForm);
  const email    = (fd.get('email') || '').trim();
  const password = fd.get('password') || '';

  if (!email || !password) {
    showError('Introduce email y contraseña.');
    return;
  }

  loginBtn.disabled = true;
  loginBtn.textContent = 'Entrando…';
  errorDiv.style.display = 'none';

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Entrar';
    const msg = error.message || '';
    if (/invalid.*credentials|wrong.*password|user.*not.*found/i.test(msg) || error.status === 400) {
      showError('Email o contraseña incorrectos.');
    } else if (/too.*many.*requests|rate.*limit/i.test(msg) || error.status === 429) {
      showError('Demasiados intentos. Espera unos minutos.');
    } else {
      showError('Error: ' + msg);
    }
    return;
  }

  if (await needsMfaChallenge()) {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Entrar';
    await showMfaStep();
  } else {
    redirectToPanel();
  }
}

async function doMfaVerify() {
  const code = (mfaCodeInput.value || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) {
    showError('Introduce los 6 dígitos del código.');
    return;
  }
  if (!_pendingFactorId) {
    await showMfaStep();
    if (!_pendingFactorId) return;
  }
  mfaVerifyBtn.disabled = true;
  mfaVerifyBtn.textContent = 'Verificando…';
  errorDiv.style.display = 'none';

  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: _pendingFactorId,
    code,
  });
  if (error) {
    mfaVerifyBtn.disabled = false;
    mfaVerifyBtn.textContent = 'Verificar';
    showError('Código incorrecto o caducado. Inténtalo de nuevo.');
    mfaCodeInput.select();
    return;
  }
  redirectToPanel();
}

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  // Micro-delay para que iOS asiente valores autocompletados antes de leer
  setTimeout(() => doLogin(), 16);
});

mfaForm.addEventListener('submit', (e) => {
  e.preventDefault();
  doMfaVerify();
});

mfaCancelBtn.addEventListener('click', async () => {
  await supabase.auth.signOut();
  _pendingFactorId = null;
  mfaForm.style.display = 'none';
  loginForm.style.display = 'block';
  errorDiv.style.display = 'none';
});

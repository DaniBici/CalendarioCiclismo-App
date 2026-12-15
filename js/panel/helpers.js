// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Utilidades comunes: toast, formateo de fechas y slugs
// ─────────────────────────────────────────────────────────────────

import { UCI_ORDER, countryFlag } from '../shared.js';

// ── Bandera del corredor (hueco fijo si no tiene país) ──
export function riderFlagPreview(code) {
  return code ? countryFlag(code) : '<span class="flag-placeholder"></span>';
}

// ── Números ───────────────────────────────────────────────────────
// es-ES solo agrupa desde 10.000; el panel separa los millares siempre.
export function formatCount(value) {
  return Number(value || 0).toLocaleString('es-ES', { useGrouping: 'always' });
}

// ── Slug utils ────────────────────────────────────────────────────
export function toSlug(str) {
  if (!str) return '';
  return str
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar tildes
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')  // solo alfanum, espacios, guiones
    .trim()
    .replace(/[\s_]+/g, '-')       // espacios → guión
    .replace(/-{2,}/g, '-')        // guiones dobles → uno
    .slice(0, 80);
}
// ── Toast ────────────────────────────────────────────────────────
export function showToast(msg, type = 'error', duration = 4000) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.3s';
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

export const loadedRaceYears    = new Set();
export const loadingRaceYears   = new Map();

// ── Helpers ───────────────────────────────────────────────────────

export function formatDateTime(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleString('es-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'
  });
}

export function uciRankSimple(cat) { return UCI_ORDER[cat] ?? 99; }

// ── Utilidad: formatear timestamp a HH:MM ────────────────────────
export function formatTimeHHMM(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
}

// ── Iconos SVG inline ─────────────────────────────────────────────
// Viven en ./icons.js (sin dependencias) para que editor-ui.js y cx.js puedan
// importarlos sin arrastrar shared.js; se reexportan aquí por comodidad.
export { panelIconSvg } from './icons.js';

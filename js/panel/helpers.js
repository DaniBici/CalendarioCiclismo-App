// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Utilidades de Métricas y Notificaciones
// ─────────────────────────────────────────────────────────────────

import { UCI_ORDER } from '../shared.js';

// es-ES solo agrupa desde 10.000; el panel separa los millares siempre.
export function formatCount(value) {
  return Number(value || 0).toLocaleString('es-ES', { useGrouping: 'always' });
}

export function toSlug(str) {
  if (!str) return '';
  return str
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, 80);
}

export function showToast(msg, type = 'error', duration = 4000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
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

export function uciRankSimple(cat) { return UCI_ORDER[cat] ?? 99; }

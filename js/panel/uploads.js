// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Subidas a Cloudflare R2 (imágenes de las notificaciones)
// ─────────────────────────────────────────────────────────────────

import { supabase } from '../shared.js';

// ── Cloudflare R2 — subida vía Edge Function (proxy server-side) ─
export const R2_PUBLIC_BASE       = 'https://assets.calendariociclismo.app';
const R2_UPLOAD_FN         = `${SUPABASE_URL}/functions/v1/r2-upload`;

// ── Helpers para subir/borrar/listar archivos vía Edge Function ──
export async function getAuthHeaders() {
  let { data: { session } } = await supabase.auth.getSession();
  if (!session || isTokenExpiringSoon(session)) {
    const { data, error } = await supabase.auth.refreshSession();
    if (error || !data.session) {
      await supabase.auth.signOut();
      throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
    }
    session = data.session;
  }
  if (!session) throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
  return {
    'Authorization': `Bearer ${session.access_token}`,
    'apikey':        SUPABASE_ANON_KEY,
  };
}

function isTokenExpiringSoon(session) {
  if (!session.expires_at) return false;
  // Refresh if token expires within 60 seconds
  return session.expires_at * 1000 - Date.now() < 60_000;
}

export async function r2PutObject(filename, fileBuffer, contentType) {
  const auth = await getAuthHeaders();
  const res = await fetch(R2_UPLOAD_FN, {
    method: 'POST',
    headers: {
      ...auth,
      'Content-Type': contentType,
      'x-action':     'upload',
      'x-filename':   encodeURIComponent(filename),
    },
    body: fileBuffer,
  });
  return res;
}

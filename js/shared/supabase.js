// @ts-check
import { getSupabaseClient } from '../supabase-client.js';

// ── Supabase singleton ───────────────────────────────────────────
// Cliente ligero de solo lectura en las páginas públicas; el panel y el login
// reciben el completo según su HTML (js/supabase-client.js).
export const supabase = getSupabaseClient();

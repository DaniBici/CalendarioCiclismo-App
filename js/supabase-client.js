// ─────────────────────────────────────────────────────────────────
//  CLIENTE DE DATOS — punto único de creación del cliente de Supabase.
//
//  Las páginas públicas solo leen: PostgREST (`from`, `rpc`) con la clave
//  pública. Usan el cliente ligero de postgrest-js (js/vendor/postgrest-js),
//  autoalojado, en lugar de supabase-js completo, que arrastraba auth,
//  realtime y storage (≈230 KB sin comprimir y ocho peticiones a jsDelivr)
//  sin que ninguna página pública los use.
//
//  El panel y el login necesitan sesión, storage y funciones: sus HTML
//  declaran <meta name="cc-supabase-client" content="full"> y reciben el
//  cliente completo, cargado bajo demanda desde el CDN. La elección depende
//  del HTML y no del orden de los imports, que el empaquetado con división de
//  código no conserva entre chunks. En una página pública mal marcada,
//  `supabase.auth` no existe y el fallo es visible.
//
//  SUPABASE_URL y SUPABASE_ANON_KEY son globals de js/config.js.
//
//  Juegos Olímpicos, continentales y regionales: en las páginas públicas, una
//  carrera con `eventClass` (JO, JC o JR) llega con esa clase en `uciCategory`,
//  y la que guarda la base para las apps anteriores (WC o 1.2) queda en
//  `uciClass`. Así el filtro, el
//  orden y los rótulos la tratan como su propia categoría. La base conserva
//  `uciCategory` para las apps anteriores, que no piden `eventClass`; el panel
//  usa el cliente completo, sin esta conversión, y edita las dos columnas.
// ─────────────────────────────────────────────────────────────────
import { PostgrestClient } from './vendor/postgrest-js/index.mjs';

const FULL_CLIENT_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/+esm';

const wantsFullClient = typeof document !== 'undefined'
  && document.querySelector('meta[name="cc-supabase-client"][content="full"]') !== null;

/** Pone `eventClass` como `uciCategory` en toda carrera que lo traiga. */
export function applyEventClass(value) {
  if (Array.isArray(value)) {
    value.forEach(applyEventClass);
  } else if (value && typeof value === 'object') {
    if (value.eventClass && 'uciCategory' in value) {
      value.uciClass = value.uciCategory;
      value.uciCategory = value.eventClass;
    }
    Object.values(value).forEach(applyEventClass);
  }
  return value;
}

async function eventClassFetch(input, init) {
  const response = await fetch(input, init);
  if (!response.ok) return response;
  const body = await response.text();
  // Las filas embebidas (race:races(*)) llegan con espacio tras los dos puntos.
  if (!/"eventClass": ?"/.test(body)) {
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  }
  return new Response(JSON.stringify(applyEventClass(JSON.parse(body))),
    { status: response.status, statusText: response.statusText, headers: response.headers });
}

let client;
if (wantsFullClient) {
  const { createClient } = await import(FULL_CLIENT_URL);
  client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
  client = new PostgrestClient(`${SUPABASE_URL}/rest/v1`, {
    headers: { apikey: SUPABASE_ANON_KEY },
    fetch: eventClassFetch,
  });
}

export function getSupabaseClient() {
  return client;
}

// ─────────────────────────────────────────────────────────────────
//  Edge Function: ga-analytics
//  Proxy para consultar la Google Analytics Data API (GA4).
//  Usa una Service Account para autenticarse con Google.
//
//  Variables de entorno necesarias (Supabase Dashboard → Settings → Edge Functions):
//    GA_PROPERTY_ID           — ID numérico de la propiedad GA4 web (ej: 531157512)
//    GA_APP_PROPERTY_ID       — (opcional) ID de la propiedad GA4 de las apps nativas
//                               Si se define, los informes combinan ambas propiedades.
//    GA_SERVICE_ACCOUNT_EMAIL — Email de la service account
//    GA_PRIVATE_KEY           — Clave privada RSA (PEM) de la service account
//
//  Auth: sesión de administrador (private.admin_users, vía RPC
//  public.is_admin), salvo el informe público portfolio_stats.
// ─────────────────────────────────────────────────────────────────

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  buildWebContent,
  fetchTeamIndex,
  formatTeamLabel,
  normalizeStageLabel,
} from './web-content.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
};

// ── Verify Supabase JWT + administración ────────────────────────
// Una sesión válida no basta: el usuario debe figurar en
// private.admin_users. public.is_admin() se consulta con el JWT del propio
// usuario y por GET (el pre-request de PostgREST solo bloquea escrituras).
// Cualquier error o respuesta distinta de true se trata como no admin.
async function verifyAuth(req: Request): Promise<{ status: 401 | 403 | null; supabase: SupabaseClient | null }> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return { status: 401, supabase: null };
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { status: 401, supabase: null };
  const { data: isAdmin, error } = await supabase.rpc('is_admin', undefined, { get: true });
  return !error && isAdmin === true ? { status: null, supabase } : { status: 403, supabase: null };
}

function jsonRes(body: Record<string, unknown>, status: number, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', ...extraHeaders },
  });
}

// ── Base64url helpers ────────────────────────────────────────────
function base64url(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const binStr = Array.from(bytes, b => String.fromCharCode(b)).join('');
  return btoa(binStr).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ── Import PEM private key for RS256 ─────────────────────────────
async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const pemBody = pem
    .replace(/\\n/g, '\n')                       // literal \n → newline
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s/g, '');
  const binaryDer = Uint8Array.from(atob(pemBody), c => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'pkcs8',
    binaryDer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

// ── Create signed JWT for Google Service Account ─────────────────
const GA_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';

async function getGoogleAccessToken(email: string, privateKeyPem: string, scope = GA_SCOPE): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({
    iss: email,
    scope,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signingInput = `${header}.${payload}`;
  const key = await importPrivateKey(privateKeyPem);
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput)),
  );
  const jwt = `${signingInput}.${base64url(sig)}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    throw new Error(`Google token error: ${JSON.stringify(tokenData)}`);
  }
  return tokenData.access_token;
}

// ── GA4 report types ─────────────────────────────────────────────
interface GADimensionValue { value: string }
interface GAMetricValue    { value: string }
interface GARow {
  dimensionValues?: GADimensionValue[];
  metricValues:     GAMetricValue[];
}
interface GAReport {
  dimensionHeaders?: { name: string }[];
  metricHeaders?:    { name: string; type: string }[];
  rows?:             GARow[];
  rowCount?:         number;
  [key: string]:     unknown;
}

// ── Llamada a runReport ──────────────────────────────────────────
// GA4 admite 10 peticiones simultáneas por propiedad. El panel pide varios
// informes a la vez y casi todos consultan la propiedad de las apps, así que
// una petición puede recibir un 429 «Exhausted concurrent requests quota» con
// la cuota horaria libre. Ese 429 se reintenta con espera creciente; cualquier
// otro error se devuelve sin reintento.
const GA_CONCURRENCY_RETRIES = 4;

async function gaRunReport(
  accessToken: string,
  propertyId: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; text: string }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(
      `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`,
      {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    const text = await res.text();
    if (res.status === 429 && /concurrent/i.test(text) && attempt < GA_CONCURRENCY_RETRIES) {
      await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt + Math.random() * 300));
      continue;
    }
    return { ok: res.ok, status: res.status, text };
  }
}

// Ejecuta las tareas con un máximo de `limit` a la vez y devuelve los
// resultados en el orden de entrada.
async function runLimited<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++;
      results[index] = await tasks[index]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

// ── Merge two GA4 runReport responses ────────────────────────────
// Suma métricas por clave de dimensión. Para informes sin dimensiones
// (overview) suma directamente los valores de la única fila.
// Nota: activeUsers puede estar levemente inflado si un mismo usuario
// usa ambas plataformas (limitación inherente a propiedades separadas).
function mergeGAReports(a: GAReport, b: GAReport): GAReport {
  const aRows = a.rows ?? [];
  const bRows = b.rows ?? [];

  if (aRows.length === 0 && bRows.length === 0) return { ...a, rows: [], rowCount: 0 };
  if (aRows.length === 0) return b;
  if (bRows.length === 0) return a;

  const hasDimensions = (a.dimensionHeaders ?? []).length > 0;

  if (!hasDimensions) {
    // Overview: una sola fila.
    // Las métricas sumables se suman directamente. Las métricas de tipo media/tasa
    // (averageSessionDuration, bounceRate) deben ponderarse por sesiones — sumarlas
    // produciría un valor hasta el doble del real.
    // Para el report 'overview', el orden de métricas es:
    //   0: activeUsers  1: sessions  2: screenPageViews
    //   3: averageSessionDuration  4: bounceRate  5: newUsers
    const aMetrics = aRows[0].metricValues.map(mv => Number(mv.value));
    const bMetrics = (bRows[0]?.metricValues ?? []).map(mv => Number(mv.value));

    const sessionsA    = aMetrics[1] ?? 0;
    const sessionsB    = bMetrics[1] ?? 0;
    const totalSessions = sessionsA + sessionsB;

    const mergedValues = aMetrics.map((aVal, i) => {
      const bVal = bMetrics[i] ?? 0;
      // Índices 3 (averageSessionDuration) y 4 (bounceRate): media ponderada por sesiones.
      if ((i === 3 || i === 4) && totalSessions > 0) {
        return { value: String((sessionsA * aVal + sessionsB * bVal) / totalSessions) };
      }
      return { value: String(aVal + bVal) };
    });
    return { ...a, rows: [{ metricValues: mergedValues }], rowCount: 1 };
  }

  // Informes con dimensiones: agrupar por clave de dimensión y sumar métricas.
  const map = new Map<string, number[]>();
  const addRows = (rows: GARow[]) => {
    for (const row of rows) {
      const key     = (row.dimensionValues ?? []).map(d => d.value).join('\x00');
      const metrics = row.metricValues.map(m => Number(m.value));
      const prev    = map.get(key);
      map.set(key, prev ? prev.map((v, i) => v + (metrics[i] ?? 0)) : metrics);
    }
  };
  addRows(aRows);
  addRows(bRows);

  const rows: GARow[] = Array.from(map.entries())
    .map(([key, metrics]) => ({
      dimensionValues: key.split('\x00').map(v => ({ value: v })),
      metricValues:    metrics.map(v => ({ value: String(v) })),
    }))
    .sort((r1, r2) => Number(r2.metricValues[0].value) - Number(r1.metricValues[0].value));

  return { ...a, rows, rowCount: rows.length };
}

// ── Predefined report configurations ─────────────────────────────
type ReportType = 'overview' | 'top_pages' | 'top_screens' | 'traffic_sources' | 'top_countries' | 'devices' | 'peak_hour' | 'daily_pageviews' | 'weekly_pageviews' | 'platforms' | 'platform_detail' | 'top_races' | 'top_stages' | 'app_content' | 'web_content' | 'web_capture';

function buildReportBody(
  reportType: ReportType,
  dateRange: { startDate: string; endDate: string },
): Record<string, unknown> {
  const range = { dateRanges: [dateRange] };

  switch (reportType) {
    case 'overview':
      return {
        ...range,
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
          { name: 'screenPageViews' },
          { name: 'averageSessionDuration' },
          { name: 'bounceRate' },
          { name: 'newUsers' },
        ],
      };

    case 'top_pages':
      return {
        ...range,
        dimensions: [{ name: 'pagePath' }],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
          { name: 'averageSessionDuration' },
        ],
        dimensionFilter: {
          andGroup: {
            expressions: [
              {
                notExpression: {
                  filter: {
                    fieldName: 'pagePath',
                    stringFilter: { matchType: 'EXACT', value: '(not set)' },
                  },
                },
              },
              {
                notExpression: {
                  filter: {
                    fieldName: 'pagePath',
                    stringFilter: { matchType: 'EXACT', value: '' },
                  },
                },
              },
            ],
          },
        },
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 100,
      };

    case 'top_screens':
      return {
        ...range,
        dimensions: [{ name: 'unifiedScreenName' }],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
          { name: 'averageSessionDuration' },
        ],
        dimensionFilter: {
          andGroup: {
            expressions: [
              {
                notExpression: {
                  filter: {
                    fieldName: 'unifiedScreenName',
                    stringFilter: { matchType: 'EXACT', value: '(not set)' },
                  },
                },
              },
              {
                notExpression: {
                  filter: {
                    fieldName: 'unifiedScreenName',
                    stringFilter: { matchType: 'EXACT', value: '' },
                  },
                },
              },
            ],
          },
        },
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 20,
      };

    case 'traffic_sources':
      return {
        ...range,
        dimensions: [{ name: 'sessionSource' }],
        metrics: [
          { name: 'sessions' },
          { name: 'activeUsers' },
          { name: 'bounceRate' },
          { name: 'screenPageViews' },
        ],
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
        limit: 10,
      };

    case 'top_countries':
      return {
        ...range,
        dimensions: [{ name: 'country' }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
        ],
        orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
        limit: 10,
      };

    case 'devices':
      return {
        ...range,
        dimensions: [{ name: 'deviceCategory' }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
        ],
        orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
      };

    case 'peak_hour':
      return {
        ...range,
        dimensions: [{ name: 'hour' }, { name: 'platform' }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
        ],
        orderBys: [{ dimension: { dimensionName: 'hour' } }],
        limit: 200,
      };

    case 'daily_pageviews':
      return {
        ...range,
        dimensions: [{ name: 'date' }, { name: 'platform' }],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
        ],
        orderBys: [{ dimension: { dimensionName: 'date' } }],
        limit: 2000,
      };

    // Igual que daily_pageviews pero agregado por SEMANA ISO directamente en
    // GA4 (dimensión `isoWeek`, formato "YYYYWW"). Necesario porque activeUsers
    // no es sumable entre días: un usuario que vuelve varias veces en la misma
    // semana contaría varias veces si se sumaran sus días por separado (así lo
    // hacía el cliente antes, sobrecontando frente al KPI "Usuarios" real).
    // Aquí es GA4 quien deduplica dentro de cada semana, igual que hace para
    // el rango completo en 'overview'.
    case 'weekly_pageviews':
      return {
        ...range,
        dimensions: [{ name: 'isoWeek' }, { name: 'isoYear' }, { name: 'platform' }],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
        ],
        orderBys: [
          { dimension: { dimensionName: 'isoYear' } },
          { dimension: { dimensionName: 'isoWeek' } },
        ],
        limit: 500,
      };

    case 'platforms':
      return {
        ...range,
        dimensions: [{ name: 'platform' }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
          { name: 'screenPageViews' },
          { name: 'newUsers' },
          { name: 'averageSessionDuration' },
        ],
        orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
      };

    case 'platform_detail':
      return {
        ...range,
        dimensions: [{ name: 'platform' }, { name: 'deviceCategory' }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
        ],
        orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
      };

    case 'top_races':
      return {
        ...range,
        dimensions: [
          { name: 'customEvent:race_id' },
          { name: 'customEvent:race_name' },
        ],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
        ],
        dimensionFilter: {
          filter: {
            fieldName: 'eventName',
            stringFilter: { matchType: 'EXACT', value: 'screen_view' },
          },
        },
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 15,
      };

    case 'top_stages':
      return {
        ...range,
        dimensions: [
          { name: 'customEvent:stage_name' },
          { name: 'customEvent:race_name' },
          { name: 'customEvent:race_day_id' },
        ],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
        ],
        dimensionFilter: {
          andGroup: {
            expressions: [
              {
                filter: {
                  fieldName: 'eventName',
                  stringFilter: { matchType: 'EXACT', value: 'screen_view' },
                },
              },
              // Excluir pantallas sin carrera (Hoy, Buscar, Ajustes, feed…), que de
              // otro modo dominan la tabla bajo (not set). Filtramos por race_day_id,
              // NO por stage_name: las pruebas de un día (clásicas, Campeonatos
              // Nacionales) tienen stage_name vacío pero race_day_id poblado, así que
              // filtrar por stage_name las descartaba injustamente. Con race_day_id
              // entran y se agrupan por su jornada única.
              {
                notExpression: {
                  filter: {
                    fieldName: 'customEvent:race_day_id',
                    stringFilter: { matchType: 'EXACT', value: '(not set)' },
                  },
                },
              },
              {
                notExpression: {
                  filter: {
                    fieldName: 'customEvent:race_day_id',
                    stringFilter: { matchType: 'EXACT', value: '' },
                  },
                },
              },
            ],
          },
        },
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 15,
      };

    default:
      throw new Error(`Tipo de informe no soportado: ${reportType}`);
  }
}

// ── Contenidos de las apps ───────────────────────────────────────
// Ranking único de lo que se ve en las apps. Cada elemento agrupa todas las
// pantallas que le pertenecen para que cuente como un solo contenido:
//   - race:          una carrera de un día con su ficha, inscritos,
//                    clasificación, orden de salida, perfil y mapa (agrupadas
//                    por race_name).
//   - stage:         una etapa de una vuelta por etapas con su jornada,
//                    clasificaciones, orden de salida, perfil y mapa
//                    (agrupadas por race_day_id).
//   - race_info:     la carrera de una vuelta por etapas fuera de sus etapas:
//                    ficha e inscritos. La lista de inscritos es de toda la
//                    carrera y no se reparte entre etapas.
//   - cx_race:       una carrera de ciclocross con todas sus categorías.
//   - cx_tournament: la página de un torneo de ciclocross.
//   - team:          la ficha de un equipo (apps 6.0).
//   - rider:         la ficha de un corredor (apps 6.0).
//   - tab:           una pestaña global: Hoy de ciclocross; Resultados, con sus
//                    secciones Últimos resultados, Ciclocross y Ránking UCI
//                    (la misma pestaña); Fichajes, con su detalle de equipo.
//   - cx_unnamed:    fichas y torneos de ciclocross de apps anteriores a la
//                    5.1.1, que registraban la plantilla de la ruta sin
//                    identidad.
// Cada consulta deduplica los usuarios dentro de su grupo; sumar usuarios de
// pantallas distintas los contaría dos veces.
// Pantallas de una jornada concreta (llevan race_day_id) y de la carrera.
const ROAD_DAY_SCREENS = ['stage_detail', 'results', 'start_order', 'elevation_profile', 'route_map', 'climb_detail'];
const ROAD_RACE_LEVEL_SCREENS = ['race_detail', 'startlist'];
const ROAD_RACE_SCREENS = [...ROAD_RACE_LEVEL_SCREENS, ...ROAD_DAY_SCREENS];

interface AppContentItem {
  kind: 'race' | 'stage' | 'race_info' | 'cx_race' | 'cx_tournament' | 'team' | 'rider' | 'tab' | 'cx_unnamed';
  name: string;
  views: number;
  users: number;
}

function gaNotEmpty(fieldName: string): Record<string, unknown> {
  return {
    andGroup: {
      expressions: ['(not set)', ''].map((value) => ({
        notExpression: { filter: { fieldName, stringFilter: { matchType: 'EXACT', value } } },
      })),
    },
  };
}

function gaAnd(...expressions: Record<string, unknown>[]): Record<string, unknown> {
  return { andGroup: { expressions } };
}

function gaOr(...expressions: Record<string, unknown>[]): Record<string, unknown> {
  return { orGroup: { expressions } };
}

function gaScreenIn(values: string[]): Record<string, unknown> {
  return { filter: { fieldName: 'unifiedScreenName', inListFilter: { values } } };
}

async function buildAppContent(
  accessToken: string,
  propertyId: string,
  dateRange: { startDate: string; endDate: string },
  supabase: SupabaseClient,
): Promise<AppContentItem[]> {
  const metrics = [{ name: 'screenPageViews' }, { name: 'activeUsers' }];
  const orderBys = [{ metric: { metricName: 'screenPageViews' }, desc: true }];

  // Una dimensión personalizada sin registrar en GA4 devuelve 400: la consulta
  // queda vacía y el resto del ranking se conserva.
  // `run` devuelve la consulta sin lanzarla: `runLimited` las ejecuta de cuatro
  // en cuatro, porque todas a la vez superan por sí solas el máximo de
  // peticiones simultáneas de la propiedad.
  const run = (body: Record<string, unknown>, customDimensions: boolean) => async (): Promise<GARow[]> => {
    const res = await gaRunReport(accessToken, propertyId, { dateRanges: [dateRange], metrics, ...body });
    if (!res.ok) {
      if (customDimensions && res.status === 400 && /not a valid dimension|INVALID_ARGUMENT/i.test(res.text)) {
        console.warn(`[ga-analytics] app_content: dimensiones custom no registradas en GA4 (property ${propertyId}).`);
        return [];
      }
      throw new Error(`GA API error ${res.status} (property ${propertyId}): ${res.text.slice(0, 300)}`);
    }
    return (JSON.parse(res.text) as GAReport).rows ?? [];
  };

  const dayFilter = gaAnd(gaScreenIn(ROAD_DAY_SCREENS), gaNotEmpty('customEvent:race_day_id'));
  const noDay = { filter: { fieldName: 'customEvent:race_day_id', inListFilter: { values: ['(not set)', ''] } } };

  const [dayTotals, dayNames, raceTotals, raceInfo, cxRaces, cxTournaments, cyclocross, results, transfers, unnamed,
    roadToday, calendar, roadVideos, cxVideos, roadUpcoming, cxUpcoming, teamsHome, teams, riders] = await runLimited([
    // Usuarios y vistas de cada jornada, deduplicados por race_day_id.
    run({ dimensions: [{ name: 'customEvent:race_day_id' }], dimensionFilter: dayFilter, orderBys, limit: 250 }, true),
    // Nombre de la carrera y de la etapa de cada jornada. El nombre de etapa
    // llega localizado («Etapa 3», «Stage 3»): se conserva el de más vistas.
    run({
      dimensions: [{ name: 'customEvent:race_day_id' }, { name: 'customEvent:race_name' }, { name: 'customEvent:stage_name' }],
      dimensionFilter: dayFilter, orderBys, limit: 1000,
    }, true),
    // Carrera completa (todas sus pantallas), para las pruebas de un día.
    run({
      dimensions: [{ name: 'customEvent:race_name' }],
      dimensionFilter: gaAnd(gaScreenIn(ROAD_RACE_SCREENS), gaNotEmpty('customEvent:race_name')),
      orderBys, limit: 100,
    }, true),
    // Ficha e inscritos de la carrera (más las clasificaciones sin jornada).
    run({
      dimensions: [{ name: 'customEvent:race_name' }],
      dimensionFilter: gaAnd(
        gaNotEmpty('customEvent:race_name'),
        gaOr(gaScreenIn(ROAD_RACE_LEVEL_SCREENS), gaAnd(gaScreenIn(['results']), noDay)),
      ),
      orderBys, limit: 100,
    }, true),
    run({
      dimensions: [{ name: 'customEvent:race_id' }, { name: 'customEvent:race_name' }],
      dimensionFilter: { andGroup: { expressions: [gaScreenIn(['cx_race']), gaNotEmpty('customEvent:race_id')] } },
      orderBys, limit: 100,
    }, true),
    run({
      dimensions: [{ name: 'customEvent:race_id' }, { name: 'customEvent:race_name' }],
      dimensionFilter: { andGroup: { expressions: [gaScreenIn(['cx_tournament']), gaNotEmpty('customEvent:race_id')] } },
      orderBys, limit: 100,
    }, true),
    // Las pestañas globales se consultan sin dimensión: una sola fila con los
    // usuarios deduplicados entre todas las pantallas del grupo.
    run({ dimensionFilter: gaScreenIn(['cyclocross']) }, false),
    run({ dimensionFilter: gaScreenIn(['results_feed', 'results_feed_cx', 'uci_team_ranking', 'season_wins']) }, false),
    run({ dimensionFilter: gaScreenIn(['transfers', 'transfers_team']) }, false),
    run({
      dimensionFilter: {
        orGroup: {
          expressions: ['cx_race/', 'cx_tournament/'].map((value) => ({
            filter: { fieldName: 'unifiedScreenName', stringFilter: { matchType: 'BEGINS_WITH', value } },
          })),
        },
      },
    }, false),
    // Apps 5.2.0: Hoy de carretera (la agenda CX de Hoy es `cyclocross`),
    // Calendario (Mes y Temporada) y la sección Vídeos por disciplina.
    run({ dimensionFilter: gaScreenIn(['today']) }, false),
    run({ dimensionFilter: gaScreenIn(['month', 'season']) }, false),
    run({ dimensionFilter: gaScreenIn(['videos']) }, false),
    run({ dimensionFilter: gaScreenIn(['videos_cx']) }, false),
    // Apps 5.5: Próximas por disciplina (`upcoming` carretera, `upcoming_cx` ciclocross).
    run({ dimensionFilter: gaScreenIn(['upcoming']) }, false),
    run({ dimensionFilter: gaScreenIn(['upcoming_cx']) }, false),
    // Apps 6.0: portada de Equipos y fichas de equipo y de corredor.
    run({ dimensionFilter: gaScreenIn(['teams']) }, false),
    run({
      dimensions: [{ name: 'customEvent:team_id' }, { name: 'customEvent:team_name' }],
      dimensionFilter: gaAnd(gaScreenIn(['team_profile']), gaNotEmpty('customEvent:team_id')),
      orderBys, limit: 100,
    }, true),
    run({
      dimensions: [{ name: 'customEvent:rider_id' }, { name: 'customEvent:rider_name' }],
      dimensionFilter: gaAnd(gaScreenIn(['rider_profile']), gaNotEmpty('customEvent:rider_id')),
      orderBys, limit: 100,
    }, true),
  ], 4);

  const num = (row: GARow, index: number) => Number(row.metricValues[index]?.value ?? 0);
  const items: AppContentItem[] = [];

  // Nombre y etapa de cada jornada. Una carrera con alguna etapa rotulada es
  // una vuelta por etapas; el resto son pruebas de un día.
  const emptyName = (value: string | undefined) => !value || value === '(not set)';
  const days = new Map<string, { race: string; raceTop: number; stage: string; stageTop: number }>();
  for (const row of dayNames) {
    const id = row.dimensionValues?.[0]?.value ?? '';
    const race = row.dimensionValues?.[1]?.value;
    const stage = row.dimensionValues?.[2]?.value;
    const views = num(row, 0);
    const day = days.get(id) ?? { race: '', raceTop: -1, stage: '', stageTop: -1 };
    if (!emptyName(race) && views > day.raceTop) { day.raceTop = views; day.race = race!; }
    if (!emptyName(stage) && views > day.stageTop) { day.stageTop = views; day.stage = stage!; }
    days.set(id, day);
  }
  const stageRaces = new Set<string>();
  for (const day of days.values()) if (day.stage && day.race) stageRaces.add(day.race);

  for (const row of dayTotals) {
    const day = days.get(row.dimensionValues?.[0]?.value ?? '');
    if (!day || !stageRaces.has(day.race)) continue; // las pruebas de un día salen en raceTotals
    items.push({ kind: 'stage', name: `${day.race} · ${normalizeStageLabel(day.stage || 'Jornada')}`, views: num(row, 0), users: num(row, 1) });
  }
  for (const row of raceTotals) {
    const race = row.dimensionValues?.[0]?.value ?? '';
    if (!stageRaces.has(race)) items.push({ kind: 'race', name: race, views: num(row, 0), users: num(row, 1) });
  }
  for (const row of raceInfo) {
    const race = row.dimensionValues?.[0]?.value ?? '';
    if (stageRaces.has(race)) items.push({ kind: 'race_info', name: race, views: num(row, 0), users: num(row, 1) });
  }

  // Si aparecen fichas de equipo, distinguimos los 6 femeninos con homónimo masculino.
  const repeatedFemaleTeamIds = teams.length
    ? (await fetchTeamIndex(supabase)).repeatedFemaleTeamIds
    : new Set<string>();

  // Ciclocross: se agrupa por identificador, porque el nombre del torneo llega
  // localizado y un mismo torneo aparecería dos veces (castellano e inglés).
  // Equipos y corredores se agrupan igual, por si cambia su denominación.
  const byId = (rows: GARow[], kind: 'cx_race' | 'cx_tournament' | 'team' | 'rider') => {
    const groups = new Map<string, { name: string; top: number; views: number; users: number }>();
    for (const row of rows) {
      const id = row.dimensionValues?.[0]?.value ?? '';
      const views = num(row, 0);
      const group = groups.get(id) ?? { name: '', top: -1, views: 0, users: 0 };
      group.views += views;
      group.users += num(row, 1);
      if (views > group.top) { group.top = views; group.name = row.dimensionValues?.[1]?.value ?? ''; }
      groups.set(id, group);
    }
    for (const [id, group] of groups.entries()) {
      const name = kind === 'team'
        ? formatTeamLabel(group.name, repeatedFemaleTeamIds.has(id))
        : group.name;
      items.push({ kind, name, views: group.views, users: group.users });
    }
  };
  byId(cxRaces, 'cx_race');
  byId(cxTournaments, 'cx_tournament');
  byId(teams, 'team');
  byId(riders, 'rider');

  const tabs: [string, GARow[]][] = [
    ['Próximas de carretera', roadUpcoming], ['Próximas de ciclocross', cxUpcoming],
    ['Hoy de carretera', roadToday], ['Hoy de ciclocross', cyclocross], ['Resultados', results],
    ['Vídeos de carretera', roadVideos], ['Vídeos de ciclocross', cxVideos], ['Fichajes', transfers], ['Equipos', teamsHome], ['Calendario', calendar],
  ];
  for (const [name, rows] of tabs) {
    if (rows[0]) items.push({ kind: 'tab', name, views: num(rows[0], 0), users: num(rows[0], 1) });
  }
  if (unnamed[0]) {
    items.push({
      kind: 'cx_unnamed',
      name: 'Fichas y torneos de ciclocross sin nombre (apps anteriores a la 5.1.1)',
      views: num(unnamed[0], 0),
      users: num(unnamed[0], 1),
    });
  }

  return items
    .filter((item) => item.views > 0 && item.name)
    .sort((a, b) => b.views - a.views)
    .slice(0, 50);
}

// ── Parte de las visitas web que GA4 registra ────────────────────
// Desde el 2026-10-22 la web solo envía datos a GA4 si el visitante acepta la
// analítica. Search Console cuenta los clics desde Google sin depender de esa
// elección. El informe compara, en la misma ventana, las sesiones orgánicas de
// Google en GA4 con los clics de Search Console, y divide ese cociente por el
// que había con la autoaceptación del aviso (CAPTURE_BASELINE). El resultado
// es la parte de las visitas que GA4 registra, medida en quien llega desde
// Google; el panel la aplica a toda la web.
const GSC_SITE = 'sc-domain:calendariociclismo.app';
const CONSENT_START = '2026-10-22';
// Sesiones orgánicas de Google en GA4 por clic en Search Console con el aviso
// autoaceptado a los 10 s: 9.563 sesiones y 11.513 clics entre el 27-07 y el
// 23-08-2026 (0,74) y entre el 17-09 y el 20-10-2026 (0,89). Un clic no
// equivale a una sesión: varios clics caben en una sesión y hay visitas que
// se van antes de los 10 s. Para recalcularla, pedir este informe con esos
// rangos: al ser anteriores a CONSENT_START devuelve los dos datos sin tasa.
const CAPTURE_BASELINE = 0.83;
// Search Console publica los datos definitivos con dos o tres días de retraso.
const GSC_LAG_DAYS = 3;
const CAPTURE_MIN_DAYS = 28;
const CAPTURE_MIN_CLICKS = 200;

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Convierte las fechas relativas de GA4 («today», «yesterday», «NdaysAgo») en
// una fecha ISO: Search Console solo admite fechas absolutas.
function resolveGaDate(value: string, today: string): string {
  if (value === 'today') return today;
  if (value === 'yesterday') return addDays(today, -1);
  const relative = /^(\d+)daysAgo$/.exec(value);
  if (relative) return addDays(today, -Number(relative[1]));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`Fecha no válida: ${value}`);
  return value;
}

async function buildWebCapture(
  accessToken: string,
  webPropertyId: string,
  dateRange: { startDate: string; endDate: string },
): Promise<Record<string, unknown>> {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
  const rangeStart = resolveGaDate(dateRange.startDate, today);
  const rangeEnd = resolveGaDate(dateRange.endDate, today);
  // Tres casos respecto a CONSENT_START:
  // - Todo el rango es posterior (ok): la tasa vale para totales y barras.
  // - El rango empieza antes y termina en o después (partial): la tasa se mide
  //   desde CONSENT_START y el panel la aplica solo a las barras de ese tramo.
  // - Todo el rango es anterior (not_comparable): se devuelven los datos sin tasa.
  const comparable = rangeStart >= CONSENT_START;
  const partial = !comparable && rangeEnd >= CONSENT_START;

  const lastPublished = addDays(today, -GSC_LAG_DAYS);
  const endDate = rangeEnd < lastPublished ? rangeEnd : lastPublished;
  let startDate = partial ? CONSENT_START : rangeStart;
  if (comparable || partial) {
    // Los rangos cortos o recientes se amplían hacia atrás hasta 28 días para
    // que el cociente no dependa de unas decenas de clics.
    const minStart = addDays(endDate, -(CAPTURE_MIN_DAYS - 1));
    if (minStart < startDate) startDate = minStart;
    if (startDate < CONSENT_START) startDate = CONSENT_START;
  }
  if (startDate > endDate) return { status: 'insufficient', startDate, endDate, clicks: 0, googleSessions: 0 };

  const exact = (fieldName: string, value: string) => ({ filter: { fieldName, stringFilter: { matchType: 'EXACT', value } } });
  const [gaRes, gscRes] = await Promise.all([
    gaRunReport(accessToken, webPropertyId, {
      dateRanges: [{ startDate, endDate }],
      metrics: [{ name: 'sessions' }],
      dimensionFilter: gaAnd(exact('sessionSource', 'google'), exact('sessionMedium', 'organic')),
    }),
    fetch(
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`,
      {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate, endDate, type: 'web' }),
      },
    ),
  ]);
  if (!gaRes.ok) throw new Error(`GA API error ${gaRes.status} (property ${webPropertyId}): ${gaRes.text.slice(0, 300)}`);
  if (!gscRes.ok) throw new Error(`Search Console API error ${gscRes.status}: ${(await gscRes.text()).slice(0, 300)}`);

  const googleSessions = Number((JSON.parse(gaRes.text) as GAReport).rows?.[0]?.metricValues[0]?.value ?? 0);
  const clicks = Number(((await gscRes.json()) as { rows?: { clicks?: number }[] }).rows?.[0]?.clicks ?? 0);
  const base = { startDate, endDate, clicks, googleSessions, baseline: CAPTURE_BASELINE, consentStart: CONSENT_START };
  if (!comparable && !partial) return { status: 'not_comparable', ...base };
  if (clicks < CAPTURE_MIN_CLICKS) return { status: 'insufficient', ...base };
  return {
    status: comparable ? 'ok' : 'partial',
    ...base,
    rate: Math.min(1, googleSessions / clicks / CAPTURE_BASELINE),
  };
}

// ── Main handler ─────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  // Este único endpoint público devuelve solo tres agregados redondeados para
  // la web de portfolio (danisanchez.dev). El resto de informes sigue
  // protegido por sesión.
  const isPortfolioStats = req.method === 'GET'
    && new URL(req.url).searchParams.get('report') === 'portfolio_stats';

  if (!isPortfolioStats && req.method !== 'POST') {
    return jsonRes({ error: 'Método no soportado' }, 405);
  }

  // Auth check: todos los informes salvo portfolio_stats.
  let authSupabase: SupabaseClient | null = null;
  if (!isPortfolioStats) {
    const auth = await verifyAuth(req);
    if (auth.status === 401) return jsonRes({ error: 'No autorizado' }, 401);
    if (auth.status === 403) return jsonRes({ error: 'La operación requiere permisos de administración' }, 403);
    authSupabase = auth.supabase;
  }

  const GA_PROPERTY_ID           = Deno.env.get('GA_PROPERTY_ID');
  const GA_APP_PROPERTY_ID       = Deno.env.get('GA_APP_PROPERTY_ID');
  const GA_SERVICE_ACCOUNT_EMAIL = Deno.env.get('GA_SERVICE_ACCOUNT_EMAIL');
  const GA_PRIVATE_KEY           = Deno.env.get('GA_PRIVATE_KEY');

  if (!GA_PROPERTY_ID || !GA_SERVICE_ACCOUNT_EMAIL || !GA_PRIVATE_KEY || (isPortfolioStats && !GA_APP_PROPERTY_ID)) {
    return jsonRes({ error: 'Variables de entorno de Google Analytics no configuradas' }, 500);
  }

  if (isPortfolioStats) {
    // Debe coincidir con el filtro "Desde inicio web" del panel de métricas.
    const startDate = '2026-04-06';
    const endDate = 'today';
    // Redondeo SIEMPRE a la baja: la web muestra las cifras con sufijo "+",
    // así que redondear al múltiplo más cercano (Math.round) podía publicar
    // más de lo real — 349.408 vistas se anunciaban como "360.000+".
    const floorTo = (value: number, step: number) => Math.floor(value / step) * step;

    try {
      const accessToken = await getGoogleAccessToken(GA_SERVICE_ACCOUNT_EMAIL, GA_PRIVATE_KEY);
      const fetchPublicReport = async (propertyId: string, report: ReportType): Promise<GAReport> => {
        const res = await gaRunReport(accessToken, propertyId, buildReportBody(report, { startDate, endDate }));
        if (!res.ok) throw new Error(`GA API error ${res.status}`);
        return JSON.parse(res.text);
      };

      // Dos llamadas bastan: 'overview' da los totales de la web y 'platforms'
      // los de las apps ya desglosados por plataforma, así que de ahí salen
      // tanto el total móvil como la cifra de iOS/Android por separado.
      // La cifra debe cuadrar con el panel de métricas: si difiere, lo primero
      // que hay que comparar es el rango de fechas de ambos (ver `startDate`
      // arriba), no el cálculo — un día de desfase ya movía el total en unas
      // 10.600 páginas vistas.
      const [webOverview, appPlatforms] = await Promise.all([
        fetchPublicReport(GA_PROPERTY_ID, 'overview'),
        fetchPublicReport(GA_APP_PROPERTY_ID!, 'platforms'),
      ]);

      // Orden de métricas en 'overview': 0 activeUsers · 2 screenPageViews.
      const webMetrics = webOverview.rows?.[0]?.metricValues ?? [];
      const webUsers = Number(webMetrics[0]?.value ?? 0);
      const webPageViews = Number(webMetrics[2]?.value ?? 0);

      // En 'platforms': 0 activeUsers · 2 screenPageViews, por plataforma.
      const appRows = (appPlatforms.rows ?? [])
        .filter((row) => ['IOS', 'ANDROID'].includes((row.dimensionValues?.[0]?.value ?? '').toUpperCase()));
      // Usuarios activos en las apps nativas (no descargas de la store).
      const appUsers = appRows.reduce((total, row) => total + Number(row.metricValues[0]?.value ?? 0), 0);
      const appPageViews = appRows.reduce((total, row) => total + Number(row.metricValues[2]?.value ?? 0), 0);

      const totalUsers = webUsers + appUsers;
      const totalPageViews = webPageViews + appPageViews;

      return jsonRes(
        {
          users: floorTo(totalUsers, 1000),
          pageViews: floorTo(totalPageViews, 10000),
          appDownloads: floorTo(appUsers, 100),
        },
        200,
        { 'Cache-Control': 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400' },
      );
    } catch (err) {
      return jsonRes({ error: `Error interno: ${(err as Error).message}` }, 500);
    }
  }

  let body: { report: ReportType; startDate?: string; endDate?: string };
  try {
    body = await req.json();
  } catch {
    return jsonRes({ error: 'JSON inválido' }, 400);
  }

  const reportType = body.report;
  if (!reportType) {
    return jsonRes({ error: 'Falta el campo "report"' }, 400);
  }

  // IDs de propiedades a consultar.
  //   top_screens, top_races, top_stages, app_content: solo la propiedad de apps
  //                                        (usan dimensiones específicas de
  //                                        eventos móviles).
  //   top_pages, web_content:              solo la propiedad web.
  //   resto:                              ambas propiedades, fusionando resultados.
  let propertyIds: string[];
  if (['top_screens', 'top_races', 'top_stages', 'app_content'].includes(reportType)) {
    if (!GA_APP_PROPERTY_ID) {
      return jsonRes({ ok: true, report: reportType, data: { rows: [], rowCount: 0 } }, 200);
    }
    propertyIds = [GA_APP_PROPERTY_ID];
  } else if (reportType === 'top_pages' || reportType === 'web_content') {
    propertyIds = [GA_PROPERTY_ID];
  } else {
    propertyIds = [GA_PROPERTY_ID];
    if (GA_APP_PROPERTY_ID && GA_APP_PROPERTY_ID !== GA_PROPERTY_ID) {
      propertyIds.push(GA_APP_PROPERTY_ID);
    }
  }

  // Default: last 30 days
  const startDate = body.startDate || '30daysAgo';
  const endDate   = body.endDate   || 'today';

  // Parte de las visitas web que GA4 registra (ver buildWebCapture). Solo la
  // propiedad web, y un token con permiso de lectura de Search Console.
  if (reportType === 'web_capture') {
    try {
      const accessToken = await getGoogleAccessToken(GA_SERVICE_ACCOUNT_EMAIL, GA_PRIVATE_KEY, `${GA_SCOPE} ${GSC_SCOPE}`);
      const data = await buildWebCapture(accessToken, GA_PROPERTY_ID, { startDate, endDate });
      return jsonRes({ ok: true, report: reportType, data }, 200);
    } catch (err) {
      return jsonRes({ error: `Error interno: ${(err as Error).message}` }, 500);
    }
  }

  // Contenidos de las apps: varias consultas agregadas en una respuesta ya
  // clasificada (ver buildAppContent).
  if (reportType === 'app_content') {
    try {
      const accessToken = await getGoogleAccessToken(GA_SERVICE_ACCOUNT_EMAIL, GA_PRIVATE_KEY);
      const items = await buildAppContent(accessToken, propertyIds[0], { startDate, endDate }, authSupabase!);
      return jsonRes({ ok: true, report: reportType, data: { items } }, 200);
    } catch (err) {
      return jsonRes({ error: `Error interno: ${(err as Error).message}` }, 500);
    }
  }

  // Contenidos de la web: rutas normalizadas y agrupadas con nombres y tipos
  // equiparables a los de las apps (ver buildWebContent).
  if (reportType === 'web_content') {
    try {
      const accessToken = await getGoogleAccessToken(GA_SERVICE_ACCOUNT_EMAIL, GA_PRIVATE_KEY);
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
      const resolvedDates = {
        startIso: resolveGaDate(startDate, today),
        endIso: resolveGaDate(endDate, today),
      };
      const items = await buildWebContent(
        (reportBody) => gaRunReport(accessToken, GA_PROPERTY_ID, reportBody),
        runLimited,
        authSupabase!,
        { startDate, endDate },
        resolvedDates,
      );
      return jsonRes({ ok: true, report: reportType, data: { items } }, 200);
    } catch (err) {
      return jsonRes({ error: `Error interno: ${(err as Error).message}` }, 500);
    }
  }

  try {
    const accessToken = await getGoogleAccessToken(GA_SERVICE_ACCOUNT_EMAIL, GA_PRIVATE_KEY);

    const reportBody = buildReportBody(reportType, { startDate, endDate });
    const primaryPropertyId = propertyIds[0];

    // Reportes que dependen de dimensiones personalizadas (`customEvent:*`).
    // Si la dimensión aún no está registrada en GA4 Admin → Custom Definitions,
    // la API devuelve 400 INVALID_ARGUMENT. En ese caso degradamos a "sin datos"
    // en lugar de tumbar la petición.
    const usesCustomDimensions = reportType === 'top_races' || reportType === 'top_stages';

    const fetchReport = async (propId: string): Promise<GAReport | null> => {
      const res = await gaRunReport(accessToken, propId, reportBody);
      if (!res.ok) {
        const errText = res.text;
        // Si es la propiedad secundaria, no romper la petición entera.
        if (propId !== primaryPropertyId) {
          console.warn(`[ga-analytics] propiedad ${propId} falló (${res.status}), usando solo la principal: ${errText.slice(0, 200)}`);
          return null;
        }
        // Custom dimensions sin registrar en GA4 → devolver reporte vacío.
        if (usesCustomDimensions && res.status === 400 && /not a valid dimension|INVALID_ARGUMENT/i.test(errText)) {
          console.warn(`[ga-analytics] ${reportType}: dimensiones custom no registradas en GA4 (property ${propId}). Devolviendo vacío.`);
          return { rows: [], rowCount: 0 };
        }
        throw new Error(`GA API error ${res.status} (property ${propId}): ${errText.slice(0, 300)}`);
      }
      return JSON.parse(res.text);
    };

    const results = await Promise.all(propertyIds.map(fetchReport));
    const [primary, secondary] = results;
    if (!primary) throw new Error('La propiedad principal no devolvió datos');
    const gaData = secondary ? mergeGAReports(primary, secondary) : primary;

    // El merge puede superar el limit (cada propiedad devuelve N filas con
    // fuentes distintas). Recortamos el resultado final al límite configurado.
    const POST_MERGE_LIMITS: Partial<Record<ReportType, number>> = {
      top_pages:       15,
      top_screens:     20,
      traffic_sources: 10,
      top_countries:   10,
      top_races:       15,
      top_stages:      15,
    };
    const rowLimit = POST_MERGE_LIMITS[reportType];
    if (rowLimit && gaData.rows && gaData.rows.length > rowLimit) {
      gaData.rows = gaData.rows.slice(0, rowLimit);
      gaData.rowCount = rowLimit;
    }

    return jsonRes({ ok: true, report: reportType, data: gaData }, 200);
  } catch (err) {
    return jsonRes({ error: `Error interno: ${(err as Error).message}` }, 500);
  }
});

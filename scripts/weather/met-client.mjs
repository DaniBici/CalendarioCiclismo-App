// Cliente de MET Norway (Locationforecast 2.0, producto `complete`).
// Condiciones: https://api.met.no/doc/TermsOfService. Una petición por ubicación, coordenadas con
// 4 decimales como máximo, If-Modified-Since, sin repetir antes de Expires y User-Agent con contacto.
// Datos: «Data from MET Norway» (NLOD 2.0 y CC BY 4.0); atribución en la interfaz.

const BASE = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const KMH_PER_MS = 3.6;
export const RETRY_DELAYS_MS = [30_000, 120_000, 480_000];

// El correo vive en la variable MET_CONTACT del entorno del servicio (/etc/calendario-ciclismo/weather.env),
// nunca en el repositorio. Sin la variable, el identificador queda solo con la URL.
export function userAgent(env = process.env) {
  const contact = String(env.MET_CONTACT || '').trim();
  const base = 'calendariociclismo-bot/1.0 (+https://calendariociclismo.app';
  if (!contact) return `${base})`;
  if (!/^[^\s<>;()]+@[^\s<>;()]+$/.test(contact)) throw new Error('MET_CONTACT no es un correo válido');
  return `${base}; contacto: ${contact})`;
}

export function roundCoord(value) {
  return Number(Number(value).toFixed(4));
}

const round1 = n => Math.round(n * 10) / 10;

// Serie normalizada: un elemento por paso de MET. stepHours es 1 mientras MET da `next_1_hours`
// y 6 después; el símbolo y la lluvia son los de ese paso. Viento en km/h.
export function normalizeForecast(json) {
  const props = json?.properties;
  if (!props?.timeseries?.length) throw new Error('Respuesta de MET sin timeseries');
  const series = props.timeseries.map(entry => {
    const d = entry.data;
    const det = d.instant.details;
    const one = d.next_1_hours, six = d.next_6_hours;
    const step = one ? 1 : 6;
    const block = one || six;
    return {
      timeUtc: entry.time,
      stepHours: step,
      tempC: det.air_temperature,
      windKmh: round1(det.wind_speed * KMH_PER_MS),
      windFromDeg: det.wind_from_direction,
      symbol: block?.summary?.symbol_code ?? null,
      precipMm: block?.details?.precipitation_amount ?? null,
    };
  });
  return { issuedAt: props.meta?.updated_at ?? null, series };
}

export function createMetClient({ env = process.env, fetchImpl = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)), minGapMs = 1000, now = () => Date.now(), random = Math.random } = {}) {
  const ua = userAgent(env);
  let last = 0;
  let requests = 0;
  // cache: { lastModified, expires (ms), json } de la respuesta anterior de la misma ubicación.
  async function fetchForecast({ lat, lon, altitude }, cache = null) {
    if (cache?.expires && cache.expires > now()) return { status: 'fresh', ...cache, requested: false };
    const url = new URL(BASE);
    url.searchParams.set('lat', roundCoord(lat));
    url.searchParams.set('lon', roundCoord(lon));
    if (Number.isFinite(altitude)) url.searchParams.set('altitude', String(Math.round(altitude)));
    const headers = { 'User-Agent': ua, 'Accept-Encoding': 'gzip' };
    if (cache?.lastModified) headers['If-Modified-Since'] = cache.lastModified;
    for (let attempt = 0; ; attempt++) {
      const wait = minGapMs - (now() - last);
      if (wait > 0) await sleep(wait);
      last = now();
      requests++;
      let res;
      try { res = await fetchImpl(url, { headers }); } catch (error) { res = { status: 0, error }; }
      if (res.status === 200 || res.status === 203) {
        const expires = Date.parse(res.headers.get('expires') || '') || 0;
        return {
          status: res.status === 203 ? 'deprecated' : 'ok', requested: true,
          lastModified: res.headers.get('last-modified'), expires, json: await res.json(),
        };
      }
      if (res.status === 304 && cache) {
        const expires = Date.parse(res.headers.get('expires') || '') || cache.expires || 0;
        return { status: 'not_modified', requested: true, lastModified: cache.lastModified, expires, json: cache.json };
      }
      const retryable = res.status === 0 || res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) throw new Error(`MET respondió ${res.status || 'sin respuesta'}`);
      await sleep(RETRY_DELAYS_MS[attempt] * (0.8 + random() * 0.4));
    }
  }
  return { fetchForecast, get requests() { return requests; }, userAgent: ua };
}

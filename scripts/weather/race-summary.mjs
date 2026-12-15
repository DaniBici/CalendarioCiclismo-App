// Valor único de la tarjeta Horario (docs/plans/meteorologia-en-carrera.md, cuarta ronda, C4):
// temperatura media, viento (dirección por media vectorial, velocidad media) e icono más
// desfavorable de la ventana entre la hora de salida y la de llegada. Funciones puras sobre las
// series normalizadas de met-client.mjs. Horas en UTC.
import { createHash } from 'node:crypto';

const HOUR = 3_600_000;
const RAD = Math.PI / 180;

// Categorías de símbolo de MET, de más a menos desfavorable.
export const ICON_ORDER = ['thunder', 'snow', 'sleet', 'heavyrain', 'rain', 'showers', 'drizzle', 'fog', 'cloudy', 'partlycloudy', 'clear'];

export function iconCategory(symbol) {
  const s = String(symbol || '').replace(/_(day|night|polartwilight)$/, '');
  if (s.includes('thunder')) return 'thunder';
  if (s.includes('sleet')) return 'sleet';
  if (s.includes('snow')) return 'snow';
  if (s.includes('showers')) return 'showers';
  if (s === 'heavyrain') return 'heavyrain';
  if (s === 'rain') return 'rain';
  if (s === 'lightrain') return 'drizzle';
  if (s === 'fog') return 'fog';
  if (s === 'cloudy') return 'cloudy';
  if (s === 'partlycloudy') return 'partlycloudy';
  if (s === 'fair' || s === 'clearsky') return 'clear';
  return null;
}

const rank = c => ICON_ORDER.indexOf(c);
const t = e => Date.parse(e.timeUtc);

// Paso que contiene la hora: el último con inicio <= hora (con un margen de una hora antes de la serie).
function stepAt(series, ms) {
  if (!series?.length || ms < t(series[0]) - HOUR) return null;
  let found = null;
  for (const e of series) { if (t(e) <= ms) found = e; else break; }
  const e = found ?? series[0];
  return ms < t(e) + e.stepHours * HOUR || e === series.at(-1) && ms < t(e) + 6 * HOUR ? e : null;
}

// Temperatura y viento interpolados entre los dos pasos que rodean la hora (viento por componentes).
export function valueAt(series, ms) {
  const e = stepAt(series, ms);
  if (!e) return null;
  const i = series.indexOf(e);
  const a = e, b = series[i + 1] ?? e;
  const k = a === b ? 0 : Math.min(1, Math.max(0, (ms - t(a)) / (t(b) - t(a))));
  const u = x => -x.windKmh * Math.sin(x.windFromDeg * RAD), v = x => -x.windKmh * Math.cos(x.windFromDeg * RAD);
  const U = u(a) + (u(b) - u(a)) * k, V = v(a) + (v(b) - v(a)) * k;
  return {
    tempC: a.tempC + (b.tempC - a.tempC) * k,
    windKmh: Math.hypot(U, V),
    windFromDeg: ((Math.atan2(-U, -V) / RAD) + 360) % 360,
    entry: e,
  };
}

function worstIcon(startSeries, finishSeries, startMs, finishMs) {
  const hourly = [];
  const mid = startMs + (finishMs - startMs) / 2;
  const pick = (series, from, to) => series.filter(e => e.stepHours === 1 && t(e) + HOUR > from && t(e) <= to);
  hourly.push(...pick(startSeries, startMs, Math.min(mid, finishMs)));
  hourly.push(...pick(finishSeries, Math.max(mid, startMs), finishMs).filter(e => !hourly.includes(e) && !hourly.some(h => h.timeUtc === e.timeUtc)));
  if (!hourly.length) {
    // Pasos de 6 horas: el símbolo del paso que contiene cada hora; cada uno dura más de 2 horas.
    const cands = [stepAt(startSeries, startMs), stepAt(finishSeries, finishMs)].filter(Boolean);
    return cands.length ? cands.map(e => ({ cat: iconCategory(e.symbol), symbol: e.symbol })).filter(x => x.cat).sort((p, q) => rank(p.cat) - rank(q.cat))[0] ?? null : null;
  }
  hourly.sort((p, q) => t(p) - t(q));
  const items = hourly.map(e => ({ cat: iconCategory(e.symbol), symbol: e.symbol })).filter(x => x.cat);
  const qualifying = [];
  for (let i = 0; i < items.length; i++) {
    if (items[i].cat === 'thunder' || (items[i + 1]?.cat === items[i].cat)) qualifying.push(items[i]);
    else if (i > 0 && items[i - 1].cat === items[i].cat) qualifying.push(items[i]);
  }
  const pool = qualifying.length ? qualifying : items;
  return pool.sort((p, q) => rank(p.cat) - rank(q.cat))[0] ?? null;
}

// Media vectorial de dos vientos: dirección de la suma de los vectores y velocidad aritmética media.
function meanWind(a, b) {
  const comp = x => [-x.windKmh * Math.sin(x.windFromDeg * RAD), -x.windKmh * Math.cos(x.windFromDeg * RAD)];
  const [ua, va] = comp(a), [ub, vb] = comp(b);
  const U = ua + ub, V = va + vb;
  const dir = Math.hypot(U, V) < 0.5 ? (a.windKmh >= b.windKmh ? a : b).windFromDeg : ((Math.atan2(-U, -V) / RAD) + 360) % 360;
  return { windFromDeg: Math.round(dir) % 360, windKmh: Math.round((a.windKmh + b.windKmh) / 2) };
}

// startUtc/finishUtc: horas ya decididas (ISO). Devuelve null si falta cobertura de la previsión.
export function summarizeRace({ startUtc, finishUtc = null, startSeries, finishSeries = startSeries }) {
  const sMs = Date.parse(startUtc);
  const fMs = finishUtc ? Date.parse(finishUtc) : sMs;
  const a = valueAt(startSeries, sMs), b = valueAt(finishSeries, fMs);
  if (!a || !b) return null;
  const wind = meanWind(a, b);
  const icon = worstIcon(startSeries, finishSeries, sMs, fMs) ?? { cat: iconCategory(a.entry.symbol), symbol: a.entry.symbol };
  return {
    v: 1,
    icon: icon.cat,
    symbol: icon.symbol,
    tempC: Math.round((a.tempC + b.tempC) / 2),
    ...wind,
    approx: a.entry.stepHours !== 1 || b.entry.stepHours !== 1,
    startUtc: new Date(sMs).toISOString(),
    finishUtc: new Date(fMs).toISOString(),
  };
}

// Hora local HH:MM de un día en una zona IANA, en UTC.
export function localToUtc(dateKey, hhmm, timeZone) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(guess)).map(p => [p.type, Number(p.value)]));
  const asLocal = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return new Date(guess - (asLocal - guess)).toISOString();
}

export function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 32);
}

// Escritura idempotente: solo toca la fila si cambia el resumen o la capa del mapa (responseDigest).
// Una fila 'final' no se vuelve a escribir. `query` es la función de un cliente de pg.
// segments y points: capa del «Mapa del tiempo» (route-weather.mjs), null sin GPX o sin previsión horaria.
export async function writeRaceWeather(query, { raceDayId = null, cxRaceId = null, summary, segments = null, points = null, windowStartUtc, windowEndUtc, forecastIssuedAt, inputDigest, status = 'forecast', fetchedAt = new Date().toISOString() }) {
  const idCol = raceDayId ? '"raceDayId"' : '"cxRaceId"';
  const id = raceDayId || cxRaceId;
  const responseDigest = digest({ summary, segments, points, windowStartUtc, windowEndUtc, status });
  const { rows } = await query(`SELECT "responseDigest", status FROM public.race_weather WHERE ${idCol} = $1`, [id]);
  if (rows[0]?.status === 'final' || rows[0]?.responseDigest === responseDigest) return 'unchanged';
  await query(`INSERT INTO public.race_weather (${idCol}, "windowStartUtc", "windowEndUtc", status, summary, "forecastIssuedAt", "inputDigest", "responseDigest", "fetchedAt", segments, points)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (${idCol}) WHERE ${idCol} IS NOT NULL DO UPDATE SET "windowStartUtc" = EXCLUDED."windowStartUtc", "windowEndUtc" = EXCLUDED."windowEndUtc",
      status = EXCLUDED.status, summary = EXCLUDED.summary, "forecastIssuedAt" = EXCLUDED."forecastIssuedAt", "inputDigest" = EXCLUDED."inputDigest",
      "responseDigest" = EXCLUDED."responseDigest", "fetchedAt" = EXCLUDED."fetchedAt", segments = EXCLUDED.segments,
      points = EXCLUDED.points, "updatedAt" = now()`,
  [id, windowStartUtc, windowEndUtc, status, JSON.stringify(summary), forecastIssuedAt, inputDigest, responseDigest, fetchedAt,
    segments && JSON.stringify(segments), points && JSON.stringify(points)]);
  return rows[0] ? 'updated' : 'inserted';
}

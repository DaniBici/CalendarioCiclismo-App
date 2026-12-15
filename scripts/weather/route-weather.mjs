// Previsión sobre el trazado para el «Mapa del tiempo» (fase 2). Diseño: docs/plans/meteorologia-en-carrera.md
// (rondas tercera a quinta); contrato de race_weather.segments y points: docs/memory/meteorologia.md.
//
// Funciones puras salvo `getSeries`, que entrega la serie normalizada de MET de una ubicación. El VPS
// calcula franjas, flechas y marcadores con sus coordenadas; los clientes solo los dibujan.
//
// - Traza remuestreada cada 100 m; km oficial = km del GPX escalado a distanceKm.
// - Hora de paso: interpolación lineal por km entre las horas de la guía de Puntos clave
//   (js/simplified-guide.js), como en la web y las apps. Contrarreloj: ventana de la primera salida a la
//   última llegada.
// - Viento de cada muestra: el del punto de previsión más cercano a su hora de paso. Puntos de previsión
//   cada 10 km más salida y meta, uno por celda de 0,05°, como mucho 25.
// - Índice I = L * (1 + T / 45) con guiñada aparente de al menos 25°, suavizado con una media de 2,5 km;
//   clases 15, 25 y 35; sin franja en pendientes de más del 4 % ni en contrarreloj.
// - Pasos repetidos: una muestra a 30 m o menos de un paso posterior (sin considerar el sentido) cede su
//   dato al último paso; no lleva franja, flecha ni marcador.
import { buildSimplifiedGuide } from '../../js/simplified-guide.js';
import { valueAt } from './race-summary.mjs';

export const VREF_KMH = 45;
export const MIN_YAW_DEG = 25;
export const CLASS_THRESHOLDS = [15, 25, 35];
export const SAME_PLACE_M = 30;

const STEP_KM = 0.1;
const GAP_KM = 1;
const HALF_CHORD = 5; // muestras a cada lado: cuerda de 1 km para el rumbo y la pendiente
const SMOOTH_HALF = 12; // media móvil de 2,5 km
const MAX_GRADE = 0.04;
const FORECAST_EVERY_KM = 10;
const FORECAST_CELL_DEG = 0.05;
const MAX_FORECAST_POINTS = 25;
const SIMPLIFY_M = 15;
const RAD = Math.PI / 180;

const round = (n, d) => { const f = 10 ** d; return Math.round(n * f) / f; };

export function haversineM(a, b) {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

// Puntos del GPX en orden, con km acumulado y corte (`brk`) entre <trkseg> o tras un salto de más de 1 km.
export function parseGpxTrack(xml) {
  const pts = [];
  const re = /<(trkseg)\b[^>]*>|<trkpt\b([^>]*?)(\/?)>/g;
  let m, newSeg = true;
  while ((m = re.exec(xml))) {
    if (m[1]) { newSeg = true; continue; }
    const lat = Number(/\blat="([^"]+)"/.exec(m[2])?.[1]);
    const lon = Number(/\blon="([^"]+)"/.exec(m[2])?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    let ele = null;
    if (!m[3]) {
      const body = xml.slice(re.lastIndex, xml.indexOf('</trkpt>', re.lastIndex));
      const e = /<ele>\s*([^<\s]+)\s*<\/ele>/.exec(body);
      if (e && Number.isFinite(Number(e[1]))) ele = Number(e[1]);
    }
    const prev = pts.at(-1);
    const d = prev ? haversineM(prev, { lat, lon }) / 1000 : 0;
    pts.push({ lat, lon, ele, km: (prev?.km ?? 0) + d, brk: !!prev && (newSeg || d > GAP_KM) });
    newSeg = false;
  }
  return pts;
}

// Muestras cada 100 m de GPX. `gap`: la muestra cae en un salto (no se dibuja ni da rumbo).
function resample(pts) {
  const out = [];
  const total = pts.at(-1).km;
  let j = 1;
  for (let k = 0; k <= total + 1e-9; k = round(k + STEP_KM, 6)) {
    while (j < pts.length - 1 && pts[j].km < k) j++;
    const a = pts[j - 1], b = pts[j];
    const f = b.km > a.km ? Math.min(1, Math.max(0, (k - a.km) / (b.km - a.km))) : 0;
    out.push({
      lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f,
      ele: a.ele != null && b.ele != null ? a.ele + (b.ele - a.ele) * f : null,
      gkm: k, gap: b.brk && f > 0 && f < 1, seg: 0,
    });
  }
  const last = pts.at(-1);
  if (out.at(-1).gkm < total - 1e-6) out.push({ lat: last.lat, lon: last.lon, ele: last.ele, gkm: total, gap: false, seg: 0 });
  // Tramo continuo de cada muestra: un salto o un <trkseg> nuevo cambia de tramo.
  const breaks = pts.filter(p => p.brk).map(p => p.km);
  let seg = 0, b = 0;
  for (let i = 1; i < out.length; i++) {
    let crossed = false;
    while (b < breaks.length && breaks[b] <= out[i].gkm) { if (breaks[b] > out[i - 1].gkm) crossed = true; b++; }
    if (crossed || out[i].gap) seg++;
    out[i].seg = seg;
  }
  return out;
}

function bearingDeg(a, b) {
  const p1 = a.lat * RAD, p2 = b.lat * RAD, dl = (b.lon - a.lon) * RAD;
  const y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) / RAD) + 360) % 360;
}

// Extremos de la cuerda alrededor de i dentro del mismo tramo continuo.
function chord(s, i) {
  let a = i, b = i;
  while (a > 0 && i - a < HALF_CHORD && s[a - 1].seg === s[i].seg && !s[a - 1].gap) a--;
  while (b < s.length - 1 && b - i < HALF_CHORD && s[b + 1].seg === s[i].seg && !s[b + 1].gap) b++;
  return b - a >= 2 ? [s[a], s[b]] : null;
}

// Índice de viento lateral con signo (+ desde la derecha, − desde la izquierda) para un rumbo y un viento.
export function crosswindIndex(headingDeg, windFromDeg, windKmh) {
  const alpha = ((windFromDeg - headingDeg + 540) % 360) - 180; // 0: de cara
  const head = windKmh * Math.cos(alpha * RAD);
  const lateral = Math.abs(windKmh * Math.sin(alpha * RAD));
  const yaw = Math.atan2(lateral, VREF_KMH + head) / RAD;
  if (yaw < MIN_YAW_DEG) return 0;
  return Math.sign(Math.sin(alpha * RAD)) * lateral * (1 - head / VREF_KMH);
}

export function crosswindClass(index) {
  const a = Math.abs(index);
  return a >= CLASS_THRESHOLDS[2] ? 3 : a >= CLASS_THRESHOLDS[1] ? 2 : a >= CLASS_THRESHOLDS[0] ? 1 : 0;
}

// Marca las muestras que un paso posterior recorre a 30 m o menos (distancia a su polilínea).
function supersededMask(s) {
  const cell = 0.002; // ~220 m
  const key = (la, lo) => `${Math.floor(la / cell)},${Math.floor(lo / cell)}`;
  const grid = new Map();
  for (let j = 0; j < s.length - 1; j++) {
    if (s[j].seg !== s[j + 1].seg) continue;
    for (const p of [s[j], s[j + 1]]) {
      const k = key(p.lat, p.lon);
      if (!grid.has(k)) grid.set(k, new Set());
      grid.get(k).add(j);
    }
  }
  const mask = new Array(s.length).fill(false);
  for (let i = 0; i < s.length; i++) {
    const p = s[i];
    const ci = Math.floor(p.lat / cell), cj = Math.floor(p.lon / cell);
    const mx = 111_320 * Math.cos(p.lat * RAD), my = 110_540;
    outer: for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const j of grid.get(`${ci + a},${cj + b}`) ?? []) {
        if (s[j].gkm <= p.gkm + 0.5) continue; // el propio paso y sus vecinas
        const ax = (s[j].lon - p.lon) * mx, ay = (s[j].lat - p.lat) * my;
        const bx = (s[j + 1].lon - p.lon) * mx, by = (s[j + 1].lat - p.lat) * my;
        const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
        const t = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
        if (Math.hypot(ax + t * dx, ay + t * dy) <= SAME_PLACE_M) { mask[i] = true; break outer; }
      }
    }
  }
  return mask;
}

// Douglas-Peucker en metros locales.
function simplify(coords, tolM) {
  if (coords.length < 3) return coords;
  const lat0 = coords[0][1] * RAD, mx = 111_320 * Math.cos(lat0), my = 110_540;
  const keep = new Array(coords.length).fill(false);
  keep[0] = keep[coords.length - 1] = true;
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = coords[a][0] * mx, ay = coords[a][1] * my, bx = coords[b][0] * mx, by = coords[b][1] * my;
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    let worst = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((coords[i][0] * mx - ax) * dy - (coords[i][1] * my - ay) * dx) / len;
      if (d > worst) { worst = d; idx = i; }
    }
    if (worst > tolM) { keep[idx] = true; stack.push([a, idx], [idx, b]); }
  }
  return coords.filter((_, i) => keep[i]);
}

// Geometría del GPX entre dos km de GPX, con los extremos interpolados. [lon, lat] con 5 decimales.
function sliceTrack(pts, g0, g1) {
  const at = g => {
    const j = Math.max(1, pts.findIndex(p => p.km >= g));
    const a = pts[j - 1], b = pts[j] ?? a;
    const f = b.km > a.km ? (g - a.km) / (b.km - a.km) : 0;
    return [a.lon + (b.lon - a.lon) * f, a.lat + (b.lat - a.lat) * f];
  };
  const coords = [at(g0), ...pts.filter(p => p.km > g0 && p.km < g1).map(p => [p.lon, p.lat]), at(g1)];
  return simplify(coords, SIMPLIFY_M).map(([lo, la]) => [round(lo, 5), round(la, 5)]);
}

// Hora de paso por km oficial: interpolación lineal entre las horas de la guía (ancladas en salida y meta).
function passTimeFn(rd, totalKm) {
  const guide = buildSimplifiedGuide({
    distanceKm: totalKm, neutralStartTimeUtc: rd.neutralStartTimeUtc, realStartTimeUtc: rd.realStartTimeUtc,
    estimatedFinishTimeUtc: rd.estimatedFinishTimeUtc, summits: rd.profileSummits ?? [], waypoints: rd.profileWaypoints ?? [],
    primaryType: rd.primaryType,
  });
  const anchors = guide.filter(r => r.timeUtc).map(r => ({ km: r.km, ms: Date.parse(r.timeUtc) }))
    .filter(a => Number.isFinite(a.ms)).sort((a, b) => a.km - b.km);
  if (anchors.length < 2 || anchors[0].km > 0.5 || anchors.at(-1).km < totalKm - 0.5) return null;
  return km => {
    let i = 1;
    while (i < anchors.length - 1 && anchors[i].km < km) i++;
    const a = anchors[i - 1], b = anchors[i];
    const f = b.km > a.km ? Math.min(1, Math.max(0, (km - a.km) / (b.km - a.km))) : 1;
    return a.ms + (b.ms - a.ms) * f;
  };
}

// Valor horario en una hora (null si la serie no lo cubre o el paso no es horario).
function hourlyAt(series, ms) {
  const v = valueAt(series, ms);
  return v && v.entry.stepHours === 1 ? v : null;
}

const isoMinute = ms => new Date(Math.round(ms / 60_000) * 60_000).toISOString();

/**
 * Calcula segments y points de una jornada con GPX.
 * @param {object} p
 * @param {string} p.gpxXml
 * @param {object} p.rd  fila de race_days (distanceKm, primaryType, horas, profileSummits, profileWaypoints)
 * @param {(loc:{lat:number, lon:number, elevationM:number|null}) => Promise<{series:Array}>} p.getSeries
 * @returns {Promise<{segments:object, points:object, forecastPoints:number}|null>} null sin horas, sin
 *   cobertura horaria o con un GPX ilegible.
 */
export async function computeRouteWeather({ gpxXml, rd, getSeries }) {
  const pts = parseGpxTrack(gpxXml);
  if (pts.length < 2 || pts.at(-1).km < 1) return null;
  const s = resample(pts);
  const gpxTotal = pts.at(-1).km;
  const official = Number(rd.distanceKm) > 0 ? Number(rd.distanceKm) : gpxTotal;
  const scale = official / gpxTotal;
  s.forEach(p => { p.km = p.gkm * scale; });

  const itt = rd.primaryType === 'itt' || rd.primaryType === 'ttt';
  const mountain = rd.primaryType === 'medium_mountain' || rd.primaryType === 'high_mountain';
  let passAt, windowMs = null;
  if (itt) {
    const a = Date.parse(rd.neutralStartTimeUtc ?? rd.realStartTimeUtc ?? ''), b = Date.parse(rd.estimatedFinishTimeUtc ?? '');
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
    windowMs = [a, b];
    passAt = () => a + (b - a) / 2;
  } else {
    passAt = passTimeFn(rd, official);
    if (!passAt) return null;
  }

  // Puntos de previsión: cada 10 km, salida y meta; uno por celda de 0,05°.
  const cells = new Map();
  const cellOf = p => `${Math.round(p.lat / FORECAST_CELL_DEG)},${Math.round(p.lon / FORECAST_CELL_DEG)}`;
  const candidates = s.filter((p, i) => i === 0 || i === s.length - 1 || Math.floor(p.km / FORECAST_EVERY_KM) !== Math.floor(s[i - 1].km / FORECAST_EVERY_KM));
  for (const p of candidates) if (!cells.has(cellOf(p))) cells.set(cellOf(p), { lat: p.lat, lon: p.lon, elevationM: p.ele != null ? Math.round(p.ele) : null });
  let fps = [...cells.values()];
  if (fps.length > MAX_FORECAST_POINTS) {
    const k = fps.length / MAX_FORECAST_POINTS;
    fps = Array.from({ length: MAX_FORECAST_POINTS }, (_, i) => fps[Math.min(fps.length - 1, Math.round(i * k))]);
    fps[fps.length - 1] = [...cells.values()].at(-1);
  }
  for (const fp of fps) fp.series = (await getSeries(fp)).series;
  const nearest = p => fps.reduce((best, fp) => (haversineM(p, fp) < haversineM(p, best) ? fp : best), fps[0]);

  // Viento, rumbo, pendiente e índice por muestra.
  for (let i = 0; i < s.length; i++) {
    const p = s[i];
    p.ms = passAt(p.km);
    p.fp = nearest(p);
    p.w = hourlyAt(p.fp.series, p.ms);
    if (!p.w) return null; // sin previsión horaria en algún paso: el mapa queda sin capa
    const c = p.gap ? null : chord(s, i);
    p.heading = c ? bearingDeg(c[0], c[1]) : null;
    p.grade = c && c[0].ele != null && c[1].ele != null ? (c[1].ele - c[0].ele) / (haversineM(c[0], c[1]) || 1) : null;
    p.raw = p.heading == null ? null : crosswindIndex(p.heading, p.w.windFromDeg, p.w.windKmh);
  }
  for (let i = 0; i < s.length; i++) {
    let sum = 0, n = 0;
    for (let k = Math.max(0, i - SMOOTH_HALF); k <= Math.min(s.length - 1, i + SMOOTH_HALF); k++) {
      if (s[k].raw != null && s[k].seg === s[i].seg) { sum += s[k].raw; n++; }
    }
    const idx = s[i].raw == null || !n ? 0 : sum / n;
    s[i].index = idx;
    s[i].c = Math.abs(s[i].grade ?? 0) > MAX_GRADE ? 0 : crosswindClass(idx);
    s[i].side = idx > 0 ? 'R' : 'L';
  }
  const mask = supersededMask(s);

  // Tramos con la misma clase y lado, sin pasos sustituidos por otro posterior.
  const runs = [];
  for (let i = 0; i < s.length; i++) {
    const p = s[i];
    if (!p.c || mask[i] || p.gap) continue;
    const prev = runs.at(-1);
    if (prev && prev.end === i - 1 && prev.c === p.c && prev.side === p.side && s[prev.end].seg === p.seg) prev.end = i;
    else runs.push({ start: i, end: i, c: p.c, side: p.side });
  }
  const lenKm = r => s[r.end].km - s[r.start].km + STEP_KM * scale;
  const merged = [];
  for (const r of runs) {
    const prev = merged.at(-1);
    const touching = prev && prev.end === r.start - 1 && prev.side === r.side && s[prev.end].seg === s[r.start].seg;
    if (touching && (lenKm(r) < 1 || prev.c === r.c)) { prev.end = r.end; continue; }
    if (lenKm(r) < 1) continue;
    merged.push({ ...r });
  }
  // Un tramo corto que absorbió el anterior puede dejar a este también corto: fuera los de menos de 1 km.
  const finalRuns = merged.filter(r => lenKm(r) >= 1);

  const kmOut = km => round(km, 1);
  const sampleIdx = km => s.reduce((b, p, i) => (Math.abs(p.km - km) < Math.abs(s[b].km - km) ? i : b), 0);
  const pins = [...(rd.profileSummits ?? []), ...(rd.profileWaypoints ?? [])]
    .filter(x => Number.isFinite(x?.km) && x.type !== 'kom').map(x => s[sampleIdx(x.km)]);

  // Marcadores: salida, meta y relleno por el punto más alejado, a un 15 % del recorrido como mínimo.
  const markers = [];
  const markerAt = (i, ms) => {
    const p = s[i], w = hourlyAt(p.fp.series, ms);
    if (!w) return null;
    return { km: kmOut(p.km), lat: round(p.lat, 5), lon: round(p.lon, 5), passUtc: isoMinute(ms), symbol: w.entry.symbol,
      tempC: Math.round(w.tempC), windKmh: Math.round(w.windKmh), windFromDeg: Math.round(w.windFromDeg) % 360 };
  };
  const last = s.length - 1;
  if (itt) {
    markers.push(markerAt(0, windowMs[0]));
    if (haversineM(s[0], s[last]) > 200) markers.push(markerAt(last, windowMs[1]));
  } else {
    const chosen = [last];
    if (!mask[0]) chosen.push(0);
    // En circuitos solo queda la última vuelta: la separación mínima se adapta a lo que no está sustituido.
    const liveKm = s.filter((p, i) => !mask[i] && !p.gap).length * STEP_KM * scale;
    const minGap = Math.min(official * 0.15, liveKm * 0.25);
    const far = (i, j) => Math.abs(s[i].km - s[j].km) >= minGap && haversineM(s[i], s[j]) >= 3000;
    // A 4 km de los pines; si el recorrido no lo permite (pines por todas partes), a 1 km.
    for (const pinClear of [4000, 1000]) {
      while (chosen.length < 5) {
        let best = -1, bestScore = -1;
        for (let i = 0; i < s.length; i += 10) {
          if (mask[i] || s[i].gap || !chosen.every(j => far(i, j))) continue;
          if (pins.some(q => haversineM(s[i], q) < pinClear)) continue;
          const score = Math.min(...chosen.map(j => Math.abs(s[i].km - s[j].km)));
          if (score > bestScore) { bestScore = score; best = i; }
        }
        if (best < 0) break;
        chosen.push(best);
      }
      if (chosen.length >= 3) break;
    }
    chosen.sort((a, b) => a - b).forEach(i => markers.push(markerAt(i, s[i].ms)));
  }
  const markerList = markers.filter(Boolean);

  // Flechas: en tramos con franja (o con clase en contrarreloj), en el índice máximo de cada 10 km.
  const arrowCfg = itt ? { minRun: 1, minClass: 1, max: 5, sep: 3000, clear: 1500 }
    : { minRun: 2, minClass: mountain ? 2 : 1, max: mountain ? 3 : 10, sep: 6000, clear: 4000 };
  const cands = [];
  for (const r of finalRuns) {
    if (r.c < arrowCfg.minClass || lenKm(r) < arrowCfg.minRun) continue;
    for (let a = r.start; a <= r.end; a += Math.round(10 / (STEP_KM * scale))) {
      const b = Math.min(r.end, a + Math.round(10 / (STEP_KM * scale)) - 1);
      let best = a;
      for (let i = a; i <= b; i++) if (Math.abs(s[i].index) > Math.abs(s[best].index)) best = i;
      cands.push({ i: best, c: r.c });
    }
  }
  cands.sort((x, y) => y.c - x.c || Math.abs(s[y.i].index) - Math.abs(s[x.i].index));
  const avoid = [s[0], s[last], ...markerList, ...pins];
  const arrows = [];
  for (const cand of cands) {
    if (arrows.length >= arrowCfg.max) break;
    const p = s[cand.i];
    if (avoid.some(q => haversineM(p, q) < arrowCfg.clear)) continue;
    if (arrows.some(q => haversineM(p, q.p) < arrowCfg.sep)) continue;
    arrows.push({ p, c: cand.c });
  }

  const stripes = itt ? [] : finalRuns.map(r => ({
    c: r.c, side: r.side, km0: kmOut(s[r.start].km), km1: kmOut(s[r.end].km),
    passUtc: isoMinute(s[r.start].ms),
    coords: sliceTrack(pts, s[r.start].gkm, Math.min(gpxTotal, s[r.end].gkm + STEP_KM)),
  }));
  return {
    segments: { v: 1, mountain, itt, stripes },
    points: {
      v: 1, markers: markerList,
      arrows: arrows.sort((a, b) => a.p.km - b.p.km).map(({ p, c }) => ({
        km: kmOut(p.km), lat: round(p.lat, 5), lon: round(p.lon, 5), c,
        toDeg: Math.round(p.w.windFromDeg + 180) % 360, windKmh: Math.round(p.w.windKmh),
      })),
    },
    forecastPoints: fps.length,
    samples: s.length,
    superseded: mask.filter(Boolean).length,
  };
}


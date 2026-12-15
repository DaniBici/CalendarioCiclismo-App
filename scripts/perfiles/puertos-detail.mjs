#!/usr/bin/env node
// Genera `profileSummits[].detail` ({stepM: 100, alts: [...]}) desde el GPX del mapa
// (`race_days.routeGpxUrl`) para las cimas que ya tienen `startKm`. `alts[i]` es la
// altitud entera en `startKm + i·0,1 km` y el último índice es el mayor con
// `startKm + i·0,1 ≤ km` de la cima; la cima exacta sigue siendo `altitude`.
// Solo lee la base y los GPX públicos. Por defecto imprime un informe JSON; con --sql
// emite el SQL de las jornadas aceptadas (nunca lo ejecuta). Cada UPDATE lleva la
// guarda `"profileSummits" = <valor leído>` y fija `"updatedAt" = now()` (cc-nucleo).
// Idempotente: una cima con `detail` no se vuelve a tocar.
//
//   node scripts/perfiles/puertos-detail.mjs                      # informe
//   node scripts/perfiles/puertos-detail.mjs --sql                # SQL de las aceptadas
//   node scripts/perfiles/puertos-detail.mjs --sql --incluir-revision
//
// La corrección de picos de altitud es la de
// .agents/skills/cc-jornadas-perfiles/scripts/gpx-perfil.mjs: mantener en paridad.
// El km del GPX se escala a `elevationProfile.distance` (el perfil usa esa distancia).
// Aceptada: escala de distancia dentro del 5 %, altitud de la cima y del pie a menos
// de 25 m del perfil publicado, longitud 0,5 a 30 km.
import { withClient } from '../db/env.mjs';

const args = new Set(process.argv.slice(2));
const JUMP_M = 4, MAX_GRADE = 0.15, RECOVERY_M = 3, RECOVERY_GRADE = 0.08, MAX_GLITCH_POINTS = 40;
const MAX_SCALE_DIFF = 0.05, MAX_ALT_DIFF_M = 25, MIN_LENGTH_KM = 0.5, MAX_LENGTH_KM = 30;

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371, toRad = (d) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseGpx(xml) {
  const read = (tag) => [...xml.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))]
    .map(([, attrs, body]) => ({
      lat: Number(/lat="([^"]+)"/.exec(attrs)?.[1]),
      lon: Number(/lon="([^"]+)"/.exec(attrs)?.[1]),
      ele: Number(/<ele>([^<]+)<\/ele>/.exec(body)?.[1]),
    }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Number.isFinite(p.ele));
  const points = read('trkpt');
  return points.length ? points : read('rtept');
}

function removeGlitches(points) {
  const ele = points.map((p) => p.ele);
  const bad = new Array(ele.length).fill(false);
  let last = 0;
  for (let i = 1; i < ele.length; i++) {
    const stepM = (points[i].km - points[last].km) * 1000;
    if (Math.abs(ele[i] - ele[last]) <= JUMP_M + MAX_GRADE * stepM) { last = i; continue; }
    let j = i;
    while (j < ele.length && j - i < MAX_GLITCH_POINTS) {
      const distM = (points[j].km - points[last].km) * 1000;
      if (Math.abs(ele[j] - ele[last]) <= RECOVERY_M + RECOVERY_GRADE * distM) break;
      j++;
    }
    for (let k = i; k < j; k++) bad[k] = true;
    i = j - 1;
  }
  const out = ele.slice();
  for (let i = 0; i < ele.length; i++) {
    if (!bad[i]) continue;
    const a = i - 1;
    let b = i;
    while (b < ele.length && bad[b]) b++;
    for (let k = i; k < b; k++) {
      out[k] = b < ele.length && a >= 0
        ? ele[a] + (points[k].km - points[a].km) / (points[b].km - points[a].km) * (ele[b] - ele[a])
        : ele[Math.max(a, 0)];
    }
    i = b - 1;
  }
  return out;
}

async function loadSeries(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GPX ${response.status}`);
  const raw = parseGpx(await response.text());
  if (raw.length < 2) throw new Error('GPX sin puntos con altitud');
  let km = 0;
  raw.forEach((p, i) => { if (i) km += haversineKm(raw[i - 1].lat, raw[i - 1].lon, p.lat, p.lon); p.km = km; });
  const ele = removeGlitches(raw);
  return { km: raw.map((p) => p.km), ele, total: km };
}

// Altitud interpolada por distancia sobre una serie ordenada.
function altAt(kms, alts, km) {
  if (km <= kms[0]) return alts[0];
  if (km >= kms[kms.length - 1]) return alts[alts.length - 1];
  let lo = 0, hi = kms.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (kms[mid] <= km) lo = mid; else hi = mid; }
  const span = kms[hi] - kms[lo];
  return span <= 0 ? alts[lo] : alts[lo] + (km - kms[lo]) / span * (alts[hi] - alts[lo]);
}

function sqlJson(value) {
  const json = JSON.stringify(value);
  let tag = 'det';
  while (json.includes(`$${tag}$`)) tag += 'x';
  return `$${tag}$${json}$${tag}$::jsonb`;
}

await withClient(async client => {
  const { rows } = await client.query(`
    select id, slug, "routeGpxUrl" as url, "profileSummits" as summits,
           "elevationProfile"->'points' as points, ("elevationProfile"->>'distance')::float as distance
    from race_days
    where "routeGpxUrl" is not null and "profileSummits" is not null and jsonb_array_length("profileSummits") > 0
      and exists (select 1 from jsonb_array_elements("profileSummits") s where s ? 'startKm' and not (s ? 'detail'))
    order by date, slug`);

  const report = { jornadas: rows.length, cimas: 0, por_estado: {}, errores: [], ejemplos_revision: [] };
  const updates = [];

  for (const row of rows) {
    let series;
    try { series = await loadSeries(row.url); } catch (error) {
      report.errores.push({ slug: row.slug, error: error.message });
      continue;
    }
    const profile = Array.isArray(row.points) ? row.points : [];
    const scale = row.distance > 0 ? row.distance / series.total : 1;
    const scaledKm = series.km.map((km) => km * scale);
    let changed = false;
    const next = row.summits.map((summit) => {
      if (summit.startKm == null || summit.detail) return summit;
      report.cimas += 1;
      const length = summit.km - summit.startKm;
      const flags = [];
      if (Math.abs(scale - 1) > MAX_SCALE_DIFF) flags.push('distancia_no_coincide');
      if (length < MIN_LENGTH_KM || length > MAX_LENGTH_KM) flags.push('longitud_fuera_de_rango');
      const alts = [];
      const steps = Math.floor(length * 10 + 1e-9);
      for (let i = 0; i <= steps; i++) alts.push(Math.round(altAt(scaledKm, series.ele, summit.startKm + i * 0.1)));
      const profileFoot = profile.length >= 2 ? altAt(profile.map((q) => q.km), profile.map((q) => q.alt), summit.startKm) : null;
      const profileTop = profile.length >= 2 ? altAt(profile.map((q) => q.km), profile.map((q) => q.alt), summit.km) : null;
      const footDiff = profileFoot == null ? null : Math.abs(alts[0] - profileFoot);
      const topDiff = profileTop == null ? null : Math.abs(altAt(scaledKm, series.ele, summit.km) - profileTop);
      if (footDiff != null && footDiff > MAX_ALT_DIFF_M) flags.push('altitud_pie_no_coincide');
      if (topDiff != null && topDiff > MAX_ALT_DIFF_M) flags.push('altitud_cima_no_coincide');
      const status = flags.length ? 'revision' : 'aceptada';
      report.por_estado[status] = (report.por_estado[status] || 0) + 1;
      if (status === 'revision' && report.ejemplos_revision.length < 25) {
        report.ejemplos_revision.push({ slug: row.slug, name: summit.name, km: summit.km, startKm: summit.startKm, flags,
          escala: Math.round(scale * 1000) / 1000, footDiff: footDiff && Math.round(footDiff), topDiff: topDiff && Math.round(topDiff) });
      }
      if (status === 'revision' && !args.has('--incluir-revision')) return summit;
      changed = true;
      return { ...summit, detail: { stepM: 100, alts } };
    });
    if (changed) updates.push({ id: row.id, slug: row.slug, before: row.summits, after: next });
  }

  report.jornadas_a_actualizar = updates.length;
  if (!args.has('--sql')) { console.log(JSON.stringify(report, null, 2)); return; }
  const out = [`-- puertos-detail: ${updates.length} jornadas`];
  for (const u of updates) {
    out.push(`UPDATE race_days SET "profileSummits" = ${sqlJson(u.after)}, "updatedAt" = now()`
      + ` WHERE id = '${u.id}' AND "profileSummits" = ${sqlJson(u.before)};`);
  }
  console.log(out.join('\n'));
});

#!/usr/bin/env node
// Ingesta de ubicaciones para race_locations. Por defecto solo informe (lectura).
//
//   node scripts/weather/ingest-locations.mjs [--no-gpx] [--no-geocode] [--from YYYY-MM-DD]
//        [--cache <archivo.json>] [--report <archivo.json>] [--sql] [--test-rollback] [--apply] [--missing]
//
// 1. GPX del bucket route-gpx: primer y último punto (source 'gpx', precision 'exact').
// --missing: solo lo que falta (GPX nuevo o con otro ?v=, jornadas y sedes sin fila ni incidencia con el
// mismo texto); es el modo del servicio del VPS.
// 2. Jornadas sin GPX desde --from (hoy) y venue de cx_races: Nominatim (source 'geocoded').
// --sql imprime el SQL idempotente (no escribe). --test-rollback ejecuta la migración pendiente y el
// SQL en una transacción con DATABASE_URL, repite el SQL para comprobar la idempotencia y revierte.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { withClient } from '../db/env.mjs';

export const UA = 'calendariociclismo-bot/1.0 (+https://calendariociclismo.app)';
const MIGRATION = new URL('../../supabase/migraciones-pendientes/race_weather_fase1.sql', import.meta.url);

export function haversineKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Primer y último punto, longitud y saltos de un GPX. Acepta <trkpt .../> sin cierre.
export function parseGpxEnds(xml) {
  const pts = [];
  const re = /<trkpt\b([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(xml))) {
    const lat = Number(/\blat="([^"]+)"/.exec(m[1])?.[1]);
    const lon = Number(/\blon="([^"]+)"/.exec(m[1])?.[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    let ele = null;
    if (!m[2]) {
      const e = /^\s*(?:<[^e/][^>]*>\s*)*<ele>([^<]+)<\/ele>/.exec(xml.slice(re.lastIndex, re.lastIndex + 200));
      if (e && Number.isFinite(Number(e[1]))) ele = Number(e[1]);
    }
    pts.push({ lat, lon, ele });
  }
  if (pts.length < 2) return null;
  let km = 0, jumps = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = haversineKm(pts[i - 1], pts[i]);
    if (d > 1) jumps++; else km += d;
  }
  return { first: pts[0], last: pts.at(-1), points: pts.length, km, jumps };
}

// Variantes del topónimo: sin paréntesis, cada lado de «A / B», sin región tras la coma.
export function placeVariants(text) {
  const hint = [...text.matchAll(/\(([^)]*)\)/g)].map(x => x[1]).join(' ');
  const base = text.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const out = [];
  const add = v => { v = v.trim(); if (v && !out.includes(v)) out.push(v); };
  add(base);
  for (const side of base.split('/')) add(side.split(',')[0]);
  add(base.split(',')[0]);
  return { variants: out, hint };
}

export function countryOf(code) {
  const c = String(code || '').slice(0, 2).toLowerCase();
  return c === 'uk' ? 'gb' : (/^[a-z]{2}$/.test(c) ? c : null);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function nominatim(q, country, cache, settlement) {
  const key = `${country}|${settlement ? 's' : 'a'}|${q}`;
  if (cache[key]) return cache[key];
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: '5', countrycodes: country, 'accept-language': 'es', ...(settlement ? { featureType: 'settlement' } : {}) });
  let res;
  for (let i = 0; i < 3; i++) {
    await sleep(1100);
    res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) break;
    if (res.status !== 429 && res.status < 500) throw new Error(`Nominatim ${res.status}`);
    await sleep(30000 * (i + 1));
  }
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const data = (await res.json()).map(r => ({ lat: Number(r.lat), lon: Number(r.lon), name: r.display_name, importance: r.importance ?? 0, cc: r.address?.country_code, type: `${r.category}/${r.type}`, osm: `${r.osm_type?.[0]}${r.osm_id}` }));
  cache[key] = data;
  return data;
}

// Devuelve { lat, lon, osm, reliability, note } o { issue }.
export async function geocode(text, countryCode, cache) {
  const country = countryOf(countryCode);
  if (!country) return { issue: 'sin_pais' };
  const { variants } = placeVariants(text);
  for (const settlement of [true, false]) {
    for (const q of variants) {
      const rs = (await nominatim(q, country, cache, settlement)).filter(r => r.cc === country);
      if (!rs.length) continue;
      const [a, b] = rs;
      if (b && haversineKm(a, b) > 50 && a.importance / Math.max(b.importance, 1e-6) < 10) {
        return { issue: 'ambiguo', candidates: rs.slice(0, 3) };
      }
      return { lat: a.lat, lon: a.lon, osm: a.osm, name: a.name, reliability: settlement ? 'high' : 'low', precision: settlement ? 'locality' : 'approx', note: q };
    }
  }
  return { issue: 'sin_resultado' };
}

const esc = v => v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;

export function locationSql(rows) {
  const stmts = rows.map(r => {
    const idCol = r.raceDayId ? '"raceDayId"' : '"cxRaceId"';
    const id = r.raceDayId || r.cxRaceId;
    return `INSERT INTO public.race_locations (${idCol}, role, lat, lon, "elevationM", timezone, source, precision, reliability, "queryText", "sourceRef")
VALUES (${esc(id)}, ${esc(r.role)}, ${r.lat}, ${r.lon}, ${esc(r.elevationM)}, ${esc(r.timezone)}, ${esc(r.source)}, ${esc(r.precision)}, ${esc(r.reliability)}, ${esc(r.queryText)}, ${esc(r.sourceRef)})
ON CONFLICT (${idCol}, role) WHERE ${idCol} IS NOT NULL DO UPDATE SET lat = EXCLUDED.lat, lon = EXCLUDED.lon, "elevationM" = EXCLUDED."elevationM",
  timezone = EXCLUDED.timezone, source = EXCLUDED.source, precision = EXCLUDED.precision, reliability = EXCLUDED.reliability,
  "queryText" = EXCLUDED."queryText", "sourceRef" = EXCLUDED."sourceRef", "updatedAt" = now()
WHERE race_locations.source <> 'manual'
  AND NOT (EXCLUDED.source = 'geocoded' AND race_locations.source = 'gpx')
  AND (race_locations.lat, race_locations.lon, race_locations."elevationM", race_locations.source, race_locations.precision, race_locations.reliability, race_locations."sourceRef")
      IS DISTINCT FROM (EXCLUDED.lat, EXCLUDED.lon, EXCLUDED."elevationM", EXCLUDED.source, EXCLUDED.precision, EXCLUDED.reliability, EXCLUDED."sourceRef");`;
  });
  return stmts.join('\n');
}

export function issueSql(issues) {
  return issues.map(i => {
    const idCol = i.raceDayId ? '"raceDayId"' : '"cxRaceId"';
    return `INSERT INTO private.race_location_issues (${idCol}, role, "queryText", reason, candidates)
VALUES (${esc(i.raceDayId || i.cxRaceId)}, ${esc(i.role)}, ${esc(i.queryText)}, ${esc(i.reason)}, ${i.candidates ? esc(JSON.stringify(i.candidates)) + '::jsonb' : 'NULL'})
ON CONFLICT (${idCol}, role) WHERE ${idCol} IS NOT NULL DO UPDATE SET "queryText" = EXCLUDED."queryText", reason = EXCLUDED.reason,
  candidates = EXCLUDED.candidates, "updatedAt" = now()
WHERE (private.race_location_issues."queryText", private.race_location_issues.reason, private.race_location_issues.candidates)
      IS DISTINCT FROM (EXCLUDED."queryText", EXCLUDED.reason, EXCLUDED.candidates);`;
  }).join('\n');
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name, def) => { const k = args.indexOf(name); return k >= 0 ? args[k + 1] : def; };
  const from = opt('--from', new Date().toISOString().slice(0, 10));
  const cachePath = opt('--cache', null);
  const reportPath = opt('--report', null);
  const cache = cachePath && existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};
  const rows = [], issues = [], stats = { gpx: { ok: 0, fail: 0, sinAltitud: 0, saltos: 0, incoherentes: [] }, geo: {} };

  const known = { gpx: new Map(), placed: new Set(), issues: new Map() };
  if (args.includes('--missing')) {
    await withClient(async c => {
      for (const r of (await c.query(`SELECT coalesce("raceDayId","cxRaceId") AS id, role, source, "sourceRef" FROM public.race_locations`)).rows) {
        known.placed.add(r.id);
        if (r.source === 'gpx' && r.role === 'start') known.gpx.set(r.id, r.sourceRef);
      }
      for (const r of (await c.query(`SELECT coalesce("raceDayId","cxRaceId") AS id, "queryText" FROM private.race_location_issues WHERE "resolvedAt" IS NULL`)).rows) (known.issues.get(r.id) ?? known.issues.set(r.id, new Set()).get(r.id)).add(r.queryText);
    }, { variables: ['AGENT_DATABASE_URL', 'DATABASE_URL'] });
  }
  const pending = (id, ...texts) => !args.includes('--missing') || (!known.placed.has(id) && !texts.some(t => known.issues.get(id)?.has(t)));
  const days = await withClient(c => c.query(`SELECT rd.id, rd."raceId", rd."dateKey", rd."stageNumber", rd."startLocation", rd."finishLocation", rd."distanceKm"::float AS km,
      rd."routeGpxUrl", rd.timezone, coalesce(rd."countryCode", r."countryCode") AS cc, rd."elevationProfile"
    FROM public.race_days rd JOIN public.races r ON r.id = rd."raceId" ORDER BY rd."raceId", rd."dateKey", rd."stageNumber"`).then(r => r.rows), { variables: ['AGENT_DATABASE_URL', 'DATABASE_URL'] });
  const profileAlt = (d, end) => { const p = d.elevationProfile; const x = Array.isArray(p) && p.length ? (end ? p.at(-1) : p[0]) : null; return x && Number.isFinite(Number(x.alt)) ? Math.round(Number(x.alt)) : null; };

  if (!args.includes('--no-gpx')) {
    const withGpx = days.filter(d => d.routeGpxUrl && (!args.includes('--missing') || known.gpx.get(d.id) !== new URL(d.routeGpxUrl).searchParams.get('v')));
    await pool(withGpx, 8, async d => {
      try {
        const res = await fetch(d.routeGpxUrl);
        if (!res.ok) throw new Error(String(res.status));
        const g = parseGpxEnds(await res.text());
        if (!g) throw new Error('sin_puntos');
        stats.gpx.ok++;
        if (g.first.ele == null || g.last.ele == null) stats.gpx.sinAltitud++;
        if (g.jumps) stats.gpx.saltos++;
        const ref = new URL(d.routeGpxUrl).searchParams.get('v');
        const base = { raceDayId: d.id, source: 'gpx', precision: 'exact', reliability: 'high', sourceRef: ref, timezone: d.timezone, queryText: null };
        rows.push({ ...base, role: 'start', lat: g.first.lat, lon: g.first.lon, elevationM: g.first.ele ?? profileAlt(d, false) });
        rows.push({ ...base, role: 'finish', lat: g.last.lat, lon: g.last.lon, elevationM: g.last.ele ?? profileAlt(d, true) });
        const sep = haversineKm(g.first, g.last);
        if (!d.finishLocation && sep > 5) stats.gpx.incoherentes.push({ id: d.id, startLocation: d.startLocation, kmEntreSalidaYMeta: Math.round(sep) });
      } catch (e) { stats.gpx.fail++; issues.push({ raceDayId: d.id, role: 'start', queryText: d.routeGpxUrl, reason: `gpx_${e.message}` }); }
    });
  }

  if (!args.includes('--no-geocode')) {
    const todo = days.filter(d => !d.routeGpxUrl && d.dateKey >= from && d.startLocation && pending(d.id, d.startLocation, d.finishLocation));
    const count = (k, s) => { stats.geo[k] ??= { ok: 0, medio: 0, bajo: 0, cola: {} }; return stats.geo[k]; };
    const place = {};
    for (const d of todo) {
      const st = count('carretera');
      const resolve = async (role, text) => {
        const key = `${d.cc}|${text}`;
        place[key] ??= await geocode(text, d.cc, cache);
        return place[key];
      };
      const s = await resolve('start', d.startLocation);
      const f = d.finishLocation && d.finishLocation !== d.startLocation ? await resolve('finish', d.finishLocation) : s;
      const fail = (role, text, res) => { issues.push({ raceDayId: d.id, role, queryText: text, reason: res.issue, candidates: res.candidates }); st.cola[res.issue] = (st.cola[res.issue] || 0) + 1; };
      if (s.issue) { fail('start', d.startLocation, s); continue; }
      if (f.issue) { fail('finish', d.finishLocation, f); continue; }
      if (d.km && haversineKm(s, f) > d.km * 1.1 + 2) { fail('finish', d.finishLocation, { issue: 'distancia_mayor_que_etapa' }); continue; }
      const alt = profileAlt(d, true);
      const rel = alt != null && alt > 1000 ? 'low' : (s.reliability === 'low' || f.reliability === 'low' ? 'low' : 'high');
      st[rel === 'high' ? 'ok' : rel === 'low' ? 'bajo' : 'medio']++;
      const base = { raceDayId: d.id, source: 'geocoded', timezone: d.timezone };
      rows.push({ ...base, role: 'start', lat: s.lat, lon: s.lon, elevationM: profileAlt(d, false), precision: s.precision, reliability: rel === 'low' && alt > 1000 ? 'medium' : s.reliability, queryText: d.startLocation, sourceRef: s.osm });
      rows.push({ ...base, role: 'finish', lat: f.lat, lon: f.lon, elevationM: alt, precision: f.precision, reliability: alt > 1000 ? 'low' : f.reliability, queryText: d.finishLocation || d.startLocation, sourceRef: f.osm });
    }
    // Continuidad entre etapas consecutivas de una misma carrera.
    const byRace = {};
    for (const r of rows.filter(r => r.source === 'geocoded')) { const d = days.find(x => x.id === r.raceDayId); (byRace[d.raceId] ??= []).push({ d, r }); }
    stats.geo.continuidad = [];
    for (const list of Object.values(byRace)) {
      const fin = list.filter(x => x.r.role === 'finish'), sta = list.filter(x => x.r.role === 'start');
      for (const f of fin) { const n = sta.find(x => x.d.raceId === f.d.raceId && x.d.stageNumber === f.d.stageNumber + 1); if (n && haversineKm(f.r, n.r) > 400) stats.geo.continuidad.push({ de: f.d.id, a: n.d.id }); }
    }
    const cx = await withClient(c => c.query(`SELECT id, venue, "countryCode" AS cc, timezone FROM public.cx_races WHERE "dateKey" >= $1 AND venue IS NOT NULL ORDER BY "dateKey"`, [from]).then(r => r.rows), { variables: ['AGENT_DATABASE_URL', 'DATABASE_URL'] });
    const st = count('cx');
    for (const v of cx.filter(v => pending(v.id, v.venue))) {
      const res = await geocode(v.venue, v.cc, cache);
      if (res.issue) { issues.push({ cxRaceId: v.id, role: 'venue', queryText: v.venue, reason: res.issue, candidates: res.candidates }); st.cola[res.issue] = (st.cola[res.issue] || 0) + 1; continue; }
      st[res.reliability === 'high' ? 'ok' : 'bajo']++;
      rows.push({ cxRaceId: v.id, role: 'venue', lat: res.lat, lon: res.lon, elevationM: null, timezone: v.timezone, source: 'geocoded', precision: res.precision, reliability: res.reliability, queryText: v.venue, sourceRef: res.osm });
    }
    stats.geo.total = { carreteraPorDisputar: todo.length, cx: cx.length };
  }

  if (cachePath) writeFileSync(cachePath, JSON.stringify(cache));
  const report = { generado: new Date().toISOString(), desde: from, filas: rows.length, incidencias: issues.length, stats, issues };
  if (reportPath) writeFileSync(reportPath, JSON.stringify(report, null, 1));
  console.error(JSON.stringify({ filas: rows.length, incidencias: issues.length, gpx: { ...stats.gpx, incoherentes: stats.gpx.incoherentes.length }, geo: stats.geo }, null, 1));
  const sql = `${locationSql(rows)}\n${issueSql(issues)}\n`;
  if (args.includes('--sql')) console.log(sql);
  if (args.includes('--apply')) {
    // Escritura real en una sola transacción, con la credencial administradora (el worker aún no tiene
    // login y cc_agent solo puede escribir filas manual). Idempotente: una segunda pasada no cambia nada.
    await withClient(async c => {
      await c.query('BEGIN');
      try {
        let n = 0;
        for (const s of sql.split(/;\n(?=INSERT)/)) if (s.trim()) n += (await c.query(s.replace(/;?\s*$/, ''))).rowCount;
        await c.query('COMMIT');
        console.error(JSON.stringify({ aplicado: { filasEscritas: n } }));
      } catch (e) { await c.query('ROLLBACK'); throw e; }
    }, { variables: ['DATABASE_URL'] });
  }
  if (args.includes('--test-rollback')) {
    await withClient(async c => {
      await c.query('BEGIN');
      try {
        await c.query(readFileSync(MIGRATION, 'utf8'));
        const run = async () => { let n = 0; for (const s of sql.split(/;\n(?=INSERT)/)) if (s.trim()) n += (await c.query(s.replace(/;?\s*$/, ''))).rowCount; return n; };
        const first = await run(), second = await run();
        const { rows: [{ count }] } = await c.query('SELECT count(*) FROM public.race_locations');
        console.error(JSON.stringify({ pruebaRollback: { primeraPasada: first, segundaPasada: second, filasEnTabla: Number(count) } }));
      } finally { await c.query('ROLLBACK'); }
    }, { variables: ['DATABASE_URL'] });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });

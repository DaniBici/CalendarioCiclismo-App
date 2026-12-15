#!/usr/bin/env node
// Instantáneas vivas de páginas en el VPS (docs/runbooks/instantaneas-vps.md).
//
// Con la web en GitHub Pages, las instantáneas del build (/d/*.json) envejecen hasta el siguiente build, cada
// 6 horas. Este script corre cada minuto en el VPS, lee las marcas de agua y, solo si cambian, regenera con
// tools/site/snapshot-paginas.mjs las instantáneas de las páginas principales:
// - resultados-carretera-es.json y -en.json: clasificaciones (race_uci_stages.updatedAt), cambio de día en Madrid
//   o pasados REVISION_MS;
// - temporada-cx.json: importación de resultados de ciclocross (cx_race_categories.resultsImportedAt) o
//   REVISION_MS;
// - proximas-carretera.json: [race_uci_stages.updatedAt, race_day_videos.updatedAt, races.startlistImportedAt],
//   cambio de día en Madrid o REVISION_MS;
// - videos-carretera.json: [race_day_videos.updatedAt, race_uci_stages.updatedAt, recuento de race_day_videos],
//   cambio de día en Madrid o REVISION_MS;
// - temporada-<año>.json: [races.createdAt, race_days.updatedAt] del año por defecto, cambio de año o REVISION_MS;
// - fichajes-<temporada>.json: [rider_transfers.updatedAt, team_seasons.updatedAt, teams.updatedAt y recuentos
//   de rider_transfers y team_seasons de la temporada], cambio de temporada o REVISION_MS.
// REVISION_MS cubre los cambios sin marca de agua (nombres, cancelaciones, emisiones, equipos...). nginx las sirve
// en https://datos.calendariociclismo.app/d/ (deploy/datos-vps/nginx-datos.conf) y la web las pide antes que las
// de Pages (js/services/page-snapshots.js).
//
//   node scripts/instantaneas/instantaneas.mjs [<dir>]
//
// <dir>, por defecto $INSTANTANEAS_DIR o /var/lib/cc-instantaneas: escribe en <dir>/d/ y guarda el estado en
// <dir>/estado.json. Lee por la API pública con SUPABASE_ANON_KEY, como el build.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SUPABASE_URL, writeSnapshots } from '../../tools/site/snapshot-paginas.mjs';
import { seasonCalendarYear } from '../../js/services/today-season.js';
import { SEASON as MARKET_SEASON, PREV_SEASON as MARKET_PREV_SEASON } from '../../js/services/fichajes-season.js';

const REVISION_MS = 10 * 60_000;
const ROAD_VIEWS = ['road-es', 'road-en'];
const ROAD_FILES = ['resultados-carretera-es.json', 'resultados-carretera-en.json'];

const madridDate = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

// Último valor de `column` en `table` con el filtro `query` de PostgREST, o null.
async function latest(key, table, column, query = '') {
  const filter = query ? `&${query}` : '';
  const url = `${SUPABASE_URL}/rest/v1/${table}?select=${column}${filter}&order=${column}.desc&limit=1`;
  const response = await fetch(url, { headers: { apikey: key, authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${table}: ${response.status}`);
  const rows = await response.json();
  return rows[0]?.[column] ?? null;
}

// Número de filas de `table` (Content-Range de PostgREST con count=exact).
async function countRows(key, table, query = '') {
  const filter = query ? `&${query}` : '';
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=id&limit=1${filter}`, {
    method: 'HEAD',
    headers: { apikey: key, authorization: `Bearer ${key}`, Prefer: 'count=exact' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${table}: ${response.status}`);
  const total = response.headers.get('content-range')?.split('/')[1];
  return total && /^\d+$/.test(total) ? Number(total) : null;
}

function readState(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

function writeState(file, state) {
  writeFileSync(`${file}.tmp`, JSON.stringify(state));
  renameSync(`${file}.tmp`, file);
}

async function main(argv) {
  const dir = resolve(argv[0] || process.env.INSTANTANEAS_DIR || '/var/lib/cc-instantaneas');
  const key = process.env.SUPABASE_ANON_KEY;
  if (!key) throw new Error('Falta SUPABASE_ANON_KEY');
  const stateFile = join(dir, 'estado.json');
  const state = readState(stateFile);
  const now = Date.now();
  const today = madridDate();
  const year = seasonCalendarYear(today);
  const marketSeasons = `year=in.(${MARKET_PREV_SEASON},${MARKET_SEASON})`;
  const [road, cx, roadVideos, roadStartlists, stagesKeep, racesCreated, daysUpdated, videosCount,
    transfersUpdated, teamSeasonsUpdated, teamsUpdated, transfersCount, teamSeasonsCount] = await Promise.all([
    latest(key, 'race_uci_stages', 'updatedAt', 'keepForWeb=eq.true&rowCount=gt.0&classKind=in.(stage,gc)'),
    latest(key, 'cx_race_categories', 'resultsImportedAt', 'resultsImportedAt=not.is.null'),
    latest(key, 'race_day_videos', 'updatedAt', 'updatedAt=not.is.null'),
    latest(key, 'races', 'startlistImportedAt', 'startlistImportedAt=not.is.null'),
    latest(key, 'race_uci_stages', 'updatedAt', 'keepForWeb=eq.true&rowCount=gt.0'),
    latest(key, 'races', 'createdAt', `year=eq.${year}&createdAt=not.is.null`),
    latest(key, 'race_days', 'updatedAt', `dateKey=gte.${year}-01-01&dateKey=lte.${year}-12-31&updatedAt=not.is.null`),
    countRows(key, 'race_day_videos'),
    latest(key, 'rider_transfers', 'updatedAt', `season=eq.${MARKET_SEASON}`),
    latest(key, 'team_seasons', 'updatedAt', marketSeasons),
    latest(key, 'teams', 'updatedAt'),
    countRows(key, 'rider_transfers', `season=eq.${MARKET_SEASON}`),
    countRows(key, 'team_seasons', marketSeasons),
  ]);
  const proximasWm = JSON.stringify([stagesKeep, roadVideos, roadStartlists]);
  const videosWm = JSON.stringify([roadVideos, stagesKeep, videosCount]);
  const seasonWm = JSON.stringify([racesCreated, daysUpdated]);
  const marketWm = JSON.stringify([transfersUpdated, teamSeasonsUpdated, teamsUpdated, transfersCount, teamSeasonsCount]);

  const missing = files => files.some(name => !existsSync(join(dir, 'd', name)));
  const due = entry => !entry || now - (entry.at || 0) >= REVISION_MS;
  const views = [];
  if (missing(ROAD_FILES) || due(state.road) || state.road.watermark !== road || state.road.today !== today) views.push(...ROAD_VIEWS);
  if (missing(['temporada-cx.json']) || due(state.cx) || state.cx.watermark !== cx) views.push('cx');
  if (missing(['proximas-carretera.json']) || due(state.proximas) || state.proximas?.watermark !== proximasWm || state.proximas?.today !== today) views.push('proximas-road');
  if (missing(['videos-carretera.json']) || due(state.videos) || state.videos?.watermark !== videosWm || state.videos?.today !== today) views.push('videos-road');
  if (missing([`temporada-${year}.json`]) || due(state.season) || state.season?.year !== year || state.season?.watermark !== seasonWm) views.push('season');
  if (missing([`fichajes-${MARKET_SEASON}.json`]) || due(state.fichajes) || state.fichajes?.season !== MARKET_SEASON || state.fichajes?.watermark !== marketWm) views.push('fichajes');
  if (!views.length) return;

  const started = performance.now();
  const results = await writeSnapshots(dir, views);
  for (const { message } of results) console.log(message);
  const ok = view => results.find(result => result.view === view)?.ok;
  // Una vista que falla deja su estado como estaba: se reintenta en la siguiente pasada.
  if (ROAD_VIEWS.every(ok)) state.road = { watermark: road, today, at: now };
  if (views.includes('cx') && ok('cx')) state.cx = { watermark: cx, at: now };
  if (views.includes('proximas-road') && ok('proximas-road')) state.proximas = { watermark: proximasWm, today, at: now };
  if (views.includes('videos-road') && ok('videos-road')) state.videos = { watermark: videosWm, today, at: now };
  if (views.includes('season') && ok('season')) state.season = { year, watermark: seasonWm, at: now };
  if (views.includes('fichajes') && ok('fichajes')) state.fichajes = { season: MARKET_SEASON, watermark: marketWm, at: now };
  writeState(stateFile, state);
  console.log(`Instantáneas (${views.join(', ')}): ${((performance.now() - started) / 1000).toFixed(1)} s`);
  if (results.some(result => !result.ok)) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(error => {
  console.error(`Instantáneas: ${error.message}`);
  process.exitCode = 1;
});

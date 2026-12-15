#!/usr/bin/env node
// Instantáneas de los datos de las páginas para la web en GitHub Pages (js/services/page-snapshots.js).
//
// Escribe en _site/d/ las mismas lecturas que hacen las páginas al abrirse:
// - temporada-cx.json: temporada de ciclocross (cxSeasonRows), rondas de torneo (cxSeasonRounds) y equipos de
//   los ganadores (resolveCxWinnerTeams). La leen Próximas, Vídeos y Resultados de ciclocross;
// - resultados-carretera-es.json y -en.json: Últimos resultados de carretera con cualquier filtro guardado: la
//   ventana (windowKey), el inicio de las entradas (fromKey), las entradas de fetchResultEntries y la marca de
//   agua;
// - videos-carretera.json: Vídeos de carretera con cualquier filtro guardado: la ventana (windowKey), el inicio
//   de las jornadas (fromKey) y las jornadas (video_feed_days);
// - proximas-carretera.json: las pruebas de carretera de Próximas (loadProximasRoadRows);
// - temporada-<año>.json: la temporada del año por defecto del Calendario (fetchSeasonBundle);
// - fichajes-<temporada>.json: el mercado de Fichajes (fetchMarket).
// Las de carretera llevan el día del build y la página solo las usa ese día. La página las pide a la vez que
// los datos vivos: las sirve la CDN de Pages en decenas de milisegundos y pinta con ellas mientras llegan las
// lecturas a Supabase, que las sustituyen si cambian.
//
//   node tools/site/snapshot-paginas.mjs <_site>
//
// Lee por la API pública con SUPABASE_ANON_KEY. Sin clave o con un error en una vista, avisa y no escribe esa
// instantánea: la página carga como sin ella.
import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installBrowserEnv } from './prerender-jornadas.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = fileURLToPath(import.meta.url);
export const SUPABASE_URL = 'https://bcecwlkynpgovnzhbpah.supabase.co';
const load = file => import(pathToFileURL(join(ROOT, file)).href);

// Entorno de navegador de los prerender con la red real: los módulos leen Supabase con la clave pública.
function browserEnv(lang, key) {
  const realFetch = globalThis.fetch;
  installBrowserEnv(lang, lang === 'en' ? 'en/results' : 'resultados');
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define('SUPABASE_URL', SUPABASE_URL);
  define('SUPABASE_ANON_KEY', key);
  define('fetch', (url, options) => (String(url).split('?')[0] === '/i18n/en.json'
    ? Promise.resolve({ ok: true, json: async () => JSON.parse(readFileSync(join(ROOT, 'i18n/en.json'), 'utf8')) })
    : realFetch(url, options)));
}

// Por un temporal y rename: el VPS sirve el archivo mientras se regenera (scripts/instantaneas/).
function write(site, name, value) {
  const file = join(site, 'd', name);
  mkdirSync(dirname(file), { recursive: true });
  const body = JSON.stringify(value);
  writeFileSync(`${file}.tmp`, body);
  renameSync(`${file}.tmp`, file);
  return `${(body.length / 1024).toFixed(0)} KB`;
}

// Con un filtro, la página muestra la ventana o, si en ella hay menos de 15 días que lo pasen, los 15 días más
// recientes (shownStartKey de js/services/result-feed-pagination.js). Toda selección no vacía de los filtros de
// carretera contiene una de estas: un nivel o todos, por un género o ambos. Si cada una tiene sus 15 días, los
// tiene cualquier filtro: sus días son al menos los de la combinación más estrecha que contiene.
async function roadFilterAtoms() {
  const { ROAD_FILTER_GROUPS } = await load('js/race-filters.js');
  const [levels, genders] = ['level', 'gender'].map(key => ROAD_FILTER_GROUPS.find(group => group.key === key).options.map(option => option.value));
  const pick = (values, value) => new Set(value == null ? values : [value]);
  return [...levels, null].flatMap(level => [...genders, null].map(gender => ({ level: pick(levels, level), gender: pick(genders, gender) })));
}

// Día número RESULTS_MIN_DAYS más reciente de `dates`, o null si hay menos.
const nthDay = (dates, days) => [...new Set(dates)].sort().reverse()[days - 1] || null;

// Se queda con lo de la ventana y, antes, con lo de las combinaciones de filtros cuyo día número 15 (`starts`,
// alineado con `atoms`) queda en o antes de esa fecha: es lo que pinta la página con cualquier filtro.
function coverFilters(items, { windowKey, atoms, starts, dateOf, raceOf, matches }) {
  return items.filter(item => {
    const date = dateOf(item);
    return !date || date >= windowKey || atoms.some((atom, i) => date >= starts[i] && raceOf(item) && matches(raceOf(item), atom));
  });
}

const madridDate = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

async function snapshotCx(site, key) {
  browserEnv('es', key);
  const { supabase } = await load('js/shared.js');
  const { cxSeason } = await load('js/cx/presentation.js');
  const { cxSeasonRows, cxSeasonRounds } = await load('js/services/cx-data.js');
  const { cxResultEntries } = await load('js/cx/results-feed.js');
  const { resolveCxWinnerTeams } = await load('js/services/result-feed-context.js');
  const season = cxSeason();
  const [rows, rounds] = await Promise.all([cxSeasonRows(supabase, season), cxSeasonRounds(supabase, season)]);
  const teams = await resolveCxWinnerTeams(supabase, cxResultEntries(rows));
  const size = write(site, 'temporada-cx.json', { v: 1, season, at: new Date().toISOString(), rows, rounds: [...rounds], teams: [...teams] });
  return `ciclocross ${season}: ${rows.length} pruebas, ${teams.size} equipos, ${size}`;
}

// Ventana de loadFeed(): ancla en el último día con clasificaciones. Una sonda de fechas sitúa el día número 15
// de cada combinación de filtros, las entradas se piden de una vez y se completan por tramos si a alguna aún le
// faltan días (la sonda cuenta carreras, y las entradas agrupan algunos campeonatos).
async function snapshotRoad(site, key, lang) {
  browserEnv(lang, key);
  const { initI18n } = await load('js/i18n.js');
  await initI18n();
  const { supabase } = await load('js/shared.js');
  const { roadRaceMatches } = await load('js/race-filters.js');
  const { fetchAllRows } = await load('js/services/paged-query.js');
  const { fetchResultEntries } = await load('js/services/result-feed-entries.js');
  const { initialResultsFromKey, fillResultsWindow, RESULTS_MIN_DAYS, RESULTS_SEASON_START } = await load('js/services/result-feed-pagination.js');
  const isEn = lang === 'en';
  const today = madridDate();
  // La consulta de fechas de loadFeed(), para toda la temporada.
  const probe = await fetchAllRows(() => supabase.from('race_uci_stages').select('stageDate, race:races!inner(uciCategory, gender, name)')
    .eq('keepForWeb', true).gt('rowCount', 0).in('classKind', ['stage', 'gc'])
    .lte('stageDate', today).gte('stageDate', RESULTS_SEASON_START)
    .order('stageDate', { ascending: false }).order('id'), 1000);
  let windowKey = initialResultsFromKey(today);
  const last = probe[0]?.stageDate;
  if (last) {
    const anchored = initialResultsFromKey(last < today ? last : today);
    if (anchored < windowKey) windowKey = anchored;
  }
  const atoms = await roadFilterAtoms();
  const daysOf = (rows, atom, dateOf) => rows.filter(row => roadRaceMatches(row.race, atom)).map(dateOf).filter(Boolean);
  let fromKey = [windowKey, ...atoms.map(atom => nthDay(daysOf(probe, atom, row => row.stageDate), RESULTS_MIN_DAYS) || RESULTS_SEASON_START)].sort()[0];
  const first = await fetchResultEntries(fromKey, today, isEn);
  let entries = first.entries;
  const starts = () => atoms.map(atom => nthDay(daysOf(entries, atom, entry => entry.date), RESULTS_MIN_DAYS));
  for (let range = fillResultsWindow(fromKey); range && starts().some(start => !start); range = fillResultsWindow(fromKey)) {
    const { entries: older } = await fetchResultEntries(range.fromKey, range.toKey, isEn);
    entries = [...entries, ...older];
    fromKey = range.fromKey;
  }
  const kept = coverFilters(entries, {
    windowKey, atoms, starts: starts().map(start => start || RESULTS_SEASON_START),
    dateOf: entry => entry.date, raceOf: entry => entry.race, matches: roadRaceMatches,
  });
  const size = write(site, `resultados-carretera-${lang}.json`, { v: 1, today, windowKey, fromKey, watermark: first.watermark, at: new Date().toISOString(), entries: kept });
  return `carretera ${lang}: ${kept.length} de ${entries.length} entradas desde ${fromKey} (ventana ${windowKey}), ${size}`;
}

// Ventana de loadRoad(): ancla en el último día con vídeos. Se lee la temporada entera (las jornadas pesan
// poco) y el día número 15 de cada combinación de filtros cuenta solo lo que se ve en cualquier región: la
// página, con las emisiones de su región, ve al menos esos días.
async function snapshotVideosRoad(site, key) {
  browserEnv('es', key);
  const { supabase } = await load('js/shared.js');
  const { roadRaceMatches } = await load('js/race-filters.js');
  const { fetchRoadVideoDays, roadVideoEntries, latestVideoDate } = await load('js/services/video-feed-entries.js');
  const { initialResultsFromKey, RESULTS_MIN_DAYS, RESULTS_SEASON_START } = await load('js/services/result-feed-pagination.js');
  const today = madridDate();
  const [anchor, season] = await Promise.all([
    fetchRoadVideoDays(supabase, null, today),
    fetchRoadVideoDays(supabase, RESULTS_SEASON_START, today),
  ]);
  const windowKey = initialResultsFromKey(latestVideoDate(anchor, [], today) || today);
  const everywhere = items => (items || []).filter(item => !item.country || item.country === 'ALL');
  const entries = roadVideoEntries(season, everywhere);
  const atoms = await roadFilterAtoms();
  const starts = atoms.map(atom => nthDay(entries.filter(entry => roadRaceMatches(entry.race, atom)).map(entry => entry.date), RESULTS_MIN_DAYS) || RESULTS_SEASON_START);
  const fromKey = [windowKey, ...starts].sort()[0];
  const days = coverFilters(season, {
    windowKey, atoms, starts, dateOf: day => day.dateKey, raceOf: day => day.race, matches: roadRaceMatches,
  }).filter(day => !day.dateKey || day.dateKey >= fromKey);
  const size = write(site, 'videos-carretera.json', { v: 1, today, windowKey, fromKey, at: new Date().toISOString(), days });
  return `vídeos de carretera: ${days.length} de ${season.length} jornadas desde ${fromKey} (ventana ${windowKey}), ${size}`;
}

async function snapshotProximasRoad(site, key) {
  browserEnv('es', key);
  const { supabase } = await load('js/shared.js');
  const { loadProximasRoadRows } = await load('js/services/page-snapshots.js');
  const today = madridDate();
  const rows = await loadProximasRoadRows(supabase, today);
  const size = write(site, 'proximas-carretera.json', { v: 1, today, at: new Date().toISOString(), rows });
  return `próximas de carretera: ${rows.length} pruebas, ${size}`;
}

async function snapshotSeason(site, key) {
  browserEnv('es', key);
  const { supabase } = await load('js/shared.js');
  const { fetchSeasonBundle } = await load('js/services/page-snapshots.js');
  const { seasonCalendarYear } = await load('js/services/today-season.js');
  const year = seasonCalendarYear(madridDate());
  const bundle = await fetchSeasonBundle(supabase, year);
  const size = write(site, `temporada-${year}.json`, { v: 1, year, at: new Date().toISOString(), bundle });
  return `calendario ${year}: ${bundle.races.length} carreras, ${bundle.days.length} jornadas, ${size}`;
}

async function snapshotFichajes(site, key) {
  browserEnv('es', key);
  const { supabase } = await load('js/shared.js');
  const { fetchMarket } = await load('js/services/page-snapshots.js');
  const { SEASON } = await load('js/services/fichajes-season.js');
  const market = await fetchMarket(supabase);
  const size = write(site, `fichajes-${SEASON}.json`, { v: 1, season: SEASON, at: new Date().toISOString(), market });
  return `fichajes ${SEASON}: ${market.transfers.length} movimientos, ${market.seasons.length} equipos, ${size}`;
}

const VIEWS = {
  cx: snapshotCx,
  'road-es': (site, key) => snapshotRoad(site, key, 'es'),
  'road-en': (site, key) => snapshotRoad(site, key, 'en'),
  'videos-road': snapshotVideosRoad,
  'proximas-road': snapshotProximasRoad,
  season: snapshotSeason,
  fichajes: snapshotFichajes,
};

// Cada vista en un proceso propio: los módulos fijan el idioma al cargarse.
function runChild(site, view) {
  return new Promise(done => {
    const child = fork(SCRIPT, [site, '--view', view]);
    let message = null;
    child.on('message', value => { message = value; });
    child.on('exit', () => done(message || `${view}: sin respuesta`));
  });
}

/**
 * Escribe en `<site>/d/` las instantáneas `views` (claves de VIEWS), una tras otra, cada una en su proceso. Devuelve
 * `{ view, ok, message }` por vista; una que falla no escribe su archivo. La usa también el VPS
 * (scripts/instantaneas/instantaneas.mjs).
 */
export async function writeSnapshots(site, views) {
  const results = [];
  for (const view of views) {
    const message = await runChild(site, view);
    results.push({ view, ok: !message.startsWith('::') && !message.endsWith('sin respuesta'), message });
  }
  return results;
}

async function main(argv) {
  const site = argv[0] ? resolve(argv[0]) : null;
  if (!site) throw new Error('Uso: snapshot-paginas.mjs <_site>');
  const key = process.env.SUPABASE_ANON_KEY;
  if (!key) {
    console.log('::warning::Instantáneas de páginas: falta SUPABASE_ANON_KEY');
    return;
  }
  const view = argv[1] === '--view' ? argv[2] : null;
  if (view) {
    let message;
    try {
      message = await VIEWS[view](site, key);
    } catch (error) {
      message = `::warning::Instantánea de páginas (${view}): ${error.message}`;
    }
    process.send(message, () => process.exit(0));
    return;
  }
  const started = performance.now();
  const messages = await Promise.all(Object.keys(VIEWS).map(name => runChild(site, name)));
  for (const message of messages) console.log(message.startsWith('::') ? message : `  ${message}`);
  console.log(`Instantáneas de páginas: ${((performance.now() - started) / 1000).toFixed(2)} s`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).catch(error => console.log(`::warning::Instantáneas de páginas: ${error.message}`));
}

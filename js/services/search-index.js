// ─────────────────────────────────────────────────────────────────
//  Índice del buscador (popup de la cabecera): lectura, filtro de lo que
//  tiene página y búsqueda. Sin DOM.
//
//  Solo entra lo que se puede abrir: la competición de una prueba por etapas
//  con jornadas publicadas, la jornada de una prueba de un día con perfil o
//  documentos, cada jornada de etapa con perfil o documentos, las pruebas de
//  ciclocross publicadas y los equipos con vista propia en Fichajes. Una
//  carrera de carretera sin jornadas publicadas entra solo si tiene lista de
//  inscritos importada, y abre la lista (decisión de Dani, 2026-12-20). Las
//  canceladas no están en el índice.
//
//  Años: el civil anterior, el actual y el siguiente. La frontera entre ellos
//  no es un corte de datos sino el orden de los resultados: a igual
//  coincidencia de texto, primero lo que está en curso o por venir (de más
//  cercano a más lejano) y después lo disputado (de más reciente a más
//  antiguo). No hay nada que editar al cambiar de año.
// ─────────────────────────────────────────────────────────────────
import { fetchAllRows, fetchAllRowsParallel } from './paged-query.js';
import { readCache, writeCache } from './local-cache.js';
import { annotateDoubleSectors } from './races.js';
import { categoryRank } from './race-order.js';
import { cxClassRank, cxSeason } from '../cx/presentation.js';
import { cxIsHidden } from './cx-data.js';
import { PROFILE_PROBE_COLUMN, hasRenderableElevationProfile } from '../stage/profile-availability.js';
import { foldName } from '../name-fold.js';
import { SEASON, PREV_SEASON, DIVISIONS, SEASON_COLUMNS, PREV_SEASON_COLUMNS, buildMarket, hasTeamView, marketStripesHtml } from '../fichajes-html.js';

const MAX_RESULTS = 24;
const FRESH_MS = 15 * 60 * 1000;

const RACE_COLUMNS = 'id,name,nameEn,slug,slugEn,year,startDate,endDate,raceFormat,uciCategory,eventClass,gender,countryCode,colorHex,logoUrl,hideFlag,isCancelled,isNoClickable,startlistImportedAt,startlistProvisional';
const DAY_COLUMNS = `id,raceId,slug,slugEn,dateKey,stageNumber,isRestDay,isCancelledDay,hasAssets,profileNotViewable,${PROFILE_PROBE_COLUMN},startLocation,startLocationEn,finishLocation,finishLocationEn,neutralStartTimeUtc,countryCode`;
const CX_COLUMNS = 'id,name,nameEn,slug,slugEn,class,countryCode,venue,venueEn,dateKey,endDateKey,colorHex,logoUrl,isCancelled,cx_tournaments(name,nameEn,logoUrl)';

/** Años del índice para la fecha local `todayKey` (AAAA-MM-DD). */
function searchYears(todayKey) {
  const year = Number(String(todayKey).slice(0, 4));
  return [year - 1, year, year + 1];
}

const pick = (row, keys) => Object.fromEntries(keys.map(key => [key, row[key] ?? null]));
const RACE_KEYS = ['id', 'name', 'nameEn', 'slug', 'slugEn', 'startDate', 'endDate', 'raceFormat', 'uciCategory', 'gender', 'countryCode', 'colorHex', 'logoUrl', 'hideFlag'];
const DAY_KEYS = ['id', 'slug', 'slugEn', 'dateKey', 'stageNumber', '_stageSuffix', 'startLocation', 'startLocationEn', 'finishLocation', 'finishLocationEn', 'countryCode'];

// Misma regla que la fila de Temporada: perfil que se pueda dibujar o documentos.
const dayOpens = day => !day.isRestDay && !day.isCancelledDay && !!day.slug
  && (hasRenderableElevationProfile(day) || day.hasAssets === true);

/**
 * Carretera: pruebas con página y jornadas de etapa con página, a partir de las lecturas.
 * Sin jornadas publicadas, la prueba entra si tiene lista de inscritos: `startlist`
 * ({ provisional }) y el resultado abre la lista (js/buscador.js).
 */
export function buildRoadIndex(races, days) {
  const byRace = new Map();
  days.forEach(day => { (byRace.get(day.raceId) || byRace.set(day.raceId, []).get(day.raceId)).push(day); });
  annotateDoubleSectors(days);
  const road = [];
  const stages = [];
  for (const race of races) {
    if (race.isCancelled || race.isNoClickable || !race.slug) continue;
    const own = byRace.get(race.id) || [];
    const slim = pick(race, RACE_KEYS);
    if (!own.length) {
      if (race.startlistImportedAt) road.push({ race: slim, day: null, startlist: { provisional: race.startlistProvisional === true } });
      continue;
    }
    if (race.raceFormat === 'one_day') {
      const day = own.find(dayOpens);
      if (!day) {
        if (race.startlistImportedAt && !own.every(d => d.isCancelledDay)) {
          road.push({ race: slim, day: null, startlist: { provisional: race.startlistProvisional === true } });
        }
        continue;
      }
      road.push({ race: slim, day: pick(day, DAY_KEYS) });
      continue;
    }
    road.push({ race: slim, day: null });
    own.filter(dayOpens).forEach(day => stages.push({ race: slim, day: pick(day, DAY_KEYS) }));
  }
  return { road, stages };
}

/** Ciclocross: pruebas publicadas y con enlace. */
function buildCxIndex(rows) {
  return rows.filter(race => !race.isCancelled && race.slug).map(race => ({
    race: pick(race, ['id', 'name', 'nameEn', 'slug', 'slugEn', 'class', 'countryCode', 'venue', 'venueEn', 'dateKey', 'endDateKey', 'colorHex', 'logoUrl']),
    tournament: race.cx_tournaments ? pick(race.cx_tournaments, ['name', 'nameEn', 'logoUrl']) : null,
  }));
}

/** Equipos de las cuatro divisiones del mercado, con el nombre de la temporada anterior. */
function buildTeamIndex(seasons, prevSeasons) {
  const market = buildMarket({ seasons, prevSeasons, transfers: [], extraTeams: [], teamCountries: [] });
  return seasons.filter(season => hasTeamView(market, season.teamId)).map(season => ({
    teamId: season.teamId,
    name: season.name,
    prevName: market.teamNamePrev.get(season.teamId) || '',
    category: season.category,
    slug: market.teamIdToSlug.get(season.teamId),
    stripes: marketStripesHtml(market, season),
  }));
}

export function buildRiderIndex(riderRows, teams) {
  const teamById = new Map((teams || []).map(team => [team.teamId, team]));
  return (riderRows || []).filter(r => r?.riderId && teamById.has(r.teamId)).map(r => {
    const team = teamById.get(r.teamId);
    const name = `${(r.firstName || '').trim()} ${(r.lastName || '').trim()}`.trim();
    return {
      riderId: r.riderId,
      name,
      nationality: r.nationality || '',
      photoThumbUrl: r.photoThumbUrl || null,
      uciRank: r.uciRank ?? null,
      teamId: team.teamId,
      teamName: team.name,
      teamCategory: team.category,
    };
  });
}

/** Corredores de ciclocross con ficha propia (evitando duplicar duales ya presentes en carretera). */
export function buildCxRiderIndex(rows, roadRiders = []) {
  const roadIds = new Set(roadRiders.map(r => r.riderId));
  const out = [];
  for (const r of rows || []) {
    if (!r?.riderId) continue;
    if (r.hasRoadPage || (r.roadRiderId && roadIds.has(r.roadRiderId))) continue;
    const name = `${(r.firstName || '').trim()} ${(r.lastName || '').trim()}`.trim();
    if (!name) continue;
    out.push({
      riderId: r.riderId,
      name,
      nationality: r.nationality || '',
      photoThumbUrl: r.photoThumbUrl || null,
      teamName: r.teamName || '',
      teamCategory: r.teamCategory || '',
    });
  }
  return out;
}

async function readIndex(client, todayKey) {
  const [first, , last] = searchYears(todayKey);
  const cxSeasonKey = cxSeason(new Date(`${todayKey}T12:00:00Z`));
  const [races, days, cx, seasons, prevSeasons, riderRes, cxRiderRes] = await Promise.all([
    fetchAllRowsParallel(() => client.from('races').select(RACE_COLUMNS).in('year', searchYears(todayKey)).order('id')),
    fetchAllRowsParallel(() => client.from('race_days').select(DAY_COLUMNS)
      .eq('editorialStatus', 'published').gte('dateKey', `${first}-01-01`).lte('dateKey', `${last}-12-31`).order('id')),
    fetchAllRows(() => client.from('cx_races').select(CX_COLUMNS).eq('editorialStatus', 'published').order('id'), 1000),
    fetchAllRows(() => client.from('team_seasons').select(SEASON_COLUMNS).eq('year', SEASON).order('teamId'), 1000),
    fetchAllRowsParallel(() => client.from('team_seasons').select(PREV_SEASON_COLUMNS).eq('year', PREV_SEASON).order('teamId')),
    typeof client.rpc === 'function'
      ? fetchAllRows(() => client.rpc('season_team_riders', { p_season: SEASON }).order('riderId'), 1000).then(data => ({ data })).catch(() => ({ data: [] }))
      : Promise.resolve({ data: [] }),
    typeof client.rpc === 'function'
      ? fetchAllRows(() => client.rpc('cx_season_riders', { p_season_key: cxSeasonKey }).order('riderId'), 1000).then(data => ({ data })).catch(() => ({ data: [] }))
      : Promise.resolve({ data: [] }),
  ]);
  const teams = buildTeamIndex(seasons, prevSeasons);
  const riders = buildRiderIndex(riderRes?.data || [], teams);
  const cxRiders = buildCxRiderIndex(cxRiderRes?.data || [], riders);
  return { ...buildRoadIndex(races, days), cx: buildCxIndex(cx), teams, riders, cxRiders };
}

const CACHE_KEY = todayKey => `buscador:v4:${todayKey.slice(0, 4)}`;

/** Índice del buscador: de la copia local si es reciente; si no, de la red (con la copia como respaldo). */
export async function loadSearchIndex(client, todayKey) {
  const key = CACHE_KEY(todayKey);
  const cached = readCache(key, { maxAgeMs: FRESH_MS });
  if (cached?.fresh) return cached.data;
  try {
    const index = await readIndex(client, todayKey);
    // Nunca cachear un índice completamente vacío (ej. respuesta anómala o cliente sin datos).
    if (index.road.length || index.cx.length || index.teams.length || (index.riders?.length || 0) || (index.cxRiders?.length || 0)) writeCache(key, index);
    return index;
  } catch (error) {
    if (cached) return cached.data;
    throw error;
  }
}

// ── Búsqueda ─────────────────────────────────────────────────────
// Texto plegado de cada entrada, calculado una vez: `main` es el nombre y
// `extra` lo que solo cuenta como coincidencia secundaria (salida y llegada,
// sede, torneo, nombre anterior del equipo).
const fold = (...values) => ` ${foldName(values.filter(Boolean).join(' '))}`;

/** Entradas buscables con su texto plegado, su fecha y su rango de nivel. */
export function prepareEntries(index, lang) {
  const entries = [];
  for (const { race, day, startlist = null } of index.road) {
    entries.push({
      kind: 'race', race, day, startlist,
      main: fold(race.name, race.nameEn),
      extra: day ? fold(day.startLocation, day.startLocationEn, day.finishLocation, day.finishLocationEn) : '',
      start: race.startDate, end: race.endDate || race.startDate,
      rank: categoryRank(race.uciCategory, race.name),
    });
  }
  for (const { race, day } of index.stages) {
    entries.push({
      kind: 'stage', race, day, main: '',
      extra: fold(day.startLocation, day.startLocationEn, day.finishLocation, day.finishLocationEn),
      start: day.dateKey, end: day.dateKey,
      rank: categoryRank(race.uciCategory, race.name),
    });
  }
  for (const { race, tournament } of index.cx) {
    if (cxIsHidden(race, lang)) continue;
    entries.push({
      kind: 'cx', race, tournament,
      main: fold(race.name, race.nameEn),
      extra: fold(race.venue, race.venueEn, tournament?.name, tournament?.nameEn),
      start: race.dateKey, end: race.endDateKey || race.dateKey,
      rank: cxClassRank(race),
    });
  }
  for (const team of index.teams) {
    entries.push({
      kind: 'team', team,
      main: fold(team.name), extra: fold(team.prevName),
      start: '', end: '',
      rank: DIVISIONS.indexOf(team.category),
    });
  }
  for (const rider of (index.riders || [])) {
    entries.push({
      kind: 'rider', rider,
      main: fold(rider.name), extra: fold(rider.teamName),
      start: '', end: '',
      rank: (DIVISIONS.indexOf(rider.teamCategory) * 10000) + (rider.uciRank ?? 9999),
    });
  }
  for (const rider of (index.cxRiders || [])) {
    entries.push({
      kind: 'cx-rider', rider,
      main: fold(rider.name), extra: fold(rider.teamName),
      start: '', end: '',
      rank: 50000 + (rider.teamCategory === 'UCI' ? 0 : 1000),
    });
  }
  return entries;
}

const hasWords = (text, words) => words.every(word => text.includes(` ${word}`));

/** 4 empieza por lo tecleado, 3 todas las palabras empiezan palabras del nombre, 2 coincide lo secundario, 0 nada. */
function textScore(entry, words, joined) {
  if (entry.main) {
    if (entry.main.startsWith(` ${joined}`)) return 4;
    if (hasWords(entry.main, words)) return 3;
  }
  return entry.extra && hasWords(entry.extra, words) ? 2 : 0;
}

// Equipos y corredores antes que pruebas (-1); después, lo que está en curso o por venir (0) y lo disputado (1).
const band = (entry, todayKey) => (entry.kind === 'team' || entry.kind === 'rider' || entry.kind === 'cx-rider') ? -1 : (entry.end >= todayKey ? 0 : 1);

function compareResults(a, b, todayKey) {
  if (b.score !== a.score) return b.score - a.score;
  const bandA = band(a.entry, todayKey);
  const bandB = band(b.entry, todayKey);
  if (bandA !== bandB) return bandA - bandB;
  if (bandA === 0 && a.entry.start !== b.entry.start) return a.entry.start < b.entry.start ? -1 : 1;
  if (bandA === 1 && a.entry.end !== b.entry.end) return a.entry.end > b.entry.end ? -1 : 1;
  return a.entry.rank - b.entry.rank;
}

/**
 * Resultados para `query` (al menos dos caracteres), ordenados por relevancia:
 * `{ entry, score }`. Con `score` 2 la coincidencia está en lo secundario
 * (salida y llegada, sede, torneo, nombre anterior), no en el nombre.
 */
export function searchEntries(entries, query, todayKey) {
  const words = foldName(query).split(' ').filter(Boolean);
  const joined = words.join(' ');
  if (joined.length < 2) return [];
  return entries
    .map(entry => ({ entry, score: textScore(entry, words, joined) }))
    .filter(result => result.score > 0)
    .sort((a, b) => compareResults(a, b, todayKey))
    .slice(0, MAX_RESULTS);
}

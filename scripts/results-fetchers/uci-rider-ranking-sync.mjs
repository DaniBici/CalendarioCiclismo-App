#!/usr/bin/env node

import { fileURLToPath } from 'node:url';
import { databaseUrl, loadEnv, PG_CONNECTION_LIMITS, postgresSsl } from '../db/env.mjs';

/**
 * Ránking mundial individual UCI de carretera (DataRide) para la nota de las
 * listas de salida (docs/plans/nivel-listas-ranking-uci.md).
 *
 * - public.uci_rider_ranking guarda solo las dos últimas fechas de cada
 *   género: la vigente y la anterior. Las notas calculadas viven en races.
 * - Temporadas y ránkings se descubren en cada pasada (GetDisciplineSeasons,
 *   RankingsDiscipline), sin identificadores fijos: el cambio de temporada de
 *   octubre no necesita intervención. El ránking es móvil de 52 semanas.
 * - Lo lanza uci-team-ranking-sync.mjs --apply (cc-uci-team-ranking.service);
 *   el recálculo de notas va en el refresco de 15 minutos.
 *
 * Uso:
 *   node scripts/results-fetchers/uci-rider-ranking-sync.mjs --fetch-only
 *   node scripts/results-fetchers/uci-rider-ranking-sync.mjs --apply
 *   node scripts/results-fetchers/uci-rider-ranking-sync.mjs --backfill 2025-10-21
 *
 * --backfill recorre en orden las fechas desde la indicada: guarda cada una,
 * calcula y congela las carreras que salen hasta la siguiente, también las
 * ya congeladas (public.refresh_startlist_scores con p_only_started,
 * p_recompute_frozen y p_started_after = fin del paso anterior), y conserva al
 * final solo las dos últimas.
 *
 * Cruce con las fichas: uciProfileId es el ID de uci.org que sale del UCI ID
 * (uciProfileIdFromUciId), no el ObjectId de DataRide.
 */

const DATARIDE_BASE = 'https://dataride.uci.ch/iframe';
const DISCIPLINE_ID = 10;
const RANKING_TYPE_INDIVIDUAL = 1;
const PAGE_SIZE = 500;
const KEEP_DATES = 2;
const USER_AGENT = 'CalendarioCiclismo/uci-rider-ranking-sync (+https://calendariociclismo.app)';

// Ránking mundial élite de cada género: grupo 1 (hombres) y 2 (mujeres).
const GROUPS = [
  { gender: 'male', groupId: 1 },
  { gender: 'female', groupId: 2 },
];

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function fetchJson(path, body = null) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`${DATARIDE_BASE}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          Accept: 'application/json, text/javascript, */*; q=0.01',
          'User-Agent': USER_AGENT,
          ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' } : {}),
        },
        body,
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(`DataRide ${response.status} al consultar ${path}`);
      const text = await response.text();
      // Una petición que DataRide no acepta devuelve su página HTML de error.
      invariant(!/^\s*</.test(text), `DataRide devolvió HTML en lugar de JSON (${path})`);
      return JSON.parse(text);
    } catch (error) {
      lastError = error;
      await sleep(2000 * (attempt + 1));
    }
  }
  throw lastError;
}

function microsoftDateMillis(value) {
  const match = String(value || '').match(/Date\(([-\d]+)\)/);
  return match ? Number(match[1]) : Number.NaN;
}

/** «01/12/2026» → «2026-12-01». */
export function momentDate(moment) {
  const match = String(moment?.Name || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

function filterParams(filters, extra = {}) {
  const params = new URLSearchParams({ disciplineId: String(DISCIPLINE_ID), 'filter[logic]': 'and', ...extra });
  filters.forEach(([field, value], index) => {
    params.set(`filter[filters][${index}][field]`, field);
    params.set(`filter[filters][${index}][operator]`, 'eq');
    params.set(`filter[filters][${index}][value]`, String(value ?? ''));
  });
  return params;
}

/** Ránkings individuales élite de una temporada, por género. */
export function pickRankings(groups) {
  const rankings = (Array.isArray(groups) ? groups : [])
    .flatMap((group) => group?.Rankings || []);
  return GROUPS.map(({ gender, groupId }) => {
    const found = rankings.filter((item) => (
      Number(item.RankingTypeId) === RANKING_TYPE_INDIVIDUAL && Number(item.GroupId) === groupId
    ));
    invariant(found.length === 1, `DataRide: ${found.length} ránkings individuales del grupo ${groupId}`);
    return { gender, rankingId: Number(found[0].Id), categoryId: Number(found[0].CategoryId) };
  });
}

async function fetchSeasonRankings(season) {
  const groups = await fetchJson('/RankingsDiscipline/', filterParams(
    [['RaceTypeId', 0], ['CategoryId', 0], ['SeasonId', season.Id]],
    { take: '100', skip: '0', page: '1', pageSize: '100' },
  ));
  return pickRankings(groups);
}

async function fetchMoments(season, ranking) {
  const moments = await fetchJson(
    `/GetRankingMoments/?disciplineId=${DISCIPLINE_ID}` +
    `&disciplineSeasonId=${season.Id}&rankingId=${ranking.rankingId}`,
  );
  return moments
    .filter((moment) => Number(moment.Id) > 0 && momentDate(moment))
    .map((moment) => ({
      gender: ranking.gender,
      date: momentDate(moment),
      momentId: Number(moment.Id),
      seasonId: Number(season.Id),
      ranking,
    }));
}

/**
 * ID de uci.org de las fichas (riders_*."uciProfileId") a partir del UCI ID
 * de 11 cifras: cifras 3 a 9 sin ceros a la izquierda (10058736615 → 587366).
 * El ObjectId de DataRide es otro número y solo coincide en corredores antiguos.
 */
export function uciProfileIdFromUciId(value) {
  const digits = String(value ?? '').trim();
  if (!/^\d{11}$/.test(digits)) return null;
  const profile = Number(digits.slice(2, 9));
  return profile > 0 ? String(profile) : null;
}

/** Filas de ObjectRankings → filas de public.uci_rider_ranking (sin UCI ID, fuera). */
export function parseRankingRows(data, { gender, date, momentId, seasonId }) {
  invariant(Array.isArray(data), 'Respuesta de ránking inválida');
  return data.map((row) => {
    const rank = Number(row.Rank);
    invariant(Number.isInteger(rank) && rank > 0, `Puesto inválido para ${row.ObjectId}`);
    const uciProfileId = uciProfileIdFromUciId(row.UciId);
    if (!uciProfileId) return null;
    const dataRideId = Number(row.ObjectId);
    return {
      gender,
      rankingDate: date,
      momentId,
      disciplineSeasonId: seasonId,
      rank,
      uciProfileId,
      uciId: Number(row.UciId),
      dataRideId: Number.isInteger(dataRideId) && dataRideId > 0 ? dataRideId : null,
      points: Number(row.Points),
      sanctionPoints: row.SanctionPoints == null ? null : Number(row.SanctionPoints),
    };
  }).filter(Boolean);
}

async function fetchMomentRows(moment) {
  const rows = [];
  let total = null;
  let received = 0;
  for (let skip = 0; total === null || skip < total; skip += PAGE_SIZE) {
    const payload = await fetchJson('/ObjectRankings/', filterParams(
      [
        ['RaceTypeId', 0], ['CategoryId', moment.ranking.categoryId], ['SeasonId', moment.seasonId],
        ['MomentId', moment.momentId], ['CountryId', ''], ['IndividualName', ''], ['TeamName', ''],
      ],
      {
        rankingId: String(moment.ranking.rankingId),
        rankingTypeId: String(RANKING_TYPE_INDIVIDUAL),
        take: String(PAGE_SIZE), skip: String(skip),
        page: String(skip / PAGE_SIZE + 1), pageSize: String(PAGE_SIZE),
      },
    ));
    total = Number(payload.total);
    invariant(Number.isInteger(total) && total > 0, `${moment.gender} ${moment.date}: total inválido`);
    received += payload.data.length;
    rows.push(...parseRankingRows(payload.data, moment));
    if (!payload.data.length) break;
    await sleep(250);
  }
  invariant(
    received >= total,
    `${moment.gender} ${moment.date}: ${received} filas de ${total}`,
  );
  // Sin UCI ID no hay cruce con las fichas; si faltan muchos, algo cambió en DataRide.
  invariant(rows.length >= total * 0.95, `${moment.gender} ${moment.date}: solo ${rows.length} de ${total} con UCI ID`);
  return uniqueRiders(rows);
}

/**
 * DataRide repite a veces un corredor en la misma fecha (21-10-2025: 1.626
 * filas y 1.625 corredoras, con total 1.625). Se conserva su mejor puesto.
 */
export function uniqueRiders(rows) {
  const best = new Map();
  for (const row of rows) {
    const current = best.get(row.uciProfileId);
    if (!current || row.rank < current.rank) best.set(row.uciProfileId, row);
  }
  return [...best.values()].sort((a, b) => a.rank - b.rank);
}

/** Fechas publicadas de las temporadas ya empezadas, por género y en orden. */
async function listMoments({ since = null } = {}) {
  const seasons = (await fetchJson(`/GetDisciplineSeasons/?disciplineId=${DISCIPLINE_ID}`))
    .filter((season) => microsoftDateMillis(season.StartDate) <= Date.now())
    .sort((a, b) => Number(b.Year) - Number(a.Year));
  invariant(seasons.length, 'DataRide no tiene temporadas empezadas');
  // Sin fecha de inicio bastan la temporada en curso y la anterior.
  const scope = since
    ? seasons.filter((season) => microsoftDateMillis(season.EndDate) >= Date.parse(since))
    : seasons.slice(0, 2);
  const moments = [];
  for (const season of scope) {
    for (const ranking of await fetchSeasonRankings(season)) {
      moments.push(...await fetchMoments(season, ranking));
    }
  }
  // Una fecha por género: la de mayor momentId si DataRide la repite.
  const byKey = new Map();
  for (const moment of moments) {
    const key = `${moment.gender}:${moment.date}`;
    if (!byKey.has(key) || byKey.get(key).momentId < moment.momentId) byKey.set(key, moment);
  }
  return [...byKey.values()]
    .filter((moment) => !since || moment.date >= since)
    .sort((a, b) => a.date.localeCompare(b.date) || a.gender.localeCompare(b.gender));
}

const COLUMNS = [
  'gender', 'rankingDate', 'momentId', 'disciplineSeasonId', 'rank',
  'uciProfileId', 'uciId', 'dataRideId', 'points', 'sanctionPoints',
];

async function storedDates(client) {
  const { rows } = await client.query(
    `select gender, "rankingDate"::text as date, count(*)::int as rows
     from public.uci_rider_ranking group by 1, 2 order by 2`,
  );
  return rows;
}

async function storeMoment(client, rows) {
  await client.query('begin');
  try {
    await client.query(`set local statement_timeout = '60s'`);
    await client.query(`select pg_advisory_xact_lock(hashtext('uci_rider_ranking_sync'))`);
    for (let start = 0; start < rows.length; start += 1000) {
      const chunk = rows.slice(start, start + 1000);
      const values = [];
      const tuples = chunk.map((row, index) => {
        values.push(...COLUMNS.map((column) => row[column]));
        const base = index * COLUMNS.length;
        return `(${COLUMNS.map((_, column) => `$${base + column + 1}`).join(',')})`;
      });
      await client.query(
        `insert into public.uci_rider_ranking (${COLUMNS.map((c) => `"${c}"`).join(',')})
         values ${tuples.join(',')}
         on conflict (gender, "rankingDate", "uciProfileId") do nothing`,
        values,
      );
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

/** Borra las fechas anteriores a las KEEP_DATES últimas de cada género. */
async function pruneDates(client) {
  const { rowCount } = await client.query(
    `delete from public.uci_rider_ranking rr
     using (
       select gender, "rankingDate",
              dense_rank() over (partition by gender order by "rankingDate" desc) as pos
       from (select distinct gender, "rankingDate" from public.uci_rider_ranking) d
     ) old
     where old.pos > $1 and rr.gender = old.gender and rr."rankingDate" = old."rankingDate"`,
    [KEEP_DATES],
  );
  return rowCount;
}

/**
 * Guarda las fechas recientes que falten (como mucho las dos últimas por
 * género) y poda las anteriores. Sin apply solo informa.
 */
export async function syncRiderRanking(client, { apply = true } = {}) {
  const moments = await listMoments();
  const stored = new Set((await storedDates(client)).map((row) => `${row.gender}:${row.date}`));
  const wanted = GROUPS.flatMap(({ gender }) => (
    moments.filter((moment) => moment.gender === gender).slice(-KEEP_DATES)
  ));
  const missing = wanted.filter((moment) => !stored.has(`${moment.gender}:${moment.date}`));
  const inserted = [];
  for (const moment of missing) {
    const rows = await fetchMomentRows(moment);
    if (apply) await storeMoment(client, rows);
    inserted.push({ gender: moment.gender, date: moment.date, rows: rows.length });
  }
  const pruned = apply ? await pruneDates(client) : 0;
  const latest = Object.fromEntries(GROUPS.map(({ gender }) => [
    gender, wanted.filter((moment) => moment.gender === gender).at(-1)?.date ?? null,
  ]));
  return { latest, inserted, pruned, applied: apply };
}

export async function refreshStartlistScores(client, { today = null, onlyStarted = false, recomputeFrozen = false, startedAfter = null } = {}) {
  const { rows } = await client.query(
    'select public.refresh_startlist_scores($1::date, $2, $3, $4::date) as result',
    [today, onlyStarted, recomputeFrozen, startedAfter],
  );
  return rows[0].result;
}

async function backfill(client, since) {
  invariant(/^\d{4}-\d{2}-\d{2}$/.test(since || ''), 'Uso: --backfill AAAA-MM-DD');
  const moments = await listMoments({ since });
  const dates = [...new Set(moments.map((moment) => moment.date))].sort();
  invariant(dates.length, `Sin fechas de ránking desde ${since}`);
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  // La tabla se reconstruye desde la primera fecha: con fechas más recientes
  // guardadas, la poda borraría cada fecha antigua nada más insertarla.
  await client.query('delete from public.uci_rider_ranking');
  const steps = [];
  let previous = null;
  for (let index = 0; index < dates.length; index += 1) {
    for (const moment of moments.filter((item) => item.date === dates[index])) {
      const stored = new Set((await storedDates(client)).map((row) => `${row.gender}:${row.date}`));
      if (!stored.has(`${moment.gender}:${moment.date}`)) {
        await storeMoment(client, await fetchMomentRows(moment));
      }
    }
    await pruneDates(client);
    // Carreras que salen hasta la siguiente fecha: su ránking es este o el anterior.
    // Solo las que salen después del paso anterior: las ya hechas conservan
    // su ránking (la tabla ya no tiene esas fechas).
    const until = dates[index + 1] || today;
    const result = await refreshStartlistScores(client, {
      today: until, onlyStarted: true, recomputeFrozen: true, startedAfter: previous,
    });
    previous = until;
    steps.push({ date: dates[index], until, scored: result.scored });
    console.error(`${dates[index]} → ${until}: ${result.scored} carreras`);
  }
  const final = await refreshStartlistScores(client);
  return { steps, final, stored: await storedDates(client) };
}

async function openClient() {
  loadEnv();
  invariant(databaseUrl(), 'Falta AGENT_DATABASE_URL o DATABASE_URL');
  const { Client } = await import('pg');
  const client = new Client({
    connectionString: databaseUrl(),
    ssl: postgresSsl(databaseUrl()),
    ...PG_CONNECTION_LIMITS,
  });
  await client.connect();
  return client;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--fetch-only')) {
    const moments = await listMoments();
    const latest = GROUPS.map(({ gender }) => moments.filter((m) => m.gender === gender).at(-1));
    const summary = [];
    for (const moment of latest) {
      const rows = await fetchMomentRows(moment);
      summary.push({ gender: moment.gender, date: moment.date, rows: rows.length, first: rows[0] });
    }
    console.log(JSON.stringify({ ok: true, latest: summary }, null, 2));
    return;
  }
  const client = await openClient();
  try {
    const backfillIndex = args.indexOf('--backfill');
    if (backfillIndex >= 0) {
      console.log(JSON.stringify({ ok: true, backfill: await backfill(client, args[backfillIndex + 1]) }));
      return;
    }
    const apply = args.includes('--apply');
    const sync = await syncRiderRanking(client, { apply });
    const scores = apply ? await refreshStartlistScores(client) : null;
    console.log(JSON.stringify({ ok: true, sync, scores }));
  } finally {
    await client.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

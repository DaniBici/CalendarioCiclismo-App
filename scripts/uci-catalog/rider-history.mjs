#!/usr/bin/env node
/**
 * Temporadas UCI de los corredores con ficha, para la trayectoria.
 *
 *   node scripts/uci-catalog/rider-history.mjs fetch --season 2027 --out captura.json [--missing | --rider id,id]
 *   node scripts/uci-catalog/rider-history.mjs names captura.json
 *   node scripts/uci-catalog/rider-history.mjs sql captura.json | node scripts/db/sql.mjs
 *
 * `fetch` lee una vez la ficha oficial de cada corredor
 * (/api/team-directory/people/<UCI ID>), a una petición por segundo, y guarda
 * la captura por partes: repetir el comando sigue donde se quedó. Con
 * `--missing`, solo los que aún no tienen temporadas guardadas. `names` lista
 * los nombres de equipo sin grafía revisada en `team-names.json`; con alguno
 * pendiente, `sql` no emite nada. `sql` completa el registro de equipos por año
 * (`uci_team_seasons`) y sustituye las temporadas (`rider_uci_seasons`) de los
 * corredores capturados, sin tocar las de los demás.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { withClient } from '../db/env.mjs';
import { UCI_TEAMS_ORIGIN, uciIdFromProfile } from './source.mjs';

const USER_AGENT = 'Mozilla/5.0 (compatible)';
const INTERVAL_MS = 1000;
// Primera temporada con los equipos en `team_seasons`.
const FIRST_OWN_SEASON = 2026;
const NAMES_URL = new URL('./team-names.json', import.meta.url);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

/** Clave de un nombre UCI: sin mayúsculas, tildes, espacios ni signos. */
export const nameKey = name => clean(name).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Temporadas de carretera de una ficha UCI de persona. */
export function roadSeasons(person) {
  if (!person || !Array.isArray(person.rider)) throw new Error('Ficha UCI sin temporadas');
  return person.rider.filter(h => h?.disciplineCode === 'ROA' && clean(h.teamName) && h.teamId).map(h => ({
    year: Number(h.year), uciTeamId: String(h.teamId), teamName: clean(h.teamName), category: clean(h.teamTypeName) || null,
    status: clean(h.riderStatusName) || 'None', startDate: h.startDate || `${h.year}-01-01`, endDate: h.endDate || null,
  }));
}

/**
 * Filas de `uci_team_seasons` y `rider_uci_seasons`. En `team-names.json`,
 * `teams` distingue al filial inscrito con el nombre del primer equipo y
 * `structures` une las altas UCI distintas de un mismo equipo.
 */
export function historyRows(capture, { names, teams: own = {}, structures = {} }) {
  const teams = new Map(); const seasons = new Map();
  for (const rider of capture.riders) for (const s of rider.seasons || []) {
    const key = nameKey(s.teamName); const name = own[s.uciTeamId]?.[key] || names[key];
    if (!name) throw new Error(`Nombre de equipo sin revisar: ${s.teamName}`);
    teams.set(`${s.uciTeamId}|${s.year}`, { uciTeamId: s.uciTeamId, year: s.year, structureId: structures[s.uciTeamId] || s.uciTeamId, name, category: s.category });
    const row = { riderId: rider.riderId, riderGender: rider.riderGender, year: s.year, uciTeamId: s.uciTeamId, startDate: s.startDate, isTrainee: s.status === 'Trainee' };
    // La UCI repite a veces la misma inscripción: vale la habitual, y entre iguales, la más antigua.
    const id = `${row.riderGender}|${row.riderId}|${row.year}|${row.uciTeamId}`; const seen = seasons.get(id);
    if (!seen || (seen.isTrainee && !row.isTrainee) || (seen.isTrainee === row.isTrainee && row.startDate < seen.startDate)) seasons.set(id, row);
  }
  return { teams: [...teams.values()], seasons: [...seasons.values()] };
}

const readNames = () => JSON.parse(readFileSync(NAMES_URL, 'utf8'));
const readCapture = file => JSON.parse(readFileSync(file, 'utf8'));

async function fetchPerson(uciId) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(`${UCI_TEAMS_ORIGIN}/api/team-directory/people/${uciId}`, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000),
      });
      if (response.status === 404) return null;
      if ([401, 403].includes(response.status)) throw Object.assign(new Error(`La UCI rechaza la lectura (${response.status})`), { fatal: true });
      if (!response.ok) throw new Error(`UCI ${response.status}`);
      return await response.json();
    } catch (error) {
      if (error.fatal || attempt === 2) throw error;
      await sleep(5000 * (attempt + 1));
    }
  }
}

async function runFetch({ season, out, only, missing }) {
  const riders = await withClient(async client => (await client.query(`
    select distinct r."riderId", r."riderGender", coalesce(m."uciProfileId", w."uciProfileId") as profile,
           exists (select 1 from public.rider_uci_seasons s where s."riderId" = r."riderId" and s."riderGender" = r."riderGender") as saved
    from public.season_team_riders($1) r
    left join public.riders_men m on r."riderGender" = 'male' and m.id = r."riderId"
    left join public.riders_women w on r."riderGender" = 'female' and w.id = r."riderId"
    order by r."riderId"`, [season])).rows);
  const capture = existsSync(out) ? readCapture(out) : { season, riders: [], missing: [] };
  if (capture.season !== season) throw new Error(`La captura es de ${capture.season}`);
  const done = new Set([...capture.riders, ...capture.missing].map(r => `${r.riderGender}|${r.riderId}`));
  const pending = riders.filter(r => (!only || only.includes(r.riderId)) && !(missing && r.saved) && !done.has(`${r.riderGender}|${r.riderId}`));
  const save = () => writeFileSync(out, `${JSON.stringify(capture)}\n`);
  let next = Date.now();
  for (const [index, rider] of pending.entries()) {
    await sleep(Math.max(0, next - Date.now()));
    next = Date.now() + INTERVAL_MS;
    const base = { riderId: rider.riderId, riderGender: rider.riderGender };
    const person = rider.profile ? await fetchPerson(uciIdFromProfile(rider.profile)) : null;
    if (person) capture.riders.push({ ...base, seasons: roadSeasons(person) });
    else capture.missing.push(base);
    if (index % 25 === 24) { save(); console.error(`${index + 1} de ${pending.length}`); }
  }
  save();
  console.error(`${capture.riders.length} corredores con historial UCI, ${capture.missing.length} sin ficha`);
}

function pendingNames(capture, { names }) {
  const pending = new Map();
  for (const rider of capture.riders) for (const s of rider.seasons) {
    const key = nameKey(s.teamName);
    if (names[key]) continue;
    const item = pending.get(key) || { name: s.teamName, years: new Set(), riders: new Set(), uciTeamIds: new Set() };
    item.years.add(s.year); item.riders.add(rider.riderId); item.uciTeamIds.add(s.uciTeamId);
    pending.set(key, item);
  }
  return [...pending].map(([key, item]) => [key, item.name, `${Math.min(...item.years)}-${Math.max(...item.years)}`, item.riders.size, [...item.uciTeamIds].join(',')])
    .sort((a, b) => a[0].localeCompare(b[0]));
}

function sqlFor(capture, dictionary) {
  const { teams, seasons } = historyRows(capture, dictionary);
  const literal = value => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;
  const riders = capture.riders.map(({ riderId, riderGender }) => ({ riderId, riderGender }));
  return `insert into public.uci_team_seasons as t ("uciTeamId", year, "structureId", name, category)
select x."uciTeamId", x.year, x."structureId", x.name, x.category
from jsonb_to_recordset(${literal(teams)}) as x("uciTeamId" text, year integer, "structureId" text, name text, category text)
on conflict ("uciTeamId", year) do update
  set "structureId" = excluded."structureId", name = excluded.name, category = excluded.category, "updatedAt" = now()
  where (t."structureId", t.name, t.category) is distinct from (excluded."structureId", excluded.name, excluded.category);

with nuevos as (
  select * from jsonb_to_recordset(${literal(seasons)}) as x("riderId" text, "riderGender" text, year integer, "uciTeamId" text, "startDate" date, "isTrainee" boolean)
), capturados as (
  select * from jsonb_to_recordset(${literal(riders)}) as x("riderId" text, "riderGender" text)
), retirados as (
  delete from public.rider_uci_seasons s using capturados c
  where s."riderId" = c."riderId" and s."riderGender" = c."riderGender"
    and not exists (select 1 from nuevos n where n."riderId" = s."riderId" and n."riderGender" = s."riderGender" and n.year = s.year and n."uciTeamId" = s."uciTeamId")
)
insert into public.rider_uci_seasons as s ("riderId", "riderGender", year, "uciTeamId", "startDate", "isTrainee")
select "riderId", "riderGender", year, "uciTeamId", "startDate", "isTrainee" from nuevos
on conflict ("riderGender", "riderId", year, "uciTeamId") do update
  set "startDate" = excluded."startDate", "isTrainee" = excluded."isTrainee", "updatedAt" = now()
  where (s."startDate", s."isTrainee") is distinct from (excluded."startDate", excluded."isTrainee");

-- Desde ${FIRST_OWN_SEASON}, cada equipo del registro apunta al de la app en que están afiliados sus corredores.
with votos as (
  select u."uciTeamId", u.year, a."teamId", count(*) as n,
         bool_or(lower(regexp_replace(ts.name, '[^[:alnum:]]', '', 'g')) = lower(regexp_replace(u.name, '[^[:alnum:]]', '', 'g'))) as igual
  from public.uci_team_seasons u
  join public.rider_uci_seasons s on s."uciTeamId" = u."uciTeamId" and s.year = u.year and not s."isTrainee"
  join public.rider_team_affiliations a on a."riderId" = s."riderId" and a."riderGender" = s."riderGender" and a.year = s.year and a."affiliationType" = 'regular'
  join public.team_seasons ts on ts."teamId" = a."teamId" and ts.year = a.year
  where u.year >= ${FIRST_OWN_SEASON}
  group by u."uciTeamId", u.year, a."teamId"
), elegidos as (
  select distinct on ("uciTeamId", year) * from votos order by "uciTeamId", year, igual desc, n desc, "teamId"
)
update public.uci_team_seasons u set "teamId" = e."teamId", "updatedAt" = now()
from elegidos e where e."uciTeamId" = u."uciTeamId" and e.year = u.year and u."teamId" is distinct from e."teamId";
`;
}

async function main([command, ...args]) {
  const option = name => { const at = args.indexOf(`--${name}`); return at < 0 ? null : args[at + 1]; };
  if (command === 'fetch') {
    const season = Number(option('season')); const out = option('out');
    if (!Number.isInteger(season) || !out) throw new Error('Uso: fetch --season <año> --out <captura.json> [--missing | --rider id,id]');
    await runFetch({ season, out, only: option('rider')?.split(','), missing: args.includes('--missing') });
  } else if (command === 'names' && args[0]) {
    for (const row of pendingNames(readCapture(args[0]), readNames())) console.log(row.join('\t'));
  } else if (command === 'sql' && args[0]) {
    process.stdout.write(sqlFor(readCapture(args[0]), readNames()));
  } else throw new Error('Uso: rider-history.mjs fetch|names|sql');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}

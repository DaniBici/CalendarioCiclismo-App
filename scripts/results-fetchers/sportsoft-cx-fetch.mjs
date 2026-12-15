#!/usr/bin/env node
/**
 * SportSoft Timing (vysledky.sportsoft.cz) → documento de resultados CX (contrato
 * de cx-results-upsert.mjs). Cronometrador checo de la Janev Cup y otras pruebas
 * de Chequia y Eslovaquia.
 *
 * El enlace de una carrera es su portada `https://vysledky.sportsoft.cz/race/<id>`
 * y `categoryKeys` asigna cada competición, por su rótulo tal como lo publica la
 * portada, a una categoría propia: `{"Men / Muži": "ME", "Women / Ženy": "WE",
 * "Men Junior / Junioři": "MJ"}`. Los identificadores de competición cambian en
 * cada edición y la portada solo los enlaza cuando la competición tiene
 * resultados; antes, el rótulo figura sin enlace. Fuentes públicas sin
 * autenticación:
 *   GET https://vysledky.sportsoft.cz/race/<id>                       → competiciones (rótulo, fecha, id)
 *   GET https://live.sportsoft.cz/ajax/live/competition/<cid>/desktop → filas de la competición (directo y archivo)
 *   GET https://vysledky.sportsoft.cz/race/<id>/competition/<cid>     → PDF «Official Results» de la competición
 * El JSON trae por fila puesto (`Ovl_Pos`), dorsal, «APELLIDO Nombre», sexo, año
 * de nacimiento, ISO-2 en minúsculas, club, ID UCI de 11 dígitos (`MemberNo`),
 * tiempo acumulado, último paso (`SplitName`/`SplitOrder`, con la meta `Finish`
 * como último elemento de `s`) y estado (`FinishStatus`: OK, STD/RUN en carrera,
 * DNF, DNS, DSQ). Un corredor retirado por doblado sigue en `STD` con puesto y
 * menos pasos que el ganador: son las vueltas perdidas (`-n LAP`, sin tiempo).
 *
 * Una competición puede reunir varias categorías. Con el año de nacimiento y la
 * temporada (edad UCI = año final de la temporada − año de nacimiento) se
 * descartan las filas que no pertenecen a la categoría asignada y el puesto se
 * renumera dentro de ella: sub23, de 19 a 22 años; júnior, 17 y 18; Elite, 19 o
 * más, salvo que la carrera no tenga manga júnior de ese sexo: entonces las
 * júniors de la competición Elite cuentan en ella, como en la Janev Cup, cuya
 * general femenina oficial puntúa a las júniors de «Women / Ženy» (Kolín no tiene
 * WJ). `raceCategories` son las categorías de la carrera; por defecto, las del mapa.
 *
 *   node scripts/results-fetchers/sportsoft-cx-fetch.mjs --url https://vysledky.sportsoft.cz/race/1080 \
 *     --race-id <cxRaceId> --season-key 2026-27 --date 2026-12-05 \
 *     --map 'Men / Muži=ME,Women / Ženy=WE,Men Junior / Junioři=MJ' [--race-categories ME,WE,MJ] [--out doc.json]
 *
 * La tabla es en directo: cada categoría lleva su huella (`sourceDigest`), si el
 * ganador ha cruzado la meta (`finished`), el PDF oficial si ya existe
 * (`officialPdfUrl`) y la vuelta más lenta leída (`maxLapSeconds`) para que el
 * worker publique solo la tabla que deja de cambiar. Tiempos truncados al segundo.
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { personCase } from './cx-dataride-results.mjs';

const UA = 'calendariociclismo-bot/1.0 (+https://calendariociclismo.app)';
const BASE = 'https://vysledky.sportsoft.cz';
const LIVE = 'https://live.sportsoft.cz';
const CATEGORIES = new Set(['ME', 'WE', 'MU', 'WU', 'MJ', 'WJ']);
const STATES = { DNF: 'DNF', DNS: 'DNS', DSQ: 'DSQ', DQ: 'DSQ', OTL: 'OTL' };
const RUNNING = new Set(['OK', 'STD', 'RUN', '']);
// Edad UCI por categoría: año final de la temporada menos el de nacimiento.
const AGE_BANDS = { E: [19, Infinity], U: [19, 22], J: [17, 18] };
const clean = value => String(value ?? '').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
const text = html => clean(String(html ?? '').replace(/<[^>]*>/g, ' '));
const upperToken = token => /\p{Lu}/u.test(token) && !/\p{Ll}/u.test(token);
const hms = total => `${Math.floor(total / 3600) ? `${Math.floor(total / 3600)}:${String(Math.floor(total % 3600 / 60)).padStart(2, '0')}` : Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
const gap = total => `+${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
const isoDate = value => { const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(clean(value)); return match ? `${match[3]}-${match[2]}-${match[1]}` : null; };

/** Cualquier URL de la carrera (también la de una competición o el host live) o su número → portada canónica, que es el `sourceUrl` del enlace. */
export function sportsoftRaceUrl(value) {
  const raw = clean(value);
  if (/^[1-9]\d{0,6}$/.test(raw)) return `${BASE}/race/${raw}`;
  let parsed; try { parsed = new URL(raw); } catch { parsed = null; }
  const match = parsed && /^(?:\/index\.php)?\/race\/([1-9]\d{0,6})(?:\/competition\/\d+)?\/?$/.exec(parsed.pathname);
  if (!parsed || parsed.protocol !== 'https:' || !['vysledky.sportsoft.cz', 'live.sportsoft.cz'].includes(parsed.host) || !match) throw new Error(`URL SportSoft no reconocida: ${value}`);
  return `${BASE}/race/${match[1]}`;
}
export const sportsoftRaceId = url => /\/race\/(\d+)$/.exec(sportsoftRaceUrl(url))[1];

/** Clave de `categoryKeys`: rótulo de la competición tal como lo publica la portada («Women / Ženy»). */
export function sportsoftCompetitionKey(value) {
  const key = clean(value);
  if (!key || key.length > 80) throw new Error(`Competición SportSoft inválida: ${value}`);
  return key;
}

/** Portada de la carrera → nombre, fecha y competiciones (`id` null mientras la competición no tiene resultados). */
export function sportsoftCompetitionsFromHtml(html) {
  const source = String(html);
  const raceName = text(/<h1\b[^>]*class=["'][^"']*race-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i.exec(source)?.[1]) || null;
  const raceDate = isoDate(/<h1\b[^>]*race-title[\s\S]*?<\/h1>\s*<h5\b[^>]*>\s*(\d{2}\.\d{2}\.\d{4})/i.exec(source)?.[1]);
  const competitions = [];
  // Enlace con resultados (`<a href=…/competition/<id>>`) o rótulo sin enlace (`<span>`) antes de que los tenga.
  for (const match of source.matchAll(/<(a|span)\b([^>]*\bcompetition-item\b[^>]*)>([\s\S]*?)<\/\1>/gi)) {
    const label = text(/<div\s+class=["']fw-bold["']>([\s\S]*?)<\/div>/i.exec(match[3])?.[1]);
    if (!label) continue;
    const href = /\bhref=["']([^"']+)["']/i.exec(match[2])?.[1] || '';
    const id = /\/race\/\d+\/competition\/(\d+)/.exec(href)?.[1] || null;
    competitions.push({ label, id, date: isoDate(text(/<small>([\s\S]*?)<\/small>/i.exec(match[3])?.[1])) });
  }
  return { raceName, raceDate, competitions };
}

/** PDF de «Official Results» de la competición `competitionId` en su página; null si aún no se ha publicado. */
export function sportsoftOfficialPdf(html, competitionId) {
  const section = /<h5\b[^>]*>\s*Official Results\s*<\/h5>([\s\S]*?)(?=<h5\b|<div\s+class=["']race-selection|$)/i.exec(String(html))?.[1] || '';
  for (const match of section.matchAll(/\bhref=["'](https:\/\/cdn\.sportsoft\.cz\/data\/pdf\/\d+\/(\d+)\/[^"']+\.pdf(?:\?[^"']*)?)["']/gi)) {
    if (match[2] === String(competitionId)) return match[1];
  }
  return null;
}

/** «ZEMANOVÁ Kristýna», «ŽITNÝ Adam Jaroslav», «VAN DER POEL Mathieu» → apellidos en mayúsculas delante del nombre. */
export function sportsoftName(value) {
  const tokens = clean(value).split(' ').filter(Boolean);
  let split = 0;
  while (split < tokens.length && upperToken(tokens[split])) split++;
  if (split === 0 || split === tokens.length) return null;
  return { lastName: personCase(tokens.slice(0, split).join(' ')), firstName: tokens.slice(split).join(' ') };
}

function seconds(value) {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,]\d+)?$/.exec(clean(value));
  if (!match || Number(match[2]) > 59 && match[1] != null || Number(match[3]) > 59) return null;
  return Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

/**
 * Edad UCI de una fila fuera del rango de la categoría (Elite, sub23, júnior); false sin año. Una júnior
 * cuenta en la Elite de su sexo cuando la carrera no tiene manga júnior (`raceCategories`).
 */
export function sportsoftOutsideCategory(year, category, seasonStartYear, raceCategories = []) {
  if (!Number.isInteger(year) || !Number.isInteger(seasonStartYear)) return false;
  const age = seasonStartYear + 1 - year;
  const juniorsInElite = category[1] === 'E' && !raceCategories.includes(`${category[0]}J`);
  const [min, max] = juniorsInElite ? [AGE_BANDS.J[0], Infinity] : AGE_BANDS[category[1]];
  return age < min || age > max;
}

/**
 * Filas del JSON de una competición → filas del contrato CX. `null` mientras el
 * ganador no ha cruzado la meta. Lanza si la clasificación no es coherente:
 * puestos repetidos, más pasos que el ganador, un doblado delante de un
 * clasificado, tiempos que bajan o sexo distinto del de la categoría.
 */
export function parseSportsoftRows(items, category, { splits = [], seasonStartYear = null, raceCategories = [] } = {}) {
  const male = category.startsWith('M');
  const finishOrder = splits.length && /^finish$/i.test(clean(splits.at(-1))) ? splits.length : null;
  const ranked = []; const states = []; const warnings = []; let unfinished = 0; let excluded = 0;
  for (const [sourceRow, item] of items.entries()) {
    const name = sportsoftName(item?.Name);
    if (!name) throw new Error(`Fila ${sourceRow + 1}: nombre «${clean(item?.Name)}» sin apellido o sin nombre`);
    const gender = clean(item?.Gender).toLowerCase();
    if (gender && (gender === 'male') !== male) throw new Error(`Fila ${sourceRow + 1}: ${clean(item.Name)} no corresponde al sexo de ${category}`);
    const year = Number(item?.Year);
    const birthYear = Number.isInteger(year) && year >= 1900 && year <= new Date().getUTCFullYear() ? year : null;
    if (sportsoftOutsideCategory(birthYear, category, seasonStartYear, raceCategories)) { excluded++; continue; }
    const iso = clean(item?.Nation).toUpperCase(); const license = clean(item?.MemberNo).replace(/\s+/g, '');
    const base = { bib: /^\d+$/.test(clean(item?.RaceNo)) ? clean(item.RaceNo) : null, riderDisplay: `${name.firstName} ${name.lastName}`, ...name,
      sourceName: clean(item.Name), teamName: clean(item?.Club) || null, isoCode2: /^[A-Z]{2}$/.test(iso) ? iso : null,
      uciLicenseId: /^\d{11}$/.test(license) ? license : null, birthYear, bonusSeconds: null, sourceSortOrder: sourceRow };
    const status = clean(item?.FinishStatus).toUpperCase(); const position = Number(item?.Ovl_Pos);
    if (STATES[status]) { states.push({ ...base, rank: null, rankText: STATES[status], irm: STATES[status], gapText: null, timeText: null, timeSeconds: null }); continue; }
    if (!RUNNING.has(status)) throw new Error(`Fila ${sourceRow + 1}: estado «${clean(item.FinishStatus)}» no reconocido`);
    // 1000 es el puesto técnico de SportSoft para quien no tiene clasificación.
    if (!Number.isInteger(position) || position < 1 || position >= 1000) { unfinished++; continue; }
    ranked.push({ base, position, status, order: Number(item?.SplitOrder), time: seconds(item?.Time), lap: seconds(item?.LegTime), sourceRow });
  }
  ranked.sort((left, right) => left.position - right.position || left.sourceRow - right.sourceRow);
  const leader = ranked[0];
  if (!leader || !finishOrder || leader.status !== 'OK' || leader.order !== finishOrder) return null;
  if (leader.time == null || leader.time < 60) throw new Error(`Ganador sin tiempo de meta válido («${clean(items[leader.sourceRow]?.Time)}»)`);
  const rows = []; let lastOrder = Infinity; let lastTime = null; let lastPosition = 0; let maxLapSeconds = 0; let lapped = false;
  for (const [index, entry] of ranked.entries()) {
    const rank = index + 1;
    if (entry.position === lastPosition) throw new Error(`Puesto ${entry.position} repetido en la fuente`);
    if (!Number.isInteger(entry.order) || entry.order < 1 || entry.order > finishOrder) throw new Error(`Fila ${entry.sourceRow + 1}: paso «${entry.order}» no válido`);
    if (entry.order > lastOrder) throw new Error(`Fila ${entry.sourceRow + 1}: ${entry.order} pasos tras ${lastOrder}`);
    if (entry.position !== rank && !excluded) warnings.push({ sourceRow: entry.sourceRow, reason: `Puesto ${entry.position} de la fuente en el lugar ${rank}: se renumera dentro de la categoría` });
    lastPosition = entry.position; lastOrder = entry.order;
    if (entry.lap != null) maxLapSeconds = Math.max(maxLapSeconds, entry.lap);
    if (entry.order < finishOrder) {
      lapped = true;
      rows.push({ ...entry.base, rank, rankText: String(rank), irm: 'LAP', gapText: `-${finishOrder - entry.order} LAP`, timeText: null, timeSeconds: null });
      continue;
    }
    if (lapped) throw new Error(`Fila ${entry.sourceRow + 1}: clasificado en meta tras un doblado`);
    if (entry.time == null) throw new Error(`Fila ${entry.sourceRow + 1}: tiempo «${clean(items[entry.sourceRow]?.Time)}» no válido`);
    if (lastTime != null && entry.time < lastTime) throw new Error(`Fila ${entry.sourceRow + 1}: tiempo inferior al anterior`);
    lastTime = entry.time;
    rows.push({ ...entry.base, rank, rankText: String(rank), irm: null, timeText: hms(entry.time), timeSeconds: String(entry.time),
      gapText: rank === 1 ? null : gap(entry.time - leader.time) });
  }
  return { rows: [...rows, ...states], warnings, winnerSeconds: leader.time, laps: finishOrder, maxLapSeconds, unfinished, excluded };
}

/** Huella de una competición: cambia con cada paso por meta, cada estado y cada corrección. */
export const sportsoftDigest = items => createHash('sha1').update(JSON.stringify(
  items.map(item => [item?.RaceNo, item?.Ovl_Pos, item?.FinishStatus, item?.SplitOrder, item?.Time, item?.Year, item?.Gender]))).digest('hex');

/**
 * Competiciones leídas → documento. `map`: `{ rótulo: categoría }`. Una
 * competición sin enlace o con el ganador aún en carrera queda en `skipped`; una
 * incoherente o con fecha distinta, en `invalid`, sin afectar a las demás. Con
 * `source: 'sportsoft'` cada categoría acredita el enlace (`evidence.sportsoft`).
 */
export function buildSportsoftCxDocument({ raceUrl, raceName = null, competitions, map, raceId, seasonKey, seasonStartYear = null, raceCategories = null, dateKey, source = 'manual' }) {
  const startYear = Number.isInteger(seasonStartYear) ? seasonStartYear : Number(/^(\d{4})-\d{2}$/.exec(String(seasonKey))?.[1]) || null;
  const categories = []; const skipped = []; const invalid = []; const warnings = []; const seen = new Set();
  for (const [rawKey, category] of Object.entries(map)) {
    if (!CATEGORIES.has(category)) throw new Error(`Categoría CX inválida: ${category}`);
    if (seen.has(category)) throw new Error(`Categoría ${category} asignada a varias competiciones`);
    seen.add(category);
    const key = sportsoftCompetitionKey(rawKey);
    const read = competitions.find(item => item.key === key);
    if (!read) { skipped.push({ category, reason: `Competición «${key}» no consultada` }); continue; }
    if (read.error) { invalid.push({ category, reason: `Competición «${key}»: ${read.error}` }); continue; }
    if (!read.id) { skipped.push({ category, reason: `Competición «${key}» aún sin resultados en SportSoft` }); continue; }
    if (read.date && read.date !== dateKey) { invalid.push({ category, reason: `Competición «${key}» del ${read.date}, no del ${dateKey}` }); continue; }
    let parsed;
    try { parsed = parseSportsoftRows(read.items, category, { splits: read.splits, seasonStartYear: startYear, raceCategories: raceCategories || Object.values(map) }); }
    catch (error) { invalid.push({ category, reason: `Competición «${key}»: ${error.message}` }); continue; }
    if (!parsed) { skipped.push({ category, reason: `Competición «${key}» en curso: el ganador aún no ha cruzado la meta` }); continue; }
    warnings.push(...parsed.warnings.map(item => ({ category, ...item })));
    const pageUrl = `${raceUrl}/competition/${read.id}`;
    categories.push({ category, dateKey, sourceCompetition: key, sourceCompetitionId: read.id, laps: parsed.laps, finished: true,
      winnerSeconds: parsed.winnerSeconds, maxLapSeconds: parsed.maxLapSeconds, unfinished: parsed.unfinished, excludedByAge: parsed.excluded,
      officialPdfUrl: read.officialPdfUrl || null, sourceDigest: sportsoftDigest(read.items),
      evidence: { sourceUrl: pageUrl, ...(read.officialPdfUrl ? { officialPdfUrl: read.officialPdfUrl } : {}),
        ...(source === 'sportsoft' ? { sportsoft: { sourceUrl: raceUrl, competition: key } } : {}) },
      rows: parsed.rows });
  }
  return { schemaVersion: 1, source, disciplineId: 3, raceId, seasonKey, fetchedAt: new Date().toISOString(),
    evidence: { sourceUrl: raceUrl, timer: 'SportSoft', eventName: raceName }, categories, skipped, invalid, warnings };
}

async function get(url, fetchImpl, json) {
  const response = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json' : 'text/html' }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${url}`);
  return json ? response.json() : response.text();
}

/**
 * Lee las competiciones de `labels`. La portada da los identificadores de esa
 * edición; el JSON, las filas. La página de la competición, con el PDF oficial,
 * solo se consulta cuando el ganador ya ha cruzado la meta. Una competición que
 * falla queda con `error` sin detener las demás.
 */
export async function fetchSportsoftCompetitions(url, labels, { fetchImpl = fetch } = {}) {
  const raceUrl = sportsoftRaceUrl(url);
  const page = sportsoftCompetitionsFromHtml(await get(raceUrl, fetchImpl, false));
  if (!page.competitions.length) throw new Error('Portada SportSoft sin competiciones reconocibles');
  const competitions = [];
  for (const raw of labels) {
    const key = sportsoftCompetitionKey(raw);
    const found = page.competitions.filter(item => item.label === key);
    const ids = [...new Set(found.map(item => item.id))];
    if (!found.length) { competitions.push({ key, error: 'no existe en la portada de la carrera' }); continue; }
    if (ids.length > 1) { competitions.push({ key, error: 'rótulo repetido en la portada' }); continue; }
    const [{ id, date }] = found;
    if (!id) { competitions.push({ key, id: null, date }); continue; }
    try {
      const live = await get(`${LIVE}/ajax/live/competition/${id}/desktop`, fetchImpl, true);
      if (!Array.isArray(live?.r) || !Array.isArray(live?.s)) throw new Error('JSON de la competición sin filas ni pasos reconocibles');
      const finished = live.r.some(item => clean(item?.FinishStatus).toUpperCase() === 'OK' && /^finish$/i.test(clean(item?.SplitName)));
      const officialPdfUrl = finished ? sportsoftOfficialPdf(await get(`${raceUrl}/competition/${id}`, fetchImpl, false), id) : null;
      competitions.push({ key, id, date, items: live.r, splits: live.s, officialPdfUrl });
    } catch (error) { competitions.push({ key, id, date, error: error.message }); }
  }
  return { raceUrl, raceName: page.raceName, raceDate: page.raceDate, competitions };
}

function args(argv) {
  const out = {};
  for (let index = 0; index < argv.length; index += 2) {
    if (!argv[index].startsWith('--') || argv[index + 1] == null) throw new Error(`Argumento inválido: ${argv[index]}`);
    out[argv[index].slice(2)] = argv[index + 1];
  }
  for (const key of ['url', 'race-id', 'season-key', 'date', 'map']) if (!out[key]) throw new Error(`Falta --${key}`);
  return out;
}

async function main() {
  const options = args(process.argv.slice(2));
  const map = Object.fromEntries(options.map.split(',').map(pair => { const at = pair.lastIndexOf('='); return [clean(pair.slice(0, at)), clean(pair.slice(at + 1))]; }));
  const fetched = await fetchSportsoftCompetitions(options.url, Object.keys(map));
  const raceCategories = options['race-categories'] ? options['race-categories'].split(',').map(clean) : null;
  const document = buildSportsoftCxDocument({ ...fetched, map, raceId: options['race-id'], seasonKey: options['season-key'], dateKey: options.date, raceCategories });
  const json = JSON.stringify(document, null, 2);
  if (options.out) writeFileSync(options.out, json); else process.stdout.write(json + '\n');
  process.stderr.write(JSON.stringify({ raceName: fetched.raceName, raceDate: fetched.raceDate, categories: document.categories.map(c => ({ category: c.category,
    competition: c.sourceCompetition, rows: c.rows.length, laps: c.laps, unfinished: c.unfinished, excludedByAge: c.excludedByAge, officialPdfUrl: c.officialPdfUrl })),
  skipped: document.skipped, invalid: document.invalid }) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });

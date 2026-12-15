#!/usr/bin/env node
/**
 * RACE|RESULT (my.raceresult.com) → documento de resultados CX (contrato de
 * cx-results-upsert.mjs). Cronometraje de pruebas norteamericanas como los
 * Campeonatos Panamericanos y el DCCX de Washington, y de las pruebas UCI de
 * Polonia: wynikizawodow.eu enlaza como «WYNIKI NA ŻYWO / LIVE TIMING» su
 * cuenta de cronometrador (`my.raceresult.com/timers/4667/`), con un evento por
 * prueba.
 *
 * El enlace de una carrera es la raíz del evento `https://my.raceresult.com/<id>/`
 * y `categoryKeys` asigna cada concurso (contest) a una categoría propia:
 * `{"26": "ME"}`, o `{"26/1": "ME"}` para fijar el día del selector. Cuando un
 * campeonato publica cada día en un evento distinto, la clave lleva delante el
 * evento (`{"432964/14": "MU", "432966/9": "ME"}`) y el enlace apunta a uno de
 * ellos. API pública:
 *   GET my.raceresult.com/<id>/results/config?lang=en → key, server, contests, Tab.Config.Lists
 *   GET <server>/<id>/results/list?key=…&listname=…&contest=<n>&r=all&l=0[&selectorResult=<día>]
 * De cada concurso se lee la lista de clasificación visible («Overall Results»,
 * nunca «Lap Report»). Las columnas se localizan por su rótulo en `list.Fields`
 * (Place, Bib, Name, Team, Time y, si existe, Gap; en las listas polacas M-ce,
 * Nr, Nazwisko i Imię, Drużyna, Czas y Strata) y su posición en `DataFields`,
 * que no repite una expresión ya presente (el dorsal) y añade al final las de
 * estilo. Las listas polacas («Wyniki ogólne») traen además ID UCI, bandera y
 * año de nacimiento; la lista «Wyniki - u23/u19» del mismo concurso se ignora.
 *
 *   node scripts/results-fetchers/raceresult-cx-fetch.mjs --url https://my.raceresult.com/434035/ \
 *     --race-id <cxRaceId> --season-key 2026-27 --date 2026-11-07 \
 *     --map '21=MJ,22=WJ,23=MU,24=WU,25=WE,26=ME' [--out doc.json]
 *   (Zielona Góra 2026: --url https://my.raceresult.com/436705/ --map '10=ME,5=WE,11=MJ')
 *
 * La lista se publica en directo y sin marca de definitiva: cada categoría lleva
 * su huella (`sourceDigest`) y el número de inscritos todavía sin puesto ni
 * estado (`unfinished`) para que el worker publique solo la tabla que deja de
 * cambiar. Tiempo: el ganador lleva el absoluto («1:01:20») y el resto la
 * diferencia («+51», «+1:02»); «''» es el mismo tiempo que el anterior y
 * «-4 LAPS», vueltas perdidas (`irm=LAP` sin tiempo). Décimas truncadas al
 * segundo. Las listas norteamericanas no publican nacionalidad, licencia UCI
 * ni nacimiento: las fichas se resuelven después por nombre.
 *
 * Un concurso puede reunir varias categorías («UCI Elita Kobiety+Juniorka /
 * UCI Elite Women+Junior Women» en Zielona Góra y Włoszakowice): con el año de
 * nacimiento y la temporada (edad UCI = año final de la temporada − año de
 * nacimiento) se descartan las filas de otra edad y el puesto se renumera
 * dentro de la categoría asignada. Las júniors de un concurso Elite no cuentan
 * en la Elite (decisión del 4-12-2026 para Zielona Góra): sin manga WJ propia,
 * quedan fuera. Durante la carrera el primero figura sin tiempo de meta («Czas»
 * vacío) y la categoría sigue pendiente; los que aún ruedan tras su llegada
 * figuran un rato como «-1 LAP», por eso cada categoría lleva sus vueltas
 * (`laps`, del rótulo «- 8 okr.» o «- 8 laps») y el tiempo del ganador para que
 * el worker espere al menos vuelta y media sin cambios.
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { personCase } from './cx-dataride-results.mjs';

const UA = 'calendariociclismo-bot/1.0 (+https://calendariociclismo.app)';
const CATEGORIES = new Set(['ME', 'WE', 'MU', 'WU', 'MJ', 'WJ']);
const STATES = { DNF: 'DNF', DNS: 'DNS', DSQ: 'DSQ', DQ: 'DSQ', OTL: 'OTL', ABD: 'ABD' };
const COLUMNS = { place: /^(place|rank|pos\.?|position|pl\.?|m-ce|miejsce)$/i, bib: /^(bib|no\.?|#|nr)$/i, name: /^(name|nazwisko i imię|imię i nazwisko)$/i,
  team: /^(team|club|drużyna|klub)$/i, time: /^(time|czas)$/i, gap: /^(gap|diff\.?|behind|strata)$/i, uci: /^uci ?id$/i, year: /^(yob|year|rok)$/i };
// Sin club: «Niezrzeszony/-a» en las listas polacas, «Unattached» en las norteamericanas.
const UNATTACHED = /^(niezrzeszon[ya]|unattached|independent)$/i;
// Edad UCI por categoría: año final de la temporada menos el de nacimiento.
const AGE_BANDS = { E: [19, Infinity], U: [19, 22], J: [17, 18] };
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const hms = total => `${Math.floor(total / 3600) ? `${Math.floor(total / 3600)}:${String(Math.floor(total % 3600 / 60)).padStart(2, '0')}` : Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
const gap = total => `+${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
const upper = text => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);

/** Cualquier URL o número de evento → raíz canónica, que es el `sourceUrl` del enlace. */
export function raceresultEventUrl(value) {
  const text = clean(value);
  if (/^[1-9]\d{3,9}$/.test(text)) return `https://my.raceresult.com/${text}/`;
  let parsed; try { parsed = new URL(text); } catch { parsed = null; }
  const match = parsed && /^\/([1-9]\d{3,9})(?:\/.*)?$/.exec(parsed.pathname);
  if (!parsed || parsed.protocol !== 'https:' || parsed.host !== 'my.raceresult.com' || !match) throw new Error(`URL RaceResult no reconocida: ${value}`);
  return `https://my.raceresult.com/${match[1]}/`;
}
export const raceresultEventId = url => /^https:\/\/my\.raceresult\.com\/(\d+)\/$/.exec(raceresultEventUrl(url))[1];

/**
 * Clave de `categoryKeys`: concurso y, opcionalmente, día del selector («26»,
 * «26/2»), o evento y concurso cuando el campeonato publica cada día en un
 * evento distinto («432964/14», «432966/9/1»). El evento tiene 5–10 cifras; el
 * concurso, 1–4; el día del selector, 1–3.
 */
export function raceresultKey(value) {
  const match = /^(?:([1-9]\d{4,9})\/)?([1-9]\d{0,3})(?:\/([1-9]\d{0,2}))?$/.exec(clean(value));
  if (!match) throw new Error(`Clave RaceResult inválida: ${value}`);
  return { key: match[0], eventId: match[1] || null, contest: match[2], selector: match[3] || null };
}

/**
 * Categorías UCI que nombra un concurso («Elite Men», «U23 Women», «UCI Jr Men 17-18»;
 * «UCI Elita Kobiety+Juniorka / UCI Elite Women+Junior Women» → WE y WJ). En un
 * nombre bilingüe «polaco / inglés» cuenta la parte inglesa. Vacío para masters,
 * amateurs, categorías nacionales, escuelas y nombres no reconocidos.
 */
export function raceresultContestCategories(name) {
  const whole = clean(name).toLowerCase();
  const text = whole.includes(' / ') ? whole.split(' / ').at(-1) : whole;
  if (!text || /master|single|amat|\bcat\b|cat ?\d|novice|non.?binary|\bu ?1[0-7]\b|\b\d{1,2} ?- ?\d{1,2}\b(?<!17 ?- ?18)|\d+\+/.test(text)) return [];
  const women = /\b(women|woman|female|ladies|femmes?|dames)\b/.test(text); const men = /\b(men|man|male|hommes?|heren)\b/.test(text);
  if (women === men) return [];
  const ages = text.split('+').map(part => /\bu ?23\b|under ?23|espoir/.test(part) ? 'U' : /\bj(unio)?rs?\b|junior|17 ?- ?18/.test(part) ? 'J' : /\belite\b/.test(part) ? 'E' : null);
  if (ages.includes(null)) return [];
  return [...new Set(ages)].map(age => `${women ? 'W' : 'M'}${age}`);
}
/** Categoría única que nombra un concurso, o null (también para un concurso conjunto). */
export function raceresultContestCategory(name) {
  const found = raceresultContestCategories(name);
  return found.length === 1 ? found[0] : null;
}

/** Edad UCI de una fila fuera del rango de la categoría (Elite, sub23, júnior); false sin año o sin temporada. */
export function raceresultOutsideCategory(year, category, seasonStartYear) {
  if (!Number.isInteger(year) || !Number.isInteger(seasonStartYear) || !category) return false;
  const age = seasonStartYear + 1 - year; const [min, max] = AGE_BANDS[category[1]];
  return age < min || age > max;
}

// «1:01:20», «43:21», «43:21.4», «+03», «+1:02» → segundos enteros (décimas truncadas); otro texto → null.
export function raceresultSeconds(value) {
  const match = /^\+?(?:(\d+):)?(?:(\d{1,2}):)?(\d{1,2})(?:[.,]\d+)?$/.exec(clean(value));
  if (!match) return null;
  const [h, m] = match[2] == null ? [0, Number(match[1] || 0)] : [Number(match[1]), Number(match[2])];
  return h * 3600 + m * 60 + Number(match[3]);
}
const isGap = value => /^\+/.test(clean(value)) && raceresultSeconds(value) != null;
const isAbsolute = value => !/^\+/.test(clean(value)) && /:/.test(clean(value)) && raceresultSeconds(value) != null;
const sameTime = value => /^(''|"|s\.?\s?t\.?|=)$/i.test(clean(value));
const lapsBehind = value => { const match = /^-\s?(\d+)\s*laps?$/i.exec(clean(value)); return match ? Number(match[1]) : null; };
const empty = value => /^(|-+|—)$/.test(clean(value));

/**
 * «VAN KEMPEN, Jules» o «KRZYSTAŁA Zuzanna» (apellidos en mayúsculas delante, sin coma) →
 * nombre y apellido; el apellido en mayúsculas sostenidas se normaliza.
 */
export function raceresultName(value) {
  const match = /^([^,]+),\s*(.+)$/.exec(clean(value));
  if (!match) {
    const tokens = clean(value).split(' ').filter(Boolean); let split = 0;
    // Un guion suelto une apellidos compuestos («MAĆKOWIAK - ŚWIERKOWSKI Filip»).
    while (split < tokens.length && (upper(tokens[split]) || /^[-–]$/.test(tokens[split]) && upper(tokens[split + 1] || ''))) split++;
    if (split === 0 || split === tokens.length || tokens.slice(split).some(upper)) return { firstName: null, lastName: null };
    return { firstName: tokens.slice(split).join(' '), lastName: personCase(tokens.slice(0, split).join(' ').replace(/\s*[-–]\s*/g, '-')) };
  }
  const last = clean(match[1]); const first = clean(match[2]);
  return { firstName: upper(first) ? personCase(first) : first, lastName: upper(last) ? personCase(last) : last };
}

/** Lista de RaceResult → filas con rótulo de columna. Lanza si faltan columnas o no cuadran. */
export function parseRaceresultList(json) {
  if (json?.error) throw new Error(`RaceResult responde «${clean(json.error)}»`);
  const fields = json?.list?.Fields; const dataFields = json?.DataFields;
  if (!Array.isArray(fields) || !Array.isArray(dataFields)) throw new Error('Lista RaceResult sin Fields ni DataFields');
  // Cada columna está en la posición de su expresión: las dos primeras son el dorsal y el ID internos.
  const positions = fields.map(field => dataFields.indexOf(field.Expression));
  if (dataFields[1] !== 'ID' || positions.some(position => position < 0) || new Set(positions).size !== positions.length) {
    throw new Error(`Columnas RaceResult inesperadas: ${dataFields.join(' | ')}`);
  }
  const index = {};
  for (const [name, pattern] of Object.entries(COLUMNS)) {
    const found = fields.map((field, position) => pattern.test(clean(field.Label)) ? positions[position] : -1).filter(position => position >= 0);
    if (found.length > 1) throw new Error(`Columna RaceResult «${name}» repetida`);
    if (found.length) index[name] = found[0];
  }
  const nation = fields.map((field, position) => /^NATION(\.FLAG)?$/i.test(clean(field.Expression)) ? positions[position] : -1).filter(position => position >= 0);
  if (nation.length === 1) index.nation = nation[0];
  for (const name of ['place', 'bib', 'name', 'time']) if (index[name] == null) throw new Error(`Lista RaceResult sin columna «${name}»: ${fields.map(field => field.Label).join(' | ')}`);
  // Club recortado por la expresión («left([CLUB];30)»): un nombre de esa longitud puede estar cortado.
  const teamField = index.team != null ? fields[positions.indexOf(index.team)] : null;
  const teamCut = Number(/^left\(\[?club\]?;\s*(\d+)\)$/i.exec(clean(teamField?.Expression))?.[1]) || null;
  const groups = []; const flat = (data, label) => Array.isArray(data) ? groups.push({ label, rows: data }) : Object.entries(data || {}).forEach(([key, value]) => flat(value, key));
  flat(json.data, '');
  const laps = [...new Set(groups.map(group => Number(/(?:^|\s)-\s*(\d{1,2})\s*(?:okr\.?|laps?)(?:\s|$|\()/i.exec(group.label)?.[1]) || null))];
  const rows = groups.flatMap(group => group.rows).map(cells => {
    const row = { id: clean(cells[1]), place: clean(cells[index.place]).replace(/\.$/, ''), bib: clean(cells[index.bib]),
      name: clean(cells[index.name]), team: index.team != null ? clean(cells[index.team]) : '', time: clean(cells[index.time]),
      gap: index.gap != null ? clean(cells[index.gap]) : '' };
    if (teamCut && [...row.team].length === teamCut) row.teamTruncated = true;
    if (index.uci != null) row.uci = clean(cells[index.uci]).replace(/\s+/g, '');
    if (index.year != null) row.year = clean(cells[index.year]);
    if (index.nation != null) row.nation = /flags\/([A-Z]{2})\.svg/i.exec(clean(cells[index.nation]))?.[1]?.toUpperCase() || /^[A-Z]{2}$/i.exec(clean(cells[index.nation]))?.[0]?.toUpperCase() || '';
    return row;
  });
  return { headline: clean(json.list.HeadLine2), selectors: (json.list.SelectorResults || []).map(item => ({ id: String(item.ResultID), label: clean(item.ShowAs) })),
    laps: laps.length === 1 ? laps[0] : null, rows };
}

/**
 * Filas de un concurso → filas del contrato CX. Las filas sin puesto ni estado
 * (aún en carrera o sin salida marcada) quedan fuera y se cuentan en `unfinished`;
 * un estado sin puesto puede figurar en la columna del tiempo («DNF» en «Czas»).
 * Con `category` y `seasonStartYear`, las filas con año de nacimiento de otra
 * edad se descartan (`excluded`) y el puesto se renumera; los tiempos y las
 * diferencias siguen referidos al primero de la fuente. Mientras el primero no
 * tiene tiempo de meta, `inProgress` y sin filas. Lanza si la clasificación no
 * es coherente: puestos que no crecen, tiempos que bajan, un clasificado tras
 * un estado o tras un doblado, o texto desconocido.
 */
export function parseRaceresultRows(sourceRows, { category = null, seasonStartYear = null } = {}) {
  const rows = []; const warnings = []; let unfinished = 0; let excluded = 0;
  let reference = null; let winnerSeconds = null; let lastSeconds = null; let lastPlace = 0; let lastLaps = 0; let stateSeen = null;
  for (const [sourceRow, item] of sourceRows.entries()) {
    const year = Number(item.year);
    const birthYear = /^\d{4}$/.test(item.year ?? '') && year >= 1900 && year <= new Date().getUTCFullYear() ? year : null;
    const outside = raceresultOutsideCategory(birthYear, category, seasonStartYear);
    const state = STATES[item.place.toUpperCase()] || (empty(item.place) ? STATES[item.time.toUpperCase()] || STATES[item.gap.toUpperCase()] : null);
    if (!state && empty(item.place)) { if (outside) excluded++; else unfinished++; continue; }
    const base = () => {
      const { firstName, lastName } = raceresultName(item.name);
      if (!firstName || !lastName) throw new Error(`Fila ${sourceRow + 1}: nombre «${item.name}» sin apellido`);
      const uci = /^\d{11}$/.test(item.uci ?? '') ? item.uci : null; const iso = /^[A-Z]{2}$/.test(item.nation ?? '') ? item.nation : null;
      const team = UNATTACHED.test(item.team) ? null : item.team || null;
      return { bib: /^\d+$/.test(item.bib) ? item.bib : null, riderDisplay: `${firstName} ${lastName}`, firstName, lastName,
        sourceName: item.name, teamName: team, ...(item.teamTruncated && team ? { teamNameTruncated: true } : {}), isoCode2: iso,
        ...(uci ? { uciLicenseId: uci } : {}), ...(birthYear ? { birthYear } : {}), bonusSeconds: null, sourceSortOrder: sourceRow };
    };
    if (state) {
      stateSeen = stateSeen || state;
      if (outside) { excluded++; continue; }
      rows.push({ ...base(), rank: null, rankText: state, irm: state, gapText: null, timeText: null, timeSeconds: null }); continue;
    }
    if (!/^\d+$/.test(item.place)) throw new Error(`Fila ${sourceRow + 1}: puesto «${item.place}» no reconocido`);
    if (stateSeen) throw new Error(`Fila ${sourceRow + 1}: clasificado tras un ${stateSeen}`);
    const place = Number(item.place);
    if (place <= lastPlace) throw new Error(`Fila ${sourceRow + 1}: puesto ${place} no posterior a ${lastPlace}`);
    lastPlace = place;
    const laps = lapsBehind(item.time) ?? lapsBehind(item.gap);
    let seconds = null;
    if (laps != null) {
      if (reference == null) throw new Error('Fila 1: el ganador figura con vueltas perdidas');
      if (laps < lastLaps) throw new Error(`Fila ${sourceRow + 1}: ${laps} vueltas perdidas tras ${lastLaps}`);
      lastLaps = laps;
    } else {
      if (lastLaps) throw new Error(`Fila ${sourceRow + 1}: clasificado con tiempo tras un doblado`);
      const absolute = isAbsolute(item.time) ? raceresultSeconds(item.time) : null;
      const behind = isGap(item.gap) ? raceresultSeconds(item.gap) : isGap(item.time) ? raceresultSeconds(item.time) : null;
      // El primero aún en carrera: sin tiempo de meta, la tabla es la del paso por meta en curso.
      if (reference == null && absolute == null && empty(item.time)) return { rows: [], warnings: [], unfinished, winnerSeconds: null, excluded, inProgress: true };
      if (reference == null) seconds = absolute;
      else if (absolute != null) {
        if (behind != null && Math.abs(absolute - reference - behind) > 1) throw new Error(`Fila ${sourceRow + 1}: tiempo ${item.time} y diferencia ${item.gap} no cuadran`);
        seconds = absolute;
      } else if (behind != null) seconds = reference + behind;
      else if (sameTime(item.time) || sameTime(item.gap)) seconds = lastSeconds;
      if (seconds == null || seconds <= 0) throw new Error(`Fila ${sourceRow + 1}: tiempo «${item.time}»${item.gap ? ` / «${item.gap}»` : ''} no reconocido`);
      if (lastSeconds != null && seconds < lastSeconds) throw new Error(`Fila ${sourceRow + 1}: tiempo inferior al anterior`);
      if (reference == null) reference = seconds;
      lastSeconds = seconds;
    }
    if (outside) { excluded++; continue; }
    const rank = rows.filter(row => row.rank != null).length + 1;
    if (place !== rank && !excluded) warnings.push({ sourceRow, reason: `Puesto ${place} de la fuente en el lugar ${rank}: se renumera dentro de la categoría` });
    if (laps != null) {
      if (rank === 1) throw new Error(`Fila ${sourceRow + 1}: el primero de la categoría figura con vueltas perdidas`);
      rows.push({ ...base(), rank, rankText: String(rank), irm: 'LAP', gapText: `-${laps} LAP`, timeText: null, timeSeconds: null });
      continue;
    }
    if (rank === 1) winnerSeconds = seconds;
    rows.push({ ...base(), rank, rankText: String(rank), irm: null, timeText: hms(seconds), timeSeconds: String(seconds),
      gapText: rank === 1 ? null : gap(seconds - winnerSeconds) });
  }
  return { rows, warnings, unfinished, winnerSeconds, excluded, inProgress: false };
}

/** Huella de una lista: cambia con cada llegada y con cualquier corrección. */
export const raceresultDigest = sourceRows => createHash('sha1').update(JSON.stringify(sourceRows)).digest('hex');

/**
 * Lista de clasificación visible de un concurso en la configuración del evento. Con
 * varias (polacas: «Wyniki ogólne», «Wyniki Juniorka/U23», «Mistrzostwa woj.»), la
 * general: la que se llama «Overall Results» o «Wyniki ogólne» o, si no, la única que
 * no es un subconjunto por edad (age, U23, junior).
 */
export function raceresultResultsList(config, contest) {
  const lists = (config?.Tab?.Config?.Lists || config?.TabConfig?.Lists || []).filter(list => list.Mode !== 'hidden'
    && !/lap report|photo finish/i.test(`${list.Name} ${list.ShowAs}`) && /results|wyniki/i.test(`${list.ShowAs} ${list.Name}`));
  const own = lists.filter(list => String(list.Contest) === String(contest));
  let found = own.length ? own : lists.filter(list => String(list.Contest) === '0');
  const overall = found.filter(list => /^(overall results|wyniki ogólne)$/i.test(clean(list.ShowAs)) && !/amator/i.test(list.Name));
  if (new Set(found.map(list => list.Name)).size > 1 && overall.length) found = overall;
  // Boulder 2026: «Overall Results {no points}» y «Overall Results w Age» (ShowAs «U23 Men RESULT»).
  // Sin la general por rótulo, se descartan las listas que son un subconjunto por edad.
  if (new Set(found.map(list => list.Name)).size > 1) {
    const general = found.filter(list => !/\b(age|u\s?\d{2}|sub-?\d{2}|junior\w*|juniorka)\b/i.test(`${list.ShowAs} ${list.Name.split('|').pop()}`));
    if (new Set(general.map(list => list.Name)).size === 1) found = general;
  }
  const names = [...new Set(found.map(list => list.Name))];
  if (names.length !== 1) throw new Error(names.length ? `Varias listas de clasificación para el concurso ${contest}: ${names.join(' | ')}` : `Sin lista de clasificación visible para el concurso ${contest}`);
  return names[0];
}

/**
 * Concursos leídos → documento. `map`: `{ concurso[/día]: categoría }` o
 * `{ evento/concurso[/día]: categoría }`. `categoryDates` fija la fecha civil de
 * cada categoría (un campeonato con mangas en días distintos); sin ella se usa
 * `dateKey`. Un concurso sin clasificados queda en `skipped`; uno incoherente o
 * cuyo nombre no es la categoría asignada, en `invalid`, sin afectar a los demás.
 * Con `source: 'raceresult'` cada categoría acredita su evento en
 * `evidence.raceresult`.
 */
export function buildRaceresultCxDocument({ eventUrl, eventName = null, events = null, contests, map, raceId, seasonKey, seasonStartYear = null, dateKey, categoryDates = null, source = 'manual' }) {
  const startYear = Number.isInteger(seasonStartYear) ? seasonStartYear : Number(/^(\d{4})-\d{2}$/.exec(String(seasonKey))?.[1]) || null;
  const categories = []; const skipped = []; const invalid = []; const warnings = []; const seen = new Set();
  for (const [rawKey, category] of Object.entries(map)) {
    if (!CATEGORIES.has(category)) throw new Error(`Categoría CX inválida: ${category}`);
    if (seen.has(category)) throw new Error(`Categoría ${category} asignada a varios concursos`);
    seen.add(category);
    const { key } = raceresultKey(rawKey);
    const read = contests.find(item => item.key === key);
    if (!read) { skipped.push({ category, reason: `Concurso ${key} no consultado` }); continue; }
    if (read.error) { invalid.push({ category, reason: `Concurso ${key}: ${read.error}` }); continue; }
    if (!raceresultContestCategories(read.contestName).includes(category)) { invalid.push({ category, reason: `Concurso ${key} «${read.contestName}» no corresponde a ${category}` }); continue; }
    let parsed;
    try { parsed = parseRaceresultRows(read.rows, { category, seasonStartYear: startYear }); } catch (error) { invalid.push({ category, reason: `${read.contestName}: ${error.message}` }); continue; }
    if (parsed.inProgress) { skipped.push({ category, reason: `Concurso «${read.contestName}» en curso: el primero aún no ha terminado` }); continue; }
    if (!parsed.rows.some(row => row.rank != null)) { skipped.push({ category, reason: `Concurso «${read.contestName}» aún sin clasificados en RaceResult` }); continue; }
    warnings.push(...parsed.warnings.map(item => ({ category, ...item })));
    const contestEventUrl = read.eventUrl || eventUrl;
    categories.push({ category, dateKey: categoryDates?.[category] || dateKey, sourceContest: key, sourceContestName: read.contestName, sourceList: read.listName, sourceSelector: read.selector,
      sourceHeadline: read.headline, sourceDigest: raceresultDigest(read.rows), unfinished: parsed.unfinished, excludedByAge: parsed.excluded,
      laps: read.laps ?? null, winnerSeconds: parsed.winnerSeconds,
      evidence: { sourceUrl: `${contestEventUrl}#${read.contest}`, ...(source === 'raceresult' ? { raceresult: { sourceUrl: contestEventUrl, contest: key } } : {}) },
      rows: parsed.rows });
  }
  return { schemaVersion: 1, source, disciplineId: 3, raceId, seasonKey, fetchedAt: new Date().toISOString(),
    evidence: { sourceUrl: eventUrl, timer: 'RACE|RESULT', eventName, ...(events?.length > 1 ? { events } : {}) }, categories, skipped, invalid, warnings };
}

async function getJson(url, fetchImpl) {
  const response = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${url.replace(/key=[^&]+/, 'key=…')}`);
  return response.json();
}

async function raceresultEventConfig(eventUrl, fetchImpl) {
  const eventId = raceresultEventId(eventUrl);
  const config = await getJson(`https://my.raceresult.com/${eventId}/results/config?lang=en`, fetchImpl);
  // Servidores de listas: `my1`…`my4` y los regionales (`my-us-1`, Boulder Cup 2026).
  if (!config?.key || !/^my(?:\d+|-[a-z]{2}-\d+)?\.raceresult\.com$/.test(config.server || '')) throw new Error('Configuración RaceResult sin clave ni servidor reconocido');
  return { eventId, eventUrl, config };
}

/**
 * Lee los concursos de `keys` («26», «26/2», «<evento>/<concurso>[/día]»). Cada
 * clave puede fijar su propio evento; sin prefijo se usa el del enlace. Sin día
 * fijado se usa la lista por defecto; si sale vacía y el selector ofrece días,
 * el único día con inscritos. Un concurso que falla queda con `error` sin
 * detener los demás; el fallo del evento del enlace sí detiene la lectura.
 */
export async function fetchRaceresultContests(url, keys, { fetchImpl = fetch } = {}) {
  const linkEventUrl = raceresultEventUrl(url);
  const parsed = keys.map(raw => ({ raw, ...raceresultKey(raw) }));
  const eventUrls = [...new Set(parsed.map(item => item.eventId ? `https://my.raceresult.com/${item.eventId}/` : linkEventUrl))];
  const events = new Map();
  for (const eventUrl of eventUrls) {
    try { events.set(eventUrl, await raceresultEventConfig(eventUrl, fetchImpl)); }
    catch (error) {
      if (eventUrl === linkEventUrl) throw error;
      events.set(eventUrl, { eventId: raceresultEventId(eventUrl), eventUrl, error: error.message });
    }
  }
  const contests = [];
  for (const { raw, key, eventId, contest, selector } of parsed) {
    const eventUrl = eventId ? `https://my.raceresult.com/${eventId}/` : linkEventUrl;
    const event = events.get(eventUrl);
    const contestName = clean(event?.config?.contests?.[contest]);
    const listUrl = (listName, day) => `https://${event.config.server}/${event.eventId}/results/list?key=${encodeURIComponent(event.config.key)}`
      + `&listname=${encodeURIComponent(listName)}&page=results&contest=${contest}&r=all&l=0${day ? `&selectorResult=${day}` : ''}`;
    try {
      if (event.error) throw new Error(event.error);
      if (!contestName) throw new Error('no existe en el evento');
      const listName = raceresultResultsList(event.config, contest);
      let list = parseRaceresultList(await getJson(listUrl(listName, selector), fetchImpl)); let used = selector;
      if (!selector && !list.rows.length && list.selectors.length) {
        const filled = [];
        for (const option of list.selectors) {
          const candidate = parseRaceresultList(await getJson(listUrl(listName, option.id), fetchImpl));
          if (candidate.rows.length) filled.push({ option, candidate });
        }
        if (filled.length > 1) throw new Error(`inscritos en varios días del selector (${filled.map(item => item.option.label).join(', ')}); fijar el día en la clave`);
        if (filled.length) { list = filled[0].candidate; used = filled[0].option.id; }
      }
      contests.push({ key, eventId: event.eventId, eventUrl, contest, selector: used, contestName, listName, headline: list.headline, laps: list.laps, rows: list.rows });
    } catch (error) {
      contests.push({ key, eventId: event.eventId ?? eventId ?? null, eventUrl, contest, selector, contestName: contestName || null, error: error.message });
    }
  }
  const link = events.get(linkEventUrl);
  return { eventUrl: linkEventUrl, eventName: clean(link?.config?.eventname) || null, eventOver: !!link?.config?.EventOver,
    events: eventUrls.map(eventUrl => { const event = events.get(eventUrl);
      return { eventUrl, eventId: event?.eventId ?? raceresultEventId(eventUrl), eventName: clean(event?.config?.eventname) || null,
        eventOver: !!event?.config?.EventOver, ...(event?.error ? { error: event.error } : {}) };
    }),
    contests };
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
  const map = Object.fromEntries(options.map.split(',').map(pair => pair.split('=').map(clean)));
  const fetched = await fetchRaceresultContests(options.url, Object.keys(map));
  const document = buildRaceresultCxDocument({ ...fetched, map, raceId: options['race-id'], seasonKey: options['season-key'], dateKey: options.date });
  const json = JSON.stringify(document, null, 2);
  if (options.out) writeFileSync(options.out, json); else process.stdout.write(json + '\n');
  process.stderr.write(JSON.stringify({ eventOver: fetched.eventOver, categories: document.categories.map(c => ({ category: c.category, contest: c.sourceContestName,
    rows: c.rows.length, unfinished: c.unfinished, excludedByAge: c.excludedByAge, laps: c.laps })), skipped: document.skipped, invalid: document.invalid }) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { process.stderr.write(error.message + '\n'); process.exitCode = 1; });

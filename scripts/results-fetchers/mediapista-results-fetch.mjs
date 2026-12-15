#!/usr/bin/env node
/**
 * Mediapista (mediapista.com), cronometrador chileno: resultados de una vuelta
 * por etapas leídos del HTML público.
 *
 * La página de la edición (/es/ruta/edicion/<código>) enlaza una página por
 * etapa (/es/ruta/evento/<id>), que reúne llegada, general y acumuladas de
 * equipos, puntos, montaña y categorías. La etapa se identifica por la fecha
 * que declara su página, contrastada con la jornada.
 *
 * Mediapista publica los sprints y la montaña durante la carrera y marca esas
 * acumuladas como «Resultado temporal»: se omiten hasta que pierden la marca.
 * Tras la llegada la marca desaparece antes de que se añadan los puntos y las
 * bonificaciones de meta (Biobío 2026, etapa 1: general sin los 10 s del
 * ganador): general, puntos y jóvenes esperan a que el bloque «(meta)» de los
 * puntos del día tenga filas.
 * Una etapa solo se emite cuando la cabecera publica el «Tiempo ganador» y
 * coincide con el primero de la llegada: en los circuitos la llegada recoge
 * antes los pasos por meta de cada vuelta.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fnv1aCodeUnits, synthEventId, synthRaceId } from './pdf-results-ids.mjs';

const BASE = 'https://mediapista.com';
const UA = 'calendariociclismo.app results sync (+https://calendariociclismo.app)';
const FINAL_SLOT = 99;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const IRM = { DNF: 'DNF', DNS: 'DNS', DSQ: 'DSQ', OTL: 'OTL' };
const log = (message) => process.stderr.write(`${message}\n`);

export const suggestCompetitionId = (code) => -(fnv1aCodeUnits(`mediapista:${code}`) % 200000 || 1);

const decode = (value) => value.replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const clean = (value) => decode(String(value ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Páginas de etapa de una edición, en el orden publicado. */
export function eventIds(html) {
  return [...new Set([...String(html).matchAll(/href="\/es\/ruta\/evento\/(\d+)"/g)].map((match) => Number(match[1])))];
}

/** Fecha de la etapa: «Miércoles 2 diciembre 2026 09:30». */
export function eventDate(html) {
  const match = clean(html.slice(0, html.indexOf('id="resultados"'))).match(/Fecha \S+ (\d{1,2}) (\p{L}+) (20\d{2})/u);
  const month = match ? MONTHS.indexOf(match[2].toLowerCase()) + 1 : 0;
  return month ? `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}` : null;
}

/** «Tiempo ganador 2:17:34 - 46.93 km/h» de la cabecera; null mientras no se publica. */
export function winnerTime(html) {
  const match = clean(html.slice(0, html.indexOf('id="resultados"'))).match(/Tiempo ganador (\d{1,3}(?::\d{2}){1,2})\b/);
  return match ? timeText(match[1]) : null;
}

/** Contenido de un bloque desplegable hasta el siguiente `id` de bloque. */
function block(html, id) {
  const start = html.indexOf(`id="${id}"`);
  if (start < 0) return null;
  const next = html.slice(start + 1).search(/\sid="(?:acumulada|clasificacion|categoria|todas|general|resultados)/);
  return next < 0 ? html.slice(start) : html.slice(start, start + 1 + next);
}

/** Identificador del bloque cuyo botón lleva el rótulo pedido. */
function target(html, prefix, label) {
  for (const match of html.matchAll(/data-bs-target="#([\w-]+)"[^>]*>([^<]*)</g)) {
    if (match[1].startsWith(prefix) && clean(match[2]).toLowerCase() === label) return match[1];
  }
  return null;
}

const rowsOf = (html) => String(html ?? '').split(/<div class="row (?:py-2|p-2)\s[^"]*\bfiltrable">/).slice(1);
const seconds = (value) => value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
const timeText = (value) => {
  const total = seconds(value);
  return `${Math.floor(total / 3600)}:${String(Math.floor(total / 60) % 60).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
const gapText = (total) => {
  const tail = String(total % 60).padStart(2, '0');
  if (total < 60) return `+${total}`;
  return total < 3600 ? `+${Math.floor(total / 60)}:${tail}` : `+${Math.floor(total / 3600)}:${String(Math.floor(total / 60) % 60).padStart(2, '0')}:${tail}`;
};
const ABSOLUTE = /(?<![+\d:-])\d{1,3}(?::\d{2}){1,2}(?![\d:])/;

function athlete(row) {
  const bib = row.match(/resultado-dorsal[^>]*>\s*(\d+)\s*</)?.[1] ?? null;
  const details = row.slice(row.indexOf('text-start'));
  const name = clean(details.match(/<div class="col-12">([\s\S]*?)<\/div>/)?.[1]);
  const teamName = clean(details.match(/<small[^>]*>([\s\S]*?)<\/small>/)?.[1]) || null;
  return { bib, riderDisplay: name || null, teamName };
}

const position = (row) => clean(row.slice(row.indexOf('>') + 1)).split(' ')[0];

/** Filas con tiempo: llegada, general y categorías. El estado va en el puesto. */
export function timedRows(html) {
  return rowsOf(html).map((row) => {
    const place = position(row);
    const rider = athlete(row);
    if (!rider.bib) throw new Error(`fila sin dorsal (${place})`);
    if (IRM[place]) return { rank: null, rankText: place, ...rider, resultValue: null, timeText: null, gapText: null, points: null, irm: IRM[place] };
    if (!/^\d+$/.test(place)) throw new Error(`puesto no reconocido: ${place} (dorsal ${rider.bib})`);
    const time = clean(row).match(ABSOLUTE)?.[0];
    if (!time) throw new Error(`dorsal ${rider.bib} sin tiempo`);
    const value = timeText(time);
    return { rank: Number(place), rankText: place, ...rider, resultValue: value, timeText: value, gapText: null, points: null, irm: null };
  });
}

/** Acumuladas de puntos y montaña. */
export function pointRows(html) {
  return rowsOf(html).map((row) => {
    const rank = Number(position(row));
    const points = clean(row).match(/(-?\d+) pts\./)?.[1];
    const rider = athlete(row);
    if (!rank || points == null || !rider.bib) throw new Error('fila de puntos incompleta');
    return { rank, rankText: String(rank), ...rider, resultValue: points, timeText: null, gapText: null, points: Number(points), irm: null };
  });
}

/**
 * Acumulada de equipos: el primero con su tiempo y el resto con la diferencia.
 * La web no deriva diferencias de tiempos absolutos en equipos.
 */
export function teamRows(html) {
  const rows = rowsOf(html).map((row) => {
    const rank = Number(position(row));
    const time = clean(row).match(ABSOLUTE)?.[0];
    const teamName = clean(row.match(/<div class="col-sm-10 col-12 align-content-center">([\s\S]*?)<\/div>/)?.[1]);
    if (!rank || !time || !teamName) throw new Error('fila de equipos incompleta');
    const value = timeText(time);
    return { rank, rankText: String(rank), bib: null, riderDisplay: teamName, teamName, resultValue: value, timeText: value, gapText: null, points: null, irm: null };
  });
  return rows.map((row, index) => {
    if (!index) return row;
    const behind = seconds(row.timeText) - seconds(rows[0].timeText);
    if (behind < 0) throw new Error('equipos: tiempos desordenados');
    const gap = gapText(behind);
    return { ...row, resultValue: gap, timeText: null, gapText: gap };
  });
}

function validate(rows, label, key, timed) {
  const ranked = rows.filter((row) => row.rank != null);
  if (ranked.some((row, index) => row.rank !== index + 1)) throw new Error(`${label}: puestos incompletos`);
  if (new Set(rows.map((row) => row[key])).size !== rows.length) throw new Error(`${label}: filas duplicadas`);
  if (timed && ranked.some((row, index) => index && seconds(row.timeText) < seconds(ranked[index - 1].timeText))) {
    throw new Error(`${label}: tiempos desordenados`);
  }
  return rows;
}

/**
 * Etapa y, en la última, clasificación final. Devuelve null mientras no hay
 * ganador en la llegada.
 */
export function parseStage(html, { competitionId, stageNumber, dateKey, totalStages = null }) {
  const published = eventDate(html);
  if (published !== dateKey) throw new Error(`la etapa ${stageNumber} es del ${dateKey} y la página declara ${published}`);
  const classifications = [];
  const add = (kind, scope, eventName, rows, { teams = false, timed = true } = {}) => {
    if (!rows.some((row) => row.rank === 1)) return;
    validate(rows, eventName, teams ? 'teamName' : 'bib', timed);
    classifications.push({ eventId: synthEventId(competitionId, stageNumber, kind), classKind: kind, scope, eventName,
      isTeamEvent: teams, winnerName: rows.find((row) => row.rank === 1).riderDisplay, rowCount: rows.length, rows });
  };
  // Bloque acumulado, vacío mientras Mediapista lo marca como temporal.
  const settled = (id) => {
    const content = id ? block(html, id) : null;
    return content && !/Resultado temporal/i.test(content) ? content : '';
  };

  // La llegada respeta el orden del jurado: con la regla de los 3 km un corredor
  // puede figurar detrás de otro con peor tiempo.
  // En los circuitos la llegada recoge cada paso por meta: hasta que la cabecera
  // publica el tiempo del ganador y la llegada lo confirma, lo que hay es una
  // vuelta intermedia (Biobío 2026, etapa 5: 2:02:26 con la meta en 2:17:34).
  const official = winnerTime(html);
  const finish = timedRows(block(html, 'todas'));
  const leader = finish.find((row) => row.rank === 1);
  if (!official || !leader) return null;
  if (leader.timeText !== official) {
    log(`∅ etapa ${stageNumber}: la llegada da ${leader.timeText} y la cabecera ${official}`);
    return null;
  }
  const faster = finish.find((row) => row.rank != null && seconds(row.timeText) < seconds(official));
  if (faster) throw new Error(`llegada: dorsal ${faster.bib} con ${faster.timeText}, menos que el ganador (${official})`);
  add('stage', 'stage', 'Stage Classification', finish, { timed: false });
  if (!classifications.length) return null;
  const dayPoints = target(html, 'clasificacion-', 'puntos');
  const finishPending = dayPoints != null && /\(meta\)\s+Sin resultados/i.test(clean(block(html, dayPoints)));
  const afterFinish = (id) => finishPending ? '' : settled(id);
  add('gc', 'stage', 'General Classification', timedRows(afterFinish('todasAcumuladas')));
  add('points', 'overall', 'Overall Points Classification', pointRows(afterFinish(target(html, 'acumulada-clasificacion-', 'puntos'))), { timed: false });
  add('kom', 'overall', 'Overall Mountains Classification', pointRows(settled(target(html, 'acumulada-clasificacion-', 'montaña'))), { timed: false });
  add('youth', 'overall', 'Overall Youth Classification', timedRows(afterFinish(target(html, 'acumulada-categoria-', 'sub-23'))));
  add('teams', 'overall', 'Overall Teams Classification', teamRows(settled(target(html, 'acumulada-clasificacion-', 'equipos'))), { teams: true, timed: false });

  const common = { dateKey, raceType: null };
  const stages = [{ ...common, uciRaceId: synthRaceId(competitionId, stageNumber), stageNumber, stageName: `Stage ${stageNumber}`,
    isFinalClassification: false, classifications }];
  const overall = classifications.filter((item) => item.classKind !== 'stage');
  if (totalStages === stageNumber && overall.some((item) => item.classKind === 'gc')) {
    stages.push({ ...common, uciRaceId: synthRaceId(competitionId, FINAL_SLOT), stageNumber: null, stageName: 'Final Classification',
      isFinalClassification: true, classifications: overall.map((item) => ({ ...item, scope: 'stage',
        eventId: synthEventId(competitionId, FINAL_SLOT, item.classKind) })) });
  }
  return stages;
}

async function fetchHtml(path) {
  const url = new URL(path, BASE);
  url.searchParams.set('_', String(Date.now()));
  const response = await fetch(url, { signal: AbortSignal.timeout(30000),
    headers: { 'User-Agent': UA, Accept: 'text/html', 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${url}`);
  return response.text();
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (key) => argv.includes(key) ? argv[argv.indexOf(key) + 1] : null;
  const code = arg('--code');
  if (!/^\d+$/.test(code ?? '')) throw new Error('falta --code <edición>');
  if (argv.includes('--suggest-id')) { process.stdout.write(`${suggestCompetitionId(code)}\n`); return; }
  const competitionId = Number(arg('--competition-id'));
  if (!Number.isInteger(competitionId) || competitionId >= 0) throw new Error('falta --competition-id negativo');
  const stageDates = JSON.parse(arg('--stage-dates') ?? '{}');
  const onlyStage = arg('--stage') == null ? null : Number(arg('--stage'));
  const totalStages = arg('--total-stages') == null ? null : Number(arg('--total-stages'));
  const wanted = Object.entries(stageDates).map(([stage, dateKey]) => ({ stageNumber: Number(stage), dateKey }))
    .filter(({ stageNumber }) => onlyStage == null || stageNumber === onlyStage);
  if (!wanted.length) throw new Error('falta --stage-dates con la etapa pedida');

  const pages = new Map();
  for (const id of eventIds(await fetchHtml(`/es/ruta/edicion/${code}`))) {
    const html = await fetchHtml(`/es/ruta/evento/${id}`);
    const date = eventDate(html);
    if (pages.has(date)) throw new Error(`dos páginas de etapa con fecha ${date}`);
    pages.set(date, html);
  }
  const stages = [];
  for (const { stageNumber, dateKey } of wanted) {
    const html = pages.get(dateKey);
    if (!html) { log(`∅ etapa ${stageNumber}: sin página con fecha ${dateKey}`); continue; }
    const parsed = parseStage(html, { competitionId, stageNumber, dateKey, totalStages });
    if (!parsed) { log(`∅ etapa ${stageNumber}: sin llegada publicada`); continue; }
    stages.push(...parsed);
    log(`✓ etapa ${stageNumber}: ${parsed[0].classifications.map((item) => `${item.classKind} ${item.rowCount}`).join(', ')}`);
  }
  const out = arg('--out') ?? '.';
  if (!existsSync(out)) mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${competitionId}.json`), JSON.stringify({ competitionId, disciplineId: 10, source: 'mediapista',
    mediapistaCode: code, fetchedAt: new Date().toISOString(), stages }, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { log(`FATAL: ${error.stack || error.message}`); process.exitCode = 1; });
}

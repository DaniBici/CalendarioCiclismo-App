#!/usr/bin/env node
/**
 * Cronochip (cronochip.com.mx): resultados publicados en tablas HTML estáticas
 * (`https://cronochip.com.mx/resultados/<ruta>`).
 *
 * Código (`--code`): `<ruta>[#<categoría>]`, por ejemplo
 * `2026/2026-09-13_UCMEX/ucmex.php#ELITE VARONIL`.
 *
 * El parser lee las columnas por cabecera (no por índice fijo), tolera
 * distintos números de parciales/vueltas y la ausencia de columna de puesto,
 * normaliza acentos y errores tipográficos frecuentes en Cronochip (p. ej.
 * «ÈLITE VARONIL» con acento grave) y emite el contrato preferido de
 * `results-upsert.mjs` (solo `bib`, `rank`/`rankText`, `timeText`/`gapText`,
 * `resultValue` e `irm` en filas con dorsal).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fnv1aCodeUnits, synthEventId, synthRaceId } from './pdf-results-ids.mjs';

const BASE = 'https://cronochip.com.mx/resultados/';
const RESULTS_SOURCE = 'cronochip';
const UA = 'calendariociclismo.app results sync (+https://calendariociclismo.app)';
const MONTHS = {
  enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
  julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10',
  noviembre: '11', diciembre: '12',
  ene: '01', feb: '02', mar: '03', abr: '04', may: '05', jun: '06',
  jul: '07', ago: '08', sep: '09', oct: '10', nov: '11', dic: '12',
};
const IRM_MAP = {
  DNF: 'DNF',
  AB: 'DNF',
  ABD: 'DNF',
  DNS: 'DNS',
  NP: 'DNS',
  DSQ: 'DSQ',
  DQ: 'DSQ',
  OTL: 'OTL',
  HD: 'OTL',
};
const CODE_RE = /^(20\d{2}\/[A-Za-z0-9_./-]+\.php)(?:#([A-Za-z0-9_ -]+))?$/;

const log = (message) => process.stderr.write(`${message}\n`);

export const suggestCompetitionId = (code) => -(fnv1aCodeUnits(`${RESULTS_SOURCE}:${code}`) % 200000 || 1);

export function parseCode(raw) {
  const value = String(raw ?? '').trim();
  const match = CODE_RE.exec(value);
  if (!match) {
    throw new Error(`--code inválido para cronochip: "${value}" (esperado 20AA/.../archivo.php[#CATEGORIA])`);
  }
  return { code: value, path: match[1], category: match[2] ? match[2].trim() : null };
}

const decodeEntities = (value) => String(value ?? '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#0?39;|&apos;/gi, "'")
  .replace(/&([a-zA-Z])acute;/g, (_, c) => ({ a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' }[c] || c))
  .replace(/&([a-zA-Z])grave;/g, (_, c) => ({ a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù', A: 'À', E: 'È', I: 'Ì', O: 'Ò', U: 'Ù' }[c] || c))
  .replace(/&ntilde;/g, 'ñ')
  .replace(/&Ntilde;/g, 'Ñ')
  .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));

const clean = (value) => decodeEntities(String(value ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Normaliza etiquetas de categoría: sin tildes/graves, mayúsculas, espacios/guiones colapsados. */
export const normalizeCategory = (value) => clean(value)
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .replace(/[-_]+/g, ' ')
  .replace(/\s+/g, ' ')
  .toUpperCase();

/** Extrae YYYY-MM-DD de «13 / septiembre / 2026» o «(13/Sep/2026)». */
export function parseCronochipDate(html) {
  const text = clean(html);
  const slash = text.match(/(\d{1,2})\s*\/\s*([A-Za-zñÑáéíóúÁÉÍÓÚ]+)\s*\/\s*(20\d{2})/);
  if (!slash) return null;
  const key = slash[2].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const month = MONTHS[key];
  if (!month) return null;
  return `${slash[3]}-${month}-${String(slash[1]).padStart(2, '0')}`;
}

export function parseTimeSeconds(raw) {
  const value = clean(raw);
  if (!value) return null;
  const parts = value.split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+(?:\.\d+)?$/.test(p))) return null;
  return parts.reduce((acc, part) => acc * 60 + Number(part), 0);
}

export function formatTime(totalSec, { keepDecimals = false } = {}) {
  if (totalSec == null || !Number.isFinite(totalSec) || totalSec < 0) return null;
  const scale = keepDecimals ? 10 : 1;
  const units = Math.round(totalSec * scale);
  const frac = keepDecimals ? units % 10 : 0;
  const whole = Math.floor(units / scale);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const base = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return keepDecimals && frac > 0 ? `${base}.${frac}` : base;
}

export function formatGap(diffSec, { keepDecimals = false } = {}) {
  if (diffSec == null || !Number.isFinite(diffSec) || diffSec < 0) return null;
  const scale = keepDecimals ? 10 : 1;
  const units = Math.round(diffSec * scale);
  const frac = keepDecimals ? units % 10 : 0;
  const whole = Math.floor(units / scale);
  const suffix = keepDecimals && frac > 0 ? `.${frac}` : '';
  if (whole === 0 && !suffix) return '+0';
  if (whole < 60) return `+${whole}${suffix}`;
  if (whole < 3600) return `+${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}${suffix}`;
  return `+${Math.floor(whole / 3600)}:${String(Math.floor((whole % 3600) / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}${suffix}`;
}

function extractCells(trHtml) {
  return [...trHtml.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((match) => clean(match[1]));
}

function findResultsTable(html) {
  const tables = [...String(html).matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map((m) => m[1]);
  for (const table of tables) {
    const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => extractCells(m[1]));
    if (rows.length < 2) continue;
    const headerIdx = rows.findIndex((cells) => {
      const norm = cells.map(normalizeCategory);
      return norm.some((c) => c === 'TIEMPO OFICIAL') && norm.some((c) => c === 'NUMERO' || c === 'DORSAL' || c === 'BIB');
    });
    if (headerIdx >= 0) {
      return { headers: rows[headerIdx], dataRows: rows.slice(headerIdx + 1) };
    }
  }
  return null;
}

/**
 * Parsea el HTML de una página de resultados de Cronochip.
 * Devuelve `{ sourceUrl, publishedDate, stages }` (`stages: []` si la
 * categoría solicitada no tiene clasificados aún).
 */
export function parseCronochipHtml(html, {
  code,
  competitionId,
  raceId = null,
  date = null,
  raceType = null,
  sourceUrl = null,
} = {}) {
  const { path, category } = parseCode(code);
  const resolvedSourceUrl = sourceUrl || new URL(path, BASE).toString();
  const publishedDate = parseCronochipDate(html);
  if (date && publishedDate && publishedDate !== date) {
    throw new Error(`Fecha incoherente en ${path}: esperada ${date}, publicada ${publishedDate}`);
  }

  const table = findResultsTable(html);
  if (!table) {
    return { sourceUrl: resolvedSourceUrl, publishedDate, stages: [] };
  }
  const normHeaders = table.headers.map(normalizeCategory);
  const col = {
    rank: normHeaders.findIndex((h) => /^LUGAR\b.*CATEG/.test(h) || h === 'POS' || h === 'POSICION' || h === 'LUGAR'),
    bib: normHeaders.findIndex((h) => h === 'NUMERO' || h === 'DORSAL' || h === 'BIB'),
    category: normHeaders.findIndex((h) => h === 'CATEGORIA'),
    time: normHeaders.findIndex((h) => h === 'TIEMPO OFICIAL'),
  };
  if (col.bib < 0 || col.time < 0) {
    throw new Error(`Tabla de Cronochip sin columnas Número/Tiempo Oficial en ${path}`);
  }
  if (category && col.category < 0) {
    throw new Error(`Se pidió categoría "${category}" pero ${path} no tiene columna Categoría`);
  }

  const wantedCat = category ? normalizeCategory(category).replace(/\bSUB\s*23\b/g, 'SUB23') : null;
  const matchCat = (raw) => {
    if (!wantedCat) return true;
    return normalizeCategory(raw).replace(/\bSUB\s*23\b/g, 'SUB23') === wantedCat;
  };

  const ranked = [];
  const irms = [];
  const seenBibs = new Set();

  for (const cells of table.dataRows) {
    if (cells.length <= Math.max(col.bib, col.time)) continue;
    if (col.category >= 0 && !matchCat(cells[col.category])) continue;
    const bib = clean(cells[col.bib]);
    if (!bib || !/^\d+$/.test(bib)) continue;
    if (seenBibs.has(bib)) throw new Error(`Dorsal duplicado ${bib} en ${code}`);
    seenBibs.add(bib);

    const rankCell = col.rank >= 0 ? clean(cells[col.rank]).replace(/\.$/, '').toUpperCase() : '';
    const timeCell = clean(cells[col.time]).toUpperCase();

    const irm = IRM_MAP[rankCell] || IRM_MAP[timeCell] || null;
    if (irm) {
      irms.push({
        rank: null,
        rankText: irm,
        bib,
        resultValue: null,
        timeText: null,
        gapText: null,
        points: null,
        irm,
      });
      continue;
    }

    const sec = parseTimeSeconds(timeCell);
    if (sec == null) continue;
    const parsedRank = /^\d+$/.test(rankCell) ? Number(rankCell) : null;
    ranked.push({
      bib,
      sourceRank: parsedRank,
      absSec: sec,
      hasDecimals: /\.\d+/.test(timeCell),
    });
  }

  if (!ranked.length) {
    return { sourceUrl: resolvedSourceUrl, publishedDate, stages: [] };
  }

  const hasExplicitRanks = ranked.every((r) => r.sourceRank != null);
  if (hasExplicitRanks) {
    ranked.sort((a, b) => a.sourceRank - b.sourceRank);
  } else {
    ranked.sort((a, b) => a.absSec - b.absSec || Number(a.bib) - Number(b.bib));
  }

  const isTimeTrial = String(raceType ?? '').toUpperCase() === 'ITT';
  const keepDecimals = isTimeTrial && ranked.some((r) => r.hasDecimals);
  const leaderSec = ranked[0].absSec;

  const rows = ranked.map((entry, idx) => {
    const rank = hasExplicitRanks ? entry.sourceRank : idx + 1;
    const timeText = formatTime(entry.absSec, { keepDecimals });
    if (isTimeTrial) {
      const gapText = idx === 0 ? null : formatGap(Math.max(0, entry.absSec - leaderSec), { keepDecimals });
      return {
        rank,
        rankText: String(rank),
        bib: entry.bib,
        resultValue: timeText,
        timeText,
        gapText,
        points: null,
        irm: null,
      };
    }
    if (idx === 0) {
      return {
        rank,
        rankText: String(rank),
        bib: entry.bib,
        resultValue: timeText,
        timeText,
        gapText: null,
        points: null,
        irm: null,
      };
    }
    const gapText = formatGap(Math.max(0, entry.absSec - leaderSec));
    return {
      rank,
      rankText: String(rank),
      bib: entry.bib,
      resultValue: gapText,
      timeText: null,
      gapText,
      points: null,
      irm: null,
    };
  });
  rows.push(...irms);

  return {
    sourceUrl: resolvedSourceUrl,
    publishedDate,
    ...(raceId ? { raceId } : {}),
    stages: [{
      uciRaceId: synthRaceId(competitionId, 0),
      stageNumber: null,
      stageName: 'Final Classification',
      isFinalClassification: true,
      raceType: isTimeTrial ? 'ITT' : null,
      dateKey: date || publishedDate || null,
      sourcePdfUrl: resolvedSourceUrl,
      classifications: [{
        eventId: synthEventId(competitionId, 0, 'gc'),
        classKind: 'gc',
        scope: 'stage',
        eventName: 'General Classification',
        isTeamEvent: false,
        rowCount: rows.length,
        rows,
        publication: {
          provider: RESULTS_SOURCE,
          format: 'progressive',
          status: 'provisional',
        },
      }],
    }],
  };
}

async function fetchHtml(path) {
  const url = new URL(path, BASE);
  url.searchParams.set('_', String(Date.now()));
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000),
    headers: { 'User-Agent': UA, Accept: 'text/html', 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${url}`);
  return response.text();
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (key, fallback = null) => (argv.includes(key) ? argv[argv.indexOf(key) + 1] : fallback);
  const { code, path } = parseCode(arg('--code'));
  if (argv.includes('--suggest-id')) {
    process.stdout.write(`${suggestCompetitionId(code)}\n`);
    return;
  }
  const competitionId = Number(arg('--competition-id'));
  if (!Number.isInteger(competitionId) || competitionId >= 0) {
    throw new Error('falta --competition-id negativo (o usa --suggest-id)');
  }
  const fixturePath = arg('--fixture');
  const html = fixturePath ? readFileSync(resolve(fixturePath), 'utf8') : await fetchHtml(path);
  const raceId = arg('--race-id');
  const date = arg('--date');
  const raceType = arg('--race-type');
  const parsed = parseCronochipHtml(html, { code, competitionId, raceId, date, raceType });
  const output = {
    ...(raceId ? { raceId } : {}),
    competitionId,
    disciplineId: 10,
    source: RESULTS_SOURCE,
    cronochipCode: code,
    sourceUrl: parsed.sourceUrl,
    fetchedAt: new Date().toISOString(),
    stages: parsed.stages,
  };
  if (parsed.stages.length) {
    const rows = parsed.stages[0].classifications[0].rows;
    log(`✓ ${code}: ${rows.filter((r) => r.rank != null).length} clasificados, ${rows.filter((r) => r.irm).length} fuera de carrera`);
  } else {
    log(`∅ ${code}: sin clasificados publicados`);
  }
  const out = arg('--out', '.');
  if (!existsSync(out)) mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${competitionId}.json`), JSON.stringify(output, null, 2));
  if (argv.includes('--pretty')) process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    log(`FATAL: ${error.stack || error.message}`);
    process.exitCode = 1;
  });
}

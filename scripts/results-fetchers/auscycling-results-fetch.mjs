#!/usr/bin/env node
/**
 * AusCycling (results.auscycling.org.au): resultados de carretera publicados en
 * JSON `metarace.report` v1.4.0.
 *
 * Código (`--code`): `<ruta>[#<categoría>]`, donde `<ruta>` es relativa a
 * `https://results.auscycling.org.au/Road/` (p. ej.
 * `2027/RoadNats/ITT/ME_ITT_result.json` o
 * `2027/RoadNats/RR/WE_RR_result.json#W23`).
 *
 * En pruebas combinadas (p. ej. Women Elite & U23), omitir el filtro devuelve
 * la clasificación completa; pasar `#W23` / `#WU` / `#U23` filtra solo las
 * corredoras sub23, renumera los puestos 1..N y recalcula las diferencias
 * respecto a la líder de la categoría.
 *
 * Contrato de salida (README.md): en filas individuales con dorsal se emite
 * solo `bib`, `rank`/`rankText`, `timeText`/`gapText`, `resultValue` e `irm`
 * (sin nombre, equipo ni país).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fnv1aCodeUnits, synthEventId, synthRaceId } from './pdf-results-ids.mjs';

const BASE = 'https://results.auscycling.org.au/Road/';
const RESULTS_SOURCE = 'auscycling';
const UA = 'calendariociclismo.app results sync (+https://calendariociclismo.app)';
const MONTHS = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
};
const IRM_MAP = {
  dnf: 'DNF',
  abd: 'DNF',
  dns: 'DNS',
  dsq: 'DSQ',
  dq: 'DSQ',
  otl: 'OTL',
  hd: 'OTL',
};
const U23_WOMEN_ALIASES = new Set(['WU', 'W23', 'U23', 'U23W', 'WU23']);
const CODE_RE = /^(20\d{2}\/[A-Za-z0-9_/-]+_result\.json)(?:#([A-Za-z0-9]+))?$/;

const log = (message) => process.stderr.write(`${message}\n`);

export const suggestCompetitionId = (code) => -(fnv1aCodeUnits(`${RESULTS_SOURCE}:${code}`) % 200000 || 1);

export function parseCode(raw) {
  const value = String(raw ?? '').trim();
  const match = CODE_RE.exec(value);
  if (!match) {
    throw new Error(`--code inválido para auscycling: "${value}" (esperado 20AA/..._result.json[#CAT])`);
  }
  return { code: value, path: match[1], category: match[2] ? match[2].toUpperCase() : null };
}

/** Normaliza espacios finos (U+2006/U+00A0) y espacios repetidos. */
const clean = (value) => String(value ?? '').replace(/[\u00a0\u2000-\u200b]/g, ' ').replace(/\s+/g, ' ').trim();

/** Extrae YYYY-MM-DD de `report.strings.datestr` («Date: Wednesday, 6 January 2027»). */
export function parseAusCyclingDate(datestr) {
  const match = clean(datestr).match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(20\d{2})/i);
  if (!match) return null;
  const month = MONTHS[match[2].toLowerCase()];
  if (!month) return null;
  return `${match[3]}-${month}-${String(match[1]).padStart(2, '0')}`;
}

/** Convierte tiempos tipo `46:52.82`, `3h55:25`, `1:02:15.30`, `+53`, `+1:12`, `+1:02:15` a segundos. */
export function parseTimeSeconds(raw) {
  const value = clean(raw).replace(/^\+/, '');
  if (!value) return null;
  const hmsH = /^(\d+)h(\d{1,2}):(\d{2}(?:\.\d+)?)$/i.exec(value);
  if (hmsH) return Number(hmsH[1]) * 3600 + Number(hmsH[2]) * 60 + Number(hmsH[3]);
  const parts = value.split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+(?:\.\d+)?$/.test(p))) return null;
  return parts.reduce((acc, part) => acc * 60 + Number(part), 0);
}

/** Formatea segundos absolutos como `H:MM:SS` o `H:MM:SS.cc` si `keepDecimals` es true y hay fracción. */
export function formatTime(totalSec, { keepDecimals = false } = {}) {
  if (totalSec == null || !Number.isFinite(totalSec) || totalSec < 0) return null;
  const scale = keepDecimals ? 100 : 1;
  const units = Math.round(totalSec * scale);
  const frac = keepDecimals ? units % 100 : 0;
  const whole = Math.floor(units / scale);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const base = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (keepDecimals && frac > 0) {
    return `${base}.${String(frac).padStart(2, '0')}`;
  }
  return base;
}

/** Formatea una diferencia >= 0 como `+0`, `+53`, `+1:12`, `+1:02:15` (o con centésimas en CRI). */
export function formatGap(diffSec, { keepDecimals = false } = {}) {
  if (diffSec == null || !Number.isFinite(diffSec) || diffSec < 0) return null;
  const scale = keepDecimals ? 100 : 1;
  const units = Math.round(diffSec * scale);
  const frac = keepDecimals ? units % 100 : 0;
  const whole = Math.floor(units / scale);
  const suffix = keepDecimals && frac > 0 ? `.${String(frac).padStart(2, '0')}` : '';
  if (whole === 0 && !suffix) return '+0';
  if (whole < 60) return `+${whole}${suffix}`;
  if (whole < 3600) return `+${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}${suffix}`;
  return `+${Math.floor(whole / 3600)}:${String(Math.floor((whole % 3600) / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}${suffix}`;
}

export function matchesCategory(rowCat, targetCat) {
  if (!targetCat) return true;
  const rowUpper = clean(rowCat).toUpperCase();
  const targetUpper = clean(targetCat).toUpperCase();
  if (!rowUpper) return false;
  if (U23_WOMEN_ALIASES.has(targetUpper)) return U23_WOMEN_ALIASES.has(rowUpper);
  return rowUpper === targetUpper;
}

/**
 * Parsea un documento `metarace.report` de AusCycling y devuelve el objeto
 * listo para `results-upsert.mjs` (`stages: []` si aún no hay ganador).
 */
export function parseAusCyclingReport(payload, {
  code,
  competitionId,
  raceId = null,
  date = null,
  sourceUrl = null,
} = {}) {
  const { path, category } = parseCode(code);
  if (!payload || payload.api !== 'metarace.report') {
    throw new Error(`Formato JSON no reconocido en ${path} (esperado api=metarace.report)`);
  }
  const report = payload.report || {};
  const strings = report.strings || {};
  const publishedDate = parseAusCyclingDate(strings.datestr);
  if (date && publishedDate && publishedDate !== date) {
    throw new Error(`Fecha incoherente en ${path}: esperada ${date}, publicada ${publishedDate}`);
  }
  const resolvedSourceUrl = sourceUrl || new URL(path, BASE).toString();
  const lines = payload.sections?.result?.lines;
  if (!Array.isArray(lines)) {
    throw new Error(`Informe metarace sin sections.result.lines en ${path}`);
  }

  const subtitle = clean(strings.subtitle);
  const isTimeTrial = /time trial|\bitt\b/i.test(subtitle) || /\/ITT\//i.test(path);
  const isFinal = report.provisional === false && String(report.reportstatus ?? '').toLowerCase() === 'final';

  const ranked = [];
  const irms = [];
  const seenBibs = new Set();

  for (const raw of lines) {
    // AusCycling inserta separadores vacíos `[null, null, ...]` o arrays cortos.
    if (!Array.isArray(raw) || raw.length < 6) continue;
    const bib = clean(raw[1]);
    if (!bib) continue;
    if (!matchesCategory(raw[3], category)) continue;
    if (seenBibs.has(bib)) throw new Error(`Dorsal duplicado ${bib} en ${code}`);
    seenBibs.add(bib);

    const rankRaw = clean(raw[0]).replace(/\.$/, '').toLowerCase();
    const col4 = clean(raw[4]);
    const col5 = clean(raw[5]);

    if (IRM_MAP[rankRaw]) {
      irms.push({
        rank: null,
        rankText: IRM_MAP[rankRaw],
        bib,
        resultValue: null,
        timeText: null,
        gapText: null,
        points: null,
        irm: IRM_MAP[rankRaw],
      });
      continue;
    }

    if (!/^\d+$/.test(rankRaw)) continue;
    const absRaw = col4 || (!col5.startsWith('+') ? col5 : '');
    const gapRaw = col4 ? col5 : (col5.startsWith('+') ? col5 : '');
    const absSec = parseTimeSeconds(absRaw);
    const gapSec = gapRaw ? parseTimeSeconds(gapRaw) : null;
    const hasDecimals = /\.\d+/.test(absRaw) || /\.\d+/.test(gapRaw);
    ranked.push({
      sourceRank: Number(rankRaw),
      bib,
      absSec,
      gapSec,
      hasDecimals,
    });
  }

  if (!ranked.length) {
    return { sourceUrl: resolvedSourceUrl, stages: [], isFinal, publishedDate };
  }

  ranked.sort((a, b) => a.sourceRank - b.sourceRank);
  const keepDecimals = isTimeTrial && ranked.some((r) => r.hasDecimals);

  // En pruebas de línea (RR), solo el 1.º de la tabla completa trae tiempo absoluto;
  // si se filtra una subcategoría cuyo líder no ganó la absoluta, usamos su diferencia
  // respecto al ganador absoluto para calcular los tiempos/diferencias relativos.
  const leader = ranked[0];
  let leaderBaseSec = leader.absSec;
  if (leaderBaseSec == null && leader.gapSec != null) {
    leaderBaseSec = null;
  }

  const rows = ranked.map((entry, idx) => {
    const rank = category ? idx + 1 : entry.sourceRank;
    if (isTimeTrial) {
      if (entry.absSec == null) {
        throw new Error(`CRI ${code}: dorsal ${entry.bib} (puesto ${entry.sourceRank}) sin tiempo absoluto`);
      }
      const timeText = formatTime(entry.absSec, { keepDecimals });
      const gapText = idx === 0
        ? null
        : (leader.absSec != null ? formatGap(Math.max(0, entry.absSec - leader.absSec), { keepDecimals }) : null);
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
      const winnerTime = entry.absSec != null ? formatTime(entry.absSec) : (entry.gapSec != null ? formatGap(entry.gapSec) : null);
      if (!winnerTime) throw new Error(`${code}: dorsal ${entry.bib} (puesto 1) sin tiempo ni diferencia`);
      return {
        rank,
        rankText: String(rank),
        bib: entry.bib,
        resultValue: winnerTime,
        timeText: entry.absSec != null ? winnerTime : null,
        gapText: entry.absSec != null ? null : winnerTime,
        points: null,
        irm: null,
      };
    }

    let gapText = null;
    if (entry.absSec != null && leaderBaseSec != null) {
      gapText = formatGap(Math.max(0, entry.absSec - leaderBaseSec));
    } else if (entry.gapSec != null && leader.gapSec != null && leaderBaseSec == null) {
      gapText = formatGap(Math.max(0, entry.gapSec - leader.gapSec));
    } else if (entry.gapSec != null) {
      gapText = formatGap(entry.gapSec);
    } else if (entry.absSec != null) {
      const t = formatTime(entry.absSec);
      return {
        rank,
        rankText: String(rank),
        bib: entry.bib,
        resultValue: t,
        timeText: t,
        gapText: null,
        points: null,
        irm: null,
      };
    }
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
    isFinal,
    publishedDate,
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
          status: isFinal ? 'official' : 'provisional',
        },
      }],
    }],
    ...(raceId ? { raceId } : {}),
  };
}

async function fetchReport(path) {
  const url = new URL(path, BASE);
  url.searchParams.set('_', String(Date.now()));
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000),
    headers: { 'User-Agent': UA, Accept: 'application/json', 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${url}`);
  return response.json();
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
  const payload = fixturePath ? JSON.parse(readFileSync(resolve(fixturePath), 'utf8')) : await fetchReport(path);
  const raceId = arg('--race-id');
  const date = arg('--date');
  const parsed = parseAusCyclingReport(payload, { code, competitionId, raceId, date });
  const output = {
    ...(raceId ? { raceId } : {}),
    competitionId,
    disciplineId: 10,
    source: RESULTS_SOURCE,
    auscyclingCode: code,
    sourceUrl: parsed.sourceUrl,
    fetchedAt: new Date().toISOString(),
    stages: parsed.stages,
  };
  if (parsed.stages.length) {
    const rows = parsed.stages[0].classifications[0].rows;
    log(`✓ ${code}: ${rows.filter((r) => r.rank != null).length} clasificados, ${rows.filter((r) => r.irm).length} fuera de carrera (${parsed.isFinal ? 'final' : 'provisional'})`);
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

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  parseAusCyclingDate,
  parseAusCyclingReport,
  parseCode,
  suggestCompetitionId,
} from '../results-fetchers/auscycling-results-fetch.mjs';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/auscycling-2026-${name}.json`, import.meta.url), 'utf8'));

describe('AusCycling (metarace.report JSON)', () => {
  it('valida códigos con y sin filtro de categoría y genera IDs negativos estables', () => {
    expect(parseCode('2027/RoadNats/ITT/ME_ITT_result.json')).toEqual({
      code: '2027/RoadNats/ITT/ME_ITT_result.json',
      path: '2027/RoadNats/ITT/ME_ITT_result.json',
      category: null,
    });
    expect(parseCode('2027/RoadNats/RR/WE_RR_result.json#w23')).toEqual({
      code: '2027/RoadNats/RR/WE_RR_result.json#w23',
      path: '2027/RoadNats/RR/WE_RR_result.json',
      category: 'W23',
    });
    expect(suggestCompetitionId('2027/RoadNats/ITT/ME_ITT_result.json')).toBeLessThan(0);
    expect(() => parseCode('../evil.json')).toThrow();
  });

  it('parsea fechas del informe metarace', () => {
    expect(parseAusCyclingDate('Date: Wednesday, 6 January 2027')).toBe('2027-01-06');
    expect(parseAusCyclingDate('Date: Sunday, 10 January 2027')).toBe('2027-01-10');
  });

  it('parsea CRI élite masculina 2026 ignorando separadores vacíos y conservando centésimas', () => {
    const out = parseAusCyclingReport(fixture('ME_ITT_result'), {
      code: '2026/RoadNats/ITT/ME_ITT_result.json',
      competitionId: -101,
    });
    expect(out.isFinal).toBe(true);
    expect(out.stages).toHaveLength(1);
    const stage = out.stages[0];
    expect(stage.isFinalClassification).toBe(true);
    expect(stage.raceType).toBe('ITT');
    const cls = stage.classifications[0];
    expect(cls.publication.provider).toBe('auscycling');
    expect(cls.publication.status).toBe('official');
    expect(cls.rows[0]).toEqual({
      rank: 1,
      rankText: '1',
      bib: '19',
      resultValue: '0:46:52.82',
      timeText: '0:46:52.82',
      gapText: null,
      points: null,
      irm: null,
    });
    expect(cls.rows[1]).toEqual({
      rank: 2,
      rankText: '2',
      bib: '37',
      resultValue: '0:47:24.52',
      timeText: '0:47:24.52',
      gapText: '+31.70',
      points: null,
      irm: null,
    });
    expect(cls.rows.at(-1)).toMatchObject({ rank: null, rankText: 'DNF', irm: 'DNF', bib: '60' });
    // Contrato preferido: sin nombre/equipo en filas individuales.
    expect(cls.rows[0].riderDisplay).toBeUndefined();
    expect(cls.rows[0].teamName).toBeUndefined();
  });

  it('parsea carrera en línea masculina 2026 (gap +0, ABD -> DNF, DNS)', () => {
    const out = parseAusCyclingReport(fixture('ME_RR_result'), {
      code: '2026/RoadNats/RR/ME_RR_result.json',
      competitionId: -102,
    });
    const rows = out.stages[0].classifications[0].rows;
    expect(out.stages[0].raceType).toBeNull();
    expect(rows[0]).toEqual({
      rank: 1,
      rankText: '1',
      bib: '41',
      resultValue: '3:55:25',
      timeText: '3:55:25',
      gapText: null,
      points: null,
      irm: null,
    });
    expect(rows[1]).toEqual({
      rank: 2,
      rankText: '2',
      bib: '2',
      resultValue: '+0',
      timeText: null,
      gapText: '+0',
      points: null,
      irm: null,
    });
    expect(rows.some((r) => r.irm === 'DNS' && r.bib === '99')).toBe(true);
    expect(rows.some((r) => r.irm === 'DNF')).toBe(true);
  });

  it('filtra Women U23 (#W23) sobre la prueba combinada 2026 (etiquetada WU en origen)', () => {
    const all = parseAusCyclingReport(fixture('WE_RR_result'), {
      code: '2026/RoadNats/RR/WE_RR_result.json',
      competitionId: -103,
    });
    const u23 = parseAusCyclingReport(fixture('WE_RR_result'), {
      code: '2026/RoadNats/RR/WE_RR_result.json#W23',
      competitionId: -104,
    });
    const allRows = all.stages[0].classifications[0].rows;
    const u23Rows = u23.stages[0].classifications[0].rows;
    expect(u23Rows.length).toBeGreaterThan(0);
    expect(u23Rows.length).toBeLessThan(allRows.length);
    const rankedU23 = u23Rows.filter((r) => r.rank != null);
    expect(rankedU23.map((r) => r.rank)).toEqual(rankedU23.map((_, i) => i + 1));
    expect(rankedU23[0].bib).toBe('12');
    expect(rankedU23[0].timeText).toBe('2:48:58');
  });

  it('devuelve stages vacío antes de que haya clasificados y rechaza fecha incoherente', () => {
    const empty = {
      api: 'metarace.report',
      report: { provisional: true, reportstatus: null, strings: { datestr: 'Date: Wednesday, 6 January 2027', subtitle: 'Men Under 23 Individual Time Trial' } },
      sections: { result: { lines: [] } },
    };
    expect(parseAusCyclingReport(empty, {
      code: '2027/RoadNats/ITT/MU_ITT_result.json',
      competitionId: -105,
    }).stages).toEqual([]);
    expect(() => parseAusCyclingReport(empty, {
      code: '2027/RoadNats/ITT/MU_ITT_result.json',
      competitionId: -105,
      date: '2027-01-07',
    })).toThrow(/Fecha incoherente/);
  });
});

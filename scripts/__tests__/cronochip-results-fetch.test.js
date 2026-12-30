import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  normalizeCategory,
  parseCode,
  parseCronochipDate,
  parseCronochipHtml,
  suggestCompetitionId,
} from '../results-fetchers/cronochip-results-fetch.mjs';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8');

describe('Cronochip (tablas HTML estáticas)', () => {
  it('valida códigos con y sin categoría y genera IDs negativos estables', () => {
    expect(parseCode('2026/2026-09-13_UCMEX/ucmex.php#ELITE VARONIL')).toEqual({
      code: '2026/2026-09-13_UCMEX/ucmex.php#ELITE VARONIL',
      path: '2026/2026-09-13_UCMEX/ucmex.php',
      category: 'ELITE VARONIL',
    });
    expect(suggestCompetitionId('2026/2026-09-13_UCMEX/ucmex.php')).toBeLessThan(0);
    expect(() => parseCode('2026/evil.txt')).toThrow();
  });

  it('normaliza acentos y errores tipográficos (ÈLITE) y parsea fechas en español', () => {
    expect(normalizeCategory('ÈLITE VARONIL')).toBe('ELITE VARONIL');
    expect(parseCronochipDate('13 / septiembre / 2026')).toBe('2026-09-13');
    expect(parseCronochipDate('(09/Mar/2025)')).toBe('2025-03-09');
  });

  it('filtra categoría con acento grave «ÈLITE FEMENIL» e incluye IRM (DNF)', () => {
    const out = parseCronochipHtml(fixture('cronochip-2026-ucmex'), {
      code: '2026/2026-09-13_UCMEX/ucmex.php#ELITE FEMENIL',
      competitionId: -201,
      date: '2026-09-13',
    });
    expect(out.stages).toHaveLength(1);
    const rows = out.stages[0].classifications[0].rows;
    expect(rows[0].rank).toBe(1);
    expect(rows[0].timeText).toMatch(/^\d+:\d{2}:\d{2}$/);
    expect(rows[0].riderDisplay).toBeUndefined();
    expect(rows.some((r) => r.irm === 'DNF' && r.bib === '155')).toBe(true);
  });

  it('normaliza DQ a DSQ en PRECADETES VARONIL y calcula gaps en línea', () => {
    const out = parseCronochipHtml(fixture('cronochip-2026-ucmex'), {
      code: '2026/2026-09-13_UCMEX/ucmex.php#PRECADETES VARONIL',
      competitionId: -202,
    });
    const rows = out.stages[0].classifications[0].rows;
    expect(rows.some((r) => r.irm === 'DSQ' && r.bib === '163')).toBe(true);
    expect(rows[1].gapText).toMatch(/^\+/);
    expect(rows[1].timeText).toBeNull();
  });

  it('calcula puestos por tiempo cuando falta la columna Lugar (Selectivo 2025)', () => {
    const out = parseCronochipHtml(fixture('cronochip-2025-selectivo-sin-puesto'), {
      code: '2025/2025-03-09_ied/SELECTIVO.php#SUB23',
      competitionId: -203,
      raceType: 'ITT',
    });
    const rows = out.stages[0].classifications[0].rows;
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0].rank).toBe(1);
    expect(rows[0].timeText).toMatch(/^\d+:\d{2}:\d{2}$/);
    expect(out.stages[0].raceType).toBe('ITT');
  });

  it('rechaza fecha incoherente y devuelve stages vacío si no hay filas de esa categoría', () => {
    expect(() => parseCronochipHtml(fixture('cronochip-2026-ucmex'), {
      code: '2026/2026-09-13_UCMEX/ucmex.php#ELITE VARONIL',
      competitionId: -204,
      date: '2027-01-10',
    })).toThrow(/Fecha incoherente/);
    expect(parseCronochipHtml(fixture('cronochip-2026-ucmex'), {
      code: '2026/2026-09-13_UCMEX/ucmex.php#INEXISTENTE',
      competitionId: -204,
    }).stages).toEqual([]);
  });
});

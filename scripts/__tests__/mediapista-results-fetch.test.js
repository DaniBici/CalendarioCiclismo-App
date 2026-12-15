import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseStage } from '../results-fetchers/mediapista-results-fetch.mjs';

// Páginas reales de la etapa 1 de la Vuelta del Biobío 2026 (mediapista.com),
// recortadas: en carrera, con la llegada sin puntos de meta y completa. Las
// reglas están en docs/runbooks/results-vps.md, «Clasificaciones de Mediapista».
const page = (name) => readFileSync(new URL(`./fixtures/mediapista-biobio-2026-${name}.html`, import.meta.url), 'utf8');
const parse = (name, options = {}) => parseStage(page(name), { competitionId: -23111, stageNumber: 1, dateKey: '2026-12-02', ...options });
const kinds = (stage) => stage.classifications.map((item) => [item.classKind, item.rowCount]);
const rows = (stage, kind, count) => stage.classifications.find((item) => item.classKind === kind).rows
  .slice(0, count).map((row) => [row.rank, row.bib ?? row.teamName, row.resultValue]);

describe('Mediapista: etapa 1 de la Vuelta del Biobío 2026', () => {
  it('lee la llegada y las acumuladas con la bonificación de meta', () => {
    const [stage] = parse('etapa-1');
    expect(kinds(stage)).toEqual([['stage', 75], ['gc', 75], ['points', 11], ['kom', 3], ['youth', 14], ['teams', 14]]);
    expect(rows(stage, 'stage', 2)).toEqual([[1, '5', '2:56:55'], [2, '33', '2:56:55']]);
    expect(rows(stage, 'gc', 3)).toEqual([[1, '5', '2:56:45'], [2, '33', '2:56:47'], [3, '11', '2:56:50']]);
    expect(rows(stage, 'points', 3)).toEqual([[1, '5', '15'], [2, '33', '15'], [3, '31', '12']]);
    expect(rows(stage, 'kom', 1)).toEqual([[1, '72', '4']]);
    expect(rows(stage, 'youth', 1)).toEqual([[1, '95', '2:57:01']]);
    // En equipos la web no deriva diferencias: van escritas desde el segundo.
    expect(rows(stage, 'teams', 4)).toEqual([[1, 'CANEL´S JAVA', '8:51:54'], [2, 'PLUS PERFORMANCE - ZEO SPORT', '+0'],
      [3, 'STAMINA RACING', '+38'], [4, 'HERRERA SPORT', '+1:09']]);
  });

  it('no emite general, puntos ni jóvenes antes de los puntos de meta', () => {
    const [stage] = parse('etapa-1-sin-meta');
    expect(kinds(stage).map(([kind]) => kind)).toEqual(['stage', 'kom', 'teams']);
  });

  it('no emite nada durante la carrera aunque haya sprints y montaña', () => {
    expect(parse('etapa-1-en-carrera')).toBeNull();
  });

  // Etapa 5 del Biobío 2026, circuito en Concepción: la llegada mostró un paso
  // por meta (ganador en 2:02:26, corredores ya retirados con 1:04:47) mientras
  // la cabecera daba 2:17:34.
  it('espera mientras la llegada no coincide con el tiempo del ganador de la cabecera', () => {
    const lap = page('etapa-1').replace(/(Tiempo ganador<\/div>\s*<div[^>]*>\s*)2:56:55/, '$13:12:03');
    expect(parseStage(lap, { competitionId: -23111, stageNumber: 1, dateKey: '2026-12-02' })).toBeNull();
    const pending = page('etapa-1').replace(/(Tiempo ganador<\/div>\s*<div[^>]*>\s*)2:56:55[^<]*/, '$1');
    expect(parseStage(pending, { competitionId: -23111, stageNumber: 1, dateKey: '2026-12-02' })).toBeNull();
  });

  it('rechaza una llegada con alguien más rápido que el ganador', () => {
    const html = page('etapa-1');
    const second = html.indexOf('<div class="col-12">2</div>', html.indexOf('id="todas"'));
    const lapped = html.slice(0, second) + html.slice(second).replace('2:56:55', '1:04:47');
    expect(() => parseStage(lapped, { competitionId: -23111, stageNumber: 1, dateKey: '2026-12-02' })).toThrow('dorsal 33');
  });

  it('rechaza una página de otra jornada', () => {
    expect(() => parse('etapa-1', { dateKey: '2026-12-03' })).toThrow('2026-12-02');
  });
});

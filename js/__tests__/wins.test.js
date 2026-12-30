import { describe, expect, it } from 'vitest';
import { WINS_SEASONS, defaultWinsSeason, fallbackWinsSeason, winRanking } from '../results/wins.js';

const row = (name, wins, extra = {}) => ({ gender: 'male', entity: 'rider', name, wins, ...extra });
const resumen = rows => rows.map(({ rank, name, gc, stages, oneDay, total }) => [rank, name, gc, stages, oneDay, total]);

describe('winRanking', () => {
  // [generales, etapas, un día] por categoría UCI de la carrera.
  const rows = [
    row('Ana', { '2.UWT': [0, 3, 0], '1.2': [0, 0, 1] }),
    row('Bea', { '1.UWT': [0, 0, 2], CN: [0, 0, 1], '2.1': [1, 0, 0] }),
    row('Cruz', { '2.2': [0, 1, 0] }),
    row('Equipo', { '1.UWT': [0, 0, 9] }, { entity: 'team' }),
    row('Femenina', { '1.WWT': [0, 0, 9] }, { gender: 'female' }),
  ];

  it('sin filtro cuenta todo; a igual total comparten puesto, con más generales por delante', () => {
    expect(resumen(winRanking(rows, { gender: 'male', entity: 'rider' }))).toEqual([
      [1, 'Bea', 1, 0, 3, 4],
      [1, 'Ana', 0, 3, 1, 4],
      [3, 'Cruz', 0, 1, 0, 1],
    ]);
  });

  it('con filtro de nivel suma solo sus categorías y quita a quien se queda sin victorias', () => {
    expect(resumen(winRanking(rows, { gender: 'male', entity: 'rider', levels: new Set(['wt']) }))).toEqual([
      [1, 'Ana', 0, 3, 0, 3],
      [2, 'Bea', 0, 0, 2, 2],
    ]);
    expect(resumen(winRanking(rows, { gender: 'male', entity: 'rider', levels: new Set(['champ', 'dev']) }))).toEqual([
      [1, 'Ana', 0, 0, 1, 1],
      [1, 'Bea', 0, 0, 1, 1],
      [1, 'Cruz', 0, 1, 0, 1],
    ]);
  });
});

describe('defaultWinsSeason y fallbackWinsSeason', () => {
  const [actual, anterior] = WINS_SEASONS;

  it('elige el año anterior mientras el año nuevo no tenga victorias', () => {
    expect(defaultWinsSeason({ [actual]: [], [anterior]: [row('Ana', { '1.UWT': [0, 0, 1] })] })).toBe(anterior);
    expect(fallbackWinsSeason(actual, [])).toBe(anterior);
  });

  it('mantiene el año nuevo en cuanto tiene al menos una victoria', () => {
    const sample = [row('Ana', { '1.UWT': [0, 0, 1] })];
    expect(defaultWinsSeason({ [actual]: sample, [anterior]: sample })).toBe(actual);
    expect(fallbackWinsSeason(actual, sample)).toBeNull();
    expect(fallbackWinsSeason(anterior, [])).toBeNull();
  });
});

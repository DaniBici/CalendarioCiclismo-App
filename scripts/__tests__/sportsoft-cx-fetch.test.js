import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSportsoftCxDocument, fetchSportsoftCompetitions, sportsoftCompetitionsFromHtml, sportsoftRaceUrl } from '../results-fetchers/sportsoft-cx-fetch.mjs';

// Kolín 2025 (race/703, terminado) y portada de Kolín 2026 (race/1080) antes de la salida.
const FX = JSON.parse(readFileSync(new URL('./fixtures/sportsoft-cx-kolin-2025.json', import.meta.url), 'utf8'));
const MAP = { 'Men / Muži': 'ME', 'Women / Ženy': 'WE', 'Men Junior / Junioři': 'MJ' };

function fakeFetch({ race = FX.race703, live = FX.live } = {}) {
  const urls = [];
  const fetchImpl = async url => {
    urls.push(url);
    const competition = /\/competition\/(\d+)/.exec(url)?.[1];
    const body = url.includes('/ajax/live/') ? live[competition] : competition ? FX.pages[competition] : race;
    return { ok: true, status: 200, json: async () => body, text: async () => body };
  };
  return { urls, fetchImpl };
}
const read = async (options = {}) => {
  const fake = fakeFetch(options);
  const fetched = await fetchSportsoftCompetitions('https://live.sportsoft.cz/race/703/competition/4891', Object.keys(MAP), { fetchImpl: fake.fetchImpl });
  return { fake, doc: buildSportsoftCxDocument({ ...fetched, map: MAP, raceId: 'race-1', seasonKey: '2025-26', dateKey: '2025-11-29', source: 'sportsoft',
    raceCategories: options.raceCategories ?? null }) };
};

describe('SportSoft CX', () => {
  it('lee las competiciones de la portada por rótulo, con o sin resultados', () => {
    expect(sportsoftRaceUrl('https://live.sportsoft.cz/race/703/competition/4891')).toBe('https://vysledky.sportsoft.cz/race/703');
    expect(() => sportsoftRaceUrl('http://vysledky.sportsoft.cz/race/703')).toThrow('no reconocida');
    const done = sportsoftCompetitionsFromHtml(FX.race703);
    expect(done).toMatchObject({ raceName: 'HSF SYSTEM CUP 2025 / UCI C2 - Kolín', raceDate: '2025-11-29' });
    expect(done.competitions.filter(item => item.label in MAP)).toEqual([
      { label: 'Men Junior / Junioři', id: '4887', date: '2025-11-29' }, { label: 'Women / Ženy', id: '4888', date: '2025-11-29' },
      { label: 'Men / Muži', id: '4890', date: '2025-11-29' }]);
    expect(sportsoftCompetitionsFromHtml(FX.race1080).competitions.find(item => item.label === 'Women / Ženy')).toEqual({ label: 'Women / Ženy', id: null, date: '2026-12-05' });
  });

  it('calcula vueltas perdidas y estados', async () => {
    const { doc } = await read();
    expect(doc).toMatchObject({ skipped: [], invalid: [] });
    const by = Object.fromEntries(doc.categories.map(item => [item.category, item]));
    expect(by.ME.officialPdfUrl).toMatch(/^https:\/\/cdn\.sportsoft\.cz\/data\/pdf\/703\/4890\//);
    expect(by.ME.evidence.sportsoft).toEqual({ sourceUrl: 'https://vysledky.sportsoft.cz/race/703', competition: 'Men / Muži' });
    expect(by.ME.rows.slice(0, 2).map(row => [row.rank, row.firstName, row.lastName, row.isoCode2, row.birthYear, row.uciLicenseId, row.timeText, row.gapText]))
      .toEqual([[1, 'Kryštof', 'Bažant', 'CZ', 2007, '10092752996', '58:04', null], [2, 'Marek', 'Konwa', 'PL', 1990, '10005679029', '59:27', '+1:23']]);
    expect(by.ME.rows.slice(23).map(row => [row.rank, row.irm, row.gapText])).toEqual([[24, null, '+8:53'],
      [25, 'LAP', '-1 LAP'], [26, 'LAP', '-1 LAP'], [27, 'LAP', '-1 LAP'], [28, 'LAP', '-2 LAP'], [29, 'LAP', '-2 LAP'], [30, 'LAP', '-3 LAP'],
      [31, 'LAP', '-3 LAP'], [32, 'LAP', '-4 LAP'], [33, 'LAP', '-4 LAP'], [34, 'LAP', '-4 LAP'], [35, 'LAP', '-4 LAP'], [null, 'DNF', null], [null, 'DNF', null]]);
    expect(by.MJ.rows.map(row => row.irm ?? 'ok').filter(value => value !== 'ok')).toEqual(['DNF', 'DNF']);
    expect(by.MJ.rows).toHaveLength(37);
  });

  // Janev Cup: la general femenina oficial puntúa a las júniors de «Women / Ženy»; Kolín no tiene WJ.
  it('cuenta en WE a las júniors si la carrera no tiene WJ y las separa si la tiene', async () => {
    const without = (await read()).doc.categories.find(item => item.category === 'WE');
    expect(without.excludedByAge).toBe(0);
    expect(without.rows.slice(3, 5).map(row => [row.rank, row.lastName, row.birthYear])).toEqual([[4, 'Douděrová', 2006], [5, 'Bukovská', 2008]]);
    expect(without.rows).toHaveLength(25);
    // Temporada 2025-26: júnior = nacida en 2008 o 2009; once júniors fuera de WE.
    const by = Object.fromEntries((await read({ raceCategories: ['ME', 'WE', 'MJ', 'WJ'] })).doc.categories.map(item => [item.category, item]));
    expect(by.WE.excludedByAge).toBe(11);
    expect(by.WE.rows.map(row => [row.rank, row.lastName, row.irm ? row.gapText : row.timeText])).toEqual([
      [1, 'Zemanová', '46:39'], [2, 'Panušová', '47:22'], [3, 'Gottwaldová', '47:40'], [4, 'Douděrová', '48:25'], [5, 'Hladíková', '49:12'],
      [6, 'Drbohlavová', '49:39'], [7, 'Hrdinová', '49:51'], [8, 'Viková', '51:17'], [9, 'Sedláčková', '52:13'], [10, 'Jurová', '54:30'],
      [11, 'Lebedová', '57:38'], [12, 'Gładosz', '-1 LAP'], [13, 'Poláková', '-2 LAP'], [14, 'Trčková', '-3 LAP']]);
  });

  it('espera a la competición sin enlace o con el ganador aún en carrera', async () => {
    const running = { ...FX.live, 4890: { ...FX.live[4890], r: FX.live[4890].r.map(row => ({ ...row, FinishStatus: 'STD', SplitName: 'Lap6', SplitOrder: 7 })) } };
    const { fake, doc } = await read({ live: running });
    expect(doc.skipped).toEqual([{ category: 'ME', reason: 'Competición «Men / Muži» en curso: el ganador aún no ha cruzado la meta' }]);
    expect(fake.urls).not.toContain('https://vysledky.sportsoft.cz/race/703/competition/4890');
    const upcoming = await read({ race: FX.race1080 });
    expect(upcoming.doc.skipped.map(item => item.reason)).toEqual(Object.keys(MAP).map(key => `Competición «${key}» aún sin resultados en SportSoft`));
    expect(upcoming.fake.urls).toEqual(['https://vysledky.sportsoft.cz/race/703']);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRaceresultCxDocument, fetchRaceresultContests, parseRaceresultList, parseRaceresultRows, raceresultContestCategories, raceresultContestCategory, raceresultEventUrl,
  raceresultKey, raceresultName, raceresultResultsList, raceresultSeconds } from '../results-fetchers/raceresult-cx-fetch.mjs';

// Campeonatos Panamericanos 08-11-2025 (evento 370461, terminado) y 07-11-2026 (434035, lista de salida antes de la carrera).
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/raceresult-panam-${name}.json`, import.meta.url), 'utf8'));
const EVENT_2025 = 'https://my.raceresult.com/370461/';

function fakeFetch(config, lists) {
  const urls = [];
  const fetchImpl = async url => {
    urls.push(url);
    const contest = /contest=(\d+)/.exec(url)?.[1];
    return { ok: true, json: async () => url.includes('/results/config') ? config : lists[contest] };
  };
  return { urls, fetchImpl };
}

describe('RaceResult CX', () => {
  it('normaliza el evento, las claves, los nombres, los tiempos y la categoría de cada concurso', () => {
    expect(raceresultEventUrl('https://my.raceresult.com/370461/results#24_9A1B2C')).toBe(EVENT_2025);
    expect(raceresultEventUrl('370461')).toBe(EVENT_2025);
    expect(() => raceresultEventUrl('http://my.raceresult.com/370461/')).toThrow('no reconocida');
    expect(() => raceresultEventUrl('https://example.com/370461/')).toThrow('no reconocida');
    expect(raceresultKey('26/2')).toEqual({ key: '26/2', eventId: null, contest: '26', selector: '2' });
    expect(raceresultKey('432966/9')).toEqual({ key: '432966/9', eventId: '432966', contest: '9', selector: null });
    expect(raceresultKey('432964/14/2')).toEqual({ key: '432964/14/2', eventId: '432964', contest: '14', selector: '2' });
    expect(() => raceresultKey('ME')).toThrow('inválida');
    expect(raceresultName('VAN KEMPEN, Jules')).toEqual({ firstName: 'Jules', lastName: 'Van Kempen' });
    expect(raceresultName('BELZILE, Émilien')).toEqual({ firstName: 'Émilien', lastName: 'Belzile' });
    expect(['1:01:20', '43:21', '43:21.9', '+03', '+1:02', "''", '-4 LAPS'].map(raceresultSeconds)).toEqual([3680, 2601, 2601, 3, 62, null, null]);
    expect(['Elite Men', 'U23 Women', 'Junior Men', 'UCI Jr Women 17-18', 'JR Men 13-14', 'Master Men 40+', 'Men Cat 2/3/4', 'Singlespeed Women',
      'UCI Elita Mężczyźni / UCI Elite Men', 'Junior Młodszy / U17 Men', 'Mężczyźni Amator / Men Amateur']
      .map(raceresultContestCategory)).toEqual(['ME', 'WU', 'MJ', 'WJ', null, null, null, null, 'ME', null, null]);
    expect(raceresultContestCategories('UCI Elita Kobiety+Juniorka / UCI Elite Women+Junior Women')).toEqual(['WE', 'WJ']);
    expect(raceresultName('MAĆKOWIAK - ŚWIERKOWSKI Filip')).toEqual({ firstName: 'Filip', lastName: 'Maćkowiak-Świerkowski' });
  });

  it('elige la lista de clasificación visible del concurso, nunca la de vueltas', () => {
    expect(raceresultResultsList(fixture('2025-config'), '24')).toBe('03: Online Results|Overall Results');
    expect(raceresultResultsList(fixture('2026-config'), '26')).toBe('03: Stage Result Lists|Overall Results {no points}');
  });

  it('con una lista general y otra por edad en el mismo concurso, elige la general', () => {
    const config = JSON.parse(readFileSync(new URL('./fixtures/raceresult-boulder-2026-edad-config.json', import.meta.url), 'utf8'));
    for (const contest of ['20', '25', '28', '29']) expect(raceresultResultsList(config, contest)).toBe('03: Stage Result Lists|Overall Results {no points}');
  });

  it('ignora la lista «Photo Finish» de la carpeta de resultados impresos (Nacionales de Estados Unidos 2026)', () => {
    const config = JSON.parse(readFileSync(new URL('./fixtures/raceresult-usa-2026-viernes-config.json', import.meta.url), 'utf8'));
    expect(raceresultResultsList(config, '14')).toBe('03: Online Result Lists|Overall Results');
  });

  it('localiza las columnas por rótulo en los dos formatos de lista', () => {
    const final = parseRaceresultList(fixture('2025-mj'));
    expect(final.rows).toHaveLength(51);
    expect(final.rows[3]).toEqual({ id: '150', place: '4', bib: '118', name: 'REID, Kian', team: 'Bear National CX', time: "''", gap: '' });
    const start = parseRaceresultList(fixture('2026-mj-salida'));
    expect(start.headline).toBe('Results Day 1 Junior Men');
    expect(start.selectors).toEqual([{ id: '1', label: 'Day 1' }, { id: '2', label: 'Day 2' }]);
    expect(start.rows[0]).toMatchObject({ place: '', bib: '101', name: 'SCHOLNICK, Noah', time: '', gap: '--' });
  });

  it('clasifica: diferencias sobre el ganador, mismo tiempo, doblados sin tiempo y estados sin puesto', () => {
    const mj = parseRaceresultRows(parseRaceresultList(fixture('2025-mj')).rows);
    expect(mj.unfinished).toBe(0);
    expect(mj.rows.slice(0, 5).map(row => [row.bib, row.rank, row.timeText, row.timeSeconds, row.gapText])).toEqual([
      ['102', 1, '43:21', '2601', null], ['101', 2, '43:24', '2604', '+0:03'], ['104', 3, '43:25', '2605', '+0:04'],
      ['118', 4, '43:25', '2605', '+0:04'], ['106', 5, '43:57', '2637', '+0:36']]);
    expect(mj.rows.filter(row => row.irm).map(row => [row.bib, row.irm, row.rank])).toEqual([
      ['105', 'DNF', null], ['120', 'DNF', null], ['132', 'DNF', null], ['134', 'DNS', null], ['135', 'DNS', null], ['138', 'DNS', null]]);
    const me = parseRaceresultRows(parseRaceresultList(fixture('2025-me')).rows);
    expect(me.rows[0]).toMatchObject({ bib: '1', rank: 1, firstName: 'Andrew', lastName: 'Strohmeyer', teamName: 'CXD TREK BIKES', timeText: '1:01:20', isoCode2: null });
    expect(me.rows.find(row => row.bib === '22')).toMatchObject({ rank: 25, irm: 'LAP', gapText: '-6 LAP', timeSeconds: null });
    const start = parseRaceresultRows(parseRaceresultList(fixture('2026-mj-salida')).rows);
    expect(start).toMatchObject({ rows: [], unfinished: 36 });
    const rows = parseRaceresultList(fixture('2025-mj')).rows;
    expect(() => parseRaceresultRows([rows[0], rows[2], rows[1]])).toThrow('no posterior');
    expect(() => parseRaceresultRows([rows[1]])).toThrow('no reconocido');
    expect(() => parseRaceresultRows([rows[0], { ...rows[1], time: 'abc' }])).toThrow('no reconocido');
  });

  it('documenta los concursos de categoryKeys, acredita el enlace y rechaza un concurso de otra categoría', async () => {
    const { urls, fetchImpl } = fakeFetch(fixture('2025-config'), { 24: fixture('2025-me'), 19: fixture('2025-mj') });
    const fetched = await fetchRaceresultContests('https://my.raceresult.com/370461/results', ['24', '19'], { fetchImpl });
    expect(urls[0]).toBe('https://my.raceresult.com/370461/results/config?lang=en');
    expect(urls[1]).toMatch(/^https:\/\/my1\.raceresult\.com\/370461\/results\/list\?key=[0-9a-f]+&listname=03%3A%20Online%20Results%7COverall%20Results&page=results&contest=24&r=all&l=0$/);
    const doc = buildRaceresultCxDocument({ ...fetched, map: { 24: 'ME', 19: 'WJ' }, raceId: 'r', seasonKey: '2025-26', dateKey: '2025-11-08', source: 'raceresult' });
    expect(doc.categories.map(c => [c.category, c.sourceContestName, c.rows.length, c.unfinished, c.evidence])).toEqual([
      ['ME', 'Elite Men', 27, 0, { sourceUrl: `${EVENT_2025}#24`, raceresult: { sourceUrl: EVENT_2025, contest: '24' } }]]);
    expect(doc.categories[0].sourceDigest).toMatch(/^[0-9a-f]{40}$/);
    expect(doc.invalid).toEqual([{ category: 'WJ', reason: 'Concurso 19 «Junior Men» no corresponde a WJ' }]);
  });

  // Campeonato de Estados Unidos 11-12/12/2026: un evento por día (432964 el viernes, 432966 el sábado).
  it('consulta un evento por día y fecha cada categoría con su manga', async () => {
    const base = fixture('2025-config');
    const configFor = id => id === '432966' ? { ...base, eventname: '2026 USA Cycling Cyclocross National Championships - SATURDAY' }
      : { ...base, eventname: '2026 USA Cycling Cyclocross National Championships - FRIDAY' };
    const listsFor = id => id === '432966' ? { 24: fixture('2025-me') } : { 21: fixture('2025-mj'), 22: fixture('2025-mj') };
    const urls = [];
    const fetchImpl = async url => {
      urls.push(url);
      const eventId = /my\.raceresult\.com\/(\d+)\/results\/config/.exec(url)?.[1] ?? /^https:\/\/my\d+\.raceresult\.com\/(\d+)\//.exec(url)?.[1];
      return { ok: true, json: async () => url.includes('/results/config') ? configFor(eventId) : listsFor(eventId)[/contest=(\d+)/.exec(url)?.[1]] };
    };
    const contests = await fetchRaceresultContests('https://my.raceresult.com/432966/', ['432964/22', '432964/21', '432966/24'], { fetchImpl });
    expect(urls.filter(url => url.includes('/results/config')).map(url => /com\/(\d+)\//.exec(url)[1])).toEqual(['432964', '432966']);
    expect(contests.events.map(event => [event.eventId, event.eventName])).toEqual([
      ['432964', '2026 USA Cycling Cyclocross National Championships - FRIDAY'],
      ['432966', '2026 USA Cycling Cyclocross National Championships - SATURDAY']]);
    const doc = buildRaceresultCxDocument({ ...contests, map: { '432964/22': 'MU', '432964/21': 'WU', '432966/24': 'ME' },
      raceId: 'r', seasonKey: '2026-27', dateKey: '2026-12-11', categoryDates: { MU: '2026-12-11', WU: '2026-12-11', ME: '2026-12-12' }, source: 'raceresult' });
    expect(doc.categories.map(c => [c.category, c.dateKey, c.evidence.raceresult])).toEqual([
      ['MU', '2026-12-11', { sourceUrl: 'https://my.raceresult.com/432964/', contest: '432964/22' }],
      ['WU', '2026-12-11', { sourceUrl: 'https://my.raceresult.com/432964/', contest: '432964/21' }],
      ['ME', '2026-12-12', { sourceUrl: 'https://my.raceresult.com/432966/', contest: '432966/24' }]]);
    expect(doc.evidence.events.map(event => event.eventId)).toEqual(['432964', '432966']);
  });

  it('una lista de salida sin clasificados queda pendiente', async () => {
    const { fetchImpl } = fakeFetch(fixture('2026-config'), { 21: fixture('2026-mj-salida') });
    const fetched = await fetchRaceresultContests('https://my.raceresult.com/434035/', ['21'], { fetchImpl });
    const doc = buildRaceresultCxDocument({ ...fetched, map: { 21: 'MJ' }, raceId: 'r', seasonKey: '2026-27', dateKey: '2026-11-07', source: 'raceresult' });
    expect(fetched.eventOver).toBe(false);
    expect(doc.categories).toEqual([]);
    expect(doc.skipped).toEqual([{ category: 'MJ', reason: 'Concurso «Junior Men» aún sin clasificados en RaceResult' }]);
  });

  // Boulder Cup 14-15/11/2026 (evento 432622): servidor regional `my-us-1` y selector de día.
  it('acepta el servidor regional de listas y rechaza otro dominio', async () => {
    const config = JSON.parse(readFileSync(new URL('./fixtures/raceresult-boulder-2026-config.json', import.meta.url), 'utf8'));
    const salida = JSON.parse(readFileSync(new URL('./fixtures/raceresult-boulder-2026-wj-salida.json', import.meta.url), 'utf8'));
    const { urls, fetchImpl } = fakeFetch(config, { 20: salida });
    const fetched = await fetchRaceresultContests('https://my.raceresult.com/432622/', ['20/1', '29/1'], { fetchImpl });
    expect(urls[1]).toMatch(/^https:\/\/my-us-1\.raceresult\.com\/432622\/results\/list\?key=[0-9a-f]+&listname=.+&contest=20&r=all&l=0&selectorResult=1$/);
    const doc = buildRaceresultCxDocument({ ...fetched, map: { '20/1': 'WJ', '29/1': 'ME' }, raceId: 'r', seasonKey: '2026-27', dateKey: '2026-11-14', source: 'raceresult' });
    expect(doc.skipped).toEqual([{ category: 'WJ', reason: 'Concurso «UCI Junior Women 17-18» aún sin clasificados en RaceResult' }]);
    expect(doc.invalid).toEqual([{ category: 'ME', reason: 'Concurso 29/1: Sin lista de clasificación visible para el concurso 29' }]);
    for (const server of ['my-us-1.raceresult.com.example.org', 'evil.example.org', 'my-us.raceresult.com']) {
      await expect(fetchRaceresultContests('https://my.raceresult.com/432622/', ['20/1'], { fetchImpl: fakeFetch({ ...config, server }, {}).fetchImpl }))
        .rejects.toThrow('servidor reconocido');
    }
  });

  // Pruebas UCI de Polonia: wynikizawodow.eu enlaza como directo su cuenta de RaceResult. Owocowy Przełaj 2026 coincide
  // fila a fila con la clasificación oficial de DataRide; en Słubice 2026 una júnior gana el concurso «Elite Women + Junior Women».
  it('lee las listas polacas: lista general, ID UCI, bandera, año, estados en la columna del tiempo y júniors fuera de la Elite', async () => {
    const PL = JSON.parse(readFileSync(new URL('./fixtures/raceresult-polonia-2026.json', import.meta.url), 'utf8'));
    const owocowy = fakeFetch(PL.config432890, { 10: PL.me432890 });
    const me = buildRaceresultCxDocument({ ...await fetchRaceresultContests('https://my.raceresult.com/432890/', ['10'], { fetchImpl: owocowy.fetchImpl }),
      map: { 10: 'ME' }, raceId: 'r', seasonKey: '2026-27', dateKey: '2026-11-14', source: 'raceresult' });
    expect(decodeURIComponent(owocowy.urls[1])).toContain('listname=3. WYNIKI|1.  Wyniki - ogólne&');
    expect(me.categories[0]).toMatchObject({ laps: 8, winnerSeconds: 3477, unfinished: 0, excludedByAge: 0 });
    const rows = me.categories[0].rows;
    expect(rows).toHaveLength(36);
    expect(rows[5]).toMatchObject({ rank: 6, bib: '11', firstName: 'Kacper', lastName: 'Doppke', uciLicenseId: '10092469575', isoCode2: 'PL', birthYear: 2006,
      timeText: '58:54', timeSeconds: '3534', gapText: '+0:57' });
    expect(rows[33]).toMatchObject({ rank: 34, irm: 'LAP', gapText: '-6 LAP', timeSeconds: null });
    expect(rows.slice(34).map(row => [row.bib, row.rank, row.irm])).toEqual([['35', null, 'DNF'], ['39', null, 'DNF']]);
    const slubice = fakeFetch(PL.config429921, { 5: PL.we429921 });
    const we = buildRaceresultCxDocument({ ...await fetchRaceresultContests('https://my.raceresult.com/429921/', ['5'], { fetchImpl: slubice.fetchImpl }),
      map: { 5: 'WE' }, raceId: 'r', seasonKey: '2026-27', dateKey: '2026-10-25', source: 'raceresult' });
    expect(we.categories[0].excludedByAge).toBe(2);
    expect(we.categories[0].rows.map(row => [row.rank, row.lastName, row.timeText, row.gapText])).toEqual([[1, 'Czarna', '46:16', null], [2, 'Gładosz', '48:48', '+2:32']]);
  });
});

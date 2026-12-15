import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { momentDate, parseRankingRows, pickRankings, uciProfileIdFromUciId, uniqueRiders }
  from '../results-fetchers/uci-rider-ranking-sync.mjs';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

describe('ránking UCI individual de DataRide', () => {
  it('elige el ránking individual élite de cada género', () => {
    expect(pickRankings(fixture('dataride-road-rankings-2027.json'))).toEqual([
      { gender: 'male', rankingId: 1, categoryId: 22 },
      { gender: 'female', rankingId: 32, categoryId: 23 },
    ]);
  });

  it('convierte la fecha publicada de DataRide', () => {
    expect(momentDate({ Name: '21/10/2025' })).toBe('2025-10-21');
    expect(momentDate({ Name: 'Most Recent Ranking' })).toBeNull();
  });

  it('saca el ID de uci.org de las fichas del UCI ID, no del ObjectId de DataRide', () => {
    expect(uciProfileIdFromUciId(10058736615)).toBe('587366');
    expect(uciProfileIdFromUciId('10014972740')).toBe('149727');
    expect(uciProfileIdFromUciId(null)).toBeNull();
  });

  it('identifica a cada corredora por su ID de uci.org y conserva su mejor puesto si DataRide la repite', () => {
    const { data } = fixture('dataride-rider-ranking-women-2025-10-21.json');
    const rows = uniqueRiders(parseRankingRows(data, {
      gender: 'female', date: '2025-10-21', momentId: 194911, seasonId: 464,
    }));
    expect(rows.map((row) => [row.uciProfileId, row.rank])).toEqual([
      ['151466', 1], ['141733', 2], ['188056', 678],
    ]);
    expect(rows[2]).toMatchObject({ gender: 'female', rankingDate: '2025-10-21', uciId: 10018805654, dataRideId: 1623496 });
  });
});

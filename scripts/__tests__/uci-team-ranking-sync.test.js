import { describe, expect, it } from 'vitest';
import {
  latestTriennial,
  resolveTeams,
  snapshotIsCurrent,
  storedIsNewer,
  storedSnapshot,
} from '../results-fetchers/uci-team-ranking-sync.mjs';

describe('resolveTeams', () => {
  it('distingue equipos con el mismo nombre mediante su código UCI', () => {
    const seasons = [
      {
        teamId: 'groupama-worldteam', seasonName: 'Groupama-FDJ United',
        baseName: 'Groupama-FDJ United', category: 'WT', gender: 'male',
        uciCode: 'GFC', countryCode: 'fr',
      },
      {
        teamId: 'groupama-continental', seasonName: 'Groupama-FDJ United',
        baseName: 'Groupama-FDJ United', category: 'CT', gender: 'male',
        uciCode: 'CGF', countryCode: 'fr',
      },
      {
        teamId: 'liv-worldteam', seasonName: 'Liv-AlUla-Jayco',
        baseName: 'Liv-AlUla-Jayco', category: 'WWT', gender: 'female',
        uciCode: 'LIV', countryCode: 'au',
      },
      {
        teamId: 'liv-continental', seasonName: 'Liv-AlUla-Jayco',
        baseName: 'Liv-AlUla-Jayco', category: 'CTW', gender: 'female',
        uciCode: 'LJA', countryCode: 'au',
      },
    ];
    const rows = [
      { gender: 'male', sourceName: 'GROUPAMA-FDJ UNITED', teamCode: 'GFC', countryCode: 'FR' },
      { gender: 'male', sourceName: 'GROUPAMA-FDJ UNITED', teamCode: 'CGF', countryCode: 'FR' },
      { gender: 'female', sourceName: 'LIV-ALULA-JAYCO', teamCode: 'LIV', countryCode: 'AU' },
      { gender: 'female', sourceName: 'LIV-ALULA-JAYCO', teamCode: 'LJA', countryCode: 'AU' },
    ];

    expect(resolveTeams(rows, seasons).map((row) => row.teamId)).toEqual([
      'groupama-worldteam',
      'groupama-continental',
      'liv-worldteam',
      'liv-continental',
    ]);
  });
});

describe('snapshotIsCurrent', () => {
  const rows = [
    {
      gender: 'male', rank: 1, uciTeamId: 1, teamId: 'male-1',
      displayName: 'Equipo masculino', rankingDate: '2026-08-25',
    },
    {
      gender: 'female', rank: 1, uciTeamId: 2, teamId: 'female-1',
      displayName: 'Equipo femenino', rankingDate: '2026-08-25',
    },
  ];

  it('evita reescribir cuando ambos rankings ya tienen la fecha publicada', () => {
    expect(snapshotIsCurrent(rows, storedSnapshot(rows))).toBe(true);
  });

  it('actualiza si cambia el nombre canónico aunque se conserve la fecha UCI', () => {
    const stored = storedSnapshot([{ ...rows[0], displayName: 'Nombre anterior' }, rows[1]]);
    expect(snapshotIsCurrent(rows, stored)).toBe(false);
  });

  it('sustituye una instantánea provisional de otra fuente con los mismos valores', () => {
    const stored = storedSnapshot(rows.map((row) => ({ ...row, sourceUrl: 'https://example.invalid' })));
    expect(snapshotIsCurrent(rows, stored)).toBe(false);
  });

  it('iguala los puntos numéricos que pg devuelve con dos decimales', () => {
    const fresh = [{ ...rows[0], points: 2018 }, { ...rows[1], points: 2693.1 }];
    const stored = storedSnapshot([
      { ...rows[0], uciTeamId: '1', points: '2018.00' },
      { ...rows[1], uciTeamId: '2', points: '2693.10' },
    ]);
    expect(snapshotIsCurrent(fresh, stored)).toBe(true);
    expect(snapshotIsCurrent([{ ...fresh[0], points: 2018.5 }, fresh[1]], stored)).toBe(false);
  });
});

describe('storedIsNewer', () => {
  const provisional = [
    { gender: 'male', rankingDate: '2026-10-18' },
    { gender: 'female', rankingDate: '2026-10-18' },
  ];

  it('conserva la instantánea provisional frente a una fecha anterior de DataRide', () => {
    expect(storedIsNewer([{ gender: 'male', rankingDate: '2026-10-13' }], provisional)).toBe(true);
  });

  it('deja pasar la primera fecha oficial igual o posterior', () => {
    expect(storedIsNewer([{ gender: 'male', rankingDate: '2026-10-18' }], provisional)).toBe(false);
    expect(storedIsNewer([{ gender: 'female', rankingDate: '2027-01-19' }], provisional)).toBe(false);
  });
});

describe('latestTriennial', () => {
  // Recorte de https://www.uci.org/api/rankings/technical (2026-12-24).
  const equipo = (momentId, season1) => ({
    id: 574059, momentId, rank: 1, teamId: 595, teamCode: 'UEX', teamName: 'UAE TEAM EMIRATES XRG', teamType: 'PRW',
    countryCode: 'UAE', continentCode: 'ASI', season1, sanctionPoints: 0, totalPoints: season1,
  });
  const fecha = (rankingDate, momentId, season1) => ({ rankingDate, seasonOne: 2026, seasonTwo: 2027, results: [equipo(momentId, season1)] });

  it('toma la última fecha de cada género y deja sin valor las temporadas que la UCI no suma aún', () => {
    const rows = latestTriennial({
      mensResults: [fecha('2026-10-13T02:00:09.2642698', 208100, 30787.1), fecha('2026-10-18T00:00:00', 208291, 30982.1)],
      womensResults: [fecha('2026-10-18T00:00:00', 208292, 23915.99)],
    });

    expect(rows.map((row) => [row.gender, row.rankingDate, row.points])).toEqual([
      ['male', '2026-10-18', 30982.1],
      ['female', '2026-10-18', 23915.99],
    ]);
    expect(rows[0]).toMatchObject({ cycleStart: 2026, sourceTeamId: 595, season1: 30982.1, season2: null, season3: null });
  });

  it('falla si la UCI cambia el formato en vez de dar un trienio vacío', () => {
    expect(() => latestTriennial({ mensResults: [], womensResults: [] })).toThrow('sin fechas');
  });
});

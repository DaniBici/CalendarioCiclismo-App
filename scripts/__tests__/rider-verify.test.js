import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePerson, uciIdFromProfile } from '../uci-catalog/source.mjs';
import { summarizeRider, verifyRiders } from '../data-preflight/rider-verify.mjs';

// Ficha real de /api/team-directory/people/<UCI ID>: corredor de TEAM DRALI y trainee de UNO-X en 2026.
const DIRECTORY = JSON.parse(readFileSync(new URL('./fixtures/uci-teams-directory-2026.json', import.meta.url), 'utf8'));
const riderPage = data => JSON.stringify({ uciId: data.uciId || uciIdFromProfile(data.profile), firstName: data.givenName, lastName: data.familyName,
  dateOfBirth: data.dob, nationality: data.nationality, rider: data.history || [] });
const PEOPLE = '/api/team-directory/people/';

const parsed = () => ({
  givenName: 'Kurt Dylan', familyName: 'PROCTOR-PARKER', birthDate: '2004-12-12', nationality: 'AUS',
  headerTeam: 'ROOJAI RIDING', history: [
    { teamName: 'MTB CLUB', teamCode: 'MTB', countryCode: 'AUS', disciplineCode: 'MTB', year: 2026 },
    { teamName: 'ROOJAI RIDING', teamCode: 'ROO', countryCode: 'AUS', disciplineCode: 'ROA', year: 2026, status: 'None' },
    { teamName: 'OLD TEAM', teamCode: 'OLD', countryCode: 'AUS', disciplineCode: 'ROA', year: 2024, status: 'None' },
  ],
});

const entry = expectValues => ({ dorsal: '35', uciProfileId: '97496', expect: expectValues });
const page = sha => ({ sha256: sha });

describe('verificador de identidades por lote', () => {
  it('clasifica verified con contraste de nacimiento y nacionalidad ISO-2 e ISO-3', () => {
    const ok = summarizeRider(entry({ birthDate: '2004-12-12', countryCode: 'au' }), parsed(), page('sha-1'), { year: 2026 });
    expect(ok).toMatchObject({ dorsal: '35', uciProfileId: '97496', status: 'verified', birthDate: '2004-12-12',
      countryCode: 'au', team: { teamName: 'ROOJAI RIDING', teamCode: 'ROO' }, evidenceSha256: 'sha-1', checks: { birthDate: true, countryCode: true } });
    const iso3 = summarizeRider(entry({ countryCode: 'AUS' }), parsed(), page('sha-2'), { year: 2026 });
    expect(iso3.status).toBe('verified');
    const mismatched = summarizeRider(entry({ birthDate: '1999-01-01' }), parsed(), page('sha-3'), { year: 2026 });
    expect(mismatched.status).toBe('mismatch');
    expect(mismatched.checks).toEqual({ birthDate: false });
    const wrongCountry = summarizeRider(entry({ countryCode: 'es' }), parsed(), page('sha-4'), { year: 2026 });
    expect(wrongCountry.checks).toEqual({ countryCode: false });
  });

  it('excluye equipos de formato no ruta del año y omite el equipo sin año', () => {
    const year = summarizeRider(entry({}), parsed(), page('sha-5'), { year: '2026' });
    expect(year.team).toEqual({ teamName: 'ROOJAI RIDING', teamCode: 'ROO' });
    const absent = summarizeRider(entry({}), parsed(), page('sha-6'), { year: 2025 });
    expect(absent.team).toBeNull();
    const noYear = summarizeRider(entry({}), parsed(), page('sha-7'), {});
    expect(noYear.team).toBeNull();
    expect(noYear).not.toHaveProperty('checks');
  });

  it('elige el equipo de ruta del año antes que el de trainee en una ficha real', () => {
    const real = parsePerson(DIRECTORY.people['10020489414']);
    const result = summarizeRider({ uciProfileId: '204894', expect: { birthDate: '2002-12-26', countryCode: 'no' } }, real, page('sha-8'), { year: 2026 });
    expect(result).toMatchObject({ status: 'verified', familyName: 'MARTINSEN', team: { teamName: 'TEAM DRALI - REPSOL' } });
  });

  it('consulta la ficha por corredor y marca missing-id y not-found sin interrumpir el lote', async () => {
    const pages = {
      [`${PEOPLE}10000000182`]: riderPage({ profile: '1', givenName: 'Ali', familyName: 'LABIB', dob: '2002-09-21T00:00:00', nationality: 'IRI',
        history: [{ teamName: 'TIANYOUDE', teamCode: 'TYD', teamCountryCode: 'CHN', disciplineCode: 'ROA', year: 2026, riderStatusName: 'None' }] }),
    };
    const collector = { get: async path => {
      if (!pages[path]) throw new Error(path === `${PEOPLE}${uciIdFromProfile('3')}` ? 'uci_denied_403' : 'uci_http_404');
      return { text: pages[path], sha256: `sha-${path}` };
    } };
    const results = await verifyRiders([
      { dorsal: '176', uciProfileId: '1', expect: { birthDate: '2002-09-21', countryCode: 'ir' } },
      { dorsal: '12' },
      { dorsal: '13', uciProfileId: '2' },
      { dorsal: '14', uciProfileId: '12345678901' },
    ], { collector, year: 2026 });
    expect(results).toHaveLength(4);
    expect(results[0]).toMatchObject({ dorsal: '176', status: 'verified', birthDate: '2002-09-21', countryCode: 'ir',
      team: { teamName: 'TIANYOUDE' }, checks: { birthDate: true, countryCode: true } });
    expect(results[1]).toMatchObject({ dorsal: '12', uciProfileId: null, status: 'missing-id' });
    expect(results[2]).toMatchObject({ dorsal: '13', uciProfileId: '2', status: 'not-found' });
    expect(results[3]).toMatchObject({ dorsal: '14', status: 'missing-id' });
  });

  it('propaga el fallo duro con los resultados parciales acumulados', async () => {
    const collector = { get: async path => {
      if (path === `${PEOPLE}${uciIdFromProfile('7')}`) throw new Error('uci_rate_limited');
      return { text: riderPage({ uciId: path.split('/').pop(), givenName: 'Ana', familyName: 'GARCIA', dob: '2000-02-01', nationality: 'ESP' }), sha256: 'sha-x' };
    } };
    const failure = await verifyRiders([{ dorsal: '1', uciProfileId: '8' }, { dorsal: '2', uciProfileId: '7' }, { dorsal: '3', uciProfileId: '9' }], { collector })
      .then(() => null, error => error);
    expect(failure?.message).toBe('uci_rate_limited');
    expect(failure.results).toHaveLength(1);
    expect(failure.results[0]).toMatchObject({ dorsal: '1', uciProfileId: '8' });
  });

  it('rechaza una ficha sin identidad', () => {
    expect(() => parsePerson({ error: 'Not found' })).toThrow('invalid_rider_schema');
  });
});

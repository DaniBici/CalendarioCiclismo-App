import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => Object.assign(globalThis, { SUPABASE_URL: '', SUPABASE_ANON_KEY: '', CONFIG: { basePath: '' }, window: { location: { hostname: '', pathname: '/', search: '' } } }));
vi.mock('../supabase-client.js', () => ({ getSupabaseClient: () => ({}) }));
import { cleanFeminineName, setLinkAlcance, teamLinkUrl, riderLinkUrl } from '../shared.js';
import { crearAlcance } from '../equipos-alcance.js';
import { inscritosHtml } from '../inscritos-html.js';
import { ordenSalidaHtml } from '../orden-salida-html.js';
import { readFileSync } from 'node:fs';
import { rankingBodyHtml, feedDaysHtml } from '../resultados-feed-html.js';
import { teamViewHtml } from '../fichajes-html.js';
import { buildRiderIndex, prepareEntries, searchEntries } from '../services/search-index.js';

const ALCANCE = crearAlcance({
  season: 2027,
  teams: [
    { teamId: 'uae', slug: 'uae-team-emirates-xrg-2027', name: 'UAE Team Emirates XRG', category: 'WT', gender: 'male' },
    { teamId: 'mov-we', slug: 'movistar-team-we-2027', name: 'Movistar Team', category: 'WWT', gender: 'female' },
  ],
  riders: ['pogacar-tadej', 'van-der-poel-mathieu'],
});

const RACE = {
  id: 'race-1', name: 'Tour de Test', slug: 'tour-de-test-2027', year: 2027,
  gender: 'male', raceFormat: 'stage_race', uciCategory: '2.UWT', startDate: '2027-07-01', endDate: '2027-07-03',
  countryCode: 'FR', colorHex: '#123456',
};

describe('enlaces a Equipos y Corredores (6.0)', () => {
  afterEach(() => setLinkAlcance(null));

  it('teamLinkUrl y riderLinkUrl devuelven null sin alcance o fuera de alcance', () => {
    expect(teamLinkUrl('uae')).toBeNull();
    expect(riderLinkUrl('pogacar-tadej')).toBeNull();

    setLinkAlcance(ALCANCE);
    expect(teamLinkUrl('uae')).toBe('/equipos/uae-team-emirates-xrg-2027/');
    expect(teamLinkUrl({ id: 'uae' })).toBe('/equipos/uae-team-emirates-xrg-2027/');
    expect(teamLinkUrl('equipo-continental')).toBeNull();
    expect(riderLinkUrl('pogacar-tadej')).toBe('/corredores/pogacar-tadej/');
    expect(riderLinkUrl('corredor-retirado')).toBeNull();
  });

  it('inscritos enlaza equipo y corredor solo cuando la carrera tiene jornadas (no placeholders)', () => {
    setLinkAlcance(ALCANCE);
    const data = {
      raceDays: [{ id: 'd1', dateKey: '2027-07-01', stageNumber: 1 }],
      teams: [
        { id: 'st1', teamId: 'uae', displayName: 'UAE Team Emirates XRG', isConfirmed: true },
        { id: 'st2', teamId: 'cont', displayName: 'Continental FC', isConfirmed: true },
      ],
      ridersByTeam: {
        st1: [
          { dorsal: 1, globalRiderId: 'pogacar-tadej', firstName: 'Tadej', lastName: 'Pogačar', countryCode: 'SI' },
          { dorsal: 2, globalRiderId: 'sin-ficha', firstName: 'Juan', lastName: 'Nadie', countryCode: 'ES' },
        ],
        st2: [{ dorsal: 11, globalRiderId: 'otro', firstName: 'Luis', lastName: 'Conti', countryCode: 'FR' }],
      },
      riderOutMap: new Map(),
      globalTeamById: { uae: { id: 'uae', name: 'UAE Team Emirates XRG' } },
      totalTeams: 2,
      totalRiders: 3,
    };

    const html = inscritosHtml(RACE, data);
    expect(html).toContain('href="/equipos/uae-team-emirates-xrg-2027/"');
    expect(html).toContain('href="/corredores/pogacar-tadej/"');
    expect(html).not.toContain('href="/corredores/sin-ficha/"');
    expect(html).not.toContain('href="/equipos/cont/"');

    const placeholder = inscritosHtml(RACE, { ...data, raceDays: [] });
    expect(placeholder).toContain('href="/equipos/uae-team-emirates-xrg-2027/"');
    expect(placeholder).toContain('href="/corredores/pogacar-tadej/"');
    expect(placeholder).not.toContain('href="/corredores/sin-ficha/"');
    expect(placeholder).not.toContain('href="/equipos/cont/"');
    expect(placeholder).not.toContain('/competicion/');
  });

  it('ordenSalidaHtml enlaza corredor (vía globalRiderIds) y equipo (incl. edición especial y móvil/CRE)', () => {
    setLinkAlcance(ALCANCE);
    const { html } = ordenSalidaHtml({
      rd: { id: 'd1', raceId: 'race-1', slug: 'etapa-1', dateKey: '2027-07-01', stageNumber: 1, primaryType: 'itt', timezone: 'Europe/Madrid' },
      race: RACE,
      entries: [
        { dorsal: 1, riderId: 'sl_row_1', riderName: 'Tadej Pogačar', teamName: 'UAE Team Emirates XRG', countryCode: 'SI', startTime: '14:00:00' },
        { dorsal: 2, riderId: 'sl_row_2', riderName: 'Juan Nadie', teamName: 'Continental FC', countryCode: 'ES', startTime: '14:01:00' },
      ],
      globalRiderIds: new Map([['sl_row_1', 'pogacar-tadej']]),
      startlistRows: [
        { teamName: 'UAE Team Emirates XRG', teamId: 'uae_tour', team: { id: 'uae_tour', parentTeamId: 'uae', name: 'UAE Team Emirates XRG' } },
      ],
    });
    expect(html).toContain('href="/corredores/pogacar-tadej/"');
    expect(html).toContain('href="/equipos/uae-team-emirates-xrg-2027/"');
    expect(html).toMatch(/class="so-rider-team"[^>]*>.*?href="\/equipos\/uae-team-emirates-xrg-2027\/"/);
    expect(html).not.toContain('/corredores/sl_row_2/');

    const ttt = ordenSalidaHtml({
      rd: { id: 'd2', raceId: 'race-1', slug: 'etapa-2', dateKey: '2027-07-02', stageNumber: 2, primaryType: 'ttt', timezone: 'Europe/Madrid' },
      race: RACE,
      entries: [
        { dorsal: 0, teamName: 'UAE Team Emirates XRG', startTime: '17:05:00' },
      ],
      startlistRows: [
        { teamName: 'UAE Team Emirates XRG', teamId: 'uae_tour', team: { id: 'uae_tour', parentTeamId: 'uae', name: 'UAE Team Emirates XRG' } },
      ],
    });
    expect(ttt.html).toContain('href="/equipos/uae-team-emirates-xrg-2027/"');
  });

  it('rankingBodyHtml enlaza los equipos del ránking UCI que tienen ficha', () => {
    setLinkAlcance(ALCANCE);
    const html = rankingBodyHtml([
      { gender: 'male', rank: 1, teamId: 'uae', teamCategory: 'WT', displayName: 'UAE Team Emirates XRG', sourceName: 'UAE', countryCode: 'AE', points: 25000, seasonYear: 2027 },
      { gender: 'male', rank: 2, teamId: 'fuera', teamCategory: 'CT', displayName: 'Team Fuera', sourceName: 'FUERA', countryCode: 'ES', points: 1000, seasonYear: 2027 },
    ], 'male', false);
    expect(html).toContain('href="/equipos/uae-team-emirates-xrg-2027/"');
    expect(html).not.toContain('/equipos/fuera/');
  });

  it('search-index indexa solo corredores de las cuatro divisiones y los encuentra sin acentos', () => {
    const teams = [{ teamId: 'uae', name: 'UAE Team Emirates XRG', category: 'WT', slug: 'uae-team-emirates-xrg' }];
    const riders = buildRiderIndex([
      { riderId: 'pogacar-tadej', firstName: 'Tadej', lastName: 'Pogačar', teamId: 'uae', nationality: 'SI', uciRank: 1 },
      { riderId: 'conti-uno', firstName: 'Conti', lastName: 'Uno', teamId: 'continental', nationality: 'ES', uciRank: 500 },
    ], teams);
    expect(riders).toHaveLength(1);
    const hits = searchEntries(prepareEntries({ road: [], stages: [], cx: [], teams, riders }, 'es'), 'pogacar', '2026-12-20');
    expect(hits[0].entry.kind).toBe('rider');
    expect(hits[0].entry.rider.riderId).toBe('pogacar-tadej');
  });

  it('feedDaysHtml enlaza la tarjeta completa a los resultados, sin enlaces internos a corredores', () => {
    setLinkAlcance(ALCANCE);
    const html = feedDaysHtml([{
      kind: 'inhouse', date: '2026-07-10', race: RACE, sn: 1,
      winner: 'Tadej Pogačar', winnerRiderId: 'pogacar-tadej', winnerTeam: 'UAE Team Emirates XRG',
      href: '/resultados/tour-de-test-2027/etapa-1/',
      _featured: true,
      leaders: [{ classKind: 'points', winners: [{ name: 'Mathieu van der Poel', riderId: 'van-der-poel-mathieu' }] }],
    }], false, 'es-ES');
    expect(html).not.toContain('feed-row--stretched');
    expect(html).toContain('href="/resultados/tour-de-test-2027/etapa-1/"');
    expect(html).not.toContain('href="/corredores/pogacar-tadej/"');
    expect(html).not.toContain('href="/corredores/van-der-poel-mathieu/"');
    // Ningún <a> dentro de otro <a>.
    expect(html).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>).)*<a\b/s);
  });

  it('teamViewHtml (Fichajes) usa cubierta estirada para no anidar <a> y enlaza corredores en alcance', () => {
    setLinkAlcance(ALCANCE);
    const market = {
      seasons: [
        { teamId: 'uae', name: 'UAE Team Emirates XRG', category: 'WT', slug: 'uae-team-emirates-xrg' },
        { teamId: 'mov-we', name: 'Movistar Team', category: 'WWT', slug: 'movistar-team-we' },
      ],
      seasonsByTeamId: new Map([
        ['uae', { teamId: 'uae', name: 'UAE Team Emirates XRG', category: 'WT', slug: 'uae-team-emirates-xrg' }],
        ['mov-we', { teamId: 'mov-we', name: 'Movistar Team', category: 'WWT', slug: 'movistar-team-we' }],
      ]),
      teamNameById: new Map([['uae', 'UAE Team Emirates XRG'], ['mov-we', 'Movistar Team']]),
      teamNamePrev: new Map(),
      teamNameNext: new Map(),
      teamIdToSlug: new Map([['uae', 'uae-team-emirates-xrg'], ['mov-we', 'movistar-team-we']]),
      countryByTeamId: new Map(),
      prevColorsByTeamId: new Map(),
      teamsById: new Map(),
      transfers: [
        {
          id: 't1', type: 'transfer', status: 'confirmed', riderId: 'pogacar-tadej',
          fromTeamId: 'mov-we', toTeamId: 'uae', contractUntil: 2029,
          rider: { id: 'pogacar-tadej', firstName: 'Tadej', lastName: 'Pogačar', nationality: 'SI' },
        },
      ],
    };
    const html = teamViewHtml(market, 'uae', [], { rosterError: false, squadOrder: 'contract' });
    expect(html).toContain('href="/equipos/uae-team-emirates-xrg-2027/"');
    expect(html).toContain('tr-row--stretched');
    expect(html).toContain('class="tr-row__cover"');
    expect(html).toContain('href="/corredores/pogacar-tadej/"');
    expect(html).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>).)*<a\b/s);
  });

  it('.so-link no subraya en reposo, hover, active ni focus', () => {
    const css = readFileSync(new URL('../../css/app.css', import.meta.url), 'utf8');
    const rules = css.match(/\.so-link[^{]*\{[^}]*\}/g) || [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule).not.toContain('underline');
    }
  });

  it('puntos UCI usan el color secundario y el separador de etapas es simétrico', () => {
    const eqCss = readFileSync(new URL('../../css/equipos.css', import.meta.url), 'utf8');
    expect(eqCss).toContain('.eq-res__pts { color: var(--text-muted); }');
    expect(eqCss).toContain('.eq-res__route .sep { margin-inline: 6px; text-indent: 0; font-size: 0; line-height: 0; height: 0.78rem; vertical-align: -0.1em; }');
    const fam = readFileSync(new URL('../../tools/publicacion/familia-equipos.mjs', import.meta.url), 'utf8');
    expect(fam).toContain('<span class="eq-res__route"><span class="sep" aria-hidden="true">·</span>${esc(recorrido)}</span>');
  });
});

describe('nombres femeninos en fichas de equipos femeninos y corredoras', () => {
  it('conserva el nombre propio que lleva «Women»', () => {
    expect(cleanFeminineName('Veneto Women', 'female')).toBe('Veneto Women');
    expect(cleanFeminineName('Sanremo Women', 'female')).toBe('Sanremo Women');
    expect(cleanFeminineName('Omloop Nieuwsblad Women', 'female')).toBe('Omloop Nieuwsblad');
  });
});

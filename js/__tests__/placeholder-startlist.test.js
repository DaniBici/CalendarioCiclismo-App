import { describe, expect, it, vi } from 'vitest';

// shared.js crea el cliente de Supabase con los globales de js/config.js y, vía i18n.js, lee window.location al cargarse.
vi.hoisted(() => Object.assign(globalThis, { SUPABASE_URL: '', SUPABASE_ANON_KEY: '', CONFIG: { basePath: '' }, window: { location: { hostname: '', pathname: '/', search: '' } } }));
vi.mock('../supabase-client.js', () => ({ getSupabaseClient: () => ({}) }));

import { placeholderStartlistUrl, buildActionButtons } from '../shared.js';
import { S, temporadaListHtml } from '../temporada-html.js';
import { agendaCardHtml } from '../today-agenda-html.js';
import { proximasRoadHtml } from '../proximas-road.js';
import { inscritosHtml } from '../inscritos-html.js';
import { buildRoadIndex, prepareEntries, searchEntries } from '../services/search-index.js';

// Carrera sin jornadas publicadas con lista provisional (Tour de Omán 2027).
const OMAN = {
  id: 'uci-2027-81424', name: 'Tour de Omán', slug: 'tour-de-oman-2027', slugEn: 'tour-of-oman-2027', year: 2027,
  startDate: '2027-02-01', endDate: '2027-02-05', raceFormat: 'stage_race', uciCategory: '2.Pro', countryCode: 'OM',
  websiteUrl: 'https://example.org/', startlistImportedAt: '2026-12-01T00:00:00Z', startlistProvisional: true,
};

describe('carrera sin página con lista de inscritos: enlace directo a la lista', () => {
  it('lleva a la lista; sin lista o cancelada, sin enlace', () => {
    expect(placeholderStartlistUrl(OMAN)).toBe('/inscritos/tour-de-oman-2027/');
    expect(placeholderStartlistUrl({ ...OMAN, startlistImportedAt: null })).toBeNull();
    expect(placeholderStartlistUrl({ ...OMAN, isCancelled: true })).toBeNull();
  });

  it('Temporada: la fila es un enlace a la lista; cancelada, sigue con su aviso', () => {
    S.allRaces = [{ ...OMAN, _days: [] }, { ...OMAN, id: 'c', slug: 'cancelada-2027', isCancelled: true, _days: [] }];
    S.allChallengeGroups = [];
    S.activeYear = 2027;
    S.filters = null;
    S.activeCountry = '';
    const html = temporadaListHtml();
    expect(html).toContain('<a class="t-race" href="/inscritos/tour-de-oman-2027/"');
    expect(html).toMatch(/<div class="t-race t-race--placeholder"[^>]*data-ph-tooltip="Carrera cancelada">/);
    expect(html).not.toContain('/inscritos/cancelada-2027/');
  });

  it('Hoy: la tarjeta enlaza a la lista; sin lista, el aviso', () => {
    const html = agendaCardHtml({ _placeholder: true, _phRace: { ...OMAN, _dateKey: '2027-02-01' } }, { agendaCat: null, agendaSort: null });
    expect(html).toContain('data-href="/inscritos/tour-de-oman-2027/"');
    expect(html).toContain('role="link" tabindex="0"');
    expect(html).not.toContain('data-ph-tooltip');
    const sinLista = agendaCardHtml({ _placeholder: true, _phRace: { ...OMAN, startlistImportedAt: null, _dateKey: '2027-02-01' } }, { agendaCat: null, agendaSort: null });
    expect(sinLista).toContain('data-ph-tooltip');
    expect(sinLista).not.toContain('role="link"');
    expect(sinLista).not.toContain('/inscritos/');
  });

  it('Próximas: enlaza a la lista, nunca a la competición vacía', () => {
    const data = race => ({ week: [], weekIsNext: false, later: { feature: [], rows: [race] }, recent: [] });
    const html = proximasRoadHtml(data({ ...OMAN, _days: [] }), { lang: 'es', todayKey: '2026-12-20', dynamic: false });
    expect(html).toContain('href="/inscritos/tour-de-oman-2027/"');
    expect(html).not.toContain('/competicion/tour-de-oman-2027/');
    const sinLista = proximasRoadHtml(data({ ...OMAN, startlistImportedAt: null, _days: [] }), { lang: 'es', todayKey: '2026-12-20', dynamic: false });
    expect(sinLista).not.toContain('/inscritos/tour-de-oman-2027/');
    expect(sinLista).not.toContain('/competicion/tour-de-oman-2027/');
  });

  it('Próximas: en marcha y sin jornadas, sin trofeo de Resultados (su página no existe)', () => {
    const week = race => ({ week: [{ date: '2027-02-02', cards: [race], national: [] }], weekIsNext: false, later: { feature: [], rows: [] }, recent: [] });
    const html = proximasRoadHtml(week({ ...OMAN, _days: [] }), { lang: 'es', todayKey: '2027-02-02', dynamic: true });
    expect(html).toContain('href="/inscritos/tour-de-oman-2027/"');
    expect(html).not.toContain('/resultados/');
  });

  it('Buscador: entra la carrera sin jornadas con lista, no cancelada; sin lista o cancelada, no', () => {
    const races = [
      { ...OMAN, isNoClickable: false },
      { ...OMAN, id: 'sin-lista', slug: 'sin-lista-2027', startlistImportedAt: null },
      { ...OMAN, id: 'cancelada', slug: 'cancelada-2027', isCancelled: true },
    ];
    const index = buildRoadIndex(races, []);
    expect(index.road).toHaveLength(1);
    expect(index.road[0]).toMatchObject({ race: { id: OMAN.id, slug: OMAN.slug }, day: null, startlist: { provisional: true } });
    const [hit] = searchEntries(prepareEntries({ ...index, cx: [], teams: [] }, 'es'), 'oman', '2026-12-20');
    expect(hit.entry).toMatchObject({ kind: 'race', startlist: { provisional: true } });
  });

  it('inscritos sin jornadas: sin «Ficha de la carrera»; la web oficial se mantiene', () => {
    const opts = { race: OMAN, rd: { id: OMAN.id, slug: OMAN.slug }, view: 'inscritos', hasStartlist: true };
    expect(buildActionButtons(opts)).toContain('asset-btn--race-sheet');
    const sinPagina = buildActionButtons({ ...opts, racePage: false });
    expect(sinPagina).not.toContain('asset-btn--race-sheet');
    expect(sinPagina).not.toContain('/competicion/');
    expect(sinPagina).toContain('href="https://example.org/"');
  });

  it('inscritos sin jornadas: no enlaza ni carrera ni etapas; la web oficial se mantiene', () => {
    const data = {
      raceDays: [], teams: [{ id: 't1', teamId: null, displayName: 'Equipo', isConfirmed: true }],
      ridersByTeam: { t1: [{ dorsal: 1, firstName: 'Ana', lastName: 'Pérez', countryCode: 'ES' }] },
      riderOutMap: new Map(), globalTeamById: {}, totalTeams: 1, totalRiders: 1,
    };
    const html = inscritosHtml(OMAN, data);
    expect(html.match(/<a\s[^>]*href="[^"]*"/g)).toEqual(['<a class="asset-btn" href="https://example.org/"']);
    const conPagina = inscritosHtml(OMAN, { ...data, raceDays: [{ id: 'd1', dateKey: '2027-02-01', stageNumber: 1 }] });
    expect(conPagina).toContain('href="/competicion/tour-de-oman-2027/"');
  });
});

import { describe, it, expect } from 'vitest';
import { isCxAgendaPath, resolveRoadBack } from '../shared/road-back.js';
import { headerHtml } from '../header-html.js';

const ORIGIN = 'https://calendariociclismo.app';

describe('road-back: nunca volver a Próximas o Hoy de ciclocross desde interior de carretera', () => {
  it('identifica rutas de Próximas/Hoy de CX y rutas ambiguas de temporada', () => {
    for (const path of ['/', '/en/', '/proximas/', '/en/upcoming/', '/hoy/', '/en/today/', '/ciclocross/', '/en/cyclocross/', '/hoy/ciclocross/', '/en/today/cyclocross/']) {
      expect(isCxAgendaPath(path), path).toBe(true);
    }
    for (const path of ['/carretera/', '/en/road/', '/proximas/carretera/', '/hoy/carretera/', '/en/today/road/', '/calendario/', '/resultados/', '/equipos/', '/competicion/tdu-2027/']) {
      expect(isCxAgendaPath(path), path).toBe(false);
    }
  });

  it('en jornada sin referente ni origen, vuelve a Hoy carretera con la fecha (nunca a /)', () => {
    const es = resolveRoadBack({ lang: 'es', origin: ORIGIN, currentPathname: '/jornada/tdu-etapa-1/', dateKey: '2027-01-19' });
    expect(es).toEqual({ href: '/hoy/carretera/?date=2027-01-19', label: null, useHistoryBack: false });

    const en = resolveRoadBack({ lang: 'en', origin: ORIGIN, currentPathname: '/en/stage/tdu-stage-1/', dateKey: '2027-01-19' });
    expect(en).toEqual({ href: '/en/today/road/?date=2027-01-19', label: null, useHistoryBack: false });
  });

  it('en competición con from=dia vuelve a Hoy carretera (nunca a /)', () => {
    const res = resolveRoadBack({
      lang: 'es',
      origin: ORIGIN,
      currentPathname: '/competicion/tour-down-under-2027/',
      navState: { from: 'dia', date: '2027-01-19' },
    });
    expect(res).toEqual({ href: '/hoy/carretera/?date=2027-01-19', label: null, useHistoryBack: false });
  });

  it('si se llegó desde Próximas CX o / (p. ej. cintillo o buscador), no hace history.back y redirige a carretera o al fallback', () => {
    const comp = resolveRoadBack({
      lang: 'es',
      origin: ORIGIN,
      referrer: `${ORIGIN}/`,
      currentPathname: '/competicion/tour-down-under-2027/',
    });
    expect(comp).toEqual({ href: '/carretera/', label: null, useHistoryBack: false });

    const resRace = resolveRoadBack({
      lang: 'en',
      origin: ORIGIN,
      referrer: `${ORIGIN}/en/upcoming/`,
      currentPathname: '/en/results/tour-down-under-2027/',
      fallback: '/en/results/',
      fallbackLabel: 'All results',
    });
    expect(resRace).toEqual({ href: '/en/results/', label: 'All results', useHistoryBack: false });
  });

  it('si se llegó desde Hoy CX, redirige a Hoy carretera y no hace history.back', () => {
    const stage = resolveRoadBack({
      lang: 'es',
      origin: ORIGIN,
      referrer: `${ORIGIN}/hoy/`,
      currentPathname: '/jornada/tdu-etapa-1/',
      dateKey: '2027-01-19',
    });
    expect(stage).toEqual({ href: '/hoy/carretera/?date=2027-01-19', label: null, useHistoryBack: false });
  });

  it('si se llegó desde una página de carretera válida, usa history.back hacia el referente', () => {
    const fromRoad = resolveRoadBack({
      lang: 'es',
      origin: ORIGIN,
      referrer: `${ORIGIN}/carretera/`,
      currentPathname: '/competicion/tour-down-under-2027/',
      navState: { from: 'mes', month: 0, year: 2027 },
    });
    expect(fromRoad).toEqual({ href: `${ORIGIN}/carretera/`, label: null, useHistoryBack: true });
  });

  it('respeta cc_nav de Mes/Temporada cuando la procedencia real es Calendario', () => {
    const fromCal = resolveRoadBack({
      lang: 'es',
      origin: ORIGIN,
      referrer: `${ORIGIN}/calendario/`,
      currentPathname: '/jornada/tdu-etapa-1/',
      navState: { from: 'mes', month: 0, year: 2027 },
    });
    expect(fromCal).toEqual({ href: '/calendario/?vista=mes&mes=2027-01', label: null, useHistoryBack: false });
  });

  it('la flecha móvil de Calendario y Fichajes en headerHtml apunta a Próximas carretera y no a /', () => {
    expect(headerHtml({ lang: 'es', active: 'calendar' })).toContain('href="/carretera/"');
    expect(headerHtml({ lang: 'en', active: 'transfers' })).toContain('href="/en/road/"');
  });
});

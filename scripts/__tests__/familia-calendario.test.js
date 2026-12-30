import { describe, expect, it } from 'vitest';
import { selectTemporadaHitos } from '../../tools/publicacion/familia-calendario.mjs';
import { championshipBaseName, championshipGroupId } from '../../js/campeonatos-config.js';

const canonical = race => `/competicion/${race.slug}/`;

describe('selectTemporadaHitos (grandes citas de /calendario/)', () => {
  it('sintetiza el enlace al Mundial cuando las pruebas WC están desglosadas sin fila genérica', () => {
    const races = [
      { id: 'tdf', year: 2027, slug: 'tour-de-francia-femenino-2027', name: 'Tour de Francia femenino', nameEn: 'Tour de France Femmes', uciCategory: '2.WWT', startDate: '2027-07-30', endDate: '2027-08-07', gender: 'female', raceFormat: 'stage_race' },
      { id: 'wc-1', year: 2027, slug: 'campeonato-del-mundo-linea-sub23-femenino-2027', name: 'Campeonato del Mundo línea sub23 femenino', nameEn: "World Championships - Women's U23 RR", uciCategory: 'WC', startDate: '2027-08-27', endDate: '2027-08-27', gender: 'female', raceFormat: 'one_day' },
      { id: 'wc-2', year: 2027, slug: 'campeonato-del-mundo-linea-masculino-2027', name: 'Campeonato del Mundo línea masculino', nameEn: "World Championships - Men's Elite RR", uciCategory: 'WC', startDate: '2027-08-29', endDate: '2027-08-29', gender: 'male', raceFormat: 'one_day' },
      { id: 'wc-3', year: 2027, slug: 'campeonato-del-mundo-linea-femenino-2027', name: 'Campeonato del Mundo línea femenino', nameEn: "World Championships - Women's Elite RR", uciCategory: 'WC', startDate: '2027-09-05', endDate: '2027-09-05', gender: 'female', raceFormat: 'one_day' },
      { id: 'vuelta', year: 2027, slug: 'la-vuelta-2027', name: 'La Vuelta', nameEn: 'La Vuelta', uciCategory: '2.UWT', startDate: '2027-09-04', endDate: '2027-09-26', gender: 'male', raceFormat: 'stage_race' },
    ];

    const es = selectTemporadaHitos(2027, races, { isEn: false, raceCanonicalPath: canonical, championshipBaseName, championshipGroupId });
    expect(es.map(h => h.nombre)).toEqual(['Tour de Francia femenino', 'Campeonato del Mundo', 'La Vuelta']);
    expect(es[1]).toEqual({
      nombre: 'Campeonato del Mundo',
      start: '2027-08-27',
      end: '2027-09-05',
      gender: null,
      path: '#cg-2027-wc-campeonato-del-mundo',
    });

    const en = selectTemporadaHitos(2027, races, { isEn: true, raceCanonicalPath: canonical, championshipBaseName, championshipGroupId });
    expect(en[1]).toEqual({
      nombre: 'World Championships',
      start: '2027-08-27',
      end: '2027-09-05',
      gender: null,
      path: '#cg-2027-wc-campeonato-del-mundo',
    });
  });

  it('no duplica el Mundial si existe la fila genérica campeonatos-del-mundo-<año>', () => {
    const races = [
      { id: 'wc-gen', year: 2028, slug: 'campeonatos-del-mundo-2028', name: 'Campeonatos del Mundo', nameEn: 'World Championships', uciCategory: 'WC', startDate: '2028-09-17', endDate: '2028-09-24', gender: null, raceFormat: 'stage_race' },
    ];
    const hitos = selectTemporadaHitos(2028, races, { isEn: false, raceCanonicalPath: () => null, championshipBaseName, championshipGroupId });
    expect(hitos).toHaveLength(1);
    expect(hitos[0]).toMatchObject({ nombre: 'Campeonatos del Mundo', path: '#mes-2028-09' });
  });

  it('con una sola prueba WC enlaza a su ruta canónica en lugar de un grupo inexistente', () => {
    const races = [
      { id: 'wc-only', year: 2027, slug: 'campeonato-del-mundo-linea-masculino-2027', name: 'Campeonato del Mundo línea masculino', nameEn: "World Championships - Men's Elite RR", uciCategory: 'WC', startDate: '2027-08-29', endDate: '2027-08-29', gender: 'male', raceFormat: 'one_day' },
    ];
    const hitos = selectTemporadaHitos(2027, races, { isEn: false, raceCanonicalPath: r => `/jornada/${r.slug}/`, championshipBaseName, championshipGroupId });
    expect(hitos).toHaveLength(1);
    expect(hitos[0].path).toBe('/jornada/campeonato-del-mundo-linea-masculino-2027/');
  });
});

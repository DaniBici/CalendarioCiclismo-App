import { describe, expect, it } from 'vitest';
import { ampliarConTorneos, clasificarCambiosCx } from '../../tools/publicacion/cx-cambios.mjs';

const TABLAS_CX = new Set(['cx_races', 'cx_race_categories', 'cx_broadcasts', 'cx_videos', 'cx_results', 'cx_startlist_riders', 'cx_teams', 'cx_standings_state', 'cx_tournament_standings', 'cx_tournaments']);

describe('publicación de cambios CX', () => {
  it('cancelar o crear una categoría repinta solo su ficha, sin retener Hoy ni esperar el minuto', () => {
    const lote = clasificarCambiosCx([
      { tabla: 'cx_races', cxRaceId: 'tg' },
      { tabla: 'cx_race_categories', cxRaceId: 'tg' },
    ], TABLAS_CX);
    expect(lote).toEqual({ fichas: new Set(['tg']), temporada: false, resultados: false, lento: false, estructura: true });
  });

  it('los resultados retienen Hoy y van por el intervalo largo, también con la categoría en el mismo lote', () => {
    const lote = clasificarCambiosCx([
      { tabla: 'cx_results', cxRaceId: 'tg' },
      { tabla: 'cx_race_categories', cxRaceId: 'tg' },
    ], TABLAS_CX);
    expect(lote).toMatchObject({ fichas: new Set(['tg']), temporada: false, resultados: true, lento: true });
  });

  it('clasificaciones, equipos o una fila sin ficha repintan la temporada', () => {
    expect(clasificarCambiosCx([{ tabla: 'cx_standings_state', cxRaceId: undefined }], TABLAS_CX)).toMatchObject({ temporada: true, lento: true, estructura: false });
    expect(clasificarCambiosCx([{ tabla: 'cx_teams' }], TABLAS_CX).temporada).toBe(true);
    expect(clasificarCambiosCx([{ tabla: 'cx_race_categories', cxRaceId: null }], TABLAS_CX).temporada).toBe(true);
  });

  it('un mapa en assets o un vídeo piden su ficha sin tocar Últimos resultados; carretera no toca ciclocross', () => {
    expect(clasificarCambiosCx([{ tabla: 'assets', cxRaceId: 'tg' }], TABLAS_CX)).toEqual({ fichas: new Set(['tg']), temporada: false, resultados: false, lento: false, estructura: false });
    expect(clasificarCambiosCx([{ tabla: 'cx_videos', cxRaceId: 'tg' }], TABLAS_CX)).toMatchObject({ fichas: new Set(['tg']), lento: true, estructura: false });
    expect(clasificarCambiosCx([{ tabla: 'race_uci_stages', raceId: 'r1' }], TABLAS_CX)).toEqual({ fichas: new Set(), temporada: false, resultados: false, lento: false, estructura: false });
  });

  it('amplía a las pruebas del mismo torneo y temporada, también del torneo anterior', () => {
    const nuevas = [
      { id: 'a', tournamentId: 'copa', seasonKey: '2026-27' },
      { id: 'b', tournamentId: 'copa', seasonKey: '2026-27' },
      { id: 'c', tournamentId: 'copa', seasonKey: '2025-26' },
      { id: 'd', tournamentId: null, seasonKey: '2026-27' },
      { id: 'x', tournamentId: 'liga', seasonKey: '2026-27' },
    ];
    expect(ampliarConTorneos(new Set(['a']), nuevas, null)).toEqual(new Set(['a', 'b']));
    expect(ampliarConTorneos(new Set(['d']), nuevas, null)).toEqual(new Set(['d']));
    const previas = [{ id: 'x', tournamentId: 'copa', seasonKey: '2026-27' }, ...nuevas.filter(carrera => carrera.id !== 'x')];
    expect(ampliarConTorneos(new Set(['x']), nuevas, previas)).toEqual(new Set(['x', 'a', 'b']));
  });
});

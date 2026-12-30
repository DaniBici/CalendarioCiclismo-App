import { describe, it, expect } from 'vitest';
import { installBrowserEnv } from '../../tools/site/prerender-jornadas.mjs';
installBrowserEnv('es');
const { crearFamiliaEquipos } = await import('../../tools/publicacion/familia-equipos.mjs');

describe('Calendario previsto de equipo: alineaciones desplegables', () => {
  it('pinta enlace directo en la carrera, tic solo en confirmadas, botón solo con corredores y dorsales solo si existen', async () => {
    const familia = await crearFamiliaEquipos({
      lang: 'es',
      headerHtml: () => '<nav></nav>',
      pie: () => '<footer></footer>',
      huella: () => 'v1',
    });
    const baseItem = {
      tipo: 'equipo',
      equipo: {
        teamId: 'team-ltk',
        slug: 'lidl-trek-2027',
        marketSlug: 'lidl-trek',
        name: 'Lidl-Trek',
        category: 'WT',
        gender: 'male',
        countryCode: 'de',
        uciCode: 'LTK',
        femeninoRepetido: false,
        colores: {
          season: { teamId: 'team-ltk', headerBg: '#10285e', headerText: '#ffffff', badgeVisible: true },
          prev: null,
        },
      },
      plantilla: [
        { riderId: 'ayuso-juan', firstName: 'Juan', lastName: 'Ayuso', nationality: 'es', birthDate: '2002-09-16', photoThumbUrl: 'https://assets.calendariociclismo.app/a.webp', uciRank: 5, ficha: true },
      ],
      proximas: [
        {
          raceId: 'r-confirmed',
          slug: 'tour-down-under-2027',
          slugEn: 'tour-down-under-2027',
          name: 'Tour Down Under',
          nameEn: 'Tour Down Under',
          startDate: '2027-01-19',
          endDate: '2027-01-24',
          raceFormat: 'stage_race',
          gender: 'male',
          uciCategory: '2.UWT',
          countryCode: 'au',
          hideFlag: false,
          logoUrl: null,
          colorHex: null,
          hasDays: true,
          isProvisional: true,
          isConfirmed: true,
          riders: [
            { riderId: 'ayuso-juan', firstName: 'Juan', lastName: 'Ayuso', countryCode: 'es', dorsal: 51, photoThumbUrl: 'https://assets.calendariociclismo.app/a.webp', ficha: true },
            { riderId: 'guest-rider', firstName: 'Invitado', lastName: 'Prueba', countryCode: 'fr', dorsal: 52, photoThumbUrl: null, ficha: false },
          ],
        },
        {
          raceId: 'r-provisional',
          slug: 'valencia-2027',
          slugEn: 'valencia-2027',
          name: 'Volta a la Comunitat Valenciana',
          nameEn: 'Volta a la Comunitat Valenciana',
          startDate: '2027-02-03',
          endDate: '2027-02-07',
          raceFormat: 'stage_race',
          gender: 'male',
          uciCategory: '2.Pro',
          countryCode: 'es',
          hideFlag: false,
          logoUrl: null,
          colorHex: null,
          hasDays: true,
          isProvisional: true,
          isConfirmed: false,
          riders: [
            { riderId: 'ayuso-juan', firstName: 'Juan', lastName: 'Ayuso', countryCode: 'es', dorsal: null, photoThumbUrl: null, ficha: true },
          ],
        },
        {
          raceId: 'r-empty',
          slug: 'cadel-evans-2027',
          slugEn: 'cadel-evans-2027',
          name: 'Cadel Evans Great Ocean Road Race',
          nameEn: 'Cadel Evans Great Ocean Road Race',
          startDate: '2027-01-31',
          endDate: '2027-01-31',
          raceFormat: 'one_day',
          gender: 'male',
          uciCategory: '1.UWT',
          countryCode: 'au',
          hideFlag: false,
          logoUrl: null,
          colorHex: null,
          hasDays: true,
          isProvisional: true,
          isConfirmed: false,
          riders: [],
        },
      ],
      victorias: [],
      disputadas: { 2027: [], 2026: [] },
    };

    const { pagina } = familia({ input: baseItem }, {
      tema: '', fuente: '', clasicos: '/js/c.js',
      equipos: { css: '/css/e.css', isla: '/js/i.js' },
    });

    // Enlace directo a la carrera en las 3 filas
    expect(pagina).toContain('class="eq-line__main" href="/competicion/tour-down-under-2027/"');
    expect(pagina).toContain('class="eq-line__main" href="/competicion/valencia-2027/"');
    expect(pagina).toContain('class="eq-line__main" href="/competicion/cadel-evans-2027/"');

    // Tic de confirmación solo una vez (en Tour Down Under)
    expect((pagina.match(/class="eq-confirm"/g) || []).length).toBe(1);

    // Botón de cabecitas solo en las 2 carreras con corredores (no en Cadel Evans)
    expect((pagina.match(/data-lineup-toggle/g) || []).length).toBe(2);
    expect(pagina).not.toContain('eq-lineup-r-empty');

    // Panel confirmado: lleva dorsales, enlace al corredor con ficha y texto plano al corredor sin ficha
    const confirmedPanel = pagina.slice(pagina.indexOf('id="eq-lineup-r-confirmed"'), pagina.indexOf('id="eq-lineup-r-provisional"'));
    expect(confirmedPanel).toContain('class="eq-lineup__dorsal">51<');
    expect(confirmedPanel).toContain('href="/corredores/ayuso-juan/"');
    expect(confirmedPanel).toContain('<div class="eq-lineup__rider">');
    expect(confirmedPanel).toContain('Alineación confirmada');
    expect(confirmedPanel).toContain('Ver inscritos');

    // Panel provisional sin dorsales ni fotos: no reserva columna de dorsal ni avatar
    const provStart = pagina.indexOf('id="eq-lineup-r-provisional"');
    const provPanel = pagina.slice(provStart, provStart + 1200);
    expect(provPanel).not.toContain('eq-lineup__dorsal');
    expect(provPanel).not.toContain('eq-avatar--xs');
    expect(provPanel).toContain('Previsión provisional');
  });
});

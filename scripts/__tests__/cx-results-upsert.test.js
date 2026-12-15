import { describe, expect, it } from 'vitest';
import { applyCxResults, prepareCxResults, resolveCxResultIdentity } from '../results-fetchers/cx-results-upsert.mjs';

function fixture() {
  const riders = [{ id: 'a-cx', firstName: 'A', lastName: 'Prueba', nationality: 'ES', birthDate: '2000-01-01', verified: true }];
  const context = { race: { id: 'own-cx', seasonKey: '2026-27', dateKey: '2026-09-12', editorialStatus: 'published', isCancelled: false },
    categories: [{ raceId: 'own-cx', category: 'ME', dateKey: null, isCancelled: false, resultsLockedAt: null }],
    link: { raceId: 'own-cx', competitionId: 100, seasonId: 472, disciplineId: 3, uciRaceId: 0 }, riders: { men: riders, women: [] } };
  const document = { schemaVersion: 1, disciplineId: 3, source: 'dataride', competitionId: 100, seasonId: 472,
    categories: [{ category: 'ME', dateKey: '2026-09-12', uciRaceId: 10, eventId: 20, publicationHint: 'unverified_results',
      evidence: { sourceUrl: 'https://dataride.uci.ch/iframe/Results/' },
      rows: [{ rank: 1, bib: 'A01', riderDisplay: 'PRUEBA A', isoCode2: 'ES', timeText: '1:00:00', timeSeconds: '3600',
        bonusSeconds: null, bonusPoints: 0, sourceResultId: '100001' }] }] };
  return { document, context };
}
const prepare = ({ document, context }, options) => prepareCxResults(document, context, options);

describe('identidades CX propias', () => {
  it('resuelve nombre completo verificado en ambos órdenes, partículas y acentos', () => {
    const riders = [{ id: 'own', firstName: 'José A', lastName: 'van de Prueba', nationality: 'ES', verified: true }];
    expect(resolveCxResultIdentity({ riderDisplay: 'VAN DE PRUEBA Jose A', isoCode2: 'ES' }, riders).id).toBe('own');
    expect(resolveCxResultIdentity({ firstName: 'Jose A', lastName: 'van de Prueba', isoCode2: 'ES' }, riders).id).toBe('own');
  });
  it('resuelve la ficha de nombre y primer apellido por el nombre completo de otherNames', () => {
    const riders = [{ id: 'martinez-garcia-ivan', firstName: 'Iván', lastName: 'Martínez', otherNames: 'Ivan Martinez Garcia', nationality: 'ES', verified: true },
      { id: 'martinez-ivan', firstName: 'Iván', lastName: 'Martínez', otherNames: 'Ivan Martinez Lopez', nationality: 'ES', verified: true }];
    expect(resolveCxResultIdentity({ riderDisplay: 'MARTINEZ GARCIA Ivan', isoCode2: 'ES' }, riders).id).toBe('martinez-garcia-ivan');
    expect(resolveCxResultIdentity({ firstName: 'IVAN', lastName: 'MARTINEZ GARCIA', isoCode2: 'ES' }, riders).id).toBe('martinez-garcia-ivan');
    expect(resolveCxResultIdentity({ firstName: 'Iván', lastName: 'Martínez', isoCode2: 'ES' }, riders)).toMatchObject({ id: null, reason: 'ambiguous' });
    expect(resolveCxResultIdentity({ riderDisplay: 'MARTINEZ Ivan', isoCode2: 'ES' }, riders)).toMatchObject({ id: null, reason: 'ambiguous' });
    expect(resolveCxResultIdentity({ riderDisplay: 'MARTINEZ GARCIA Jorge', isoCode2: 'ES' }, riders).id).toBeNull();
  });
  it('admite cualquier fecha del año en fichas con precisión de año', () => {
    const riders = [{ id: 'beloqui-blanco-aitor', firstName: 'Aitor', lastName: 'Beloqui', otherNames: 'Aitor Beloqui Blanco', nationality: 'ES', birthDate: '2010-01-01', birthDatePrecision: 'year', verified: true },
      { id: 'exacta', firstName: 'Ana', lastName: 'Prueba', nationality: 'ES', birthDate: '2010-01-01', birthDatePrecision: 'day', verified: true }];
    expect(resolveCxResultIdentity({ riderDisplay: 'BELOQUI BLANCO Aitor', isoCode2: 'ES', birthDate: '2010-06-15' }, riders).id).toBe('beloqui-blanco-aitor');
    expect(resolveCxResultIdentity({ riderDisplay: 'BELOQUI BLANCO Aitor', isoCode2: 'ES', birthDate: '2009-06-15' }, riders).id).toBeNull();
    expect(resolveCxResultIdentity({ riderDisplay: 'PRUEBA Ana', isoCode2: 'ES', birthDate: '2010-06-15' }, riders).id).toBeNull();
  });
  it('desambigua por país y nacimiento disponibles, sin escoger el primer homónimo', () => {
    const riders = [{ id: 'one', firstName: 'A', lastName: 'Prueba', nationality: 'ES', birthDate: '2000-01-01', verified: true },
      { id: 'two', firstName: 'A', lastName: 'Prueba', nationality: 'ES', birthDate: '2001-01-01', verified: true }];
    expect(resolveCxResultIdentity({ riderDisplay: 'PRUEBA A', isoCode2: 'ES' }, riders)).toMatchObject({ id: null, reason: 'ambiguous' });
    expect(resolveCxResultIdentity({ riderDisplay: 'PRUEBA A', birthDate: '2001-01-01' }, riders).id).toBe('two');
    expect(resolveCxResultIdentity({ riderDisplay: 'PRUEBA A', isoCode2: 'NL' }, riders).id).toBeNull();
  });
  it('conserva nacimiento ISO verificable y anula formatos no acreditados', () => {
    const input = fixture(); const row = input.document.categories[0].rows[0];
    row.birthDate = '2000-01-01';
    expect(prepare(input).imports[0].rows[0].birthDate).toBe('2000-01-01');
    row.birthDate = '01/01/2000';
    expect(prepare(input).imports[0].rows[0].birthDate).toBeNull();
    row.birthDate = '2000-02-30';
    expect(prepare(input).imports[0].rows[0].birthDate).toBeNull();
  });
  it('resuelve por el ID UCI de licencia cuando el nombre de la fuente no coincide con la ficha', () => {
    const rider = { id: 'norbert-riberolle-marion', firstName: 'Marion', lastName: 'Norbert Riberolle', uciProfileId: '262683', nationality: 'BE', verified: true };
    const row = { riderDisplay: 'Riberolle Marion Norbert', firstName: 'Riberolle Marion', lastName: 'Norbert', isoCode2: 'BE' };
    expect(resolveCxResultIdentity(row, [rider])).toMatchObject({ id: null, reason: 'unresolved' });
    expect(resolveCxResultIdentity({ ...row, uciLicenseId: '10026268388' }, [rider])).toMatchObject({ id: rider.id, reason: 'verified_uci_id' });
    expect(resolveCxResultIdentity({ ...row, uciLicenseId: '10026268388', isoCode2: 'NL' }, [rider]).id).toBeNull();
    expect(resolveCxResultIdentity({ ...row, uciLicenseId: '10026268388' }, [{ ...rider, verified: false }]).id).toBeNull();

    const input = fixture(); input.context.riders.women = [rider];
    Object.assign(input.document.categories[0], { category: 'WE' }); input.context.categories[0].category = 'WE';
    Object.assign(input.document.categories[0].rows[0], { ...row, uciLicenseId: '10026268388' });
    const value = prepare(input);
    expect(value.warnings).toEqual([]);
    expect(value.imports[0].rows[0]).toMatchObject({ globalRiderId: rider.id, firstName: 'Marion', lastName: 'Norbert Riberolle', riderDisplay: 'Marion Norbert Riberolle' });
    expect(value.imports[0].rows[0]).not.toHaveProperty('uciLicenseId');
  });
  it('no crea una ficha ni enlaza automáticamente un perfil sin verificar', () => {
    const input = fixture(); input.context.riders.men[0].verified = false;
    const value = prepare(input); expect(value.imports[0].rows[0].globalRiderId).toBeNull();
    expect(value.warnings[0].reason).toBe('unresolved'); expect(input.context.riders.men).toHaveLength(1);
  });
  it('excluye catálogo de carretera y fichas del otro género, incluso por ID explícito', () => {
    const input = fixture(); input.document.categories[0].rows[0].globalRiderId = 'road-only';
    input.context.roadRiders = [{ id: 'road-only', firstName: 'A', lastName: 'Prueba' }]; expect(() => prepare(input)).toThrow(/ajena/);
    input.context.riders.women = [{ ...input.context.riders.men[0], id: 'road-only' }]; expect(() => prepare(input)).toThrow(/ajena/);
  });
});

describe('preparación del contrato CX', () => {
  it('conserva tiempos/BIGINT, bonos NULL, dorsal textual y evidencia de identidad/fuente', () => {
    const input = fixture(); input.document.categories[0].rows[0].timeSeconds = '9007199254740993';
    const value = prepare(input); expect(value.status).toBe('provisional');
    expect(value.imports[0].rows[0]).toMatchObject({ globalRiderId: 'a-cx', bib: 'A01', timeSeconds: '9007199254740993', bonusSeconds: null, points: null });
    expect(value.imports[0].evidence).toMatchObject({ seasonKey: '2026-27', dateKey: '2026-09-12', inputSource: 'dataride',
      dataRide: { disciplineId: 3, competitionId: 100, seasonId: 472, uciRaceId: 10, eventId: 20 }, identityEvidence: input.context.riders.men });
  });
  it('normaliza el orden de nombre en la preparación, también para filas manuales', () => {
    const input = fixture();
    input.document.source = 'manual';
    delete input.document.competitionId; delete input.document.seasonId;
    input.document.raceId = 'own-cx'; input.document.seasonKey = '2026-27'; input.context.link = null;
    input.document.categories[0].evidence = { sourceUrl: 'https://official.test/result' };
    input.document.categories[0].rows[0] = { rank: 1, bib: 'A01', riderDisplay: 'PRUEBA Alex', firstName: null, lastName: null,
      isoCode2: 'ES', timeText: '1:00:00', timeSeconds: '3600', bonusSeconds: null, sourceResultId: '100001' };
    expect(prepare(input).imports[0].rows[0]).toMatchObject({ riderDisplay: 'Alex Prueba', firstName: 'Alex', lastName: 'Prueba' });
  });
  it('conserva la grafía mixta de nombre y apellido y normaliza solo las mayúsculas sostenidas', () => {
    const input = fixture();
    input.document.categories[0].rows[0] = { rank: 1, bib: 'A01', riderDisplay: 'DE DIEGO MARTINEZ Claudia', firstName: 'Claudia', lastName: 'de Diego',
      isoCode2: 'ES', timeText: '1:00:00', timeSeconds: '3600', bonusSeconds: null, sourceResultId: '100001' };
    input.document.categories[0].rows.push({ rank: 2, bib: 'A02', riderDisplay: 'DE MIGUEL Nahia', firstName: 'NAHIA', lastName: 'DE MIGUEL',
      isoCode2: 'ES', timeText: '1:00:10', timeSeconds: '3610', bonusSeconds: null, sourceResultId: '100002' });
    const [first, second] = prepare(input).imports[0].rows;
    expect(first).toMatchObject({ riderDisplay: 'Claudia de Diego', firstName: 'Claudia', lastName: 'de Diego' });
    expect(second.riderDisplay).toBe('Nahia De Miguel');
  });
  it('escribe en la fila enlazada la grafía de la ficha y conserva la de la fuente sin ficha', () => {
    const input = fixture();
    input.context.riders.men.push({ id: 'pintos-gomez-jose-manuel', firstName: 'José Manuel', lastName: 'Pintos', otherNames: 'José Manuel Pintos Gómez',
      nationality: 'ES', birthDate: '2009-02-18', verified: true });
    const rows = input.document.categories[0].rows;
    rows.push({ rank: 2, bib: 'A02', riderDisplay: 'Jose Manuel Pintos Gomez', firstName: 'Jose Manuel', lastName: 'Pintos Gomez',
      isoCode2: 'ES', timeText: '1:00:10', timeSeconds: '3610', bonusSeconds: null, sourceResultId: '100002' });
    rows.push({ rank: 3, bib: 'A03', riderDisplay: 'Sin Ficha Nuevo', firstName: 'Nuevo', lastName: 'Sin Ficha',
      isoCode2: 'ES', timeText: '1:00:20', timeSeconds: '3620', bonusSeconds: null, sourceResultId: '100003' });
    const [, linked, unlinked] = prepare(input).imports[0].rows;
    expect(linked).toMatchObject({ globalRiderId: 'pintos-gomez-jose-manuel', riderDisplay: 'José Manuel Pintos', firstName: 'José Manuel', lastName: 'Pintos' });
    expect(unlinked).toMatchObject({ globalRiderId: null, riderDisplay: 'Nuevo Sin Ficha', firstName: 'Nuevo', lastName: 'Sin Ficha' });
  });
  it('no oficializa un documento DataRide por su mera existencia', () => {
    const input = fixture(); expect(() => prepare(input, { status: 'official' })).toThrow(/revisión/);
    input.document.categories[0].evidence = { sourceUrl: 'https://official.test/result', officialReviewed: true, officialReviewSourceUrl: 'https://official.test/result' };
    expect(prepare(input, { status: 'official' }).status).toBe('official');
  });
  it('permite al colector oficializar solo documentos UCI/DataRide y registra su fuente como revisión', () => {
    const input = fixture();
    const value = prepare(input, { status: 'official', officialUciResults: true });
    expect(value.imports[0].evidence).toMatchObject({ officialReviewed: true,
      officialReviewSourceUrl: 'https://dataride.uci.ch/iframe/Results/' });
    input.document.source = 'pdf'; input.document.raceId = 'own-cx'; input.document.seasonKey = '2026-27'; input.context.link = null;
    expect(() => prepare(input, { status: 'official', officialUciResults: true })).toThrow(/inválidos/);
  });
  it('rechaza disciplina, competición, temporada y Race ID sin correspondencia verificada', () => {
    for (const [edit, motivo] of [[input => input.document.disciplineId = 10, /Contrato CX/],
      [input => input.context.link = null, /Correspondencia DataRide no verificada/],
      [input => input.context.link.disciplineId = 10, /Correspondencia DataRide no verificada/],
      [input => input.document.competitionId = 101, /Correspondencia DataRide no verificada/],
      [input => input.document.seasonId = 455, /Correspondencia DataRide no verificada/],
      [input => input.context.link.seasonId = null, /Correspondencia DataRide no verificada/],
      [input => input.document.seasonKey = '2025-26', /Edición DataRide CX distinta/],
      [input => input.context.link.uciRaceId = 11, /Race ID de DataRide no corresponde/]]) {
      const input = fixture(); edit(input); expect(() => prepare(input)).toThrow(motivo);
    }
  });
  it('rechaza marzo–julio, finales fuera de ventana y fecha multidía errónea', () => {
    for (const [edit, motivo] of [[input => input.context.race.dateKey = '2027-03-01', /agosto–febrero/],
      [input => input.context.race.endDateKey = '2027-03-01', /agosto–febrero/],
      [input => input.document.categories[0].dateKey = '2026-09-13', /Fecha civil/],
      [input => input.context.categories[0].dateKey = '2026-09-11', /Fecha civil/]]) {
      const input = fixture(); edit(input); expect(() => prepare(input)).toThrow(motivo);
    }
  });
  it('acepta un día de diferencia de DataRide solo en un campeonato nacional de un solo día', () => {
    const input = fixture(); input.context.race.class = 'CN'; input.document.categories[0].dateKey = '2026-09-11';
    const value = prepare(input); expect(value.imports).toHaveLength(1);
    expect(value.imports[0].evidence).toMatchObject({ dateKey: '2026-09-12', sourceDateKey: '2026-09-11' });
    for (const edit of [input => input.document.categories[0].dateKey = '2026-09-10', input => input.context.race.class = 'C2',
      input => input.context.race.endDateKey = '2026-09-13']) {
      const other = fixture(); other.context.race.class = 'CN'; other.document.categories[0].dateKey = '2026-09-11';
      edit(other); expect(() => prepare(other)).toThrow(/Fecha civil/);
    }
  });
  it('omite canceladas, mangas inexistentes, bloqueadas y filas aún no publicadas', () => {
    for (const edit of [input => input.context.categories = [], input => input.context.categories[0].isCancelled = true,
      input => input.context.categories[0].resultsLockedAt = '2026-09-12T10:00:00Z', input => input.document.categories[0].publicationHint = 'not_published']) {
      const input = fixture(); edit(input); expect(prepare(input).imports).toEqual([]); expect(prepare(input).skipped).toHaveLength(1);
    }
  });
  it('conserva IRM y tiempo textual parcial, con tiempo real desconocido', () => {
    const input = fixture(); Object.assign(input.document.categories[0].rows[0], { rank: 20, irm: 'LAP', timeText: null, gapText: '-1 LAP', timeSeconds: null });
    expect(prepare(input).imports[0].rows[0]).toMatchObject({ rank: 20, irm: 'LAP', gapText: '-1 LAP', timeSeconds: null });
    input.document.categories[0].rows[0].timeSeconds = '3000'; expect(() => prepare(input)).toThrow(/IRM/);
  });
  it('omite placeholders solo en provisionales; no añade DNF ni tiempo ficticio', () => {
    const input = fixture(); input.document.categories[0].rows.push({ riderDisplay: 'Sin puesto', rank: null, irm: null });
    const value = prepare(input); expect(value.imports[0].rows).toHaveLength(1); expect(value.warnings[0].reason).toMatch(/sin puesto/);
    input.document.categories[0].evidence.officialReviewed = true; input.document.categories[0].evidence.officialReviewSourceUrl = 'https://official.test/result';
    expect(() => prepare(input, { status: 'official' })).toThrow(/inválidos/);
  });
  it('rechaza puesto/conflicto/ID/dorsal duplicados y tiempo inseguro', () => {
    for (const [edit, motivo] of [[input => input.document.categories[0].rows[0].sourceConflict = 'Conflicto', /Conflicto/],
      [input => input.document.categories[0].rows[0].timeSeconds = 9007199254740992, /Segundos no representables/],
      [input => input.document.categories[0].rows.push({ ...input.document.categories[0].rows[0], rank: 2 }), /Ficha CX o dorsal duplicados/],
      [input => input.document.categories.push(input.document.categories[0]), /Categoría no reconocida o duplicada/]]) {
      const input = fixture(); edit(input); expect(() => prepare(input)).toThrow(motivo);
    }
  });
  it('exige fuente de bonos/ajustes y mantiene puntos separados de segundos', () => {
    const input = fixture(); input.document.categories[0].rows[0].bonusSeconds = 0; expect(() => prepare(input)).toThrow(/evidencia/);
    input.document.categories[0].evidence.bonusSourceUrl = 'https://official.test/bonuses'; expect(prepare(input).imports[0].rows[0].bonusSeconds).toBe('0');
    input.document.categories[0].rows[0].bonusPoints = '-25'; expect(() => prepare(input)).toThrow(/evidencia/);
    Object.assign(input.document.categories[0].evidence, { adjustmentSourceUrl: 'https://official.test/penalty', adjustmentReason: 'Maillot' });
    expect(prepare(input).imports[0].rows[0].bonusPoints).toBe('-25');
    input.document.categories[0].rows[0].bonusSeconds='2147483648'; expect(() => prepare(input)).toThrow(/INTEGER/);
  });
  it('prepara manual/PDF sin enlace DataRide, con carrera, fecha, edición y revisión explícitas', () => {
    const input = fixture(); input.document.source = 'pdf'; input.document.raceId = 'own-cx'; input.document.seasonKey = '2026-27'; input.context.link = null;
    Object.assign(input.document.categories[0].evidence, { sourceUrl: 'https://official.test/result.pdf', officialReviewed: true, officialReviewSourceUrl: 'https://official.test/result.pdf' });
    const value = prepare(input, { status: 'official' }); expect(value.imports[0].evidence.dataRide).toBeUndefined();
    expect(value.imports[0].evidence.inputSource).toBe('pdf');
    input.document.raceId = 'other'; expect(() => prepare(input)).toThrow(/otra/);
  });
});

describe('aplicación/SQL revisable', () => {
  it('revierte el lote si falla una categoría, sin confirmar categorías parciales', async () => {
    const calls = []; let imports = 0;
    const client = { query: async sql => { calls.push(sql); if (sql.startsWith('SELECT')) { if (++imports === 2) throw Object.assign(new Error('Entrada cambió'), { code: '40001' }); return { rows: [{ imported: { rows: 1 } }] }; } return { rows: [] }; } };
    const value = prepare(fixture()); value.imports.push({ ...value.imports[0], category: 'WE' });
    await expect(applyCxResults(client, value)).rejects.toThrow(/cambió/);
    expect(calls[0]).toBe('BEGIN'); expect(calls.at(-1)).toBe('ROLLBACK'); expect(calls).not.toContain('COMMIT');
  });
});

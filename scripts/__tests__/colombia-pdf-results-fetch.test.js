import { describe, expect, it } from 'vitest';
import { assertSelectedPdfsParsed, cronoIndividualRow, parseCode, parseOneDayPdfText, pdfLinksFromRaceHtml, parsePdfText, stageFromLabel, suggestCompetitionId, validateExpectedYear } from '../results-fetchers/colombia-pdf-results-fetch.mjs';

const layout = `
CLASIFICACION PRIMERA ETAPA YOPAL-PORE-TRINIDAD
Fecha                 : 20/07/26
Cls     Dor Apellido,Nombre       Categ Publicidad                 Tiempos   Diferencia Bomif
---------------------------------------------------------------------------------------------
  1        6 VÉLEZ,Cristian Damian SUB23 TEAM SISTECREDITO          02:46:00               -13
  2       17 MANRIQUE,Julian Leon SUB23 NU COLOMBIA                02:46:00           mt.-06
  3       27 JIMENEZ,Nelson Fabian SUB23 GW ERCO SPORTFITNESS       02:46:08           8 seg.
Corredores clasificados : 3
CLASIFICACION POR EQUIPOS DE LA ETAPA Y GENERAL
  1 NU COLOMBIA 08:18:00
  2 TEAM SISTECREDITO 08:18:05 a 5 seg.
CLASIFICACION POR PUNTOS DE LA ETAPA Y GENERAL
  1 6 VÉLEZ,Cristian Damian SUB23 TEAM SISTECREDITO 18 Pts
  2 17 MANRIQUE,Julian Leon SUB23 NU COLOMBIA 12 Pts
CLASIFICACION GENERAL
1.-6 VÉLEZ,Cristian Damian SUB23 TEAM SISTECREDITO 02:45:47-000
2.-17 MANRIQUE,Julian Leon SUB23 NU COLOMBIA 02:45:54-000 a 7
3.-27 JIMENEZ,Nelson Fabian SUB23 GW ERCO SPORTFITNESS 02:45:55-000 a 8
`;

const oneDayLayout = `
CLASIFICACION GRAN PRIX CHITRE
Fecha                 : 27/08/26
Cls     Dor UCI-ID        Apellido,Nombre     Categ Nac Equipo                       Tiempos Diferen.
------------------------------------------------------------------------------------------------------
  1       15 10009690987 PAREDES,Wilmar Andre ELITE COL TEAM MEDELLIN EPM            02:31:01
  2       54 10035361534 GOMEZ,Nicolas        ELITE COL GW ERCO SPORTFITNESS              mt.
  3        1 10009436262 RAJOVIC,Dusan        ELITE SRB SOLUTION TECH NIPPO RALI 02:31:03 2
  4 Fc    64 10158845160 FLORES,Emiliano      ELITE MEX ESPARZA T - UN ISIMA DE M 02:54:22 23:21
Corredores clasificados : 4

CORREDORES QUE NO TOMARON LA PARTIDA/DNS
--------------------------------------------------------------------------------
 --     111 10170518001 BECERRA,Kristian      ELITE VEN ILC CYCLING TEAM

CORREDORES FUERA DEL LIMITE DE TIEMPO/OTL
--------------------------------------------------------------------------------
    64 FLORES,Emiliano

CORREDORES RETIRADOS/DNF
--------------------------------------------------------------------------------
 --      35 10010110818 HERNANDEZ,Nolberto    ELITE PAN SENAFRONT PANAMÁ

FDO
`;

describe('Clasificaciones del Ciclismo Colombiano — PDF', () => {
  it('descubre 3A/3B sin colapsarlas y corresponde las seis jornadas de Santa Catarina', () => {
    const labels = ['1', '2', '3a', '3b', '4', '5'];
    const html = labels.map((stage) => `<a href="/files/clasificacion-etapa-${stage}_0.pdf">clasificacion-etapa-${stage}.pdf</a>`).join('\n');
    const links = pdfLinksFromRaceHtml(html, { code: 'volta-santa-catarina-2026' });
    expect(links.map(({ stageNumber }) => stageNumber)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(links.filter((link) => link.stageNumber === 3).map((link) => link.href)).toEqual([
      'https://www.clasificacionesdelciclismocolombiano.com/files/clasificacion-etapa-3a_0.pdf',
    ]);
    expect(links.filter((link) => link.stageNumber === 4).map((link) => link.href)).toEqual([
      'https://www.clasificacionesdelciclismocolombiano.com/files/clasificacion-etapa-3b_0.pdf',
    ]);
    expect(stageFromLabel('CLASIFICACIÓN ETAPA 3A')).toBe('3A');
    expect(stageFromLabel('CLASIFICACION 1A ETAPA')).toBe(1);
    expect(() => pdfLinksFromRaceHtml(html, { code: 'otra-carrera' })).toThrow('correspondencia de jornadas');
  });

  it('selecciona las generales acumuladas y conserva la llegada frente a un DNF contradictorio', () => {
    const text = `CLASIFICACION ETAPA 3A\n04.SEPT.2026
CLASIFICACION ETAPA 3A
Fecha: 04/09/26
1 102 10093536272 RABELO,Euller ELITE BRA ANDBANK CYCLING TEAM 02:44:31
2 5 10115991974 CAMARGO,Yeferson SUB23 COL TEAM MEDELLIN EPM 02:45:10 39
Corredores clasificados: 2
DNS:
3 10083945396 GONZALEZ David COL MED
31 10119250568 BAEZA Cristobal CHI PPZ
DNF:
5 10115991974 CAMARGO Yeferson COL MED
154 10051156770 MONGES Jonathan PAR
CLASIFICACION SUB23 DE LA ETAPA
1 136 SILVA,Vin SUB23 SÃO JOSÉ CICLISMO 02:44:45
CLASIFICACION POR EQUIPOS DE LA ETAPA
1 ANDBANK CYCLING TEAM 08:13:33
CLASIFICACION POR PUNTOS DE LA ETAPA
1 102 RABELO,Euller ELITE ANDBANK CYCLING TEAM 10 Pts
CLASIFICACION GENERAL
1.-22 JAMAICA,Javier ELITE NU COLOMBIA 08:27:06
2.-5 CAMARGO,Yeferson SUB23 TEAM MEDELLIN EPM 08:38:07 a 11:01
CLASIFICACION GENERAL POR EQUIPOS
1.- NU COLOMBIA 25:22:38
2.- TEAM MEDELLIN EPM 25:23:39 a 1:01
CLASIFICACION GENERAL POR PUNTOS
1 34 KOTSAKIS,Francisco ELITE 23 Pts
2 22 JAMAICA,Javier ELITE 15 Pts
CLASIFICACION GENERAL DE MONTAÑA
1 23 GUTIERREZ,Carlos ELITE 15 Pts
2 103 FERREIRA,Alex ELITE 12 Pts
CLASIFICACION GENERAL DE SUB23
1.-64 FREITAS,Guilherme SUB23 AVAI 08:29:14
2.-136 SILVA,Vinicius SUB23 SÃO JOSÉ CICLISMO 08:29:56 a 42
`;
    const { stage, final } = parsePdfText('volta-santa-catarina-2026', 3, text, 6, 2026, '2026-09-04');
    const classes = Object.fromEntries(stage.classifications.map((item) => [item.classKind, item]));
    expect(Object.keys(classes)).toEqual(['stage', 'gc', 'points', 'kom', 'youth', 'teams']);
    expect(classes.stage.rows.map(({ bib, irm }) => [bib, irm])).toEqual([
      ['102', null], ['5', null], ['3', 'DNS'], ['31', 'DNS'], ['154', 'DNF'],
    ]);
    expect(classes.points.rows[0]).toMatchObject({ bib: '34', points: 23 });
    expect(classes.kom.rows[0]).toMatchObject({ bib: '23', points: 15 });
    expect(classes.youth.rows[0]).toMatchObject({ bib: '64', timeText: '8:29:14' });
    expect(classes.teams.rows[0]).toMatchObject({ teamName: 'Nu Colombia', timeText: '25:22:38' });
    expect(final).toBeNull();
    expect(() => parsePdfText('volta-santa-catarina-2026', 5, text, 6, 2026, '2026-09-05')).toThrow('no de 2026-09-05');
  });

  it('descubre solo PDFs de etapas y normaliza el slug', () => {
    const links = pdfLinksFromRaceHtml('<a href="/files/guia.pdf">Guía técnica</a><a href="/files/e1.pdf">CLASIFICACION PRIMERA ETAPA</a><a href="/files/e2.pdf">CLASIFICACION SEGUNDA ETAPA</a>');
    expect(links.map((link) => link.stageNumber)).toEqual([1, 2]);
    expect(pdfLinksFromRaceHtml('<a href="/files/chitre.pdf">CLASIFICACION GRAN PRIX CHITRE</a>', { oneDay: true })).toMatchObject([{ stageNumber: null }]);
    expect(stageFromLabel('CLASIFICACION SÉPTIMA ETAPA')).toBe(7);
    expect(parseCode('/vuelta-colombia-sistecredito-2026/')).toBe('vuelta-colombia-sistecredito-2026');
    expect(suggestCompetitionId('vuelta-colombia-sistecredito-2026')).toBe(-67446);   // ancla del ID guardado
  });

  it('conserva filas, dorsales, tiempos y generales desde pdftotext -layout', () => {
    const { stage, final } = parsePdfText('vuelta-colombia-sistecredito-2026', 1, layout, 1);
    const stageRows = stage.classifications.find((item) => item.classKind === 'stage').rows;
    expect(stage.dateKey).toBe('2026-07-20');
    expect(stageRows).toHaveLength(3);
    expect(stageRows[0]).toMatchObject({ rank: 1, bib: '6', timeText: '2:46:00', riderDisplay: 'VÉLEZ,Cristian Damian' });
    expect(stageRows[2].gapText).toBe('+8');
    expect(stage.classifications.find((item) => item.classKind === 'gc').rows[1].gapText).toBe('+7');
    expect(stage.classifications.find((item) => item.classKind === 'points').rows[0].points).toBe(18);
    expect(stage.classifications.find((item) => item.classKind === 'teams').isTeamEvent).toBe(true);
    expect(final.stageNumber).toBeNull();
    expect(final.classifications.some((item) => item.classKind === 'gc')).toBe(true);
  });

  it('rechaza una etapa parcial antes del upsert', () => {
    expect(() => parsePdfText('carrera-2026', 1, layout.replace('Corredores clasificados : 3', 'Corredores clasificados : 4'))).toThrow('filas extraídas');
  });

  it('lee una CRI sin categoría y toma T.Final, no el intermedio', () => {
    const cri = `CLASIFICACION TERCERA ETAPA C.R.I\nFecha : 22/07/26\nCls Dor Apellido,Nombre Publicidad T.Inter T.Final Diferencia\n1 5 PLAZAS,Robert Andres    TEAM SISTECREDITO           00:21:15:330    00:40:08-62\n2 3 ZAPATA,Mauricio         TEAM SISTECREDITO           00:21:30:430    00:40:19-98    11 seg.\nCorredores clasificados: 2`;
    expect(cronoIndividualRow('1    5 PLAZAS,Robert Andres    TEAM SISTECREDITO           00:21:15:330    00:40:08-62')).toMatchObject({ bib: '5', timeText: '0:40:08' });
    const rows = parsePdfText('carrera-2026', 3, cri).stage.classifications[0].rows;
    expect(rows[0]).toMatchObject({ bib: '5', timeText: '0:40:08', teamName: 'TEAM SISTECREDITO' });
    expect(rows[1].gapText).toBe('+11');
  });

  it('acepta las columnas UCI-ID, nacionalidad y mt. de la Vuelta a Colombia', () => {
    const uciLayout = `CLASIFICACION PRIMERA ETAPA NEIVA-PITALITO
Fecha : 08/08/26
Cls Dor UCI-ID Apellido,Nombre Categ Nac Equipo Tiempos Diferen.
 1 75 10009690987 PAREDES,Wilmar Andre ELITE COL TEAM MEDELLIN EPM 04:52:52
 2 172 10035339811 CASTILLO,Kevin David ELITE COL ORGULLO PAISA mt.
 3 25 10119469527 MONTEROS,Luis Javier ELITE ECU BEST PC ECUADOR mt.
 4 37 10015021240 MATUTE,Fredd ELITE HON 4WD RENTACAR FACATATIVA 05:08:31 15:39-06
 5 41 10012345678 GARCIA,Juan David ELITE COL TEAM FICTICIO mt.
 6 48 10012345679 PEREZ,Carlos Andres ELITE COL TEAM FICTICIO mt.
Corredores clasificados : 6`;
    const rows = parsePdfText('vuelta-colombia-sistecredito-2026', 1, uciLayout).stage.classifications[0].rows;
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ bib: '75', isoCode2: 'co', timeText: '4:52:52' });
    expect(rows[1]).toMatchObject({ bib: '172', resultValue: '+0', timeText: null, gapText: '+0' });
    expect(rows[2]).toMatchObject({ bib: '25', isoCode2: 'ec' });
    expect(rows[3]).toMatchObject({ bib: '37', resultValue: '+15:39', timeText: null, gapText: '+15:39' });
    expect(rows[4]).toMatchObject({ bib: '41', resultValue: '+15:39', timeText: null, gapText: '+15:39' });
    expect(rows[5]).toMatchObject({ bib: '48', resultValue: '+15:39', timeText: null, gapText: '+15:39' });
  });

  it('lee la lista de IRM con UCI ID, las generales en dos columnas y los equipos con puesto negativo de la Vuelta a Guatemala', () => {
    const text = `CLASIFICACION ETAPA 7 / STAGE 7 CLASSIFICATION
Fecha : 29/10/26
Cls Dor UCI-ID Apellido,Nombre Categ Nac Equipo Tiempos Diferen.
 1 16 10101230089 CHONAY,Ottoniel Will ELITE GUA HINO-ONE-LA RED-SUZUKI 03:51:53
 2 2 10101230090 CHAVES,Jhonatan Stev ELITE COL NU COLOMBIA 03:52:10 17
Corredores clasificados : 2

 66   10127256102   HUINAC      Henry Arnulfo     GUA   OTL 5:36:05
175   10104998743   ARREAGA     Rodrigo Rafael    GUA   DNF
                       CLASIFICACION GENERAL DE REGULARIDAD / OVERALL POINTS CLASSIFICATION
 1    2 CHAVES      Jhonatan Steven    88                    3 106 AZAÑON      Diego Neftaly      -4
 2 16 CHONAY        Ottoniel Willson   66
                         CLASIFICACION GENERAL DE MONTAÑA / OVERALL MOUNTAIN CLASSIFICATION
 1 71 UNGER        Logan              34                      3 71 UNGER       Logan              5
 2 32 TOC          Gerson Victorino   30
                          CLASIFICACION GENERAL POR EQUIPOS / OVERALL TEAM CLASSIFICATION
 -1 NU COLOMBIA                            89:00:54
 -2 HINO-ONE-LA RED-SUZUKI                 89:05:33 a   0:04:39
 -3 MASTER XELA                           102:10:33 a 13:09:39`;
    const classes = Object.fromEntries(parsePdfText('la-vuelta-guatemala-2026', 7, text).stage.classifications.map((item) => [item.classKind, item]));
    expect(classes.stage.rows.map(({ bib, irm }) => [bib, irm])).toEqual([['16', null], ['2', null], ['66', 'OTL'], ['175', 'DNF']]);
    expect(classes.points.rows.map(({ bib, points }) => [bib, points])).toEqual([['2', 88], ['16', 66], ['106', -4]]);
    expect(classes.kom).toBeUndefined();   // dorsal repetido: se omite solo esa general
    expect(classes.teams.rows.map(({ rank, gapText }) => [rank, gapText])).toEqual([[1, null], [2, '+4:39'], [3, '+13:09:39']]);
  });

  it('cierra la general ante una cabecera precedida de `|` en la Vuelta a Guatemala', () => {
    const text = `CLASIFICACION ETAPA 9 / STAGE 9 CLASSIFICATION
Fecha : 31/10/26
Cls Dor UCI-ID Apellido,Nombre Categ Nac Equipo Tiempos Diferen.
 1 41 10096093840 MUÑIZ,José Ramón ELITE MEX CANEL´S JAVA 02:56:48
 2 4 10114103811 RUBIO,Johan Steven SUB23 COL NU COLOMBIA 02:58:05 1:17
Corredores clasificados : 2
                               CLASIFICACION GENERAL / STAGE GENERAL CLASSIFICATION
   1.-    2 10035460352 CHAVES,Jhonatan Steven ELITE COL NU COLOMBIA 32:37:24
   2.-    4 10114103811 RUBIO,Johan Steven SUB23 COL NU COLOMBIA 32:51:20 a 13:56
                            |CLASIFICACION GENERAL SUB23 / STAGE GENERAL YOUTH CLASSIFICATION
   1.-    4 10114103811 RUBIO,Johan Steven SUB23 COL NU COLOMBIA 32:51:20`;
    const classes = Object.fromEntries(parsePdfText('la-vuelta-guatemala-2026', 9, text).stage.classifications.map((item) => [item.classKind, item]));
    expect(classes.gc.rows.map(({ bib }) => bib)).toEqual(['2', '4']);
    expect(classes.youth.rows.map(({ bib }) => bib)).toEqual(['4']);
  });

  it('procesa una carrera de un día y traslada OTL, DNF y DNS al final, en ese orden', () => {
    const { stage } = parseOneDayPdfText('gran-prix-chitre-2026', oneDayLayout, 'https://example.test/chitre.pdf');
    const classification = stage.classifications[0];
    expect(stage).toMatchObject({ stageNumber: null, isFinalClassification: true, dateKey: '2026-08-27', sourcePdfUrl: 'https://example.test/chitre.pdf' });
    expect(classification).toMatchObject({ classKind: 'gc', scope: 'stage', rowCount: 6, expectedRowCount: 6 });
    expect(classification.rows.slice(0, 3).map((row) => row.rank)).toEqual([1, 2, 3]);
    expect(classification.rows.slice(3).map((row) => [row.bib, row.irm])).toEqual([['64', 'OTL'], ['35', 'DNF'], ['111', 'DNS']]);
    expect(classification.rows[1]).toMatchObject({ resultValue: '+0', gapText: '+0' });
  });

  it('lee la sección CORREDORES RETIRADOS sin sufijo, con el IRM al final de cada fila', () => {
    const chiriqui = `
CLASIFICACION GRAND PRIX CHIRIQUI
Fecha                 : 16/10/26
Cls     Dor UCI-ID        Apellido,Nombre     Categ Nac Equipo                       Tiempos Diferen.
------------------------------------------------------------------------------------------------------
  1       61 10023556331 BERASATEGI, Xabier   ELITE ESP EUSKALTEL - EUSKADI          04:02:26
  2       62 10042287738 ISASA, Xabier        ELITE ESP EUSKALTEL - EUSKADI               mt.
  3 Fc     3 10015238882 STRAH, Alex          ELITE PAN SENAFRONT PANAMÁ             04:27:09    24:43
Corredores clasificados : 3

CORREDORES RETIRADOS
 --------------------------------------------------------------------------------
  --      25 10138667140 BARRIENTOS, Gabriel ELITE CRC MANZATÉ LA SELVA SCOTT                DNS
  --       1 10076057377 ARCHIBOLD, Franklin ELITE PAN SENAFRONT PANAMÁ                      DNF
  --      14 10131806311 BRICENO, Jaylen       SUB23 BIZ SELECCIÓN DE BELICE                 DNF

OTL
 --------------------------------------------------------------------------------
      3 STRAH, Alex

CLASIFICACION POR EQUIPOS / TEAM CLASSIFICATION
   1   EUSKALTEL - EUSKADI            12:07:18

COMUNICADO DEL JURADO DE COMISARIOS
57 JEFERSON RUIZ – UCI ID 10069640627 – SELECCIÓN COLOMBIA
`;
    const { stage } = parseOneDayPdfText('grand-prix-chiriqui', chiriqui, null, 2026);
    const { rows, rowCount, expectedRowCount } = stage.classifications[0];
    expect([rowCount, expectedRowCount]).toEqual([6, 6]);
    expect(rows.slice(2).map((row) => [row.bib, row.irm])).toEqual([['3', 'OTL'], ['1', 'DNF'], ['14', 'DNF'], ['25', 'DNS']]);
    expect(rows[5]).toMatchObject({ riderDisplay: 'BARRIENTOS, Gabriel', teamName: 'MANZATÉ LA SELVA SCOTT', isoCode2: 'cr' });
    expect(rows[4]).toMatchObject({ teamName: 'SELECCIÓN DE BELICE', isoCode2: null });
  });

  it('conserva IRM de una etapa y genera la clasificación final de Azuero en la etapa 2', () => {
    const azuero = `
CLASIFICACION SEGUNDA ETAPA
Fecha                 : 30/08/26
Cls     Dor UCI-ID        Apellido,Nombre     Categ Nac Equipo                       Tiempos Diferen.
------------------------------------------------------------------------------------------------------
  1       75 10009690987 PAREDES,Wilmar Andre ELITE COL TEAM MEDELLIN EPM            03:00:00
  2       54 10035361534 GOMEZ,Nicolas        ELITE COL GW ERCO SPORTFITNESS          03:00:05 5
  3       17 10009436262 RAJOVIC,Dusan        ELITE SRB SOLUTION TECH NIPPO RALI      03:00:10 10
Corredores clasificados : 3

CORREDORES RETIRADOS/DNF
--------------------------------------------------------------------------------
 --      42 10012345678 LOPEZ,Carlos         ELITE COL TEAM MEDELLIN EPM              NDF

CLASIFICACION GENERAL
  1.-75 10009690987 PAREDES,Wilmar Andre ELITE COL TEAM MEDELLIN EPM 05:00:00-000
  2.-54 10035361534 GOMEZ,Nicolas        ELITE COL GW ERCO SPORTFITNESS   05:00:05-000 a 5
  3.-17 10009436262 RAJOVIC,Dusan        ELITE SRB SOLUTION TECH NIPPO RALI 05:00:10-000 a 10
`;
    const { stage, final } = parsePdfText('clasica-azuero-2026', 2, azuero, 2, 2026);
    const stageClassification = stage.classifications.find((item) => item.classKind === 'stage');
    expect(stage.dateKey).toBe('2026-08-30');
    expect(stageClassification.rows.at(-1)).toMatchObject({ bib: '42', irm: 'DNF', rank: null });
    expect(final.classifications.find((item) => item.classKind === 'gc')).toMatchObject({ scope: 'stage', eventId: expect.any(Number) });
  });

  it('acepta la portada y el formato de filas de la Volta de Santa Catarina', () => {
    const santaCatarina = `
1RA ETAPA POMERODE – ASCURRA 117.2 KM
            02.SEPT.2026
\f
CLASIFICACIÓN 1 ETAPA / STAGE 1 CLASSIFICATION
Fecha                 : 01/09/26
Cls Dor UCI-ID Apellido,Nombre Categ Nac Equipo Tiempos Diferen.
  1 34 10117664519 KOTSAKIS,Francisco ELITE CHI PLUS PERFORMANCE-ZEO SPRT 02:32:51 -10
  2 Fc 95 10177461480 SPENGLER,Giovani ELITE BRA APROCICLI PMC CHAPECO 02:59:17 26:26
Corredores clasificados : 2
DNF: 185 – 10173418301 - BAU Orlando Isidoro BRA - SELEÇÃO GAUCHA
`;
    const { stage } = parsePdfText('volta-santa-catarina-2026', 1, santaCatarina, 6, 2026);
    const classification = stage.classifications.find((item) => item.classKind === 'stage');
    expect(stage.dateKey).toBe('2026-09-02');
    expect(classification.rows.map((row) => [row.bib, row.rank, row.irm])).toEqual([
      ['34', 1, null],
      ['95', null, 'OTL'],
      ['185', null, 'DNF'],
    ]);
    expect(classification.rows[0]).toMatchObject({ isoCode2: 'cl' });
    expect(classification.rows[1]).toMatchObject({ isoCode2: 'br' });
  });

  it('rechaza un PDF cuyo año no coincide con la carrera configurada', () => {
    expect(() => validateExpectedYear('Fecha : 30/08/25', 2026, 'Azuero')).toThrow('incompatible');
    expect(() => validateExpectedYear('Fecha : 30/08/26', 2026, 'Azuero')).not.toThrow();
    expect(() => validateExpectedYear('02.SEPT.2026\fFecha : 01/09/26', 2026, 'Santa Catarina')).not.toThrow();
    expect(() => validateExpectedYear('PORTADA\fFecha : 30/08/26', 2026, 'Azuero')).toThrow('no se pudo verificar');
    expect(() => validateExpectedYear('  \n\fFecha : 30/09/26', 2026, 'Costa Rica')).not.toThrow();
  });

  it('lee la fecha en letra de la portada de Word de Vuelta a Colombia', () => {
    const cover = '   07 DE JUNIO DE 2026                         Luisa Calderón\f Del 2 al 7 de Junio de 2026\nFecha : 07/06/26';
    expect(() => validateExpectedYear(cover, 2026, 'Vuelta a Colombia Femenina')).not.toThrow();
    expect(() => validateExpectedYear('  12 DE AGOSTO DE 2025\fFecha : 12/08/25', 2026, 'Vuelta a Colombia')).toThrow('incompatible');
  });

  it('toma la fecha de la primera página con texto, no la de la etapa siguiente', () => {
    const pdf = `
\f
                     CLASIFICACION ETAPA 1 / STAGE 1 CLASSIFICATION – CAÑAS 109 KM
Fecha                 : 30/09/26
Cls     Dor UCI-ID        Apellido,Nombre     Categ Nac Equipo                       Tiempos Diferen.
------------------------------------------------------------------------------------------------------
  1      73 10053554791 SOTO,Catalina         ELITE CHI CHILE                        02:55:51
  2      31 10088833287 SAFRONIUK,Natalia     SUB23 UKR PATOBIKE BMC                      mt.
Corredores clasificados : 2
\f
                                                 ETAPA 2
                                          1 DE OCTUBRE DE 2026
`;
    const { stage } = parsePdfText('vuelta-femenina-costa-rica-2026', 1, pdf, 5, 2026, '2026-09-30');
    expect(stage.dateKey).toBe('2026-09-30');
    expect(stage.classifications.find((item) => item.classKind === 'stage').rows.map((row) => row.isoCode2)).toEqual(['cl', 'ua']);
  });

  it('marca la CRI y deriva la diferencia del tiempo final', () => {
    const crono = `
       07 DE JUNIO DE 2026
\f
                            CLASIFICACION SEXTA ETAPA C.R.I INGENIO RISARALDA-APIA
Fecha                : 07/06/26
Cls     Dor UCI-ID       Apellido,Nombre      Categ Nac Equipo            T.Inter      T.final        Diferen.
---------------------------------------------------------------------------------------------------------------
 1    3 ROJAS,Laura Daniela     ELITE COL TEAM SISTECREDITO               00:21:39:080 01:00:03-060
 2   11 CHACON,Lilibeth         ELITE VEN ENEICAT-BECALL                  00:22:10:810 01:00:39-000      36
 3   84 ALZATE,Andrea           ELITE COL ORGULLO PAISA-M.ANTIOQUIA       00:27:13:300 01:24:45-310     42:00
Corredores clasificados : 3
`;
    const { stage } = parsePdfText('vuelta-colombia-femenina-2026', 6, crono, 6, 2026, '2026-06-07');
    expect(stage).toMatchObject({ raceType: 'ITT', dateKey: '2026-06-07' });
    const rows = stage.classifications.find((item) => item.classKind === 'stage').rows;
    expect(rows.map((row) => [row.bib, row.rank, row.timeText, row.gapText])).toEqual([
      ['3', 1, '1:00:03', null],
      ['11', 2, null, '+36'],
      ['84', 3, null, '+24:42'],
    ]);
  });

  it('lee la portada con día de la semana y los IRM del boletín de comisarios de la Vuelta a Venezuela', () => {
    const venezuela = (cover) => `Del 4 al 11 de Octubre -2026
                               RESULTADOS SEGUNDA ETAPA
                               ${cover}
\f
                                        CLASIFICACION SEGUNDA ETAPA
Fecha                 : 05/10/2026
Cls     Dor UCI-ID        Apellido,Nombre     Categ Nac Equipo                       Tiempos Diferen. Bonif
  1       44 10035246548 HOYOS,Juan Diego     ELITE COL TEAM SISTECREDITO            03:52:35          -10
  2        3 10111097518 RIVAS,Angel          ELITE VEN ALC VALERA CONF GUACAMAYA         mt.          -06
Corredores clasificados : 2
\f
                                                BOLETIN JURADO DE COMISARIOS
SANCION         2.12.007 # 4.7 ABRIGO TRAS UN VEHICULO
                CORRDORES 76 ENRIQUEZ DIAZ UCIID 10124212625 Y 104 JAIKER MORILLO UCIID 10095805769
CORREDORES FUERA DEL LIMITE EN PUNTO INTERMEDIO_: 65 – 84 - 113
RETIROS:        CORREDORES 83 – 165 - 3
FDO
                                           SEGUNDA ETAPA LUNES 5 DE OCTUBRE – 2026
`;
    const contradictory = parsePdfText('vuelta-ciclistica-venezuela-2026', 2, venezuela('LUNES 4 DE OCTUBRE DE 2026'), 8, 2026, '2026-10-05');
    expect(contradictory.stage.dateKey).toBe('2026-10-05');
    expect(parsePdfText('vuelta-ciclistica-venezuela-2026', 2, venezuela('LUNES 5 DE OCTUBRE DE 2026'), 8, 2026, '2026-10-05').stage.dateKey).toBe('2026-10-05');
    expect(() => parsePdfText('vuelta-ciclistica-venezuela-2026', 2, venezuela('DOMINGO 4 DE OCTUBRE DE 2026'), 8, 2026, '2026-10-05')).toThrow('no de 2026-10-05');
    const rows = contradictory.stage.classifications.find((item) => item.classKind === 'stage').rows;
    expect(rows.map(({ bib, rank, irm }) => [bib, rank, irm])).toEqual([
      ['44', 1, null], ['3', 2, null], ['65', null, 'OTL'], ['84', null, 'OTL'], ['113', null, 'OTL'], ['83', null, 'DNF'], ['165', null, 'DNF'],
    ]);
  });

  it('lee la lista `DNF: 1-5-6` del boletín de comisarios de la Clásica Provincia de Chiriquí', () => {
    const chiriqui = `CLASIFICACION SEGUNDA ETAPA / STAGE CLASSIFICATION
                                               CIRCUITO DAVID 149 KM
Fecha                 : 18/10/26
Cls     Dor UCI-ID        Apellido,Nombre     Categ Nac Equipo                       Tiempos Diferen. Bonif
  1       71 10009724939 GONZALEZ, Roberto    ELITE PAN SOLUTION TECH NIPPO RALI     03:26:48          -16
  2       63 10009110607 MARTIN, Gotzon       ELITE ESP EUSKALTEL - EUSKADI               mt.          -12
Corredores clasificados : 2
\f
                                           BOLETIN JURADO DE COMISARIOS
                                          ETAPA 2 – CIRCUITO DAVID 149 KM

DNF: 1-5-6-12-97

1. 2.12.007 / 4.11
Corredores:
No 35 – Cristopher Vargas – AERONAVAL – POLICIA NACIONAL – UCI ID 10082273057
`;
    const rows = parsePdfText('clasica-provincia-de-chiriqui', 2, chiriqui, null, 2026, '2026-10-18')
      .stage.classifications.find((item) => item.classKind === 'stage').rows;
    expect(rows.map(({ bib, rank, irm }) => [bib, rank, irm])).toEqual([
      ['71', 1, null], ['63', 2, null], ['1', null, 'DNF'], ['5', null, 'DNF'], ['6', null, 'DNF'], ['12', null, 'DNF'], ['97', null, 'DNF'],
    ]);
  });

  it('lee los fuera de control y los retirados de la Vuelta a Costa Rica sin tomarlos por puestos', () => {
    // Etapa 2 (12-12-2026): tras la tabla, OTL con dorsal, UCI-ID, tiempo y diferencia, y DNF sin categoría.
    const costaRica = `CLASIFICACION SEGUNDA ETAPA MUNICIPALIDAD DE CAÑAS-SANTA TERESA
Fecha                : 12/12/26
Cls     Dor UCI-ID       Apellido,Nombre      Categ Nac Equipo                       Tiempos Diferen Bonif
-----------------------------------------------------------------------------------------------------------
  1      41 10050204655 AGUIRRE,Tomas         ELITE MEX TRANSPORTES LAIN             04:32:47          -10
  2      84 10125729259 PANJOJ,Nelson Adonia ELITE GUA ECA ELECTRICIDAD-SEG BANT 04:32:59           12-06

Corredores clasificados : 2

                               CORREDORES FUERA DEL LIMITE DE CLASIFICACION/OTL
   --------------------------------------------------------------------------------------------------------

 144 10154286362   CHAVES,Jose Mario   SUB23   CRC   SELECCIÓN NACIONAL COSTA    05:42:15   1:09:28
  57 10175687289   WILLIAM,Andrew      SUB23   USA   MOMENTUM RACING             05:55:42   1:22:55

                                  CORREDORES FUERA RETIRADOS EN LA ETAPA/DNF
   --------------------------------------------------------------------------------------------------------
  82 10009037855 TOC XON                 Gerson               GUA
 156 10076881574 JAEN                    Victor               PAN

                                        CLASIFICACION DE LA ETAPA SUB23
`;
    const rows = parsePdfText('60-vuelta-costa-rica-telecable-2026', 2, costaRica, null, 2026, '2026-12-12')
      .stage.classifications.find((item) => item.classKind === 'stage').rows;
    expect(rows.map(({ bib, rank, irm, teamName }) => [bib, rank, irm, teamName])).toEqual([
      ['41', 1, null, 'TRANSPORTES LAIN'], ['84', 2, null, 'ECA ELECTRICIDAD-SEG BANT'],
      ['144', null, 'OTL', 'SELECCIÓN NACIONAL COSTA'], ['57', null, 'OTL', 'MOMENTUM RACING'],
      ['82', null, 'DNF', null], ['156', null, 'DNF', null],
    ]);
  });

  it('lee los que no tomaron la partida sin el sufijo /DNS de la Vuelta a Costa Rica', () => {
    // Etapa 3 (13-12-2026): la cabecera DNS va sin `/DNS` y las filas, sin categoría.
    const costaRicaDns = `CLASIFICACION TERCERA ETAPA JICARAL-PALMARES
Fecha                : 13/12/26
Cls     Dor UCI-ID       Apellido,Nombre      Categ Nac Equipo                       Tiempos Diferen Bonif
-----------------------------------------------------------------------------------------------------------
  1       1 10114494639 OSES,Luis Daniel      ELITE CRC COLONO BIKE STATION KOLBI  04:46:42
  2       3 10082036419 GRANADOS,Alejandro    SUB23 CRC COLONO BIKE STATION KOLBI  mt.

Corredores clasificados : 2

                                     CORREDORES QUE NO TOMARON LA PARTIDA
--------------------------------------------------------------------------------------------------------

 34 10022709704 WILLEMSEN              Mees                    NED
142 10116527902 MENESES ALVARADO       Sebastian De Jesus      CRC

                                         CLASIFICACION DE LA ETAPA SUB23
`;
    const rows = parsePdfText('60-vuelta-costa-rica-telecable-2026', 3, costaRicaDns, null, 2026, '2026-12-13')
      .stage.classifications.find((item) => item.classKind === 'stage').rows;
    expect(rows.map(({ bib, rank, irm, teamName }) => [bib, rank, irm, teamName])).toEqual([
      ['1', 1, null, 'COLONO BIKE STATION KOLBI'], ['3', 2, null, 'COLONO BIKE STATION KOLBI'],
      ['34', null, 'DNS', null], ['142', null, 'DNS', null],
    ]);
  });

  it('propaga como error un PDF descubierto que no produce ninguna etapa', () => {
    expect(() => assertSelectedPdfsParsed(1, 0, 1)).toThrow('No se pudo interpretar ninguno');
    expect(() => assertSelectedPdfsParsed(0, 0, 0)).not.toThrow();
    expect(() => assertSelectedPdfsParsed(2, 1, 1)).not.toThrow();
  });

  it('sigue el orden impreso de la montaña cuando una sanción deja los puestos sin renumerar (Costa Rica, E6)', () => {
    const text = `
                             CLASIFICACION SEXTA ETAPA VELODROMO NACIONAL-PACAYAS
Fecha                : 16/12/26
Cls     Dor UCI-ID       Apellido,Nombre      Categ Nac Equipo                       Tiempos Diferen Bonif
  1     132 10077651716 AGUILAR,Luis Carlos ELITE CRC DISTRI CRUZ-TECNOFOREST        03:39:36          -10

Corredores clasificados : 1

                                      CLASIFICACION GENERAL DE LA MONTAÑA
  1   132 AGUILAR,Luis Carlos           ELITE 40 Pts
 2   147 FERNANDEZ,Kendal              SUB23   35 Pts
 4    13 MONTENEGRO,Jymmi Efrai        ELITE   6 Pts
 3    12 ROSERO,Nixon Efrain           ELITE   4 Pts
 5    61 CALDERON,Sebastian            ELITE   0 Pts
`;
    const kom = parsePdfText('60-vuelta-costa-rica-telecable-2026', 6, text, null, 2026, '2026-12-16')
      .stage.classifications.find((item) => item.classKind === 'kom');
    expect(kom.rows.map(({ bib, rank }) => [bib, rank])).toEqual([['132', 1], ['147', 2], ['13', 3], ['12', 4], ['61', 5]]);
  });

  it('sigue el orden impreso de la montaña con puestos repetidos tras reordenar un empate (Costa Rica, E7)', () => {
    const text = `
                             CLASIFICACION SEPTIMA ETAPA TELECABLE LA SABANA-PEREZ ZELEDON
Fecha                : 17/12/26
Cls     Dor UCI-ID       Apellido,Nombre      Categ Nac Equipo                       Tiempos Diferen Bonif
  1      11 10064801943 GUAVITA,Cesar David ELITE COL BEST PC ECUADOR                03:22:17          -11

Corredores clasificados : 1

                                        CLASIFICACION GENERAL DE LA MONTAÑA
--------------------------------------------------------------------------------------------
   1 121 ROJAS,Juan Carlos        ELITE     46 Pts
   2 132 AGUILAR,Luis Carlos      ELITE     40 Pts
   3  84 PANJOJ,Nelson Adonias ELITE        2 Pts
   5 123 GOMEZ,Daniel             SUB23      2 Pts
   6   6 RAMIREZ,Joseph          ELITE      2 Pts
   4  52 SHURMAN,James           ELITE      2 Pts
   5 122 FERNANDEZ,Vladimir       ELITE      2 Pts
   6  35 WILLEMSEN,Steven        ELITE      2 Pts
   7  75 RINCON,Jorge            SUB23      2 Pts
   8   2 BONILLA,Daniel          ELITE      1 Pts
`;
    const kom = parsePdfText('60-vuelta-costa-rica-telecable-2026', 7, text, null, 2026, '2026-12-17')
      .stage.classifications.find((item) => item.classKind === 'kom');
    expect(kom.rows.map(({ bib, rank }) => [bib, rank])).toEqual([
      ['121', 1], ['132', 2], ['84', 3], ['123', 4], ['6', 5], ['52', 6], ['122', 7], ['35', 8], ['75', 9], ['2', 10],
    ]);
  });

  it('lee los retirados de Costa Rica cuando la cabecera llega sin el sufijo /DNF (E6)', () => {
    const text = `
                             CLASIFICACION SEXTA ETAPA VELODROMO NACIONAL-PACAYAS
Fecha                : 16/12/26
Cls     Dor UCI-ID       Apellido,Nombre      Categ Nac Equipo                       Tiempos Diferen Bonif
  1     132 10077651716 AGUILAR,Luis Carlos ELITE CRC DISTRI CRUZ-TECNOFOREST        03:39:36          -10

Corredores clasificados : 1

                                      CORREDORES QUE NO TOMARON LA PARTIDA
--------------------------------------------------------------------------------------------------------
 93 10100618686 ZHENG ARRIETA Yong        CRC

                                        CORREDORES RETIRADOS EN LA ETAPA
--------------------------------------------------------------------------------------------------------
 65 10120819645 HERNANDEZ VILLEGAS Rodrigo       CRC
 73 10079876248 BOLIVAR GUEVARA       Jose       COL

                                        CLASIFICACION DE LA ETAPA SUB23
`;
    const rows = parsePdfText('60-vuelta-costa-rica-telecable-2026', 6, text, null, 2026, '2026-12-16')
      .stage.classifications.find((item) => item.classKind === 'stage').rows;
    expect(rows.map(({ bib, irm }) => [bib, irm])).toEqual([['132', null], ['93', 'DNS'], ['65', 'DNF'], ['73', 'DNF']]);
  });
});

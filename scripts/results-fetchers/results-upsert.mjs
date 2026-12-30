#!/usr/bin/env node
/**
 * results-upsert.mjs — Carga el contrato JSON común de los fetchers de resultados
 * en las tablas heredadas race_uci_* (migración 081).
 *
 * Fase 2 del plan (PLAN-resultados-web.md §1–2). Dos modos de salida desde el MISMO plan:
 *   · --emit-sql  (default) → escribe SQL idempotente revisable (aplicable vía MCP/psql).
 *   · --apply               → escribe directo a Postgres vía `pg` con DATABASE_URL (.env),
 *                             statements PARAMETRIZADOS dentro de una transacción. Es la vía
 *                             del cron (fase 6) y la que usamos para el upsert real.
 *
 * QUÉ HACE
 *   Dado el JSON de una competición (salida del fetcher) + el raceId NUESTRO de esa carrera:
 *     1. UPSERT race_uci_links   — el puente carrera↔competición (1 fila). Un placeholder
 *        manual sin fuente declarada no lo crea ni lo modifica.
 *     2. UPSERT race_uci_stages  — 1 fila por (etapa × clasificación). Mapea cada etapa fuente a
 *        NUESTRA race_days por (raceId, stageNumber, sectorIndex) [resuelto en SQL,
 *        sin hardcodear ids].
 *     3. REEMPLAZA race_uci_results de cada clasificación (DELETE por stageRef + INSERT) →
 *        re-sync idempotente: re-correr deja la clasificación tal como la publica la fuente.
 *        Las filas con dorsal guardan SOLO dorsal + dato (rank/time/gap/points/irm),
 *        salvo DataRide: la fuente UCI conserva también riderDisplay como fallback
 *        oficial y su payload completo permite sembrar la startlist si no existe.
 *     4. ENLAZA globalRiderId por DORSAL contra la startlist curada (RPC resolve_uci_results,
 *        migración 082), en la misma transacción. bib→startlist_riders.dorsal→globalRiderId.
 *        Una fila con dorsal que no case queda sin identidad, salvo DataRide: conserva el
 *        nombre oficial y, con --seed-startlist, puede completar la startlist desde el payload.
 *        Los códigos UCI de licencia que pueda traer el payload externo no se almacenan en
 *        las fichas ni se propagan a la base de datos.
 *     5. [Fase 6, solo con --gender] Las excepciones sin dorsal se enlazan por NOMBRE desde
 *        el resultado y pueden crear la ficha que falte. DataRide amplía esta fase a las
 *        filas con dorsal cuando se solicita --seed-startlist o --resolve-bibs-by-name.
 *        La segunda opción solo enlaza resultados y nunca crea startlists.
 *
 * MAPEO etapa UCI → NUESTRA race_days
 *   Por stageNumber y sectorIndex (0=A, 1=B…) para distinguir dobles sectores. La
 *   pseudo-etapa "Final Classification" (stageNumber NULL) NO tiene jornada propia
 *   nuestra → raceDayId NULL (sus generales son las "finales"; se identifican por
 *   isFinalClassification).
 *
 * IDEMPOTENCIA
 *   - links:   ON CONFLICT (raceId) DO UPDATE (refresca competitionId/seasonId/lastSyncedAt).
 *   - stages:  ON CONFLICT (eventId) DO UPDATE (eventId es estable y UNIQUE).
 *   - results: se borran por stageRef y se reinsertan (no hay clave natural por fila fiable).
 *
 * BLOQUEO MANUAL (migración 087): una clasificación con race_uci_stages."lockedAt"
 *   NOT NULL fue corregida a mano desde el panel (editor de jornada → pestaña
 *   Resultados) → NO se toca: ni el UPDATE de su cabecera ni el DELETE+INSERT de
 *   sus filas (las guardas van EN EL SQL, así protegen igual en --apply y en el
 *   SQL emitido). resolve_uci_results sí sigue corriendo sobre ellas: solo
 *   re-resuelve globalRiderId por dorsal (la startlist es la verdad del corredor),
 *   nunca los datos de clasificación.
 *
 * Uso (desde la raíz del repo; fetch nativo; `pg` instalado con `npm i --no-save pg`):
 *   # 1) fetch de la etapa (o la competición entera) → JSON
 *   node scripts/results-fetchers/dataride-results-fetch.mjs --competition 76394 --stage 2
 *   # 2a) JSON → SQL revisable
 *   node scripts/results-fetchers/results-upsert.mjs --in <json> --race-id <id> --emit-sql out.sql
 *   # 2b) JSON → escribir directo a Postgres
 *   node scripts/results-fetchers/results-upsert.mjs --in <json> --race-id <id> --apply
 *
 * Args:
 *   --in        Ruta del JSON del fetcher (obligatorio).
 *   --race-id   raceId NUESTRO (de la tabla races) al que pertenece esta competición (obligatorio).
 *   --uci-race-id  race.Id de DataRide de la PRUEBA concreta dentro de la competición (CN:
 *               una prueba del país por ficha). Se guarda en race_uci_links.uciRaceId (110).
 *               Default 0 = competición entera (todo lo no-CN).
 *   --season    seasonId UCI (default 464 = 2026). Solo metadato del link.
 *   --source    fuente del fetcher (uci, tissot, colombia, etc.): fija race_uci_links.source
 *               (090). Sin el flag usa la fuente declarada en el JSON. Un contrato manual
 *               o sintético sin fuente es un placeholder: no crea ni modifica el enlace.
 *               'pdf' (carga definitiva) → el cron salta la carrera (su competitionId es
 *               sintético negativo, sin fetcher).
 *   --gender    'male'|'female' (de races.gender). Habilita el enlace por NOMBRE + creación de
 *               fichas (Fase 6) para las filas que el dorsal no resolvió. Sin esto, solo dorsal.
 *   --seed-startlist  (Fase 6) Siembra startlist_teams/riders desde el volcado UCI (nombre bonito +
 *               bandera + equipo en la web). Activar SOLO en carreras sin startlist curada
 *               (la RPC BORRA y resiembra la startlist de la carrera → pisaría una del panel).
 *   --resolve-bibs-by-name  (Fase 6) Incluye también filas DataRide con dorsal en la resolución
 *               nominal, sin sembrar startlists. Reservado para carreras results-only.
 *   --input-contract manual|fetcher  Normaliza y valida antes de construir SQL.
 *               Por defecto manual con --source pdf; los fetchers automáticos
 *               mantienen sus gates actuales si no se especifica el contrato.
 *   --startlist ruta.json  Contrasta dorsales en el preflight integrado.
 *   --preflight-report ruta.json  Informe compacto; no requiere archivo normalizado intermedio.
 *   --empty-means-ditto / --allow-nonmonotonic-gaps / --allow-bibless / --allow-pointless /
 *               --allow-gapless-teams / --allow-winner-without-time: excepciones verificadas en fuente.
 *   --apply     Aplica a Postgres (DATABASE_URL del .env). Sin esto → modo SQL.
 *   --emit-sql  Ruta de salida del SQL (default <in dir>/upsert.sql). '-' = stdout. (Modo SQL.)
 *   --clear-last-synced  Deja race_uci_stages."lastSyncedAt" = NULL en las cabeceras volcadas
 *               (cargas manuales cc-resultados-pdf; evita un turno SQL adicional).
 *   --no-delete (solo modo SQL) Variante para el conector MCP, que retiene toda consulta
 *               con borrado: sin BEGIN/COMMIT ni DELETE. Reutiliza la gemela sintética
 *               no bloqueada en vez de purgarla, actualiza las filas guardadas por dorsal
 *               (o puesto, sin dorsal) e inserta las ausentes. Aborta, sin aplicar nada,
 *               si la carga exigiría borrar (dos gemelas, gemela bloqueada o filas
 *               guardadas que el contrato no trae).
 *   --status    syncStatus a fijar en el link (default 'ok').
 *   --skip-existing  (solo --apply) NO re-vuelca las clasificaciones ya presentes
 *               (mismo eventId, rowCount>0): se omiten ENTERAS del plan. La UCI publica
 *               resultados completos y definitivos → re-volcarlos cada 30 min re-procesa
 *               toda la carrera en balde; las correcciones se hacen a mano (panel). Las
 *               NUEVAS (etapa del día, o secundarias publicadas después) sí entran.
 *   --chronohr-code Código YYYYMMDD_slug de CH:RO:NO. Requerido con --source chronohr
 *               si el JSON no contiene chronoHrCode.
 *   --skip-existing-after-min N  (con --skip-existing) solo omite las volcadas hace
 *               más de N min (reloj = race_uci_links.lastSyncedAt). Para Tissot, que
 *               llega parcial y se corrige en la 1ª hora tras meta → re-vuelca lo
 *               reciente, omite lo asentado. Sin este flag, omite cualquier existente.
 *   --only-stage N  Procesa SOLO la etapa cuyo stageNumber == N (prólogo = 0). El resto
 *               de etapas del JSON se descartan del plan (ni purga, ni cabecera, ni filas).
 *               Lo usa el volcado manual "Volcar esta etapa" del panel: el fetcher siempre
 *               trae la carrera entera, pero solo queremos re-escribir la etapa elegida
 *               (no las 15 anteriores del Tour). La pseudo-etapa "Final Classification"
 *               (stageNumber null) NO entra con este filtro.
 *   --only-sector-index I  Restringe además --only-stage al sector I (0=A, 1=B…).
 *               Lo usa el watcher automático para que dos jornadas con el mismo
 *               stageNumber no se vuelquen juntas. Requiere --only-stage.
 *   --include-final  Con --only-stage N, incluye también la pseudo-etapa final. Uso
 *               interno del cron automático cuando N es la última etapa; no se pasa
 *               desde el volcado manual de una jornada.
 */
'use strict';

import { resultObservation, isProgressiveResultSource, MANUAL_RESULT_SOURCES, UCI_DIRECTORY_PROVIDER } from './result-publication.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

import { prepareResultsImport } from '../data-preflight/results-preflight.mjs';
import { databaseUrl, PG_CONNECTION_LIMITS, postgresSsl } from '../db/env.mjs';

const args = process.argv.slice(2);
const getArg = (n, d = null) => { const i = args.indexOf(`--${n}`); return i !== -1 ? args[i + 1] : d; };
const hasFlag = (n) => args.includes(`--${n}`);

const IN = getArg('in');
const RACE_ID = getArg('race-id');
const CLEAR_LAST_SYNCED = hasFlag('clear-last-synced');
// --uci-race-id: race.Id de DataRide de la PRUEBA concreta dentro de la competición, para
// los Campeonatos Nacionales (cada prueba del país es una ficha y enlaza a su race.Id, no a
// la competición entera). Se persiste en race_uci_links.uciRaceId (migración 110). Default 0
// = competición ENTERA (todo lo no-CN: vueltas, clásicas…), la semántica de siempre.
const UCI_RACE_ID = parseInt(getArg('uci-race-id') || '0', 10);
const SEASON = parseInt(getArg('season') || '464', 10);
const STATUS = getArg('status') || 'ok';
// 'uci'|'tissot'|'pdf'|'matsport'|'sportstiming'|'manual_timing'|'raceresult'|'sts'|
// 'domtel'|'livetiming'|'classificacoes'|'infocity'|'burgos'|'timing.ee'|'istanbul': fija
// race_uci_links.source en el upsert del link. Sin el flag se consulta data.source;
// un documento manual/sintético sin fuente es un placeholder y no toca el enlace.
// 'pdf' = carga manual definitiva desde PDF (skill cc-resultados-pdf) → el cron
// salta la carrera. 'sportstiming' = volcado
// local. 'manual_timing' = JSON live automático. 'raceresult' = API JSON pública de my.raceresult.com
// (raceresult-results-fetch.mjs), AUTOMÁTICA en el cron (migración 108). 'sts' = .clax
// XML público de stsport.fr/Wiclax (sts-results-fetch.mjs), AUTOMÁTICA (migración 109).
const SOURCE = getArg('source');
// Fuentes cuyo enlace exige un código propio en race_uci_links: el flag manda y,
// sin él, se toma la columna homónima del JSON del fetcher. `label` conserva el
// nombre de fuente del mensaje de error cuando difiere de `source`.
const LINK_CODE_SOURCES = [
  { source: 'classificacoes', column: 'classificacoesCode', flag: 'classificacoes-code' },
  { source: 'infocity', column: 'infocityCode', flag: 'infocity-code' },
  { source: 'sportsoft', column: 'sportsoftCode', flag: 'sportsoft-code' },
  { source: 'eqtiming', column: 'eqtimingCode', flag: 'eqtiming-code' },
  { source: 'ASO', column: 'asoUrl', flag: 'aso-url' },
  { source: 'colombia', column: 'colombiaCode', flag: 'colombia-code' },
  { source: 'timing.ee', column: 'timingCode', flag: 'timing-code' },
  { source: 'evodata', column: 'evodataCode', flag: 'evodata-code' },
  { source: 'chronohr', column: 'chronoHrCode', flag: 'chronohr-code' },
  { source: 'tissot', column: 'tissotCode', flag: 'tissot-code' },
  { source: 'matsport', column: 'matsportCode', flag: 'matsport-code', label: 'matsort' },
  { source: 'domtel', column: 'domtelCode', flag: 'domtel-code' },
  { source: 'livetiming', column: 'livetimingCode', flag: 'livetiming-code' },
].map((entry) => ({ ...entry, flagValue: getArg(entry.flag) }));
if (SOURCE && !['uci', 'tissot', 'pdf', 'matsport', 'sportstiming', 'manual_timing', 'raceresult', 'sts', 'domtel', 'livetiming', 'classificacoes', 'infocity', 'sportsoft', 'eqtiming', 'ASO', 'colombia', 'burgos', 'chronorace', 'timing.ee', 'belgiancycling', 'evodata', 'chronohr', 'istanbul', 'southbohemia', 'atresults', 'mikatiming', 'ficr', 'lapclip', 'kyushu', 'acn', 'mediapista', 'auscycling', 'cronochip'].includes(SOURCE)) {
  log(`FATAL: --source debe ser uci|tissot|pdf|matsport|sportstiming|manual_timing|raceresult|sts|domtel|livetiming|classificacoes|infocity|sportsoft|eqtiming|ASO|colombia|burgos|chronorace|timing.ee|belgiancycling|evodata|chronohr|istanbul|southbohemia|atresults|mikatiming|ficr|lapclip|kyushu|acn|mediapista|auscycling|cronochip (recibido "${SOURCE}")`); process.exit(1);
}
const GENDER = getArg('gender'); // 'male'|'female': habilita el enlace por NOMBRE (Fase 6) para carreras sin startlist
if (GENDER != null && !['male', 'female'].includes(GENDER)) {
  log(`FATAL: --gender debe ser male|female; en carreras mixtas se omite (recibido "${GENDER}")`); process.exit(1);
}
const SEED_STARTLIST = hasFlag('seed-startlist'); // Fase 6: sembrar startlist_teams/riders desde el volcado UCI (solo carreras sin startlist curada)
const RESOLVE_BIBS_BY_NAME = hasFlag('resolve-bibs-by-name'); // Fase 6: results-only, enlazar dorsales por nombre sin crear startlist
// --fill-dnf-from-startlist: para cada clasificación de ETAPA volcada, marca como
// DNF (por diferencia) los dorsales de la startlist curada que NO aparezcan en la
// orden de llegada. OPT-IN, pensado para fuentes que NO publican los abandonos
// (manual_timing: ArriviHLData solo trae los clasificados). NO usar con fuentes cuyo
// feed sí trae los IRM (UCI/Tissot) ni en carreras sin startlist curada (no habría
// con qué comparar). Solo toca la clasificación de etapa (classKind='stage'); no
// inventa abandonos en generales/secundarias. Verificado en E3 Giro Next Gen: la
// diferencia startlist−clasificados dio exactamente los 12 Ritirati del pie oficial.
const FILL_DNF = hasFlag('fill-dnf-from-startlist');
// --irm-override DORSAL:CODIGO (repetible): fuerza el IRM de un dorsal en la
// clasificación de ETAPA. Pensado para corregir un abandono derivado por
// --fill-dnf-from-startlist cuyo motivo real no es DNF genérico (p. ej. un
// NO SALIDA → DNS, o fuera de control → OTL). SOBREVIVE al re-volcado porque se
// pasa en cada invocación del bucle (como --remap-bib/--inject de sportstiming).
// Se aplica DESPUÉS de derivar los DNF, así que pisa el DNF genérico de ese dorsal.
const IRM_OVERRIDES = new Map(args.reduce((acc, a, i) => {
  if (a === '--irm-override' && args[i + 1]) {
    const [bib, code] = args[i + 1].split(':');
    if (bib && code) acc.push([String(bib).trim(), String(code).trim().toUpperCase()]);
  }
  return acc;
}, []));
const APPLY = hasFlag('apply');
const NO_DELETE = hasFlag('no-delete');
// ── No re-volcar clasificaciones ya presentes (optimización del cron del día) ──
// Una clasificación de la UCI ya volcada (mismo eventId, rowCount>0) es completa y
// definitiva: re-volcarla cada 30 min re-procesa toda la historia de la carrera sin
// aportar nada (las sanciones/descalificaciones se corrigen a mano desde el panel).
// Con --skip-existing esas clasificaciones se OMITEN por completo del plan (ni purga
// sintética, ni UPSERT de cabecera, ni DELETE+INSERT de filas) → en la etapa 15 las
// 14 anteriores cuestan 1 SELECT en vez de re-volcarse. Las clasificaciones NUEVAS
// (etapa del día, o secundarias que la UCI publica después bajo otro eventId) sí
// entran. Tissot llega parcial y se corrige en la 1ª hora tras meta → para esa fuente
// el cron pasa --skip-existing-after-min 60: una clasificación se omite solo si ya
// lleva >N min volcada (lastSyncedAt de su cabecera). Solo aplica en modo --apply
// (el modo SQL emite el plan completo, revisable). El volcado manual --race-id NO
// pasa estos flags → siempre re-vuelca todo (para forzar correcciones).
const SKIP_EXISTING = hasFlag('skip-existing');
const SKIP_EXISTING_AFTER_MIN = (() => {
  const v = getArg('skip-existing-after-min');
  return v == null ? null : parseInt(v, 10);
})();
// --only-stage N: restringe el plan a la etapa stageNumber==N (ver doc arriba). null =
// sin restricción (comportamiento normal: todas las etapas del JSON). El volcado manual
// por etapa del panel lo pasa para que re-escribir la etapa 16 no re-vuelque la 1-15.
const ONLY_STAGE = (() => {
  const v = getArg('only-stage');
  return v == null ? null : parseInt(v, 10);
})();
// --only-sector-index I: aislamiento de dobles sectores. El timer identifica la
// jornada exacta en race_days y pasa su posición dentro del stageNumber (0=A,
// 1=B…). Una etapa sin sector se normaliza a 0, por lo que el mismo filtro sirve
// para jornadas ordinarias sin cambiar su comportamiento.
const ONLY_SECTOR_INDEX = (() => {
  const v = getArg('only-sector-index');
  return v == null ? null : parseInt(v, 10);
})();
// --include-final: junto a --only-stage N conserva también la pseudo-etapa
// Final Classification (stageNumber null). Lo usa exclusivamente el cron automático
// cuando N es la última etapa: permite publicar la etapa y la general final en el mismo
// volcado sin re-procesar las etapas anteriores. El volcado manual "esta etapa" no lo
// pasa, por lo que mantiene su aislamiento estricto.
const INCLUDE_FINAL = hasFlag('include-final');
const log = (...a) => process.stderr.write(a.join(' ') + '\n');

// Los obligatorios se validan en main() (dentro del guard de CLI): importado desde
// los tests no hay argv y buildPlan recibe sus datos por parámetro.

// Perezoso: al importar desde los tests no hay --in, y dirname(null) reventaría.
const OUT_SQL = getArg('emit-sql') || (IN ? join(dirname(IN), 'upsert.sql') : null);

// ── normalización de valores ────────────────────────────────────────────────
const s = (v) => (v == null || v === '' ? null : String(v));
const n = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

export function shouldIncludeStage(
  stageNumber,
  isFinalClassification,
  onlyStage = ONLY_STAGE,
  includeFinal = INCLUDE_FINAL,
  sectorIndex = 0,
  onlySectorIndex = ONLY_SECTOR_INDEX,
) {
  if (onlyStage == null) return true;
  if (stageNumber === onlyStage) {
    return onlySectorIndex == null || Number(sectorIndex ?? 0) === Number(onlySectorIndex);
  }
  return includeFinal && stageNumber == null && !!isFinalClassification;
}

// DataRide representa algunas carreras de un día solo con la pseudo-etapa
// "Final Classification". En ese caso no existe una clasificación de etapa que
// pueda confirmar la llegada dentro del mismo payload: el ganador de la final es
// la confirmación disponible y debe poder sustituir un resultado sintético.
function shouldPublishFinalClassification(hasStageWinnerInPayload, hasIncludedNonFinalStage) {
  return hasStageWinnerInPayload || !hasIncludedNonFinalStage;
}
// Como n() pero REDONDEA a entero: para columnas INTEGER. La UCI a veces manda
// PointPcR con decimales (p. ej. "1.17", puntos de ranking) en clasificaciones
// que NO mostramos (Stage Classification) → la columna integer `points` peta.
// Redondear es inocuo: 0 decimales en clasificaciones keepForWeb (verificado).
const nInt = (v) => { const x = n(v); return x == null ? null : Math.round(x); };

// ── Saneo del "ganador espurio" de la UCI (rank 1 + abandono + sin tiempo) ────
// La UCI a veces deja a un NO-clasificado en la cabeza de una etapa: rank=1 con un
// `irm` de abandono (DNF/DNS/OTL/DSQ/ABD) y SIN tiempo, mientras el ganador real
// queda en rank 2 con su tiempo. Caso real: Vuelta a Colombia Femenina 2026 et.3 —
// Flórez sale rank 1 + DNS (no corrió la etapa) y Stefanía Sánchez, que ganó, sale
// 2ª. Sin sanear, la app muestra "2" junto a la ganadora y un DNS encabezando.
//
// Esto NO es lo mismo que un `irm` de RUIDO sobre la verdadera ganadora (p. ej.
// 'LAP'='doblada' en Dwars door de Westhoek, donde la rank 1 SÍ ganó): ese código
// no es de abandono → no se toca aquí (lo gestiona el render, ver js/results/uci-irm.js).
//
// Criterio CONSERVADOR (deben cumplirse las tres):
//   1. clasificación de ETAPA por tiempo (classKind='stage').
//   2. la fila rank=1 trae un `irm` de ABANDONO y NO trae timeText.
//   3. existe una fila rank=2 CON timeText (la ganadora real desplazada).
// Acción: a la fila espuria se le quita el rank (rank=null, rankText=código) y se
// MANDA AL FINAL (como los demás abandonos de cola); a toda fila con rank>=2 se le
// resta 1 → la ganadora real pasa a rank 1. Idempotente: se aplica en cada volcado,
// así sobrevive al DELETE+INSERT del cron y cubre casos futuros del mismo patrón.
const ABANDON_IRM = new Set(['DNF', 'ABD', 'DNS', 'OTL', 'DSQ']);
const isAbandonIrm = (code) => !!code && ABANDON_IRM.has(String(code).toUpperCase());

function sanitizeSpuriousWinner(rows, classKind) {
  if (classKind !== 'stage' || !Array.isArray(rows)) return rows;
  const r1 = rows.find((r) => n(r.rank) === 1);
  if (!r1 || !isAbandonIrm(r1.irm) || s(r1.timeText)) return rows;     // (1)+(2)
  const r2 = rows.find((r) => n(r.rank) === 2);
  if (!r2 || !s(r2.timeText)) return rows;                            // (3)

  const fixed = rows
    .filter((r) => r !== r1)
    .map((r) => {
      const rk = n(r.rank);
      return rk != null && rk >= 2 ? { ...r, rank: rk - 1 } : r;
    });
  // La fila espuria, ya sin puesto (rankText = su código de abandono, NO el "1"
  // viejo) y al final, igual que los demás abandonos de cola.
  fixed.push({ ...r1, rank: null, rankText: r1.irm });
  log(`  ⚠ saneado ganador espurio: ${r1.riderDisplay || r1.bib} (rank1+${r1.irm}, sin tiempo) → cola; resto −1`);
  return fixed;
}

// Una clasificación parcial no puede sustituir lo ya publicado ni crear una
// pestaña engañosa. Debe traer un rank=1 real y esa fila no puede tener IRM.
// Se comprueba tras sanear el rank=1 espurio de la UCI: si había una ganadora
// real en rank=2, el saneo la convierte en una clasificación válida.
function hasValidWinner(rows) {
  const winner = Array.isArray(rows) && rows.find((r) => n(r.rank) === 1);
  return !!winner && !s(winner.irm);
}

// Una prueba de un día no tiene stageNumber: según la fuente, su resultado
// principal llega tipado como stage/stage o gc/stage. Ambos son la llegada real;
// las generales/secundarias aisladas no abren nunca el gate.
function hasMainStageWinner(classifications, stageNumber) {
  return classifications.some((cl) => {
    const kind = s(cl.classKind);
    const isMain = kind === 'stage' || (stageNumber == null && kind === 'gc');
    return isMain && s(cl.scope) === 'stage' && hasValidWinner(cl.rows);
  });
}

// Señal común para el cron: el payload contiene al menos una clasificación
// principal publicable, aunque el eventId ya exista y --skip-existing la omita.
// La distinción es necesaria para no borrar una carrera que ya tiene resultados
// válidos cuando el proveedor devuelve una respuesta repetida o parcial.
export function hasPublishableResults(data, filters = null) {
  const onlyStage = filters?.onlyStage ?? null;
  const onlySectorIndex = filters?.onlySectorIndex ?? null;
  const includeFinal = filters?.includeFinal ?? false;
  return (Array.isArray(data?.stages) ? data.stages : []).some((st) => {
    const stageNumber = n(st.stageNumber);
    const isFinal = !!st.isFinalClassification;
    const classifications = (Array.isArray(st.classifications) ? st.classifications : [])
      .map((cl) => ({
        ...cl,
        rows: sanitizeSpuriousWinner(Array.isArray(cl.rows) ? cl.rows : [], s(cl.classKind)),
      }));
    return shouldIncludeStage(
      stageNumber,
      isFinal,
      onlyStage,
      includeFinal,
      Math.max(0, n(st.sectorIndex) || 0),
      onlySectorIndex,
    ) && hasMainStageWinner(classifications, stageNumber);
  });
}

// ── Fase 6: split de DisplayName UCI "APELLIDO(S) Nombre(s)" → {first,last} ───
// La UCI publica el nombre en una sola cadena con el/los apellido(s) en MAYÚSCULAS
// (DisplayFirstName/LastName vienen null en las carreras pequeñas). Heurística
// Unicode-aware (NO rangos Latin-1 — ver feedback_unicode_case_ranges): el apellido
// son los tokens en mayúsculas iniciales (un token es "mayúsculas" si tiene \p{Lu} y
// no \p{Ll}), absorbiendo partículas (de/van/von…) intercaladas entre tokens uppercase;
// el resto es el nombre. El apellido se pasa a Title Case respetando partículas y
// apóstrofos/guiones. El split exacto NO importa para casar: compute_identity_key es
// token-set (invariante al orden), solo afecta a la legibilidad de la ficha creada.
const _PARTICLE = /^(de|del|della|der|den|van|von|da|di|do|dos|das|la|le|el|al|bin|ben|mac|mc|ter|ten|zur|zum)$/i;
function splitUciDisplay(display) {
  const str = (display || '').trim().replace(/\s+/g, ' ');
  if (!str) return { first: '', last: '' };
  const tokens = str.split(' ');
  const isUpper = (t) => /\p{Lu}/u.test(t) && !/\p{Ll}/u.test(t);
  let i = 0;
  const lastTokens = [];
  while (i < tokens.length) {
    if (isUpper(tokens[i])) { lastTokens.push(tokens[i]); i++; continue; }
    if (_PARTICLE.test(tokens[i]) && i + 1 < tokens.length && isUpper(tokens[i + 1])) { lastTokens.push(tokens[i]); i++; continue; }
    break;
  }
  // «Nombre APELLIDO»: la federación tecleó el orden natural.
  let tail = tokens.length;
  while (lastTokens.length === 0 && tail > 1 && isUpper(tokens[tail - 1])) tail--;
  const trailingLast = lastTokens.length === 0 && tail < tokens.length;
  if (lastTokens.length === 0 && !trailingLast) { lastTokens.push(tokens[0]); i = 1; }        // todo Title Case → 1er token = apellido
  if (i >= tokens.length && lastTokens.length > 1) { i = lastTokens.length - 1; lastTokens.length = i; } // no dejar nombre vacío
  const titleCase = (t) => t.split(/([ -])/).map((part) => {
    if (part === ' ' || part === '-') return part;
    return part.replace(/\p{L}[\p{L}'’]*/gu, (w) => {
      const lw = w.toLocaleLowerCase();
      if (_PARTICLE.test(w)) return lw;
      return lw.replace(/(^|['’])(\p{L})/gu, (_, p, c) => p + c.toLocaleUpperCase());
    });
  }).join('');
  if (trailingLast) return { first: tokens.slice(0, tail).join(' '), last: tokens.slice(tail).map(titleCase).join(' ') };
  return { first: tokens.slice(i).join(' '), last: lastTokens.map(titleCase).join(' ') };
}

// Por defecto extrae únicamente excepciones SIN dorsal. DataRide puede incluir
// también filas con dorsal para resolver y sembrar una startlist inexistente desde
// su payload oficial. En results-only se activa la resolución nominal sin la siembra:
// el resultado conserva el globalRiderId, pero no se crean filas de inscritos. Los
// demás fetchers mantienen la startlist como única autoridad para los dorsales y
// evitan crear fichas por una correspondencia fallida.
export function extractRidersForNameResolve(data, acceptedEventIds = null, { includeBib = false } = {}) {
  const byDisplay = new Map();
  for (const st of (data.stages || [])) {
    for (const cl of (st.classifications || [])) {
      if (acceptedEventIds && !acceptedEventIds.has(n(cl.eventId))) continue;
      if (cl.isTeamEvent) continue;
      for (const r of (cl.rows || [])) {
        const bib = s(r.bib);
        const hasBib = !!bib && /^[1-9]\d*$/.test(bib);
        const display = s(r.riderDisplay);
        if (hasBib && !includeBib) continue;
        // Algunos fetchers solo pueden aportar dorsal+IRM (p. ej. un abandono
        // listado en el resumen PDF pero ausente de la clasificación). Esa fila
        // se enlaza por dorsal en Fase 3; nunca debe llegar a Fase 6, que la
        // interpretaría como una persona real llamada «Sin identificar».
        if (/^sin identificar$/i.test(display)) continue;
        // Compatibilidad explícita: algunas fuentes UCI históricas omitieron
        // dorsal. Solo esas filas se enlazan por riderDisplay.
        // Un campeonato puede reutilizar el dorsal para personas distintas.
        // Conservar también el nombre permite dirigir cada resolución a su fila.
        const key = hasBib ? `b:${bib}|n:${display?.toLowerCase() || `${s(r.firstName)} ${s(r.lastName)}`}`
          : (display ? `n:${display.toLowerCase()}` : null);
        if (!key) continue;
        const eventId = n(cl.eventId);
        if (byDisplay.has(key)) {
          const previous = byDisplay.get(key);
          if (Number.isInteger(eventId) && !previous.eventIds.includes(eventId)) previous.eventIds.push(eventId);
          if (!previous.birthDate) previous.birthDate = s(r.birthDate) || '';
          if (!previous.countryCode) previous.countryCode = s(r.isoCode2) || '';
          if (!previous.uciLicenseId) previous.uciLicenseId = s(r.uciId) || '';
          if (!previous.uciProfileId) previous.uciProfileId = s(r.uciProfileId) || '';
          continue;
        }
        let first = s(r.firstName), last = s(r.lastName);
        if (!first || !last) {
          const sp = splitUciDisplay(display || '');
          first = first || sp.first; last = last || sp.last;
        }
        if (!first && !last) continue;
        byDisplay.set(key, {
          bib: hasBib ? bib : '',
          eventIds: Number.isInteger(eventId) ? [eventId] : [],
          display,
          firstName: first || '',
          lastName: last || '',
          countryCode: s(r.isoCode2) || '',
          teamName: s(r.teamName) || '',     // para resolve_uci_startlist (Fase 6)
          birthDate: s(r.birthDate) || '',   // 'YYYY-MM-DD' o ''
          uciLicenseId: s(r.uciId) || '',    // licencia UCI de 11 cifras; no es el perfil web
          uciProfileId: s(r.uciProfileId) || '',
        });
      }
    }
  }
  return [...byDisplay.values()];
}

// ── plan: lista de statements {text, params} reutilizada por ambos modos ─────
// Placeholders $1.. → en modo SQL se serializan a literales; en modo apply van como params.
// skipEventIds: Set de eventId (number) cuyas clasificaciones YA están volcadas y
// no deben re-procesarse (ver --skip-existing). Sus statements se omiten por completo
// → el candado lockedAt y las gemelas sintéticas quedan intactos (ni se tocan).
// officialLogicalKeys: Set de claves lógicas "stageNumber|sectorIndex|classKind|scope" que YA
// existen en la BD bajo un eventId POSITIVO (fuente oficial, DataRide). Cuando una
// clasificación ENTRANTE es SINTÉTICA (eventId < 0: cronometrador Domtel/Tissot/PDF/…)
// y su gemela lógica ya está cubierta por el oficial, se OMITE entera (ni purga ni
// insert) → así el oficial (positivo) REEMPLAZA al cronometrador (negativo) de forma
// permanente y Domtel no re-duplica lo que DataRide ya publicó (híbrido UCI-preferente).
// Solo afecta a entrantes negativas: un volcado oficial (positivo) nunca se bloquea.
function buildPlan(data, skipEventIds = null, presentEventIds = null, officialLogicalKeys = null, filters = null, sourceOverride = null, { noDelete = NO_DELETE } = {}) {
  // sourceOverride: solo para pruebas (el --source del CLI es un argumento de
  // proceso; al importar el módulo argv está vacío). El statement del enlace y
  // su guard anti-secuestro se deciden con la fuente efectiva.
  const competitionId = n(data.competitionId);
  const declaredSource = sourceOverride ?? SOURCE ?? data.source;
  const classifications = (data.stages || []).flatMap((stage) => stage.classifications || []);
  const isManual = getArg('input-contract') === 'manual' || competitionId < 0
    || (classifications.length > 0 && classifications.every((cl) => n(cl.eventId) < 0));
  // Placeholder: contrato manual o sintético sin fuente declarada. No crea ni
  // modifica race_uci_links. Un enlace 'pdf' sacaría la carrera del enlazador
  // live de DataRide (solo considera carreras sin enlace) y de toda selección del
  // cron (MANUAL_RESULT_SOURCES), y la fuente oficial no llegaría a sustituir el
  // placeholder (Giro dell'Emilia femenino, 2026-10-03). Un enlace automático
  // existente tampoco se toca (Vuelta al Ecuador, 2026-09-12). Las clasificaciones
  // se publican igual y la fuente que se enlace después purga sus gemelas
  // sintéticas.
  const isPlaceholder = !declaredSource && isManual;
  const SOURCE_EFF = declaredSource || null;
  if (SOURCE_EFF === 'uci' && !(competitionId > 0)) {
    throw new Error('La fuente uci requiere un competitionId positivo de DataRide; el identificador sintético pertenece a los resultados manuales.');
  }
  const disciplineId = n(data.disciplineId) ?? 10;
  const preserveUciIdentity = data.source === 'uci';
  const isDirectory = isDirectoryDocument(data);
  if (isDirectory && declaredSource) {
    throw new Error('El documento del directorio UCI no declara fuente: no tocar race_uci_links con --source (DataRide lo sustituye al publicar).');
  }
  const onlyStage = filters?.onlyStage ?? ONLY_STAGE;
  const onlySectorIndex = filters?.onlySectorIndex ?? ONLY_SECTOR_INDEX;
  const includeFinal = filters?.includeFinal ?? INCLUDE_FINAL;
  if (!competitionId) { log('FATAL: el JSON no tiene competitionId'); process.exit(1); }

  const stages = (Array.isArray(data.stages) ? data.stages : []).map((st) => ({
    ...st,
    classifications: (Array.isArray(st.classifications) ? st.classifications : []).map((cl) => ({
      ...cl,
      // Normalizar antes de los gates: un rank 1 de abandono espurio puede
      // revelar al ganador real de la etapa.
      rows: sanitizeSpuriousWinner(Array.isArray(cl.rows) ? cl.rows : [], s(cl.classKind)),
    })),
  }));
  const plan = [];
  const acceptedEventIds = new Set();
  // nStages = clasificaciones que entran en el plan (nuevas + re-volcado dentro de
  // ventana). nNew = SOLO las cuyo eventId no existía aún en la BD → es la señal de
  // "hay página/contenido nuevo que SEO debe reflejar". Re-volcar datos de una
  // clasificación ya volcada (Tissot corrigiendo gaps en la 1ª hora) NO crea URL nueva
  // → no debe regenerar og-pages/sitemap (decisión Dani 2026-06-12).
  let nStages = 0, nResults = 0, nSkipped = 0, nRejected = 0, nNew = 0;

  // La pseudo-etapa final se construye desde las generales de la última jornada.
  // No se debe publicar si el mismo fetch no confirma siquiera una llegada: de
  // otro modo un feed parcial podría exponer la general final antes de que exista
  // un rank 1 de etapa. Se limita a las etapas que este run puede procesar para
  // respetar --only-stage/--include-final.
  const hasStageWinnerInPayload = stages.some((st) => {
    const stageNumber = n(st.stageNumber);
    if (st.isFinalClassification || !shouldIncludeStage(stageNumber, false)) return false;
    return hasMainStageWinner(st.classifications, stageNumber);
  });
  const hasIncludedNonFinalStage = stages.some((st) =>
    !st.isFinalClassification && shouldIncludeStage(n(st.stageNumber), false));

  // 1) Puente carrera↔competición. Requiere que la carrera exista (FK).
  //    Con --source se fija también race_uci_links.source (090); sin él no se toca.
  //    STS exige además stsCode: Postgres valida el CHECK ANTES de resolver el
  //    ON CONFLICT, así que no basta con conservar el código de un enlace previo.
  const stsCode = SOURCE_EFF === 'sts' ? data.stsCode : null;
  if (SOURCE_EFF === 'sts' && !stsCode) {
    throw new Error('--source sts requiere stsCode en el JSON del fetcher STS');
  }
  const raceresultCode = SOURCE_EFF === 'raceresult' ? String(data.raceresultEvent || '') : null;
  if (SOURCE_EFF === 'raceresult' && !raceresultCode) {
    throw new Error('--source raceresult requiere raceresultEvent en el JSON del fetcher');
  }
  // tissot, matsport, domtel y livetiming tienen además CHECK NOT NULL en su
  // código. Desde que el upsert propaga la fuente declarada por el captador
  // (data.source), el INSERT propone esa fuente y Postgres evalúa el CHECK de la
  // fila ANTES de resolver el ON CONFLICT: sin el código, el volcado entero
  // revierte. El captador no siempre lo publica en el JSON, así que el cron lo
  // pasa por flag desde la propia fila del enlace.
  const linkCodes = Object.fromEntries(LINK_CODE_SOURCES.map(({ column }) => [column, null]));
  const linkCodeSource = LINK_CODE_SOURCES.find(({ source }) => source === SOURCE_EFF);
  if (linkCodeSource) {
    const { source, column, flag, flagValue, label = source } = linkCodeSource;
    linkCodes[column] = flagValue || data[column];
    if (!linkCodes[column]) {
      throw new Error(`--source ${label} requiere --${flag} o ${column} en el JSON`);
    }
  }
  // Guard anti-secuestro: una carga manual definitiva ('pdf'/'sportstiming') sobre
  // una carrera ya enlazada a una fuente automática NO toca el enlace (ni source,
  // ni competitionId, ni syncStatus, ni lastSyncedAt). Sin esto, meter
  // resultados a mano reescribía el enlace UCI a source='pdf' con
  // competitionId sintético y 'ok' → el cron excluye la carrera para siempre
  // y DataRide jamás reemplaza lo manual (Vuelta al Ecuador 2026, E6). Si el
  // enlace existente ya es manual, el re-volcado manual conserva su
  // comportamiento anterior. Los entrantes automáticos siguen mandando
  // (pisan un enlace pdf sin restricción: el oficial sustituye al manual).
  const linkConflictGuard = MANUAL_RESULT_SOURCES.includes(SOURCE_EFF)
    ? `\n  WHERE race_uci_links."source" IN ('pdf', 'sportstiming')`
    : '';
  const linkStatement = isPlaceholder ? null : SOURCE_EFF ? {
    // race_uci_links es también editable desde el panel (programación automática).
    // Diferir este upsert hasta justo antes del COMMIT evita mantener bloqueada la
    // fila durante todo el reemplazo y la resolución de miles de resultados.
    deferUntilCommit: true,
    note: `puente carrera↔competición (source='${SOURCE_EFF}'${UCI_RACE_ID ? `, uciRaceId=${UCI_RACE_ID}` : ''})`,
    text: `INSERT INTO public.race_uci_links
  ("raceId","competitionId","disciplineId","seasonId","uciRaceId","autoMatched","lastSyncedAt","syncStatus","source","stsCode","raceresultCode","tissotCode","matsportCode","domtelCode","livetimingCode","classificacoesCode","infocityCode","sportsoftCode","eqtimingCode","asoUrl","colombiaCode","timingCode","evodataCode","chronoHrCode")
VALUES ($1,$2,$3,$4,$7,FALSE,now(),$5,$6,$8,$18,$19,$20,$21,$22,$9,$10,$11,$12,$13,$14,$15,$16,$17)
ON CONFLICT ("raceId") DO UPDATE SET
  "competitionId"=EXCLUDED."competitionId", "disciplineId"=EXCLUDED."disciplineId",
  "seasonId"=EXCLUDED."seasonId", "uciRaceId"=EXCLUDED."uciRaceId", "lastSyncedAt"=now(),
  "syncStatus"=EXCLUDED."syncStatus", "syncError"=NULL, "source"=EXCLUDED."source",
  "stsCode"=COALESCE(EXCLUDED."stsCode", race_uci_links."stsCode"),
  "raceresultCode"=COALESCE(EXCLUDED."raceresultCode", race_uci_links."raceresultCode"),
  "tissotCode"=COALESCE(EXCLUDED."tissotCode", race_uci_links."tissotCode"),
  "matsportCode"=COALESCE(EXCLUDED."matsportCode", race_uci_links."matsportCode"),
  "domtelCode"=COALESCE(EXCLUDED."domtelCode", race_uci_links."domtelCode"),
  "livetimingCode"=COALESCE(EXCLUDED."livetimingCode", race_uci_links."livetimingCode"),
  "classificacoesCode"=COALESCE(EXCLUDED."classificacoesCode", race_uci_links."classificacoesCode"),
  "infocityCode"=COALESCE(EXCLUDED."infocityCode", race_uci_links."infocityCode"),
  "sportsoftCode"=COALESCE(EXCLUDED."sportsoftCode", race_uci_links."sportsoftCode"),
  "eqtimingCode"=CASE WHEN EXCLUDED.source='ASO' THEN NULL ELSE COALESCE(EXCLUDED."eqtimingCode", race_uci_links."eqtimingCode") END,
  "asoUrl"=COALESCE(EXCLUDED."asoUrl", race_uci_links."asoUrl"),
  "colombiaCode"=COALESCE(EXCLUDED."colombiaCode", race_uci_links."colombiaCode"),
  "timingCode"=COALESCE(EXCLUDED."timingCode", race_uci_links."timingCode"),
  "evodataCode"=COALESCE(EXCLUDED."evodataCode", race_uci_links."evodataCode"),
  "chronoHrCode"=COALESCE(EXCLUDED."chronoHrCode", race_uci_links."chronoHrCode")${linkConflictGuard}`,
    params: [
      RACE_ID, competitionId, disciplineId, SEASON, STATUS, SOURCE_EFF, UCI_RACE_ID, stsCode,
      linkCodes.classificacoesCode, linkCodes.infocityCode, linkCodes.sportsoftCode,
      linkCodes.eqtimingCode, linkCodes.asoUrl, linkCodes.colombiaCode, linkCodes.timingCode,
      linkCodes.evodataCode, linkCodes.chronoHrCode, raceresultCode, linkCodes.tissotCode,
      linkCodes.matsportCode, linkCodes.domtelCode, linkCodes.livetimingCode,
    ],
  } : {
    deferUntilCommit: true,
    note: `puente carrera↔competición${UCI_RACE_ID ? ` (uciRaceId=${UCI_RACE_ID})` : ''}`,
    text: `INSERT INTO public.race_uci_links
  ("raceId","competitionId","disciplineId","seasonId","uciRaceId","autoMatched","lastSyncedAt","syncStatus")
VALUES ($1,$2,$3,$4,$6,FALSE,now(),$5)
ON CONFLICT ("raceId") DO UPDATE SET
  "competitionId"=EXCLUDED."competitionId", "disciplineId"=EXCLUDED."disciplineId",
  "seasonId"=EXCLUDED."seasonId", "uciRaceId"=EXCLUDED."uciRaceId", "lastSyncedAt"=now(),
  "syncStatus"=EXCLUDED."syncStatus", "syncError"=NULL`,
    params: [RACE_ID, competitionId, disciplineId, SEASON, STATUS, UCI_RACE_ID],
  };

  for (const st of stages) {
    const stageNumber = n(st.stageNumber);     // null (Final Classification) o 0 (prólogo) o N
    const isFinal = !!st.isFinalClassification;
    // Doble sector: dos jornadas comparten stageNumber; sectorIndex (0=A,1=B,…)
    // selecciona la jornada correcta como OFFSET dentro de ese stageNumber
    // ordenado por hora de salida. Sin sector → 0 (etapa normal, 1 sola jornada).
    const sectorIndex = Math.max(0, n(st.sectorIndex) || 0);
    // --only-stage: descartar toda etapa que no sea la pedida (comparación estricta).
    // --only-sector-index distingue A/B cuando comparten N. stageNumber null nunca
    // casa un N numérico. --include-final hace una excepción explícita solo para la
    // pseudo-etapa final; descartada = ni purga ni insert.
    if (!shouldIncludeStage(stageNumber, isFinal, onlyStage, includeFinal, sectorIndex, onlySectorIndex)) continue;
    // Fuentes con IDs sintéticos (p. ej. Classificações.net) no proporcionan
    // un uciRaceId por etapa. En ese caso conservan el ID de la competición
    // (0 para una vuelta completa) que ya se guarda en el enlace de carrera.
    // race_uci_stages lo exige como NOT NULL.
    const uciRaceId = n(st.uciRaceId) ?? UCI_RACE_ID;
    const dateKey = s(st.dateKey);
    const raceType = s(st.raceType);
    const sourcePdfUrl = s(st.sourcePdfUrl);
    const classifications = st.classifications;

    // Un feed intermedio puede traer las generales y clasificaciones secundarias
    // mientras la llegada sigue sin publicar. No debe aparecer NADA de esa etapa
    // en la web hasta que exista un ganador real de la clasificación de etapa.
    // Es un gate de etapa, no de fuente: protege por igual UCI y todos los
    // cronometradores que pasan por este upsert central.
    const hasStageWinner = hasMainStageWinner(classifications, stageNumber);
    if (!isFinal && !hasStageWinner) {
      nRejected += classifications.length;
      log(`  ⚠ etapa ${stageNumber == null ? 'FINAL' : stageNumber} omitida: falta rank=1 válido sin IRM en la clasificación de etapa`);
      continue;
    }
    if (isFinal && !shouldPublishFinalClassification(hasStageWinnerInPayload, hasIncludedNonFinalStage)) {
      nRejected += classifications.length;
      log('  ⚠ clasificación final omitida: el payload no contiene una etapa con rank=1 válido sin IRM');
      continue;
    }

    for (const cl of classifications) {
      const eventId = n(cl.eventId);
      const stageRef = `ru_${eventId}`;
      // Ya volcada (y, en Tissot, fuera de la ventana de re-volcado) → omitir entera.
      if (skipEventIds && eventId != null && skipEventIds.has(eventId)) { nSkipped++; continue; }
      // Guard híbrido UCI-preferente: si esta clasificación ENTRANTE es sintética
      // (eventId < 0: cronometrador) y su gemela lógica ya está cubierta por la fuente
      // OFICIAL (eventId > 0, DataRide), se omite entera → el oficial manda y Domtel no
      // re-crea un duplicado de lo que UCI ya publicó. No toca entrantes oficiales.
      const logicalKey = `${stageNumber == null ? 'null' : stageNumber}|${stageNumber == null ? 'final' : sectorIndex}|${s(cl.classKind)}|${s(cl.scope)}`;
      if (officialLogicalKeys && eventId != null && eventId < 0 && officialLogicalKeys.has(logicalKey)) {
        nSkipped++; continue;
      }
      const rows = cl.rows;
      if (!hasValidWinner(rows)) {
        nRejected++;
        log(`  ⚠ clasificación omitida: etapa ${stageNumber == null ? 'FINAL' : stageNumber} · ${cl.scope}/${cl.classKind} · event ${eventId} (falta rank=1 válido sin IRM)`);
        continue;
      }
      const rowKeys = noDelete ? noDeleteRowKeys(rows, `${s(cl.scope)}/${s(cl.classKind)} · event ${eventId}`) : null;
      nStages++;
      acceptedEventIds.add(eventId);
      // ¿Es una clasificación REALMENTE nueva (su eventId no estaba en la BD)?
      // presentEventIds incluye TODOS los eventId ya volcados con filas (sin filtro de
      // tiempo, a diferencia de skipEventIds). Si no está → cuenta como nueva.
      if (presentEventIds && (eventId == null || !presentEventIds.has(eventId))) nNew++;
      else if (!presentEventIds) nNew++;   // sin info de presentes (no --apply): conservador

      // Purga de GEMELAS SINTÉTICAS: si esta MISMA clasificación lógica
      // (raceId + raceDayId/sector + classKind + scope) ya existe bajo OTRO eventId
      // NEGATIVO — volcado provisional desde PDF (skill cc-resultados-pdf) o
      // restos Tissot tras conmutar la carrera a 'uci' — se borra ANTES de
      // upsertar (cascade → también sus filas). Así la fuente que llega
      // REEMPLAZA el placeholder en vez de duplicar la pestaña en la web.
      // Guarda de lock ASIMÉTRICA (decisión Dani 2026-06-10, matizada 2026-07-19):
      //   · entrante OFICIAL (eventId > 0, DataRide): purga SIN mirar lockedAt →
      //     un placeholder provisional nunca bloquea a la fuente oficial.
      //   · entrante SINTÉTICA (eventId < 0, otro cronometrador/PDF): RESPETA el
      //     candado. Entre dos fuentes provisionales ninguna es "la verdad", así
      //     que una clasificación curada a mano y bloqueada desde el panel no se
      //     pisa (caso Valle d'Aosta 2026: E1-E3 volcadas del libro STS y
      //     curadas, con el .clax de STS llegando después bajo otro eventId).
      const purgeLockGuard = (eventId != null && eventId < 0)
        ? `\n  AND "lockedAt" IS NULL`
        : '';
      const purgeRaceDayCondition = (stageNumber == null)
        ? '"raceDayId" IS NULL'
        : `"raceDayId" = (SELECT id FROM public.race_days WHERE "raceId"=$1 AND "stageNumber"=$3
             ORDER BY "neutralStartTimeUtc" ASC NULLS LAST, id ASC LIMIT 1 OFFSET $6)`;
      const winner = rows.find((row) => n(row.rank) === 1);
      // winnerName es un fallback legado. Si el ganador trae dorsal, la web lo
      // obtiene por rank=1 → globalRiderId tras resolve_uci_results; persistir
      // el nombre de la fuente duplicaría identidad fuera de la startlist.
      const winnerHasIndividualBib = !cl.isTeamEvent && /^[1-9]\d*$/.test(s(winner?.bib) || '');
      const winnerName = winnerHasIndividualBib && !preserveUciIdentity ? null : s(cl.winnerName);
      if (!noDelete) plan.push({
        note: null,
        text: `DELETE FROM public.race_uci_stages
WHERE "raceId"=$1 AND "eventId" <> $2 AND "eventId" < 0
  AND "stageNumber" IS NOT DISTINCT FROM $3 AND "classKind"=$4 AND scope=$5
  AND ${purgeRaceDayCondition}${purgeLockGuard}`,
        params: [RACE_ID, eventId, stageNumber, s(cl.classKind), s(cl.scope), ...(stageNumber == null ? [] : [sectorIndex])],
      });

      // raceDayId se resuelve EN SQL por (raceId, stageNumber, sectorIndex).
      // Final Classification → NULL.
      // El SELECT se inyecta como fragmento, no como parámetro (los params no pueden ser SQL).
      // Doble sector: cuando hay ≥2 jornadas con ese stageNumber, se ordenan por hora de
      // salida y se elige la $17-ésima (sectorIndex: 0=A, 1=B). Etapa normal (1 jornada) →
      // OFFSET 0 = esa jornada. El orden es el MISMO que usa la web para el sufijo A/B.
      const raceDayExpr = (stageNumber == null)
        ? 'NULL'
        : `(SELECT id FROM public.race_days WHERE "raceId"=$2 AND "stageNumber"=$11
             ORDER BY "neutralStartTimeUtc" ASC NULLS LAST, id ASC LIMIT 1 OFFSET $17)`;

      // stageDate: la VERDAD es la fecha de la JORNADA curada (race_days.dateKey),
      // NO el dateKey del fetcher — las fuentes lo dan mal de dos formas conocidas:
      // (1) el .clax de Wiclax/STS reparte la MISMA fecha base a todas las etapas
      //     (Occitania E2 2026-06-19 salía como 06-18); (2) DataRide/UCI da medianoche
      //     CET que al truncar en UTC cae al día anterior (desfase −1 sistemático en
      //     Istrian/Rhodes/Gracia…). Para etapas con jornada → tomar dateKey de race_days
      //     y caer al dateKey del JSON solo si no hubiera jornada. Final Classification
      //     (stageNumber null, sin jornada) → el dateKey del JSON como hasta ahora.
      const stageDateExpr = (stageNumber == null)
        ? '$12'
        : `COALESCE((SELECT "dateKey" FROM public.race_days WHERE "raceId"=$2 AND "stageNumber"=$11
             ORDER BY "neutralStartTimeUtc" ASC NULLS LAST, id ASC LIMIT 1 OFFSET $17), $12)`;

      // Espejo de la guarda asimétrica de la purga: si la gemela lógica sigue viva
      // porque está BLOQUEADA, una entrante SINTÉTICA no debe insertarse al lado
      // (el ON CONFLICT es por "eventId", que aquí NO colisiona → saldrían dos
      // pestañas de la misma clasificación en la web). La entrante oficial sí entra:
      // su purga ya se llevó por delante a la gemela.
      const insertLockRaceDayCondition = (stageNumber == null)
        ? 'g."raceDayId" IS NULL'
        : `g."raceDayId" = ${raceDayExpr}`;
      const insertLockGuard = (eventId != null && eventId < 0)
        ? `\nWHERE NOT EXISTS (SELECT 1 FROM public.race_uci_stages g
     WHERE g."raceId"=$2 AND g."eventId" <> $5 AND g."eventId" < 0
       AND g."stageNumber" IS NOT DISTINCT FROM $11 AND g."classKind"=$6 AND g.scope=$7
       AND ${insertLockRaceDayCondition}
       AND g."lockedAt" IS NOT NULL)`
        : '';
      const headerParams = [
        stageRef, RACE_ID, competitionId, uciRaceId, eventId, s(cl.classKind), s(cl.scope),
        s(cl.eventName), !!cl.isTeamEvent, isFinal, stageNumber, dateKey, raceType,
        winnerName, n(cl.rowCount), sourcePdfUrl,
        // $17 = sectorIndex (doble sector). SOLO se añade cuando el SQL lo
        // referencia: con stageNumber null (Final Classification) raceDayExpr es
        // 'NULL' y stageDateExpr es '$12', así que ninguna expresión usa $17 y
        // pasarlo igualmente hace que Postgres rechace el bind entero
        // ("supplies 17 parameters, but prepared statement requires 16") y aborte
        // el --apply. Afectaba a todo volcado con pseudo-etapa final; --emit-sql
        // no lo notaba porque serializa a literales.
        ...(stageNumber == null ? [] : [sectorIndex]),
      ];

      // Carga sin borrado (--no-delete): la gemela sintética no se purga. Si hay
      // una sola y no está bloqueada, se reutiliza su cabecera (id y eventId) y
      // las filas se reconcilian sobre ella; cualquier otro caso aborta antes de
      // escribir. «Destino» = la cabecera propia (eventId entrante) o, si no
      // existe, la gemela reutilizada.
      let targetSql = null;
      if (noDelete) {
        const twinCondition = `g."raceId"=$2 AND g."eventId" <> $5 AND g."eventId" < 0
  AND g."stageNumber" IS NOT DISTINCT FROM $11 AND g."classKind"=$6 AND g.scope=$7
  AND ${insertLockRaceDayCondition}`;
        const ownExists = 'EXISTS (SELECT 1 FROM public.race_uci_stages o WHERE o."eventId"=$5)';
        const target = `SELECT id, "eventId", "lockedAt" FROM public.race_uci_stages WHERE "eventId"=$5
UNION ALL
SELECT g.id, g."eventId", g."lockedAt" FROM public.race_uci_stages g
WHERE ${twinCondition} AND NOT ${ownExists}`;
        targetSql = toSQL({ text: target, params: headerParams });
        plan.push({
          note: `comprobación previa sin borrado · event ${eventId}`,
          text: `DO $guard$
DECLARE twins int; locked int; own boolean; extra int;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE g."lockedAt" IS NOT NULL) INTO twins, locked
  FROM public.race_uci_stages g WHERE ${twinCondition};
  own := ${ownExists};
  IF twins > 1 THEN
    RAISE EXCEPTION 'Carga sin borrado detenida (eventId %): % gemelas sintéticas de la clasificación', $5, twins;
  END IF;
  IF locked > 0 THEN
    RAISE EXCEPTION 'Carga sin borrado detenida (eventId %): la gemela sintética está bloqueada', $5;
  END IF;
  IF twins > 0 AND own THEN
    RAISE EXCEPTION 'Carga sin borrado detenida (eventId %): coexisten la clasificación y una gemela sintética', $5;
  END IF;
  WITH ${storedRowMatchCtes(target, 'SELECT * FROM unnest($18::text[], $19::text[]) AS c(k, kr)')}
  SELECT count(*) INTO extra FROM g
  WHERE g.k IS NULL OR g.id NOT IN (SELECT id FROM m)
     OR g.k IN (SELECT k FROM g GROUP BY k HAVING count(*) > 1);
  IF extra > 0 THEN
    RAISE EXCEPTION 'Carga sin borrado detenida (eventId %): % filas guardadas sin correspondencia única en el contrato', $5, extra;
  END IF;
END
$guard$`,
          params: [...headerParams.slice(0, 16), stageNumber == null ? null : sectorIndex, rowKeys.keys, rowKeys.fallbacks],
        });
        plan.push({
          note: 'reutilizar la gemela sintética no bloqueada',
          text: `UPDATE public.race_uci_stages g SET
  "competitionId"=$3, "uciRaceId"=$4, "eventName"=$8, "isTeamEvent"=$9,
  "isFinalClassification"=$10, "stageDate"=${stageDateExpr}, "raceType"=$13,
  "winnerName"=$14, "rowCount"=$15, "sourcePdfUrl"=$16
WHERE ${twinCondition} AND g."lockedAt" IS NULL AND NOT ${ownExists}`,
          params: headerParams,
        });
      }
      // Directorio de competiciones UCI: copia de respaldo de la clasificación de
      // DataRide. Si la oficial (eventId > 0) ya existe, no se inserta al lado; en
      // --apply la omite officialLogicalKeys y aquí se cubre también el modo SQL.
      const officialTwinGuard = isDirectory && eventId != null && eventId < 0
        ? `\n  AND NOT EXISTS (SELECT 1 FROM public.race_uci_stages o
     WHERE o."raceId"=$2 AND o."eventId" > 0
       AND o."stageNumber" IS NOT DISTINCT FROM $11 AND o."classKind"=$6 AND o.scope=$7
       AND ${insertLockRaceDayCondition.replace(/\bg\."raceDayId"/, 'o."raceDayId"')})`
        : '';
      const headerInsertGuard = (noDelete
        ? `\nWHERE NOT EXISTS (SELECT 1 FROM public.race_uci_stages g
     WHERE g."raceId"=$2 AND g."eventId" <> $5 AND g."eventId" < 0
       AND g."stageNumber" IS NOT DISTINCT FROM $11 AND g."classKind"=$6 AND g.scope=$7
       AND ${insertLockRaceDayCondition})`
        : insertLockGuard) + officialTwinGuard;
      plan.push({
        note: `stage ${stageNumber == null ? 'FINAL' : stageNumber} · ${cl.scope}/${cl.classKind} · event ${eventId} · ${cl.rowCount} filas`,
        text: `INSERT INTO public.race_uci_stages
  (id,"raceId","raceDayId","competitionId","uciRaceId","eventId","classKind",scope,"eventName",
   "isTeamEvent","stageNumber","isFinalClassification","stageDate","raceType","winnerName","rowCount","sourcePdfUrl")
SELECT $1,$2,${raceDayExpr},$3,$4,$5,$6,$7,$8,$9,$11,$10,${stageDateExpr},$13,$14,$15,$16${headerInsertGuard}
ON CONFLICT ("eventId") DO UPDATE SET
  "raceId"=EXCLUDED."raceId", "raceDayId"=EXCLUDED."raceDayId",
  "competitionId"=EXCLUDED."competitionId", "uciRaceId"=EXCLUDED."uciRaceId",
  "classKind"=EXCLUDED."classKind", scope=EXCLUDED.scope, "eventName"=EXCLUDED."eventName",
  "isTeamEvent"=EXCLUDED."isTeamEvent", "stageNumber"=EXCLUDED."stageNumber",
  "isFinalClassification"=EXCLUDED."isFinalClassification", "stageDate"=EXCLUDED."stageDate",
  "raceType"=EXCLUDED."raceType", "winnerName"=EXCLUDED."winnerName", "rowCount"=EXCLUDED."rowCount",
  "sourcePdfUrl"=EXCLUDED."sourcePdfUrl"
WHERE race_uci_stages."lockedAt" IS NULL`,
        params: headerParams,
      });

      // Reemplazo de las filas de esta clasificación (idempotente). Una clasificación
      // BLOQUEADA desde el panel (lockedAt NOT NULL, migración 087) no se toca.
      const notLocked = `NOT EXISTS (SELECT 1 FROM public.race_uci_stages s WHERE s.id=$1 AND s."lockedAt" IS NOT NULL)`;
      if (!noDelete) plan.push({
        note: null,
        text: `DELETE FROM public.race_uci_results WHERE "stageRef"=$1 AND ${notLocked}`,
        params: [stageRef],
      });

      rows.forEach((r, i) => {
        nResults++;
        const rank = n(r.rank);
        const individualBib = !cl.isTeamEvent && /^[1-9]\d*$/.test(s(r.bib) || '');
        // sortOrder = índice de aparición en el volcado UCI. La UCI ya entrega las
        // filas en orden de clasificación (clasificados por posición, IRM al final),
        // así que preservar ese orden es lo más fiel — y es IMPRESCINDIBLE para las
        // CRE disfrazadas de individual (Tour de Japón et.4): allí solo el líder de
        // cada equipo trae rank y los compañeros van con rank=null INMEDIATAMENTE
        // detrás; el render los agrupa por orden de fila. Si usáramos `rank ?? 1000+i`
        // los compañeros (rank=null) se dispersarían al final y se rompería el grupo.
        const sortOrder = i;
        // Una fila con dorsal guarda solo dorsal + dato. Corredor/equipo/país se
        // reconstruyen por bib→startlist_riders.dorsal→globalRiderId. EXCEPCIÓN:
        // DataRide conserva riderDisplay porque es la fuente oficial y sirve de
        // fallback mientras se resuelve o siembra la startlist. Las demás fuentes
        // mantienen la política estricta de no duplicar identidades con dorsal.
        // Además del lock propio, la cabecera debe EXISTIR: si el guard asimétrico
        // de arriba impidió insertarla (gemela sintética bloqueada), sus filas no
        // tienen a qué colgar y el FK stageRef reventaría el apply entero.
        plan.push({
          note: null,
          resultRow: true,
          ...(noDelete ? { targetSql, rowKey: rowKeys.keys[i], rowFallbackKey: rowKeys.fallbacks[i] } : {}),
          text: `INSERT INTO public.race_uci_results
  ("stageRef","raceId","eventId",rank,"rankText",bib,"riderDisplay",
   "globalRiderId","teamId","resultValue","timeText","gapText",points,irm,"sortOrder",
   "sourceTeamName","sourceTeamCode","sourceUciProfileId","sourceUciLicense")
SELECT $1,$2,$3,$4,$5,$6,$7,NULL,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
WHERE ${notLocked}
  AND EXISTS (SELECT 1 FROM public.race_uci_stages h WHERE h.id=$1)`,
          params: [
            stageRef, RACE_ID, eventId, rank, s(r.rankText), s(r.bib), individualBib && !preserveUciIdentity ? null : s(r.riderDisplay),
            individualBib ? null : s(r.teamId), s(r.resultValue), s(r.timeText), s(r.gapText), nInt(r.points), s(r.irm), sortOrder,
            s(r.teamName), s(r.teamCode), s(r.uciProfileId), s(r.uciId),
          ],
        });

      });
      plan.push({
        note: 'Estado de publicación y métricas de la clasificación',
        deferUntilCommit: true,
        text: noDelete
          ? `SELECT public.record_result_observation(x.id,$2::jsonb) FROM (${targetSql}) x`
          : 'SELECT public.record_result_observation($1,$2::jsonb)',
        params: [stageRef, JSON.stringify(resultObservation(data, st, cl, SOURCE))],
      });
    }
  }

  // Si el feed solo trae clasificaciones parciales, tampoco se actualiza el
  // enlace: así no queda una falsa sincronización sin resultados válidos.
  if (nStages > 0 && linkStatement) plan.unshift(linkStatement);
  if (nStages > 0 && isPlaceholder) log('  ↳ placeholder sin fuente declarada: race_uci_links no se crea ni se modifica');
  if (isProgressiveResultSource(data.source || SOURCE)) {
    const scopes = stages.filter(st => shouldIncludeStage(n(st.stageNumber),!!st.isFinalClassification,onlyStage,includeFinal,Math.max(0,n(st.sectorIndex)||0),onlySectorIndex))
      .map(st => ({stageNumber:n(st.stageNumber),sectorIndex:Math.max(0,n(st.sectorIndex)||0)}));
    plan.unshift({
      note:'Interrumpir la estabilidad de clasificaciones ausentes o rechazadas', publicationInvalidation:true,
      text:'SELECT public.invalidate_missing_result_observations($1,$2,$3::jsonb,$4::bigint[])',
      params:[RACE_ID,data.source || SOURCE,JSON.stringify(scopes),[...acceptedEventIds]],
    });
  }
  return { plan, competitionId, nStages, nResults, nSkipped, nRejected, nNew, acceptedEventIds };
}

// ── serializar un statement parametrizado a SQL literal (modo --emit-sql) ────
function lit(v) {
  if (v == null) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (Array.isArray(v)) return arrayLiteral(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

function isDirectoryDocument(data) {
  return data?.provider === UCI_DIRECTORY_PROVIDER;
}

// Directorio de competiciones UCI: sus filas no traen dorsal y sí el perfil UCI
// (`sourceUciProfileId`, de riderRef). Se enlazan por `uciProfileId` antes del
// fallback por nombre, solo si la ficha es única. Las filas con dorsal no se
// tocan: siguen resolviéndose únicamente contra la startlist.
function profileResolveSql(gender) {
  const tables = gender === 'male' ? ['riders_men'] : gender === 'female' ? ['riders_women'] : ['riders_men', 'riders_women'];
  return `WITH fichas AS (
  ${tables.map((table) => `SELECT id, "uciProfileId" FROM public.${table} WHERE "uciProfileId" IS NOT NULL`).join('\n  UNION ALL\n  ')}
), unicas AS (
  SELECT "uciProfileId", min(id) AS id FROM fichas GROUP BY "uciProfileId" HAVING count(*) = 1
)
UPDATE public.race_uci_results r
   SET "globalRiderId" = u.id
  FROM public.race_uci_stages st, unicas u
 WHERE st.id = r."stageRef" AND st."isTeamEvent" = false
   AND r."raceId" = $1
   AND r."globalRiderId" IS NULL
   AND (r.bib IS NULL OR r.bib !~ '^[0-9]+$')
   AND r."sourceUciProfileId" = u."uciProfileId"`;
}

export function nameResolveWithStartlistAuthoritySql(raceId, gender, ridersJson, { includeBib = false } = {}) {
  const unresolvedGuard = includeBib
    ? ''
    : "\n    AND (r.bib IS NULL OR r.bib !~ '^[0-9]+$')";
  return `SELECT public.resolve_uci_results_by_name(${lit(raceId)},${lit(gender)},${lit(ridersJson)}::jsonb)
WHERE EXISTS (
  SELECT 1 FROM public.race_uci_results r
  JOIN public.race_uci_stages s ON s.id=r."stageRef"
  WHERE r."raceId"=${lit(raceId)} AND s."isTeamEvent"=false
    AND r."globalRiderId" IS NULL${unresolvedGuard}
);

-- la startlist oficial prevalece siempre sobre el fallback por nombre
SELECT public.resolve_uci_results(${lit(raceId)});`;
}
function toSQL({ text, params }) {
  // Reemplaza $N por el literal correspondiente. $N de 2 dígitos primero para no romper $1 vs $11.
  return text.replace(/\$(\d+)/g, (_, d) => lit(params[Number(d) - 1]));
}

// Filas de una clasificación en una sola sentencia para --emit-sql. Mantiene
// columnas, valores y guardas del INSERT por fila (params de buildPlan): una
// columna constante se emite como literal y el resto como array por columna.
// Reduce el SQL a una fracción para pasarlo por el conector MCP.
const RESULT_ROW_TYPES = ['text', 'text', 'int', 'int', 'text', 'text', 'text', 'text', 'text',
  'text', 'text', 'int', 'text', 'int', 'text', 'text', 'text', 'text'];
function arrayLiteral(values) {
  const items = values.map((value) => {
    if (value == null) return 'NULL';
    const text = String(value);
    return /^[A-Za-z0-9:+._-]+$/.test(text) && text.toUpperCase() !== 'NULL'
      ? text : `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  });
  return lit(`{${items.join(',')}}`);
}
// Columnas de los params de cada fila (orden de RESULT_ROW_TYPES).
const RESULT_ROW_COLUMNS = ['stageRef', 'raceId', 'eventId', 'rank', 'rankText', 'bib', 'riderDisplay',
  'teamId', 'resultValue', 'timeText', 'gapText', 'points', 'irm', 'sortOrder',
  'sourceTeamName', 'sourceTeamCode', 'sourceUciProfileId', 'sourceUciLicense'];
function resultRowValues(statements, types = RESULT_ROW_TYPES) {
  const stageRef = statements[0].params[0];
  if (statements.some((st) => !st.resultRow || st.params[0] !== stageRef)) {
    throw new Error('compactResultRowsSql requiere filas de una sola clasificación');
  }
  const arrays = [];
  const values = types.map((type, i) => {
    const column = statements.map((st) => st.params[i]);
    if (column.every((value) => value === column[0])) return `${lit(column[0])}::${type}`;
    arrays.push(`${arrayLiteral(column)}::${type}[]`);
    return `u.c${arrays.length}`;
  });
  const alias = arrays.map((_, i) => `c${i + 1}`).join(',');
  const from = arrays.length ? `unnest(${arrays.join(',')}) AS u(${alias})` : `generate_series(1, ${statements.length})`;
  return { stageRef, values, from };
}
export function compactResultRowsSql(statements) {
  const { stageRef, values, from } = resultRowValues(statements);
  values.splice(7, 0, 'NULL');
  const notLocked = `NOT EXISTS (SELECT 1 FROM public.race_uci_stages s WHERE s.id=${lit(stageRef)} AND s."lockedAt" IS NOT NULL)`;
  return `INSERT INTO public.race_uci_results
  ("stageRef","raceId","eventId",rank,"rankText",bib,"riderDisplay",
   "globalRiderId","teamId","resultValue","timeText","gapText",points,irm,"sortOrder",
   "sourceTeamName","sourceTeamCode","sourceUciProfileId","sourceUciLicense")
SELECT ${values.join(',')}
FROM ${from}
WHERE ${notLocked}
  AND EXISTS (SELECT 1 FROM public.race_uci_stages h WHERE h.id=${lit(stageRef)})`;
}

// Carga sin borrado (--no-delete). Cada fila se identifica por su dorsal y, sin
// dorsal (clasificaciones por equipos, documentos sin dorsal), por su puesto.
// resultRowKeySql aplica la misma regla a las filas guardadas.
const resultRowKey = (bib, rank) => (bib != null ? `b:${bib}` : rank != null ? `r:${rank}` : null);
const resultRowKeySql = (alias) =>
  `CASE WHEN NULLIF(${alias}.bib,'') IS NOT NULL THEN 'b:'||${alias}.bib WHEN ${alias}.rank IS NOT NULL THEN 'r:'||${alias}.rank END`;

// Claves de las filas del contrato. Una fila sin dorsal ni puesto, o dos filas con
// la misma clave, no se pueden reconciliar sin borrar: se rechaza al generar.
// fallbacks: clave de puesto de cada fila con dorsal que ocupa ese puesto en
// exclusiva; permite completar una fila guardada sin dorsal (ganador tecleado
// en el panel) en lugar de abortar.
export function noDeleteRowKeys(rows, label = '') {
  const keys = rows.map((r) => resultRowKey(s(r.bib), n(r.rank)));
  const seen = new Set();
  keys.forEach((key, i) => {
    if (key == null) throw new Error(`--no-delete: la fila ${i + 1} de ${label} no tiene dorsal ni puesto; requiere la carga con borrado`);
    if (seen.has(key)) throw new Error(`--no-delete: ${label} repite ${key.startsWith('b:') ? 'el dorsal' : 'el puesto sin dorsal'} ${key.slice(2)}; requiere la carga con borrado`);
    seen.add(key);
  });
  const rankCount = new Map();
  for (const r of rows) if (n(r.rank) != null) rankCount.set(n(r.rank), (rankCount.get(n(r.rank)) || 0) + 1);
  const fallbacks = rows.map((r) => (s(r.bib) != null && rankCount.get(n(r.rank)) === 1 ? `r:${n(r.rank)}` : null));
  return { keys, fallbacks };
}

// Emparejamiento de las filas guardadas de la cabecera destino (g) con las del
// contrato (c: clave k y respaldo kr). Una guardada casa por su clave; sin
// dorsal, también por el puesto de una fila del contrato cuyo dorsal no está
// guardado. m = pares (fila guardada, clave del contrato). La comprobación
// previa y la reconciliación usan la misma regla.
function storedRowMatchCtes(targetSql, contractSql) {
  return `g AS (SELECT r.id, ${resultRowKeySql('r')} AS k FROM public.race_uci_results r
    JOIN (${targetSql}) x ON x.id = r."stageRef" WHERE x."lockedAt" IS NULL),
  c AS (${contractSql}),
  m AS (SELECT g.id, c.k FROM g JOIN c ON g.k = c.k
    UNION ALL
    SELECT g.id, c.k FROM g JOIN c ON g.k = c.kr WHERE NOT EXISTS (SELECT 1 FROM g o WHERE o.k = c.k))`;
}

// Filas de una clasificación sin borrado: UPDATE de las guardadas emparejadas e
// INSERT de las demás, sobre la cabecera destino (propia o gemela reutilizada),
// sin tocar una bloqueada. La identidad enlazada se conserva si la fila sigue
// siendo el mismo corredor o equipo; si no, queda a NULL como en un reemplazo y
// la resuelven resolve_uci_results y el enlace de equipos.
function reconcileResultRowsSql(statements, targetSql) {
  const keyed = statements.map((st) => ({ ...st, params: [...st.params, st.rowKey, st.rowFallbackKey] }));
  const { values, from } = resultRowValues(keyed, [...RESULT_ROW_TYPES, 'text', 'text']);
  const names = [...RESULT_ROW_COLUMNS, 'k', 'kr'];
  const columns = RESULT_ROW_COLUMNS.filter((c) => c !== 'stageRef' && c !== 'eventId');
  const source = names
    .map((c, i) => (c === 'stageRef' || c === 'eventId' ? null : `${values[i]} AS "${c}"`)).filter(Boolean).join(',');
  const same = `r.bib IS NOT DISTINCT FROM v.bib AND (NULLIF(v.bib,'') IS NOT NULL
      OR (r."riderDisplay" IS NOT DISTINCT FROM v."riderDisplay" AND r."sourceTeamName" IS NOT DISTINCT FROM v."sourceTeamName"))`;
  const updated = columns.filter((c) => c !== 'raceId' && c !== 'teamId').map((c) => `"${c}"=v."${c}"`).join(', ');
  return `WITH t AS (SELECT id, "eventId" FROM (${targetSql}) x WHERE x."lockedAt" IS NULL),
  v AS (SELECT ${source} FROM ${from}),
  ${storedRowMatchCtes(targetSql, 'SELECT k, kr FROM v')},
  actualizadas AS (
    UPDATE public.race_uci_results r SET "eventId"=t."eventId", ${updated},
      "globalRiderId"=CASE WHEN ${same} THEN r."globalRiderId" END,
      "teamId"=CASE WHEN ${same} THEN COALESCE(v."teamId", r."teamId") ELSE v."teamId" END
    FROM m JOIN v ON v.k = m.k, t
    WHERE r.id = m.id
  )
INSERT INTO public.race_uci_results
  ("stageRef","eventId","globalRiderId",${columns.map((c) => `"${c}"`).join(',')})
SELECT t.id, t."eventId", NULL, ${columns.map((c) => `v."${c}"`).join(', ')}
FROM t, v
WHERE NOT EXISTS (SELECT 1 FROM m WHERE m.k = v.k)`;
}

// Las clasificaciones por equipos no llevan dorsal y, por tanto, no pueden pasar
// por resolve_uci_results. Se enlazan contra la startlist de ESTA carrera usando
// el nombre canónico del equipo y sus aliases. Esto conserva el vínculo tras cada
// re-volcado (las filas se reemplazan por completo en cada pasada).
// El contrato manual guarda teamName en sourceTeamName; riderDisplay se conserva
// como fallback para volcados antiguos y adaptadores que todavía lo utilicen.
//
// Las fuentes no dan el nombre a secas: lo envuelven en el código UCI y el país
// ("NDT - NSN DEVELOPMENT TEAM (SUI)"). Comparar en crudo no casaba NUNCA, así que
// se despieza el envoltorio y se comparan solo los alfanuméricos en minúscula, que
// absorbe las diferencias de puntuación entre fuente y ficha ("Anicolor / Campicarn"
// vs "ANICOLOR/CAMPICARN"). Los sufijos genéricos que algunas fuentes añaden
// ("... CYCLING TEAM") se recortan como último intento, nunca antes de probar el
// nombre completo: "UAE Development Team" es una ficha distinta de "UAE Development".
//
// El recorte del código UCI asume que solo el envoltorio lleva " - " espaciado. Hay
// fichas cuyo nombre real también lo lleva ("FNIX - SCOM - Hengxiang Cycling Team"),
// y el recorte se comía "FNIX - ". Por eso se conserva `core_raw` (nombre sin tocar,
// solo sin el país) y se prueba contra él cuando falla el recorte; la igualdad por
// nombre exacto y por nombre crudo se ordena antes que el recorte de sufijo. La
// startlist de la carrera entra como candidata por su propio `teamName`, que es la
// forma publicada en el alta y ya está enlazada a su `teamId`.
//
// Si ningún nombre casa (PDFs que recortan o abrevian: "MEGASUPER WILD PROTEING"),
// se recurre a los dorsales: el mismo `sourceTeamName` en las filas individuales
// de la carrera enlaza con su equipo de startlist cuando todos esos dorsales
// pertenecen a un único equipo. El enlace por nombre conserva la prioridad.
function linkTeamResultRowsSql(raceId) {
  return `WITH src AS (
  SELECT r.id,
         COALESCE(public.fold_team_name(
           regexp_replace(
             regexp_replace(COALESCE(NULLIF(btrim(r."sourceTeamName"), ''), r."riderDisplay"), '^\\s*[A-Z0-9]{2,4}\\s+-\\s+', ''),
             '\\s*\\([A-Za-z]{3}\\)\\s*$', '')), '') AS core,
         COALESCE(public.fold_team_name(
           regexp_replace(COALESCE(NULLIF(btrim(r."sourceTeamName"), ''), r."riderDisplay"),
             '\\s*\\([A-Za-z]{3}\\)\\s*$', '')), '') AS core_raw
  FROM public.race_uci_results r
  JOIN public.race_uci_stages s ON s.id = r."stageRef"
  WHERE r."raceId" = ${lit(raceId)}
    AND s."classKind" = 'teams'
    AND COALESCE(NULLIF(btrim(r."sourceTeamName"), ''), r."riderDisplay") IS NOT NULL
), cand AS (
  SELECT st."teamId",
         st."sortOrder",
         st.id AS st_id,
         COALESCE(public.fold_team_name(btrim(alias.name)), '') AS core
  FROM public.startlist_teams st
  JOIN public.teams t ON t.id = st."teamId"
  CROSS JOIN LATERAL unnest(string_to_array(
    COALESCE(st."teamName", '') || E'\\n' || t.name || E'\\n' || COALESCE(t."nameAliases", ''), E'\\n'
  )) AS alias(name)
  WHERE st."raceId" = ${lit(raceId)}
    AND btrim(alias.name) <> ''
), bib_cand AS (
  SELECT public.fold_team_name(btrim(r."sourceTeamName")) AS core,
         min(st."teamId") AS "teamId"
  FROM public.race_uci_results r
  JOIN public.race_uci_stages s ON s.id = r."stageRef"
  JOIN public.startlist_riders sr ON sr."raceId" = r."raceId" AND sr.dorsal::text = r.bib
  JOIN public.startlist_teams st ON st.id = sr."teamId"
  WHERE r."raceId" = ${lit(raceId)}
    AND s."classKind" <> 'teams'
    AND btrim(COALESCE(r."sourceTeamName", '')) <> ''
    AND st."teamId" IS NOT NULL
  GROUP BY 1
  HAVING count(DISTINCT st."teamId") = 1
), matches AS (
  SELECT id, "teamId",
         row_number() OVER (
           PARTITION BY id
           ORDER BY by_bib, core_hit DESC, exact_hit DESC, "sortOrder", st_id
         ) AS rn
  FROM (
    SELECT src.id, cand."teamId", false AS by_bib, cand.core_hit, cand.exact_hit, cand."sortOrder", cand.st_id
    FROM src
    JOIN LATERAL (
      SELECT c."teamId", c."sortOrder", c.st_id,
             (c.core = src.core) AS core_hit,
             (c.core = src.core OR c.core = src.core_raw) AS exact_hit
      FROM cand c
      WHERE c.core = src.core
         OR c.core = src.core_raw
         OR regexp_replace(c.core, '(cyclingteam|team)$', '')
            = regexp_replace(src.core, '(cyclingteam|team)$', '')
    ) cand ON TRUE
    UNION ALL
    SELECT src.id, b."teamId", true, false, false, NULL, NULL
    FROM src
    JOIN bib_cand b ON b.core <> '' AND b.core IN (src.core, src.core_raw)
  ) hits
)
UPDATE public.race_uci_results r
SET "teamId" = m."teamId"
FROM matches m
WHERE r.id = m.id
  AND m.rn = 1
  AND r."teamId" IS DISTINCT FROM m."teamId"`;
}

// ── carga del .env (solo DATABASE_URL; sin dependencias) ─────────────────────
function loadEnv() {
  if (!existsSync('.env')) return {};
  return Object.fromEntries(
    readFileSync('.env', 'utf8').split('\n')
      .filter((l) => l && !l.startsWith('#') && l.includes('='))
      .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }),
  );
}

async function main() {
  if (!IN) { log('FATAL: falta --in <ruta-json-del-fetcher>'); process.exit(1); }
  if (!RACE_ID) { log('FATAL: falta --race-id <raceId nuestro>'); process.exit(1); }
  if (ONLY_SECTOR_INDEX != null && (ONLY_STAGE == null || !Number.isInteger(ONLY_SECTOR_INDEX) || ONLY_SECTOR_INDEX < 0)) {
    log('FATAL: --only-sector-index requiere --only-stage y un entero >= 0'); process.exit(1);
  }

  let data = JSON.parse(readFileSync(IN, 'utf8'));
  if (data.raceId != null && String(data.raceId).trim() !== RACE_ID) throw new Error('El raceId del documento no coincide con --race-id.');
  const inputContract = getArg('input-contract', SOURCE === 'pdf' ? 'manual' : null);
  if (inputContract) {
    const startlistPath = getArg('startlist');
    const prepared = prepareResultsImport(data, { expectedRaceId: RACE_ID, inputContract,
      startlist: startlistPath ? JSON.parse(readFileSync(startlistPath, 'utf8')) : null,
      emptyMeansDitto: hasFlag('empty-means-ditto'),
      allowNonMonotonicGaps: hasFlag('allow-nonmonotonic-gaps'), allowBibless: hasFlag('allow-bibless'),
      allowPointless: hasFlag('allow-pointless'), allowGaplessTeams: hasFlag('allow-gapless-teams'),
      allowWinnerWithoutTime: hasFlag('allow-winner-without-time'),
    });
    const reportPath = getArg('preflight-report');
    if (reportPath) writeFileSync(reportPath, JSON.stringify(prepared.report, null, 2) + '\n');
    if (!prepared.report.ok) throw new Error('Preflight bloqueado: ' + prepared.report.errors.map(e => `${e.path}: ${e.message}`).join(' · '));
    data = prepared.document;
  }

  if (NO_DELETE && APPLY) { log('FATAL: --no-delete solo se admite en modo SQL (sin --apply)'); process.exit(1); }
  if (!APPLY) {
    const { plan, competitionId, nStages, nResults, nRejected, acceptedEventIds } = buildPlan(data);
    // ── modo SQL ──
    const out = [
      '-- ════════════════════════════════════════════════════════════════',
      `-- UPSERT resultados UCI — competitionId ${competitionId} → raceId ${RACE_ID}`,
      `-- Generado por results-upsert.mjs desde ${IN}`,
      `-- fetchedAt del fetcher: ${data.fetchedAt || '?'}`,
      '-- Idempotente: re-aplicar re-sincroniza al estado actual de la UCI.',
      ...(NO_DELETE ? ['-- Carga sin borrado ni control de transacción: una sola consulta atómica.'] : []),
      '-- ════════════════════════════════════════════════════════════════',
      ...(NO_DELETE ? [] : ['BEGIN;']),
      '',
    ];
    const immediate = plan.filter((statement) => !statement.deferUntilCommit);
    for (let i = 0; i < immediate.length; i++) {
      const st = immediate[i];
      if (st.resultRow) {
        let end = i + 1;
        while (end < immediate.length && immediate[end].resultRow && immediate[end].params[0] === st.params[0]) end++;
        const group = immediate.slice(i, end);
        out.push((NO_DELETE ? reconcileResultRowsSql(group, st.targetSql) : compactResultRowsSql(group)) + ';');
        i = end - 1;
        continue;
      }
      if (st.note) out.push(`-- ${st.note}`);
      out.push(toSQL(st) + ';');
    }
    // Fase 3: enlazar globalRiderId por dorsal contra la startlist (mismo TX).
    if (nStages > 0) {
      out.push('', '-- enlazar riders por dorsal (Fase 3)');
      out.push(`SELECT public.resolve_uci_results(${lit(RACE_ID)});`);
      if (isDirectoryDocument(data)) {
        out.push('', '-- directorio UCI: enlazar por uciProfileId las filas sin dorsal');
        out.push(toSQL({ text: profileResolveSql(GENDER), params: [RACE_ID] }) + ';');
        out.push('-- las clasificaciones con gemela oficial de DataRide (eventId > 0) no se insertan');
      }
      out.push('', '-- enlazar equipos de sus clasificaciones contra la startlist');
      out.push(linkTeamResultRowsSql(RACE_ID) + ';');
    }
    // Fase 6: enlazar por nombre + crear fichas que falten, solo para las filas
    // que el enlace por dorsal no haya resuelto. El modo --apply ya usa ese guard;
    // mantenerlo también al emitir SQL evita que una variante ortográfica de la
    // fuente cree una ficha duplicada sobre una startlist completa.
    if (GENDER && nStages > 0) {
      const includeUciBibRows = data.source === 'uci'
        && (SEED_STARTLIST || RESOLVE_BIBS_BY_NAME);
      const ridersJson = JSON.stringify(extractRidersForNameResolve(
        data, acceptedEventIds, { includeBib: includeUciBibRows },
      ));
      out.push('', '-- enlazar riders por nombre + crear fichas faltantes (Fase 6)');
      out.push(nameResolveWithStartlistAuthoritySql(
        RACE_ID, GENDER, ridersJson, { includeBib: includeUciBibRows },
      ));
      if (includeUciBibRows) {
        out.push('', '-- sembrar startlist desde el payload oficial de DataRide');
        out.push(`SELECT public.resolve_uci_startlist(${lit(RACE_ID)},${lit(GENDER)},${lit(ridersJson)}::jsonb);`);
      }
    }
    for (const st of plan.filter((statement) => statement.deferUntilCommit)) {
      if (st.note) out.push('', `-- ${st.note}`);
      out.push(toSQL(st) + ';');
    }
    if (CLEAR_LAST_SYNCED && acceptedEventIds.size > 0) {
      const evIds = [...acceptedEventIds].filter((id) => id != null);
      if (evIds.length > 0) {
        out.push('', '-- carga manual: ocultar «Última actualización» en cabeceras volcadas');
        out.push(`UPDATE public.race_uci_stages SET "lastSyncedAt" = NULL WHERE "raceId" = ${lit(RACE_ID)} AND "eventId" IN (${evIds.join(', ')});`);
      }
    }
    if (!NO_DELETE) out.push('', 'COMMIT;');
    out.push('', `-- Resumen: ${nStages} clasificaciones, ${nResults} filas.`);
    if (nRejected) out.push(`-- Omitidas por no tener rank=1 válido sin IRM: ${nRejected}.`);
    const sql = out.join('\n');
    // El conector MCP retiene cualquier consulta que contenga la palabra, también
    // en comentarios o valores (p. ej. la ruta de --in).
    if (NO_DELETE && /delete/i.test(sql)) throw new Error('--no-delete: el SQL generado contiene «delete» (revisar la ruta de --in o los valores del contrato)');
    if (OUT_SQL === '-') process.stdout.write(sql + '\n');
    else { mkdirSync(dirname(OUT_SQL), { recursive: true }); writeFileSync(OUT_SQL, sql); log(`✅ ${nStages} clasificaciones, ${nResults} filas → ${OUT_SQL}`); }
    return;
  }

  // ── modo apply ──
  const env = { ...loadEnv(), ...process.env };
  const url = databaseUrl(env);
  if (!url) { log('FATAL: --apply necesita DATABASE_URL (en .env o entorno)'); process.exit(1); }
  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString: url, ssl: postgresSsl(url), ...PG_CONNECTION_LIMITS });
  await client.connect();

  // --skip-existing: averiguar qué clasificaciones (eventId) ya están volcadas para
  // OMITIRLAS del plan. Solo las que tengan filas (rowCount>0): una cabecera con 0
  // filas es un ∅-guard previo que SÍ queremos reintentar. Con --skip-existing-after-min
  // (Tissot) solo se omiten las volcadas hace más de N minutos — reloj = race_uci_links
  // ."lastSyncedAt" (lo pone now() en cada volcado de la carrera); las recién volcadas
  // se re-vuelcan para recoger las correcciones que Tissot publica en la 1ª hora. Si el
  // link aún no tiene lastSyncedAt (raro), NO se omite (se re-vuelca, conservador).
  // Las BLOQUEADAS (lockedAt) también se omiten: están congeladas a propósito → re-volcar
  // no las tocaría igualmente (las guardas del plan lo impiden).
  let skipEventIds = null;
  // presentEventIds = TODOS los eventId ya volcados con filas (sin filtro de tiempo).
  // Sirve para contar cuántas clasificaciones del fetch son REALMENTE nuevas (nNew):
  // el cron usa esa señal para regenerar og-pages/sitemap solo si hay contenido nuevo,
  // no por un re-volcado de datos sobre páginas que ya existían.
  let presentEventIds = null;
  // officialLogicalKeys = claves lógicas (stageNumber|sectorIndex|classKind|scope) ya cubiertas por
  // la fuente OFICIAL (eventId > 0, DataRide). El guard híbrido las usa para omitir una
  // clasificación ENTRANTE sintética (Domtel/Tissot/…) cuya gemela ya publicó DataRide.
  let officialLogicalKeys = null;
  {
    const { rows: pr } = await client.query(
      `SELECT "eventId", "raceDayId", "stageNumber", "classKind", scope FROM public.race_uci_stages
        WHERE "raceId" = $1 AND COALESCE("rowCount",0) > 0`,
      [RACE_ID],
    );
    const { rows: raceDays } = await client.query(
      `SELECT id, "stageNumber",
              row_number() OVER (
                PARTITION BY "stageNumber"
                ORDER BY "neutralStartTimeUtc" ASC NULLS LAST, id ASC
              ) - 1 AS "sectorIndex"
         FROM public.race_days
        WHERE "raceId" = $1 AND "stageNumber" IS NOT NULL`,
      [RACE_ID],
    );
    const sectorByDayId = new Map(raceDays.map((d) => [d.id, Number(d.sectorIndex)]));
    presentEventIds = new Set(pr.map((r) => Number(r.eventId)));
    officialLogicalKeys = new Set(
      pr.filter((r) => Number(r.eventId) > 0)
        .map((r) => `${r.stageNumber == null ? 'null' : Number(r.stageNumber)}|${r.stageNumber == null ? 'final' : (sectorByDayId.get(r.raceDayId) ?? 0)}|${r.classKind}|${r.scope}`),
    );
  }
  if (SKIP_EXISTING) {
    const afterClause = (SKIP_EXISTING_AFTER_MIN != null)
      ? `AND l."lastSyncedAt" IS NOT NULL AND l."lastSyncedAt" < now() - ($2 || ' minutes')::interval`
      : '';
    const params = [RACE_ID];
    if (SKIP_EXISTING_AFTER_MIN != null) params.push(String(SKIP_EXISTING_AFTER_MIN));
    // Se compara por eventId EXACTO (estable por clasificación; positivo en UCI,
    // negativo sintético en Tissot — ambos válidos como clave). No se filtra por
    // signo: la coincidencia exacta con una fila entrante ya es la señal. Las
    // gemelas PDF (eventId negativo distinto) no coinciden → no se omiten, y su
    // purga la sigue haciendo el plan. El cron nunca llama aquí con source='pdf'
    // (las salta antes), así que un negativo presente es Tissot legítimo.
    const { rows } = await client.query(
      `SELECT s."eventId"
         FROM public.race_uci_stages s
         LEFT JOIN public.race_uci_links l ON l."raceId" = s."raceId"
        WHERE s."raceId" = $1 AND COALESCE(s."rowCount",0) > 0
          ${afterClause}`,
      params,
    );
    skipEventIds = new Set(rows.map((r) => Number(r.eventId)));
  }

  const { plan, competitionId, nStages, nResults, nSkipped, nRejected, nNew, acceptedEventIds } = buildPlan(data, skipEventIds, presentEventIds, officialLogicalKeys);
  if (nStages === 0) {
    for (const statement of plan.filter(s => s.publicationInvalidation)) await client.query(statement.text,statement.params);
    // No se modifican resultados ni identidades. Una respuesta rechazada puede
    // interrumpir la estabilidad de una clasificación progresiva conservada.
    // EXIT 2 = "sin resultados nuevos": el cron lo distingue del 0 para
    // NO regenerar og-pages/sitemap en balde cuando no hubo resultados nuevos.
    await client.end().catch(() => {});
    const reasons = [];
    if (nSkipped) reasons.push(`${nSkipped} ya volcadas`);
    if (nRejected) reasons.push(`${nRejected} sin rank=1 válido sin IRM`);
    log(`✅ sin cambios: ${reasons.join('; ') || 'ninguna clasificación válida'}${SKIP_EXISTING ? ' (--skip-existing)' : ''}`);
    process.exit(2);
  }
  try {
    await client.query('BEGIN');
    for (const st of plan) {
      if (!st.deferUntilCommit) await client.query(st.text, st.params);
    }

    // --fill-dnf-from-startlist: marca como DNF (por diferencia) los dorsales de la
    // startlist curada ausentes de cada clasificación de ETAPA recién volcada. Para
    // fuentes que no publican los abandonos (manual_timing). Va ANTES de resolve_uci_results
    // para que los DNF también se enlacen por dorsal. Respeta el lock del panel.
    let dnfFilled = 0;
    if (FILL_DNF) {
      for (const stg of (data.stages || [])) {
        for (const cl of (stg.classifications || [])) {
          if (!acceptedEventIds.has(n(cl.eventId))) continue;
          if (cl.classKind !== 'stage') continue;          // solo la orden de llegada
          const stageRef = `ru_${cl.eventId}`;
          const r = await client.query(
            `INSERT INTO public.race_uci_results
               ("stageRef","raceId","eventId",rank,"rankText",bib,"riderDisplay",
                "globalRiderId","resultValue","timeText","gapText",points,irm,"sortOrder")
             SELECT $1,$2,$3,NULL,'DNF',sr.dorsal::text,
                    COALESCE(NULLIF(trim(concat_ws(' ', upper(sr."lastName"), sr."firstName")), ''), '#' || sr.dorsal::text),
                    sr."globalRiderId",
                    NULL,NULL,NULL,NULL,'DNF',
                    10000 + row_number() OVER (ORDER BY (sr.dorsal)::int)
               FROM public.startlist_riders_resolved sr
              WHERE sr."raceId"=$2 AND sr.dorsal IS NOT NULL
                AND sr.dorsal::text NOT IN (
                  SELECT bib FROM public.race_uci_results
                   WHERE "stageRef"=$1 AND bib IS NOT NULL)
                AND NOT EXISTS (SELECT 1 FROM public.race_uci_stages s
                                 WHERE s.id=$1 AND s."lockedAt" IS NOT NULL)`,
            [stageRef, RACE_ID, cl.eventId],
          );
          dnfFilled += r.rowCount || 0;
          if (r.rowCount > 0) {
            // actualizar rowCount de la cabecera para incluir los DNF
            await client.query(
              `UPDATE public.race_uci_stages SET "rowCount"=(
                 SELECT count(*) FROM public.race_uci_results WHERE "stageRef"=$1)
               WHERE id=$1 AND "lockedAt" IS NULL`, [stageRef]);
          }
        }
      }
    }

    // --irm-override DORSAL:CODIGO: corrige el IRM de un dorsal en la clasif. de ETAPA
    // (p. ej. un derivado DNF que en realidad es DNS/OTL). Tras los DNF, pisa el genérico.
    // Solo sobre filas que YA son IRM (no toca a un corredor clasificado). Respeta el lock.
    let irmOverridden = 0;
    if (IRM_OVERRIDES.size) {
      for (const stg of (data.stages || [])) {
        for (const cl of (stg.classifications || [])) {
          if (!acceptedEventIds.has(n(cl.eventId))) continue;
          if (cl.classKind !== 'stage') continue;
          const stageRef = `ru_${cl.eventId}`;
          for (const [bib, code] of IRM_OVERRIDES) {
            const r = await client.query(
              `UPDATE public.race_uci_results
                  SET irm=$3, "rankText"=$3
                WHERE "stageRef"=$1 AND bib=$2 AND irm IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM public.race_uci_stages s
                                   WHERE s.id=$1 AND s."lockedAt" IS NOT NULL)`,
              [stageRef, String(bib), code]);
            irmOverridden += r.rowCount || 0;
          }
        }
      }
    }

    // Fase 3: enlazar globalRiderId por dorsal contra la startlist curada.
    // Dentro de la misma transacción → upsert + enlace son atómicos.
    const rr = await client.query('SELECT matched, unresolved FROM public.resolve_uci_results($1)', [RACE_ID]);
    let { matched = 0, unresolved = 0 } = rr.rows[0] || {};
    let byProfile = 0;
    if (isDirectoryDocument(data)) {
      byProfile = (await client.query(profileResolveSql(GENDER), [RACE_ID])).rowCount || 0;
      matched += byProfile; unresolved = Math.max(0, unresolved - byProfile);
    }
    await client.query(linkTeamResultRowsSql(RACE_ID));
    // Fase 6: si quedaron filas sin enlazar (carrera sin startlist) y se pasó --gender,
    // resolver por NOMBRE desde el propio resultado UCI, creando la ficha que falte.
    let created = 0;
    const includeUciBibRows = data.source === 'uci'
      && (SEED_STARTLIST || RESOLVE_BIBS_BY_NAME);
    const ridersJson = JSON.stringify(extractRidersForNameResolve(
      data, acceptedEventIds, { includeBib: includeUciBibRows },
    ));
    if (GENDER && unresolved > 0) {
      const rn = await client.query(
        'SELECT matched, created, unresolved FROM public.resolve_uci_results_by_name($1,$2,$3::jsonb)',
        [RACE_ID, GENDER, ridersJson],
      );
      ({ matched = matched, created = 0, unresolved = unresolved } = rn.rows[0] || {});
      // El fallback por nombre puede recibir grafías abreviadas o cortadas de la
      // fuente. Reaplicar el dorsal garantiza que una startlist oficial siempre
      // conserve la identidad canónica, incluso en lotes parcialmente resueltos.
      const authoritative = await client.query(
        'SELECT matched, unresolved FROM public.resolve_uci_results($1)',
        [RACE_ID],
      );
      ({ matched = matched, unresolved = unresolved } = authoritative.rows[0] || {});
      const finalResolution = await client.query(
        `SELECT count(*) FILTER (WHERE r."globalRiderId" IS NOT NULL)::int AS matched,
                count(*) FILTER (WHERE r."globalRiderId" IS NULL)::int AS unresolved
           FROM public.race_uci_results r
           JOIN public.race_uci_stages s ON s.id=r."stageRef"
          WHERE r."raceId"=$1 AND s."isTeamEvent"=false`,
        [RACE_ID],
      );
      ({ matched = matched, unresolved = unresolved } = finalResolution.rows[0] || {});
    }
    // Fase 6: sembrar la startlist desde el volcado UCI (solo si --seed-startlist y --gender).
    // El cron lo activa SOLO para carreras sin startlist curada (no pisa la del panel).
    // Lee globalRiderId de race_uci_results (ya resuelto arriba) → nombre bonito + bandera + equipo en la web.
    let slInfo = null;
    if (SEED_STARTLIST && GENDER) {
      // Solo DataRide autoriza ampliar el conjunto a filas con dorsal. El resto de
      // fetchers conserva el contrato anterior (excepciones sin dorsal únicamente).
      const startlistJson = data.source === 'uci'
        ? JSON.stringify(extractRidersForNameResolve(data, acceptedEventIds, { includeBib: true }))
        : ridersJson;
      const rs = await client.query(
        'SELECT teams_seeded, riders_seeded, teams_matched, teams_unmatched FROM public.resolve_uci_startlist($1,$2,$3::jsonb)',
        [RACE_ID, GENDER, startlistJson],
      );
      slInfo = rs.rows[0] || null;
    }
    // Este upsert toma un lock de fila sobre race_uci_links. Ejecutarlo al final
    // conserva la atomicidad del volcado sin bloquear el panel durante el trabajo
    // pesado de clasificaciones y resolución de corredores.
    for (const st of plan) {
      if (st.deferUntilCommit) await client.query(st.text, st.params);
    }
    if (CLEAR_LAST_SYNCED && acceptedEventIds.size > 0) {
      const evIds = [...acceptedEventIds].filter((id) => id != null);
      if (evIds.length > 0) {
        await client.query(
          'UPDATE public.race_uci_stages SET "lastSyncedAt" = NULL WHERE "raceId" = $1 AND "eventId" = ANY($2::bigint[])',
          [RACE_ID, evIds],
        );
      }
    }
    await client.query('COMMIT');
    log(`✅ aplicado: ${nStages} clasificaciones, ${nResults} filas (competition ${competitionId} → ${RACE_ID})` +
        (nSkipped ? `; ${nSkipped} ya volcadas, omitidas (--skip-existing)` : ''));
    if (nRejected) log(`   ↳ ${nRejected} omitidas sin rank=1 válido sin IRM`);
    if (dnfFilled > 0) log(`   ↳ DNF derivados de la startlist: ${dnfFilled} (--fill-dnf-from-startlist)`);
    if (irmOverridden > 0) log(`   ↳ IRM corregidos: ${irmOverridden} (--irm-override)`);
    if (byProfile) log(`   ↳ ${byProfile} filas del directorio UCI enlazadas por uciProfileId`);
    log(`   ↳ riders: ${matched} enlazados, ${unresolved} sin enlazar` +
        (created > 0 ? `, ${created} fichas creadas (Fase 6 por nombre)` : '') +
        (unresolved > 0 ? ' (sin nombre/dorsal útil → visibles por riderDisplay)' : ''));
    if (slInfo) {
      log(`   ↳ startlist sembrada: ${slInfo.riders_seeded} corredores, ${slInfo.teams_seeded} equipos ` +
          `(${slInfo.teams_matched} casados, ${slInfo.teams_unmatched} sin casar → nombre crudo)`);
    }
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    await client.end().catch(() => {});
    log('FATAL en apply (rollback hecho): ' + (e.message || e));
    process.exit(1);
  }
  await client.end().catch(() => {});
  // EXIT 3 = "escribió, pero NINGUNA clasificación era nueva" (solo re-volcado de datos
  // sobre páginas ya existentes: Tissot/Matsport corrigiendo en la 1ª hora). El cron lo
  // distingue del 0 (hubo clasificación nueva → sí hay contenido/URL nueva) para NO
  // regenerar og-pages/sitemap en balde. Si presentEventIds no estaba poblado, nNew
  // es conservador (= nStages) y nunca da 3 sin motivo.
  if (nNew === 0) {
    log(`ℹ️  sin contenido nuevo: ${nStages} clasificación(es) re-volcada(s), 0 nuevas → no se regenera SEO`);
    process.exit(3);
  }
}

// Solo arranca como CLI. Importado desde los tests (que ejercitan buildPlan
// directamente) no debe ejecutar nada ni llamar a process.exit.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}

export { buildPlan, linkTeamResultRowsSql };

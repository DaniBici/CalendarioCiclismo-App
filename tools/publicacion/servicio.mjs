#!/usr/bin/env node
// Publicador del VPS: publica todas las familias, vigila los cambios y republica lo afectado.
// Solo lee la base de datos (PUBLICADOR_DATABASE_URL). El sitio base se regenera con vps/base.sh.
//
//   node tools/publicacion/servicio.mjs --trabajo <dir> --salida <árbol> --base <sitio base> [--fuente <checkout>] [--destino-base <dir>]
//
// Registro en <trabajo>/servicio.jsonl.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { cxSeason } from '../../js/cx/season.js';
import { cyclocrossAvailable, cyclocrossHome } from '../../js/services/today-season.js';
import { conectar, FUNCION_MAILLOTS, maillotsOrden, maillotsResultados, puedeLeerMaillots, leerClasificacionesHoy, leerHoy, leerPorFilas, leerInscritosPorLotes, leerInscritos, leerCarrera, leerPortada, leerResultadosFeed, leerTemporadas, leerTiempo, leerTiempoMapa, leerTodo, leerVideos, Senal, Datos, DatosInscritos, TABLAS_PORTADA } from './datos.mjs';
import { familiaDe, iniciarPuerta } from './puerta.mjs';
import { ampliarConTorneos, clasificarCambiosCx } from './cx-cambios.mjs';
import { ANIOS_EQUIPOS, enLectura, leerBaseEquipos, ResultadosCorredores } from './equipos.mjs';
import { compararActivos, copiarHoyRuta, cxPorTandas, equiposPorTandas, montar, reconstruirActivos, publicarCalendario, publicarCampeonatos, publicarCarreras, publicarCompeticiones, publicarEtapas, publicarHoy, publicarMercado, publicarPortada, publicarResultados, publicarVideos, regeneradasPorTandas } from './publicacion.mjs';

const argumentos = process.argv.slice(2);
const opcion = (nombre, porDefecto = null) => { const at = argumentos.indexOf(`--${nombre}`); return at === -1 ? porDefecto : argumentos[at + 1]; };
const trabajo = opcion('trabajo');
const salida = opcion('salida');
process.env.CC_BASE = opcion('base', process.env.CC_BASE);
const fuente = opcion('fuente');
const SONDEO_MS = Number(opcion('cada', 2000));
// Puerta de frescura (puerta.mjs): sin puerto, no se abre y todo sigue como antes.
const PUERTA_PUERTO = Number(opcion('puerta', process.env.PUERTA_PUERTO || 0)) || null;
const LOTE_CARRERAS = 60;
// Primera pasada: jornadas e inscritos por tandas de carreras, con los cambios de datos atendidos entre una y otra.
const LOTE_JORNADAS = 60;
// Lo que pesa de leer se agrupa: como mucho una vez por intervalo.
// El sitio base y las familias que salen de él releen jornadas y CX enteras: como mucho cada 15 min.
// Los resultados de una carrera de Hoy no esperan al intervalo de Hoy (`resultadosHoy`). Un cambio de estructura CX
// (cancelar o crear una categoría, horarios) repinta su ficha y su torneo en segundos (`cxFichas`); resultados,
// inscritos y la temporada entera, como mucho cada minuto (`cx`).
const INTERVALOS = { equipos: 60_000, equiposResultados: 5 * 60_000, mercado: 2_000, cx: 60_000, cxFichas: 5_000, hoy: 30_000, resultadosHoy: 3_000, feed: 30_000, temporada: 30_000, etapas: 30_000, videos: 10_000, base: 15 * 60_000 };
// Carreras CX por tanda en el servicio: entre una y otra se atienden los demás cambios (unos 3 s por tanda).
const CX_POR_TANDA = 30;
// Un movimiento genera el mercado entero al momento, sin pasar por el sitio base.
const TABLAS_MERCADO = new Set(['rider_transfers', 'rider_team_affiliations', 'team_seasons', 'teams', 'riders_men', 'riders_women']);
// Fichas CX y torneos: se relee CX entero. Un cambio de una prueba (con cxRaceId: estructura, resultados, inscritos,
// emisiones, vídeos, o un mapa o una guía en assets) repinta su ficha y las de su torneo, de cualquier temporada;
// clasificaciones, equipos y torneos, la temporada en curso (tools/publicacion/cx-cambios.mjs).
const TABLAS_CX = new Set(['cx_races', 'cx_race_categories', 'cx_broadcasts', 'cx_videos', 'cx_results', 'cx_startlist_riders', 'cx_teams', 'cx_race_standings', 'cx_standings_state', 'cx_tournament_standings', 'cx_tournaments']);
const TABLAS_COMPETICION = new Set(['races', 'race_days', 'broadcasts', 'race_day_videos', 'assets', 'race_uci_stages']);
// Vídeos (video_feed_days); su parte de ciclocross sale de la portada.
const TABLAS_VIDEOS = new Set(['race_day_videos', 'broadcasts', 'race_uci_stages', 'race_days', 'races']);
// Hoy de carretera: lo que sale en las tarjetas de un día y en el cintillo.
const TABLAS_HOY = new Set(['races', 'race_days', 'broadcasts', 'race_day_videos', 'assets', 'race_uci_stages', 'race_featured_overrides', 'today_highlights']);
const TABLAS_BASE = new Set(['races', 'race_days', 'broadcasts', 'race_day_videos', 'assets', 'cx_races', 'cx_race_categories', 'cx_broadcasts', 'cx_videos', 'cx_results', 'cx_startlist_riders', 'cx_teams', 'cx_race_standings', 'cx_standings_state', 'cx_tournament_standings', 'cx_tournaments']);
// De ciclocross, solo el equipo de cada ganador (cx_results); el panel CX sale de la portada.
const TABLAS_FEED = new Set(['race_uci_stages', 'race_uci_results', 'race_days', 'races', 'race_classifications', 'uci_team_rankings', 'uci_team_triennial_rankings', 'cx_results', 'rider_name_history']);
const TABLAS_TEMPORADA = new Set(['races', 'race_days', 'challenge_groups']);
// Modal del calendario (pruebas de un día sin página): emisiones, documentos, clasificaciones y equipos.
// Solo cuentan las carreras que tienen modal.
const TABLAS_MODAL = new Set(['broadcasts', 'assets', 'race_uci_stages', 'startlist_teams']);
const TABLAS_ETAPA = new Set(['race_days', 'races', 'assets', 'start_order_entries', 'startlist_teams', 'champion_jersey_designs']);
// Las que cambian los maillots de un orden de salida (race_jerseys_for_races).
const TABLAS_MAILLOT_ORDEN = new Set(['race_uci_stages', 'race_uci_results', 'race_classifications', 'startlist_riders']);
// Equipos y Corredores (equipos.mjs): plantillas, fichas y fotos, colores del mercado, próximas carreras (inscritos)
// y pruebas disputadas de cada equipo se releen enteras con cada pasada (unos 4 s); los resultados por corredor,
// solo los de los corredores de las carreras con resultados nuevos, y todos una vez al día y al arrancar.
// Plantillas, fichas e inscritos salen en un minuto; resultados y fechas o nombres de carreras, en cinco.
const TABLAS_EQUIPOS = new Set([...TABLAS_MERCADO, 'startlist_teams', 'startlist_riders', 'champion_jersey_designs', 'uci_team_seasons', 'rider_uci_seasons', 'cx_riders_men', 'cx_riders_women', 'cx_teams', 'cx_results', 'cx_startlist_riders', 'cx_tournament_standings']);
const TABLAS_EQUIPOS_LENTAS = new Set(['races', 'race_days']);
const TABLAS_RESULTADOS_CORREDOR = new Set(['race_uci_stages', 'race_uci_results', 'race_classifications', 'race_result_relegations']);
// Corredores por tanda al leer sus resultados (unos 3 s por tanda y temporada).
const CORREDORES_POR_TANDA = 20;
const TABLAS_CARRERA = new Set(['race_uci_stages', 'race_uci_results', 'race_classifications', 'race_result_relegations', 'race_days', 'races', 'assets', 'broadcasts', 'race_day_videos', 'startlist_teams', 'startlist_riders', 'teams', 'team_seasons', 'riders_men', 'riders_women', 'rider_name_history', 'champion_jersey_designs']);

mkdirSync(trabajo, { recursive: true });
const registro = join(trabajo, 'servicio.jsonl');
const anotar = fila => appendFileSync(registro, `${JSON.stringify({ en: new Date().toISOString(), ...fila })}\n`);

// Últimos resultados se recompone cada minuto: un error de pintado se anota al aparecer o cambiar, no en cada vuelta.
let errorResultados = '';
async function publicarFeed(publicador, feed, portada) {
  const fase = await publicarResultados(publicador, feed, portada);
  const error = (fase?.errores || []).slice(0, 3).join(' | ');
  if (error && error !== errorResultados) anotar({ evento: 'resultados-error', errores: fase.errores.slice(0, 3) });
  errorResultados = error;
  return fase;
}
const ms = valor => Math.round(valor);
// Avisos a systemd (Type=notify, WatchdogSec): si el proceso deja de avanzar, lo reinicia.
const avisarSystemd = (...avisos) => { if (process.env.NOTIFY_SOCKET) spawn('systemd-notify', avisos, { stdio: 'ignore' }).on('error', () => {}); };
// Hasta el primer READY rige TimeoutStartSec: cada paso completado de la pasada inicial da 15 minutos más.
// Una caída a mitad de pasada repite la pasada entera, y sin esta prórroga systemd mataba el proceso.
let arrancado = false;
const avanzar = () => avisarSystemd('WATCHDOG=1', ...(arrancado ? [] : [`EXTEND_TIMEOUT_USEC=${15 * 60 * 1_000_000}`]));
const sql = archivo => readFileSync(new URL(archivo, import.meta.url), 'utf8');
// Código nuevo sin reiniciar: lo deja deploy/publicador-vps/desplegar-codigo.sh con las familias que cambian
// (tools/publicacion/alcance.mjs) y si hay que rehacer el sitio base.
const RECARGA = join(trabajo, 'recarga.json');
// Mientras existe, desplegar-codigo.sh no copia código nuevo a la fuente.
const RECARGANDO = join(trabajo, 'recargando');
// Pocas páginas, las más vistas, que dependen de la hora y del sitio base: se repintan en primer plano, antes que
// nada, al arrancar y en cada recarga. Unos 20 s en total.
const BARATAS = ['hoy', 'portada', 'resultados', 'calendario', 'mercado', 'videos'];
// El resto se repinta de fondo, por tandas, con los cambios de datos y el código nuevo atendidos entre una y otra.
// Hasta que le llega el turno, la puerta pinta al pedirla cada página de jornadas, carrera y etapa (puerta.mjs).
// `activos`: sustitución de los nombres de activos en lo publicado que no se repinta.
// `equipos` va en la primera pasada: al cerrarla se retira lo que no se pintó en ella.
const ORDEN_FONDO = ['regeneradas', 'activos', 'jornadas', 'etapa', 'carrera', 'equipos'];
// En una máquina sin árbol, «inscritos sin lista» (regeneradas) mira las páginas de inscritos recién publicadas.
const ORDEN_FONDO_SIN_ARBOL = ['jornadas', 'regeneradas', 'activos', 'etapa', 'carrera', 'equipos'];
const GRANDES = ORDEN_FONDO.filter(familia => familia !== 'activos');
const TODAS = [...GRANDES, ...BARATAS];
// Lo que piden los cambios de datos a Equipos y Corredores: `todos`, releer los resultados de todos los corredores;
// `carreras`, los de los corredores de esas carreras; `corredores`, riderId → temporadas por releer. `rapido` y
// `lento` (solo en `pendiente`): repintar con la lectura común, al minuto o a los cinco.
const pedidoEquipos = () => ({ todos: false, rapido: false, lento: false, carreras: new Set(), corredores: new Map() });
const unirPedidosEquipos = (a, b) => {
  if (!a || !b) return a || b;
  const unido = { todos: a.todos || b.todos, carreras: new Set([...a.carreras, ...b.carreras]), corredores: new Map(a.corredores) };
  for (const [id, anios] of b.corredores) unido.corredores.set(id, new Set([...(unido.corredores.get(id) || []), ...anios]));
  return unido;
};
const ARCHIVO_EQUIPOS = join(trabajo, 'equipos-resultados.json');
const unirRecargas = (a, b) => (a ? {
  codigo: b.codigo || a.codigo, familias: [...new Set([...a.familias, ...b.familias])], base: a.base || b.base,
  baseRapida: (a.base || b.base) && (!a.base || a.baseRapida) && (!b.base || b.baseRapida),
} : b);

/** Resultados de un lote de carreras: el volcado completo no cabe con holgura en memoria. */
async function publicarLoteCarreras(publicador, cliente, lote) {
  // Sello de los datos: el momento de la lectura (Publicador.sellos).
  const sello = performance.now();
  await cliente.query('begin read only');
  let tablas;
  try {
    await cliente.query("set local timezone = 'UTC'");
    tablas = (await cliente.query(sql('carrera.sql'), [lote])).rows[0];
    Object.assign(tablas, await maillotsResultados(cliente, tablas));
  } finally {
    await cliente.query('rollback');
  }
  const fase = await publicarCarreras(publicador, tablas, { sello });
  if (!fase.errores.length) publicador.retirarFamilia('carrera', fase.claves, new Set(lote));
  return fase;
}

async function publicarCarrerasPorLotes(publicador, cliente, ids) {
  for (let at = 0; at < ids.length; at += LOTE_CARRERAS) await publicarLoteCarreras(publicador, cliente, ids.slice(at, at + LOTE_CARRERAS));
}

const leerCodigo = ruta => { try { return readFileSync(ruta, 'utf8').trim(); } catch { return ''; } };
// El código con el que se generó el sitio base: si no es el de la fuente, hay que rehacerlo.
const CODIGO_BASE = join(trabajo, 'base-codigo');
let generandoBase = null;
// Sube con cada sitio base nuevo: los procesos de pintado vuelven a mirar qué páginas tiene.
let generacionBase = Date.now();
// `rapida`: solo JS y CSS nuevos sobre el sitio base existente (vps/base.sh --rapido), para un código que no cambia
// sus páginas.
// base.sh corre sobre una copia propia del código (`trabajo/base-fuente`), tomada al empezar: un despliegue puede
// cambiar la fuente mientras se genera. La caché de resultados (.pages-prerender) vive en la copia.
function generarBase({ rapida = false, alTerminar = () => {} } = {}) {
  if (generandoBase || !fuente) return generandoBase;
  const inicio = Date.now();
  const copia = join(trabajo, 'base-fuente');
  const orden = [
    'set -euo pipefail',
    'mkdir -p "$COPIA"',
    '[ -d "$COPIA/.pages-prerender" ] || [ ! -d "$FUENTE/.pages-prerender" ] || cp -a "$FUENTE/.pages-prerender" "$COPIA/"',
    // Con el cerrojo de la fuente (deploy/publicador-vps/actualizar.sh): nunca una fuente a medio copiar.
    "$(command -v flock >/dev/null && echo flock \"$FUENTE\") rsync -a --delete --exclude /node_modules --exclude /_site --exclude '/.pages-*' --exclude /.module-preload.json \"$FUENTE/\" \"$COPIA/\"",
    'ln -sfn "$FUENTE/node_modules" "$COPIA/node_modules"',
    'exec nice -n 10 bash "$COPIA/tools/publicacion/vps/base.sh" "$COPIA" "$DESTINO" $MODO',
  ].join('\n');
  generandoBase = new Promise(hecho => {
    const hijo = spawn('bash', ['-c', orden], { cwd: trabajo, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, COPIA: copia, FUENTE: fuente, DESTINO: process.env.CC_BASE, MODO: rapida ? '--rapido' : '' } });
    // El paso en curso sale por la salida estándar y el motivo del fallo, por cualquiera de las dos.
    let final = '';
    const guardar = trozo => { final = (final + trozo).slice(-1200); };
    hijo.stdout.on('data', guardar);
    hijo.stderr.on('data', guardar);
    hijo.on('exit', codigo => {
      anotar({ evento: 'base', codigo, rapida: rapida || undefined, segundos: Math.round((Date.now() - inicio) / 1000), errores: codigo ? final : undefined });
      if (codigo === 0) {
        writeFileSync(CODIGO_BASE, leerCodigo(join(copia, '.codigo')));
        // En una máquina vacía el árbol aún no existe: montar() escribe la página.
        // Un sitio base sin la página de Hoy no tumba el servicio: se anota y las páginas siguen con la última copia.
        if (existsSync(join(salida, 'en'))) {
          try { copiarHoyRuta(process.env.CC_BASE, salida); } catch (error) { anotar({ evento: 'hoy-ruta-sin-base', error: error.message }); }
        }
      }
      generacionBase = Date.now();
      generandoBase = null;
      alTerminar(codigo === 0);
      hecho(codigo === 0);
    });
  });
  return generandoBase;
}

const FUENTES_BASE = { jornadas: '../site/prerender-jornadas.sql', cx: '../site/prerender-cx.sql' };
async function publicarMercadoEntero(publicador, cliente) {
  const inicio = performance.now();
  let tablas;
  try {
    tablas = { ...await leerPorFilas(cliente, '../site/prerender-fichajes.sql'), ...await leerPorFilas(cliente, './mercado-plantillas.sql') };
  } catch (error) {
    // Sin permiso de lectura el mercado se queda como está; el resto sigue publicando.
    if (error.code !== '42501') throw error;
    if (publicador.pasada) publicador.pasada.conErrores = true;
    return { errorPermiso: error.message };
  }
  const lectura = performance.now();
  const fase = await publicarMercado(publicador, tablas);
  return { lecturaMs: ms(lectura - inicio), totalMs: ms(performance.now() - inicio), paginas: fase.paginas, cambiadas: fase.cambiadas, errores: fase.errores.slice(0, 5) };
}

/** Jornadas y números de etapa con clasificaciones, para comparar dos lecturas de una carrera. */
const conClasificaciones = filas => [...new Set((filas || []).map(fila => `${fila.raceDayId}#${fila.stageNumber}`))].sort().join();

// Con los maillots del orden de salida de las carreras `solo` (todas con null).
async function leerAuxiliares(cliente, solo = null) {
  const tablas = await leerPorFilas(cliente, '../site/prerender-auxiliares.sql');
  return { ...tablas, ...await maillotsOrden(cliente, tablas, solo) };
}

async function principal() {
  // Máquina recién instalada: las páginas se apoyan en el sitio base, que aún no existe.
  if (fuente && !existsSync(join(process.env.CC_BASE, 'index.html'))) {
    anotar({ evento: 'base-inicial' });
    await generarBase();
  }
  let publicador = null;
  let activos = null;
  let datos = null;
  let inscritos = null;
  let portada = null;
  let feed = null;
  let hoyDatos = null;
  let campeonatos = null;
  let videos = null;
  let temporadas = null;
  let carrerasModal = new Set();
  let tiempoPublicado = false;
  let diaProceso = null;
  let espera = 1000;
  // Si el próximo sitio base debe ir seguido de una recarga (carcasas y plantillas nuevas).
  let recargaTrasBase = false;
  // Trabajo de fondo en curso (`encolar`, `trabajoDeFondo`), o null.
  let fondo = null;
  // Resultados por corredor de Equipos y Corredores, en memoria y en ARCHIVO_EQUIPOS (se carga al primer uso).
  let resultadosEquipos = null;
  // Código que pintan los procesos de pintado y desde cuándo (v/codigo.json).
  let servido = { codigo: '', desde: null };
  // Sitio base que pide el código nuevo: 'rapida' (JS y CSS) o 'completa'. El que piden los datos va en pendiente.base.
  let baseCodigo = null;
  let puerta = null;
  // La puerta lee por su propia conexión, una consulta detrás de otra: sus transacciones no se mezclan con las
  // del bucle.
  let conexionPuerta = null;
  let colaPuerta = Promise.resolve();
  // Conexión del bucle: la usa el trabajo de fondo.
  let clienteActual = null;
  const leerParaPuerta = (archivo, raceId) => {
    const lectura = colaPuerta.then(async () => {
      conexionPuerta ||= await conectar();
      try {
        await conexionPuerta.query('begin read only');
        try {
          await conexionPuerta.query("set local timezone = 'UTC'");
          const tablas = (await conexionPuerta.query(sql(archivo), [[raceId]])).rows[0];
          // Los maillots, en la misma foto de los datos.
          return { ...tablas, ...await (archivo === 'carrera.sql' ? maillotsResultados : maillotsOrden)(conexionPuerta, tablas) };
        } finally {
          await conexionPuerta.query('rollback');
        }
      } catch (error) {
        const perdida = conexionPuerta;
        conexionPuerta = null;
        await perdida?.end().catch(() => {});
        throw error;
      }
    });
    colaPuerta = lectura.catch(() => {});
    return lectura;
  };
  // Una unidad de la puerta: la jornada o la lista de inscritos pedida (datos en memoria), la página de resultados
  // pedida o el perfil, mapa y orden de salida de la jornada (lectura de esa carrera). El sello es anterior a
  // los datos que usa.
  async function pintarParaPuerta(familia, raceId, clave) {
    const sello = performance.now();
    if (familia === 'jornadas') {
      // La jornada pedida (en sus dos idiomas) o la lista de inscritos.
      const [prefijo, slug] = clave.split('/');
      if (prefijo.startsWith('inscritos')) return publicador.publicar(inscritos.entradas(raceId), { sello });
      const en = prefijo === 'en';
      return publicador.publicar(datos.entradas(raceId).filter(entrada => (en ? entrada.rd.slugEn : entrada.rd.slug) === slug), { sello });
    }
    // De resultados, solo la página pedida: una carrera por etapas tiene decenas.
    if (familia === 'carrera') return publicarCarreras(publicador, await leerParaPuerta('carrera.sql', raceId), { sello, soloClave: clave });
    // Perfil, mapa y orden de salida de la jornada pedida, si se sabe cuál es; si no, de toda la carrera.
    const dia = publicador.publicadas.get(clave)?.dayId;
    return publicarEtapas(publicador, await leerParaPuerta('etapa.sql', raceId), dia ? { soloDia: dia, sello } : { solo: new Set([raceId]), sello });
  }
  // Carrera dueña de una clave: la que anotó el publicador o, para una jornada o una lista aún no pintada por este
  // proceso, la que tiene ese slug.
  function carreraParaPuerta(clave, familia) {
    const dueño = publicador.publicadas.get(clave);
    if (dueño?.raceId) return dueño.raceId;
    if (familia !== 'jornadas') return null;
    const [prefijo, slug] = clave.split('/');
    const en = prefijo.endsWith('en');
    if (prefijo.startsWith('inscritos')) {
      for (const [id, race] of inscritos.carrerasPorId) if ((en ? race.slugEn : race.slug) === slug) return id;
      return null;
    }
    for (const raceId of datos.carreras()) {
      if (datos.jornadas(raceId).some(dia => (en ? dia.slugEn : dia.slug) === slug)) return raceId;
    }
    return null;
  }
  // Una recarga anterior a este arranque ya está en el código que se va a pintar entero.
  rmSync(RECARGA, { force: true });
  rmSync(RECARGANDO, { force: true });
  // Cada minuto basta con ayer, hoy y mañana: los demás días no dependen de la hora.
  const alrededorDeHoy = () => [-1, 0, 1].map(delta => new Date(Date.now() + delta * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }));
  // Código nuevo: el sitio base se rehace al acabar la primera pasada, sin esperar a un cambio de datos.
  const baseDesfasada = Boolean(fuente) && leerCodigo(join(fuente, '.codigo')) !== leerCodigo(CODIGO_BASE);
  // Entonces la primera pasada pinta el mercado y Vídeos con la plantilla del código anterior: se repinta una vez
  // sobre el sitio base nuevo. Los siguientes, por datos, no cambian esa plantilla.
  let mercadoDesfasado = baseDesfasada;
  // Al arrancar, tras la primera pasada, se releen los resultados de todos los corredores: pudieron cambiar con el
  // servicio parado.
  const pendiente = { equipos: { ...pedidoEquipos(), todos: true }, recarga: null, regeneradas: false, cx: false, fichasCx: new Set(), cxResultados: false, cxLento: false, portada: false, hoy: false, resultadosHoy: false, mercado: false, videos: false, feed: false, temporada: false, etapas: new Set(), base: baseDesfasada };
  const cxPendiente = () => pendiente.cx || pendiente.fichasCx.size > 0;
  // Primera pasada en curso: hasta que el trabajo de fondo la cierra.
  let enPasada = false;
  // Pasada CX en curso: cede tras cada tanda (`pasoCx`). `plan`: lo que atiende, para devolverlo si se interrumpe.
  let cxEnCurso = null;
  // Carreras del volcado CX anterior: una prueba que cambia de torneo o se cancela repinta también el de antes.
  let carrerasCxPrevias = null;
  // Con resultados CX pendientes o en pintura, portada y Últimos resultados salen detrás de las fichas, para que
  // una manga no tenga copa sin resultados en su ficha. Un cambio de estructura sale al momento.
  const retenerPortada = () => pendiente.cxResultados || Boolean(cxEnCurso?.plan.conResultados);
  const ultimo = { equipos: 0, cx: 0, hoy: 0, mercado: 0, videos: 0, feed: 0, temporada: 0, etapas: 0, base: baseDesfasada ? 0 : Date.now(), reloj: 0 };
  // Lo que se está sirviendo, para comprobar un despliegue desde fuera (tools/publicacion/esperar-despliegue.mjs):
  // el commit que pintan los procesos de pintado, lo que aún queda por repintar de fondo y el commit del sitio base.
  function publicarEstado() {
    if (!publicador) return;
    const pendientes = fondo ? ORDEN_FONDO.filter(parte => (parte === 'activos' ? fondo.pares : fondo.familias.has(parte))) : [];
    publicador.publicarRuta('v/codigo.json', JSON.stringify({ codigo: servido.codigo, desde: servido.desde, pendientes, base: leerCodigo(CODIGO_BASE), generandoBase: Boolean(generandoBase) }));
  }

  // Hoy de carretera y Campeonatos. `soloClasificaciones`: de Hoy solo han cambiado resultados desde la
  // última lectura; se releen esos y no la ventana entera.
  // `sinLeer`: con los datos que ya hay en memoria (código nuevo, mismos datos).
  async function refrescarHoy(cliente, { soloClasificaciones = false, sinLeer = false } = {}) {
    const leer = !sinLeer || !hoyDatos || !campeonatos;
    if (leer) {
      ultimo.hoy = Date.now();
      pendiente.hoy = false;
      pendiente.resultadosHoy = false;
      hoyDatos = soloClasificaciones ? { ...hoyDatos, stages: await leerClasificacionesHoy(cliente) } : await leerHoy(cliente);
    }
    const fase = await publicarHoy(publicador, hoyDatos, portada);
    if (fase.cambiadas) anotar({ evento: 'hoy', soloClasificaciones: soloClasificaciones || undefined, paginas: fase.paginas, cambiadas: fase.cambiadas, pintadoMs: ms(fase.pintadoMs), errores: fase.errores.slice(0, 5) });
    if (leer) campeonatos = await leerPorFilas(cliente, './campeonatos.sql');
    await publicarCampeonatos(publicador, campeonatos, portada);
  }

  // Vídeos. `sinLeer`: con las jornadas que ya hay en memoria (código nuevo, o cambia solo el ciclocross, que sale
  // de la portada).
  async function refrescarVideos(cliente, { sinLeer = false } = {}) {
    const inicio = performance.now();
    const leer = !sinLeer || !videos;
    if (leer) {
      ultimo.videos = Date.now();
      pendiente.videos = false;
      videos = await leerVideos(cliente);
    }
    const lectura = performance.now();
    const fase = await publicarVideos(publicador, videos, portada);
    if (leer || fase.cambiadas) anotar({ evento: 'videos', lecturaMs: leer ? ms(lectura - inicio) : undefined, totalMs: ms(performance.now() - inicio), paginas: fase.paginas, cambiadas: fase.cambiadas, errores: fase.errores.slice(0, 5) });
  }

  // Hoy CX, Últimos resultados y Vídeos: el ciclocross sale de la portada; el resto, de lo que hay en memoria.
  async function publicarPortadaNueva(cliente, { conFeed = false } = {}) {
    portada = await leerPortada(cliente);
    await publicarPortada(publicador, portada);
    if (conFeed) await publicarFeed(publicador, feed, portada);
    await refrescarVideos(cliente, { sinLeer: true });
  }

  // Pasada CX: lee, repinta fichas y torneos por tandas y publica después portada y Últimos resultados retenidos.
  async function* pasadaCx(cliente, plan) {
    const inicio = performance.now();
    // Leídos antes que CX: nunca llevan un resultado que la ficha aún no tenga.
    const portadaNueva = plan.conPortada ? await leerPortada(cliente) : null;
    const feedNuevo = plan.conFeed ? await leerResultadosFeed(cliente) : null;
    yield;
    const cx = await leerPorFilas(cliente, FUENTES_BASE.cx);
    const carreras = cx.races.map(({ id, tournamentId, seasonKey }) => ({ id, tournamentId, seasonKey }));
    const solo = ampliarConTorneos(plan.solo, carreras, carrerasCxPrevias);
    yield;
    const fase = yield* cxPorTandas(publicador, cx, { temporada: plan.temporada, solo, generacion: generacionBase, porTanda: CX_POR_TANDA });
    carrerasCxPrevias = carreras;
    if (portadaNueva) {
      portada = portadaNueva;
      await publicarPortada(publicador, portada);
      await refrescarVideos(cliente, { sinLeer: true });
    }
    if (feedNuevo) {
      ultimo.feed = Date.now();
      feed = feedNuevo;
    }
    if (portadaNueva || feedNuevo) await publicarFeed(publicador, feed, portada);
    anotar({ evento: 'cx', enPasada: enPasada || undefined, totalMs: ms(performance.now() - inicio), temporada: plan.temporada, fichas: solo.size || undefined, carreras: fase.carreras, torneos: fase.torneos, paginas: fase.claves.length,
      portada: plan.conPortada || undefined, feed: plan.conFeed || undefined, resultados: plan.conResultados || undefined });
  }

  async function pasoCx() {
    const pasada = cxEnCurso;
    try {
      const { done } = await pasada.pasos.next();
      if (done && cxEnCurso === pasada) cxEnCurso = null;
    } catch (error) {
      if (cxEnCurso === pasada) cxEnCurso = null;
      throw error;
    }
  }

  // Antes de reiniciar los procesos de pintado (pierden el índice CX): lo que atendía la pasada vuelve a quedar pendiente.
  async function interrumpirCx() {
    const pasada = cxEnCurso;
    if (!pasada) return;
    cxEnCurso = null;
    const { plan } = pasada;
    if (plan.temporada) pendiente.cx = true;
    plan.solo.forEach(id => pendiente.fichasCx.add(id));
    if (plan.conPortada) pendiente.portada = true;
    if (plan.conFeed) pendiente.feed = true;
    if (plan.conResultados) pendiente.cxResultados = true;
    if (plan.lento) pendiente.cxLento = true;
    ultimo.cx = 0;
    await pasada.pasos.return().catch(() => {});
    anotar({ evento: 'cx-interrumpida', temporada: plan.temporada || undefined, fichas: plan.solo.size || undefined });
  }

  async function refrescarMercado(cliente) {
    ultimo.mercado = Date.now();
    pendiente.mercado = false;
    anotar({ evento: 'mercado', ...await publicarMercadoEntero(publicador, cliente) });
  }

  async function publicarTemporadas(cliente, { sinLeer = false } = {}) {
    if (!sinLeer || !temporadas) temporadas = await leerTemporadas(cliente);
    carrerasModal = new Set(temporadas.modal.map(fila => fila.race?.id).filter(Boolean));
    await publicarCalendario(publicador, temporadas);
  }

  // Familias baratas, una detrás de otra. La que falla se anota y no frena a las demás: se repinta con su
  // siguiente cambio de datos o con el minuto siguiente.
  // `sinLeer`: Hoy, el calendario y Vídeos, con los datos en memoria.
  async function pintarBaratas(cliente, cuales, { sinLeer = false } = {}) {
    const pasos = {};
    const pintar = {
      hoy: () => refrescarHoy(cliente, { sinLeer }),
      portada: () => publicarPortada(publicador, portada),
      resultados: () => publicarFeed(publicador, feed, portada),
      calendario: () => publicarTemporadas(cliente, { sinLeer }),
      mercado: () => refrescarMercado(cliente),
      videos: () => refrescarVideos(cliente, { sinLeer }),
    };
    for (const familia of BARATAS) {
      if (!cuales.has(familia)) continue;
      const desde = performance.now();
      try {
        await pintar[familia]();
      } catch (error) {
        anotar({ evento: 'familia-fallo', familia, error: error.message, pila: error.stack?.slice(0, 500) });
        if (publicador.pasada) publicador.pasada.conErrores = true;
      }
      pasos[familia] = ms(performance.now() - desde);
      avanzar();
    }
    return pasos;
  }

  // Deja trabajo de fondo, sumado al que quede. Una familia a medias empieza de nuevo. `pares`: nombres de
  // activos que cambian (antiguo → nuevo); `devolver`: claves que la puerta dejó de dar por frescas solo por esos
  // nombres y que vuelven a estarlo al acabar la sustitución; `pasada`: primera pasada que este trabajo cierra.
  function encolar({ familias = [], pares = null, devolver = [], pasada = null, codigo = null, orden = ORDEN_FONDO, equipos = null }) {
    const previo = fondo;
    const unidos = new Map(pares || []);
    // Lo que quedaba por sustituir: si su nombre nuevo vuelve a cambiar, apunta al último.
    for (const [de, a] of previo?.pares || []) if (!unidos.has(de)) unidos.set(de, unidos.get(a) || a);
    for (const [de, a] of [...unidos]) if (de === a) unidos.delete(de);
    const nuevas = new Set(familias);
    fondo = {
      orden: previo?.orden || orden,
      familias: new Set([...(previo?.familias || []), ...familias]),
      pares: unidos.size ? unidos : null,
      // Lo que ahora cambia de código ya no vuelve a estar fresco por la sustitución.
      devolver: new Set([...[...(previo?.devolver || [])].filter(clave => !nuevas.has(familiaDe(clave))), ...devolver]),
      pasada: pasada || previo?.pasada || null,
      codigo: codigo || previo?.codigo || null,
      equipos: unirPedidosEquipos(previo?.equipos, equipos),
      inicio: previo?.inicio ?? performance.now(),
      pasos: previo?.pasos || {},
      errores: previo?.errores || [],
      reescritura: { leidos: 0, reescritos: 0 },
    };
    fondo.generador = trabajoDeFondo(fondo, clienteActual);
    publicarEstado();
  }

  // El trabajo de fondo de `plan`, que cede el turno tras cada tanda. Lo que termina sale del plan.
  async function* trabajoDeFondo(plan, cliente) {
    for (const parte of plan.orden) {
      if (parte === 'activos') {
        if (!plan.pares) continue;
        const desde = performance.now();
        const recorrido = publicador.reescribirPorTrozos(plan.pares);
        for (;;) {
          const { done, value } = await recorrido.next();
          plan.reescritura = value;
          if (done) break;
          yield;
        }
        plan.pares = null;
        for (const clave of plan.devolver) if (publicador.publicadas.has(clave)) publicador.frescas.add(clave);
        plan.devolver = new Set();
        plan.pasos.activos = ms(performance.now() - desde);
        publicarEstado();
        continue;
      }
      if (!plan.familias.has(parte)) continue;
      const desde = performance.now();
      const errores = [];
      try {
        if (parte === 'jornadas') {
          const ids = [...new Set([...datos.carreras(), ...inscritos.carreras()])];
          for (let at = 0; at < ids.length; at += LOTE_JORNADAS) {
            // Las entradas de cada tanda se toman al pintarla: una carrera ya republicada por un cambio sale con sus datos nuevos.
            const fase = await publicador.publicar(ids.slice(at, at + LOTE_JORNADAS).flatMap(raceId => [...datos.entradas(raceId), ...inscritos.entradas(raceId)]));
            errores.push(...fase.errores);
            yield;
          }
          if (plan.pasada && !errores.length) publicador.retirarTrasTandas();
        } else if (parte === 'regeneradas') {
          const volcados = {};
          for (const [nombre, archivo] of Object.entries(FUENTES_BASE)) volcados[nombre] = await leerPorFilas(cliente, archivo);
          yield;
          const recorrido = regeneradasPorTandas(publicador, activos, volcados, { generacion: generacionBase });
          for (;;) {
            const { done, value } = await recorrido.next();
            if (done) { anotar({ evento: 'familias-base', totalMs: ms(performance.now() - desde), ...value }); break; }
            yield;
          }
        } else if (parte === 'etapa') {
          const tablas = await leerAuxiliares(cliente);
          yield;
          errores.push(...(await publicarEtapas(publicador, tablas)).errores);
        } else if (parte === 'carrera') {
          const { rows } = await cliente.query('select id from races order by id');
          for (let at = 0; at < rows.length; at += LOTE_CARRERAS) {
            errores.push(...(await publicarLoteCarreras(publicador, cliente, rows.slice(at, at + LOTE_CARRERAS).map(fila => fila.id))).errores);
            yield;
          }
        } else if (parte === 'equipos') {
          // Todo se repinta (unos 3 s): solo los resultados se leen por corredor. Lo leído sale del pedido al
          // momento, así que una familia que vuelve a empezar sigue por donde iba.
          const base = await leerBaseEquipos(cliente);
          yield;
          resultadosEquipos ||= new ResultadosCorredores(ARCHIVO_EQUIPOS);
          const pedido = plan.equipos ||= pedidoEquipos();
          const releer = (id, anios) => pedido.corredores.set(id, new Set([...(pedido.corredores.get(id) || []), ...anios]));
          if (pedido.todos) base.corredores.forEach(id => releer(id, ANIOS_EQUIPOS));
          pedido.todos = false;
          if (pedido.carreras.size) {
            const { rows } = await enLectura(cliente, () => cliente.query(`select distinct x."globalRiderId" as id, r.year from race_uci_results x
                join races r on r.id = x."raceId" where x."raceId" = any($1::text[]) and x."globalRiderId" = any($2::text[])`, [[...pedido.carreras], base.corredores]));
            for (const { id, year } of rows) if (ANIOS_EQUIPOS.includes(year)) releer(id, [year]);
            pedido.carreras.clear();
          }
          for (const id of base.corredores) if (!resultadosEquipos.tiene(id)) releer(id, ANIOS_EQUIPOS);
          const vigentes = new Set(base.corredores);
          const leidos = pedido.corredores.size;
          for (const anio of ANIOS_EQUIPOS) {
            const ids = [...pedido.corredores].filter(([id, anios]) => anios.has(anio) && vigentes.has(id)).map(([id]) => id);
            for (let at = 0; at < ids.length; at += CORREDORES_POR_TANDA) {
              const tanda = ids.slice(at, at + CORREDORES_POR_TANDA);
              await resultadosEquipos.leer(cliente, tanda, { anios: [anio] });
              for (const id of tanda) {
                pedido.corredores.get(id)?.delete(anio);
                if (!pedido.corredores.get(id)?.size) pedido.corredores.delete(id);
              }
              yield;
            }
          }
          pedido.corredores.clear();
          resultadosEquipos.podar(vigentes);
          writeFileSync(ARCHIVO_EQUIPOS, resultadosEquipos.serializar());
          const recorrido = equiposPorTandas(publicador, base, resultadosEquipos);
          for (;;) {
            const { done, value } = await recorrido.next();
            if (done) {
              anotar({ evento: 'equipos', totalMs: ms(performance.now() - desde), corredoresLeidos: leidos, paginas: value.claves.length, retiradas: value.retiradas.length });
              break;
            }
            errores.push(...value.errores);
            yield;
          }
        }
      } catch (error) {
        // Una familia que falla no frena a las siguientes. Con la conexión perdida, la vuelta siguiente lo ve y
        // la primera pasada se repite entera.
        errores.push(error.message);
        anotar({ evento: 'familia-fallo', familia: parte, error: error.message, pila: error.stack?.slice(0, 500) });
      }
      if (errores.length) {
        plan.errores.push(...errores.slice(0, 3));
        if (publicador.pasada) publicador.pasada.conErrores = true;
      }
      plan.familias.delete(parte);
      plan.pasos[parte] = ms(performance.now() - desde);
      publicarEstado();
      yield;
    }
  }

  // Un paso del trabajo de fondo. Al acabar el último, cierra la primera pasada si la había.
  async function pasoDeFondo() {
    const plan = fondo;
    const { done } = await plan.generador.next();
    if (!done || fondo !== plan) return;
    fondo = null;
    if (plan.pasada) {
      const retiradas = publicador.cerrarPasada();
      enPasada = false;
      anotar({ evento: plan.pasada.evento, paso: 'fin', totalMs: ms(performance.now() - plan.pasada.inicio), pasos: plan.pasos, errores: plan.errores.length ? plan.errores : undefined,
        retiradas: retiradas.length, memoriaMb: ms(process.memoryUsage().rss / 1048576) });
    } else {
      anotar({ evento: 'recarga-fondo', codigo: plan.codigo, pasos: plan.pasos, ...plan.reescritura, errores: plan.errores.length ? plan.errores : undefined, totalMs: ms(performance.now() - plan.inicio) });
    }
    publicarEstado();
  }

  // Código nuevo sin reiniciar el servicio. En primer plano: activos nuevos, procesos de pintado nuevos y las
  // familias baratas, con los datos que ya hay en memoria. El resto queda de fondo (`encolar`): las familias
  // grandes que cambian y, en las demás, la sustitución de los nombres de los activos en lo publicado. Mientras,
  // la puerta pinta al pedirla cada página que aún no lleva el código o los activos nuevos. Si fallan los activos
  // o los procesos, el servicio sale y systemd lo arranca con el código nuevo.
  async function recargar(cliente, info) {
    await interrumpirCx();
    writeFileSync(RECARGANDO, info.codigo || '');
    const inicio = performance.now();
    let comparacion;
    try {
      const nuevos = await reconstruirActivos(trabajo, salida, activos);
      comparacion = compararActivos(activos, nuevos);
      activos = nuevos;
      publicador.activos = nuevos;
      await publicador.reiniciar();
    } catch (error) {
      anotar({ evento: 'recarga-fallo', codigo: info.codigo, error: error.message, pila: error.stack?.slice(0, 500) });
      // La marca se queda: el arranque la borra y hasta entonces no entra más código.
      process.exit(1);
    }
    // Desde aquí no se lee más código de la fuente: puede entrar el siguiente despliegue.
    rmSync(RECARGANDO, { force: true });
    const montajeMs = ms(performance.now() - inicio);
    const familias = new Set(comparacion.todas ? TODAS : [...info.familias, ...comparacion.familias, ...BARATAS]);
    // Lo que pinta otro código, o enlaza activos que ya no son los vigentes, deja de estar fresco: la puerta lo
    // pinta si se pide antes de que le llegue el turno de fondo.
    const devolver = [];
    for (const clave of [...publicador.frescas]) {
      const familia = familiaDe(clave);
      if (!familia) continue;
      if (familias.has(familia)) publicador.frescas.delete(clave);
      else if (comparacion.pares.size) { publicador.frescas.delete(clave); devolver.push(clave); }
    }
    avanzar();
    const pasos = await pintarBaratas(cliente, familias, { sinLeer: true });
    if (/^[0-9a-f]{40}$/.test(info.codigo || '')) servido = { codigo: info.codigo, desde: new Date().toISOString() };
    if (info.base) {
      baseCodigo = info.baseRapida && baseCodigo !== 'completa' ? 'rapida' : 'completa';
      // Las páginas publicadas no enlazan el JS ni el CSS del sitio base: tras uno rápido no hay nada que repintar.
      if (baseCodigo === 'completa') {
        mercadoDesfasado = true;
        recargaTrasBase = true;
      }
    }
    anotar({ evento: 'recarga', codigo: info.codigo, base: info.base ? baseCodigo : undefined, familias: [...familias], todas: comparacion.todas || undefined,
      pares: comparacion.pares.size, montajeMs, pasos, totalMs: ms(performance.now() - inicio) });
    encolar({ familias: GRANDES.filter(familia => familias.has(familia)), pares: comparacion.pares, devolver, codigo: info.codigo });
  }

  // Arranque, o vuelta tras una caída. En primer plano: lectura, activos, procesos de pintado y las familias
  // baratas. La primera pasada del resto queda de fondo y la cierra `pasoDeFondo`. Cada paso que lee de la base
  // da por atendido lo que estaba pendiente de su familia: lo lee después.
  async function todo(cliente, evento) {
    const inicio = performance.now();
    enPasada = true;
    fondo = null;
    // La primera pasada repinta todo CX (regeneradas).
    cxEnCurso = null;
    const volcado = await leerTodo(cliente);
    const volcadoInscritos = await leerInscritosPorLotes(cliente, {});
    portada = await leerPortada(cliente);
    const lecturaMs = ms(performance.now() - inicio);
    let montaje;
    let conArbol = true;
    if (publicador) {
      datos = new Datos(volcado);
      inscritos = new DatosInscritos(volcadoInscritos);
    } else {
      ({ publicador, datos, inscritos, activos } = await montar(trabajo, salida, { volcado, volcadoInscritos, volcadoPortada: portada }));
      conArbol = publicador.publicadas.size > 0;
      publicador.alPerderTrabajador = (lang, codigo) => {
        anotar({ evento: 'trabajador-perdido', lang, codigo });
        process.exit(1);
      };
      if (PUERTA_PUERTO && !puerta) {
        puerta = iniciarPuerta({
          puerto: PUERTA_PUERTO, anotar, pintar: pintarParaPuerta,
          estado: () => (publicador && datos && inscritos ? { publicador, carreraDe: carreraParaPuerta } : null),
        });
        anotar({ evento: 'puerta-abierta', puerto: PUERTA_PUERTO });
      }
      // Activos y procesos de pintado; `activos`: comprimidos y podados de despliegues anteriores.
      montaje = { montarMs: ms(performance.now() - inicio) - lecturaMs, activos: activos.mantenimiento };
    }
    publicador.abrirPasada();
    avanzar();
    pendiente.feed = false;
    ultimo.feed = Date.now();
    feed = await leerResultadosFeed(cliente);
    pendiente.temporada = false;
    ultimo.temporada = Date.now();
    pendiente.etapas = new Set();
    ultimo.etapas = Date.now();
    const pasos = await pintarBaratas(cliente, new Set(BARATAS));
    if (fuente) servido = { codigo: leerCodigo(join(fuente, '.codigo')), desde: new Date().toISOString() };
    anotar({ evento, paso: 'primer-plano', totalMs: ms(performance.now() - inicio), lecturaMs, ...montaje, pasos });
    encolar({ familias: GRANDES, pasada: { evento, inicio }, orden: conArbol ? ORDEN_FONDO : ORDEN_FONDO_SIN_ARBOL });
  }

  // Una vuelta: lee los cambios de datos, publica lo afectado y lo que toca por intervalo, y recoge el código
  // nuevo. El sitio base se rehace aparte, también durante la primera pasada.
  async function atender(cliente, senal) {
    avisarSystemd('WATCHDOG=1');
    const cambios = await senal.comprobar();
    // La previsión, al arrancar y con cada escritura del worker del tiempo (cada 4 horas).
    if (!tiempoPublicado || cambios.some(cambio => cambio.tabla === 'race_weather')) {
      publicador.publicarRuta('d/tiempo.json', await leerTiempo(cliente));
      publicador.publicarRuta('d/tiempo-mapa.json', await leerTiempoMapa(cliente));
      tiempoPublicado = true;
    }
    if (cambios.length) {
      const inicio = performance.now();
      const tablas = new Set(cambios.map(cambio => cambio.tabla));
      const carreras = [...new Set(cambios.map(cambio => cambio.raceId).filter(Boolean))];
      const cx = clasificarCambiosCx(cambios, TABLAS_CX);
      const fichasCx = [...cx.fichas];
      fichasCx.forEach(id => pendiente.fichasCx.add(id));
      if (cx.temporada) pendiente.cx = true;
      if (cx.resultados) pendiente.cxResultados = true;
      if (cx.lento) pendiente.cxLento = true;
      // La agenda abre una ficha CX según tenga mapa o guía: sus assets también la cambian. Con resultados CX
      // pendientes, la portada (Hoy y agenda, con la copa de cada manga) sale detrás de las fichas
      // (`retenerPortada`). Si no, sale al momento, y con un cambio de estructura, el panel CX de Últimos resultados.
      if (cambios.some(cambio => TABLAS_PORTADA.includes(cambio.tabla) || (cambio.cxRaceId && !TABLAS_CX.has(cambio.tabla)))) {
        if (retenerPortada()) pendiente.portada = true;
        else await publicarPortadaNueva(cliente, { conFeed: cx.estructura });
      }
      // Resultados de una carrera de la ventana de Hoy: la copa sale al momento, antes que las páginas
      // de la carrera.
      const tablasHoy = [...tablas].filter(tabla => TABLAS_HOY.has(tabla));
      const soloClasificaciones = !pendiente.hoy && tablasHoy.every(tabla => tabla === 'race_uci_stages');
      if (tablasHoy.length) pendiente.hoy = true;
      if (hoyDatos && tablas.has('race_uci_stages')) {
        const deHoy = new Set(hoyDatos.days.map(dia => dia.raceId));
        if (cambios.some(cambio => cambio.tabla === 'race_uci_stages' && deHoy.has(cambio.raceId))) pendiente.resultadosHoy = true;
      }
      if (pendiente.resultadosHoy && Date.now() - ultimo.hoy > INTERVALOS.resultadosHoy) await refrescarHoy(cliente, { soloClasificaciones });
      // Un movimiento sale antes que las carreras en que figuran el corredor o el equipo: repintarlas
      // lleva hasta medio minuto.
      if ([...tablas].some(tabla => TABLAS_MERCADO.has(tabla))) pendiente.mercado = true;
      if (pendiente.mercado && Date.now() - ultimo.mercado > INTERVALOS.mercado) await refrescarMercado(cliente);
      if ([...tablas].some(tabla => TABLAS_VIDEOS.has(tabla))) pendiente.videos = true;
      if (pendiente.videos && Date.now() - ultimo.videos > INTERVALOS.videos) await refrescarVideos(cliente);
      if (carreras.length) {
        inscritos.absorber(await leerInscritos(cliente, carreras), carreras);
        const conCompeticion = [...tablas].some(tabla => TABLAS_COMPETICION.has(tabla));
        for (const raceId of carreras) {
          const filas = await leerCarrera(cliente, raceId);
          // Perfil, mapa y orden de salida enlazan a las clasificaciones: se repintan al aparecer o
          // desaparecer una, no con cada volcado de la misma.
          if (conClasificaciones(datos.uci.get(raceId)) !== conClasificaciones(filas.uci)) pendiente.etapas.add(raceId);
          datos.reemplazarCarrera(raceId, filas);
          await publicador.publicarCarrera(raceId, [...datos.entradas(raceId), ...inscritos.entradas(raceId)]);
          if (conCompeticion && filas.race) {
            await publicarCompeticiones(publicador, { races: [filas.race], days: filas.days, broadcasts: filas.broadcasts, videos: filas.videos, assets: filas.assets, uci: filas.uci }, [raceId], generacionBase);
          }
        }
        if ([...tablas].some(tabla => TABLAS_CARRERA.has(tabla))) await publicarCarrerasPorLotes(publicador, cliente, carreras);
        if ([...tablas].some(tabla => TABLAS_ETAPA.has(tabla))) carreras.forEach(id => pendiente.etapas.add(id));
        // Los maillots del orden de salida siguen a resultados e inscritos: solo en las carreras con orden.
        if ([...tablas].some(tabla => TABLAS_MAILLOT_ORDEN.has(tabla))) {
          carreras.filter(id => datos.jornadas(id).some(dia => dia.startOrderImportedAt)).forEach(id => pendiente.etapas.add(id));
        }
      }
      if (cambios.some(cambio => TABLAS_MODAL.has(cambio.tabla) && carrerasModal.has(cambio.raceId))) pendiente.temporada = true;
      if ([...tablas].some(tabla => TABLAS_FEED.has(tabla))) pendiente.feed = true;
      if ([...tablas].some(tabla => TABLAS_TEMPORADA.has(tabla))) pendiente.temporada = true;
      if ([...tablas].some(tabla => TABLAS_BASE.has(tabla))) pendiente.base = true;
      if ([...tablas].some(tabla => TABLAS_EQUIPOS.has(tabla))) pendiente.equipos.rapido = true;
      if ([...tablas].some(tabla => TABLAS_EQUIPOS_LENTAS.has(tabla))) pendiente.equipos.lento = true;
      for (const cambio of cambios) if (cambio.raceId && TABLAS_RESULTADOS_CORREDOR.has(cambio.tabla)) pendiente.equipos.carreras.add(cambio.raceId);
      anotar({ evento: 'publicado', enPasada: enPasada || undefined, tablas: [...tablas], carreras: carreras.length, fichasCx: fichasCx.length || undefined, totalMs: ms(performance.now() - inicio) });
    }
    const ahora = Date.now();
    // La portada y Últimos resultados dependen de la hora: se vuelven a pintar cada minuto con
    // los datos que ya hay, y solo se publican si cambian.
    if (ahora - ultimo.reloj > 60_000) {
      ultimo.reloj = ahora;
      // Latido para la monitorización externa: la hora de la última vuelta.
      publicador.publicarRuta('v/latido.txt', new Date().toISOString());
      await publicarPortada(publicador, portada);
      await publicarFeed(publicador, feed, portada);
      const diaAhora = alrededorDeHoy()[1];
      if (diaProceso && diaAhora !== diaProceso) {
        // Día nuevo: los módulos fijan la fecha al cargarse (temporada de Hoy y del calendario) y la ventana se mueve.
        await interrumpirCx();
        await publicador.reiniciar();
        pendiente.hoy = true;
        ultimo.hoy = 0;
        // Edades y «próximas carreras» cambian con el día; y una vez al día, los resultados de todos.
        pendiente.equipos.todos = true;
        pendiente.videos = true;
        ultimo.videos = 0;
        // Si cambia la disciplina inicial (octubre / primer lunes de enero),
        // Ciclocross entra o sale de Hoy, Resultados y Vídeos (primer lunes de
        // marzo / tercer lunes de agosto) o cambia el año civil (feeds iCal en
        // alias_previous_years y copyright del pie), se regenera también el sitio base.
        const cambioAnio = diaProceso.slice(0, 4) !== diaAhora.slice(0, 4);
        if (cyclocrossHome(diaProceso) !== cyclocrossHome(diaAhora)
          || cyclocrossAvailable(diaProceso) !== cyclocrossAvailable(diaAhora)
          || cambioAnio) {
          pendiente.base = true;
          ultimo.base = 0;
        }
        if (cambioAnio) {
          pendiente.temporada = true;
          ultimo.temporada = 0;
          pendiente.mercado = true;
          ultimo.mercado = 0;
          encolar({ familias: ['jornadas', 'etapa', 'carrera'] });
        }
      } else {
        await publicarHoy(publicador, hoyDatos, portada, { solo: alrededorDeHoy() });
      }
      diaProceso = diaAhora;
    }
    // Una pasada CX cada vez; la de estructura, a los pocos segundos.
    const intervaloCx = pendiente.cx || pendiente.cxLento ? INTERVALOS.cx : INTERVALOS.cxFichas;
    if (!cxEnCurso && cxPendiente() && ahora - ultimo.cx > intervaloCx) {
      ultimo.cx = ahora;
      // Portada y Últimos resultados van en la pasada solo si esperan resultados; si no, salen por su cuenta.
      const conResultados = pendiente.cxResultados;
      const plan = { temporada: pendiente.cx ? cxSeason() : null, solo: pendiente.fichasCx, conPortada: conResultados && pendiente.portada,
        conFeed: conResultados && pendiente.feed, conResultados, lento: pendiente.cxLento };
      pendiente.cx = false;
      pendiente.fichasCx = new Set();
      pendiente.cxResultados = false;
      pendiente.cxLento = false;
      if (plan.conPortada) pendiente.portada = false;
      if (plan.conFeed) pendiente.feed = false;
      cxEnCurso = { plan, pasos: pasadaCx(cliente, plan) };
    }
    if (pendiente.portada && !retenerPortada()) {
      pendiente.portada = false;
      await publicarPortadaNueva(cliente, { conFeed: true });
    }
    if (hoyDatos && pendiente.hoy && ahora - ultimo.hoy > (pendiente.resultadosHoy ? INTERVALOS.resultadosHoy : INTERVALOS.hoy)) await refrescarHoy(cliente);
    if (pendiente.mercado && ahora - ultimo.mercado > INTERVALOS.mercado) await refrescarMercado(cliente);
    if (pendiente.videos && ahora - ultimo.videos > INTERVALOS.videos) await refrescarVideos(cliente);
    if (pendiente.feed && !retenerPortada() && ahora - ultimo.feed > INTERVALOS.feed) {
      ultimo.feed = ahora;
      pendiente.feed = false;
      feed = await leerResultadosFeed(cliente);
      await publicarFeed(publicador, feed, portada);
    }
    if (pendiente.temporada && ahora - ultimo.temporada > INTERVALOS.temporada) {
      ultimo.temporada = ahora;
      pendiente.temporada = false;
      await publicarTemporadas(cliente);
    }
    if (pendiente.etapas.size && ahora - ultimo.etapas > INTERVALOS.etapas) {
      ultimo.etapas = ahora;
      const solo = pendiente.etapas;
      pendiente.etapas = new Set();
      await publicarEtapas(publicador, await leerAuxiliares(cliente, solo), { solo });
    }
    // El código nuevo no espera al intervalo. Un código que solo pide el rápido lo tiene aunque haya datos
    // pendientes: el completo tarda minutos y competía con nginx en cada push (12-12-2026). Los datos esperan a
    // su intervalo, que no se reinicia.
    // Durante la primera pasada no se rehace: las dos a la vez duplican el tiempo y el pico de memoria. Lo pendiente espera.
    const baseDatos = pendiente.base && ahora - ultimo.base > INTERVALOS.base;
    if (fuente && !generandoBase && !enPasada && (baseCodigo || baseDatos)) {
      const rapida = baseCodigo === 'rapida' && !baseDatos;
      if (!rapida) {
        ultimo.base = ahora;
        pendiente.base = false;
      }
      baseCodigo = null;
      generarBase({ rapida, alTerminar: bien => {
        if (bien && mercadoDesfasado) {
          mercadoDesfasado = false;
          pendiente.mercado = true;
          pendiente.videos = true;
        }
        // Código nuevo del sitio base: carcasas de portada, resultados y calendario y plantillas de carrera y etapa.
        if (bien && recargaTrasBase) {
          recargaTrasBase = false;
          pendiente.recarga = unirRecargas(pendiente.recarga, { codigo: 'sitio-base', familias: ['carrera', 'etapa'], base: false, baseRapida: false });
        }
        // Competición, fichas CX y torneos se publican sobre el sitio base: se repasan con cada uno.
        pendiente.regeneradas = true;
      } });
      publicarEstado();
    }
    // Equipos y Corredores, de fondo y fuera de la primera pasada (que ya los pinta): un cambio de resultados espera
    // más que uno de plantillas o fichas, para juntar los de una carrera en curso.
    const equipos = pendiente.equipos;
    const sinPrisa = equipos.todos || equipos.lento || equipos.carreras.size > 0;
    if (!enPasada && (equipos.rapido || sinPrisa) && ahora - ultimo.equipos > (equipos.rapido ? INTERVALOS.equipos : INTERVALOS.equiposResultados)) {
      ultimo.equipos = ahora;
      pendiente.equipos = pedidoEquipos();
      encolar({ familias: ['equipos'], equipos });
    }
    if (pendiente.regeneradas && !generandoBase) {
      pendiente.regeneradas = false;
      encolar({ familias: ['regeneradas'] });
    }
    if (existsSync(RECARGA)) {
      const leida = JSON.parse(readFileSync(RECARGA, 'utf8'));
      rmSync(RECARGA, { force: true });
      pendiente.recarga = unirRecargas(pendiente.recarga, { codigo: leida.codigo, familias: leida.familias || [], base: Boolean(leida.base), baseRapida: Boolean(leida.baseRapida) });
    }
    if (pendiente.recarga) {
      const info = pendiente.recarga;
      pendiente.recarga = null;
      await recargar(cliente, info);
    }
  }

  for (;;) {
    let cliente = null;
    try {
      cliente = await conectar();
      const senal = new Senal(cliente);
      await senal.iniciar();
      if (senal.sinPermiso.length) anotar({ evento: 'tablas-sin-permiso', tablas: senal.sinPermiso });
      // Sin la función, las páginas salen sin maillots.
      if (!(await puedeLeerMaillots(cliente))) anotar({ evento: 'maillots-sin-permiso', funcion: FUNCION_MAILLOTS });
      clienteActual = cliente;
      // Tras una caída la previsión pudo cambiar sin que la señal lo viera.
      tiempoPublicado = false;
      await todo(cliente, publicador ? 'resincronizado' : 'inicio');
      espera = 1000;
      avisarSystemd('--ready');
      arrancado = true;
      ultimo.reloj = Date.now();
      diaProceso = alrededorDeHoy()[1];
      for (;;) {
        await atender(cliente, senal);
        // Con una pasada CX o trabajo de fondo, una tanda por vuelta (primero CX: comparten el índice de los procesos
        // de pintado); sin ellos, espera al sondeo siguiente.
        if (cxEnCurso) await pasoCx();
        else if (fondo) await pasoDeFondo();
        else await new Promise(hecho => setTimeout(hecho, SONDEO_MS));
      }
    } catch (error) {
      anotar({ evento: 'caida', error: error.message, pila: error.stack?.slice(0, 500), esperaMs: espera });
      await new Promise(hecho => setTimeout(hecho, espera));
      espera = Math.min(espera * 2, 60_000);
    } finally {
      await cliente?.end().catch(() => {});
    }
  }
}

principal().catch(error => { anotar({ evento: 'error-fatal', error: error.message, pila: error.stack?.slice(0, 500) }); process.exit(1); });

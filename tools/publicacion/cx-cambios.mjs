// Qué repinta un lote de cambios de ciclocross (servicio.mjs). La señal da la ficha de cada fila de las tablas de una
// carrera (`cxRaceId`, datos.mjs); las de clasificaciones, equipos y torneos no la tienen y repintan la temporada.

// Sin ficha: clasificaciones de torneo, equipos y torneos se ven en muchas fichas.
export const TABLAS_CX_TEMPORADA = new Set(['cx_teams', 'cx_standings_state', 'cx_tournament_standings', 'cx_tournaments']);
// Estructura de una prueba (cancelar o crear una categoría, horarios, formato de duración): pasada rápida.
export const TABLAS_CX_ESTRUCTURA = new Set(['cx_races', 'cx_race_categories']);
// Resultados: Hoy CX y Últimos resultados esperan a la ficha, para que una manga no tenga copa sin resultados en ella.
export const TABLAS_CX_RESULTADOS = new Set(['cx_results']);

/**
 * Clasifica los cambios de un lote. `tablasCx`: las tablas de ciclocross que vigila el servicio.
 * - `fichas`: carreras con cambios propios (también un mapa o una guía en `assets`).
 * - `temporada`: hay que repintar la temporada entera.
 * - `resultados`: retener Hoy CX y Últimos resultados hasta repintar las fichas.
 * - `lento`: algo más que estructura o documentos; la pasada respeta el intervalo largo.
 * - `estructura`: cambia una prueba o una categoría; el panel CX de Últimos resultados sale con la portada.
 */
export function clasificarCambiosCx(cambios, tablasCx) {
  const fichas = new Set();
  let temporada = false;
  let resultados = false;
  let lento = false;
  let estructura = false;
  for (const cambio of cambios) {
    if (cambio.cxRaceId) fichas.add(cambio.cxRaceId);
    if (!tablasCx.has(cambio.tabla)) continue;
    if (TABLAS_CX_TEMPORADA.has(cambio.tabla) || !cambio.cxRaceId) temporada = true;
    if (TABLAS_CX_RESULTADOS.has(cambio.tabla)) resultados = true;
    if (TABLAS_CX_ESTRUCTURA.has(cambio.tabla)) estructura = true;
    else lento = true;
  }
  return { fichas, temporada, resultados, lento, estructura };
}

/**
 * Las fichas y las demás pruebas de su torneo en esa temporada: el número de manga depende de las fechas, horarios y
 * cancelaciones de todas. `listas`: carreras ({ id, tournamentId, seasonKey }) del volcado nuevo y del anterior,
 * para que una prueba que cambia de torneo o se cancela repinte también el de antes.
 */
export function ampliarConTorneos(fichas, ...listas) {
  const clave = carrera => (carrera.tournamentId ? `${carrera.tournamentId}|${carrera.seasonKey}` : null);
  const torneos = new Set();
  for (const lista of listas) for (const carrera of lista || []) if (fichas.has(carrera.id) && clave(carrera)) torneos.add(clave(carrera));
  const salida = new Set(fichas);
  for (const lista of listas) for (const carrera of lista || []) if (torneos.has(clave(carrera))) salida.add(carrera.id);
  return salida;
}

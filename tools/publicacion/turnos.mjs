// El hilo que publica contesta también a la puerta de frescura (puerta.mjs): ningún recorrido largo de páginas o
// archivos lo ocupa más de TURNO_MS seguidos.
const TURNO_MS = 10;

/** Función que se espera entre un elemento y otro del recorrido: cede el hilo si ya lo ha ocupado TURNO_MS. */
export function turnos() {
  let desde = performance.now();
  return async () => {
    if (performance.now() - desde <= TURNO_MS) return;
    await new Promise(setImmediate);
    desde = performance.now();
  };
}

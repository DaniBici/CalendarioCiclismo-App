// Puerta de frescura (docs/plans/servidor-de-paginas.md). nginx la consulta (auth_request) antes de servir
// una página publicada o sus archivos (`d/`, `f/`, `v/`). Si la página no está pintada con el código vigente
// (Publicador.frescas), la puerta pinta en ese momento la unidad a la que pertenece y responde cuando está
// escrita; nginx sirve entonces el archivo, como siempre. Solo cubre las familias caras de repintar: jornadas
// e inscritos, resultados por carrera y perfil, mapa y orden de salida. El resto responde al momento.
//
// La puerta nunca bloquea la web: sin publicador, sin clave conocida, con un error o pasado el plazo
// responde 204 y nginx sirve lo que hay en disco; el plazo es corto para que un visitante no espere más de 5 s.
// Si el proceso no responde, nginx también (error_page).
import { createServer } from 'node:http';

// Rutas de las familias con directorio propio (publicador.mjs, DIRS) → prefijo de su clave.
const DIRECTORIOS = [
  ['jornada/', 'es/'],
  ['en/stage/', 'en/'],
  ['inscritos/', 'inscritos-es/'],
  ['en/startlist/', 'inscritos-en/'],
];
const ARCHIVOS = /^(d|f|v)\/(.+)\.(json|html|txt)$/;

/** Familia de pintado de una clave, o null si la puerta no la cubre. Una familia nueva pide su ruta en nginx-sitio.inc. */
export function familiaDe(clave) {
  if (/^(es|en|inscritos-es|inscritos-en)\//.test(clave)) return 'jornadas';
  if (clave.startsWith('carrera-')) return 'carrera';
  if (clave.startsWith('etapa-')) return 'etapa';
  return null;
}

/** Ruta pública (con o sin barras, con `index.html`) → ruta sin barras, como `ruta` del publicador. */
export function rutaDe(uri) {
  let ruta;
  try { ruta = decodeURIComponent(new URL(uri, 'http://puerta').pathname); } catch { return null; }
  return ruta.replace(/\/index\.html$/, '/').replace(/^\/+|\/+$/g, '');
}

/** Clave publicada que sirve `ruta`, o null. `rutas`: Publicador.rutas. */
export function claveDe(ruta, rutas) {
  if (ruta == null) return null;
  if (rutas.has(ruta)) return rutas.get(ruta);
  const archivo = ARCHIVOS.exec(ruta);
  if (archivo) return archivo[2];
  for (const [dir, prefijo] of DIRECTORIOS) {
    if (ruta.startsWith(dir) && !ruta.slice(dir.length).includes('/')) return `${prefijo}${ruta.slice(dir.length)}`;
  }
  return null;
}

/**
 * Servidor de la puerta en 127.0.0.1:`puerto`. `estado()` devuelve { publicador, carreraDe(clave) } o null
 * mientras el servicio arranca; `pintar(familia, raceId, clave)` pinta la unidad de la clave pedida. `anotar` recibe un resumen por minuto.
 */
export function iniciarPuerta({ puerto, estado, pintar, anotar, plazoMs = 5_000 }) {
  const enCurso = new Map();
  const nueva = () => ({ consultas: 0, frescas: 0, pintadas: 0, agotadas: 0, errores: 0, msMax: 0, msTotal: 0, sinCarrera: 0, ejemplosSinCarrera: [] });
  let cuenta = nueva();
  setInterval(() => {
    if (cuenta.pintadas || cuenta.errores || cuenta.agotadas || cuenta.sinCarrera) {
      anotar({ evento: 'puerta', ...cuenta, msMedio: cuenta.pintadas ? Math.round(cuenta.msTotal / cuenta.pintadas) : 0, msTotal: undefined,
        ejemplosSinCarrera: cuenta.ejemplosSinCarrera.length ? cuenta.ejemplosSinCarrera : undefined });
    }
    cuenta = nueva();
  }, 60_000).unref();

  // Una pintura por página pedida, salvo perfil, mapa y orden, que se pintan juntos por jornada.
  const unidad = (familia, raceId, pagina, dia) => {
    const clave = familia === 'etapa' ? `${familia}|${dia ?? raceId}` : `${familia}|${pagina}`;
    if (!enCurso.has(clave)) {
      const inicio = performance.now();
      enCurso.set(clave, pintar(familia, raceId, pagina)
        .then(() => {
          const ms = Math.round(performance.now() - inicio);
          cuenta.pintadas++;
          cuenta.msTotal += ms;
          cuenta.msMax = Math.max(cuenta.msMax, ms);
        })
        .catch(error => { cuenta.errores++; anotar({ evento: 'puerta-error', familia, raceId, error: error.message }); })
        .finally(() => enCurso.delete(clave)));
    }
    return enCurso.get(clave);
  };

  async function atender(uri) {
    const actual = estado();
    if (!actual) return;
    const { publicador, carreraDe } = actual;
    const clave = claveDe(rutaDe(uri), publicador.rutas);
    const familia = clave && familiaDe(clave);
    if (!familia) return;
    cuenta.consultas++;
    if (publicador.frescas.has(clave)) { cuenta.frescas++; return; }
    const raceId = carreraDe(clave, familia);
    if (!raceId) {
      cuenta.sinCarrera++;
      if (cuenta.ejemplosSinCarrera.length < 5) cuenta.ejemplosSinCarrera.push(clave);
      return;
    }
    let plazo;
    const agotado = new Promise(hecho => { plazo = setTimeout(() => hecho('agotado'), plazoMs); });
    if (await Promise.race([unidad(familia, raceId, clave, publicador.publicadas.get(clave)?.dayId), agotado]) === 'agotado') cuenta.agotadas++;
    clearTimeout(plazo);
  }

  const servidor = createServer((peticion, respuesta) => {
    atender(peticion.headers['x-original-uri'] || peticion.url)
      .catch(() => { cuenta.errores++; })
      .finally(() => { respuesta.writeHead(204); respuesta.end(); });
  });
  servidor.listen(puerto, '127.0.0.1');
  return servidor;
}

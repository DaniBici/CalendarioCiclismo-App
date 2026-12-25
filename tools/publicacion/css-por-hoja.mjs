// Cada hoja de /a/ sin las reglas de las páginas que no la usan. css/app.css y las demás se escriben enteras: aquí,
// al construir, se quita de cada hoja la regla que pide una clase o un id que no aparece en nada de lo que forma
// sus páginas (renderizadores, JS del navegador, scripts comunes y plantillas HTML). Los textos salen de los grafos
// de importación: no hay listas de clases que mantener.
//
// Ante la duda, la regla se queda: una clase cuenta como usada si su nombre aparece en cualquier sitio (también en
// un comentario) o si encaja con un trozo compuesto (`res-cat--${x}`, `${base}__pie`), y lo que va dentro de :is(),
// :not(), :has() y similares no se mira. Comprobación contra lo publicado: comprobar-css.mjs.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';

import { crearGrafos } from './grafos.mjs';

// Qué forma las páginas de cada hoja: sus familias, sus islas y de dónde sale la estructura que el sitio base les da
// (plantillas HTML, carpetas de plantillas y generadores).
const GENERADORES = ['tools/site/gen_og_pages.py', 'tools/site/results_routes.py', 'tools/site/cx_calendar.py', 'tools/site/results-views.mjs'];
export const HOJAS = {
  // Jornadas e inscritos los pinta el propio trabajador.
  app: {
    familias: ['regeneradas'], islas: ['jornada', 'inscritos', 'competicion'],
    base: ['tools/publicacion/trabajador.mjs', 'jornada.html', 'inscritos.html', 'competicion.html', ...GENERADORES],
  },
  portada: {
    familias: ['portada', 'proximas', 'resultados', 'regeneradas'], islas: ['portada', 'proximas', 'resultados', 'cx', 'torneo'],
    base: ['index.html', 'en/index.html', 'ciclocross.html', 'hoy', 'en/today', 'proximas', 'en/upcoming', 'carretera', 'en/road', 'resultados', 'en/results', ...GENERADORES],
  },
  'calendario-pub': { familias: ['calendario'], islas: ['calendario'], base: ['calendario', 'en/calendar'] },
  'carrera-pub': { familias: ['carrera', 'etapa'], islas: ['carrera', 'etapa'], base: ['resultados.html', 'perfil.html', 'mapa.html', 'orden-salida.html', 'tools/site/prerender-resultados.mjs', ...GENERADORES] },
  'hoy-pub': { familias: ['hoy'], islas: ['hoy'], base: ['hoy', 'en/today'] },
  'equipos-pub': { familias: ['equipos'], islas: ['equipos'], base: ['fichajes', 'en/transfers'] },
  'fichajes-pub': { familias: ['mercado'], islas: ['fichajes'], base: ['fichajes', 'en/transfers', 'tools/site/prerender-fichajes.mjs'] },
  'videos-pub': { familias: ['videos'], islas: ['videos'], base: ['videos', 'en/videos', 'tools/site/prerender-videos.mjs'] },
  'campeonatos-pub': { familias: ['regeneradas'], islas: ['campeonatos'], base: ['campeonatos-nacionales-2026.html', 'en/2026-national-championships', 'tools/site/prerender-auxiliares.mjs'] },
};
// En todas las páginas, además de lo que importan los procesos de pintado.
const COMUNES = ['js/shared.js', 'js/header-html.js', 'js/cookie-consent.js', 'js/analytics.js', 'js/apps-modal.js', 'js/lang-switch.js', 'js/theme.js', 'js/buscador.js'];
// Clases que pone una biblioteca externa y no están en el código.
const EXTERNAS = /^maplibregl-/;

// Lo que nombra un texto: palabras enteras y trozos de nombres compuestos al ejecutar.
function nombresDe(texto) {
  const palabras = new Set(texto.match(/[A-Za-z_][\w-]*/g));
  const prefijos = new Set();
  const sufijos = new Set();
  // `cat--${x}`, 'cat--' + x
  for (const [, prefijo] of texto.matchAll(/([A-Za-z_][\w-]*[-_])(?=\$\{|['"`])/g)) prefijos.add(prefijo);
  for (const [, prefijo] of texto.matchAll(/([A-Za-z_][\w-]{2,})(?=\$\{|['"`]\s*\+)/g)) prefijos.add(prefijo);
  // `${base}--activa`, base + '__pie'
  for (const [, sufijo] of texto.matchAll(/(?:\}|\+\s*['"`])([-_]{1,2}[A-Za-z][\w-]*)/g)) sufijos.add(sufijo);
  return { palabras, prefijos, sufijos };
}

/** Función que dice si una clase o un id puede salir de esos textos. */
function conocidos(nombrados) {
  const prefijos = [...new Set(nombrados.flatMap(({ prefijos: suyos }) => [...suyos]))];
  const sufijos = [...new Set(nombrados.flatMap(({ sufijos: suyos }) => [...suyos]))];
  const vistos = new Map();
  return nombre => {
    if (!vistos.has(nombre)) {
      vistos.set(nombre, EXTERNAS.test(nombre) || nombrados.some(({ palabras }) => palabras.has(nombre))
        || prefijos.some(prefijo => nombre.startsWith(prefijo)) || sufijos.some(sufijo => nombre.endsWith(sufijo)));
    }
    return vistos.get(nombre);
  };
}

// El selector sin lo que va entre paréntesis (:is, :not, :has, :nth-child…) ni entre corchetes.
function sinArgumentos(selector) {
  let salida = '';
  let nivel = 0;
  for (const caracter of selector) {
    if (caracter === '(' || caracter === '[') nivel++;
    if (!nivel) salida += caracter;
    if (caracter === ')' || caracter === ']') nivel--;
  }
  return salida;
}

// Clases e ids sin los que el selector no puede encajar.
const exigidos = selector => [...sinArgumentos(selector).matchAll(/[.#]((?:[\w-]|\\.|[^\x00-\x7f])+)/g)].map(match => match[1].replace(/\\(.)/g, '$1'));

/** `css` sin los selectores que piden un nombre que `usado` no conoce; entera si no hay `usado`. */
export function podarCss(css, usado) {
  if (!usado) return css;
  const raiz = postcss.parse(css);
  raiz.walkRules(regla => {
    if (regla.parent.type === 'atrule' && /keyframes$/i.test(regla.parent.name)) return;
    const quedan = regla.selectors.filter(selector => exigidos(selector).every(usado));
    if (!quedan.length) regla.remove();
    else if (quedan.length < regla.selectors.length) regla.selectors = quedan;
  });
  // Los bloques @media y @supports que se quedan vacíos, de dentro a fuera.
  raiz.walkAtRules(bloque => {
    let actual = bloque;
    while (actual?.type === 'atrule' && actual.nodes && !actual.nodes.length) {
      const padre = actual.parent;
      actual.remove();
      actual = padre;
    }
  });
  return raiz.toString();
}

const htmlBajo = (raiz, ruta) => (ruta.endsWith('.html') ? [ruta]
  : readdirSync(join(raiz, ruta), { withFileTypes: true }).flatMap(entrada => (entrada.isDirectory() || entrada.name.endsWith('.html') ? htmlBajo(raiz, `${ruta}/${entrada.name}`) : [])));

// Por hoja, los archivos que forman sus páginas.
async function archivosPorHoja(raiz, build) {
  const { grafo, conCargas } = crearGrafos(raiz, build);
  const publicacion = readdirSync(join(raiz, 'tools/publicacion'));
  const familias = publicacion.filter(nombre => /^familia-[a-z-]+\.mjs$/.test(nombre));
  const comunes = [
    ...await grafo('tools/publicacion/trabajador.mjs', familias), ...(await Promise.all(COMUNES.map(archivo => grafo(archivo)))).flat(),
    ...readdirSync(join(raiz, 'tools/publicacion/cliente')).filter(nombre => nombre.startsWith('pre-pintado')).map(nombre => `tools/publicacion/cliente/${nombre}`),
    'tools/publicacion/construir.mjs', 'i18n/en.json',
  ];
  const salida = {};
  for (const [hoja, { familias: suyas, islas, base }] of Object.entries(HOJAS)) {
    const archivos = new Set(comunes);
    const entradas = [...suyas.map(nombre => `tools/publicacion/familia-${nombre}.mjs`), ...islas.map(nombre => `tools/publicacion/cliente/isla-${nombre}.js`), ...base];
    // Sin una de sus fuentes no se sabe qué usa: esa hoja se queda entera.
    const falta = entradas.find(entrada => !existsSync(join(raiz, entrada)));
    if (falta) {
      console.warn(`css-por-hoja: no existe ${falta}; la hoja ${hoja} se publica entera`);
      continue;
    }
    for (const entrada of entradas) {
      if (/\.m?js$/.test(entrada)) {
        // De un prerender del sitio base, solo las cargas suyas: comparte utilidades con los demás.
        const cargas = entrada.startsWith('tools/site/') ? entrada : 'tools/publicacion/';
        for (const archivo of await conCargas(entrada, entrada.endsWith('trabajador.mjs') ? familias : [], cargas)) archivos.add(archivo);
      } else if (entrada.endsWith('.py')) archivos.add(entrada);
      else htmlBajo(raiz, entrada).forEach(archivo => archivos.add(archivo));
    }
    salida[hoja] = [...archivos].filter(archivo => existsSync(join(raiz, archivo)));
  }
  return salida;
}

/**
 * Por hoja, la función que dice si una clase o un id puede salir en sus páginas; sin ella, la hoja va entera.
 * `build`: el de esbuild.
 */
export async function nombresPorHoja(raiz, build) {
  const nombrados = new Map();
  const leer = archivo => nombrados.get(archivo) ?? nombrados.set(archivo, nombresDe(readFileSync(join(raiz, archivo), 'utf8'))).get(archivo);
  return Object.fromEntries(Object.entries(await archivosPorHoja(raiz, build)).map(([hoja, archivos]) => [hoja, conocidos(archivos.map(leer))]));
}

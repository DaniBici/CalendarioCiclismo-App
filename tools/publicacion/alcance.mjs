#!/usr/bin/env node
// Alcance de un despliegue de código: qué hay que hacer con el publicador para llevar a la web los archivos
// cambiados. Lee los grafos de importación del código nuevo con esbuild en cada llamada: no hay listas guardadas.
//
//   git diff --name-only A B | node tools/publicacion/alcance.mjs [--raiz <checkout>] [--esbuild <node_modules>]
//
// Responde con un JSON en la salida estándar:
//   modo: 'nada' | 'base' | 'caliente' | 'reinicio'
//   familias: familias del publicador que hay que repintar (solo en 'caliente')
//   base: si hay que rehacer el sitio base
//   baseRapida: si basta con reempaquetar el JS y el CSS del sitio base existente (vps/base.sh --rapido)
//   motivo: el primer archivo que obliga a reiniciar, o null
//
// 'reinicio' para, copia y arranca el servicio. Lo pide cualquier archivo que importe el proceso principal (su
// grafo, con las importaciones dinámicas de ruta literal) y cualquier archivo que no encaje en otra regla.
// El proceso principal no pinta: los renderizadores de js/ que las familias cargan con load('js/…') solo corren en
// los procesos de pintado (trabajador.mjs), que una recarga sustituye sin parar el servicio. Por eso esas cargas no
// cuentan para el grafo del principal. Un módulo que el principal necesite se importa con ruta literal, nunca con
// load(). El grafo común de los procesos de pintado (cabecera, pie, jornadas e inscritos) repinta todas las
// familias en caliente.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const opcion = (nombre, porDefecto) => { const at = process.argv.indexOf(`--${nombre}`); return at === -1 ? porDefecto : process.argv[at + 1]; };

// Lo que ni base.sh ni el publicador usan. El mismo filtro que deploy/publicador-vps/desplegar-codigo.sh.
const IGNORADO = [
  /^(android-app|ios-app|supabase|workers|archive|\.github|\.agents|\.claude)\//, /^deploy\/(?!publicador-vps\/)/, /^docs\/(?!cc-cx-points-schemes\.json$)/, /^(AGENTS|CLAUDE)\.md$/, /(^|\/)__tests__\//,
  /^scripts\/(?!db\/)/, /^tools\/(og|gpx-to-profile|apps-iconos)\//, /^tools\/(seed-classification-colors|static-server)\.mjs$/,
  /^(\.gitignore|\.ignore|deno\.lock|knip\.json|vitest\.config\.js|README\.md)$/,
];
// Herramientas de tools/publicacion/ que el servicio no ejecuta: comprobaciones y medidas en local, y lo que
// corre en cada despliegue desde la copia nueva (este clasificador y la espera del despliegue).
const SIN_SERVICIO = /^tools\/publicacion\/((comprobar[a-z-]*|medir|ciclo|alcance|esperar-despliegue)\.mjs|README\.md|vps\/(?!base\.sh$)[^/]+)$/;
// Fuera de los grafos y también del proceso principal: SQL, dependencias, unidades y nginx.
const NUCLEO = [/^tools\/publicacion\/(?!familia-)[^/]+$/, /^tools\/site\/.*\.sql$/, /^package(-lock)?\.json$/, /^scripts\/db\//, /^deploy\/publicador-vps\//];
// Familias que pinta el grafo común de los procesos de pintado, además de las de familia-*.mjs.
const FAMILIA_COMUN = 'jornadas';
// Lo que construirActivos empaqueta o copia al árbol: el manifiesto de activos decide al recargar si basta con
// reescribir los nombres o si cambia el contenido de una familia.
const ACTIVOS = [/^(js|css|fonts|flags)\//, /^tools\/publicacion\/cliente\//, /^i18n\/en\.json$/, /^(favicon[^/]*|apple-touch-icon\.png|manifest\.json)$/];
// Entradas de vps/base.sh. Las páginas publicadas toman de ellas plantillas, cabeceras y el carcasón de portada,
// resultados y calendario: el servicio las repinta tras el sitio base nuevo.
const BASE = [
  /^[^/]+\.(html|txt)$/, /^(CNAME|\.nojekyll|sw\.js|LICENSE|THIRD-PARTY-NOTICES\.md|favicon[^/]*|apple-touch-icon\.png|manifest\.json)$/, /^\.well-known\//,
  /^(css|js|flags|fonts|i18n|en|abierto|about|apoyar|apps|calendario|carretera|fichajes|hoy|panel|proximas|resultados|suscripcion|videos)\//,
  /^tools\/site\//, /^tools\/build-i18n-html\.py$/, /^docs\/cc-cx-points-schemes\.json$/, /^tools\/publicacion\/vps\/base\.sh$/,
];

// Del sitio base, lo que vps/base.sh --rapido rehace: JS y CSS empaquetados y versionados. Un módulo que lee el
// prerender del sitio base (tools/site/*.mjs) cambia también sus páginas y pide el sitio base completo.
const BASE_RAPIDA = /^(js|css|fonts|flags)\//;

const algun = (patrones, archivo) => patrones.some(patron => patron.test(archivo));

async function grafos(raiz, esbuildDe) {
  const { build } = createRequire(join(esbuildDe, 'package.json'))('esbuild');
  const dir = join(raiz, 'tools/publicacion');
  // Lo que importa un módulo, también por import() con literal; `fuera`, módulos que no se siguen.
  // Los mismos renderizadores se cargan desde varias familias: cada grafo se calcula una vez.
  const calculados = new Map();
  const grafo = (entrada, fuera = []) => {
    const clave = `${entrada}|${fuera.join()}`;
    if (!calculados.has(clave)) calculados.set(clave, calcular(entrada, fuera));
    return calculados.get(clave);
  };
  const calcular = async (entrada, fuera) => {
    const externos = { name: 'fuera', setup(b) { b.onResolve({ filter: /familia(s)?-[a-z-]+\.mjs$/ }, args => (fuera.some(nombre => args.path.endsWith(nombre)) ? { path: args.path, external: true } : null)); } };
    const resultado = await build({
      entryPoints: [join(raiz, entrada)], absWorkingDir: raiz, bundle: true, platform: 'node', format: 'esm', write: false, metafile: true,
      packages: 'external', logLevel: 'silent', plugins: [externos],
      loader: { '.sql': 'text', '.html': 'text', '.css': 'empty', '.svg': 'text', '.woff2': 'empty', '.png': 'empty' },
    });
    return Object.keys(resultado.metafile.inputs).filter(ruta => !ruta.includes('node_modules'));
  };
  // Los renderizadores cargan sus módulos con load('ruta'), una importación dinámica sin literal que esbuild no sigue.
  // En el proceso principal y en los de pintado se siguen las de tools/publicacion/; en el prerender del sitio base,
  // las de tools/site/.
  const conCargas = async (entrada, fuera = [], desde = 'tools/publicacion/') => {
    const archivos = new Set(await grafo(entrada, fuera));
    for (const archivo of [...archivos].filter(ruta => ruta.startsWith(desde))) {
      const texto = readFileSync(join(raiz, archivo), 'utf8');
      // load('js/…') y también import(pathToFileURL(join(ROOT, 'js/…')).href).
      for (const [, cargado, unido] of texto.matchAll(/\bload\(['"]([^'"]+)['"]\)|\bimport\(\s*pathToFileURL\(\s*join\(ROOT,\s*['"]([^'"]+\.m?js)['"]\)/g)) {
        // Una ruta generada al construir (js/config.js) no está en el checkout.
        if (!existsSync(join(raiz, cargado || unido))) continue;
        for (const ruta of await grafo(cargado || unido)) archivos.add(ruta);
      }
    }
    return archivos;
  };
  const modulos = readdirSync(dir).filter(nombre => /^familia-[a-z-]+\.mjs$/.test(nombre));
  // Sin las cargas load('js/…'): en el proceso principal no se ejecutan.
  const nucleo = new Set(await grafo('tools/publicacion/servicio.mjs'));
  // Los procesos de pintado sin las familias: cabecera, pie, jornadas e inscritos, comunes a todas.
  const pintado = await conCargas('tools/publicacion/trabajador.mjs', modulos);
  const familias = {};
  for (const modulo of modulos) familias[modulo.replace(/^familia-|\.mjs$/g, '')] = await conCargas(`tools/publicacion/${modulo}`);
  const prerender = new Set();
  for (const nombre of readdirSync(join(raiz, 'tools/site')).filter(nombre => nombre.endsWith('.mjs'))) {
    for (const ruta of await conCargas(`tools/site/${nombre}`, [], 'tools/site/')) prerender.add(ruta);
  }
  return { nucleo, pintado, familias, prerender };
}

export async function alcance(archivos, { raiz, esbuildDe = join(raiz, 'node_modules') }) {
  const relevantes = archivos.filter(archivo => archivo && !algun(IGNORADO, archivo) && !SIN_SERVICIO.test(archivo));
  const reinicio = motivo => ({ modo: 'reinicio', familias: [], base: true, baseRapida: false, motivo });
  if (!relevantes.length) return { modo: 'nada', familias: [], base: false, baseRapida: false, motivo: null };
  const { nucleo, pintado, familias, prerender } = await grafos(raiz, esbuildDe);
  const afectadas = new Set();
  let base = false;
  let baseRapida = true;
  let caliente = false;
  for (const archivo of relevantes) {
    // base.sh corre entero en cada sitio base: no lo lee el servicio.
    const deBase = archivo === 'tools/publicacion/vps/base.sh';
    if (nucleo.has(archivo) || (!deBase && !pintado.has(archivo) && algun(NUCLEO, archivo))) return reinicio(archivo);
    let conocido = false;
    if (pintado.has(archivo)) {
      afectadas.add(FAMILIA_COMUN);
      Object.keys(familias).forEach(familia => afectadas.add(familia));
      conocido = true;
      caliente = true;
    }
    for (const [familia, grafo] of Object.entries(familias)) {
      if (grafo.has(archivo)) { afectadas.add(familia); conocido = true; }
    }
    if (conocido || algun(ACTIVOS, archivo)) { caliente = true; conocido = true; }
    if (algun(BASE, archivo)) {
      base = true;
      conocido = true;
      if (!BASE_RAPIDA.test(archivo) || prerender.has(archivo)) baseRapida = false;
    }
    if (!conocido) return reinicio(archivo);
  }
  return { modo: caliente ? 'caliente' : 'base', familias: [...afectadas].sort(), base, baseRapida: base && baseRapida, motivo: null };
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const raiz = resolve(opcion('raiz', '.'));
  const archivos = readFileSync(0, 'utf8').split('\n').map(linea => linea.trim()).filter(Boolean);
  process.stdout.write(`${JSON.stringify(await alcance(archivos, { raiz, esbuildDe: opcion('esbuild', join(raiz, 'node_modules')) }))}\n`);
}

// Grafos de importación del publicador, calculados con esbuild en cada llamada: los usan el alcance de un
// despliegue (alcance.mjs) y las hojas de estilo por página (css-por-hoja.mjs).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function crearGrafos(raiz, build) {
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
  return { grafo, conCargas };
}

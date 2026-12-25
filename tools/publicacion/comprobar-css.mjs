#!/usr/bin/env node
// Comprueba que las hojas por página (css-por-hoja.mjs) conservan lo que usa lo publicado: recorre los HTML de un
// árbol, mira qué hoja carga cada uno y avisa de las clases e ids con reglas en css/ que esa hoja no reconocería.
//
//   node tools/publicacion/comprobar-css.mjs --arbol /var/lib/cc-publicador/arbol [--bajo hoy,equipos] [--una-de 10]
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

import { nombresPorHoja } from './css-por-hoja.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argumentos = process.argv.slice(2);
const opcion = (nombre, porDefecto) => { const at = argumentos.indexOf(`--${nombre}`); return at === -1 ? porDefecto : argumentos[at + 1]; };
const arbol = opcion('arbol');
const unaDe = Number(opcion('una-de', 1));

const hojasDe = carpeta => readdirSync(join(RAIZ, carpeta)).filter(nombre => nombre.endsWith('.css')).map(nombre => readFileSync(join(RAIZ, carpeta, nombre), 'utf8'));
const conRegla = new Set([...hojasDe('css'), ...hojasDe('tools/publicacion/cliente')].flatMap(css => css.match(/(?<=[.#])[A-Za-z_][\w-]*/g) || []));
const usados = await nombresPorHoja(RAIZ, build);

function* paginas(ruta) {
  for (const entrada of readdirSync(join(arbol, ruta), { withFileTypes: true })) {
    const hija = join(ruta, entrada.name);
    if (entrada.isDirectory()) yield* paginas(hija);
    else if (entrada.name.endsWith('.html')) yield hija;
  }
}

const faltan = new Map();
const miradas = {};
let vistas = 0;
for (const bajo of opcion('bajo', '').split(',')) {
  for (const pagina of paginas(bajo)) {
    if (vistas++ % unaDe) continue;
    const html = readFileSync(join(arbol, pagina), 'utf8');
    const hojas = Object.keys(usados).filter(hoja => html.includes(`/a/${hoja}-`));
    for (const hoja of hojas) miradas[hoja] = (miradas[hoja] || 0) + 1;
    if (!hojas.length) continue;
    for (const [, valor] of html.matchAll(/\s(?:class|id)="([^"]*)"/g)) {
      for (const nombre of valor.split(/\s+/)) {
        if (!conRegla.has(nombre)) continue;
        for (const hoja of hojas) if (!usados[hoja](nombre) && !faltan.has(`${hoja} ${nombre}`)) faltan.set(`${hoja} ${nombre}`, pagina);
      }
    }
  }
}
console.log(JSON.stringify({ paginas: miradas, faltan: Object.fromEntries(faltan) }, null, 1));
process.exitCode = faltan.size ? 1 : 0;

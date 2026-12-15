#!/usr/bin/env node
// Espera a que la web sirva un commit y dice cuánto ha tardado. Lee /v/codigo.json, que el publicador escribe
// al terminar el primer plano de cada despliegue (tools/publicacion/servicio.mjs, publicarEstado):
//   codigo: commit que pintan los procesos de pintado; desde: cuándo empezó a servirse;
//   pendientes: lo que aún se repinta de fondo (la puerta lo pinta al pedirlo); base: commit del sitio base.
//
//   node tools/publicacion/esperar-despliegue.mjs [commit] [--origen https://calendariociclismo.app] [--plazo 600] [--fondo]
//
// Sin commit, el de origin/main. Lanzado justo después del push, el tiempo que da es el de push a página visible.
// Con --fondo, espera también a que no quede nada por repintar. Sale con 1 si se agota el plazo (segundos).
// Un commit que no toca la web (docs, apps, pruebas) no cambia lo servido: no hay nada que esperar.
import { execFileSync } from 'node:child_process';

const argumentos = process.argv.slice(2);
const opcion = (nombre, porDefecto) => { const at = argumentos.indexOf(`--${nombre}`); return at === -1 ? porDefecto : argumentos[at + 1]; };
const git = (...orden) => execFileSync('git', orden, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const origen = opcion('origen', 'https://calendariociclismo.app');
const plazo = Number(opcion('plazo', 600));
const hastaElFondo = argumentos.includes('--fondo');
const pedido = argumentos[0] && !argumentos[0].startsWith('--') ? argumentos[0] : 'origin/main';
const commit = git('rev-parse', pedido);

// El commit servido contiene al pedido si es el mismo o un descendiente.
function contiene(servido) {
  if (!servido) return false;
  if (servido === commit) return true;
  try { git('merge-base', '--is-ancestor', commit, servido); return true; } catch { return false; }
}

const inicio = Date.now();
const segundos = () => ((Date.now() - inicio) / 1000).toFixed(0);
let visible = false;
console.log(`Esperando ${commit.slice(0, 11)} en ${origen}`);
for (;;) {
  let estado = null;
  try {
    const respuesta = await fetch(`${origen}/v/codigo.json?${Date.now()}`, { cache: 'no-store' });
    if (respuesta.ok) estado = await respuesta.json();
  } catch { /* La red falla un momento: se vuelve a preguntar. */ }
  if (estado && contiene(estado.codigo)) {
    if (!visible) {
      visible = true;
      const quedan = estado.pendientes.length ? `; de fondo quedan ${estado.pendientes.join(', ')}` : '';
      console.log(`[${segundos()} s] Servido ${estado.codigo.slice(0, 11)} desde ${estado.desde}${quedan}`);
      console.log(`Sitio base: ${contiene(estado.base) ? 'al día' : `pendiente (${estado.generandoBase ? 'generándose' : 'en cola'})`}`);
    }
    if (!hastaElFondo || !estado.pendientes.length) {
      if (hastaElFondo) console.log(`[${segundos()} s] Nada pendiente de fondo`);
      process.exit(0);
    }
  }
  if (Date.now() - inicio > plazo * 1000) {
    console.error(`[${segundos()} s] Plazo agotado. Servido: ${estado?.codigo?.slice(0, 11) || 'sin respuesta'}`);
    process.exit(1);
  }
  await new Promise(hecho => setTimeout(hecho, 1000));
}

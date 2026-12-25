// Cintillo del código de hoy sobre un elemento mínimo. Módulo propio: lo usan portada, Hoy, regeneradas y Próximas, y
// sin él cada una importaría familia-portada.mjs entera (tools/publicacion/alcance.mjs sigue las importaciones).
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clienteEstatico } from './cliente/cliente-estatico.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const load = file => import(pathToFileURL(join(ROOT, file)).href);

/**
 * Cintillo de `ambitos` con el código de hoy sobre un elemento mínimo y los datos publicados: el
 * HTML lleva todas las entradas, con la primera visible; el navegador lo monta después para rotar.
 */
export async function crearCintillo() {
  const { supabase } = await load('js/shared.js');
  const { initCintillo } = await load('js/cintillo.js');
  return async function cintillo(datos, ambitos) {
    const area = { innerHTML: '', addEventListener() {} };
    const flecha = { disabled: false, addEventListener() {} };
    const elemento = {
      hidden: true, html: '',
      set innerHTML(valor) { this.html = valor; },
      get innerHTML() { return this.html; },
      querySelector: selector => (selector === '.giro-text-area' ? area : flecha),
      addEventListener() {}, contains: () => false,
    };
    const documento = globalThis.document;
    const original = { getElementById: documento.getElementById, hidden: documento.hidden, from: supabase.from, rpc: supabase.rpc };
    documento.getElementById = id => (id === 'giroCountdown' ? elemento : null);
    documento.hidden = true;
    const estatico = clienteEstatico(async () => datos);
    supabase.from = estatico.from;
    supabase.rpc = estatico.rpc;
    try {
      await initCintillo(ambitos);
    } finally {
      documento.getElementById = original.getElementById;
      documento.hidden = original.hidden;
      supabase.from = original.from;
      supabase.rpc = original.rpc;
    }
    if (elemento.hidden) return '';
    return elemento.html
      .replace('<div class="giro-text-area"></div>', `<div class="giro-text-area">${area.innerHTML}</div>`)
      .replace(/data-direction="prev"/, 'data-direction="prev" disabled');
  };
}

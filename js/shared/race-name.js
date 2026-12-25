// @ts-check
import { getLang } from '../i18n.js';

// ── Nombre de carrera según idioma ──────────────────────────────
/** @param {Race|null|undefined} race */
export function raceName(race) {
  if (!race) return '';
  if (getLang() === 'en' && race.nameEn) return race.nameEn;
  return race.name || '';
}

// El símbolo ♀ solo: un lector lo lee «signo femenino» o lo calla del todo.
// El texto oculto lo dice; el glifo queda decorativo (WCAG 1.1.1 y 1.4.1).
export function femaleMark({ style = '', cls = '' } = {}) {
  const label = getLang() === 'en' ? 'Women' : 'Femenino';
  const attrs = (cls ? ` class="${cls}"` : '') + (style ? ` style="${style}"` : '');
  return ` <span${attrs} aria-hidden="true">♀</span>` +
         `<span class="sr-only">${label}</span>`;
}

// ── Detecta si el nombre de la carrera ya implica género femenino ─
/** @param {string} n */
export const nameImpliesFemale = n => /femenino|femenina|féminas|femeninos|f[eé]minin[e]?|femmes|women|ladies|donne|dames|elite women/i.test(n);

// ♀ explícito solo cuando nada más lo indica: ni el nombre, ni la categoría
// WWT ni el filtro femenino/WWT activo (misma regla que categoryBadge).
/** @param {Pick<Race, 'gender'|'name'|'uciCategory'>} [race] */
export function needsFemaleMark({ gender, name, uciCategory } = {}, activeCat = '') {
  return gender === 'female' && !nameImpliesFemale(name || '') && !/WWT$/.test(uciCategory || '')
    && activeCat !== 'female' && activeCat !== 'wwt';
}

// Con el filtro femenino/WWT activo (y en fichas de equipos femeninos y corredoras)
// el nombre prescinde del sufijo femenino y de ♀, salvo en las pruebas cuyo
// nombre propio lo contiene.
export function cleanFeminineName(name, activeCat) {
  if (!name || (activeCat !== 'female' && activeCat !== 'wwt')) return name;
  const sinSimbolo = String(name).replace(/\s*♀\s*/g, ' ').trim().replace(/\s{2,}/g, ' ');
  if (/women cycling pro|sanremo women|veneto women|tour de feminin/i.test(sinSimbolo)) return sinSimbolo || name;
  const cleaned = sinSimbolo
    .replace(/\s*\b(women'?s?\s+elite|femenino|femenina|féminas|femeninos|féminin|féminine|femmes|women'?s?|ladies|donne|dames|elite women|emakumeen|pour dames)\b\s*/gi, ' ')
    .trim().replace(/\s{2,}/g, ' ').replace(/^[\s\-–]+|[\s\-–]+$/g, '');
  return cleaned || sinSimbolo || name;
}

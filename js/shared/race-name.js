// @ts-check
import { getLang } from '../i18n.js';

// ── Nombre de carrera según idioma ──────────────────────────────
/** @param {Race|null|undefined} race */
export function raceName(race) {
  if (!race) return '';
  if (getLang() === 'en' && race.nameEn) return race.nameEn;
  return race.name || '';
}

const FEMALE_BADGE_SVG = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="9" y1="18" x2="15" y2="18"/></svg>';

// Distintivo pasivo único de género femenino (pastilla neutra, igual en todas
// las vistas y plataformas). El SVG es decorativo y el texto oculto lo anuncia
// a lectores de pantalla (WCAG 1.1.1 y 1.4.1).
export function femaleMark({ cls = '' } = {}) {
  const label = getLang() === 'en' ? 'Women' : 'Femenino';
  const classes = cls ? `badge badge--female ${cls}` : 'badge badge--female';
  return `<span class="${classes}" title="${label}">${FEMALE_BADGE_SVG}<span class="sr-only">${label}</span></span>`;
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

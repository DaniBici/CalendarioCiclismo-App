// ─────────────────────────────────────────────────────────────────
//  Orden de la agenda de Hoy. Un único criterio para web, iOS y
//  Android (RaceLogic.sortTodayAgenda):
//    1. Destacadas primero (solo en los órdenes por nivel y por categoría).
//    2. Carreras sin jornada publicada y canceladas al final.
//    3. Modo: nivel de la lista (races.levelSortIndex, de mayor a menor),
//       categoría, primera hora de TV u hora de meta.
//    4. Desempate: campeonatos nacionales, gran vuelta, categoría,
//       sexo, hora de salida, sector A/B y nombre.
//  El miniperfil no interviene en el orden.
// ─────────────────────────────────────────────────────────────────

import { compareChampionships } from '../campeonatos-config.js';
import { raceCategoryRank, genderRank, grandTourRank, tsSeconds } from './race-order.js';

const NO_TIME = 999999;

function isAgendaTail(item) {
  return !!(item?._placeholder || item?._race?.isCancelled);
}

function compareAgendaByCategory(a, b) {
  const tail = Number(isAgendaTail(a)) - Number(isAgendaTail(b));
  if (tail) return tail;
  const rA = a._race || {}, rB = b._race || {};
  const cn = compareChampionships(rA, a, rB, b);
  if (cn) return cn;
  const gt = grandTourRank(rA) - grandTourRank(rB);
  if (gt) return gt;
  const cat = raceCategoryRank(rA) - raceCategoryRank(rB);
  if (cat) return cat;
  const gen = genderRank(rA.gender) - genderRank(rB.gender);
  if (gen) return gen;
  const time = (tsSeconds(a.neutralStartTimeUtc) ?? NO_TIME) - (tsSeconds(b.neutralStartTimeUtc) ?? NO_TIME);
  if (time) return time;
  const sector = (a._stageSuffix || '').localeCompare(b._stageSuffix || '');
  if (sector) return sector;
  return (rA.name || '').localeCompare(rB.name || '');
}

// levelSortIndex lo calcula la base (public.refresh_startlist_scores): índice
// de la nota de la lista o, sin nota, la referencia de su categoría.
function levelIndex(item) {
  const value = Number(item._race?.levelSortIndex);
  return item._race?.levelSortIndex == null || !Number.isFinite(value) ? null : value;
}

function compareAgendaByLevel(a, b) {
  const tail = Number(isAgendaTail(a)) - Number(isAgendaTail(b));
  if (tail) return tail;
  const lA = levelIndex(a), lB = levelIndex(b);
  if ((lA === null) !== (lB === null)) return lA === null ? 1 : -1;
  if (lA !== null && lA !== lB) return lB - lA;
  return compareAgendaByCategory(a, b);
}

function earliestTvSeconds(item) {
  const times = (item._broadcasts || []).map(b => tsSeconds(b.startTimeUtc)).filter(s => s != null);
  return times.length ? Math.min(...times) : null;
}

// 0 con hora de TV · 1 con TV sin hora · 2 TV pendiente · 3 sin TV.
function tvTier(item) {
  if (earliestTvSeconds(item) !== null) return 0;
  if (item.tvStatus === 'pending') return 2;
  if (item.tvStatus === 'confirmed' || (item._broadcasts || []).length) return 1;
  return 3;
}

function compareAgendaByTvTime(a, b) {
  const tail = Number(isAgendaTail(a)) - Number(isAgendaTail(b));
  if (tail) return tail;
  const tier = tvTier(a) - tvTier(b);
  if (tier) return tier;
  const time = (earliestTvSeconds(a) ?? NO_TIME) - (earliestTvSeconds(b) ?? NO_TIME);
  if (time) return time;
  return compareAgendaByCategory(a, b);
}

function compareAgendaByFinishTime(a, b) {
  const tail = Number(isAgendaTail(a)) - Number(isAgendaTail(b));
  if (tail) return tail;
  const fA = tsSeconds(a.estimatedFinishTimeUtc), fB = tsSeconds(b.estimatedFinishTimeUtc);
  if ((fA === null) !== (fB === null)) return fA === null ? 1 : -1;
  if (fA !== null && fA !== fB) return fA - fB;
  return compareAgendaByCategory(a, b);
}

const COMPARATORS = {
  level: compareAgendaByLevel,
  category: compareAgendaByCategory,
  tvtime: compareAgendaByTvTime,
  finishtime: compareAgendaByFinishTime,
};

/** Devuelve una copia ordenada. Las destacadas encabezan solo en los órdenes
 *  por nivel y por categoría y nunca adelantan a las carreras de la cola. */
export function sortAgenda(items, mode = 'category') {
  const compare = COMPARATORS[mode] || compareAgendaByCategory;
  const featured = item => (mode === 'category' || mode === 'level') && item._featured === true && !isAgendaTail(item);
  return [...items].sort((a, b) => (Number(featured(b)) - Number(featured(a))) || compare(a, b));
}

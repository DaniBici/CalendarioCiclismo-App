// @ts-check
import { t } from '../i18n.js';

// ── Equipos (colores + matching) ───────────────────────────────────
const TEAM_STOPWORDS = new Set([
  'pro','procycling','cycling','team','teams','squad','uci','worldteam',
  'wt','women','womens','féminin','feminin','femenino','féminine',
  'continental','development','presented','by','the','de','la','el','of','&','and',
]);

/** Normaliza un nombre de equipo para matching: minúsculas, sin acentos,
 *  solo letras/números, sin stopwords comunes.
 *  @param {string|null|undefined} s */
export function normalizeTeamName(s) {
  if (!s) return '';
  const base = String(s)
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!base) return '';
  const tokens = base.split(' ').filter(t => t && !TEAM_STOPWORDS.has(t));
  return tokens.join(' ').trim();
}

// Nombres normalizados de un equipo (nombre y alias), por su texto: las tablas
// largas buscan el equipo de cada fila entre ~1.200 equipos.
const _teamMatchNames = new Map();
/** @param {Team} t */
function teamMatchNames(t) {
  const key = `${t.name ?? ''}\u0000${t.nameAliases ?? ''}`;
  let names = _teamMatchNames.get(key);
  if (!names) {
    names = [t.name, ...((t.nameAliases || '').split('\n'))].map(n => normalizeTeamName(n)).filter(Boolean);
    _teamMatchNames.set(key, names);
  }
  return names;
}

/** Busca un equipo en `teams` que corresponda al nombre `teamName`.
 *  Estrategia: coincidencia exacta normalizada (name + aliases) → subcadena.
 *  @template {Team} T
 *  @param {string|null|undefined} teamName
 *  @param {T[]|null|undefined} teams
 *  @returns {T|null} */
export function findMatchingTeam(teamName, teams) {
  if (!teamName || !Array.isArray(teams) || teams.length === 0) return null;
  const target = normalizeTeamName(teamName);
  if (!target) return null;
  for (const t of teams) {
    if (teamMatchNames(t).includes(target)) return t;
  }
  // Fallback: contención (al menos 4 caracteres para evitar ruido).
  if (target.length >= 4) {
    for (const t of teams) {
      const names = teamMatchNames(t).filter(n => n.length >= 4);
      if (names.some(n => n === target || n.includes(target) || target.includes(n))) return t;
    }
  }
  return null;
}

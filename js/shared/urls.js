// @ts-check
import { getLang } from '../i18n.js';

// ── URL helpers ──────────────────────────────────────────────────

// Prefijo de ruta para páginas EN: '/en' (calendariociclismo.app/en/). Si CONFIG.enDomain
// vuelve a tener un dominio EN dedicado y coincide con el hostname, devuelve '' (raíz = en/).
// Usa CONFIG.enDomain > window.EN_DOMAIN para máxima compatibilidad con ES modules
export function enBase() {
  const enDomain = (typeof CONFIG !== 'undefined' && CONFIG.enDomain)
    || (typeof window !== 'undefined' && window.EN_DOMAIN)
    || null;
  return (enDomain && window.location.hostname === enDomain) ? '' : '/en';
}
function _enBase() { return enBase(); }

/** @param {RaceDay} rd */
export function jornadaUrl(rd, extra = {}) {
  if (getLang() === 'en') {
    const base = _enBase();
    if (rd.slugEn) return `${base}/stage/${encodeURIComponent(rd.slugEn)}/`;
    const qs = new URLSearchParams({ id: String(rd.id) });
    Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
    // Con dominio EN dedicado el SPA de stage vive en /stage/ (base==''); en /en/ usamos jornada.html?lang=en
    if (base === '') return `/stage/?${qs.toString()}`;
    qs.set('lang', 'en');
    return `/jornada.html?${qs.toString()}`;
  }
  if (rd.slug) return `/jornada/${encodeURIComponent(rd.slug)}/`;
  const qs = new URLSearchParams({ id: String(rd.id) });
  Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
  return `/jornada.html?${qs.toString()}`;
}

/** @param {Race} race */
export function raceUrl(race, extra = {}) {
  if (getLang() === 'en') {
    const base = _enBase();
    const s = race.slugEn || race.slug;
    if (s) return `${base}/race/${encodeURIComponent(s)}/`;
    const qs = new URLSearchParams({ id: String(race.id) });
    Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
    return `${base}/race/?${qs.toString()}`;
  }
  if (race.slug) return `/competicion/${encodeURIComponent(race.slug)}/`;
  const qs = new URLSearchParams({ id: String(race.id) });
  Object.entries(extra).forEach(([k, v]) => { if (v) qs.set(k, v); });
  return `/competicion.html?${qs.toString()}`;
}

/** @param {Race} race */
export function startlistUrl(race) {
  if (getLang() === 'en') {
    const base = enBase();
    const s = race.slugEn || race.slug;
    if (s) return `${base}/startlist/${encodeURIComponent(s)}/`;
    return `${base}/startlist/?race=${race.id}`;
  }
  if (race.slug) return `${CONFIG.basePath}/inscritos/${encodeURIComponent(race.slug)}/`;
  return `${CONFIG.basePath}/inscritos.html?race=${race.id}`;
}

// Carrera sin página propia clicable (sin jornadas publicadas, o clásica sin
// perfil ni documentos que abriría el modal de datos mínimos) con lista de
// inscritos: la fila enlaza directamente a la lista, sin aviso ni modal
// (decisión de Dani). Solo carretera (`races`; el ciclocross va aparte) y no
// cancelada. Sin lista, null: la fila sigue con el modal o el aviso. Lo usan
// Mes, Temporada, Hoy, Campeonatos y Próximas; quien llama comprueba que no
// tiene página de carrera/jornada clicable.
/** @param {Race|null|undefined} race */
export function placeholderStartlistUrl(race) {
  if (!race || race.isCancelled || !race.startlistImportedAt) return null;
  return startlistUrl(race);
}

// Enlaces a las fichas públicas de Equipos y Corredores (6.0), regidos por el
// índice de alcance (/equipos/alcance.json, js/equipos-alcance.js): solo
// equipos WT/PT/WWT/PRW de la temporada y sus corredores con afiliación regular.
// Sin alcance cargado devuelven null y el nombre queda como texto plano.
let _linkAlcance = null;
export function setLinkAlcance(alcance) { _linkAlcance = alcance || null; }
export function teamLinkUrl(team) {
  if (!_linkAlcance || !team) return null;
  return _linkAlcance.teamPageUrl(team, getLang() === 'en');
}
export function riderLinkUrl(riderId, _team) {
  if (!_linkAlcance || !riderId) return null;
  return _linkAlcance.riderPageUrl(riderId, getLang() === 'en');
}
export function cxRiderLinkUrl(riderId) {
  if (!_linkAlcance || !riderId || !_linkAlcance.cxRiderPageUrl) return null;
  return _linkAlcance.cxRiderPageUrl(riderId, getLang() === 'en');
}

/** @param {RaceDay|null|undefined} rd */
export function startOrderUrl(rd) {
  if (getLang() === 'en') {
    const base = enBase();
    const s = rd?.slugEn || rd?.slug;
    if (s) return `${base}/start-order/${encodeURIComponent(s)}/`;
    if (rd?.id) return `${base}/start-order/?id=${rd.id}`;
    return null;
  }
  if (rd?.slug) return `/orden-salida/${encodeURIComponent(rd.slug)}/`;
  if (rd?.id) return `/orden-salida.html?id=${rd.id}`;
  return null;
}

// ── URL del perfil de elevación ──────────────────────────────────
/** @param {RaceDay} rd */
export function perfilUrl(rd) {
  if (getLang() === 'en') {
    const base = _enBase();
    const s = rd.slugEn || rd.slug;
    if (s) return `${base}/profile/${encodeURIComponent(s)}/`;
    return `${base}/profile/?id=${rd.id}`;
  }
  if (rd.slug) return `/perfil/${encodeURIComponent(rd.slug)}/`;
  return `/perfil.html?id=${rd.id}`;
}

// URL de la página de resultados PROPIA (in-house, tablas race_uci_*).
// Espejo del enrutado de js/resultados.js (ES /resultados/<slug>/etapa-N/ · EN /en/results/…).
/**
 * @param {Race} race
 * @param {number|null|undefined} stageNumber
 * @param {string|null} [suffix]
 */
export function inhouseResultsUrl(race, stageNumber, suffix = '') {
  const isEn = getLang() === 'en';
  const slug = isEn ? (race.slugEn || race.slug) : race.slug;
  if (!slug) return null;
  const base = isEn ? `${enBase()}/results/` : '/resultados/';
  const sfx = (suffix || '').toLowerCase();   // doble sector: 3A → etapa-3a
  let seg = '';
  if (stageNumber === 0) seg = isEn ? 'prologue/' : 'prologo/';
  else if (stageNumber != null) seg = isEn ? `stage-${stageNumber}${sfx}/` : `etapa-${stageNumber}${sfx}/`;
  return `${base}${encodeURIComponent(slug)}/${seg}`;
}

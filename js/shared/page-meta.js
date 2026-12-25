// @ts-check
// ── SEO helpers ──────────────────────────────────────────────────
// Las páginas /en/ se sirven traducidas (decisión de Dani, 2026-09-30): el SPA
// escribe su SEO en inglés.

/**
 * @param {string} name
 * @param {string} content
 */
export function setMeta(name, content) {
  /** @type {HTMLMetaElement|null} */
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) { el = document.createElement('meta'); el.name = name; document.head.appendChild(el); }
  el.content = content;
}

/**
 * @param {string} property
 * @param {string} content
 */
export function setMetaProperty(property, content) {
  /** @type {HTMLMetaElement|null} */
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) { el = document.createElement('meta'); el.setAttribute('property', property); document.head.appendChild(el); }
  el.content = content;
}

// Temporada 2025 archivada: noindex en todas las páginas de carrera.
// Espejo de tools/site/archived_seasons.py (páginas pre-renderizadas).
const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
function isArchivedSeason(year) {
  const y = Number(year);
  return Number.isInteger(y) && y === 2025;
}
/** @param {Race|null|undefined} race */
export function setRaceRobots(race) {
  /** @type {HTMLMetaElement|null} */
  let el = document.querySelector('meta[name="robots"]');
  if (!el) { el = document.createElement('meta'); el.name = 'robots'; document.head.appendChild(el); }
  el.content = isArchivedSeason(race?.year) ? 'noindex, follow' : ROBOTS_INDEX;
}

// Alternativas hreflang de una pareja ES/EN, iguales en ambas versiones:
// x-default siempre es la URL ES. Sin URL EN se retira el enlace en.
/**
 * @param {string} esUrl
 * @param {string|null|undefined} enUrl
 */
export function setHreflangPair(esUrl, enUrl) {
  /** @type {[string, string|null|undefined][]} */
  const alternates = [['es', esUrl], ['en', enUrl], ['x-default', esUrl]];
  for (const [lang, href] of alternates) {
    /** @type {HTMLLinkElement|null} */
    let el = document.querySelector(`link[rel="alternate"][hreflang="${lang}"]`);
    if (!href) { el?.remove(); continue; }
    if (!el) { el = document.createElement('link'); el.rel = 'alternate'; el.hreflang = lang; document.head.appendChild(el); }
    el.href = href;
  }
}

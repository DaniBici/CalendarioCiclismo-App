// ─────────────────────────────────────────────────────────────────
//  EQUIPOS — slugs de equipo y alcance de las páginas de Equipos y Corredores
//  Lo comparten el navegador y el publicador (sin DOM ni dependencias).
//
//  · teamSlug / teamSlugMaps: el slug base de un equipo (usado en Fichajes
//    `?team=<slug>`). Las páginas de Equipos añaden la temporada al final
//    (`/equipos/<slug>-2027/`, `teamSeasonSlug` / `teamPathFromSlug`).
//  · crearAlcance(indice): a partir del índice de una temporada (equipos con
//    slug de página y corredores con página), dice qué tiene página y cuál es su URL.
//    El índice se publica en /equipos/alcance.json y se lee una vez.
// ─────────────────────────────────────────────────────────────────

const DIVISION_GENDER = { WT: 'male', PT: 'male', WWT: 'female', PRW: 'female' };

// Las cuatro divisiones con página de equipo (y cuyos corredores la tienen).
export const DIVISIONES_EQUIPOS = ['WT', 'PT', 'WWT', 'PRW'];

// Temporada de las páginas de Equipos.
export const TEMPORADA_EQUIPOS = 2027;

// Ruta del índice publicado.
export const RUTA_ALCANCE = '/equipos/alcance.json';

// Slug legible para la URL: minúsculas, sin acentos, separadores → guiones.
export function teamSlug(name) {
  return String(name || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'equipo';
}

// Slugs base de todos los equipos de una temporada (`seasons`: filas team_seasons
// del año con teamId, name, category y gender, en orden de "teamId", id).
// Varias marcas tienen equipo masculino Y femenino con el MISMO nombre
// (Lidl-Trek, Movistar…): el masculino conserva el slug corto y el femenino
// añade el sufijo neutro -we (women's elite), idéntico en ES y en EN. Los
// equipos femeninos sin homónimo masculino conservan también el slug corto. Un
// remanente de colisión (mismo nombre y mismo género) cae al sufijo -N. Ojo: el
// cálculo cuenta TODAS las filas de la temporada (también filiales y
// continentales), así que se le pasan todas, no solo las de las cuatro
// divisiones. `repeatedFemaleTeamIds` marca los femeninos con homónimo
// masculino (para diferenciar también su SEO).
export function teamSlugMaps(seasons) {
  const slugToTeamId = new Map();
  const teamIdToSlug = new Map();
  const repeatedFemaleTeamIds = new Set();
  const basesWithMale = new Set();
  for (const s of seasons) {
    const gender = s.gender || DIVISION_GENDER[s.category] || null;
    if (gender === 'male') basesWithMale.add(teamSlug(s.name || s.teamId));
  }
  for (const s of seasons) {
    const base = teamSlug(s.name || s.teamId);
    const gender = s.gender || DIVISION_GENDER[s.category] || null;
    const repeatedFemale = gender === 'female' && basesWithMale.has(base);
    if (repeatedFemale) repeatedFemaleTeamIds.add(s.teamId);
    const slug = repeatedFemale ? `${base}-we` : base;
    let candidate = slug, n = 1;
    while (slugToTeamId.has(candidate)) { n++; candidate = `${slug}-${n}`; }
    slugToTeamId.set(candidate, s.teamId);
    teamIdToSlug.set(s.teamId, candidate);
  }
  return { slugToTeamId, teamIdToSlug, repeatedFemaleTeamIds };
}

// URL de la portada de Equipos.
export function teamsHomeUrl(isEn) {
  return isEn ? '/en/teams/' : '/equipos/';
}

// Slug de la página de Equipos con la temporada al final (<slug>-2027).
export function teamSeasonSlug(slug, season = TEMPORADA_EQUIPOS) {
  const base = String(slug || '');
  if (!base || !season) return base;
  return base.endsWith(`-${season}`) ? base : `${base}-${season}`;
}

// URL de una página a partir de su slug o id, sin comprobar el alcance.
export const teamPathFromSlug = (slug, isEn, season = TEMPORADA_EQUIPOS) =>
  `${isEn ? '/en/teams/' : '/equipos/'}${encodeURIComponent(teamSeasonSlug(slug, season))}/`;
export const riderPathFromId = (riderId, isEn) => `${isEn ? '/en/riders/' : '/corredores/'}${encodeURIComponent(riderId)}/`;
export const cxRiderPathFromId = (riderId, isEn) => `${isEn ? '/en/cyclocross/rider/' : '/ciclocross/corredor/'}${encodeURIComponent(riderId)}/`;

/**
 * Alcance de una temporada a partir de su índice:
 *   { season, teams: [{ teamId, slug, name, category, gender }], riders: [riderId, …] }
 * Devuelve:
 *   teamPageUrl(teamIdOrTeam, isEn) → '/equipos/<slug>-2027/' | '/en/teams/<slug>-2027/' | null
 *   riderPageUrl(riderId, isEn)     → '/corredores/<id>/' | '/en/riders/<id>/' | null
 *   hasTeamPage(teamId), hasRiderPage(riderId) → boolean
 * null = sin página (equipo fuera de las cuatro divisiones, corredor sin
 * afiliación regular 2027 en ellas): quien enlaza no pone enlace.
 * `teamIdOrTeam` admite el id o un objeto con `teamId` o `id`.
 */
export function crearAlcance(indice) {
  const season = indice?.season ?? TEMPORADA_EQUIPOS;
  const slugs = new Map((indice?.teams || []).map(tm => [tm.teamId, tm.slug]));
  const riders = new Set(indice?.riders || []);
  const cxRiders = new Set(indice?.cxRiders || []);
  const idDe = x => (x && typeof x === 'object') ? (x.teamId ?? x.id ?? null) : x;
  const slugDe = x => slugs.get(idDe(x))
    || (x && typeof x === 'object' && x.parentTeamId ? slugs.get(x.parentTeamId) : null)
    || null;
  return {
    season: indice?.season ?? null,
    cxSeason: indice?.cxSeason ?? null,
    hasTeamPage: teamId => slugDe(teamId) != null,
    hasRiderPage: riderId => riders.has(riderId),
    hasCxRiderPage: riderId => cxRiders.has(riderId),
    teamSlugOf: teamId => slugDe(teamId),
    teamPageUrl(teamIdOrTeam, isEn) {
      const slug = slugDe(teamIdOrTeam);
      return slug ? teamPathFromSlug(slug, isEn, season) : null;
    },
    riderPageUrl(riderId, isEn) {
      return riders.has(riderId) ? riderPathFromId(riderId, isEn) : null;
    },
    cxRiderPageUrl(riderId, isEn) {
      return cxRiders.has(riderId) ? cxRiderPathFromId(riderId, isEn) : null;
    },
  };
}

// Lectura del índice publicado, una vez por carga de página. Sin red o sin
// índice, un alcance vacío: nadie enlaza a páginas que no se pueden comprobar.
let _alcance = null;
export function cargarAlcance(url = RUTA_ALCANCE) {
  if (!_alcance) {
    _alcance = fetch(url, { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(crearAlcance);
  }
  return _alcance;
}

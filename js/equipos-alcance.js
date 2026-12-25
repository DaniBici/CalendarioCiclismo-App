// ─────────────────────────────────────────────────────────────────
//  EQUIPOS — slugs de equipo y alcance de las páginas de Equipos y Corredores
//  Lo comparten el navegador y el publicador (sin DOM ni dependencias).
//
//  · teamSlug / teamSlugMaps: el slug de la URL de un equipo. Es el MISMO que
//    usa el mercado de Fichajes (?team=<slug>), y por eso vive aquí: lo
//    importan js/fichajes-html.js y las páginas /equipos/<slug>/.
//  · crearAlcance(indice): a partir del índice de una temporada (equipos con
//    slug y corredores con página), dice qué tiene página y cuál es su URL.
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

// Slugs de todos los equipos de una temporada (`seasons`: filas team_seasons
// del año con teamId, name, category y gender, en orden de "teamId", id).
// Varias marcas tienen equipo masculino Y femenino con el MISMO nombre
// (Cofidis, Lidl-Trek, Movistar…): su slug base colisiona. En ese caso se
// desambigua por GÉNERO con el sufijo -me (men's elite) / -we (women's
// elite), una convención neutra, así el slug es idéntico en ES y en EN.
// Estable, a diferencia de un sufijo -2 posicional. Los equipos sin colisión
// conservan el slug corto. Un remanente de colisión (mismo nombre + mismo
// género, improbable) cae al sufijo -N. Ojo: el cálculo cuenta TODAS las
// filas de la temporada (también filiales y continentales), así que se le
// pasan todas, no solo las de las cuatro divisiones.
export function teamSlugMaps(seasons) {
  const slugToTeamId = new Map();
  const teamIdToSlug = new Map();
  const baseCount = new Map();
  for (const s of seasons) {
    const base = teamSlug(s.name || s.teamId);
    baseCount.set(base, (baseCount.get(base) || 0) + 1);
  }
  const GENDER_SUFFIX = { male: 'me', female: 'we' };
  for (const s of seasons) {
    const base = teamSlug(s.name || s.teamId);
    let slug = base;
    if (baseCount.get(base) > 1) {
      const gender = s.gender || DIVISION_GENDER[s.category] || null;
      slug = GENDER_SUFFIX[gender] ? `${base}-${GENDER_SUFFIX[gender]}` : base;
    }
    let candidate = slug, n = 1;
    while (slugToTeamId.has(candidate)) { n++; candidate = `${slug}-${n}`; }
    slugToTeamId.set(candidate, s.teamId);
    teamIdToSlug.set(s.teamId, candidate);
  }
  return { slugToTeamId, teamIdToSlug };
}

// URL de la portada de Equipos.
export function teamsHomeUrl(isEn) {
  return isEn ? '/en/teams/' : '/equipos/';
}

// URL de una página a partir de su slug o id, sin comprobar el alcance.
export const teamPathFromSlug = (slug, isEn) => `${isEn ? '/en/teams/' : '/equipos/'}${encodeURIComponent(slug)}/`;
export const riderPathFromId = (riderId, isEn) => `${isEn ? '/en/riders/' : '/corredores/'}${encodeURIComponent(riderId)}/`;

/**
 * Alcance de una temporada a partir de su índice:
 *   { season, teams: [{ teamId, slug, name, category, gender }], riders: [riderId, …] }
 * Devuelve:
 *   teamPageUrl(teamIdOrTeam, isEn) → '/equipos/<slug>/' | '/en/teams/<slug>/' | null
 *   riderPageUrl(riderId, isEn)     → '/corredores/<id>/' | '/en/riders/<id>/' | null
 *   hasTeamPage(teamId), hasRiderPage(riderId) → boolean
 * null = sin página (equipo fuera de las cuatro divisiones, corredor sin
 * afiliación regular 2027 en ellas): quien enlaza no pone enlace.
 * `teamIdOrTeam` admite el id o un objeto con `teamId` o `id`.
 */
export function crearAlcance(indice) {
  const slugs = new Map((indice?.teams || []).map(tm => [tm.teamId, tm.slug]));
  const riders = new Set(indice?.riders || []);
  const idDe = x => (x && typeof x === 'object') ? (x.teamId ?? x.id ?? null) : x;
  return {
    season: indice?.season ?? null,
    hasTeamPage: teamId => slugs.has(idDe(teamId)),
    hasRiderPage: riderId => riders.has(riderId),
    teamSlugOf: teamId => slugs.get(idDe(teamId)) || null,
    teamPageUrl(teamIdOrTeam, isEn) {
      const slug = slugs.get(idDe(teamIdOrTeam));
      return slug ? teamPathFromSlug(slug, isEn) : null;
    },
    riderPageUrl(riderId, isEn) {
      return riders.has(riderId) ? riderPathFromId(riderId, isEn) : null;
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

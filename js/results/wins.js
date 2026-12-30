// Ránking de victorias de Resultados: pruebas de un día, etapas y generales por
// corredor y por equipo, de public.season_win_ranking. Cada fila trae sus
// victorias por categoría UCI de la carrera ([generales, etapas, un día]), de
// modo que el filtro de nivel de Hoy (race-filters.js) las suma sin volver a
// consultar. Sin DOM: lo usan el navegador y el servidor que publica la página.
import { esc } from '../shared/html.js';
import { countryFlag } from '../shared/countries.js';
import { roadRaceLevel } from '../category-filter.js';
import { ROAD_FILTER_GROUPS } from '../race-filters.js';
import { TEMPORADA_EQUIPOS } from '../equipos-alcance.js';
import { feedPagePath, viewPage } from './feed-pages.js';

/** Temporadas de Victorias; abre en la primera. */
export const WINS_SEASONS = [TEMPORADA_EQUIPOS, TEMPORADA_EQUIPOS - 1];
/** Filas a la vista y las que añade cada «Cargar más». */
export const WINS_ROWS = 100;
/** Del filtro de Hoy, solo el nivel: el género lo da la página. */
export const WINS_FILTER_GROUPS = ROAD_FILTER_GROUPS.filter(group => group.key === 'level');

/** Temporada inicial de Victorias: la más reciente con victorias (p. ej. 2026
 * mientras el año nuevo aún no tenga ninguna). Acepta objeto o Map. */
export function defaultWinsSeason(rowsBySeason) {
  const get = year => (rowsBySeason instanceof Map ? rowsBySeason.get(year) : rowsBySeason?.[year]);
  for (const year of WINS_SEASONS) {
    const rows = get(year);
    if (Array.isArray(rows) && rows.length > 0) return year;
  }
  return WINS_SEASONS[0];
}

/** Si la temporada más reciente llega sin victorias, cae a la anterior. */
export function fallbackWinsSeason(season, rows) {
  return season === WINS_SEASONS[0] && Array.isArray(rows) && rows.length === 0 && WINS_SEASONS.length > 1
    ? WINS_SEASONS[1]
    : null;
}

/** Vista de partida: la que publica el servidor. */
export const newWinsState = (season = WINS_SEASONS[0]) => ({ season, entity: 'rider', shown: WINS_ROWS });

/** Las filas de la base en lo que se pinta y se publica; `linkOf(fila)`, la URL de su ficha o null. */
export const compactWinRows = (rows, linkOf) => rows.map(row => ({
  gender: row.gender,
  entity: row.entity,
  id: row.id,
  name: row.entity === 'team' ? row.teamName : [row.firstName, row.lastName].filter(Boolean).join(' '),
  team: row.entity === 'team' ? null : row.teamName,
  country: row.countryCode,
  href: linkOf(row),
  wins: row.wins,
}));

/**
 * Clasificación de `entity` ('rider' o 'team') en un género. `levels`: niveles
 * marcados; con todos, cuenta todo, también las categorías sin nivel. A igual
 * número de victorias comparten puesto, con más generales y pruebas de un día
 * por delante.
 */
export function winRanking(rows, { gender, entity, levels = null }) {
  const all = !levels || WINS_FILTER_GROUPS[0].options.every(option => levels.has(option.value));
  const ranked = [];
  for (const row of rows) {
    if (row.gender !== gender || row.entity !== entity) continue;
    const sum = [0, 0, 0];
    for (const [uciCategory, counts] of Object.entries(row.wins)) {
      if (all || levels.has(roadRaceLevel({ uciCategory }))) counts.forEach((count, kind) => { sum[kind] += count; });
    }
    const total = sum[0] + sum[1] + sum[2];
    if (total) ranked.push({ ...row, gc: sum[0], stages: sum[1], oneDay: sum[2], total });
  }
  ranked.sort((a, b) => b.total - a.total || b.gc - a.gc || b.oneDay - a.oneDay || a.name.localeCompare(b.name, 'es'));
  let rank = 0;
  return ranked.map((row, index) => {
    if (!index || ranked[index - 1].total !== row.total) rank = index + 1;
    return { ...row, rank };
  });
}

function rowHtml(row) {
  const name = esc(row.name);
  return `<div class="uci-ranking-row wins-row">
        <span class="uci-ranking-row__rank">${row.rank}</span>
        <span class="uci-ranking-row__flag">${countryFlag(row.country)}</span>
        <span class="wins-row__who">
          ${row.href ? `<a class="so-link uci-ranking-row__team" translate="no" href="${esc(row.href)}">${name}</a>` : `<span class="uci-ranking-row__team" translate="no">${name}</span>`}
          ${row.team ? `<span class="wins-row__team" translate="no">${esc(row.team)}</span>` : ''}
        </span>
        ${[row.gc, row.stages, row.oneDay].map(count => `<span class="wins-row__count">${count || '–'}</span>`).join('')}
        <span class="uci-ranking-row__points">${row.total}</span>
      </div>`;
}

const tab = (active, attrs, label) => `<button type="button" class="discipline-switch__option${active ? ' discipline-switch__option--active' : ''}" aria-pressed="${active}" ${attrs}>${label}</button>`;

/**
 * Cuerpo de Victorias. `rows`: filas de la temporada (compactWinRows) o null
 * mientras llegan; `state`: { season, entity, shown }.
 */
export function winsBodyHtml(rows, { gender, state, levels = null, isEn }) {
  const { season, entity, shown } = state;
  const female = gender === 'female';
  const riders = isEn ? 'Riders' : female ? 'Corredoras' : 'Corredores';
  const genders = [['male', isEn ? 'Men' : 'Masculino'], ['female', isEn ? 'Women' : 'Femenino']].map(([value, label]) => {
    const active = value === gender;
    return `<a class="discipline-switch__option${active ? ' discipline-switch__option--active' : ''}" href="${feedPagePath(viewPage('wins', value), isEn ? 'en' : 'es')}"${active ? ' aria-current="page"' : ''} data-ranking-gender="${value}">${label}</a>`;
  }).join('');
  const ranking = rows && winRanking(rows, { gender, entity, levels });
  const empty = rows?.some(row => row.gender === gender && row.entity === entity)
    ? (isEn ? 'No wins with these filters.' : 'Ninguna victoria con estos filtros.')
    : (isEn ? `No wins in ${season} yet.` : `Aún no hay victorias en ${season}.`);
  const table = !ranking ? `<div class="startlist-empty" role="status">${isEn ? 'Loading…' : 'Cargando…'}</div>`
    : !ranking.length ? `<div class="startlist-empty">${empty}</div>`
      : `<div class="uci-ranking-table wins-table wins-table--${entity}" role="group" aria-label="${isEn ? 'Wins ranking' : 'Ránking de victorias'}">
        <div class="uci-ranking-table__head">
          <span>#</span><span></span><span class="wins-row__who"><span>${entity === 'team' ? (isEn ? 'Team' : 'Equipo') : (isEn ? 'Rider' : female ? 'Corredora' : 'Corredor')}</span>${entity === 'rider' ? `<span class="wins-row__team">${isEn ? 'Team' : 'Equipo'}</span>` : ''}</span>
          <span><abbr title="${isEn ? 'Overall titles' : 'Generales'}">${isEn ? 'GC' : 'Gen.'}</abbr></span><span><abbr title="${isEn ? 'Stages' : 'Etapas'}">${isEn ? 'St.' : 'Et.'}</abbr></span><span>${isEn ? '1-day' : '1 día'}</span><span>Total</span>
        </div>
        ${ranking.slice(0, shown).map(rowHtml).join('')}
      </div>${ranking.length > shown ? `<div class="feed-more-wrap"><button type="button" class="feed-more" data-wins-more>${isEn ? 'Load more' : 'Cargar más'}</button></div>` : ''}`;
  return `
    <section class="uci-ranking wins">
      <h2 class="sr-only">${isEn ? `Wins ranking ${season}` : `Ránking de victorias ${season}`}</h2>
      <div class="uci-ranking-bar">
        <div class="discipline-switch" role="group" aria-label="${isEn ? 'Riders or teams' : 'Corredores o equipos'}">${tab(entity === 'rider', 'data-wins-entity="rider"', riders)}${tab(entity === 'team', 'data-wins-entity="team"', isEn ? 'Teams' : 'Equipos')}</div>
        <nav class="discipline-switch" aria-label="${isEn ? 'Gender' : 'Género'}">${genders}</nav>
        <div class="discipline-switch" role="group" aria-label="${isEn ? 'Season' : 'Temporada'}">${WINS_SEASONS.map(year => tab(year === season, `data-wins-season="${year}"`, year)).join('')}</div>
      </div>
      ${table}
    </section>`;
}

/**
 * Cambio de estado que pide un toque dentro de Victorias, o null si no es de
 * los suyos. El género no va aquí: es otra página.
 */
export function winsStateAfter(target, state) {
  const { winsEntity, winsSeason } = target.closest('[data-wins-entity],[data-wins-season]')?.dataset || {};
  if (winsEntity) return { ...state, entity: winsEntity, shown: WINS_ROWS };
  if (winsSeason) return { ...state, season: Number(winsSeason), shown: WINS_ROWS };
  return target.closest('[data-wins-more]') ? { ...state, shown: state.shown + WINS_ROWS } : null;
}

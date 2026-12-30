import { hasCustomTeamColors } from './team-colors.js';
import { isNationalSelection } from './services/national-team-name.js';
// Fondo y texto son una pareja editorial. Nunca se derivan de las franjas del cuadrado.
const color = value => typeof value === 'string' && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value.trim()) ? value.trim() : null;

// El editor solo pide el fondo de la pestaña/cabecera. El color del texto se
// resuelve entre blanco y negro según cuál produzca mayor contraste WCAG.
export function automaticTeamHeaderText(background) {
  const value = color(background);
  if (!value) return '#ffffff';
  const short = value.length === 4;
  const channels = short
    ? [...value.slice(1)].map(component => parseInt(component + component, 16))
    : [value.slice(1, 3), value.slice(3, 5), value.slice(5, 7)].map(component => parseInt(component, 16));
  const linear = channels.map(component => {
    const srgb = component / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  const whiteContrast = 1.05 / (luminance + 0.05);
  const blackContrast = (luminance + 0.05) / 0.05;
  return blackContrast > whiteContrast ? '#000000' : '#ffffff';
}

// Texto legible sobre la cabecera: la pareja editorial se respeta si llega a 4,5:1
// (WCAG AA); si no, se usa blanco o negro, el que más contraste dé.
function relativeLuminance(value) {
  const hex = color(value);
  if (!hex) return null;
  const full = hex.length === 4 ? [...hex.slice(1)].map(c => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function readableTeamHeaderText(background, text) {
  const l1 = relativeLuminance(background), l2 = relativeLuminance(text);
  if (l1 == null || l2 == null) return text;
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) >= 4.5 ? text : automaticTeamHeaderText(background);
}

export function teamHeaderColors(team) {
  const background = color(team?.headerBg), text = color(team?.headerText);
  return background && text ? { background, text: readableTeamHeaderText(background, text) } : { background: 'var(--bg-card)', text: 'var(--text)' };
}

export const TEAM_COLUMNS = 'id,name,category,nameAliases,badgeTorsoCenter,badgeTorsoSides,badgeShorts,badgeInnerCircle,teamKind,selectionScope,countryCode,selectionCode,jerseyUrl,parentTeamId';
export const TEAM_SEASON_COLUMNS = 'teamId,name,category,headerBg,headerText,badgeTorsoCenter,badgeTorsoSides,badgeInnerCircle,badgeShorts,jerseyUrl';

// Superpone a cada equipo los valores no nulos de su temporada, en el orden de
// `ids`. Un equipo sin ficha base solo aparece si la temporada trae nombre.
function mergeTeamSeasons(teams, seasonRows, ids) {
  const seasons=new Map((seasonRows || []).map(row=>[row.teamId,row]));
  const baseById = new Map(teams.map(team => [team.id, team]));
  return ids.map(id => {
    const base = baseById.get(id), season = seasons.get(id);
    if (!base && !season?.name) return null;
    const fallback = base || {
      id,
      name: season.name,
      category: season.category || null,
      nameAliases: null,
      headerBg: '#1f2937',
      headerText: '#ffffff',
      badgeTorsoCenter: '#ffffff',
      badgeTorsoSides: '#000000',
      badgeInnerCircle: null,
      badgeShorts: '#000000',
    };
    return {...fallback,...Object.fromEntries(Object.entries(season || {}).filter(([key,value])=>key!=='teamId' && value!=null))};
  }).filter(Boolean);
}

export async function teamsForSeason(client, teams, year, requestedIds = teams.map(team => team.id)) {
  const ids = [...new Set(requestedIds.filter(Boolean))];
  if (!ids.length || !year) return teams;
  const {data,error}=await client.from('team_seasons').select(TEAM_SEASON_COLUMNS).in('teamId',ids).eq('year',year);
  if (error) throw error;
  return mergeTeamSeasons(teams, data, ids);
}

// startlist_teams de una carrera con el equipo canónico y su temporada
// embebidos: una consulta en lugar de tres en serie. Por id, como el build
// (el primer equipo que casa por nombre depende del orden).
export function startlistTeamsQuery(client, raceId, year, columns = 'id,teamId,teamName') {
  const seasons = year ? `,team_seasons(${TEAM_SEASON_COLUMNS})` : '';
  const query = client.from('startlist_teams').select(`${columns},team:teams(${TEAM_COLUMNS}${seasons})`).eq('raceId', raceId).order('id');
  return year ? query.eq('team.team_seasons.year', year) : query;
}

// Separa la respuesta de startlistTeamsQuery: filas de startlist sin el
// embebido y equipos de la temporada (mismo resultado que teamsForSeason).
export function splitStartlistTeams(rows, year) {
  const startlistTeams = [], teams = [], seasons = [], seen = new Set();
  for (const { team, ...row } of rows || []) {
    startlistTeams.push(row);
    if (!team || seen.has(team.id)) continue;
    seen.add(team.id);
    const { team_seasons: teamSeasons, ...base } = team;
    teams.push(base);
    seasons.push(...(teamSeasons || []));
  }
  const ids = [...new Set(startlistTeams.map(row => row.teamId).filter(Boolean))];
  return { startlistTeams, teams: year && ids.length ? mergeTeamSeasons(teams, seasons, ids) : teams };
}

// Resultados: una selección nacional se muestra como país, sin cuadrado de
// colores, salvo en una prueba que mezcla clubes y selecciones (`mixed`), donde
// el cuadrado mantiene alineadas todas las filas.
export function resultTeamStripes(team, mixed = false) {
  return isNationalSelection(team) && !mixed ? '' : teamStripes(team);
}

// Categoría WorldTour (masculina o femenina): 1.UWT, 2.UWT, 1.WWT, 2.WWT.
export function isWorldTourCategory(uciCategory) {
  return typeof uciCategory === 'string' && /(?:^|\.)(?:UWT|WWT)$/.test(uciCategory.trim());
}

// Relación fija del molde de maillot (797 × 1024).
export const TEAM_JERSEY_ASPECT = 797 / 1024;

// Tamaños canónicos del maillot mini (px): 16 móvil/subtítulos, 20 escritorio/Inscritos.
export const TEAM_MARK_SIZE = Object.freeze({ sm: 16, md: 20 });

// Miniatura de 256 px del maillot dibujado del equipo, si existe.
export function teamJerseyThumbUrl(team) {
  const url = team?.jerseyUrl;
  return typeof url === 'string' && url ? url.replace(/-1024\.webp$/, '-256.webp') : null;
}

/**
 * Helper único de marca visual de equipo (global, sin restricción WorldTour):
 * - Si `jerseyUrl != null` → solo maillot mini (`-256.webp`, `797:1024`, `loading="lazy"`),
 *   nunca `.team-stripes` a la vez.
 * - Si `jerseyUrl == null` → respaldo `.team-stripes` respetando la regla de
 *   selecciones nacionales (`mixed`).
 *
 * @param {object | null | undefined} team
 * @param {{ mixed?: boolean, size?: 'sm' | 'md' | number, className?: string }} [options]
 */
export function teamMarkHtml(team, options = {}) {
  const { mixed = false, size = 'md', className = '' } = options || {};
  const thumb = teamJerseyThumbUrl(team);
  if (thumb) {
    const isSm = size === 'sm' || size === 16;
    const isMd = size === 'md' || size === 20;
    const heightPx = isSm ? TEAM_MARK_SIZE.sm : isMd ? TEAM_MARK_SIZE.md : (typeof size === 'number' && size > 0 ? size : TEAM_MARK_SIZE.md);
    const widthPx = Math.round(heightPx * TEAM_JERSEY_ASPECT * 100) / 100;
    const sizeClass = isSm ? ' team-mark-jersey--sm' : isMd ? ' team-mark-jersey--md' : '';
    const extraClass = className ? ` ${className}` : '';
    const styleAttr = !isSm && !isMd ? ` style="height:${heightPx}px;width:${widthPx}px"` : '';
    return `<img class="team-mark-jersey${sizeClass}${extraClass}" src="${thumb.replace(/"/g, '&quot;')}" width="${widthPx}" height="${heightPx}"${styleAttr} alt="" loading="lazy" decoding="async">`;
  }
  return resultTeamStripes(team, mixed);
}

/**
 * Marca visual de un equipo en clasificaciones, orden de salida, inscritos,
 * fichajes y equipos: sin restricción exclusiva `isWorldTour`; usa siempre
 * maillot mini `-256.webp` cuando `jerseyUrl != null` y `.team-stripes` solo
 * como respaldo cuando `jerseyUrl == null`.
 *
 * @param {object | null | undefined} team
 * @param {boolean} [mixed]
 * @param {'sm' | 'md' | number | boolean} [sizeOrLegacy]
 */
export function resultTeamMark(team, mixed = false, sizeOrLegacy = 'md') {
  const size = typeof sizeOrLegacy === 'boolean' ? 'md' : sizeOrLegacy;
  return teamMarkHtml(team, { mixed, size, className: 'res-team-jersey' });
}

// La prueba mezcla selecciones nacionales con equipos que no lo son.
export function mixesNationalSelections(teams) {
  const list = teams || [];
  return list.some(isNationalSelection) && list.some(t => t && !isNationalSelection(t));
}

// Colores de las tres franjas (badgeTorsoSides, badgeTorsoCenter, badgeShorts)
// o null si el equipo no tiene colores curados. También para el PDF.
export function teamStripeColors(team) {
  if (!hasCustomTeamColors(team)) return null;
  const values = [team?.badgeTorsoSides, team?.badgeTorsoCenter, team?.badgeShorts].map(color);
  // Las filas sin colores curados usan valores neutros por defecto.
  return values.some(v => !v) ? null : values;
}

export function teamStripes(team) {
  const values = teamStripeColors(team);
  if (!values) return '';
  // Un solo elemento vacío (sin contenido accesible): las tres franjas, en el
  // orden badgeTorsoSides, badgeTorsoCenter, badgeShorts, son un degradado con
  // variables (.team-stripes en css/app.css y css/panel.css).
  // Una tabla de resultados lleva dos por fila.
  const [sides, center, shorts] = values;
  return `<span class="team-stripes" style="--a:${sides};--b:${center};--c:${shorts}"></span>`;
}

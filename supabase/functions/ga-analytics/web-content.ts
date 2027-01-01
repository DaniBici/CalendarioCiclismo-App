// ─────────────────────────────────────────────────────────────────
//  Contenidos más vistos de la web (`web_content` en `ga-analytics`)
//  Agrupa y etiqueta las rutas web (`pagePath`) con la misma taxonomía y
//  nombres equiparables a los de las apps (`buildAppContent`):
//    - Sin duplicados por idioma (`/en/`), barra final, `.html`, subpáginas de
//      una misma carrera/etapa (`/inscritos/`, `/resultados/`, `/perfil/`,
//      `/mapa/`, `/orden-salida/`, `/modal/`) ni alias históricos de equipos.
//    - Deduplica los usuarios en GA4 con `inListFilter` para todo grupo que
//      reúne más de una ruta cruda.
// ─────────────────────────────────────────────────────────────────

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export interface ContentItem {
  kind: 'race' | 'stage' | 'race_info' | 'cx_race' | 'cx_tournament' | 'team' | 'rider' | 'tab' | 'cx_unnamed';
  name: string;
  views: number;
  users: number;
}

export interface GARowLike {
  dimensionValues?: { value: string }[];
  metricValues: { value: string }[];
}

type RunReportFn = (
  body: Record<string, unknown>,
) => Promise<{ ok: boolean; status: number; text: string }>;

type RunLimitedFn = <T>(tasks: (() => Promise<T>)[], limit: number) => Promise<T[]>;

// ── Fechas de cambio de portada / temporada (js/services/today-season.js) ──
const FIRST_CX_HOME_DAY = '2026-10-19';
const PROXIMAS_LAUNCH_DAY = '2026-12-09';
const UPCOMING_HOME_UNTIL = '2027-01-04';

const dayKey = (year: number, month: number, day: number): string =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function chronoDesNationsDay(year: number): string {
  const weekday = new Date(Date.UTC(year, 9, 1)).getUTCDay();
  return dayKey(year, 10, 1 + ((7 - weekday) % 7) + 14);
}

function firstMondayOfYear(year: number): string {
  const weekday = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  return dayKey(year, 1, 1 + ((8 - weekday) % 7));
}

function cyclocrossHome(isoDate: string): boolean {
  if (isoDate < FIRST_CX_HOME_DAY) return false;
  const year = Number(isoDate.slice(0, 4));
  return Number(isoDate.slice(5, 7)) >= 7
    ? isoDate > chronoDesNationsDay(year)
    : isoDate < firstMondayOfYear(year);
}

// Comprueba si `fn(d)` toma el mismo valor en todo el rango [startIso, endIso].
function uniformRegime<T>(startIso: string, endIso: string, fn: (d: string) => T): T | null {
  const first = fn(startIso);
  if (fn(endIso) !== first) return null;
  const startYear = Number(startIso.slice(0, 4));
  const endYear = Number(endIso.slice(0, 4));
  const transitions = [FIRST_CX_HOME_DAY, PROXIMAS_LAUNCH_DAY, UPCOMING_HOME_UNTIL];
  for (let y = startYear; y <= endYear; y++) {
    transitions.push(firstMondayOfYear(y), addDaysIso(chronoDesNationsDay(y), 1));
  }
  for (const t of transitions) {
    if (t > startIso && t <= endIso && fn(t) !== first) return null;
  }
  return first;
}

const homeTabForDate = (d: string): 'today_road' | 'today_cx' | 'upcoming_cx' => {
  if (d < FIRST_CX_HOME_DAY) return 'today_road';
  if (d < PROXIMAS_LAUNCH_DAY) return 'today_cx';
  if (d < UPCOMING_HOME_UNTIL) return 'upcoming_cx';
  return cyclocrossHome(d) ? 'today_cx' : 'today_road';
};

const todayTabForDate = (d: string): 'today_cx' | 'today_road' =>
  cyclocrossHome(d) ? 'today_cx' : 'today_road';

const upcomingTabForDate = (d: string): 'upcoming_cx' | 'upcoming_road' =>
  cyclocrossHome(d) ? 'upcoming_cx' : 'upcoming_road';

const cxRootTabForDate = (d: string): 'today_cx' | 'upcoming_cx' =>
  d < PROXIMAS_LAUNCH_DAY ? 'today_cx' : 'upcoming_cx';

const TAB_LABELS: Record<string, string> = {
  home: 'Portada',
  upcoming: 'Próximas',
  upcoming_road: 'Próximas de carretera',
  upcoming_cx: 'Próximas de ciclocross',
  today: 'Hoy',
  today_road: 'Hoy de carretera',
  today_cx: 'Hoy de ciclocross',
  cx: 'Ciclocross',
  calendar: 'Calendario',
  results: 'Resultados',
  uci_ranking: 'Ránking UCI',
  wins: 'Victorias',
  videos: 'Vídeos',
  videos_road: 'Vídeos de carretera',
  videos_cx: 'Vídeos de ciclocross',
  transfers: 'Fichajes',
  teams: 'Equipos',
};

// ── Normalización de slugs históricos ────────────────────────────

// Slugs EN corregidos el 2026-11-11 (nginx-sitio.inc).
const FIXED_BROKEN_SLUGS: [RegExp, string][] = [
  [/^fl-che-wallonne-(femmes-)?(2026|2027)$/, 'fleche-wallonne-$1$2'],
  [/^cl-sica-ja-n-2026$/, 'clasica-jaen-2026'],
  [/^due-giorni-marchigiana-gp-citt-di-castelfidardo-2026$/, 'due-giorni-marchigiana-gp-citta-di-castelfidardo-2026'],
  [/^gran-prix-panam-2026$/, 'gran-prix-panama-2026'],
  [/^trofeo-calvi-2026$/, 'trofeo-calvia-2026'],
  [/^trofeo-marratx-puig-de-sant-salvador-felanitx-2026$/, 'trofeo-marratxi-puig-de-sant-salvador-felanitx-2026'],
  [/^trofeo-ses-salines-col-nia-sant-jordi-2026$/, 'trofeo-ses-salines-colonia-sant-jordi-2026'],
];

function fixBrokenRaceSlug(slug: string): string {
  for (const [re, replacement] of FIXED_BROKEN_SLUGS) {
    if (re.test(slug)) return slug.replace(re, replacement);
  }
  return slug;
}

// Alias de las fichas de equipo retiradas en junio de 2026 (/equipo/<slug>/,
// /en/team/<slug>/, nginx-mapas.inc) hacia su slug base de 2027.
const LEGACY_TEAM_SLUGS: Record<string, string> = {
  'ag-insurance-soudal': 'ag-insurance-soudal-team',
  'alpecin-premier-tech': 'alpecin-premier-tech',
  'bahrain-victorious': 'bahrain-victorious',
  'bardiani-csf-7-saber': 'bardiani-csf-7-saber',
  'burgos-burpellet-bh': 'burgos-burpellet-bh',
  'caja-rural-seguros-rga': 'caja-rural-seguros-rga',
  'canyon-sram': 'canyon-sram-scalable-capital',
  'cofidis': 'cofidis',
  'cofidis-women': 'cofidis-women-team',
  'decathlon-cma-cgm': 'decathlon-cma-cgm-team',
  'ef-education-easypost': 'ef-education-easypost',
  'ef-education-oatly': 'ef-education',
  'euskaltel-euskadi': 'euskaltel-euskadi',
  'fdj-united-suez': 'totalenergies-fdj-united',
  'fenix-premier-tech': 'fenix-premier-tech',
  'groupama-fdj-united': 'groupama-fdj-united',
  'human-powered-health': 'human-powered-health',
  'jayco-alula': 'team-jayco-greenedge',
  'laboral-kutxa-euskadi': 'laboral-kutxa-fundacion-euskadi',
  'lidl-trek': 'lidl-trek',
  'lidl-trek-femenino': 'lidl-trek-we',
  'liv-alula-jayco': 'team-jayco-greenedge-we',
  'lotto-intermarche': 'lotto-intermarche',
  'lotto-intermarche-ladies': 'lotto-intermarche-ladies',
  'ma-petite-entreprise': 'ma-petite-entreprise',
  'mayenne-monbana-my-pie': 'mayenne-monbana-my-pie',
  'mbh-bank-csb-telecom-fort': 'mbh-bank-proteam',
  'modern-adventure': 'modern-adventure-factor-racing',
  'movistar': 'movistar-team',
  'movistar-femenino': 'movistar-team-we',
  'netcompany-ineos': 'netcompany-ineos',
  'novo-nordisk': 'team-novo',
  'nsn': 'nsn-cycling-team',
  'picnic-postnl': 'team-picnic-postnl',
  'picnic-postnl-femenino': 'team-picnic-postnl-we',
  'pinarello-q36-5': 'pinarello-q36-5-pro-cycling-team',
  'polti-visitmalta': 'team-hayf-visitmalta',
  'team-hayf-sports-visitmalta': 'team-hayf-visitmalta',
  'red-bull-bora-hansgrohe': 'red-bull-bora-hansgrohe',
  'sd-worx-protime': 'team-sd-worx-protime',
  'solution-tech-nippo-rali': 'toscana-nippo-rali',
  'soudal-quick-step': 'soudal-safety-jogger',
  'st-michel-preference-home-auber-93-femenino': 'st-michel-preference-home-auber93',
  'totalenergies': 'team-xefi',
  'tudor': 'tudor-pro-cycling-team',
  'uae-team-adq': 'uae-team-l-imad',
  'uae-team-emirates-xrg': 'uae-team-emirates-xrg',
  'unibet-rose-rockets': 'unibet-rose-rockets',
  'uno-x-mobility': 'uno-x-mobility',
  'uno-x-mobility-femenino': 'uno-x-mobility-we',
  'visma-lease-a-bike': 'lease-a-bike-men-s-pro-cycling-team',
  'visma-lease-a-bike-femenino': 'rabobank-lease-a-bike-women-s-pro-cycling-team',
  'volkerwessels-femenino': 'volkerwessels-cycling-team',
  'xds-astana': 'xds-astana-team',
};

const DIVISION_GENDER: Record<string, string> = { WT: 'male', PT: 'male', WWT: 'female', PRW: 'female' };
export const TEMPORADA_EQUIPOS = 2027;

export function teamSlug(name: string): string {
  return String(name || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'equipo';
}

export interface TeamSeasonRow {
  id?: string;
  teamId: string;
  name: string;
  category?: string | null;
  gender?: string | null;
}

export interface TeamIndex {
  bySlug: Map<string, { teamId: string; name: string }>;
  byId: Map<string, { teamId: string; name: string }>;
  repeatedFemaleTeamIds: Set<string>;
}

/** Construye los mapas de slug y los equipos femeninos con homónimo masculino
 *  con la misma regla que `teamSlugMaps` de `js/equipos-alcance.js`. */
export function buildTeamIndex(seasons: TeamSeasonRow[]): TeamIndex {
  const bySlug = new Map<string, { teamId: string; name: string }>();
  const byId = new Map<string, { teamId: string; name: string }>();
  const repeatedFemaleTeamIds = new Set<string>();
  const basesWithMale = new Set<string>();

  for (const s of seasons) {
    const gender = s.gender || (s.category ? DIVISION_GENDER[s.category] : null) || null;
    if (gender === 'male') basesWithMale.add(teamSlug(s.name || s.teamId));
  }

  for (const s of seasons) {
    const base = teamSlug(s.name || s.teamId);
    const gender = s.gender || (s.category ? DIVISION_GENDER[s.category] : null) || null;
    const repeatedFemale = gender === 'female' && basesWithMale.has(base);
    if (repeatedFemale) repeatedFemaleTeamIds.add(s.teamId);
    const slug = repeatedFemale ? `${base}-we` : base;
    let candidate = slug;
    let n = 1;
    while (bySlug.has(candidate)) { n++; candidate = `${slug}-${n}`; }
    const entry = {
      teamId: s.teamId,
      name: formatTeamLabel(s.name, repeatedFemale),
    };
    bySlug.set(candidate, entry);
    byId.set(s.teamId, entry);
    // Rutas anteriores al 2026-12-25: los masculinos repetidos llevaban `-me`.
    if (gender === 'male' && !repeatedFemale && !bySlug.has(`${base}-me`)) {
      bySlug.set(`${base}-me`, entry);
    }
  }

  return { bySlug, byId, repeatedFemaleTeamIds };
}

export function formatTeamLabel(name: string, repeatedFemale: boolean): string {
  if (!repeatedFemale) return name;
  if (/\b(femenino|women|femmes|ladies)\b/i.test(name)) return name;
  return `${name} (femenino)`;
}

export function normalizeStageLabel(stage: string): string {
  const trimmed = stage.trim();
  if (!trimmed) return 'Jornada';
  if (/^prologue$/i.test(trimmed)) return 'Prólogo';
  const enStage = /^stage\s+(.+)$/i.exec(trimmed);
  if (enStage) return `Etapa ${enStage[1]}`;
  return trimmed;
}

export async function fetchTeamIndex(supabase: SupabaseClient): Promise<TeamIndex> {
  const { data, error } = await supabase
    .from('team_seasons')
    .select('id, teamId, name, category, gender')
    .eq('year', TEMPORADA_EQUIPOS)
    .order('teamId', { ascending: true })
    .order('id', { ascending: true });
  if (error || !data) return buildTeamIndex([]);
  return buildTeamIndex(data as TeamSeasonRow[]);
}

// ── Clasificación sintáctica de rutas web ────────────────────────

type ParsedRoute =
  | { type: 'tab'; tabId: string; label?: string }
  | { type: 'cx_tournament'; slug: string }
  | { type: 'cx_race'; slug: string }
  | { type: 'team'; slug: string }
  | { type: 'rider'; id: string }
  | { type: 'road_race'; slug: string }
  | { type: 'road_modal'; slug: string }
  | { type: 'road_day'; slug: string }
  | { type: 'road_stage_result'; raceSlug: string; stageNumber: number; suffix: string };

export interface RangeRegimes {
  homeTab: string;
  todayTab: string;
  upcomingTab: string;
  cxRootTab: string;
}

export function computeRangeRegimes(startIso: string, endIso: string): RangeRegimes {
  return {
    homeTab: uniformRegime(startIso, endIso, homeTabForDate) ?? 'home',
    todayTab: uniformRegime(startIso, endIso, todayTabForDate) ?? 'today',
    upcomingTab: uniformRegime(startIso, endIso, upcomingTabForDate) ?? 'upcoming',
    cxRootTab: uniformRegime(startIso, endIso, cxRootTabForDate) ?? 'cx',
  };
}

function normalizePath(rawPath: string): string {
  let clean = rawPath.split(/[?#]/)[0];
  try { clean = decodeURIComponent(clean); } catch { /* conservar texto crudo */ }
  clean = clean.replace(/\/+/g, '/').replace(/\/index\.html$/i, '/');
  if (clean.length > 1 && clean.endsWith('/')) clean = clean.slice(0, -1);
  return clean || '/';
}

export function parseWebPath(rawPath: string, regimes: RangeRegimes): ParsedRoute | null {
  const normalized = normalizePath(rawPath);
  const lower = normalized.toLowerCase();

  // Quitar prefijo de idioma `/en`
  const rest = lower === '/en' ? '/' : (lower.startsWith('/en/') ? lower.slice(3) : lower);
  // Versión con mayúsculas originales tras quitar `/en`, para IDs de corredor/equipo sensibles a mayúsculas
  const restOriginal = lower === '/en' ? '/' : (lower.startsWith('/en/') ? normalized.slice(3) : normalized);

  // Portada y secciones principales
  if (rest === '/') return { type: 'tab', tabId: regimes.homeTab };
  if (rest === '/proximas' || rest === '/upcoming') return { type: 'tab', tabId: regimes.upcomingTab };
  if (rest === '/proximas/ciclocross' || rest === '/upcoming/cyclocross') return { type: 'tab', tabId: 'upcoming_cx' };
  if (rest === '/proximas/carretera' || rest === '/upcoming/road' || rest === '/carretera' || rest === '/road') {
    return { type: 'tab', tabId: 'upcoming_road' };
  }
  if (rest === '/ciclocross' || rest === '/cyclocross' || rest === '/ciclocross.html') {
    return { type: 'tab', tabId: regimes.cxRootTab };
  }
  if (rest === '/hoy' || rest === '/today') return { type: 'tab', tabId: regimes.todayTab };
  if (rest === '/hoy/ciclocross' || rest === '/today/cyclocross') return { type: 'tab', tabId: 'today_cx' };
  if (rest === '/hoy/carretera' || rest === '/today/road') return { type: 'tab', tabId: 'today_road' };

  if (
    rest === '/calendario' || rest === '/calendar' ||
    rest === '/calendario/mes' || rest === '/calendario/temporada' ||
    rest === '/calendar/month' || rest === '/calendar/season' ||
    rest === '/calendario-mes.html' || rest === '/temporada.html'
  ) {
    return { type: 'tab', tabId: 'calendar' };
  }

  if (
    rest === '/resultados' || rest === '/results' ||
    rest === '/resultados/ciclocross' || rest === '/results/cyclocross'
  ) {
    return { type: 'tab', tabId: 'results' };
  }

  if (rest === '/ranking-uci' || rest.startsWith('/ranking-uci/') || rest === '/uci-ranking' || rest.startsWith('/uci-ranking/')) {
    return { type: 'tab', tabId: 'uci_ranking' };
  }

  if (rest === '/victorias' || rest.startsWith('/victorias/') || rest === '/wins' || rest.startsWith('/wins/')) {
    return { type: 'tab', tabId: 'wins' };
  }

  if (rest === '/videos') return { type: 'tab', tabId: 'videos' };
  if (rest === '/videos/ciclocross' || rest === '/videos/cyclocross') return { type: 'tab', tabId: 'videos_cx' };
  if (rest === '/videos/carretera' || rest === '/videos/road') return { type: 'tab', tabId: 'videos_road' };

  if (rest === '/fichajes' || rest.startsWith('/fichajes/') || rest === '/transfers' || rest.startsWith('/transfers/')) {
    return { type: 'tab', tabId: 'transfers' };
  }

  if (rest === '/equipos' || rest === '/teams') return { type: 'tab', tabId: 'teams' };

  // Campeonatos Nacionales
  const cnMatch = /^\/(?:campeonatos-nacionales(?:-(\d{4}))?(?:\.html)?|(\d{4})-national-championships|national-championships)$/.exec(rest);
  if (cnMatch) {
    const year = cnMatch[1] || cnMatch[2] || '';
    return {
      type: 'tab',
      tabId: year ? `cn:${year}` : 'cn',
      label: year ? `Campeonatos Nacionales ${year}` : 'Campeonatos Nacionales',
    };
  }

  const segs = rest.slice(1).split('/');
  const origSegs = restOriginal.slice(1).split('/');
  if (segs.length < 2) return null;
  const [head, second, third] = segs;
  const origSecond = origSegs[1] || '';

  // Torneos y carreras de ciclocross
  if (head === 'ciclocross' || head === 'cyclocross') {
    if ((second === 'torneos' || second === 'series') && third && !third.startsWith('_')) {
      return { type: 'cx_tournament', slug: third };
    }
    if (second && second !== 'torneos' && second !== 'series' && !second.startsWith('_') && !second.includes('.')) {
      if (!third || ['inscritos', 'resultados', 'startlist', 'results'].includes(third)) {
        return { type: 'cx_race', slug: second };
      }
    }
    return null;
  }

  // Fichas de equipo (actuales con año, anteriores sin año/-me y heredadas /equipo/)
  if (head === 'equipos' || head === 'teams' || head === 'equipo' || head === 'team') {
    if (segs.length === 2 && second && !second.startsWith('_') && !second.includes('.')) {
      return { type: 'team', slug: origSecond };
    }
    return null;
  }

  // Fichas de corredor
  if (head === 'corredores' || head === 'riders' || head === 'corredor' || head === 'rider') {
    if (segs.length === 2 && origSecond && !origSecond.startsWith('_') && !origSecond.includes('.')) {
      return { type: 'rider', id: origSecond };
    }
    return null;
  }

  // Modales virtuales de carretera (/modal/<slug>/, /modal/tv/<slug>/)
  if (head === 'modal') {
    if (second === 'tv' && third && !third.includes('.')) {
      return { type: 'road_modal', slug: fixBrokenRaceSlug(third) };
    }
    if (segs.length === 2 && second && second !== 'tv' && !second.includes('.')) {
      return { type: 'road_modal', slug: fixBrokenRaceSlug(second) };
    }
    return null;
  }

  // Competición e inscritos de carretera
  if (head === 'competicion' || head === 'race' || head === 'inscritos' || head === 'startlist') {
    if (segs.length === 2 && second && !second.startsWith('_') && !second.includes('.')) {
      return { type: 'road_race', slug: fixBrokenRaceSlug(second) };
    }
    return null;
  }

  // Jornada, perfil, mapa y orden de salida (slug de jornada)
  if (
    head === 'jornada' || head === 'stage' ||
    head === 'perfil' || head === 'profile' ||
    head === 'mapa' || head === 'route-map' ||
    head === 'orden-salida' || head === 'start-order'
  ) {
    if (segs.length === 2 && second && !second.startsWith('_') && !second.includes('.')) {
      return { type: 'road_day', slug: fixBrokenRaceSlug(second) };
    }
    return null;
  }

  // Resultados de carretera (/resultados/<raceSlug>/ y /resultados/<raceSlug>/etapa-N/)
  if (head === 'resultados' || head === 'results') {
    if (!second || second.startsWith('_') || second.includes('.')) return null;
    const raceSlug = fixBrokenRaceSlug(second);
    if (segs.length === 2) return { type: 'road_race', slug: raceSlug };
    if (segs.length === 3 && third) {
      if (third === 'prologo' || third === 'prologue') {
        return { type: 'road_stage_result', raceSlug, stageNumber: 0, suffix: '' };
      }
      const st = /^(?:etapa|stage)-(\d+)([a-z])?$/.exec(third);
      if (st) {
        return { type: 'road_stage_result', raceSlug, stageNumber: Number(st[1]), suffix: (st[2] || '').toLowerCase() };
      }
    }
    return null;
  }

  return null;
}

// ── Resolución contra Supabase y agrupación ──────────────────────

function prettifySlug(slug: string): string {
  return slug
    .replace(/-(?:202\d|me|we)$/i, '')
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

async function queryInChunks<T>(
  supabase: SupabaseClient,
  table: string,
  select: string,
  column: string,
  values: string[],
): Promise<T[]> {
  if (!values.length) return [];
  const out: T[] = [];
  const CHUNK = 80;
  for (let i = 0; i < values.length; i += CHUNK) {
    const slice = values.slice(i, i + CHUNK);
    const { data, error } = await supabase.from(table).select(select).in(column, slice);
    if (!error && data) out.push(...(data as T[]));
  }
  return out;
}

interface RaceRow {
  id: string;
  name: string;
  raceFormat: string | null;
  year: number | null;
  slug: string | null;
  slugEn: string | null;
}

interface RaceDayRow {
  id: string;
  raceId: string;
  stageNumber: number | null;
  isRestDay: boolean | null;
  slug: string | null;
  slugEn: string | null;
}

interface CxRaceRow {
  id: string;
  name: string;
  slug: string | null;
  slugEn: string | null;
  seasonKey: string | null;
}

interface CxTournamentRow {
  id: string;
  name: string;
  slug: string | null;
}

interface RiderRow {
  id: string;
  firstName: string | null;
  lastName: string | null;
}

function stageSuffixFromSlug(slug: string | null | undefined): string {
  if (!slug) return '';
  const m = /(?:etapa|stage)-\d+([a-z])$/i.exec(slug);
  return m ? m[1].toLowerCase() : '';
}

function stageLabelFromNumber(stageNumber: number | null, suffix: string, isRestDay: boolean | null): string {
  if (isRestDay) return 'Descanso';
  if (stageNumber === 0) return 'Prólogo';
  if (stageNumber != null) return `Etapa ${stageNumber}${suffix.toUpperCase()}`;
  return 'Jornada';
}

interface ResolvedEntity {
  key: string;
  kind: ContentItem['kind'];
  name: string;
  disambig?: string;
}

export async function buildWebContent(
  runReport: RunReportFn,
  runLimited: RunLimitedFn,
  supabase: SupabaseClient,
  dateRange: { startDate: string; endDate: string },
  resolvedDates: { startIso: string; endIso: string },
): Promise<ContentItem[]> {
  // 1. Consulta única de rutas web del rango (hasta 1.000 rutas).
  const initialRes = await runReport({
    dateRanges: [dateRange],
    dimensions: [{ name: 'pagePath' }],
    metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
    dimensionFilter: {
      andGroup: {
        expressions: ['(not set)', ''].map((value) => ({
          notExpression: { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'EXACT', value } } },
        })),
      },
    },
    orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
    limit: 1000,
  });
  if (!initialRes.ok) {
    throw new Error(`GA API error ${initialRes.status}: ${initialRes.text.slice(0, 300)}`);
  }
  const rows: GARowLike[] = (JSON.parse(initialRes.text) as { rows?: GARowLike[] }).rows ?? [];
  if (!rows.length) return [];

  const regimes = computeRangeRegimes(resolvedDates.startIso, resolvedDates.endIso);
  const parsedEntries: { rawPath: string; views: number; users: number; parsed: ParsedRoute }[] = [];

  const needCxTournaments = new Set<string>();
  const needCxRaces = new Set<string>();
  const needTeams = new Set<string>();
  const needRiders = new Set<string>();
  const needRaceSlugs = new Set<string>();
  const needModalSlugs = new Set<string>();
  const needDaySlugs = new Set<string>();

  for (const row of rows) {
    const rawPath = row.dimensionValues?.[0]?.value ?? '';
    const views = Number(row.metricValues[0]?.value ?? 0);
    const users = Number(row.metricValues[1]?.value ?? 0);
    if (!rawPath || views <= 0) continue;
    const parsed = parseWebPath(rawPath, regimes);
    if (!parsed) continue;
    parsedEntries.push({ rawPath, views, users, parsed });

    switch (parsed.type) {
      case 'cx_tournament': needCxTournaments.add(parsed.slug); break;
      case 'cx_race': needCxRaces.add(parsed.slug); break;
      case 'team': needTeams.add(parsed.slug); break;
      case 'rider': needRiders.add(parsed.id); break;
      case 'road_race': needRaceSlugs.add(parsed.slug); break;
      case 'road_stage_result': needRaceSlugs.add(parsed.raceSlug); break;
      case 'road_modal': needModalSlugs.add(parsed.slug); break;
      case 'road_day': needDaySlugs.add(parsed.slug); break;
      case 'tab': break;
    }
  }
  if (!parsedEntries.length) return [];

  // Los modales (/modal/<slug>/) no llevan año en la URL: probamos los años del rango.
  const startYear = Number(resolvedDates.startIso.slice(0, 4));
  const endYear = Number(resolvedDates.endIso.slice(0, 4));
  const modalYears: number[] = [];
  for (let y = endYear; y >= startYear; y--) modalYears.push(y);
  for (const ms of needModalSlugs) {
    needRaceSlugs.add(ms);
    for (const y of modalYears) needRaceSlugs.add(`${ms}-${y}`);
  }

  // 2. Consultas a Supabase solo para las entidades presentes en las rutas.
  const raceSlugList = [...needRaceSlugs];
  const daySlugList = [...needDaySlugs];
  const riderIdList = [...needRiders];

  const [
    cxTournamentsData,
    cxRacesData,
    teamIndex,
    ridersMen,
    ridersWomen,
    racesBySlug,
    racesBySlugEn,
    daysBySlug,
    daysBySlugEn,
  ] = await Promise.all([
    needCxTournaments.size
      ? supabase.from('cx_tournaments').select('id, slug, name').then((r) => (r.data ?? []) as CxTournamentRow[])
      : Promise.resolve([] as CxTournamentRow[]),
    needCxRaces.size
      ? supabase.from('cx_races').select('id, slug, slugEn, name, seasonKey').then((r) => (r.data ?? []) as CxRaceRow[])
      : Promise.resolve([] as CxRaceRow[]),
    needTeams.size ? fetchTeamIndex(supabase) : Promise.resolve(buildTeamIndex([])),
    queryInChunks<RiderRow>(supabase, 'riders_men', 'id, firstName, lastName', 'id', riderIdList),
    queryInChunks<RiderRow>(supabase, 'riders_women', 'id, firstName, lastName', 'id', riderIdList),
    queryInChunks<RaceRow>(supabase, 'races', 'id, name, raceFormat, year, slug, slugEn', 'slug', raceSlugList),
    queryInChunks<RaceRow>(supabase, 'races', 'id, name, raceFormat, year, slug, slugEn', 'slugEn', raceSlugList),
    queryInChunks<RaceDayRow>(supabase, 'race_days', 'id, raceId, stageNumber, isRestDay, slug, slugEn', 'slug', daySlugList),
    queryInChunks<RaceDayRow>(supabase, 'race_days', 'id, raceId, stageNumber, isRestDay, slug, slugEn', 'slugEn', daySlugList),
  ]);

  const raceById = new Map<string, RaceRow>();
  const raceBySlug = new Map<string, RaceRow>();
  const addRace = (race: RaceRow) => {
    raceById.set(race.id, race);
    if (race.slug) raceBySlug.set(race.slug.toLowerCase(), race);
    if (race.slugEn) raceBySlug.set(race.slugEn.toLowerCase(), race);
  };
  for (const r of [...racesBySlug, ...racesBySlugEn]) addRace(r);

  const dayBySlug = new Map<string, RaceDayRow>();
  const missingRaceIds = new Set<string>();
  for (const d of [...daysBySlug, ...daysBySlugEn]) {
    if (d.slug) dayBySlug.set(d.slug.toLowerCase(), d);
    if (d.slugEn) dayBySlug.set(d.slugEn.toLowerCase(), d);
    if (d.raceId && !raceById.has(d.raceId)) missingRaceIds.add(d.raceId);
  }
  if (missingRaceIds.size) {
    const extraRaces = await queryInChunks<RaceRow>(
      supabase, 'races', 'id, name, raceFormat, year, slug, slugEn', 'id', [...missingRaceIds],
    );
    for (const r of extraRaces) addRace(r);
  }

  const cxTournamentBySlug = new Map<string, CxTournamentRow>();
  for (const t of cxTournamentsData) {
    if (t.slug) cxTournamentBySlug.set(t.slug.toLowerCase(), t);
  }
  const cxRaceBySlug = new Map<string, CxRaceRow>();
  for (const r of cxRacesData) {
    if (r.slug) cxRaceBySlug.set(r.slug.toLowerCase(), r);
    if (r.slugEn) cxRaceBySlug.set(r.slugEn.toLowerCase(), r);
  }

  const riderById = new Map<string, string>();
  for (const r of [...ridersMen, ...ridersWomen]) {
    const fullName = [r.firstName, r.lastName].filter(Boolean).join(' ').trim();
    if (fullName) riderById.set(r.id, fullName);
  }

  // Fallback para equipos que no están en `team_seasons` 2027 pero sí en `teams` por ID.
  const unresolvedTeamIds: string[] = [];
  const resolveTeamSlug = (rawSlug: string): { teamId: string; name: string } | null => {
    if (teamIndex.byId.has(rawSlug)) return teamIndex.byId.get(rawSlug)!;
    const lower = rawSlug.toLowerCase();
    const withoutYear = lower.replace(/-202\d$/, '');
    const mappedLegacy = LEGACY_TEAM_SLUGS[withoutYear] || LEGACY_TEAM_SLUGS[lower];
    for (const candidate of [lower, withoutYear, mappedLegacy]) {
      if (candidate && teamIndex.bySlug.has(candidate)) return teamIndex.bySlug.get(candidate)!;
    }
    return null;
  };
  for (const slug of needTeams) {
    if (!resolveTeamSlug(slug)) unresolvedTeamIds.push(slug);
  }
  const extraTeamsById = new Map<string, { teamId: string; name: string }>();
  if (unresolvedTeamIds.length) {
    const extraTeams = await queryInChunks<{ id: string; name: string }>(
      supabase, 'teams', 'id, name', 'id', unresolvedTeamIds,
    );
    for (const tm of extraTeams) {
      extraTeamsById.set(tm.id, { teamId: tm.id, name: tm.name });
    }
  }

  // 3. Agrupar todas las rutas por entidad canónica.
  const resolveEntry = (parsed: ParsedRoute): ResolvedEntity => {
    switch (parsed.type) {
      case 'tab':
        return {
          key: `tab:${parsed.tabId}`,
          kind: 'tab',
          name: parsed.label || TAB_LABELS[parsed.tabId] || parsed.tabId,
        };

      case 'cx_tournament': {
        const t = cxTournamentBySlug.get(parsed.slug);
        return t
          ? { key: `cx_tournament:${t.id}`, kind: 'cx_tournament', name: t.name }
          : { key: `cx_tournament:slug:${parsed.slug}`, kind: 'cx_tournament', name: prettifySlug(parsed.slug) };
      }

      case 'cx_race': {
        const r = cxRaceBySlug.get(parsed.slug);
        return r
          ? { key: `cx_race:${r.id}`, kind: 'cx_race', name: r.name, disambig: r.seasonKey || undefined }
          : { key: `cx_race:slug:${parsed.slug}`, kind: 'cx_race', name: prettifySlug(parsed.slug) };
      }

      case 'team': {
        const tm = resolveTeamSlug(parsed.slug) || extraTeamsById.get(parsed.slug);
        if (tm) return { key: `team:${tm.teamId}`, kind: 'team', name: tm.name };
        const norm = parsed.slug.toLowerCase().replace(/-202\d$/, '').replace(/-me$/, '');
        return { key: `team:slug:${LEGACY_TEAM_SLUGS[norm] || norm}`, kind: 'team', name: prettifySlug(parsed.slug) };
      }

      case 'rider': {
        const name = riderById.get(parsed.id);
        return { key: `rider:${parsed.id}`, kind: 'rider', name: name || prettifySlug(parsed.id) };
      }

      case 'road_modal': {
        let race = raceBySlug.get(parsed.slug);
        if (!race) {
          for (const y of modalYears) {
            race = raceBySlug.get(`${parsed.slug}-${y}`);
            if (race) break;
          }
        }
        if (race) {
          const oneDay = race.raceFormat === 'one_day';
          return {
            key: `${oneDay ? 'race' : 'race_info'}:${race.id}`,
            kind: oneDay ? 'race' : 'race_info',
            name: race.name,
            disambig: race.year ? String(race.year) : undefined,
          };
        }
        return { key: `race:slug:${parsed.slug}`, kind: 'race', name: prettifySlug(parsed.slug) };
      }

      case 'road_race': {
        const race = raceBySlug.get(parsed.slug);
        if (race) {
          const oneDay = race.raceFormat === 'one_day';
          return {
            key: `${oneDay ? 'race' : 'race_info'}:${race.id}`,
            kind: oneDay ? 'race' : 'race_info',
            name: race.name,
            disambig: race.year ? String(race.year) : undefined,
          };
        }
        return { key: `race:slug:${parsed.slug}`, kind: 'race', name: prettifySlug(parsed.slug) };
      }

      case 'road_day': {
        const day = dayBySlug.get(parsed.slug);
        const race = day ? raceById.get(day.raceId) : undefined;
        if (day && race) {
          if (race.raceFormat === 'one_day') {
            return {
              key: `race:${race.id}`,
              kind: 'race',
              name: race.name,
              disambig: race.year ? String(race.year) : undefined,
            };
          }
          const suffix = stageSuffixFromSlug(day.slug) || stageSuffixFromSlug(day.slugEn);
          const label = stageLabelFromNumber(day.stageNumber, suffix, day.isRestDay);
          const stageKey = day.isRestDay
            ? `stage:${race.id}:rest:${day.id}`
            : (day.stageNumber != null ? `stage:${race.id}:${day.stageNumber}${suffix}` : `stage:${race.id}:day:${day.id}`);
          return {
            key: stageKey,
            kind: 'stage',
            name: `${race.name} · ${label}`,
            disambig: race.year ? String(race.year) : undefined,
          };
        }
        return { key: `stage:slug:${parsed.slug}`, kind: 'stage', name: prettifySlug(parsed.slug) };
      }

      case 'road_stage_result': {
        const race = raceBySlug.get(parsed.raceSlug);
        if (race) {
          if (race.raceFormat === 'one_day') {
            return {
              key: `race:${race.id}`,
              kind: 'race',
              name: race.name,
              disambig: race.year ? String(race.year) : undefined,
            };
          }
          const label = stageLabelFromNumber(parsed.stageNumber, parsed.suffix, false);
          return {
            key: `stage:${race.id}:${parsed.stageNumber}${parsed.suffix}`,
            kind: 'stage',
            name: `${race.name} · ${label}`,
            disambig: race.year ? String(race.year) : undefined,
          };
        }
        const label = stageLabelFromNumber(parsed.stageNumber, parsed.suffix, false);
        return {
          key: `stage:slug:${parsed.raceSlug}:${parsed.stageNumber}${parsed.suffix}`,
          kind: 'stage',
          name: `${prettifySlug(parsed.raceSlug)} · ${label}`,
        };
      }
    }
  };

  interface GroupBucket {
    key: string;
    kind: ContentItem['kind'];
    name: string;
    disambig?: string;
    views: number;
    users: number;
    paths: Map<string, number>; // rawPath -> views
  }

  const groups = new Map<string, GroupBucket>();
  for (const entry of parsedEntries) {
    const resolved = resolveEntry(entry.parsed);
    const bucket = groups.get(resolved.key) ?? {
      key: resolved.key,
      kind: resolved.kind,
      name: resolved.name,
      disambig: resolved.disambig,
      views: 0,
      users: 0,
      paths: new Map<string, number>(),
    };
    bucket.views += entry.views;
    bucket.users += entry.users;
    bucket.paths.set(entry.rawPath, (bucket.paths.get(entry.rawPath) ?? 0) + entry.views);
    groups.set(resolved.key, bucket);
  }

  // Ordenar por vistas y deduplicar usuarios en GA4 para los top 15 con >1 ruta.
  const topGroups = [...groups.values()]
    .filter((g) => g.views > 0 && g.name)
    .sort((a, b) => b.views - a.views)
    .slice(0, 15);

  const multiPathGroups = topGroups.filter((g) => g.paths.size > 1);
  if (multiPathGroups.length) {
    await runLimited(
      multiPathGroups.map((group) => async () => {
        const values = [...group.paths.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 100)
          .map(([p]) => p);
        const res = await runReport({
          dateRanges: [dateRange],
          metrics: [{ name: 'activeUsers' }],
          dimensionFilter: { filter: { fieldName: 'pagePath', inListFilter: { values } } },
        });
        if (res.ok) {
          const parsed = JSON.parse(res.text) as { rows?: GARowLike[] };
          const deduped = Number(parsed.rows?.[0]?.metricValues[0]?.value ?? 0);
          if (deduped > 0) group.users = deduped;
        }
      }),
      3,
    );
  }

  // Si dos ediciones distintas comparten exactamente tipo y nombre en la tabla
  // (p. ej. una prueba de 2026 y otra de 2027 en «Desde inicio web»), añadir
  // su temporada entre paréntesis para no mostrar filas indistinguibles.
  const nameCounts = new Map<string, number>();
  for (const g of topGroups) {
    const sig = `${g.kind}|${g.name}`;
    nameCounts.set(sig, (nameCounts.get(sig) ?? 0) + 1);
  }

  return topGroups.map((g) => {
    const sig = `${g.kind}|${g.name}`;
    const displayName = (nameCounts.get(sig) ?? 0) > 1 && g.disambig
      ? `${g.name} (${g.disambig})`
      : g.name;
    return {
      kind: g.kind,
      name: displayName,
      views: g.views,
      users: g.users,
    };
  });
}

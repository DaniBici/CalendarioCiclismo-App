// Panel privado de ADescenso: genera gráficos 4:5 (2160 × 2700) a partir de
// los ránkings UCI masculinos de Calendario Ciclismo.
//
// Página: /panel/adescenso.html. Usa el cliente completo de Supabase (meta
// cc-supabase-client) y las funciones públicas adescenso_* creadas para leer
// los agregados de puntos por fechas y la clasificación individual.

import { supabase } from '../shared/supabase.js';
import { decorateUciRanking, UciRankingTier } from '../results/uci-team-ranking.js';

const W = 2160;
const H = 2700;
const FONT_STACK = '"Cronometro Sans", "Google Sans", system-ui, sans-serif';
const BAR_START = 910;
const BAR_MAX_W = 950;
const CC_CHAPA_URL = new URL('../../panel/cc-chapa.svg', import.meta.url).href;
const ADESCENSO_ICON_URL = new URL('../../panel/adescenso-icon.svg', import.meta.url).href;
const ADESCENSO_WORDMARK_URL = new URL('../../panel/adescenso-wordmark-full-blue.png', import.meta.url).href;

const COLORS = {
  blue: '#004aad',
  green: '#157f3d',
  red: '#c83233',
  orange: '#e8871e',
  teal: '#0f8a8a',
  slate: '#7c8aa0',
  ink: '#0f1829',
  muted: '#5d6675',
  line: '#e6eaf0',
  highlightBg: '#eaf3ff',
  highlightText: '#0b5bc4',
  white: '#ffffff',
};

// Paleta de los gráficos de @ADescenso para el ránking anual: verde para los
// ProTeams con invitación automática a todo el WorldTour, azul para el resto
// del top 30 y rojo fuera del top 30.
const RANKING_COLORS = {
  auto: '#419027',
  top30: '#16229a',
  out: '#d43a30',
};

const DEFAULT_ROWS_LIMIT_OPTIONS = [10, 15, 20, 23, 25, 30];
const ROWS_LIMIT_OPTIONS_BY_VIEW = {
  anual: [23, 25, 30, 35],
};
const CURRENT_YEAR = new Date().getFullYear();

const VIEWS = [
  { id: 'trienio', label: 'Trienio' },
  { id: 'anual', label: 'Ránking anual' },
  { id: 'puntos', label: 'Puntos del día' },
  { id: 'individual', label: 'Individual temporada' },
  { id: 'victorias', label: 'Victorias por equipo' },
  { id: 'top30', label: 'Pelea por el Top 30' },
];

const state = {
  view: 'trienio',
  season: CURRENT_YEAR,
  trienio: [],
  anual: [],
  riders: [],
  ridersLoaded: false,
  points: [],
  pointsDates: null,
  pointsDate: '',
  pointsError: '',
  winsBySeason: {},
  winsSeason: CURRENT_YEAR,
  winsMovistar: false,
  teamMeta: new Map(),
  missingTeamMeta: new Set(),
  updatedAt: new Date().toISOString(),
  updatedAtManual: false,
  updatedNoTime: false,
  lastDayPoints: [],
  rowsLimitByView: { trienio: 23, anual: 23, puntos: 10, individual: 23, victorias: 23, top30: 23 },
  highlightId: '',
  lastHighlightSignature: '',
  overrides: {},
  loaded: false,
  loadingView: '',
  downloading: false,
};

// ── Utilidades ────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

const EXACT_SHORT_NAMES = {
  'Lease a Bike': 'Visma | Lease a Bike',
  "Lease a Bike Men's Pro Cycling Team": 'Visma | Lease a Bike',
  'Team Visma | Lease a Bike': 'Visma | Lease a Bike',
  'UAE Team Emirates XRG': 'UAE Team Emirates XRG',
  'Red Bull - BORA - hansgrohe': 'Red Bull-BORA-hansgrohe',
  'Red Bull-BORA-hansgrohe': 'Red Bull-BORA-hansgrohe',
  'EF Education - EasyPost': 'EF Education-EasyPost',
  'EF Education-EasyPost': 'EF Education-EasyPost',
  'Decathlon CMA CGM Team': 'Decathlon CMA CGM',
  'Team Picnic PostNL': 'Picnic PostNL',
  'Team Jayco GreenEDGE': 'Jayco GreenEDGE',
  'Team Flanders - Baloise': 'Flanders-Baloise',
  'Team Novo': 'Novo',
};

function shortName(name) {
  let s = String(name || '').trim().replace(/\s+/g, ' ');
  if (EXACT_SHORT_NAMES[s]) return EXACT_SHORT_NAMES[s];
  if (!/UAE/i.test(s)) {
    s = s
      .replace(/\s+Men's Pro Cycling Team$/i, '')
      .replace(/\s+Pro Cycling Team$/i, '')
      .replace(/\s+Cycling Team$/i, '')
      .replace(/\s+Team$/i, '')
      .replace(/^Team\s+/i, '');
  }
  s = s.replace(/\s+-\s+/g, '-').replace(/\s+/g, ' ').trim();
  return EXACT_SHORT_NAMES[s] || s;
}

const numberFormatter = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
const formatNumber = (value) => numberFormatter.format(Math.round(Number(value) || 0));
const tweetNumber = (value) => String(Math.round(Number(value) || 0));

const TWEET_TEAM_NAMES = {
  'UAE Team Emirates XRG': 'UAE',
  'Red Bull-BORA-hansgrohe': 'Red Bull-BORA',
  'Visma | Lease a Bike': 'Visma',
  'Decathlon CMA CGM': 'Decathlon',
  'Lidl-Trek': 'Lidl-Trek',
  'XDS Astana': 'Astana',
  'Bahrain Victorious': 'Bahrain',
  'Netcompany INEOS': 'INEOS',
  'Uno-X Mobility': 'Uno-X',
  'Soudal Safety Jogger': 'Soudal',
  'Alpecin-Premier Tech': 'Alpecin',
  'Pinarello-Q36.5': 'Pinarello',
  'Jayco GreenEDGE': 'Jayco',
  'EF Education-EasyPost': 'EF',
  'Lotto Intermarché': 'Lotto',
  'Groupama-FDJ United': 'Groupama',
  'Unibet Rose Rockets': 'Unibet',
  'Caja Rural-Seguros RGA': 'Caja Rural',
  'Burgos-Burpellet-BH': 'Burgos',
  'The Joyrun & Hurricane': 'The Joyrun',
};

const COUNTRY_CODE_ALIASES = {
  ERI: 'ER', MRI: 'MU', ZWE: 'ZW', RSA: 'ZA', KEN: 'KE', MAR: 'MA', ALG: 'DZ', TUN: 'TN',
  ESP: 'ES', FRA: 'FR', ITA: 'IT', BEL: 'BE', NED: 'NL', SUI: 'CH', GER: 'DE', DEU: 'DE',
  GBR: 'GB', USA: 'US', CAN: 'CA', AUS: 'AU', NZL: 'NZ', COL: 'CO', ECU: 'EC', VEN: 'VE',
  ARG: 'AR', BRA: 'BR', CHI: 'CL', MEX: 'MX', POR: 'PT', AUT: 'AT', NOR: 'NO', DEN: 'DK',
  SWE: 'SE', FIN: 'FI', POL: 'PL', CZE: 'CZ', SVK: 'SK', SLO: 'SI', CRO: 'HR', HUN: 'HU',
  ROU: 'RO', BUL: 'BG', GRE: 'GR', TUR: 'TR', JPN: 'JP', KOR: 'KR', CHN: 'CN', THA: 'TH',
  INA: 'ID', MAS: 'MY', PHI: 'PH', HKG: 'HK', TPE: 'TW', IND: 'IN', IRN: 'IR', KAZ: 'KZ',
  UZB: 'UZ', AZE: 'AZ', GEO: 'GE', ARM: 'AM', ISR: 'IL', UAE: 'AE', KSA: 'SA', QAT: 'QA',
  OMA: 'OM', BRN: 'BH', ALB: 'AL', MKD: 'MK', SRB: 'RS', BIH: 'BA', MNE: 'ME', LAT: 'LV',
  LTU: 'LT', EST: 'EE', UKR: 'UA', BLR: 'BY', RUS: 'RU', LUX: 'LU', IRL: 'IE', ISL: 'IS',
};

function tweetTeamName(teamName) {
  const base = shortName(teamName || '');
  return TWEET_TEAM_NAMES[base] || base;
}

function tweetName(row) {
  const base = shortName(row.rawName || row.name || '');
  return TWEET_TEAM_NAMES[base] || base;
}

function flagEmoji(countryCode) {
  let code = String(countryCode || '').trim().toUpperCase();
  if (code.length === 3) code = COUNTRY_CODE_ALIASES[code] || '';
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map((char) => 0x1F1E6 + char.charCodeAt(0) - 65));
}

function madridParts(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = {};
  for (const part of new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)) {
    parts[part.type] = part.value;
  }
  return parts;
}

function toDateTimeInput(iso) {
  const parts = madridParts(iso);
  if (!parts) return '';
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function madridDateTimeToIso(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value || '').trim());
  if (!match) return null;
  const [, y, m, d, hh, mm] = match.map(Number);
  const targetUtc = Date.UTC(y, m - 1, d, hh, mm);
  let guess = targetUtc;
  for (let i = 0; i < 2; i += 1) {
    const parts = madridParts(guess);
    if (!parts) return null;
    const shownUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour) % 24,
      Number(parts.minute),
    );
    guess += targetUtc - shownUtc;
  }
  return new Date(guess).toISOString();
}

function todayMadridDate() {
  const parts = madridParts(Date.now());
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : '';
}

function formatUpdated(iso, noTime = false) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const options = {
    day: 'numeric', month: 'long', year: 'numeric',
    timeZone: 'Europe/Madrid',
  };
  if (!noTime) Object.assign(options, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return new Intl.DateTimeFormat('es-ES', options).format(date).replace(' a las ', ', ');
}

function formatShortDate(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y) return isoDate;
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d));
}

function formatLongDate(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y) return isoDate;
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d));
}

function teamMetaFor(teamId) {
  return state.teamMeta.get(teamId) || null;
}

const FALLBACK_JERSEY_PALETTES = [
  ['#004aad', '#f2f6fc', '#0f1829'],
  ['#157f3d', '#f2f9f4', '#11241a'],
  ['#c83233', '#fdf3f3', '#2a1215'],
  ['#e8871e', '#fff8ef', '#2a1c0d'],
  ['#0f8a8a', '#f1fbfb', '#0d2426'],
  ['#6b3fa0', '#f8f4fd', '#1d1428'],
  ['#8a2c4f', '#fbf2f5', '#25131a'],
  ['#1f6f8b', '#f1f8fb', '#102028'],
];

function fallbackJerseyColors(seed) {
  const text = String(seed || '');
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return FALLBACK_JERSEY_PALETTES[hash % FALLBACK_JERSEY_PALETTES.length];
}

function teamColors(teamId) {
  const meta = teamMetaFor(teamId);
  return meta ? [meta.badgeTorsoSides, meta.badgeTorsoCenter, meta.badgeShorts] : fallbackJerseyColors(teamId);
}

function jerseyThumbUrl(url) {
  return typeof url === 'string' && url ? url.replace(/-1024\.webp($|\?)/, '-256.webp$1') : null;
}

function teamJersey(teamId, fallback) {
  return jerseyThumbUrl(fallback || teamMetaFor(teamId)?.jerseyUrl || null);
}

// ── Autenticación ────────────────────────────────────────────────

let appStarted = false;

function showLogin() {
  $('loginView').hidden = false;
  $('appView').hidden = true;
}

function showApp(user) {
  $('loginView').hidden = true;
  $('appView').hidden = false;
  $('userEmail').textContent = user?.email || '';
  if (!appStarted) {
    appStarted = true;
    startPanel().catch((error) => {
      console.error(error);
      setStatus(`No se pudieron cargar los datos: ${error.message || error}`);
    });
  }
}

function showLoginError(message) {
  const box = $('loginError');
  box.textContent = message;
  box.hidden = !message;
}

async function initAuth() {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session?.user) showLogin();
    else if (event === 'SIGNED_IN' && !appStarted) showApp(session.user);
  });

  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = $('email').value.trim();
    const password = $('password').value;
    if (!email || !password) {
      showLoginError('Introduce email y contraseña.');
      return;
    }
    const btn = $('loginBtn');
    btn.disabled = true;
    btn.textContent = 'Entrando…';
    showLoginError('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    btn.disabled = false;
    btn.textContent = 'Entrar';
    if (error) {
      const msg = error.message || '';
      if (/invalid.*credentials|wrong.*password|user.*not.*found/i.test(msg) || error.status === 400) {
        showLoginError('Email o contraseña incorrectos.');
      } else if (/too.*many.*requests|rate.*limit/i.test(msg) || error.status === 429) {
        showLoginError('Demasiados intentos. Espera unos minutos.');
      } else {
        showLoginError(`Error: ${msg}`);
      }
      return;
    }
    showApp(data.user);
  });

  $('logoutBtn').addEventListener('click', async () => {
    await supabase.auth.signOut();
  });

  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) showApp(session.user); else showLogin();
}

// ── Carga de datos ───────────────────────────────────────────────

function setStatus(text) {
  const node = $('canvasStatus');
  if (!text) {
    node.hidden = true;
    node.textContent = '';
    return;
  }
  node.textContent = text;
  node.hidden = false;
}

const winsPromises = new Map();
let ridersPromise = null;
let latestPointsRequest = 0;

async function ensureTeamMeta(teamIds) {
  const missing = [...new Set((teamIds || []).filter((id) => id && !state.teamMeta.has(id) && !state.missingTeamMeta.has(id)))];
  if (!missing.length) return;
  for (let i = 0; i < missing.length; i += 200) {
    const chunk = missing.slice(i, i + 200);
    const { data, error } = await supabase
      .from('teams')
      .select('id,name,category,jerseyUrl,badgeTorsoSides,badgeTorsoCenter,badgeShorts')
      .in('id', chunk);
    if (error) {
      console.error(error);
      continue;
    }
    const found = new Set();
    for (const row of data || []) {
      found.add(row.id);
      state.teamMeta.set(row.id, row);
    }
    for (const id of chunk) {
      if (!found.has(id)) state.missingTeamMeta.add(id);
    }
  }
}

async function ensureWinsSeason(season) {
  if (state.winsBySeason[season]) return state.winsBySeason[season];
  if (winsPromises.has(season)) return winsPromises.get(season);
  const promise = (async () => {
    const { data, error } = await supabase.rpc('season_win_ranking', { p_season: season, p_gender: 'male' });
    if (error) throw error;
    const rows = data || [];
    state.winsBySeason[season] = rows;
    await ensureTeamMeta(rows.filter((row) => row.entity === 'team').map((row) => row.teamId || row.id));
    return rows;
  })().finally(() => {
    winsPromises.delete(season);
  });
  winsPromises.set(season, promise);
  return promise;
}

async function ensureRiders() {
  if (state.ridersLoaded) return state.riders;
  if (ridersPromise) return ridersPromise;
  ridersPromise = (async () => {
    const { data, error } = await supabase.rpc('adescenso_rider_season_ranking', { p_season: state.season });
    if (error) throw error;
    const rows = data || [];
    state.riders = rows;
    state.ridersLoaded = true;
    await ensureTeamMeta(rows.map((row) => row.teamId));
    return rows;
  })().finally(() => {
    ridersPromise = null;
  });
  return ridersPromise;
}

async function ensureViewData(viewId) {
  if (viewId === 'individual' && !state.ridersLoaded) {
    state.loadingView = 'individual';
    setStatus('Cargando datos…');
    try {
      await ensureRiders();
    } catch (error) {
      console.error(error);
      if (state.view === 'individual') setStatus(`No se pudieron cargar los datos: ${error.message || error}`);
      return;
    } finally {
      if (state.loadingView === 'individual') state.loadingView = '';
    }
    if (state.view === 'individual') {
      buildEditRows();
      render();
    }
    return;
  }
  if (viewId === 'victorias' && !state.winsBySeason[state.winsSeason]) {
    state.loadingView = 'victorias';
    setStatus('Cargando datos…');
    try {
      await ensureWinsSeason(state.winsSeason);
      if (!hasWins(state.winsSeason) && state.winsSeason === state.season) {
        const prev = state.season - 1;
        await ensureWinsSeason(prev);
        if (hasWins(prev)) {
          state.winsSeason = prev;
          if ($('winsSeason')) $('winsSeason').value = String(prev);
        }
      }
    } catch (error) {
      console.error(error);
      if (state.view === 'victorias') setStatus(`No se pudieron cargar los datos: ${error.message || error}`);
      return;
    } finally {
      if (state.loadingView === 'victorias') state.loadingView = '';
    }
    if (state.view === 'victorias') {
      buildEditRows();
      render();
    }
  }
}

async function loadAllData() {
  setStatus('Cargando datos…');
  const [trienioRes, anualRes] = await Promise.all([
    supabase.from('uci_team_triennial_rankings').select('*').eq('gender', 'male').order('rank', { ascending: true }),
    supabase.from('uci_team_rankings').select('*').eq('gender', 'male').order('rank', { ascending: true }),
  ]);
  if (trienioRes.error) throw trienioRes.error;
  if (anualRes.error) throw anualRes.error;

  state.trienio = trienioRes.data || [];
  state.anual = anualRes.data || [];
  state.season = Number(state.anual[0]?.seasonYear) || CURRENT_YEAR;
  state.winsSeason = state.season;
  state.updatedAt = new Date().toISOString();
  state.updatedAtManual = false;

  const [metaRes, datesRes] = await Promise.all([
    supabase
      .from('team_seasons')
      .select('teamId,name,category,jerseyUrl,badgeTorsoSides,badgeTorsoCenter,badgeShorts')
      .in('year', [state.season, state.season - 1])
      .order('year', { ascending: true }),
    supabase.rpc('adescenso_points_dates', { p_season: state.season }),
  ]);
  if (metaRes.error) throw metaRes.error;
  if (datesRes.error) throw datesRes.error;

  state.teamMeta = new Map((metaRes.data || []).map((row) => [row.teamId, row]));
  await ensureTeamMeta([
    ...state.trienio.map((row) => row.teamId),
    ...state.anual.map((row) => row.teamId),
  ]);

  state.pointsDates = (datesRes.data || [])[0] || null;
  state.pointsDate = state.pointsDates?.lastDate || '';
  if (state.pointsDate) {
    await loadPoints(state.pointsDate);
    state.lastDayPoints = state.points;
  }
  const movistar = state.trienio.find((row) => /movistar/i.test(row.displayName || ''))
    || state.anual.find((row) => /movistar/i.test(row.displayName || ''));
  if (movistar) state.highlightId = movistar.teamId;

  // Ajustar las etiquetas de las vistas anual y trienal a las temporadas reales.
  const anualTab = document.querySelector('.view-tab[data-view="anual"]');
  if (anualTab) anualTab.textContent = `Ránking anual ${state.season}`;
  const trienioTab = document.querySelector('.view-tab[data-view="trienio"]');
  const start = Number(state.trienio[0]?.cycleStart) || 2026;
  if (trienioTab) trienioTab.textContent = `Trienio ${start}-${start + 2}`;

  state.loaded = true;
}

function hasWins(season) {
  return (state.winsBySeason[season] || []).some((row) => row.entity === 'team' && winsTotal(row).total > 0);
}

function winsTotal(row) {
  const sum = [0, 0, 0];
  for (const counts of Object.values(row.wins || {})) {
    if (!Array.isArray(counts)) continue;
    counts.forEach((count, index) => { sum[index] += Number(count) || 0; });
  }
  return { total: sum[0] + sum[1] + sum[2], gc: sum[0], stages: sum[1], oneDay: sum[2] };
}

async function loadPoints(date) {
  if (!date) return;
  const reqId = ++latestPointsRequest;
  state.pointsError = '';
  if (state.loaded && state.view === 'puntos') setStatus('Cargando puntos…');
  const { data, error } = await supabase.rpc('adescenso_team_points', {
    p_season: state.season, p_from: date, p_to: date,
  });
  if (reqId !== latestPointsRequest) return;
  if (error) {
    console.error(error);
    state.pointsError = 'No se pudieron cargar los puntos de esta fecha.';
    state.points = [];
  } else {
    state.points = data || [];
    await ensureTeamMeta(state.points.map((row) => row.teamId));
    if (reqId !== latestPointsRequest) return;
  }
  state.pointsDate = date;
  if ($('pointsDate')) $('pointsDate').value = date;
  if (state.loaded) {
    buildEditRows();
    render();
  }
}

// ── Transformación de filas ──────────────────────────────────────

function baseRowsTrienio() {
  return state.trienio.map((row, index) => ({
    id: row.teamId,
    teamId: row.teamId,
    name: shortName(row.displayName),
    sub: '',
    value: Number(row.points),
    order: index,
    jerseyUrl: teamJersey(row.teamId, row.jerseyUrl),
    colors: teamColors(row.teamId),
    category: row.teamCategory,
    countryCode: row.countryCode,
    rawName: row.displayName,
  }));
}

function baseRowsAnnual() {
  return state.anual.map((row, index) => ({
    id: row.teamId,
    teamId: row.teamId,
    name: shortName(row.displayName),
    sub: '',
    value: Number(row.points),
    order: index,
    jerseyUrl: teamJersey(row.teamId, row.jerseyUrl),
    colors: teamColors(row.teamId),
    category: row.teamCategory,
    countryCode: row.countryCode,
    rawName: row.displayName,
    previousRank: row.previousRank,
  }));
}

function baseRowsPoints() {
  return state.points.map((row, index) => ({
    id: row.teamId,
    teamId: row.teamId,
    name: shortName(row.displayName),
    sub: '',
    value: Number(row.points),
    order: index,
    jerseyUrl: teamJersey(row.teamId, row.jerseyUrl),
    colors: teamColors(row.teamId),
    category: row.teamCategory,
    countryCode: row.countryCode,
    rawName: row.displayName,
  }));
}

function baseRowsIndividual() {
  return state.riders.map((row, index) => ({
    id: row.riderId,
    teamId: row.teamId,
    name: row.displayName || row.riderId,
    sub: row.teamName || '',
    value: Number(row.points),
    order: index,
    jerseyUrl: teamJersey(row.teamId, row.jerseyUrl),
    colors: teamColors(row.teamId),
    category: '',
    countryCode: row.countryCode,
  }));
}

function movistarTeamId() {
  const row = state.trienio.find((item) => /movistar/i.test(item.displayName || ''))
    || state.anual.find((item) => /movistar/i.test(item.displayName || ''));
  return row?.teamId || '';
}

function rowsLimitFor(view = state.view) {
  return Number(state.rowsLimitByView[view]) || 23;
}

function rowsLimitOptions(view = state.view) {
  return ROWS_LIMIT_OPTIONS_BY_VIEW[view] || DEFAULT_ROWS_LIMIT_OPTIONS;
}

function syncRowsLimitOptions(view = state.view) {
  const select = $('rowsLimit');
  select.replaceChildren();
  for (const value of rowsLimitOptions(view)) {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = String(value);
    if (value === rowsLimitFor(view)) option.selected = true;
    select.append(option);
  }
  select.value = String(rowsLimitFor(view));
}

function baseRowsWins() {
  const rows = (state.winsBySeason[state.winsSeason] || [])
    .filter((row) => row.entity === 'team')
    .map((row) => ({ ...row, ...winsTotal(row) }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || b.gc - a.gc || b.oneDay - a.oneDay || String(a.teamName).localeCompare(String(b.teamName), 'es'));
  const mapped = rows.map((row, index) => ({
    id: row.teamId || row.id,
    teamId: row.teamId || row.id,
    name: shortName(row.teamName),
    sub: '',
    value: row.total,
    order: index,
    jerseyUrl: teamJersey(row.teamId || row.id, null),
    colors: teamColors(row.teamId || row.id),
    category: '',
    countryCode: row.countryCode,
  }));
  if (state.winsMovistar && mapped.length > 0) {
    const movId = movistarTeamId();
    if (movId && !mapped.some((row) => row.teamId === movId)) {
      const source = state.trienio.find((row) => row.teamId === movId)
        || state.anual.find((row) => row.teamId === movId);
      mapped.push({
        id: movId,
        teamId: movId,
        name: shortName(source?.displayName || 'Movistar'),
        sub: '',
        value: 0,
        order: mapped.length,
        jerseyUrl: teamJersey(movId, null),
        colors: teamColors(movId),
        category: '',
        countryCode: source?.countryCode || '',
      });
    }
  }
  return mapped;
}

function baseRowsForView(view) {
  switch (view) {
    case 'trienio': return baseRowsTrienio();
    case 'anual':
    case 'top30': return baseRowsAnnual();
    case 'puntos': return baseRowsPoints();
    case 'individual': return baseRowsIndividual();
    case 'victorias': return baseRowsWins();
    default: return [];
  }
}

function currentKey() {
  if (state.view === 'victorias') return `victorias-${state.winsSeason}`;
  if (state.view === 'puntos') return `puntos-${state.pointsDate}`;
  if (state.view === 'top30') return 'anual';
  return state.view;
}

function applyOverrides(rows, key) {
  const overrides = state.overrides[key] || {};
  return rows.map((row) => (
    Object.prototype.hasOwnProperty.call(overrides, row.id)
      ? { ...row, value: overrides[row.id] }
      : { ...row }
  ));
}

function sortByValue(rows) {
  return rows.slice().sort((a, b) => b.value - a.value || a.order - b.order);
}

function rankRows(rows, { ties = false } = {}) {
  const sorted = sortByValue(rows);
  let sharedRank = 0;
  return sorted.map((row, index) => {
    if (!ties || index === 0 || row.value !== sorted[index - 1].value) sharedRank = index + 1;
    return { ...row, rank: ties ? sharedRank : index + 1 };
  });
}

// Invitación obligatoria a todo el WorldTour (art. 2.1.007 bis): los mejores
// ProTeams del ránking, con todas las pruebas WT, incluidas GV y clásicas.
function isAllWorldTour(row) {
  return row.teamCategory === 'PT' && row.invitationTier === UciRankingTier.ALL_WORLD_TOUR;
}

function annualRowColor(row) {
  if (isAllWorldTour(row)) return RANKING_COLORS.auto;
  if (Number(row.rank) <= 30) return RANKING_COLORS.top30;
  return RANKING_COLORS.out;
}

function computeAnnualRows(key) {
  const rows = applyOverrides(baseRowsAnnual(), key);
  const ranked = rankRows(rows);
  const decorated = decorateUciRanking(ranked.map((row) => ({
    ...row,
    gender: 'male',
    teamCategory: row.category,
    mandatoryInvitations: state.anual[0]?.mandatoryInvitations ?? 4,
  })), 'male');
  return decorated.map((row) => ({
    ...row,
    name: shortName(row.rawName || row.name),
    jerseyUrl: teamJersey(row.id, row.jerseyUrl),
    colors: teamColors(row.id),
    color: annualRowColor(row),
  }));
}

function annualLegend(rows) {
  const items = [];
  if (rows.some(isAllWorldTour)) items.push({ color: RANKING_COLORS.auto, label: 'Invitación a todo el WT' });
  if (rows.some((row) => !isAllWorldTour(row) && Number(row.rank) <= 30)) items.push({ color: RANKING_COLORS.top30, label: 'Top 30' });
  if (rows.some((row) => Number(row.rank) > 30)) items.push({ color: RANKING_COLORS.out, label: 'Fuera del top 30' });
  return items;
}

// ── Construcción del modelo gráfico ──────────────────────────────

function buildModel() {
  const view = state.view;
  const season = state.season;
  const limit = rowsLimitFor(view);
  let subtitle = `Actualizado: ${formatUpdated(state.updatedAt, state.updatedNoTime)}`;
  let fullRows = [];
  let rows = [];
  let legend = [];
  let periodLabel = '';
  let title = '';
  let cutRank = null;
  let cutLabel = '';
  const activeHighlightId = view === 'trienio' ? movistarTeamId() : state.highlightId;
  const leaderAccent = view !== 'anual' && view !== 'top30';

  if (view === 'trienio') {
    const base = baseRowsTrienio();
    const sorted = rankRows(applyOverrides(base, 'trienio'));
    const licencePlaces = Number(state.trienio[0]?.licencePlaces) || 18;
    const cycleStart = Number(state.trienio[0]?.cycleStart) || 2026;
    fullRows = sorted.map((row) => ({
      ...row,
      color: row.rank === 1 ? COLORS.green : row.rank <= licencePlaces ? COLORS.blue : COLORS.red,
    }));
    rows = fullRows.slice(0, limit);
    title = `Ránking UCI ${cycleStart}-${cycleStart + 2}`;
    legend = [
      { color: COLORS.green, label: 'Líder' },
      { color: COLORS.blue, label: `WorldTour (1-${licencePlaces})` },
      { color: COLORS.red, label: `Fuera WT (${licencePlaces + 1}+)` },
    ];
    cutRank = licencePlaces;
    cutLabel = `Corte WorldTour (${licencePlaces}.º)`;
  } else if (view === 'anual') {
    fullRows = computeAnnualRows('anual');
    rows = fullRows.slice(0, limit);
    title = `Ránking UCI ${season}`;
    legend = annualLegend(fullRows);
  } else if (view === 'puntos') {
    const sorted = rankRows(applyOverrides(baseRowsPoints(), currentKey()), { ties: true });
    fullRows = sorted.map((row) => ({
      ...row,
      color: row.rank === 1 ? COLORS.green : COLORS.blue,
    }));
    rows = fullRows.slice(0, limit);
    title = 'Puntos UCI sumados en el día';
    subtitle = formatLongDate(state.pointsDate) || '-';
    legend = [];
  } else if (view === 'individual') {
    const sorted = rankRows(applyOverrides(baseRowsIndividual(), 'individual'), { ties: true });
    fullRows = sorted.map((row) => ({
      ...row,
      color: row.rank === 1 ? COLORS.green : COLORS.blue,
    }));
    rows = fullRows.slice(0, limit);
    title = `Clasificación individual ${season}`;
    legend = [
      { color: COLORS.green, label: 'Líder' },
      { color: COLORS.blue, label: 'Resto' },
    ];
  } else if (view === 'victorias') {
    const sorted = rankRows(applyOverrides(baseRowsWins(), currentKey()), { ties: true });
    fullRows = sorted.map((row) => ({
      ...row,
      color: row.rank === 1 ? COLORS.green : COLORS.blue,
    }));
    rows = fullRows.slice(0, limit);
    if (state.winsMovistar) {
      const movId = movistarTeamId();
      const movRow = fullRows.find((row) => row.id === movId);
      if (movRow && !rows.some((row) => row.id === movId)) rows = [...rows, movRow];
    }
    title = `Victorias por equipo ${state.winsSeason}`;
    legend = [
      { color: COLORS.green, label: 'Líder' },
      { color: COLORS.blue, label: 'Resto' },
    ];
  } else if (view === 'top30') {
    const all = computeAnnualRows('anual');
    fullRows = all;
    const cutoff = 30;
    const minRank = Math.max(1, Math.min(cutoff - 14, all.length - 24));
    rows = all.filter((row) => row.rank >= minRank && row.rank <= cutoff + 10);
    title = 'Pelea por el Top 30';
    legend = annualLegend(fullRows);
    cutRank = all.length >= cutoff ? cutoff : null;
    cutLabel = cutRank ? 'Corte Top 30' : '';
  }

  // El equipo destacado siempre tiene que verse, aunque las filas visibles
  // se hayan recortado por encima de su puesto (Movistar en el trienio o
  // cualquier equipo en el ránking anual). En victorias lo controla su casilla.
  if (view !== 'victorias' && view !== 'top30' && activeHighlightId && !rows.some((row) => row.id === activeHighlightId)) {
    const extra = fullRows.find((row) => row.id === activeHighlightId);
    if (extra) rows = [...rows, extra];
  }

  const displayed = rows.map((row) => ({
    ...row,
    highlight: Boolean(activeHighlightId && activeHighlightId === row.id),
  }));
  const maxVal = displayed.reduce((max, row) => Math.max(max, row.value), 0);
  const axis = maxVal > 0 ? computeAxis(maxVal) : { scale: 1, ticks: [] };

  return {
    view,
    title,
    subtitle,
    legend,
    rows: displayed,
    fullRows,
    periodLabel,
    cutRank,
    cutLabel,
    axis,
    updatedAt: state.updatedAt,
    highlightId: activeHighlightId,
    leaderAccent,
  };
}

function niceStep(raw) {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const fraction = raw / power;
  let nice;
  if (fraction <= 1) nice = 1;
  else if (fraction <= 2) nice = 2;
  else if (fraction <= 2.5) nice = 2.5;
  else if (fraction <= 5) nice = 5;
  else nice = 10;
  return nice * power;
}

function computeAxis(maxVal) {
  const step = niceStep(maxVal / 5);
  const ceiling = step * Math.ceil(maxVal / step);
  const scale = ceiling <= maxVal * 1.15 ? ceiling : maxVal * 1.02;
  const ticks = [];
  for (let value = 0; value <= scale + step * 0.001; value += step) {
    ticks.push(value);
  }
  return { step, scale, ticks };
}

// ── Texto para crónica ───────────────────────────────────────────

function dayPointsMap() {
  return new Map((state.lastDayPoints || []).map((row) => [row.teamId, Number(row.points) || 0]));
}

const X_SINGLE_WEIGHT_RANGES = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
const xSegmenter = typeof Intl !== 'undefined' && Intl.Segmenter
  ? new Intl.Segmenter('es', { granularity: 'grapheme' })
  : null;

function xGraphemes(text) {
  const value = String(text ?? '');
  if (xSegmenter) return Array.from(xSegmenter.segment(value), (part) => part.segment);
  return Array.from(value);
}

// Peso de un grafema según twitter-text v3 (configuración de X): cada
// emoji (banderas, secuencias ZWJ, tono de piel, VS16, keycap) cuenta 2;
// el resto, por puntos de código dentro de los rangos de peso 1.
function xGraphemeWeight(grapheme) {
  // © y ® solo son emoji si llevan selector de presentación (U+FE0F).
  if (grapheme === '\u00a9' || grapheme === '\u00ae') return 1;
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(grapheme)) return 2;
  let weight = 0;
  for (const char of grapheme) {
    const codePoint = char.codePointAt(0);
    const single = X_SINGLE_WEIGHT_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);
    weight += single ? 1 : 2;
  }
  return weight;
}

function xWeightedLength(text) {
  const normalized = String(text ?? '').normalize('NFC');
  let total = 0;
  for (const part of normalized.split(/(https?:\/\/[^\s]+)/gi)) {
    if (/^https?:\/\//i.test(part)) {
      total += 23;
      continue;
    }
    for (const grapheme of xGraphemes(part)) total += xGraphemeWeight(grapheme);
  }
  return total;
}

function trimToXLength(text, max = 280) {
  const normalized = String(text ?? '').normalize('NFC');
  if (xWeightedLength(normalized) <= max) return normalized;
  const ellipsis = '…';
  const budget = max - xWeightedLength(ellipsis);
  let output = '';
  let length = 0;
  let full = false;
  for (const part of normalized.split(/(https?:\/\/[^\s]+)/gi)) {
    if (full) break;
    if (/^https?:\/\//i.test(part)) {
      if (length + 23 > budget) { full = true; break; }
      output += part;
      length += 23;
      continue;
    }
    for (const grapheme of xGraphemes(part)) {
      const weight = xGraphemeWeight(grapheme);
      if (length + weight > budget) { full = true; break; }
      output += grapheme;
      length += weight;
    }
  }
  output = output.replace(/[\s\n]+$/u, '');
  return `${output}${ellipsis}`;
}

function firstFitting(candidates, fallback) {
  for (const candidate of candidates) {
    if (xWeightedLength(candidate) <= 280) return candidate;
  }
  return trimToXLength(fallback ?? candidates[candidates.length - 1] ?? '', 280);
}

function tweetRowLine(row, { withTeam = false, arrow = false } = {}) {
  const flag = flagEmoji(row.countryCode);
  let name = tweetName(row);
  if (withTeam && row.sub) name += ` (${tweetTeamName(row.sub)})`;
  let suffix = '';
  if (arrow && row.previousRank && Number(row.previousRank) !== row.rank) {
    suffix = Number(row.previousRank) > row.rank ? ' ⬆️' : ' ⬇️';
  }
  return `${row.rank}° ${flag ? `${flag} ` : ''}${name}: ${tweetNumber(row.value)}${suffix}`;
}

function signedPoints(value) {
  const number = Math.round(Number(value) || 0);
  return number > 0 ? `+${number}` : String(number);
}

function buildTop30Text(model) {
  const rows = model.fullRows;
  if (!rows.length) return 'Sin datos para esta selección.';
  const cutoff = 30;
  const maxRank = rows[rows.length - 1].rank;
  const day = dayPointsMap();
  const rowLine = (row) => {
    const gained = day.get(row.id) || 0;
    const flag = flagEmoji(row.countryCode);
    let line = `${row.rank}° ${flag ? `${flag} ` : ''}${tweetName(row)}: ${tweetNumber(row.value)} (${signedPoints(gained)})`;
    if (row.previousRank && Number(row.previousRank) !== row.rank) {
      line += Number(row.previousRank) > row.rank ? ' ⬆️' : ' ⬇️';
    }
    return line;
  };
  const variant = (start, end) => {
    const lines = [`⚔️ Pelea por el top 30 de ${state.season} ⚔️`, ''];
    for (const row of rows) {
      if (row.rank < start || row.rank > end) continue;
      lines.push(rowLine(row));
      if (row.rank === cutoff) lines.push('🚨');
    }
    return lines.join('\n');
  };
  const variants = [
    variant(Math.max(1, cutoff - 3), Math.min(maxRank, cutoff + 2)),
    variant(Math.max(1, cutoff - 2), Math.min(maxRank, cutoff + 2)),
    variant(Math.max(1, cutoff - 2), Math.min(maxRank, cutoff + 1)),
    variant(Math.max(1, cutoff - 1), Math.min(maxRank, cutoff + 1)),
    variant(cutoff, Math.min(maxRank, cutoff + 1)),
    variant(cutoff, cutoff),
  ];
  return firstFitting(variants, variants[variants.length - 1]);
}

function buildWinsText(model) {
  const rows = model.fullRows;
  if (!rows.length) return 'Sin datos para esta selección.';
  const movId = movistarTeamId();
  const mov = rows.find((row) => row.id === movId) || null;
  const variants = [];
  for (let count = Math.min(8, rows.length); count >= 1; count -= 1) {
    const top = rows.slice(0, count);
    const lines = [`Ranking victorias ${state.winsSeason}`, ...top.map((row) => tweetRowLine(row))];
    if (mov && !top.some((row) => row.id === mov.id)) {
      lines.push('-');
      lines.push(tweetRowLine(mov));
    }
    variants.push(lines.join('\n'));
  }
  return firstFitting(variants, variants[variants.length - 1]);
}

// Lista numerada como las publica @ADescenso: título, línea en blanco y tantas
// filas como quepan en un tuit (≤ 280 con el peso de X).
function buildRankedListText(title, rows, { withTeam = false, arrow = false } = {}) {
  const max = 280;
  const header = `${title}\n\n`;
  let text = header;
  let lines = 0;
  for (const row of rows) {
    const line = tweetRowLine(row, { withTeam, arrow });
    const candidate = `${text}${lines ? '\n' : ''}${line}`;
    if (xWeightedLength(candidate) > max) break;
    text = candidate;
    lines += 1;
  }
  if (lines) return text;
  const first = rows[0] ? tweetRowLine(rows[0], { withTeam, arrow }) : '';
  return trimToXLength(`${header}${first}`, max);
}

function buildAnnualText(rows) {
  const title = `Clasificación ${state.season}`;
  const mov = rows.find((row) => row.id === movistarTeamId()) || null;
  if (!mov || Number(mov.value) <= 0) return buildRankedListText(title, rows, { arrow: true });
  const header = `${title}\n\n`;
  // Filas que quepan en 280; si Movistar queda fuera de ellas, se añade al
  // final tras un guion como en Victorias.
  for (let count = rows.length; count >= 1; count -= 1) {
    const top = rows.slice(0, count);
    const lines = top.map((row) => tweetRowLine(row, { arrow: true }));
    if (!top.some((row) => row.id === mov.id)) lines.push('-', tweetRowLine(mov, { arrow: true }));
    const text = `${header}${lines.join('\n')}`;
    if (xWeightedLength(text) <= 280) return text;
  }
  return buildRankedListText(title, rows, { arrow: true });
}

function buildText(model) {
  if (!model.fullRows.length) return 'Sin datos para esta selección.';
  if (model.view === 'top30') return buildTop30Text(model);
  if (model.view === 'victorias') return buildWinsText(model);
  if (model.view === 'puntos') {
    const header = state.pointsDate && state.pointsDate === todayMadridDate()
      ? 'Equipos que más han sumado hoy:'
      : `Equipos que más han sumado (${formatShortDate(state.pointsDate)}):`;
    return buildRankedListText(header, model.fullRows);
  }
  if (model.view === 'individual') {
    return buildRankedListText(`Clasificación individual ${state.season}`, model.fullRows, { withTeam: true, arrow: true });
  }
  if (model.view === 'anual') return buildAnnualText(model.fullRows);

  // Trienio: réplica del primer tuit del hilo diario de @ADescenso, centrado
  // en Movistar (distancia al descenso/salvación, liderato y puntos).
  const rows = model.fullRows;
  const cycleStart = Number(state.trienio[0]?.cycleStart) || 2026;
  const cutoff = Number(state.trienio[0]?.licencePlaces) || 18;
  const viewLabel = `Clasificación ${String(cycleStart).slice(-2)}-${String(cycleStart + 2).slice(-2)}`;
  const target = rows.find((row) => row.id === movistarTeamId())
    || rows.find((row) => /movistar/i.test(row.rawName || row.name || ''))
    || model.rows[0] || rows[0];
  if (!target) return 'Sin datos para esta selección.';
  const index = Math.max(0, rows.findIndex((row) => row.id === target.id));
  const summary = [];
  const inside = target.rank <= cutoff;
  const boundary = rows.find((row) => row.rank === (inside ? cutoff + 1 : cutoff));
  if (boundary) {
    const margin = target.value - boundary.value;
    const day = dayPointsMap();
    const delta = (day.get(target.id) || 0) - (day.get(boundary.id) || 0);
    const deltaText = delta === 0 ? '(-)' : `(${delta > 0 ? '+' : ''}${tweetNumber(delta)} pt)`;
    const label = inside ? 'Del descenso?' : 'De la salvación?';
    summary.push(`🙈 ${label} ${margin > 0 ? '+' : ''}${tweetNumber(margin)} ${deltaText}`);
  }
  summary.push(target.rank === 1
    ? '🤩 Del liderato? 0'
    : `🤩 Del liderato? ${tweetNumber(target.value - rows[0].value)}`);
  summary.push(`💰 Puntos totales: ${tweetNumber(target.value)}`);
  summary.push(`📊 Puntos sumados hoy: ${signedPoints(dayPointsMap().get(target.id) || 0)}`);

  const body = ({ contextCount, includeCutoff, includeLeader }) => {
    const lines = ['', viewLabel, ''];
    const contextRows = [];
    if (includeLeader) {
      lines.push(tweetRowLine(rows[0]));
      if (index === 0) {
        if (contextCount > 1) contextRows.push(...rows.slice(1, contextCount));
      } else {
        let start = Math.max(1, index - Math.floor((contextCount - 1) / 2));
        let end = Math.min(rows.length, start + contextCount);
        if (end - start < contextCount) start = Math.max(1, end - contextCount);
        contextRows.push(...rows.slice(start, end));
      }
    } else {
      lines.push(tweetRowLine(target, { arrow: true }));
    }
    const cutoffRow = includeCutoff ? rows.find((row) => row.rank === cutoff + 1) : null;
    if (contextRows.length) {
      lines.push('-');
      let marked = false;
      for (const row of contextRows) {
        if (cutoffRow && row.id === cutoffRow.id) {
          lines.push('🚨');
          marked = true;
        }
        lines.push(tweetRowLine(row, { arrow: true }));
      }
      if (cutoffRow && !marked) {
        lines.push('-');
        lines.push('🚨');
        lines.push(tweetRowLine(cutoffRow, { arrow: true }));
      }
    } else if (cutoffRow) {
      lines.push('-');
      lines.push('🚨');
      lines.push(tweetRowLine(cutoffRow, { arrow: true }));
    }
    return lines;
  };

  const variants = [];
  for (const contextCount of [3, 2, 1]) {
    for (const includeCutoff of [true, false]) {
      variants.push([...summary, ...body({ contextCount, includeCutoff, includeLeader: true })].join('\n'));
    }
  }
  variants.push([...summary, ...body({ contextCount: 1, includeCutoff: false, includeLeader: false })].join('\n'));
  return firstFitting(variants, variants[variants.length - 1]);
}

// ── Render del canvas ────────────────────────────────────────────

const canvas = $('canvas');
const context = canvas.getContext('2d');
const loadedImages = new Map();
const imagePromises = new Map();
const failedImageTimes = new Map();
const IMAGE_RETRY_MS = 30000;
let renderQueued = false;

function loadImage(url, { force = false } = {}) {
  if (!url) return Promise.resolve(null);
  if (loadedImages.has(url)) return Promise.resolve(loadedImages.get(url));
  const failedAt = failedImageTimes.get(url);
  if (!force && failedAt && Date.now() - failedAt < IMAGE_RETRY_MS) {
    return Promise.resolve(null);
  }
  if (imagePromises.has(url)) return imagePromises.get(url);
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      failedImageTimes.delete(url);
      imagePromises.delete(url);
      loadedImages.set(url, img);
      resolve(img);
      scheduleRender();
    };
    img.onerror = () => {
      failedImageTimes.set(url, Date.now());
      imagePromises.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  imagePromises.set(url, promise);
  return promise;
}

function roundRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function drawMark(context, x, y, size) {
  const unit = size / 120;
  context.fillStyle = COLORS.blue;
  roundRect(context, x, y, size, size, 15 * unit);
  context.fill();
  context.fillStyle = '#ffffff';
  const gx = x + (15 - 111 * 0.5) * unit;
  const gy = y + (15 - 74 * 0.5) * unit;
  roundRect(context, gx + 111 * 0.5 * unit, gy + 74 * 0.5 * unit, 6 * 0.5 * unit, 180 * 0.5 * unit, 3 * 0.5 * unit);
  context.fill();
  const bars = [
    [80, 120, 23],
    [117, 90, 23],
    [153, 147, 23.5],
    [189, 180, 23.5],
    [225, 59, 23.5],
  ];
  for (const [by, bw, bh] of bars) {
    roundRect(context, gx + 111 * 0.5 * unit, gy + by * 0.5 * unit, bw * 0.5 * unit, bh * 0.5 * unit, 2.5 * 0.5 * unit);
    context.fill();
  }
}

function fitText(context, text, maxWidth) {
  if (context.measureText(text).width <= maxWidth) return text;
  let result = String(text);
  while (result.length > 1 && context.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result.trimEnd()}…`;
}

function drawFittedText(context, text, x, y, maxWidth, weight, size, color, { align = 'left', minSize = 28 } = {}) {
  let current = size;
  context.font = `${weight} ${current}px ${FONT_STACK}`;
  while (context.measureText(text).width > maxWidth && current > minSize) {
    current -= 2;
    context.font = `${weight} ${current}px ${FONT_STACK}`;
  }
  const finalText = fitText(context, text, maxWidth);
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = 'alphabetic';
  context.fillText(finalText, x, y);
  return current;
}

function jerseySilhouette(context, x, y, size) {
  const point = (px, py) => [x + px * size, y + py * size];
  context.beginPath();
  context.moveTo(...point(0.37, 0.055));
  context.quadraticCurveTo(...point(0.5, 0.145), ...point(0.63, 0.055));
  context.quadraticCurveTo(...point(0.75, 0.075), ...point(0.86, 0.17));
  context.lineTo(...point(0.955, 0.325));
  context.quadraticCurveTo(...point(0.98, 0.385), ...point(0.915, 0.425));
  context.lineTo(...point(0.785, 0.49));
  context.quadraticCurveTo(...point(0.76, 0.74), ...point(0.74, 0.945));
  context.quadraticCurveTo(...point(0.5, 1.0), ...point(0.26, 0.945));
  context.quadraticCurveTo(...point(0.24, 0.74), ...point(0.215, 0.49));
  context.lineTo(...point(0.085, 0.425));
  context.quadraticCurveTo(...point(0.02, 0.385), ...point(0.045, 0.325));
  context.lineTo(...point(0.14, 0.17));
  context.quadraticCurveTo(...point(0.25, 0.075), ...point(0.37, 0.055));
  context.closePath();
}

function jerseyColors(row) {
  const fallback = fallbackJerseyColors(row.id || row.name || row.rawName);
  const colors = (row.colors && row.colors.length ? row.colors : []).map((value) => String(value || '').trim());
  if (colors.length < 3 || colors.some((value) => !/^#[0-9a-f]{3,8}$/i.test(value))) return fallback;
  const luminance = (hex) => {
    let value = hex.replace('#', '');
    if (value.length === 3) value = [...value].map((char) => char + char).join('');
    const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const [side, center, shorts] = colors;
  const sideLum = luminance(side);
  const centerLum = luminance(center);
  if (Math.max(sideLum, centerLum, luminance(shorts)) - Math.min(sideLum, centerLum, luminance(shorts)) < 0.035) {
    return sideLum > 0.7 ? fallback : colors;
  }
  if (sideLum > 0.87 && centerLum > 0.87) {
    if (luminance(shorts) > 0.82) return fallback;
    return [shorts, center, shorts];
  }
  return colors;
}

function drawJersey(context, row, x, y, size) {
  const img = row.jerseyUrl ? loadedImages.get(row.jerseyUrl) : null;
  if (img && img.naturalWidth) {
    const ratio = Math.min(size / img.naturalWidth, size / img.naturalHeight);
    const width = img.naturalWidth * ratio;
    const height = img.naturalHeight * ratio;
    context.drawImage(img, x + (size - width) / 2, y + (size - height) / 2, width, height);
    return;
  }
  if (row.jerseyUrl && !loadedImages.has(row.jerseyUrl)) loadImage(row.jerseyUrl);
  // Maillot de reserva estilizado con los colores del equipo cuando no hay imagen.
  const [side, center, shorts] = jerseyColors(row);
  const jx = x + size * 0.02;
  const jy = y + size * 0.02;
  const js = size * 0.96;
  context.save();
  jerseySilhouette(context, jx, jy, js);
  context.clip();
  context.fillStyle = side || '#e8ecf2';
  context.fillRect(jx, jy, js, js);
  context.fillStyle = center || '#dfe5ee';
  context.fillRect(jx + js * 0.32, jy, js * 0.36, js);
  context.fillStyle = shorts || '#f5f7fa';
  context.fillRect(jx, jy + js * 0.76, js, js * 0.24);
  // Costuras de las mangas y línea de cierre.
  context.strokeStyle = 'rgba(15, 24, 41, 0.18)';
  context.lineWidth = Math.max(1.2, size * 0.018);
  context.beginPath();
  context.moveTo(jx + js * 0.23, jy + js * 0.46);
  context.lineTo(jx + js * 0.24, jy + js * 0.16);
  context.moveTo(jx + js * 0.77, jy + js * 0.46);
  context.lineTo(jx + js * 0.76, jy + js * 0.16);
  context.moveTo(jx + js * 0.5, jy + js * 0.12);
  context.lineTo(jx + js * 0.5, jy + js * 0.75);
  context.stroke();
  context.restore();
  context.strokeStyle = 'rgba(15, 24, 41, 0.18)';
  context.lineWidth = Math.max(1.5, size * 0.022);
  jerseySilhouette(context, jx, jy, js);
  context.stroke();
  // Cuello.
  context.strokeStyle = 'rgba(15, 24, 41, 0.28)';
  context.lineWidth = Math.max(2, size * 0.03);
  context.beginPath();
  context.moveTo(jx + js * 0.37, jy + js * 0.075);
  context.quadraticCurveTo(jx + js * 0.5, jy + js * 0.165, jx + js * 0.63, jy + js * 0.075);
  context.stroke();
}

function legendRowWidth(context, items, size) {
  context.font = `500 ${size}px ${FONT_STACK}`;
  const swatch = Math.round(size * 0.76);
  return items.reduce((width, item, index) => (
    width + swatch + 12 + context.measureText(item.label).width + (index < items.length - 1 ? 34 : 0)
  ), 0);
}

function drawLegendRow(context, items, x, baseline, size) {
  context.font = `500 ${size}px ${FONT_STACK}`;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  const swatch = Math.round(size * 0.76);
  let cursor = x;
  for (const item of items) {
    context.fillStyle = item.color;
    roundRect(context, cursor, baseline - swatch, swatch, swatch, 3);
    context.fill();
    context.fillStyle = '#2a3342';
    context.fillText(item.label, cursor + swatch + 12, baseline);
    cursor += swatch + 12 + context.measureText(item.label).width + 34;
  }
}

function drawLegend(context, items, baseline) {
  const maxWidth = BAR_START - 64 - 24;
  let size = 34;
  while (size > 24 && legendRowWidth(context, items, size) > maxWidth) size -= 2;
  if (legendRowWidth(context, items, size) <= maxWidth) {
    drawLegendRow(context, items, 64, baseline, size);
    return;
  }
  size = 30;
  const lines = [[]];
  let used = 0;
  for (const item of items) {
    context.font = `500 ${size}px ${FONT_STACK}`;
    const itemWidth = Math.round(size * 0.76) + 12 + context.measureText(item.label).width;
    const gap = lines[lines.length - 1].length ? 34 : 0;
    if (lines[lines.length - 1].length && used + gap + itemWidth > maxWidth) {
      lines.push([]);
      used = 0;
    }
    used += (lines[lines.length - 1].length ? 34 : 0) + itemWidth;
    lines[lines.length - 1].push(item);
  }
  const firstBaseline = baseline - 44 * (lines.length - 1);
  lines.forEach((line, index) => drawLegendRow(context, line, 64, firstBaseline + index * 44, size));
}

function drawLegendAndAxis(context, model) {
  const baseline = 332;
  if (model.periodLabel) {
    drawFittedText(context, model.periodLabel, 64, baseline, BAR_START - 64 - 26, 500, 34, COLORS.muted, { minSize: 24 });
  }
  if (model.legend && model.legend.length) {
    drawLegend(context, model.legend, baseline);
  }
  // Etiquetas del eje de puntos.
  if (model.axis && model.axis.ticks.length && model.rows.length) {
    context.font = `400 34px ${FONT_STACK}`;
    context.fillStyle = COLORS.muted;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    for (const tick of model.axis.ticks) {
      const x = BAR_START + (tick / model.axis.scale) * BAR_MAX_W;
      const label = formatNumber(tick);
      const half = context.measureText(label).width / 2;
      const clamped = Math.max(BAR_START, Math.min(W - 40 - half, x));
      context.fillText(label, clamped, baseline);
    }
  }
  context.fillStyle = COLORS.line;
  context.fillRect(64, 356, W - 128, 2);
}

function drawCutLine(context, y, label) {
  if (!label) return;
  context.font = `600 30px ${FONT_STACK}`;
  const labelWidth = context.measureText(label).width;
  context.fillStyle = COLORS.red;
  context.textAlign = 'right';
  context.textBaseline = 'alphabetic';
  context.fillText(label, W - 64, y + 10);
  const lineEnd = W - 64 - labelWidth - 26;
  context.strokeStyle = COLORS.red;
  context.lineWidth = 3;
  context.setLineDash([12, 8]);
  context.beginPath();
  context.moveTo(64, y);
  context.lineTo(Math.max(200, lineEnd), y);
  context.stroke();
  context.setLineDash([]);
}

function drawFooter(context) {
  const baseline = 2622;
  const labelText = 'Datos: ';
  const urlText = 'calendariociclismo.app';
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.font = `400 32px ${FONT_STACK}`;
  const labelWidth = context.measureText(labelText).width;
  context.font = `700 32px ${FONT_STACK}`;
  const urlWidth = context.measureText(urlText).width;
  const textWidth = labelWidth + urlWidth;
  const iconHeight = 38;
  const iconWidth = iconHeight * (62 / 32);
  const gap = 12;
  const rightEdge = W - 64;
  const textX = rightEdge - textWidth;
  const iconX = textX - gap - iconWidth;
  const img = loadedImages.get(CC_CHAPA_URL);
  if (img && img.naturalWidth) {
    context.drawImage(img, iconX, baseline - iconHeight + 8, iconWidth, iconHeight);
  } else {
    if (!loadedImages.has(CC_CHAPA_URL)) loadImage(CC_CHAPA_URL);
    context.fillStyle = '#1769e0';
    roundRect(context, iconX, baseline - iconHeight + 8, iconWidth, iconHeight, iconHeight * 0.22);
    context.fill();
    context.fillStyle = '#ffffff';
    roundRect(context, iconX + iconWidth * 0.2, baseline - iconHeight * 0.62, iconWidth * 0.6, iconHeight * 0.35, 2);
    context.fill();
  }
  context.fillStyle = '#1b4d8f';
  context.font = `400 32px ${FONT_STACK}`;
  context.fillText(labelText, textX, baseline);
  context.font = `700 32px ${FONT_STACK}`;
  context.fillText(urlText, textX + labelWidth, baseline);
}

function computeRowLayout(count) {
  const areaTop = 380;
  const areaBottom = 2560;
  const naturalSlot = (areaBottom - areaTop) / Math.max(1, count);
  const scale = Math.max(0.74, Math.min(1.5, naturalSlot / 94.8));
  const jerseySize = Math.min(138, Math.max(58, Math.round(86 * scale)));
  const barHeight = Math.min(100, Math.max(38, Math.round(60 * scale)));
  const nameSize = Math.min(68, Math.max(30, Math.round(46 * scale)));
  const rankSize = Math.min(78, Math.max(32, Math.round(52 * scale)));
  const valueSize = Math.min(72, Math.max(30, Math.round(48 * scale)));
  const contentHeight = Math.max(jerseySize, barHeight, Math.round(nameSize * 1.2));
  const maxPitch = contentHeight * 1.55;
  const pitch = count > 1 ? Math.min(naturalSlot, maxPitch) : 0;
  const blockHeight = contentHeight + pitch * Math.max(0, count - 1);
  const topCenter = areaTop + Math.max(0, (areaBottom - areaTop - blockHeight) / 2) + contentHeight / 2;
  return { jerseySize, barHeight, nameSize, rankSize, valueSize, topCenter, pitch };
}

// Texto con tracking manual para ocupar exactamente `targetWidth` (el ancho
// de las letras de ADESCENSO en la cabecera).
function drawTrackedText(context, text, x, baseline, targetWidth, weight, size, color) {
  context.font = `${weight} ${size}px ${FONT_STACK}`;
  context.fillStyle = color;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  const chars = [...text];
  const advances = chars.map((char) => context.measureText(char).width);
  const natural = context.measureText(text).width;
  const gap = chars.length > 1 ? (targetWidth - natural) / (chars.length - 1) : 0;
  let cursor = x;
  chars.forEach((char, index) => {
    context.fillText(char, cursor, baseline);
    cursor += advances[index] + gap;
  });
}

function drawGraphic(model) {
  context.clearRect(0, 0, W, H);
  context.fillStyle = COLORS.white;
  context.fillRect(0, 0, W, H);

  // Franja superior.
  context.fillStyle = COLORS.blue;
  context.fillRect(0, 0, W, 14);

  // Cabecera.
  drawFittedText(context, model.title, 64, 148, 1540, 700, 112, COLORS.ink, { minSize: 76 });
  context.fillStyle = COLORS.muted;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.font = `400 42px ${FONT_STACK}`;
  context.fillText(fitText(context, model.subtitle, 1500), 64, 216);
  const iconImg = loadedImages.get(ADESCENSO_ICON_URL);
  if (iconImg && iconImg.naturalWidth) {
    context.drawImage(iconImg, 1656, 86, 120, 120);
  } else {
    if (!loadedImages.has(ADESCENSO_ICON_URL)) loadImage(ADESCENSO_ICON_URL);
    drawMark(context, 1656, 86, 120);
  }
  const wordmarkImg = loadedImages.get(ADESCENSO_WORDMARK_URL);
  if (wordmarkImg && wordmarkImg.naturalWidth) {
    const wordmarkWidth = 295;
    const wordmarkHeight = wordmarkWidth * (wordmarkImg.naturalHeight / wordmarkImg.naturalWidth);
    context.drawImage(wordmarkImg, 1801, 90, wordmarkWidth, wordmarkHeight);
  } else {
    if (!loadedImages.has(ADESCENSO_WORDMARK_URL)) loadImage(ADESCENSO_WORDMARK_URL);
    context.font = `700 56px ${FONT_STACK}`;
    context.fillStyle = COLORS.blue;
    context.fillText('ADESCENSO', 1801, 138);
    context.font = `600 20px ${FONT_STACK}`;
    context.fillText('CICLISMO AL DÍA', 1801, 164);
  }
  drawTrackedText(context, '@ADescenso', 1801, 194, 295, 700, 46, '#1f4e8c');

  drawLegendAndAxis(context, model);

  const rows = model.rows;
  if (!rows.length) {
    context.font = `500 48px ${FONT_STACK}`;
    context.fillStyle = COLORS.muted;
    context.textAlign = 'center';
    const emptyText = state.loadingView === model.view ? 'Cargando datos…' : 'Sin datos para esta selección';
    context.fillText(emptyText, W / 2, 900);
    drawFooter(context);
    return;
  }

  const count = rows.length;
  const layout = computeRowLayout(count);
  const { pitch, barHeight, nameSize, rankSize, valueSize, jerseySize } = layout;
  const nameX = Math.max(282, Math.round(176 + jerseySize + 18));
  const nameMaxWidth = BAR_START - nameX - 34;

  for (let index = 0; index < count; index += 1) {
    const row = rows[index];
    const centerY = layout.topCenter + index * pitch;

    if (row.highlight) {
      context.fillStyle = COLORS.highlightBg;
      roundRect(context, 42, centerY - pitch * 0.46, W - 84, pitch * 0.92, 14);
      context.fill();
    }

    context.font = `700 ${rankSize}px ${FONT_STACK}`;
    context.fillStyle = row.rank === 1 && model.leaderAccent ? COLORS.green : COLORS.muted;
    context.textAlign = 'right';
    context.textBaseline = 'alphabetic';
    context.fillText(String(row.rank), 150, centerY + rankSize * 0.34);

    drawJersey(context, row, 176, centerY - jerseySize / 2, jerseySize);

    if (row.sub) {
      const nameBaseline = centerY - nameSize * 0.08;
      drawFittedText(context, row.name, nameX, nameBaseline, nameMaxWidth, 700, nameSize, row.highlight ? COLORS.highlightText : COLORS.ink, { minSize: 18 });
      drawFittedText(context, row.sub, nameX, nameBaseline + Math.round(nameSize * 0.72), nameMaxWidth, 400, Math.max(18, Math.round(nameSize * 0.55)), COLORS.muted, { minSize: 13 });
    } else {
      drawFittedText(context, row.name, nameX, centerY + nameSize * 0.34, nameMaxWidth, 700, nameSize, row.highlight ? COLORS.highlightText : COLORS.ink, { minSize: 18 });
    }

    const barWidth = row.value > 0 ? Math.max(4, (row.value / model.axis.scale) * BAR_MAX_W) : 0;
    if (barWidth > 0) {
      context.fillStyle = row.color;
      roundRect(context, BAR_START, centerY - barHeight / 2, barWidth, barHeight, 3);
      context.fill();
    }

    const label = formatNumber(row.value);
    context.font = `700 ${valueSize}px ${FONT_STACK}`;
    context.fillStyle = row.color;
    context.textAlign = 'left';
    const labelWidth = context.measureText(label).width;
    let labelX = barWidth > 0 ? BAR_START + barWidth + 18 : BAR_START;
    if (labelX + labelWidth > W - 64) labelX = Math.max(BAR_START + 12, W - 64 - labelWidth);
    context.fillText(label, labelX, centerY + valueSize * 0.34);

    if (model.cutRank && row.rank === model.cutRank && index < count - 1) {
      drawCutLine(context, centerY + pitch / 2, model.cutLabel);
    }
  }

  drawFooter(context);
}

function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function syncUpdatedAtInput() {
  $('updatedAtInput').value = toDateTimeInput(state.updatedAt);
}

function syncTweetText(model) {
  const text = buildText(model);
  const length = xWeightedLength(text);
  $('textBlock').textContent = text;
  const counter = $('textLength');
  if (counter) {
    counter.textContent = `${length}/280`;
    counter.classList.toggle('is-over', length > 280);
  }
  return { text, length };
}

function render() {
  if (!state.loaded) return;
  const model = buildModel();
  const hasRows = model.rows.length > 0;
  $('downloadPng').disabled = state.downloading || !hasRows;
  $('downloadJpg').disabled = state.downloading || !hasRows;
  $('copyText').disabled = !hasRows;
  syncTweetText(model);
  $('previewTitle').textContent = model.title;
  updateHighlightOptions(model);
  drawGraphic(model);
  if (state.view === 'puntos' && state.pointsError) {
    setStatus(state.pointsError);
  } else if (state.loadingView === state.view) {
    setStatus('Cargando datos…');
  } else if (!state.downloading) {
    setStatus('');
  }
}

// ── Controles ────────────────────────────────────────────────────

function buildViewTabs() {
  const container = $('viewTabs');
  container.replaceChildren();
  for (const view of VIEWS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'view-tab';
    button.dataset.view = view.id;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(view.id === state.view));
    button.textContent = view.label;
    button.addEventListener('click', () => setView(view.id));
    container.append(button);
  }
}

function setView(viewId) {
  state.view = viewId;
  document.querySelectorAll('.view-tab').forEach((tab) => {
    tab.setAttribute('aria-selected', String(tab.dataset.view === viewId));
  });
  $('pointsControls').hidden = viewId !== 'puntos';
  $('winsControls').hidden = viewId !== 'victorias';
  $('limitField').hidden = viewId === 'top30';
  $('updatedGroup').hidden = viewId === 'puntos';
  syncRowsLimitOptions(viewId);
  if (viewId === 'puntos') $('pointsDate').value = state.pointsDate;
  $('winsMovistar').checked = state.winsMovistar;
  ensureViewData(viewId);
  buildEditRows();
  render();
}

function populateWinsSeasonSelect() {
  const select = $('winsSeason');
  select.replaceChildren();
  for (const season of [state.season, state.season - 1]) {
    const option = document.createElement('option');
    option.value = String(season);
    option.textContent = String(season);
    select.append(option);
  }
  select.value = String(state.winsSeason);
}

function updateHighlightOptions(model) {
  const select = $('highlightSelect');
  const isTrienio = model.view === 'trienio';
  $('highlightField').hidden = isTrienio;
  const current = isTrienio ? movistarTeamId() : state.highlightId;
  const rows = model.view === 'top30' ? model.rows : model.fullRows;
  const list = (rows || []).slice();
  const signature = `${model.view}:${list.map((row) => `${row.id}:${row.rank}:${row.name}`).join('|')}`;
  if (signature !== state.lastHighlightSignature) {
    state.lastHighlightSignature = signature;
    select.replaceChildren();
    const none = document.createElement('option');
    none.value = '';
    none.textContent = 'Sin destacar';
    select.append(none);
    for (const row of list) {
      const option = document.createElement('option');
      option.value = row.id;
      option.textContent = `${row.rank}.º ${row.name}`;
      select.append(option);
    }
  }
  const exists = list.some((row) => row.id === current);
  select.value = exists ? current : '';
}

function buildEditRows() {
  const container = $('editRows');
  container.replaceChildren();
  if (!state.loaded) return;
  const base = baseRowsForView(state.view);
  const key = currentKey();
  const overrides = state.overrides[key] || {};
  if (!base.length) {
    const empty = document.createElement('p');
    empty.className = 'edit-empty';
    empty.textContent = state.loadingView === state.view ? 'Cargando datos…' : 'Sin datos.';
    container.append(empty);
    return;
  }
  const sortedBase = state.view === 'anual' || state.view === 'top30'
    ? base.slice().sort((a, b) => a.order - b.order)
    : base.slice().sort((a, b) => b.value - a.value || a.order - b.order);
  for (const row of sortedBase) {
    const label = document.createElement('label');
    label.className = 'edit-row';
    const name = document.createElement('span');
    name.textContent = row.name;
    name.title = row.name;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = state.view === 'victorias' ? '1' : '0.01';
    input.dataset.id = row.id;
    input.value = Object.prototype.hasOwnProperty.call(overrides, row.id) ? overrides[row.id] : row.value;
    input.setAttribute('aria-label', `Cifra de ${row.name}`);
    input.addEventListener('input', () => {
      const raw = input.value.trim();
      const next = raw === '' ? NaN : Number(raw);
      if (!Number.isFinite(next)) {
        delete (state.overrides[key] || {})[row.id];
      } else {
        state.overrides[key] = state.overrides[key] || {};
        state.overrides[key][row.id] = next;
      }
      render();
    });
    label.append(name, input);
    container.append(label);
  }
}

function wireControls() {
  $('pointsDate').addEventListener('change', () => {
    const value = $('pointsDate').value;
    if (value) loadPoints(value);
  });
  $('winsSeason').addEventListener('change', async () => {
    const nextSeason = Number($('winsSeason').value) || state.season;
    state.winsSeason = nextSeason;
    if (!state.winsBySeason[nextSeason]) {
      state.loadingView = 'victorias';
      buildEditRows();
      render();
      try {
        await ensureWinsSeason(nextSeason);
      } catch (error) {
        console.error(error);
        if (state.view === 'victorias' && state.winsSeason === nextSeason) {
          setStatus(`No se pudieron cargar los datos: ${error.message || error}`);
        }
        return;
      } finally {
        if (state.loadingView === 'victorias') state.loadingView = '';
      }
    }
    if (state.view === 'victorias' && state.winsSeason === nextSeason) {
      buildEditRows();
      render();
    }
  });
  $('winsMovistar').addEventListener('change', () => {
    state.winsMovistar = $('winsMovistar').checked;
    buildEditRows();
    render();
  });
  $('rowsLimit').addEventListener('change', () => {
    state.rowsLimitByView[state.view] = Number($('rowsLimit').value) || 23;
    render();
  });
  $('updatedNoTime').addEventListener('change', () => {
    state.updatedNoTime = $('updatedNoTime').checked;
    render();
  });
  $('highlightSelect').addEventListener('change', () => {
    state.highlightId = $('highlightSelect').value;
    render();
  });
  $('updatedAtInput').addEventListener('change', () => {
    const iso = madridDateTimeToIso($('updatedAtInput').value);
    if (!iso) return;
    state.updatedAt = iso;
    state.updatedAtManual = true;
    render();
  });
  $('updatedAtNow').addEventListener('click', () => {
    state.updatedAt = new Date().toISOString();
    state.updatedAtManual = false;
    syncUpdatedAtInput();
    render();
  });
  $('resetOverrides').addEventListener('click', () => {
    delete state.overrides[currentKey()];
    buildEditRows();
    render();
  });
  $('copyText').addEventListener('click', async () => {
    const text = $('textBlock').textContent || '';
    try {
      await navigator.clipboard.writeText(text);
      const button = $('copyText');
      const original = button.textContent;
      button.textContent = 'Copiado';
      setTimeout(() => { button.textContent = original; }, 1400);
    } catch {
      // Fallback: seleccionar el texto.
      const range = document.createRange();
      range.selectNodeContents($('textBlock'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  });
  $('downloadPng').addEventListener('click', () => download('png'));
  $('downloadJpg').addEventListener('click', () => download('jpg'));
}

let fontListenerRegistered = false;

async function ensureFonts() {
  if (!fontListenerRegistered && document.fonts?.addEventListener) {
    fontListenerRegistered = true;
    document.fonts.addEventListener('loadingdone', scheduleRender);
  }
  try {
    await Promise.all([400, 500, 600, 700].map((weight) => document.fonts.load(`${weight} 40px "Cronometro Sans"`, 'Ránking UCI 0123456789 čšžćłřěńăđőű')));
  } catch {
    // Si el navegador no expone FontFaceSet, se dibuja con la reserva.
  }
}

async function download(type) {
  if (!state.loaded || state.downloading) return;
  if (!state.updatedAtManual) {
    state.updatedAt = new Date().toISOString();
    syncUpdatedAtInput();
  }
  const model = buildModel();
  if (!model.rows.length) {
    setStatus('No hay datos para descargar en esta selección.');
    return;
  }
  state.downloading = true;
  $('downloadPng').disabled = true;
  $('downloadJpg').disabled = true;
  try {
    syncTweetText(model);
    setStatus('Preparando imagen…');
    await Promise.all([
      ensureFonts(),
      loadImage(CC_CHAPA_URL, { force: true }),
      loadImage(ADESCENSO_ICON_URL, { force: true }),
      loadImage(ADESCENSO_WORDMARK_URL, { force: true }),
    ]);
    const urls = [...new Set(model.rows.map((row) => row.jerseyUrl).filter(Boolean))];
    await Promise.all(urls.map((url) => loadImage(url, { force: true })));
    drawGraphic(model);
    const mime = type === 'jpg' ? 'image/jpeg' : 'image/png';
    const extension = type === 'jpg' ? 'jpg' : 'png';
    const stamp = `${state.view}${state.view === 'puntos' ? `-${state.pointsDate}` : ''}`;
    const filename = `adescenso-${stamp}-${new Date().toISOString().slice(0, 10)}.${extension}`;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.95));
    if (!blob) {
      setStatus('No se pudo generar la imagen. Prueba de nuevo.');
      return;
    }
    setStatus('');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (error) {
    console.error(error);
    setStatus('No se pudo generar la imagen. Prueba de nuevo.');
  } finally {
    state.downloading = false;
    const hasRows = buildModel().rows.length > 0;
    $('downloadPng').disabled = !hasRows;
    $('downloadJpg').disabled = !hasRows;
  }
}

async function startPanel() {
  buildViewTabs();
  wireControls();
  await Promise.all([
    ensureFonts(),
    loadImage(CC_CHAPA_URL),
    loadImage(ADESCENSO_ICON_URL),
    loadImage(ADESCENSO_WORDMARK_URL),
  ]);
  await loadAllData();
  syncUpdatedAtInput();
  $('pointsDate').min = state.pointsDates?.firstDate || '';
  $('pointsDate').max = state.pointsDates?.lastDate || '';
  $('pointsDate').value = state.pointsDate;
  syncRowsLimitOptions();
  populateWinsSeasonSelect();
  $('winsMovistar').checked = state.winsMovistar;
  $('updatedNoTime').checked = state.updatedNoTime;
  $('pointsControls').hidden = state.view !== 'puntos';
  $('winsControls').hidden = state.view !== 'victorias';
  $('limitField').hidden = state.view === 'top30';
  $('updatedGroup').hidden = state.view === 'puntos';
  buildEditRows();
  render();
}

initAuth();

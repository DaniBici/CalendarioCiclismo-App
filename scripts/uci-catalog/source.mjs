import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { gunzipSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const CATEGORIES = Object.freeze({
  WTT: ['male', 'WT'], PRT: ['male', 'PT'], CTM: ['male', 'CT'],
  WTW: ['female', 'WWT'], PRW: ['female', 'PRW'], CTW: ['female', 'CTW'],
});
export const CATEGORIES_BY_YEAR = Object.freeze({
  2020: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'CTW']),
  2021: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'CTW']),
  2022: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'CTW']),
  2023: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'CTW']),
  2024: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'CTW']),
  2025: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'PRW', 'CTW']),
  2026: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'PRW', 'CTW']),
  2027: Object.freeze(['WTT', 'PRT', 'CTM', 'WTW', 'PRW', 'CTW']),
});
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
export const sha256 = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(canonical(value))).digest('hex');
export const madridDate = (now = new Date()) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

// Desde diciembre de 2026 las fichas de www.uci.org redirigen al directorio de equipos
// (uci-teams.tech.uci.ch), una aplicación que lee una API JSON. El catálogo conserva el
// perfil numérico antiguo (/rider-details/<id>, /team-details/<id>) como clave estable.
// UCI ID de corredor = '10' + perfil antiguo con siete cifras + control módulo 97; la
// redirección /rider-redirect/<perfil> lo confirma. Los equipos se resuelven por redirección.
export const UCI_TEAMS_ORIGIN = 'https://uci-teams.tech.uci.ch';
const UCI_ORIGIN = 'https://www.uci.org';
const USER_AGENT = 'calendariociclismo-bot/2.0 (+https://calendariociclismo.app)';

export function uciIdFromProfile(profile) {
  const id = String(profile ?? '');
  if (!/^\d{1,7}$/.test(id) || Number(id) < 1) throw new Error('invalid_profile');
  const base = 100000000 + Number(id);
  return `${base}${String(base % 97).padStart(2, '0')}`;
}
export function profileFromUciId(uciId) {
  const id = String(uciId ?? '');
  if (!/^10\d{9}$/.test(id) || Number(id.slice(0, 9)) % 97 !== Number(id.slice(9))) throw new Error('unmappable_uci_id');
  const profile = String(Number(id.slice(2, 9)));
  if (profile === '0') throw new Error('unmappable_uci_id');
  return profile;
}
const sameOriginPath = location => {
  const value = String(location || '');
  return value.startsWith(`${UCI_TEAMS_ORIGIN}/`) ? value.slice(UCI_TEAMS_ORIGIN.length) : value;
};
// Desde el 23/12/2026 la redirección ya no lleva el año; si lo lleva, debe ser el pedido.
// La temporada la garantiza parseTeamSeason sobre la plantilla. Los equipos nuevos de 2027 estrenan un UCI ID de
// trece cifras (1141319500944) en vez de once.
export function parseTeamRedirect(location, year) {
  const match = /^\/teams\/(4\d{10}|1\d{12})(?:\/(\d{4}))?$/.exec(sameOriginPath(location));
  if (!match || (match[2] && Number(match[2]) !== Number(year))) throw new Error('unexpected_team_redirect');
  return match[1];
}
export function parseRiderRedirect(location) {
  const match = /^\/riders\/(\d{11})$/.exec(sameOriginPath(location));
  if (!match) throw new Error('unexpected_rider_redirect');
  return match[1];
}
const isoDate = value => {
  if (value == null || value === '') return null;
  const date = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(String(value))?.[1];
  if (!date || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error('invalid_birth_date');
  return date;
};
const text = value => typeof value === 'string' && value.trim() ? value : null;

// Plantilla de una temporada en /api/team-directory/teams/<UCI ID del equipo>.
export function parseTeamSeason(data, year) {
  if (!Array.isArray(data?.seasons)) throw new Error('invalid_team_schema');
  const seasons = data.seasons.filter(s => Number(s?.team?.season) === Number(year));
  if (seasons.length !== 1 || !Array.isArray(seasons[0].riders)) throw new Error('missing_team_season');
  const { team, contact, riders } = seasons[0];
  const seen = new Set();
  return {
    team, website: text(contact?.website), jerseyUrl: text(team.jerseyUrl),
    riders: riders.flatMap(r => {
      if (!/^\d{11}$/.test(r?.uciId || '') || !text(r.firstName) || !text(r.lastName)) throw new Error('invalid_roster_schema');
      if (seen.has(r.uciId)) return [];
      seen.add(r.uciId);
      return [{ uciId: r.uciId, uciProfileId: profileFromUciId(r.uciId), givenName: r.firstName, familyName: r.lastName,
        countryCode: text(r.nationality), birthDate: isoDate(r.dateOfBirth), neo: r.neo === true }];
    }),
  };
}

// Ficha de persona en /api/team-directory/people/<UCI ID>.
export function parsePerson(data) {
  if (!/^\d{11}$/.test(data?.uciId || '') || !text(data.firstName) || !text(data.lastName)
    || (data.rider != null && !Array.isArray(data.rider))) throw new Error('invalid_rider_schema');
  return { uciId: data.uciId, givenName: data.firstName, familyName: data.lastName,
    nationality: text(data.nationality), birthDate: isoDate(data.dateOfBirth),
    history: (data.rider || []).map(h => ({ year: Number(h.year), teamUciId: h.teamUciId || null, teamName: h.teamName || null,
      teamCode: h.teamCode || null, countryCode: h.teamCountryCode || null, disciplineCode: h.disciplineCode || null,
      status: h.riderStatusName ?? null, startDate: h.startDate || null, endDate: h.endDate || null })) };
}

// Paneles de la ficha antigua a partir de la condición UCI del corredor en ese equipo y año.
const STATUS_PANELS = { trainee: 'Trainees', specialist: 'Specialists', 'neo pro': 'Neo' };
export function riderPanels(person, teamUciId, year, neo = false) {
  const base = neo ? 'Neo' : 'Riders';
  const entries = person?.history.filter(h => h.year === Number(year) && h.teamUciId === teamUciId) || [];
  if (!entries.length) return [base];
  return [...new Set(entries.map(h => {
    const status = String(h.status ?? '').trim().toLowerCase();
    if (!status || status === 'none') return base;
    if (!STATUS_PANELS[status]) throw new Error('unknown_rider_status');
    return STATUS_PANELS[status];
  }))];
}

// `partial`: temporada en curso o futura. La UCI publica primero las divisiones superiores y las continentales
// semanas después; basta con que las presentes sean de ese año. Una temporada cerrada exige todas.
export function validateIndex(pages, year, { partial = false } = {}) {
  const expectedCategories = CATEGORIES_BY_YEAR[year];
  if (!expectedCategories) throw new Error('unsupported_category_year');
  const first = pages[0];
  if (!first || !Number.isInteger(first.totalItems) || first.totalItems < 5 || first.totalItems > 1000
    || !Number.isInteger(first.pageSize) || first.pageSize < 1 || first.pageSize > 100) throw new Error('invalid_index');
  const count = Math.ceil(first.totalItems / first.pageSize);
  if (pages.length !== count) throw new Error('incomplete_index');
  const seen = new Set();
  const teams = pages.flatMap((p, i) => {
    if (p.page !== i + 1 || p.totalItems !== first.totalItems || p.pageSize !== first.pageSize
      || !Array.isArray(p.items) || p.items.length !== Math.min(first.pageSize, first.totalItems - i * first.pageSize)) throw new Error('index_pagination_changed');
    return p.items.map(t => {
      const id = /^\/team-details\/(\d{1,10})$/.exec(t.url || '')?.[1];
      if (!id || seen.has(id) || !CATEGORIES[t.categoryName] || t.disciplineCode !== 'ROA' || !t.teamName) throw new Error('invalid_team_index');
      seen.add(id);
      return { uciTeamProfileId: id, teamName: t.teamName, teamCode: t.teamCode,
        countryCode: t.countryCode, categoryName: t.categoryName, gender: CATEGORIES[t.categoryName][0] };
    });
  });
  const published = new Set(teams.map(t => t.categoryName));
  if ([...published].some(category => !expectedCategories.includes(category))
    || (!partial && published.size !== expectedCategories.length)) throw new Error('historical_division_mismatch');
  return teams.sort((a, b) => a.uciTeamProfileId.localeCompare(b.uciTeamProfileId));
}

export function retryDelay(value, now = Date.now()) {
  if (!value) return 30000;
  const seconds = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now;
  return Number.isFinite(seconds) ? Math.max(1000, seconds) : 30000;
}

// Presupuestos globales, también para reintentos. Nunca se elude una denegación.
export class Collector {
  constructor({ directory, fetcher = fetch, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)),
    intervalMs = 1000, maxRequests = 6000, maxBytes = 256 * 1024 * 1024, maxMs = 120 * 60000,
    resumeManifest = [], userAgent = USER_AGENT } = {}) {
    Object.assign(this, { directory, fetcher, now, sleep, intervalMs, maxRequests, maxBytes, maxMs, userAgent });
    this.started = now(); this.next = 0; this.gate = Promise.resolve(); this.stopped = false;
    this.stats = { requests: 0, cacheHits: 0, decodedBytes: 0, transferBytesUpperBound: 0, errors: 0 };
    this.manifest = [];
    this.resume = new Map(resumeManifest.filter(item => item?.status === 200 && item.path && item.sha256)
      .map(item => [item.path, item]));
  }
  async slot() {
    const previous = this.gate;
    let release; this.gate = new Promise(r => { release = r; });
    await previous;
    try {
      // Un 429 puede ampliar la pausa mientras otro slot ya está esperando.
      while (this.next > this.now()) {
        if (this.stopped || this.next - this.started >= this.maxMs) throw new Error('collection_budget_exhausted');
        await this.sleep(this.next - this.now());
      }
      if (this.stopped || this.stats.requests >= this.maxRequests || this.now() - this.started >= this.maxMs
        || this.stats.decodedBytes >= this.maxBytes) throw new Error('collection_budget_exhausted');
      this.next = this.now() + this.intervalMs; this.stats.requests++;
    } finally { release(); }
  }
  // Rutas admitidas: índice antiguo en www.uci.org y directorio de equipos en
  // uci-teams.tech.uci.ch. Las redirecciones solo se leen en /team-redirect y
  // /rider-redirect, sin seguirlas; el resto de peticiones rechaza cualquier redirección.
  static source(path) {
    if (/^\/api\/teams\/ROA\/\d{4}\?page=\d+$/.test(path)) return { url: `${UCI_ORIGIN}${path}`, redirect: false };
    if (/^\/api\/team-directory\/(?:teams\/(?:4\d{10}|1\d{12})|people\/\d{11})$/.test(path)) return { url: `${UCI_TEAMS_ORIGIN}${path}`, redirect: false };
    if (/^\/(?:team|rider)-redirect\/\d{1,10}$/.test(path)) return { url: `${UCI_TEAMS_ORIGIN}${path}`, redirect: true };
    throw new Error('source_url_rejected');
  }
  async get(path) {
    if (Collector.source(path).redirect) throw new Error('source_url_rejected');
    const cached = this.resume.get(path);
    if (cached && this.directory) {
      try {
        const body = gunzipSync(await readFile(join(this.directory, `${cached.sha256}.gz`)));
        if (sha256(body) !== cached.sha256 || body.byteLength !== cached.bytes) throw new Error('cache_mismatch');
        this.stats.cacheHits++; this.stats.decodedBytes += body.byteLength;
        this.manifest.push(cached);
        return { text: body.toString('utf8'), sha256: cached.sha256 };
      } catch (error) {
        if (error.message === 'cache_mismatch') throw error;
        this.resume.delete(path);
      }
    }
    return this.request(path);
  }
  // Destino de una redirección de identidad, sin seguirla.
  async location(path) {
    if (!Collector.source(path).redirect) throw new Error('source_url_rejected');
    return (await this.request(path)).location;
  }
  async request(path) {
    const { url, redirect } = Collector.source(path);
    for (let attempt = 0; attempt < 3; attempt++) {
      await this.slot();
      let response;
      try {
        response = await this.fetcher(url, { redirect: redirect ? 'manual' : 'error',
          signal: AbortSignal.timeout(Math.min(30000, this.maxMs - (this.now() - this.started))),
          headers: { 'User-Agent': this.userAgent, 'Cache-Control': 'no-cache' } });
      } catch {
        this.stats.errors++;
        if (attempt === 2) throw new Error('uci_network_error');
        await this.sleep(2000 * (attempt + 1)); continue;
      }
      if ([401, 403, 429].includes(response.status)) {
        await response.body?.cancel(); this.stats.errors++;
        if (response.status !== 429) { this.stopped = true; throw new Error(`uci_denied_${response.status}`); }
        const wait = retryDelay(response.headers.get('retry-after'), this.now());
        this.next = Math.max(this.next, this.now() + wait);
        if (this.next - this.started >= this.maxMs || attempt === 2) { this.stopped = true; throw new Error('uci_rate_limited'); }
        continue;
      }
      if (response.status >= 500 && attempt < 2) {
        this.stats.errors++; await response.body?.cancel(); await this.sleep(3000 * (attempt + 1)); continue;
      }
      if (redirect) {
        await response.body?.cancel();
        const location = response.headers.get('location');
        if (![301, 302, 307, 308].includes(response.status) || !location) {
          this.stats.errors++; throw new Error(`uci_http_${response.status}`);
        }
        this.manifest.push({ path, observedAt: new Date(this.now()).toISOString(), status: response.status, location });
        return { location };
      }
      if (response.status !== 200) { this.stats.errors++; await response.body?.cancel(); throw new Error(`uci_http_${response.status}`); }
      const chunks = []; let bytes = 0;
      for await (const chunk of response.body) {
        bytes += chunk.byteLength; this.stats.decodedBytes += chunk.byteLength;
        if (bytes > 2 * 1024 * 1024 || this.stats.decodedBytes > this.maxBytes) {
          this.stopped = true; throw new Error('uci_body_budget_exhausted');
        }
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks); const hash = sha256(body);
      this.stats.transferBytesUpperBound += Number(response.headers.get('content-length')) || bytes;
      this.manifest.push({ path, observedAt: new Date(this.now()).toISOString(), status: 200, sha256: hash, bytes });
      if (this.directory) await writeFile(join(this.directory, `${hash}.gz`), gzipSync(body), { mode: 0o600 });
      return { text: body.toString('utf8'), sha256: hash };
    }
    throw new Error('uci_retries_exhausted');
  }
  async index(year) {
    const pages = [JSON.parse((await this.get(`/api/teams/ROA/${year}?page=1`)).text)];
    const p = pages[0];
    if (!Number.isInteger(p.totalItems) || p.totalItems < 5 || p.totalItems > 1000 || !Number.isInteger(p.pageSize) || p.pageSize < 1 || p.pageSize > 100) throw new Error('invalid_index');
    for (let n = 2; n <= Math.ceil(p.totalItems / p.pageSize); n++) pages.push(JSON.parse((await this.get(`/api/teams/ROA/${year}?page=${n}`)).text));
    return validateIndex(pages, year, { partial: year >= Number(madridDate(new Date(this.now())).slice(0, 4)) });
  }
  // Ficha de persona una sola vez por captura; un 404 o una ficha ilegible queda como
  // incidencia de esa identidad.
  async person(uciId) {
    this.persons ||= new Map();
    if (!this.persons.has(uciId)) {
      this.persons.set(uciId, (async () => {
        try {
          const page = await this.get(`/api/team-directory/people/${uciId}`);
          return { ...parsePerson(JSON.parse(page.text)), sha256: page.sha256 };
        } catch (e) {
          if (this.stopped || /budget|rate_limited|denied/.test(e.message)) throw e;
          return { error: e instanceof SyntaxError ? 'invalid_rider_schema' : e.message };
        }
      })());
    }
    return this.persons.get(uciId);
  }
  // Plantilla publicada de un equipo del índice antiguo, sin abrir las fichas de sus corredores.
  async teamSeason(teamProfileId, year) {
    const teamUciId = parseTeamRedirect(await this.location(`/team-redirect/${teamProfileId}`), year);
    const page = await this.get(`/api/team-directory/teams/${teamUciId}`);
    return { teamUciId, page, season: parseTeamSeason(JSON.parse(page.text), year) };
  }
  // La misma plantilla con los paneles de la ficha anterior: Riders, Neo y Specialists son
  // habituales; Trainees se separa.
  async teamRoster(teamProfileId, year) {
    const { teamUciId, page, season } = await this.teamSeason(teamProfileId, year);
    const regular = [], trainees = [];
    for (const r of season.riders) {
      const person = await this.person(r.uciId);
      const panels = riderPanels(person.error ? null : person, teamUciId, year, r.neo);
      const regularPanels = panels.filter(panel => panel !== 'Trainees');
      if (regularPanels.length) regular.push({ ...r, affiliationType: 'regular', sourcePanel: regularPanels[0], sourcePanels: regularPanels });
      if (panels.includes('Trainees')) trainees.push({ ...r, affiliationType: 'trainee', sourcePanel: 'Trainees', sourcePanels: ['Trainees'] });
    }
    return { teamUciId, team: season.team, website: season.website, jerseyUrl: season.jerseyUrl, sha256: page.sha256, regular, trainees };
  }
  async collect(year, progress = () => {}) {
    if (this.directory) await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const teams = await this.index(year); const byUciId = new Map();
    await pool(teams, async t => {
      const roster = await this.teamRoster(t.uciTeamProfileId, year);
      // El código puede diferir entre el índice antiguo y el directorio (AUB/AUM); nombre y
      // división deben coincidir. La clave del catálogo sigue siendo el perfil del índice.
      if (roster.team?.teamName !== t.teamName || roster.team?.teamType !== t.categoryName
        || roster.team?.disciplineCode !== 'ROA') throw new Error('roster_index_mismatch');
      if (byUciId.has(roster.teamUciId)) throw new Error('duplicate_team_mapping');
      byUciId.set(roster.teamUciId, t.uciTeamProfileId);
      t.uciTeamId = roster.teamUciId;
      t.sha256 = roster.sha256;
      t.riders = [...roster.regular, ...roster.trainees];
      t.rosterStatus = roster.regular.length ? 'published' : 'empty_at_source';
      t.sourceWebsite = roster.website;
      t.jerseyUrl = roster.jerseyUrl;
      progress(this.stats);
    });
    const riders = [], errors = [], profiles = new Map();
    for (const t of teams) for (const r of t.riders) profiles.set(r.uciProfileId, r.uciId);
    for (const [uciProfileId, uciId] of [...profiles].sort(([a], [b]) => a.localeCompare(b))) {
      const person = await this.person(uciId);
      if (person.error) { errors.push({ uciProfileId, code: person.error }); continue; }
      // El historial conserva la URL antigua del equipo, que validan el plan y la base de datos.
      const history = person.history.map(h => {
        const profile = h.year === year && byUciId.get(h.teamUciId);
        return profile ? { ...h, url: `/team-details/${profile}` } : h;
      });
      const { sha256: hash, uciId: id, givenName, familyName, nationality, birthDate } = person;
      riders.push({ uciProfileId, uciId: id, givenName, familyName, nationality, birthDate, history, sha256: hash });
    }
    // Comprobar en cada captura que la redirección oficial mantiene la equivalencia de perfiles.
    const sorted = [...profiles.keys()].sort((a, b) => a.localeCompare(b));
    const sample = [...new Set([0, .25, .5, .75, 1].map(f => sorted[Math.round(f * (sorted.length - 1))]).filter(Boolean))];
    for (const profile of sample) {
      if (parseRiderRedirect(await this.location(`/rider-redirect/${profile}`)) !== profiles.get(profile)) throw new Error('uci_profile_mapping_changed');
    }
    const finalTeams = await this.index(year);
    const firstIndex = teams.map(({ riders, sha256, rosterStatus, sourceWebsite, jerseyUrl, uciTeamId, ...t }) => t);
    if (sha256(firstIndex) !== sha256(finalTeams)) throw new Error('index_changed_during_capture');
    return { version: 1, year, startedAt: new Date(this.started).toISOString(), completedAt: new Date(this.now()).toISOString(),
      complete: true, teams, riders: riders.sort((a, b) => a.uciProfileId.localeCompare(b.uciProfileId)), errors,
      stats: this.stats, manifest: this.manifest };
  }
}

async function pool(items, fn) {
  let index = 0, error;
  await Promise.all([0, 1].map(async () => {
    while (!error && index < items.length) {
      const item = items[index++];
      try { await fn(item); } catch (e) { error ||= e; }
    }
  }));
  if (error) throw error;
}

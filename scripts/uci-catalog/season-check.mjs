#!/usr/bin/env node
// Comprueba si la UCI ya publica completa una temporada y la compara con las plantillas propias. Solo lee.
//
//   node scripts/uci-catalog/season-check.mjs --year 2027 [--out resultado.json]
//
// Lee las plantillas de las cuatro divisiones superiores (menos de un minuto) y cuenta los equipos continentales.
// `ready` indica si se puede adoptar la temporada (docs/runbooks/uci-catalog-vps.md, «Cambio de temporada»).
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { CATEGORIES, Collector, madridDate } from './source.mjs';
import { withClient } from '../db/env.mjs';
import { foldName } from '../../js/name-fold.js';

const TOP = ['WT', 'PT', 'WWT', 'PRW'];
// Misma proporción con la que el plan diario considera incompleta una plantilla (`source_roster_drop`).
const MIN_COVERAGE = .8;
const tokens = name => foldName(name).split(' ').filter(Boolean);
const sameName = (a, b) => {
  const [short, long] = [tokens(a), tokens(b)].sort((x, y) => x.length - y.length);
  return short.length >= 2 && short.every(token => long.includes(token));
};

// `published`: equipos UCI con `riders` [{ uciProfileId, name }]. `own`: equipos propios de esa temporada con
// `riders` [{ profile, name }]; `currentCategory` es la de `teams`, que exige `uci_catalog_review_team`.
export function compareSeason(published, own) {
  const ownRiders = new Map(own.flatMap(t => t.riders.filter(r => r.profile).map(r => [r.profile, t.id])));
  const uciRiders = new Set(published.flatMap(t => t.riders.map(r => r.uciProfileId)));
  const links = [], unmatched = [], taken = new Map();
  for (const team of published) {
    const shared = new Map();
    for (const r of team.riders) {
      const id = ownRiders.get(r.uciProfileId);
      if (id) shared.set(id, (shared.get(id) || 0) + 1);
    }
    const [best] = [...shared].sort((a, b) => b[1] - a[1]);
    const target = best && own.find(t => t.id === best[0]);
    // Más de la mitad de la plantilla publicada: solo un equipo propio puede cumplirlo.
    if (!target || target.gender !== team.gender || best[1] * 2 <= team.riders.length || taken.has(target.id)) {
      unmatched.push({ profile: team.uciTeamProfileId, name: team.teamName, category: team.category }); continue;
    }
    taken.set(target.id, team);
    links.push({ profile: team.uciTeamProfileId, name: team.teamName, category: team.category, teamId: target.id, ownName: target.name,
      shared: best[1], published: team.riders.length, own: target.riders.length,
      categoryMismatch: target.category !== team.category, updateCategory: target.currentCategory !== team.category });
  }
  const missingTeams = own.filter(t => !taken.has(t.id)).map(t => ({ teamId: t.id, name: t.name, category: t.category }));
  const missingRiders = [], incomplete = [], unknownRiders = [], profilesToReview = [];
  for (const team of own.filter(t => taken.has(t.id))) {
    const absent = team.riders.filter(r => !uciRiders.has(r.profile));
    for (const r of taken.get(team.id).riders.filter(x => !ownRiders.has(x.uciProfileId))) {
      const same = absent.findIndex(a => sameName(a.name, r.name));
      if (same < 0) { unknownRiders.push({ team: team.name, name: r.name, profile: r.uciProfileId }); continue; }
      // Ya está en la plantilla propia, sin perfil UCI o con otro.
      const [rider] = absent.splice(same, 1);
      profilesToReview.push({ team: team.name, name: rider.name, ownProfile: rider.profile, uciProfile: r.uciProfileId });
    }
    if (absent.length) missingRiders.push({ team: team.name, riders: absent.map(r => r.name) });
    if (team.riders.length - absent.length < team.riders.length * MIN_COVERAGE) incomplete.push(team.name);
  }
  return { ready: links.length > 0 && !missingTeams.length && !unmatched.length && !incomplete.length,
    missingTeams, unmatched, incomplete, missingRiders, unknownRiders, profilesToReview, links };
}

async function ownSeason(year) {
  const day = [madridDate(), `${year}-01-01`].sort().at(-1);
  return withClient(async client => (await client.query(`
    SELECT s."teamId" AS id, s.name, s.gender, s.category, t.category AS "currentCategory",
      COALESCE(json_agg(json_build_object('profile', r.profile, 'name', r.name)) FILTER (WHERE r.name IS NOT NULL), '[]') AS riders
    FROM public.team_seasons s JOIN public.teams t ON t.id = s."teamId"
    LEFT JOIN (
      SELECT a."teamId", p."uciProfileId" AS profile, p."firstName" || ' ' || p."lastName" AS name
      FROM public.rider_team_affiliations a JOIN (
        SELECT id, 'male' AS gender, "uciProfileId", "firstName", "lastName" FROM public.riders_men
        UNION ALL SELECT id, 'female', "uciProfileId", "firstName", "lastName" FROM public.riders_women
      ) p ON p.id = a."riderId" AND p.gender = a."riderGender"
      WHERE a.year = $1 AND a."affiliationType" = 'regular'
        AND (a."dateFrom" IS NULL OR a."dateFrom" <= $2) AND (a."dateTo" IS NULL OR a."dateTo" >= $2)
    ) r ON r."teamId" = s."teamId"
    WHERE s.year = $1 AND s.category = ANY($3)
    GROUP BY 1, 2, 3, 4, 5 ORDER BY s.category, s.name`, [year, day, TOP])).rows);
}

async function main(args) {
  const option = name => args.includes(name) ? args[args.indexOf(name) + 1] : null;
  const year = Number(option('--year'));
  if (!Number.isInteger(year) || year < 2026) throw new Error('Uso: season-check.mjs --year AAAA [--out ARCHIVO]');
  const own = await ownSeason(year);
  const collector = new Collector({ intervalMs: 500, maxRequests: 400, maxMs: 15 * 60000, userAgent: 'Mozilla/5.0 (compatible)' });
  const index = (await collector.index(year)).map(t => ({ ...t, category: CATEGORIES[t.categoryName][1] }));
  const divisions = Object.fromEntries(Object.values(CATEGORIES).map(([, c]) => [c, index.filter(t => t.category === c).length]));
  const published = index.filter(t => TOP.includes(t.category));
  for (const team of published) {
    const { season } = await collector.teamSeason(team.uciTeamProfileId, year);
    team.riders = season.riders.map(r => ({ uciProfileId: r.uciProfileId, name: `${r.givenName} ${r.familyName}` }));
  }
  const result = { year, checkedAt: new Date().toISOString(), divisions, ...compareSeason(published, own) };
  if (option('--out')) await writeFile(resolve(option('--out')), JSON.stringify(result, null, 2));
  const { links, ...summary } = result;
  console.log(JSON.stringify({ ...summary, links: links.length,
    toReview: links.filter(l => l.categoryMismatch || l.updateCategory) }, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));

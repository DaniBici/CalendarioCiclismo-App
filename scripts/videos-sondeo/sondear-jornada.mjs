#!/usr/bin/env node
// Sonda compacta de vídeos de carretera: lee canales.json localmente (sin volcarlo al LLM),
// consulta RSS de los canales aplicables (+ RTVE Play opcional) y devuelve solo candidatos nuevos.
//
// Uso:
//   node scripts/videos-sondeo/sondear-jornada.mjs --keywords "tour down under,stage 1" --since 2027-01-19 \
//     [--race-match "Tour Down Under"] [--channels UC1,UC2] [--race-day-id <uuid>] [--rtve]
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withClient } from '../db/env.mjs';
import { extractVideoId } from '../broadcasts/yt-streams.mjs';
import { parseYouTubeRss } from './sondear-cx-videos.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CORE_WBD_IDS = new Set([
  'UCfDfvvMARk4TKcC62ALi6eA', // TNT Sports Cycling
  'UCcDVs7ZH1I3Z1vKqjQuSBBg', // Eurosport España
  'UCloqTh1nPpW13LCntQglS-Q', // UCI
  'UCcbBlBEtCZ2lX7bodgi02Xg', // Equipos WT
]);

function parseArgs(argv) {
  const opts = {
    keywords: [],
    since: null,
    raceMatch: null,
    channels: null,
    raceDayId: null,
    rtve: false,
    includeCore: true,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--keywords') opts.keywords = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
    else if (a === '--since') opts.since = argv[++i];
    else if (a === '--race-match') opts.raceMatch = argv[++i];
    else if (a === '--channels') opts.channels = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
    else if (a === '--race-day-id') opts.raceDayId = argv[++i];
    else if (a === '--rtve') opts.rtve = true;
    else if (a === '--no-core') opts.includeCore = false;
    else if (a.startsWith('--')) throw new Error(`Opción desconocida: ${a}`);
  }
  return opts;
}

function fold(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

async function fetchRss(ch) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(ch.id)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { channel: ch, ok: false, status: res.status, entries: [] };
    return { channel: ch, ok: true, status: res.status, entries: parseYouTubeRss(await res.text()) };
  } catch (err) {
    return { channel: ch, ok: false, status: 0, error: err.message, entries: [] };
  }
}

async function fetchRtve(kwFolded, sinceMs, existingUrls) {
  try {
    const res = await fetch('https://api.rtve.es/api/programas/53772/videos.json?size=60', {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, status: res.status, items: [] };
    const data = await res.json();
    const raw = data?.page?.items || [];
    const items = [];
    for (const it of raw) {
      const url = it.htmlUrl || null;
      if (!url || existingUrls.has(url)) continue;
      const pub = it.publicationDate || it.dateOfEmission || null;
      if (sinceMs && pub) {
        const ms = Date.parse(pub);
        if (!Number.isNaN(ms) && ms < sinceMs) continue;
      }
      const title = it.longTitle || it.shortTitle || '';
      const desc = it.description || '';
      if (kwFolded.length && !kwFolded.some(k => fold(`${title} ${desc}`).includes(k))) continue;
      items.push({
        source: 'rtve-play',
        url,
        title,
        type: it.type?.name || null,
        durationMs: it.duration || null,
        published: pub,
        country: 'ES',
      });
    }
    return { ok: true, status: res.status, items };
  } catch (err) {
    return { ok: false, status: 0, error: err.message, items: [] };
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const catalog = JSON.parse(readFileSync(resolve(HERE, 'canales.json'), 'utf8'));
  const excludedIds = new Set((catalog.excluidos || []).map(e => e.id));
  const byId = new Map((catalog.canales || []).map(c => [c.id, c]));

  let selected = [];
  if (opts.channels?.length) {
    selected = opts.channels
      .filter(id => !excludedIds.has(id))
      .map(id => byId.get(id) || { id, nombre: id, tier: 'otro', idioma: 'multi' });
  } else {
    const matchNeedle = fold(opts.raceMatch || opts.keywords[0] || '');
    const picked = new Map();
    for (const c of catalog.canales || []) {
      if (excludedIds.has(c.id)) continue;
      if (opts.includeCore && CORE_WBD_IDS.has(c.id)) picked.set(c.id, c);
      if (matchNeedle && fold(`${c.nombre} ${c.cubre}`).includes(matchNeedle)) picked.set(c.id, c);
    }
    selected = [...picked.values()];
  }

  const existingUrls = new Set();
  const existingVideoIds = new Set();
  if (opts.raceDayId) {
    const rows = await withClient(async client => {
      await client.query('BEGIN READ ONLY');
      try {
        const r = await client.query('SELECT url FROM public.race_day_videos WHERE "raceDayId" = $1', [opts.raceDayId]);
        return r.rows;
      } finally {
        await client.query('ROLLBACK');
      }
    });
    for (const r of rows) {
      if (r.url) existingUrls.add(r.url);
      const vid = extractVideoId(r.url);
      if (vid) existingVideoIds.add(vid);
    }
  }

  const kwFolded = opts.keywords.map(fold).filter(Boolean);
  const sinceMs = opts.since ? Date.parse(`${opts.since}T00:00:00Z`) : 0;

  const [feeds, rtve] = await Promise.all([
    Promise.all(selected.map(fetchRss)),
    opts.rtve ? fetchRtve(kwFolded, sinceMs, existingUrls) : Promise.resolve(null),
  ]);

  const candidates = [];
  const seen = new Set();
  for (const feed of feeds) {
    for (const e of feed.entries) {
      if (existingVideoIds.has(e.videoId) || seen.has(e.videoId)) continue;
      if (sinceMs && e.published && Date.parse(e.published) < sinceMs) continue;
      if (kwFolded.length && !kwFolded.some(k => fold(`${e.title} ${e.description}`).includes(k))) continue;
      seen.add(e.videoId);
      candidates.push({
        source: 'youtube',
        videoId: e.videoId,
        url: e.url,
        isShort: e.isShort,
        author: e.author,
        tier: feed.channel.tier,
        idioma: feed.channel.idioma,
        pequeno: Boolean(feed.channel.pequeno),
        title: e.title,
        published: e.published,
      });
    }
  }
  if (rtve?.items?.length) candidates.push(...rtve.items);

  candidates.sort((a, b) => String(b.published || '').localeCompare(String(a.published || '')));
  process.stdout.write(`${JSON.stringify({
    checkedChannels: selected.map(c => ({ id: c.id, nombre: c.nombre })),
    rssErrors: feeds.filter(f => !f.ok).length,
    rtveChecked: Boolean(opts.rtve),
    existingCount: existingUrls.size,
    hasNew: candidates.length > 0,
    candidates,
  })}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => { console.error(err.message); process.exit(1); });
}

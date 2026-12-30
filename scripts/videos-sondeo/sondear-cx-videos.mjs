#!/usr/bin/env node
// Sonda rápida de vídeos CX (RSS de canales de ciclocross + estado en BD).
// Evita crear worktree, leer 4 skills y parsear RSS crudo cuando no hay vídeos nuevos.
// Soporta --check-script para el contrato checkScript de OpenBot (última línea JSON {"wakeAgent": bool}).
//
// Uso:
//   node scripts/videos-sondeo/sondear-cx-videos.mjs --race-id <uuid> --keywords "gavere,gaver" --since 2026-12-26 [--group cdm|default|euskadi|all]
//   node scripts/videos-sondeo/sondear-cx-videos.mjs --race-id <uuid> --keywords "namur,namen" --since 2026-12-27 --group cdm \
//     --check-script --date 2026-12-27 --window 14:40-18:40 --close-from 18:20
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { withClient } from '../db/env.mjs';
import { extractVideoId } from '../broadcasts/yt-streams.mjs';

export const CX_CHANNELS = [
  { id: 'UCX8PRKlvWErdiRW-oXjwDSA', name: 'UEC', groups: ['default', 'cdm', 'all'] },
  { id: 'UCloqTh1nPpW13LCntQglS-Q', name: 'UCI', groups: ['default', 'cdm', 'all'] },
  { id: 'UCdDo59avxnH6EZ2ZDvMT46Q', name: 'RFEC', groups: ['default', 'euskadi', 'all'] },
  { id: 'UCcDVs7ZH1I3Z1vKqjQuSBBg', name: 'Eurosport España', groups: ['default', 'cdm', 'all'] },
  { id: 'UC4SBVYTpqOh-exr7BShLAPw', name: 'Teledeporte', groups: ['cdm', 'all'] },
  { id: 'UCqlsTzBv49Uiu8Z3IseVgQQ', name: 'RTVE Play', groups: ['cdm', 'all'] },
  { id: 'UCfDfvvMARk4TKcC62ALi6eA', name: 'TNT Sports Cycling', groups: ['default', 'cdm', 'all'] },
  { id: 'UCR74jhBZoeuOaN7qhZCY4zA', name: 'Eurosport Nederland', groups: ['default', 'cdm', 'all'] },
  { id: 'UCozt5iXNqmhU1I7tcjJ0UFQ', name: 'Eurosport France', groups: ['default', 'cdm', 'all'] },
  { id: 'UCDTPBrTd_E9t0beseSGP_Pw', name: 'Sporza', groups: ['default', 'cdm', 'all'] },
  { id: 'UC__vTt2h-Ep4iuKoxt10RxA', name: 'X2O Badkamers Trofee', groups: ['default', 'all'] },
  { id: 'UCxtO-asmVr2O_g-fv11DHiQ', name: 'Flanders Classics', groups: ['default', 'cdm', 'all'] },
  { id: 'UCfud21OJ3aBznOFZWsTsmJA', name: 'Pickx Sports', groups: ['default', 'cdm', 'all'] },
  { id: 'UC2f1WSMiu0YlPH5bcfyFe3Q', name: 'Cycling Flanders Cross', groups: ['default', 'cdm', 'all'] },
  { id: 'UC4VrM39Yb2nBSYoxkbUmtug', name: 'TXIRRINDULARIAK', groups: ['euskadi', 'all'] },
  { id: 'UC_DK6vegpS9NOpZdkCcjneg', name: 'AUPA TV', groups: ['euskadi', 'all'] },
];

function parseArgs(argv) {
  const opts = {
    raceId: null,
    keywords: [],
    since: null,
    group: 'default',
    channels: null,
    checkScript: false,
    date: null,
    window: null,
    closeFrom: null,
    tz: 'Europe/Madrid',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--race-id') opts.raceId = argv[++i];
    else if (a === '--keywords') opts.keywords = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
    else if (a === '--since') opts.since = argv[++i];
    else if (a === '--group') opts.group = argv[++i];
    else if (a === '--channels') opts.channels = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
    else if (a === '--check-script') opts.checkScript = true;
    else if (a === '--date') opts.date = argv[++i];
    else if (a === '--window') opts.window = argv[++i];
    else if (a === '--close-from') opts.closeFrom = argv[++i];
    else if (a === '--tz') opts.tz = argv[++i];
    else if (a.startsWith('--')) throw new Error(`Opción desconocida: ${a}`);
  }
  return opts;
}

function fold(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function decodeXml(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

export function parseYouTubeRss(xml) {
  const feedAuthor = decodeXml((xml.match(/<feed[\s\S]*?<author>\s*<name>([^<]+)<\/name>/i) || [])[1] || '');
  const entries = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const block = m[1];
    const videoId = (block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1] || null;
    if (!videoId) continue;
    const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim();
    const published = (block.match(/<published>([^<]+)<\/published>/) || [])[1] || null;
    const href = (block.match(/<link[^>]+href="([^"]+)"/) || [])[1] || '';
    const author = decodeXml((block.match(/<author>\s*<name>([^<]+)<\/name>/) || [])[1] || '') || feedAuthor;
    const description = decodeXml((block.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1] || '').trim();
    entries.push({
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      isShort: /\/shorts\//i.test(href),
      author,
      title,
      published,
      description: description.slice(0, 280),
    });
  }
  return entries;
}

function nowParts(tz) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hhmm: `${parts.hour}:${parts.minute}` };
}

function toMin(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

async function fetchRss(channelId) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { channelId, ok: false, status: res.status, entries: [] };
    return { channelId, ok: true, status: res.status, entries: parseYouTubeRss(await res.text()) };
  } catch (err) {
    return { channelId, ok: false, status: 0, error: err.message, entries: [] };
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.checkScript) {
    const now = nowParts(opts.tz);
    if (opts.date && now.date !== opts.date) {
      process.stdout.write(`${JSON.stringify({ wakeAgent: false, reason: `fecha_${now.date}_distinta_${opts.date}` })}\n`);
      return;
    }
    if (opts.window) {
      const [start, end] = opts.window.split('-');
      const cur = toMin(now.hhmm);
      if (cur < toMin(start) || cur > toMin(end)) {
        process.stdout.write(`${JSON.stringify({ wakeAgent: false, reason: `fuera_ventana_${now.hhmm}` })}\n`);
        return;
      }
    }
  }

  let existingIds = new Set();
  let existingCount = 0;
  let televisedCategories = [];
  if (opts.raceId) {
    const db = await withClient(async client => {
      await client.query('BEGIN READ ONLY');
      try {
        const v = await client.query('SELECT url, category FROM public.cx_videos WHERE "raceId" = $1', [opts.raceId]);
        const b = await client.query('SELECT DISTINCT category FROM public.cx_broadcasts WHERE "raceId" = $1 ORDER BY category', [opts.raceId]);
        return { videos: v.rows, categories: b.rows.map(r => r.category).filter(Boolean) };
      } finally {
        await client.query('ROLLBACK');
      }
    });
    existingCount = db.videos.length;
    existingIds = new Set(db.videos.map(v => extractVideoId(v.url)).filter(Boolean));
    televisedCategories = db.categories;
  }

  const channels = opts.channels
    ? opts.channels.map(id => ({ id, name: id }))
    : CX_CHANNELS.filter(c => c.groups.includes(opts.group));

  const feeds = await Promise.all(channels.map(c => fetchRss(c.id)));
  const rssErrors = feeds.filter(f => !f.ok).length;
  const kwFolded = opts.keywords.map(fold).filter(Boolean);
  const sinceMs = opts.since ? Date.parse(`${opts.since}T00:00:00Z`) : 0;

  const candidates = [];
  const seen = new Set();
  for (const feed of feeds) {
    for (const e of feed.entries) {
      if (existingIds.has(e.videoId) || seen.has(e.videoId)) continue;
      if (sinceMs && e.published && Date.parse(e.published) < sinceMs) continue;
      if (kwFolded.length) {
        const hay = fold(`${e.title} ${e.description}`);
        if (!kwFolded.some(k => hay.includes(k))) continue;
      }
      seen.add(e.videoId);
      candidates.push({
        videoId: e.videoId,
        url: e.url,
        isShort: e.isShort,
        author: e.author,
        title: e.title,
        published: e.published,
      });
    }
  }

  candidates.sort((a, b) => String(b.published || '').localeCompare(String(a.published || '')));

  if (opts.checkScript) {
    const now = nowParts(opts.tz);
    const inClose = opts.closeFrom && toMin(now.hhmm) >= toMin(opts.closeFrom);
    const allRssDown = rssErrors >= Math.max(4, Math.ceil(channels.length * 0.7));
    const wakeAgent = candidates.length > 0 || Boolean(inClose) || allRssDown;
    const reason = candidates.length > 0
      ? `${candidates.length}_candidatos_nuevos`
      : inClose
        ? `ventana_cierre_${now.hhmm}`
        : allRssDown
          ? `rss_caido_${rssErrors}/${channels.length}`
          : 'sin_novedades';
    process.stdout.write(`${JSON.stringify({ wakeAgent, reason, existingCount, candidatesCount: candidates.length, rssErrors })}\n`);
    return;
  }

  process.stdout.write(`${JSON.stringify({
    raceId: opts.raceId,
    existingCount,
    televisedCategories,
    checkedChannels: channels.length,
    rssErrors,
    hasNew: candidates.length > 0,
    candidates,
  })}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => {
    if (process.argv.includes('--check-script')) {
      process.stdout.write(`${JSON.stringify({ wakeAgent: true, reason: `error_check:${err.message}` })}\n`);
      process.exit(0);
    }
    console.error(err.message);
    process.exit(1);
  });
}

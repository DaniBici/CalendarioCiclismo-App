#!/usr/bin/env node
// Extrae de forma compacta los directos activos (/live) y programados/recientes (/streams)
// de un canal de YouTube, con validación oEmbed y países disponibles.
// Uso:
//   node scripts/broadcasts/yt-streams.mjs --channel UCBMUQhzF311FusaMJFrgM8Q [--keywords "day 2,national"] [--max 6]
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const YT_COOKIE = 'CONSENT=YES+1; SOCS=CAI';

function parseArgs(argv) {
  const opts = { channel: null, keywords: [], max: 6, timeoutMs: 15000 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--channel') opts.channel = argv[++i];
    else if (a === '--keywords') opts.keywords = (argv[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
    else if (a === '--max') opts.max = Math.max(1, Math.min(20, Number(argv[++i]) || 6));
    else if (a === '--timeout') opts.timeoutMs = Math.max(3000, Number(argv[++i]) || 15000);
    else if (a.startsWith('--')) throw new Error(`Opción desconocida: ${a}`);
    else if (!opts.channel) opts.channel = a;
  }
  return opts;
}

function fold(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function extractVideoId(input) {
  const s = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

async function fetchText(url, { cookie = '', timeoutMs = 15000 } = {}) {
  const headers = { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' };
  if (cookie) headers.cookie = cookie;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
  const text = await res.text();
  return { ok: res.ok, status: res.status, url: res.url, text };
}

function extractPlayerResponse(html) {
  const marker = 'var ytInitialPlayerResponse = ';
  const idx = html.indexOf(marker);
  if (idx === -1) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try { return JSON.parse(html.slice(start, i + 1)); } catch { return null; }
      }
    }
  }
  return null;
}

export function inferCountry(availableCountries) {
  if (!Array.isArray(availableCountries) || availableCountries.length === 0) return null;
  if (availableCountries.length >= 100) return 'ALL';
  if (availableCountries.length === 1) return availableCountries[0];
  const set = new Set(availableCountries);
  if (set.size <= 4 && set.has('NL') && !set.has('ES') && !set.has('BE')) return 'NL';
  if (set.size <= 3 && set.has('BE') && !set.has('ES')) return 'BE';
  if (set.size <= 3 && set.has('ES') && !set.has('FR') && !set.has('IT')) return 'ES';
  if (set.has('ES')) return `MULTI(${availableCountries.length},ES)`;
  return `RESTRICTED(${availableCountries.slice(0, 6).join(',')}${availableCountries.length > 6 ? '...' : ''})`;
}

export async function inspectYouTubeVideo(videoId, { timeoutMs = 15000 } = {}) {
  const id = extractVideoId(videoId);
  if (!id) return { videoId, error: 'invalid_id' };
  const watchUrl = `https://www.youtube.com/watch?v=${id}`;
  const oembedUrl = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`;

  const [oembedRes, watchRes] = await Promise.all([
    fetchText(oembedUrl, { timeoutMs }).catch(err => ({ ok: false, status: 0, text: '', error: err.message })),
    fetchText(watchUrl, { cookie: YT_COOKIE, timeoutMs }).catch(err => ({ ok: false, status: 0, text: '', error: err.message })),
  ]);

  let oembed = null;
  if (oembedRes.ok) {
    try { oembed = JSON.parse(oembedRes.text); } catch { oembed = null; }
  }

  const pr = watchRes.ok ? extractPlayerResponse(watchRes.text) : null;
  const playability = pr?.playabilityStatus || {};
  const details = pr?.videoDetails || {};
  const micro = pr?.microformat?.playerMicroformatRenderer || {};
  const liveDetails = micro?.liveBroadcastDetails || {};
  const avail = micro?.availableCountries || null;
  const scheduledSec = playability?.liveStreamability?.liveStreamabilityRenderer?.offlineSlate
    ?.liveStreamOfflineSlateRenderer?.scheduledStartTime;
  const startTimeUtc = liveDetails.startTimestamp
    || (scheduledSec ? new Date(Number(scheduledSec) * 1000).toISOString() : null)
    || micro.publishDate
    || null;
  const isLiveNow = Boolean(liveDetails.isLiveNow || (details.isLive && !liveDetails.endTimestamp));
  const isUpcoming = Boolean(details.isUpcoming || playability.status === 'LIVE_STREAM_OFFLINE');
  const durationSec = details.lengthSeconds != null ? Number(details.lengthSeconds) : null;

  return {
    videoId: id,
    url: watchUrl,
    title: details.title || oembed?.title || null,
    author: details.author || oembed?.author_name || null,
    channelId: details.channelId || null,
    status: isLiveNow ? 'live' : isUpcoming ? 'upcoming' : liveDetails.endTimestamp ? 'ended' : 'video',
    isLiveContent: Boolean(details.isLiveContent),
    isShort: durationSec != null && durationSec > 0 && durationSec <= 65 && /\/shorts\//i.test(watchRes.text),
    durationSec,
    startTimeUtc,
    endTimeUtc: liveDetails.endTimestamp || null,
    playable: playability.status === 'OK' || playability.status === 'LIVE_STREAM_OFFLINE',
    playabilityStatus: playability.status || null,
    embeddable: oembedRes.ok && (playability.playableInEmbed !== false),
    country: inferCountry(avail),
    availableCountriesCount: Array.isArray(avail) ? avail.length : null,
  };
}

export async function inspectChannelStreams(channelId, { keywords = [], max = 6, timeoutMs = 15000 } = {}) {
  const [liveRes, streamsRes] = await Promise.all([
    fetchText(`https://www.youtube.com/channel/${channelId}/live`, { cookie: YT_COOKIE, timeoutMs }),
    fetchText(`https://www.youtube.com/channel/${channelId}/streams`, { cookie: YT_COOKIE, timeoutMs }),
  ]);

  const canonicalMatch = liveRes.text.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
  const liveVideoId = canonicalMatch ? extractVideoId(canonicalMatch[1]) : null;

  const ids = [];
  const seen = new Set();
  if (liveVideoId) {
    seen.add(liveVideoId);
    ids.push(liveVideoId);
  }
  for (const m of streamsRes.text.matchAll(/"videoId":"([A-Za-z0-9_-]{11})"/g)) {
    const id = m[1];
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
      if (ids.length >= max) break;
    }
  }

  const inspected = await Promise.all(ids.map(id => inspectYouTubeVideo(id, { timeoutMs })));
  const kwFolded = keywords.map(fold).filter(Boolean);
  const filtered = kwFolded.length
    ? inspected.filter(item => {
        const hay = fold(`${item.title || ''} ${item.author || ''}`);
        return kwFolded.some(k => hay.includes(k));
      })
    : inspected;

  return {
    channelId,
    liveVideoId,
    live: liveVideoId ? inspected.find(x => x.videoId === liveVideoId) || null : null,
    streams: filtered,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.channel) throw new Error('Uso: node scripts/broadcasts/yt-streams.mjs --channel <UC_ID> [--keywords "k1,k2"] [--max 6]');
  const out = await inspectChannelStreams(opts.channel, opts);
  process.stdout.write(`${JSON.stringify(out)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => { console.error(err.message); process.exit(1); });
}

#!/usr/bin/env node
// Inspección por lotes de vídeos de YouTube (oEmbed + playability + availableCountries + duración)
// sin volcar páginas HTML completas al contexto del agente.
// Uso:
//   node scripts/videos-sondeo/inspeccionar-yt.mjs <id_o_url> [<id_o_url> ...] [--ndjson]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { extractVideoId, inspectYouTubeVideo } from '../broadcasts/yt-streams.mjs';

function parseArgs(argv) {
  const opts = { ids: [], ndjson: false, concurrency: 6 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--ndjson') opts.ndjson = true;
    else if (a === '--file') {
      const lines = readFileSync(argv[++i], 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      opts.ids.push(...lines);
    } else if (a === '--concurrency') opts.concurrency = Math.max(1, Math.min(10, Number(argv[++i]) || 6));
    else if (a.startsWith('--')) throw new Error(`Opción desconocida: ${a}`);
    else opts.ids.push(a);
  }
  return opts;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const unique = [...new Set(opts.ids.map(x => extractVideoId(x) || x).filter(Boolean))];
  if (!unique.length) {
    throw new Error('Uso: node scripts/videos-sondeo/inspeccionar-yt.mjs <id_o_url> [...] [--ndjson]');
  }
  const results = await mapLimit(unique, opts.concurrency, id => inspectYouTubeVideo(id));
  if (opts.ndjson) {
    for (const r of results) process.stdout.write(`${JSON.stringify(r)}\n`);
  } else {
    process.stdout.write(`${JSON.stringify(results)}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => { console.error(err.message); process.exit(1); });
}

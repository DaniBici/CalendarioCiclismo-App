// @ts-check
// Helpers puros compartidos para descripciones directas de jornada (horarios y TV)
// y marcado JSON-LD VideoObject en /videos/, jornadas de carretera y fichas CX.
// Paridad Python: stage_description_tail() y build_stage_video_objects() en
// tools/site/gen_og_pages.py.

import { extractYouTubeId } from '../broadcast-embed.js';
import { stageVideoEntries, videoKey } from '../services/stage-videos.js';

export const DEFAULT_VIDEO_THUMBNAIL = 'https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg';
export const STAGE_DESC_FALLBACK_ES = 'Horarios, recorrido, perfil y dónde ver por TV.';
export const STAGE_DESC_FALLBACK_EN = 'Schedule, route, profile and how to watch on TV.';
const ES_TV_COUNTRIES = new Set(['ALL', 'ES', 'EUROPA']);

/** Formatea un timestamp ISO UTC como HH:MM en la zona indicada, o '' si no es válido. */
export function formatUtcTimeHHMM(iso, timeZone = 'Europe/Madrid') {
  if (!iso || typeof iso !== 'string') return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ts));
  const rawHour = parts.find(p => p.type === 'hour')?.value || '';
  const minute = parts.find(p => p.type === 'minute')?.value || '';
  if (!rawHour || !minute) return '';
  const hour = rawHour === '24' ? '00' : rawHour;
  return `${hour}:${minute}`;
}

/**
 * Cadenas principales de TV para España (sin duplicados, hasta `max`, en orden de sortOrder).
 * @param {Array<Record<string, any>>|null|undefined} broadcasts
 * @param {number} [max]
 */
export function spainTvChannels(broadcasts, max = 3) {
  if (!Array.isArray(broadcasts) || !broadcasts.length) return [];
  const visible = broadcasts
    .filter(b => b && b.channel && (!b.country || ES_TV_COUNTRIES.has(String(b.country).toUpperCase())))
    .sort((a, b) => (Number(a.sortOrder ?? 9999) - Number(b.sortOrder ?? 9999))
      || String(a.id || '').localeCompare(String(b.id || '')));
  const seen = new Set();
  const out = [];
  for (const b of visible) {
    const label = String(b.channel).trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Cola de respuesta directa para la descripción de una jornada (ES y EN):
 * incluye hora real de salida/meta y cadenas principales en España (en ES)
 * cuando constan en los datos; si faltan datos o la jornada está cancelada,
 * devuelve el texto genérico de respaldo.
 * @param {{ rd: Record<string, any>, race?: Record<string, any>, broadcasts?: Array<Record<string, any>>, lang?: string }} opts
 */
export function stageDescriptionTail({ rd, race = {}, broadcasts = [], lang = 'es' }) {
  const isEn = lang === 'en';
  const fallback = isEn ? STAGE_DESC_FALLBACK_EN : STAGE_DESC_FALLBACK_ES;
  if (!rd || rd.isRestDay || rd.isCancelledDay || race?.isCancelled) return fallback;

  if (isEn) {
    const start = formatUtcTimeHHMM(rd.neutralStartTimeUtc, 'UTC');
    const finish = formatUtcTimeHHMM(rd.estimatedFinishTimeUtc, 'UTC');
    if (start && finish) return `Start ${start} GMT, finish ~${finish} GMT. Route, profile and TV.`;
    if (start) return `Start ${start} GMT. Route, profile and TV.`;
    if (finish) return `Finish ~${finish} GMT. Route, profile and TV.`;
    return fallback;
  }

  const start = formatUtcTimeHHMM(rd.neutralStartTimeUtc, 'Europe/Madrid');
  const finish = formatUtcTimeHHMM(rd.estimatedFinishTimeUtc, 'Europe/Madrid');
  let horario = '';
  if (start && finish) horario = `Salida ${start}, meta ~${finish} (hora peninsular).`;
  else if (start) horario = `Salida ${start} (hora peninsular).`;
  else if (finish) horario = `Meta ~${finish} (hora peninsular).`;

  const channels = spainTvChannels(broadcasts, 3);
  const tv = channels.length ? `TV en España: ${channels.join(', ')}.` : '';

  if (horario && tv) return `${horario} ${tv}`;
  if (horario) return `${horario} Recorrido, perfil y TV.`;
  if (tv) return `${tv} Horarios, recorrido y perfil.`;
  return fallback;
}

/** Normaliza fecha de publicación/subida para VideoObject (ISO 8601). */
export function normalizeVideoUploadDate(uploadDate, fallbackDateKey = '') {
  const raw = typeof uploadDate === 'string' ? uploadDate.trim() : '';
  if (raw && /^\d{4}-\d{2}-\d{2}T/.test(raw) && Number.isFinite(Date.parse(raw))) {
    return raw;
  }
  const key = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw
    : (typeof fallbackDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDateKey.trim()) ? fallbackDateKey.trim() : '');
  return key ? `${key}T12:00:00Z` : null;
}

/**
 * Construye un nodo schema.org VideoObject limpio o null si faltan nombre o URL válida.
 * @param {{ name?: string, description?: string, url?: string, embeddable?: boolean|null, uploadDate?: string|null, dateKey?: string|null, channel?: string|null, thumbnailUrl?: string|null }} opts
 */
export function buildVideoObject({ name, description, url, embeddable = null, uploadDate = null, dateKey = null, channel = null, thumbnailUrl = null }) {
  const cleanName = String(name || '').trim();
  const cleanUrl = typeof url === 'string' ? url.trim() : '';
  if (!cleanName || !/^https?:\/\//i.test(cleanUrl)) return null;
  const ytId = extractYouTubeId(cleanUrl);
  const embedUrl = ytId && embeddable !== false ? `https://www.youtube.com/embed/${ytId}` : null;
  const thumb = (typeof thumbnailUrl === 'string' && /^https?:\/\//i.test(thumbnailUrl.trim()))
    ? thumbnailUrl.trim()
    : (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : DEFAULT_VIDEO_THUMBNAIL);
  const isoUpload = normalizeVideoUploadDate(uploadDate, dateKey || '');
  const cleanDesc = String(description || cleanName).trim();
  const cleanChannel = typeof channel === 'string' ? channel.trim() : '';

  /** @type {Record<string, any>} */
  const obj = {
    '@type': 'VideoObject',
    name: cleanName,
    description: cleanDesc,
    thumbnailUrl: thumb,
    contentUrl: cleanUrl,
  };
  if (embedUrl) obj.embedUrl = embedUrl;
  if (isoUpload) obj.uploadDate = isoUpload;
  if (cleanChannel) obj.publisher = { '@type': 'Organization', name: cleanChannel };
  return obj;
}

/** Envuelve 1 o más VideoObject en un bloque JSON-LD con @context (o null si está vacío). */
export function videosJsonLdPayload(videoObjects) {
  const list = Array.isArray(videoObjects) ? videoObjects.filter(Boolean) : [];
  if (!list.length) return null;
  if (list.length === 1) return { '@context': 'https://schema.org', ...list[0] };
  return { '@context': 'https://schema.org', '@graph': list };
}

function roadVideoKindLabel(kind, isOneDay, isEn) {
  if (kind === 'full') return isEn ? (isOneDay ? 'Full race' : 'Full stage') : (isOneDay ? 'Carrera completa' : 'Etapa completa');
  if (kind === 'summary') return isEn ? 'Highlights' : 'Resumen';
  if (kind === 'last_km') return isEn ? 'Final kilometres' : 'Último kilómetro';
  return isEn ? 'Video' : 'Vídeo';
}

function roadStageHeading(rd, race, isEn) {
  const name = (isEn ? (race?.nameEn || race?.name) : race?.name) || '';
  const year = race?.year ? ` ${race.year}` : '';
  const base = `${name}${year}`.trim();
  if (race?.raceFormat === 'one_day' || rd?.stageNumber == null || rd?.stageNumber === '') return base;
  const num = Number(rd.stageNumber);
  const label = num === 0 ? (isEn ? 'Prologue' : 'Prólogo') : `${isEn ? 'Stage' : 'Etapa'} ${num}${rd._stageSuffix || ''}`;
  return base ? `${base} - ${label}` : label;
}

/**
 * VideoObjects para una jornada de carretera (estrictamente alineados con stageVideoEntries).
 * @param {{ rd: Record<string, any>, race: Record<string, any>, videos?: Array<Record<string, any>>, broadcasts?: Array<Record<string, any>>, hasResults?: boolean, lang?: string }} opts
 */
export function stageVideoObjects({ rd, race, videos = [], broadcasts = [], hasResults = false, lang = 'es' }) {
  if (!rd || rd.isRestDay || rd.isCancelledDay || race?.isCancelled) return [];
  const isEn = lang === 'en';
  const isOneDay = race?.raceFormat === 'one_day';
  const heading = roadStageHeading(rd, race, isEn);
  const entries = stageVideoEntries({
    broadcasts: /** @type {any} */ (broadcasts),
    videos: /** @type {any} */ (videos),
    hasResults,
    isCancelled: false,
  });
  const updatedByKey = new Map();
  for (const v of videos || []) {
    if (v?.url && v.updatedAt) updatedByKey.set(videoKey(v.url), v.updatedAt);
  }
  const out = [];
  for (const entry of entries) {
    const rawTitle = (isEn ? (entry.titleEn || entry.title) : entry.title) || roadVideoKindLabel(entry.kind, isOneDay, isEn);
    const fullName = heading ? `${heading}: ${rawTitle}` : rawTitle;
    const desc = entry.channel ? `${fullName} (${entry.channel}).` : fullName;
    const vo = buildVideoObject({
      name: fullName,
      description: desc,
      url: entry.url,
      embeddable: entry.embeddable,
      uploadDate: updatedByKey.get(videoKey(entry.url)) || null,
      dateKey: rd.dateKey || null,
      channel: entry.channel || null,
    });
    if (vo) out.push(vo);
  }
  return out;
}

/**
 * VideoObjects para una ficha de ciclocross (estrictamente alineados con model.videos).
 * @param {{ race: Record<string, any>, videos?: Array<Record<string, any>>, lang?: string }} opts
 */
export function cxVideoObjects({ race, videos = [], lang = 'es' }) {
  if (!race || race.isCancelled || !Array.isArray(videos) || !videos.length) return [];
  const isEn = lang === 'en';
  const raceTitle = (isEn ? (race.nameEn || race.name) : race.name) || '';
  const seen = new Set();
  const out = [];
  for (const video of videos) {
    if (!video?.url) continue;
    const key = videoKey(video.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const rawTitle = (isEn ? (video.titleEn || video.title) : video.title) || (video.fullRace ? (isEn ? 'Full race' : 'Carrera completa') : (isEn ? 'Video' : 'Vídeo'));
    const fullName = raceTitle ? `${raceTitle}: ${rawTitle}` : rawTitle;
    const desc = video.channel ? `${fullName} (${video.channel}).` : fullName;
    const vo = buildVideoObject({
      name: fullName,
      description: desc,
      url: video.url,
      embeddable: video.embeddable ?? null,
      uploadDate: video.updatedAt || null,
      dateKey: video.dateKey || race.dateKey || null,
      channel: video.channel || null,
    });
    if (vo) out.push(vo);
  }
  return out;
}

/**
 * VideoObjects para la portada /videos/ y /en/videos/, alineados estrictamente con
 * los días visibles de la vista inicial pintada en el HTML.
 * @param {{ days: Array<{ date: string, entries: Array<Record<string, any>> }>, lang?: string, maxItems?: number }} opts
 */
export function videoFeedObjects({ days = [], lang = 'es', maxItems = 40 }) {
  const isEn = lang === 'en';
  const seen = new Set();
  const out = [];
  for (const day of days) {
    for (const entry of day.entries || []) {
      const heading = entry.discipline === 'cx'
        ? ((isEn ? (entry.race?.nameEn || entry.race?.name) : entry.race?.name) || '')
        : roadStageHeading(entry.rd, entry.race, isEn);
      const isOneDay = entry.race?.raceFormat === 'one_day';
      for (const video of entry.videos || []) {
        if (!video?.url) continue;
        const key = videoKey(video.url);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const rawTitle = (isEn ? (video.titleEn || video.title) : video.title)
          || (entry.discipline === 'cx'
            ? (video.fullRace ? (isEn ? 'Full race' : 'Carrera completa') : (isEn ? 'Video' : 'Vídeo'))
            : roadVideoKindLabel(video.kind, isOneDay, isEn));
        const fullName = heading ? `${heading}: ${rawTitle}` : rawTitle;
        const desc = video.channel ? `${fullName} (${video.channel}).` : fullName;
        const vo = buildVideoObject({
          name: fullName,
          description: desc,
          url: video.url,
          embeddable: video.embeddable ?? null,
          uploadDate: video.updatedAt || null,
          dateKey: day.date || entry.date || null,
          channel: video.channel || null,
        });
        if (vo) {
          out.push(vo);
          if (out.length >= maxItems) return out;
        }
      }
    }
  }
  return out;
}

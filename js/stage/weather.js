import { esc, SEP } from '../shared/html.js';
import { t } from '../i18n.js';

// Columna «Tiempo» de la tarjeta Horario. Lee public.race_weather (la escribe el
// VPS cada 4 horas; contrato en docs/memory/meteorologia.md). Los clientes no
// llaman a MET. Sin DOM: el HTML es el mismo en el build y en el navegador.

const PATHS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  cloudSun: '<path d="M12 2v2m-7.07.93 1.41 1.41M20 12h2m-2.93-7.07-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
  cloudMoon: '<path d="M13 16a3 3 0 0 1 0 6H7a5 5 0 1 1 4.9-6Z"/><path d="M10.1 9A6 6 0 0 1 16 4a4.24 4.24 0 0 0 6 6 6 6 0 0 1-3 5.197"/>',
  cloudRain: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 14v6M8 14v6M12 16v6"/>',
  cloudDrizzle: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M8 19v1M8 14v1M16 19v1M16 14v1M12 21v1M12 16v1"/>',
  cloudLightning: '<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973M13 12l-3 5h4l-3 5"/>',
  cloudSnow: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01"/>',
  cloudHail: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 14v2M8 14v2M16 20h.01M8 20h.01M12 16v2M12 22h.01"/>',
  cloudFog: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 17H7M17 21H9"/>',
  cloudSunRain: '<path d="M12 2v2m-7.07.93 1.41 1.41M20 12h2m-2.93-7.07-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M3 20a5 5 0 1 1 8.9-4H13a3 3 0 0 1 2 5.24M11 20v2M7 19v2"/>',
  cloudMoonRain: '<path d="M11 20v2M7 19v2M3 20a5 5 0 1 1 8.9-4H13a3 3 0 0 1 2 5.24"/><path d="M18.376 14.512a6 6 0 0 0 3.461-4.127c.148-.625-.659-.97-1.248-.714a4 4 0 0 1-5.259-5.26c.255-.589-.09-1.395-.716-1.248a6 6 0 0 0-4.594 5.36"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15M9 3.236v15"/>',
};

const svg = (key, cls, extra = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${PATHS[key]}</svg>`;

export const weatherIconSvg = (icon, cls) => svg(icon, cls);

// Código symbol de MET (con _day/_night) → icono Lucide y clave de condición.
export function symbolInfo(symbol) {
  const night = /_night$/.test(symbol || '');
  const base = String(symbol || '').replace(/_(day|night|polartwilight)$/, '');
  const thunder = base.includes('thunder');
  const bare = base.replace('andthunder', '');
  let cond, icon;
  if (thunder) { cond = 'thunder'; icon = 'cloudLightning'; }
  else if (bare === 'clearsky') { cond = 'clear'; icon = night ? 'moon' : 'sun'; }
  else if (bare === 'fair') { cond = 'fair'; icon = night ? 'cloudMoon' : 'cloudSun'; }
  else if (bare === 'partlycloudy') { cond = 'partly'; icon = night ? 'cloudMoon' : 'cloudSun'; }
  else if (bare === 'cloudy') { cond = 'cloudy'; icon = 'cloud'; }
  else if (bare === 'fog') { cond = 'fog'; icon = 'cloudFog'; }
  else if (/sleet/.test(bare)) { cond = 'sleet'; icon = 'cloudHail'; }
  else if (/snow/.test(bare)) { cond = 'snow'; icon = 'cloudSnow'; }
  else if (/showers/.test(bare)) { cond = 'showers'; icon = night ? 'cloudMoonRain' : 'cloudSunRain'; }
  else if (/drizzle/.test(bare)) { cond = 'drizzle'; icon = 'cloudDrizzle'; }
  else if (/heavyrain/.test(bare)) { cond = 'heavyRain'; icon = 'cloudRain'; }
  else if (/rain/.test(bare)) { cond = 'rain'; icon = 'cloudRain'; }
  else { cond = 'cloudy'; icon = 'cloud'; }
  return { cond, icon };
}

function madridToday(now) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(now);
}

// Fila de race_weather → datos de la columna, o null si no hay que mostrarla:
// sin fila o sin resumen v1, y jornada disputada pasado el final del día siguiente.
export function weatherView(row, rd, now = new Date()) {
  const s = row?.summary;
  if (!s || s.v !== 1 || typeof s.tempC !== 'number' || typeof s.windKmh !== 'number' || typeof s.windFromDeg !== 'number') return null;
  if (rd?.dateKey) {
    const next = new Date(`${rd.dateKey}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    if (madridToday(now) > next.toISOString().slice(0, 10)) return null;
  }
  const { cond, icon } = symbolInfo(s.symbol);
  return { cond, icon, temp: Math.round(s.tempC), wind: Math.round(s.windKmh), fromDeg: s.windFromDeg, approx: !!s.approx };
}

const compassIndex = deg => Math.round((((deg % 360) + 360) % 360) / 45) % 8;

export function weatherAriaLabel(view, rd) {
  const dir = t('stage.weather.dir')[compassIndex(view.fromDeg)];
  const place = rd?.startLocation;
  const where = place ? `${t('stage.weather.srStart')}, ${place}` : t('stage.weather.srStart');
  return t(view.approx ? 'stage.weather.srApprox' : 'stage.weather.sr', {
    where, cond: t(`stage.weather.cond.${view.cond}`), temp: view.temp, dir, speed: view.wind,
  });
}

// Bloque derecho de la tarjeta Horario. `mapUrl`: acceso «Mapa del tiempo»
// (solo con GPX y previsión horaria).
export function weatherBlockHtml(view, rd, { mapUrl = null } = {}) {
  const label = esc(weatherAriaLabel(view, rd));
  const approx = view.approx ? '≈' : '';
  const link = mapUrl && !view.approx
    ? `<a class="weather-col__map" href="${esc(mapUrl)}">${svg('map', 'weather-col__map-icon')}<span>${t('stage.weather.mapLink')}</span></a>`
    : '';
  return `<div class="route-grid__block route-grid__block--weather">
          <div class="route-grid__title" data-tooltip="${esc(t('stage.weather.source'))}">${t('stage.weather.title')}</div>
          <div class="route-grid__body weather-col">
            <div class="weather-col__main" role="img" aria-label="${label}">
              ${svg('' + view.icon, 'weather-col__icon')}<span class="weather-col__temp" aria-hidden="true">${approx}${view.temp}°</span>
            </div>
            <div class="weather-col__wind" aria-hidden="true">
              <span>${t('stage.weather.dirShort')[compassIndex(view.fromDeg)]} ${view.wind} km/h</span>
            </div>
            ${link}
          </div>
        </div>`;
}

// Tiempo en la cabecera de la tarjeta Horarios de ciclocross: icono, temperatura y
// viento en una línea, a la derecha del título. `place`: la sede, para el lector de pantalla.
export function weatherInlineHtml(view, place) {
  const where = place || t('stage.weather.title');
  const label = esc(t(view.approx ? 'stage.weather.srApprox' : 'stage.weather.sr', {
    where, cond: t(`stage.weather.cond.${view.cond}`), temp: view.temp, dir: t('stage.weather.dir')[compassIndex(view.fromDeg)], speed: view.wind,
  }));
  return `<span class="weather-inline" role="img" aria-label="${label}" title="${esc(t('stage.weather.source'))}">`
    + `${svg(view.icon, 'weather-inline__icon')}<span class="weather-inline__temp" aria-hidden="true">${view.approx ? '≈' : ''}${view.temp}°</span>`
    + `${SEP.trim()}<span class="weather-inline__wind" aria-hidden="true">${t('stage.weather.dirShort')[compassIndex(view.fromDeg)]} ${view.wind} km/h</span></span>`;
}

// ── Lectura ─────────────────────────────────────────────────────────────────
const cache = new Map();

/** Fila con la capa del «Mapa del tiempo» (segments y points); solo la pide la pantalla del mapa. */
export function loadRaceWeatherMap(supabase, raceDayId) {
  if (!raceDayId) return Promise.resolve(null);
  return Promise.resolve(
    supabase.from('race_weather').select('status,summary,segments,points,forecastIssuedAt').eq('raceDayId', raceDayId).maybeSingle()
  ).then(({ data, error }) => (error ? null : data)).catch(() => null);
}

function loadRow(supabase, column, id) {
  if (!id) return Promise.resolve(null);
  const key = `${column}:${id}`;
  if (!cache.has(key)) {
    cache.set(key, Promise.resolve(
      supabase.from('race_weather').select('status,summary,windowStartUtc,windowEndUtc,forecastIssuedAt').eq(column, id).maybeSingle()
    ).then(({ data, error }) => (error ? null : data)).catch(() => null));
  }
  return cache.get(key);
}

/** Fila de race_weather de la jornada (null si no hay). Una lectura por jornada y página. */
export const loadRaceWeather = (supabase, raceDayId) => loadRow(supabase, 'raceDayId', raceDayId);

/** Fila de race_weather de una carrera de ciclocross (null si no hay). */
export const loadCxRaceWeather = (supabase, cxRaceId) => loadRow(supabase, 'cxRaceId', cxRaceId);

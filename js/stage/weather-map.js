// Capa del «Mapa del tiempo» dentro del mapa 3D (js/route-map.js): franja de viento
// lateral junto al trazado, flechas de viento y marcadores de tiempo, con su
// leyenda y la línea de MET Norway en el panel (i). Datos de race_weather.segments
// y points, calculados por el VPS (scripts/weather/route-weather.mjs; contrato en
// docs/memory/meteorologia.md). Nada se abre al pulsar.
import { formatTimeUser } from '../shared/times.js';
import { t as defaultT } from '../i18n.js';
import { symbolInfo, weatherView, weatherIconSvg } from './weather.js';

export const STRIPE_COLORS = { 1: '#F5C542', 2: '#E8590C', 3: '#8E1B4F' };
const STRIPE_W = 5;
const STRIPE_OFFSET = 3.5 + 1 + STRIPE_W / 2; // casing del trazado, hueco y media franja
const MET_URL = 'https://www.met.no/en';

const LEGEND_KEYS = { 1: 'moderate', 2: 'strong', 3: 'veryStrong' };
const ARROW_PATH = '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>';
const compassIndex = deg => Math.round((((deg % 360) + 360) % 360) / 45) % 8;

/** Datos de la capa, o null si la jornada no la lleva: sin fila o fuera de plazo
 *  (mismas reglas que la columna «Tiempo»), previsión aproximada o sin capa. */
export function weatherMapData(row, rd, now = new Date()) {
  const view = weatherView(row, rd, now);
  if (!view || view.approx) return null;
  const seg = row?.segments, pts = row?.points;
  if (seg?.v !== 1 || pts?.v !== 1 || !Array.isArray(seg.stripes) || !Array.isArray(pts.markers) || !Array.isArray(pts.arrows)) return null;
  if (!seg.stripes.length && !pts.markers.length && !pts.arrows.length) return null;
  return { stripes: seg.itt ? [] : seg.stripes, mountain: !!seg.mountain, markers: pts.markers, arrows: pts.arrows, issuedAt: row.forecastIssuedAt ?? null };
}

/** Línea del panel (i): «Datos de MET Norway, previsión de las 09:20». */
export function weatherCreditHtml(data, t = defaultT) {
  const time = data.issuedAt ? formatTimeUser(data.issuedAt)?.display : null;
  const link = `<a href="${MET_URL}" target="_blank" rel="noopener">${t('map.info.metNorway')}</a>`;
  return time ? t('map.info.weatherSource', { source: link, time }) : link;
}

function arrowImage(dark) {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const g = c.getContext('2d');
  g.translate(24, 24); g.lineCap = 'round'; g.lineJoin = 'round';
  const path = () => { g.beginPath(); g.moveTo(0, 14); g.lineTo(0, -13); g.moveTo(-9, -4); g.lineTo(0, -13); g.lineTo(9, -4); };
  path(); g.strokeStyle = dark ? '#1f1f1f' : '#ffffff'; g.lineWidth = 9; g.stroke();
  path(); g.strokeStyle = dark ? '#ffffff' : '#202124'; g.lineWidth = 4; g.stroke();
  return g.getImageData(0, 0, 48, 48);
}

/**
 * Monta la capa sobre un mapa de mountRouteMap. `host` es el .cc-map-wrap (para la
 * leyenda). `isDark()` dice el tema; las capas se rehacen tras cada setStyle.
 */
export function mountWeatherLayer(map, host, data, { t = defaultT, lang = 'es', isDark = () => false } = {}) {
  const stripes = { type: 'FeatureCollection', features: data.stripes.map(s => ({
    type: 'Feature', properties: { c: s.c, side: s.side }, geometry: { type: 'LineString', coordinates: s.coords },
  })) };
  const arrows = { type: 'FeatureCollection', features: data.arrows.map(a => ({
    type: 'Feature', properties: { r: a.toDeg }, geometry: { type: 'Point', coordinates: [a.lon, a.lat] },
  })) };
  const opacity = data.mountain ? 0.75 : 1;

  const addLayers = () => {
    const dark = isDark();
    const before = map.getLayer('route-line') ? 'route-line' : undefined;
    const offset = ['*', ['case', ['==', ['get', 'side'], 'R'], 1, -1], STRIPE_OFFSET];
    if (!map.getSource('wx-stripes')) map.addSource('wx-stripes', { type: 'geojson', data: stripes });
    if (!map.getLayer('wx-stripe-edge')) map.addLayer({ id: 'wx-stripe-edge', type: 'line', source: 'wx-stripes', layout: { 'line-join': 'round' },
      paint: { 'line-color': dark ? '#ffffff' : '#3c4043', 'line-width': STRIPE_W + 2, 'line-offset': offset, 'line-opacity': opacity } }, before);
    if (!map.getLayer('wx-stripe')) map.addLayer({ id: 'wx-stripe', type: 'line', source: 'wx-stripes', layout: { 'line-join': 'round' },
      paint: { 'line-color': ['match', ['get', 'c'], 1, STRIPE_COLORS[1], 2, STRIPE_COLORS[2], STRIPE_COLORS[3]],
        'line-width': STRIPE_W, 'line-offset': offset, 'line-opacity': opacity } }, before);
    if (map.hasImage('wx-arrow')) map.removeImage('wx-arrow');
    map.addImage('wx-arrow', arrowImage(dark), { pixelRatio: 2 });
    if (!map.getSource('wx-arrows')) map.addSource('wx-arrows', { type: 'geojson', data: arrows });
    if (!map.getLayer('wx-arrows')) map.addLayer({ id: 'wx-arrows', type: 'symbol', source: 'wx-arrows',
      layout: { 'icon-image': 'wx-arrow', 'icon-rotate': ['get', 'r'], 'icon-rotation-alignment': 'map',
        'icon-pitch-alignment': 'map', 'icon-offset': [0, -16], 'icon-allow-overlap': false, 'icon-padding': 8 } });
  };
  if (map.getLayer('route-line')) addLayers();
  map.on('style.load', addLayers);

  // Marcadores: icono, temperatura con la flecha del viento y hora de paso. La flecha
  // apunta hacia donde sopla y compensa el giro del mapa.
  const nodes = data.markers.map(m => {
    const el = document.createElement('div');
    el.className = 'cc-map-wx';
    const { cond, icon } = symbolInfo(m.symbol);
    const time = formatTimeUser(m.passUtc)?.display ?? '';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', t('map.weatherMarkerSr', {
      km: Number(m.km).toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES'), time, cond: t(`stage.weather.cond.${cond}`),
      temp: m.tempC, dir: t('stage.weather.dir')[compassIndex(m.windFromDeg)],
    }));
    el.innerHTML = `${weatherIconSvg(icon, 'cc-map-wx__icon')}<span class="cc-map-wx__temp" aria-hidden="true">${m.tempC}°<svg class="cc-map-wx__wind" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ARROW_PATH}</svg></span><span class="cc-map-wx__time" aria-hidden="true">${time}</span>`;
    new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -10] }).setLngLat([m.lon, m.lat]).addTo(map);
    return { el: el.querySelector('.cc-map-wx__wind'), to: (m.windFromDeg + 180) % 360 };
  });
  const turn = () => nodes.forEach(n => { n.el.style.transform = `rotate(${n.to - map.getBearing()}deg)`; });
  turn();
  map.on('rotate', turn);

  // Leyenda: solo la intensidad, y solo si hay franjas (no en contrarreloj).
  if (data.stripes.length) {
    const legend = document.createElement('div');
    legend.className = 'cc-map-wx-legend';
    legend.innerHTML = `<span class="cc-map-wx-legend__title">${t('map.legend.crosswind')}</span>${[1, 2, 3].map(c =>
      `<span class="cc-map-wx-legend__item"><i style="background:${STRIPE_COLORS[c]}"></i>${t(`map.legend.${LEGEND_KEYS[c]}`)}</span>`).join('')}`;
    host.appendChild(legend);
  }
  map.setWeatherCredit?.(weatherCreditHtml(data, t));
}

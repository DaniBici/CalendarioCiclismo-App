// Mapa del recorrido con Puntos clave al lado: montaje común de js/mapa-pub.js
// y de la página publicada (tools/publicacion/cliente/mapa.js).
import { mountRouteMap } from '../route-map.js';
import { getLang } from '../i18n.js';
import { mountStageKeyPoints } from './profile.js';
import { supabase } from '../shared/supabase.js';
import { loadRaceWeatherMap } from './weather.js';
import { mountWeatherLayer, weatherMapData } from './weather-map.js';

// `weatherClient`: el de Supabase o, en la web publicada, el estático sobre d/tiempo-mapa.json.
export function mountStageMap(host, { rd, race, timeZoneLabel = null, weatherClient = supabase }) {
  if (!host) return;
  const panel = host.parentElement.querySelector('.stage-key-panel');
  const ready = mountRouteMap(host, {
    gpxUrl: rd.routeGpxUrl, distanceKm: rd.distanceKm, colorHex: race?.colorHex,
    elevationProfile: rd.elevationProfile, summits: rd.profileSummits ?? [], waypoints: rd.profileWaypoints ?? [],
    primaryType: rd.primaryType, lang: getLang() === 'en' ? 'en' : 'es',
  });
  // Capa del tiempo: solo con previsión horaria sobre el trazado (de hoy a pasado mañana).
  if (rd.id && !rd.isCancelledDay) {
    Promise.all([ready, loadRaceWeatherMap(weatherClient, rd.id)]).then(([map, row]) => {
      const data = map && weatherMapData(row, rd);
      if (data) mountWeatherLayer(map, host, data, { lang: getLang() === 'en' ? 'en' : 'es', isDark: () => !document.documentElement.classList.contains('light') });
    });
  }
  if (!panel) return;
  mountStageKeyPoints(panel, { day: rd, race, timeZoneLabel,
    onSelect: (from, to) => ready.then(map => map?.selectRoute(from, to)),
    onCursor: km => ready.then(map => map?.showRouteKm(km)) });
}

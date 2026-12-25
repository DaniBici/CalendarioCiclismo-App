import { supabase } from '../shared/supabase.js';
import { enBase } from '../shared/urls.js';
import { getLang } from '../i18n.js';
import { loadRaceWeather, weatherView, weatherBlockHtml } from './weather.js';

// Añade la columna «Tiempo» a la tarjeta Horario ya pintada (la del build o la
// del navegador). Sin fila, sin resumen o fuera de plazo, la tarjeta queda como
// está. «Mapa del tiempo» enlaza al mismo mapa 3D que «Mapa 3D»: solo con GPX,
// previsión horaria y fuera de la propia página del mapa. `client`: el de Supabase o,
// en la web publicada, el estático sobre d/tiempo.json (tools/publicacion/cliente/tiempo.js).
function weatherMapUrl(rd) {
  if (!rd.routeGpxUrl) return null;
  const isEn = getLang() === 'en';
  const slug = isEn ? (rd.slugEn || rd.slug) : rd.slug;
  if (slug) return `${isEn ? `${enBase()}/route-map/` : '/mapa/'}${encodeURIComponent(slug)}/`;
  return isEn ? `${enBase()}/route-map/?id=${rd.id}` : `/mapa.html?id=${rd.id}`;
}

export async function mountStageWeather(root, rd, { view = 'jornada', client = supabase } = {}) {
  if (!root || !rd?.id || rd.isCancelledDay) return;
  const row = await loadRaceWeather(client, rd.id);
  const data = weatherView(row, rd);
  const grid = root.querySelector('.jornada-section--schedule .route-grid');
  if (!data || !grid || grid.querySelector('.route-grid__block--weather')) return;
  grid.classList.add('route-grid--weather');
  grid.insertAdjacentHTML('beforeend', weatherBlockHtml(data, rd, { mapUrl: view === 'mapa' ? null : weatherMapUrl(rd) }));
}

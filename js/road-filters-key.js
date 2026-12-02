// Selección guardada del filtro de carretera (js/race-filters.js) y conversión
// de la anterior a «Campeonatos». Sin dependencias: lo incluyen los scripts
// previos al primer pintado (tools/publicacion/cliente/).

export const ROAD_FILTERS_KEY = 'cc_road_filters_2';

// Hasta el 2026-12-02 el Mundial contaba en WorldTour, y los Continentales y
// Nacionales, en Profesional.
const KEY_WITHOUT_CHAMPIONSHIPS = 'cc_road_filters';

/** Convierte una vez la selección guardada con los tres niveles anteriores:
 *  quien tenía Profesional ya veía los Continentales y Nacionales. */
export function upgradeRoadFilters() {
  try {
    const raw = localStorage.getItem(KEY_WITHOUT_CHAMPIONSHIPS);
    if (raw == null) return;
    localStorage.removeItem(KEY_WITHOUT_CHAMPIONSHIPS);
    if (localStorage.getItem(ROAD_FILTERS_KEY) != null) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return;
    if (Array.isArray(saved.level) && saved.level.includes('pro')) saved.level.push('champ');
    localStorage.setItem(ROAD_FILTERS_KEY, JSON.stringify(saved));
  } catch { /* Sin almacenamiento o selección ilegible: todo marcado. */ }
}

// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — filtros y cuerpo de la página
//  Lo comparten el cliente de reserva (js/proximas.js) y la isla de la página publicada
//  (tools/publicacion/cliente/isla-proximas.js): qué filtros tiene cada disciplina y cómo se
//  pinta el cuerpo con las filas que pasan el filtro.
// ─────────────────────────────────────────────────────────────────
import {cxSeason} from './cx/presentation.js';
import {cxTournamentRounds} from './services/cx-data.js';
import {proximasCx} from './services/proximas.js';
import {proximasRoad} from './services/proximas-road.js';
import {proximasCxHtml} from './proximas-cx.js';
import {proximasRoadHtml} from './proximas-road.js';
import {CX_FILTERS_KEY,ROAD_FILTERS_KEY,cxFilterGroups,loadCxFilters,cxRaceMatches,ROAD_FILTER_GROUPS,loadRoadFilters,roadRaceMatches} from './race-filters.js';

export const PROXIMAS_FILTER_MENU={idPrefix:'proxFilter',activeClass:'agenda-filter-btn--active'};

/** Filtros de la disciplina (`'cx'` o `'road'`): grupos, clave de almacenamiento, carga y criterio. */
export function proximasFiltros(kind,lang) {
  const groups=kind==='cx'?cxFilterGroups(lang):ROAD_FILTER_GROUPS;
  return {
    groups,
    storageKey:kind==='cx'?CX_FILTERS_KEY:ROAD_FILTERS_KEY,
    load:()=>kind==='cx'?loadCxFilters(groups):loadRoadFilters(),
    matches:(race,filters)=>kind==='cx'?cxRaceMatches(race,filters,groups):roadRaceMatches(race,filters),
  };
}

/** HTML del cuerpo con las `rows` que pasan el filtro. `rondas`: filas de rondas de torneo (solo ciclocross). */
export function proximasCuerpoHtml({kind,rows,rondas=null,rondasExternas=null,now,lang,filtered=false}) {
  const en=lang==='en';
  const options={
    // «Calendario completo»: en ciclocross, la agenda de Hoy de ciclocross; en carretera, Calendario.
    lang,todayKey:now,calendarHref:kind==='cx'?(en?'/en/today/cyclocross/':'/hoy/ciclocross/'):(en?'/en/calendar/':'/calendario/'),
    resultsHref:kind==='cx'?(en?'/en/results/cyclocross/':'/resultados/ciclocross/'):(en?'/en/results/':'/resultados/'),
  };
  if(kind==='cx'){
    const season=cxSeason();
    return proximasCxHtml(proximasCx(rows,now,lang,{filtered}),{...options,rounds:cxTournamentRounds(rondas||rows,season,rondasExternas)});
  }
  return proximasRoadHtml(proximasRoad(rows,now),options);
}

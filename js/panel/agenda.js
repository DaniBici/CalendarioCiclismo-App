// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Carreras en memoria y agenda diaria de Resultados (sidebar)
// ─────────────────────────────────────────────────────────────────

import { panelAgendaItemHtml } from './catalog-ui.js';
import {
  supabase, countryFlag, stageLabel, esc, genderRank, grandTourRank, tsSeconds,
  categoryBadge, effectiveCountryCode, nameImpliesFemale,
} from '../shared.js';
import { annotateDoubleSectors } from '../services/races.js';
import { fetchAllRows } from '../services/paged-query.js';
import { compareChampionships } from '../campeonatos-config.js';
import { panelState } from './state.js';
import { loadedRaceYears, loadingRaceYears, uciRankSimple } from './helpers.js';
import { openEditor } from './jornada-editor.js';

// ── Carreras ──────────────────────────────────────────────────────
function sortRaces(arr) {
  return arr.sort((a, b) => grandTourRank(a) - grandTourRank(b)
    || uciRankSimple(a.uciCategory) - uciRankSimple(b.uciCategory)
    || (a.name || '').localeCompare(b.name || ''));
}

export function raceYearFromDateKey(dateKey = panelState.currentDateKey) {
  const year = Number(String(dateKey || '').slice(0, 4));
  return Number.isInteger(year) ? year : new Date().getFullYear();
}

export async function ensureRaceYearLoaded(year, { force = false } = {}) {
  const normalizedYear = Number(year);
  if (!Number.isInteger(normalizedYear)) return [];
  if (loadedRaceYears.has(normalizedYear) && !force) {
    return panelState.allRaces.filter(race => Number(race.year) === normalizedYear);
  }
  if (loadingRaceYears.has(normalizedYear)) return loadingRaceYears.get(normalizedYear);

  const request = fetchAllRows(() => supabase
    .from('races')
    .select('*')
    .eq('year', normalizedYear)
    .order('id'), 2000)
    .then(rows => {
      panelState.allRaces = panelState.allRaces.filter(race => Number(race.year) !== normalizedYear);
      panelState.allRaces.push(...rows);
      loadedRaceYears.add(normalizedYear);
      sortRaces(panelState.allRaces);
      return rows;
    })
    .finally(() => loadingRaceYears.delete(normalizedYear));

  loadingRaceYears.set(normalizedYear, request);
  return request;
}

export async function loadRaces() {
  await ensureRaceYearLoaded(raceYearFromDateKey());
}

// ── Sidebar: jornadas del día ─────────────────────────────────────
let sidebarRequest = 0;
export async function loadSidebar() {
  const request = ++sidebarRequest, dateKey = panelState.currentDateKey;
  const list = document.getElementById('sidebarList');
  list.innerHTML = '<div class="u-p-100 u-fs-2 u-c-dim">Cargando…</div>';

  try {
    const days = await loadPanelAgendaDay(dateKey);
    if (request !== sidebarRequest) return;
    renderRoadPanelAgenda(list, days);
  } catch (err) {
    if (request !== sidebarRequest) return;
    console.error(err);
    list.innerHTML = `<div class="u-p-100 u-c-error u-fs-2">Error al cargar</div>`;
  }
}

async function loadPanelAgendaDay(dateKey) {
    const [, { data: daysData, error }] = await Promise.all([
      ensureRaceYearLoaded(raceYearFromDateKey(dateKey)),
      supabase
        .from('race_days')
        .select('*')
        .eq('dateKey', dateKey),
    ]);
    if (error) throw error;
    let days = daysData || [];

    annotateDoubleSectors(days);

    // Enriquecer con datos de carrera
    days = days.map(rd => ({
      ...rd,
      _race: panelState.allRaces.find(r => r.id === rd.raceId) || {},
    }));

    // Ordenar
    days.sort((a, b) => {
      // Dos Campeonatos Nacionales: orden por país → línea/CRI → categoría
      // (mismo orden que el feed /resultados/ y Hoy/Mes; el rd da el primaryType).
      const cn = compareChampionships(a._race, a, b._race, b);
      if (cn != null && cn !== 0) return cn;
      const diff = uciRankSimple(a._race.uciCategory) - uciRankSimple(b._race.uciCategory);
      if (diff !== 0) return diff;
      const genDiff = genderRank(a._race.gender) - genderRank(b._race.gender);
      if (genDiff !== 0) return genDiff;
      const tA = tsSeconds(a.neutralStartTimeUtc) ?? 999999;
      const tB = tsSeconds(b.neutralStartTimeUtc) ?? 999999;
      if (tA !== tB) return tA - tB;
      return (a._race.name || '').localeCompare(b._race.name || '');
    });

    return days;
}

function renderRoadPanelAgenda(list, days) {
  list.innerHTML = '';
  if (!days.length) {
    list.innerHTML = `<div class="panel-empty u-px-100">No hay jornadas para este día</div>`;
    return;
  }
  // Una superficie con filas separadas por filete.
  const dayGroup = document.createElement('div');
  dayGroup.className = 'panel-list';
  list.appendChild(dayGroup);

  days.forEach(rd => {
    const item = document.createElement('div');
    item.className = 'sidebar-item' + (rd.id === panelState.currentRaceDayId ? ' active' : '');
    item.dataset.raceId = rd.raceId;
    item.dataset.raceName = rd._race.name || 'Sin carrera';

    const cc    = effectiveCountryCode(rd, rd._race);
    const flag  = countryFlag(cc);
    const name  = rd._race.name || 'Sin carrera';
    const stage = stageLabel(rd.stageNumber, rd._stageSuffix);
    const catBadge  = categoryBadge(rd._race.uciCategory, rd._race.gender === 'female' && !nameImpliesFemale(rd._race.name || ''));
    const statusBadge = rd.isRestDay
      ? '<span class="badge badge--type-rest">Descanso</span>'
      : rd.isCancelledDay
        ? '<span class="badge badge--type-cancelled">Cancelada</span>'
        : '';

    item.innerHTML = panelAgendaItemHtml({flagHtml:flag,name,detailHtml:esc(stage),badgesHtml:catBadge+(statusBadge ? ' '+statusBadge : '')});
    item.addEventListener('click', () => openEditor(rd.id));
    dayGroup.appendChild(item);
  });
}

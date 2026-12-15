// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Enlace UCI de carreras (race_uci_links)
// ─────────────────────────────────────────────────────────────────
//
// El editor de clasificaciones de Resultados enlaza o desenlaza la carrera de
// la jornada con su competitionId de DataRide. El matcher automático vive en
// scripts/results-fetchers/ y en la skill `cc-resultados-automaticos`.

import { supabase } from '../shared.js';
import { UCI_PANEL_OWNED_SOURCES } from './results.js';

// seasonId de DataRide por año de la carrera.
export const _UCI_SEASON = { 2026: 464, 2025: 444, 2024: 432, 2023: 414, 2022: 159, 2021: 150 };

// source: enlazar a mano un competitionId de DataRide SIGNIFICA "esta carrera va por
// UCI" → se escribe source='uci' para que el cron la recoja. Sin esto, una carrera que
// quedó en 'pdf' (volcado manual con la skill cc-resultados-pdf) seguía saltándose el
// cron para siempre aunque el panel dijera lo contrario (cazado con el Tour of
// Magnificent Qinghai 2026: el 'pdf' de la etapa 4 dejó mudo el volcado de la 5).
// NO se pisan las fuentes de CRONOMETRADOR (tissot/matsport/…): ahí el competitionId es
// sintético y su código propio manda; pasarlas a 'uci' en un re-guardado del enlace las
// rompería en silencio. Tampoco el HÍBRIDO (source='uci' + domtelCode) — ya es 'uci'.
export async function _writeUciLink(raceId, competitionId, seasonId = null, uciRaceId = 0) {
  const patch = {
    raceId,
    competitionId,
    disciplineId: 10,
    seasonId,
    uciRaceId,
    autoMatched: false,
    syncStatus: 'pending',
    updatedAt: new Date().toISOString(),
  };
  // Solo se toca `source` si la fuente actual NO es de cronometrador (null/'uci'/'pdf').
  // El upsert no puede leer-y-decidir en el mismo statement → lectura previa.
  let prevSource = null;
  try {
    const { data: cur } = await supabase.from('race_uci_links')
      .select('source').eq('raceId', raceId).maybeSingle();
    prevSource = cur ? cur.source : null;
    if (!cur || UCI_PANEL_OWNED_SOURCES.has(cur.source)) patch.source = 'uci';
  } catch { /* si la lectura falla, no tocar source: conservador */ }
  const { error } = await supabase.from('race_uci_links').upsert(patch, { onConflict: 'raceId' });
  if (!error) return { ok: true, sourceSetToUci: patch.source === 'uci', source: patch.source || prevSource };
  // El índice UNIQUE(competitionId,disciplineId,uciRaceId) impide que dos carreras
  // compartan la MISMA competición+prueba. Si choca, averiguar QUÉ carrera la tiene
  // (no-CN: par masc/fem sobre la misma competición; CN: la misma prueba ya enlazada).
  if (error.code === '23505' || /duplicate key|unique/i.test(error.message || '')) {
    let ownerName = '', ownerId = null;
    try {
      const { data } = await supabase.from('race_uci_links')
        .select('raceId').eq('competitionId', competitionId).eq('disciplineId', 10).eq('uciRaceId', uciRaceId).maybeSingle();
      if (data && data.raceId) {
        ownerId = data.raceId;
        const { data: r } = await supabase.from('races').select('name, year').eq('id', data.raceId).maybeSingle();
        ownerName = r ? `«${r.name}»${r.year ? ' (' + r.year + ')' : ''}` : `la carrera ${data.raceId}`;
      }
    } catch { /* el mensaje base ya informa */ }
    return { ok: false, conflict: true, ownerName, ownerId };
  }
  throw error;
}

export async function _deleteUciLink(raceId) {
  const { error } = await supabase.from('race_uci_links').delete().eq('raceId', raceId);
  if (error) throw error;
  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Resultados: inscritos resueltos por dorsal
// ─────────────────────────────────────────────────────────────────

import { supabase } from '../shared.js';

// Construye el mapa dorsal → rider para una carrera, leyendo la vista
// `startlist_riders_resolved`. La vista aplica la precedencia oficial:
//   1) Si startlist_riders.globalRiderId está set:
//        - races.gender = 'male'   → firstName/lastName de riders_men
//        - races.gender = 'female' → firstName/lastName de riders_women
//   2) Si no hay link (o gender no es male/female) → snapshot de
//      startlist_riders como fallback.
// Así el editor de clasificaciones consume la misma fuente de verdad que la
// página pública.
export async function buildResolvedRiderMapForRace(raceId) {
  const map = {};
  const { data, error } = await supabase
    .from('startlist_riders_resolved')
    .select('dorsal, firstName, lastName, countryCode, id, teamId, globalRiderId, currentTeamId')
    .eq('raceId', raceId);
  if (error) throw error;
  if (!data) return map;

  // Equipo de la STARTLIST (por dorsal): teamId aquí = PK de startlist_teams →
  // su teamId canónico → fila de `teams` (nombre e identidad).
  const teamIds = [...new Set(data.map(r => r.teamId).filter(Boolean))];
  let teamNames = {};      // PK startlist_teams → nombre
  let teamObjs = {};       // PK startlist_teams → fila teams (identidad)
  if (teamIds.length) {
    const { data: slTeams } = await supabase
      .from('startlist_teams').select('id, teamName, teamId').in('id', teamIds);
    const matchedTeamIds = [...new Set((slTeams || []).map(t => t.teamId).filter(Boolean))];
    let normalizedNames = {}, teamRowById = {};
    if (matchedTeamIds.length) {
      const { data: teamsData } = await supabase
        .from('teams').select('*').in('id', matchedTeamIds);
      (teamsData || []).forEach(t => { normalizedNames[t.id] = t.name; teamRowById[t.id] = t; });
    }
    (slTeams || []).forEach(t => {
      teamNames[t.id] = (t.teamId && normalizedNames[t.teamId]) || t.teamName || '';
      teamObjs[t.id]  = (t.teamId && teamRowById[t.teamId]) || null;
    });
  }
  // Equipo ACTUAL de cada corredor (currentTeamId → teams): es lo que la web
  // pinta cuando la fila no casa por dorsal (CN sin startlist). Se usa para el
  // fallback por globalRiderId, igual que `byRider` en js/resultados.js.
  const curIds = [...new Set(data.map(r => r.currentTeamId).filter(Boolean))];
  let curTeamById = {};
  if (curIds.length) {
    const { data: curTeams } = await supabase.from('teams').select('*').in('id', curIds);
    (curTeams || []).forEach(t => { curTeamById[t.id] = t; });
  }

  // Índice secundario por globalRiderId (companion no enumerable: los otros
  // consumidores solo leen map[dorsal], nunca iteran el objeto).
  const byGid = {};
  Object.defineProperty(map, '__byGid', { value: byGid, enumerable: false });

  data.forEach(r => {
    const slTeamObj = r.teamId ? (teamObjs[r.teamId] || null) : null;
    const curTeamObj = r.currentTeamId ? (curTeamById[r.currentTeamId] || null) : null;
    const entry = {
      id: r.id,
      dorsal: r.dorsal,
      firstName: r.firstName || '',
      lastName: r.lastName || '',
      name: `${r.firstName} ${r.lastName}`.trim(),
      // .team (string): equipo de la startlist por dorsal.
      team: teamNames[r.teamId] || '',
      countryCode: r.countryCode || '',
      // Objeto de equipo: startlist (por dorsal) o, en su defecto,
      // el equipo ACTUAL del corredor (por globalRiderId). Espejo de la cascada web.
      teamObj: slTeamObj || curTeamObj,
      // Nombre del equipo a MOSTRAR en el editor (auto-resuelto): el de startlist
      // o el actual del corredor.
      teamDisplay: teamNames[r.teamId] || curTeamObj?.name || '',
      globalRiderId: r.globalRiderId || null,
    };
    if (r.dorsal != null) map[r.dorsal] = entry;
    if (r.globalRiderId) byGid[r.globalRiderId] = entry;
  });
  return map;
}

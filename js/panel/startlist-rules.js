// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Reglas de asignación de equipos a una carrera
// ─────────────────────────────────────────────────────────────────
// Las usan los selectores de equipo de las clasificaciones (results-pickers.js):
// filtro por sexo de la carrera y validación de maillots especiales. El editor
// de inscritos se retiró: las inscripciones se cargan con agentes
// (cc-startlists-corredores).

import { panelState } from './state.js';

// ── Gate por sexo (equipo ↔ carrera) ────────────────────────────────────────
// Filtra la lista de equipos candidatos por el sexo de la carrera: excluye SOLO
// los equipos del sexo OPUESTO. Los del mismo sexo y los que aún no tienen sexo
// asignado (gender null) se mantienen. Si la carrera no tiene sexo (raceGender
// null), no se filtra nada. Esto evita que una startlist femenina se
// automatchee/asigne a un equipo masculino homónimo (y viceversa), error que
// "Women/Femmes" como stopword hace probable en findMatchingTeam.
export function _teamsFilteredByGender(teams, raceGender) {
  if (!raceGender) return [...teams];
  return teams.filter(t => !t.gender || t.gender === raceGender);
}

// Devuelve { ok:true } o { ok:false, reason } si el equipo elegido es del sexo
// OPUESTO al de la carrera. Un equipo sin sexo asignado (o carrera sin sexo) se permite.
export function _validateGenderMismatch(team, raceGender) {
  if (!team || !team.gender || !raceGender || team.gender === raceGender) return { ok: true };
  const label = s => (s === 'female' ? 'femenina/o' : s === 'male' ? 'masculina/o' : s);
  return {
    ok: false,
    reason: `«${team.name}» es un equipo ${label(team.gender)} y esta carrera es ${label(raceGender)}. Asigna el equipo del sexo correcto.`,
  };
}


// Valida que un equipo specialEdition sea compatible con la carrera en edición.
// Devuelve { ok:true } o { ok:false, reason } para bloquear la asignación.
// Reglas: si el specialEdition declara una carrera concreta (specialEditionRaceId),
// solo vale en esa carrera. Si declara un rango [validFrom..validTo], las fechas de
// la carrera deben caer dentro (validFrom null = sin límite inferior). Un specialEdition
// SIN vigencia declarada no se puede validar → se permite.
export function _validateSpecialEditionForRace(team, race) {
  if (!team || !team.specialEdition) return { ok: true };
  if (!race) return { ok: true };

  // Patrón 1: maillot atado a UNA carrera concreta.
  if (team.specialEditionRaceId) {
    if (team.specialEditionRaceId === race.id) return { ok: true };
    const target = panelState.allRaces.find(r => r.id === team.specialEditionRaceId);
    return {
      ok: false,
      reason: `«${team.name}» es un maillot especial reservado para ${target ? `«${target.name}»` : 'otra carrera'}. No corresponde a «${race.name}».`,
    };
  }

  // Patrón 2: rango de fechas (denominación de tramo).
  const from = team.specialEditionValidFrom || null;
  const to   = team.specialEditionValidTo   || null;
  if (from || to) {
    const rStart = race.startDate || race.endDate || null;
    const rEnd   = race.endDate   || race.startDate || null;
    if (!rStart || !rEnd) return { ok: true }; // carrera sin fechas → no se puede validar
    // Solapamiento de [rStart..rEnd] con [from..to] (límites null = abiertos).
    const afterFrom = !from || rEnd >= from;
    const beforeTo  = !to   || rStart <= to;
    if (afterFrom && beforeTo) return { ok: true };
    const rango = `${from || 'inicio de temporada'} → ${to || 'sin fin'}`;
    return {
      ok: false,
      reason: `«${team.name}» es un maillot especial vigente solo en ${rango}. «${race.name}» (${rStart}) queda fuera de ese tramo.`,
    };
  }

  return { ok: true }; // sin vigencia declarada
}

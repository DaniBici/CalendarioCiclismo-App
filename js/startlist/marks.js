// Distintivos de un corredor en la lista de inscritos, en orden: J/Y (opta a
// la clasificación de jóvenes), W o P (corredor del WorldTeam o del ProTeam
// inscrito con su filial), D (de la filial inscrito con la matriz) y S
// (stagiaire del equipo inscrito). Los calcula la vista
// startlist_riders_resolved (youthEligible, teamRole, isTrainee). Los usan la
// lista (js/inscritos-html.js) y el PDF (js/inscritos-pdf.js).
import { t } from '../i18n.js';

/** Orden fijo de la leyenda del PDF. */
export const RIDER_MARK_KINDS = ['youth', 'worldteam', 'proteam', 'development', 'trainee'];

const LETTERS = { worldteam: 'W', proteam: 'P', development: 'D', trainee: 'S' };
const KEYS = {
  youth: ['startlist.markYouth', 'startlist.markYouth'],
  worldteam: ['startlist.markWorldTeam', 'startlist.markWorldTeamFemale'],
  proteam: ['startlist.markProTeam', 'startlist.markProTeamFemale'],
  development: ['startlist.markDevelopment', 'startlist.markDevelopmentFemale'],
  trainee: ['startlist.markTrainee', 'startlist.markTraineeFemale'],
};

const SHORT_KEYS = {
  youth: 'startlist.markYouthShort', worldteam: 'startlist.markWorldTeamShort', proteam: 'startlist.markProTeamShort',
  development: 'startlist.markDevelopmentShort', trainee: 'startlist.markTraineeShort',
};

/**
 * Letra y textos de un distintivo: `label`, el del aviso; `short`, el de la
 * leyenda del PDF. `female`: carrera femenina.
 */
export function riderMark(kind, female) {
  return {
    kind,
    letter: kind === 'youth' ? t('startlist.markYouthLetter') : LETTERS[kind],
    label: t(KEYS[kind][female ? 1 : 0]),
    short: t(SHORT_KEYS[kind]),
  };
}

/** Distintivos del corredor `r` en una carrera de género `gender`. */
export function riderMarks(r, gender) {
  const female = gender === 'female';
  const kinds = [];
  if (r.youthEligible) kinds.push('youth');
  if (r.teamRole === 'worldteam' || r.teamRole === 'proteam' || r.teamRole === 'development') kinds.push(r.teamRole);
  if (r.isTrainee) kinds.push('trainee');
  return kinds.map(kind => riderMark(kind, female));
}

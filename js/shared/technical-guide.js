// @ts-check
import { firstTechnicalGuide } from '../services/races.js';
import { supabase } from './supabase.js';

const _technicalGuideCache = new Map();

// La guía técnica pertenece a toda la competición. `assets` conserva la FK a
// una jornada por compatibilidad, pero se reutiliza en cada etapa sin duplicar
// filas ni ficheros. Una sola consulta: la jornada embebida aporta la carrera
// y la fecha que ordena las guías.
/** @param {string} raceId */
export async function loadRaceTechnicalGuide(raceId) {
  if (!raceId) return null;
  if (_technicalGuideCache.has(raceId)) return _technicalGuideCache.get(raceId);
  const pending = (async () => {
    const { data: guides, error } = await supabase
      .from('assets').select('*,race_days!inner(dateKey)')
      .eq('race_days.raceId', raceId).eq('type', 'technicalGuide').order('id');
    return error ? null : firstTechnicalGuide(guides);
  })();
  _technicalGuideCache.set(raceId, pending);
  return pending;
}

/**
 * @param {Asset[]} [assets]
 * @param {Asset|null} [technicalGuide]
 */
export function withRaceTechnicalGuide(assets = [], technicalGuide = null) {
  const withoutGuide = assets.filter(asset => asset.type !== 'technicalGuide');
  return technicalGuide ? [technicalGuide, ...withoutGuide] : withoutGuide;
}

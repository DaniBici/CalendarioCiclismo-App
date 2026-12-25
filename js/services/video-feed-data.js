// Lecturas de la sección Vídeos (js/videos-feed.js) desde Supabase: las usa la
// página del sitio base. La publicada por el VPS cambia este módulo por
// tools/publicacion/cliente/videos-datos-estaticos.js, con las mismas funciones
// sobre los archivos que deja escritos el publicador.
import { supabase } from '../shared/supabase.js';
import { cxListedInAgenda, cxSeasonRounds, cxSeasonRows } from './cx-data.js';
import { fetchRoadVideoDays } from './video-feed-entries.js';
import { RESULTS_SEASON_START } from './result-feed-pagination.js';

const PROBE_ROWS = 1000;

/**
 * Marca de agua del sondeo: últimas escrituras de vídeos y de clasificaciones, y
 * el número de vídeos (una baja no mueve updatedAt).
 */
export async function videoFeedMark() {
  const [videos, stages, count] = await Promise.all([
    supabase.from('race_day_videos').select('updatedAt').order('updatedAt', { ascending: false }).limit(1),
    supabase.from('race_uci_stages').select('updatedAt').eq('keepForWeb', true).gt('rowCount', 0).order('updatedAt', { ascending: false }).limit(1),
    supabase.from('race_day_videos').select('id', { count: 'exact', head: true }),
  ]);
  if (videos.error) throw videos.error;
  if (stages.error) throw stages.error;
  return JSON.stringify([videos.data?.[0]?.updatedAt || null, stages.data?.[0]?.updatedAt || null, count.count ?? null]);
}

/** Una carga de la página: cada llamada a `videoFeedSource()` lee datos nuevos. */
export function videoFeedSource() {
  return {
    /** Jornadas de carretera con contenido de [fromKey, toKey]. */
    roadDays: (fromKey, toKey) => fetchRoadVideoDays(supabase, fromKey, toKey),
    /** Jornadas del último día con contenido hasta `toKey`. */
    roadAnchor: toKey => fetchRoadVideoDays(supabase, null, toKey),
    /**
     * Carreras con vídeo de los días anteriores a `beforeKey`, del más reciente al
     * más antiguo: [{ dateKey, race }], con lo que mira el filtro de carretera, y
     * si llegan al principio de la temporada.
     */
    async roadProbe(beforeKey) {
      const { data, error } = await supabase.from('race_days')
        .select('dateKey, race:races!inner(uciCategory, gender, name), race_day_videos!inner(id)')
        .lt('dateKey', beforeKey).gte('dateKey', RESULTS_SEASON_START)
        .order('dateKey', { ascending: false }).limit(PROBE_ROWS);
      return error || !data ? null : { rows: data, complete: data.length < PROBE_ROWS };
    },
    /** Pruebas de ciclocross de la temporada que lista la agenda del idioma y sus mangas. */
    async cxSeason(season, lang) {
      const [rows, rounds] = await Promise.all([cxSeasonRows(supabase, season), cxSeasonRounds(supabase, season).catch(() => null)]);
      return { races: rows.filter(race => cxListedInAgenda(race, lang)), rounds };
    },
  };
}

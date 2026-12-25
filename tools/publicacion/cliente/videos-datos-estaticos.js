// Lecturas de la sección Vídeos desde los archivos publicados, en lugar de
// js/services/video-feed-data.js (Supabase). Los escribe publicarVideos()
// (tools/publicacion/publicacion.mjs) y los describe familia-videos.mjs.
import { cxListedInAgenda } from '../../../js/services/cx-data.js';

const leer = ruta => fetch(ruta, { cache: 'no-cache' }).then(respuesta => {
  if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status}`);
  return respuesta.json();
});
// Un fallo no se guarda: la siguiente petición vuelve a leer.
const unaVez = lectura => {
  const leidas = new Map();
  return clave => {
    if (!leidas.has(clave)) leidas.set(clave, lectura(clave).catch(error => { leidas.delete(clave); throw error; }));
    return leidas.get(clave);
  };
};

/** Versión de lo publicado: se escribe detrás de los archivos que describe. */
export async function videoFeedMark() {
  const respuesta = await fetch('/v/videos.txt', { cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`Versión de vídeos: ${respuesta.status}`);
  return (await respuesta.text()).trim();
}

export function videoFeedSource() {
  const archivo = unaVez(leer);
  const reciente = () => archivo('/d/videos/ruta.json');

  // Los días recientes van en un archivo; los anteriores a `desde`, en el de su mes.
  async function roadDays(fromKey, toKey) {
    const { desde, dias, sonda } = await reciente();
    let filas = dias;
    if (fromKey < desde) {
      const meses = [...new Set(sonda.map(([fecha]) => fecha).filter(fecha => fecha >= fromKey && fecha <= toKey && fecha < desde).map(fecha => fecha.slice(0, 7)))];
      const anteriores = await Promise.all(meses.map(mes => archivo(`/d/videos/ruta-${mes}.json`)));
      filas = [...dias, ...anteriores.flat().filter(dia => dia.dateKey < desde)];
    }
    return filas.filter(dia => dia.dateKey >= fromKey && dia.dateKey <= toKey);
  }

  return {
    roadDays,
    async roadAnchor(toKey) {
      const ultimo = (await reciente()).sonda.find(([fecha]) => fecha <= toKey)?.[0];
      return ultimo ? roadDays(ultimo, ultimo) : [];
    },
    async roadProbe(beforeKey) {
      const { sonda } = await reciente();
      const rows = sonda.filter(([fecha]) => fecha < beforeKey).flatMap(([dateKey, carreras]) =>
        carreras.map(([uciCategory, gender, name]) => ({ dateKey, race: { uciCategory, gender, name } })));
      return { rows, complete: true };
    },
    async cxSeason(season, lang) {
      const { races, rondas } = await archivo(`/d/videos/cx-${season}.json`);
      return { races: races.filter(race => cxListedInAgenda(race, lang)), rounds: new Map(rondas) };
    },
  };
}

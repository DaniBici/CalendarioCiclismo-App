// Vídeos publicado desde el VPS: las dos páginas (/videos/ y /en/videos/) con el pintado de
// tools/site/prerender-videos.mjs, y los archivos que lee su JS en lugar de Supabase
// (cliente/videos-datos-estaticos.js):
//   d/videos/ruta.json          { desde, dias, sonda }. `dias`: las jornadas desde `desde`, lo que ve la
//                               página sin «Cargar más». `sonda`: de toda la temporada, por fecha, la
//                               categoría y el género de cada carrera con vídeos, para saber hasta dónde
//                               leer con un filtro.
//   d/videos/ruta-AAAA-MM.json  las jornadas de cada mes, para los días anteriores.
//   d/videos/cx-<temporada>.json { races, rondas }: las pruebas con vídeos y las mangas de los torneos.
//   v/videos.txt                versión de todo lo anterior; se escribe la última.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { conIsla } from './familias-base.mjs';
import { DAYS_BACK, LANGS, composePage, videosRenderer } from '../site/prerender-videos.mjs';
import { headerOptions } from '../site/prerender-jornadas.mjs';
import { roadRaceGenders } from '../../js/category-filter.js';
import { cxSeason } from '../../js/cx/season.js';
import { cxTournamentRounds } from '../../js/services/cx-data.js';
import { RESULTS_MIN_DAYS, RESULTS_SEASON_START, initialResultsFromKey } from '../../js/services/result-feed-pagination.js';
import { cxVideoEntries, latestVideoDate, roadVideoEntries } from '../../js/services/video-feed-entries.js';

export const DUEÑO_VIDEOS = 'videos';
// La página enseña RESULTS_MIN_DAYS días; en alguno, todos los vídeos pueden no verse en el país del lector.
const DIAS_DE_MARGEN = 7;
const todas = filas => filas || [];
const restarDias = (fecha, dias) => new Date(Date.parse(`${fecha}T12:00:00Z`) - dias * 86400000).toISOString().slice(0, 10);

/** Pruebas CX con vídeos y mangas de `temporada`, de la portada (portada.sql). */
function cxConVideos(portada, temporada) {
  const destacadas = new Set(portada.featured.map(fila => fila.cxRaceId));
  const conVideos = new Set(cxVideoEntries(portada.agenda.filter(race => race.seasonKey === temporada), todas).map(entrada => entrada.race.id));
  return {
    races: portada.agenda.filter(race => conVideos.has(race.id)).map(race => ({ ...race, featured: destacadas.has(race.id) })),
    rondas: [...cxTournamentRounds(portada.rondas, temporada, portada.rondas_externas?.[temporada])].filter(([id]) => conVideos.has(id)),
  };
}

/** Archivos que lee el navegador: ruta → texto. `dias`: leerVideos; `hoy`: fecha de España. */
export function archivosVideos({ dias, portada, hoy }) {
  const recientes = [...dias].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const entradas = roadVideoEntries(recientes, todas);
  const fechas = [...new Set(entradas.map(entrada => entrada.date))].filter(fecha => fecha <= hoy);
  const ventana = initialResultsFromKey(latestVideoDate(recientes, [], hoy) || hoy);
  const desde = [fechas[RESULTS_MIN_DAYS + DIAS_DE_MARGEN - 1] || RESULTS_SEASON_START, ventana].sort()[0];

  // El nombre solo hace falta si cambia el género: los relevos mixtos cuentan en los dos.
  const sonda = new Map(recientes.map(dia => [dia.dateKey, new Map()]));
  for (const { date, race: { uciCategory, gender, name } } of entradas) {
    const conNombre = roadRaceGenders({ uciCategory, gender, name }).join() !== roadRaceGenders({ uciCategory, gender }).join();
    const carrera = conNombre ? [uciCategory, gender, name] : [uciCategory, gender];
    sonda.get(date).set(carrera.join('|'), carrera);
  }
  const archivos = {
    'd/videos/ruta.json': JSON.stringify({
      desde, dias: recientes.filter(dia => dia.dateKey >= desde), sonda: [...sonda].map(([fecha, carreras]) => [fecha, [...carreras.values()]]),
    }),
  };
  for (const mes of new Set(recientes.map(dia => dia.dateKey.slice(0, 7)))) {
    archivos[`d/videos/ruta-${mes}.json`] = JSON.stringify(recientes.filter(dia => dia.dateKey.startsWith(mes)));
  }
  for (const temporada of new Set([cxSeason(new Date(`${hoy}T12:00:00Z`)), ...portada.agenda.map(race => race.seasonKey)])) {
    archivos[`d/videos/cx-${temporada}.json`] = JSON.stringify(cxConVideos(portada, temporada));
  }
  return archivos;
}

/** Lo que necesita el pintado de las páginas, el mismo que en el sitio base. */
export function datosPaginasVideos({ dias, portada, hoy }) {
  const season = cxSeason(new Date(`${hoy}T12:00:00Z`));
  const roadFrom = restarDias(hoy, DAYS_BACK);
  const { races, rondas } = cxConVideos(portada, season);
  return { today: hoy, season, roadFrom, roadDays: dias.filter(dia => dia.dateKey >= roadFrom && dia.dateKey <= hoy), agenda: races, rounds: rondas, featured: portada.featured };
}

export async function crearFamiliaVideos({ lang, huella }) {
  const pintar = await videosRenderer(lang);
  const { dir } = LANGS[lang];

  return function componerVideos(item, activos) {
    const { css, isla } = activos.videos;
    const plantilla = conIsla(readFileSync(join(activos.base, dir, 'index.html'), 'utf8'), { tema: activos.tema, fuente: activos.fuente, clasicos: activos.clasicos, css, isla });
    const pagina = plantilla && composePage(plantilla, pintar(item.input.datos, { ...headerOptions(plantilla, lang), active: 'videos' }));
    if (!pagina) throw new Error('Vídeos sin la estructura esperada');
    return [{ slug: 'portada', clave: `videos-${lang}/portada`, version: huella(pagina), pagina, raceId: DUEÑO_VIDEOS, dayId: 'portada', fragmento: null, datos: null, ruta: dir }];
  };
}

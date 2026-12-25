// Trozo del PDF de inscritos: el mismo código de js/inscritos.js, con los datos publicados.
import { generateStartlistPDF } from '../../../js/inscritos-pdf.js';
import { prepareStartlistData, startlistHeroInfo, startlistPdfOptions } from '../../../js/startlist/data.js';
import { initI18n, t } from '../../../js/i18n.js';
import { designsMap } from '../../../js/jerseys.js';

export async function generar(boton, ruta) {
  await initI18n();
  boton.textContent = t('startlist.generatingPdf');
  const respuesta = await fetch(ruta, { cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`Inscritos: ${respuesta.status}`);
  const { race, rows, jerseys = [], jerseyDesigns = [] } = await respuesta.json();
  const datos = prepareStartlistData(race, rows);
  datos.jerseys = { byRider: new Map(jerseys.map(fila => [fila.globalRiderId, fila])), designs: designsMap(jerseyDesigns) };
  await generateStartlistPDF(startlistPdfOptions(race, datos, startlistHeroInfo(race, datos.raceDays)));
}

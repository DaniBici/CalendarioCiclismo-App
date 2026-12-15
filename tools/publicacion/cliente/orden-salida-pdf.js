// Trozo del PDF del orden de salida: el mismo código de js/orden-salida.js, con los datos publicados.
import { generateStartOrderPDF } from '../../../js/orden-salida-pdf.js';
import { startOrderTeamResolver } from '../../../js/orden-salida-html.js';
import { initI18n, t } from '../../../js/i18n.js';

export async function generar(boton, datosPagina) {
  await initI18n();
  boton.textContent = t('startlist.generatingPdf');
  const { rd, race, entries, startlistRows } = await datosPagina();
  if (!entries?.length) throw new Error('Orden de salida sin filas publicadas');
  await generateStartOrderPDF({ rd, race, entries, teamFor: startOrderTeamResolver(startlistRows, race?.year) });
}

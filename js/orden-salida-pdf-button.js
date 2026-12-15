// Botón «Descargar PDF» del orden de salida: precarga al acercarse y genera al
// pulsar. `load()` devuelve las opciones de generateStartOrderPDF; el código
// del PDF se descarga al primer uso. Lo usan js/orden-salida.js y la isla del
// publicador.
import { t } from './i18n.js';

const pdfModule = () => import('./orden-salida-pdf.js');

export function wireStartOrderPdfButton(button, load) {
  if (!button) return;
  const warm = () => { pdfModule().then(({ preload }) => preload()); };
  button.addEventListener('pointerenter', warm, { once: true });
  button.addEventListener('touchstart', warm, { once: true, passive: true });
  button.addEventListener('click', async () => {
    const original = button.innerHTML;
    button.disabled = true;
    button.textContent = t('startlist.generatingPdf');
    try {
      const [{ generateStartOrderPDF }, options] = await Promise.all([pdfModule(), load()]);
      await generateStartOrderPDF(options);
    } catch (err) {
      console.error('Error generando PDF:', err);
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  });
}

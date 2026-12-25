// Isla de inscritos: la lista ya está completa. Avisos de corredor y PDF al primer uso.
import { patchHtml } from '../../../js/dom-patch.js';
import { initPhTooltip, wirePhDescriptions } from '../../../js/ph-tooltip.js';
import { avisosCorredor, cabeceraFija, seguirVersion, visorDocumentos, volver, vistaDePagina } from './comun.js';

cabeceraFija();
visorDocumentos();
const main = document.querySelector('main[data-clave]');
volver(main.dataset.volver);
// Ayuda de la nota de la lista (data-ph-tooltip): al pasar el ratón y, en
// móvil, junto a la nota al tocar.
initPhTooltip();

// Avisos de corredor y de sus distintivos, al primer uso.
avisosCorredor(main);

// PDF: código y datos publicados al primer uso.
const boton = document.getElementById('btnDescargarPdf');
const trozo = () => import('./inscritos-pdf.js');
if (boton) {
  boton.addEventListener('pointerenter', () => trozo(), { once: true });
  boton.addEventListener('click', async () => {
    const original = boton.innerHTML;
    boton.disabled = true;
    try {
      const { generar } = await trozo();
      await generar(boton, `/d/${main.dataset.clave}.json`);
    } catch (error) {
      console.error('Error generando PDF:', error);
    } finally {
      boton.disabled = false;
      boton.innerHTML = original;
    }
  });
}

seguirVersion(main.dataset.clave, () => main.dataset.sondeo === '1', nuevo => {
  const nuevoMain = nuevo.querySelector('main[data-clave]');
  patchHtml(main, nuevoMain.innerHTML);
  main.dataset.sondeo = nuevoMain.dataset.sondeo;
  wirePhDescriptions(main);
});
vistaDePagina();

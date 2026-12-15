// Isla de inscritos: la lista ya está completa. Avisos de corredor y PDF al primer uso.
import { patchHtml } from '../../../js/dom-patch.js';
import { initPhTooltip, wirePhDescriptions } from '../../../js/ph-tooltip.js';
import { cabeceraFija, seguirVersion, visorDocumentos, volver, vistaDePagina } from './comun.js';

cabeceraFija();
visorDocumentos();
const main = document.querySelector('main[data-clave]');
volver(main.dataset.volver);
// Ayuda de la nota de la lista (data-ph-tooltip): al pasar el ratón y, en
// móvil, junto a la nota al tocar.
initPhTooltip();

// Avisos de corredor y de sus distintivos: el código completo al primer paso
// por una fila o al primer foco en un distintivo. El evento se repite sobre el
// elemento tocado, para que el primer toque en un distintivo abra su aviso.
let avisos = null;
const cargarAvisos = evento => {
  const objetivo = evento.target;
  if (!objetivo.closest?.('.startlist-rider')) return;
  main.removeEventListener('pointerover', cargarAvisos);
  main.removeEventListener('focusin', cargarAvisos);
  avisos ||= import('../../../js/rider-tooltip.js').then(({ setupRiderTooltips }) => {
    setupRiderTooltips(main);
    const tipo = evento.type === 'focusin' ? 'focusin' : evento.pointerType === 'mouse' ? 'mouseover' : 'click';
    objetivo.dispatchEvent(tipo === 'focusin' ? new FocusEvent('focusin', { bubbles: true }) : new MouseEvent(tipo, { bubbles: true }));
  });
};
main.addEventListener('pointerover', cargarAvisos);
main.addEventListener('focusin', cargarAvisos);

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

// Isla de inscritos: la lista ya está completa. Avisos de corredor, Busca dorsal y PDF al primer uso.
import { patchHtml } from '../../../js/dom-patch.js';
import { initI18n, t } from '../../../js/i18n.js';
import { initPhTooltip, wirePhDescriptions } from '../../../js/ph-tooltip.js';
import { mountMobileTopbar } from '../../../js/shared/mobile-topbar.js';
import { roadUpcomingUrl } from '../../../js/shared/road-back.js';
import { avisosCorredor, cabeceraFija, seguirVersion, visorDocumentos, volver, vistaDePagina } from './comun.js';

cabeceraFija();
visorDocumentos();
const main = document.querySelector('main[data-clave]');
volver(main.dataset.volver || roadUpcomingUrl(document.documentElement.lang === 'en' ? 'en' : 'es'), null, null, { evitarCx: true });
// Ayuda de la nota de la lista (data-ph-tooltip): al pasar el ratón y, en
// móvil, junto a la nota al tocar.
initPhTooltip();

// Avisos de corredor y de sus distintivos, al primer uso.
avisosCorredor(main);

// Datos publicados de la carrera (cacheados en memoria para Busca dorsal).
let carreraPromesa = null;
const cargarCarrera = () => {
  if (!carreraPromesa) {
    carreraPromesa = fetch(`/d/${main.dataset.clave}.json`, { cache: 'no-cache' })
      .then(res => {
        if (!res.ok) throw new Error(`Inscritos: ${res.status}`);
        return res.json();
      })
      .then(datos => datos.race);
  }
  return carreraPromesa;
};

const abrirBuscaDorsal = async (anchorBtn) => {
  try {
    await initI18n();
    const [race, { toggleBibSearch }] = await Promise.all([
      cargarCarrera(),
      import('../../../js/bib-search.js'),
    ]);
    if (race) toggleBibSearch(anchorBtn, race);
  } catch (error) {
    console.error('Error abriendo Busca dorsal:', error);
  }
};

const trozoPdf = () => import('./inscritos-pdf.js');

const cablearAcciones = () => {
  const bibBtn = document.getElementById('btnBuscaDorsal');
  if (bibBtn && !bibBtn.dataset.ccBibWired) {
    bibBtn.dataset.ccBibWired = '1';
    bibBtn.addEventListener('click', () => { abrirBuscaDorsal(bibBtn); });
  }

  const botonPdf = document.getElementById('btnDescargarPdf');
  if (botonPdf && !botonPdf.dataset.ccPdfWired) {
    botonPdf.dataset.ccPdfWired = '1';
    botonPdf.addEventListener('pointerenter', () => trozoPdf(), { once: true });
    botonPdf.addEventListener('click', async () => {
      const original = botonPdf.innerHTML;
      botonPdf.disabled = true;
      try {
        const { generar } = await trozoPdf();
        await generar(botonPdf, `/d/${main.dataset.clave}.json`);
      } catch (error) {
        console.error('Error generando PDF:', error);
      } finally {
        botonPdf.disabled = false;
        botonPdf.innerHTML = original;
      }
    });
  }

  initI18n().then(() => {
    const title = document.querySelector('#siteHeader .site-header__title')?.textContent?.trim()
      || main.querySelector('.race-header__name')?.textContent?.trim()
      || '';
    const actions = [];
    if (document.getElementById('btnBuscaDorsal')) {
      actions.push({
        icon: 'search',
        label: t('stage.bibSearch'),
        onClick: (event) => { abrirBuscaDorsal(event.currentTarget); },
      });
    }
    if (document.getElementById('btnDescargarPdf')) {
      actions.push({
        icon: 'download',
        label: t('startlist.downloadPdf'),
        onClick: () => document.getElementById('btnDescargarPdf')?.click(),
      });
    }
    if (title || actions.length) {
      mountMobileTopbar({ title, actions });
    }
  });
};

cablearAcciones();

seguirVersion(main.dataset.clave, () => main.dataset.sondeo === '1', nuevo => {
  const nuevoMain = nuevo.querySelector('main[data-clave]');
  patchHtml(main, nuevoMain.innerHTML);
  main.dataset.sondeo = nuevoMain.dataset.sondeo;
  carreraPromesa = null;
  wirePhDescriptions(main);
  cablearAcciones();
});
vistaDePagina();

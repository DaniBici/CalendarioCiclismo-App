// Antes del primer pintado: los filtros de Hoy y Calendario (cliente/filtros-resultados.js),
// la colocación en dos columnas, que depende de la altura medida, y Carretera si está fijada,
// que se monta en cuanto llegan sus plantillas. Va en línea, tras el panel.
import { packCxDays, packFeaturedEntries } from '../../../js/resultados-feed-layout.js';
import { aplicarFiltros, chinchetaPendiente, esperaDatos } from './filtros-resultados.js';

const panel = document.getElementById('resultsFeedPanel');
const raiz = document.getElementById('resultsContent');
// Solo en la portada (/resultados/): /resultados/ciclocross/ siempre abre en Ciclocross.
let fijada = false;
try {
  fijada = localStorage.getItem('cc_default_discipline') === 'road';
} catch { /* Almacenamiento no disponible. */ }
const pedirRuta = /^#(carretera|road)$/i.test(location.hash);
if ('portada' in raiz.dataset && panel.dataset.view === 'cx' && (fijada || pedirRuta)) raiz.dataset.fijada = '1';
const colocar = () => {
  aplicarFiltros(raiz, panel, panel.dataset.view);
  // La chincheta de la 5.2.3 la convierte la isla, que entonces pinta la lista; Victorias, con
  // filtros, la pinta en cuanto llegan sus datos.
  if (chinchetaPendiente(panel.dataset.view) || esperaDatos(panel.dataset.view, raiz.dataset.lang) || (panel.dataset.view === 'wins' && history.state?.victorias)) panel.style.visibility = 'hidden';
  packFeaturedEntries(raiz);
  packCxDays(raiz);
  raiz.dataset.colocado = '';
};
if (!raiz.dataset.fijada) colocar();
window.ccMontarFijada = () => {
  if (!raiz.dataset.fijada) return;
  const inicial = document.createElement('template');
  inicial.dataset.panel = panel.dataset.view;
  inicial.innerHTML = panel.innerHTML;
  document.body.append(inicial);
  panel.replaceChildren(document.querySelector('template[data-panel="latest"]').content.cloneNode(true));
  panel.dataset.view = 'latest';
  raiz.querySelector('.feed-hero > .feed-view-switch')?.replaceWith(document.querySelector(`template[data-pestanas="latest-${fijada ? 1 : 0}"]`).content.cloneNode(true));
  delete raiz.dataset.fijada;
  colocar();
};

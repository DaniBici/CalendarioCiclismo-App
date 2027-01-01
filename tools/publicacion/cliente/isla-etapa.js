// Isla de perfil, mapa y orden de salida: el HTML ya está completo. El gráfico y el mapa se
// montan con los datos publicados de la página; sin lecturas de Supabase.
import { patchHtml } from '../../../js/dom-patch.js';
import { bindStageBack } from '../../../js/stage/back-link.js';
import { avisosCorredor, cabeceraFija, seguirVersion, visorDocumentos, volver, vistaDePagina } from './comun.js';
import { wireStartOrderSearch } from '../../../js/orden-salida-busqueda.js';
import { isNearToday } from '../../../js/services/refresh-window.js';

cabeceraFija();
visorDocumentos();
const main = document.querySelector('main[data-clave]');
const { tipo, clave } = main.dataset;
const datosPagina = () => (datos ||= fetch(`/d/${clave}.json`, { cache: 'no-cache' }).then(respuesta => respuesta.json()));
let datos = null;

// Perfil y mapa vuelven a las clasificaciones si se llegó desde ellas y, si no, a su jornada; el
// orden de salida, a la página de procedencia.
if (tipo === 'orden') volver(main.dataset.volver, null, null, { evitarCx: true });
else bindStageBack(document.getElementById('backBtn'), main.dataset.volver);

// Columna «Tiempo» de la tarjeta Horario del mapa, en el plazo en que puede verse
// (js/stage/weather.js): de 6 días antes al día siguiente.
function montarTiempo() {
  if (tipo !== 'mapa' || !isNearToday(main.dataset.dateKey, main.dataset.dateKey, { before: 7, after: 1 })) return;
  Promise.all([import('./tiempo.js'), datosPagina()]).then(([{ montar: añadir }, { rd }]) => añadir(main, rd, { view: tipo })).catch(() => {});
}

function montar() {
  if (main.dataset.aviso === '1') return;
  montarTiempo();
  if (tipo === 'perfil') {
    const host = document.getElementById('pfeProfile');
    if (host) Promise.all([import('./perfil-carrera.js'), datosPagina()]).then(([{ montar: dibujar }, pagina]) => dibujar(host, pagina, { points: true, layout: 'wide', conZona: true }));
  } else if (tipo === 'mapa') {
    const host = document.getElementById('ccRouteMapWrap');
    if (host) Promise.all([import('./mapa.js'), datosPagina()]).then(([{ montar: dibujar }, pagina]) => dibujar(host, pagina));
  } else {
    const host = document.getElementById('soProfile');
    if (!host) return;
    const observador = new IntersectionObserver(entradas => {
      if (!entradas.some(entrada => entrada.isIntersecting)) return;
      observador.disconnect();
      Promise.all([import('./perfil-carrera.js'), datosPagina()]).then(([{ montar: dibujar }, pagina]) => dibujar(host, pagina, { hidePointNames: true }));
    }, { rootMargin: '400px' });
    observador.observe(host);
  }
}
montar();

// PDF del orden de salida: código y datos publicados al primer uso.
const trozoPdf = () => import('./orden-salida-pdf.js');
if (tipo === 'orden') {
  main.addEventListener('pointerover', evento => { if (evento.target.closest('#btnDescargarPdf')) trozoPdf(); });
  main.addEventListener('click', async evento => {
    const boton = evento.target.closest('#btnDescargarPdf');
    if (!boton || boton.disabled) return;
    const original = boton.innerHTML;
    boton.disabled = true;
    try {
      const { generar } = await trozoPdf();
      await generar(boton, datosPagina);
    } catch (error) {
      console.error('Error generando PDF:', error);
    } finally {
      boton.disabled = false;
      boton.innerHTML = original;
    }
  });
}

// Filtros del orden de salida.
main.addEventListener('click', evento => {
  const boton = evento.target.closest('#soFilters .so-filter-btn');
  if (!boton) return;
  for (const otro of main.querySelectorAll('#soFilters .so-filter-btn')) {
    const activo = otro === boton;
    otro.classList.toggle('res-stage-btn--active', activo);
    otro.setAttribute('aria-pressed', String(activo));
  }
  const tabla = main.querySelector('.so-table-wrap');
  tabla.classList.remove('so-filter--tt', 'so-filter--gc');
  if (boton.dataset.filter !== 'all') tabla.classList.add(`so-filter--${boton.dataset.filter}`);
});

// Búsqueda por corredor, equipo o dorsal del orden de salida.
if (tipo === 'orden') wireStartOrderSearch(main);
// Texto del maillot junto al nombre, como en Inscritos.
if (tipo === 'orden') avisosCorredor(main, 'tr.so-row');

// Pestaña abierta: una versión nueva se aplica sobre lo que hay y se vuelve a montar lo interactivo.
seguirVersion(clave, () => true, nuevo => {
  const nuevoMain = nuevo.querySelector('main[data-clave]');
  datos = null;
  patchHtml(main, nuevoMain.innerHTML);
  montar();
});
vistaDePagina();

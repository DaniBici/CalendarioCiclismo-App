// Isla de Equipos y Corredores: la página ya está completa. Selector de división de la portada,
// pestañas de temporada, botones «Ver todas», iniciales si falla una foto y avisos de los maillots.
import { avisosCorredor, cabeceraFija, volver, vistaDePagina } from './comun.js';
import { initFlippableJersey } from '../../../js/jersey-flip.js';
import { initRiderPhotoModal } from '../../../js/rider-photo-modal.js';

cabeceraFija();
const main = document.querySelector('main[data-clave]');
const esCx = /^\/(?:en\/)?(?:ciclocross|cyclocross)\//.test(location.pathname);
if (main.dataset.volver) volver(main.dataset.volver, main.dataset.volverEtiqueta, null, { evitarCx: !esCx });

// Navegación por teclado (flechas, Inicio y Fin) para barras role="tablist".
const teclasTablist = (barra, selector) => {
  barra?.addEventListener('keydown', evento => {
    const botones = [...barra.querySelectorAll(selector)];
    const i = botones.indexOf(document.activeElement);
    if (i < 0 || botones.length < 2) return;
    let destino = -1;
    if (evento.key === 'ArrowRight') destino = (i + 1) % botones.length;
    else if (evento.key === 'ArrowLeft') destino = (i - 1 + botones.length) % botones.length;
    else if (evento.key === 'Home') destino = 0;
    else if (evento.key === 'End') destino = botones.length - 1;
    if (destino < 0) return;
    evento.preventDefault();
    botones[destino].focus();
    botones[destino].click();
  });
};

// Selector de división (portada, solo móvil ≤ 600 px): un bloque a la vista.
const divisiones = document.getElementById('trDivBtns');
teclasTablist(divisiones, 'button[data-div]');
divisiones?.addEventListener('click', evento => {
  const boton = evento.target.closest('button[data-div]');
  if (!boton) return;
  for (const otro of divisiones.querySelectorAll('button[data-div]')) {
    const activo = otro === boton;
    otro.classList.toggle('tr-div-btn--active', activo);
    otro.setAttribute('aria-selected', String(activo));
  }
  for (const bloque of main.querySelectorAll('.eq-div-block')) bloque.hidden = bloque.dataset.div !== boton.dataset.div;
});

// Pestañas de temporada de los resultados del corredor.
for (const barra of main.querySelectorAll('.eq-years')) {
  const seccion = barra.closest('section');
  teclasTablist(barra, 'button[data-anio]');
  barra.addEventListener('click', evento => {
    const boton = evento.target.closest('button[data-anio]');
    if (!boton) return;
    for (const otro of barra.querySelectorAll('button[data-anio]')) {
      const activo = otro === boton;
      otro.classList.toggle('tr-div-btn--active', activo);
      otro.setAttribute('aria-selected', String(activo));
    }
    for (const panel of seccion.querySelectorAll('.eq-year-panel')) panel.hidden = panel.dataset.anio !== boton.dataset.anio;
  });
}

// «Ver todas» / «Ver los N corredores»: muestra lo oculto de su bloque, mueve el foco al primero revelado y desaparece.
main.addEventListener('click', evento => {
  const boton = evento.target.closest('.eq-more .feed-more');
  if (!boton) return;
  const caja = boton.closest('.eq-more');
  const plantilla = caja.closest('.eq-roster-more');
  if (plantilla) {
    const tiles = plantilla.closest('section')?.querySelector('.eq-roster-tiles');
    tiles?.classList.add('is-open');
    const primero = tiles?.querySelector('.eq-tile:nth-child(13)');
    plantilla.remove();
    if (primero) {
      const enfoque = primero.querySelector('.tr-row__cover') || primero;
      if (!enfoque.hasAttribute('href')) enfoque.tabIndex = -1;
      enfoque.focus({ preventScroll: true });
    }
    return;
  }
  const bloque = caja.previousElementSibling;
  const ocultos = [...(bloque?.querySelectorAll('[hidden]:not(.eq-lineup)') || [])];
  for (const oculto of ocultos) oculto.hidden = false;
  const destino = ocultos.map(el => (el.matches('a, button') ? el : el.querySelector('a, button'))).find(Boolean);
  caja.remove();
  destino?.focus({ preventScroll: true });
});

// «Más» / «Menos» junto al titular de Calendario previsto y de Victorias.
for (const boton of main.querySelectorAll('[data-proximas-toggle]')) {
  const extras = [...(boton.closest('section')?.querySelectorAll('.eq-lines > [hidden]') || [])];
  if (!extras.length) continue;
  boton.addEventListener('click', () => {
    const abrir = boton.getAttribute('aria-expanded') !== 'true';
    boton.setAttribute('aria-expanded', String(abrir));
    boton.textContent = abrir ? boton.dataset.menos : boton.dataset.mas;
    for (const fila of extras) fila.hidden = !abrir;
  });
}

// Alineación de cada carrera en Calendario previsto (ficha de equipo).
main.addEventListener('click', evento => {
  const boton = evento.target.closest('[data-lineup-toggle]');
  if (!boton) return;
  const panel = document.getElementById(boton.getAttribute('aria-controls'));
  if (!panel) return;
  const abrir = boton.getAttribute('aria-expanded') !== 'true';
  boton.setAttribute('aria-expanded', String(abrir));
  const etiqueta = abrir ? boton.dataset.cerrar : boton.dataset.abrir;
  if (etiqueta) { boton.title = etiqueta; boton.setAttribute('aria-label', etiqueta); }
  panel.hidden = !abrir;
  boton.closest('.eq-line-wrap')?.classList.toggle('is-open', abrir);
});

// Trayectoria: en móvil, plegada tras el botón de la cabecera del corredor.
const trayectoria = main.querySelector('[data-career-toggle]');
trayectoria?.addEventListener('click', () => {
  const abrir = trayectoria.getAttribute('aria-expanded') !== 'true';
  trayectoria.setAttribute('aria-expanded', String(abrir));
  document.getElementById(trayectoria.getAttribute('aria-controls'))?.classList.toggle('is-open', abrir);
});

// Orden de la plantilla, en ciclo de tres estados: Alfabético → Ránking UCI → Edad → Alfabético. Empieza por ránking
// en móvil (dos por fila) y de la A a la Z en las vistas anchas (lista). Cada corredor lleva su puesto en los tres
// órdenes (data-az, data-uci, data-age); el botón enseña el orden al que cambia.
const ORDENES_PLANTILLA = ['az', 'uci', 'age'];
const TITULO_ORDEN = { az: 'tituloAz', uci: 'tituloUci', age: 'tituloAge' };
const ordenPlantilla = main.querySelector('[data-squad-order]');
if (ordenPlantilla) {
  const plantillas = main.querySelectorAll('.eq-roster-list, .eq-roster-tiles');
  const siguienteOrden = orden => ORDENES_PLANTILLA[(ORDENES_PLANTILLA.indexOf(orden) + 1) % ORDENES_PLANTILLA.length];
  const ordenar = orden => {
    ordenPlantilla.dataset.orden = orden;
    for (const plantilla of plantillas) {
      if (plantilla.dataset.orden === orden) continue;
      plantilla.dataset.orden = orden;
      plantilla.append(...[...plantilla.children].sort((a, b) => Number(a.dataset[orden]) - Number(b.dataset[orden])));
    }
    const siguiente = siguienteOrden(orden);
    const titulo = ordenPlantilla.dataset[TITULO_ORDEN[siguiente]];
    ordenPlantilla.title = titulo;
    ordenPlantilla.setAttribute('aria-label', titulo);
    for (const icono of ordenPlantilla.querySelectorAll('[data-icono]')) icono.hidden = icono.dataset.icono !== siguiente;
  };
  ordenar(window.matchMedia('(max-width: 760px)').matches ? 'uci' : 'az');
  ordenPlantilla.hidden = false;
  ordenPlantilla.addEventListener('click', () => ordenar(siguienteOrden(ordenPlantilla.dataset.orden)));
}

// Toda la fila de un resultado abre su clasificación (salvo los botones de maillot y, en vistas anchas,
// el puesto de la general tras una etapa, que abre la general). En móvil ese puesto no intercepta el toque
// (css/equipos.css) y la fila entera abre la etapa.
const filaUrl = objetivo => objetivo.closest('tr[data-href]')?.dataset.href || null;
const ignorarFila = objetivo => Boolean(objetivo.closest('button, a:not(.eq-res__gcpos)'))
  || (Boolean(objetivo.closest('a.eq-res__gcpos')) && !window.matchMedia('(max-width: 760px)').matches);
main.addEventListener('click', evento => {
  if (evento.defaultPrevented || evento.button !== 0 || ignorarFila(evento.target)) return;
  const url = filaUrl(evento.target);
  if (!url) return;
  if (evento.metaKey || evento.ctrlKey || evento.shiftKey) window.open(url, '_blank', 'noopener');
  else location.href = url;
});
main.addEventListener('auxclick', evento => {
  if (evento.button !== 1 || ignorarFila(evento.target)) return;
  const url = filaUrl(evento.target);
  if (url) window.open(url, '_blank', 'noopener');
});

// Foto que no carga: las iniciales con los colores del equipo.
const iniciales = imagen => {
  const sustituto = document.createElement('span');
  sustituto.className = `${imagen.className} eq-avatar--ini`;
  sustituto.setAttribute('aria-hidden', 'true');
  sustituto.style.background = main.dataset.fondo || '';
  sustituto.style.color = main.dataset.texto || '';
  sustituto.textContent = imagen.dataset.ini || '';
  (imagen.closest('.eq-avatar-btn') || imagen).replaceWith(sustituto);
};
for (const imagen of main.querySelectorAll('img.eq-avatar[data-ini]')) {
  if (imagen.complete && imagen.naturalWidth === 0 && imagen.getAttribute('src')) iniciales(imagen);
  else imagen.addEventListener('error', () => iniciales(imagen), { once: true });
}

// Giro del maillot del equipo (frente ↔ espalda) en la cabecera de la ficha de equipo.
initFlippableJersey(main);
// Visor ampliado del retrato de corredor (Ruta y CX).
initRiderPhotoModal(main);

avisosCorredor(main, '.cc-jersey-mark, .rider-mark');
vistaDePagina();

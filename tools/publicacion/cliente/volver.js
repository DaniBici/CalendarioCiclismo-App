// Flecha de volver de la cabecera, aparte de comun.js para la isla del calendario.
import { isCxAgendaPath } from '../../../js/shared/road-back.js';

/**
 * Flecha de volver: a la página de procedencia en este sitio o a `destino`. Una procedencia que
 * casa con `evitar` (o con Próximas/Hoy de CX cuando `evitarCx` es true) no cuenta.
 */
export function volver(destino, etiqueta = null, evitar = null, { evitarCx = false } = {}) {
  const boton = document.getElementById('backBtn');
  if (!boton) return;
  let procedencia = '';
  try {
    const url = new URL(document.referrer, location.href);
    if (document.referrer && url.origin === location.origin && url.pathname !== location.pathname
        && !evitar?.test(url.pathname) && !(evitarCx && isCxAgendaPath(url.pathname))) {
      procedencia = document.referrer;
    }
  } catch { /* Sin referente válido. */ }
  if (boton._ccBackClick) {
    boton.removeEventListener('click', boton._ccBackClick);
    boton._ccBackClick = null;
  }
  if (procedencia) {
    boton.href = procedencia;
    const onClick = evento => {
      if (history.length < 2 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
      evento.preventDefault();
      history.back();
    };
    boton._ccBackClick = onClick;
    boton.addEventListener('click', onClick);
  } else if (destino) {
    boton.href = destino;
    if (etiqueta) boton.setAttribute('aria-label', etiqueta);
  }
}

/**
 * Flecha solo de móvil de una sección (`back-btn--movil`): a la página de procedencia o, como llega
 * pintada, al destino por defecto. `propias`: páginas cuya flecha lleva a esta sección; volver a
 * ellas dejaría al visitante yendo y viniendo entre las dos.
 */
export function volverMovil(propias, { destino = null, evitarCx = false } = {}) {
  if (document.querySelector('#backBtn.back-btn--movil')) volver(destino, null, propias, { evitarCx });
}

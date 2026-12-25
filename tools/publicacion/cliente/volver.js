// Flecha de volver de la cabecera, aparte de comun.js para la isla del calendario.

/**
 * Flecha de volver: a la página de procedencia en este sitio o a `destino`. Una procedencia que
 * casa con `evitar` no cuenta.
 */
export function volver(destino, etiqueta = null, evitar = null) {
  const boton = document.getElementById('backBtn');
  if (!boton) return;
  let procedencia = '';
  try {
    const url = new URL(document.referrer, location.href);
    if (document.referrer && url.origin === location.origin && url.pathname !== location.pathname && !evitar?.test(url.pathname)) procedencia = document.referrer;
  } catch { /* Sin referente válido. */ }
  if (procedencia) {
    boton.href = procedencia;
    boton.addEventListener('click', evento => { evento.preventDefault(); history.back(); });
  } else if (destino) {
    boton.href = destino;
    if (etiqueta) boton.setAttribute('aria-label', etiqueta);
  }
}

/**
 * Flecha solo de móvil de una sección (`back-btn--movil`): a la página de procedencia o, como llega
 * pintada, a la portada del sitio. `propias`: páginas cuya flecha lleva a esta sección; volver a
 * ellas dejaría al visitante yendo y viniendo entre las dos.
 */
export function volverMovil(propias) {
  if (document.querySelector('#backBtn.back-btn--movil')) volver(null, null, propias);
}

// ─────────────────────────────────────────────────────────────────
//  FUNDIDO DE VISTA — cambio de vista dentro de la misma página
//  Fichajes (portada ↔ equipo) y Resultados y Vídeos (Carretera ↔
//  Ciclocross) cambian de vista sin cambiar de documento, así que la regla
//  @view-transition del <head> no los alcanza. `fadeView(update)` aplica el
//  mismo fundido con document.startViewTransition: `update` debe pintar la
//  vista nueva de forma síncrona (los datos ya leídos). Sin soporte, con
//  movimiento reducido o con el fundido entre páginas aún en marcha
//  (js/theme.js, clase cc-vt-page), pinta sin fundido.
//  La clase cc-vt-same deja fundir también la cabecera y la barra de vistas,
//  que en el cambio de página se quedan quietas (css/app.css).
// ─────────────────────────────────────────────────────────────────

const SAME_CLASS = 'cc-vt-same';
const ignore = () => {};
// Un fundido nuevo salta el anterior, que termina después: la clase se retira
// al acabar el último.
let running = 0;

export function fadeView(update) {
  const root = document.documentElement;
  if (typeof document.startViewTransition !== 'function'
    || matchMedia('(prefers-reduced-motion: reduce)').matches
    || document.visibilityState !== 'visible'
    || root.classList.contains('cc-vt-page')) {
    update();
    return;
  }
  running += 1;
  root.classList.add(SAME_CLASS);
  const transition = document.startViewTransition(update);
  transition.ready.catch(ignore);
  transition.updateCallbackDone.catch(error => console.error('[vista]', error));
  transition.finished.catch(ignore).then(() => {
    running -= 1;
    if (!running) root.classList.remove(SAME_CLASS);
  });
}

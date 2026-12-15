// Flecha «volver» del perfil y del mapa de una jornada: a las clasificaciones de una
// carrera si se llegó desde ellas; desde cualquier otra página, a la jornada. La usan
// las páginas (js/perfil-pub.js, js/mapa-pub.js) y la isla publicada (isla-etapa.js).
const RESULTS_PATH = /^\/(?:resultados|en\/results)\/[^/]+\//;

export function bindStageBack(button, stageHref, stageLabel = null) {
  if (!button) return;
  let fromResults = false;
  try {
    const url = new URL(document.referrer);
    fromResults = url.origin === location.origin && RESULTS_PATH.test(url.pathname);
  } catch { /* Sin referente válido. */ }
  if (!fromResults) {
    button.href = stageHref;
    if (stageLabel) button.setAttribute('aria-label', stageLabel);
    return;
  }
  button.href = document.referrer;
  // Con historial, atrás conserva la clasificación abierta y el desplazamiento. En una
  // pestaña nueva no lo hay y se sigue el enlace.
  button.addEventListener('click', event => {
    if (history.length < 2 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.back();
  });
}

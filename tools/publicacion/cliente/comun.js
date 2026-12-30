// Lo que comparten las islas de todas las páginas publicadas, sin dependencias de datos.
// La pantalla de carga de marca entra aquí: cualquier página publicada que supere
// REVEAL_MS sin terminar de cargar la muestra, sin marcador ni código propio.
import '../../../js/page-loading.js';
import { bindSearch } from '../../../js/header-search.js';

export { volver, volverMovil } from './volver.js';

function actualizarAnioPie() {
  const pie = document.querySelector('.site-footer');
  const linea = pie?.querySelector('.site-footer__legal') || pie?.querySelector(':scope > p');
  const texto = linea?.firstChild?.nodeType === 3 ? linea.firstChild : null;
  if (texto) texto.textContent = texto.textContent.replace(/(©\s*)\d{4}/, `$1${new Date().getFullYear()}`);
}

export function cabeceraFija() {
  const raiz = document.documentElement;
  const cabecera = document.getElementById('siteHeader');
  new ResizeObserver(() => {
    const fija = getComputedStyle(cabecera).position === 'sticky';
    raiz.style.setProperty('--site-header-h', `${fija ? cabecera.getBoundingClientRect().height : 0}px`);
  }).observe(cabecera);
  document.getElementById('navAppsBtn')?.addEventListener('click', evento => window.openAppsModal?.(evento));
  bindSearch(cabecera);
  actualizarAnioPie();
}

/**
 * Tira de documentos (.asset-links-wrap): sus flechas cuando no cabe entera y, en escritorio, el
 * visor de los propios (data-asset-viewer) al primer uso.
 */
export function visorDocumentos() {
  if (document.querySelector('.asset-links-wrap')) alReposar(() => import('../../../js/shared/action-rail.js'));
  let cargado = false;
  document.addEventListener('click', evento => {
    const enlace = evento.target.closest?.('a[data-asset-viewer]');
    if (cargado || !enlace || innerWidth < 768 || evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    import('../../../js/shared/asset-viewer.js').then(() => { cargado = true; enlace.click(); });
  });
}

/** Mientras `activo()`, comprueba la versión publicada y avisa con el documento nuevo. */
export function seguirVersion(clave, activo, alCambiar) {
  const meta = document.querySelector('meta[name="cc:v"]');
  let ocupado = false;
  const comprobar = async () => {
    if (document.hidden || ocupado || !activo()) return;
    ocupado = true;
    try {
      const respuesta = await fetch(`/v/${clave}.txt`, { cache: 'no-cache' });
      if (!respuesta.ok) return;
      const version = (await respuesta.text()).trim();
      if (version === meta.content) return;
      const pagina = await fetch(location.pathname, { cache: 'no-cache' });
      if (!pagina.ok) return;
      await alCambiar(new DOMParser().parseFromString(await pagina.text(), 'text/html'));
      meta.content = version;
    } catch { /* Sin red: se conserva lo visible hasta la siguiente comprobación. */ } finally {
      ocupado = false;
    }
  };
  setInterval(comprobar, 60_000);
  document.addEventListener('visibilitychange', comprobar);
}

/**
 * Versión de un archivo de datos leído: la de su v/<clave>.txt, los 12 primeros caracteres del SHA-1
 * (tools/publicacion/publicacion.mjs). Sin crypto.subtle queda sin calcular.
 */
export async function versionDe(bytes) {
  if (!crypto.subtle) return undefined;
  const resumen = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes));
  return Array.from(resumen, octeto => octeto.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

/** Al terminar de cargar y quedar libre la página. */
export function alReposar(accion) {
  const lanzar = () => (window.requestIdleCallback || (hecho => setTimeout(hecho, 300)))(accion, { timeout: 2000 });
  if (document.readyState === 'complete') lanzar();
  else addEventListener('load', lanzar, { once: true });
}

/**
 * Avisos de corredor y de sus distintivos (J/W/P, maillots): el código completo al
 * primer paso por una fila o al primer foco en un distintivo. El evento se repite
 * sobre el elemento tocado, para que el primer toque en un distintivo abra su aviso.
 */
export function avisosCorredor(contenedor, fila = '.startlist-rider') {
  if (!contenedor) return;
  let avisos = null;
  const cargar = evento => {
    const objetivo = evento.target;
    if (!objetivo.closest?.(fila)) return;
    contenedor.removeEventListener('pointerover', cargar);
    contenedor.removeEventListener('focusin', cargar);
    avisos ||= import('../../../js/rider-tooltip.js').then(({ setupRiderTooltips }) => {
      setupRiderTooltips(contenedor, fila);
      const tipo = evento.type === 'focusin' ? 'focusin' : evento.pointerType === 'mouse' ? 'mouseover' : 'click';
      objetivo.dispatchEvent(tipo === 'focusin' ? new FocusEvent('focusin', { bubbles: true }) : new MouseEvent(tipo, { bubbles: true }));
    });
  };
  contenedor.addEventListener('pointerover', cargar);
  contenedor.addEventListener('focusin', cargar);
}

export function vistaDePagina() {
  if (window.gtag) window.gtag('event', 'page_view', { page_location: window.gaLocation?.() ?? location.href, page_title: document.title });
}

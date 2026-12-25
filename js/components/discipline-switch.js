// Conmutador Ciclocross / Carretera de Hoy, al final de la franja de filtros:
// Ciclocross vive dentro de Hoy (docs/plans/videos-5-2.md, D1). No se pinta del
// primer lunes de marzo al domingo anterior al tercer lunes de agosto
// (`cyclocrossAvailable` en services/today-season.js).
// En Hoy, CX abre /hoy/ciclocross/ y Ruta, /hoy/carretera/ (`?date=` sigue siendo
// el día). En Próximas (`scope: 'proximas'`), CX abre /ciclocross/ y Ruta,
// /carretera/. Etiqueta
// completa en escritorio y corta en móvil, como los chips. Espejo de
// `HomeDisciplineSwitch` en iOS y Android.
// Carretera lleva la chincheta de los filtros: activa en Hoy de carretera,
// fija o quita Carretera como disciplina predeterminada (la misma de
// Resultados); fijada, la página de Hoy por defecto es la de carretera, y en
// la agenda de Ciclocross la chincheta llena solo indica el estado.
import { t, getLang } from '../i18n.js';
import { cyclocrossAvailable, cyclocrossHome, roadPinned, setRoadPinned } from '../services/today-season.js';

// Chincheta de la disciplina predeterminada.
const PIN_SVG_FILLED  = '<svg class="tcat-pin__svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"/></svg>';
const PIN_SVG_OUTLINE = '<svg class="tcat-pin__svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M14 4v5c0 1.12.37 2.16 1 3H9c.65-.86 1-1.9 1-3V4h4m3-2H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3V4h1c.55 0 1-.45 1-1s-.45-1-1-1z"/></svg>';

export function disciplineSwitchHtml(active, todayKey, scope = 'hoy') {
  if (!cyclocrossAvailable(todayKey)) return '';
  const en = getLang() === 'en';
  const pinned = roadPinned();
  let options;
  if (scope === 'proximas') {
    // Próximas: una página por disciplina.
    options = [
      ['cyclocross', en ? '/en/cyclocross/' : '/ciclocross/'],
      ['road', en ? '/en/road/' : '/carretera/'],
    ];
  } else {
    // Hoy: una página por disciplina, también con Carretera fijada.
    options = [
      ['cyclocross', en ? '/en/today/cyclocross/' : '/hoy/ciclocross/'],
      ['road', en ? '/en/today/road/' : '/hoy/carretera/'],
    ];
  }
  // La disciplina inicial va delante: «CX | Ruta» hasta el primer lunes del año y «Ruta | CX» desde entonces (como las apps).
  if (!cyclocrossHome(todayKey)) options.reverse();
  return `<nav class="discipline-switch" aria-label="${t('today.discipline')}">${options.map(([key, href]) => {
    const label = `<span class="btn-label-full">${t(`today.${key}`)}</span><span class="btn-label-short">${t(`today.${key}Short`)}</span>`;
    if (key !== active) {
      const pin = key === 'road' && pinned ? `<span class="discipline-switch__pin" aria-hidden="true">${PIN_SVG_FILLED}</span>` : '';
      return `<a class="discipline-switch__option" href="${href}">${label}${pin}</a>`;
    }
    const pin = key === 'road' ? roadPinButtonHtml(pinned) : '';
    return `<span class="discipline-switch__option discipline-switch__option--active" aria-current="page">${label}${pin}</span>`;
  }).join('')}</nav>`;
}

/** Chincheta de Carretera: contorno para fijarla, llena para quitarla. */
export function roadPinButtonHtml(pinned) {
  const text = t(pinned ? 'filter.unpinDefault' : 'filter.pinDefault', { cat: t('today.road') });
  return `<button type="button" class="tcat-pin tcat-pin--${pinned ? 'filled' : 'outline'} discipline-switch__pin" aria-label="${text}" title="${text}">${pinned ? PIN_SVG_FILLED : PIN_SVG_OUTLINE}</button>`;
}

/** Inserta el conmutador al principio de `container` y alterna la chincheta
 *  de Carretera; `onPin` recibe el estado nuevo. `scope`: 'hoy' o 'proximas'. */
export function mountDisciplineSwitch(container, active, todayKey, onPin, scope = 'hoy') {
  if (!container) return;
  container.querySelector('.discipline-switch')?.remove();
  container.insertAdjacentHTML('afterbegin', disciplineSwitchHtml(active, todayKey, scope));
  container.addEventListener('click', event => {
    if (!event.target.closest('button.discipline-switch__pin')) return;
    const pinned = !roadPinned();
    setRoadPinned(pinned);
    container.querySelector('.discipline-switch').outerHTML = disciplineSwitchHtml(active, todayKey, scope);
    container.querySelector('button.discipline-switch__pin')?.focus();
    onPin?.(pinned);
  });
}

// ─────────────────────────────────────────────────────────────────
//  HEADER — cabecera común a todas las páginas (web)
//  Fuente ÚNICA del header del sitio. Se monta sobre el placeholder
//  <header class="site-header" id="siteHeader"> que cada página incluye
//  justo tras <body>. El placeholder ya reserva los 56px (CSS .site-header),
//  así que no hay salto de layout: este módulo solo rellena su interior.
//
//  Timing (clave): se carga como <script type="module"> → se ejecuta tras
//  el parse del documento pero ANTES de DOMContentLoaded. Por eso el cableado
//  de lang-switch.js, que se engancha en DOMContentLoaded, encuentra el header
//  ya inyectado. El único cableado inmediato del repo es el botón "Apps"
//  (apps-modal.js corre como script clásico al pie y enlaza #navAppsBtn al
//  vuelo, cuando el header aún no existe), así que de ese botón se encarga
//  este módulo: lo enlaza a window.openAppsModal (ya definido para entonces).
//
//  Parámetros (atributos del placeholder):
//    data-back   → presente: muestra el botón "← Volver" (href = home).
//  El idioma (ES/EN) y la sección activa se deducen de location.pathname.
// ─────────────────────────────────────────────────────────────────

// Overlay de carga a pantalla completa: importarlo aquí lo activa en TODAS
// las páginas (también las generadas). Se auto-inicializa al cargarse.
import './page-loading.js';
import { STRINGS, PRIMARY_ICONS, headerHtml, FOOTER_SECTION_ITEMS, footerBrandHtml, designCreditHtml, footerCalendarYear } from './header-html.js';
import { headerBack } from './header-back.js';
import { isCxAgendaPath } from './shared/road-back.js';
import { bindSearch } from './header-search.js';

function detectLang() {
  const p = window.location.pathname;
  return (p.startsWith('/en/') || p === '/en') ? 'en' : 'es';
}

function detectActive() {
  const p = window.location.pathname;
  // Próximas (`/`, `/ciclocross/`, `/carretera/`, `/proximas/…` y sus equivalentes en inglés).
  if (document.getElementById('proxContent')) return 'upcoming';
  // Próximas de ciclocross (/ciclocross/) no es Hoy; sus fichas y torneos sí cuelgan de Hoy.
  if (/^\/(ciclocross|en\/cyclocross)\/?$/.test(p)) return null;
  if (p.startsWith('/ciclocross') || p.startsWith('/en/cyclocross')) return 'today';
  if (p.startsWith('/hoy') || p.startsWith('/en/today')) return 'today';
  // Mes y Temporada se fusionaron en Calendario (2026-06-12); las rutas
  // antiguas siguen mapeando aquí mientras viven como shells de redirección.
  if (p.includes('/calendario') || p.includes('/en/calendar') ||
      p.includes('/mes') || p.includes('/en/month') ||
      p.includes('/temporada') || p.includes('/en/season')) return 'calendar';
  // El feed y las páginas de carrera de resultados comparten sección.
  if (p.startsWith('/resultados') || p.startsWith('/en/results')) return 'results';
  if (p.startsWith('/fichajes') || p.startsWith('/en/transfers')) return 'transfers';
  if (p.startsWith('/equipos') || p.startsWith('/corredores') || p.startsWith('/en/teams') || p.startsWith('/en/riders')) return 'teams';
  if (p.startsWith('/videos') || p.startsWith('/en/videos')) return 'videos';
  return null;
}

// El <main> de cada página lleva su propio id (o ninguno), así que en vez de
// imponer id="main" en las ~30 plantillas apuntamos el enlace al que haya.
// tabindex="-1" es imprescindible: sin él el salto mueve el scroll pero no el
// foco, y el teclado seguiría en la cabecera.
function ensureSkipTarget() {
  const link = document.getElementById('skipLink');
  const main = document.querySelector('main');
  if (!link || !main) return;
  if (!main.id) main.id = 'main';
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
  link.setAttribute('href', '#' + main.id);
}

// Pie de todas las páginas, montado sobre el de cada página (que conserva su
// línea de copyright): marca con la descripción del perfil de X, «Secciones»
// y «Más» (Acerca de mí, Datos abiertos, Calendario iCal, Apoyar, Apps,
// Privacidad y Términos y, en la misma lista, Gestión de cookies, que
// js/cookie-consent.js añade antes o después). Se antepone un bloque al
// contenido del pie, sin vaciarlo: lo que una página añada como hijo directo
// de .site-footer se conserva.
// El enlace «Apps» del pie lleva a /apps/ o /en/apps/ (el modal rápido sigue en #navAppsBtn).
function bindFooterApps(root) {
  const el = root.querySelector('button.footer-link--apps');
  if (el) {
    el.addEventListener('click', () => {
      if (typeof window.openAppsModal === 'function') window.openAppsModal();
    });
  }
}

// El año del © de las páginas ya publicadas se pone al día en el navegador.
function refreshCopyrightYear(footer) {
  const line = footer.querySelector('.site-footer__legal') || footer.querySelector(':scope > p');
  const text = line && line.firstChild && line.firstChild.nodeType === 3 ? line.firstChild : null;
  if (text) text.textContent = text.textContent.replace(/(©\s*)\d{4}/, `$1${new Date().getFullYear()}`);
}

// Las páginas generadas con un pie anterior no traen la firma del rediseño gráfico.
function addDesignCredit(footer, s) {
  if (footer.querySelector('.site-footer__signature')) return;
  footer.querySelector('p a[href*="danisanchez"]')?.insertAdjacentHTML('afterend', designCreditHtml(s));
}

function buildFooterNav(s) {
  const footer = document.querySelector('.site-footer');
  if (!footer) return;
  refreshCopyrightYear(footer);
  addDesignCredit(footer, s);
  // Pie ya generado en el build (tools/publicacion): la estructura viene hecha y
  // solo falta enlazar el botón «Apps».
  if (footer.querySelector('.site-footer__top')) { bindFooterApps(footer); return; }
  let actions = footer.querySelector('.site-footer__actions');
  if (!actions) {
    actions = document.createElement('p');
    actions.className = 'site-footer__actions';
  }
  // Las páginas generadas por tools/publicacion traen ya los tres primeros
  // enlaces: se rehace la fila entera (el botón de cookies se conserva).
  actions.querySelectorAll('a.footer-link').forEach(link => link.remove());
  actions.insertAdjacentHTML('afterbegin',
    `<a class="footer-link footer-link--icon footer-link--about" href="${s.aboutHref}">${PRIMARY_ICONS.about}<span>${s.aboutText}</span></a>` +
    `<a class="footer-link footer-link--icon" href="${s.openHref}">${PRIMARY_ICONS.open}<span>${s.openText}</span></a>` +
    `<a class="footer-link footer-link--icon" href="${s.icalHref}">${PRIMARY_ICONS.ical}<span>${s.icalText}</span></a>` +
    `<a class="footer-link footer-link--icon" href="${s.supportHref}" target="_blank" rel="noopener">${PRIMARY_ICONS.support}<span>${s.supportText}</span></a>` +
    `<a class="footer-link footer-link--icon footer-link--apps" href="${s.appsHref}">${PRIMARY_ICONS.apps}<span>${s.appsText}</span></a>` +
    `<a class="footer-link footer-link--icon" href="${s.privacyHref}">${PRIMARY_ICONS.privacy}<span>${s.privacyText}</span></a>` +
    `<a class="footer-link footer-link--icon" href="${s.termsHref}">${PRIMARY_ICONS.terms}<span>${s.termsText}</span></a>`);
  bindFooterApps(actions);

  const calAnio = footerCalendarYear();
  const sections = FOOTER_SECTION_ITEMS.map(key => {
    const label = key === 'calendar' ? `${s[key].text} ${calAnio}` : s[key].text;
    return `<li><a class="footer-link footer-link--icon" href="${s[key].href}">${PRIMARY_ICONS[key]}<span>${label}</span></a></li>`;
  }).join('');
  const top = document.createElement('div');
  top.className = 'site-footer__top';
  top.innerHTML = footerBrandHtml(s) +
    `<nav class="site-footer__col" aria-label="${s.footerSections}"><p class="site-footer__heading" aria-hidden="true">${s.footerSections}</p><ul class="site-footer__list">${sections}</ul></nav>` +
    `<div class="site-footer__col"><p class="site-footer__heading">${s.footerMore}</p></div>`;
  top.lastElementChild.append(actions);
  footer.prepend(top);

  // Privacidad y Términos pasan a «Más»: la línea de copyright queda con la autoría.
  const copyright = footer.querySelector(':scope > p');
  if (copyright) {
    for (const legal of copyright.querySelectorAll('a[href*="privacidad"], a[href*="privacy"], a[href*="terminos"], a[href*="/terms"]')) {
      const sep = legal.previousSibling;
      if (sep && sep.nodeType === 3) sep.textContent = sep.textContent.replace(/\s*-\s*$/, '');
      legal.remove();
    }
    copyright.classList.add('site-footer__legal');
  }
}

function buildHeader(el) {
  const lang = el.dataset.lang || detectLang();
  const s = STRINGS[lang] || STRINGS.es;
  const hasBack = el.hasAttribute('data-back');
  const active = el.dataset.active || detectActive();

  // Página generada en el build con la cabecera ya escrita: se conserva.
  if (!el.querySelector('.site-header__inner')) el.innerHTML = headerHtml({ lang, hasBack, active });
  // Flecha solo de móvil (Calendario y Fichajes): vuelve a la página de la que se vino si no es CX.
  const movilBack = el.querySelector('#backBtn.back-btn--movil');
  try {
    const from = document.referrer && new URL(document.referrer);
    if (movilBack && from && from.origin === location.origin && from.pathname !== location.pathname && !isCxAgendaPath(from.pathname)) movilBack.href = from.href;
  } catch (_) {}
  // Las barras fijas de cada página se colocan bajo la cabecera solo cuando
  // esta es fija (escritorio y tableta); en móvil se desplaza con la página.
  const measureHeader = new ResizeObserver(() => {
    const sticky = getComputedStyle(el).position === 'sticky';
    document.documentElement.style.setProperty('--site-header-h', `${sticky ? el.getBoundingClientRect().height : 0}px`);
  });
  measureHeader.observe(el);
  buildFooterNav(s);

  ensureSkipTarget();

  // Botón "Apps": apps-modal.js (script clásico al pie) ya corrió y dejó
  // window.openAppsModal, pero no pudo enlazar el botón (aún no existía).
  const appsBtn = el.querySelector('#navAppsBtn');
  if (appsBtn && typeof window.openAppsModal === 'function') {
    appsBtn.addEventListener('click', window.openAppsModal);
  }
}

// API para que una página controle el botón "← Volver" del header EN RUNTIME,
// en su posición (a la izquierda del logo). El CSS .site-header__inner:has(.back-btn)
// reajusta el layout solo según esté o no el botón. Usos:
//   ccHeaderBack({ href })    → enlace (recarga/navega). P. ej. resultados → feed.
//   ccHeaderBack({ onClick }) → botón que ejecuta JS sin navegar (vuelve a una
//                               vista interna, como la ficha de equipo de Fichajes).
//   ccHeaderBack({ movil: true }) → la flecha solo de móvil de la sección (Fichajes).
//   ccHeaderBack(null)        → oculta el botón.
// Pensada para páginas SPA que cambian de vista sin recargar; el header se
// construye una vez, así que este control es la vía para un "volver" dinámico.
window.ccHeaderBack = cfg => headerBack(cfg, detectLang());

const _el = document.getElementById('siteHeader');
if (_el) {
  buildHeader(_el);
  bindSearch(_el);
}

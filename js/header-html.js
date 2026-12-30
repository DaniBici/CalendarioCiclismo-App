// ─────────────────────────────────────────────────────────────────
//  HEADER — marcado de la cabecera, sin DOM
//  Lo usa js/header.js (montaje en el navegador) y lo usará el paso de build
//  que escribe la cabecera en las páginas generadas, que así coinciden.
// ─────────────────────────────────────────────────────────────────

// Marca: los dos iconos del logotipo (calendario y bicicleta, Lucide, trazo 2)
// calados en una placa del color de la marca. Placa de Alejandro Monteagudo
// Niella. Cada uso lleva su propia máscara: los id no se repiten en la página.
function logoSvg(clase, mascara) {
  return `<svg class="${clase}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 32" width="62" height="32" aria-hidden="true" focusable="false"><defs><mask id="${mascara}" maskUnits="userSpaceOnUse" x="0" y="0" width="62" height="32"><rect width="62" height="32" fill="#fff"/><g fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(4 4)"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></g><g transform="translate(34 4)"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></g></g></mask></defs><rect width="62" height="32" rx="8" fill="currentColor" mask="url(#${mascara})"/></svg>`;
}

// Marca del pie: el logotipo de la cabecera y el nombre, con la descripción del
// perfil de X debajo.
export function footerBrandHtml(s) {
  return `<div class="site-footer__about"><a class="site-footer__brand" href="${s.home}" aria-label="${s.logoAria}">${logoSvg('site-footer__mark', 'ccFooterLogoMask')}<span>Calendario Ciclismo</span></a>` +
    `<p class="site-footer__desc">${s.footerDescription}</p></div>`;
}

// Firma del rediseño gráfico, tras el dueño del sitio en la línea de autoría del pie.
export function designCreditHtml(s) {
  return ` - ${s.designCreditText} <a class="site-footer__signature" href="https://x.com/ZipiZapismo" target="_blank" rel="noopener">Alejandro Monteagudo Niella</a>`;
}

// Flecha de volver con el mismo trazo que los iconos del menú.
export const BACK_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';
// El hueco de la flecha existe siempre (invisible en Hoy): en tableta y
// escritorio la marca y el menú no cambian de posición al pasar de una sección
// a otra. En móvil el hueco no ocupa espacio (css/app.css) y la marca solo se
// desplaza cuando hay flecha.
export const BACK_PLACEHOLDER = '<span class="back-btn back-btn--placeholder" id="backBtn" aria-hidden="true"></span>';

export const PRIMARY_ICONS = {
  // Mismo vector que la pestaña Hoy de Android: Icons.Filled.CalendarToday.
  today: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2Zm0 16H5V9h14v11ZM7 11h5v5H7Z"/></svg>',
  // Calendario con reloj (Lucide calendar-clock): las citas que vienen. En las apps: calendar.badge.clock (iOS) e
  // Icons.Outlined.EventUpcoming (Android).
  upcoming: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5M16 2v4M8 2v4M3 10h5"/><path d="M17.5 17.5 16 16.3V14"/><circle cx="16" cy="16" r="6"/></svg>',
  results: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
  // Reproducción en un rectángulo: mismo vector que play.rectangle (iOS) e
  // Icons.Outlined.SmartDisplay (Android).
  videos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 9l5 3-5 3z"/></svg>',
  transfers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3"/></svg>',
  // Dos personas (Lucide users): Equipos y sus fichas de corredor.
  teams: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  // Monograma CX exclusivo del submenú; misma geometría que ic_cyclocross.xml
  // (Android) y CyclocrossEmblem (iOS).
  cyclocross: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M 9.5 8 C 6.5 5.8 2 7.4 2 12 C 2 16.6 6.5 18.2 9.5 16"/><path d="M 13.5 7.5 L 21.5 16.5 M 21.5 7.5 L 13.5 16.5"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  // Calendario iCal: calendario con «+» (Lucide calendar-plus), distinto del de la sección.
  ical: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4M16 2v4M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8M3 10h18M16 19h6M19 16v6"/></svg>',
  // Lupa (Lucide search): abre el buscador, un diálogo sobre la página en curso.
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  about: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.66 3.58 3 8 3s8-1.34 8-3V5M4 12v7c0 1.66 3.58 3 8 3s8-1.34 8-3v-7"/></svg>',
  support: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z"/></svg>',
  apps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
  terms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  privacy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>',
};

export const STRINGS = {
  es: {
    home: '/',
    backLabel: 'Volver al calendario', backShortLabel: 'Volver',
    logoAria: 'Calendario Ciclismo - Inicio',
    aboutHref: '/about/', aboutText: 'Acerca de mí',
    openHref: '/abierto/', openText: 'Datos abiertos',
    icalHref: '/suscripcion/', icalText: 'Calendario iCal',
    designCreditText: 'Rediseño gráfico por',
    privacyHref: '/privacidad.html', privacyText: 'Privacidad',
    termsHref: '/terminos.html', termsText: 'Términos',
    footerSections: 'Secciones', footerMore: 'Más',
    // La descripción del perfil de X (@CalCiclismo).
    footerDescription: 'Toda la info de las carreras ciclistas profesionales: horarios, recorridos, resultados, dorsales y cómo ver por TV y online. Disponible en iOS, Android y web.',
    supportHref: 'https://ko-fi.com/calendariociclismo', supportText: 'Apoyar',
    appsHref: '/apps/', appsText: 'Apps', appsLabel: 'Abrir opciones de apps',
    searchLabel: 'Buscar',
    themeLabel: 'Cambiar entre tema claro y oscuro',
    viewsAria: 'Vistas',
    skipText: 'Saltar al contenido',
    today:  { href: '/hoy/',          text: 'Hoy' },
    upcoming:{ href: '/proximas/',    text: 'Próximas' },
    results:{ href: '/resultados/',   text: 'Resultados' },
    videos: { href: '/videos/',      text: 'Vídeos' },
    transfers:{ href: '/fichajes/',   text: 'Fichajes' },
    teams:  { href: '/equipos/',     text: 'Equipos' },
    cyclocross:{ href: '/ciclocross/', text: 'Ciclocross' },
    calendar:{ href: '/calendario/', text: 'Calendario' },
  },
  en: {
    home: '/en/',
    backLabel: 'Back to calendar', backShortLabel: 'Back',
    logoAria: 'Calendario Ciclismo - Home',
    aboutHref: '/en/about/', aboutText: 'About me',
    openHref: '/en/open/', openText: 'Open Data',
    icalHref: '/en/subscription/', icalText: 'iCal calendar',
    designCreditText: 'Graphic redesign by',
    privacyHref: '/en/privacy/', privacyText: 'Privacy',
    termsHref: '/en/terms/', termsText: 'Terms',
    footerSections: 'Sections', footerMore: 'More',
    footerDescription: 'All the info on professional cycling races: schedules, routes, results, startlists and how to watch on TV and online. Available on iOS, Android and the web.',
    supportHref: 'https://ko-fi.com/calendariociclismo', supportText: 'Support',
    appsHref: '/en/apps/', appsText: 'Apps', appsLabel: 'Open app options',
    searchLabel: 'Search',
    themeLabel: 'Switch between light and dark theme',
    viewsAria: 'Views',
    skipText: 'Skip to content',
    today:  { href: '/en/today/',    text: 'Today' },
    upcoming:{ href: '/en/upcoming/', text: 'Upcoming' },
    results:{ href: '/en/results/',   text: 'Results' },
    videos: { href: '/en/videos/',   text: 'Videos' },
    transfers:{ href: '/en/transfers/', text: 'Transfers' },
    teams:  { href: '/en/teams/',    text: 'Teams' },
    cyclocross:{ href: '/en/cyclocross/', text: 'Cyclocross' },
    calendar:{ href: '/en/calendar/', text: 'Calendar' },
  },
};

// Destinos del menú (6.0): Hoy · Próximas · Resultados · Equipos · Vídeos · Calendario en escritorio; en la
// barra inferior de móvil, los cinco primeros, como la barra de las apps. Calendario (NAV_DESKTOP_ONLY) se
// abre en móvil desde la fecha de Hoy y Próximas de carretera (agendaDateLinkHtml de js/shared/agenda-date.js), en todos los anchos.
// Fichajes sale de la barra y se abre desde el cintillo y los enlaces de Hoy y Próximas; el pie lo conserva.
// Ciclocross vive dentro de Hoy, con el conmutador CX / Ruta, y Hoy está activo en sus páginas. En
// escritorio comparten fila con la marca y las acciones; en móvil forman la barra inferior, sin
// desplazamiento. «Acerca de mí» y «Datos abiertos» viven en el pie.
export const PRIMARY_NAV_ITEMS = ['today', 'upcoming', 'results', 'teams', 'videos', 'calendar'];
// Destinos que css/app.css oculta hasta 760 px (.primary-nav__main--desktop).
export const NAV_DESKTOP_ONLY = new Set(['calendar']);
// Secciones con flecha de volver solo en móvil: Calendario y Fichajes no están en la barra inferior.
const BACK_MOVIL = new Set(['calendar', 'transfers']);
// Secciones del pie: los destinos de la barra más Fichajes.
export const FOOTER_SECTION_ITEMS = ['today', 'upcoming', 'results', 'videos', 'transfers', 'teams', 'calendar'];

// Selector ES/EN escrito con la cabecera (también en el HTML generado en el
// build): montarlo al cargar desplazaba la cabecera. js/lang-switch.js solo le
// añade el comportamiento; el idioma activo es el de la página.
function langSwitcherHtml(lang) {
  const button = (code, title) =>
    `<button class="lang-btn${lang === code ? ' lang-btn--active' : ''}" data-lang="${code}" title="${title}">${code.toUpperCase()}</button>`;
  return `<div id="langSwitcher" class="lang-switcher" data-active="${lang}"><span class="lang-knob" aria-hidden="true"></span>` +
    `${button('es', 'Español')}${button('en', 'English')}</div>`;
}

// Tema claro / oscuro (js/theme.js). Lleva los dos iconos y css/app.css
// muestra el del tema al que se pasa: sol en oscuro, luna en claro.
const THEME_ICONS = '<svg class="theme-toggle__light" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
  '<svg class="theme-toggle__dark" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" fill="currentColor"/></svg>';

/** Interior de <header id="siteHeader">: enlace de salto, marca, vistas y acciones. */
// En las secciones de BACK_MOVIL la flecha de volver aparece solo hasta 760 px (`back-btn--movil`); desde
// 761 px ocupa el hueco invisible de siempre. js/header.js y, en lo publicado, volverMovil
// (tools/publicacion/cliente/volver.js) la llevan a la página de la que se vino; si no, a la portada.
export function headerHtml({ lang = 'es', hasBack = false, active = null, topbar = '', backHref = null } = {}) {
  const s = STRINGS[lang] || STRINGS.es;
  if (!hasBack && BACK_MOVIL.has(active)) hasBack = 'movil';
  const defaultBack = hasBack === 'movil' ? (lang === 'en' ? '/en/road/' : '/carretera/') : s.home;
  const href = backHref || defaultBack;
  const backBtn = hasBack
    ? `<a class="back-btn${hasBack === 'movil' ? ' back-btn--movil' : ''}" id="backBtn" href="${href}" aria-label="${hasBack === 'movil' ? s.backShortLabel : s.backLabel}">${BACK_ICON}</a>`
    : BACK_PLACEHOLDER;
  const primaryNav = `<nav class="primary-nav" aria-label="${s.viewsAria}"><div class="primary-nav__inner">` +
    PRIMARY_NAV_ITEMS.map(key => {
      const item = s[key];
      return `<a class="primary-nav__main${NAV_DESKTOP_ONLY.has(key) ? ' primary-nav__main--desktop' : ''}${active === key ? ' active' : ''}" href="${item.href}"${active === key ? ' aria-current="page"' : ''}><span class="primary-nav__icon">${PRIMARY_ICONS[key]}</span><span>${item.text}</span></a>`;
    }).join('') +
    '</div></nav>';
  // Primer elemento enfocable del documento: evita repetir cabecera,
  // navegación y filtros en cada página (WCAG 2.4.1).
  return `<a class="skip-link" id="skipLink" href="#main">${s.skipText}</a>` +
    '<div class="site-header__inner">' +
      backBtn +
      `<a class="site-logo" href="${s.home}" aria-label="${s.logoAria}">${logoSvg('site-logo__mark', 'ccLogoMask')}<span class="site-logo__text">Calendario Ciclismo</span></a>` +
      primaryNav +
      // Cluster de utilidades, SIEMPRE visible: buscar · Apps · apoyar · tema · idioma.
      '<div class="header-actions">' +
        `<button class="nav-search-btn" id="navSearchBtn" type="button" title="${s.searchLabel}" aria-label="${s.searchLabel}" aria-keyshortcuts="/ Control+K Meta+K"><span class="header-action-icon">${PRIMARY_ICONS.search}</span></button>` +
        `<button class="nav-apps-btn" id="navAppsBtn" type="button" aria-label="${s.appsLabel}"><span class="header-action-icon">${PRIMARY_ICONS.apps}</span><span>${s.appsText}</span></button>` +
        '<span class="header-actions__divider" aria-hidden="true"></span>' +
        `<a class="header-support-link" href="${s.supportHref}" aria-label="${s.supportText}" target="_blank" rel="noopener"><span class="header-action-icon">${PRIMARY_ICONS.support}</span><span>${s.supportText}</span></a>` +
        `<button class="theme-toggle" type="button" title="${s.themeLabel}" aria-label="${s.themeLabel}">${THEME_ICONS}</button>` +
        langSwitcherHtml(lang === 'en' ? 'en' : 'es') +
      '</div>' +
      // Barra superior de las fichas en móvil (shared.mobileTopbarHtml).
      topbar +
    '</div>';
}

// Año de la temporada activa del calendario en el pie (oct-dic apunta ya al año siguiente).
export function footerCalendarYear(now = new Date()) {
  return now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
}

// Año civil en Europe/Madrid (coincide con el cambio de día del publicador).
function copyrightYear(now = new Date()) {
  return Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric' }).format(now));
}

// Línea de autoría del pie (sin Privacidad ni Términos, que viven en «Más»).
function creditosPie(lang) {
  const anio = copyrightYear();
  return lang === 'en'
    ? `<p class="site-footer__legal">&copy; ${anio} Calendario Ciclismo - Created and edited by <a href="https://danisanchez.info" target="_blank" rel="noopener">Dani&nbsp;S&aacute;nchez</a>${designCreditHtml(STRINGS.en)}</p>`
    : `<p class="site-footer__legal">&copy; ${anio} Calendario Ciclismo - Ideado y editado por <a href="https://danisanchez.info" target="_blank" rel="noopener">Dani&nbsp;S&aacute;nchez</a>${designCreditHtml(STRINGS.es)}</p>`;
}

// Pie común de todas las páginas: la misma estructura que monta buildFooterNav
// (js/header.js) y que el navegador conserva. Lo generan el publicador y los prerender.
export function footerHtml(lang = 'es') {
  const s = STRINGS[lang] || STRINGS.es;
  const enlace = (clase, href, icono, texto, extra = '') => `<a class="footer-link footer-link--icon${clase}" href="${href}"${extra}>${PRIMARY_ICONS[icono]}<span>${texto}</span></a>`;
  const acciones = '<p class="site-footer__actions">'
    + enlace(' footer-link--about', s.aboutHref, 'about', s.aboutText)
    + enlace('', s.openHref, 'open', s.openText)
    + enlace('', s.icalHref, 'ical', s.icalText)
    + enlace('', s.supportHref, 'support', s.supportText, ' target="_blank" rel="noopener"')
    + enlace(' footer-link--apps', s.appsHref, 'apps', s.appsText)
    + enlace('', s.privacyHref, 'privacy', s.privacyText)
    + enlace('', s.termsHref, 'terms', s.termsText)
    + '</p>';
  const calAnio = footerCalendarYear();
  const secciones = FOOTER_SECTION_ITEMS.map(clave => {
    const etiqueta = clave === 'calendar' ? `${s[clave].text} ${calAnio}` : s[clave].text;
    return `<li>${enlace('', s[clave].href, clave, etiqueta)}</li>`;
  }).join('');
  return `<footer class="site-footer"><div class="site-footer__top">${footerBrandHtml(s)}`
    + `<nav class="site-footer__col" aria-label="${s.footerSections}"><p class="site-footer__heading" aria-hidden="true">${s.footerSections}</p><ul class="site-footer__list">${secciones}</ul></nav>`
    + `<div class="site-footer__col"><p class="site-footer__heading">${s.footerMore}</p>${acciones}</div></div>${creditosPie(lang)}</footer>`;
}

// Sustituye por el pie común el pie del final de una página ya publicada (la parte
// que los compositores reutilizan tras </main>). El idioma sale de <html lang> de esa página.
export function renovarPie(tail, source) {
  const lang = /<html[^>]*\blang="en"/i.test(source) ? 'en' : 'es';
  const ini = tail.indexOf('<footer');
  const fin = tail.indexOf('</footer>');
  if (ini < 0 || fin < ini) return tail;
  return tail.slice(0, ini) + footerHtml(lang) + tail.slice(fin + '</footer>'.length);
}

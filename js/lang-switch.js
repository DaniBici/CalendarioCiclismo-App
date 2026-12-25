// ─────────────────────────────────────────────────────────────────
//  lang-switch.js — Selector de idioma ES/EN + auto-redirect
//  Cargado como <script> al final del <body> en todas las páginas raíz.
// ─────────────────────────────────────────────────────────────────

(function () {
  'use strict';

  // EN_DOMAIN se lee de CONFIG (inyectada por config.js) o de window.EN_DOMAIN como fallback
  const EN_DOMAIN = (typeof CONFIG !== 'undefined' && CONFIG.enDomain)
    || (typeof window.EN_DOMAIN !== 'undefined' && window.EN_DOMAIN)
    || null;

  function getLang() {
    try { return localStorage.getItem('cc_lang'); } catch { return null; }
  }
  function setLang(lang) {
    try { localStorage.setItem('cc_lang', lang); } catch {}
  }

  function isEnHost() {
    return EN_DOMAIN && window.location.hostname === EN_DOMAIN;
  }

  function currentLang() {
    if (isEnHost()) return 'en';
    if (window.location.pathname.startsWith('/en/') || window.location.pathname === '/en') return 'en';
    return 'es';
  }

  // Los rastreadores renderizan con navigator.language inglés y sin estado
  // guardado: redirigirlos hace que Google indexe `/` con el contenido de `/en/`.
  function isCrawler() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    return /bot|crawl|spider|slurp|google|bing|yandex|baidu|duckduck|lighthouse/i.test(ua);
  }

  // ── Auto-redirect (solo en raíz '/', una vez, sin elección previa, nunca a rastreadores) ──
  function maybeAutoRedirect() {
    const stored = getLang();
    if (stored) return; // ya eligió, no redirigir
    if (isCrawler()) return;
    if (window.location.pathname !== '/' && window.location.pathname !== '/index.html') return;
    const lang = navigator.language || navigator.userLanguage || '';
    if (!lang.toLowerCase().startsWith('en')) return;

    setLang('en');
    const enBase = EN_DOMAIN ? `https://${EN_DOMAIN}/` : '/en/';
    window.location.replace(enBase + window.location.search);
  }

  // ── Leer hreflang del DOM (escrito por la SPA tras cargar datos) ──
  function hreflangUrl(lang) {
    const el = document.querySelector(`link[rel="alternate"][hreflang="${lang}"]`);
    return el ? el.href : null;
  }

  // ── Preservar query params actuales (p.ej. ?date=) al cruzar dominios ──
  // Los hreflang estáticos de las páginas raíz no incluyen el filtro de fecha,
  // así que mergeamos los params actuales sin sobrescribir los que ya trae el destino.
  function mergeSearch(targetUrlStr) {
    try {
      const targetUrl = new URL(targetUrlStr, window.location.origin);
      const currentParams = new URLSearchParams(window.location.search);
      currentParams.forEach((value, key) => {
        if (!targetUrl.searchParams.has(key)) {
          targetUrl.searchParams.set(key, value);
        }
      });
      if (/\/(ciclocross|cyclocross)\//.test(window.location.pathname) &&
          /^#(ME|WE|MU|WU|MJ|WJ|general(?:-(?:ME|WE|MU|WU|MJ|WJ))?)$/.test(window.location.hash)) {
        targetUrl.hash = window.location.hash;
      }
      return targetUrl.toString();
    } catch {
      return targetUrlStr;
    }
  }

  // ── Query del calendario en el idioma de destino ───────────────
  // Espejo de js/calendario-query.js (este script no es módulo):
  // ES ?vista=mes|temporada&mes=AAAA-MM ↔ EN ?view=month|season&month=AAAA-MM.
  function calendarSearch(targetLang) {
    const p = new URLSearchParams(window.location.search);
    const toEn = { mes: 'month', temporada: 'season' };
    const fromEn = { month: 'mes', season: 'temporada' };
    let view = p.get('vista');
    if (view !== 'mes' && view !== 'temporada') view = fromEn[p.get('view')] || null;
    const month = [p.get('mes'), p.get('month')]
      .find(v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v || '')) || null;
    ['vista', 'view', 'mes', 'month'].forEach(k => p.delete(k));
    const en = targetLang === 'en';
    if (view) p.set(en ? 'view' : 'vista', en ? toEn[view] : view);
    if (month) p.set(en ? 'month' : 'mes', month);
    const s = p.toString();
    return s ? '?' + s : '';
  }

  // ── Construir URL en el idioma de destino ──────────────────────
  function buildTargetUrl(targetLang) {
    const path = window.location.pathname;

    if (targetLang === 'en') {
      // ES → EN
      if (isEnHost()) return window.location.href; // ya en EN

      // Si hay dominio EN dedicado, reescribe calendariociclismo.app/en/... → dominioEN/...
      // Sin dominio (EN_DOMAIN vacío) devuelve la URL /en/ intacta.
      function toEnDomain(url) {
        if (!EN_DOMAIN) return url;
        try {
          const u = new URL(url);
          const cleanPath = u.pathname.replace(/^\/en(?=\/|$)/, '') || '/';
          return `https://${EN_DOMAIN}${cleanPath}${u.search}${u.hash}`;
        } catch { return url; }
      }

      // Mapeo de rutas estáticas conocidas
      const staticMap = {
        '/':             '/en/',
        '/index.html':   '/en/',
        '/calendario/':   '/en/calendar/',
        '/calendario.html': '/en/calendar/',
        '/ciclocross/':   '/en/cyclocross/',
        '/ciclocross.html': '/en/cyclocross/',
        '/mes.html':     '/en/calendar/',
        '/temporada.html': '/en/calendar/',
        '/about/':       '/en/about/',
        '/about.html':   '/en/about/',
        '/abierto/':     '/en/open/',
        '/abierto.html': '/en/open/',
        '/apoyar/':      '/en/support/',
        '/apps/':        '/en/apps/',
        '/betaandroid.html': '/en/apps/',
        '/resultados/':  '/en/results/',
        '/resultados/ciclocross/': '/en/results/cyclocross/',
        '/ranking-uci/': '/en/uci-ranking/',
        '/ranking-uci/femenino/': '/en/uci-ranking/women/',
        '/ranking-uci/trienio/': '/en/uci-ranking/three-year/',
        '/ranking-uci/trienio/femenino/': '/en/uci-ranking/three-year/women/',
        '/victorias/': '/en/wins/',
        '/victorias/femenino/': '/en/wins/women/',
        '/fichajes/':    '/en/transfers/',
        '/privacidad.html': '/en/privacy/',
        '/terminos.html': '/en/terms/',
        '/suscripcion/': '/en/subscription/',
        '/campeonatos-nacionales-2026.html': '/en/2026-national-championships/',
      };
      if (staticMap[path]) {
        const search = staticMap[path] === '/en/calendar/' ? calendarSearch('en') : window.location.search;
        return toEnDomain(window.location.origin + staticMap[path] + search);
      }

      // Para rutas dinámicas: leer hreflang="en" escrito por la SPA al cargar datos
      if (path.startsWith('/jornada/') || path.startsWith('/competicion/') || path.startsWith('/inscritos/') || path.startsWith('/orden-salida/') || path.startsWith('/resultados/') || path.startsWith('/ciclocross/')) {
        const enUrl = hreflangUrl('en');
        if (enUrl) return toEnDomain(mergeSearch(enUrl));
      }

      // perfil/ y mapa/ (incluidos los shells .html del fallback de 404) →
      // intentar hreflang="en" que la SPA escribió al cargar; si no hay
      // equivalente EN → raíz EN.
      if (path.startsWith('/perfil/') || path.startsWith('/mapa/')
          || path === '/perfil.html' || path === '/mapa.html') {
        const enUrl = hreflangUrl('en');
        if (enUrl) return toEnDomain(mergeSearch(enUrl));
        return EN_DOMAIN ? `https://${EN_DOMAIN}/` : window.location.origin + '/en/';
      }

      // Fallback: raíz EN
      if (EN_DOMAIN) return `https://${EN_DOMAIN}/`;
      return window.location.origin + '/en/';
    } else {
      // EN → ES
      if (!isEnHost() && !path.startsWith('/en/')) return window.location.href; // ya en ES

      // Si estamos en el dominio inglés, intentar hreflang="es" primero
      if (isEnHost()) {
        const esUrl = hreflangUrl('es');
        if (esUrl) return mergeSearch(esUrl);

        const appBase = (typeof CONFIG !== 'undefined' && CONFIG.webOrigin)
          ? CONFIG.webOrigin
          : 'https://calendariociclismo.app';

        // Mapear rutas limpias del dominio EN dedicado a sus equivalentes en ES
        const cleanPathMap = {
          '/':              '/',
          '/calendar/':     '/calendario/',
          '/month/':        '/calendario/',
          '/season/':       '/calendario/',
          '/about/':        '/about/',
          '/open/':         '/abierto/',
          '/support/':      '/apoyar/',
          '/results/':      '/resultados/',
          '/results/cyclocross/': '/resultados/ciclocross/',
          '/uci-ranking/':  '/ranking-uci/',
          '/uci-ranking/women/': '/ranking-uci/femenino/',
          '/uci-ranking/three-year/': '/ranking-uci/trienio/',
          '/uci-ranking/three-year/women/': '/ranking-uci/trienio/femenino/',
          '/wins/':         '/victorias/',
          '/wins/women/':   '/victorias/femenino/',
          '/transfers/':    '/fichajes/',
          '/privacy/':      '/privacidad.html',
          '/terms/':        '/terminos.html',
          '/subscription/': '/suscripcion/',
          '/apps/':         '/apps/',
          '/beta/':         '/apps/',
          '/2026-national-championships/': '/campeonatos-nacionales-2026.html',
        };
        const esPath = cleanPathMap[path] || '/';
        return appBase + esPath + (esPath === '/calendario/' ? calendarSearch('es') : window.location.search);
      }

      // Para rutas dinámicas EN: leer hreflang="es" del DOM (presente en páginas pre-renderizadas)
      if (path.startsWith('/en/stage/') || path.startsWith('/en/race/') || path.startsWith('/en/startlist/') || path.startsWith('/en/results/') || path.startsWith('/en/profile/') || path.startsWith('/en/route-map/') || path.startsWith('/en/cyclocross/')) {
        const esUrl = hreflangUrl('es');
        if (esUrl) return mergeSearch(esUrl);
      }

      // Reescribir rutas /en/* → ES equivalente
      const qs = window.location.search;
      if (path === '/en/' || path === '/en') return '/' + qs;
      if (path.startsWith('/en/calendar/')) return '/calendario/' + calendarSearch('es');
      if (path.startsWith('/en/month/')) return '/calendario/' + calendarSearch('es');
      if (path.startsWith('/en/season/')) return '/calendario/' + calendarSearch('es');
      if (path.startsWith('/en/about/')) return '/about/' + qs;
      if (path.startsWith('/en/open/')) return '/abierto/' + qs;
      if (path.startsWith('/en/support/')) return '/apoyar/' + qs;
      if (path.startsWith('/en/apps/')) return '/apps/' + qs;
      if (path.startsWith('/en/beta/')) return '/apps/' + qs;
      if (path === '/en/results/cyclocross/') return '/resultados/ciclocross/' + qs;
      if (path.startsWith('/en/results/')) return '/resultados/' + qs;
      if (path === '/en/uci-ranking/women/') return '/ranking-uci/femenino/' + qs;
      if (path === '/en/uci-ranking/three-year/') return '/ranking-uci/trienio/' + qs;
      if (path === '/en/uci-ranking/three-year/women/') return '/ranking-uci/trienio/femenino/' + qs;
      if (path === '/en/wins/') return '/victorias/' + qs;
      if (path === '/en/wins/women/') return '/victorias/femenino/' + qs;
      if (path.startsWith('/en/uci-ranking/')) return '/ranking-uci/' + qs;
      if (path.startsWith('/en/transfers/')) return '/fichajes/' + qs;
      if (path.startsWith('/en/privacy/')) return '/privacidad.html' + qs;
      if (path.startsWith('/en/terms/')) return '/terminos.html' + qs;
      if (path.startsWith('/en/subscription/')) return '/suscripcion/' + qs;
      if (path.startsWith('/en/2026-national-championships/')) return '/campeonatos-nacionales-2026.html' + qs;

      return '/';
    }
  }

  // ── Selector ES↔EN de la cabecera ───────────────────────────────
  // js/header-html.js lo escribe con la cabecera (también en el HTML generado
  // en el build); aquí solo se crea si falta.
  function makeSwitcher(id) {
    const lang = currentLang();
    const switcher = document.createElement('div');
    switcher.id = id;
    switcher.className = 'lang-switcher';
    switcher.dataset.active = lang; // posiciona el knob deslizante vía CSS
    switcher.innerHTML = `
      <span class="lang-knob" aria-hidden="true"></span>
      <button class="lang-btn${lang === 'es' ? ' lang-btn--active' : ''}" data-lang="es" title="Español">ES</button>
      <button class="lang-btn${lang === 'en' ? ' lang-btn--active' : ''}" data-lang="en" title="English">EN</button>
    `;
    return switcher;
  }

  function bindSwitcher(switcher) {
    // La cabecera marca el idioma de la ruta; en un dominio inglés dedicado
    // manda el host.
    const lang = currentLang();
    if (switcher.dataset.active !== lang) {
      switcher.dataset.active = lang;
      switcher.querySelectorAll('.lang-btn').forEach(btn => btn.classList.toggle('lang-btn--active', btn.dataset.lang === lang));
    }
    switcher.addEventListener('click', e => {
      const btn = e.target.closest('.lang-btn');
      if (!btn) return;
      const target = btn.dataset.lang;
      if (target === currentLang()) return;
      switcher.dataset.active = target; // desliza el knob antes de navegar
      setLang(target);
      window.location.href = buildTargetUrl(target);
    });
  }

  function renderLangSwitcher() {
    // Único selector, siempre visible, al final del cluster de utilidades
    // del header.
    let switcher = document.getElementById('langSwitcher');
    if (!switcher) {
      const actions = document.querySelector('.header-actions');
      if (!actions) return;
      switcher = makeSwitcher('langSwitcher');
      actions.appendChild(switcher);
    }
    bindSwitcher(switcher);
  }

  // ── Init ─────────────────────────────────────────────────────
  maybeAutoRedirect();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderLangSwitcher);
  } else {
    renderLangSwitcher();
  }
})();

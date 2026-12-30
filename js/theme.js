// ─────────────────────────────────────────────────────────────────
//  THEME — claro / oscuro: elección del botón de la cabecera o, sin ella,
//  el tema del dispositivo
//  Carga antes de pintar la página (inline en <head>) para evitar flash
// ─────────────────────────────────────────────────────────────────

(function () {
  // Elección del botón de la cabecera: «light» o «dark» en `cc-theme`
  // (almacenamiento esencial). Sin elección, el tema del dispositivo.
  const KEY = 'cc-theme';

  function systemTheme() {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }

  function savedTheme() {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch { return null; }
  }

  function currentTheme() {
    return savedTheme() || systemTheme();
  }

  // Colores de fondo base — deben coincidir con --bg y --bg-header de css/app.css
  // (:root oscuro / html.light claro).
  const BG = { dark: '#0b0c0f', light: '#eef1f5' };
  const THEME_COLOR = { dark: '#222429', light: '#ffffff' };

  // Sin elección guardada, declarar «light dark» para que Safari 27.3+ (Adaptive
  // Dark Mode) reconozca el soporte nativo de ambos temas y siga al sistema. Con
  // elección manual clara, «light only» evita que el navegador la oscurezca por su cuenta.
  function colorSchemeFor(saved) {
    return saved === 'light' ? 'light only' : saved === 'dark' ? 'dark' : 'light dark';
  }

  function syncMeta() {
    const saved = savedTheme();
    const scheme = colorSchemeFor(saved);
    const metaScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaScheme && metaScheme.getAttribute('content') !== scheme) {
      metaScheme.setAttribute('content', scheme);
    }
    if (saved) {
      const color = THEME_COLOR[saved];
      document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
        if (meta.getAttribute('content') !== color) meta.setAttribute('content', color);
      });
    }
  }

  function apply(theme) {
    const root = document.documentElement;
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('dark',  theme === 'dark');
    // Pintar el fondo inline YA, sin esperar a que app.css descargue: este
    // script corre síncrono en <head> antes que la hoja de estilos, así que
    // sin esto el primer paint (sobre todo navegando a una página cuyo CSS
    // no está en caché) muestra el blanco por defecto del navegador → flash.
    // color-scheme además tiñe el lienzo nativo del navegador.
    root.style.backgroundColor = BG[theme] || BG.dark;
    root.style.colorScheme = colorSchemeFor(savedTheme());
    syncMeta();
  }

  // Favicon: /favicon.svg sigue al tema del navegador con su propio media
  // query. Con una elección guardada se usa la variante fija de ese tema. Se
  // sustituye el <link> entero porque Chrome no siempre repinta la pestaña al
  // cambiar solo el href. Safari usa los PNG, que no cambian.
  function syncFavicon() {
    const saved = savedTheme();
    const href = saved ? `/favicon-${saved === 'light' ? 'claro' : 'oscuro'}.svg` : '/favicon.svg';
    document.querySelectorAll('link[rel="icon"][type="image/svg+xml"]').forEach(link => {
      if (link.getAttribute('href') === href) return;
      const nuevo = link.cloneNode();
      nuevo.setAttribute('href', href);
      link.replaceWith(nuevo);
    });
  }

  function toggle() {
    const next = currentTheme() === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(KEY, next); } catch {}
    apply(next);
    syncFavicon();
  }

  // Aplicar inmediatamente al cargar. Los <link> del favicon y las <meta> pueden ir
  // después de este script: también al terminar el análisis del documento.
  apply(currentTheme());
  syncFavicon();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { syncMeta(); syncFavicon(); });
  }

  // Sin elección guardada, seguir el tema del sistema con la página abierta
  // (p. ej. cambio automático al anochecer).
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (savedTheme()) return;
    apply(systemTheme());
  });

  // Clave del antiguo modo automático: ya no se lee.
  try { localStorage.removeItem('cc-theme-auto'); } catch {}

  // La cabecera la escriben el build o js/header.js: delegación en el
  // documento. El botón trae los dos iconos y css/app.css muestra el del
  // tema al que se pasa.
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('.theme-toggle')) toggle();
  });

  // Cortina anti-flash de la pantalla de carga: este script corre síncrono
  // ANTES del primer paint, pero js/page-loading.js (módulo, vía header.js)
  // solo corre tras el parse → sin cortina el contenido se ve 1-2 décimas.
  // La clase pinta un ::before a pantalla completa (css/app.css) que
  // page-loading.js retira al montar el overlay (o si la página no tiene
  // marcador de carga); failsafe CSS a los 5 s por si header.js no llega.
  // El panel tiene su propio shell sin header.js → fuera.
  if (!window.location.pathname.startsWith('/panel')) {
    document.documentElement.classList.add('cc-booting');
  }
})();

// ── Fundido entre páginas ──────────────────────────────────────
// La regla @view-transition del <head> funde la página anterior con la nueva,
// pero el navegador captura la nueva en su primer pintado, cuando casi todas
// aún esperan a su JS (cortina, marcador de carga o lista oculta hasta los
// filtros): el fundido acababa en el fondo vacío y el contenido entraba de
// golpe después. Aquí, antes del primer pintado, se deja la página anterior
// quieta hasta que js/page-loading.js da la nueva por pintada
// (window.ccPageReady) y han llegado sus fuentes; entonces corre el fundido
// completo. La imagen nueva es la página viva, así que lo que se pinte durante
// la espera ya entra en el fundido. Tope HOLD_MAX_MS: sin aviso, el fundido
// sale con lo que haya.
(function () {
  if (window.location.pathname.startsWith('/panel')) return;
  const HOLD_MAX_MS = 1500;
  const ACTIVE_CLASS = 'cc-vt-page';
  let ready = false;
  let release = null;

  // Devuelve true si había un fundido esperando: js/page-loading.js retira
  // entonces su capa sin desvanecerla, porque ya se funde la página entera.
  window.ccPageReady = () => {
    ready = true;
    if (!release) return false;
    release();
    return true;
  };

  window.addEventListener('pagereveal', event => {
    const transition = event.viewTransition;
    if (!transition) return;
    const root = document.documentElement;
    root.classList.add(ACTIVE_CLASS);
    transition.finished.then(() => root.classList.remove(ACTIVE_CLASS), () => root.classList.remove(ACTIVE_CLASS));
    // Página ya pintada (vuelta desde la caché del historial o carga muy rápida).
    if (ready) return;

    const deadline = performance.now() + HOLD_MAX_MS;
    let paused = null;
    let playing = false;
    const play = () => {
      if (playing) return;
      playing = true;
      if (paused) paused.forEach(animation => animation.play());
    };
    const timer = setTimeout(() => (release ? release() : play()), HOLD_MAX_MS);
    release = () => {
      release = null;
      clearTimeout(timer);
      // El layout pide las fuentes que cubren el texto recién pintado.
      void document.body.offsetHeight;
      const fonts = document.fonts;
      if (!fonts || fonts.status !== 'loading') { play(); return; }
      const left = Math.max(0, deadline - performance.now());
      Promise.race([fonts.ready, new Promise(resolve => setTimeout(resolve, left))]).then(play, play);
    };
    transition.ready.then(() => {
      if (playing) return;
      paused = document.getAnimations().filter(animation => {
        const pseudo = animation.effect && animation.effect.pseudoElement;
        return typeof pseudo === 'string' && pseudo.startsWith('::view-transition');
      });
      paused.forEach(animation => animation.pause());
    }, () => {
      release = null;
      clearTimeout(timer);
    });
  });
})();

// ── Hover bandera regional → bandera nacional ──────────────────
(function () {
  // Mismo origen y formato que js/flag-url.js (la de España, en WebP).
  const PARENT_SRC = '/flags/es.webp';
  const flagFile = (src, code) => new RegExp('/' + code + '\\.(svg|webp)(\\?|$)').test(src);
  const REGIONAL  = ['es-an', 'es-ar', 'es-as', 'es-cb', 'es-ce', 'es-cl', 'es-cm', 'es-cn',
                     'es-ct', 'es-ex', 'es-ga', 'es-ib', 'es-mc', 'es-md', 'es-ml', 'es-nc',
                     'es-pv', 'es-ri', 'es-vc'];
  const PARENT    = 'es';

  document.addEventListener('mouseover', e => {
    const img = e.target;
    if (img.tagName !== 'IMG') return;
    const code = REGIONAL.find(r => flagFile(img.src, r));
    if (!code) return;
    img.dataset.originalSrc = img.src;
    img.src = PARENT_SRC;
  });

  document.addEventListener('mouseout', e => {
    const img = e.target;
    if (img.tagName !== 'IMG' || !img.dataset.originalSrc) return;
    if (!REGIONAL.some(r => flagFile(img.dataset.originalSrc, r))) return;
    img.src = img.dataset.originalSrc;
    delete img.dataset.originalSrc;
  });

  // Móvil: toggle al pulsar
  document.addEventListener('click', e => {
    if (window.innerWidth >= 600) return;
    const img = e.target;
    if (img.tagName !== 'IMG') return;
    const isRegional = REGIONAL.some(r => flagFile(img.src, r));
    const isParent   = flagFile(img.src, PARENT) && img.dataset.regionalSrc;
    if (isRegional) {
      img.dataset.regionalSrc = img.src;
      img.src = PARENT_SRC;
      e.stopPropagation();
    } else if (isParent) {
      img.src = img.dataset.regionalSrc;
      delete img.dataset.regionalSrc;
      e.stopPropagation();
    }
  });
})();

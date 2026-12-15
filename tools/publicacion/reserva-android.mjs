// Marca que el HTML publicado lleva al inicio del <body>; la comparten todas las familias. Módulo propio para que
// importarla no arrastre el grafo de familia-portada (y con él Próximas) a cada familia (tools/publicacion/alcance.mjs).
export const RESERVA_ANDROID = '<script>!function(){try{if(/Android/i.test(navigator.userAgent)&&!localStorage.getItem(\'cc_android_banner_dismissed\'))document.documentElement.classList.add(\'cc-android-banner-pending\')}catch(e){}}()</script>';

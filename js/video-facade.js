// Miniatura con botón en lugar del reproductor insertado. El reproductor (iframe del
// proveedor, unos 900 KB de JS en YouTube) solo se crea al pulsar la miniatura y
// arranca en ese momento. Sin dependencias: lo usan los renderizadores (navegador y
// publicador), las islas del publicador y el JS de la web. El script previo al primer
// pintado de la carrera (tools/publicacion/cliente/pre-pintado-carrera.js) repite el
// marcado de videoFacade() porque no puede importar módulos.

const escAttr = value => String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Identificador del vídeo en una URL de inserción de YouTube, o null. */
export function youtubeEmbedId(src) {
  const match = /^https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]{6,})/.exec(String(src || ''));
  return match ? match[1] : null;
}

const thumbnail = src => {
  const id = youtubeEmbedId(src);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '';
};

const playLabel = title => (document.documentElement.lang === 'en' ? 'Watch: ' : 'Ver: ') + title;

/**
 * Marcado de la miniatura. `label`: texto accesible del botón («Ver: …»); sin
 * él, el título. `extraClass`: clase añadida (tamaño del contenedor de cada vista).
 */
export function videoFacadeHtml(src, title, { label = title, extraClass = '' } = {}) {
  const image = thumbnail(src);
  return `<button type="button" class="video-facade${extraClass ? ` ${extraClass}` : ''}" data-video-src="${escAttr(src)}" data-video-title="${escAttr(title)}" aria-label="${escAttr(label)}">`
    + (image ? `<img src="${escAttr(image)}" alt="" loading="lazy" decoding="async">` : '')
    + '<span class="video-facade__play" aria-hidden="true"></span></button>';
}

/** La misma miniatura como nodo, para el JS que crea reproductores al abrir una fila. */
export function videoFacade(src, title) {
  const template = document.createElement('template');
  template.innerHTML = videoFacadeHtml(src, title, { label: playLabel(title) });
  return template.content.firstElementChild;
}

function playerSrc(src) {
  try {
    const url = new URL(src);
    url.searchParams.set('autoplay', '1');
    return url.href;
  } catch {
    return src;
  }
}

/** Sustituye la miniatura por el reproductor, que arranca al cargarse. */
export function playVideoFacade(button) {
  const frame = document.createElement('iframe');
  frame.className = 'video-frame';
  frame.src = playerSrc(button.dataset.videoSrc);
  frame.title = button.dataset.videoTitle || '';
  frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allowFullscreen = true;
  button.replaceWith(frame);
  frame.focus?.();
  return frame;
}

const boundRoots = new WeakSet();

/** Pulsación sobre cualquier miniatura de `root`, una vez por raíz. */
export function bindVideoFacades(root = document) {
  if (!root || boundRoots.has(root)) return;
  boundRoots.add(root);
  root.addEventListener('click', event => {
    const button = event.target.closest?.('button.video-facade[data-video-src]');
    if (!button || !root.contains(button)) return;
    event.preventDefault();
    playVideoFacade(button);
  });
}

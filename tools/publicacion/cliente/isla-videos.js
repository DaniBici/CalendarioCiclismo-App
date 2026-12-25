// Isla de Vídeos: las dos vistas llegan pintadas y las tarjetas se despliegan sin JS. El resto
// (js/videos-feed.js) espera a que la página quede libre, salvo si hace falta para completar lo
// que se ve: un filtro guardado que pide más días o la primera tarjeta abierta en el panel ancho.
import { alReposar, cabeceraFija } from './comun.js';

cabeceraFija();

let atendida = false;
let modulo = null;
const cargar = () => (modulo ||= import('../../../js/videos-feed.js').then(async feed => {
  await feed.videosBound;
  atendida = true;
}));

// Lo pulsado antes de que llegue el JS se atiende al llegar. El conmutador lo cambia ya el script en
// línea de la página, y desplegar una tarjeta es cosa del navegador.
const contenido = document.getElementById('videosContent');
contenido.addEventListener('pointerdown', cargar, { once: true, passive: true });
contenido.addEventListener('click', evento => {
  if (atendida) return;
  const boton = evento.target.closest('button:not([data-videos-view])');
  cargar().then(() => { if (boton?.isConnected) boton.click(); });
});

const espera = document.documentElement.classList.contains('videos-wait');
if (espera || matchMedia('(min-width: 761px)').matches) cargar();
else alReposar(cargar);

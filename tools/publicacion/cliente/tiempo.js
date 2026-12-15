// Trozo de la columna «Tiempo» de la tarjeta Horario: el mismo montaje que js/jornada.js,
// sobre las filas de race_weather que publica el VPS en d/tiempo.json. La previsión se
// renueva cada pocas horas y no va en el HTML de la página (docs/memory/meteorologia.md).
import { initI18n } from '../../../js/i18n.js';
import { mountStageWeather } from '../../../js/stage/weather-mount.js';
import { clienteEstatico } from './cliente-estatico.js';

const cliente = clienteEstatico(() => fetch('/d/tiempo.json', { cache: 'no-cache' }).then(respuesta => (respuesta.ok ? respuesta.json() : {})));

export async function montar(root, rd, { view } = {}) {
  await initI18n();
  await mountStageWeather(root, rd, { view, client: cliente });
}

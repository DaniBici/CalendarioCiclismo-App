// Trozo del mapa: el mismo montaje de js/mapa-pub.js, con los datos publicados de la página.
import { mountStageMap } from '../../../js/stage/map.js';
import { initI18n } from '../../../js/i18n.js';
import { visitorTimeZoneLabel } from '../../../js/shared/dates.js';
import { clienteEstatico } from './cliente-estatico.js';

// Capa del «Mapa del tiempo»: la publica el VPS en d/tiempo-mapa.json (las islas no leen Supabase).
const tiempo = clienteEstatico(() => fetch('/d/tiempo-mapa.json', { cache: 'no-cache' }).then(respuesta => (respuesta.ok ? respuesta.json() : {})));

export async function montar(host, { rd, race }) {
  await initI18n();
  mountStageMap(host, { rd, race, timeZoneLabel: visitorTimeZoneLabel(), weatherClient: tiempo });
}

// Trozo del diálogo de calendario (js/stage/ical-modal.js). Se carga al primer
// uso del botón «Añadir al calendario» de la tira de acciones.
import { openIcalModal } from '../../../js/stage/ical-modal.js';
import { initI18n } from '../../../js/i18n.js';

export async function preparar({ rd, race }) {
  await initI18n();
  return () => openIcalModal(rd, race);
}

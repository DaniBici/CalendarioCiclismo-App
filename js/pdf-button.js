// Botón «Descargar PDF» de inscritos y orden de salida.
import { t } from './i18n.js';

const PDF_ICON = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

/** Contenido del botón de descarga del PDF (también al restaurarlo tras generar). */
export function pdfButtonInner() {
  return `${PDF_ICON}${t('startlist.downloadPdf')}`;
}

/** Botón completo, con el id que buscan la página y la isla del publicador. */
export function pdfButtonHtml() {
  return `<button class="btn-ical" id="btnDescargarPdf">${pdfButtonInner()}</button>`;
}

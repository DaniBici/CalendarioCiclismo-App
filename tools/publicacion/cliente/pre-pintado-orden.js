// Antes del primer pintado: horas del orden de salida en la zona del visitante. Publicada en
// la zona de la jornada, solo se reescribe si la del visitante es otra.
import { startOrderConversion } from '../../../js/orden-salida-zona.js';

const main = document.querySelector('main[data-clave]');
const celdas = [...main.querySelectorAll('td.so-td--time')];
let zona = null;
try { zona = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* Sin zona. */ }
// Publicada con segundos solo si alguna salida no cae en minuto exacto.
const conversion = startOrderConversion({
  rdDate: main.dataset.dateKey, raceTz: main.dataset.raceTz, userTz: zona, firstTime: celdas[0]?.textContent,
  place: main.dataset.lugar, isEn: document.documentElement.lang === 'en',
  withSeconds: celdas.some(celda => celda.textContent.split(':').length === 3),
});
if (conversion) {
  for (const celda of celdas) celda.innerHTML = conversion.cellHtml(celda.textContent);
  // Con el aviso de día (+1d) el horario necesita más ancho (css/app.css).
  if (main.querySelector('.so-day-shift')) main.querySelector('.so-table')?.classList.add('so-table--shift');
  main.querySelector('.so-table-wrap')?.insertAdjacentHTML('beforebegin', conversion.noteHtml());
}
const filtros = main.querySelector('#soFilters');
if (filtros) document.documentElement.style.setProperty('--res-tabs-h', `${Math.ceil(filtros.getBoundingClientRect().height)}px`);

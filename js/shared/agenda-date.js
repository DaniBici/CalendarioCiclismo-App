// @ts-check
import { getLocale } from '../i18n.js';
import { seoLang } from './dates.js';
import { esc } from './html.js';

// Fecha de la franja de Hoy y Ciclocross: «Miércoles, 21 de octubre». El día
// de la semana va aparte para ocultarlo en móvil cuando la fecha comparte fila
// con los desplegables, como en las apps («21 de octubre»).
export function agendaDateHtml(dateKey, { link = true } = {}) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const parts = new Intl.DateTimeFormat(getLocale(), { weekday: 'long', day: 'numeric', month: 'long' })
    .formatToParts(new Date(y, m - 1, d));
  const split = parts.findIndex(part => part.type !== 'weekday' && part.type !== 'literal');
  const text = list => list.map(part => part.value).join('');
  const weekday = text(parts.slice(0, split));
  const label = `<span class="agenda-date__text"><span class="agenda-date__wd">${esc(weekday.charAt(0).toUpperCase() + weekday.slice(1))}</span>${esc(text(parts.slice(split)))}</span>`;
  return link ? `${AGENDA_DATE_ICON}${label}${AGENDA_DATE_CHEVRON}` : label;
}

// Desde la 6.0 Calendario sale de la barra inferior de móvil: la fecha de Hoy y
// Próximas de carretera enlaza con Calendario, con un calendario delante y una flecha detrás.
// En ciclocross queda como texto plano, sin enlace ni iconos: Calendario es solo de carretera.
const AGENDA_DATE_ICON = '<svg class="agenda-date__icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
const AGENDA_DATE_CHEVRON = '<svg class="agenda-date__chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

export function agendaCalendarHref(dateKey) {
  const en = seoLang() === 'en';
  const base = en ? '/en/calendar/' : '/calendario/';
  if (!/^\d{4}-\d{2}/.test(dateKey || '')) return base;
  const month = dateKey.slice(0, 7);
  return en ? `${base}?view=month&month=${month}` : `${base}?vista=mes&mes=${month}`;
}

export function agendaCalendarLabel() {
  return seoLang() === 'en' ? 'Open calendar' : 'Abrir calendario';
}

/** La fecha de la franja como enlace a Calendario; sin fecha, vacía (la pinta paintAgendaDate). */
export function agendaDateLinkHtml(dateKey, { id = '' } = {}) {
  return `<a class="agenda-date"${id ? ` id="${id}"` : ''} href="${agendaCalendarHref(dateKey)}" aria-label="${agendaCalendarLabel()}">${dateKey ? agendaDateHtml(dateKey) : ''}</a>`;
}

/** La fecha de la franja como texto plano, sin enlace ni iconos (ciclocross). */
export function agendaDateTextHtml(dateKey, { id = '' } = {}) {
  return `<span class="agenda-date"${id ? ` id="${id}"` : ''}>${dateKey ? agendaDateHtml(dateKey, { link: false }) : ''}</span>`;
}

/** Botón «Hoy» de la franja móvil (Lámina 06): fuera de la tira de 7 días, a la derecha de la fecha. */
export function agendaTodayButtonHtml(label, visible = false, { id = '' } = {}) {
  return `<button type="button" class="agenda-today-btn${visible ? ' agenda-today-btn--visible' : ''}"${id ? ` id="${id}"` : ''} aria-label="${esc(label)}">${esc(label)}</button>`;
}

/** Repinta la fecha de la franja al cambiar de día; si es un enlace, también su destino en Calendario. */
export function paintAgendaDate(node, dateKey) {
  if (!node) return;
  const isLink = node.tagName === 'A';
  node.innerHTML = agendaDateHtml(dateKey, { link: isLink });
  if (!isLink) return;
  node.setAttribute('href', agendaCalendarHref(dateKey));
  node.setAttribute('aria-label', agendaCalendarLabel());
}

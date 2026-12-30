// ─────────────────────────────────────────────────────────────────
//  BUSCADOR — popup de la cabecera (lupa, «/» y Cmd/Ctrl+K)
//  Un <dialog> modal sobre la página en curso: no cambia de vista. Busca
//  carreras y jornadas de carretera, pruebas de ciclocross y equipos de
//  Fichajes que tienen página (js/services/search-index.js). Se carga bajo
//  demanda desde js/header.js, la primera vez que se abre o se acerca el
//  cursor a la lupa.
// ─────────────────────────────────────────────────────────────────
import { esc, SEP } from './shared/html.js';
import { supabase } from './shared/supabase.js';
import { raceName, needsFemaleMark, femaleMark } from './shared/race-name.js';
import { rdLocation, stageLabel } from './shared/stage-labels.js';
import { countryFlag } from './shared/countries.js';
import { raceUrl, jornadaUrl, startlistUrl } from './shared/urls.js';
import { getLang, initI18n } from './i18n.js';
import { LOGO_ONERROR, logoPlaceholderHtml } from './components/logo-placeholder.js';
import { cxRaceName, cxRaceUrl, cxVenueLabel } from './cx/presentation.js';
import { divisionName } from './fichajes-html.js';
import { teamPathFromSlug, riderPathFromId, cxRiderPathFromId } from './equipos-alcance.js';
import { loadSearchIndex, prepareEntries, searchEntries } from './services/search-index.js';

const TEXT = {
  es: {
    label: 'Buscar',
    placeholder: 'Buscar carrera, etapa, ciclocross, equipo o corredor',
    close: 'Cerrar',
    list: 'Resultados',
    none: 'Sin resultados',
    error: 'No se han podido cargar los datos',
    one: '1 resultado',
    many: n => `${n} resultados`,
    startlist: 'Inscritos',
    provisional: 'Lista provisional de inscritos',
    cyclocross: 'Ciclocross',
  },
  en: {
    label: 'Search',
    placeholder: 'Search races, stages, cyclocross, teams or riders',
    close: 'Close',
    list: 'Results',
    none: 'No results',
    error: 'The data could not be loaded',
    one: '1 result',
    many: n => `${n} results`,
    startlist: 'Startlist',
    provisional: 'Provisional startlist',
    cyclocross: 'Cyclocross',
  },
};

const ICON_SEARCH = '<svg class="search-modal__icon" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
const ICON_CLOSE = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

const localDayKey = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

let dialog = null;
let input = null;
let list = null;
let status = null;
let entries = null;     // entradas buscables del índice cargado
let loading = null;     // promesa de la carga en curso o terminada
let failed = false;
let active = -1;
let lang = 'es';

const text = () => TEXT[lang] || TEXT.es;
const dateFormat = () => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const utc = key => new Date(`${key}T12:00:00Z`);

function dates(start, end) {
  if (!start) return '';
  const format = dateFormat();
  return end && end !== start ? format.formatRange(utc(start), utc(end)) : format.format(utc(start));
}

// Una línea secundaria: los datos separados por el filete de la web.
const sub = parts => parts.filter(Boolean).map(esc).join(SEP);

function logoHtml(race, flagCode) {
  const national = race.uciCategory === 'CN';
  const logo = race.logoUrl
    ? `<img class="race-logo-img" src="${esc(race.logoUrl)}" alt="" loading="lazy" ${national ? `onerror="this.style.display='none'"` : LOGO_ONERROR}>`
    : (national ? '' : logoPlaceholderHtml('race-logo-img'));
  const flag = !race.hideFlag && flagCode ? `<span class="search-row__flag">${countryFlag(flagCode, { outline: true })}</span>` : '';
  return `<span class="search-row__logo">${logo}${flag}</span>`;
}

const femaleHtml = (race, name) =>
  needsFemaleMark({ gender: race.gender, name, uciCategory: race.uciCategory }) ? femaleMark() : '';

/** Marcado y destino de un resultado. */
function rowOf({ entry, score }) {
  if (entry.kind === 'team') {
    const { team } = entry;
    return {
      href: teamPathFromSlug(team.slug, lang === 'en'),
      lead: `<span class="search-row__logo search-row__logo--team">${team.stripes}</span>`,
      name: esc(team.name),
      sub: sub([divisionName(team)]),
    };
  }
  if (entry.kind === 'rider') {
    const { rider } = entry;
    const photo = rider.photoThumbUrl
      ? `<img class="search-row__rider-photo" src="${esc(rider.photoThumbUrl)}" alt="" loading="lazy">`
      : (rider.nationality ? `<span class="search-row__flag">${countryFlag(rider.nationality, { outline: true })}</span>` : '');
    return {
      href: riderPathFromId(rider.riderId, lang === 'en'),
      lead: `<span class="search-row__logo search-row__logo--rider">${photo}</span>`,
      name: esc(rider.name),
      sub: sub([rider.teamName]),
    };
  }
  if (entry.kind === 'cx-rider') {
    const { rider } = entry;
    const photo = rider.photoThumbUrl
      ? `<img class="search-row__rider-photo" src="${esc(rider.photoThumbUrl)}" alt="" loading="lazy">`
      : (rider.nationality ? `<span class="search-row__flag">${countryFlag(rider.nationality, { outline: true })}</span>` : '');
    return {
      href: cxRiderPathFromId(rider.riderId, lang === 'en'),
      lead: `<span class="search-row__logo search-row__logo--rider">${photo}</span>`,
      name: esc(rider.name),
      sub: sub([text().cyclocross, rider.teamName]),
    };
  }
  if (entry.kind === 'cx') {
    const { race, tournament } = entry;
    const withLogo = { ...race, logoUrl: race.logoUrl || tournament?.logoUrl || null };
    const name = cxRaceName(race, lang);
    return {
      href: cxRaceUrl(race, lang),
      lead: logoHtml(withLogo, race.countryCode),
      name: esc(name),
      sub: sub([dates(entry.start, entry.end), cxVenueLabel(race, lang), race.class]),
    };
  }
  if (entry.kind === 'stage') {
    const { race, day } = entry;
    const from = rdLocation(day, 'startLocation');
    const to = rdLocation(day, 'finishLocation');
    return {
      href: jornadaUrl(day),
      lead: logoHtml(race, day.countryCode || race.countryCode),
      name: esc(from && to && from !== to ? `${from} › ${to}` : from || to || '—'),
      sub: sub([stageLabel(day.stageNumber, day._stageSuffix), raceName(race), dates(entry.start, entry.end)]),
    };
  }
  const { race, day, startlist } = entry;
  const name = raceName(race);
  // Sin jornadas publicadas, con lista de inscritos: abre la lista y lo dice.
  if (startlist) {
    return {
      href: startlistUrl(race),
      lead: logoHtml(race, race.countryCode),
      name: esc(name),
      female: femaleHtml(race, name),
      sub: sub([dates(entry.start, entry.end), race.uciCategory, startlist.provisional ? text().provisional : text().startlist]),
    };
  }
  // Con la coincidencia en la salida o la llegada, la fila las muestra.
  const from = day && score === 2 ? rdLocation(day, 'startLocation') : '';
  const to = day && score === 2 ? rdLocation(day, 'finishLocation') : '';
  return {
    href: day ? jornadaUrl(day) : raceUrl(race),
    lead: logoHtml(race, race.countryCode),
    name: esc(name),
    female: femaleHtml(race, name),
    sub: sub([dates(entry.start, entry.end), race.uciCategory, from && to && from !== to ? `${from} › ${to}` : from || to]),
  };
}

function build() {
  dialog = document.createElement('dialog');
  dialog.className = 'rd-modal-overlay search-modal';
  dialog.setAttribute('aria-label', text().label);
  dialog.innerHTML =
    '<div class="rd-modal search-modal__box">' +
      '<div class="search-modal__bar">' +
        ICON_SEARCH +
        `<input class="search-modal__input" type="text" role="combobox" aria-expanded="false" aria-controls="searchList" aria-autocomplete="list" ` +
          `autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="${esc(text().label)}" placeholder="${esc(text().placeholder)}">` +
        `<button class="rd-modal__close" type="button" aria-label="${esc(text().close)}">${ICON_CLOSE}</button>` +
      '</div>' +
      `<div class="search-modal__body" hidden><div id="searchList" class="search-modal__list" role="listbox" aria-label="${esc(text().list)}"></div><p class="search-modal__msg" hidden></p></div>` +
      '<p class="sr-only" role="status" aria-live="polite"></p>' +
    '</div>';
  document.body.appendChild(dialog);
  input = dialog.querySelector('.search-modal__input');
  list = dialog.querySelector('.search-modal__list');
  status = dialog.querySelector('[role="status"]');

  dialog.querySelector('.rd-modal__close').addEventListener('click', () => dialog.close());
  // El propio <dialog> es el velo: un clic fuera de la caja lo cierra.
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { input.value = ''; render(); });
  input.addEventListener('input', render);
  input.addEventListener('keydown', onKey);
  list.addEventListener('pointermove', event => {
    const row = event.target.closest('.search-row');
    if (row) activate(Number(row.dataset.index), false);
  });
}

const LOADING_DOTS = '<span class="rd-modal__loading" aria-hidden="true"><span></span><span></span><span></span></span>';

function setBody({ message = '', rows = '', wait = false } = {}) {
  const body = dialog.querySelector('.search-modal__body');
  const msg = dialog.querySelector('.search-modal__msg');
  list.innerHTML = rows;
  if (wait) msg.innerHTML = LOADING_DOTS;
  else msg.textContent = message;
  msg.hidden = !message && !wait;
  body.hidden = !rows && !message && !wait;
  input.setAttribute('aria-expanded', rows ? 'true' : 'false');
  active = -1;
  input.removeAttribute('aria-activedescendant');
}

function render() {
  const query = input.value;
  if (foldedLength(query) < 2) { setBody(); status.textContent = ''; return; }
  if (failed) { setBody({ message: text().error }); return; }
  if (!entries) { setBody({ wait: true }); return; }
  const found = searchEntries(entries, query, localDayKey());
  if (!found.length) {
    setBody({ message: text().none });
    status.textContent = text().none;
    return;
  }
  setBody({
    rows: found.map((result, index) => {
      const row = rowOf(result);
      return `<a class="search-row" role="option" id="search-row-${index}" data-index="${index}" aria-selected="false" tabindex="-1" href="${esc(row.href)}">` +
        `${row.lead}<span class="search-row__main"><span class="search-row__name"><span class="search-row__name-text">${row.name}</span>${row.female || ''}</span><span class="search-row__sub">${row.sub}</span></span></a>`;
    }).join(''),
  });
  status.textContent = found.length === 1 ? text().one : text().many(found.length);
  activate(0, false);
}

// Letras y cifras de la consulta, sin separadores: el mínimo es de dos.
const foldedLength = value => value.replace(/[^\p{L}\p{N}]/gu, '').length;

function activate(index, scroll = true) {
  const rows = list.querySelectorAll('.search-row');
  if (!rows.length) return;
  active = (index + rows.length) % rows.length;
  rows.forEach((row, i) => row.setAttribute('aria-selected', i === active ? 'true' : 'false'));
  input.setAttribute('aria-activedescendant', rows[active].id);
  if (scroll) rows[active].scrollIntoView({ block: 'nearest' });
}

function onKey(event) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    activate(active + (event.key === 'ArrowDown' ? 1 : -1));
  } else if (event.key === 'Enter') {
    const row = list.querySelectorAll('.search-row')[active];
    if (!row) return;
    event.preventDefault();
    if (event.metaKey || event.ctrlKey) window.open(row.href, '_blank', 'noopener');
    else row.click();
  }
}

function startLoading() {
  loading ||= (async () => {
    await initI18n();
    lang = getLang() === 'en' ? 'en' : 'es';
    const index = await loadSearchIndex(supabase, localDayKey());
    entries = prepareEntries(index, lang);
  })().catch(error => {
    failed = true;
    console.error(error);
  }).finally(() => { if (dialog?.open) render(); });
  return loading;
}

/** @public header.js lo usa como miembro del módulo cargado con import(). Abre el popup; `query` rellena el campo. */
export async function openSearch(query = '') {
  if (!dialog) {
    lang = getLang() === 'en' ? 'en' : 'es';
    build();
  }
  if (!dialog.open) dialog.showModal();
  if (query) input.value = query;
  input.focus();
  startLoading();
  render();
}

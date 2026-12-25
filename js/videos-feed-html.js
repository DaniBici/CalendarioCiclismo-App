// HTML de la sección Vídeos (docs/plans/videos-5-2.md, fase 5), sin DOM: lo
// usan el navegador y el publicador. Días con cabecera, como Últimos
// resultados; cada carrera es una tarjeta que se despliega hacia abajo al
// pulsarla (decisiones de Dani, 2026-11-11) con el acordeón de vídeos de la
// jornada: la primera fila se abre al desplegar, sin reproducción automática,
// y el resto se despliega, y después las emisiones de Revive que no están en
// Vídeos, como filas externas. Plegada, la tarjeta muestra solo la carrera (logo
// y bandera, nombre y línea secundaria) y una flecha hacia abajo. Una carrera
// sin vídeos y con una sola emisión de Revive no se despliega: lleva el botón
// de la emisión («Emisión ↗»); con varias, se despliega con todas (decisión de
// Dani, 2026-11-11). Sin ganador ni miniatura (D6). Al pie de la desplegada, el
// enlace a la jornada o a la ficha CX. Desde 761 px, como en el iPad, la lista
// queda a la izquierda y el cuerpo de la tarjeta abierta, con la cabecera de su
// carrera (`.video-card__head`, oculta en móvil), en un panel a la derecha
// (css/resultados.css).
import { esc } from './shared/html.js';
import { jornadaUrl } from './shared/urls.js';
import { t } from './i18n.js';
import { cxRacePageUrl } from './cx/presentation.js';
import { cardReviveBroadcast } from './services/stage-videos.js';
import { cxRowHead, dayHeaderText, roadRowHead, roadRowSubHtml } from './resultados-feed-html.js';
import { cxVideoKind } from './services/video-feed-entries.js';
import { roadPinButtonHtml } from './components/discipline-switch.js';
import { filterMenuHtml, newFilters } from './components/filter-menu.js';
import { ROAD_FILTER_GROUPS, cxFilterGroups, filterLabels } from './race-filters.js';
import { roadRaceLevel, roadRaceGenders } from './category-filter.js';
import { videoRowsHtml } from './stage/videos-html.js';

const CHEVRON_DOWN = '<svg class="video-card__chevron" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';

function cardHtml({ color, leftCol, name, sub, rows, href, goLabel, cx = false, full = null, attrs = '' }) {
  const cardAttrs = `${attrs}${color ? ` style="--card-color:${esc(color)}"` : ''}`;
  // Sin vídeos: la emisión de Revive, sin desplegar.
  if (!rows) {
    const label = full.channel ? `${t('videos.broadcast')}, ${full.channel}` : t('videos.broadcast');
    return `
      <div class="video-card video-card--static${cx ? ' video-card--cx' : ''}"${cardAttrs}>
        <div class="feed-row feed-row--videos">
          ${leftCol}
          <span class="feed-row__main"><span class="feed-row__race">${name}</span>
            ${sub ? `<span class="feed-row__sub">${sub}</span>` : ''}</span>
          <a class="video-link video-card__full" href="${esc(full.url)}" target="_blank" rel="noopener" title="${esc(label)}" aria-label="${esc(label)}">${esc(t('videos.broadcast'))} ↗&#xFE0E;</a>
        </div>
      </div>`;
  }
  return `
      <details class="video-card${cx ? ' video-card--cx' : ''}" name="videos-feed"${cardAttrs}>
        <summary class="feed-row feed-row--videos">
          ${leftCol}
          <span class="feed-row__main"><span class="feed-row__race">${name}</span>
            ${sub ? `<span class="feed-row__sub">${sub}</span>` : ''}</span>
          ${CHEVRON_DOWN}
        </summary>
        <div class="video-card__body"><div class="video-card__panel">
          <div class="video-card__head" aria-hidden="true">${leftCol}<span class="feed-row__main"><span class="feed-row__race">${name}</span>${sub ? `<span class="feed-row__sub">${sub}</span>` : ''}</span></div>
          <div class="video-list">${rows}</div><a class="video-card__go" href="${esc(href)}">${esc(goLabel)} ›</a>
        </div></div>
      </details>`;
}

// Emisiones de Revive como filas del acordeón: con el rótulo de la emisión
// completa y su canal; las que no se insertan, como enlace externo.
const reviveEntry = (broadcast, title = null) => ({
  kind: 'full', title, titleEn: title, channel: broadcast.channel || null, url: broadcast.url,
  embeddable: broadcast.embeddable ?? null, converted: title == null,
});

function roadCardHtml(entry, isEn, locale, first) {
  const { race, rd } = entry;
  const { leftCol, name, color } = roadRowHead(race, rd);
  const revive = entry.revive || [];
  const all = [...entry.videos, ...revive.map(broadcast => reviveEntry(broadcast))];
  // Sin vídeos y una sola emisión: botón «Emisión ↗»; si no, acordeón.
  const expandable = entry.videos.length > 0 || revive.length > 1;
  return cardHtml({
    color, leftCol, name,
    sub: roadRowSubHtml(rd, race, { sn: rd.stageNumber, suffix: rd.stageSuffix || '', isEn, locale }),
    rows: expandable ? videoRowsHtml(all, race, { openFirst: first.take() }) : '',
    full: expandable ? null : cardReviveBroadcast(revive),
    href: `${jornadaUrl(rd)}#videos`,
    goLabel: t(race.raceFormat === 'one_day' ? 'videos.goRace' : 'videos.goStage'),
    // Nivel y géneros del filtro de carretera: el script en línea de videos/index.html filtra con ellos.
    attrs: ` data-level="${esc(roadRaceLevel(race) || '')}" data-genders="${esc(roadRaceGenders(race).join(' '))}"`,
  });
}

function cxCardHtml(entry, isEn, rounds, first) {
  const lang = isEn ? 'en' : 'es';
  const { logo, flag, name, sub } = cxRowHead(entry.race, isEn, rounds);
  // Vídeos de la ficha CX con la forma y el orden por tipo de carretera;
  // Revive, al final, con el rótulo de la carrera completa de su categoría.
  const videos = entry.videos.map(video => ({ kind: cxVideoKind(video), title: video.title, titleEn: video.titleEn, channel: video.channel || null, url: video.url, embeddable: null, converted: false }));
  const revive = (entry.revive || []).map(row => reviveEntry(row,
    row.category ? t('cx.fullRace', { category: t(`cx.category.${row.category}`) }) : t('cx.fullBroadcast')));
  return cardHtml({
    cx: true,
    leftCol: `<span class="feed-row__logo">${logo}${flag}</span>`,
    name: `<span class="feed-row__race-name">${esc(name)}</span>`,
    sub,
    rows: videos.length || revive.length > 1 ? videoRowsHtml([...videos, ...revive], entry.race, { openFirst: first.take() }) : '',
    full: videos.length || revive.length > 1 ? null : entry.revive[0],
    href: cxRacePageUrl(entry.race, lang, 'videos'),
    goLabel: t('videos.goCx'),
  });
}

/** Días de videoFeedDays(): cabecera y tarjetas en una sola columna centrada, como en las apps.
 *  `reserve`: días de reserva para los filtros del prerender (tools/site/prerender-videos.mjs),
 *  ocultos y sin vídeo abierto. */
export function videoDaysHtml(days, { isEn, locale, rounds = null, reserve = false }) {
  // La primera tarjeta desplegable trae su primer vídeo abierto, con la
  // miniatura: la tarjeta sigue plegada en el HTML (en móvil no cambia nada) y,
  // desde 761 px, el script en línea de videos/index.html la abre antes de
  // pintar, así que el panel sale completo a la primera.
  let pending = !reserve;
  const first = { take: () => { const value = pending; pending = false; return value; } };
  return days.map(day => `<div class="feed-day feed-day--videos" data-dk="${esc(day.date)}"${reserve ? ' hidden' : ''}><div class="feed-day__hdr">${esc(dayHeaderText(day.date, locale))}</div>${day.entries.map(entry =>
    entry.discipline === 'cx' ? cxCardHtml(entry, isEn, rounds, first) : roadCardHtml(entry, isEn, locale, first)).join('')}</div>`).join('');
}

/**
 * Conmutador Ciclocross / Carretera («CX | Ruta» hasta 600 px), como el de
 * Resultados (decisión de Dani, 2026-11-11): botones con aria-pressed; Carretera
 * lleva la chincheta de la disciplina predeterminada (cc_default_discipline).
 */
export function videosSwitchHtml({ view, pinned, isEn }) {
  const labels = { cx: [isEn ? 'Cyclocross' : 'Ciclocross', 'CX'], road: [isEn ? 'Road' : 'Carretera', isEn ? 'Road' : 'Ruta'] };
  return `<div class="discipline-switch feed-view-switch" role="group" aria-label="${isEn ? 'Discipline' : 'Disciplina'}">${['cx', 'road'].map(key => {
    const active = view === key;
    const cls = `discipline-switch__option${active ? ' discipline-switch__option--active' : ''}`;
    const button = className => `<button type="button" class="${className}" aria-pressed="${active}" data-videos-view="${key}"><span class="btn-label-full">${labels[key][0]}</span><span class="btn-label-short">${labels[key][1]}</span></button>`;
    if (key !== 'road') return button(cls);
    return `<span class="${cls}">${button('discipline-switch__select')}${active || pinned ? roadPinButtonHtml(pinned) : ''}</span>`;
  }).join('')}</div>`;
}

/** Ranura del menú «Filtros» de la vista (carretera o ciclocross). Sin `filters`, todo marcado:
 *  es lo que escribe el build; el navegador pasa la selección recordada. */
export function videosFilterSlotHtml(view, filters = null) {
  const groups = view === 'cx' ? cxFilterGroups() : ROAD_FILTER_GROUPS;
  const idPrefix = view === 'cx' ? 'videosCxFilter' : 'videosRoadFilter';
  const state = filters || newFilters(groups);
  return `<div class="agenda-filter-slot feed-filter-slot">${filterMenuHtml(groups, state, { idPrefix, activeClass: 'agenda-filter-btn--active', ...filterLabels(), buttonClass: 'agenda-filter-btn' })}</div>`;
}

export const videosHeroHtml = (switchHtml = '', filterHtml = '') => `
      <div class="feed-hero">
        <h1 class="sr-only">${t('videos.pageTitle')}</h1>
        ${switchHtml}${filterHtml}
      </div>`;

export const videosEmptyHtml = (isEn, cx = false) => `<div class="startlist-empty">${cx
  ? (isEn ? 'No cyclocross videos in this period.' : 'No hay vídeos de ciclocross en este periodo.')
  : (isEn ? 'No road videos in this period.' : 'No hay vídeos de carretera en este periodo.')}</div>`;

export const videosMoreHtml = isEn => `<div class="feed-more-wrap"><button class="feed-more" id="videosMoreBtn">${isEn ? 'Load more races' : 'Cargar más carreras'}</button></div>`;

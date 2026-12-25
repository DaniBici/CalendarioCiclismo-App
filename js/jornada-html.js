// ─────────────────────────────────────────────────────────────────
//  JORNADA — HTML del contenido de una jornada, sin DOM
//  Lo usa js/jornada.js (pintado en el navegador) y lo usará el paso de build
//  que escribe las jornadas (docs/plans/fase-3-jornadas-estaticas.md). El
//  marcado no puede depender del dispositivo, del ancho de pantalla ni de
//  localStorage: el navegador compara su huella con la del HTML del build
//  (js/html-fingerprint.js).
// ─────────────────────────────────────────────────────────────────

import { esc } from './shared/html.js';
import { formatTimeUser, timeWithDay } from './shared/times.js';
import { stageTypesHtml, rdLocation } from './shared/stage-labels.js';
import { broadcastRegionBadgeLabel, filterBroadcastsByRegion } from './shared/broadcast-region.js';
import { enBase } from './shared/urls.js';
import { stageResultsLink, raceSideStageList } from './shared/stage-lists.js';
import { buildActionButtons } from './shared/action-buttons.js';
import { buildRaceHero, raceLayoutHtml } from './shared/race-header.js';
import { stageScheduleHtml } from './stage/schedule-html.js';
import { fixedDecimal } from './fixed-number.js';
import { t, getLang } from './i18n.js';
import { getBroadcastEmbed } from './broadcast-embed.js';
import { shouldShowBroadcastNote } from './broadcast-priority.js';
import { stageMediaState } from './services/stage-videos.js';
import { stageVideosPanelHtml } from './stage/videos-html.js';
import { stageProfileHtml } from './stage/profile.js';
import { tvStatusChipHtml } from './services/race-presentation.js';

function descriptionHtml(str) {
  if (!str) return '';
  return str.split('\n')
    .map(line => esc(line)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/__(.+?)__/g, '<u>$1</u>'))
    .filter(line => line.replace(/&amp;nbsp;/g, '').replace(/[\u00A0\s]/g, '').length > 0)
    .map(line => `<p>${line}</p>`)
    .join('');
}

// Datos de la guía de horarios de la jornada actual (para el modal).

const TV_STATUS_LABELS = new Proxy({}, {
  get(_, key) {
    if (key === 'confirmed_time' || key === 'confirmed_notime') return null;
    return t(`tv.status.${key}`) || null;
  },
});


// Bloque de botones de resultados: el CTA propio a /resultados/ se integra como
// primer botón de la barra de assets (buildActionButtons → resultsUrl). Sin
// clasificaciones propias no hay botón (no hay fuentes externas de respaldo).
// ── Render ────────────────────────────────────────────────────────

/**
 * Etiqueta de las horas para el visitante: «GMT» en EN si su zona no tiene
 * desplazamiento ni en enero ni en julio (la del build EN, Etc/GMT); así su
 * HTML coincide con el generado y se conserva. En otra zona, ninguna.
 */
/**
 * HTML de #jornadaContent y si la jornada tiene clasificaciones propias.
 * `videos` (race_day_videos de la región) y `allVideos` (todos), como
 * `broadcasts` y `allBroadcasts`.
 * `timeZoneLabel` («GMT»): el build de las páginas EN, que pinta las horas en
 * esa zona, y el navegador en ella (visitorTimeZoneLabel). Sin él, las horas
 * van en la zona del visitante sin etiqueta.
 */
export function jornadaHtml(rd, race, broadcasts, assets, siblings = [], hasStartlist = false, allBroadcasts = broadcasts, inhouseStages = new Set(), { timeZoneLabel = null, videos = [], allVideos = videos } = {}) {
  const _isEn = getLang() === 'en';
  const heroHtml = buildRaceHero(rd, race, { showCancelledBanner: true });
  // Contenido de la columna principal (tras la cabecera, en su orden).
  let html = '';

  // Clasificaciones propias (in-house): de esta jornada si ya están volcadas;
  // en su defecto, la GENERAL de la etapa anterior (vueltas por etapas). Una
  // jornada cancelada siempre tiene página propia. Se ofrece como PRIMER botón
  // de la barra de assets (buildActionButtons → `.asset-btn--results`).
  // Paridad con las apps: el botón de la jornada actual se destaca; la general
  // arrastrada de la etapa anterior sigue siendo una acción secundaria.
  const hasActualResults = inhouseStages.has(rd);
  const { resultsUrl, resultsHighlighted } = stageResultsLink(race, rd, siblings, inhouseStages);

  // Recorrido — panel de botones (clasificaciones · web oficial · inscritos ·
  // rutómetro · perfil · puertos · mapa · live texto), fuente única en
  // shared.buildActionButtons.
  const assetsHtml = buildActionButtons({
    race, rd, view: 'jornada', assets, hasStartlist, resultsUrl, resultsHighlighted,
    style: 'margin-bottom:0.85rem',
  });
  // Navegación entre etapas (solo vueltas por etapas con >1 etapa; excluye jornadas de descanso)
  const navSiblings = siblings.filter(s => !s.isRestDay);

  // Horas de la televisión con su instante UTC legible por máquina (buscadores
  // y LLM): el texto está en la zona del usuario y <time datetime> fija el
  // momento exacto. El horario de la jornada lo pinta stageScheduleHtml.
  const zoned = text => timeZoneLabel ? `${text} ${timeZoneLabel}` : text;
  const timeTag = (iso, text) => iso ? `<time datetime="${esc(iso)}">${zoned(text)}</time>` : zoned(text);
  const startTU  = formatTimeUser(rd.neutralStartTimeUtc, rd.dateKey);
  const finishTU = formatTimeUser(rd.estimatedFinishTimeUtc, rd.dateKey);
  const start  = startTU?.display  ?? null;
  const finish = finishTU?.display ?? null;

  const hasRecorrido = assetsHtml || rd.startLocation || rd.distanceKm || rd.primaryType;
  // Una jornada cancelada no se corre: el horario de salida/meta ya no describe
  // nada. El banner del hero es quien cuenta lo que pasó.
  const hasHorarios  = !rd.isCancelledDay && (start || finish);

  // Lo que va dentro de la tarjeta de cabecera, tras la cabecera de carrera:
  // lugares, datos y tipo, y la tira de acciones (como `RaceDayHeading` en las apps).
  let cardHtml = '';
  if (hasRecorrido || hasHorarios) {
    // SVG flecha vertical compartida
    const arrowSvg = `<svg class="route-arrow" viewBox="0 0 14 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><line x1="7" y1="0" x2="7" y2="17" stroke-width="1.5" stroke-linecap="round"/><polyline points="3,13 7,19 11,13" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;

    // — Bloque 1: RECORRIDO —
    const sameLocation = rd.startLocation && (!rd.finishLocation || rd.startLocation === rd.finishLocation);
    let recorridoHtml = '';
    if (rd.startLocation) {
      if (sameLocation) {
        recorridoHtml = `<div class="route-block__place route-block__place--solo">${rdLocation(rd, 'startLocation')}</div>
          <div class="route-block__note">${t('search.startAndFinish')}</div>`;
      } else {
        recorridoHtml = `<div class="route-block__place">${rdLocation(rd, 'startLocation')}</div>
          ${arrowSvg}
          <div class="route-block__place">${rdLocation(rd, 'finishLocation') || '-'}</div>`;
      }
    } else {
      recorridoHtml = `<div class="route-block__note route-block__note--empty">${t('stage.noData')}</div>`;
    }

    // — Bloque 2: DISTANCIA Y TIPO —
    const kmFormatted = rd.distanceKm
      ? fixedDecimal(rd.distanceKm, { lang: _isEn ? 'en' : 'es' })
      : null;
    const kmHtml = kmFormatted
      ? `<div class="route-block__km">${kmFormatted}${_isEn ? 'km' : ' km'}</div>`
      : `<div class="route-block__km route-block__km--empty">-</div>`;
    const _elevGain = rd.elevationProfile?.elevationGain;
    const elevHtml = _elevGain != null
      ? `<div class="route-block__elev">+${String(Math.round(_elevGain / 10) * 10).replace(/\B(?=(\d{3})+(?!\d))/g, _isEn ? ',' : '.')} m</div>`
      : '';
    const tipoHtml = rd.primaryType
      ? `<div class="route-block__type">${stageTypesHtml(rd.primaryType, rd.secondaryType, race.countryCode)}</div>`
      : '';

    // Lugares y datos van en la tarjeta de cabecera, antes de la tira de
    // documentos; el horario, en su propia tarjeta en la columna principal.
    // Icono de lugar delante del recorrido, como la ficha CX y las apps; en
    // móvil no se muestra (css/app.css).
    const pinSvg = '<svg class="route-block__pin" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';
    cardHtml = `<div class="race-headcard__route">
        <div class="route-grid__block">
          <div class="route-grid__title">${t('stage.route')}</div>
          <div class="route-grid__body route-grid__body--route">
            ${rd.startLocation ? pinSvg : ''}${recorridoHtml}
          </div>
        </div>
        <div class="route-grid__block route-grid__block--type">
          <div class="route-grid__title">${t('stage.distanceAndType')}</div>
          <div class="route-grid__body">
            ${kmHtml}
            ${elevHtml}
            ${tipoHtml}
          </div>
        </div>
      </div>${assetsHtml}`;
    html += stageScheduleHtml(rd, race, { timeZoneLabel, emptyNote: true });
  } // fin bloque unificado

  // Vídeos de la jornada (js/services/stage-videos.js): con clasificaciones
  // propias, la emisión de YouTube con vídeo fijo pasa de Revive a Vídeos.
  // `media` con la región del visitante; `allMedia` sin filtro decide la
  // mampostería, que así no cambia entre las variantes regionales del HTML.
  const media = stageMediaState({ broadcasts, videos, hasResults: hasActualResults, isCancelled: rd.isCancelledDay });
  const allMedia = stageMediaState({ broadcasts: allBroadcasts, videos: allVideos, hasResults: hasActualResults, isCancelled: rd.isCancelledDay });
  const masonry = allMedia.entries.length > 0;
  const extraAttr = column => (masonry ? ` data-profile-extra="${column}"` : '');

  // Televisión — sección independiente, siempre con título fijo
  // En la versión EN (/en/), "unavailable_es" es irrelevante: el usuario no está en España.
  // Tratamos el estado como sin marcar para no mostrar "No TV in Spain" y dejar que
  // los broadcasts (filtrados por región) hablen por sí solos.
  const _tvStatus = (_isEn && rd.tvStatus === 'unavailable_es') ? null : rd.tvStatus;
  const tvLabel = _tvStatus ? TV_STATUS_LABELS[_tvStatus] : null;
  const hasBroadcasts = broadcasts && broadcasts.length > 0;
  const isRaceConcluded = hasActualResults || rd.raceStatus === 'finished';
  // Revive depende de clasificaciones de ESTA jornada y de un enlace persistente
  // que no esté ya en Vídeos. La general de la etapa anterior y el estado o el
  // horario de meta no lo activan. Jornada cancelada: solo se conserva el
  // replay explícito si aun así se publicaron clasificaciones propias.
  const hasReviveBroadcast = media.hasRevive;
  const liveText = !rd.isCancelledDay && !rd.isRestDay && !isRaceConcluded ? assets.find(a => a.type === 'live_text' && (a.url || a.filePath)) : null;
  const hasTvInfo = liveText || (rd.isCancelledDay ? hasReviveBroadcast : (isRaceConcluded
    ? hasReviveBroadcast
    : (hasBroadcasts || allBroadcasts.length > 0 || _tvStatus === 'pending' || _tvStatus === 'none' || _tvStatus === 'unavailable_es')));

  // Broadcasts que el filtro regional ocultó (presentes en allBroadcasts pero no en broadcasts)
  const filteredOutIds = new Set(broadcasts.map(b => b.id));
  const hiddenBroadcasts = allBroadcasts.filter(b => !filteredOutIds.has(b.id));
  const hasHiddenBroadcasts = hiddenBroadcasts.length > 0;

  let tvHtml = '';
  if (hasTvInfo) {
    const reviveTitle = race.raceFormat === 'one_day' ? t('tv.reviveRaceTitle') : t('tv.reviveStageTitle');
    const tvSectionTitle = hasReviveBroadcast ? reviveTitle : t('tv.title');
    const toggleBtn = hasHiddenBroadcasts && !hasReviveBroadcast
      ? `<button type="button" class="stage-key-toggle" data-tv-filter="mine">${t('tv.filterAll')}</button>`
      : '';
    // Reutiliza el chip naranja de Hoy, también cuando hay un canal provisional.
    // En Jornada no lo sustituye el Live texto: ambos datos son complementarios.
    const pendingBadge = !hasReviveBroadcast && _tvStatus === 'pending'
      ? tvStatusChipHtml('pending', t('tv.status.pending'))
      : '';
    // Mismo panel que Puntos clave: título y acciones en la cabecera, emisoras
    // como filas separadas por filetes.
    tvHtml += `<section id="tv" class="jornada-section tv-panel${hasReviveBroadcast ? ' tv-panel--revive' : ''}"${extraAttr('main')}>
      <header class="stage-profile-heading">
        <div class="tv-panel__title">
          <h2>${tvSectionTitle}</h2>
          ${pendingBadge}
        </div>
        <div class="tv-panel__actions">${liveText ? `<a class="stage-key-toggle tv-live-text" href="${esc(liveText.url || liveText.filePath)}" target="_blank" rel="noopener">${t('assets.live_text')}</a>` : ''}${toggleBtn}</div>
      </header>
      <div class="tv-panel__list">`;

    if (hasBroadcasts || hasHiddenBroadcasts) {
      const visibleBroadcasts = hasReviveBroadcast ? media.revive : broadcasts;

      // Si el filtro regional dejó sin broadcasts visibles, avisar al usuario antes
      // de listar los que están ocultos (los muestra al pulsar el toggle "Todas").
      if (!hasReviveBroadcast && visibleBroadcasts.length === 0 && hasHiddenBroadcasts) {
        tvHtml += `<div class="info-row tv-no-region-msg">
          <span class="info-row__value" style="color:var(--text-muted);font-size:0.9rem">${t('tv.noTvRegion')}</span>
        </div>`;
      }

      const renderEntry = (b, hidden = false) => {
        const bTimeTU = formatTimeUser(b.startTimeUtc, rd.dateKey);
        const bTime   = hasReviveBroadcast ? null : timeWithDay(bTimeTU);
        const bTimeTip = bTimeTU?.tooltip ? `Madrid: ${bTimeTU.tooltip}` : null;
        const regionLabel = filterBroadcastsByRegion([b]).length ? '' : broadcastRegionBadgeLabel(b.country);
        // `getBroadcastEmbed` aplica la allowlist y respeta embeddable=false.
        const broadcastEmbed = getBroadcastEmbed(b.url, b.embeddable);
        // Territorio de la emisión como texto (`sr-only`): la insignia solo
        // marca las de otra región y con siglas.
        const territory = b.country ? t(`cx.regions.${b.country}`) : '';
        const territoryHtml = territory && !territory.startsWith('cx.regions.') ? `<span class="sr-only">${esc(territory)}: </span>` : '';
        // Las de otra región se ocultan por clase (css/app.css), no con un
        // estilo en línea: siguen en el HTML para «Todas» y para quien lo lea
        // sin CSS.
        return `<div class="tv-entry${hidden ? ' tv-entry--regional-hidden' : ''}">
          <div class="tv-entry__info">
            <div class="tv-entry__platform-row">
              <div class="tv-entry__platform">${territoryHtml}${b.channel || '-'}</div>
              ${b.note && shouldShowBroadcastNote(hasActualResults, hasReviveBroadcast, b.showInRevive) ? `<button type="button" class="tv-entry__note-btn" data-tooltip="${esc(b.note)}" aria-label="${esc(b.note)}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg></button>` : ''}
              ${regionLabel ? `<span class="badge badge--uci tv-region-badge">${regionLabel}</span>` : ''}
            </div>
          </div>
          <div class="tv-entry__actions">
            ${bTime ? `<span class="tv-entry__time${bTimeTip ? ' tv-entry__time--tz' : ''}"${bTimeTip ? ` data-tooltip="${bTimeTip}"` : ''}>${timeTag(b.startTimeUtc, bTime)}</span>` : ''}
            ${b.url  ? `<a class="tv-link-btn${broadcastEmbed ? ' tv-link-btn--embed' : ''}" href="${esc(b.url)}" target="_blank" rel="noopener"${broadcastEmbed ? ' data-tv-embed="1"' : ''}>${t('stage.watch')} ↗&#xFE0E;</a>` : ''}
          </div>
        </div>`;
      };

      visibleBroadcasts.forEach(b => { tvHtml += renderEntry(b, false); });
      if (!hasReviveBroadcast) {
        hiddenBroadcasts.forEach(b => { tvHtml += renderEntry(b, true); });
      }
    } else if (tvLabel) {
      tvHtml += `<div class="info-row">
        <span class="info-row__value" style="color:var(--text-muted);font-size:0.9rem">
          ${tvLabel}
        </span>
      </div>`;
    } else if (!_tvStatus) {
      // Solo Live texto: sin emisiones ni estado de TV, el panel indica que no
      // hay televisión en lugar de quedarse con la cabecera y la lista vacía.
      tvHtml += `<div class="info-row">
        <span class="info-row__value" style="color:var(--text-muted);font-size:0.9rem">${t('tv.noBroadcast')}</span>
      </div>`;
    }

    tvHtml += `</div></section>`;
  } // fin hasTvInfo

  // Editorial — en EN usar solo traducción EN (sin fallback ES)
  const _enTr   = _isEn ? (rd.translations?.en || {}) : {};
  const _desc    = _isEn ? (_enTr.description?.value || '') : rd.description;
  const _bonuses = _isEn ? (_enTr.bonuses?.value     || '') : rd.bonuses;
  const _notes   = _isEn ? (_enTr.notes?.value       || '') : rd.notes;
  let infoHtml = '';
  if (_desc || _bonuses || _notes) {
    // Mismo panel que Perfil, Puntos clave y Televisión.
    infoHtml = `<section class="jornada-section stage-panel stage-text-panel"${extraAttr('main')}>
      <header class="stage-profile-heading"><h2>${race.raceFormat === 'one_day' ? t('stage.descriptionRace') : t('stage.descriptionStage')}${_isEn && _enTr.description?.status !== 'manual' ? ' <span class="jornada-section__ai-note">AI translated from Spanish, might contain errors</span>' : ''}</h2></header>
      ${_desc    ? `<div class="jornada-description">${descriptionHtml(_desc)}</div>` : ''}
      ${_bonuses ? `<div class="info-row"><span class="info-row__label">${t('stage.bonuses')}</span>
                    <span class="info-row__value info-row__value--secondary">${esc(_bonuses)}</span></div>` : ''}
      ${_notes   ? `<div class="info-row"><span class="info-row__label">${t('stage.notes')}</span>
                    <span class="info-row__value info-row__value--secondary">${esc(_notes)}</span></div>` : ''}
    </section>`;
  }

  // Terminada (Revive), la Información va antes que la TV; sin terminar, la TV
  // va encima de la Información.
  const mainPanels = hasReviveBroadcast ? `${infoHtml}${tvHtml}` : `${tvHtml}${infoHtml}`;

  // Perfil y Puntos clave (js/stage/profile.js): el HTML lleva el panel del
  // perfil con el gráfico vacío y la lista de puntos; el montaje dibuja el
  // gráfico. Sin perfil, el contenedor queda oculto como al montarlo. Las
  // horas de paso llevan la misma etiqueta de zona que Horarios. Con vídeos,
  // la mampostería reúne en el mismo contenedor Perfil, Información y Revive
  // (principal) y Puntos clave, Vídeos y las acciones (lateral).
  const videosHtml = stageVideosPanelHtml(media.entries, race, { extra: masonry });
  const profile = stageProfileHtml({ ...rd, _hasInhouse: hasActualResults }, race, assets,
    { points: true, timeZoneLabel, extras: masonry ? { main: mainPanels, side: videosHtml } : null });
  html += profile
    ? `<div id="perfil" data-integrated-profile class="${profile.className}">${profile.html}</div>`
    : '<div data-integrated-profile hidden></div>';
  if (!masonry) html += mainPanels;

  // Assets ya integrados en sección Recorrido

  // Escritorio: cabecera a todo el ancho, lista de etapas a la izquierda y el
  // resto en la columna principal.
  html = raceLayoutHtml({
    headerHtml: heroHtml,
    cardHtml,
    sideHtml: raceSideStageList(race, navSiblings, { currentId: rd.id }),
    mainHtml: html,
  });
  return { html, hasActualResults };
}

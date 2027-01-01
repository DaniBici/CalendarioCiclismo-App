// ─────────────────────────────────────────────────────────────────
//  MODAL DATOS CARRERA Y TV
//  Usado desde mes, temporada, competición, hoy y campeonatos
// ─────────────────────────────────────────────────────────────────

import { esc, SEP } from './shared/html.js';
import { supabase } from './shared/supabase.js';
import { raceName as getRaceName, femaleMark, needsFemaleMark } from './shared/race-name.js';
import { formatTimeUser, timeWithDay } from './shared/times.js';
import { TYPE_LABELS, stageLabel, rdLocation, stageTypesHtml } from './shared/stage-labels.js';
import { countryFlag, effectiveCountryCode } from './shared/countries.js';
import { filterBroadcastsByRegion } from './shared/broadcast-region.js';
import { inhouseResultsUrl, raceUrl } from './shared/urls.js';
import { uciCategoryName } from './shared/uci-category.js';
import { stageResultsLink } from './shared/stage-lists.js';
import { buildActionButtons } from './shared/action-buttons.js';
import { stageScheduleHtml } from './stage/schedule-html.js';
import { fixedDecimal } from './fixed-number.js';
import { getBroadcastEmbed } from './broadcast-embed.js';
import { t, getLang } from './i18n.js';
import { buildInhouseResultsMatcher } from './services/races.js';
import { tvStatusChipHtml } from './services/race-presentation.js';
import { hasReviveBroadcastsForDay, reviveBroadcastsForDay, shouldShowBroadcastNote } from './broadcast-priority.js';
export { hasModalData } from './stage/profile-availability.js';

function _descriptionHtml(str) {
  if (!str) return '';
  return str.split('\n')
    .map(line => esc(line)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/__(.+?)__/g, '<u>$1</u>'))
    .filter(line => line.replace(/&amp;nbsp;/g, '').replace(/[\u00a0\s]/g, '').length > 0)
    .map(line => `<p>${line}</p>`)
    .join('');
}

// ¿Esta etapa tiene clasificaciones propias (race_uci_stages.keepForWeb)?
// stageNumber null = clasificación final / carrera de un día.
async function _hasInhouseResults(raceId, raceDayId, stageNumber) {
  if (!raceId) return false;
  const { data } = await supabase.from('race_uci_stages')
    .select('raceId,raceDayId,stageNumber')
    .eq('raceId', raceId).eq('keepForWeb', true).gt('rowCount', 0);
  return buildInhouseResultsMatcher(data).has({ id: raceDayId, raceId, stageNumber });
}

// Variante por lotes para las tarjetas de Hoy y Competición: un solo SELECT
// para N carreras. Las jornadas canceladas no activan el trofeo en las tarjetas.
export async function loadInhouseStageSet(raceIds) {
  const ids = [...new Set((raceIds || []).filter(Boolean))];
  if (!ids.length) return { has: () => false };
  try {
    const { data } = await supabase.from('race_uci_stages')
      .select('raceId,raceDayId,stageNumber')
      .eq('keepForWeb', true).gt('rowCount', 0)
      .in('raceId', ids);
    const matcher = buildInhouseResultsMatcher(data);
    return { has: rd => !rd?.isCancelledDay && matcher.has(rd) };
  } catch (_) {
    return { has: () => false };
  }
}

const TV_STATUS_LABELS = new Proxy({}, {
  get(_, key) {
    if (key === 'confirmed_time' || key === 'confirmed_notime') return null;
    return t(`tv.status.${key}`) || null;
  },
});

function _raceTimeCheck(rd, offsetMinutes) {
  if (rd.estimatedFinishTimeUtc) {
    return new Date() >= new Date(new Date(rd.estimatedFinishTimeUtc).getTime() + offsetMinutes * 60 * 1000);
  }
  if (rd.dateKey) {
    const [y, m, d] = rd.dateKey.split('-').map(Number);
    return new Date() >= new Date(Date.UTC(y, m - 1, d, 18, 0, 0) + offsetMinutes * 60 * 1000);
  }
  return false;
}

function _fmtDateLong(dk) {
  if (!dk) return '';
  const [y, m, d] = dk.split('-').map(Number);
  const locale = getLang() === 'en' ? 'en-GB' : 'es-ES';
  const s = new Date(y, m - 1, d).toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function _stageText(rd) {
  return rd && rd.stageNumber != null && rd.stageNumber !== ''
    ? stageLabel(rd.stageNumber, rd._stageSuffix)
    : '';
}

function _renderHeader(headerEl, raceObj, rd = null, { subtitle = '' } = {}) {
  const r = raceObj || {};
  const displayName = getRaceName(r) || '';
  const isFemale = needsFemaleMark({ gender: r.gender, name: displayName, uciCategory: r.uciCategory });
  const femHtml = isFemale ? femaleMark() : '';
  const showFlag = !(r.hideFlag && !rd?.countryCode);
  const flagCode = rd ? effectiveCountryCode(rd, r) : (r.countryCode || '');
  const flagHtml = showFlag ? countryFlag(flagCode) : '';
  const logoHtml = r.logoUrl
    ? `<img class="rd-modal__logo" src="${esc(r.logoUrl)}" alt="" loading="lazy" onerror="this.style.display='none'">`
    : '';
  const brandHtml = logoHtml
    ? `<div class="rd-modal__brand">${logoHtml}${flagHtml ? `<span class="rd-modal__flag">${flagHtml}</span>` : ''}</div>`
    : (flagHtml ? `<span class="rd-modal__flag rd-modal__flag--solo">${flagHtml}</span>` : '');
  const catName = uciCategoryName(r.uciCategory || '');
  const compHref = r.raceFormat !== 'one_day' && r.id && !r.isNoClickable ? raceUrl(r) : '';
  const onSameComp = compHref && typeof window !== 'undefined' && window.location.pathname === compHref;
  const titleInner = `${esc(displayName)}${femHtml}`;
  const titleHtml = compHref && !onSameComp
    ? `<a class="rd-modal__race-name" href="${esc(compHref)}">${titleInner}</a>`
    : `<span class="rd-modal__race-name">${titleInner}</span>`;
  const subLine = subtitle
    ? `<div class="rd-modal__date">${subtitle}</div>`
    : (catName ? `<div class="rd-modal__category">${esc(catName)}</div>` : '');
  headerEl.innerHTML = `<div class="rd-modal__identity">${brandHtml}<div class="rd-modal__titles">${titleHtml}${subLine}</div></div>`;
}

// ── Singleton DOM ──────────────────────────────────────────────────
let _overlay = null;

function _getOverlay() {
  if (_overlay) return _overlay;
  _overlay = document.createElement('dialog');
  _overlay.className = 'rd-modal-overlay';
  _overlay.setAttribute('aria-labelledby', 'rdModalTitle');
  _overlay.innerHTML = `
    <div class="rd-modal">
      <div class="rd-modal__bar">
        <div class="rd-modal__header-text" id="rdModalTitle"></div>
        <button type="button" class="rd-modal__close" aria-label="${getLang() === 'en' ? 'Close' : 'Cerrar'}">
          <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="rd-modal__body"></div>
    </div>
    <div class="rd-modal__tip" hidden></div>
  `;
  document.body.appendChild(_overlay);
  _overlay.addEventListener('click', e => { if (e.target === _overlay) _close(); });
  _overlay.querySelector('.rd-modal__close').addEventListener('click', _close);
  _overlay.addEventListener('close', () => {
    const iframe = _overlay.querySelector('.rd-modal__body iframe');
    if (iframe) iframe.src = 'about:blank';
    const tip = _overlay.querySelector('.rd-modal__tip');
    if (tip) tip.hidden = true;
  });

  // Sugerencias de escritorio dentro de la capa superior del <dialog>.
  const tip = _overlay.querySelector('.rd-modal__tip');
  _overlay.addEventListener('mouseover', e => {
    if (window.innerWidth < 600) return;
    const el = e.target.closest?.('[data-tooltip]');
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tooltip;
    tip.hidden = false;
  });
  _overlay.addEventListener('mousemove', e => {
    if (tip.hidden) return;
    const maxLeft = Math.max(8, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = Math.min(e.clientX + 14, maxLeft) + 'px';
    tip.style.top = (e.clientY + 14) + 'px';
  });
  _overlay.addEventListener('mouseout', e => {
    if (!e.relatedTarget?.closest?.('[data-tooltip]')) tip.hidden = true;
  });
  return _overlay;
}

function _open(overlay) {
  if (!overlay.open) overlay.showModal();
}

function _close() {
  if (_overlay?.open) _overlay.close();
}

// ── API pública ────────────────────────────────────────────────────

/**
 * Abre el modal con los datos de una jornada.
 * @param {object|string} rdOrId  Objeto race_day completo o solo su id (se cargará de Supabase)
 * @param {object}        raceObj Objeto race con al menos name, gender, countryCode, hideFlag
 */
export async function openRaceDataModal(rdOrId, raceObj) {
  const overlay  = _getOverlay();
  const body     = overlay.querySelector('.rd-modal__body');
  const headerEl = overlay.querySelector('.rd-modal__header-text');
  overlay.querySelector('.rd-modal').classList.remove('rd-modal--tv');

  const rdId       = typeof rdOrId === 'object' ? rdOrId.id : rdOrId;
  const rdProvided = (typeof rdOrId === 'object' && rdOrId.dateKey != null) ? rdOrId : null;

  _renderHeader(headerEl, raceObj, rdProvided);
  body.innerHTML = `<div class="rd-modal__loading"><span></span><span></span><span></span></div>`;
  _open(overlay);

  const _raceDisplayName = getRaceName(raceObj || {});
  if (window.gtag) {
    const slug = (raceObj?.name || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    gtag('event', 'page_view', {
      page_location: window.location.origin + '/modal/' + slug + '/',
      page_title: (_raceDisplayName || 'Modal') + ' - Calendario Ciclismo',
    });
  }

  try {
    const fetches = [
      supabase.from('broadcasts').select('*').eq('raceDayId', rdId).order('sortOrder', { ascending: true }),
      supabase.from('assets').select('*').eq('raceDayId', rdId),
    ];
    if (!rdProvided) {
      fetches.unshift(supabase.from('race_days').select('*').eq('id', rdId).single());
    }
    const _uciRaceId = rdProvided?.raceId || raceObj?.id;
    const [results, inhouseRows, startlistCount, siblingsResult] = await Promise.all([
      Promise.all(fetches),
      _uciRaceId
        ? supabase.from('race_uci_stages').select('raceId,raceDayId,stageNumber').eq('raceId', _uciRaceId).eq('keepForWeb', true).gt('rowCount', 0)
        : Promise.resolve(null),
      _uciRaceId
        ? supabase.from('startlist_teams').select('id', { count: 'exact', head: true }).eq('raceId', _uciRaceId)
        : Promise.resolve({ count: 0 }),
      _uciRaceId
        ? supabase.from('race_days').select('id,raceId,dateKey,stageNumber,isRestDay,isCancelledDay').eq('raceId', _uciRaceId).order('stageNumber', { ascending: true })
        : Promise.resolve({ data: null }),
    ]);

    let rd = rdProvided;
    let bIdx = 0, aIdx = 1;
    if (!rdProvided) {
      rd = results[0].data;
      if (rd && typeof rdOrId === 'object' && rdOrId._stageSuffix) rd._stageSuffix = rdOrId._stageSuffix;
      bIdx = 1; aIdx = 2;
    }

    if (!rd) {
      body.innerHTML = `<div class="rd-modal__empty">${t('stage.noData')}</div>`;
      return;
    }

    _renderHeader(headerEl, raceObj, rd);

    const broadcasts = filterBroadcastsByRegion(results[bIdx]?.data || []);
    const assets     = (results[aIdx]?.data || []).filter(a => a.url || a.filePath);
    const inhouseStages = buildInhouseResultsMatcher(inhouseRows?.data || []);
    const raceId = rd?.raceId || raceObj?.id;
    const hasStartlist = raceId ? (startlistCount.count > 0 || Boolean(raceObj?.startlistImportedAt)) : false;
    const siblings = siblingsResult?.data?.length ? siblingsResult.data : [rd];

    body.innerHTML = _buildBody(rd, raceObj || {}, broadcasts, assets, hasStartlist, siblings, inhouseStages);

    body.querySelectorAll('a.tv-link-btn--embed[data-tv-embed]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        openBroadcastTvModal(rd, raceObj, btn.href);
      });
    });
  } catch (err) {
    body.innerHTML = `<div class="rd-modal__empty">${t('race.error')}</div>`;
    console.error('[race-data-modal]', err);
  }
}

/**
 * Abre la página de resultados propia de una jornada. Usado desde las tarjetas
 * de Hoy y Competición al pulsar el distintivo «Resultados».
 */
export async function openResultsModal(rdOrId, raceObj) {
  const rdId       = typeof rdOrId === 'object' ? rdOrId.id : rdOrId;
  const rdProvided = (typeof rdOrId === 'object' && rdOrId.dateKey != null) ? rdOrId : null;

  let rd = rdProvided;
  try {
    if (!rd) {
      const { data } = await supabase.from('race_days').select('*').eq('id', rdId).single();
      rd = data;
    }
  } catch (err) {
    console.error('[results-modal]', err);
  }
  if (!rd) return;

  const url = inhouseResultsUrl(raceObj, rd.stageNumber, rd._stageSuffix);
  if (url && (rd.isCancelledDay || await _hasInhouseResults(rd.raceId || raceObj.id, rd.id, rd.stageNumber))) {
    window.location.href = url;
  }
}

/**
 * Abre un modal con cabecera de carrera + emisión embebida. La URL se valida
 * siempre contra la allowlist de `broadcast-embed.js` antes de crear el iframe.
 */
export async function openBroadcastTvModal(rdOrId, raceObj, broadcastUrl, embeddable = null, { label = '' } = {}) {
  const embed = getBroadcastEmbed(broadcastUrl, embeddable);
  if (!embed) return;

  const overlay  = _getOverlay();
  const body     = overlay.querySelector('.rd-modal__body');
  const headerEl = overlay.querySelector('.rd-modal__header-text');
  overlay.querySelector('.rd-modal').classList.add('rd-modal--tv');

  const rdId       = typeof rdOrId === 'object' ? rdOrId.id : rdOrId;
  const rdProvided = (typeof rdOrId === 'object' && rdOrId.dateKey != null) ? rdOrId : null;

  _renderHeader(headerEl, raceObj, rdProvided, { subtitle: label ? esc(label) : '' });
  body.innerHTML = `<div class="rd-modal__loading"><span></span><span></span><span></span></div>`;
  _open(overlay);

  const _displayName = getRaceName(raceObj || {});
  if (window.gtag) {
    const slug = (raceObj?.name || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    gtag('event', 'page_view', {
      page_location: window.location.origin + '/modal/tv/' + slug + '/',
      page_title: (_displayName || 'Modal') + ' - TV - Calendario Ciclismo',
    });
  }

  try {
    let rd = rdProvided;
    if (!rd) {
      const { data } = await supabase.from('race_days').select('*').eq('id', rdId).single();
      rd = data;
    }

    if (!rd) {
      body.innerHTML = `<div class="rd-modal__empty">${t('stage.noData')}</div>`;
      return;
    }

    const _stage = label ? esc(label) : esc(_stageText(rd));
    const _date  = rd.dateKey ? esc(_fmtDateLong(rd.dateKey)) : '';
    const _sub   = [_stage, _date].filter(Boolean).join(SEP);
    _renderHeader(headerEl, raceObj, rd, { subtitle: _sub });

    const externalText = getLang() === 'en' ? `Open on ${embed.externalLabel}` : `Abrir en ${embed.externalLabel}`;
    body.innerHTML = `<div class="rd-modal__tv-player">
      <div class="tv-embed-wrap">
        <iframe src="${esc(embed.src)}" title="${esc(embed.externalLabel)}"
          frameborder="0" allow="autoplay; encrypted-media; picture-in-picture"
          allowfullscreen></iframe>
      </div>
      <div class="tv-embed-actions">
        <a class="tv-link-btn" href="${esc(embed.externalUrl)}" target="_blank" rel="noopener">${esc(externalText)} ↗&#xFE0E;</a>
      </div>
    </div>`;
  } catch (err) {
    body.innerHTML = `<div class="rd-modal__empty">${t('race.error')}</div>`;
    console.error('[broadcast-tv-modal]', err);
  }
}

export function openYoutubeTvModal(rdOrId, raceObj, ytId) {
  return openBroadcastTvModal(rdOrId, raceObj, `https://www.youtube.com/watch?v=${ytId}`);
}

// ── Construcción del contenido ─────────────────────────────────────
function _buildBody(rd, race, broadcasts, assets, hasStartlist = false, siblings = [], inhouseStages = new Set()) {
  const _isEnModal = getLang() === 'en';
  const arrowSvg = `<svg class="route-arrow" viewBox="0 0 14 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><line x1="7" y1="0" x2="7" y2="17" stroke-width="1.5" stroke-linecap="round"/><polyline points="3,13 7,19 11,13" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  const pinSvg = '<svg class="route-block__pin" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';

  let html = '';

  // 1. Etapa, fecha, estado de cancelación y recorrido/terreno (sin cajas anidadas)
  const stage = _stageText(rd);
  const date  = rd.dateKey ? _fmtDateLong(rd.dateKey) : '';
  const cancelledHtml = rd.isCancelledDay
    ? `<div class="jornada-cancelled-banner"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>${race?.raceFormat === 'one_day' ? t('race.cancelled') : t('race.stageCancelled')}</div>`
    : '';

  const hasLocation = !!(rd.startLocation || rd.finishLocation);
  const sameLocation = rd.startLocation && (!rd.finishLocation || rd.startLocation === rd.finishLocation);
  let routeBlockHtml = '';
  if (hasLocation) {
    const recorridoInner = sameLocation
      ? `<div class="route-block__place route-block__place--solo">${esc(rdLocation(rd, 'startLocation'))}</div><div class="route-block__note">${t('search.startAndFinish')}</div>`
      : `<div class="route-block__place">${esc(rdLocation(rd, 'startLocation') || '-')}</div>${arrowSvg}<div class="route-block__place">${esc(rdLocation(rd, 'finishLocation') || '-')}</div>`;
    routeBlockHtml = `<div class="route-grid__block"><div class="route-grid__body route-grid__body--route">${pinSvg}${recorridoInner}</div></div>`;
  }

  const knownPrimaryType = rd.primaryType && TYPE_LABELS[rd.primaryType] ? rd.primaryType : null;
  const kmFormatted = rd.distanceKm ? fixedDecimal(rd.distanceKm, { lang: _isEnModal ? 'en' : 'es' }) : null;
  const kmHtml = kmFormatted ? `<div class="route-block__km">${kmFormatted}${_isEnModal ? 'km' : ' km'}</div>` : '';
  const _elevGain = rd.elevationProfile?.elevationGain;
  const elevHtml = _elevGain != null
    ? `<div class="route-block__elev">+${String(Math.round(_elevGain / 10) * 10).replace(/\B(?=(\d{3})+(?!\d))/g, _isEnModal ? ',' : '.')} m</div>`
    : '';
  const typesHtml = !rd.isCancelledDay && knownPrimaryType
    ? stageTypesHtml(knownPrimaryType, rd.secondaryType, race?.countryCode, race ? getRaceName(race) : '')
    : '';
  const tipoHtml = typesHtml ? `<div class="route-block__type">${typesHtml}</div>` : '';
  const metricsBlockHtml = (tipoHtml || kmHtml || elevHtml)
    ? `<div class="route-grid__block route-grid__block--type"><div class="route-grid__body">${kmHtml}${elevHtml}${tipoHtml}</div></div>`
    : '';

  const routeHtml = (routeBlockHtml || metricsBlockHtml)
    ? `<div class="race-headcard__route rd-modal__route">${routeBlockHtml}${metricsBlockHtml}</div>`
    : '';

  const heroParts = [
    stage ? `<div class="rd-modal__stage">${esc(stage)}</div>` : '',
    date ? `<div class="rd-modal__stage-date">${esc(date)}</div>` : '',
    cancelledHtml,
    routeHtml,
  ].filter(Boolean).join('');
  if (heroParts) html += `<div class="rd-modal__hero">${heroParts}</div>`;

  // 2. Tira común de acciones (clasificaciones, web oficial, inscritos y documentos)
  const { resultsUrl, resultsHighlighted } = stageResultsLink(race, rd, siblings, inhouseStages);
  const actionsHtml = buildActionButtons({
    race, rd, view: 'modal', assets, hasStartlist, resultsUrl, resultsHighlighted,
  });
  if (actionsHtml) html += `<div class="rd-modal__actions">${actionsHtml}</div>`;

  // 3. Horario (solo cuando existen horas y la jornada no está cancelada)
  html += stageScheduleHtml(rd, race);

  // 4. Televisión / Revive
  const _tvStatus = (_isEnModal && rd.tvStatus === 'unavailable_es') ? null : rd.tvStatus;
  const hasBroadcasts = broadcasts.length > 0;
  const hasActualResults = inhouseStages.has(rd);
  const _isRaceConcluded = hasActualResults || rd.raceStatus === 'finished' || (!!rd.estimatedFinishTimeUtc && _raceTimeCheck(rd, 30));
  const hasReviveBroadcast = hasReviveBroadcastsForDay(broadcasts, hasActualResults, rd.isCancelledDay);
  const liveText = !rd.isCancelledDay && !rd.isRestDay && !_isRaceConcluded
    ? assets.find(a => a.type === 'live_text' && (a.url || a.filePath))
    : null;
  const hasTvInfo = Boolean(liveText) || (rd.isCancelledDay ? hasReviveBroadcast : (_isRaceConcluded
    ? hasReviveBroadcast
    : (hasBroadcasts || _tvStatus === 'pending' || _tvStatus === 'none' || _tvStatus === 'unavailable_es')));

  let tvHtml = '';
  if (hasTvInfo) {
    const reviveTitle = race?.raceFormat === 'one_day' ? t('tv.reviveRaceTitle') : t('tv.reviveStageTitle');
    const tvSectionTitle = hasReviveBroadcast ? reviveTitle : t('tv.title');
    const pendingBadge = !hasReviveBroadcast && _tvStatus === 'pending'
      ? tvStatusChipHtml('pending', t('tv.status.pending'))
      : '';
    const liveTextHtml = liveText
      ? `<div class="tv-panel__actions"><a class="stage-key-toggle tv-live-text" href="${esc(liveText.url || liveText.filePath)}" target="_blank" rel="noopener">${t('assets.live_text')}</a></div>`
      : '';
    const visibleBroadcasts = hasReviveBroadcast
      ? reviveBroadcastsForDay(broadcasts, rd.isCancelledDay)
      : broadcasts;

    tvHtml += `<section class="jornada-section tv-panel${hasReviveBroadcast ? ' tv-panel--revive' : ''}">
      <header class="stage-profile-heading">
        <div class="tv-panel__title">
          <h2>${tvSectionTitle}</h2>
          ${pendingBadge}
        </div>
        ${liveTextHtml}
      </header>
      <div class="tv-panel__list">`;

    if (visibleBroadcasts.length > 0) {
      visibleBroadcasts.forEach(b => {
        const bTimeTU  = formatTimeUser(b.startTimeUtc, rd.dateKey);
        const bTime    = hasReviveBroadcast ? null : timeWithDay(bTimeTU);
        const bTimeTip = bTimeTU?.tooltip ? `Madrid: ${bTimeTU.tooltip}` : null;
        const bTimeTag = bTime && b.startTimeUtc ? `<time datetime="${esc(b.startTimeUtc)}">${bTime}</time>` : bTime;
        const broadcastEmbed = getBroadcastEmbed(b.url, b.embeddable);
        tvHtml += `<div class="tv-entry">
          <div class="tv-entry__info">
            <div class="tv-entry__platform">${esc(b.channel || '-')}</div>
            ${b.note && shouldShowBroadcastNote(hasActualResults, hasReviveBroadcast, b.showInRevive) ? `<div class="tv-entry__channel">${esc(b.note)}</div>` : ''}
          </div>
          <div class="tv-entry__actions">
            ${bTimeTag ? `<span class="tv-entry__time${bTimeTip ? ' tv-entry__time--tz' : ''}"${bTimeTip ? ` data-tooltip="${esc(bTimeTip)}"` : ''}>${bTimeTag}</span>` : ''}
            ${b.url ? `<a class="tv-link-btn${broadcastEmbed ? ' tv-link-btn--embed' : ''}" href="${esc(b.url)}" target="_blank" rel="noopener"${broadcastEmbed ? ' data-tv-embed="1"' : ''}>${t('stage.watch')} ↗&#xFE0E;</a>` : ''}
          </div>
        </div>`;
      });
    } else {
      const label = (_tvStatus && TV_STATUS_LABELS[_tvStatus]) || (liveText ? t('tv.noBroadcast') : t('tv.noInfo'));
      tvHtml += `<div class="info-row"><span class="info-row__value info-row__value--secondary">${label}</span></div>`;
    }
    tvHtml += `</div></section>`;
  }

  // 5. Descripción, bonificaciones y notas
  const _enTr    = _isEnModal ? (rd.translations?.en || {}) : {};
  const _desc    = _isEnModal ? (_enTr.description?.value || '') : rd.description;
  const _bonuses = _isEnModal ? (_enTr.bonuses?.value || '') : rd.bonuses;
  const _notes   = _isEnModal ? (_enTr.notes?.value || '') : rd.notes;
  let infoHtml = '';
  if (_desc || _bonuses || _notes) {
    infoHtml = `<section class="jornada-section stage-panel stage-text-panel">
      ${_desc ? `<div class="jornada-description">${_descriptionHtml(_desc)}</div>` : ''}
      ${_bonuses ? `<div class="info-row"><span class="info-row__label">${t('stage.bonuses')}</span><span class="info-row__value info-row__value--secondary">${esc(_bonuses)}</span></div>` : ''}
      ${_notes ? `<div class="info-row"><span class="info-row__label">${t('stage.notes')}</span><span class="info-row__value info-row__value--secondary">${esc(_notes)}</span></div>` : ''}
    </section>`;
  }

  html += hasReviveBroadcast ? `${infoHtml}${tvHtml}` : `${tvHtml}${infoHtml}`;
  return html;
}

// Carrera concluida ≥30 min tras la hora estimada de llegada (misma lógica que las tarjetas).
export function isRaceConcluded(rd) {
  if (!rd || rd.isRestDay || rd.isCancelledDay) return false;
  return _raceTimeCheck(rd, 30);
}

import { t, getLang } from '../i18n.js';

// Modal «Añadir al calendario» de una jornada: el feed de la propia jornada y
// los de la temporada (iCal). Lo abre el botón de la tira de acciones
// (shared.buildActionButtons, `[data-ical-open]`, que decide cuándo sale) en la
// jornada, el orden de salida y los inscritos de una prueba de un día, como en
// las apps.

let _icalOverlay = null;

function closeIcalModal() {
  if (_icalOverlay?.open) _icalOverlay.close();
}

export function openIcalModal(rd, race) {
  if (!_icalOverlay) {
    const _icalIsEn = getLang() === 'en';
    const _icalSlug = _icalIsEn ? (rd.slugEn || rd.slug) : rd.slug;
    const hasEventFeed = !!_icalSlug;
    const eventUrl = hasEventFeed
      ? 'https://calendariociclismo.app/' + (_icalIsEn ? 'en/' : '') + 'feed/event/' + encodeURIComponent(_icalSlug) + '.ics'
      : null;
    const year = new Date().getUTCFullYear();
    const sn = rd.stageNumber;
    const stageLabel = sn === 0 ? t('stage.prologue') : sn != null ? (t('stage.stage') + ' ' + sn) : '';
    const raceName = _icalIsEn ? (race.nameEn || race.name || '') : (race.name || '');
    const eventLabel = stageLabel
      ? (raceName + ' - ' + stageLabel)
      : (raceName || t('ical.thisStageDefault'));

    const FEEDS = [
      { key: 'todo',  label: t('ical.feeds.todo'),  desc: t('ical.feeds.todoDesc') },
      { key: 'pro',   label: t('ical.feeds.pro'),   desc: t('ical.feeds.proDesc') },
      { key: 'wt',    label: t('ical.feeds.wt'),    desc: t('ical.feeds.wtDesc') },
      { key: 'wwt',   label: t('ical.feeds.wwt'),   desc: t('ical.feeds.wwtDesc') },
      { key: 'masc',  label: t('ical.feeds.masc'),  desc: t('ical.feeds.mascDesc') },
      { key: 'fem',   label: t('ical.feeds.fem'),   desc: t('ical.feeds.femDesc') },
    ];

    const _icalFeedBase = 'https://calendariociclismo.app/' + (_icalIsEn ? 'en/' : '') + 'feed/';
    const feedUrl = key => key === 'todo'
      ? _icalFeedBase + year + '.ics'
      : _icalFeedBase + year + '-' + key + '.ics';

    const ICON_COPY  = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    const ICON_CHECK = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    const ICON_ARROW = '<svg aria-hidden="true" class="sus-feed__arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';
    const ICON_CLOSE = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

    const feedCard = (url, label, desc, extra) =>
      '<div class="sus-feed' + (extra ? ' ' + extra : '') + '">' +
        '<a class="sus-feed__link" href="' + url + '" aria-label="' + t('ical.subscribeLabel') + ': ' + label + '">' +
          '<div class="sus-feed__body">' +
            '<p class="sus-feed__label">' + label + '</p>' +
            '<p class="sus-feed__desc">' + desc + '</p>' +
          '</div>' +
          ICON_ARROW +
        '</a>' +
        '<button type="button" class="sus-feed__copy" aria-label="' + t('ical.copyLabel') + '" data-url="' + url + '">' + ICON_COPY + '</button>' +
      '</div>';

    const seasonFeeds = FEEDS.map(f => feedCard(feedUrl(f.key), f.label + ' ' + year, f.desc, '')).join('');

    // <dialog> modal: foco dentro, resto de la página inerte, Escape y
    // devolución del foco los resuelve el navegador.
    _icalOverlay = document.createElement('dialog');
    _icalOverlay.className = 'rd-modal-overlay';
    _icalOverlay.setAttribute('aria-label', t('ical.title'));
    _icalOverlay.innerHTML =
      '<div class="rd-modal">' +
        '<div class="rd-modal__bar">' +
          '<div class="rd-modal__header-text">' +
            '<span class="rd-modal__race-name">' + t('ical.title') + '</span>' +
          '</div>' +
          '<button class="rd-modal__close" id="icalModalClose" aria-label="' + t('ical.closeLabel') + '">' + ICON_CLOSE + '</button>' +
        '</div>' +
        '<div class="ical-modal__body">' +
          (hasEventFeed
            ? '<p class="ical-modal__section">' + t('ical.thisStageSection') + '</p>' +
              feedCard(eventUrl, eventLabel, t('ical.onlyThisStage'), 'sus-feed--event') +
              '<div class="ical-modal__or">' + t('ical.orSubscribeSeason') + '</div>'
            : '<p class="ical-modal__section">' + t('ical.season') + ' ' + year + '</p>') +
          '<div class="sus-feeds">' + seasonFeeds + '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(_icalOverlay);

    _icalOverlay.addEventListener('click', function (e) {
      const copyBtn = e.target.closest('.sus-feed__copy');
      if (copyBtn) {
        const url = copyBtn.dataset.url;
        const doFallback = () => {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.style.cssText = 'position:fixed;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (_) {}
          document.body.removeChild(ta);
        };
        (navigator.clipboard ? navigator.clipboard.writeText(url).catch(doFallback) : Promise.resolve(doFallback()));
        copyBtn.classList.add('copied');
        copyBtn.innerHTML = ICON_CHECK;
        setTimeout(() => { copyBtn.classList.remove('copied'); copyBtn.innerHTML = ICON_COPY; }, 1600);
        return;
      }
      if (e.target === _icalOverlay) closeIcalModal();
    });

    document.getElementById('icalModalClose').addEventListener('click', closeIcalModal);
  }

  if (!_icalOverlay.open) _icalOverlay.showModal();
}

/** Abre el modal al pulsar el botón de la tira dentro de `root` (una vez por raíz). */
const boundRoots = new WeakSet();
export function bindIcalButton(root, rd, race) {
  if (!root || boundRoots.has(root)) return;
  boundRoots.add(root);
  root.addEventListener('click', event => {
    if (event.target.closest('[data-ical-open]')) openIcalModal(rd, race);
  });
}

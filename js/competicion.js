import { todayRaceState } from './services/race-presentation.js';
import { LOGO_ONERROR, logoPlaceholderHtml } from './components/logo-placeholder.js';
// ─────────────────────────────────────────────────────────────────
//  COMPETICIÓN — competicion.html?id=RACE_ID
//  Página y tarjetas en js/competicion-html.js, común con el build
//  (tools/site/prerender-competicion.mjs), que escribe la página.
// ─────────────────────────────────────────────────────────────────

import { SEP } from './shared/html.js';
import { supabase } from './shared/supabase.js';
import { embeddedId, orEqFilter, pickByPreference } from './shared/identifiers.js';
import { seoLongDate, seoDayMonth } from './shared/dates.js';
import { raceName as getRaceName, femaleMark, needsFemaleMark } from './shared/race-name.js';
import { articuloNombre, conArticulo, originalNameDistinto, raceSearchName } from './shared/seo-names.js';
import { stageLabel, rdLocation } from './shared/stage-labels.js';
import { countryFlag } from './shared/countries.js';
import { filterBroadcastsByRegion } from './shared/broadcast-region.js';
import { jornadaUrl, enBase } from './shared/urls.js';
import { setMeta, setMetaProperty, setRaceRobots, setHreflangPair } from './shared/page-meta.js';
import { mountMobileTopbar } from './shared/mobile-topbar.js';
import { initPhTooltip } from './ph-tooltip.js';
import { t, getLang, initI18n } from './i18n.js';
import { writeCalendarParams } from './calendario-query.js';
import { enableGcFinalRow } from './race-gc-final.js';
import { annotateDoubleSectors } from './services/races.js';
import { openRaceDataModal, openResultsModal, openBroadcastTvModal, openYoutubeTvModal, loadInhouseStageSet } from './race-data-modal.js';
import { applyPrerenderedHtml } from './html-fingerprint.js';
import { bindMenuButtons } from './components/menu-button.js';
import { competitionCardHtml, competitionPageHtml, paintCompetitionCard, sortCompetitionDays } from './competicion-html.js';
// Botones de assets, badge de TV y modales de asset/perfil (compartidos con campeonatos.js).
// Importar este módulo instala window.openAssetModal / window.openDynPerfilModal.
import './race-assets.js';

// Clics y teclado de las tarjetas de jornada, delegados en el contenedor
// (persiste entre repintados y sirve igual sobre la página generada): página de
// la jornada, modal de datos, Resultados y Revive embebible. Las insignias con
// su propio enlace detienen la propagación.
function wireCompetitionCards(content, rdMap, raceFor) {
  // Menú Resumen / Revive de la tarjeta terminada (js/components/menu-button.js).
  bindMenuButtons(document);
  const activate = (card, event) => {
    const rd = rdMap[card.dataset.dayId];
    if (!rd) return;
    if (card.dataset.href) {
      sessionStorage.removeItem('cc_nav');
      window.location.href = card.dataset.href;
      return;
    }
    if (!('cardModal' in card.dataset) || event?.target?.closest?.('a.badge, .race-card__overview-btn')) return;
    openRaceDataModal(rd, raceFor(rd));
  };
  content.addEventListener('click', e => {
    const card = e.target.closest('.race-card[data-day-id]');
    const rd = card && rdMap[card.dataset.dayId];
    if (!rd) return;
    if (e.target.closest('[data-card-results]')) { e.stopPropagation(); openResultsModal(rd, raceFor(rd)); return; }
    // Opción del menú Resumen / Revive: YouTube en el modal de TV; el resto, pestaña nueva.
    const item = e.target.closest('.menu-popover__item');
    if (item) {
      e.stopPropagation();
      if (item.dataset.yt) { e.preventDefault(); openYoutubeTvModal(rd, raceFor(rd), item.dataset.yt); }
      return;
    }
    const revive = e.target.closest('.badge--revive');
    if (revive) {
      e.stopPropagation();
      if (revive.dataset.cardReviveYt) { e.preventDefault(); openYoutubeTvModal(rd, raceFor(rd), revive.dataset.cardReviveYt); }
      return;
    }
    activate(card, e);
  });
  content.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const card = e.target.closest('.race-card[data-day-id][role]');
    // Enter/Espacio dentro de un badge o enlace anidado es cosa suya.
    if (!card || (e.target !== card && e.target.closest('a, button'))) return;
    e.preventDefault();
    activate(card, e);
  });
}

// Horario, insignias, resultados y miniperfil de cada tarjeta, según el estado
// de su jornada: se pintan al montar y se repintan cuando el estado cambia
// (salida, meta, espera de resultados) sin recargar la página.
function watchCompetitionCards(content, rdMap, raceFor) {
  content._cardsCleanup?.();
  const states = new WeakMap();
  const paint = (force = false) => {
    if (document.hidden && !force) return;
    content.querySelectorAll('.race-card[data-day-id]').forEach(card => {
      const rd = rdMap[card.dataset.dayId];
      if (!rd) return;
      const state = todayRaceState(rd);
      if (!force && states.get(card) === state) return;
      states.set(card, state);
      paintCompetitionCard(card, rd, { race: raceFor(rd) });
    });
  };
  paint(true);
  const update = () => paint();
  const timer = setInterval(update, 60000);
  document.addEventListener('visibilitychange', update);
  const cleanup = () => { clearInterval(timer); document.removeEventListener('visibilitychange', update); window.removeEventListener('pagehide', cleanup); };
  content._cardsCleanup = cleanup;
  window.addEventListener('pagehide', cleanup, { once: true });
}

// El badge de TV de race-assets.js abre el reproductor integrado por delegación.
function wireTvEmbeds(content, rdMap, raceFor) {
  content.addEventListener('click', e => {
    const embedBadge = e.target.closest('[data-tv-embed][data-tv-rd-id]');
    if (!embedBadge) return;
    e.stopPropagation();
    e.preventDefault();
    const rd = rdMap[embedBadge.dataset.tvRdId];
    if (rd) openBroadcastTvModal(rd, raceFor(rd), embedBadge.href);
  });
}

// tvBadge vive en ./race-assets.js (importado arriba). Los botones de assets ya
// no se muestran en la lista de etapas: forzamos la entrada a la jornada (visitas).

// Carrera con sus jornadas publicadas, emisiones y assets en una sola consulta
// (el filtro `race_days.editorialStatus` acota solo las jornadas embebidas).
const RACE_WITH_DAYS = '*,race_days(*,broadcasts(*),assets(*),race_day_videos(id,kind,title,titleEn,channel,url,embeddable,country,sortOrder,raceDayId))';

// Separa la fila embebida en la carrera y sus jornadas, con las emisiones y
// assets de cada una aparte para que la jornada conserve sus columnas.
function splitRaceWithDays(row) {
  const { race_days: dayRows, ...race } = row;
  const broadcasts = [], assets = [], videos = [];
  const days = (dayRows || []).map(({ broadcasts: dayBroadcasts, assets: dayAssets, race_day_videos: dayVideos, ...rd }) => {
    broadcasts.push(...(dayBroadcasts || []));
    assets.push(...(dayAssets || []));
    videos.push(...[...(dayVideos || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)));
    return rd;
  });
  return { race, days, broadcasts, assets, videos };
}

// Vídeos de cada jornada (Resumen de la tarjeta terminada), filtrados por región.
function attachDayVideos(days, videos) {
  const byRd = {};
  (videos || []).forEach(v => { (byRd[v.raceDayId] = byRd[v.raceDayId] || []).push(v); });
  days.forEach(rd => { rd._videos = filterBroadcastsByRegion(byRd[rd.id] || []); });
}

async function init() {
  // El diccionario EN se carga a la vez que los datos; se espera antes de pintar.
  const i18nReady = initI18n();
  window.__spaDrivenAnalytics = true; // Cancelar fallback de analytics.js — disparamos manualmente
  const params  = new URLSearchParams(window.location.search);
  let   id      = params.get('id');
  const content = document.getElementById('competicionContent');

  // ── Modo challenge group ──────────────────────────────────────
  const challengeSlug = params.get('challenge');
  if (challengeSlug) {
    await loadChallenge(challengeSlug, content, params, i18nReady);
    return;
  }

  // Enlace "volver"
  const navState = JSON.parse(sessionStorage.getItem('cc_nav') || '{}');
  const backBtn  = document.querySelector('.back-btn');
  if (backBtn) {
    const fromVal = params.get('from') || navState.from;
    if (fromVal === 'temporada') {
      const year = params.get('year') || navState.year || '';
      const cat  = params.get('cat')  || navState.cat  || '';
      const qs   = new URLSearchParams();
      if (year) qs.set('year', year);
      if (cat) qs.set('cat', cat);
      writeCalendarParams(qs, getLang(), { view: 'temporada' });
      const _isEnBack = getLang() === 'en';
      backBtn.href = _isEnBack
        ? `${enBase()}/calendar/?${qs}`
        : CONFIG.basePath + '/calendario/?' + qs;
    } else if (fromVal === 'mes') {
      // Leer mes desde URL (?month=YYYY-MM) o desde sessionStorage
      const monthParam = params.get('month');
      let month, year;
      if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
        const [y, m] = monthParam.split('-').map(Number);
        year  = y;
        month = m - 1; // 0-indexed para consistencia con sessionStorage
      } else {
        month = navState.month ?? new Date().getMonth();
        year  = navState.year  ?? new Date().getFullYear();
      }
      const qs = writeCalendarParams(new URLSearchParams(), getLang(), { view: 'mes', month: String(year) + '-' + String(month + 1).padStart(2, '0') });
      const _isEnBackM = getLang() === 'en';
      backBtn.href = _isEnBackM
        ? `${enBase()}/calendar/?${qs}`
        : CONFIG.basePath + '/calendario/?' + qs;
    } else if (fromVal === 'dia') {
      const date = params.get('date') || navState.date || '';
      backBtn.href = CONFIG.basePath + '/' + (date ? '?date=' + date : '');
    }
  }

  const _initIsEn = getLang() === 'en';

  // Página pre-renderizada: el build incrusta el id de la carrera.
  if (!id && !params.get('slug')) id = embeddedId('race-id');
  // Slug: soporta /competicion/<slug>/ y /en/race/<slug>/ (pre-render hidratada).
  let slug = null;
  if (!id) {
    slug = params.get('slug');
    if (!slug) {
      const pathMatch = location.pathname.match(/^\/(competicion|en\/race|race)\/([^\/]+)\/?$/);
      if (pathMatch) slug = decodeURIComponent(pathMatch[2]);
    }
  }

  if (!id && !slug) { await i18nReady; content.innerHTML = errorHTML('Competición no especificada'); return; }

  try {
    // Carrera, jornadas, emisiones y assets en una consulta; los resultados
    // in-house en paralelo. Por slug, en EN se prefiere slugEn y se admite slug.
    const inhouseRequest = id ? loadInhouseStageSet([id]) : null;
    let row = null;
    if (id) {
      const { data } = await supabase.from('races').select(RACE_WITH_DAYS)
        .eq('id', id).eq('race_days.editorialStatus', 'published')
        .order('id', { referencedTable: 'race_days' }).order('id', { referencedTable: 'race_days.assets' }).maybeSingle();
      row = data;
    } else {
      const columns = _initIsEn ? ['slugEn', 'slug'] : ['slug'];
      const { data } = await supabase.from('races').select(RACE_WITH_DAYS)
        .or(orEqFilter(columns, slug)).eq('race_days.editorialStatus', 'published')
        .order('id', { referencedTable: 'race_days' }).order('id', { referencedTable: 'race_days.assets' }).limit(4);
      row = pickByPreference(data, columns, slug);
      if (!row) { await i18nReady; content.innerHTML = errorHTML('Competición no especificada'); return; }
      id = row.id;
    }
    if (!row) throw new Error('No existe');
    const { race, days: daysData, broadcasts: allDayBroadcasts, assets: allDayAssets, videos: allDayVideos } = splitRaceWithDays(row);
    const [inhouseSet] = await Promise.all([inhouseRequest || loadInhouseStageSet([id]), i18nReady]);
    document.title = `${getRaceName(race)} - ${t('seo.siteName')}`;

    // Actualizar URL al path limpio según idioma
    if (_initIsEn && (race.slugEn || race.slug)) {
      const _raceEnB = enBase();
      history.replaceState(null, '', `${_raceEnB}/race/${encodeURIComponent(race.slugEn || race.slug)}/`);
    } else if (!_initIsEn && race.slug) {
      history.replaceState(null, '', `/competicion/${encodeURIComponent(race.slug)}/`);
    }
    if (window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation(), page_title: document.title });

    const days = sortCompetitionDays(daysData || []);

    const bResult = { data: allDayBroadcasts };
    const aResult = { data: allDayAssets };
    const bByRd = {}, aByRd = {};
    (bResult.data || []).forEach(b => { (bByRd[b.raceDayId] = bByRd[b.raceDayId] || []).push(b); });
    (aResult.data || []).forEach(a => { (aByRd[a.raceDayId] = aByRd[a.raceDayId] || []).push(a); });
    days.forEach(rd => { const _allB = bByRd[rd.id] || []; rd._broadcasts = filterBroadcastsByRegion(_allB); rd._tvBlocked = _allB.length > 0 && rd._broadcasts.length === 0; rd._assets = aByRd[rd.id] || []; rd._hasInhouse = inhouseSet.has(rd); });
    attachDayVideos(days, allDayVideos);
    annotateDoubleSectors(days);

    const flag = countryFlag(race.countryCode);   // usado en tooltips de etapa (data-ph-flag)
    const rdMap = {};
    days.forEach(d => { rdMap[d.id] = d; });
    // Página generada en el build con la misma huella: se conserva. La huella
    // es la de la página sin las piezas de cada tarjeta que dependen del
    // momento, la zona o la región, que watchCompetitionCards pinta a continuación.
    const cardOptions = { race, flag, tooltipName: getRaceName(race) };
    const html = competitionPageHtml(race, days, rd => ({ ...cardOptions, title: stageLabel(rd.stageNumber, rd._stageSuffix) }), { dynamic: false });
    if (content.dataset.prerendered != null) applyPrerenderedHtml(content, html);
    else content.innerHTML = html;
    mountMobileTopbar({ title: getRaceName(race) });
    enableGcFinalRow(content, race);
    wireCompetitionCards(content, rdMap, () => race);
    watchCompetitionCards(content, rdMap, () => race);
    wireTvEmbeds(content, rdMap, () => race);

    updateSeoCompeticion(race, days);

  } catch(err) {
    console.error(err);
    content.innerHTML = errorHTML(t('race.errorCompetition'));
  } finally {
  }
}

// ── SEO dinámico — competición ────────────────────────────────────
// articuloNombre: js/shared/seo-names.js, compartida con perfil-pub.js.

// Solo lo usa updateSeoCompeticion: fecha embebida en title/description/og (Spanish-only),
// que Googlebot indexa. Formato fijo sin ICU — toLocaleDateString cae a inglés en su
// renderer. Ver js/shared/dates.js / docs/memory/seo-og-pages.md.
function formatDayMonth(dateKey, includeMonth) {
  return includeMonth ? seoDayMonth(dateKey, 'es') : String(dateKey.split('-').map(Number)[2]);
}

function updateSeoCompeticion(race, days) {
  const BASE_KW = 'calendario ciclismo, ciclismo donde echan, ciclismo por TV, ciclismo streaming, Danibici, Dani Sánchez, calendario ciclismo app, calendario ciclista, horarios carrera ciclismo';

  const isEn  = getLang() === 'en';
  const name  = (isEn && race.nameEn) || race.name || '';
  const origName = originalNameDistinto(name, race.originalName);
  const nameWithOrig = origName ? `${name} (${origName})` : name;
  const year  = race.year || new Date().getFullYear();
  const art   = articuloNombre(name);

  // Ordenar etapas por dateKey para obtener primera y última
  const sorted = [...days].sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''));
  const first  = sorted[0];
  const last   = sorted[sorted.length - 1];

  // Detectar si la carrera abarca más de un mes
  const firstMonth = first?.dateKey?.slice(0, 7);
  const lastMonth  = last?.dateKey?.slice(0, 7);
  const multiMonth = firstMonth !== lastMonth;

  // Formatear fechas — si es el mismo mes, la fecha de inicio solo lleva el día
  const fechaInicio  = first ? formatDayMonth(first.dateKey, multiMonth) : '';
  const fechaFin     = last  ? seoLongDate(last.dateKey, 'es') : '';

  // Ciudades primera salida y última llegada para keywords
  const ciudadSalida  = first ? rdLocation(first, 'startLocation')  : '';
  const ciudadLlegada = last  ? rdLocation(last,  'finishLocation') : '';

  // Carrera de un día: /competicion/ comparte keyword/slug con su jornada.
  // Consolidamos la señal SEO hacia la JORNADA (canonical, og:url, JSON-LD url)
  // y describimos "se disputa el D de mes" (nunca "del D al D"). Espejo del
  // generador estático (og-pages.yml).
  const isOneDay = race.raceFormat === 'one_day';
  const oneDayRd = isOneDay
    ? sorted.find(d => !d.isRestDay && d.slug) || first
    : null;

  // Etapas y km totales para la descripción. Espejo de gen_og_pages.py.
  const stageDays = sorted.filter(d => !d.isRestDay);
  const totalKm   = Math.round(stageDays.reduce((acc, d) => acc + (Number(d.distanceKm) || 0), 0));
  const title       = isOneDay || isEn
    ? `${name} ${year} - ${t('seo.siteName')}`
    : `${raceSearchName(race, name)} ${year}: etapas y recorrido - ${t('seo.siteName')}`;
  const artNameEs   = conArticulo(name, nameWithOrig, art);
  const artNameCap  = artNameEs.charAt(0).toUpperCase() + artNameEs.slice(1);
  // EN: paridad con race_description_en de tools/site/gen_og_pages.py.
  const enStart = first ? (multiMonth ? seoDayMonth(first.dateKey, 'en') : String(Number(first.dateKey.slice(8, 10)))) : '';
  const enEnd   = last ? seoLongDate(last.dateKey, 'en') : '';
  const description = isEn
    ? (isOneDay && enEnd
        ? `${name} ${year} takes place on ${enEnd}. See the route and how to watch on TV and online streaming.`
        : first && last
          ? `${name} ${year} runs from ${enStart} to ${enEnd}. See the route, stages and how to watch on TV and online streaming.`
          : `Route, stages and how to watch ${name} ${year} on TV and online streaming.`)
    : isOneDay
    ? `${artNameCap} se disputa el ${fechaFin}. Consulta el recorrido y cómo ver por TV y online streaming.`
    : stageDays.length > 1 && totalKm > 0
      ? `${artNameCap} se disputa del ${fechaInicio} al ${fechaFin}. Consulta las ${stageDays.length} etapas y ${totalKm} km de recorrido, sus perfiles y cómo ver por TV y online streaming.`
      : `${artNameCap} se disputa del ${fechaInicio} al ${fechaFin}. Consulta el recorrido, etapas y cómo ver por TV y online streaming.`;
  const keywords    = `${BASE_KW}, ${name}, ${name} ${year}${origName ? ', ' + origName : ''}${ciudadSalida ? ', ' + ciudadSalida : ''}${ciudadLlegada ? ', ' + ciudadLlegada : ''}`;

  document.title = title;
  setMeta('description', description);
  setMeta('keywords', keywords);
  setMetaProperty('og:title', title);
  setMetaProperty('og:description', description);

  // og:image: imagen única de la marca
  const ogImage = 'https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg';
  setMetaProperty('og:image', ogImage);
  setMetaProperty('og:image:alt', 'Calendario Ciclismo');

  // Twitter Card
  setMeta('twitter:card', 'summary_large_image');
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setMeta('twitter:image', ogImage);
  setMeta('twitter:image:alt', 'Calendario Ciclismo');

  // ── Canonical + og:url ──
  // Un día → canonical a la jornada (contenido real); resto → /competicion/.
  let cleanPath = null;
  if (isOneDay && oneDayRd) {
    cleanPath = jornadaUrl(oneDayRd);       // slug-aware (respeta idioma)
  } else if (race.slug) {
    cleanPath = `/competicion/${encodeURIComponent(race.slug)}/`;
  }
  const canonicalUrl = cleanPath
    ? (cleanPath.startsWith('http') ? cleanPath : `${CONFIG.webOrigin}${cleanPath}`)
    : window.location.href.split('?')[0];
  setMetaProperty('og:url', canonicalUrl);
  setRaceRobots(race);
  let canon = document.querySelector('link[rel="canonical"]');
  if (!canon) { canon = document.createElement('link'); canon.rel = 'canonical'; document.head.appendChild(canon); }
  canon.href = canonicalUrl;
  // Alternativas ES/EN. Un día → la pareja de la jornada (espejo del canonical).
  const oneDayPair = isOneDay && oneDayRd && oneDayRd.slug;
  const esAlt = oneDayPair
    ? `${CONFIG.webOrigin}/jornada/${encodeURIComponent(oneDayRd.slug)}/`
    : race.slug ? `${CONFIG.webOrigin}/competicion/${encodeURIComponent(race.slug)}/` : canonicalUrl;
  const enSlug = oneDayPair ? oneDayRd.slugEn : race.slugEn;
  const enAlt = enSlug
    ? `${CONFIG.webOrigin}/en/${oneDayPair ? 'stage' : 'race'}/${encodeURIComponent(enSlug)}/`
    : (getLang() === 'en' ? canonicalUrl : null);
  setHreflangPair(esAlt, enAlt);

  // ── JSON-LD SportsEvent ──
  const origin = CONFIG.webOrigin;
  const eventDays = sorted.filter(d => !d.isRestDay);
  const firstEventDay = eventDays.find(d => d.dateKey && (rdLocation(d, 'startLocation') || rdLocation(d, 'finishLocation')));
  const lastEventDay = [...eventDays].reverse().find(d => d.dateKey);
  const eventLocation = firstEventDay
    ? (rdLocation(firstEventDay, 'startLocation') || rdLocation(firstEventDay, 'finishLocation'))
    : '';
  const eventCountry = String(firstEventDay?.countryCode || race.countryCode || '').toUpperCase() || null;
  const eventStatus = race.isCancelled
    ? 'https://schema.org/EventCancelled'
    : 'https://schema.org/EventScheduled';
  const jsonLd = name && firstEventDay?.dateKey && eventLocation && eventCountry ? {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    'name': title.replace(` - ${t('seo.siteName')}`, ''),
    'url': canonicalUrl,
    'description': description,
    'sport': 'Ciclismo en ruta',
    'eventStatus': eventStatus,
    'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
    'image': ogImage,
    // Organizador: la propia carrera con su web oficial (como sports_event en
    // tools/site/gen_og_pages.py); sin web se omite.
    ...(race.websiteUrl ? { 'organizer': { '@type': 'Organization', 'name': name, 'url': race.websiteUrl } } : {}),
  } : null;
  if (jsonLd) {
    jsonLd.startDate = firstEventDay.dateKey;
    jsonLd.endDate = lastEventDay?.dateKey || firstEventDay.dateKey;
    jsonLd.location = { '@type': 'Place', 'name': eventLocation };
    jsonLd.location.address = {
      '@type': 'PostalAddress',
      'addressCountry': eventCountry,
    };
  }
  setJsonLdC('jsonld-main', jsonLd);

  // ── JSON-LD BreadcrumbList ──
  setJsonLdC('jsonld-breadcrumbs', {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      { '@type': 'ListItem', 'position': 1, 'name': 'Inicio', 'item': `${origin}/` },
      { '@type': 'ListItem', 'position': 2, 'name': `Temporada ${year}`, 'item': `${origin}/calendario/?year=${year}` },
      { '@type': 'ListItem', 'position': 3, 'name': `${name} ${year}` },
    ],
  });
}

function setJsonLdC(id, obj) {
  // EN: conservar el JSON-LD inglés del HTML estático (este constructor es solo ES).
  if (getLang() === 'en') return;
  let el = document.getElementById(id);
  if (!obj) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('script');
    el.id = id;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(obj);
}

function errorHTML(msg) {
  return `<div class="empty-state" style="padding:4rem 1.5rem">
    <div class="empty-state__icon">⚠️</div>
    <div class="empty-state__title">${msg}</div></div>`;
}

// ── Carga un challenge group por slug ────────────────────────────
async function loadChallenge(slug, content, params, i18nReady = Promise.resolve()) {
  const navState = JSON.parse(sessionStorage.getItem('cc_nav') || '{}');
  const backBtn  = document.querySelector('.back-btn');
  if (backBtn) {
    const fromVal = params.get('from') || navState.from;
    if (fromVal === 'temporada') {
      const year = params.get('year') || navState.year || '';
      const cat  = params.get('cat')  || navState.cat  || '';
      const qs   = new URLSearchParams();
      if (year) qs.set('year', year);
      if (cat) qs.set('cat', cat);
      writeCalendarParams(qs, getLang(), { view: 'temporada' });
      const _isEnBackCg = getLang() === 'en';
      backBtn.href = _isEnBackCg
        ? `${enBase()}/calendar/?${qs}`
        : CONFIG.basePath + '/calendario/?' + qs;
    } else if (fromVal === 'mes') {
      // Leer mes desde URL (?month=YYYY-MM) o desde sessionStorage
      const monthParam = params.get('month');
      let month, year;
      if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
        const [y, m] = monthParam.split('-').map(Number);
        year  = y;
        month = m - 1; // 0-indexed para consistencia con sessionStorage
      } else {
        month = navState.month ?? new Date().getMonth();
        year  = navState.year  ?? new Date().getFullYear();
      }
      const qs = writeCalendarParams(new URLSearchParams(), getLang(), { view: 'mes', month: String(year) + '-' + String(month + 1).padStart(2, '0') });
      const _isEnBackCgM = getLang() === 'en';
      backBtn.href = _isEnBackCgM
        ? `${enBase()}/calendar/?${qs}`
        : CONFIG.basePath + '/calendario/?' + qs;
    } else if (fromVal === 'dia') {
      const date = params.get('date') || navState.date || '';
      backBtn.href = CONFIG.basePath + '/' + (date ? '?date=' + date : '');
    }
  }

  try {
    // Buscar el challenge group por slug
    const [{ data: cgData }] = await Promise.all([
      supabase.from('challenge_groups').select('*').eq('slug', decodeURIComponent(slug)).limit(1),
      i18nReady,
    ]);
    if (!cgData || !cgData.length) { content.innerHTML = errorHTML('Challenge no encontrado'); return; }

    const cg = cgData[0];
    const color = cg.colorHex || 'var(--accent)';
    const flag  = countryFlag(cg.countryCode);
    const isFemale = needsFemaleMark(cg);

    document.title = `${cg.name} - ${t('seo.siteName')}`;

    // Cargar todas las race_days de las carreras del challenge
    const raceIds = Array.isArray(cg.raceIds) ? cg.raceIds : [];
    let allDays = [];

    // Carreras del challenge con jornadas, emisiones y assets: una consulta
    // para todas en lugar de cuatro por carrera.
    const inhousePromise = loadInhouseStageSet(raceIds);
    const { data: raceRows } = raceIds.length
      ? await supabase.from('races').select(RACE_WITH_DAYS).in('id', raceIds).eq('race_days.editorialStatus', 'published')
      : { data: [] };
    (raceRows || []).forEach(row => {
      const { race: raceData, days, broadcasts, assets, videos } = splitRaceWithDays(row);
      attachDayVideos(days, videos);
      const bByRd = {}, aByRd = {};
      broadcasts.forEach(b => { (bByRd[b.raceDayId] = bByRd[b.raceDayId] || []).push(b); });
      assets.forEach(a => { (aByRd[a.raceDayId] = aByRd[a.raceDayId] || []).push(a); });
      const raceName = getRaceName(raceData) || '';
      const raceIsNoClickable = raceData.isNoClickable || false;
      days.forEach(rd => {
        const _allB = bByRd[rd.id] || [];
        rd._broadcasts = filterBroadcastsByRegion(_allB);
        rd._tvBlocked = _allB.length > 0 && rd._broadcasts.length === 0;
        rd._assets = aByRd[rd.id] || [];
        rd._raceName = raceName;
        rd._raceIsNoClickable = raceIsNoClickable;
        rd._raceGender = raceData.gender || null;
        rd._raceCountryCode = raceData.countryCode || null;
        rd._raceHideFlag = raceData.hideFlag || false;
        rd._raceSlug = raceData.slug || null;        // para la URL in-house de resultados
        rd._raceSlugEn = raceData.slugEn || null;
        rd._colorHex = raceData.colorHex || null;
      });

      allDays.push(...days);
    });

    // Ordenar por fecha
    allDays.sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || ''));
    annotateDoubleSectors(allDays);
    const inhouseSetCh = await inhousePromise;
    allDays.forEach(rd => { rd._hasInhouse = inhouseSetCh.has(rd); });

    // Hero
    let html = `<div class="jornada-hero" style="--card-color:${color}">
      <div style="display:flex;align-items:center;gap:1.25rem">`;
    // Sin logo, el hueco de la marca (logo-placeholder.js).
    html += `<div style="display:flex;flex-direction:column;align-items:center;gap:0.35rem;flex-shrink:0">
        ${cg.logoUrl ? `<img class="jornada-hero__logo" src="${cg.logoUrl}" alt="" loading="lazy" ${LOGO_ONERROR}>` : logoPlaceholderHtml('jornada-hero__logo')}
        ${cg.hideFlag ? '' : `<span style="font-size:1.5rem">${flag}</span>`}
      </div>`;
    html += `<div>
        <div class="jornada-hero__name">${cg.name}${isFemale ? femaleMark({ style: 'font-size:0.8em;opacity:0.7;font-weight:400' }) : ''}</div>
        <div class="jornada-hero__stage">${[cg.uciCategory, cg.year].filter(Boolean).join(SEP)}${SEP}${t(allDays.length !== 1 ? 'stage.racesCount_other' : 'stage.racesCount_one').replace('{n}', allDays.length)}</div>
      </div></div></div>`;

    html += `<div style="padding:1rem 0 3rem">`;

    // Cada fila lleva su propia carrera → raceObj derivado del rd (incl. slug
    // para la URL in-house de resultados).
    const _raceObjOf = (rd2) => ({
      name: rd2._raceName || '', gender: rd2._raceGender,
      countryCode: rd2._raceCountryCode, hideFlag: rd2._raceHideFlag,
      slug: rd2._raceSlug, slugEn: rd2._raceSlugEn,
      colorHex: rd2._colorHex, isNoClickable: rd2._raceIsNoClickable,
    });
    if (!allDays.length) {
      html += `<div class="empty-state" style="padding:3rem 0">
        <div class="empty-state__text">${t('stage.noRaces')}</div></div>`;
    } else {
      html += `<div class="stage-list" data-stage-list>${allDays.map(rd => competitionCardHtml(rd, {
        race: _raceObjOf(rd), flag, tooltipName: rd._raceName || '',
        title: stageLabel(rd.stageNumber, rd._stageSuffix) || rd._raceName || '',
      }, { dynamic: false })).join('')}</div>`;
    }

    html += '</div>';
    content.innerHTML = html;

    const rdMap2 = {};
    allDays.forEach(d => { rdMap2[d.id] = d; });
    wireCompetitionCards(content, rdMap2, _raceObjOf);
    watchCompetitionCards(content, rdMap2, _raceObjOf);
    wireTvEmbeds(content, rdMap2, _raceObjOf);

  } catch (err) {
    content.innerHTML = errorHTML(t('race.errorChallenge'));
    console.error(err);
  }
}

// window.openAssetModal / window.closeAssetModal / window.openDynPerfilModal
// viven ahora en ./race-assets.js (instalados al importarlo arriba).

initPhTooltip();

init();

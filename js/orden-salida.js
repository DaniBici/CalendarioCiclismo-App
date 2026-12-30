// ─────────────────────────────────────────────────────────────────
//  ORDEN DE SALIDA — Contrarreloj individual / por equipos
//  URL: orden-salida.html?id=RD_ID  o  /orden-salida/RD_SLUG/
// ─────────────────────────────────────────────────────────────────

import { supabase } from './shared/supabase.js';
import { loadRaceTechnicalGuide, withRaceTechnicalGuide } from './shared/technical-guide.js';
import { embeddedId, orEqFilter, pickByPreference } from './shared/identifiers.js';
import { raceName as getRaceName } from './shared/race-name.js';
import { jornadaUrl, raceUrl, enBase, setLinkAlcance } from './shared/urls.js';
import { setMeta, setMetaProperty, setRaceRobots } from './shared/page-meta.js';
import { mountMobileTopbar } from './shared/mobile-topbar.js';
import { cargarAlcance } from './equipos-alcance.js';
import { getLang, initI18n, t } from './i18n.js';
import { bindRoadBack } from './shared/road-back.js';
import { mountStageProfile } from './stage/profile.js';
import { startlistTeamsQuery } from './team-appearance.js';
import { applyPrerenderedHtml } from './html-fingerprint.js';
import { bindIcalButton } from './stage/ical-modal.js';
import { enableGcFinalRow } from './race-gc-final.js';
import { sortStagePageSiblings } from './services/races.js';
import { loadRaceJerseys, loadStartOrderJerseys } from './jerseys.js';
import { setupRiderTooltips } from './rider-tooltip.js';
import { ORDEN_SIBLING_COLUMNS, STAGE_TYPE_LABELS, ordenSalidaEmptyHtml, ordenSalidaHtml, startOrderTeamResolver } from './orden-salida-html.js';
import { wireStartOrderPdfButton } from './orden-salida-pdf-button.js';
import { wireStartOrderSearch } from './orden-salida-busqueda.js';

async function init(i18nReady = Promise.resolve()) {
  window.__spaDrivenAnalytics = true;
  const params  = new URLSearchParams(window.location.search);
  const content = document.getElementById('startOrderContent');
  const _isEn   = getLang() === 'en';

  let rdId = params.get('id');
  let slug = params.get('slug');

  if (!rdId && !slug) {
    const m = location.pathname.match(/^\/(orden-salida|en\/start-order|start-order)\/([^\/]+)\/?$/);
    if (m) slug = decodeURIComponent(m[2]);
  }
  // Página pre-renderizada: el build incrusta el id de la jornada.
  if (!rdId && !params.get('slug')) rdId = embeddedId('race-day-id');

  // Jornada con la carrera embebida. Por slug, una sola consulta: en EN se
  // prefiere slugEn y se admite slug.
  const DAY_WITH_RACE = '*,race:races(*)';
  let row = null;
  if (rdId) {
    const { data } = await supabase.from('race_days').select(DAY_WITH_RACE).eq('id', rdId).maybeSingle();
    row = data;
  }
  if (!row && slug) {
    const columns = _isEn ? ['slugEn', 'slug'] : ['slug'];
    const { data } = await supabase.from('race_days').select(DAY_WITH_RACE).or(orEqFilter(columns, slug)).limit(4);
    row = pickByPreference(data, columns, slug);
  }

  if (!row) {
    await i18nReady;
    applyPrerenderedHtml(content, `<div class="startlist-empty">${_isEn ? 'Start order not found.' : 'No se encontró el orden de salida.'}</div>`);
    return;
  }
  const { race, ...rd } = row;
  rdId = rd.id;

  const canonSlug = _isEn ? (rd.slugEn || rd.slug) : rd.slug;
  const canonBase = _isEn ? `${enBase()}/start-order/` : '/orden-salida/';
  history.replaceState(null, '', canonSlug
    ? `${canonBase}${encodeURIComponent(canonSlug)}/`
    : `/orden-salida.html?id=${rdId}`);

  // Orden, assets de la jornada (panel de botones común), equipos de la
  // startlist con su temporada y guía técnica: todo depende solo de la jornada.
  // Listas con desempate por id, como el build (tools/site/prerender-auxiliares.mjs).
  const withJerseys = rd.raceId && rd.primaryType !== 'ttt';
  const [{ data: entries, error }, { data: soAssets }, { data: startlistRows }, technicalGuide, siblingsResult, uciResult, raceJerseys, { data: riderIds }] = await Promise.all([
    supabase.from('start_order_entries_resolved').select('*').eq('raceDayId', rdId).order('sortOrder', { ascending: true }).order('id'),
    supabase.from('assets').select('*').eq('raceDayId', rdId).order('id'),
    startlistTeamsQuery(supabase, rd.raceId, race?.year, 'teamId'),
    race?.id ? loadRaceTechnicalGuide(race.id) : Promise.resolve(null),
    // Etapas de la carrera para la lista lateral (el mismo orden que el perfil).
    rd.raceId && race?.raceFormat !== 'one_day'
      ? supabase.from('race_days').select(ORDEN_SIBLING_COLUMNS)
        .eq('raceId', rd.raceId).eq('editorialStatus', 'published').order('id')
      : Promise.resolve({ data: null }),
    // Clasificaciones publicadas, para la pestaña «Clasificaciones».
    rd.raceId
      ? supabase.from('race_uci_stages').select('raceId,raceDayId,stageNumber').eq('raceId', rd.raceId).eq('keepForWeb', true).gt('rowCount', 0)
      : Promise.resolve({ data: null }),
    // Maillots que se llevan en la jornada (docs/plans/maillots-campeones-lideres.md)
    // y el corredor de cada fila de inscritos, para cruzarlos con el orden.
    withJerseys ? loadRaceJerseys(supabase, rd.raceId) : Promise.resolve(new Map()),
    withJerseys
      ? supabase.from('startlist_riders_resolved').select('id,globalRiderId').eq('raceId', rd.raceId).not('globalRiderId', 'is', null)
      : Promise.resolve({ data: null }),
    cargarAlcance().then(setLinkAlcance),
    i18nReady,
  ]);
  const jerseys = await loadStartOrderJerseys(supabase, raceJerseys, riderIds, rdId);
  const globalRiderIds = new Map((riderIds || []).filter(r => r?.id && r?.globalRiderId).map(r => [r.id, r.globalRiderId]));
  const siblings = siblingsResult?.data ? sortStagePageSiblings(siblingsResult.data) : [];

  if (error || !entries || entries.length === 0) {
    applyPrerenderedHtml(content, ordenSalidaEmptyHtml());
    return;
  }

  const isTtt = rd.primaryType === 'ttt';
  const raceName = getRaceName(race) || '';
  const year = race?.year || '';
  const stageLabel = rd.stageNumber === 0
    ? (_isEn ? 'Prologue' : 'Prólogo')
    : rd.stageNumber != null
      ? (_isEn ? `Stage ${rd.stageNumber}` : `Etapa ${rd.stageNumber}`)
      : '';
  const typeEntry = STAGE_TYPE_LABELS[rd.primaryType];
  const typeLabel = typeEntry ? typeEntry[_isEn ? 'en' : 'es'] : (_isEn ? 'Time trial' : 'Contrarreloj');

  const heroTitle = [raceName, year].filter(Boolean).join(' ');
  const stageLower = rd.stageNumber === 0
    ? (_isEn ? 'prologue' : 'prólogo')
    : rd.stageNumber != null
      ? (_isEn ? `stage ${rd.stageNumber}` : `etapa ${rd.stageNumber}`)
      : '';
  const siteName = t('seo.siteName');
  const pageTitle = _isEn
    ? (stageLower ? `${heroTitle} ${stageLower} (${typeLabel}) start order - ${siteName}` : `${heroTitle} start order - ${siteName}`)
    : (stageLower ? `Orden de salida ${heroTitle} ${stageLower} (${typeLabel}) - ${siteName}` : `Orden de salida ${heroTitle} - ${siteName}`);

  document.title = pageTitle;
  if (window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation?.() ?? location.href, page_title: document.title });
  setMeta('description', _isEn
    ? `Start order for the ${typeLabel.toLowerCase()} of ${heroTitle}. ${isTtt ? 'Start times for each team.' : 'Individual start times for each rider.'}`
    : `Orden de salida de la ${typeLabel.toLowerCase()} de ${heroTitle}. ${isTtt ? 'Horarios de salida de cada equipo.' : 'Horarios de salida de cada corredor.'}`);
  setMetaProperty('og:title', pageTitle);

  const esOrigin = (typeof CONFIG !== 'undefined' && CONFIG.webOrigin) ? CONFIG.webOrigin : 'https://calendariociclismo.app';
  // El canonical siempre apunta a calendariociclismo.app con la ruta correcta por idioma
  const canonicalUrl = canonSlug
    ? (_isEn
        ? `${esOrigin}/en/start-order/${encodeURIComponent(rd.slugEn || rd.slug)}/`
        : `${esOrigin}/orden-salida/${encodeURIComponent(rd.slug)}/`)
    : location.href.split('?')[0];
  setMetaProperty('og:url', canonicalUrl);
  setRaceRobots(race);
  let canonEl = document.querySelector('link[rel="canonical"]');
  if (!canonEl) { canonEl = document.createElement('link'); canonEl.rel = 'canonical'; document.head.appendChild(canonEl); }
  canonEl.href = canonicalUrl;

  // hreflang alternates
  const setAlternate = (hreflang, href) => {
    let el = document.querySelector(`link[rel="alternate"][hreflang="${hreflang}"]`);
    if (!el) { el = document.createElement('link'); el.rel = 'alternate'; el.hreflang = hreflang; document.head.appendChild(el); }
    el.href = href;
  };
  if (!_isEn && rd.slugEn) {
    setAlternate('en', `${esOrigin}/en/start-order/${encodeURIComponent(rd.slugEn || rd.slug)}/`);
  }
  if (_isEn && rd.slug) {
    setAlternate('es', `${esOrigin}/orden-salida/${encodeURIComponent(rd.slug)}/`);
    setAlternate('x-default', `${esOrigin}/orden-salida/${encodeURIComponent(rd.slug)}/`);
  }

  // Botón back — evita volver a Próximas/Hoy de ciclocross.
  bindRoadBack(document.getElementById('backBtn'), {
    lang: getLang(),
    fallback: jornadaUrl(rd),
  });

  // Contenido (js/orden-salida-html.js): la página generada en el build con el
  // mismo HTML se conserva y solo se monta lo interactivo.
  const contextAssets = withRaceTechnicalGuide(soAssets || [], technicalGuide);
  const { html, hasFilters } = ordenSalidaHtml({ rd, race, entries, startlistRows, assets: contextAssets, siblings, uci: uciResult?.data || [], jerseys, globalRiderIds });
  applyPrerenderedHtml(content, html);
  // Texto del maillot junto al nombre, como los distintivos de Inscritos.
  setupRiderTooltips(content, 'tr.so-row');
  bindIcalButton(content, rd, race);
  const topbarActions = [];
  if (document.getElementById('btnBuscarOrden')) {
    topbarActions.push({
      icon: 'search',
      label: getLang() === 'en' ? 'Search the start order' : 'Buscar en el orden de salida',
      onClick: () => document.getElementById('btnBuscarOrden')?.click(),
    });
  }
  if (document.getElementById('btnDescargarPdf')) {
    topbarActions.push({
      icon: 'download',
      label: getLang() === 'en' ? 'PDF list' : 'Lista PDF',
      onClick: () => document.getElementById('btnDescargarPdf')?.click(),
    });
  }
  mountMobileTopbar({
    title: getLang() === 'en' ? 'Start order' : 'Orden de salida',
    actions: topbarActions,
  });
  enableGcFinalRow(document, race);
  const cleanupProfile = mountStageProfile(document.getElementById('soProfile'), {
    day: rd, race, assets: contextAssets, hidePointNames: true,
  });
  window.addEventListener('pagehide', cleanupProfile, { once: true });

  syncFiltersHeight(content.querySelector('#soFilters'));
  wireStartOrderSearch(content);
  wireStartOrderPdfButton(document.getElementById('btnDescargarPdf'), async () => ({
    rd, race, entries, teamFor: startOrderTeamResolver(startlistRows, race?.year), jerseys,
  }));

  if (hasFilters) {
    const tableWrap = content.querySelector('.so-table-wrap');
    content.querySelectorAll('#soFilters .so-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        content.querySelectorAll('#soFilters .so-filter-btn').forEach(b => {
          b.classList.toggle('res-stage-btn--active', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        tableWrap.classList.remove('so-filter--tt', 'so-filter--gc');
        if (btn.dataset.filter !== 'all') tableWrap.classList.add(`so-filter--${btn.dataset.filter}`);
      });
    });
  }
}

// Altura de la barra de filtros fija: la fila de columnas se fija debajo
// (--res-tabs-h, resultados.css). Sin filtros se fija bajo la navegación.
function syncFiltersHeight(bar) {
  const root = document.documentElement;
  if (!bar) { root.style.removeProperty('--res-tabs-h'); return; }
  const update = () => root.style.setProperty('--res-tabs-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
  update();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(bar);
}

// Esperar a cargar las traducciones (en.json) antes de renderizar: el panel de
// botones usa t('assets.*'), que sin esto cae al diccionario ES embebido.
// El diccionario EN se carga a la vez que los datos; init lo espera antes de pintar.
init(initI18n());

// Maillots del orden de salida: filas 'day:<raceDayId>' de race_jerseys por id
// de la fila de inscritos, con los diseños de campeón que necesitan.

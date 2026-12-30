// ─────────────────────────────────────────────────────────────────
//  INSCRITOS — lista de equipos y corredores inscritos
//  URL: inscritos.html?race=RACE_ID  o  /inscritos/RACE_SLUG/
// ─────────────────────────────────────────────────────────────────

import { supabase } from './shared/supabase.js';
import { loadRaceTechnicalGuide, withRaceTechnicalGuide } from './shared/technical-guide.js';
import { seoLongDate, seoDayMonth } from './shared/dates.js';
import { raceName as getRaceName } from './shared/race-name.js';
import { articuloNombre, conArticulo, originalNameDistinto, raceSearchName } from './shared/seo-names.js';
import { raceUrl, enBase, setLinkAlcance } from './shared/urls.js';
import { setMeta, setMetaProperty, setRaceRobots, setHreflangPair } from './shared/page-meta.js';
import { mountMobileTopbar } from './shared/mobile-topbar.js';
import { cargarAlcance } from './equipos-alcance.js';
import { t, getLang, initI18n } from './i18n.js';
import { bindRoadBack, roadUpcomingUrl } from './shared/road-back.js';
import { generateStartlistPDF, preload as preloadPDF } from './inscritos-pdf.js';
import { resolveStartlistRace, loadStartlistData, startlistHeroInfo, startlistPdfOptions } from './startlist/data.js';
import { setupRiderTooltips } from './rider-tooltip.js';
import { inscritosHtml, pdfButtonInner } from './inscritos-html.js';
import { applyPrerenderedHtml } from './html-fingerprint.js';
import { bindIcalButton } from './stage/ical-modal.js';
import { initPhTooltip } from './ph-tooltip.js';
import { enableGcFinalRow } from './race-gc-final.js';
import { loadRaceJerseys, loadJerseyDesigns, designKeysOf } from './jerseys.js';

// ── SEO helpers ──────────────────────────────────────────────────────
function buildFechaParentesis(race, lang) {
  const sd = race.startDate || '';
  const ed = race.endDate   || '';
  if (!sd) return race.year ? `(${race.year})` : '';

  // Formato fijo por idioma (sin ICU) — esta fecha se embebe en title/description/og,
  // que Googlebot indexa; toLocaleDateString caería a inglés en su renderer. Ver js/shared/dates.js.
  const fmtFull = (dateKey) => seoLongDate(dateKey, lang);
  const fmtDayMonth = (dateKey, includeMonth) =>
    includeMonth ? seoDayMonth(dateKey, lang) : String(dateKey.split('-').map(Number)[2]);

  if (!ed || sd === ed) return `(${fmtFull(sd)})`;

  const multiMonth = sd.slice(0, 7) !== ed.slice(0, 7);
  return `(${fmtDayMonth(sd, multiMonth)} – ${fmtFull(ed)})`;
}

async function init() {
  // El diccionario EN se carga a la vez que los datos; se espera antes de pintar.
  const i18nReady = initI18n();
  window.__spaDrivenAnalytics = true; // Cancelar fallback de analytics.js — disparamos manualmente
  const params  = new URLSearchParams(window.location.search);
  const content = document.getElementById('inscritosContent') || document.getElementById('startlistContent');
  let raceId    = params.get('race');
  let slug      = params.get('slug');
  const _isEn   = getLang() === 'en';

  // Leer slug del path — soporta /inscritos/SLUG/ y /en/startlist/SLUG/
  if (!raceId && !slug) {
    const pathMatch = location.pathname.match(/^\/(inscritos|en\/startlist|startlist)\/([^\/]+)\/?$/);
    if (pathMatch) slug = decodeURIComponent(pathMatch[2]);
  }

  // Resolve slug → raceId (en EN busca primero por slugEn)
  const race = await resolveStartlistRace({ raceId, slug, isEn: _isEn });
  if (race) raceId = race.id;
  await i18nReady;

  if (!race) {
    applyPrerenderedHtml(content, `<div class="startlist-empty">${t('startlist.notFound')}</div>`);
    return;
  }

  // Actualizar mensaje de carga en femenino si aplica
  if (race.gender === 'female') {
    const loadingEl = content.querySelector('.loading');
    if (loadingEl) loadingEl.textContent = t('startlist.loading');
  }

  // Actualizar URL al path limpio correcto según idioma; la etapa elegida
  // (?etapa=N) se conserva.
  const _etapaQs = params.get('etapa') ? `?etapa=${encodeURIComponent(params.get('etapa'))}` : '';
  if (_isEn && (race.slugEn || race.slug)) {
    const _slEnB = enBase();
    history.replaceState(null, '', `${_slEnB}/startlist/${encodeURIComponent(race.slugEn || race.slug)}/${_etapaQs}`);
  } else if (!_isEn && race.slug) {
    history.replaceState(null, '', `/inscritos/${encodeURIComponent(race.slug)}/${_etapaQs}`);
  }

  // Equipos, corredores, colores de temporada y abandonos (startlist/data.js,
  // compartido con la página que generan las apps).
  // ── Jornada única + assets (solo pruebas de UN DÍA) ──
  // En one_day el panel de botones muestra el recorrido (rutómetro/perfil/…),
  // que vive en la jornada y sus assets. En vueltas por etapas NO se cargan:
  // el panel solo lleva web oficial + "Ir a la carrera" (la startlist es de la
  // carrera entera, no de una etapa). Se piden junto con la startlist, con el
  // mismo orden que el build (desempate y documentos por id).
  const oneDayRequest = race.raceFormat === 'one_day'
    ? supabase.from('race_days')
      .select('*,assets(*),races(race_uci_stages(raceId,raceDayId,stageNumber))').eq('raceId', raceId).eq('editorialStatus', 'published')
      .order('dateKey', { ascending: true }).order('id')
      .eq('races.race_uci_stages.keepForWeb', true).gt('races.race_uci_stages.rowCount', 0)
      .order('id', { referencedTable: 'assets' })
      .limit(1).maybeSingle()
    : Promise.resolve({ data: null });
  // ?etapa=N (vueltas por etapas): la lista de esa etapa, con tachados solo
  // quienes ya no tomaron su salida. Misma URL canónica que la lista completa.
  const stageParam = race.raceFormat !== 'one_day' ? parseInt(params.get('etapa') || '', 10) : NaN;
  const atStage = Number.isInteger(stageParam) && stageParam >= 0 ? stageParam : null;
  const [data, { data: oneDayRow }, raceJerseys] = await Promise.all([
    loadStartlistData(race, { atStage }), oneDayRequest,
    loadRaceJerseys(supabase, race.id),
    cargarAlcance().then(setLinkAlcance),
  ]);
  const jerseyDesigns = await loadJerseyDesigns(supabase, designKeysOf(raceJerseys));
  if (data) data.jerseys = { byRider: raceJerseys.get(data.jerseyStageRef ?? ''), designs: jerseyDesigns };
  if (!data) {
    applyPrerenderedHtml(content, `<div class="startlist-empty">${t('startlist.empty')}</div>`);
    return;
  }
  const { totalTeams, totalRiders } = data;

  const { assets: oneDayAssetRows, ...oneDayFields } = oneDayRow || {};
  const oneDayRd = oneDayRow ? oneDayFields : null;
  const oneDayAssets = oneDayAssetRows || [];

  // Update page title & SEO
  const raceName = getRaceName(race) || t('race.unknown');
  const origName = originalNameDistinto(raceName, race.originalName);
  const nameWithOrig = origName ? `${raceName} (${origName})` : raceName;
  const year = race.year || new Date().getFullYear();
  const art = articuloNombre(raceName);
  const artCap = art.charAt(0).toUpperCase() + art.slice(1);

  // Fechas entre paréntesis
  const fechaParentesis = buildFechaParentesis(race, _isEn ? 'en' : 'es');

  const inscritosLabel = race.startlistProvisional
    ? t('startlist.provisional')
    : (race.gender === 'female' ? t('startlist.labelFemale') : t('startlist.label'));
  const siteName = t('seo.siteName');
  const provisionalNote = race.startlistProvisional ? t('startlist.provisionalNote') : '';
  const isFemale = race.gender === 'female';
  // Paridad con gen_og_pages.py y tools/publicacion/head.mjs.
  const riderPhraseEs = isFemale ? 'corredoras inscritas' : 'corredores inscritos';
  const titleTailEs = race.startlistProvisional ? 'lista provisional de inscritos' : `dorsales y ${riderPhraseEs}`;
  const titleTailEn = race.startlistProvisional ? 'provisional startlist' : 'startlist and race numbers';
  const heroEn = `${raceName} ${year}`.trim();
  const title = _isEn
    ? `${heroEn}: ${titleTailEn} - ${siteName}`
    : `${raceSearchName(race, raceName)} ${year}: ${titleTailEs} - ${siteName}`;
  const nameConArt = conArticulo(raceName, nameWithOrig, art);
  let description;
  if (_isEn) {
    description = (totalRiders > 0 && totalTeams > 0)
      ? `Startlist of ${totalTeams} teams and ${totalRiders} riders for ${heroEn}${provisionalNote}. Race numbers and participants.`
      : totalTeams > 0
        ? `Startlist of ${totalTeams} teams for ${heroEn}${provisionalNote}. Race numbers and participants.`
        : `Startlist of teams and riders for ${heroEn}${provisionalNote}. Race numbers and participants.`;
  } else {
    const riderPhrase = riderPhraseEs;
    description = (totalRiders > 0 && totalTeams > 0)
      ? `Lista de ${totalTeams} equipos y ${totalRiders} ${riderPhrase} en ${nameConArt} ${year}${provisionalNote}. Dorsales y participantes.`
      : totalRiders > 0
        ? `Lista de ${totalRiders} ${riderPhrase} en ${nameConArt} ${year}${provisionalNote}. Dorsales y participantes.`
        : `Lista de equipos y ${riderPhrase} en ${nameConArt} ${year}${provisionalNote}. Dorsales y participantes.`;
  }

  // Keywords: mismas de competición + específicas de inscritos
  const BASE_KW = 'calendario ciclismo, ciclismo donde echan, ciclismo por TV, ciclismo streaming, Danibici, Dani Sánchez, calendario ciclismo app, calendario ciclista, horarios carrera ciclismo';
  const kwParts = [
    BASE_KW,
    raceName,
    `${raceName} ${year}`,
    origName,
    'inscritos',
    'startlist',
    'dorsales',
    'equipos',
  ].filter(Boolean);
  const keywords = kwParts.join(', ');

  const ogImage = 'https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg';

  document.title = title;
  if (window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation(), page_title: document.title });
  setMeta('description', description);
  setMeta('keywords', keywords);
  setMetaProperty('og:title', title);
  setMetaProperty('og:description', description);
  setMetaProperty('og:image', ogImage);
  setMetaProperty('og:image:width',  '1200');
  setMetaProperty('og:image:height', '630');
  setMetaProperty('og:image:alt', 'Calendario Ciclismo');

  // Twitter Card
  setMeta('twitter:card', 'summary_large_image');
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setMeta('twitter:image', ogImage);
  setMeta('twitter:image:alt', 'Calendario Ciclismo');

  // Canonical + og:url
  const origin = (typeof CONFIG !== 'undefined' && CONFIG.webOrigin) ? CONFIG.webOrigin : location.origin;
  const _canonSlug = (_isEn && race.slugEn) ? race.slugEn : race.slug;
  const _canonBase = _isEn ? '/en/startlist/' : '/inscritos/';
  const canonicalUrl = _canonSlug
    ? `${origin}${_canonBase}${encodeURIComponent(_canonSlug)}/`
    : location.href.split('?')[0];
  setMetaProperty('og:url', canonicalUrl);
  if (totalTeams > 0) setRaceRobots(race); else setMeta('robots', 'noindex, follow');
  let canonEl = document.querySelector('link[rel="canonical"]');
  if (!canonEl) { canonEl = document.createElement('link'); canonEl.rel = 'canonical'; document.head.appendChild(canonEl); }
  canonEl.href = canonicalUrl;
  setHreflangPair(
    race.slug ? `${origin}/inscritos/${encodeURIComponent(race.slug)}/` : canonicalUrl,
    race.slugEn ? `${origin}/en/startlist/${encodeURIComponent(race.slugEn)}/` : (_isEn ? canonicalUrl : null),
  );

  // JSON-LD BreadcrumbList
  const crumbItems = [
    { '@type': 'ListItem', 'position': 1, 'name': 'Inicio', 'item': `${origin}/` },
    { '@type': 'ListItem', 'position': 2, 'name': `Temporada ${year}`, 'item': `${origin}/calendario/?year=${year}` },
  ];
  // Sin jornadas publicadas la carrera no tiene página: sin miga de la competición.
  const racePage = (data.raceDays || []).length > 0;
  if (race.slug && racePage) {
    crumbItems.push({ '@type': 'ListItem', 'position': 3, 'name': `${raceName} ${year}`,
                      'item': `${origin}/competicion/${encodeURIComponent(race.slug)}/` });
  }
  crumbItems.push({ '@type': 'ListItem', 'position': crumbItems.length + 1, 'name': inscritosLabel });
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': crumbItems,
  };
  // EN: conservar el JSON-LD inglés del HTML estático (este constructor es solo ES).
  if (getLang() !== 'en') {
    let ldBc = document.getElementById('jsonld-breadcrumbs');
    if (!ldBc) {
      ldBc = document.createElement('script');
      ldBc.id = 'jsonld-breadcrumbs';
      ldBc.type = 'application/ld+json';
      document.head.appendChild(ldBc);
    }
    ldBc.textContent = JSON.stringify(crumbs);
  }

  // Back button — evita volver a Próximas/Hoy de ciclocross.
  bindRoadBack(document.getElementById('backBtn'), {
    lang: getLang(),
    fallback: racePage ? raceUrl(race) : roadUpcomingUrl(getLang()),
  });

  // Render: la página generada en el build con el mismo HTML se conserva
  // (js/html-fingerprint.js) y solo se montan el tooltip y el botón del PDF.
  const html = inscritosHtml(race, data, {
    oneDayRd,
    atStage,
    assets: withRaceTechnicalGuide(oneDayAssets, await loadRaceTechnicalGuide(race.id)),
  });
  applyPrerenderedHtml(content, html);
  if (oneDayRd) bindIcalButton(content, oneDayRd, race);
  const bibBtn = document.getElementById('btnBuscaDorsal');
  const openBibSearch = async (anchorBtn) => {
    const { toggleBibSearch } = await import('./bib-search.js');
    toggleBibSearch(anchorBtn, race);
  };
  if (bibBtn) {
    bibBtn.addEventListener('click', () => { openBibSearch(bibBtn); });
  }
  const topbarActions = [];
  if (bibBtn) {
    topbarActions.push({
      icon: 'search',
      label: t('stage.bibSearch'),
      onClick: (event) => { openBibSearch(event.currentTarget); },
    });
  }
  if (document.getElementById('btnDescargarPdf')) {
    topbarActions.push({
      icon: 'download',
      label: t('startlist.downloadPdf'),
      onClick: () => document.getElementById('btnDescargarPdf')?.click(),
    });
  }
  mountMobileTopbar({
    title: getRaceName(race),
    actions: topbarActions,
  });
  enableGcFinalRow(document, race);

  // ── Tooltip de corredor (hover en desktop / tap en táctil) ──
  setupRiderTooltips(content);
  // Ayuda de la nota de la lista (data-ph-tooltip).
  initPhTooltip();

  // ── PDF download button ──
  const pdfBtn = document.getElementById('btnDescargarPdf');
  if (pdfBtn) {
    pdfBtn.addEventListener('mouseenter', preloadPDF, { once: true });
    pdfBtn.addEventListener('touchstart', preloadPDF, { once: true });
    pdfBtn.addEventListener('click', async () => {
      pdfBtn.disabled = true;
      pdfBtn.textContent = t('startlist.generatingPdf');
      try {
        await generateStartlistPDF(startlistPdfOptions(race, data, startlistHeroInfo(race, data.raceDays)));
      } catch (err) {
        console.error('Error generando PDF:', err);
      } finally {
        pdfBtn.disabled = false;
        pdfBtn.innerHTML = pdfButtonInner();
      }
    });
  }
}

init();

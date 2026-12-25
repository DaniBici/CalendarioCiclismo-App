import { mountStageProfile } from './stage/profile.js';
// ─────────────────────────────────────────────────────────────────
//  JORNADA — detalle de una jornada concreta
//  URL: jornada.html?id=RACE_DAY_ID
// ─────────────────────────────────────────────────────────────────

import { esc } from './shared/html.js';
import { supabase } from './shared/supabase.js';
import { loadRaceTechnicalGuide, withRaceTechnicalGuide } from './shared/technical-guide.js';
import { embeddedId, orEqFilter, pickByPreference } from './shared/identifiers.js';
import { seoLongDateWeekday, visitorTimeZoneLabel } from './shared/dates.js';
import { raceName } from './shared/race-name.js';
import { articuloNombre, conArticulo, deArticulo, originalNameDistinto, raceSearchName } from './shared/seo-names.js';
import { stageLabel, rdLocation } from './shared/stage-labels.js';
import { filterBroadcastsByRegion } from './shared/broadcast-region.js';
import { enBase, raceUrl } from './shared/urls.js';
import { setMeta as setMetaJ, setMetaProperty as setMetaPropJ, setRaceRobots, setHreflangPair } from './shared/page-meta.js';
import { mountMobileTopbar, stageTopbarParts } from './shared/mobile-topbar.js';
import { isNearToday } from './services/refresh-window.js';
import { t, getLang, initI18n } from './i18n.js';
import { writeCalendarParams } from './calendario-query.js';
import { getBroadcastEmbed } from './broadcast-embed.js';
import { STAGE_SIBLING_COLUMNS, buildInhouseResultsMatcher, stageSiblings } from './services/races.js';
import { bindIcalButton } from './stage/ical-modal.js';
import { jornadaHtml } from './jornada-html.js';
import { applyPrerenderedHtml } from './html-fingerprint.js';
import { enableGcFinalRow } from './race-gc-final.js';
import { RACE_DAY_VIDEO_COLUMNS } from './services/stage-videos.js';
import { bindStageVideos, revealStageVideos } from './stage/videos-panel.js';
import { mountStageWeather } from './stage/weather-mount.js';

function render(rd, race, broadcasts, assets, siblings = [], hasStartlist = false, allBroadcasts = broadcasts, inhouseStages = new Set(), allVideos = []) {
  const color  = race.colorHex || '#888';
  const name   = raceName(race) || t('stage.unknownRace') || 'Carrera desconocida';
  const stage  = stageLabel(rd.stageNumber, rd._stageSuffix);

  document.title = `${name}${stage ? ' – ' + stage : ''} - ${t('seo.siteName')}`;
  updateSeoJornada(rd, race);

  // Enlace "volver": sessionStorage tiene prioridad sobre parámetros URL
  const backBtn   = document.getElementById('backBtn');
  const urlParams = new URLSearchParams(location.search);
  const navState  = JSON.parse(sessionStorage.getItem('cc_nav') || '{}');
  const fromVal   = urlParams.get('from') || navState.from;
  const _isEn = getLang() === 'en';
  const _navBase = _isEn ? '/en' : '';
  // Mes y Temporada viven fusionadas en /calendario/ (subvistas por
  // parámetro según idioma: js/calendario-query.js).
  const _navCalendar = _isEn ? '/calendar/' : '/calendario/';
  const _navToday  = '/';
  if (fromVal === 'temporada') {
    const year = urlParams.get('year') || navState.year || '';
    const cat  = urlParams.get('cat')  || navState.cat  || '';
    const qs   = new URLSearchParams();
    writeCalendarParams(qs, getLang(), { view: 'temporada' });
    if (year) qs.set('year', year);
    if (cat) qs.set('cat', cat);
    backBtn.href = _navBase + _navCalendar + '?' + qs;
  } else if (fromVal === 'mes') {
    const monthRaw = urlParams.get('month') || navState.month;
    const yearRaw  = urlParams.get('year')  || navState.year;
    let month = null;
    if (yearRaw !== undefined && yearRaw !== null && monthRaw !== undefined && monthRaw !== null) {
      // navState stores 0-based month; format as YYYY-MM
      const y = Number(yearRaw);
      const m = Number(monthRaw) + 1;
      month = `${y}-${String(m).padStart(2, '0')}`;
    }
    const qs = writeCalendarParams(new URLSearchParams(), getLang(), { view: 'mes', month });
    backBtn.href = _navBase + _navCalendar + '?' + qs;
  } else if (rd.dateKey) {
    backBtn.href = _navBase + _navToday + `?date=${rd.dateKey}`;
  } else {
    backBtn.href = _navBase + _navToday;
  }

  const content = document.getElementById('jornadaContent');
  content.querySelector('[data-integrated-profile]')?._profileCleanup?.();
  content.style.setProperty('--card-color', color);

  const timeZoneLabel = visitorTimeZoneLabel();
  const { html, hasActualResults } = jornadaHtml(rd, race, broadcasts, assets, siblings, hasStartlist, allBroadcasts, inhouseStages,
    { timeZoneLabel, videos: filterBroadcastsByRegion(allVideos), allVideos });

  content.querySelector('[data-integrated-profile]')?._profileCleanup?.();
  // Página generada en el build con el mismo HTML: se conserva el DOM y solo
  // se monta lo interactivo.
  applyPrerenderedHtml(content, html);
  // Móvil: volver, título y competición en la barra superior, como en las apps.
  mountMobileTopbar(stageTopbarParts(rd, race));
  enableGcFinalRow(document, race);
  const profileHost = content.querySelector('[data-integrated-profile]');
  mountStageProfile(profileHost, { day:{ ...rd, _hasInhouse:hasActualResults }, race, assets, points:true, temporal:true, timeZoneLabel });
  syncTvPanelWidth(content);
  bindStageVideos(content);
  revealStageVideos(content);
  // Enlaces de Próximas al panel de TV o al perfil de la jornada.
  const focus=location.hash.slice(1);
  if(focus==='tv'||focus==='perfil') {
    requestAnimationFrame(()=>content.querySelector(`#${CSS.escape(focus)}`)?.scrollIntoView({block:'start'}));
  }

  // ── Emisiones embebibles inline (solo escritorio) ──────────────
  if (window.innerWidth >= 768) {
    content.querySelectorAll('a.tv-link-btn--embed[data-tv-embed]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        const embed = getBroadcastEmbed(btn.href);
        if (!embed) return;
        const entry = btn.closest('.tv-entry');
        const next = entry.nextElementSibling;
        if (next && next.classList.contains('tv-embed-block')) {
          next.remove();
          btn.innerHTML = `${t('stage.watch')} ↗&#xFE0E;`;
        } else {
          const wrap = document.createElement('div');
          const externalText = getLang() === 'en' ? `Open on ${embed.externalLabel}` : `Abrir en ${embed.externalLabel}`;
          wrap.className = 'tv-embed-block';
          wrap.innerHTML = `<div class="tv-embed-wrap"><iframe src="${esc(embed.src)}" title="${esc(embed.externalLabel)}" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
            <div class="tv-embed-actions"><a class="tv-link-btn" href="${esc(embed.externalUrl)}" target="_blank" rel="noopener">${externalText} ↗&#xFE0E;</a></div>`;
          entry.insertAdjacentElement('afterend', wrap);
          btn.innerHTML = `${t('ical.closeLabel')} &nbsp;✕`;
        }
      });
    });
  }

  // ── Notas de emisión: en táctil, la nota se abre al pulsar el icono ──
  content.querySelectorAll('.tv-entry__note-btn').forEach(btn => {
    btn.addEventListener('click', event => {
      event.stopPropagation();
      let tip = document.getElementById('ph-tooltip');
      if (!tip) { tip = document.createElement('div'); tip.id = 'ph-tooltip'; document.body.appendChild(tip); }
      const open = tip.style.display === 'block' && tip.dataset.owner === btn.dataset.tooltip;
      if (open) { tip.style.display = 'none'; return; }
      const box = btn.getBoundingClientRect();
      tip.textContent = btn.dataset.tooltip;
      tip.dataset.owner = btn.dataset.tooltip;
      tip.style.display = 'block';
      tip.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - tip.offsetWidth - 8))}px`;
      tip.style.top = `${box.bottom + 6}px`;
      const close = () => { tip.style.display = 'none'; document.removeEventListener('click', close); window.removeEventListener('scroll', close); };
      setTimeout(() => { document.addEventListener('click', close); window.addEventListener('scroll', close, { passive:true }); }, 0);
    });
  });

  // ── Tooltips de escritorio en horarios ──────────────────────────
  if (window.innerWidth >= 600) {
    content.querySelectorAll('[data-tooltip]').forEach(el => {
      el.addEventListener('mouseenter', () => {
        let tip = document.getElementById('ph-tooltip');
        if (!tip) { tip = document.createElement('div'); tip.id = 'ph-tooltip'; document.body.appendChild(tip); }
        tip.textContent = el.dataset.tooltip;
        tip.style.display = 'block';
      });
      el.addEventListener('mousemove', e => {
        const tip = document.getElementById('ph-tooltip');
        if (tip) { tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; }
      });
      el.addEventListener('mouseleave', () => {
        const tip = document.getElementById('ph-tooltip');
        if (tip) tip.style.display = 'none';
      });
    });
  }

  mountStageWeather(document.getElementById('jornadaContent'), rd);
}

// ── SEO dinámico — jornada ────────────────────────────────────────
function ordinalEtapa(n) {
  const ord = ['1ª','2ª','3ª','4ª','5ª','6ª','7ª','8ª','9ª','10ª',
               '11ª','12ª','13ª','14ª','15ª','16ª','17ª','18ª','19ª','20ª','21ª'];
  return ord[n - 1] || `${n}ª`;
}

function updateSeoJornada(rd, race) {
  const BASE_KW = 'calendario ciclismo, ciclismo donde echan, ciclismo por TV, ciclismo streaming, Danibici, Dani Sánchez, calendario ciclismo app, calendario ciclista, horarios carrera ciclismo';
  const _seoIsEn = getLang() === 'en';

  const raceNameStr = raceName(race) || '';
  const origName   = originalNameDistinto(raceNameStr, race.originalName);
  const raceNameWithOrig = origName ? `${raceNameStr} (${origName})` : raceNameStr;
  const raceYear   = race.year  || '';
  const isOneDay   = race.raceFormat === 'one_day';
  const stageNum   = (rd.stageNumber !== null && rd.stageNumber !== undefined) ? parseInt(rd.stageNumber) : null;
  const art        = articuloNombre(raceNameStr);
  const raceConArt = conArticulo(raceNameStr, raceNameWithOrig, art);
  const raceConArtCap = raceConArt.charAt(0).toUpperCase() + raceConArt.slice(1);
  const raceDeArt  = deArticulo(raceNameStr, art);

  const startLoc   = rdLocation(rd, 'startLocation');
  const finishLoc  = rdLocation(rd, 'finishLocation');
  const sameOrOne  = !finishLoc || startLoc === finishLoc;
  const km         = rd.distanceKm ? rd.distanceKm : null;

  // Fecha larga para embeber en descripción. Formato fijo sin ICU: esta cadena va en
  // title/description/og, que Googlebot indexa, y su renderer degrada toLocaleDateString
  // a inglés aunque se pase 'es-ES'. Ver js/shared/dates.js / docs/memory/seo-og-pages.md.
  const fechaLarga = rd.dateKey ? seoLongDateWeekday(rd.dateKey, _seoIsEn ? 'en' : 'es') : '';

  // ── TÍTULO ──
  let title;
  if (_seoIsEn) {
    if (isOneDay) {
      title = `${raceNameStr}${raceYear ? ' ' + raceYear : ''} - ${t('seo.siteName')}`;
    } else {
      const stageLabelStr = stageNum !== null && stageNum !== undefined ? stageLabel(stageNum, rd._stageSuffix) : '';
      const route = sameOrOne ? startLoc : `${startLoc} › ${finishLoc}`;
      title = `${raceNameStr}, ${stageLabelStr}: ${route} - ${t('seo.siteName')}`;
    }
  } else if (isOneDay) {
    title = `${raceNameStr}${raceYear ? ' ' + raceYear : ''} - ${t('seo.siteName')}`;
  } else {
    const stageLabelStr = stageNum !== null && stageNum !== undefined ? stageLabel(stageNum, rd._stageSuffix) : '';
    const route = sameOrOne
      ? startLoc
      : `${startLoc} › ${finishLoc}`;
    // «Etapa 20 del Tour de Francia 2026: A › B, 172,1 km»: orden y año de la consulta.
    const searchName = raceSearchName(race, raceNameStr);
    const head = `${stageLabelStr ? stageLabelStr + ' ' + raceDeArt + ' ' : ''}${searchName}${raceYear ? ' ' + raceYear : ''}`;
    const kmTitle = km ? `, ${String(km).replace('.', ',')} km` : '';
    title = `${head}${route ? ': ' + route : ''}${kmTitle} - ${t('seo.siteName')}`;
  }

  // ── DESCRIPCIÓN ──
  let description;
  if (_seoIsEn) {
    const kmStrEn = km ? `, over ${Number(km).toLocaleString('en-GB')}km,` : '';
    const routeStrEn = sameOrOne
      ? `starting and finishing in ${startLoc}`
      : `from ${startLoc} to ${finishLoc}`;
    if (isOneDay) {
      description = `${raceNameWithOrig} takes place on ${fechaLarga}${kmStrEn} ${routeStrEn}. Check route, schedule and how to watch on TV and online streaming.`;
    } else if (stageNum === 0) {
      description = `The prologue of ${raceNameWithOrig} takes place on ${fechaLarga}${kmStrEn} ${routeStrEn}. Check route, schedule and how to watch on TV and online streaming.`;
    } else {
      const ordEn = stageNum !== null ? `Stage ${stageNum}` : 'Stage';
      description = `${ordEn} of ${raceNameWithOrig} takes place on ${fechaLarga}${kmStrEn} ${routeStrEn}. Check route, schedule and how to watch on TV and online streaming.`;
    }
  } else {
    const rutaStr = sameOrOne
      ? `con salida y meta en ${startLoc}`
      : `con salida en ${startLoc} y meta en ${finishLoc}`;
    // Con nombre original ya entre paréntesis, la fecha va entre comas (paridad con gen_og_pages.py).
    const fechaStr = fechaLarga ? (origName ? `, ${fechaLarga},` : ` (${fechaLarga})`) : '';
    const recorridoStr = km
      ? `cubre ${Number(km).toLocaleString('es-ES')} km${rutaStr ? ` ${rutaStr}` : ''}`
      : rutaStr ? `se disputa ${rutaStr}` : 'se disputa';
    if (isOneDay) {
      description = `${raceConArtCap}${fechaStr} ${recorridoStr}. Consulta recorrido, horarios y cómo ver por TV y online streaming.`;
    } else if (stageNum === 0) {
      description = `El prólogo ${raceDeArt} ${raceNameWithOrig}${fechaStr} ${recorridoStr}. Consulta recorrido, horarios y cómo ver por TV y online streaming.`;
    } else {
      const ordinal = stageNum !== null ? ordinalEtapa(stageNum) : '';
      description = `La ${ordinal} etapa ${raceDeArt} ${raceNameWithOrig}${fechaStr} ${recorridoStr}. Consulta recorrido, horarios y cómo ver por TV y online streaming.`;
    }
  }

  // ── KEYWORDS ──
  // Detectar adoquines o sterrato
  const extraTipo = [];
  if (rd.primaryType === 'cobbles' || rd.secondaryType === 'cobbles') extraTipo.push('adoquines', 'pavé');
  if (rd.primaryType === 'sterrato' || rd.secondaryType === 'sterrato') extraTipo.push('sterrato', 'gravel');

  // Ciudades: solo salida si coinciden o no hay llegada
  const ciudades = sameOrOne ? [startLoc] : [startLoc, finishLoc].filter(Boolean);
  const ciudadesUnicas = [...new Set(ciudades)];

  const kwParts = [
    BASE_KW,
    raceNameStr,
    raceYear ? `${raceNameStr} ${raceYear}` : '',
    origName,
    ...ciudadesUnicas,
    ...extraTipo,
  ].filter(Boolean);
  const keywords = kwParts.join(', ');

  // ── APLICAR ──
  document.title = title;
  setMetaJ('description', description);
  setMetaJ('keywords', keywords);
  setMetaPropJ('og:title', title);
  setMetaPropJ('og:description', description);

  // og:image: imagen única de la marca
  const ogImage = 'https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg';
  setMetaPropJ('og:image', ogImage);
  setMetaPropJ('og:image:width',  '1200');
  setMetaPropJ('og:image:height', '630');
  setMetaPropJ('og:image:alt', 'Calendario Ciclismo');

  // Twitter Card
  setMetaJ('twitter:card', 'summary_large_image');
  setMetaJ('twitter:title', title);
  setMetaJ('twitter:description', description);
  setMetaJ('twitter:image', ogImage);
  setMetaJ('twitter:image:alt', 'Calendario Ciclismo');

  // ── Canonical + og:url ──
  const _canonIsEn = getLang() === 'en';
  const _canonSlug = (_canonIsEn && rd.slugEn) ? rd.slugEn : rd.slug;
  const _canonBase = _canonIsEn ? '/en/stage/' : '/jornada/';
  const canonicalUrl = _canonSlug
    ? `${CONFIG.webOrigin}${_canonBase}${encodeURIComponent(_canonSlug)}/`
    : window.location.href.split('?')[0];
  setMetaPropJ('og:url', canonicalUrl);
  setRaceRobots(race);
  let canon = document.querySelector('link[rel="canonical"]');
  if (!canon) { canon = document.createElement('link'); canon.rel = 'canonical'; document.head.appendChild(canon); }
  canon.href = canonicalUrl;
  // Alternativas ES/EN (también las lee el selector de idioma).
  setHreflangPair(
    rd.slug ? `${CONFIG.webOrigin}/jornada/${encodeURIComponent(rd.slug)}/` : canonicalUrl,
    rd.slugEn ? `${CONFIG.webOrigin}/en/stage/${encodeURIComponent(rd.slugEn)}/` : (_canonIsEn ? canonicalUrl : null),
  );

  // ── JSON-LD SportsEvent ──
  const origin = CONFIG.webOrigin;
  const isCancelled = rd.isCancelledDay || race.isCancelled;
  const locationName = sameOrOne ? (startLoc || null)
                                 : (startLoc && finishLoc ? `${startLoc} → ${finishLoc}` : (startLoc || finishLoc || null));
  const locationCountry = String(rd.countryCode || race.countryCode || '').toUpperCase() || null;
  const eventStatus = isCancelled
    ? 'https://schema.org/EventCancelled'
    : 'https://schema.org/EventScheduled';
  // Google exige nombre, fecha y ubicación para que SportsEvent sea elegible.
  // Si falta alguno, retiramos solo el bloque de evento; breadcrumbs y SEO
  // visible permanecen intactos.
  const jsonLd = raceNameStr && rd.dateKey && locationName && locationCountry ? {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    'name': title.replace(` - ${t('seo.siteName')}`, ''),
    'url': canonicalUrl,
    'description': description,
    'sport': 'Ciclismo en ruta',
    'eventStatus': eventStatus,
    'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
    // Organizador: la propia carrera con su web oficial (como sports_event en
    // tools/site/gen_og_pages.py); sin web se omite.
    ...(race.websiteUrl ? { 'organizer': { '@type': 'Organization', 'name': raceNameStr, 'url': race.websiteUrl } } : {}),
  } : null;
  // Salida y llegada estimada con hora y zona si existen (igual que el build,
  // tools/site/gen_og_pages.py stage_event_bounds); si no, la fecha.
  if (jsonLd) {
    jsonLd.startDate = rd.neutralStartTimeUtc || rd.dateKey;
    jsonLd.endDate = rd.estimatedFinishTimeUtc || jsonLd.startDate;
  }
  if (jsonLd && ogImage) jsonLd.image = ogImage;
  if (jsonLd) {
    jsonLd.location = { '@type': 'Place', 'name': locationName };
    jsonLd.location.address = {
      '@type': 'PostalAddress',
      'addressCountry': locationCountry,
    };
  }
  setJsonLd('jsonld-main', jsonLd);

  // ── JSON-LD BreadcrumbList ──
  // Las páginas de carrera ya no muestran migas visibles; este JSON-LD conserva
  // sus destinos (Inicio y la competición de esta lista). La temporada solo vive aquí.
  const crumbs = [{ '@type': 'ListItem', 'position': 1, 'name': 'Inicio', 'item': `${origin}/` }];
  let pos = 2;
  if (raceYear) {
    crumbs.push({ '@type': 'ListItem', 'position': pos++, 'name': `Temporada ${raceYear}`,
                  'item': `${origin}/calendario/?year=${raceYear}` });
  }
  if (!isOneDay && race.slug) {
    crumbs.push({ '@type': 'ListItem', 'position': pos++,
                  'name': `${raceNameStr}${raceYear ? ' ' + raceYear : ''}`,
                  'item': `${origin}/competicion/${encodeURIComponent(race.slug)}/` });
  }
  let finalCrumbName;
  if (isOneDay) {
    finalCrumbName = `${raceNameStr}${raceYear ? ' ' + raceYear : ''}`;
  } else {
    const stageLabelStr = stageNum !== null && stageNum !== undefined ? stageLabel(stageNum, rd._stageSuffix) : '';
    const route = sameOrOne ? startLoc : (startLoc && finishLoc ? `${startLoc} › ${finishLoc}` : '');
    finalCrumbName = [stageLabelStr, route].filter(Boolean).join(': ') || (raceNameStr || 'Jornada');
  }
  crumbs.push({ '@type': 'ListItem', 'position': pos, 'name': finalCrumbName });
  setJsonLd('jsonld-breadcrumbs', {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': crumbs,
  });
}

function setJsonLd(id, obj) {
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

// ── Visor de assets (iframe) ──────────────────────────────────────
function openAssetViewer(url, label) {
  const isInternal = url.startsWith('https://assets.calendariociclismo.app');
  const isImage    = /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(url);
  const isPdf      = /\.pdf(\?|$)/i.test(url);
  const useImg     = isInternal && isImage;
  const useEmbed   = isInternal && isPdf;
  // iOS Safari no soporta PDFs embebidos — abrir directamente
  const isSafariMobile = /iP(hone|ad|od)/.test(navigator.userAgent);
  const usePdfDirect   = useEmbed && isSafariMobile;

  // Crear overlay si no existe
  let overlay = document.getElementById('assetViewerOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'assetViewerOverlay';
    overlay.innerHTML = `
      <div class="asset-viewer__bar">
        <button class="asset-viewer__back" onclick="closeAssetViewer()">← ${getLang() === 'en' ? 'BACK' : 'VOLVER'}</button>
        <span class="asset-viewer__title" id="assetViewerTitle"></span>
        <a class="asset-viewer__external" id="assetViewerExternal" target="_blank" rel="noopener">
          ${getLang() === 'en' ? 'Open in new tab ↗' : 'Abrir en nueva pestaña ↗'}
        </a>
      </div>
      <iframe id="assetViewerFrame" class="asset-viewer__frame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>
      <embed id="assetViewerEmbed" class="asset-viewer__frame" type="application/pdf" style="display:none">
      <div class="asset-viewer__fallback" id="assetViewerFallback" style="display:none">
        <p>${getLang() === 'en' ? 'This content cannot be displayed here.' : 'Este contenido no puede mostrarse aquí.'}</p>
        <a id="assetViewerFallbackLink" target="_blank" rel="noopener" class="btn-fallback">${getLang() === 'en' ? 'Open in new tab ↗' : 'Abrir en nueva pestaña ↗'}</a>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  const frame    = document.getElementById('assetViewerFrame');
  const embedEl  = document.getElementById('assetViewerEmbed');
  const fallback = document.getElementById('assetViewerFallback');
  const extLink  = document.getElementById('assetViewerExternal');
  const title    = document.getElementById('assetViewerTitle');
  const fbLink   = document.getElementById('assetViewerFallbackLink');

  title.textContent      = label.replace(/^\p{Emoji}\s*/u, '');
  extLink.href           = url;
  fbLink.href            = url;
  frame.style.display    = 'none';
  embedEl.style.display  = 'none';
  fallback.style.display = 'none';

  // Para imágenes internas: usar <img>
  let imgEl = document.getElementById('assetViewerImg');
  if (!imgEl) {
    imgEl = document.createElement('img');
    imgEl.id = 'assetViewerImg';
    imgEl.className = 'asset-viewer__img';
    frame.parentNode.insertBefore(imgEl, frame);
  }
  if (useImg) {
    imgEl.src = url;
    imgEl.style.display = 'block';
    overlay.classList.add('asset-viewer--scrollable');
  } else {
    imgEl.style.display = 'none';
    imgEl.src = '';
    overlay.classList.remove('asset-viewer--scrollable');
  }

  // Para PDFs internos: embed en desktop, nueva pestaña en iOS Safari
  if (useEmbed) {
    if (usePdfDirect) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    embedEl.src = url;
    embedEl.style.display = 'block';
    overlay.classList.add('asset-viewer--open');
    document.body.style.overflow = 'hidden';
    return;
  }

  // Iframe para externos y PDFs externos
  if (!useImg) {
    frame.style.display = 'block';
    if (!isInternal) {
      frame.onload = () => {
        clearTimeout(loadTimeout);
        try { void frame.contentWindow.location.href; } catch (_) {}
      };
      frame.onerror = () => { clearTimeout(loadTimeout); showFallback(); };
      loadTimeout = setTimeout(() => {
        try {
          const doc = frame.contentDocument || frame.contentWindow?.document;
          if (!doc || doc.body === null || doc.body.innerHTML === '') {
            showFallback();
            window.open(url, '_blank', 'noopener');
          }
        } catch(_) {}
      }, 4000);
    } else {
      frame.onload = null;
      frame.onerror = null;
    }
    frame.src = url;
  }
  overlay.classList.add('asset-viewer--open');
  document.body.style.overflow = 'hidden';
}

function showFallback() {
  const frame    = document.getElementById('assetViewerFrame');
  const fallback = document.getElementById('assetViewerFallback');
  frame.style.display    = 'none';
  fallback.style.display = 'flex';
}

function closeAssetViewer() {
  const overlay = document.getElementById('assetViewerOverlay');
  if (!overlay) return;
  overlay.classList.remove('asset-viewer--open');
  document.body.style.overflow = '';
  // Limpiar src para cortar cualquier carga en curso
  setTimeout(() => {
    const frame   = document.getElementById('assetViewerFrame');
    const embedEl = document.getElementById('assetViewerEmbed');
    if (frame)   frame.src   = '';
    if (embedEl) embedEl.src = '';
  }, 300);
}

// openAssetModal / closeAssetModal → js/shared/asset-viewer.js (window.openAssetModal / window.closeAssetModal)

document.addEventListener('click', e => {
  const tvBtn = e.target.closest('[data-tv-filter]');
  if (tvBtn) {
    const isShowingMine = tvBtn.dataset.tvFilter === 'mine';
    const content = document.getElementById('jornadaContent');
    if (!content) return;
    // «Todas» marca el panel con `.tv-panel--all`; la hoja de estilos decide qué se ve.
    content.querySelectorAll('.tv-panel').forEach(panel => panel.classList.toggle('tv-panel--all', isShowingMine));
    if (isShowingMine) {
      // estamos en Mi País → pasar a Todas
      tvBtn.dataset.tvFilter = 'all';
      tvBtn.textContent = t('tv.filterMine');
      tvBtn.classList.add('tv-filter-btn--active');
    } else {
      // estamos en Todas → volver a Mi País
      tvBtn.dataset.tvFilter = 'mine';
      tvBtn.textContent = t('tv.filterAll');
      tvBtn.classList.remove('tv-filter-btn--active');
    }
    syncTvPanelWidth(content);
  }
});

// Panel de televisión a media anchura en escritorio cuando solo se ve una fila.
function syncTvPanelWidth(content) {
  content.querySelectorAll('.tv-panel').forEach(panel => {
    const all = panel.classList.contains('tv-panel--all');
    const rows = panel.querySelectorAll(all
      ? '.tv-panel__list>.tv-entry,.tv-panel__list>.info-row:not(.tv-no-region-msg)'
      : '.tv-panel__list>.tv-entry:not(.tv-entry--regional-hidden),.tv-panel__list>.info-row');
    panel.classList.toggle('tv-panel--single', rows.length <= 1);
  });
}

// La jornada lleva la carrera embebida: un viaje menos antes de pintar.
const DAY_WITH_RACE = '*,race:races(*)';

function splitDayRace(row) {
  if (!row) return { rd: null, race: null };
  const { race, ...rd } = row;
  return { rd, race };
}

function showNotFound() {
  document.getElementById('jornadaContent').innerHTML = `
      <div class="empty-state" style="padding:4rem 1.5rem">
        <div class="empty-state__icon">⚠️</div>
        <div class="empty-state__title">Jornada no encontrada</div>
      </div>`;
}

// ── Init ──────────────────────────────────────────────────────────
async function init() {
  // El diccionario EN se carga a la vez que los datos; se espera antes de pintar.
  const i18nReady = initI18n();
  window.__spaDrivenAnalytics = true; // Cancelar fallback de analytics.js — disparamos manualmente
  const params = new URLSearchParams(window.location.search);
  let id = params.get('id');
  let slug = params.get('slug');
  const _initIsEn = getLang() === 'en';

  // Leer slug del path — soporta /jornada/SLUG/ y /en/stage/SLUG/
  if (!id && !slug) {
    const pathMatch = location.pathname.match(/^\/(jornada|en\/stage|stage)\/([^\/]+)\/?$/);
    if (pathMatch) slug = decodeURIComponent(pathMatch[2]);
  }
  // Página pre-renderizada: el build incrusta los ids y evita resolver el
  // slug; con ellos, las lecturas dependientes salen a la vez que la jornada.
  const pageRaceId = !id && !params.get('slug') ? embeddedId('race-id') : null;
  if (!id && !params.get('slug')) id = embeddedId('race-day-id');

  if (!id && !slug) {
    await i18nReady;
    showNotFound();
    return;
  }

  // Lecturas que dependen solo de la jornada o de la carrera. Las hermanas
  // solo en carreras por etapas (en un día no hay navegación entre etapas);
  // con el id incrustado se piden siempre y se descartan si no hacen falta.
  // Orden total (desempate por id): el prerender del build ordena igual y la
  // huella del HTML coincide.
  const dayRequests = dayId => [
    supabase.from('broadcasts').select('*').eq('raceDayId', dayId).order('sortOrder', { ascending: true }).order('id'),
    supabase.from('assets').select('*').eq('raceDayId', dayId).order('id'),
    supabase.from('race_day_videos').select(RACE_DAY_VIDEO_COLUMNS).eq('raceDayId', dayId).order('sortOrder').order('id'),
  ];
  const raceRequests = (raceId, withSiblings = true) => [
    // Resultados in-house: qué etapas de esta carrera tienen clasificaciones
    // propias (race_uci_stages.keepForWeb). Una sola consulta por carrera.
    raceId
      ? supabase.from('race_uci_stages').select('raceId,raceDayId,stageNumber').eq('raceId', raceId).eq('keepForWeb', true).gt('rowCount', 0)
      : Promise.resolve(null),
    raceId ? loadRaceTechnicalGuide(raceId) : Promise.resolve(null),
    raceId && withSiblings
      ? supabase.from('race_days').select(STAGE_SIBLING_COLUMNS).eq('raceId', raceId).eq('editorialStatus', 'published').order('id')
      : Promise.resolve(null),
  ];
  // Las consultas de supabase-js solo se envían al resolverlas: Promise.resolve
  // las lanza ya.
  const earlyDay = id ? dayRequests(id).map(request => Promise.resolve(request)) : null;
  const earlyRace = pageRaceId ? raceRequests(pageRaceId).map(request => Promise.resolve(request)) : null;

  try {
    // Jornada por id; si no existe (o solo hay slug), por slug en una sola
    // consulta: en EN se prefiere slugEn y se admite slug por compatibilidad.
    let row = null;
    if (id) {
      const { data } = await supabase.from('race_days').select(DAY_WITH_RACE).eq('id', id).maybeSingle();
      row = data;
    }
    if (!row && slug) {
      const columns = _initIsEn ? ['slugEn', 'slug'] : ['slug'];
      const { data } = await supabase.from('race_days').select(DAY_WITH_RACE).or(orEqFilter(columns, slug)).limit(4);
      row = pickByPreference(data, columns, slug);
      if (!row) {
        await i18nReady;
        showNotFound();
        return;
      }
    }
    const { rd, race: raceRow } = splitDayRace(row);
    if (!rd) throw new Error('No existe');
    const sameDay = rd.id === id;
    id = rd.id;
    const race = raceRow || {};

    // Actualizar URL al path limpio correcto según idioma
    if (_initIsEn && (rd.slugEn || rd.slug)) {
      const cleanSlug = rd.slugEn || rd.slug;
      const _stageEnB = enBase();
      history.replaceState(null, '', `${_stageEnB}/stage/${encodeURIComponent(cleanSlug)}/`);
    } else if (!_initIsEn && rd.slug) {
      history.replaceState(null, '', `/jornada/${encodeURIComponent(rd.slug)}/`);
    }

    // Broadcasts, assets, resultados in-house, guía técnica y etapas hermanas:
    // las que no salieron ya con los ids incrustados, en un único round-trip.
    const isStageRace = race.raceFormat !== 'one_day';
    const [bcastResult, assetsResult, videosResult, uciResult, technicalGuide, siblingsAll] = await Promise.all([
      ...(sameDay && earlyDay ? earlyDay : dayRequests(id)),
      ...(earlyRace && rd.raceId === pageRaceId ? earlyRace : raceRequests(rd.raceId, isStageRace)),
      i18nReady,
    ]);
    const siblingsResult = isStageRace ? siblingsAll : null;

    const allBroadcasts = bcastResult.data || [];
    const allVideos = videosResult?.data || [];
    const broadcasts = filterBroadcastsByRegion(allBroadcasts);
    const assets     = assetsResult.data || [];
    const inhouseStages = buildInhouseResultsMatcher(uciResult?.data || []);
    // Derivado de `races.startlistImportedAt` (ya cargado con la carrera).
    // Evita un roundtrip extra a `startlist_teams` que retrasaba el botón.
    const hasStartlist = !!race.startlistImportedAt;

    // Ordenar etapas hermanas y marcar dobles sectores
    let siblings = [];
    if (siblingsResult) {
      siblings = stageSiblings(siblingsResult.data || []);
      // Propagar sufijo de doble sector al rd actual desde siblings
      const match = siblings.find(s => s.id === rd.id);
      if (match?._stageSuffix) rd._stageSuffix = match._stageSuffix;
    }

    render(rd, race, broadcasts, withRaceTechnicalGuide(assets, technicalGuide), siblings, hasStartlist, allBroadcasts, inhouseStages, allVideos);
    if (window.gtag) gtag('event', 'page_view', { page_location: window.gaLocation(), page_title: document.title });
    setupIcalModal(rd, race);
    // Sondeo de estado solo alrededor de la fecha de la jornada: una lectura
    // ligera de las columnas que cambian el pintado; la jornada completa se
    // vuelve a pedir únicamente si cambian.
    const STATE_COLUMNS = 'raceStatus,isCancelledDay,isRestDay';
    const stateKey=(day,results)=>JSON.stringify([day.raceStatus,day.isCancelledDay,day.isRestDay,results.map(row=>[row.raceDayId,row.stageNumber]).sort()]);
    let previous=stateKey(rd,uciResult?.data || []), refreshing=false;
    const refreshState=async()=> {
      const content=document.getElementById('jornadaContent');
      if(document.hidden || refreshing || !content?.isConnected || document.querySelector('.tv-embed-block,.video-panel[data-touched],.rd-modal-overlay[open]')) return;
      if(!isNearToday(rd.dateKey)) return;
      refreshing=true;
      try {
        const [nextState,nextResults]=await Promise.all([
          supabase.from('race_days').select(STATE_COLUMNS).eq('id',id).single(),
          rd.raceId
            ? supabase.from('race_uci_stages').select('raceId,raceDayId,stageNumber').eq('raceId',rd.raceId).eq('keepForWeb',true).gt('rowCount',0)
            : Promise.resolve({ data: [] }),
        ]);
        if(nextState.error || nextResults.error) return;
        const nextKey=stateKey(nextState.data,nextResults.data || []);
        if(previous===nextKey) return;
        const nextDay=await supabase.from('race_days').select('*').eq('id',id).single();
        if(nextDay.error) return;
        const all=content.querySelector('[data-tv-filter]')?.dataset.tvFilter==='all';
        const focusHref=document.activeElement?.closest('a')?.getAttribute('href');
        const updated={...nextDay.data,_stageSuffix:rd._stageSuffix};
        render(updated,race,broadcasts,withRaceTechnicalGuide(assets,technicalGuide),siblings,hasStartlist,allBroadcasts,buildInhouseResultsMatcher(nextResults.data || []),allVideos);
        if(all) content.querySelector('[data-tv-filter=mine]')?.click();
        if(focusHref) [...content.querySelectorAll('a')].find(a=>a.getAttribute('href')===focusHref)?.focus({preventScroll:true});
        previous=stateKey(nextDay.data,nextResults.data || []);
      } catch { /* Conservar la jornada visible hasta la siguiente lectura válida. */ }
      finally { refreshing=false; }
    };
    const stateTimer=isNearToday(rd.dateKey) ? setInterval(refreshState,60000) : null;
    document.addEventListener('visibilitychange',refreshState);
    window.addEventListener('pagehide',()=> {clearInterval(stateTimer);document.removeEventListener('visibilitychange',refreshState);document.querySelector('[data-integrated-profile]')?._profileCleanup?.();},{once:true});

  } catch (err) {
    console.error(err);
    document.getElementById('jornadaContent').innerHTML = `
      <div class="empty-state" style="padding:4rem 1.5rem">
        <div class="empty-state__icon">⚠️</div>
        <div class="empty-state__title">Error al cargar la jornada</div>
      </div>`;
  } finally {
  }
}

// ── «Añadir al calendario» ───────────────────────────────────────────────────
// El botón va en la tira de acciones de la tarjeta (shared.buildActionButtons)
// y abre el modal de js/stage/ical-modal.js.
function setupIcalModal(rd, race) {
  bindIcalButton(document.getElementById('jornadaContent'), rd, race);
}

init();

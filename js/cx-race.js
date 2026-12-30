import {supabase} from './shared/supabase.js';
import {orEqFilter,pickByPreference} from './shared/identifiers.js';
import {seoLongDateWeekday} from './shared/dates.js';
import {setMeta,setMetaProperty} from './shared/page-meta.js';
import {mountMobileTopbar} from './shared/mobile-topbar.js';
import {initI18n,t,getLang} from './i18n.js';
import {cxQuery,cxAllRows,cxSeasonRounds,cxIsHidden,CX_SPANISH_AUDIENCE} from './services/cx-data.js';
import {cxEsc as esc,cxCategoryDate,cxRacePageUrl,cxRacePageLocation,cxTournamentUrl,cxVenue} from './cx/presentation.js';
import {loadCxRaceWeather,weatherView,weatherInlineHtml} from './stage/weather.js';
import {cxWireStandingsScroll} from './cx/standings-table.js';
import {cxRaceSeo} from './cx/race-seo.js';
import {cxDateInSeason} from './cx/season.js';
import './race-assets.js';
import './shared/action-rail.js'; // Flechas de la tira de documentos.
import {limitScrollToStickyStart} from './results/dom.js';
import {cxOpenTvEmbed} from './cx/tv-modal.js';
import {videoFacade} from './video-facade.js';
import {bindStageVideos} from './stage/videos-panel.js';
import {applyPrerenderedHtml} from './html-fingerprint.js';
import {CX_PANEL_ATTRIBUTES,cxRaceModel,cxRaceSelection,cxRaceSectionHref,cxRaceSkeletonHtml,cxRaceSectionHtml,cxRacePanelHtml,cxRaceContextHtml,cxRacePageHtml} from './cx-race-html.js';
import {cargarAlcance} from './equipos-alcance.js';
import {setLinkAlcance} from './shared/urls.js';

// Ficha de carrera CX: modelo y HTML en js/cx-race-html.js, común con el
// build (tools/site/prerender-cx.mjs), que escribe la sección de cada URL.
const root=document.getElementById('cxRaceContent'),lang=getLang();
// Página generada: el id va en el <main>; si no, en la cabecera del bloque de gen_og_pages.py.
const sourceId=root.dataset.cxRaceId||root.querySelector('[data-cx-race-id]')?.dataset.cxRaceId;
const route=cxRacePageLocation(location.pathname,location.search);
// La carrera se pide a la vez que el diccionario EN.
const racePromise=findRace();
racePromise.catch(()=>{});
await initI18n();
window.ccHeaderBack?.({href:lang==='en'?'/en/cyclocross/':'/ciclocross/',label:t('cx.back')});

// Tiempo en la cabecera de Horarios: la previsión del día de la Elite masculina o,
// sin ella, del último día con mangas (scripts/weather/weather-sync.mjs). La escribe el
// VPS y no va en el HTML del build; sin fila o fuera de plazo, la cabecera queda igual.
async function mountCxWeather(root,race,categories,lang) {
  if(race.isCancelled)return;
  const scheduled=categories.filter(c=>c.startTimeUtc&&!c.isCancelled);
  if(!scheduled.length)return;
  const elite=scheduled.find(c=>c.category==='ME');
  const dateKey=elite?cxCategoryDate(race,elite):scheduled.map(c=>cxCategoryDate(race,c)).sort().at(-1);
  const view=weatherView(await loadCxRaceWeather(supabase,race.id),{dateKey});
  const heading=root.querySelector('#cx-schedule .stage-profile-heading');
  if(!view||!heading||heading.querySelector('.weather-inline'))return;
  heading.insertAdjacentHTML('beforeend',weatherInlineHtml(view,cxVenue(race,lang)));
}

async function findRace() {
  const select='*,cx_race_categories(*),cx_tournaments(*)';
  const base=()=>supabase.from('cx_races').select(select).eq('editorialStatus','published');
  if(sourceId)return cxQuery(base().eq('id',sourceId).maybeSingle());
  const params=new URLSearchParams(location.search),id=params.get('raceId');
  if(id)return cxQuery(base().eq('id',id).maybeSingle());
  const slug=params.get('slug')||route.slug;
  // Una sola consulta: en EN se prefiere slugEn y se admite slug.
  const columns=lang==='en'?['slugEn','slug']:['slug'];
  return pickByPreference(await cxQuery(base().or(orEqFilter(columns,slug)).limit(4)),columns,slug);
}
function seo(race,model) {
  // La raíz conserva su canonical aunque abra resultados por defecto. Las
  // vistas ?view= comparten la URL indexable de la jornada, sin duplicados.
  const canonicalPage=cxRacePageLocation(location.pathname).page;
  const {title,description}=cxRaceSeo(race,canonicalPage,seoLongDateWeekday,lang);
  document.title=title;setMeta('description',description);setMetaProperty('og:description',description);setMeta('twitter:description',description);setMetaProperty('og:title',title);setMeta('twitter:title',title);setMetaProperty('og:url',`${location.origin}${cxRacePageUrl(race,lang,canonicalPage)}`);
  const emptySubpage=(canonicalPage==='startlist'&&model&&!model.hasStartlist)
    ||(canonicalPage==='results'&&model&&!model.publishedCategories.length);
  setMeta('robots',emptySubpage?'noindex, follow':'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
  document.querySelector('link[rel=canonical]')?.setAttribute('href',`${location.origin}${cxRacePageUrl(race,lang,canonicalPage)}`);
  // Las carreras nacionales no tienen versión en inglés.
  for(const language of cxIsHidden(race,'en')?['es','x-default']:['es','en','x-default']) {
    let link=document.querySelector(`link[rel=alternate][hreflang="${language}"]`);
    if(!link){link=document.createElement('link');link.rel='alternate';link.hreflang=language;document.head.append(link);}
    link.href=`${location.origin}${cxRacePageUrl(race,language==='en'?'en':'es',canonicalPage)}`;
  }
}
try {
  const race=await racePromise;if(!race||!cxDateInSeason(race.seasonKey,race.dateKey)||(race.endDateKey&&!cxDateInSeason(race.seasonKey,race.endDateKey)))throw new Error(t('cx.notFound'));
  if(cxIsHidden(race,lang)){
    document.querySelector('link[rel=alternate][hreflang="en"]')?.remove();
    setMeta('robots','noindex');
    root.innerHTML=`<div class="race-header cx-race-header"><h1 class="race-header__name">${esc(CX_SPANISH_AUDIENCE.title)}</h1><p>${esc(CX_SPANISH_AUDIENCE.text)}</p><div class="cx-race-actions"><a href="${esc(cxRacePageUrl(race,'es'))}">${esc(CX_SPANISH_AUDIENCE.link)}</a></div></div>`;
  } else {
  // Todo depende solo de la carrera (y de su torneo, ya embebido): un único round-trip.
  const tournament=race.cx_tournaments,filters=tournament?{tournamentId:tournament.id,seasonKey:race.seasonKey}:null;
  const alcancePromise=cargarAlcance();
  const [broadcasts,videos,inscritos,results,teamRows,rounds,docAssets,[states,standings,tournamentRaceRows]]=await Promise.all([cxAllRows(supabase,'cx_broadcasts','*',{raceId:race.id}),cxAllRows(supabase,'cx_videos','*',{raceId:race.id}),cxAllRows(supabase,'cx_startlist_riders','*',{raceId:race.id}),cxAllRows(supabase,'cx_results','*',{raceId:race.id}),cxAllRows(supabase,'cx_teams','id,name,nameAliases,uciCode,colorHex,headerBg,headerText,badgeTorsoCenter,badgeTorsoSides,badgeInnerCircle,badgeShorts'),cxSeasonRounds(supabase,race.seasonKey).then(map=>map,()=>null),cxAllRows(supabase,'assets','id,type,url',{cxRaceId:race.id}),
    filters?Promise.all([cxAllRows(supabase,'cx_standings_state','*',filters,'category'),cxAllRows(supabase,'cx_tournament_standings','*',filters),cxAllRows(supabase,'cx_races','id,name,nameEn,slug,slugEn,class,countryCode',{tournamentId:tournament.id,editorialStatus:'published'})]):[[],[],[]]]);
  setLinkAlcance(await alcancePromise);
  const model=cxRaceModel(race,{broadcasts,videos,inscritos,results,teamRows,rounds,docAssets,states,standings,tournamentRaceRows});
  const {categories,multiDate}=model;
  const currentHash=()=>{try{return decodeURIComponent(location.hash.slice(1));}catch{return '';}};
  // Página generada en el build: cada hueco con la misma huella se conserva
  // (esqueleto, sección de la URL, sus paneles de categoría y columna
  // lateral) y el resto se pinta. El HTML no conoce la consulta ni el
  // fragmento: se compara con la selección de la ruta, y selectSection()
  // aplica la de la URL, que el script en línea ya mostró antes del primer
  // pintado.
  if(root.dataset.prerendered!=null) {
    const served=cxRaceSelection(model,{pathname:location.pathname});
    applyPrerenderedHtml(root,cxRaceSkeletonHtml(model,served));
    for(const node of root.querySelectorAll('[data-cx-section]'))applyPrerenderedHtml(node,cxRaceSectionHtml(model,node.dataset.cxSection,served));
    for(const [key,attribute] of Object.entries(CX_PANEL_ATTRIBUTES)) {
      for(const node of root.querySelectorAll(`[${attribute}]`))applyPrerenderedHtml(node,cxRacePanelHtml(model,key,node.getAttribute(attribute)));
    }
    for(const node of root.querySelectorAll('[data-cx-context]'))applyPrerenderedHtml(node,cxRaceContextHtml(model,served));
  } else {
    root.innerHTML=cxRacePageHtml(model,cxRaceSelection(model,{pathname:location.pathname,search:location.search,hash:currentHash()}));
  }
  // Acceso «Ampliar ↗» en los paneles de mapa; la cabecera y la sede ya vienen
  // resueltas desde cx-race-html.js (prerender) sin ocultarse tras cargar.
  const enhanceCxRaceChrome=()=>{
    const expandText=lang==='en'?'Expand':'Ampliar';
    const expandAria=lang==='en'?'Expand map':'Ampliar mapa';
    for(const panel of root.querySelectorAll('#cx-map, .cx-context-map')) {
      const heading=panel.querySelector('.stage-profile-heading');
      const preview=panel.querySelector('a.cx-map-preview[href]');
      if(!heading||!preview||heading.querySelector('.cx-map-expand'))continue;
      const a=document.createElement('a');
      a.className='cx-map-expand';
      a.href=preview.href;
      a.target='_blank';
      a.rel='noopener';
      a.dataset.cxMapOpen='';
      a.setAttribute('aria-label',expandAria);
      a.innerHTML=`${expandText} <span aria-hidden="true">↗</span>`;
      heading.append(a);
    }
  };
  enhanceCxRaceChrome();
  cxWireStandingsScroll(root);
  mountMobileTopbar({
    title: t('cx.title'),
    competitionHref: model.tournament?.slug ? cxTournamentUrl(model.tournament, lang) : '',
  });
  // Columna lateral sin pintar hasta que el mapa tiene tamaño: la imagen no
  // trae dimensiones y, al recibirlas tras retirarse la pantalla de carga,
  // bajaba los horarios a la vista (escritorio).
  if(typeof ResizeObserver!=='undefined')for(const img of root.querySelectorAll('.cx-context-map img')){
    if(img.naturalWidth)continue;
    const context=img.closest('.cx-results-context');context.classList.add('cx-results-context--pending');
    const ready=()=>{sized.disconnect();context.classList.remove('cx-results-context--pending');};
    const sized=new ResizeObserver(()=>{if(img.naturalWidth)ready();});
    sized.observe(img);img.addEventListener('load',ready,{once:true});img.addEventListener('error',ready,{once:true});
  }
  // Secciones y categorías quedan fijas; la fila de columnas de las tablas
  // se fija debajo (--res-tabs-h) y la columna lateral (Mapa y Horarios)
  // alinea su arranque con el pie de las pestañas de sección (--cx-section-nav-h).
  const stickyNav=root.querySelector('[data-cx-sticky-nav]');
  const syncStickyNav=()=>{
    if(!stickyNav)return;
    const stickyRect=stickyNav.getBoundingClientRect();
    document.documentElement?.style.setProperty('--res-tabs-h',`${Math.ceil(stickyRect.height)}px`);
    const sectionNav=stickyNav.querySelector('.cx-section-nav');
    const sectionH=sectionNav&&!sectionNav.hidden?Math.ceil(sectionNav.getBoundingClientRect().bottom-stickyRect.top):0;
    root.style.setProperty('--cx-section-nav-h',`${sectionH}px`);
    const activeCatNav=stickyNav.querySelector('.cx-category-nav:not([hidden])');
    const catH=activeCatNav?Math.ceil(activeCatNav.getBoundingClientRect().height+(parseFloat(getComputedStyle(activeCatNav).marginBottom)||0)):0;
    root.style.setProperty('--cx-cat-nav-h',`${catH}px`);
  };
  if(stickyNav){
    syncStickyNav();
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(syncStickyNav).observe(stickyNav);
  }
  // Vídeos: acordeón con miniatura y reproductor al pulsar (js/stage/videos-panel.js).
  bindStageVideos(root);
  // Sección y categoría de la URL (cxRaceSelection, la misma que pinta el
  // HTML): al navegar dentro de la ficha se alternan sin repintar.
  // Bloques del programa a los que enlazan los materiales de Próximas.
  const FOCUS_IDS=new Set(['cx-tv','cx-map','cx-schedule']);
  const revealFocus=()=>{
    const id=currentHash();
    if(!FOCUS_IDS.has(id))return;
    requestAnimationFrame(()=>root.querySelector(`#${CSS.escape(id)}`)?.scrollIntoView({block:'start'}));
  };
  const selectSection=()=>{
    const selection=cxRaceSelection(model,{pathname:location.pathname,search:location.search,hash:currentHash()});
    const {page,selected,legacyGeneral}=selection;
    if(legacyGeneral!=null)history.replaceState(null,'',cxRacePageUrl(race,lang,'general',legacyGeneral));
    const codes=categories.map(c=>c.category);
    if(page!=='videos') {
      root.querySelectorAll('[data-cx-section="videos"] details.video-fold').forEach(fold=>{
        const frame=fold.querySelector('iframe.video-frame');
        if(frame&&fold.dataset.src)frame.replaceWith(videoFacade(fold.dataset.src,fold.dataset.title||''));
      });
    }
    for(const node of root.querySelectorAll('[data-cx-section]'))node.hidden=node.dataset.cxSection!==page;
    for(const node of root.querySelectorAll('[data-cx-section-link]')) {
      const key=node.dataset.cxSectionLink,active=key===page;
      node.classList.toggle('res-tab--active',active);
      if(active)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');
      node.href=cxRaceSectionHref(model,key,selection);
    }
    const categoryNav=root.querySelector('[data-cx-category-nav]'),generalNav=root.querySelector('[data-cx-general-nav]');
    categoryNav.hidden=!['results','startlist'].includes(page)||!codes.length;
    if(generalNav)generalNav.hidden=page!=='general';
    for(const node of root.querySelectorAll('[data-cx-startlist-category]'))node.hidden=node.dataset.cxStartlistCategory!==selected.category;
    for(const node of root.querySelectorAll('[data-cx-classification-content]'))node.hidden=node.dataset.cxClassificationContent!==selected.category;
    for(const node of root.querySelectorAll('[data-cx-context-category]'))node.classList.toggle('cx-schedule__row--active',node.dataset.cxContextCategory===selected.category);
    for(const node of root.querySelectorAll('[data-cx-general]'))node.hidden=node.dataset.cxGeneral!==selected.category;
    for(const node of root.querySelectorAll('[data-cx-classification],[data-cx-general-classification]')) {
      const active=(node.dataset.cxClassification||node.dataset.cxGeneralClassification)===selected.category;
      node.classList.toggle('res-stage-btn--active',active);
      if(active)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');
    }
    syncStickyNav();
    seo(race,model);
    revealFocus();
  };
  root.addEventListener('click',event=>{
    const map=event.target.closest('[data-cx-map-open]');
    if(map&&!event.defaultPrevented&&!event.button&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey) {
      event.preventDefault();window.openAssetModal(map.href,t('assets.map'));return;
    }
    // «Ver» de una emisión embebible: modal de TV con la categoría y su fecha;
    // las comunes llevan la fecha de la prueba cuando es de un solo día.
    if(cxOpenTvEmbed(event,link=>{
      const category=categories.find(c=>c.category===link.dataset.tvCategory);
      return {race,category:category?.category,dateKey:category?cxCategoryDate(race,category):multiDate?'':categories.length?cxCategoryDate(race,categories[0]):race.dateKey};
    }))return;
    const button=event.target.closest('[data-cx-tv-filter]');
    if(button) {
      const section=button.closest('.cx-media-section'),all=button.dataset.cxTvFilter==='mine';
      section.querySelectorAll('[data-cx-regional-hidden]').forEach(node=>node.hidden=!all);
      section.querySelector('[data-cx-no-region]')?.toggleAttribute('hidden',all);
      button.dataset.cxTvFilter=all?'all':'mine';button.textContent=t(all?'tv.filterMine':'tv.filterAll');button.setAttribute('aria-pressed',String(all));return;
    }
    const link=event.target.closest('a[href]');
    if(!link||event.defaultPrevented||event.button>0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.hasAttribute('download')||link.target&&link.target!=='_self')return;
    const url=new URL(link.href,location.href),targetRoute=cxRacePageLocation(url.pathname,url.search);
    if(url.origin!==location.origin||targetRoute.slug!==(lang==='en'?(race.slugEn||race.slug):race.slug))return;
    event.preventDefault();
    if(url.href!==location.href)history.pushState(null,'',url.pathname+url.search+url.hash);
    selectSection();
    // Al cambiar de sección o clasificación, la página sube como máximo hasta
    // donde se fija la barra de secciones y categorías: las barras fijas no se
    // mueven y el contenido empieza justo bajo ellas.
    limitScrollToStickyStart(stickyNav);
  });
  window.addEventListener('popstate',selectSection);
  window.addEventListener('hashchange',selectSection);
  selectSection();
  // Página generada con una vista (?view=) distinta de su sección: el script
  // en línea (tools/site/prerender-cx.mjs) dejó, si la sección de la vista no
  // venía en el HTML, un marcador de carga hasta pintarla.
  root.querySelector('[data-cx-view-loading]')?.remove();
  mountCxWeather(root,race,categories,lang);
  }
}catch(error){root.innerHTML=`<div class="race-header cx-race-header"><h1 class="race-header__name">${t('cx.title')}</h1><p role="alert">${esc(error.message)}</p><div class="cx-race-actions"><a href="${lang==='en'?'/en/cyclocross/':'/ciclocross/'}">${t('cx.back')}</a><button type="button" class="tv-filter-btn" data-cx-retry>${t('cx.retry')}</button></div></div>`;root.querySelector('[data-cx-retry]').onclick=()=>location.reload();}

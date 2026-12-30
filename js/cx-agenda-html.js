// ─────────────────────────────────────────────────────────────────
//  AGENDA Y TORNEO CX — tarjetas de carrera y página de torneo, sin DOM
//  Lo usan js/ciclocross.js (agenda, home de Ciclocross y torneo) y el paso de
//  build que escribe /ciclocross/torneos/<slug>/ y /en/cyclocross/series/<slug>/
//  (tools/site/prerender-cx.mjs).
//
//  Lo que en la tarjeta depende del momento y de la región (estado de cada
//  categoría con horario, insignias de TV, resumen y dorsales, marca de hoy) se
//  escribe con `dynamic: true`; con `dynamic: false` queda vacío y refreshTiming()
//  de js/ciclocross.js lo llena en su sitio. La huella de la lista del torneo
//  (js/html-fingerprint.js) es la de esa versión, que no depende de la hora, la
//  zona ni la región.
// ─────────────────────────────────────────────────────────────────

import {cxRaceLevel} from './race-filters.js';
import {waitingResultsHtml,resultsTrophyHtml,startlistIconHtml,tvIconHtml,rewindIconHtml,tvStatusChipHtml} from './services/race-presentation.js';
import {cxLogoHtml} from './components/cx-logo.js';
import {raceCardHtml,overviewButtonHtml} from './components/race-card.js';
import {SEP} from './shared/html.js';
import {raceDateRangeText,formatDateLabel,seoShortMonth} from './shared/dates.js';
import {countryFlag} from './shared/countries.js';
import {filterBroadcastsByRegion} from './shared/broadcast-region.js';
import {categoryBadge} from './shared/uci-category.js';
import {buildRaceHeader,raceLayoutHtml} from './shared/race-header.js';
import {t,getLang,getLocale} from './i18n.js';
import {cxListedInAgenda,CX_SPANISH_AUDIENCE} from './services/cx-data.js';
import {cxEsc as esc,cxMonthDays,cxCategories,cxColor,cxRaceName,cxVenueLabel,cxRaceUrl,cxTournamentUrl,cxTournamentPageUrl,cxRacePageUrl,cxAgendaTv,CX_TV_STATUS_CHIPS,cxAgendaVideo,cxAgendaStartlistCategory,cxCategoryCardState,cxCategoryOpensStartlist,cxUsesCategoryBadges,cxTime,cxClassLabel,cxRoundBadge,cxRoundLabel,cxRacePlaceholder,cxPlaceholderMessage} from './cx/presentation.js';
import {cxCategoryTiming} from './cx/timing.js';
import {CX_CATEGORIES} from './cx/editor-logic.js';
import {cxTvEmbedAttrs} from './cx/tv-modal.js';
import {logoPlaceholderHtml} from './components/logo-placeholder.js';

// Estado vacío con la presentación de Hoy en Carretera (icono + texto).
export const CX_EMPTY_ICON_HTML='<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-0.15em"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-0.15em"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>';
const cxEmptyStateHtml=()=>`<div class="empty-state"><div class="empty-state__icon">${CX_EMPTY_ICON_HTML}</div><div class="empty-state__text">${esc(t('cx.noRaces'))}</div></div>`;

function cellMeta(race,c) {
  const lang=getLang(),phase=cxCategoryCardState(race,c),results=phase==='results';
  const value=phase==='cancelled'?t('stage.cancelled'):results?t('cx.result'):phase==='awaiting'?t('cx.pendingShort'):(cxTime(c.startTimeUtc,getLocale())||'');
  return {results,href:results?cxRacePageUrl(race,lang,'results',c.category):cxRaceUrl(race,lang,c.category),label:`${t(`cx.category.${c.category}`)}: ${phase==='time'&&!c.startTimeUtc?t('stage.noSchedule'):value}`};
}
// Destino de la caja de categoría con horarios: sus dorsales mientras la
// categoría muestra la hora y tiene lista (cxCategoryOpensStartlist); si no,
// la categoría en la ficha. refreshTiming() de js/ciclocross.js lo actualiza.
export function cxCategoryBoxHref(race,c) {
  const lang=getLang();
  return cxCategoryOpensStartlist(race,c)?cxRacePageUrl(race,lang,'startlist',c.category):cxRaceUrl(race,lang,c.category);
}
// Segunda línea de la columna de categoría: hora (14 px SemiBold tabular),
// trofeo de resultados, espera o aspa de cancelada. Sin enlaces propios: la
// columna entera es un único enlace (cxCardCategoryCellModel).
function cxCellStateHtml(c,phase) {
  if(phase==='results')return resultsTrophyHtml;
  if(phase==='awaiting')return waitingResultsHtml(getLang(),'span');
  // Cancelada: aspa roja de trazo grueso, como la X del emblema de ciclocross.
  if(phase==='cancelled')return `<svg class="cx-category-cross" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${esc(t('stage.cancelled'))}"><path d="M0 0L100 100M100 0L0 100" vector-effect="non-scaling-stroke"/></svg>`;
  const time=cxTime(c.startTimeUtc,getLocale())||'';
  return `<span class="cx-category-hour"${time?'':` title="${esc(t('stage.noSchedule'))}"`}>${esc(time||'-')}</span>`;
}
// Badge de TV de la Agenda (cxAgendaTv), el de Hoy de carretera: chip del
// estado sin emisión (Sin TV, No TV España, Sin confirmar); o la hora de la
// primera emisión del día en la región del usuario, «En directo» con TV
// confirmada con hora desde que empieza hasta que concluyen todas las
// categorías, o «TV» sin hora. Enlaza a la última emisión ya iniciada, que se
// abre en el modal de TV cuando es embebible; sin emisión, «TV» sin enlace.
function tvBadgeHtml(race,date) {
  const all=race.cx_broadcasts||[],tv=cxAgendaTv(race,date,filterBroadcastsByRegion(all),all);
  if(!tv)return '';
  if(CX_TV_STATUS_CHIPS.has(tv.status))return tvStatusChipHtml(tv.status,esc(t(`tv.status.${tv.status}`)));
  if(!tv.row)return `<span class="badge badge--tv">${tvIconHtml} TV</span>`;
  const {row}=tv,label=tv.live?t('tv.live'):row.firstStartUtc?cxTime(row.firstStartUtc,getLocale()):'TV';
  return `<a class="badge badge--tv badge--tv-link${tv.live?' badge--tv--live':''}" href="${esc(row.url)}" target="_blank" rel="noopener" title="${esc(row.channel||'')}"${cxTvEmbedAttrs(row)}>${tvIconHtml} ${esc(label)}</a>`;
}
// Badge de resumen: vídeos de YouTube de la prueba, incluidas las emisiones
// que ya son vídeo; abre la vista de vídeos de la ficha. Solo en tarjetas que
// abren la ficha.
function summaryBadgeHtml(race,date,open) {
  if(!open||!cxAgendaVideo(race,date,race.cx_videos,filterBroadcastsByRegion(race.cx_broadcasts||[])))return '';
  return `<a class="badge badge--tv badge--tv-link badge--summary" href="${esc(cxRacePageUrl(race,getLang(),'videos'))}">${tvIconHtml}${rewindIconHtml} <span class="badge__text">${esc(t('cx.summary'))}</span></a>`;
}
export function cxCardBadgesHtml(race,date,open) {
  const startlist=open?cxAgendaStartlistCategory(race,date):null;
  return `${tvBadgeHtml(race,date)}${summaryBadgeHtml(race,date,open)}${startlist?`<a class="badge badge--startlist" href="${esc(cxRacePageUrl(race,getLang(),'startlist',startlist.category))}">${startlistIconHtml} <span class="badge__text">${esc(t('stage.startlistLabel'))}</span></a>`:''}`;
}

const localTodayKey=(at=new Date())=>`${at.getFullYear()}-${String(at.getMonth()+1).padStart(2,'0')}-${String(at.getDate()).padStart(2,'0')}`;

/**
 * Foco de estado en Hoy CX: resalta únicamente las mangas en marcha (en directo)
 * del día actual. Nunca resalta mangas futuras ni jornadas pasadas o futuras.
 */
export function cxCardFocusState(race,date,categories=cxCategories(race,date),{at=new Date(),todayKey=localTodayKey(at)}={}) {
  const live=new Set();
  if(!date||date!==todayKey)return {live};
  for(const c of categories) {
    if(cxCategoryTiming(race,c,at).displayState==='live')live.add(c.category);
  }
  return {live};
}

/**
 * Columna de categoría del programa de Hoy CX y Torneos: sigla arriba y hora,
 * trofeo, espera o aspa debajo, en un único enlace (resultados con trofeo; si
 * no, los dorsales con hora y lista o la categoría en la ficha). Solo la manga
 * en marcha hoy lleva `--focus` (únicamente color de acento).
 */
export function cxCardCategoryCellModel(race,c,{open=true,focus=null,at=new Date()}={}) {
  const lang=getLang(),phase=cxCategoryCardState(race,c,at),done=phase==='results';
  const isLive=phase==='time'&&Boolean(focus?.live?.has(c.category));
  const className=['cx-category-cell',done&&'cx-category-cell--done',phase==='cancelled'&&'cx-category-cell--cancelled',isLive&&'cx-category-cell--focus',isLive&&'cx-category-cell--live'].filter(Boolean).join(' ');
  const time=cxTime(c.startTimeUtc,getLocale())||'';
  const value=done?t('cx.result'):phase==='cancelled'?t('stage.cancelled'):phase==='awaiting'?t('cx.pendingShort'):(time||t('stage.noSchedule'));
  const label=`${t(`cx.category.${c.category}`)}: ${value}`;
  const inner=`<span class="cx-category-box">${c.category}</span><span class="cx-category-state">${cxCellStateHtml(c,phase)}</span>`;
  const href=done?cxRacePageUrl(race,lang,'results',c.category):cxCategoryBoxHref(race,c);
  return {
    className,
    html:open
      ?`<a class="cx-category-link" href="${esc(href)}" aria-label="${esc(label)}" title="${esc(label)}">${inner}</a>`
      :`<span class="cx-category-link" title="${esc(label)}">${inner}</span>`,
  };
}

/**
 * Entradas de la tarjeta para refreshTiming(): `badges:<carrera>:<día>` →
 * [carrera, día, abierta] y, sin badges de categoría, `<carrera>:<categoría>:<día>`
 * → [carrera, categoría, día, abierta].
 */
export function cxAgendaCardEntries(race,date) {
  const open=!cxRacePlaceholder(race),entries=[[`badges:${race.id}:${date}`,[race,date,open]]];
  if(!cxUsesCategoryBadges(race,date))for(const c of cxCategories(race,date))entries.push([`${race.id}:${c.category}:${date}`,[race,c,date,open]]);
  return entries;
}

/**
 * Tarjeta de la carrera en el día `date`. `rounds`: rondas de la temporada
 * (cxSeasonRounds); `inTournament`: página de torneo (sin el torneo en la
 * tarjeta); `dynamic`: con el estado de las categorías con horario y las
 * insignias (si no, vacíos para refreshTiming()).
 */
export function cxAgendaCardHtml(race,date,{rounds=null,inTournament=false,dynamic=true,todayKey=null}={}) {
  const lang=getLang(),url=cxRaceUrl(race,lang),color=cxColor(race);
  // Sin documento, horarios, inscritos ni clasificaciones, la ficha no tiene
  // nada que mostrar: card placeholder de Hoy, no enlaza a la carrera ni a sus
  // categorías y abre el aviso de información (tooltip/modal).
  const placeholder=cxRacePlaceholder(race),open=!placeholder;
  // La card (nombre y toque en cualquier zona) abre siempre la jornada
  // (Programa), también con resultados; las categorías y las insignias
  // conservan su destino.
  const jornada=cxRacePageUrl(race,lang,'programme');
  const href=open?`<a href="${esc(jornada)}">`:'<span>',hrefEnd=open?'</a>':'</span>';
  const categories=cxCategories(race,date),badges=cxUsesCategoryBadges(race,date);
  const tournament=race.cx_tournaments,tournamentUrl=tournament&&!inTournament?cxTournamentUrl(tournament,lang):null;
  // Acceso al torneo junto a la categoría, el mismo botón que las competiciones
  // de Hoy en Carretera: abre la página del torneo, que solo muestra la sección
  // General cuando el torneo tiene clasificación.
  const menu=tournamentUrl?overviewButtonHtml(esc(tournamentUrl),esc(cxRaceName(tournament,lang))):'';
  // Número de manga en negrita (Hoy y página de torneo); el torneo, también en negrita, solo en Hoy:
  // la tarjeta de la página de torneo no lo muestra.
  const round=cxRoundBadge(rounds?.get(race.id),true);
  const sep='<span class="race-card__sep">·</span>';
  // Torneo y sede en su propio elemento para recortarse con puntos suspensivos.
  const metaText=(text,venue=false,strong=false)=>`<span class="cx-card-meta-text${venue?' cx-card-meta-text--venue':''}${strong?' cx-card-meta-text--tournament':''}">${esc(text)}</span>`;
  // Cada dato tras el primero lleva su separador dentro: si no cabe, la línea
  // lo deja fuera entero (primero la sede, después la manga; ciclocross.css).
  const venueLabel=cxVenueLabel(race,lang);
  const meta=[[tournamentUrl?metaText(cxRaceName(tournament,lang),false,true):'','tournament'],[round,'round'],[venueLabel?metaText(venueLabel,true):'','venue']]
    .filter(([html])=>html)
    .map(([html,kind],i)=>i?`<span class="cx-card-meta-part cx-card-meta-part--${kind}">${sep}${html}</span>`:html).join('');
  // Datos del aviso placeholder (mismo banner/tooltip que Hoy en Carretera).
  // Día y mes abreviado con tablas fijas, igual que toLocaleDateString.
  const shortDate=`${Number(date.slice(8))} ${seoShortMonth(Number(date.slice(5,7))-1,lang==='en'?'en':'es')}`;
  const phData=placeholder?` data-ph-tooltip="${esc(cxPlaceholderMessage(race))}" data-ph-name="${esc(cxRaceName(race,lang))}" data-ph-flag="${esc(countryFlag(race.countryCode))}" data-ph-sub="${esc([cxClassLabel(race.class,lang),shortDate].join(' · '))}"`:'';
  const at=new Date();
  const focus=dynamic&&!badges?cxCardFocusState(race,date,categories,{at,todayKey:todayKey??localTodayKey(at)}):null;
  const categoriesHtml=categories.length?`<div class="race-card__meta cx-category-times" style="--cx-category-count:${categories.length}" aria-label="${t('cx.categories')}">${categories.map(c=>{
    const catName=t(`cx.category.${c.category}`);
    if(badges) {
      const {href:catHref,label}=cellMeta(race,c);
      const inner=`<span class="cx-category-box">${c.category}</span>`;
      const content=open
        ?`<a class="cx-category-link" href="${esc(catHref)}" aria-label="${esc(label)}" title="${esc(label)}">${inner}</a>`
        :`<span class="cx-category-link" title="${esc(label)}">${inner}</span>`;
      return `<span class="cx-category-cell">${content}</span>`;
    }
    const key=`${race.id}:${c.category}:${date}`;
    if(dynamic||!open) {
      const cell=cxCardCategoryCellModel(race,c,{open,focus,at});
      return `<span class="${cell.className}"${open?` data-cx-timing="${esc(key)}"`:''}>${cell.html}</span>`;
    }
    // Versión neutra determinista para la huella de prerender (refreshTiming la hidrata).
    return `<span class="cx-category-cell" data-cx-timing="${esc(key)}"><a class="cx-category-link" href="${esc(cxRaceUrl(race,lang,c.category))}" aria-label="${esc(catName)}" title="${esc(catName)}"><span class="cx-category-box">${c.category}</span><span class="cx-category-state"></span></a></span>`;
  }).join('')}</div>`:'';
  // Logo con el de su torneo de respaldo; sin ninguno, el hueco se oculta.
  // Sin logo (o si ninguno carga), el hueco de la marca; los Nacionales
  // quedan solo con la bandera.
  const national=race.class==='CN';
  const logo=cxLogoHtml(race,tournament,{onUnavailable:national
    ?"this.closest('.race-card__logo').classList.add('race-card__logo--without-logo')"
    :"var s=document.createElement('span');s.className='race-logo-img logo-ph';s.setAttribute('aria-hidden','true');this.replaceWith(s)"})
    ||(national?'':logoPlaceholderHtml('race-logo-img'));
  // Estructura común de components/race-card.js: logo 36x36 y bandera en línea
  // junto al nombre (en Nacionales sin logo, la bandera 28x21 ocupa el hueco izquierdo).
  const flagHtml=countryFlag(race.countryCode,{outline:true});
  const flagInLogo=national&&!logo;
  const inner=raceCardHtml({
    logo:`<div class="race-card__logo${logo?'':' race-card__logo--without-logo'}"><span data-cx-logo-race="${esc(race.id)}">${logo}</span>${flagInLogo?`<span>${flagHtml}</span>`:''}</div>`,
    name:`${href}${esc(cxRaceName(race,lang))}${hrefEnd}${flagInLogo||!flagHtml?'':`<span class="race-card__inline-flag">${flagHtml}</span>`}<span class="race-card__name-cat">${categoryBadge(cxClassLabel(race.class,lang))}</span>${menu}`,
    sub:meta,
    badges:`<span class="cx-card-badges" data-cx-badges="${esc(`${race.id}:${date}`)}">${dynamic?cxCardBadgesHtml(race,date,open):''}</span>`,
    metaBlock:categoriesHtml,
  });
  return `<article class="race-card race-card--cx${placeholder?' race-card--placeholder':''}" data-level="${cxRaceLevel(race)}" ${color?`style="--card-color:${color}"`:''}${open?` data-href="${esc(jornada)}"`:''}${phData}>${inner}${open?'':`<a class="race-card__seo-link" href="${esc(url)}">${esc(cxRaceName(race,lang))}</a>`}</article>`;
}

/**
 * Día de la lista del torneo. `todayKey`: día local de hoy, con su marca
 * (null sin marca: la pone refreshTiming()).
 */
function cxAgendaDayHtml(day,{todayKey=null,...card}={}) {
  // La etiqueta del día replica a las apps (formatDateLabel): texto plano
  // "Miércoles, 8 de abril", sin círculo con el número ni año.
  return `<section class="cal-day cx-agenda-day${day.date===todayKey?' cal-day--today':''}" data-date="${day.date}"><h3 class="cal-day__head cx-day-label">${esc(formatDateLabel(day.date))}</h3><div class="cal-day__races cx-day-races">${day.races.map(r=>cxAgendaCardHtml(r,day.date,{...card,todayKey,inTournament:true})).join('')}</div></section>`;
}

// ── Página de torneo ──────────────────────────────────────────────
// Categorías con general configurada: con alguna, la página lleva las
// secciones Carreras y General.
export const cxTournamentStandingCategories=tournament=>CX_CATEGORIES.filter(code=>tournament.pointsScheme?.categories?.[code]);

/**
 * Esqueleto de la página de torneo, en el marco de columnas de carretera
 * (raceLayoutHtml): cabecera con sus datos a todo el ancho, lista de pruebas
 * en la columna lateral y secciones (ocultas hasta saber si hay generales; `standingsVisible` las
 * muestra), aviso de error, lista y general en la principal. `list`, `facts` y
 * `races`: contenido de la lista, de los datos de la cabecera y de la lista
 * lateral ({ inner, prerendered }), vacíos por defecto; los tres salen de las
 * pruebas del torneo y se llenan a la vez.
 */
export function cxTournamentSkeletonHtml(tournament,{standingsVisible=false,list={inner:''},facts={inner:''},races={inner:''}}={}) {
  const lang=getLang(),name=cxRaceName(tournament,lang);
  const slot=slotValue=>slotValue.prerendered?` data-prerendered="${slotValue.prerendered}"`:'';
  const hasStandings=cxTournamentStandingCategories(tournament).length>0;
  const heading=buildRaceHeader({race:{...tournament,name,nameEn:name},hideFlag:!tournament.countryCode,nameHref:'',facts:`<div class="race-header__facts" data-cx-tournament-facts${slot(facts)}>${facts.inner}</div>`});
  // Secciones del torneo, como las de la ficha de carrera: Carreras y, cuando
  // hay generales publicadas, General.
  const sectionNavHtml=hasStandings?`<div class="res-tabs-bar cx-section-nav" data-cx-tournament-sections${standingsVisible?'':' hidden'}><nav class="res-tabs" aria-label="${esc(name)}"><div class="res-tabs__scroll"><div class="res-tabs__inner">${[['races',t('cx.races')],['general',t('cx.general')]].map(([key,label])=>`<a class="res-tab" data-cx-tournament-section="${key}" href="${esc(cxTournamentPageUrl(tournament,lang,key))}">${esc(label)}</a>`).join('')}</div></div></nav></div><div data-cx-general-nav hidden></div>`:'';
  // Lista de pruebas de la columna lateral (desde 1360 px), con la fila de la
  // general al final cuando hay generales publicadas.
  const generalRow=hasStandings?`<div class="stage-list__gc" data-cx-tournament-general${standingsVisible?'':' hidden'}><a class="stage-list__all" data-cx-tournament-link="general" href="${esc(cxTournamentPageUrl(tournament,lang,'general'))}">${esc(t('cx.standings'))}</a></div>`:'';
  const raceNav=`<nav class="stage-list cx-tournament-nav" aria-label="${esc(t('cx.roundList'))}"><ol data-cx-tournament-races${slot(races)}>${races.inner}</ol>${generalRow}</nav>`;
  return raceLayoutHtml({headerHtml:heading,sideHtml:raceNav,mainHtml:`<div class="cx-agenda-sticky">${sectionNavHtml}</div><p id="cxAgendaError" role="alert"></p><div id="cxAgendaList"${slot(list)}>${list.inner}</div><div class="cx-tournament-standings" id="cxStandings" hidden></div>`});
}

/**
 * Pruebas del torneo en la temporada (`rows`: cxSeasonRows): las propias sin
 * cancelar, las visibles en el idioma y sus días en los meses de la temporada.
 */
export function cxTournamentDays(tournamentId,rows,months) {
  const lang=getLang();
  const ownRows=rows.filter(race=>race.tournamentId===tournamentId&&!race.isCancelled);
  const tournamentRows=ownRows.filter(race=>cxListedInAgenda(race,lang));
  return {ownRows,tournamentRows,days:months.flatMap(key=>cxMonthDays(tournamentRows,key))};
}

/** Contenido de la lista del torneo: aviso de torneo solo nacional en inglés, estado vacío o los días. */
export function cxTournamentListHtml(tournament,{ownRows,tournamentRows,days},card={}) {
  // Torneo solo nacional en inglés: aviso con enlace a la versión en castellano.
  if(ownRows.length&&!tournamentRows.length)return `<div class="empty-state"><div class="empty-state__text"><strong>${esc(CX_SPANISH_AUDIENCE.title)}</strong><br>${esc(CX_SPANISH_AUDIENCE.text)}</div><a class="btn btn--ghost" href="${esc(cxTournamentUrl(tournament,'es'))}">${esc(CX_SPANISH_AUDIENCE.link)}</a></div>`;
  if(!days.length)return cxEmptyStateHtml();
  return `<section class="cx-tournament-list">${days.map(day=>cxAgendaDayHtml(day,card)).join('')}</section>`;
}

// Pruebas del torneo en el orden de la lista: una vez cada una, en su primer día.
const cxTournamentRaces=({days})=>[...new Map(days.flatMap(day=>day.races.map(race=>[race.id,race]))).values()];

/** Datos de la cabecera del torneo (solo desde 1360 px): número de pruebas y fechas (la categoría varía entre pruebas). */
export function cxTournamentFactsHtml(tournamentList) {
  const lang=getLang(),races=cxTournamentRaces(tournamentList);
  if(!races.length)return '';
  const keys=tournamentList.days.map(day=>day.date),ends=races.map(race=>race.endDateKey||race.dateKey).filter(Boolean);
  const last=[keys[keys.length-1],...ends].sort().pop();
  return [t(races.length===1?'cx.raceCountOne':'cx.raceCount',{n:races.length}),raceDateRangeText(keys[0],last,lang)].filter(Boolean).map(line=>`<span class="race-header__fact">${esc(line)}</span>`).join('');
}

/** Filas de la lista de pruebas de la columna lateral: número de prueba y nombre con la sede. */
export function cxTournamentRacesHtml(tournamentList,{rounds=null}={}) {
  const lang=getLang();
  return cxTournamentRaces(tournamentList).map(race=>{
    const number=cxRoundLabel(rounds?.get(race.id))?.text,venue=cxVenueLabel(race,lang);
    return `<li><a class="stage-list__item" href="${esc(cxRaceUrl(race,lang))}">${number?`<span class="stage-list__n">${esc(number)}</span>`:''}<span class="stage-list__route">${[cxRaceName(race,lang),venue].filter(Boolean).map(esc).join(SEP)}</span></a></li>`;
  }).join('');
}

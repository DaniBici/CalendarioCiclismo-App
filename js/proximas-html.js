// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — HTML común de la página de próximas carreras, sin DOM
//  Estructura de franjas, días, tarjetas, filas y botones, igual en ciclocross
//  (js/proximas-cx.js) y en carretera (js/proximas-road.js): cada disciplina
//  aporta un adaptador que dice cómo se llama una prueba, dónde está su ficha,
//  cuál es su logo y qué materiales tiene.
//
//  `dynamic: false` deja vacío lo que depende del día (cuenta atrás, «hoy»):
//  js/proximas.js lo completa y lo renueva en el navegador.
// ─────────────────────────────────────────────────────────────────
import {startlistIconHtml,tvIconHtml,resultsTrophyHtml} from './services/race-presentation.js';
import {t,getLocale} from './i18n.js';
import {dayDiff} from './services/proximas.js';

export const esc=value=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const SEP=' <span class="sep" aria-hidden="true">·</span> ';
const icon=body=>`<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:-0.15em">${body}</svg>`;
// Iconos de los materiales: los de dorsales, TV y resultados son los de Hoy.
const MATERIAL_ICONS={
  list:startlistIconHtml,
  schedule:icon('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  guide:icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
  map:icon('<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>'),
  route:icon('<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>'),
  profile:icon('<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>'),
  tv:tvIconHtml,
  videos:icon('<rect x="1" y="5" width="15" height="14" rx="2"/><path d="M23 7l-7 5 7 5z"/>'),
  results:resultsTrophyHtml,
  startOrder:icon('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M12 5V3"/><path d="M10 2h4"/>'),
};

/** Campeonatos agrupados desplegados (id del grupo): sobreviven a repintar la página. */
export const openGroups=new Set();
const CHEVRON='<svg class="prox-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18"/></svg>';
const groupPanelId=race=>`prox-g-${String(race.id).replace(/[^a-zA-Z0-9]+/g,'-')}`;
/** Nombre del grupo como botón que despliega sus pruebas, igual que en Temporada. */
const groupToggle=(race,label)=>{const open=openGroups.has(race.id);return `<button type="button" class="prox-toggle" data-prox-group="${esc(race.id)}" aria-expanded="${open}" aria-controls="${groupPanelId(race)}"><span class="prox-toggle__text">${esc(label)}</span>${CHEVRON}</button>`;};
/** Pruebas del grupo, una fila cada una con su nombre sin el del campeonato («CRI femenina»). */
const groupPanel=(race,adapter,ctx)=>`<div class="prox-group__races" id="${groupPanelId(race)}"${openGroups.has(race.id)?'':' hidden'}>${race.members.map(member=>rowHtml(member,adapter,{...ctx,label:adapter.eventName(member,race)})).join('')}</div>`;

const capitalize=text=>text.charAt(0).toUpperCase()+text.slice(1);
const dateOf=key=>new Date(`${key}T12:00:00`);
const weekdayDay=key=>capitalize(dateOf(key).toLocaleDateString(getLocale(),{weekday:'long',day:'numeric'}));
const shortDate=key=>capitalize(dateOf(key).toLocaleDateString(getLocale(),{weekday:'short',day:'numeric',month:'short'}).replace(/[.,]/g,''));
/** «Sábado 20 dic» (en inglés, «Saturday, Dec 20»): con mes, porque la destacada puede estar a semanas. */
const shortDateLong=key=>capitalize(dateOf(key).toLocaleDateString(getLocale(),{weekday:'long',day:'numeric',month:'short'}).replace(/[.,]/g,''));
const monthShort=key=>dateOf(key).toLocaleDateString(getLocale(),{month:'short'}).replace(/\./g,'');
/** «11 y 12 dic» (dos días), «29–31 ene» o «29 ene–2 feb»; vacío con un solo día. */
export function spanText(start,end) {
  if(start===end)return '';
  const [from,to]=[Number(start.slice(8)),Number(end.slice(8))];
  if(start.slice(0,7)!==end.slice(0,7))return `${from} ${monthShort(start)}–${to} ${monthShort(end)}`;
  return dayDiff(start,end)===1?`${from} ${t('next.and')} ${to} ${monthShort(end)}`:`${from}–${to} ${monthShort(end)}`;
}
/** Fecha de una fila: «Dom 20 dic» o «29–31 ene». */
const NBSP='\u00A0',ZWSP='\u200B';
const rowDate=(start,end)=>{
  if(start===end)return shortDate(start).replace(/ /g,NBSP);
  const [from,to]=[Number(start.slice(8)),Number(end.slice(8))];
  if(start.slice(0,7)===end.slice(0,7))return `${from}–${to}${NBSP}${monthShort(end)}`;
  // Un rango que cruza de mes lleva los dos («30 oct–8 nov») y, si no cabe en la columna, salta de línea tras el guion.
  return `${from}${NBSP}${monthShort(start)}–${ZWSP}${to}${NBSP}${monthShort(end)}`;
};
/** En móvil, sin el mes: «Dom. 20» (en inglés «Sun 20»); un rango se queda como está. */
const rowDateShort=(start,end)=>{
  if(start!==end)return rowDate(start,end);
  const weekday=capitalize(dateOf(start).toLocaleDateString(getLocale(),{weekday:'short'}).replace(/[.,]/g,''));
  return `${weekday}${/^es/.test(getLocale())?'.':''} ${Number(start.slice(8))}`;
};
/** Cuenta atrás relativa a hoy («Mañana», «Pasado mañana», «En 3 días», «Hace 1 día»). */
function whenText(dateKey,todayKey) {
  const diff=dayDiff(todayKey,dateKey);
  if(diff===0)return t('next.today');
  if(diff===1)return t('next.tomorrow');
  if(diff===2)return t('next.dayAfterTomorrow');
  if(diff===-1)return t('next.agoDay');
  return diff>0?t('next.inDays',{n:diff}):t('next.agoDays',{n:-diff});
}

/** Prueba de varios días ya en marcha (desde su segundo día): la cabecera sigue siendo «Hoy». */
function isUnderway(race,adapter,todayKey) {
  return adapter.span(race).start<todayKey;
}

/** Parte de la línea de datos: `html` ya escapado. */
const part=({html,cls=''})=>`<span class="cx-card-meta-text${cls?` ${cls}`:''}">${html}</span>`;

/**
 * Adaptador de una disciplina:
 *  span(race)          {start, end}
 *  name(race), url(race), badge(race)
 *  cardLogo(race)      logo de la tarjeta (o la bandera 28×21 en campeonatos sin logo)
 *  cardFlag(race)      (opcional) bandera pequeña en línea junto al nombre (vacía si hace de logo)
 *  rowLogo(race)       logo o bandera a tamaño de logo
 *  subParts(race,{underway,date,span,todayKey}) [{html, cls}] de la línea de datos de la tarjeta (`date`: día de «Esta semana» bajo el que va); `span:false`
 *                      omite el rango de días, que ya lleva la cabecera de la destacada
 *  flagBesideBadge     (opcional) la bandera va junto al badge, en la línea del nombre
 *  rowPlace(race)      sede de una fila, en HTML ya escapado (en ciclocross, con la manga «(6/8)» tras el torneo)
 *  rowFlag(race)       bandera pequeña al final de la línea de una fila
 *  eventName(member,group) (opcional, solo si hay grupos) prueba de un campeonato agrupado sin el nombre del campeonato
 *  materials(race)     [{key, href, label}] en el orden de la página
 *  resultsHref(race)
 *  resultsLabel(race)  (opcional) texto del trofeo de una prueba en marcha; si falta, «Resultados»
 *  hasResults(race)    (opcional) resultados publicados; si falta, `race.hasResults`
 *  hasPage(race)       (opcional) la prueba tiene ficha propia; si falta, que tenga enlace (`url`)
 *  nationalLabel(n)    texto de la línea de pruebas agrupadas
 *  dayUrl(date)        Hoy en ese día (enlace del recuento de pruebas agrupadas)
 */
const nameHtml=(href,label)=>href?`<a href="${esc(href)}">${esc(label)}</a>`:`<span class="prox-name-static">${esc(label)}</span>`;
const phAttrs=(race,adapter,todayKey)=>{
  const {start}=adapter.span(race);
  const msg=todayKey&&start>todayKey?t('stage.noExtraInfoSoon'):t('stage.noExtraInfo');
  return ` data-ph-tooltip="${esc(msg)}" data-ph-name="${esc(adapter.name(race))}"`;
};
// El Libro de ruta es un documento propio (PDF de assets): en escritorio se abre en el visor modal de
// js/shared/asset-viewer.js (`data-asset-viewer`); en móvil y con tecla modificadora, el enlace normal en pestaña nueva.
const viewerAttrs=m=>m.key==='guide'&&/^https:\/\/assets\.calendariociclismo\.app\//.test(m.href||'')?' data-asset-viewer target="_blank" rel="noopener"':'';
const cardMatHtml=m=>m.href
  ?`<a class="badge badge--asset prox-mat" data-k="${m.key}" href="${esc(m.href)}"${viewerAttrs(m)}>${MATERIAL_ICONS[m.key]}<span>${esc(m.label)}</span></a>`
  :`<span class="badge badge--asset prox-mat prox-mat--static" data-k="${m.key}">${MATERIAL_ICONS[m.key]}<span>${esc(m.label)}</span></span>`;
const rowMatHtml=m=>m.href
  ?`<a class="prox-rowmat" data-k="${m.key}" href="${esc(m.href)}"${viewerAttrs(m)} title="${esc(m.label)}" aria-label="${esc(m.label)}">${MATERIAL_ICONS[m.key]}</a>`
  :`<span class="prox-rowmat prox-rowmat--static" data-k="${m.key}" title="${esc(m.label)}" aria-label="${esc(m.label)}">${MATERIAL_ICONS[m.key]}</span>`;

function cardHtml(race,adapter,{when='',todayKey='',underway=false,date='',span=true}={}) {
  const parts=adapter.subParts(race,{underway,date,span,todayKey}).map(part);
  if(when)parts.push(part({html:`<span class="prox-when" data-prox-when="${esc(adapter.span(race).start)}">${esc(when)}</span>`}));
  const group=!!race.isGroup;
  // «Resultados» como icono hacia su página de resultados (sin contenido): con la prueba en marcha y ficha abierta, o si ya
  // tiene resultados publicados (`hasResults`, de roadWithResults en services/proximas-road.js). El enlace a la lista de
  // inscritos de una prueba sin jornadas no es ficha: su página de resultados no existe.
  const results=adapter.resultsHref(race);
  const hasPage=adapter.hasPage?adapter.hasPage(race):!!adapter.url(race);
  const extra=!group&&results&&((adapter.hasResults?adapter.hasResults(race):race.hasResults)||(underway&&hasPage))?[{key:'results',href:results,label:adapter.resultsLabel?adapter.resultsLabel(race):t('next.mat.results')}]:[];
  const materials=group?[]:[...adapter.materials(race),...extra];
  const url=group?null:adapter.url(race);
  const inlineFlag=adapter.cardFlag?adapter.cardFlag(race):'';
  return `<article class="race-card race-card--cx race-card--next${group?' race-card--group':''}${url?' race-card--link':''}"${url||group?'':phAttrs(race,adapter,todayKey)}>
    ${url?`<a class="race-card__cover" href="${esc(url)}" tabindex="-1" aria-hidden="true" aria-label="${esc(adapter.name(race))}"></a>`:''}
    <div class="race-card__logo">${adapter.cardLogo(race)}</div>
    <div class="race-card__main">
      <div class="race-card__name">${group?groupToggle(race,adapter.name(race)):nameHtml(url,adapter.name(race))}${inlineFlag?`<span class="race-card__inline-flag">${inlineFlag}</span>`:''}<span class="race-card__name-cat">${adapter.badge(race)}</span></div>
      <div class="race-card__sub">${parts.join(SEP)}</div>
    </div>
    ${materials.length?`<div class="prox-materials">${materials.map(cardMatHtml).join('')}</div>`:''}
    ${group?groupPanel(race,adapter,{todayKey,dynamic:false}):''}
  </article>`;
}
const proximasCardHtml=cardHtml;

/** Línea compacta de pruebas agrupadas (nacionales o campeonatos sobrantes). */
function groupedHtml(items,date,adapter,{todayKey}) {
  if(!items?.length)return '';
  const dayHref=esc(adapter.dayUrl(date));
  return `<div class="prox-more"><a class="prox-more__count" href="${dayHref}">${esc(adapter.nationalLabel(items.length,items))}</a>${SEP}${items.map(race=>{const href=race.isGroup?dayHref:adapter.url(race);return href?`<span class="prox-more__item"><a href="${esc(href)}">${esc(adapter.name(race))}</a></span>`:`<span class="prox-more__item"${phAttrs(race,adapter,todayKey)}>${esc(adapter.name(race))}</span>`;}).join(' ')} <a class="prox-more__more" href="${dayHref}" aria-label="${esc(t('next.seeDayInToday'))}" hidden>…</a></div>`;
}

/** Día de «Esta semana» / «Próxima cita»: bloque individual con cabecera y tarjeta. */
function slotHtml(race,adapter,{date,isToday,isFirst,showDesktopHdr,underwayLabel=false},{todayKey,dynamic}) {
  const strong=isToday?t('next.today'):weekdayDay(date);
  const sub=isToday?weekdayDay(date):(dynamic?whenText(date,todayKey):'');
  const underway=!!dynamic&&isUnderway(race,adapter,todayKey);
  const card=cardHtml(race,adapter,{when:underway&&underwayLabel!==false?t('next.underway'):'',underway,todayKey,date});
  return `<div class="prox-slot${isToday?' prox-day--today':''}${isFirst?' prox-slot--first':' prox-slot--cont'}${showDesktopHdr?'':' prox-slot--hdr-spacer'}" data-date="${date}">
    <div class="prox-day__hdr"${showDesktopHdr?'':' aria-hidden="true"'}><strong>${esc(strong)}</strong>${sub?`${SEP}<span data-prox-when="${date}">${esc(sub)}</span>`:''}</div>
    ${card}
  </div>`;
}

/** Rejilla continua de 2 columnas en «Esta semana»: los días fluyen en pares
 *  rellenando huecos vacíos con la primera prueba del día siguiente, con
 *  cabeceras alineadas y la misma altura por fila (en móvil se ocultan las
 *  cabeceras repetidas del mismo día). */
function weekGridHtml(days,adapter,{todayKey,dynamic}) {
  const parts=[];
  let col=0;
  for(const day of days) {
    const isToday=dynamic&&day.date===todayKey;
    const strong=isToday?t('next.today'):weekdayDay(day.date);
    const sub=isToday?weekdayDay(day.date):(dynamic?whenText(day.date,todayKey):'');
    // Cada prueba enlaza a la suya si tiene ficha abierta; el recuento y el «…», a ese día en Hoy. Cada nombre es una pieza
    // que no se parte y la línea muestra dos líneas: lo que no cabe lo oculta js/prox-more-fit.js y deja el «…» (css/proximas.css).
    const grouped=groupedHtml(day.national,day.date,adapter,{todayKey});
    if(!day.cards.length) {
      if(grouped) {
        parts.push(`<div class="prox-day${isToday?' prox-day--today':''}" data-date="${day.date}">
    <div class="prox-day__hdr"><strong>${esc(strong)}</strong>${sub?`${SEP}<span data-prox-when="${day.date}">${esc(sub)}</span>`:''}</div>
    ${grouped}
  </div>`);
        col=0;
      }
      continue;
    }
    day.cards.forEach((race,idx)=>{
      const isFirst=idx===0;
      const showDesktopHdr=isFirst||col===0;
      parts.push(slotHtml(race,adapter,{date:day.date,isToday,isFirst,showDesktopHdr,underwayLabel:adapter.underwayLabel},{todayKey,dynamic}));
      col=(col+1)%2;
    });
    if(grouped) {
      parts.push(`<div class="prox-slot-grouped" data-date="${day.date}">${grouped}</div>`);
      col=0;
    }
  }
  return `<div class="prox-week-grid">${parts.join('')}</div>`;
}

/** Fecha de la cabecera de la destacada: «Sábado 20 dic» (un día) o «29–31 ene» (varios), como la de las filas. */
const featureDate=(start,end)=>start===end?shortDateLong(start):spanText(start,end);
/**
 * Fechas de la destacada: las de la primera prueba y, si con ella coinciden otras el mismo día, el rango
 * solo cuando todas acaban el mismo día; si no, solo el día de inicio y cada tarjeta lleva su rango.
 */
function featureSpan(feature,adapter) {
  const {start,end}=adapter.span(feature[0]);
  const shared=feature.every(race=>adapter.span(race).end===end);
  return {start,end:shared?end:start,range:shared&&start!==end};
}

/** Fila compacta (Más adelante y Recientes). */
function rowHtml(race,adapter,{todayKey,dynamic,recent=false,label=''}) {
  const {start,end}=adapter.span(race),place=adapter.rowPlace(race),flag=adapter.rowFlag(race),beside=!!(adapter.flagBesideBadge&&flag);
  const group=!!race.isGroup;
  const url=group?null:adapter.url(race,{recent});
  const hasResults=adapter.hasResults?adapter.hasResults(race):!!race.hasResults;
  const resultsHref=adapter.resultsHref(race);
  const extra=!group&&!recent&&hasResults&&resultsHref?[{key:'results',href:resultsHref,label:t('next.mat.results')}]:[];
  const materials=group?[]:recent?[{key:'results',href:resultsHref,label:t('next.mat.results')}]:[...adapter.materials(race),...extra];
  // Recientes no lleva cuenta atrás: cuántos días hace que se disputó no importa; el trofeo queda en el extremo derecho.
  const when=dynamic&&!recent?whenText(start,todayKey):'';
  const flagInName=beside?`<span class="prox-row__flag">${flag}</span>`:'';
  const placeHtml=place?`<span class="prox-row__place">${place}${beside?'':flag}</span>`:(beside?'':flag);
  const row=`<div class="prox-row${recent?' prox-row--recent':''}${url||group?'':' prox-row--static'}${label?' prox-row--member':''}"${url||group?'':phAttrs(race,adapter,todayKey)}>
    ${group?`<button type="button" class="prox-row__cover" data-prox-group="${esc(race.id)}" aria-controls="${groupPanelId(race)}" tabindex="-1" aria-hidden="true" aria-label="${esc(adapter.name(race))}"></button>`:url?`<a class="prox-row__cover" href="${esc(url)}" tabindex="-1" aria-hidden="true" aria-label="${esc(label||adapter.name(race))}"></a>`:''}
    <span class="prox-row__date"><span class="prox-row__date-full">${esc(rowDate(start,end))}</span><span class="prox-row__date-short">${esc(rowDateShort(start,end))}</span></span>
    <span class="prox-row__logo">${adapter.rowLogo(race)}</span>
    <span class="prox-row__main"><span class="prox-row__name">${group?groupToggle(race,adapter.name(race)):nameHtml(url,label||adapter.name(race))}${label?'':adapter.badge(race)}${flagInName}</span>${placeHtml}</span>
    <span class="prox-row__mat prox-row__mat--icons">${materials.map(rowMatHtml).join('')}</span>
    ${recent?'':`<span class="prox-row__when" data-prox-when="${start}">${esc(when)}</span>`}
  </div>`;
  return group?`<div class="prox-group">${row}${groupPanel(race,adapter,{todayKey,dynamic,recent})}</div>`:row;
}

const bandHtml=(id,title,body)=>`<section class="prox-band" aria-labelledby="${id}"><h2 class="prox-band__title" id="${id}">${esc(title)}</h2>${body}</section>`;
const moreButton=(href,label)=>`<div class="feed-more-wrap"><a class="feed-more prox-more-btn" href="${esc(href)}">${esc(label)}</a></div>`;

/**
 * Cuerpo de la página (las tres franjas).
 * @param data  {week, weekIsNext?, later:{feature,rows}, recent} de proximasCx() o proximasRoad()
 * @param adapter adaptador de la disciplina
 * @param options {todayKey, dynamic=true, calendarHref, resultsHref}
 */
export function proximasHtml(data,adapter,{todayKey,dynamic=true,calendarHref,resultsHref}) {
  const ctx={todayKey,dynamic};
  const parts=[];
  const {feature,featureGrouped=[],rows}=data.later;
  const pairNextLater=!!data.weekIsNext
    &&data.week.length===1
    &&data.week[0].cards.length===1
    &&!data.week[0].national.length
    &&feature.length>0;
  if(pairNextLater) {
    const day=data.week[0];
    const isToday=dynamic&&day.date===todayKey;
    const {start,end,range}=featureSpan(feature,adapter);
    const when=dynamic?whenText(start,todayKey):'';
    const weekSlot=slotHtml(day.cards[0],adapter,{date:day.date,isToday,isFirst:true,showDesktopHdr:true,underwayLabel:adapter.underwayLabel},ctx);
    const laterLeadSlot=`<div class="prox-slot prox-slot--first" data-date="${start}">
      <div class="prox-day__hdr"><strong>${esc(featureDate(start,end))}</strong>${when?`${SEP}<span data-prox-when="${start}">${esc(when)}</span>`:''}</div>
      ${cardHtml(feature[0],adapter,{todayKey,span:!range})}
    </div>`;
    const restCards=feature.slice(1);
    const restFeature=(restCards.length||featureGrouped.length)
      ?`<div class="prox-card-gap prox-day__cards">${restCards.map(race=>cardHtml(race,adapter,{todayKey,span:!range})).join('')}${groupedHtml(featureGrouped,start,adapter,{todayKey})}</div>`
      :'';
    const restRows=rows.length?`<div class="prox-list">${rows.map(race=>rowHtml(race,adapter,ctx)).join('')}</div>`:'';
    parts.push(`<div class="prox-paired-bands">
      <section class="prox-band prox-band--paired-week" aria-labelledby="proxWeek"><h2 class="prox-band__title" id="proxWeek">${esc(t('next.nextEvent'))}</h2>${weekSlot}</section>
      <section class="prox-band prox-band--paired-later" aria-labelledby="proxLater"><div class="prox-paired-lead"><h2 class="prox-band__title" id="proxLater">${esc(t('next.later'))}</h2>${laterLeadSlot}</div><div class="prox-paired-tail">${restFeature}${restRows}${moreButton(calendarHref,t('next.fullCalendar'))}</div></section>
    </div>`);
  } else {
    // Sin pruebas de hoy al domingo, la franja lleva la próxima cita y se titula así.
    if(data.week.length)parts.push(bandHtml('proxWeek',t(data.weekIsNext?'next.nextEvent':'next.week'),weekGridHtml(data.week,adapter,ctx)));
    if(feature.length||rows.length) {
      let featureHtml='';
      if(feature.length) {
        // Cabecera como la de «Esta semana»: la fecha (o el rango) y, tras ella, la cuenta atrás.
        const {start,end,range}=featureSpan(feature,adapter);
        const when=dynamic?whenText(start,todayKey):'';
        featureHtml=`<div class="prox-feature" data-date="${start}">
          <div class="prox-day__hdr"><strong>${esc(featureDate(start,end))}</strong>${when?`${SEP}<span data-prox-when="${start}">${esc(when)}</span>`:''}</div>
          <div class="prox-card-gap${feature.length>1?' prox-day__cards':''}">${feature.map(race=>cardHtml(race,adapter,{todayKey,span:!range})).join('')}${groupedHtml(featureGrouped,start,adapter,{todayKey})}</div>
        </div>`;
      }
      parts.push(bandHtml('proxLater',t('next.later'),`${featureHtml}${rows.length?`<div class="prox-list">${rows.map(race=>rowHtml(race,adapter,ctx)).join('')}</div>`:''}${moreButton(calendarHref,t('next.fullCalendar'))}`));
    }
  }
  if(data.recent.length)parts.push(bandHtml('proxRecent',t('next.recent'),`<div class="prox-list">${data.recent.map(race=>rowHtml(race,adapter,{...ctx,recent:true})).join('')}</div>${moreButton(resultsHref,t('next.allResults'))}`));
  if(!parts.length)return `<p class="cx-empty">${esc(t('next.empty'))}</p>`;
  return parts.join('');
}

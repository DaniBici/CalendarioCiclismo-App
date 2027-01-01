import {timeToSeconds,secondsToGap,formatGap,cleanTimeText,secondsToAbsText} from '../results/time.js';
import {cxDataRideSeconds,isCxSubhourDataRideTime,isCxExactSubhourDataRideTime} from './time.js';
import {irmLabel,isAbandonIrm} from '../results/uci-irm.js';
import {CX_CATEGORIES,cxEscape,cxChipText,cxDuration,cxPoints,cxUrl,cxYouTubeVideoId} from './editor-logic.js';
import {CX_ACTIVE_MONTHS,cxSeason,cxSeasonMonths,cxDateInSeason} from './season.js';
import {cxCategoryTiming,cxRegulationMinutes} from './timing.js';
import {isReviveBroadcast} from '../broadcast-priority.js';
import {cxChampionshipCountryIndex} from '../campeonatos-config.js';
import {t,getLang} from '../i18n.js';

export {cxEscape as cxEsc};

// Cabecera de la columna de corredores de una tabla CX: «Corredora» en las
// categorías femeninas (WE, WU, WJ), deducida de la categoría de las filas.
export function cxRiderHeader(rows) {
  return t(String(rows?.[0]?.category||'').startsWith('W')?'cx.riderFemale':'cx.rider');
}
export {cxSeason,cxSeasonMonths};
export const cxRaceName = (race,lang='es') => lang==='en'&&race.nameEn?race.nameEn:race.name;
// Sede de la prueba en el idioma de la página: en inglés, "venueEn" si existe
// (Amberes → Antwerpen); si no, venue. Espejo de CyclocrossPresentation.venue
// (iOS) y CxPresentation.venue (Android).
export const cxVenue = (race,lang='es') => (lang==='en'&&race.venueEn?race.venueEn:race.venue)||'';
// Sede de la línea secundaria: sin sede o cuando repite el nombre, vacía.
export const cxVenueLabel = (race,lang='es') => {const venue=cxVenue(race,lang);return venue&&venue!==cxRaceName(race,lang)?venue:'';};
export const cxRaceUrl = (race,lang='es',category='') =>
  `${lang==='en'?'/en/cyclocross/':'/ciclocross/'}${encodeURIComponent(lang==='en'?(race.slugEn||race.slug):race.slug)}/${category?`#${category}`:''}`;
export const cxTournamentUrl = (tournament,lang='es') => `${lang==='en'?'/en/cyclocross/series/':'/ciclocross/torneos/'}${encodeURIComponent(tournament.slug)}/`;
const CX_RACE_VIEWS=['programme','tv','videos','general'];
export const cxRacePageUrl=(race,lang='es',page='race',category='')=>`${cxRaceUrl(race,lang)}${page==='startlist'?(lang==='en'?'startlist/':'inscritos/'):page==='results'?(lang==='en'?'results/':'resultados/'):CX_RACE_VIEWS.includes(page)?`?view=${page}`:''}${category?`#${category}`:''}`;
export function cxRacePageLocation(pathname,search='') {
  const parts=pathname.split('/').filter(Boolean),last=parts.at(-1);
  const suffixPage=['inscritos','startlist'].includes(last)?'startlist':['resultados','results'].includes(last)?'results':null;
  const view=new URLSearchParams(search).get('view');
  return {page:suffixPage||(CX_RACE_VIEWS.includes(view)?view:'race'),slug:decodeURIComponent(suffixPage?parts.at(-2)||'':last||'')};
}
// Vistas de la página de torneo: carreras (raíz) y general.
export const cxTournamentPageUrl=(tournament,lang='es',page='races',category='')=>`${cxTournamentUrl(tournament,lang)}${page==='general'?'?view=general':''}${category?`#${category}`:''}`;
export const cxTournamentPage=search=>new URLSearchParams(search).get('view')==='general'?'general':'races';
export const cxCategoryDate = (race,category) => category.dateKey||race.dateKey;
// Categoría de una clasificación por fragmento: la pedida si existe; si no, la
// principal (ME) o la primera disponible.
export function cxClassificationSelection(fragment,categories) {
  const category=categories.includes(fragment)?fragment:cxPrimaryCategory(categories);
  return {category:category||null,fragment:category||''};
}
// Enlaces antiguos a la general dentro de resultados (#general, #general-WU):
// devuelve la categoría pedida ('' si no la indica) o null si no lo son.
export function cxLegacyGeneralFragment(fragment) {
  if(fragment!=='general'&&!fragment.startsWith('general-'))return null;
  return fragment.slice(8);
}
// Orden UCI de categorías: élite masculina es la clasificación principal;
// cuando no está publicada, se usa la primera disponible en ese mismo orden.
function cxPrimaryCategory(categories=[]) {
  return categories.includes('ME')?'ME':categories[0]||null;
}
export function cxResultCategories(race,results) {
  return cxCategories(race).filter(c=>['official','provisional'].includes(c.resultsStatus)&&results.some(row=>row.category===c.category)).map(c=>c.category);
}
// General de la ficha de carrera: solo cuando la manga que la alimenta tiene
// resultados oficiales y la publicación ya incluye esta ronda. Antes no se
// muestra la de la ronda anterior.
export function cxGeneralCategories(race,standings,results,states=[]) {
  const published=cxResultCategories(race,results);
  const official=new Set(cxCategories(race).filter(c=>c.resultsStatus==='official').map(c=>c.category));
  return CX_CATEGORIES.filter(code=>{
    if(!standings.some(row=>row.category===code))return false;
    const source=race.cx_tournaments?.pointsScheme?.categories?.[code]?.extras?.derived?.fromCategory||code;
    const state=states.find(row=>row.category===code);
    return published.includes(source)&&official.has(source)&&['ready','manual'].includes(state?.status)&&(state.roundIds||[]).includes(race.id);
  });
}
// Desempaqueta las instantáneas por prueba (`cx_race_standings`) en la forma
// `{ states, standings }` esperada por `cxRaceModel` y `cxStandingsTableHtml`.
export function cxUnpackRaceStandings(raceStandings=[]) {
  const states=[],standings=[];
  for(const entry of raceStandings) {
    states.push({tournamentId:entry.tournamentId,seasonKey:entry.seasonKey,category:entry.category,
      status:entry.status,roundIds:entry.roundIds||[],breakdown:entry.breakdown||[]});
    for(const row of entry.rows||[]) {
      standings.push({...row,tournamentId:entry.tournamentId,seasonKey:entry.seasonKey,category:entry.category});
    }
  }
  return {states,standings};
}
// General de la página de torneo: sin la condición de ronda de la ficha de
// carrera; solo filas publicadas con un estado utilizable.
export function cxTournamentGeneralCategories(standings,states=[]) {
  return CX_CATEGORIES.filter(code=>{
    if(!standings.some(row=>row.category===code))return false;
    const state=states.find(row=>row.category===code);
    return !state||['ready','manual'].includes(state.status);
  });
}
// Categoría de resultados que alimenta una general (WU derivada de WE).
export const cxGeneralSourceCategory=(tournament,category)=>tournament?.pointsScheme?.categories?.[category]?.extras?.derived?.fromCategory||category;
export function cxStandingMode(tournament,category,rows=[]) {
  const configured=tournament?.pointsScheme?.categories?.[category]?.mode;
  return ['points','time'].includes(configured)?configured:rows.some(row=>row.timeSeconds!=null)?'time':'points';
}
// Columna de total: puntos, o tiempo del líder y diferencia del resto.
export function cxStandingValueCells(rows,mode,locale='es-ES',lang='es') {
  const cells=new Map(),sorted=[...rows].sort(cxRankSort);
  if(mode!=='time') {
    for(const row of sorted)cells.set(row,{text:cxStandingTotal(row,mode,locale),cls:'res-pts'});
    return cells;
  }
  const leader=sorted[0],seconds=value=>{try{return value==null?null:BigInt(value);}catch{return null;}};
  const base=seconds(leader?.timeSeconds);
  for(const row of sorted) {
    const gap=row===leader||base==null?null:seconds(row.timeSeconds)==null?null:seconds(row.timeSeconds)-base;
    cells.set(row,row===leader?{text:cxStandingTotal(row,mode,locale),cls:'res-time'}
      :gap==null||gap<0n?{text:cxStandingTotal(row,mode,locale),cls:'res-gap'}
      :gap===0n?{text:lang==='en'?'s.t.':'m.t.',cls:'res-gap res-gap--same'}
      :{text:secondsToGap(Number(gap)),cls:'res-gap'});
  }
  return cells;
}
// Desglose por ronda de una general por puntos calculada automáticamente. Una
// general manual no conserva un desglose coherente con sus totales.
export function cxStandingsBreakdown(state,mode,locale='es-ES') {
  if(mode!=='points'||state?.status!=='ready'||!state.breakdown?.length||!state.roundIds?.length)return null;
  const riders=new Map(state.breakdown.map(entry=>[entry.globalRiderId,new Map((entry.rounds||[]).map(round=>[round.raceId,round]))]));
  const cell=round=>round&&!round.missing&&Number(round.points)
    ?{text:cxPoints(round.points,locale),dropped:round.retained===false}
    :{text:'-',dropped:false};
  return {roundIds:[...state.roundIds],cells:row=>state.roundIds.map(id=>cell(riders.get(row.globalRiderId)?.get(id)))};
}
export function cxCategoryCardState(race,category,at=new Date()) {
  const timing=cxCategoryTiming(race,category,at);
  return timing.displayState==='cancelled'?'cancelled':['official','provisional'].includes(timing.resultsStatus)?'results':timing.temporalState==='estimated_finished'&&cxAwaitsResults(race)?'awaiting':'time';
}
// Caja y horario de una categoría de la tarjeta (Hoy y torneo) abren sus
// dorsales mientras muestra la hora y tiene lista cargada; con copa, espera,
// aspa o sin lista conservan su destino (resultados o la categoría).
export function cxCategoryOpensStartlist(race,category,at=new Date()) {
  return Boolean(category.startlistImportedAt)&&cxCategoryCardState(race,category,at)==='time';
}
// La espera de resultados solo se muestra en pruebas con servidor de resultados
// inmediato: Mundiales (CM), Continentales (CC) y Copa del Mundo (CDM), más las
// pruebas de los torneos Copa del Mundo, Superprestige y X2O. El resto de
// carreras nacionales no hacen esperar: sus resultados llegan por la UCI más
// tarde o no se publican.
const CX_AWAIT_RESULTS_CLASSES=new Set(['CM','CC','CDM']);
function cxAwaitsResults(race) {
  if(CX_AWAIT_RESULTS_CLASSES.has(race.class))return true;
  const tournament=race.cx_tournaments;
  if(!tournament)return false;
  const identity=`${tournament.slug||''} ${tournament.name||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return identity.includes('superprestige')||identity.includes('x2o')||identity.includes('worldcup')||identity.includes('copadelmundo');
}
// Card no clicable (placeholder de Hoy en Carretera): cancelada o sin nada que
// abrir (ni documento, ni horario, ni inscritos, ni clasificaciones).
export function cxRacePlaceholder(race) {
  return !!race.isCancelled||!cxRaceOpen(race);
}
// Mensaje del aviso (tooltip escritorio y modal móvil), igual que Hoy.
export function cxPlaceholderMessage(race) {
  if(race.isCancelled)return t('race.cancelled');
  return race.dateKey>new Date().toISOString().slice(0,10)?t('cx.phFuture'):t('cx.phNoInfo');
}
// Una prueba sin ningún horario asociado (todas sus categorías del día en
// estado «time» y sin `startTimeUtc`) presenta sus indicadores como badges en
// vez de cuadros. En cuanto alguna categoría tiene hora, resultados o
// cancelación se conservan los cuadros.
export function cxUsesCategoryBadges(race,dateKey=null,at=new Date()) {
  const categories=cxCategories(race,dateKey);
  return categories.length>0&&categories.every(c=>!c.startTimeUtc&&cxCategoryCardState(race,c,at)==='time');
}
const CX_TOURNAMENT_COLORS = Object.freeze({worldCup:'#8B173D',superprestige:'#FFC600',x2o:'#00A8C7',copaEspana:'#D71920',exactCross:'#E6342A',coupeFrance:'#0055A4',swissCup:'#D52B1E',czechCup:'#E87524',nationalTrophy:'#6B3FA0',uscx:'#233C78',giroRegioni:'#E94B8A',tacaPortugal:'#008657'});
function cxTournamentColor(tournament) {
  if(!tournament)return null;
  if(/^#[0-9a-f]{6}$/i.test(tournament.colorHex||''))return tournament.colorHex;
  const identity=`${tournament.slug||''} ${tournament.name||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const key=identity.includes('superprestige')?'superprestige':identity.includes('x2o')?'x2o':
    identity.includes('worldcup')||identity.includes('copadelmundo')?'worldCup':
    identity.includes('copadeespana')||identity.includes('copaespana')?'copaEspana':
    identity.includes('exactcross')||identity.includes('hgcross')?'exactCross':
    identity.includes('coupedefrance')||identity.includes('copadefrancia')?'coupeFrance':
    identity.includes('swisscyclocrosscup')||identity.includes('swisscxcup')?'swissCup':
    identity.includes('toitoi')||identity.includes('hsfsystem')?'czechCup':
    identity.includes('nationaltrophy')?'nationalTrophy':identity.includes('uscx')?'uscx':
    identity.includes('girodelleregioni')||identity.includes('giroregioni')||identity.includes('giroditalia')?'giroRegioni':
    identity.includes('tacadeportugal')||identity.includes('tacaportugal')?'tacaPortugal':null;
  return CX_TOURNAMENT_COLORS[key]||null;
}
export const cxColor = race => cxTournamentColor(race.cx_tournaments)||(/^#[0-9a-f]{6}$/i.test(race.colorHex||'')?race.colorHex:null);
// Una carrera CX se abre desde Hoy, Próximas y los torneos en cuanto tiene algo
// que mostrar: un documento (Libro de Ruta o Mapa), algún horario, inscritos en
// alguna de sus pruebas o clasificaciones publicadas. Espejo de
// CyclocrossLogic.raceOpen (iOS y Android).
const CX_DOC_TYPES=['technicalGuide','map'];
const CX_RESULTS_STATUSES=['official','provisional'];
function cxHasClassifications(race) {
  return (race.cx_race_categories||[]).some(c=>CX_RESULTS_STATUSES.includes(c.resultsStatus));
}
export function cxRaceOpen(race) {
  return (race.assets||[]).some(a=>CX_DOC_TYPES.includes(a.type)&&a.url)
    ||(race.cx_race_categories||[]).some(c=>c.startTimeUtc||c.startlistImportedAt)
    ||cxHasClassifications(race);
}
export function cxCategories(race,dateKey=null) {
  return CX_CATEGORIES.map(code=>(race.cx_race_categories||[]).find(c=>c.category===code))
    .filter(c=>c&&CX_ACTIVE_MONTHS.includes(Number(cxCategoryDate(race,c).slice(5,7)))&&(!race.seasonKey||cxDateInSeason(race.seasonKey,cxCategoryDate(race,c)))&&(!dateKey||cxCategoryDate(race,c)===dateKey));
}
function cxAgendaTime(race,dateKey=null) {
  // cxCategories sigue el rango de agenda: ME, WE, MU, WU, MJ y WJ.
  for(const category of cxCategories(race,dateKey)) {
    if(category.isCancelled||!category.startTimeUtc)continue;
    const time=Date.parse(category.startTimeUtc);
    if(Number.isFinite(time))return time;
  }
  return Infinity;
}
// Las destacadas (`featured`, corona del panel) encabezan su día; entre ellas
// y en el resto rige el orden canónico. Sin `useFeatured`, solo el canónico.
// Orden de clases, como el de carretera (js/services/race-order.js): Mundial,
// Copa del Mundo, Europeo, C1, C2, otros Continentales, Nacionales y NAC.
// Espejo de CyclocrossLogic.classRank (iOS y Android).
const CX_CLASS_ORDER=['CM','CDM','CC_EU','C1','C2','CC','CN','NAC'];
export function cxClassRank(race) {
  const key=race?.class==='CC'&&/europ/i.test(`${race.name||''} ${race.nameEn||''}`)?'CC_EU':race?.class;
  const index=CX_CLASS_ORDER.indexOf(key);
  return index<0?CX_CLASS_ORDER.length:index;
}
function cxCompareRaces(a,b,dateKey=null,useFeatured=true) {
  const order=cxClassRank(a)-cxClassRank(b);
  const featured=useFeatured?Number(!!b.featured)-Number(!!a.featured):0;
  const cn=a.class==='CN'&&b.class==='CN'?cxChampionshipCountryIndex(a.countryCode)-cxChampionshipCountryIndex(b.countryCode):0;
  return featured||order||cn||cxAgendaTime(a,dateKey)-cxAgendaTime(b,dateKey)||a.name.localeCompare(b.name);
}
// Filtros de la agenda de ciclocross, con la presentación de Hoy en Carretera.
// En los Campeonatos del Mundo (CM) y Continentales (CC), y en júnior y sub-23
// masculino (MJ, WJ, MU) de la Copa del Mundo (CDM, art. UCI 5.3.010), se compite
// por selección nacional: el equipo que se muestra es la selección del país del
// corredor, aunque la ficha y el resultado conserven su equipo.
const CX_CDM_SELECTION_CATEGORIES=new Set(['MJ','WJ','MU']);
export const cxCompetesBySelection=(race,category=null)=>
  race?.class==='CM'||race?.class==='CC'||(race?.class==='CDM'&&CX_CDM_SELECTION_CATEGORIES.has(category));
export function cxIsWorldCupTournament(tournament) {
  if(!tournament)return false;
  const identity=`${tournament.slug||''} ${tournament.name||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return identity.includes('worldcup')||identity.includes('copadelmundo');
}
export const cxTournamentCompetesBySelection=(tournament,category=null)=>
  cxIsWorldCupTournament(tournament)&&CX_CDM_SELECTION_CATEGORIES.has(category);
// Fechas en que una prueba figura en la agenda: las de sus categorías dentro
// de temporada; las pruebas aún sin programa, en su primera fecha oficial.
export function cxRaceDates(race) {
  const dates=[...new Set(cxCategories(race).map(c=>cxCategoryDate(race,c)))];
  if(!dates.length)dates.push(race.dateKey);
  return dates;
}
// Pruebas de un día, en el orden de la agenda.
export function cxDayRaces(races,dateKey) {
  return races.filter(race=>cxRaceDates(race).includes(dateKey)).sort((a,b)=>cxCompareRaces(a,b,dateKey));
}
// Clave del orden por TV de Hoy, con los niveles de carretera (tvTier de
// js/services/today-agenda-order.js): [0, hora] con hora (la primera del día),
// [1] con TV sin hora, [2] con TV pendiente (`tvStatus` 'pending', aunque
// tenga emisiones sin hora) y [3] sin TV. Cuenta las emisiones visibles en la región (llegan ya filtradas) con URL
// válida que aplican a una categoría no cancelada del día, con independencia de
// la hora actual: el orden no cambia cuando el badge desaparece. Espejo de
// `agendaTVKey` (iOS y Android).
function cxAgendaTvKey(race,dateKey,visibleBroadcasts) {
  const codes=new Set(cxCategories(race,dateKey).filter(c=>!c.isCancelled).map(c=>c.category));
  if(race.isCancelled||!codes.size)return [3,Infinity];
  const rows=(visibleBroadcasts||[]).filter(row=>{
    if(row.category&&!codes.has(row.category))return false;
    try{cxUrl(row.url,{optional:false});return true;}catch{return false;}
  });
  const times=rows.map(row=>Date.parse(row.startTimeUtc)).filter(Number.isFinite);
  if(times.length)return [0,Math.min(...times)];
  if(race.tvStatus==='pending')return [2,Infinity];
  return rows.length?[1,Infinity]:[3,Infinity];
}
// Fin estimado de la prueba en el día: la llegada más tardía de sus
// categorías no canceladas con hora (duración reglamentaria verificada o
// 60 min). null sin horas o con la prueba cancelada.
function cxAgendaFinish(race,dateKey) {
  if(race.isCancelled)return null;
  const ends=cxCategories(race,dateKey).filter(c=>!c.isCancelled).flatMap(c=>{
    const start=Date.parse(c.startTimeUtc);
    if(!Number.isFinite(start))return [];
    return [start+(cxRegulationMinutes(c.category,c.durationFormat,c.durationRuleVersion??null)??60)*60000];
  });
  return ends.length?Math.max(...ends):null;
}
// Pruebas de un día en el orden de Hoy ('category', 'tvtime' o 'finishtime',
// las opciones de Hoy de carretera). Categoría: orden de la agenda, con las
// destacadas primero. Hora TV y Hora Meta: por esa hora, sin hora al final y,
// a igualdad, el orden canónico sin destacadas. `visibleBroadcasts(race)`
// devuelve las emisiones de la región.
export function cxSortDayRaces(races,dateKey,mode='category',visibleBroadcasts=race=>race.cx_broadcasts||[]) {
  if(mode!=='tvtime'&&mode!=='finishtime')return cxDayRaces(races,dateKey);
  const canonical=races.filter(race=>cxRaceDates(race).includes(dateKey)).sort((a,b)=>cxCompareRaces(a,b,dateKey,false));
  const key=mode==='tvtime'
    ?race=>cxAgendaTvKey(race,dateKey,visibleBroadcasts(race))
    :race=>{const end=cxAgendaFinish(race,dateKey);return end==null?[1,Infinity]:[0,end];};
  return canonical.map((race,index)=>({race,index,key:key(race)}))
    .sort((a,b)=>a.key[0]-b.key[0]||(a.key[1]===b.key[1]?0:a.key[1]<b.key[1]?-1:1)||a.index-b.index)
    .map(entry=>entry.race);
}
export function cxMonthDays(races,monthKey) {
  if(!CX_ACTIVE_MONTHS.includes(Number(monthKey.slice(5))))return [];
  const days=new Map();
  for(const race of races) {
    for(const date of cxRaceDates(race).filter(d=>d.startsWith(monthKey))) {
      if(!days.has(date))days.set(date,[]);
      days.get(date).push(race);
    }
  }
  return [...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,races])=>({date,races:races.sort((a,b)=>cxCompareRaces(a,b,date))}));
}
export function cxTime(utc,locale='es-ES',timezone=undefined) {
  if(!utc)return null;
  return new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit',timeZone:timezone,hourCycle:'h23'}).format(new Date(utc));
}
export const cxClassLabel = (code,lang='es') => code==='NAC'?(lang==='en'?'Nat':'Nac'):code;
// Nombre completo de la clase para la cabecera de la ficha: las siglas sin
// contexto (Nac, CC, CM) se escriben enteras, como en la jornada de carretera.
const CX_CLASS_NAMES = {
  es: { CM:'Campeonato del mundo', CDM:'Copa del Mundo UCI', CC:'Campeonato continental', CN:'Campeonato nacional', NAC:'Nacional' },
  en: { CM:'World Championships', CDM:'UCI World Cup', CC:'Continental Championships', CN:'National Championships', NAC:'National' },
};
const cxClassName = (code,lang='es') => (CX_CLASS_NAMES[lang] || CX_CLASS_NAMES.es)[code] || (/^C\d$/.test(code || '') ? `UCI ${code}` : (code || ''));
// Clase de la cabecera de la ficha. En la Copa del Mundo el torneo ya nombra la
// competición: repetirla bajo el nombre de la carrera duplicaba «Copa del Mundo UCI».
export const cxHeaderClassName = (race,tournament,lang='es') => race.class==='CDM'&&tournament?'':cxClassName(race.class,lang);
export function cxRoundLabel(round) {
  if(!round||!(round.total>1)||!(round.n>=1)||round.n>round.total)return null;
  return {text:t('cx.round',{n:round.n,total:round.total}),aria:t('cx.roundAria',{n:round.n,total:round.total})};
}
// `strong`: número en negrita (Hoy y Últimos resultados); el resto lo deja en peso normal.
export function cxRoundBadge(round,strong=false) {
  const label=cxRoundLabel(round);
  return label?`<span class="cx-round-badge${strong?' cx-round-badge--strong':''}"><span aria-hidden="true">${cxEscape(String(label.text))}</span><span class="sr-only">${cxEscape(label.aria)}</span></span>`:'';
}
function cxStandingTotal(row,mode,locale='es-ES') {
  if(mode==='time')return row.timeSeconds==null?'-':cxDuration(row.timeSeconds);
  if(mode==='points')return cxPoints(row.points,locale);
  return '-';
}
export const cxRankSort=(a,b)=>(a.rank??Infinity)-(b.rank??Infinity)||(a.sortOrder??0)-(b.sortOrder??0);
// Bonificaciones de la ronda (X2O: sprint y vuelta rápida, en segundos). Solo las
// concedidas: `bonusSeconds` es 0 en las demás filas y NULL si se desconoce.
export const cxBonusRows=rows=>rows.filter(row=>Number(row.bonusSeconds)>0);
// Mayor bonificación primero y, a igualdad, orden de la clasificación.
export const cxBonusSort=(a,b)=>b.bonusSeconds-a.bonusSeconds||cxRankSort(a,b);
export const cxBonusText=seconds=>`${seconds}"`;
// Vueltas perdidas (CIC): número de vueltas que separan al corredor del
// ganador; null si la fila no acredita vueltas. La palabra LAP/LAPS en la
// diferencia ("-2 LAPS", "- 4 LAP", "@ 3 LAPS", "2 LAP") acredita por sí sola;
// un entero pelado solo cuenta si la fila está marcada LAP.
export function cxLapsLost(row) {
  if(!row)return null;
  const gapText=String(row.gapText||'').trim();
  if(row.irm!=='LAP'&&!/LAPS?/i.test(gapText))return null;
  for(const candidate of [gapText,row.irm==='LAP'?String(row.timeText||'').trim():'']) {
    const text=candidate.replace(/^['"]+|['"]+$/g,'').replace(/^@\s*/,'').trim();
    const match=/^-\s*(\d+)(?:\s*LAPS?)?$/i.exec(text)||/^(\d+)\s*LAPS?$/i.exec(text);
    if(match)return Number(match[1]);
    if(row.irm==='LAP'&&/^[1-9]\d*$/.test(text))return Number(text);
  }
  return null;
}
// Comparte tiempos, diferencias e IRM con carretera; LAP conserva su puesto.
export function cxResultRank(row,lang='es') {
  if(isAbandonIrm(row.irm))return irmLabel(row.irm,lang);
  return row.rank??(row.irm?irmLabel(row.irm,lang):row.rankText||'–');
}
// timeSeconds ya resuelve el formato con el ganador de la clasificación; el
// texto solo se interpreta cuando falta.
const cxFinishSeconds=row=>{
  const raw=String(row?.timeText??'').trim();
  let seconds;
  if(row?.timeSeconds!=null)seconds=Number(row.timeSeconds);
  else if(isCxSubhourDataRideTime(raw)) {
    const parsed=cxDataRideSeconds(raw);
    seconds=parsed==null?null:Number(parsed);
  } else seconds=timeToSeconds(raw);
  return Number.isFinite(seconds)&&seconds>0?seconds:null;
};
export function cxResultCell(row,winner=null) {
  if(!row)return {text:'',cls:''};
  if(row.irm&&row.irm!=='LAP')return {text:'',cls:''};
  const laps=cxLapsLost(row);
  if(laps!=null)return {text:t(laps===1?'cx.lapOne':'cx.laps',{n:laps}),cls:'res-lap'};
  if(row.irm==='LAP')return {text:t('cx.lapped'),cls:'res-lap'};
  const seconds=cxFinishSeconds(row),winnerSeconds=cxFinishSeconds(winner);
  if(row.rank!==1) {
    let gap=row.gapText;
    if(gap&&winnerSeconds!=null) {
      const gapSeconds=timeToSeconds(String(gap).trim().replace(/^\+/,''));
      if(gapSeconds!=null&&gapSeconds%1!==0)gap=secondsToGap(Math.floor(winnerSeconds+gapSeconds)-Math.floor(winnerSeconds));
    }
    if(!gap&&seconds!=null&&winnerSeconds!=null&&seconds>=winnerSeconds)
      gap=secondsToGap(Math.floor(seconds)-Math.floor(winnerSeconds));
    if(gap)return {text:formatGap(gap),cls:'res-gap'};
  }
  const text=seconds!=null
    ? (isCxExactSubhourDataRideTime(row.timeText)?secondsToAbsText(seconds):row.timeText?cleanTimeText(row.timeText):secondsToAbsText(seconds))
    : cleanTimeText(row.timeText);
  return {text,cls:text&&row.rank===1?'res-time':''};
}
export function cxResultCells(rows,lang='es') {
  const winner=rows.find(row=>row.rank===1&&!row.irm),cells=new Map();
  let head=true,previousGap=null;
  for(const row of [...rows].sort(cxRankSort)) {
    const raw=cxResultCell(row,winner);
    let cell=raw;
    if(row!==winner) {
      const isGap=raw.cls==='res-gap',zero=raw.text==='+0"';
      if(isGap&&((head&&zero)||(!zero&&raw.text===previousGap)))
        cell={text:lang==='en'?'s.t.':'m.t.',cls:'res-gap res-gap--same'};
      if(isGap&&!zero)previousGap=raw.text;
      if(!isGap||!zero)head=false;
    }
    cells.set(row,cell);
  }
  return cells;
}
// Momento en que una categoría sin resultados deja de emitirse en directo:
// llegada estimada + 30 min, como las jornadas de carretera. Sin duración
// verificada cuenta la manga más larga (60 min); sin hora, las 06:00 UTC del
// día siguiente.
function cxCategoryConcludedAt(race,category) {
  const start=Date.parse(category.startTimeUtc);
  if(Number.isFinite(start)) {
    const minutes=cxRegulationMinutes(category.category,category.durationFormat,category.durationRuleVersion??null)??60;
    return new Date(start+(minutes+30)*60000);
  }
  const [y,m,d]=cxCategoryDate(race,category).split('-').map(Number);
  return new Date(Date.UTC(y,m-1,d+1,6));
}
// Orden del programa: fecha de la categoría, hora de salida (sin hora al
// final) y, a igualdad, el orden recibido (CX).
export function cxProgrammeOrder(race,categories) {
  const start=c=>{const ms=Date.parse(c.startTimeUtc);return Number.isFinite(ms)?ms:Infinity;};
  return [...categories].sort((a,b)=>cxCategoryDate(race,a).localeCompare(cxCategoryDate(race,b))||(start(a)===start(b)?0:start(a)<start(b)?-1:1));
}
// Orden de las categorías en TV, Revive y vídeos: ME, WE, MU, WU, MJ, WJ, con
// lo común (sin categoría) delante (decisión de Dani, 2026-11-14). Solo la
// lista de horarios sigue el orden cronológico del programa.
export const CX_CATEGORY_ORDER=['ME','WE','MU','WU','MJ','WJ'];
export function cxCategoryRank(code) {
  if(!code)return -1;
  const index=CX_CATEGORY_ORDER.indexOf(code);
  return index<0?CX_CATEGORY_ORDER.length:index;
}
const byCategory=(rows,code)=>[...rows].sort((a,b)=>cxCategoryRank(code(a))-cxCategoryRank(code(b)));
export const cxCategoryOrder=categories=>byCategory(categories,c=>c.category);
// TV, Revive y vídeos de la ficha (`active`: queda alguna categoría en
// directo). Una categoría emite en directo mientras no
// esté cancelada, no tenga resultados y no haya concluido; Revive llega con
// resultados o cancelación, con el criterio de carretera (isReviveBroadcast) o
// Sporza, y sin repetir lo que sigue en directo por otra categoría. Sin
// categorías solo cuentan las filas globales. Una emisión visible de YouTube
// con vídeo fijo e insertable pasa de Revive a Vídeos cuando todas sus
// categorías no canceladas tienen resultados (y al menos una los tiene), tras
// los vídeos de la prueba y sin repetir uno de ellos: «Carrera completa
// <categoría>» o, si es global, «Retransmisión completa».
export function cxRaceMedia(race,categories,broadcasts,videos,{results=[],visibleBroadcasts=broadcasts,at=new Date()}={}) {
  const now=new Date(at).getTime();
  const units=(categories.length?cxProgrammeOrder(race,categories):[{category:'',dateKey:race.endDateKey||race.dateKey}]).map(category=>{
    const cancelled=!!(race.isCancelled||category.isCancelled);
    const hasResults=!!category.category&&['official','provisional'].includes(category.resultsStatus)&&results.some(row=>row.category===category.category);
    return {category,code:category.category||'',cancelled,hasResults,finished:hasResults||cancelled,
      live:!cancelled&&!hasResults&&now<cxCategoryConcludedAt(race,category).getTime()};
  });
  const applies=(row,code)=>!row.category||row.category===code;
  const valid=rows=>[...rows].sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)||String(a.id??'').localeCompare(String(b.id??''))).flatMap(row=>{
    try{return [{row,url:cxUrl(row.url,{optional:false})}];}catch{return [];}
  });
  const collect=(rows,accept,key)=>{
    const seen=new Set();return rows.flatMap(({row,url})=>{
      if(!accept(row))return [];
      const identity=key(row,url);if(seen.has(identity))return [];seen.add(identity);return [{...row,url}];
    });
  };
  const live=units.filter(unit=>unit.live),rows=valid(broadcasts),liveRows=new Set();
  const tv=collect(rows,row=>live.some(unit=>applies(row,unit.code))&&liveRows.add(row),(row,url)=>`${row.category||''}|${url}|${row.country||'ALL'}|${row.channel||''}`);
  const visible=new Set(visibleBroadcasts);
  const replay=(row,unit)=>unit.cancelled?row.showInRevive===true:row.showInRevive===true||isReviveBroadcast(row)||row.isSporza===true;
  const replayVideoId=row=>{
    const own=units.filter(unit=>applies(row,unit.code)),id=row.embeddable===false?null:cxYouTubeVideoId(row.url);
    return id&&own.some(unit=>unit.hasResults)&&own.every(unit=>unit.finished)?id:null;
  };
  const replayVideos=new Map(rows.flatMap(({row})=>visible.has(row)&&replayVideoId(row)?[[row,replayVideoId(row)]]:[]));
  const revive=collect(rows,row=>visible.has(row)&&!liveRows.has(row)&&!replayVideos.has(row)&&units.some(unit=>unit.finished&&applies(row,unit.code)&&replay(row,unit)),(_,url)=>url);
  const media=collect(valid(videos),row=>units.some(unit=>applies(row,unit.code)),(_,url)=>url);
  const videoIds=new Set(media.map(row=>cxYouTubeVideoId(row.url)).filter(Boolean));
  const fullRaces=[...replayVideos].flatMap(([row,id])=>{
    if(videoIds.has(id))return [];
    videoIds.add(id);
    const title=row.category?t('cx.fullRace',{category:t(`cx.category.${row.category}`)}):t('cx.fullBroadcast');
    return [{id:row.id,raceId:row.raceId,category:row.category??null,title,titleEn:title,channel:row.channel??null,url:`https://www.youtube.com/watch?v=${id}`,sortOrder:row.sortOrder,fullRace:true}];
  });
  // Primero los vídeos de cx_videos y, al final, las emisiones convertidas en
  // «Carrera completa»; unos y otras por categoría (decisión de Dani,
  // 2026-11-14, que sustituye a la de 2026-11-11: carrera completa delante).
  const category=row=>row.category;
  return {tv,revive:byCategory(revive,category),videos:[...byCategory(media,category),...byCategory(fullRaces,category)],
    liveCategories:cxCategoryOrder(live.filter(unit=>unit.code).map(unit=>unit.category)),active:live.length>0};
}
// Badge de TV de la tarjeta de Agenda, entre las emisiones visibles en la
// región del usuario (llegan ya filtradas). Muestra la hora de la primera
// emisión del día hasta que empieza; desde entonces, «En directo» mientras
// quede alguna categoría del día en directo (sin resultados, sin cancelación y
// antes de su conclusión estimada). El enlace va a la primera emisión y, al
// alcanzarse la hora de otra posterior de una categoría aún en directo, a la
// última que ha empezado. Sin horas, la primera por orden. Devuelve la fila
// enlazada con `firstStartUtc` (hora de la primera) y `live`.
function cxAgendaBroadcast(race,dateKey,visibleBroadcasts,at=new Date()) {
  const categories=cxCategories(race,dateKey);
  if(race.isCancelled||!categories.length||!visibleBroadcasts?.length)return null;
  const results=categories.filter(c=>['official','provisional'].includes(c.resultsStatus)).map(c=>({category:c.category}));
  const {tv}=cxRaceMedia(race,categories,visibleBroadcasts,[],{results,at});
  if(!tv.length)return null;
  const time=row=>{const value=Date.parse(row.startTimeUtc);return Number.isFinite(value)?value:Infinity;};
  const earliest=rows=>rows.reduce((best,row)=>!best||time(row)<time(best)?row:best,null);
  const first=earliest(cxRaceMedia(race,categories,visibleBroadcasts,[],{at:0}).tv)||earliest(tv);
  const now=new Date(at).getTime(),live=time(first)<=now;
  const current=tv.filter(row=>time(row)<=now).reduce((best,row)=>!best||time(row)>=time(best)?row:best,null)||earliest(tv);
  return {...current,firstStartUtc:first.startTimeUtc??null,live};
}
// Estado de TV de la prueba (`cx_races.tvStatus`), con los valores de
// `race_days.tvStatus`. En inglés `unavailable_es` cuenta como sin marcar, como
// en carretera.
export function cxTvStatus(race,lang=getLang()) {
  const status=race?.tvStatus??null;
  return status==='unavailable_es'&&lang==='en'?null:status;
}
// Estados sin emisión que la ficha y la tarjeta muestran como chip.
export const CX_TV_STATUS_CHIPS=new Set(['none','unavailable_es','pending']);
// Badge de TV de la tarjeta de Agenda con el criterio de Hoy de carretera
// (tvBadgeHtml de js/today-agenda-html.js) mientras quede alguna categoría del
// día en directo. `none`, `unavailable_es` y `pending` dan su chip aunque haya
// emisiones ({status}); sin estado ni emisiones visibles, null. Con emisiones
// visibles, la fila de cxAgendaBroadcast ({status,row,live}), en directo solo
// con 'confirmed_time'. Con estado confirmado y sin emisiones, «TV» sin enlace
// ({status,row:null}); con emisiones solo de otras regiones, null.
export function cxAgendaTv(race,dateKey,visibleBroadcasts,allBroadcasts=visibleBroadcasts,at=new Date(),lang=getLang()) {
  const categories=cxCategories(race,dateKey);
  if(race.isCancelled||!categories.length)return null;
  const results=categories.filter(c=>['official','provisional'].includes(c.resultsStatus)).map(c=>({category:c.category}));
  const all=cxRaceMedia(race,categories,allBroadcasts||[],[],{results,at});
  if(!all.active)return null;
  const status=cxTvStatus(race,lang),row=cxAgendaBroadcast(race,dateKey,visibleBroadcasts,at);
  if(!status&&!row)return null;
  if(CX_TV_STATUS_CHIPS.has(status))return {status};
  if(row)return {status,row,live:row.live&&status==='confirmed_time'};
  return all.tv.length?null:{status,row:null,live:false};
}
// Badge de resumen de la tarjeta de Agenda: hay al menos un vídeo de YouTube
// de la prueba aplicable a las categorías del día (sin categoría o de una de
// ellas), incluidas las emisiones que la ficha ya muestra como vídeo (llegan
// filtradas por región). Una prueba cancelada no lo muestra. Devuelve el vídeo
// que encabeza la ficha o null.
export function cxAgendaVideo(race,dateKey,videos,visibleBroadcasts=[]) {
  const categories=cxCategories(race,dateKey),codes=new Set(categories.map(c=>c.category));
  if(race.isCancelled||!categories.length||!(videos?.length||visibleBroadcasts?.length))return null;
  const all=cxCategories(race),results=all.filter(c=>['official','provisional'].includes(c.resultsStatus)).map(c=>({category:c.category}));
  return cxRaceMedia(race,all,visibleBroadcasts||[],videos||[],{results}).videos.find(row=>(!row.category||codes.has(row.category))&&cxYouTubeVideoId(row.url))||null;
}
// Badge de dorsales de la tarjeta de Agenda: primera categoría del día con
// lista cargada que aún no tiene resultados ni está cancelada. Desaparece,
// aunque falten resultados, cuando ninguna categoría del día sigue en disputa:
// todas canceladas, con resultados o pasada su llegada estimada + 30 min. Solo
// cuenta el horario de las categorías, haya o no emisiones.
export function cxAgendaStartlistCategory(race,dateKey,at=new Date()) {
  if(race.isCancelled)return null;
  const categories=cxCategories(race,dateKey),now=new Date(at).getTime();
  const live=categories.some(c=>!c.isCancelled&&!['official','provisional'].includes(c.resultsStatus)&&now<cxCategoryConcludedAt(race,c).getTime());
  if(!live)return null;
  return categories.find(c=>c.startlistImportedAt&&!['results','cancelled'].includes(cxCategoryCardState(race,c,at)))||null;
}

// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — selección de las pruebas de la página de próximas carreras
//  (docs/plans/proximas-carreras-home.md). Sin DOM: la usan el navegador y el
//  prerender del build.
//
//  Franjas: Esta semana (de hoy al domingo de la semana en curso, por días), Más
//  adelante (hasta 60 días desde hoy: una destacada y filas por fecha) y
//  Recientes (terminadas en los últimos 3 días). Sin pruebas de hoy al domingo,
//  la primera franja se titula «Próxima cita» y lleva la destacada de «Más
//  adelante».
// ─────────────────────────────────────────────────────────────────
import {cxListedInAgenda} from './cx-data.js';
import {cxCategoryDate,cxClassRank,cxRaceDates} from '../cx/presentation.js';
import {cxChampionshipCountryIndex} from '../campeonatos-config.js';

export const PROXIMAS={laterDays:60,recentDays:3,minRows:6,maxRows:10,maxRecent:5,maxChampionshipsPerDay:5};
const DAY=86400000;
const dayTime=key=>Date.parse(`${key}T12:00:00Z`);
export const addDays=(key,n)=>new Date(dayTime(key)+n*DAY).toISOString().slice(0,10);
export const dayDiff=(from,to)=>Math.round((dayTime(to)-dayTime(from))/DAY);
/** Domingo de la semana de `key`: la semana va de lunes a domingo. */
export const endOfWeek=key=>addDays(key,(7-new Date(dayTime(key)).getUTCDay())%7);

const CX_CHAMPIONSHIP_CLASSES=new Set(['CM','CC','CN']);
const isCxChampionship=race=>CX_CHAMPIONSHIP_CLASSES.has(race?.class);

/**
 * Limita los campeonatos de un mismo día a `max` (por defecto 5), manteniendo el resto
 * de pruebas sin tope y devolviendo los campeonatos sobrantes en su orden de importancia
 * para mostrarlos en el aparte compacto.
 */
export function capChampionships(list,isChampionship,max=PROXIMAS.maxChampionshipsPerDay) {
  const kept=[],overflow=[];
  let champs=0;
  for(const item of list) {
    if(isChampionship(item)) {
      if(champs<max){kept.push(item);champs++;}
      else overflow.push(item);
    } else {
      kept.push(item);
    }
  }
  return {kept,overflow};
}

/** Limita a `max` campeonatos por fecha de inicio en una lista plana («Más adelante»). */
export function capRowsChampionships(list,isChampionship,dateOf,max=PROXIMAS.maxChampionshipsPerDay) {
  const byDate=new Map(),kept=[];
  for(const item of list) {
    if(isChampionship(item)) {
      const key=dateOf(item),count=byDate.get(key)||0;
      if(count>=max)continue;
      byDate.set(key,count+1);
    }
    kept.push(item);
  }
  return kept;
}

// Nivel de la prueba: 0 Mundial, Copa del Mundo y Europeo; 1 C1; 2 Campeonatos
// nacionales y otros Continentales; 3 C2; 4 NAC (nunca tarjeta propia: se
// agrupan en una línea). Sale del orden de clases de la agenda.
function cxTier(race) {
  const rank=cxClassRank(race);
  if(rank<=2)return 0;
  if(rank===3)return 1;
  if(rank===5||rank===6)return 2;
  if(rank===4)return 3;
  return 4;
}

/** Primer y último día de la prueba (fechas de sus categorías y del rango). */
export function raceSpan(race) {
  const dates=[...cxRaceDates(race),race.dateKey,race.endDateKey].filter(Boolean).sort();
  return {start:dates[0],end:dates[dates.length-1]};
}

const cxCnOrder=(a,b)=>a.class==='CN'&&b.class==='CN'?cxChampionshipCountryIndex(a.countryCode)-cxChampionshipCountryIndex(b.countryCode):0;
const compare=(a,b)=>cxClassRank(a)-cxClassRank(b)||cxCnOrder(a,b)||String(a.dateKey).localeCompare(String(b.dateKey))||String(a.name).localeCompare(String(b.name));
const byDate=(a,b)=>raceSpan(a).start.localeCompare(raceSpan(b).start)||compare(a,b);

/**
 * Estructura de la página para ciclocross.
 * @param rows pruebas de la temporada (cxSeasonRows)
 * @param todayKey día local de hoy
 * @param options.filtered hay un filtro de nivel activo: «Esta semana» lleva siempre dos tarjetas por día (las de mayor
 *   nivel que queden)
 * @returns {{week:[{date,cards,national}],weekIsNext,later:{feature,featureGrouped,rows},recent}} (`weekIsNext`: sin pruebas de hoy al
 *   domingo, `week` lleva la próxima cita)
 */
export function proximasCx(rows,todayKey,lang='es',{filtered=false}={}) {
  const races=rows.filter(race=>cxListedInAgenda(race,lang)).map(race=>({race,...raceSpan(race)}));
  const weekEnd=endOfWeek(todayKey),laterEnd=addDays(todayKey,PROXIMAS.laterDays),recentStart=addDays(todayKey,-PROXIMAS.recentDays);

  // Esta semana: una prueba en marcha va en «hoy»; una de varios días, en su primer día.
  const byDay=new Map();
  for(const {race,start,end} of races) {
    if(end<todayKey||start>weekEnd)continue;
    const day=start<todayKey?todayKey:start;
    if(!byDay.has(day))byDay.set(day,[]);
    byDay.get(day).push(race);
  }
  let week=[...byDay.keys()].sort().map(date=>{
    const list=byDay.get(date).sort(compare);
    const {kept}=capChampionships(list.filter(race=>cxTier(race)<4),isCxChampionship);
    // Con un filtro activo hay siempre dos tarjetas por día: las nacionales de mayor nivel suben a tarjeta si faltan.
    const promoted=filtered?list.filter(race=>cxTier(race)===4).slice(0,Math.max(0,2-kept.length)):[];
    const cardSet=new Set([...kept,...promoted]);
    return {date,cards:list.filter(race=>cardSet.has(race)),national:list.filter(race=>!cardSet.has(race))};
  });

  // Más adelante: todas las categorías por fecha (las nacionales también); los filtros están para acotar.
  let eligible=races.filter(({start})=>start>weekEnd&&start<=laterEnd).map(item=>item.race).sort(byDate);
  // Destacada: la primera prueba del nivel más alto disponible; con varias el mismo día, todas.
  const pickFeature=list=>{
    const top=list.length?Math.min(...list.map(cxTier)):null;
    const first=top==null?null:list.find(race=>cxTier(race)===top);
    return first?list.filter(race=>cxTier(race)===top&&raceSpan(race).start===raceSpan(first).start):[];
  };
  let feature=pickFeature(eligible),weekIsNext=false;
  // Sin pruebas de hoy al domingo, la destacada de «Más adelante» sube a «Próxima cita» y no se repite abajo.
  if(!week.length&&feature.length) {
    const {kept,overflow}=capChampionships(feature,isCxChampionship);
    week=[{date:raceSpan(feature[0]).start,cards:kept,national:overflow}];
    weekIsNext=true;
    eligible=eligible.filter(race=>!feature.includes(race));
    feature=pickFeature(eligible);
  }
  const {kept:featureCards,overflow:featureGrouped}=capChampionships(feature,isCxChampionship);
  const later={
    feature:featureCards,
    featureGrouped,
    rows:capRowsChampionships(eligible.filter(race=>!feature.includes(race)),isCxChampionship,race=>raceSpan(race).start).slice(0,PROXIMAS.maxRows),
  };

  // Recientes: terminadas en los últimos días, las de más nivel primero.
  let recent=races.filter(({end})=>end<todayKey&&end>=recentStart).map(item=>item.race)
    .sort((a,b)=>cxTier(a)-cxTier(b)||raceSpan(b).end.localeCompare(raceSpan(a).end)||compare(a,b)).slice(0,PROXIMAS.maxRecent);
  // Un mínimo, como Últimos resultados y Vídeos: con menos de maxRecent, se completa con las últimas terminadas antes de
  // esos días que pasen el filtro, de cualquier fecha.
  if(recent.length<PROXIMAS.maxRecent) {
    const older=races.filter(({end})=>end<recentStart).map(item=>item.race)
      .sort((a,b)=>raceSpan(b).end.localeCompare(raceSpan(a).end)||cxTier(a)-cxTier(b)||compare(a,b));
    recent=[...recent,...older.slice(0,PROXIMAS.maxRecent-recent.length)];
  }
  return {week,weekIsNext,later,recent};
}

/**
 * Material de TV de una prueba que ya ha terminado o cuya ventana ha pasado (Próximas de carretera y ciclocross):
 *  'videos'  prueba completa y con vídeos: «Vídeos» en el lugar de TV;
 *  'hidden'  sin completar y con la ventana cerrada (meta estimada o fin de la última categoría): ni TV ni vídeos;
 *  'tv'      en otro caso: TV como siempre.
 * `windowEnd` en milisegundos, o null si no se conoce (entonces nunca es 'hidden').
 */
export function finishedMaterial({complete,hasVideos,windowEnd},at=new Date()) {
  if(complete&&hasVideos)return 'videos';
  if(!complete&&Number.isFinite(windowEnd)&&new Date(at).getTime()>=windowEnd)return 'hidden';
  return 'tv';
}

const CX_RESULTS_STATUSES=['official','provisional'];
/** Alguna categoría con resultados publicados: activa Resultados en la tarjeta de Esta semana. */
export function cxHasResults(race) {
  return (race.cx_race_categories||[]).some(c=>CX_RESULTS_STATUSES.includes(c.resultsStatus));
}

/** Completa: no cancelada, con al menos una categoría activa y todas con resultados publicados. */
function cxRaceComplete(race) {
  if(race.isCancelled)return false;
  const active=(race.cx_race_categories||[]).filter(c=>!c.isCancelled);
  return active.length>0&&active.every(c=>CX_RESULTS_STATUSES.includes(c.resultsStatus));
}
/**
 * Fin de la ventana: inicio más duración de la última categoría no cancelada del último día (la de hora más tardía).
 * Ms, o null si no se conoce la hora o la duración.
 */
function cxWindowEnd(race) {
  const categories=(race.cx_race_categories||[]).filter(c=>!c.isCancelled&&!race.isCancelled);
  if(!categories.length)return null;
  const lastDay=categories.map(c=>cxCategoryDate(race,c)).sort().at(-1);
  const day=categories.filter(c=>cxCategoryDate(race,c)===lastDay);
  const starts=day.map(c=>Date.parse(c.startTimeUtc));
  if(starts.some(start=>!Number.isFinite(start)))return null;
  const last=starts.indexOf(Math.max(...starts));
  const minutes=day[last].durationMinutes;
  return Number.isFinite(minutes)?starts[last]+minutes*60000:null;
}

/**
 * Materiales de una prueba, en el orden de la página: dorsales (si hay lista),
 * horarios, guía técnica, mapa y TV. Un material figura si lo tiene alguna
 * categoría o documento de la prueba. Con todas las categorías ya resueltas,
 * se ocultan todos los materiales salvo Vídeos (y Resultados en la tarjeta);
 * con la ventana cerrada sin completar, no figura TV (finishedMaterial).
 */
export function cxMaterials(race,at=new Date()) {
  const complete=cxRaceComplete(race);
  if(complete)return (race.cx_videos||[]).length>0?['videos']:[];
  const categories=(race.cx_race_categories||[]).filter(c=>!c.isCancelled);
  const docs=new Set((race.assets||[]).map(asset=>asset.type));
  const found=[];
  if(categories.some(c=>c.startlistImportedAt))found.push('list');
  if(categories.some(c=>c.startTimeUtc))found.push('schedule');
  if(docs.has('technicalGuide'))found.push('guide');
  if(docs.has('map'))found.push('map');
  const tv=['confirmed_time','confirmed_notime'].includes(race.tvStatus)||(race.cx_broadcasts||[]).length>0;
  const estado=finishedMaterial({complete,hasVideos:(race.cx_videos||[]).length>0,windowEnd:cxWindowEnd(race)},at);
  if(estado==='videos')found.push('videos');
  else if(estado==='tv'&&tv)found.push('tv');
  return found;
}

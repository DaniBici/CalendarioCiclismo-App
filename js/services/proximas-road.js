// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — selección de las pruebas de carretera (sin DOM)
//  Mismas franjas que ciclocross (services/proximas.js), con el nivel de la
//  tabla única de la web (services/race-order.js) y los materiales de una
//  prueba de carretera. docs/plans/proximas-carreras-home.md.
//
//  Cada fila es una carrera con sus jornadas:
//  {id,name,nameEn,slug,slugEn,year,startDate,endDate,raceFormat,uciCategory,eventClass,gender,
//   countryCode,colorHex,logoUrl,hideFlag,isCancelled,isGrandTour,startlistImportedAt,
//   startlistProvisional,hasResults,hasVideos,days:[{id,slug,slugEn,dateKey,stageNumber,isRestDay,
//   isCancelledDay,hasProfile,hasRoute,hasResults,hasStartOrder,estimatedFinishTimeUtc,tvStatus,finishLocation,finishLocationEn}]}
//  `hasResults` (prueba) y `hasResults` (jornada) y `hasVideos` vienen de tools/publicacion/portada.sql; en la
//  web de reserva, de roadWithResults y de js/proximas.js.
// ─────────────────────────────────────────────────────────────────
import {raceCategoryRank} from './race-order.js';
import {championshipCountryIndex} from '../campeonatos-config.js';
import {addDays,capChampionships,capRowsChampionships,dayDiff,endOfWeek,finishedMaterial,PROXIMAS} from './proximas.js';

const PROXIMAS_ROAD={weekMinCards:4,recentMin:3};

/**
 * Nivel: 0 Grandes Vueltas, Mundiales y WorldTour; 1 Europeo y ProSeries;
 * 2 .1, otros Continentales y Nacionales; 3 el resto (.2 y menores).
 */
function roadTier(race) {
  const rank=raceCategoryRank(race);
  if(rank<=5)return 0;
  if(rank<=8)return 1;
  if(rank<=12)return 2;
  return 3;
}

const GROUPED=new Set(['CN','CC','WC','JO','JC','JR']);
const DISCIPLINE=/\s+(línea|linea|CRI|contrarreloj|ruta|fondo|time trial|road race|ITT|TTT)\b.*$/i;
const baseName=name=>String(name||'').replace(DISCIPLINE,'').trim();

/**
 * Los campeonatos vienen como carreras sueltas (línea y CRI, masculino, femenino,
 * sub23): se agrupan en un evento por país y año, con la primera carrera como ficha.
 */
// Campeonatos del mismo país y año que empiezan más de 7 días después de acabar el anterior son eventos distintos.
const CHAMPIONSHIP_GAP_DAYS=7;
function championshipEventKeys(races) {
  const buckets=new Map(),keys=new Map();
  for(const race of races) {
    if(!GROUPED.has(race.uciCategory))continue;
    const key=`${race.uciCategory}|${race.countryCode}|${race.year}|${baseName(race.name)}`;
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(race);
  }
  for(const [key,list] of buckets) {
    let cluster=0,last=null;
    const sorted=[...list].sort((a,b)=>String(a.startDate).localeCompare(String(b.startDate))||String(a.id).localeCompare(String(b.id)));
    for(const race of sorted) {
      const end=race.endDate||race.startDate;
      if(last!==null&&dayDiff(last,race.startDate)>CHAMPIONSHIP_GAP_DAYS){cluster++;last=end;}
      else if(last===null||end>last)last=end;
      keys.set(race,`${key}|${cluster}`);
    }
  }
  return keys;
}

function groupChampionships(races) {
  const groups=new Map(),result=[],eventKeys=championshipEventKeys(races);
  for(const race of races) {
    if(!GROUPED.has(race.uciCategory)){result.push(race);continue;}
    const key=eventKeys.get(race);
    if(!groups.has(key)){const group={members:[],slot:result.length};groups.set(key,group);result.push(null);}
    groups.get(key).members.push(race);
  }
  for(const group of groups.values()) {
    const members=[...group.members].sort((a,b)=>String(a.startDate).localeCompare(String(b.startDate))||String(a.id).localeCompare(String(b.id)));
    const first=members[0];
    result[group.slot]=members.length===1?first:{
      ...first,id:`group:${first.id}`,name:baseName(first.name),nameEn:baseName(first.nameEn)||null,
      startDate:members.map(m=>m.startDate).sort()[0],
      endDate:members.map(m=>m.endDate||m.startDate).sort().at(-1),
      gender:null,days:members.flatMap(m=>m.days||[]),members,isGroup:true,
    };
  }
  return result;
}

export const roadSpan=race=>({start:race.startDate,end:race.endDate||race.startDate});
export const liveDays=race=>(race.days||[]).filter(day=>!day.isRestDay&&!day.isCancelledDay);
export const isStageRace=race=>race.raceFormat!=='one_day'&&!race.isGroup;

/**
 * Etapas de una prueba por etapas en un día: [{n,suffix}] por orden (un doble sector, «3A» y «3B»), 'rest' si ese día
 * solo hay descanso, null si no hay jornadas numeradas ese día (la tarjeta vuelve al recuento de etapas).
 */
export function stagesOnDate(race,date) {
  const onDate=(race.days||[]).filter(day=>day.dateKey===date);
  const live=onDate.filter(day=>!day.isRestDay&&!day.isCancelledDay&&day.stageNumber!=null&&day.stageNumber!=='');
  if(!live.length)return onDate.length&&onDate.every(day=>day.isRestDay)?'rest':null;
  const byNumber=new Map();
  for(const day of live){const n=Number(day.stageNumber);byNumber.set(n,(byNumber.get(n)||0)+1);}
  const SUFFIXES='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return [...byNumber.keys()].sort((a,b)=>a-b)
    .flatMap(n=>byNumber.get(n)===1?[{n,suffix:''}]:Array.from({length:byNumber.get(n)},(_,i)=>({n,suffix:SUFFIXES[i]||''})));
}

const isRoadChampionship=race=>GROUPED.has(race?.uciCategory);
const roadCnOrder=(a,b)=>a.uciCategory==='CN'&&b.uciCategory==='CN'?championshipCountryIndex(a.countryCode)-championshipCountryIndex(b.countryCode):0;
const compare=(a,b)=>roadTier(a)-roadTier(b)||raceCategoryRank(a)-raceCategoryRank(b)||roadCnOrder(a,b)||(a.gender==='female')-(b.gender==='female')||String(a.name).localeCompare(String(b.name));
const byDate=(a,b)=>roadSpan(a).start.localeCompare(roadSpan(b).start)||compare(a,b);

/**
 * Estructura de la página para carretera.
 * @param rows carreras con sus jornadas (ver arriba)
 * @param todayKey día local de hoy
 * @returns {{week:[{date,cards,national}],weekIsNext,later:{feature,featureGrouped,rows},recent}} (`weekIsNext`: sin pruebas de hoy al
 *   domingo, `week` lleva la próxima cita)
 */
export function proximasRoad(rows,todayKey) {
  const races=groupChampionships(rows.filter(race=>!race.isCancelled&&race.startDate)).map(race=>({race,...roadSpan(race)}));
  const weekEnd=endOfWeek(todayKey),laterEnd=addDays(todayKey,PROXIMAS.laterDays),recentStart=addDays(todayKey,-PROXIMAS.recentDays);

  // Esta semana: lo de nivel 0 a 2 son tarjetas; el resto, una línea, salvo si hay pocas tarjetas.
  // Los campeonatos se limitan a 5 por día (los más importantes); los sobrantes pasan a la línea compacta.
  const inWeek=races.filter(({start,end})=>end>=todayKey&&start<=weekEnd).map(item=>item.race);
  const strong=inWeek.filter(race=>roadTier(race)<=2).length;
  const cardTier=strong<PROXIMAS_ROAD.weekMinCards?3:2;
  const byDay=new Map();
  for(const race of inWeek) {
    const start=roadSpan(race).start,day=start<todayKey?todayKey:start;
    if(!byDay.has(day))byDay.set(day,[]);
    byDay.get(day).push(race);
  }
  let week=[...byDay.keys()].sort().map(date=>{
    const list=byDay.get(date).sort(compare);
    const {kept}=capChampionships(list.filter(race=>roadTier(race)<=cardTier),isRoadChampionship);
    const cardSet=new Set(kept);
    return {date,cards:list.filter(race=>cardSet.has(race)),national:list.filter(race=>!cardSet.has(race))};
  });

  // Más adelante: todas las categorías por fecha (los .1 y .2 también); la destacada es la primera prueba del nivel más
  // alto disponible (con varias el mismo día, todas).
  let eligible=races.filter(({start})=>start>weekEnd&&start<=laterEnd).map(item=>item.race).sort(byDate);
  const pickFeature=list=>{
    const top=list.length?Math.min(...list.map(roadTier)):null;
    const first=top==null?null:list.find(race=>roadTier(race)===top);
    return first?list.filter(race=>roadTier(race)===top&&roadSpan(race).start===roadSpan(first).start):[];
  };
  let feature=pickFeature(eligible),weekIsNext=false;
  // Sin pruebas de hoy al domingo, la destacada de «Más adelante» sube a «Próxima cita» y no se repite abajo.
  if(!week.length&&feature.length) {
    const {kept,overflow}=capChampionships(feature,isRoadChampionship);
    week=[{date:roadSpan(feature[0]).start,cards:kept,national:overflow}];
    weekIsNext=true;
    eligible=eligible.filter(race=>!feature.includes(race));
    feature=pickFeature(eligible);
  }
  const {kept:featureCards,overflow:featureGrouped}=capChampionships(feature,isRoadChampionship);
  const later={
    feature:featureCards,
    featureGrouped,
    rows:capRowsChampionships(eligible.filter(race=>!feature.includes(race)),isRoadChampionship,race=>roadSpan(race).start).slice(0,PROXIMAS.maxRows),
  };

  // Recientes: terminadas en los últimos días; los niveles bajos solo si hay pocas.
  const finished=races.filter(({end})=>end<todayKey&&end>=recentStart).map(item=>item.race);
  const strongFinished=finished.filter(race=>roadTier(race)<=2);
  let recent=(strongFinished.length>=PROXIMAS_ROAD.recentMin?strongFinished:finished)
    .sort((a,b)=>roadTier(a)-roadTier(b)||roadSpan(b).end.localeCompare(roadSpan(a).end)||compare(a,b)).slice(0,PROXIMAS.maxRecent);
  // Un mínimo, como Últimos resultados y Vídeos: con menos de maxRecent, se completa con las últimas terminadas antes de
  // esos días que pasen el filtro, de cualquier fecha (js/proximas.js carga hacia atrás las que falten).
  if(recent.length<PROXIMAS.maxRecent) {
    const older=races.filter(({end})=>end<recentStart).map(item=>item.race)
      .sort((a,b)=>roadSpan(b).end.localeCompare(roadSpan(a).end)||compare(a,b));
    recent=[...recent,...older.slice(0,PROXIMAS.maxRecent-recent.length)];
  }
  return {week,weekIsNext,later,recent};
}

/** Prueba completa: todas sus jornadas de competición (sin descanso ni cancelación) tienen clasificación.
 *  En una vuelta por etapas, si aún quedan días sin publicar hasta `endDate` (`today < end` y ninguna jornada
 *  publicada alcanza `endDate`), todavía no ha terminado. */
function roadComplete(race,today) {
  const days=liveDays(race);
  if(!days.length||!days.every(day=>day.hasResults))return false;
  if(!isStageRace(race))return true;
  const {end}=roadSpan(race);
  return today>=end||(race.days||[]).some(day=>String(day.dateKey||'')>=end);
}

const todayLiveStages=(race,today)=>liveDays(race).filter(day=>day.dateKey===today);
const todayStagesFinished=(race,today)=>{const list=todayLiveStages(race,today);return list.length>0&&list.every(day=>day.hasResults);};

/** Meta estimada (ms) de la última jornada de competición publicada de la prueba; null si no se conoce. */
function roadFinishMs(race) {
  const last=[...liveDays(race)].sort((a,b)=>String(a.dateKey).localeCompare(String(b.dateKey))||String(a.id).localeCompare(String(b.id))).at(-1);
  const ms=Date.parse(last?.estimatedFinishTimeUtc);
  return Number.isFinite(ms)?ms+30*60000:null;
}

const dateKeyOf=at=>`${at.getFullYear()}-${String(at.getMonth()+1).padStart(2,'0')}-${String(at.getDate()).padStart(2,'0')}`;
const dayByDate=(a,b)=>String(a.dateKey||'').localeCompare(String(b.dateKey||''))||String(a.id).localeCompare(String(b.id));

/** Jornada con orden de salida de hoy o la siguiente pendiente que lo tenga; null si no queda ninguna. */
export function startOrderDay(race,at=new Date()) {
  const today=dateKeyOf(at);
  return liveDays(race).filter(day=>day.hasStartOrder&&!day.hasResults&&String(day.dateKey||'')>=today).sort(dayByDate)[0]||null;
}

/** Jornada de vídeo a la que enlaza «Vídeos»: en un día intermedio ya terminado con vídeo propio, esa etapa;
 *  en una prueba de un día, su jornada; con la vuelta completa, null (abre la competición). */
export function roadVideoDay(race,at=new Date()) {
  const today=dateKeyOf(at);
  if(isStageRace(race)&&!roadComplete(race,today)&&todayStagesFinished(race,today)) {
    return todayLiveStages(race,today).filter(day=>day.hasVideos).sort(dayByDate).at(-1)||null;
  }
  const live=liveDays(race);
  return !isStageRace(race)&&!race.isGroup&&live.length===1?live[0]:null;
}

/**
 * «Así está la carrera»: prueba por etapas en curso con clasificaciones de una etapa anterior y ninguna de las
 * jornadas de hoy (aún sin disputar, o día de descanso). El trofeo lleva entonces a la General de la última etapa
 * con clasificación.
 */
export function roadStandings(race,at=new Date()) {
  if(!isStageRace(race))return false;
  const today=dateKeyOf(at),{start,end}=roadSpan(race),days=liveDays(race);
  if(today<start||today>end)return false;
  return days.some(day=>day.hasResults&&String(day.dateKey||'')<today)&&!days.some(day=>day.dateKey===today&&day.hasResults);
}

/**
 * Materiales de una prueba, en el orden de la página: inscritos (lista provisional)
 * o dorsales (oficial), orden de salida, recorrido, perfil y TV; con la prueba completa y vídeos, Vídeos
 * en el lugar de TV (finishedMaterial). `kind` de la lista: 'entries' o 'bibs'.
 * En cualquier prueba (un día o último día de vuelta por etapas) ya resuelta con todos sus resultados publicados,
 * se ocultan todos los materiales salvo Vídeos (y Resultados en la tarjeta).
 * En un día intermedio ya terminado de una vuelta por etapas, se ocultan los materiales del día acabado (TV,
 * orden de salida ya disputado y Dorsales al cerrar el 2.º día) y siguen solo los de las etapas pendientes
 * (o Vídeos si la etapa terminada hoy tiene vídeo).
 * Con la prueba en marcha (hoy entre la salida y la llegada), el perfil es singular: lleva al de la jornada
 * del día (o la siguiente pendiente si hoy ya terminó), no a la competición.
 */
export function roadMaterials(race,at=new Date()) {
  const today=dateKeyOf(at);
  const complete=roadComplete(race,today);
  if(!race.isGroup&&complete)return race.hasVideos?[{key:'videos'}]:[];
  const days=liveDays(race),found=[],{start,end}=roadSpan(race);
  const stageRace=isStageRace(race);
  const todayFinished=stageRace&&todayStagesFinished(race,today);
  const activeDays=stageRace?days.filter(day=>!day.hasResults&&String(day.dateKey||'')>=today):days;
  if(race.startlistImportedAt&&(!stageRace||(todayFinished?today<addDays(start,1):today<=addDays(start,1)))) {
    found.push({key:'list',kind:race.startlistProvisional?'entries':'bibs'});
  }
  if(startOrderDay(race,at))found.push({key:'startOrder'});
  if(stageRace&&activeDays.some(day=>day.hasRoute))found.push({key:'route'});
  // En vueltas por etapas, Perfil solo existe en días de carrera; siempre en singular.
  const hasProfile=stageRace?activeDays.some(day=>day.dateKey===today&&day.hasProfile):activeDays.some(day=>day.hasProfile);
  if(hasProfile)found.push({key:'profile'});
  if(todayFinished) {
    if(todayLiveStages(race,today).some(day=>day.hasVideos))found.push({key:'videos'});
  } else {
    const estado=finishedMaterial({complete,hasVideos:!!race.hasVideos,windowEnd:roadFinishMs(race)},at);
    if(estado==='videos')found.push({key:'videos'});
    else if(estado==='tv'&&activeDays.some(day=>['confirmed_time','confirmed_notime'].includes(day.tvStatus)))found.push({key:'tv'});
  }
  return found;
}

/**
 * Marca `hasResults` en cada jornada publicada con clasificaciones propias (una fila de race_uci_stages con su
 * raceDayId, o sin raceDayId y con su mismo stageNumber) y en cada carrera con alguna de ellas. Misma regla que la app
 * iOS (StageDetailViewModel, matchingStage). `stageRows`: filas keepForWeb con rowCount > 0 de esas carreras.
 */
export function roadWithResults(rows,stageRows) {
  const porCarrera=new Map();
  for(const stage of stageRows) {
    if(!porCarrera.has(stage.raceId))porCarrera.set(stage.raceId,[]);
    porCarrera.get(stage.raceId).push(stage);
  }
  return rows.map(race=>{
    const stages=porCarrera.get(race.id)||[];
    const days=(race.days||[]).map(day=>({...day,hasResults:stages.some(stage=>stage.raceDayId===day.id
      ||(stage.raceDayId==null&&(stage.stageNumber??null)===(day.stageNumber??null)))}));
    return {...race,days,hasResults:days.some(day=>day.hasResults)};
  });
}

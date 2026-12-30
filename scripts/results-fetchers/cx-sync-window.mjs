import { cxDateInSeason } from '../../js/cx/season.js';
import { cxCategoryTiming } from '../../js/cx/timing.js';
import { smartwebIndexUrl, smartwebLabel } from './smartweb-cx-fetch.mjs';
import { fotofinissLabel, fotofinissResultsUrl } from './fotofiniss-cx-fetch.mjs';
import { raceresultEventUrl, raceresultKey } from './raceresult-cx-fetch.mjs';
import { eqtimingClassKey, eqtimingEventUrl } from './eqtiming-cx-fetch.mjs';
import { sportsoftCompetitionKey, sportsoftRaceUrl } from './sportsoft-cx-fetch.mjs';

const CATEGORIES=new Set(['ME','WE','MU','WU','MJ','WJ']);
const MADRID_DATE=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'});
// Proveedores con clasificación live de meta (`acn` y `chronorace_xco`): cadencia de 1 min
// alrededor del final estimado mientras la manga no sea oficial; fuera de ese tramo rige el enlace.
const LIVE_ARRIVAL_BEFORE_MS=10*60000;
const LIVE_ARRIVAL_AFTER_MS=30*60000;

function madridDate(value) {
  const parts=Object.fromEntries(MADRID_DATE.formatToParts(new Date(value)).map(part=>[part.type,part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function nextCivilDate(date) {
  const value=new Date(`${date}T12:00:00Z`);value.setUTCDate(value.getUTCDate()+1);return value.toISOString().slice(0,10);
}
// Margen frente al jitter de systemd (el disparo cae en :01-:04 y lastFetchAt se graba al terminar, en :05-:11).
const INTERVAL_GRACE_MS=15000;
function intervalPending(manga,at,interval) {
  const last=manga.resultsLastFetchAt?Date.parse(manga.resultsLastFetchAt):NaN;
  return Number.isFinite(last)&&at-last<Math.max(0,interval*60000-INTERVAL_GRACE_MS);
}

/** Solo decide; nunca cambia resultsStatus ni deduce una llegada desde una fecha. */
export function cxSyncDecision(race,manga,link,{now=new Date(),manual=false}={}) {
  const skip=(reason,review=false)=>({due:false,reason,review});
  let validSeason=false;
  try{validSeason=cxDateInSeason(race.seasonKey,race.dateKey)&&cxDateInSeason(race.seasonKey,race.endDateKey||race.dateKey)
    &&cxDateInSeason(race.seasonKey,manga.dateKey||race.dateKey);}catch{}
  if(!validSeason||race.editorialStatus!=='published'||race.isCancelled||manga.isCancelled||!CATEGORIES.has(manga.category)
    ||manga.raceId!==race.id||(manga.dateKey||race.dateKey)<race.dateKey||(manga.dateKey||race.dateKey)>(race.endDateKey||race.dateKey))return skip('Carrera/manga fuera de alcance');
  const acnLink=link?.provider==='acn',wiclaxLink=link?.provider==='wiclax',kbwbLink=link?.provider==='kbwb',smartwebLink=link?.provider==='smartweb',golazoLink=link?.provider==='golazo',zone4Link=link?.provider==='zone4',chronoraceXcoLink=link?.provider==='chronorace_xco',fotofinissLink=link?.provider==='fotofiniss',raceresultLink=link?.provider==='raceresult',eqtimingLink=link?.provider==='eqtiming',sportsoftLink=link?.provider==='sportsoft';
  if(!link||link.raceId!==race.id)return skip(acnLink?'Enlace ACN CX inválido':wiclaxLink?'Enlace Wiclax CX inválido':kbwbLink?'Enlace KBWB CX inválido':smartwebLink?'Enlace smartweb CX inválido':golazoLink?'Enlace Golazo CX inválido':zone4Link?'Enlace Zone4 CX inválido':chronoraceXcoLink?'Enlace Chronorace xco CX inválido':fotofinissLink?'Enlace fotofiniss CX inválido':raceresultLink?'Enlace RaceResult CX inválido':eqtimingLink?'Enlace EQ Timing CX inválido':sportsoftLink?'Enlace SportSoft CX inválido':'Enlace DataRide CX inválido',true);
  if(acnLink){
    // Sin evento ACN público (X2O Badkamers Trofee), basta el contexto con fecha AAAAMMDD_<serie>.
    const validEvent=link.eventId==null?/^\d{8}_[a-z0-9]{2,20}$/.test(String(link.ctx??'')):/^[1-9]\d{5,19}$/.test(String(link.eventId));
    if(!validEvent||!link.ctx)return skip('Enlace ACN CX inválido',true);
  }else if(wiclaxLink){
    if(!/^https:\/\/\S+$/.test(String(link.sourceUrl??''))||!Object.keys(link.categoryKeys||{}).length)return skip('Enlace Wiclax CX inválido',true);
  }else if(kbwbLink){
    const keys=Object.keys(link.categoryKeys||{});
    if(!keys.length||keys.some(key=>!/^[1-9]\d{0,9}$/.test(key)))return skip('Enlace KBWB CX inválido',true);
  }else if(smartwebLink){
    let indexUrl=null;try{indexUrl=smartwebIndexUrl(link.sourceUrl);}catch{}
    const keys=Object.keys(link.categoryKeys||{});
    if(indexUrl!==link.sourceUrl||!keys.length||keys.some(key=>key!==smartwebLabel(key)))return skip('Enlace smartweb CX inválido',true);
  }else if(golazoLink){
    const keys=Object.keys(link.categoryKeys||{});
    if(!/^https:\/\/[a-z0-9.-]+\/$/.test(String(link.sourceUrl??''))||!keys.length||keys.some(key=>!/^uitslagen-[a-z0-9-]+$/.test(key)))return skip('Enlace Golazo CX inválido',true);
  }else if(zone4Link){
    const keys=Object.keys(link.categoryKeys||{});
    if(!keys.length||keys.some(key=>!/^\d{4}-\d{2}-\d{2}\/[0-9a-f]{8}\/\S.*$/.test(key)))return skip('Enlace Zone4 CX inválido',true);
  }else if(chronoraceXcoLink){
    if(!/^\d{8}_[a-z0-9]{2,20}$/.test(String(link.ctx??''))||Object.keys(link.categoryKeys||{}).length)return skip('Enlace Chronorace xco CX inválido',true);
  }else if(fotofinissLink){
    let resultsUrl=null;try{resultsUrl=fotofinissResultsUrl(link.sourceUrl);}catch{}
    const keys=Object.keys(link.categoryKeys||{});
    if(resultsUrl!==link.sourceUrl||!keys.length||keys.some(key=>key!==fotofinissLabel(key)))return skip('Enlace fotofiniss CX inválido',true);
  }else if(raceresultLink){
    let eventUrl=null;try{eventUrl=raceresultEventUrl(link.sourceUrl);}catch{}
    const keys=Object.keys(link.categoryKeys||{});const validKey=key=>{try{return raceresultKey(key).key===key;}catch{return false;}};
    if(eventUrl!==link.sourceUrl||!keys.length||!keys.every(validKey))return skip('Enlace RaceResult CX inválido',true);
  }else if(eqtimingLink){
    let eventUrl=null;try{eventUrl=eqtimingEventUrl(link.sourceUrl);}catch{}
    const keys=Object.keys(link.categoryKeys||{});const validKey=key=>{try{return eqtimingClassKey(key)===key;}catch{return false;}};
    if(eventUrl!==link.sourceUrl||!keys.length||!keys.every(validKey))return skip('Enlace EQ Timing CX inválido',true);
  }else if(sportsoftLink){
    let raceUrl=null;try{raceUrl=sportsoftRaceUrl(link.sourceUrl);}catch{}
    const keys=Object.keys(link.categoryKeys||{});const validKey=key=>{try{return sportsoftCompetitionKey(key)===key;}catch{return false;}};
    if(raceUrl!==link.sourceUrl||!keys.length||!keys.every(validKey))return skip('Enlace SportSoft CX inválido',true);
  }else if(link.disciplineId!==3||!Number.isSafeInteger(link.competitionId)||link.competitionId<=0
    ||!Number.isSafeInteger(link.seasonId)||link.seasonId<=0)return skip('Enlace DataRide CX inválido',true);
  if(manga.resultsLockedAt)return skip('Resultados protegidos por revisión administrativa');
  if(manual)return {due:true,reason:'Solicitud administrativa: omite ventana y cadencia'};
  if(!link.syncEnabled)return skip('Recogida automática desactivada');
  const start=link.syncStartOffsetMinutes??-15,stop=link.syncStopOffsetMinutes??720,interval=link.syncIntervalMinutes??5;
  if(!Number.isInteger(start)||start< -1440||start>1440||!Number.isInteger(stop)||stop<0||stop>2880||stop<start
    ||!Number.isInteger(interval)||interval<1||interval>240)return skip('Ventana/cadencia inválida',true);
  const at=new Date(now).getTime();
  if(!Number.isFinite(at))return skip('Fecha de evaluación inválida',true);
  const timing=cxCategoryTiming(race,manga,now);
  if(timing.estimatedEndTimeUtc){
    const end=Date.parse(timing.estimatedEndTimeUtc),windowStart=end+start*60000,windowEnd=end+stop*60000;
    const window={estimatedEndTimeUtc:timing.estimatedEndTimeUtc,windowStart:new Date(windowStart).toISOString(),windowEnd:new Date(windowEnd).toISOString(),temporalState:timing.temporalState};
    if(at<windowStart)return {...skip('Ventana aún no abierta'),...window};
    if(at>windowEnd)return {...skip('Ventana agotada; revisar pendientes',manga.resultsStatus!=='official'),...window};
    const arrivalLive=(acnLink||chronoraceXcoLink)&&manga.resultsStatus!=='official'&&at>=end-LIVE_ARRIVAL_BEFORE_MS&&at<=end+LIVE_ARRIVAL_AFTER_MS;
    const effectiveInterval=arrivalLive?Math.min(interval,1):interval;
    if(intervalPending(manga,at,effectiveInterval))return {...skip('Intervalo de categoría aún no vencido'),...window};
    return {due:true,reason:'Ventana de recogida activa',...window};
  }

  // Golazo deduce la meta del paso del líder y de la duración: sin final estimado no se consulta.
  if(golazoLink){
    const dateKey=manga.dateKey||race.dateKey,current=madridDate(now);
    return skip('Golazo requiere salida y formato de la manga',current>=dateKey&&current<=nextCivilDate(dateKey)&&manga.resultsStatus==='pending');
  }
  // DataRide crea la competición antes de incorporar cada Race/categoría. Si el
  // programa propio no acredita una duración, se consulta por fecha civil para
  // descubrir las clasificaciones que vayan apareciendo, sin inventar una meta.
  const dateKey=manga.dateKey||race.dateKey,current=madridDate(now),next=nextCivilDate(dateKey);
  const knownStart=Date.parse(manga.startTimeUtc),sourceStart=Number.isFinite(knownStart)?knownStart+start*60000:null;
  const sourceWindow={sourceDriven:true,dateKey,temporalState:timing.temporalState,
    ...(sourceStart===null?{}:{windowStart:new Date(sourceStart).toISOString()})};
  if(current<dateKey)return {...skip('Fecha de la manga aún no alcanzada'),...sourceWindow};
  if(sourceStart!==null&&at<sourceStart)return {...skip('Ventana DataRide por fecha aún no abierta'),...sourceWindow};
  if(current>next)return {...skip('Ventana DataRide por fecha agotada; revisar pendientes',manga.resultsStatus!=='official'),...sourceWindow};
  if(current===next){
    const hour=Number(new Intl.DateTimeFormat('en',{timeZone:'Europe/Madrid',hour:'2-digit',hourCycle:'h23'}).format(new Date(now)));
    if(hour>=12)return {...skip('Ventana DataRide por fecha agotada; revisar pendientes',manga.resultsStatus!=='official'),...sourceWindow};
  }
  if(intervalPending(manga,at,interval))return {...skip('Intervalo de categoría aún no vencido'),...sourceWindow};
  return {due:true,reason:'Ventana DataRide por fecha activa',...sourceWindow};
}

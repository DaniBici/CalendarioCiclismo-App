// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — adaptador de carretera (sin DOM)
//  Nombre, ficha, logo, línea de datos y materiales de una carrera de carretera
//  para el HTML común de js/proximas-html.js. Selección: services/proximas-road.js.
//  Las pruebas por etapas no llevan sede, solo la bandera.
// ─────────────────────────────────────────────────────────────────
import {logoPlaceholderHtml} from './components/logo-placeholder.js';
import {flagIconUrl} from './flag-url.js';
import {needsFemaleMark} from './shared/race-name.js';
import {stageLabel} from './shared/stage-labels.js';
import {countryFlag} from './shared/countries.js';
import {categoryBadge} from './shared/uci-category.js';
import {raceUrl,jornadaUrl,perfilUrl,startlistUrl,startOrderUrl,placeholderStartlistUrl} from './shared/urls.js';
import {t} from './i18n.js';
import {roadSpan,roadMaterials,roadStandings,roadVideoDay,startOrderDay,isStageRace,liveDays,stagesOnDate} from './services/proximas-road.js';
import {proximasHtml,esc,spanText} from './proximas-html.js';

const CHAMPIONSHIP=['CN','CC','WC','JO','JC','JR'];
const flagIsLogo=race=>!race.logoUrl&&CHAMPIONSHIP.includes(race.uciCategory);
const showsFlag=race=>!race.hideFlag&&!!race.countryCode;
const flagLogo=race=>{const url=flagIconUrl(String(race.countryCode||'').toLowerCase());return url?`<img class="prox-flag-logo flag-img--outlined" width="28" height="21" src="${esc(url)}" alt="" loading="lazy" decoding="async">`:'';};
const smallFlag=race=>showsFlag(race)?countryFlag(race.countryCode,{outline:true}):'';

function logoSlot(race) {
  if(race.logoUrl)return `<img class="race-logo-img" src="${esc(race.logoUrl)}" alt="" loading="lazy" onerror="var s=document.createElement('span');s.className='race-logo-img logo-ph';s.setAttribute('aria-hidden','true');this.replaceWith(s)">`;
  return (flagIsLogo(race)&&showsFlag(race)?flagLogo(race):'')||logoPlaceholderHtml('race-logo-img');
}

// «Etapa 3», «Etapa 3A/3B», «Etapa 3/4»; con prólogo, cada pieza entera («Prólogo/Etapa 1»).
const dayStagesText=list=>list.every(({n})=>n!==0)
  ?`${t('stage.stage')} ${list.map(({n,suffix})=>`${n}${suffix}`).join('/')}`
  :list.map(({n,suffix})=>stageLabel(n,suffix)).join('/');

function roadAdapter(lang,currentToday='') {
  const en=lang==='en';
  const name=race=>(en&&race.nameEn)||race.name||'';
  // Una sola jornada: la ficha de la jornada; varias: la de la competición.
  // Sin jornadas publicadas (salvo en Recientes), la prueba no tiene página: la competición está vacía y la
  // jornada da 404. Con lista de inscritos enlaza directamente a la lista (decisión de Dani; js/shared/urls.js,
  // placeholderStartlistUrl); sin ella no es clicable, igual que en el Calendario de Temporada.
  const days=race=>liveDays(race);
  const hasInfo=(race,recent=false)=>recent||days(race).length>0;
  const openTarget=race=>race.isGroup?(race.members?.find(m=>liveDays(m).length>0)||race):race;
  const single=race=>!isStageRace(race)&&!race.isGroup&&days(race).length===1?days(race)[0]:null;
  const place=race=>{const day=single(race);return day?((en&&day.finishLocationEn)||day.finishLocation||''):'';};
  // La página general de una prueba por etapas solo se publica al terminar: mientras tanto, el enlace va a la
  // última jornada con clasificación (/resultados/<prueba>/etapa-N/). Sin esto, el servidor respondía 404 y un
  // script reenviaba, con un parpadeo oscuro y el título «Página no encontrada». Con «Así está la carrera»
  // (roadStandings), la pestaña General de esa etapa.
  const resultsHref=race=>{
    const href=stageResultsHref(race);
    return href&&roadStandings(race)?`${href}#gc`:href;
  };
  const stageResultsHref=race=>{
    const raceSlug=en?(race.slugEn||race.slug):race.slug;
    const base=en?`/en/results/${encodeURIComponent(raceSlug)}/`:`/resultados/${encodeURIComponent(raceSlug)}/`;
    const live=days(race);
    if(!isStageRace(race)||!live.length||live.every(day=>day.hasResults))return base;
    const last=live.filter(day=>day.hasResults)
      .sort((a,b)=>String(a.dateKey).localeCompare(String(b.dateKey))||String(a.id).localeCompare(String(b.id))).at(-1);
    const daySlug=last&&(en?(last.slugEn||last.slug):last.slug);
    return daySlug&&daySlug.startsWith(`${raceSlug}-`)?`${base}${encodeURIComponent(daySlug.slice(raceSlug.length+1))}/`:base;
  };
  // Vídeos (y fallback sin jornadas): la jornada si es una sola, la prueba si tiene varias.
  const dayOrRace=race=>single(race)?jornadaUrl(single(race)):raceUrl(openTarget(race));
  // En una prueba por etapas:
  // - Perfil solo lleva a la jornada cuando hoy es día de carrera (con perfil);
  //   en pruebas de un día abre siempre su perfil.
  // - TV nunca abre la competición: lleva a la jornada en curso si hoy es día
  //   de competición con TV, a la primera jornada pendiente con TV si aún no se
  //   ha disputado (o en día de descanso) y, en pruebas de un día, siempre a su
  //   única jornada (#tv).
  const todayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const sortDays=list=>[...list].sort((a,b)=>
    String(a.dateKey||'').localeCompare(String(b.dateKey||''))
    ||((a.stageNumber??0)-(b.stageNumber??0))
    ||String(a.id).localeCompare(String(b.id)));
  const materialDay=(race,pick,{allowUpcoming=false}={})=>{
    const list=sortDays(days(race).filter(pick));
    const today=currentToday||todayKey(),now=Date.now();
    const todayDays=list.filter(day=>day.dateKey===today);
    if(todayDays.length){
      // Dobles sectores y etapas de hoy ya terminadas: prioriza las pendientes sin clasificación.
      const pendingToday=todayDays.filter(day=>!day.hasResults);
      const live=pendingToday.find(day=>{const end=Date.parse(day.estimatedFinishTimeUtc);return !Number.isFinite(end)||end+30*60000>=now;});
      const chosen=live||pendingToday.at(-1);
      if(chosen)return chosen;
      if(allowUpcoming){
        const nextPending=list.find(day=>!day.hasResults&&String(day.dateKey||'')>today);
        if(nextPending)return nextPending;
      }
      return todayDays.at(-1);
    }
    const one=single(race);
    if(one&&pick(one))return one;
    if(allowUpcoming){
      return list.find(day=>!day.hasResults&&String(day.dateKey||'')>today)
        ||list.find(day=>String(day.dateKey||'')>=today)
        ||list.at(-1)
        ||null;
    }
    return null;
  };
  const tvDay=race=>materialDay(race,day=>['confirmed_time','confirmed_notime'].includes(day.tvStatus),{allowUpcoming:true})
    ||single(race)
    ||sortDays(days(race))[0]
    ||null;
  const profileDay=race=>materialDay(race,day=>day.hasProfile);
  const href={
    list:race=>startlistUrl(race.isGroup?(race.members?.find(m=>m.startlistImportedAt)||race):race),
    startOrder:race=>startOrderUrl(startOrderDay(race)),
    route:race=>raceUrl(openTarget(race)),
    profile:race=>{const day=profileDay(race);return day?perfilUrl(day)+'#pfeProfile':single(race)?perfilUrl(single(race))+'#pfeProfile':raceUrl(openTarget(race));},
    tv:race=>{const day=tvDay(race);return day?jornadaUrl(day)+'#tv':dayOrRace(race);},
    videos:race=>{const day=roadVideoDay(race);return day?jornadaUrl(day)+'#videos':dayOrRace(race);},
  };
  return {
    span:roadSpan,
    name,
    url:(race,{recent=false}={})=>hasInfo(race,recent)?(single(race)?jornadaUrl(single(race)):raceUrl(openTarget(race)))
      :race.isGroup?null:placeholderStartlistUrl(race),
    // «CRI femenina», «Línea sub23 masculina»: la prueba sin el nombre del campeonato.
    eventName(member,group) {
      const full=name(member),base=name(group);
      const rest=full.startsWith(base)?full.slice(base.length).replace(/^\s+(?:-\s+)?/,''):full;
      const event=rest.replace('femenino','femenina').replace('masculino','masculina');
      return event?event.charAt(0).toUpperCase()+event.slice(1):full;
    },
    badge:race=>categoryBadge(race.uciCategory,!race.isGroup&&needsFemaleMark(race)),
    cardLogo:logoSlot,
    cardFlag:race=>flagIsLogo(race)||!showsFlag(race)?'':smallFlag(race),
    rowLogo:logoSlot,
    // Bajo la cabecera de hoy (`date === todayKey`), la etapa de ese día («Etapa 3», «Etapa 3A/3B», «Prólogo», «Descanso»);
    // en días futuros, sin día (la destacada de «Más adelante») o sin jornada numerada ese día, el recuento de etapas.
    subParts(race,{date='',span=true,todayKey:currentToday=''}={}) {
      const {start,end}=roadSpan(race),stages=days(race).length;
      const parts=[];
      if(span&&start!==end)parts.push({html:esc(spanText(start,end)),cls:'prox-strong'});
      if(isStageRace(race)&&stages) {
        const today=date&&date===(currentToday||todayKey())?stagesOnDate(race,date):null;
        parts.push({html:esc(today==='rest'?t('stage.restDay'):today?dayStagesText(today):stages===1?t('next.stage'):t('next.stages',{n:stages}))});
      }
      return parts;
    },
    // Carretera no lleva sede ni «En marcha»: solo la bandera.
    underwayLabel:false,
    rowPlace:()=>'',
    rowFlag:race=>flagIsLogo(race)?'':smallFlag(race),
    flagBesideBadge:true,
    materials:race=>roadMaterials(race,currentToday&&currentToday!==todayKey()?new Date(`${currentToday}T12:00:00`):new Date()).map(m=>({
      key:m.key,
      href:href[m.key](race),
      label:m.key==='list'?t(`next.mat.${m.kind}`):m.key==='profile'?t('next.mat.profile'):m.key==='videos'?t('videos.title'):m.key==='startOrder'?t('assets.startOrder'):t(`next.mat.${m.key}`),
    })),
    resultsHref,
    // Sin jornadas publicadas no hay ficha (el enlace, si lo hay, es la lista de inscritos) ni página de resultados.
    hasPage:race=>hasInfo(race),
    // Mismo trofeo y sitio; solo cambia el texto.
    resultsLabel:race=>roadStandings(race)?t('stage.previousResults'):t('next.mat.results'),
    nationalLabel(count,list=[]) {
      const champs=list.filter(race=>CHAMPIONSHIP.includes(race.uciCategory)).length;
      if(champs&&champs===count)return count===1?t('next.champOne'):t('next.champMore',{n:count});
      return count===1?t('next.roadMoreOne'):t('next.roadMore',{n:count});
    },
    dayUrl:date=>`${en?'/en/today/road/':'/hoy/carretera/'}?date=${date}`,
  };
}

/** Cuerpo de Próximas de carretera. `data`: resultado de proximasRoad(). */
export const proximasRoadHtml=(data,options)=>proximasHtml(data,roadAdapter(options.lang,options.todayKey),options);

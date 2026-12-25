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
import {roadSpan,roadMaterials,roadStandings,startOrderDay,isStageRace,liveDays,stagesOnDate} from './services/proximas-road.js';
import {proximasHtml,esc,spanText} from './proximas-html.js';

const CHAMPIONSHIP=['CN','CC','WC','JO','JC','JR'];
const flagIsLogo=race=>!race.logoUrl&&CHAMPIONSHIP.includes(race.uciCategory);
const showsFlag=race=>!race.hideFlag&&!!race.countryCode;
const flagLogo=race=>{const url=flagIconUrl(String(race.countryCode||'').toLowerCase());return url?`<img class="prox-flag-logo flag-img--outlined" src="${esc(url)}" alt="" loading="lazy" decoding="async">`:'';};
const smallFlag=race=>showsFlag(race)?countryFlag(race.countryCode,{outline:true}):'';

function logoSlot(race) {
  if(race.logoUrl)return `<img class="race-logo-img" src="${esc(race.logoUrl)}" alt="" loading="lazy" onerror="var s=document.createElement('span');s.className='race-logo-img logo-ph';s.setAttribute('aria-hidden','true');this.replaceWith(s)">`;
  return (flagIsLogo(race)&&showsFlag(race)?flagLogo(race):'')||logoPlaceholderHtml('race-logo-img');
}

// «Etapa 3», «Etapa 3A/3B», «Etapa 3/4»; con prólogo, cada pieza entera («Prólogo/Etapa 1»).
const dayStagesText=list=>list.every(({n})=>n!==0)
  ?`${t('stage.stage')} ${list.map(({n,suffix})=>`${n}${suffix}`).join('/')}`
  :list.map(({n,suffix})=>stageLabel(n,suffix)).join('/');

function roadAdapter(lang) {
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
  // TV y Vídeos llevan a lo mismo: la jornada si es una sola, la prueba si tiene varias.
  const dayOrRace=race=>single(race)?jornadaUrl(single(race)):raceUrl(openTarget(race));
  // En una prueba por etapas, el material lleva a la jornada que lo tiene: la
  // siguiente desde hoy o, si ya pasó, la última que lo tenga. TV y perfil
  // aterrizan en su panel (#tv, #pfeProfile).
  const todayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const materialDay=(race,pick)=>{
    const list=days(race).filter(pick).sort((a,b)=>
      String(a.dateKey||'').localeCompare(String(b.dateKey||''))||String(a.id).localeCompare(String(b.id)));
    const today=todayKey(),now=Date.now();
    // Dobles sectores: el día de hoy lleva al sector cuya meta (+30 min) aún no ha pasado.
    const todays=list.filter(day=>day.dateKey===today);
    const live=todays.find(day=>{const end=Date.parse(day.estimatedFinishTimeUtc);return !Number.isFinite(end)||end+30*60000>=now;});
    return live||todays.at(-1)||list.find(day=>String(day.dateKey||'')>=today)||list.at(-1)||null;
  };
  const tvDay=race=>materialDay(race,day=>['confirmed_time','confirmed_notime'].includes(day.tvStatus));
  const routeDay=race=>materialDay(race,day=>day.hasRoute);
  const profileDay=race=>materialDay(race,day=>day.hasProfile);
  const href={
    list:race=>startlistUrl(race.isGroup?(race.members?.find(m=>m.startlistImportedAt)||race):race),
    startOrder:race=>startOrderUrl(startOrderDay(race)),
    route:race=>{const day=routeDay(race);return day?jornadaUrl(day):single(race)?jornadaUrl(single(race)):raceUrl(openTarget(race));},
    profile:race=>{const day=profileDay(race);return day?perfilUrl(day)+'#pfeProfile':single(race)?perfilUrl(single(race)):raceUrl(openTarget(race));},
    tv:race=>{const day=tvDay(race)||single(race);return day?jornadaUrl(day)+'#tv':dayOrRace(race);},
    videos:dayOrRace,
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
    cardLogo:race=>`${logoSlot(race)}${flagIsLogo(race)||!showsFlag(race)?'':`<span>${smallFlag(race)}</span>`}`,
    rowLogo:logoSlot,
    // Bajo la cabecera de un día, la etapa de ese día («Etapa 3», «Etapa 3A/3B», «Prólogo», «Descanso»); sin día (la
    // destacada de «Más adelante») o sin jornada numerada ese día, el recuento de etapas.
    subParts(race,{date='',span=true}={}) {
      const {start,end}=roadSpan(race),stages=days(race).length;
      const parts=[];
      if(span&&start!==end)parts.push({html:esc(spanText(start,end)),cls:'prox-strong'});
      if(isStageRace(race)&&stages) {
        const today=date?stagesOnDate(race,date):null;
        parts.push({html:esc(today==='rest'?t('stage.restDay'):today?dayStagesText(today):stages===1?t('next.stage'):t('next.stages',{n:stages}))});
      }
      return parts;
    },
    // Carretera no lleva sede ni «En marcha»: solo la bandera.
    underwayLabel:false,
    rowPlace:()=>'',
    rowFlag:race=>flagIsLogo(race)?'':smallFlag(race),
    flagBesideBadge:true,
    materials:race=>roadMaterials(race).map(m=>({
      key:m.key,
      href:href[m.key](race),
      label:m.key==='list'?t(`next.mat.${m.kind}`):m.key==='profile'?t(m.plural?'next.mat.profiles':'next.mat.profile'):m.key==='videos'?t('videos.title'):m.key==='startOrder'?t('assets.startOrder'):t(`next.mat.${m.key}`),
    })),
    resultsHref,
    // Sin jornadas publicadas no hay ficha (el enlace, si lo hay, es la lista de inscritos) ni página de resultados.
    hasPage:race=>hasInfo(race),
    // Mismo trofeo y sitio; solo cambia el texto.
    resultsLabel:race=>roadStandings(race)?t('stage.previousResults'):t('next.mat.results'),
    nationalLabel:count=>count===1?t('next.roadMoreOne'):t('next.roadMore',{n:count}),
    dayUrl:date=>`${en?'/en/today/road/':'/hoy/carretera/'}?date=${date}`,
  };
}

/** Cuerpo de Próximas de carretera. `data`: resultado de proximasRoad(). */
export const proximasRoadHtml=(data,options)=>proximasHtml(data,roadAdapter(options.lang),options);

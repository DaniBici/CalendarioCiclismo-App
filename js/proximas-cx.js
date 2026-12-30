// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — adaptador de ciclocross (sin DOM)
//  Nombre, ficha, logo, línea de datos y materiales de una prueba de ciclocross
//  para el HTML común de js/proximas-html.js. Selección: services/proximas.js.
// ─────────────────────────────────────────────────────────────────
import {cxLogoHtml} from './components/cx-logo.js';
import {logoPlaceholderHtml} from './components/logo-placeholder.js';
import {flagIconUrl} from './flag-url.js';
import {countryFlag} from './shared/countries.js';
import {categoryBadge} from './shared/uci-category.js';
import {t} from './i18n.js';
import {cxRaceName,cxVenueLabel,cxRacePageUrl,cxClassLabel,cxCategories,cxRoundLabel,cxRaceOpen} from './cx/presentation.js';
import {cxHasResults,cxMaterials,raceSpan} from './services/proximas.js';
import {proximasHtml,esc,spanText} from './proximas-html.js';

const CHAMPIONSHIP_CLASSES=['CN','CC','CM'];
// Página de la ficha a la que lleva cada material. El Libro de ruta abre su
// PDF directamente; Horarios, Mapa y TV aterrizan en su bloque del programa.
const MATERIAL_PAGE={list:'startlist',schedule:'programme',map:'programme',tv:'programme',videos:'videos',results:'results'};
const MATERIAL_FOCUS={schedule:'cx-schedule',map:'cx-map',tv:'cx-tv'};

// Torneos que en móvil se abrevian en la fila, con un nombre corto en español y en inglés.
const TOURNAMENT_SHORT=[
  [/^uci-world-cup/,{es:'C. del Mundo',en:'World Cup'}],
  [/^x2o-trofee/,{es:'X2O',en:'X2O'}],
  [/^telenet-superprestige/,{es:'SP',en:'SP'}],
  [/^janev-cup/,{es:'Janev',en:'Janev'}],
  [/^coupe-de-france/,{es:'C. Francia',en:'Coupe de France'}],
  [/^copa-espana/,{es:'CdE',en:'Spanish Cup'}],
  [/^copa-catalana/,{es:'Copa Cat',en:'Copa Cat'}],
  [/^superprestixio/,{es:'Sp Gal',en:'Sp Gal'}],
  [/^copa-fcpa/,{es:'Copa FCPA',en:'Copa FCPA'}],
  [/^copa-comunidad-madrid/,{es:'Copa MAD',en:'Copa MAD'}],
  [/^copa-aragon/,{es:'Copa ARA',en:'Copa ARA'}],
  [/^challenge-cx-cv/,{es:'CX CV',en:'CX CV'}],
  [/^giro-regioni/,{es:'G. Regioni',en:'G. Regioni'}],
  [/^torneo-federacion-vasca/,{es:'T. ETxF',en:'T. ETxF'}],
];
const shortTournament=(tournament,lang)=>TOURNAMENT_SHORT.find(([pattern])=>pattern.test(tournament.slug||''))?.[1][lang==='en'?'en':'es']??null;

// Manga de la prueba en su torneo, «6/8», separada con barra vertical tras el nombre del torneo.
function roundHtml(round) {
  const label=cxRoundLabel(round);
  return label?`<span class="prox-round"><span aria-hidden="true">${esc(label.text)}</span><span class="sr-only">${esc(label.aria)}</span></span>`:'';
}

const isChampionship=race=>CHAMPIONSHIP_CLASSES.includes(race.class);
const hasLogo=race=>!!cxLogoHtml(race,race.cx_tournaments);
// La bandera hace de logo solo en un campeonato sin logo; en el resto va junto al texto o bajo el logo.
const flagIsLogo=race=>isChampionship(race)&&!hasLogo(race);
const flagLogo=race=>{const url=flagIconUrl(String(race.countryCode||'').toLowerCase());return url?`<img class="prox-flag-logo flag-img--outlined" width="28" height="21" src="${esc(url)}" alt="" loading="lazy" decoding="async">`:'';};
const smallFlag=race=>countryFlag(race.countryCode,{outline:true});

/** Hueco del logo: el de la prueba o el de su torneo; la bandera en un campeonato sin logo; o la marca de posición. */
function logoSlot(race) {
  const unavailable=isChampionship(race)?'':"var s=document.createElement('span');s.className='race-logo-img logo-ph';s.setAttribute('aria-hidden','true');this.replaceWith(s)";
  return cxLogoHtml(race,race.cx_tournaments,{onUnavailable:unavailable})||(isChampionship(race)?flagLogo(race):'')||logoPlaceholderHtml('race-logo-img');
}

/** `rounds`: manga de cada prueba en su torneo (cxTournamentRounds), para «(6/8)» junto al torneo. */
function cxAdapter(lang,rounds=null) {
  const link=(race,page='programme')=>cxRacePageUrl(race,lang,page);
  return {
    span:raceSpan,
    name:race=>cxRaceName(race,lang),
    url:race=>cxRaceOpen(race)?link(race):null,
    badge:race=>categoryBadge(cxClassLabel(race.class,lang)),
    // Logo 36×36 a la izquierda (o bandera 28×21 en CN sin logo) y bandera pequeña en línea junto al nombre.
    cardLogo:logoSlot,
    cardFlag:race=>flagIsLogo(race)?'':smallFlag(race),
    rowLogo:logoSlot,
    // Con la prueba ya en marcha, el rango de días se sustituye por «En marcha» (que añade cardHtml).
    subParts(race,{underway=false,span=true}={}) {
      const tournament=race.cx_tournaments,venue=cxVenueLabel(race,lang),{start,end}=raceSpan(race),categories=cxCategories(race).length;
      const round=roundHtml(rounds?.get(race.id));
      return [
        tournament&&{html:esc(cxRaceName(tournament,lang)),cls:'cx-card-meta-text--tournament'},
        round&&{html:round},
        venue&&{html:esc(venue),cls:'cx-card-meta-text--venue'},
        !underway&&span&&start!==end&&{html:esc(spanText(start,end))},
        categories&&{html:esc(categories===1?t('next.category'):t('next.categories',{n:categories}))},
      ].filter(Boolean);
    },
    // Sede de una fila: torneo | manga | ubicación. En móvil, el torneo va abreviado (TOURNAMENT_SHORT).
    rowPlace(race) {
      const tournament=race.cx_tournaments,venue=cxVenueLabel(race,lang),sep=' <span class="sep" aria-hidden="true">·</span> ';
      const round=roundHtml(rounds?.get(race.id));
      let tour='';
      if(tournament) {
        const name=esc(cxRaceName(tournament,lang)),short=shortTournament(tournament,lang);
        tour=short==null?`<span class="prox-row__tour">${name}</span>`
          :`<span class="prox-row__tour"><span class="prox-row__tour-full">${name}</span><span class="prox-row__tour-short">${esc(short)}</span></span>`;
      }
      return [tour,round,venue?esc(venue):''].filter(Boolean).join(sep);
    },
    rowFlag:race=>flagIsLogo(race)?'':smallFlag(race),
    materials:race=>cxMaterials(race).map(key=>{
      let href=null;
      if(cxRaceOpen(race)) {
        if(key==='guide') href=race.assets?.find(asset=>asset.type==='technicalGuide'&&asset.url)?.url||link(race);
        else {
          const focus=MATERIAL_FOCUS[key];
          href=link(race,MATERIAL_PAGE[key])+(focus?`#${focus}`:'');
        }
      }
      return {key,href,label:t(key==='videos'?'videos.title':`next.mat.${key}`)};
    }),
    resultsHref:race=>cxRaceOpen(race)?link(race,'results'):null,
    hasResults:cxHasResults,
    nationalLabel(count,list=[]) {
      const champs=list.filter(isChampionship).length;
      if(champs&&champs===count)return count===1?t('next.champOne'):t('next.champMore',{n:count});
      if(champs>0)return count===1?t('next.roadMoreOne'):t('next.roadMore',{n:count});
      return count===1?t('next.nationalOne'):t('next.nationalMore',{n:count});
    },
    dayUrl:date=>`${lang==='en'?'/en/today/cyclocross/':'/hoy/ciclocross/'}?date=${date}`,
  };
}

/** Cuerpo de Próximas de ciclocross. `data`: resultado de proximasCx(). */
export const proximasCxHtml=(data,options)=>proximasHtml(data,cxAdapter(options.lang,options.rounds),options);

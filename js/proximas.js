// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — página de próximas carreras en el navegador
//  `/` (disciplina de la temporada: ciclocross hasta el primer lunes del año,
//  carretera después), `/ciclocross/` y `/carretera/`. Sirve de respaldo cuando
//  la página no llega publicada (js/proximas-html.js la pinta igual en el
//  servidor) y mantiene al día lo que depende de la fecha: «Hoy», la cuenta atrás
//  y las franjas. Selección: services/proximas.js y services/proximas-road.js.
//
//  El `<main>` es `#proxContent` (/ y /carretera/) o `#cxAgendaContent`
//  (/ciclocross/, que comparte página con la ficha de torneo).
// ─────────────────────────────────────────────────────────────────
import {initI18n,t,getLang} from './i18n.js';
import {supabase,initPhTooltip} from './shared.js';
import {cyclocrossLanding} from './services/today-season.js';
import {cxSeasonRows} from './services/cx-data.js';
import {fetchSnapshot,loadProximasRoadRows} from './services/page-snapshots.js';
import {cxSeason,cxEsc as esc} from './cx/presentation.js';
import {proximasFiltros,proximasCuerpoHtml,PROXIMAS_FILTER_MENU} from './proximas-vista.js';
import {mountDisciplineSwitch} from './components/discipline-switch.js';
import {filterMenuHtml,newFilters,bindFilterMenu,filtersActive} from './components/filter-menu.js';
import {bindMenuButtons} from './components/menu-button.js';
import {patchHtml} from './dom-patch.js';
import {filterLabels} from './race-filters.js';
import {retireStaticText} from './static-text.js';
import {initCintillo} from './cintillo.js';
import {watchProxMore,fitProxMore} from './prox-more-fit.js';
import {bindProxGroups} from './prox-groups.js';

const i18nReady=initI18n();
const root=document.getElementById('proxContent')||document.getElementById('cxAgendaContent');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};

/** Disciplina de la página: la de su ruta o, en `/`, la de la temporada (con Carretera fijada, carretera). */
function discipline(todayKey) {
  const set=root.dataset.disciplina;
  if(set==='road'||set==='cx')return set;
  const path=location.pathname;
  if(/^\/(en\/)?(carretera|road)\/?$/.test(path))return 'road';
  if(/^\/(en\/)?(ciclocross|cyclocross)\/?$/.test(path))return 'cx';
  return cyclocrossLanding(todayKey)?'cx':'road';
}

async function main() {
  await i18nReady;
  const lang=getLang(),todayKey=today(),kind=discipline(todayKey);
  const {groups,storageKey,load,matches:rowMatches}=proximasFiltros(kind,lang);
  const menu=PROXIMAS_FILTER_MENU;
  let filters=load();
  let rows=[];
  const title=t(kind==='cx'?'next.title':'next.titleRoad');

  // Texto estático de SEO: se retira al pintar y su <h1> queda como título de la página.
  const holder=root.querySelector('.static-prerender');
  retireStaticText(holder,heading=>root.before(heading));
  root.querySelector('.loading')?.remove();
  root.innerHTML=`<h2 class="sr-only">${esc(title)}</h2><section class="agenda-filters" aria-label="${esc(title)}"><div class="agenda-filters__inner">`
    +`<div class="agenda-filter-slot" id="proxFilterSlot">${filterMenuHtml(groups,filters,{...menu,...filterLabels(),buttonClass:'agenda-filter-btn'})}</div></div></section><div id="proxBody"></div>`;
  const body=root.querySelector('#proxBody');
  bindProxGroups(body);
  mountDisciplineSwitch(root.querySelector('.agenda-filters__inner'),kind==='cx'?'cyclocross':'road',todayKey,()=>{},'proximas');

  const paint=()=>{
    const now=today();
    body.innerHTML=proximasCuerpoHtml({kind,rows:rows.filter(race=>rowMatches(race,filters)),rondas:rows,now,lang,filtered:filtersActive(groups,filters)});
    fitProxMore(body);
  };
  bindMenuButtons();
  initPhTooltip();
  bindFilterMenu(root.querySelector('#proxFilterSlot'),{...menu,groups,clearLabel:filterLabels().clearLabel,storageKey,getFilters:()=>filters,setFilters:next=>{filters=next;},patch:patchHtml,onChange:paint}).render();

  body.innerHTML='<div class="loading"><div class="loading__dots"><span></span><span></span><span></span></div></div>';
  // El cintillo se pide a la vez que los datos: la capa de carga lo espera.
  window.ccPageLoading?.waitFor?.(initCintillo(kind==='cx'?['cx','road']:['road']));
  // Instantánea del VPS o del build (services/page-snapshots.js): pinta mientras llegan los datos
  // vivos. La de carretera solo vale el día de hoy; la de ciclocross, la temporada.
  let live=false,snapshotPainted=false;
  fetchSnapshot(kind==='cx'?'temporada-cx.json':'proximas-carretera.json').then(snapshot=>{
    if(!snapshot||live)return;
    if(kind==='cx'?snapshot.season!==cxSeason():snapshot.today!==todayKey)return;
    rows=snapshot.rows;
    paint();
    snapshotPainted=true;
  });
  try {
    const fresh=kind==='cx'?(await cxSeasonRows(supabase,cxSeason())):await loadProximasRoadRows(supabase,todayKey);
    live=true;
    const changed=!snapshotPainted||JSON.stringify(fresh)!==JSON.stringify(rows);
    rows=fresh;
    if(changed)paint();
    watchProxMore(body);
  } catch(error) {
    live=true;
    // Con la instantánea ya pintada, se conserva.
    if(!rows.length)body.innerHTML=`<p class="cx-empty" role="alert">${esc(t('cx.loadError'))} ${esc(error.message)}</p>`;
    return;
  }
  // La cuenta atrás y «Hoy» dependen de la fecha: se repinta al volver a la pestaña y cada cinco minutos.
  let painted=today();
  const refresh=()=>{if(!document.hidden&&(today()!==painted||Date.now()-lastPaint>300000)){painted=today();lastPaint=Date.now();paint();}};
  let lastPaint=Date.now();
  document.addEventListener('visibilitychange',refresh);
  setInterval(refresh,60000);
}
await main();

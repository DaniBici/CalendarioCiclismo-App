import {seoShortMonth} from '../shared/dates.js';
import {findMatchingTeam} from '../shared/team-match.js';
import {cxIsHidden} from '../services/cx-data.js';
import {flagIconUrl} from '../flag-url.js';
import {teamStripes} from '../team-appearance.js';
import {t} from '../i18n.js';
import {nationalSelectionName} from '../services/national-team-name.js';
import {cxEsc as esc,cxRiderHeader,cxRankSort,cxStandingValueCells,cxStandingsBreakdown,cxRaceName,cxRaceUrl} from './presentation.js';
import {cxRiderLinkUrl} from '../shared/urls.js';

// Bandera sin estilo en línea (tamaño y recorte en `.so-flag > img`,
// css/app.css) y diferida: las categorías ocultas no la piden.
function soFlag(code) {
  if(!code)return '';
  const c=code.toLowerCase();
  return `<img src="${flagIconUrl(c)}" alt="${esc(c)}" loading="lazy">`;
}

// Tabla de una general CX, común a la ficha de carrera y a la página de torneo.
// El equipo va en su propia columna desde 601 px y como subtítulo del corredor
// por debajo. Con desglose por ronda (general por puntos calculada) la tabla se
// desplaza en horizontal si no cabe; `roundHeader(raceId,index)` devuelve
// {label,title,href} de cada columna.
export function cxStandingsTableHtml({rows,state,mode,lang='es',locale='es-ES',teamList=[],roundHeader=()=>null,bySelection=false}) {
  const sorted=[...rows].sort(cxRankSort),values=cxStandingValueCells(sorted,mode,locale,lang);
  const breakdown=cxStandingsBreakdown(state,mode,locale);
  const teamLabel=row=>bySelection?(nationalSelectionName(row.isoCode2,lang==='en')||''):(row.teamName||'');
  const hasTeam=sorted.some(row=>String(teamLabel(row)).trim());
  const rounds=breakdown?breakdown.roundIds.map((id,index)=>({label:`#${index+1}`,...roundHeader(id,index)})):[];
  const roundTh=round=>{
    const label=esc(round.label),title=round.title?` title="${esc(round.title)}" aria-label="${esc(round.title)}"`:'';
    return `<th class="so-th cx-th--round">${round.href?`<a href="${esc(round.href)}"${title}>${label}</a>`:`<span${title}>${label}</span>`}</th>`;
  };
  const dropped=esc(t('cx.droppedResult'));
  const head=`<tr><th class="so-th res-th--rank">#</th><th class="so-th res-th--rider">${esc(cxRiderHeader(sorted))}</th>${hasTeam?`<th class="so-th res-th--team">${t('cx.team')}</th>`:''}<th class="so-th res-th--result">${esc(mode==='time'?t('cx.time'):t('cx.points'))}</th>${rounds.map(roundTh).join('')}</tr>`;
  const body=sorted.map(row=>{
    const label=teamLabel(row),team=bySelection?null:findMatchingTeam(label,teamList),stripes=team?teamStripes(team):'',value=values.get(row);
    const cells=breakdown?breakdown.cells(row).map(cell=>`<td class="so-td cx-td--round">${cell.dropped?`<s class="cx-round-dropped" title="${dropped}">${esc(cell.text)}</s>`:esc(cell.text)}</td>`).join(''):'';
    const riderHref=cxRiderLinkUrl(row.globalRiderId);
    const riderNameHtml=riderHref?`<a class="so-link res-rider-name" translate="no" href="${esc(riderHref)}">${esc(row.riderDisplay)}</a>`:`<span class="res-rider-name" translate="no">${esc(row.riderDisplay)}</span>`;
    return `<tr class="so-row"><td class="so-td res-td--rank">${esc(row.rank)}</td><td class="so-td res-td--rider" translate="no"><span class="so-flag">${soFlag(row.isoCode2)}</span><span class="res-rider-main">${riderNameHtml}${label?`<span class="res-rider-team" translate="no">${stripes}${esc(label)}</span>`:''}</span></td>${hasTeam?`<td class="so-td res-td--team" translate="no">${label?`<span class="res-team-cell" translate="no">${stripes}${esc(label)}</span>`:''}</td>`:''}<td class="so-td res-td--result"><span class="${value.cls}">${esc(value.text)}</span></td>${cells}</tr>`;
  }).join('');
  const table=`<table class="so-table res-table cx-standings-table${breakdown?' cx-standings-table--rounds':''}"><thead>${head}</thead><tbody>${body}</tbody></table>`;
  if(!breakdown)return `<div class="res-table-wrap">${table}</div>`;
  return `<div class="cx-standings-rounds" data-cx-standings-rounds><div class="cx-standings-head" data-cx-standings-head><div class="cx-standings-head__clip" aria-hidden="true"></div><button type="button" class="cx-scroll-next" data-cx-scroll-next aria-label="${esc(t('cx.moreRounds'))}" hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></div><div class="res-table-wrap cx-standings-scroll" data-cx-standings-scroll>${table}</div></div>`;
}
// Indicador de desplazamiento: flecha y degradado en el borde derecho mientras
// quedan rondas fuera de la vista; la flecha avanza la tabla.
// Fila de columnas fija: dentro del desplazamiento horizontal la cabecera de la
// tabla no puede fijarse en vertical, así que una copia con sus mismos anchos
// queda encima, fuera de él, y sigue su desplazamiento lateral.
export function cxWireStandingsScroll(root) {
  for(const box of root.querySelectorAll('[data-cx-standings-rounds]:not([data-cx-wired])')) {
    box.dataset.cxWired='';
    // ResizeObserver vuelve a medir cuando una sección oculta pasa a mostrarse.
    const scroller=box.querySelector('[data-cx-standings-scroll]'),next=box.querySelector('[data-cx-scroll-next]');
    const table=scroller.querySelector('table'),cells=[...table.tHead.rows[0].cells];
    const head=box.querySelector('[data-cx-standings-head]'),clip=head.firstElementChild,copy=table.cloneNode(false);
    copy.append(table.tHead.cloneNode(true));clip.replaceChildren(copy);
    for(const link of copy.querySelectorAll('a'))link.tabIndex=-1;
    const fitHead=()=>{
      copy.style.width=`${table.getBoundingClientRect().width}px`;
      cells.forEach((cell,index)=>{copy.tHead.rows[0].cells[index].style.width=`${cell.getBoundingClientRect().width}px`;});
      head.style.marginBottom=`${-clip.offsetHeight}px`;
      clip.scrollLeft=scroller.scrollLeft;
    };
    // El equipo solo ocupa columna mientras la tabla entera cabe sin desplazamiento:
    // se mide el ancho natural con la columna (rango, corredor, equipo, puntos y
    // 41,6 px por ronda) y, si supera el contenedor, el equipo pasa a subtítulo.
    // En un torneo de 8 rondas cabe desde 900 px; de 12 a 14, desde 1100 px.
    const fitTeam=()=>{
      box.classList.remove('cx-standings-compact');
      const min=table.style.minWidth;table.style.minWidth='0';
      const needed=table.offsetWidth;table.style.minWidth=min;
      box.classList.toggle('cx-standings-compact',needed>scroller.clientWidth);
    };
    const syncScroll=()=>{
      clip.scrollLeft=scroller.scrollLeft;
      const more=scroller.scrollLeft+scroller.clientWidth<scroller.scrollWidth-1;
      next.hidden=!more;box.classList.toggle('cx-standings-rounds--more',more);
    };
    const sync=()=>{
      if(scroller.clientWidth){fitTeam();fitHead();}
      syncScroll();
    };
    next.addEventListener('click',()=>scroller.scrollBy({left:scroller.clientWidth*.6,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
    scroller.addEventListener('scroll',syncScroll,{passive:true});
    if(typeof ResizeObserver!=='undefined') {
      new ResizeObserver(sync).observe(scroller);
      // Los anchos también cambian sin que cambie el contenedor (carga de la fuente).
      const columns=new ResizeObserver(()=>{if(scroller.clientWidth)fitHead();});
      for(const cell of cells)columns.observe(cell);
    }
    sync();
  }
}

// Columna lateral de la general de un torneo en pantalla ancha: las pruebas con
// el número de ronda de las cabeceras «#n» de la tabla y su fecha, y nada más.
// `races`: Map id → prueba del torneo; `rounds`: Map id → {n,total} (las
// canceladas no tienen número y no se listan). Vacía sin pruebas numeradas.
export function cxRoundsContextHtml({races,rounds,lang='es'}) {
  const items=[...races.values()].filter(race=>rounds?.get(race.id)&&!cxIsHidden(race,lang))
    .sort((a,b)=>rounds.get(a.id).n-rounds.get(b.id).n);
  if(!items.length)return '';
  const rows=items.map(race=>{
    const [,month,day]=race.dateKey.split('-').map(Number),name=esc(cxRaceName(race,lang));
    return `<div><dt><span class="cx-round-n">#${rounds.get(race.id).n}</span><a href="${esc(cxRaceUrl(race,lang))}">${name}</a></dt><dd>${esc(`${day} ${seoShortMonth(month-1,lang)}`)}</dd></div>`;
  }).join('');
  return `<section class="res-stage-data cx-rounds"><h2>${esc(t('cx.roundList'))}</h2><dl>${rows}</dl></section>`;
}

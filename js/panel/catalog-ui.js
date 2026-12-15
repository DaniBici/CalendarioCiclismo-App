const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const idAttribute=id=>id?` id="${escapeHtml(id)}"`:'';

export function panelDayNavigationHtml({pickerId,previousId,nextId,todayId,title}) {
  return `<h1 class="sr-only">${escapeHtml(title)}</h1><div class="date-nav"><div class="date-nav__picker"><button type="button" class="date-nav__arrow date-nav__arrow--left" data-previous${idAttribute(previousId)} title="Día anterior" aria-label="Día anterior">‹</button><input type="date" class="date-nav__input" data-date${idAttribute(pickerId)} aria-label="Fecha de la agenda"><button type="button" class="date-nav__arrow date-nav__arrow--right" data-next${idAttribute(nextId)} title="Día siguiente" aria-label="Día siguiente">›</button></div><button type="button" class="btn btn--ghost date-nav__today" data-today${idAttribute(todayId)}>Hoy</button></div>`;
}

function shiftPanelDay(dateKey,delta) {
  const date=new Date(`${dateKey}T12:00:00Z`);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==dateKey)throw new Error('Fecha inválida.');
  date.setUTCDate(date.getUTCDate()+delta);
  return date.toISOString().slice(0,10);
}

export function wirePanelDayNavigation({picker,previous,next,today},{getDate,onChange,todayDate,normalize=date=>date}) {
  // onChange recibe el sentido (-1, 0, 1) y si la fecha la eligió el usuario en el selector.
  const commit=(date,direction=0,picked=false)=>{const value=normalize(date,direction);picker.value=value;onChange(value,{direction,picked});};
  picker.value=getDate();
  picker.addEventListener('change',()=>{if(picker.value)commit(picker.value,0,true);else picker.value=getDate();});
  const shift=delta=>commit(shiftPanelDay(getDate(),delta),delta);
  picker.addEventListener('keydown',event=>{
    if(!['ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();shift(event.key==='ArrowUp'?-1:1);
  });
  previous.addEventListener('click',()=>shift(-1));
  next.addEventListener('click',()=>shift(1));
  today.addEventListener('click',()=>commit(todayDate()));
}

export function panelAgendaItemHtml({flagHtml='',name,detailHtml='',badgesHtml=''}) {
  return `<span class="sidebar-item__flag">${flagHtml}</span><div class="sidebar-item__info"><div class="sidebar-item__name">${escapeHtml(name)}</div>${detailHtml?`<div class="sidebar-item__stage">${detailHtml}</div>`:''}<div class="sidebar-item__badges">${badgesHtml}</div></div>`;
}

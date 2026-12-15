// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — desplegables de campeonatos agrupados
//  Un solo manejador delegado en el cuerpo de la página: sobrevive a los repintados
//  y lo usan el cliente de reserva (js/proximas.js) y la isla de la página publicada.
//  El HTML lo genera js/proximas-html.js.
// ─────────────────────────────────────────────────────────────────
import {openGroups} from './proximas-html.js';

export function bindProxGroups(body) {
  if(!body||body.dataset.proxGroups)return;
  body.dataset.proxGroups='1';
  body.addEventListener('click',event=>{
    const button=event.target.closest('[data-prox-group]');
    if(!button||!body.contains(button))return;
    const id=button.dataset.proxGroup,open=!openGroups.has(id);
    if(open)openGroups.add(id);else openGroups.delete(id);
    // El nombre y la cubierta de la fila son dos controles del mismo grupo: ambos muestran el estado.
    body.querySelectorAll('[data-prox-group]').forEach(control=>{
      if(control.dataset.proxGroup===id)control.setAttribute('aria-expanded',String(open));
    });
    const panel=document.getElementById(button.getAttribute('aria-controls'));
    if(panel)panel.hidden=!open;
  });
}

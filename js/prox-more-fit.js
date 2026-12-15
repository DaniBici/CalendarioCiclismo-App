// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — línea de pruebas nacionales agrupadas
//  Deja como máximo dos líneas. Las pruebas que no caben se ocultan enteras y aparece el «…», que lleva al día en
//  Hoy. Sin este JS, css/proximas.css recorta igualmente a dos líneas (sin «…»).
// ─────────────────────────────────────────────────────────────────
const LINES=2;

function fit(line) {
  const items=[...line.querySelectorAll('.prox-more__item')];
  const more=line.querySelector('.prox-more__more');
  items.forEach(item=>{item.hidden=false;});
  if(more)more.hidden=true;
  const style=getComputedStyle(line);
  const limit=line.getBoundingClientRect().top+parseFloat(style.paddingTop)+parseFloat(style.lineHeight)*LINES+1;
  const over=el=>el.getBoundingClientRect().bottom>limit;
  if(!more||!items.some(over))return;
  more.hidden=false;
  // Se ocultan desde el final hasta que las visibles y el «…» caben.
  for(let i=items.length-1;i>=0&&(over(more)||items.some(item=>!item.hidden&&over(item)));i--)items[i].hidden=true;
}

/** Ajusta todas las líneas de nacionales bajo `root`. */
export function fitProxMore(root=document) {
  root.querySelectorAll('.prox-more').forEach(fit);
}

let watching=false;
/** Reajusta al girar el móvil, al cambiar el ancho y cuando termina de cargar la tipografía. */
export function watchProxMore(root=document) {
  fitProxMore(root);
  if(watching)return;
  watching=true;
  let timer=0;
  addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>fitProxMore(root),150);});
  document.fonts?.ready.then(()=>fitProxMore(root));
}

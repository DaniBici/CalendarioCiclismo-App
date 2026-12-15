// Isla de Próximas: el HTML ya está completo y pintado en el servidor (js/proximas-html.js, con la
// cuenta atrás y «Hoy» al día de la última pintura). El JS se limita a lo interactivo: la chincheta
// del conmutador de disciplina, la burbuja de primera visita sobre el botón a Hoy, el cintillo y el
// menú «Filtros». Los datos solo se descargan al filtrar o con filtros guardados. Se carga cuando la
// página queda libre.
import { alReposar, cabeceraFija, visorDocumentos } from './comun.js';

cabeceraFija();
visorDocumentos();

async function montarFiltros(principal, kind) {
  const ranura = principal.querySelector('#proxFilterSlot');
  if (!ranura) return;
  const cuerpo = principal.querySelector('#proxBody');
  const [{ bindFilterMenu, filtersActive }, { bindMenuButtons }, { patchHtml }, { filterLabels }, vista, { cargarProximas }, { initI18n, getLang }, { cxSeason }] = await Promise.all([
    import('../../../js/components/filter-menu.js'),
    import('../../../js/components/menu-button.js'),
    import('../../../js/dom-patch.js'),
    import('../../../js/race-filters.js'),
    import('../../../js/proximas-vista.js'),
    import('./proximas-datos.js'),
    import('../../../js/i18n.js'),
    import('../../../js/cx/presentation.js'),
  ]);
  await initI18n();
  const lang = getLang();
  const filtros = vista.proximasFiltros(kind, lang);
  let seleccion = filtros.load();
  let datos = null;
  const { fitProxMore } = await import('../../../js/prox-more-fit.js');
  (await import('../../../js/prox-groups.js')).bindProxGroups(cuerpo);
  const ajustar = () => fitProxMore(cuerpo);
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const pintar = async () => {
    datos ||= cargarProximas(kind, kind === 'cx' ? cxSeason() : null);
    try {
      const { rows, rondas } = await datos;
      cuerpo.innerHTML = vista.proximasCuerpoHtml({ kind, rows: rows.filter(fila => filtros.matches(fila, seleccion)), rondas, now: hoy(), lang, filtered: filtersActive(filtros.groups, seleccion) });
      ajustar();
    } catch (error) {
      datos = null;
    } finally {
      cuerpo.style.visibility = '';
    }
  };
  bindMenuButtons();
  bindFilterMenu(ranura, {
    ...vista.PROXIMAS_FILTER_MENU, groups: filtros.groups, clearLabel: filterLabels().clearLabel, storageKey: filtros.storageKey,
    getFilters: () => seleccion, setFilters: siguiente => { seleccion = siguiente; }, patch: patchHtml, onChange: pintar,
  }).render();
  // Con filtros guardados, la lista publicada espera oculta (script de la página) a que se pinte la filtrada.
  if (filtersActive(filtros.groups, seleccion)) await pintar();
  else cuerpo.style.visibility = '';
}

alReposar(async () => {
  const principal = document.getElementById('proxContent');
  if (!principal) return;
  const kind = principal.dataset.disciplina === 'cx' ? 'cx' : 'road';
  // Los filtros no dependen del resto: si algo de lo que sigue falla, el menú funciona igual.
  // Las líneas de nacionales se ajustan a dos líneas, ahora y al cambiar el ancho.
  import('../../../js/prox-more-fit.js').then(modulo => modulo.watchProxMore(principal.querySelector('#proxBody')));
  montarFiltros(principal, kind).catch(() => { principal.querySelector('#proxBody').style.visibility = ''; });
  const [{ mountDisciplineSwitch }, { initCintillo }, { initPhTooltip }] = await Promise.all([
    import('../../../js/components/discipline-switch.js'),
    import('../../../js/cintillo.js'),
    import('../../../js/ph-tooltip.js'),
  ]);
  initPhTooltip();
  const hoy = new Date();
  const clave = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  // Vuelve a montar el conmutador (mismo HTML) para que la chincheta de Carretera funcione.
  mountDisciplineSwitch(principal.querySelector('.agenda-filters__inner'), kind === 'cx' ? 'cyclocross' : 'road', clave, () => {}, 'proximas');
  // El HTML ya lleva la primera entrada del cintillo; esto lo monta para que rote.
  initCintillo(kind === 'cx' ? ['cx', 'road'] : ['road']);
});

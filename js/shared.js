// Todo lo compartido, junto, para el panel, las pruebas y las herramientas de Node.
// Las páginas públicas importan cada pieza de su módulo (`js/shared/`): el
// empaquetado reparte por archivos, y pasar por aquí les haría descargar
// también lo que no usan.
export * from './shared/html.js';
export * from './shared/supabase.js';
export * from './shared/technical-guide.js';
export * from './shared/identifiers.js';
export * from './shared/dates.js';
export * from './shared/agenda-date.js';
export * from './shared/race-name.js';
export * from './shared/seo-names.js';
export * from './shared/times.js';
export * from './shared/stage-labels.js';
export * from './shared/countries.js';
export * from './shared/broadcast-region.js';
export * from './shared/uci-category.js';
export * from './shared/urls.js';
export * from './shared/page-meta.js';
export * from './shared/a11y.js';
export * from './shared/team-match.js';
export * from './shared/mobile-topbar.js';
export * from './shared/stage-lists.js';
export * from './shared/action-buttons.js';
export * from './shared/race-header.js';
export * from './shared/asset-viewer.js';
export { UCI_ORDER, genderRank, grandTourRank, tsSeconds } from './services/race-order.js';

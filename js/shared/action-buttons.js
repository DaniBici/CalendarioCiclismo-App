// @ts-check
import { t, getLang } from '../i18n.js';
import { arrowHtml } from '../scroll-rail.js';
import { hasCalendarForYear } from '../services/races.js';
import { hasRenderableElevationProfile } from '../stage/profile-availability.js';
import { esc } from './html.js';
import { enBase, jornadaUrl, raceUrl, startOrderUrl } from './urls.js';
// Las flechas de la tira y el visor de sus documentos, con quien la pinta.
import './action-rail.js';
import './asset-viewer.js';

// ── Panel de botones de acción (web oficial + inscritos + recorrido) ──
// Fuente ÚNICA de verdad del panel `.asset-links`. Lo usan jornada, inscritos,
// orden de salida y resultados, para que las cuatro vistas muestren la misma
// fila de botones que la jornada. Cada vista pasa su `view` para que su propia
// pestaña salga marcada como actual, en el mismo sitio que en las demás.
//
// Salvedad de INSCRITOS (decisión Dani): en una prueba de UN DÍA se muestran
// todos los botones de recorrido (rutómetro/perfil/puertos/mapa/live texto);
// en una VUELTA POR ETAPAS solo se muestra "Ir a la carrera" junto a la web
// oficial (los demás botones se omiten, porque la startlist es de la carrera
// entera, no de una etapa).
//
// La primera pestaña, «Ficha de la carrera», lleva a la jornada; en las vistas de
// la carrera entera de una vuelta por etapas, a la competición.
const _ACT_STERRATO_SVG = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="7" cy="15" rx="4.5" ry="3"/><ellipse cx="17" cy="15" rx="4" ry="2.8"/><ellipse cx="12.5" cy="9" rx="4.5" ry="3"/></svg>';
const _ACT_SVGS = {
  website:    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  startlist:  '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="1"/><path d="M10.7 10.6 12.6 9.2v6.3"/><g fill="currentColor" stroke="none"><circle cx="6.3" cy="7.8" r="1"/><circle cx="17.7" cy="7.8" r="1"/><circle cx="6.3" cy="16.2" r="1"/><circle cx="17.7" cy="16.2" r="1"/></g></svg>',
  cursor:     '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 4 7.07 17 2.51-7.39L21 11.07 4 4z"/><path d="m13.17 13.17 4.66 4.66"/></svg>',
  startOrder: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M12 5V3"/><path d="M10 2h4"/></svg>',
  roadbook:   '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>',
  technicalGuide: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h11l5 5v13H4z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h6"/></svg>',
  profile:    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
  profileOfficial:    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
  profileInteractive: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
  ports:      '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3-4 4 4 4"/><path d="m16 3 4 4-4 4"/><line x1="4" y1="7" x2="20" y2="7"/><path d="m8 17-4 4 4 4"/><path d="m16 17 4 4-4 4"/><line x1="4" y1="21" x2="20" y2="21"/></svg>',
  pave:       '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>',
  sterrato:   _ACT_STERRATO_SVG,
  calendar:   '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  ribinou:    _ACT_STERRATO_SVG,
  map:        '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.645v12.21a1 1 0 0 1-.553.894l-4 2a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.355V7.145a1 1 0 0 1 .553-.894l4-2a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15M9 3.236v15"/></svg>',
  live_text:  '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m14 14-4-4-4 4 4 4"/><path d="M5 7H3v14h14v-2"/></svg>',
  classifications: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg>',
};
// Las dos variantes de mapa comparten el mismo pictograma, como los perfiles.
_ACT_SVGS.mapOfficial = _ACT_SVGS.map;
_ACT_SVGS.mapInteractive = _ACT_SVGS.map;
const _actLabel = (key) => `${_ACT_SVGS[key] || ''}<span class="asset-btn__label">${t(`assets.${key}`) || key}</span>`;

// startlistUrl ya está definida arriba en este archivo (devuelve la URL de
// /inscritos/ según idioma y slug). Aquí construimos su versión de botón.
/** @param {Race} race */
function _startlistHref(race) {
  const isEn = getLang() === 'en';
  const slug = isEn ? (race.slugEn || race.slug) : race.slug;
  const enB  = isEn ? enBase() : null;
  const base = isEn ? `${enB}/startlist/` : `${CONFIG.basePath}/inscritos/`;
  return slug ? `${base}${encodeURIComponent(slug)}/` : `${CONFIG.basePath}/inscritos.html?race=${race.id}`;
}

/**
 * Construye la fila `.asset-links` (web oficial + inscritos + "ir a la carrera"
 * + rutómetro/perfil/puertos/mapa/live texto). Devuelve '' si no hay botones.
 *
 * @param {object}  [o]
 * @param {Race|null} [o.race]    carrera
 * @param {RaceDay} [o.rd]        race_day de la etapa (assets, perfil, etc.)
 * @param {string}  [o.view]        'jornada' | 'resultados' | 'perfil' | 'mapa' | 'startOrder' |
 *                  'inscritos' | 'competicion'. La pestaña de la propia vista va en su
 *                  sitio con aria-current: las demás no se mueven al pasar de una a otra.
 * @param {Asset[]} [o.assets]      filas de la tabla `assets` de esta jornada
 * @param {boolean} [o.hasStartlist]  si la carrera tiene inscritos
 * @param {boolean} [o.navOnly]     solo navegación (web oficial + "Ir a la
 *                  etapa/carrera"): sin inscritos ni botones de recorrido.
 *                  Lo usa Resultados.
 * @param {string}  [o.style]     estilos inline extra para el contenedor
 * @param {boolean} [o.standalone]  la tira fuera de la tarjeta de cabecera
 * @param {string|null} [o.resultsUrl]  URL de clasificaciones propias (in-house) de la
 *                  jornada (stageResultsLink): añade el botón "Clasificaciones"
 *                  al principio de la barra. En Resultados, la propia dirección.
 * @param {boolean} [o.resultsHighlighted]  si el botón de clasificaciones debe
 *                  usar el destacado azul; la general arrastrada de la jornada
 *                  anterior se muestra como acción secundaria.
 * @param {boolean} [o.racePage]  false en los inscritos de una carrera sin
 *                  jornadas publicadas: sin «Ficha de la carrera».
 */
export function buildActionButtons({ race, rd = {}, view, assets = [], hasStartlist = false, navOnly = false, style = '', standalone = false, resultsUrl = null, resultsHighlighted = true, racePage = true } = {}) {
  const isEn = getLang() === 'en';
  const isOneDay = race?.raceFormat === 'one_day';
  const isJornada = view === 'jornada';
  // Vistas de la carrera entera (competición e inscritos de una vuelta): de los
  // documentos, solo el común de la competición.
  const isRaceView = view === 'competicion' || (view === 'inscritos' && !isOneDay);
  // navOnly (Resultados): nunca botones de recorrido.
  const showRouteButtons = !navOnly && (!isRaceView || assets.some(asset => asset.type === 'technicalGuide'));

  // ── Clasificaciones propias (in-house) — al principio de la barra ──
  // El fondo azul de marca lo aplica `.asset-btn--results` (claro y oscuro).
  // La pestaña se llama «Clasificaciones» (stage.classificationsTab); stage.results
  // sigue siendo «Resultados» en el resto de vistas. En la propia vista de
  // resultados no se muestra.
  let resultsBtn = '';
  if (resultsUrl && view !== 'resultados') {
    const resultsClass = resultsHighlighted ? ' asset-btn--results' : '';
    resultsBtn = `<a class="asset-btn${resultsClass}" href="${esc(resultsUrl)}">${_ACT_SVGS.classifications}<span class="asset-btn__label">${t('stage.classificationsTab')}</span></a>`;
  }

  // ── Web oficial — siempre primero si existe ──
  let websiteBtn = '';
  if (race?.websiteUrl) {
    websiteBtn = `<a class="asset-btn" href="${race.websiteUrl}" target="_blank" rel="noopener">${_ACT_SVGS.website}<span class="asset-btn__label">${t('stage.websiteLabel')}</span></a>`;
  }

  // ── «Ficha de la carrera» / «Ir a la etapa» ──
  // - Jornada e inscritos: «Ficha de la carrera» → la competición (lista de
  //   etapas); en una prueba de un día, su jornada. Hace en escritorio lo que el
  //   botón de competición de la barra superior en móvil, donde no se muestra.
  // - Competición (y jornada de una prueba de un día): es la propia página y no
  //   se muestra.
  // - Vistas de una etapa (perfil, mapa, orden de salida, clasificaciones):
  //   «Ir a la etapa» → la jornada; en una prueba de un día, «Ir a la carrera».
  let raceBtn = '';
  const oneDayUrl = () => jornadaUrl(rd?.id ? rd : { id: race?.id, slug: race?.slug, slugEn: race?.slugEn, dateKey: rd?.dateKey });
  const sheetBtn = href =>
    `<a class="asset-btn asset-btn--race-sheet" href="${href}">${_ACT_SVGS.cursor}<span class="asset-btn__label">${t('stage.raceSheet')}</span></a>`;
  const goBtn = (href, label) =>
    `<a class="asset-btn" href="${href}">${_ACT_SVGS.cursor}<span class="asset-btn__label">${label}</span></a>`;
  if (view === 'competicion' || view === 'modal' || (isJornada && isOneDay)) {
    raceBtn = '';
  } else if (view === 'inscritos' && !racePage) {
    // Inscritos de una carrera sin jornadas publicadas: no hay competición ni
    // jornada a la que ir (la jornada daría 404). Solo queda la web oficial.
    raceBtn = '';
  } else if (isJornada || view === 'inscritos') {
    raceBtn = isOneDay ? sheetBtn(oneDayUrl()) : race?.id ? sheetBtn(raceUrl(race)) : '';
  } else if (isOneDay) {
    raceBtn = goBtn(oneDayUrl(), t('videos.goRace'));
  } else if (rd?.id) {
    raceBtn = goBtn(jornadaUrl(rd), t('videos.goStage'));
  } else if (race?.id) {
    raceBtn = sheetBtn(raceUrl(race));
  }

  // ── Inscritos (no en navOnly; nunca en su propia vista) ──
  let startlistBtn = '';
  if (race && hasStartlist && !navOnly && view !== 'inscritos') {
    const startlistLabel = race.startlistProvisional
      ? t('startlist.provisional')
      : (race.gender === 'female' ? t('startlist.labelFemale') : t('startlist.label'));
    startlistBtn = `<a class="asset-btn" href="${_startlistHref(race)}">${_ACT_SVGS.startlist}<span class="asset-btn__label">${startlistLabel}</span></a>`;
  }

  // ── Libro de ruta y botones de recorrido (assets de la jornada) ──
  // Orden común de las tres plataformas (docs/plans/web-tableta.md, «Tira de
  // botones»): Orden de salida · Rutómetro · Perfil oficial · Perfil
  // interactivo · Mapa · Mapa 3D · Puertos. Rótulos como en las apps: con el
  // perfil oficial y el GPX, «Perfil oficial» y «Perfil interactivo»; con uno
  // solo, «Perfil». Igual con el mapa: «Mapa» y «Mapa 3D», o «Mapa». El botón
  // de la vista actual no se muestra.
  let technicalGuideBtn = '';
  let routeBtns = [];
  if (showRouteButtons) {
    let validAssets = (assets || []).filter(a => a.url || a.filePath);
    // En las vistas de la carrera entera, solo sobrevive el documento común de
    // la competición: el resto pertenece a una etapa concreta.
    if (isRaceView) validAssets = validAssets.filter(a => a.type === 'technicalGuide');
    const assetOf = type => validAssets.find(a => a.type === type) || null;

    // Documentos: el mismo enlace en todos los dispositivos (las jornadas se
    // generan en el build). Los propios llevan data-asset-viewer y en
    // escritorio los abre en el visor el manejador delegado de openAssetModal.
    const docLink = (asset, labelKey) => {
      const url = asset.url || asset.filePath;
      const own = url.startsWith('https://assets.calendariociclismo.app');
      return `<a class="asset-btn" href="${esc(url)}" target="_blank" rel="noopener"${own ? ' data-asset-viewer' : ''}>${_actLabel(labelKey)}</a>`;
    };
    const pageLink = (href, labelKey) => `<a class="asset-btn" href="${href}">${_actLabel(labelKey)}</a>`;

    const guide = assetOf('technicalGuide');
    technicalGuideBtn = guide ? docLink(guide, 'technicalGuide') : '';

    // Orden de salida: deriva de startOrderImportedAt aunque falte la fila asset.
    const hasStartOrder = !isRaceView && (!!assetOf('startOrder') || !!rd.startOrderImportedAt);
    const roadbook = assetOf('roadbook');
    // Perfil oficial: el asset, salvo que la jornada marque el perfil como no visible.
    const profileAsset = rd.profileNotViewable ? null : assetOf('profile');
    const portsAsset = assetOf('ports');
    const mapAsset = assetOf('map');

    // Perfil interactivo (GPX) y mapa 3D, en sus páginas propias.
    const enB = isEn ? enBase() : null;
    const routeSlug = isEn ? (rd.slugEn || rd.slug) : rd.slug;
    const dynProfileUrl = hasRenderableElevationProfile(rd)
      ? (routeSlug ? `${isEn ? `${enB}/profile/` : '/perfil/'}${encodeURIComponent(routeSlug)}/` : (isEn ? `${enB}/profile/?id=${rd.id}` : `/perfil.html?id=${rd.id}`))
      : null;
    const dynMapUrl = rd.routeGpxUrl
      ? (routeSlug ? `${isEn ? `${enB}/route-map/` : '/mapa/'}${encodeURIComponent(routeSlug)}/` : (isEn ? `${enB}/route-map/?id=${rd.id}` : `/mapa.html?id=${rd.id}`))
      : null;
    const bothProfiles = !!(dynProfileUrl && profileAsset);
    const bothMaps = !!(dynMapUrl && mapAsset);
    const portsKey = rd.primaryType === 'sterrato'
      ? (race?.countryCode?.toLowerCase() === 'fr' ? 'ribinou' : 'sterrato')
      : 'ports';

    routeBtns = [
      hasStartOrder && view !== 'startOrder' ? pageLink(startOrderUrl(rd), 'startOrder') : '',
      roadbook ? docLink(roadbook, 'roadbook') : '',
      profileAsset ? docLink(profileAsset, bothProfiles ? 'profileOfficial' : 'profile') : '',
      dynProfileUrl && view !== 'perfil' ? pageLink(dynProfileUrl, bothProfiles ? 'profileInteractive' : 'profile') : '',
      mapAsset ? docLink(mapAsset, 'map') : '',
      dynMapUrl && view !== 'mapa' ? pageLink(dynMapUrl, bothMaps ? 'mapInteractive' : 'map') : '',
      portsAsset ? docLink(portsAsset, portsKey) : '',
    ];
  }

  // ── Añadir al calendario — al final, como en las apps: jornada, orden de
  // salida e inscritos de una prueba de un día (js/stage/ical-modal.js abre
  // el modal desde `[data-ical-open]`). ──
  const calendarView = isJornada || view === 'startOrder' || (view === 'inscritos' && isOneDay);
  const calendarBtn = calendarView && hasCalendarForYear(race?.year) && !!rd?.slug && !rd.isRestDay && !rd.isCancelledDay
    ? `<button type="button" class="asset-btn" data-ical-open>${_ACT_SVGS.calendar}<span class="asset-btn__label">${t('stage.addToCalendar')}</span></button>`
    : '';
  const parts = [raceBtn, resultsBtn, websiteBtn, technicalGuideBtn, startlistBtn, ...routeBtns, calendarBtn].filter(Boolean);
  const all = parts.join('');
  if (!all) return '';
  const styleAttr = style ? ` style="${style}"` : '';
  const nextLabel = isEn ? 'More actions' : 'Más acciones';
  return `<div class="asset-links-wrap${standalone ? ' cc-assets-standalone' : ''}"${styleAttr}><div class="asset-links" data-scroll-rail>${all}</div>${arrowHtml('prev', isEn ? 'Previous actions' : 'Acciones anteriores', 'hidden')}${arrowHtml('next', nextLabel, 'hidden')}</div>`;
}

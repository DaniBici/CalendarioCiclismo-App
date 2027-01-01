import { buildElevationProfileSVG, guideMarkerSVG } from './elevation-profile.js';
import { profileThemeName } from './profile-theme.js';
import { buildSimplifiedGuide, hasSimplifiedGuide } from '../simplified-guide.js';
import { hasRenderableElevationProfile } from './profile-availability.js';
import { profileProgress, profileUsesTimeHatch } from '../services/race-presentation.js';
import { hasStageKeyPoints } from './key-points.js';
import { profileSegmentStats } from './profile-segment.js';
import { esc, SEP, sepHtml } from '../shared/html.js';
import { formatTimeUser } from '../shared/times.js';
import { rdLocation } from '../shared/stage-labels.js';
import { getLang, t } from '../i18n.js';
import { fixedDecimal } from '../fixed-number.js';

const CLIMB_CHEVRON_HTML = '<svg class="stage-key-chevron" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';

// Ficha de puerto (js/stage/climb-sheet.js): se carga al abrirla por primera vez.
// Un puerto la tiene si el perfil se dibuja y el puerto tiene pie.
function sheetSummit(day, km) {
  if (!hasRenderableElevationProfile(day)) return null;
  return (day.profileSummits || []).find(summit => summit?.km != null && summit.startKm != null && summit.startKm < summit.km - 0.05
    && (Math.abs(summit.km - km) < 0.01 || Math.abs(summit.startKm - km) < 0.01)) || null;
}
const openClimbSheet = options => import('./climb-sheet.js').then(module => module.openClimbSheet(options), () => false);

// Datos del perfil y de Puntos clave de una jornada, sin DOM: los comparten el
// montaje interactivo y el HTML generado en el build, que así coinciden.
// `timeZoneLabel` («GMT») acompaña a las horas de paso con el mismo criterio
// que Horarios en jornadaHtml(): build EN y visitante en esa zona.
// `map`: la lista acompaña al mapa del recorrido, sin panel de perfil.
function profileModel(day, { points = false, timeZoneLabel = null, map = false, layout = 'side' } = {}, assets = []) {
  const interactive = hasRenderableElevationProfile(day);
  const official = !day.profileNotViewable && assets.find(asset => asset.type === 'profile' && (asset.url || asset.filePath));
  if (!interactive && !official && !map) return null;
  const wide = layout === 'wide';
  const en = getLang() === 'en', locale = en ? 'en-GB' : 'es-ES';
  // Decimales con tablas fijas (js/fixed-number.js), como el resto del HTML de
  // la jornada.
  const fmt = value => fixedDecimal(value, { lang: en ? 'en' : 'es', maximumFractionDigits:1 });
  const distance = Number(day.distanceKm || day.elevationProfile?.distance) || null;
  const guide = buildSimplifiedGuide({ distanceKm:distance, neutralStartTimeUtc:day.neutralStartTimeUtc, realStartTimeUtc:day.realStartTimeUtc,
    estimatedFinishTimeUtc:day.estimatedFinishTimeUtc, summits:day.profileSummits || [], waypoints:day.profileWaypoints || [], primaryType:day.primaryType });
  const passageTimes = hasSimplifiedGuide(guide);
  // Los pies de puerto solo aparecen en la lista completa de Jornada, como
  // filas secundarias; en la vista de Perfil (`layout: 'wide'`) todos los
  // puntos reales van de entrada como cuadros, sin tarjetas sueltas de pie.
  const allKeyRows = guide.filter(row => row.type !== 'start');
  const footBySummitKm = new Map((day.profileSummits || [])
    .filter(summit => summit?.km != null && summit.startKm != null && summit.startKm < summit.km)
    .map(summit => [summit.km, summit.startKm]));
  const sectorLengthByKm = new Map((day.profileWaypoints || [])
    .filter(w => w?.km != null && (w.type === 'cobblestone' || w.type === 'sterrato') && w.lengthKm != null && Number(w.lengthKm) > 0)
    .map(w => [w.km, Number(w.lengthKm)]));
  const onlyTowns = allKeyRows.some(row => row.type === 'town')
    && allKeyRows.every(row => row.type === 'town' || row.type === 'finish');
  const relevant = allKeyRows.filter(row => row.type !== 'climb_foot' && row.type !== 'town');
  const wideRows = onlyTowns ? allKeyRows.filter(row => row.type !== 'climb_foot') : relevant;
  const keyRows = wide ? wideRows : allKeyRows;
  // En recorridos con muchos puntos (Jornada), el resumen prioriza el desenlace.
  // La última fila suele ser la meta, por lo que las seis últimas conservan
  // cinco puntos clave previos y la llegada sin alterar el orden de carrera.
  const initial = wide ? wideRows
    : onlyTowns ? allKeyRows.filter(row => row.type !== 'climb_foot')
      : relevant.length > 6 ? relevant.slice(-6) : relevant;
  const hasPoints = points && !day.isCancelledDay && hasStageKeyPoints(day);
  // Sin puntos clave, se muestran las cifras del perfil (columna lateral en
  // Jornada; tres cuadros bajo el perfil en la vista Perfil).
  const profileData = day.elevationProfile;
  const summaryRows = points && !map && !hasPoints && !day.isCancelledDay && interactive ? [
    [en ? 'Elevation gain' : 'Desnivel positivo', profileData.elevationGain, '+'],
    [en ? 'Highest point' : 'Punto más alto', profileData.maxElevation, ''],
    [en ? 'Lowest point' : 'Punto más bajo', profileData.minElevation, '']
  ].filter(([, value]) => Number.isFinite(Number(value)) && value !== null) : [];
  const summaryPanel = summaryRows.length
    ? `<section class="stage-key-panel stage-key-panel--summary"><header class="stage-profile-heading"><h2>${en ? 'Profile data' : 'Datos del perfil'}</h2></header><dl class="stage-summary">${summaryRows.map(([label, value, sign]) => `<div class="stage-summary__row"><dt>${label}</dt><dd>${sign}${fmt(Math.max(0, Math.round(Math.abs(value))))} m</dd></div>`).join('')}</dl></section>`
    : '';
  const className = `stage-profile-layout${wide ? ' stage-profile-layout--wide' : ''}${hasPoints || summaryPanel ? ' stage-profile-layout--points' : ''}`;
  return { interactive, selectable: interactive || map, official, wide, en, locale, fmt, keyRows, initial, footBySummitKm, sectorLengthByKm, passageTimes, timeZoneLabel, hasPoints, summaryPanel, className };
}

// Filas (Jornada/Mapa) o cuadros (Perfil) de Puntos clave. hoverData (perfil
// interactivo) aporta la pendiente media de cada puerto; sin él, solo la longitud.
function keyRowsHtml(model, day, rows, hoverData) {
  const { selectable, wide, en, fmt, footBySummitKm, sectorLengthByKm, passageTimes, timeZoneLabel } = model;
  return rows.map(row => {
      const label = row.label || (row.type === 'finish' ? rdLocation(day,'finishLocation') || rdLocation(day,'startLocation') : t(`stage.guide.${row.type}`));
      const secondaryLabel = row.secondaryType && !(wide && row.secondaryType === 'finish')
        ? (row.secondaryLabel || t(`stage.guide.${row.secondaryType}`))
        : '';
      const fullLabel = secondaryLabel && secondaryLabel !== label ? `${label} · ${secondaryLabel}` : label;
      const time = passageTimes && row.timeUtc ? formatTimeUser(row.timeUtc)?.display : null;
      // Ficha del puerto: longitud y pendiente media.
      const footKm = row.type === 'summit' ? footBySummitKm.get(row.km) : null;
      let climbStats = '';
      if (footKm != null) {
        const climb = hoverData ? profileSegmentStats(hoverData.profile, footKm, row.km, hoverData.interpolateAlt) : null;
        climbStats = `${fmt(row.km - footKm)} km${climb ? ` ${en ? 'at' : 'al'} ${fixedDecimal(climb.gradient, { lang: en ? 'en' : 'es', maximumFractionDigits:1, minimumFractionDigits:1 })} %` : ''}`;
      }
      const timeText = time ? `${row.isEstimated ? '≈ ' : ''}${time}${timeZoneLabel ? ` ${timeZoneLabel}` : ''}` : '';
      if (wide) {
        let kmText = '';
        if (row.kmToGo != null) {
          kmText = (row.type === 'finish' || row.kmToGo <= 0.05)
            ? t('stage.guide.atFinish')
            : `-${fmt(Math.max(0, row.kmToGo))} km`;
        }
        const sectorLen = (row.type === 'cobblestone' || row.type === 'sterrato') ? sectorLengthByKm.get(row.km) : null;
        const sectorStats = sectorLen != null ? `${fmt(sectorLen)} km` : '';
        const metaText = [kmText, climbStats || sectorStats, timeText].filter(Boolean).join(SEP);
        const hasSheet = selectable && row.type === 'summit' && Boolean(sheetSummit(day, row.km));
        const body = `${guideMarkerSVG(row.type,{ category:row.category,secondaryKind:row.secondaryType,theme:profileThemeName(day) })}`
          + `<span class="stage-key-name">${sepHtml(fullLabel)}</span>`
          + (metaText ? `<span class="stage-key-meta"${time && row.isEstimated ? ` title="${esc(t('stage.guide.estimatedNote'))}"` : ''}>${metaText}</span>` : '')
          + (hasSheet ? CLIMB_CHEVRON_HTML : '');
        const cls = `stage-key-row${hasSheet ? ' stage-key-row--climb' : ''}`;
        return selectable ? `<button type="button" class="${cls}" data-point-km="${row.km}" aria-pressed="false">${body}</button>` : `<div class="${cls}">${body}</div>`;
      }
      const small = [timeText, climbStats].filter(Boolean).join(SEP);
      const kmCol = row.kmToGo == null ? '' : (row.kmToGo <= 0.05 ? '0 km' : `-${fmt(Math.max(0, row.kmToGo))} km`);
      if (row.type === 'climb_foot') {
        const footBody = `<span class="stage-key-km">${kmCol}</span><span class="stage-key-foot-mark" aria-hidden="true"></span><span class="stage-key-name">${en ? 'Foot of' : 'Pie de'} ${esc(row.label || (en ? 'climb' : 'puerto'))}${timeText ? `${SEP}${timeText}` : ''}</span>`;
        return selectable ? `<button type="button" class="stage-key-row stage-key-row--foot" data-point-km="${row.km}" aria-pressed="false">${footBody}</button>` : `<div class="stage-key-row stage-key-row--foot">${footBody}</div>`;
      }
      const body = `<span class="stage-key-km">${kmCol}</span>${guideMarkerSVG(row.type,{ category:row.category,secondaryKind:row.secondaryType,theme:profileThemeName(day) })}<span class="stage-key-name">${sepHtml(fullLabel)}${small ? `<small ${time && row.isEstimated ? `title="${esc(t('stage.guide.estimatedNote'))}"` : ''}>${small}</small>` : ''}</span>`;
      return selectable ? `<button type="button" class="stage-key-row" data-point-km="${row.km}" aria-pressed="false">${body}</button>` : `<div class="stage-key-row">${body}</div>`;
  }).join('');
}

// Mampostería de la jornada terminada con vídeos (docs/plans/videos-5-2.md,
// D9): dos columnas que crecen por separado. Principal: Perfil, Información y
// Revive; lateral: Puntos clave, Vídeos y las acciones. Los paneles ajenos al
// perfil llevan data-profile-extra y el montaje los conserva.
const MASONRY_CLASS = 'stage-profile-layout stage-profile-layout--points stage-profile-layout--videos';

function keyPanelHtml({ en, keyRows, initial }, rowsHtml) {
  return `<section class="stage-key-panel"><header class="stage-profile-heading"><h2>${en ? 'Key points' : 'Puntos clave'}</h2><button type="button" class="stage-key-toggle" ${keyRows.length <= initial.length ? 'hidden' : ''}>${en ? 'Show all' : 'Ver todos'}</button></header><div class="stage-key-shell"><div class="stage-key-list" tabindex="0" aria-label="${en ? 'Route points' : 'Puntos del recorrido'}">${rowsHtml}</div></div></section>`;
}

// Altitud por km para la pendiente de los puertos, sin gráfico en pantalla.
function keyRowsHoverData(model, day, race) {
  return model.hasPoints && model.interactive && model.footBySummitKm.size
    ? buildElevationProfileSVG({ profile:day.elevationProfile, summits:day.profileSummits || [], waypoints:day.profileWaypoints || [],
        width:800, height:320, color:race?.colorHex, lang:getLang() }).hoverData
    : null;
}

function profileShellHtml(model, rowsHtml = '', extras = null, title = '') {
  const { interactive, official, en, hasPoints, summaryPanel } = model || {};
  const panel = model ? `<section class="stage-profile-panel"><header class="stage-profile-heading"><h2>${title || (en ? 'Profile' : 'Perfil')}</h2><output class="stage-profile-readout" aria-live="polite" data-hint="${en ? 'Touch the profile to read distance and altitude' : 'Toca el perfil para ver distancia y altitud'}"></output>${interactive && official ? `<div class="stage-profile-modes" role="group" aria-label="${en ? 'Profile format' : 'Tipo de perfil'}"><button type="button" data-mode="interactive">${en ? 'Interactive' : 'Interactivo'}</button><button type="button" data-mode="official">${en ? 'Official' : 'Oficial'}</button></div>` : ''}</header><div class="stage-profile-graphic"></div></section>` : '';
  const keyPanel = hasPoints ? keyPanelHtml(model, rowsHtml) : '';
  const sideClass = !hasPoints && summaryPanel ? 'stage-side stage-side--summary' : 'stage-side';
  if (extras) {
    return `<div class="stage-main">${panel}${extras.main || ''}</div><div class="${sideClass}">${keyPanel || summaryPanel || ''}${extras.side || ''}<div class="stage-side__actions"></div></div>`;
  }
  const side = keyPanel || summaryPanel;
  return `${panel}${side ? `<div class="${sideClass}">${side}<div class="stage-side__actions"></div></div>` : ''}`;
}

/** Perfil y Puntos clave en HTML para el build: panel del perfil con el
 *  gráfico vacío (lo dibuja mountStageProfile) y lista resumida de puntos.
 *  `extras` ({ main, side }): mampostería con los paneles de la jornada, también
 *  sin perfil. `title`: título del panel en lugar de «Perfil». */
export function stageProfileHtml(day, race, assets = [], { points = false, timeZoneLabel = null, extras = null, title = '', layout = 'side' } = {}) {
  const model = profileModel(day, { points, timeZoneLabel, layout }, assets);
  if (!model) return extras ? { className: MASONRY_CLASS, html: profileShellHtml(null, '', extras) } : null;
  const hoverData = keyRowsHoverData(model, day, race);
  return { className: extras ? MASONRY_CLASS : model.className, html: profileShellHtml(model, model.hasPoints ? keyRowsHtml(model, day, model.initial, hoverData) : '', extras, title) };
}

/** Panel de Puntos clave de la jornada para la página del mapa; cadena vacía
 *  si la jornada no tiene puntos. */
export function stageKeyPointsHtml(day, race, { timeZoneLabel = null } = {}) {
  const model = profileModel(day, { points: true, timeZoneLabel, map: true });
  return model.hasPoints ? keyPanelHtml(model, keyRowsHtml(model, day, model.initial, keyRowsHoverData(model, day, race))) : '';
}

/** Lista de Puntos clave junto al mapa: horas del visitante, «Ver todos» y
 *  selección. `onSelect(desde, hasta)` recibe el tramo de la fila pulsada (del
 *  pie a la cima en un puerto) o nada al retirarla. Un puerto con pie abre su
 *  ficha: encuadra el puerto al abrir, `onCursor(km)` sigue el cursor de la
 *  ficha y al cerrar se restaura la selección anterior. */
export function mountStageKeyPoints(panel, { day, race, timeZoneLabel = null, onSelect, onCursor } = {}) {
  panel._keyPointsCleanup?.();
  const model = profileModel(day, { points: true, timeZoneLabel, map: true });
  const { en, keyRows, initial, footBySummitKm } = model;
  const hoverData = keyRowsHoverData(model, day, race);
  const list = panel.querySelector('.stage-key-list'), toggle = panel.querySelector('.stage-key-toggle');
  let all = false, pressedKm = null, currentKm = null;
  // Marca la fila pulsada o, con un km elegido, las de ±1 km.
  const mark = km => {
    currentKm = km ?? null;
    if (currentKm == null) pressedKm = null;
    list.querySelectorAll('[data-point-km]').forEach(row => {
      const rowKm = Number(row.dataset.pointKm);
      row.setAttribute('aria-pressed', String(currentKm != null && (currentKm === pressedKm ? rowKm === pressedKm : Math.abs(rowKm - currentKm) <= 1)));
    });
  };
  const draw = () => {
    toggle.textContent = all ? (en ? 'Show less' : 'Ver menos') : (en ? 'Show all' : 'Ver todos');
    list.innerHTML = keyRowsHtml(model, day, all ? keyRows : initial, hoverData);
    mark(currentKm);
  };
  const onClick = event => {
    if (event.target.closest('.stage-key-toggle')) { all = !all; draw(); return; }
    const row = event.target.closest('[data-point-km]');
    if (!row) return;
    const km = Number(row.dataset.pointKm);
    const summit = sheetSummit(day, km);
    if (summit) {
      if (pressedKm === summit.km && currentKm === summit.km) { mark(null); onSelect?.(); return; }
      pressedKm = summit.km;
      mark(summit.km);
      openClimbSheet({ day, race, summit, onCursor,
        onOpen: () => onSelect?.(summit.startKm, summit.km),
        onClose: () => onCursor?.(summit.km) });
      return;
    }
    if (pressedKm === km && currentKm === km) { mark(null); onSelect?.(); return; }
    pressedKm = km;
    mark(km);
    onSelect?.(footBySummitKm.get(km) ?? km, km);
  };
  panel.addEventListener('click', onClick);
  panel._keyPointsCleanup = () => panel.removeEventListener('click', onClick);
  draw();
}

// Monta el armazón del perfil. En la mampostería solo sustituye el panel del
// perfil y el de Puntos clave (o Datos del perfil): los paneles de la jornada
// y el reproductor abierto siguen en su sitio.
function placeShell(host, model) {
  const main = host.querySelector(':scope > .stage-main');
  const side = host.querySelector(':scope > .stage-side');
  // Conserva el título que trae el HTML («Perfil y datos» en la columna lateral).
  const title = host.querySelector('.stage-profile-heading > h2')?.textContent || '';
  if (!main || !side || !host.classList.contains('stage-profile-layout--videos')) {
    host.className = model.className;
    host.innerHTML = profileShellHtml(model, '', null, title);
    return;
  }
  const shell = document.createElement('template');
  shell.innerHTML = profileShellHtml(model, '', { main: '', side: '' }, title);
  const newSide = shell.content.querySelector('.stage-side');
  main.querySelector(':scope > .stage-profile-panel')?.remove();
  main.prepend(shell.content.querySelector('.stage-profile-panel'));
  side.querySelector(':scope > .stage-key-panel')?.remove();
  const keyPanel = newSide.querySelector(':scope > .stage-key-panel');
  if (keyPanel) side.prepend(keyPanel);
  side.className = newSide.className;
  host.className = MASONRY_CLASS;
}

export function mountStageProfile(host, { day, race, assets = [], points = false, temporal = false, hidePointNames = false, timeZoneLabel = null, layout = 'side' } = {}) {
  if (!host) return () => {};
  host._profileCleanup?.();
  const model = profileModel(day, { points, timeZoneLabel, layout }, assets);
  // Sin perfil, la mampostería conserva Información, Revive y Vídeos.
  if (!model) { if (!host.querySelector(':scope > .stage-main')) host.hidden = true; return () => {}; }
  const { interactive, official, en, locale, fmt, keyRows, initial, footBySummitKm, hasPoints } = model;
  let preferred;
  try { preferred = localStorage.getItem('cc_profile_mode'); } catch { /* Preferencia opcional. */ }
  let mode = official && (!interactive || preferred === 'official') ? 'official' : 'interactive';
  let all = false, selectedKm = null, pinnedKm = null, range = null, drag = null, hoverData, lastWidth = 0;
  host.hidden = false;
  placeShell(host, model);
  const graphic = host.querySelector('.stage-profile-graphic');
  const readout = host.querySelector('output');
  const svgNode = (selector, tag, cls) => {
    const svg = graphic.querySelector('svg');
    let node = svg.querySelector(selector);
    if (!node) { node = document.createElementNS('http://www.w3.org/2000/svg', tag); node.setAttribute('class', cls); svg.append(node); }
    return node;
  };
  const setAttrs = (node, attrs) => { for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value); };
  const clampKm = km => Math.max(0, Math.min(hoverData.xMax, km));
  const kmAt = clientX => { const box = graphic.getBoundingClientRect(); return clampKm((clientX - box.left - hoverData.ML) / hoverData.PW * hoverData.xMax); };
  // La lectura vive en la cabecera con altura fija: aparecer o desaparecer no
  // desplaza el perfil.
  const clearReadout = () => { readout.innerHTML = ''; };
  const clearPoint = () => {
    selectedKm = null;
    graphic.querySelector('.stage-profile-selection')?.setAttribute('display', 'none');
    clearReadout();
    host.querySelectorAll('[data-point-km]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  };
  const clearRange = () => {
    range = null;
    graphic.querySelectorAll('.stage-profile-dim').forEach(node => node.remove());
  };
  const selectKm = km => {
    if (!hoverData) return;
    selectedKm = clampKm(km);
    const line = svgNode('.stage-profile-selection', 'line', 'stage-profile-selection');
    setAttrs(line, { x1:hoverData.X(selectedKm), x2:hoverData.X(selectedKm), y1:hoverData.MT, y2:hoverData.BL });
    line.removeAttribute('display');
    const kmText = `${fmt(selectedKm)} km`;
    const altText = `${Math.round(hoverData.interpolateAlt(selectedKm)).toLocaleString(locale, { useGrouping:'always' })} m`;
    readout.innerHTML = `<span class="stage-profile-readout__main"><strong>${kmText}${SEP}${altText}</strong></span>`;
    graphic.setAttribute('aria-valuenow', selectedKm.toFixed(1));
    graphic.setAttribute('aria-valuetext', `${kmText}, ${altText}`);
    // El punto se marca a ±1 km de la posición señalada en el perfil.
    host.querySelectorAll('[data-point-km]').forEach(button => button.setAttribute('aria-pressed', String(Math.abs(Number(button.dataset.pointKm)-selectedKm) <= 1)));
  };
  // Tramo entre dos kilómetros: banda sombreada, bordes y cifras bajo el eje.
  const drawRange = (kmA, kmB, label = null) => {
    if (!hoverData) return;
    const stats = profileSegmentStats(hoverData.profile, clampKm(kmA), clampKm(kmB), hoverData.interpolateAlt);
    if (!stats) return;
    range = { a:kmA, b:kmB, label };
    graphic.querySelector('.stage-profile-selection')?.setAttribute('display', 'none');
    // El tramo se marca sobre el propio perfil: conserva su color y el resto
    // del gráfico se atenúa, sea cual sea el color de la carrera.
    const x1 = hoverData.X(stats.from), x2 = hoverData.X(stats.to);
    const left = hoverData.ML, right = hoverData.ML + hoverData.PW, top = 0, bottom = hoverData.BL + 1;
    const dim = svgNode('.stage-profile-dim', 'path', 'stage-profile-dim');
    setAttrs(dim, { d:`M${left},${top}H${x1}V${bottom}H${left}Z M${x2},${top}H${right}V${bottom}H${x2}Z` });
    const m = value => Math.round(value).toLocaleString(locale, { useGrouping:'always' });
    const gradient = stats.gradient.toLocaleString(locale, { maximumFractionDigits:1, minimumFractionDigits:1 }).replace('-', '−');
    readout.innerHTML = `<span class="stage-profile-readout__main"><span class="stage-profile-readout__label">${label ? esc(label) : (en ? 'Section' : 'Tramo')}</span>`
      + `<strong>${fmt(stats.distance)} km</strong><strong>+${m(stats.ascent)} m</strong><span>−${m(stats.descent)} m</span><span>${gradient} %</span>`
      + `<button type="button" class="stage-profile-readout__clear" data-clear-range>${en ? 'Clear' : 'Quitar'}</button></span>`;
    graphic.setAttribute('aria-valuetext', readout.textContent);
  };
  const sizePoints = () => {
    const panel = host.querySelector('.stage-key-panel');
    if (!panel) return;
    // Con Puntos clave al lado del perfil (rejilla de dos columnas, desde 761 px
    // en css/app.css), la columna lateral (Puntos clave y, debajo, las acciones
    // de la jornada) no supera el alto del perfil. En la mampostería, Puntos
    // clave solo; Vídeos y las acciones siguen debajo.
    const wide = getComputedStyle(host).gridTemplateColumns.trim().split(/\s+/).length > 1;
    const actions = host.querySelector('.stage-side__actions');
    const masonry = host.classList.contains('stage-profile-layout--videos');
    const actionsH = !masonry && actions?.childElementCount ? actions.offsetHeight + 12 : 0;
    panel.style.maxHeight = wide ? `${host.querySelector('.stage-profile-panel').offsetHeight - actionsH}px` : '';
  };
  // Alto común de los dos formatos: el oficial ocupa el mismo hueco que el
  // interactivo y el panel no cambia de tamaño al alternar.
  // Los rótulos verticales de los puertos necesitan altura libre sobre la silueta.
  const graphicHeight = width => width < 520 ? 264 : Math.max(330, Math.min(450, width * .55));
  const draw = () => {
    host.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
    if (mode !== 'interactive') clearReadout();
    if (mode === 'official') {
      for (const attr of ['role','tabindex','aria-valuenow','aria-valuetext','aria-valuemin','aria-valuemax','aria-label']) graphic.removeAttribute(attr);
      graphic.style.height = `${graphicHeight(Math.max(240, graphic.clientWidth))}px`;
      const url = official.url || official.filePath;
      const isPdf = /\.pdf(?:[?#]|$)/i.test(url);
      graphic.innerHTML = isPdf ? `<iframe class="stage-profile-official-pdf" src="${esc(url)}#view=FitH" title="${en ? 'Official profile' : 'Perfil oficial'}"></iframe>` : `<img class="stage-profile-official" src="${esc(url)}" alt="${en ? 'Official profile' : 'Perfil oficial'}">`;
      graphic.querySelector('img')?.addEventListener('load', sizePoints);
      graphic.querySelector('img,iframe')?.addEventListener('error', () => {
        graphic.innerHTML = `<p>${en ? 'Unable to load the profile.' : 'No se ha podido cargar el perfil.'}</p>${interactive ? `<button type="button" data-fallback>${en ? 'View interactive profile' : 'Ver perfil interactivo'}</button>` : `<a href="${esc(url)}" target="_blank" rel="noopener">${en ? 'Open profile' : 'Abrir perfil'}</a>`}`;
        graphic.querySelector('[data-fallback]')?.addEventListener('click', () => { mode='interactive'; draw(); });
      });
    } else {
      graphic.style.height = '';
      const width = Math.max(240, graphic.clientWidth);
      const result = buildElevationProfileSVG({ profile:day.elevationProfile, summits:day.profileSummits || [], waypoints:day.profileWaypoints || [],
        startLocation:rdLocation(day,'startLocation'), finishLocation:rdLocation(day,'finishLocation') || rdLocation(day,'startLocation'),
        width, hidePointNames, height:graphicHeight(width), color:race.colorHex, theme:profileThemeName(race?.slug || race?.slugEn ? race : day), lang:getLang(), progressFraction:temporal ? profileProgress(day) : null,
        timeHatch:temporal && profileUsesTimeHatch(day) });
      graphic.innerHTML = result.svg; hoverData=result.hoverData;
      graphic.setAttribute('tabindex','0'); graphic.setAttribute('role','slider');
      graphic.setAttribute('aria-label', en ? 'Explore route distance and altitude' : 'Consultar distancia y altitud del recorrido');
      graphic.setAttribute('aria-valuemin','0'); graphic.setAttribute('aria-valuemax',String(hoverData?.xMax || 0));
      graphic.setAttribute('aria-valuenow',String(selectedKm || 0));
      if (range) drawRange(range.a, range.b, range.label);
      else if (selectedKm != null) selectKm(selectedKm);
      else clearReadout();
    }
    sizePoints();
  };
  const drawPoints = () => {
    if (!hasPoints) return;
    const list = host.querySelector('.stage-key-list');
    list.innerHTML = keyRowsHtml(model, day, all ? keyRows : initial, hoverData);
    sizePoints();
  };
  const onHostClick = event => {
    if (event.target.closest('[data-clear-range]')) { clearRange(); if (selectedKm != null) selectKm(selectedKm); else clearReadout(); return; }
    const button = event.target.closest('[data-mode], [data-point-km], .stage-key-toggle');
    if (!button) return;
    if (button.dataset.mode) { mode=button.dataset.mode; try { localStorage.setItem('cc_profile_mode',mode); } catch {} draw(); }
    else if (button.dataset.pointKm != null) {
      // Un puerto con pie abre su ficha.
      const summit = sheetSummit(day, Number(button.dataset.pointKm));
      if (summit) { openClimbSheet({ day, race, summit }); return; }
      // Un punto clave pulsado muestra su tramo (el puerto entero si es una
      // cima); pulsarlo de nuevo lo retira.
      const wasPressed = button.getAttribute('aria-pressed') === 'true';
      clearRange(); pinnedKm = null; clearPoint();
      if (wasPressed) return;
      if (mode !== 'interactive') { mode='interactive'; draw(); }
      const km = Number(button.dataset.pointKm), footKm = footBySummitKm.get(km);
      if (footKm != null) drawRange(footKm, km, button.querySelector('.stage-key-name')?.firstChild?.textContent || null);
      else { pinnedKm = km; selectKm(km); }
      host.querySelectorAll('[data-point-km]').forEach(row => row.setAttribute('aria-pressed', String(row === button)));
    }
    else { all=!all; button.textContent=all ? (en ? 'Show less' : 'Ver menos') : (en ? 'Show all' : 'Ver todos'); drawPoints(); }
  };
  host.addEventListener('click', onHostClick);
  // Puerto bajo el puntero: el marcador o el nombre (`data-climb-km`) o el
  // tramo, entre el pie y la cima y por debajo de la curva.
  const climbAtPointer = (target, event) => {
    const marked = target?.closest?.('[data-climb-km]');
    if (marked) return sheetSummit(day, Number(marked.dataset.climbKm));
    const km = kmAt(event.clientX);
    const curveY = hoverData.Y(hoverData.interpolateAlt(km)), y = event.clientY - graphic.getBoundingClientRect().top;
    if (y < curveY - 4) return null;
    const climb = hoverData.climbs.find(c => km >= c.startKm && km <= c.endKm);
    return climb ? sheetSummit(day, climb.endKm) : null;
  };
  // Ratón: el puntero recorre el perfil. Pulsar y arrastrar (también con el
  // dedo, en horizontal) mide un tramo; una pulsación sin arrastre fija un punto.
  graphic.addEventListener('pointerdown', event => {
    if (mode !== 'interactive' || !hoverData || event.button > 0) return;
    drag = { km:kmAt(event.clientX), x:event.clientX, moved:false, id:event.pointerId, target:event.target };
  });
  graphic.addEventListener('pointermove', event => {
    if (mode !== 'interactive' || !hoverData) return;
    // Sobre un puerto pulsable (marcador, nombre o tramo), cursor de clic.
    if (event.pointerType !== 'touch') graphic.style.cursor = !drag && climbAtPointer(event.target, event) ? 'pointer' : '';
    if (drag && drag.id === event.pointerId) {
      if (!drag.moved && Math.abs(event.clientX - drag.x) < 6) return;
      if (!drag.moved) { drag.moved = true; try { graphic.setPointerCapture(event.pointerId); } catch { /* Sin captura, el arrastre sigue dentro del gráfico. */ } }
      drawRange(drag.km, kmAt(event.clientX));
      return;
    }
    if (event.pointerType === 'touch' || range) return;
    selectKm(kmAt(event.clientX));
  });
  // Al salir del perfil, el punto de paso del puntero desaparece; se conserva
  // el punto fijado con un clic o el tramo medido.
  graphic.addEventListener('pointerleave', event => {
    graphic.style.cursor = '';
    if (event.pointerType === 'touch' || range || drag) return;
    if (pinnedKm != null) selectKm(pinnedKm); else clearPoint();
  });
  graphic.addEventListener('pointerup', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const { moved: wasDrag, target } = drag;
    drag = null;
    if (wasDrag) return;
    // Pulsar un puerto (marcador, nombre o tramo) abre su ficha.
    const summit = climbAtPointer(target, event);
    if (summit) { openClimbSheet({ day, race, summit }); return; }
    clearRange(); pinnedKm = kmAt(event.clientX); selectKm(pinnedKm);
  });
  graphic.addEventListener('pointercancel', () => { drag = null; });
  graphic.addEventListener('keydown', event => {
    if (mode !== 'interactive' || !hoverData) return;
    if (event.key === 'Escape' && range) { clearRange(); if (selectedKm != null) selectKm(selectedKm); else clearReadout(); return; }
    if (event.key === 'Enter' && selectedKm != null) {
      const climb = hoverData.climbs.find(c => selectedKm >= c.startKm && selectedKm <= c.endKm);
      const summit = climb && sheetSummit(day, climb.endKm);
      if (summit) { event.preventDefault(); openClimbSheet({ day, race, summit }); }
      return;
    }
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    if (event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      const anchor = range ? range.a : (selectedKm || 0);
      drawRange(anchor, (range ? range.b : anchor) + step);
      return;
    }
    clearRange();
    pinnedKm = event.key === 'Home' ? 0 : event.key === 'End' ? hoverData.xMax : (selectedKm || 0)+step;
    selectKm(pinnedKm);
  });
  draw(); drawPoints();
  const resize = new ResizeObserver(() => { if (graphic.clientWidth !== lastWidth) { lastWidth=graphic.clientWidth; draw(); } else sizePoints(); });
  resize.observe(graphic);
  // Las acciones de la jornada llegan después (jornada.js): recalcular el alto.
  const actionsSlot = host.querySelector('.stage-side__actions');
  const actionsObserver = actionsSlot ? new MutationObserver(sizePoints) : null;
  actionsObserver?.observe(actionsSlot, { childList:true });
  const tick = () => { if (temporal && !document.hidden && mode === 'interactive') draw(); };
  const timer = temporal ? setInterval(tick,60000) : null;
  document.addEventListener('visibilitychange',tick);
  host._profileCleanup = () => { resize.disconnect(); actionsObserver?.disconnect(); clearInterval(timer); document.removeEventListener('visibilitychange',tick); host.removeEventListener('click',onHostClick); };
  return host._profileCleanup;
}

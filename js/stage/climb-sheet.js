// Ficha de puerto: modal (<dialog>) con el perfil detallado de un puerto.
//
// Muestra el nombre y la categoría (o el nombre propio de la cima, `honor`), el
// perfil del puerto con cada tramo coloreado por su pendiente y el porcentaje
// redondeado dentro, la leyenda de las clases de pendiente y seis cifras. Los
// datos salen del perfil de la jornada (`elevationProfile` y `profileSummits`
// con `startKm`); no se dibuja nada más fino que el dato.
//
// Diseño y decisiones: docs/plans/perfiles-estetica-puertos.md, sección D. La lógica de tramos y de
// cifras (`climbSheetModel`) y el dibujo (`buildClimbSheetSVG`) son funciones
// deterministas, sin DOM: se portan igual a Swift y Kotlin.

import { profileTheme, profileThemeName } from './profile-theme.js';
import { summitMarkerSVG } from './elevation-profile-pro.js';
import { fixedDecimal } from '../fixed-number.js';
import { esc, SEP } from '../shared/html.js';
import { t, getLang } from '../i18n.js';

// Agrupación de tramos: 1 km (2 km en puertos de más de 12 km). El resto final
// va como tramo propio y más estrecho; si mide menos de 0,3 km se une al último
// tramo completo.
const LONG_CLIMB_KM = 12;
const REMAINDER_MIN_KM = 0.3;
// Por debajo de este ancho (unidades del dibujo) las cifras van en dos bloques
// de tres columnas y la leyenda en dos líneas.
const WIDE_FROM = 560;
const MAX_WINDOW_KM = 1;
const CURSOR_STEP_KM = 0.1;
// Ventana de la pendiente que lee el cursor: 200 m, centrada en él.
const CURSOR_WINDOW_KM = 0.2;

const round1 = value => Math.round(value * 10) / 10;

/** Clase de pendiente (0 a 4): menos del 3 %, 3 a 6, 6 a 9, 9 a 12 y más del 12 %. */
function slopeClass(gradient) {
  return gradient < 3 ? 0 : gradient < 6 ? 1 : gradient < 9 ? 2 : gradient < 12 ? 3 : 4;
}

function interpolate(points, km) {
  if (km <= points[0].km) return points[0].alt;
  const last = points[points.length - 1];
  if (km >= last.km) return last.alt;
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid].km <= km) lo = mid; else hi = mid; }
  const f = (km - points[lo].km) / ((points[hi].km - points[lo].km) || 1);
  return points[lo].alt + f * (points[hi].alt - points[lo].alt);
}

// Pendiente máxima: la mayor de las ventanas de 1 km (o del puerto entero si
// mide menos) que empiezan cada 100 m, más la que acaba en la cima. Nunca
// puntual: una ventana más corta que el dato inventaría detalle.
function maxWindowGradient(alt, from, to) {
  const win = Math.min(MAX_WINDOW_KM, to - from);
  const at = start => (alt(start + win) - alt(start)) / (win * 1000) * 100;
  let best = at(to - win);
  for (let start = from; start + win <= to + 1e-9; start += CURSOR_STEP_KM) best = Math.max(best, at(start));
  return best;
}

// Serie de `detail` (altitud cada `stepM` metros desde el pie, calculada del
// GPX): los puntos anteriores a la cima, cerrados con `altitude` en el km de la
// cima, como en Android e iOS. Sin una serie válida devuelve null y el puerto
// usa el perfil de la jornada.
function detailSeries(summit, startKm, km) {
  const step = Number(summit.detail?.stepM) / 1000, alts = summit.detail?.alts;
  if (!(step > 0) || !Array.isArray(alts) || !alts.every(Number.isFinite)) return null;
  const series = alts.map((alt, i) => ({ km: startKm + i * step, alt })).filter(point => point.km < km - 1e-6);
  if (series.length < 2 || !Number.isFinite(summit.altitude)) return null;
  series.push({ km, alt: summit.altitude });
  return series;
}

/**
 * Cifras y tramos de un puerto a partir de `detail` (altitudes cada 100 m) o,
 * sin él, del perfil de la jornada. Devuelve null si falta el perfil, el pie de
 * puerto o el puerto mide menos de 50 m. Sin `detail`, altitudes de la curva
 * (como `effectiveSummitAlt`), no la manual de la cima.
 */
export function climbSheetModel(day, summit) {
  const points = day?.elevationProfile?.points;
  if (!Array.isArray(points) || points.length < 2 || summit?.km == null || summit.startKm == null) return null;
  const last = points[points.length - 1].km;
  const xMax = Number(day.elevationProfile.distance) || last;
  const km = Math.min(summit.km, xMax), startKm = Math.max(0, summit.startKm);
  const length = km - startKm;
  if (!(length >= 0.05)) return null;
  const curve = detailSeries(summit, startKm, km) || points;
  const alt = at => interpolate(curve, at);

  // Siempre de kilómetro en kilómetro (de 2 en 2 en puertos largos), aunque el
  // perfil tenga menos puntos: la pendiente de un tramo se lee de la curva.
  const unit = length > LONG_CLIMB_KM ? 2 : 1;
  const trams = [];
  for (let from = startKm; km - from > 1e-6;) {
    let to = Math.min(km, from + unit);
    if (km - to < REMAINDER_MIN_KM && km - to > 1e-6) to = km;
    trams.push({ from, to, gradient: (alt(to) - alt(from)) / ((to - from) * 1000) * 100 });
    from = to;
  }
  trams.forEach((tram, i) => { tram.partial = trams.length > 1 && i === trams.length - 1 && tram.to - tram.from < unit * 0.8; });

  const startAlt = alt(startKm), summitAlt = alt(km);
  return {
    name: summit.name || '', category: summit.category || null, honor: summit.honor || null,
    km, startKm, length, unit, trams, points: curve, alt,
    startAlt, summitAlt,
    gain: Math.round(summitAlt - startAlt),
    avgGradient: (summitAlt - startAlt) / (length * 1000) * 100,
    maxGradient: maxWindowGradient(alt, startKm, km),
  };
}

const formatters = lang => ({
  d1: value => fixedDecimal(value, { lang, maximumFractionDigits: 1, minimumFractionDigits: 1 }).replace(/^-/, '−'),
  int: value => fixedDecimal(Math.round(value), { lang, maximumFractionDigits: 0, useGrouping: 'always' }).replace(/^-/, '−'),
  km: value => fixedDecimal(round1(value), { lang, maximumFractionDigits: 1 }),
});

/**
 * Dibujo del puerto: tramos coloreados por pendiente con su porcentaje, escala
 * de altitud con rejilla fina, regla de km del puerto y marcador de la cima.
 * Los colores salen de variables CSS (`--slope-0..4`, `--slope-ink-0..4`,
 * `--text`, `--border`, `--modal-surface`), que dan el claro y el oscuro.
 * Devuelve { svg, geo }; `geo.X(k)` y `geo.Y(alt)` miden en unidades del dibujo
 * (k = km desde el pie del puerto).
 */
export function buildClimbSheetSVG(model, { width, height, theme = 'tour', lang = 'es' } = {}) {
  const f = formatters(lang);
  const T = profileTheme(theme);
  const compact = width < 520;
  const ML = compact ? 34 : 44, MR = 16, MT = 20, MB = 26;
  const PW = width - ML - MR, BL = height - MB;
  const { startKm, length, trams, alt } = model;
  const a0 = Math.floor((model.startAlt - 20) / 50) * 50, a1 = Math.ceil((model.summitAlt + 20) / 50) * 50;
  const X = k => ML + (k / length) * PW, Y = a => BL - (a - a0) / (a1 - a0) * (BL - MT);
  const XK = km => X(km - startKm);

  let s = '';
  const range = a1 - a0, step = range > 700 ? 200 : range > 300 ? 100 : 50;
  for (let a = Math.ceil(a0 / step) * step; a <= a1; a += step) {
    s += `<line x1="${ML}" x2="${width - MR}" y1="${Y(a).toFixed(1)}" y2="${Y(a).toFixed(1)}" stroke="var(--border)"/>`
      + `<text x="${ML - 6}" y="${Y(a).toFixed(1)}" text-anchor="end" dominant-baseline="middle" font-size="10.5" fill="var(--text-muted)">${f.int(a)}</text>`;
  }

  let over = '';
  trams.forEach(tram => {
    const c = slopeClass(tram.gradient);
    const vertices = [[tram.from, alt(tram.from)], ...model.points.filter(p => p.km > tram.from && p.km < tram.to).map(p => [p.km, p.alt]), [tram.to, alt(tram.to)]];
    const outline = vertices.map((p, i) => `${i ? 'L' : 'M'}${XK(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    s += `<path class="cs-tram" d="${outline}L${XK(tram.to).toFixed(1)},${BL}L${XK(tram.from).toFixed(1)},${BL}Z" fill="var(--slope-${c})" stroke="var(--bg-card)" stroke-width="1"/>`;
    if (XK(tram.to) - XK(tram.from) < 10) return;
    const x = (XK(tram.from) + XK(tram.to)) / 2, size = tram.partial ? (compact ? 8 : 9) : (compact ? 9.5 : 11);
    // El porcentaje va dentro del tramo, a 8 unidades de la base, si bajo su
    // texto (unas 14 unidades de ancho) la curva deja la altura del texto más
    // 14 de aire sobre la base. Si no, va sobre el perfil, a 6 unidades de la
    // curva y en tinta. Igual que en iOS.
    const midKm = (tram.from + tram.to) / 2, halfKm = 7 / PW * length;
    const ys = [midKm - halfKm, midKm, midKm + halfKm].map(k => Y(alt(Math.min(Math.max(k, tram.from), tram.to))));
    const label = `${Math.round(tram.gradient)}`.replace('-', '−');
    if (BL - Math.max(...ys) >= size + 14) {
      s += `<text x="${x.toFixed(1)}" y="${BL - 8}" text-anchor="middle" font-size="${size}" font-weight="700" fill="var(--slope-ink-${c})">${label}</text>`;
    } else {
      over += `<text x="${x.toFixed(1)}" y="${(Math.min(...ys) - 6).toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="var(--text)">${label}</text>`;
    }
  });

  const vertices = [[startKm, model.startAlt], ...model.points.filter(p => p.km > startKm && p.km < model.km).map(p => [p.km, p.alt]), [model.km, model.summitAlt]];
  s += `<path d="${vertices.map((p, i) => `${i ? 'L' : 'M'}${XK(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')}" fill="none" stroke="var(--text)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>`
    + `<line x1="${ML}" x2="${width - MR}" y1="${BL}" y2="${BL}" stroke="var(--text)"/>` + over;

  // Regla: los límites de los tramos y, al final, la longitud exacta; esta se
  // omite si el último tramo mide menos de medio tramo (igual que iOS y
  // Android), salvo en un puerto de un solo tramo.
  const lastTram = trams[trams.length - 1];
  const showFinal = trams.length === 1 || lastTram.to - lastTram.from >= 0.5 * model.unit;
  const marks = [0, ...trams.map(tram => tram.to - startKm)];
  marks.forEach((k, i) => {
    const last = i === marks.length - 1, x = X(k);
    s += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${BL}" y2="${BL + 5}" stroke="var(--text)"/>`;
    if (last && !showFinal) return;
    const text = last ? `${f.km(k)} km` : f.km(k);
    // Si la última marca intermedia queda a menos de 40 unidades de la final
    // (o del texto de esta), se omite para que no se pisen.
    const finalWidth = 6 * `${f.km(length)} km`.length;
    if (showFinal && !last && i === marks.length - 2 && X(length) - x < Math.max(40, finalWidth + 3 * text.length + 6)) return;
    s += `<text x="${x.toFixed(1)}" y="${BL + 20}" text-anchor="${i === 0 ? 'start' : last ? 'end' : 'middle'}" font-size="10.5" fill="var(--text-muted)">${text}</text>`;
  });

  const cima = { x: X(length), y: Y(model.summitAlt) };
  s += summitMarkerSVG(cima.x, cima.y, 9.5, { category: model.category, fill: T.cima });

  const cursor = `<g class="cs-cursor" display="none"><line y1="${MT}" y2="${BL}" stroke="var(--text)" stroke-width="1.2" stroke-dasharray="3 3"/><circle r="4.5" fill="var(--text)" stroke="var(--bg-card)" stroke-width="2"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" `
    + `style="font-family:var(--font-body,'Cronometro Sans','Google Sans',Roboto,sans-serif);display:block" aria-hidden="true">${s}${cursor}</svg>`;
  return { svg, geo: { ML, MR, MT, BL, PW, X, Y, width, height } };
}

function categoryText(model) {
  if (model.honor) return String(model.honor);
  if (model.category === 'HC') return t('stage.climb.special');
  if (model.category && model.category !== 'M') return t('stage.climb.category', { n: model.category });
  return '';
}

const ICON_CLOSE = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

/**
 * Abre la ficha de un puerto de la jornada. `summit` es un elemento de
 * `profileSummits` con `startKm`. `onOpen()` se llama al abrir (el mapa 3D
 * encuadra el puerto); `onCursor(km)` con el km de carrera del cursor (null no
 * se envía: al salir el cursor vuelve a la cima); `onClose()` al cerrar.
 * Devuelve false si no hay datos para dibujar la ficha.
 */
export function openClimbSheet({ day, race = null, summit, onOpen, onCursor, onClose } = {}) {
  const model = climbSheetModel(day, summit);
  if (!model || document.querySelector('dialog.climb-sheet')) return false;
  const lang = getLang() === 'en' ? 'en' : 'es';
  const f = formatters(lang);
  const theme = profileThemeName(race?.slug || race?.slugEn ? race : day);
  const category = categoryText(model);

  const dialog = document.createElement('dialog');
  dialog.className = 'rd-modal-overlay climb-sheet';
  dialog.setAttribute('aria-labelledby', 'climbSheetTitle');
  const classLabels = [0, 1, 2, 3, 4].map(c => t(`stage.climb.class${c}`));
  const figures = [
    [t('stage.climb.length'), `${f.d1(round1(model.length))} km`],
    [t('stage.climb.average'), `${f.d1(model.avgGradient)} %`],
    [t('stage.climb.gain'), `${f.int(model.gain)} m`],
    [t('stage.climb.summit'), `${f.int(model.summitAlt)} m`],
    [t('stage.climb.max'), `${f.d1(model.maxGradient)} %`],
    [t('stage.climb.raceKm'), f.d1(round1(model.km))],
  ];
  dialog.innerHTML =
    '<div class="rd-modal climb-sheet__box">'
    + '<div class="climb-sheet__bar">'
    + `<div><h2 class="climb-sheet__title" id="climbSheetTitle">${esc(model.name)}</h2>`
    + (category ? `<p class="climb-sheet__category${model.honor ? ' climb-sheet__category--honor' : ''}">${esc(category)}</p>` : '') + '</div>'
    + `<button type="button" class="rd-modal__close" aria-label="${esc(t('stage.climb.close'))}">${ICON_CLOSE}</button>`
    + '</div>'
    + '<section class="stage-profile-panel">'
    + `<header class="stage-profile-heading"><h2>${esc(t('stage.climb.profile'))}</h2><output class="stage-profile-readout" data-hint="${esc(t('stage.climb.hint'))}"></output></header>`
    + '<div class="climb-sheet__graphic" tabindex="0" role="slider"></div>'
    + `<ul class="climb-sheet__legend">${classLabels.map((label, c) => `<li><span class="climb-sheet__swatch" style="background:var(--slope-${c})"></span>${esc(label)}</li>`).join('')}</ul>`
    + '</section>'
    + '<section class="stage-profile-panel">'
    + `<header class="stage-profile-heading"><h2>${esc(t('stage.climb.data'))}</h2></header>`
    + `<dl class="climb-sheet__figures">${figures.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`
    + '</section></div>';
  document.body.append(dialog);

  const box = dialog.querySelector('.climb-sheet__box');
  const graphic = dialog.querySelector('.climb-sheet__graphic');
  const closeButton = dialog.querySelector('.rd-modal__close');

  let geo = null, cursorKm = null, openedAt = 0, lastWidth = 0;
  const readout = dialog.querySelector('output');
  const graphicHeight = width => width < 520 ? 250 : Math.max(240, Math.min(300, Math.round(width * 0.4)));
  // Pendiente en el punto del cursor, no la del tramo: la de una ventana de
  // 200 m centrada en él y desplazada para no salirse del
  // puerto, sobre la curva que se dibuja. Igual que iOS.
  const gradientAt = k => {
    const window = Math.min(CURSOR_WINDOW_KM, model.length);
    const from = Math.min(Math.max(model.startKm + k - window / 2, model.startKm), model.km - window);
    return (model.alt(from + window) - model.alt(from)) / (window * 1000) * 100;
  };

  const valueText = k => {
    return `km ${f.km(k)}, ${f.d1(gradientAt(k))} %, ${f.int(model.alt(model.startKm + k))} m`;
  };
  const showCursor = k => {
    if (!geo) return;
    cursorKm = Math.max(0, Math.min(model.length, k));
    const altitude = model.alt(model.startKm + cursorKm);
    const node = graphic.querySelector('.cs-cursor');
    node.removeAttribute('display');
    node.setAttribute('transform', `translate(${geo.X(cursorKm).toFixed(1)},0)`);
    node.querySelector('circle').setAttribute('cy', geo.Y(altitude).toFixed(1));
    readout.innerHTML = `<span class="stage-profile-readout__main"><strong>km ${f.km(cursorKm)}${SEP}${f.d1(gradientAt(cursorKm))} %${SEP}${f.int(altitude)} m</strong></span>`;
    graphic.setAttribute('aria-valuenow', String(round1(cursorKm)));
    graphic.setAttribute('aria-valuetext', valueText(cursorKm));
    onCursor?.(model.startKm + cursorKm);
  };
  const hideCursor = () => {
    cursorKm = null;
    graphic.querySelector('.cs-cursor')?.setAttribute('display', 'none');
    readout.innerHTML = '';
    onCursor?.(model.km);
  };

  const draw = () => {
    const width = Math.max(240, Math.round(graphic.clientWidth || box.clientWidth - 32));
    lastWidth = width;
    // En horizontal en móvil el alto disponible es corto: el dibujo se acorta.
    const height = Math.min(graphicHeight(width), Math.max(170, window.innerHeight - 260));
    const result = buildClimbSheetSVG(model, { width, height, theme, lang });
    geo = result.geo;
    graphic.innerHTML = result.svg;
    box.style.setProperty('--cs-ml', `${geo.ML}px`);
    box.style.setProperty('--cs-mr', `${geo.MR}px`);
    box.classList.toggle('climb-sheet__box--wide', width >= WIDE_FROM);
    if (cursorKm != null) showCursor(cursorKm); else graphic.setAttribute('aria-valuetext', valueText(0));
  };

  graphic.setAttribute('aria-label', t('stage.climb.slider'));
  graphic.setAttribute('aria-valuemin', '0');
  graphic.setAttribute('aria-valuemax', String(round1(model.length)));
  graphic.setAttribute('aria-valuenow', '0');
  const kmAt = clientX => {
    const box2 = graphic.getBoundingClientRect();
    return (clientX - box2.left - geo.ML) / geo.PW * model.length;
  };
  let dragging = false;
  graphic.addEventListener('pointerdown', event => {
    if (event.button > 0 || !geo) return;
    dragging = true;
    try { graphic.setPointerCapture(event.pointerId); } catch { /* Sin captura, el arrastre sigue dentro del dibujo. */ }
    showCursor(kmAt(event.clientX));
  });
  // El ratón recorre el perfil al pasar; el dedo, al arrastrar.
  graphic.addEventListener('pointermove', event => {
    if (!geo || (event.pointerType === 'touch' && !dragging)) return;
    showCursor(kmAt(event.clientX));
  });
  graphic.addEventListener('pointerup', () => { dragging = false; });
  graphic.addEventListener('pointercancel', () => { dragging = false; });
  graphic.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse' && !dragging) hideCursor(); });
  graphic.addEventListener('keydown', event => {
    const move = { ArrowRight: CURSOR_STEP_KM, ArrowUp: CURSOR_STEP_KM, ArrowLeft: -CURSOR_STEP_KM, ArrowDown: -CURSOR_STEP_KM, PageUp: 1, PageDown: -1 }[event.key];
    if (move == null && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    showCursor(event.key === 'Home' ? 0 : event.key === 'End' ? model.length : (cursorKm ?? 0) + move);
  });

  const resize = new ResizeObserver(() => { if (Math.round(graphic.clientWidth) !== lastWidth) draw(); });
  const close = () => { if (dialog.open) dialog.close(); };
  dialog.addEventListener('close', () => {
    resize.disconnect();
    dialog.remove();
    onClose?.();
  });
  // Clic en el velo cierra; no en los 300 ms siguientes a abrir, para que un
  // doble clic sobre el perfil no abra y cierre la ficha.
  dialog.addEventListener('click', event => { if (event.target === dialog && Date.now() - openedAt > 300) close(); });
  closeButton.addEventListener('click', close);

  dialog.showModal();
  openedAt = Date.now();
  draw();
  resize.observe(graphic);
  closeButton.focus();
  onOpen?.();
  return true;
}

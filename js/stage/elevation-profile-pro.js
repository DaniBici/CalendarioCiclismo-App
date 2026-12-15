// Perfil de altimetría con estética de gran vuelta (silueta sólida, regla de
// kilómetros, palos y rótulos verticales). Mismo contrato que
// `buildElevationProfileSVG`: devuelve { svg, hoverData }.
//
// Diseño y decisiones: docs/plans/perfiles-estetica-puertos.md (secciones C, F,
// G y H). Reglas que este módulo cumple:
// - Sin pendientes en el perfil general: la pendiente vive en la ficha. Lleva la
//   escala de altitud (eje y rejilla fina) y la altitud suavizada a 2 px.
// - Todos los iconos (puertos, sprints, bonificaciones, sectores) se dibujan
//   siempre. Cuando no cabe todo, solo se recorta el texto, por capas de
//   importancia: completo, nombre y solo icono.
// - Los palos y marcadores no cruzan el texto de otro elemento (prueba de
//   rectángulos). Los elementos en el mismo punto se apilan sin taparse.
// - Textura vectorial de baja opacidad (líneas de eco y trazos) dentro de la
//   silueta, solo si el dibujo mide 150 unidades de alto o más.
// Función determinista: depende solo de los datos y del ancho. La misma lógica
// se porta a Swift y Kotlin.

import { profileTheme } from './profile-theme.js';

const sv = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const thousands = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const fmt1 = (n, lang) => { const s = (Math.round(n * 10) / 10).toFixed(1); return lang === 'en' ? s : s.replace('.', ','); };

// Anchura de un texto del rótulo: suma de las anchuras medidas de cada letra de
// Cronometro Sans en negrita (en em; las acentuadas valen como su base). El
// SVG no tiene DOM donde medir y la función es determinista. La letra normal
// mide un 6 por ciento menos. Un 3 por ciento de holgura cubre la fuente de
// sustitución mientras carga. Las apps miden con su motor de texto.
const CHAR_EM = {"0":0.632,"1":0.394,"2":0.536,"3":0.541,"4":0.585,"5":0.56,"6":0.563,"7":0.496,"8":0.561,"9":0.563,"a":0.557,"b":0.61,"c":0.543,"d":0.609,"e":0.56,"f":0.37,"g":0.607,"h":0.582,"i":0.257,"j":0.257,"k":0.545,"l":0.247,"m":0.896,"n":0.582,"o":0.592,"p":0.61,"q":0.609,"r":0.4,"s":0.482,"t":0.383,"u":0.582,"v":0.531,"w":0.779,"x":0.51,"y":0.527,"z":0.481,"A":0.666,"B":0.613,"C":0.691,"D":0.691,"E":0.559,"F":0.53,"G":0.759,"H":0.705,"I":0.278,"J":0.539,"K":0.647,"L":0.52,"M":0.892,"N":0.705,"O":0.784,"P":0.594,"Q":0.784,"R":0.614,"S":0.56,"T":0.546,"U":0.655,"V":0.643,"W":0.953,"X":0.653,"Y":0.622,"Z":0.568," ":0.18,".":0.261,",":0.261,"'":0.226,"’":0.261,"-":0.32,"–":0.534,"(":0.345,")":0.345,"/":0.347,"%":0.824,"·":0.261,"…":0.747};
const ACCENT_BASE = {"á":"a","à":"a","â":"a","ä":"a","å":"a","é":"e","è":"e","ê":"e","ë":"e","í":"i","ì":"i","î":"i","ï":"i","ó":"o","ò":"o","ô":"o","ö":"o","ø":"o","ú":"u","ù":"u","û":"u","ü":"u","ñ":"n","ç":"c","Á":"A","À":"A","É":"E","È":"E","Í":"I","Ó":"O","Ú":"U","Ñ":"N","Ç":"C"};
const textWidth = (text, size, bold = true) => 1.03 * size * (bold ? 1 : 0.94)
  * [...String(text ?? '')].reduce((sum, ch) => sum + (CHAR_EM[ch] ?? CHAR_EM[ACCENT_BASE[ch]] ?? 0.58), 0);

// Umbral de textura: no se dibuja en perfiles bajos (miniperfiles, tarjetas).
const TEXTURE_MIN_HEIGHT = 150;
const TEXTURE_OPACITY = 0.08;
// Por debajo de este ancho el perfil va sin texto (móvil). Los rótulos verticales
// ocupan una columna estrecha, así que caben desde anchos de columna de escritorio.
const BREAKPOINT_COMPACT = 520;

// Glifos de los marcadores, centrados en (0,0) para un radio de 9.
const GLYPH_MOUNTAIN = '<path d="M-7 3.5L-2.5-3.5L0 0L2.5-4L7 3.5Z" fill="#fff"/>';
// Pavé: rejilla 3 × 3 (Lucide `grid-3x3`), la misma del mapa y del botón del documento.
const GLYPH_PAVE = '<g fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="-5.5" y="-5.5" width="11" height="11" rx="1.5"/><path d="M-5.5-1.8h11M-5.5 1.8h11M-1.8-5.5v11M1.8-5.5v11"/></g>';
const GLYPH_STERRATO = '<g fill="none" stroke="#fff" stroke-width="1.8"><ellipse cx="-3.2" cy="2.2" rx="3.4" ry="2.3"/><ellipse cx="3.6" cy="2.2" rx="3" ry="2.1"/><ellipse cx="0" cy="-3" rx="3.4" ry="2.3"/></g>';
const GLYPH_SPLIT = '<g stroke="#fff" stroke-width="1.6" stroke-linecap="round"><line x1="0" y1="-4" x2="0" y2="-.6"/><line x1="0" y1="0" x2="2.6" y2="0"/><line x1="-2" y1="-7" x2="2" y2="-7"/></g>';

// Color de la silueta: el de la carrera. Con un color casi blanco (contraste con
// el blanco menor de 1,15 a 1) o sin color se usa una tinta neutra, porque no se
// distinguiría del fondo. Los claros como el amarillo del Tour valen: el
// contorno oscuro de la silueta los separa del fondo.
function luminance(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const v = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function silhouetteColors(color) {
  const hex = /^#[0-9a-f]{3}$/i.test(color || '') ? '#' + [...color.slice(1)].map(c => c + c).join('') : color;
  const lum = luminance(hex);
  const contrastWhite = lum == null ? 1 : 1.05 / (lum + 0.05);
  if (lum == null || contrastWhite < 1.15) {
    return { base: 'color-mix(in srgb, var(--text-muted) 55%, var(--bg-card))', tone: 'color-mix(in srgb, var(--text-muted) 85%, var(--bg-card))' };
  }
  // En oscuro (--profile-dark-correction: 1) la silueta se apaga un 28 %.
  const base = `color-mix(in srgb, ${hex}, black calc(28% * var(--profile-dark-correction, 0)))`;
  const tone = `color-mix(in srgb, ${hex}, black calc(28% + 22% * var(--profile-dark-correction, 0)))`;
  return { base, tone };
}

// Marcador de una cima: círculo con la categoría, rombo para HC, montaña si no
// hay categoría. Lo comparten el perfil general y la ficha de puerto
// (js/stage/climb-sheet.js).
export function summitMarkerSVG(cx, cy, r, { category = null, fill, ringColor = 'var(--bg-card)' } = {}) {
  const hc = category === 'HC';
  const ring = `stroke="${ringColor}" stroke-width="2.4"`;
  const shape = hc
    ? `<rect x="${(cx - r * 0.95).toFixed(1)}" y="${(cy - r * 0.95).toFixed(1)}" width="${(r * 1.9).toFixed(1)}" height="${(r * 1.9).toFixed(1)}" rx="2" fill="${fill}" ${ring} transform="rotate(45 ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`
    : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" ${ring}/>`;
  const k = r / 9;
  const g = inner => `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${k.toFixed(3)})">${inner}</g>`;
  const glyph = !category || category === 'M'
    ? g(GLYPH_MOUNTAIN)
    : g(`<text text-anchor="middle" dominant-baseline="middle" y="0.5" font-size="${hc ? 8 : 11}" font-weight="700" fill="#fff">${sv(category)}</text>`);
  return shape + glyph;
}

// Altitud para dibujar: cada punto se promedia con los puntos a menos de
// `halfWindowKm` (2 px del dibujo), con pesos en triángulo. No se remuestrea: un
// punto sin vecinos en la ventana (junto a un hueco del GPX) conserva su
// altitud, así que rampas, cambios de pendiente y cimas se mantienen. Funde los
// grupos de puntos apretados que alternan 10 a 50 m y dibujan dientes de sierra.
// Misma regla que las apps (`displayProfilePoints` en Android, `displayPoints`
// en iOS). La lectura al pasar el ratón usa los puntos originales.
function displayPoints(points, halfWindowKm) {
  if (!(halfWindowKm > 0)) return points;
  let lower = 0;
  return points.map(p => {
    while (points[lower].km <= p.km - halfWindowKm) lower++;
    let sum = 0, weights = 0;
    for (let j = lower; j < points.length && points[j].km < p.km + halfWindowKm; j++) {
      const w = 1 - Math.abs(points[j].km - p.km) / halfWindowKm;
      sum += w * points[j].alt; weights += w;
    }
    return { km: p.km, alt: weights ? sum / weights : p.alt };
  });
}

export function buildProfileProSVG({
  profile, summits = [], waypoints = [], startLocation = '', finishLocation = '',
  width = 1200, height = 400, color = null, lang = 'es', theme = 'tour',
  hidePointNames = false, progressFraction = null,
} = {}) {
  const T = profileTheme(theme);
  const rawPts = profile.points;
  const xMax = profile.distance;
  const compact = width < BREAKPOINT_COMPACT || hidePointNames;
  const uid = Math.random().toString(36).slice(2, 8);

  // Sin sectores de pavé o sterrato, las localidades van justo bajo los kilómetros.
  const hasSectors = waypoints.some(w => w?.km != null && (w.type === 'cobblestone' || w.type === 'sterrato') && w.km >= 0 && w.km <= xMax);
  const ML = compact ? 40 : 56, MR = compact ? 14 : 28, MB = compact ? 46 : (hasSectors ? 76 : 56);
  const MT = compact ? 22 : Math.round(Math.min(150, Math.max(80, height * 0.36)));
  const PW = width - ML - MR, PH = height - MT - MB, BL = MT + PH;

  const amin = Math.min(...rawPts.map(p => p.alt)), amax = Math.max(...rawPts.map(p => p.alt));
  const span = Math.max(1, amax - amin);
  // Escala de altitud (reglas de siempre): base 150 m bajo el mínimo y suelo de
  // 1100 m para comparar etapas de montaña entre sí. Un recorrido de poco
  // relieve lo reduce (cuatro veces su altitud máxima, entre 100 y 1100 m).
  const yMin = Math.max(0, (profile.minElevation ?? amin) - 150);
  const yFloor = Math.min(1100, Math.max(100, Math.ceil((profile.maxElevation ?? amax) * 4 / 100) * 100));
  const yMax = Math.max(yFloor, (profile.maxElevation ?? amax) + Math.min(200, yFloor * 0.2));
  const yRange = yMax - yMin;
  const pts = displayPoints(rawPts, 2 * xMax / Math.max(1, PW));
  const X = km => ML + (km / xMax) * PW;
  const Y = alt => MT + PH - ((alt - yMin) / yRange) * PH;

  const interpolateOn = arr => km => {
    if (km <= arr[0].km) return arr[0].alt;
    const last = arr[arr.length - 1];
    if (km >= last.km) return last.alt;
    let lo = 0, hi = arr.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m].km <= km) lo = m; else hi = m; }
    const t = (km - arr[lo].km) / ((arr[hi].km - arr[lo].km) || 1);
    return arr[lo].alt + t * (arr[hi].alt - arr[lo].alt);
  };
  const interpolateAlt = interpolateOn(pts), rawInterpolateAlt = interpolateOn(rawPts);

  const colors = silhouetteColors(color);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.km).toFixed(1)},${Y(p.alt).toFixed(1)}`).join('');
  const polyArea = (a, b) => {
    const q = [[a, interpolateAlt(a)], ...pts.filter(p => p.km > a && p.km < b).map(p => [p.km, p.alt]), [b, interpolateAlt(b)]];
    return q.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('') + `L${X(b).toFixed(1)},${BL}L${X(a).toFixed(1)},${BL}Z`;
  };

  // ── Puertos: estadísticas y zonas ────────────────────────────────────
  const climbsMeta = [];
  let climbTone = '';
  for (const s of summits) {
    if (s.km == null || s.startKm == null || s.startKm >= s.km) continue;
    const a = Math.max(0, s.startKm), b = Math.min(s.km, xMax);
    if (b - a < 0.05) continue;
    const startAlt = rawInterpolateAlt(a), summitAlt = rawInterpolateAlt(b), len = b - a;
    climbTone += `<path class="ep-climb-tone" d="${polyArea(a, b)}" fill="${colors.tone}"/>`;
    climbsMeta.push({
      startKm: a, endKm: b, lengthKm: Math.round(len * 10) / 10,
      avgGradient: Math.round(((summitAlt - startAlt) / (len * 1000)) * 1000) / 10,
      gain: Math.round(summitAlt - startAlt), summitAlt: Math.round(summitAlt),
      name: s.name || null, category: s.category || null,
    });
  }

  // ── Silueta, textura y trazo ─────────────────────────────────────────
  const silhouette = `${line}L${X(xMax).toFixed(1)},${BL}L${ML},${BL}Z`;
  let texture = '';
  if (height >= TEXTURE_MIN_HEIGHT) {
    const echoStep = Math.max(9, PH * 0.065);
    let echoes = '';
    for (let i = 1; i <= 8; i++) {
      const o = TEXTURE_OPACITY * 1.5 * (1 - (i - 1) / 8);
      echoes += `<path d="${pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.km).toFixed(1)},${(Y(p.alt) + i * echoStep).toFixed(1)}`).join('')}" stroke-width="1" stroke-opacity="${o.toFixed(3)}" stroke-linejoin="round"/>`;
    }
    const gap = compact ? 6 : 7;
    let hatch = '';
    for (let x = ML - PH; x < ML + PW; x += gap) hatch += `<line x1="${x}" y1="${BL}" x2="${x + PH}" y2="${MT}" stroke-width="0.7" stroke-opacity="${TEXTURE_OPACITY}"/>`;
    texture = `<clipPath id="ep-sil-${uid}"><path d="${silhouette}"/></clipPath><g clip-path="url(#ep-sil-${uid})" fill="none" stroke="var(--text)">${echoes}${hatch}</g>`;
  }
  const outline = `<path d="${line}" fill="none" stroke="var(--text)" stroke-width="${compact ? 1.1 : 1.25}" stroke-linejoin="round" stroke-linecap="round"/>`;

  // ── Escala de altitud ────────────────────────────────────────────────
  const yStep = yRange <= 120 ? 25 : yRange <= 250 ? 50 : yRange < 600 ? 100 : yRange > 2500 ? 500 : 200;
  let yScale = '';
  for (let alt = Math.ceil(yMin / yStep) * yStep; alt <= yMax; alt += yStep) {
    const cy = Y(alt).toFixed(1);
    yScale += `<line x1="${ML}" x2="${ML + PW}" y1="${cy}" y2="${cy}" stroke="var(--text)" stroke-opacity="0.16" stroke-width="0.8" stroke-dasharray="4,3"/>`
      + `<text x="${ML - 7}" y="${cy}" text-anchor="end" dominant-baseline="middle" font-size="11" fill="var(--text-muted)">${thousands(alt)}</text>`;
  }
  yScale += `<text x="${ML - 7}" y="${MT - 12}" text-anchor="end" font-size="10" fill="var(--text-muted)">m</text>`;

  // Avance en directo: lo que falta por recorrer se vela con el color del panel.
  let progress = '';
  if (progressFraction != null) {
    const px = ML + PW * Math.max(0, Math.min(1, progressFraction));
    progress = `<rect x="${px.toFixed(1)}" y="${MT - 2}" width="${(ML + PW - px).toFixed(1)}" height="${PH + 2}" fill="var(--bg-card)" fill-opacity="0.55"/>`
      + `<line x1="${px.toFixed(1)}" x2="${px.toFixed(1)}" y1="${MT}" y2="${BL}" stroke="var(--text)" stroke-width="1.5"/>`;
  }

  // ── Regla de kilómetros ──────────────────────────────────────────────
  const bandH = 7;
  let ruler = '';
  for (let k = 0, i = 0; k < xMax; k += 10, i++) {
    const b = Math.min(xMax, k + 10);
    ruler += `<rect x="${X(k).toFixed(1)}" y="${BL}" width="${(X(b) - X(k)).toFixed(1)}" height="${bandH}" fill="${i % 2 ? 'var(--border)' : 'var(--text)'}"/>`;
  }
  // Paso de rótulos: el menor que deja sitio al más ancho («190 km») y 10 de aire.
  const rulerSize = compact ? 10 : 11;
  const labelStep = [10, 20, 50, 100].find(s => {
    const widest = `${Math.floor(xMax / s) * s} km`.length * rulerSize * 0.6;
    return (s / xMax) * PW >= widest + 10;
  }) ?? 100;
  for (let k = 0; k <= xMax + 0.01; k += labelStep) {
    ruler += `<text x="${X(k).toFixed(1)}" y="${BL + bandH + 13}" text-anchor="${k === 0 ? 'start' : 'middle'}" font-size="${rulerSize}" fill="var(--text-muted)">${k} km</text>`;
  }

  // Sectores de pavé y sterrato: banda bajo la regla. En compacto no se dibuja:
  // quedaría suelta bajo los rótulos de km y los iconos ya marcan cada sector.
  const sectorY = BL + bandH + 20;
  let sectors = '';
  for (const w of waypoints) {
    if (compact || w?.km == null || (w.type !== 'cobblestone' && w.type !== 'sterrato') || w.km < 0 || w.km > xMax) continue;
    const len = w.lengthKm || 0.4;
    sectors += `<rect x="${X(w.km).toFixed(1)}" y="${sectorY}" width="${Math.max(2, (len / xMax) * PW).toFixed(1)}" height="5" fill="${w.type === 'cobblestone' ? 'var(--text-muted)' : '#c4975a'}"/>`;
  }
  const cobbles = waypoints.filter(w => w?.type === 'cobblestone' && w.km >= 0 && w.km <= xMax);
  if (cobbles.length >= 8 && !compact) {
    const km = cobbles.reduce((a, w) => a + (w.lengthKm || 0), 0);
    const text = lang === 'en' ? `${cobbles.length} cobbled sectors${km ? `, ${fmt1(km, lang)} km` : ''}` : `${cobbles.length} sectores de pavé${km ? `, ${fmt1(km, lang)} km` : ''}`;
    sectors += `<text x="${ML + PW}" y="${sectorY + 17}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${text}</text>`;
  }

  // ── Elementos anotados ───────────────────────────────────────────────
  const items = [];
  for (const u of summits) {
    if (u?.km == null || u.km < 0) continue;
    const k = Math.min(u.km, xMax);
    const cm = climbsMeta.find(c => c.endKm === Math.min(u.km, xMax) && c.name === (u.name || null));
    items.push({ tipo: 'cima', km: k, cx: X(k), cy: Y(interpolateAlt(k)), alt: rawInterpolateAlt(k), cat: u.category, honor: u.honor || null, featured: !!(u.featured || u.honor), nombre: u.name || '', stats: cm || null, puntos: cm ? cm.lengthKm * cm.avgGradient * cm.avgGradient : 0 });
  }
  for (const w of waypoints) {
    if (w?.km == null || w.km < 0 || w.km > xMax) continue;
    const base = { km: w.km, cx: X(w.km), cy: Y(interpolateAlt(w.km)), alt: interpolateAlt(w.km), nombre: w.name || '' };
    if (w.type === 'intermediate_sprint') items.push({ ...base, tipo: 'sprint' });
    else if (w.type === 'bonus_sprint') items.push({ ...base, tipo: 'bonus' });
    else if (w.type === 'intermediate_split') items.push({ ...base, tipo: 'split' });
    else if (w.type === 'cobblestone' || w.type === 'sterrato') items.push({ ...base, tipo: w.type === 'cobblestone' ? 'pave' : 'sterrato', len: w.lengthKm || 0, stars: w.stars });
    else if (w.type === 'town') items.push({ ...base, tipo: 'town' });
  }

  const importance = it => {
    if (it.tipo === 'cima') {
      let v = ({ HC: 100, '1': 80, '2': 62, '3': 48, '4': 38 })[it.cat] ?? 20;
      if (it.featured) v += 80;   // `featured` (y `honor`, que lo implica): titular editorial
      else if (it.honor) v += 60;
      v += Math.min(30, it.puntos / 20);
      if (it.km >= xMax - 25) v += 25;
      if (it.km >= xMax - 3) v += 15;
      return v + ((it.alt - amin) / span) * 15;
    }
    if (it.tipo === 'sprint') return 45;
    if (it.tipo === 'bonus') return 35;
    if (it.tipo === 'split') return 40;
    if (it.tipo === 'town') return 5;
    let v = 18 + Math.min(20, (it.len || 0) * 5);
    if (it.km >= xMax - 40) v += 20;
    if (it.stars) v += it.stars * 8;
    return v;
  };
  items.forEach(it => { it.imp = importance(it); });

  // Agrupar los elementos del mismo punto: se apilan.
  const groups = [];
  [...items].sort((a, b) => a.cx - b.cx || b.imp - a.imp).forEach(it => {
    const g = groups[groups.length - 1];
    if (g && Math.abs(it.cx - g.cx) < 4 && it.tipo !== 'town' && g.its[0].tipo !== 'town') g.its.push(it); else groups.push({ cx: it.cx, its: [it] });
  });
  groups.forEach(g => { g.its.sort((a, b) => b.imp - a.imp); g.imp = g.its[0].imp; });
  const order = [...groups].sort((a, b) => b.imp - a.imp || a.cx - b.cx);

  const total = items.length;
  const dense = total > 30;
  const Kfull = compact ? 0 : Math.floor(PW / (dense ? 140 : 70));
  const Kname = compact ? 0 : Math.floor(PW / (dense ? 90 : 40));
  const R = compact ? 7 : 9, FS = 12, TOP = 8;

  const fillOf = it => it.tipo === 'cima' ? T.cima : it.tipo === 'sprint' ? T.sprint : it.tipo === 'bonus' ? T.bonus
    : it.tipo === 'split' ? '#00838f' : it.tipo === 'sterrato' ? '#9c7a3c' : '#6b6f78';
  const glyphColor = it => it.tipo === 'bonus' ? T.bonusText : it.tipo === 'sprint' ? (T.sprintText || '#fff') : '#fff';
  const marker = (cx, cy, r, it) => {
    if (it.tipo === 'cima') {
      // Pulsable: abre la ficha del puerto (js/stage/profile.js). El círculo
      // transparente agranda la zona táctil sin cambiar el dibujo.
      return `<g class="ep-climb-hit" data-climb-km="${it.km}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${Math.max(r + 4, 13).toFixed(1)}" fill="transparent"/>`
        + summitMarkerSVG(cx, cy, r, { category: it.cat, fill: fillOf(it) }) + '</g>';
    }
    const ring = 'stroke="var(--bg-card)" stroke-width="2.4"';
    const shape = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${fillOf(it)}" ${ring}/>`;
    const k = r / 9;
    const g = (inner) => `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${k.toFixed(3)})">${inner}</g>`;
    let glyph;
    if (it.tipo === 'sprint' || it.tipo === 'bonus') {
      glyph = g(`<text text-anchor="middle" dominant-baseline="middle" y="0.5" font-size="11" font-weight="700" fill="${glyphColor(it)}">${it.tipo === 'bonus' ? 'B' : 'S'}</text>`);
    } else if (it.tipo === 'split') glyph = g(GLYPH_SPLIT);
    else if (it.tipo === 'pave') glyph = g(GLYPH_PAVE);
    else glyph = g(GLYPH_STERRATO);
    return shape + glyph;
  };

  const texto = (it, nivel) => {
    if (it.tipo === 'cima') {
      if (nivel === 'nombre' || !it.nombre) return [it.nombre, ''];
      const st = it.stats;
      return [it.nombre, `${thousands(it.alt)} m${st ? `, ${fmt1(st.lengthKm, lang)} km ${lang === 'en' ? 'at' : 'al'} ${fmt1(st.avgGradient, lang)} %` : ''}`];
    }
    return [it.nombre, ''];
  };

  const curveMinY = (x0, x1) => {
    let m = BL;
    for (const p of pts) { const x = X(p.km); if (x >= x0 && x <= x1) m = Math.min(m, Y(p.alt)); }
    const edge = x => Y(interpolateAlt(Math.max(0, Math.min(xMax, (x - ML) / PW * xMax))));
    return Math.min(m, edge(x0), edge(x1));
  };

  const fx = X(xMax), fy = Y(pts[pts.length - 1].alt), sx = X(0), sy = Y(pts[0].alt);
  // La bandera de meta ondea a la derecha del palo, en el margen; si no cabe (compacto), no se dibuja.
  const showsFinishFlag = MR >= 20;
  const busy = [
    { x0: sx - 2, x1: sx + 14, y0: sy - 24, y1: sy + 1 },
  ];
  if (showsFinishFlag) busy.push({ x0: fx + 1, x1: fx + 20, y0: fy - 26, y1: fy + 1 });
  const hit = r => busy.some(o => r.x0 < o.x1 + 1.5 && r.x1 > o.x0 - 1.5 && r.y0 < o.y1 + 1.5 && r.y1 > o.y0 - 1.5);
  const weight = r => busy.reduce((a, o) => a + ((r.x0 < o.x1 + 1.5 && r.x1 > o.x0 - 1.5 && r.y0 < o.y1 + 1.5 && r.y1 > o.y0 - 1.5) ? (o.txt ? 10 : 1) : 0), 0);

  let annotations = '';
  order.forEach((g, rank) => {
    const it = g.its[0], extra = g.its.slice(1), nExtra = extra.length;
    const isTown = it.tipo === 'town';
    const level = rank < Kfull ? 'completo' : rank < Kname ? 'nombre' : 'icono';
    const levels = level === 'completo' ? ['completo', 'nombre'] : level === 'nombre' ? ['nombre'] : [];
    const stack = (cx, yBase, r, step) => extra.map((q, j) => marker(cx, yBase - (j + 1) * step, r, q)).join('');

    // 1. Con rótulo vertical a un lado del palo.
    if (!compact) for (const nivel of levels) {
      const [l1, l2] = texto(it, nivel);
      if (!l1) continue;
      // El nombre propio de la cima (`honor`) nunca sustituye al nombre del
      // puerto: solo se escribe, tras el nombre, si el rótulo completo cabe; en
      // el nivel «nombre» o sin hueco, no aparece.
      const honorTxt = nivel === 'completo' && it.honor ? String(it.honor) : '';
      const w1 = textWidth(l1, FS), w0 = honorTxt ? 8 + textWidth(honorTxt, FS) : 0, w2 = l2 ? textWidth(l2, FS - 1.5, false) : 0;
      const need = w1 + w0 + (l2 ? 8 + w2 : 0);
      for (const side of ['l', 'r']) {
        const x0 = side === 'l' ? it.cx - FS - 5 : it.cx + 3, x1 = side === 'l' ? it.cx - 2 : it.cx + FS + 6;
        const base = Math.min(it.cy, curveMinY(x0, x1)) - 6;
        const hStack = nExtra * (2 * R + 3);
        const free = base - TOP - 2 * R - 8 - hStack;
        if (need > free && nivel === 'completo') continue;
        const L = Math.min(need, free);
        if (L < 40) continue;
        const topM = base - L - R - 4;
        const rText = { x0, x1, y0: base - L, y1: base + 2 }, rPole = { x0: it.cx - 1.2, x1: it.cx + 1.2, y0: topM - hStack, y1: it.cy }, rMark = { x0: it.cx - R, x1: it.cx + R, y0: topM - R - hStack, y1: topM + R };
        if (hit(rText) || hit(rPole) || hit(rMark)) continue;
        busy.push(Object.assign(rText, { txt: true }), rPole, rMark);
        const bx = side === 'l' ? it.cx - 5 : it.cx + 5 + FS * 0.75;
        const showHonor = honorTxt && L >= w1 + w0;
        // Solo se recorta el nombre si de verdad no cabe, con su anchura medida.
        let name = [...l1];
        if (w1 > L) { while (name.length > 3 && textWidth(name.join('').trimEnd() + '…', FS) > L) name.pop(); name = [...name.join('').trimEnd(), '…']; }
        let tspans = sv(name.join(''));
        if (showHonor) tspans += `<tspan dx="8" fill="var(--accent-text)">${sv(honorTxt)}</tspan>`;
        if (l2 && L >= w1 + (showHonor ? w0 : 0) + 8 + w2) tspans += `<tspan dx="8" font-weight="400" font-size="${FS - 1.5}" fill="var(--text-muted)">${sv(l2)}</tspan>`;
        annotations += `<g class="ep-annotation"><line x1="${it.cx.toFixed(1)}" x2="${it.cx.toFixed(1)}" y1="${(topM - hStack).toFixed(1)}" y2="${it.cy.toFixed(1)}" stroke="var(--text)" stroke-width="1.2"/>`
          + `<circle cx="${it.cx.toFixed(1)}" cy="${it.cy.toFixed(1)}" r="3" fill="var(--text)" stroke="var(--bg-card)" stroke-width="1.2"/>`
          + `<text${it.tipo === 'cima' ? ` class="ep-climb-hit" data-climb-km="${it.km}"` : ''} transform="translate(${bx.toFixed(1)},${base.toFixed(1)}) rotate(-90)" font-size="${FS}" font-weight="700" fill="var(--text)">${tspans}</text>`
          + (isTown ? '' : marker(it.cx, topM, R, it) + stack(it.cx, topM, R, 2 * R + 3)) + '</g>';
        return;
      }
    }
    if (isTown) return; // las localidades solo se muestran con texto

    // 2. Solo icono: siempre se dibuja. Palo corto, apilado y tamaño según densidad.
    const r = Math.max(compact ? 4.5 : 6, Math.min(R, (PW / Math.max(1, total)) * 0.62));
    const step = 2 * r + 3, hStack = nExtra * step;
    let best = null, bestWeight = Infinity;
    for (let n = 0; n < 8; n++) {
      const yb = it.cy - 10 - r - n * step;
      if (yb - r - hStack < TOP) break;
      const rPole = { x0: it.cx - 1.2, x1: it.cx + 1.2, y0: yb - hStack, y1: it.cy }, rMark = { x0: it.cx - r, x1: it.cx + r, y0: yb - r - hStack, y1: yb + r };
      const w = weight(rPole) * 3 + weight(rMark);
      if (w < bestWeight) { bestWeight = w; best = { yb, rPole, rMark }; }
      if (w === 0) break;
    }
    if (!best) { const yb = it.cy - 10 - r; best = { yb, rPole: { x0: it.cx - 1.2, x1: it.cx + 1.2, y0: yb - hStack, y1: it.cy }, rMark: { x0: it.cx - r, x1: it.cx + r, y0: yb - r - hStack, y1: yb + r } }; }
    busy.push(best.rPole, best.rMark);
    annotations += `<g class="ep-annotation"><line x1="${it.cx.toFixed(1)}" x2="${it.cx.toFixed(1)}" y1="${(best.yb - hStack).toFixed(1)}" y2="${it.cy.toFixed(1)}" stroke="var(--text)" stroke-width="1"/>`
      + marker(it.cx, best.yb, r, it) + stack(it.cx, best.yb, r, step) + '</g>';
  });

  // ── Salida y meta ────────────────────────────────────────────────────
  // Localidades bajo la regla (o bajo los sectores), con 12 de margen hasta el borde.
  const namesY = BL + (hasSectors ? 58 : 38);
  const names = compact ? '' : `<text class="ep-point-name" x="${ML}" y="${namesY}" font-size="12.5" font-weight="700" fill="var(--text)">${sv(startLocation)}</text><text class="ep-point-name" x="${ML + PW}" y="${namesY}" text-anchor="end" font-size="12.5" font-weight="700" fill="var(--text)">${sv(finishLocation)}</text>`;
  const startFlag = `<g class="ep-start"><line x1="${sx}" x2="${sx}" y1="${sy - 20}" y2="${sy}" stroke="var(--text)" stroke-width="1.6"/><path d="M${sx} ${sy - 20}l11 4.5-11 4.5z" fill="var(--text)"/></g>`;
  let finishFlag = '';
  if (showsFinishFlag) {
    finishFlag = `<g class="ep-finish"><line x1="${fx}" x2="${fx}" y1="${fy - 22}" y2="${fy}" stroke="var(--text)" stroke-width="1.6"/>`;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) finishFlag += `<rect x="${fx + 1 + j * 6}" y="${fy - 22 + i * 6}" width="6" height="6" fill="${(i + j) % 2 ? 'var(--bg-card)' : 'var(--text)'}" stroke="var(--text)" stroke-width=".6"/>`;
    finishFlag += '</g>';
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" `
    + `style="font-family:var(--font-body,'Cronometro Sans','Google Sans',Roboto,sans-serif);display:block;overflow:hidden;" class="ep-detailed ep-pro">`
    + `<path d="${silhouette}" fill="${colors.base}"/>${climbTone}${texture}${yScale}${progress}${outline}${ruler}${sectors}${annotations}${startFlag}${finishFlag}${names}</svg>`;

  const hoverData = {
    width, height, ML, MR, MT, MB, PW, PH, BL, yMin, yMax, yRange, xMax,
    profile: rawPts, interpolateAlt: rawInterpolateAlt, X, Y, lang, climbs: climbsMeta,
  };
  return { svg, hoverData };
}

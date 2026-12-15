// Maillot junto al nombre en los PDF (jsPDF): el dibujo de jerseySvg
// (js/jerseys.js) con trazados vectoriales, recortado a la silueta y con el
// filete debajo. `fill` sale de jerseyFill: { color }, { spec } o { flag }.

import { TORSO, CUFF_DEPTH, JERSEY_OUTLINE, SLEEVE_POLYGONS, cuffPolygons } from './jerseys.js';

const HEX = /^#[0-9a-f]{6}$/i;
const hex = (value) => (HEX.test(value || '') ? value : null);
const unit = (value) => Math.max(0, Math.min(1, Number(value) || 0));

// Código de bandera que necesita el maillot (campeón nacional sin diseño).
export function jerseyFlagCode(fill) {
  return fill?.flag || null;
}

/**
 * Dibuja el maillot en el cuadrado de lado `size` con la esquina en (x, y),
 * con el mismo encuadre que el SVG (viewBox -0,6 -0,6 19,2 19,2).
 * `drawFlag(code, x, y, w)` pinta una bandera 4:3 (js/pdf-base.js).
 */
export function drawJerseyPdf(doc, fill, x, y, size, { edge = '#c8cacf', drawFlag } = {}) {
  if (!fill) return;
  const k = size / 19.2;
  const X = (u) => x + (u + 0.6) * k;
  const Y = (v) => y + (v + 0.6) * k;
  const outline = () => {
    const [sx, sy] = JERSEY_OUTLINE.start;
    const [[qx, qy], [ex, ey]] = JERSEY_OUTLINE.collar;
    doc.moveTo(X(sx), Y(sy));
    // Curva cuadrática del cuello como cúbica equivalente.
    doc.curveTo(X(sx + (2 / 3) * (qx - sx)), Y(sy + (2 / 3) * (qy - sy)),
      X(ex + (2 / 3) * (qx - ex)), Y(ey + (2 / 3) * (qy - ey)), X(ex), Y(ey));
    for (const [px, py] of JERSEY_OUTLINE.points) doc.lineTo(X(px), Y(py));
    doc.close();
  };
  const polygon = (points) => {
    points.forEach(([px, py], i) => (i ? doc.lineTo(X(px), Y(py)) : doc.moveTo(X(px), Y(py))));
    doc.close();
  };
  const fillPolygons = (color, list, evenOdd = false) => {
    if (!list.length) return;
    doc.setFillColor(color);
    list.forEach(polygon);
    if (evenOdd) doc.fillEvenOdd(); else doc.fill();
  };
  const rect = (color, rx, ry, rw, rh) => {
    doc.setFillColor(color);
    doc.rect(X(rx), Y(ry), rw * k, rh * k, 'F');
  };

  // Filete con el doble de grosor, debajo del dibujo: solo asoma la mitad exterior.
  doc.setDrawColor(edge);
  doc.setLineWidth(size * 0.12);
  doc.setLineJoin('round');
  outline();
  doc.stroke();
  doc.setLineJoin('miter');

  doc.saveGraphicsState();
  outline();
  doc.clip();
  doc.discardPath();
  if (fill.color) {
    rect(fill.color, 0, 0, 18, 18);
  } else if (fill.flag) {
    // Bandera 4:3 de 24 × 18 unidades centrada en la silueta (preserveAspectRatio slice).
    if (!drawFlag?.(fill.flag, X(-3), Y(0), 24 * k)) rect('#FFFFFF', 0, 0, 18, 18);
  } else {
    drawSpec(fill.spec || {}, { rect, fillPolygons, doc, X, Y, k });
  }
  doc.restoreGraphicsState();
}

// Capas en el orden de specLayers (js/jerseys.js).
function drawSpec(spec, { rect, fillPolygons, doc, X, Y, k }) {
  rect(hex(spec.base) || '#FFFFFF', 0, 0, 18, 18);
  if (hex(spec.sleeves)) fillPolygons(spec.sleeves, SLEEVE_POLYGONS);
  for (const band of Array.isArray(spec.bands) ? spec.bands.slice(0, 8) : []) {
    const color = hex(band?.color);
    const from = unit(band?.from);
    const to = Math.max(from, unit(band?.to));
    if (!color || !(to > from)) continue;
    if (band.dir === 'v') rect(color, TORSO.x + TORSO.w * from, 0, TORSO.w * (to - from), 18);
    else if (band.region === 'all') rect(color, 0, TORSO.y + TORSO.h * from, 18, TORSO.h * (to - from));
    else rect(color, TORSO.x, TORSO.y + TORSO.h * from, TORSO.w, TORSO.h * (to - from));
  }
  for (const shape of Array.isArray(spec.shapes) ? spec.shapes.slice(0, 8) : []) {
    const color = hex(shape?.color);
    const [sx, sy, sw, sh] = ['x', 'y', 'w', 'h'].map((key) => unit(shape?.[key]));
    if (!color || !(sw > 0) || !(sh > 0)) continue;
    if (shape.type === 'ellipse') {
      doc.setFillColor(color);
      doc.ellipse(X(TORSO.x + TORSO.w * sx), Y(TORSO.y + TORSO.h * sy), (TORSO.w * sw / 2) * k, (TORSO.h * sh / 2) * k, 'F');
    } else {
      rect(color, TORSO.x + TORSO.w * sx, TORSO.y + TORSO.h * sy, TORSO.w * sw, TORSO.h * sh);
    }
  }
  for (const layer of Array.isArray(spec.layers) ? spec.layers.slice(0, 24) : []) {
    const color = hex(layer?.fill);
    const polys = (Array.isArray(layer?.polys) ? layer.polys : []).filter((p) => Array.isArray(p) && p.length >= 6);
    if (!color || !polys.length) continue;
    fillPolygons(color, polys.map((p) => {
      const points = [];
      for (let i = 0; i + 1 < p.length; i += 2) points.push([Number(p[i]) || 0, Number(p[i + 1]) || 0]);
      return points;
    }), true);
  }
  const cuffs = (Array.isArray(spec.cuffs) ? spec.cuffs : []).map(hex).filter(Boolean).slice(0, 5);
  for (let i = cuffs.length - 1; i >= 0; i--) fillPolygons(cuffs[i], cuffPolygons(CUFF_DEPTH * (i + 1) / cuffs.length));
}

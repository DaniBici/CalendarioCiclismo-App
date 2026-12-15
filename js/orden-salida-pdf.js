// ─────────────────────────────────────────────────────────────────
//  ORDEN-SALIDA-PDF — genera el PDF del orden de salida de una contrarreloj
//  Base común (jsPDF, fuentes, cabeceras y pie): js/pdf-base.js.
//
//  Estética: la del PDF de inscritos, con la tabla de /orden-salida/: hora,
//  dorsal, bandera, corredor y franjas y nombre del equipo (en una CRE, hora
//  y equipo). Las horas son las locales de la jornada, como en el documento
//  oficial: el PDF es el mismo para cualquier visitante.
//  Contrarrelojistas y favoritos a la general (los filtros de la página)
//  llevan un distintivo tras el nombre y su leyenda al pie de cada página.
//  Maquetación: una o dos columnas que se llenan de arriba abajo y de
//  izquierda a derecha, en las páginas que hagan falta (planLayout).
// ─────────────────────────────────────────────────────────────────

import { localizedTeamName } from './services/national-team-name.js';
import { teamStripeColors } from './team-appearance.js';
import { jerseyFill } from './jerseys.js';
import { drawJerseyPdf, jerseyFlagCode } from './jersey-pdf.js';
import { startOrderLabels } from './orden-salida-html.js';
import { startOrderShowsSeconds, formatStartTime } from './orden-salida-zona.js';
import {
  createPdf, drawFirstSiteHeader, drawNextSiteHeader, drawRaceHeader, drawFooters, savePdf,
  preload,
} from './pdf-base.js';

export { preload };

const COL_GAP = 10;
const HEAD_ROW_H = 4.6;
// Alto de fila (mm): el natural y el mínimo, un 12 % menos, como la rejilla de inscritos.
const ROW_H = 4.3;
const MIN_ROW_H = 3.8;
const ROW_LINE = '#eceff3';

// Distintivos de los filtros de la página (startOrderTtDorsals y
// startOrderGcDorsals), con los colores de los de inscritos (js/inscritos-pdf.js).
const MARKS = {
  tt: { es: ['C', 'Contrarrelojistas'], en: ['T', 'TT specialists'], fill: '#e4e5e7', stroke: '#5f6368', text: '#1f1f1f' },
  gc: { es: ['G', 'General'], en: ['G', 'GC'], fill: '#d3e3fd', stroke: '#0842a0', text: '#0842a0' },
};

/**
 * Reparto de `n` filas en columnas y páginas: una columna si caben en la
 * primera página y, si no, dos (tres no se leen bien). El alto de fila baja
 * hasta MIN_ROW_H solo si así se ahorra una página. Devuelve
 * { columns, rowH, pages: [[filas por columna…], …] }.
 */
function planLayout(n, firstRoom, nextRoom) {
  const rowsFor = (room, rowH) => Math.max(1, Math.floor((room - HEAD_ROW_H) / rowH));
  const capacity = (columns, rowH, pages) => columns * (rowsFor(firstRoom, rowH) + (pages - 1) * rowsFor(nextRoom, rowH));
  const columns = n <= rowsFor(firstRoom, ROW_H) ? 1 : 2;
  let pageCount = 1;
  while (capacity(columns, ROW_H, pageCount) < n) pageCount++;
  let rowH = ROW_H;
  if (pageCount > 1) {
    for (let h = ROW_H - 0.02; h >= MIN_ROW_H; h -= 0.02) {
      if (capacity(columns, h, pageCount - 1) >= n) { rowH = h; pageCount--; break; }
    }
  }
  const pages = [];
  let left = n;
  while (left > 0) {
    const perCol = rowsFor(pages.length ? nextRoom : firstRoom, rowH);
    const onPage = Math.min(left, perCol * columns);
    // Columnas equilibradas en la página que no se llena.
    const height = onPage === perCol * columns ? perCol : Math.ceil(onPage / columns);
    const cols = [];
    for (let rest = onPage; rest > 0; rest -= height) cols.push(Math.min(height, rest));
    pages.push(cols);
    left -= onPage;
  }
  return { columns, rowH, pages };
}

/**
 * Genera y descarga el PDF del orden de salida. `entries`: filas de
 * start_order_entries_resolved por sortOrder; `teamFor(teamName)`: equipo de la
 * startlist (startOrderTeamResolver). Con `deliver({ blob, fileName })` entrega
 * el documento en lugar de descargarlo (página de las apps); con `pageUrl` fija
 * el enlace del pie.
 */
export async function generateStartOrderPDF(opts) {
  const { rd, race, entries, teamFor = () => null, deliver = null, jerseys = null } = opts;
  const isTtt = rd.primaryType === 'ttt';
  // Maillot que lleva cada corredor en la jornada, como en la página (sin
  // leyenda: decisión de Dani). `jerseys.byRiderId`: por id de la fila de inscritos.
  const jerseyOf = new Map();
  if (!isTtt) {
    for (const e of entries) {
      const entry = e.riderId ? jerseys?.byRiderId?.get(e.riderId) : null;
      const fill = entry ? jerseyFill(entry, jerseys.designs, race.gender) : null;
      if (fill) jerseyOf.set(e, fill);
    }
  }
  const ctx = await createPdf({
    identity: opts.identity, race,
    flagCodes: isTtt ? [] : [...entries.map(e => e.countryCode), ...[...jerseyOf.values()].map(jerseyFlagCode).filter(Boolean)],
  });
  const { doc, identity, raceName, isEn, flags, fontFamily, enc, fit, drawFlag, pageW, pageH, margin, siteHeaderH } = ctx;
  const { text, textMuted, border, dorsalBg } = identity.colors;
  const riderText = identity.colors.riderText || text;

  // ── Texto ──
  const { stageLabel, typeLabel, distLabel } = startOrderLabels(rd, isEn);
  const startLoc = (isEn ? rd.startLocationEn : null) || rd.startLocation;
  const label = isEn ? 'Start order' : 'Orden de salida';
  const detail = [race.raceFormat === 'one_day' ? '' : stageLabel, typeLabel, distLabel, startLoc].filter(Boolean).join(' · ');
  const isFemale = race.gender === 'female';
  const countWord = isTtt ? (isEn ? 'teams' : 'equipos') : (isEn ? 'riders' : (isFemale ? 'corredoras' : 'corredores'));
  const withSeconds = startOrderShowsSeconds(entries.map(e => e.startTime));
  const formatTime = value => formatStartTime(value, withSeconds);
  const first = entries[0]?.startTime;
  const last = entries[entries.length - 1]?.startTime;
  const range = first && last
    ? (isEn ? `${formatTime(first)} to ${formatTime(last)}, local time` : `De ${formatTime(first)} a ${formatTime(last)}, hora local`)
    : '';
  const statsText = [`${entries.length} ${countWord}`, range].filter(Boolean).join(' · ');

  doc.setProperties({ title: `${raceName} · ${label}`, subject: statsText, creator: identity.siteName || '' });

  // ── Página 1 ──
  drawFirstSiteHeader(ctx);
  const firstTop = drawRaceHeader(ctx, { label, detail, statsText });
  const nextTop = margin + siteHeaderH + 4;
  let contentBottom = pageH - 13;

  // Distintivos de los filtros de la página: leyenda al pie de cada página,
  // sobre el dominio, si alguno aparece.
  const markSets = isTtt ? {} : {
    tt: new Set(rd.startOrderTtDorsals || []),
    gc: new Set(rd.startOrderGcDorsals || []),
  };
  const presentMarks = Object.keys(markSets).filter(kind => entries.some(e => markSets[kind].has(e.dorsal)));
  const marksOf = e => presentMarks.filter(kind => markSets[kind].has(e.dorsal));
  if (presentMarks.length) contentBottom -= 6;

  const plan = planLayout(entries.length, contentBottom - firstTop, contentBottom - nextTop);
  const { rowH, columns } = plan;
  // Una sola columna mide lo mismo que cada una de dos: filetes y cabecera no
  // cruzan la página.
  const colW = (pageW - margin * 2 - COL_GAP) / 2;
  const fontSize = Math.min(8.2, Math.max(6.4, rowH * 1.85));
  const pt = fontSize * 0.3528;              // cuerpo en mm
  const baseOffset = pt * 0.36;              // de la mitad de la fila a la línea base

  // Anchos fijos: hora, dorsal y bandera; el resto se reparte entre corredor y equipo.
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(fontSize);
  const timeW = doc.getTextWidth(formatTime(first || '00:00:00')) + 2.2;
  const dorsalW = fontSize * 0.78;
  const dorsalH = Math.min(rowH - 0.8, pt * 1.15);
  const hasFlags = !isTtt && entries.some(e => e.countryCode && flags.has(String(e.countryCode).toLowerCase()));
  const flagW = pt * 1.3;
  const stripeW = pt * 1.12;
  const riderX = timeW + (isTtt ? 0 : dorsalW + 1.6 + (hasFlags ? flagW + 1.3 : 0));
  const restW = colW - riderX;
  const riderW = isTtt ? 0 : restW * 0.5;
  const teamX = riderX + riderW;
  const teamW = colW - teamX;

  const drawColumnHead = (x, y) => {
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(Math.min(7, fontSize - 0.6));
    doc.setTextColor(textMuted);
    const baseY = y + HEAD_ROW_H / 2 + baseOffset;
    doc.text(enc(isEn ? 'Start' : 'Salida'), x, baseY);
    if (!isTtt) {
      doc.text(enc(isEn ? 'Bib' : 'Dor.'), x + timeW + dorsalW / 2, baseY, { align: 'center' });
      doc.text(enc(isEn ? 'Rider' : (isFemale ? 'Corredora' : 'Corredor')), x + riderX, baseY);
    }
    doc.text(enc(isEn ? 'Team' : 'Equipo'), x + teamX, baseY);
    doc.setDrawColor(border);
    doc.setLineWidth(0.25);
    doc.line(x, y + HEAD_ROW_H, x + colW, y + HEAD_ROW_H);
  };

  const drawTeam = (team, teamName, x, midY, maxW) => {
    if (!teamName) return;
    let textX = x;
    const stripes = teamStripeColors(team);
    if (stripes) {
      const sy = midY - stripeW / 2;
      const w3 = stripeW / 3;
      stripes.forEach((c, i) => {
        doc.setFillColor(c);
        doc.rect(x + i * w3, sy, w3 + (i < 2 ? 0.02 : 0), stripeW, 'F');
      });
      doc.setDrawColor(border);
      doc.setLineWidth(0.12);
      doc.rect(x, sy, stripeW, stripeW, 'S');
      textX += stripeW + 1.2;
    }
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(isTtt ? riderText : textMuted);
    doc.text(fit(enc(localizedTeamName(teamName, team, isEn)), x + maxW - textX - 1), textX, midY + baseOffset);
  };

  // Distintivo: círculo de diámetro `d` con su letra, con el borde izquierdo
  // en `x` y centrado en `cy`.
  const drawMark = (kind, x, cy, d, size) => {
    const style = MARKS[kind];
    doc.setLineWidth(0.18);
    doc.setDrawColor(style.stroke);
    doc.setFillColor(style.fill);
    doc.circle(x + d / 2, cy, d / 2, 'FD');
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(size);
    doc.setTextColor(style.text);
    doc.text(enc(style[isEn ? 'en' : 'es'][0]), x + d / 2, cy + size * 0.3528 * 0.35, { align: 'center' });
  };
  const markD = pt * 0.95;
  const markGap = 0.5;

  const drawRiderName = (name, x, baseY, maxW) => {
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(riderText);
    let full = enc(String(name || '').trim());
    if (!full) { doc.setTextColor(textMuted); doc.text('-', x, baseY); return doc.getTextWidth('-'); }
    // Si no cabe, el nombre de pila pasa a inicial antes de recortar.
    const [given, ...rest] = full.split(/\s+/);
    if (rest.length && doc.getTextWidth(full) > maxW) full = `${given[0]}. ${rest.join(' ')}`;
    const shown = fit(full, maxW);
    doc.text(shown, x, baseY);
    return doc.getTextWidth(shown);
  };

  const drawRow = (e, x, y) => {
    const midY = y + rowH / 2;
    const baseY = midY + baseOffset;
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(fontSize);
    doc.setTextColor(text);
    doc.text(formatTime(e.startTime), x, baseY);
    if (!isTtt) {
      const dx = x + timeW;
      doc.setFillColor(dorsalBg);
      doc.roundedRect(dx, midY - dorsalH / 2, dorsalW, dorsalH, 0.4, 0.4, 'F');
      if (e.dorsal) {
        doc.setFontSize(fontSize - 0.6);
        doc.setTextColor(textMuted);
        doc.text(String(e.dorsal), dx + dorsalW / 2, baseY - 0.05, { align: 'center' });
      }
      if (hasFlags) drawFlag(e.countryCode, dx + dorsalW + 1.6, midY - flagW * 0.375, flagW);
      // El nombre cede el espacio del maillot y de sus distintivos; el maillot, primero.
      const jersey = jerseyOf.get(e);
      const marks = marksOf(e);
      const slots = marks.length + (jersey ? 1 : 0);
      const marksW = slots ? slots * (markD + markGap) + 0.4 : 0;
      const nameW = drawRiderName(e.riderName, x + riderX, baseY, riderW - 1.5 - marksW);
      const marksX = x + riderX + nameW + 0.8;
      if (jersey) drawJerseyPdf(doc, jersey, marksX, midY - markD / 2, markD, { drawFlag });
      const firstMark = jersey ? 1 : 0;
      marks.forEach((kind, i) => drawMark(kind, marksX + (firstMark + i) * (markD + markGap), midY, markD, fontSize * 0.62));
    }
    drawTeam(teamFor(e.teamName), e.teamName, x + teamX, midY, teamW);
    doc.setDrawColor(ROW_LINE);
    doc.setLineWidth(0.15);
    doc.line(x, y + rowH, x + colW, y + rowH);
  };

  let index = 0;
  plan.pages.forEach((cols, p) => {
    if (p > 0) {
      doc.addPage();
      drawNextSiteHeader(ctx);
    }
    const top = p ? nextTop : firstTop;
    cols.forEach((count, c) => {
      const x = margin + c * (colW + COL_GAP);
      drawColumnHead(x, top);
      for (let r = 0; r < count; r++) drawRow(entries[index++], x, top + HEAD_ROW_H + r * rowH);
    });
  });

  const drawLegend = () => {
    let lx = margin;
    const ly = pageH - 12.6;
    presentMarks.forEach(kind => {
      drawMark(kind, lx, ly, 2.6, 4.6);
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(textMuted);
      const labelText = enc(MARKS[kind][isEn ? 'en' : 'es'][1]);
      doc.text(labelText, lx + 3.8, ly + 6.8 * 0.3528 * 0.35);
      lx += 3.8 + doc.getTextWidth(labelText) + 4;
    });
  };
  drawFooters(ctx, { pageUrl: opts.pageUrl, beforeFooter: drawLegend });

  const safeName = (rd.slug || race.slug || 'orden-salida').replace(/[^a-z0-9-]/gi, '-');
  await savePdf(doc, `${isEn ? 'start-order' : 'orden-salida'}-${safeName}.pdf`, deliver);
}

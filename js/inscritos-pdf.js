// ─────────────────────────────────────────────────────────────────
//  INSCRITOS-PDF — genera un PDF con la lista de inscritos
//  Base común (jsPDF, fuentes, cabeceras y pie): js/pdf-base.js.
//
//  Estética: réplica en tema claro de la página /inscritos/ (cabecera de la
//  web, cabecera de carrera y rejilla de equipos). La opción `identity` cambia
//  nombre, logotipo, tipografías, colores y dominio para generar el mismo PDF
//  con la imagen de otra web (claves en js/pdf-base.js).
//  Maquetación: rejilla de 4 columnas por filas en orden de lectura. Cada fila
//  toma la altura de su equipo más largo y, si no cabe, salta a una página
//  nueva; no se descarta ningún equipo. Un equipo con más corredores de los
//  que caben en una página se reparte en varias celdas.
// ─────────────────────────────────────────────────────────────────

import { isNoTeamPlaceholderTeam } from './no-team-placeholder.js';
import { riderMarks, riderMark, RIDER_MARK_KINDS } from './startlist/marks.js';
import { riderOutText } from './startlist/out-text.js';
import { riderJerseyFills } from './jerseys.js';
import { drawJerseyPdf, jerseyFlagCode } from './jersey-pdf.js';
import {
  createPdf, drawFirstSiteHeader, drawNextSiteHeader, drawRaceHeader, drawFooters, savePdf, isHex,
  preload,
} from './pdf-base.js';

export { preload };

// Distintivos de corredor en el tema claro de la web (.rider-mark de
// css/app.css): relleno, contorno y letra; S con contorno discontinuo.
const MARK_STYLES = {
  youth: { fill: '#ffffff', stroke: '#c8cacf', text: '#1f1f1f' },
  worldteam: { fill: '#d3e3fd', stroke: '#0842a0', text: '#0842a0' },
  proteam: { fill: '#e4e5e7', stroke: '#5f6368', text: '#1f1f1f' },
  development: { fill: null, stroke: '#5f6368', text: '#5f6368' },
  trainee: { fill: null, stroke: '#5f6368', text: '#5f6368', dashed: true },
};
const OUT_COLOR = '#dc2626';

/**
 * Genera y descarga el PDF de inscritos. Con `deliver({ blob, fileName })`
 * entrega el documento en lugar de descargarlo (página de las apps); con
 * `pageUrl` fija el enlace del pie.
 */
export async function generateStartlistPDF(opts) {
  const {
    race, teams, ridersByTeam, heroLabel, heroSubline, totalTeams, totalRiders,
    teamColors = {}, riderOutMap = null, deliver = null, jerseys = null,
  } = opts;
  const allRiders = teams.flatMap(team => ridersByTeam[team.id] || []);
  // Maillot de cada corredor, como en la página (sin leyenda: decisión de Dani).
  const jerseyOf = new Map();
  for (const r of allRiders) {
    const entry = r.globalRiderId ? jerseys?.byRider?.get(r.globalRiderId) : null;
    const fills = entry ? riderJerseyFills(entry, jerseys.designs, race.gender) : [];
    if (fills.length) jerseyOf.set(r, fills);
  }
  const ctx = await createPdf({
    identity: opts.identity, race,
    flagCodes: [...allRiders.map(r => r.countryCode), ...[...jerseyOf.values()].flat().map(jerseyFlagCode).filter(Boolean)],
  });
  const { doc, identity, raceName, isEn, flags, fontFamily, enc, fit, drawFlag, pageW, pageH, margin, siteHeaderH } = ctx;
  const usableW = pageW - margin * 2;
  let contentBottom = pageH - 13;

  // ── Tokens del tema claro de la web (css/app.css, o los de la identidad) ──
  const { text, textMuted, accent, border, headerNeutral, dorsalBg } = identity.colors;
  const riderText = identity.colors.riderText || text;

  // ── Texto ──
  const label = heroLabel || (isEn ? 'Startlist' : 'Dorsales');
  const detail = (heroSubline || '').replace(/<[^>]+>/g, '')
    .replace(/^(Dorsales|Lista provisional|Startlist|Provisional Startlist)\s*·\s*/, '');
  const teamsWord = isEn ? 'teams' : 'equipos';
  const ridersWord = isEn ? 'riders' : (race.gender === 'female' ? 'corredoras' : 'corredores');
  // Sin equipos reales no se imprime "0 equipos", como en la web.
  const statsText = totalTeams > 0
    ? `${totalTeams} ${teamsWord} · ${totalRiders} ${ridersWord}`
    : `${totalRiders} ${ridersWord}`;

  doc.setProperties({
    title: `${raceName} · ${label}`,
    subject: statsText,
    creator: identity.siteName || '',
  });

  // Distintivo de corredor: círculo de diámetro `d` con su letra, con el
  // borde izquierdo en `x` y centrado en `cy`.
  const drawMark = ({ kind, letter }, x, cy, d, fontSize) => {
    const style = MARK_STYLES[kind];
    const r = d / 2;
    doc.setLineWidth(0.18);
    doc.setDrawColor(style.stroke);
    if (style.dashed) doc.setLineDashPattern([0.32, 0.24], 0);
    if (style.fill) {
      doc.setFillColor(style.fill);
      doc.circle(x + r, cy, r, 'FD');
    } else {
      doc.circle(x + r, cy, r, 'S');
    }
    if (style.dashed) doc.setLineDashPattern([], 0);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(fontSize);
    doc.setTextColor(style.text);
    // Altura de mayúscula ≈ 0,7 del cuerpo (pt → mm: 0,3528).
    doc.text(enc(letter), x + r, cy + fontSize * 0.3528 * 0.35, { align: 'center' });
  };

  // ── Página 1: cabecera de la web + cabecera de la carrera ──
  drawFirstSiteHeader(ctx);
  let y = drawRaceHeader(ctx, { label, detail, statsText });

  if (race.startlistProvisional) {
    const noteLead = isEn ? 'Provisional Startlist' : 'Lista provisional';
    const noteRest = isEn
      ? '; not considered final until the team managers meeting.'
      : '; no se considera definitiva hasta la reunión de directores.';
    doc.setFontSize(7.5);
    doc.setFont(fontFamily, 'bold');
    doc.setTextColor(text);
    doc.text(enc(noteLead), margin, y + 2.5);
    const leadW = doc.getTextWidth(enc(noteLead));
    doc.setFont(fontFamily, 'normal');
    doc.setTextColor(textMuted);
    doc.text(enc(noteRest), margin + leadW, y + 2.5);
    y += 6;
  }

  // Leyenda de los distintivos presentes en la lista, al pie de cada página
  // sobre el dominio: el PDF no tiene avisos. Textos cortos; la rejilla
  // termina antes para dejarle sitio.
  const presentKinds = new Set(allRiders.flatMap(r => riderMarks(r, race.gender).map(m => m.kind)));
  const legendD = 2.6;
  const legendFont = 6.8;
  const legendLineH = 4;
  const legendItems = [];
  let legendLines = 0;
  RIDER_MARK_KINDS.filter(kind => presentKinds.has(kind)).forEach(kind => {
    const mark = riderMark(kind, race.gender === 'female');
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(legendFont);
    const labelText = enc(mark.short);
    const w = legendD + 1.2 + doc.getTextWidth(labelText);
    const last = legendItems[legendItems.length - 1];
    let x = last ? last.x + last.w + 4 : margin;
    if (!last) legendLines = 1;
    else if (x + w > pageW - margin) { x = margin; legendLines++; }
    legendItems.push({ mark, labelText, x, w, line: legendLines - 1 });
  });
  if (legendLines) contentBottom -= legendLines * legendLineH + 2;
  const drawLegend = () => {
    legendItems.forEach(({ mark, labelText, x, line }) => {
      const ly = pageH - 12.6 - (legendLines - 1 - line) * legendLineH;
      drawMark(mark, x, ly, legendD, 4.6);
      doc.setFont(fontFamily, 'normal');
      doc.setFontSize(legendFont);
      doc.setTextColor(textMuted);
      doc.text(labelText, x + legendD + 1.2, ly + legendFont * 0.3528 * 0.35);
    });
  };

  const firstGridTop = y;
  const contGridTop = margin + siteHeaderH + 4;

  // ── Rejilla de equipos ──
  const cols = 4;
  const gapX = 3;
  const gapY = 3;
  const colW = (usableW - gapX * (cols - 1)) / cols;
  // Sin ningún dorsal asignado en la lista, la columna desaparece.
  const hasDorsals = allRiders.some(r => r.dorsal);
  const dorsalW = hasDorsals ? 5.4 : 0;
  const flagWRider = 3.1;

  // Medidas verticales a escala `k` y bloques resultantes: un equipo puede
  // ocupar varias celdas si no cabe en una página.
  let teamHeaderH, lineH, padY, riderFont, dorsalH, markD, markGap, markFont, blocks;
  const blockHeight = (b) => {
    const headerH = isNoTeamPlaceholderTeam(b.team) ? 0 : teamHeaderH;
    return headerH + padY * 2 + Math.max(1, b.riders.length) * lineH;
  };
  const planGrid = (k) => {
    teamHeaderH = 5.6 * k;
    lineH = 3.35 * k;
    padY = 0.9 * k;
    riderFont = 6.8 * k;
    dorsalH = 2.6 * k;
    markD = 2.3 * k;
    markGap = 0.45 * k;
    markFont = 4.3 * k;
    const maxLines = Math.floor((contentBottom - firstGridTop - teamHeaderH - padY * 2) / lineH);
    blocks = [];
    teams.forEach(team => {
      const riders = ridersByTeam[team.id] || [];
      if (!riders.length) { blocks.push({ team, riders, startIndex: 0 }); return; }
      for (let i = 0; i < riders.length; i += maxLines) {
        blocks.push({ team, riders: riders.slice(i, i + maxLines), startIndex: i });
      }
    });
    // Páginas que ocupa la rejilla con el mismo salto de fila que el dibujo.
    let pages = 1;
    let rowY = firstGridTop;
    for (let i = 0; i < blocks.length; i += cols) {
      const rowH = Math.max(...blocks.slice(i, i + cols).map(blockHeight));
      if (rowY + rowH > contentBottom) { pages++; rowY = contGridTop; }
      rowY += rowH + gapY;
    }
    return pages;
  };
  // Si comprimir la rejilla hasta un 12 % ahorra una página (p. ej., la
  // última fila sola en una hoja nueva), se usa la mayor escala que lo logra.
  const basePages = planGrid(1);
  const scale = [0.97, 0.94, 0.91, 0.88].find(k => planGrid(k) < basePages) ?? 1;
  planGrid(scale);

  const drawTeamHeader = (team, x, cellY, continued) => {
    const colors = teamColors[team.id];
    const enriched = colors && isHex(colors.background) && isHex(colors.text);
    doc.setFillColor(enriched ? colors.background : headerNeutral);
    doc.rect(x, cellY, colW, teamHeaderH, 'F');
    // Lista provisional: marca de confirmación a la derecha, como en la web
    // (cuadrado de 18 px, radio 4, ✓ azul confirmado / ✕ gris pendiente).
    const badgeW = race.startlistProvisional ? drawConfirmBadge(team.isConfirmed, x + colW - 1.4, cellY) + 1.2 : 0;
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(enriched ? colors.text : text);
    const suffix = continued ? ' (cont.)' : '';
    const name = enc(team.displayName || team.teamName || '');
    const suffixW = suffix ? doc.getTextWidth(suffix) : 0;
    // Mayúsculas centradas: altura de mayúscula ≈ 0,7 del cuerpo (pt → mm: 0,3528).
    doc.text(fit(name, colW - 4 - suffixW - badgeW) + suffix, x + 2, cellY + teamHeaderH / 2 + 7.4 * 0.3528 * 0.35);
    return enriched && /^#?(fff|ffffff)$/i.test(colors.background.trim());
  };

  // Dibuja la marca con su borde derecho en `right`; devuelve su ancho.
  const drawConfirmBadge = (confirmed, right, cellY) => {
    const size = 3.4;
    const u = size / 18;                       // unidades del SVG de la web
    const bx = right - size;
    const by = cellY + (teamHeaderH - size) / 2;
    doc.setFillColor(confirmed ? accent : '#6b7280');
    doc.roundedRect(bx, by, size, size, 4 * u, 4 * u, 'F');
    doc.setDrawColor('#ffffff');
    doc.setLineWidth(1.8 * u);
    doc.setLineCap('round');
    doc.setLineJoin('round');
    if (confirmed) {
      doc.lines([[2.5 * u, 2.5 * u], [5.5 * u, -5.5 * u]], bx + 5 * u, by + 9.5 * u, [1, 1], 'S', false);
    } else {
      doc.line(bx + 6 * u, by + 6 * u, bx + 12 * u, by + 12 * u);
      doc.line(bx + 12 * u, by + 6 * u, bx + 6 * u, by + 12 * u);
    }
    doc.setLineCap('butt');
    doc.setLineJoin('miter');
    return size;
  };

  const drawRiderName = (r, x, baseY, maxW, out) => {
    const first = enc((r.firstName || '').trim());
    const last = enc((r.lastName || '').trim());
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(riderFont);
    doc.setTextColor(riderText);
    let full = [first, last].filter(Boolean).join(' ');
    // Si no cabe, el nombre de pila pasa a inicial antes de recortar.
    if (first && doc.getTextWidth(full) > maxW) full = `${first[0]}. ${last}`;
    const shown = fit(full, maxW);
    doc.text(shown, x, baseY);
    const width = doc.getTextWidth(shown);
    if (out) {
      doc.setDrawColor(riderText);
      doc.setLineWidth(0.15);
      doc.line(x, baseY - 0.8, x + width, baseY - 0.8);
    }
    return width;
  };

  const drawBlock = (b, x, cellY, rowH) => {
    const hideHeader = isNoTeamPlaceholderTeam(b.team);
    const headerH = hideHeader ? 0 : teamHeaderH;
    const whiteHeader = !hideHeader && drawTeamHeader(b.team, x, cellY, b.startIndex > 0);

    const teamHasFlags = b.riders.some(r => r.countryCode && flags.has(String(r.countryCode).toLowerCase()));
    const flagX = hasDorsals ? x + 1 + dorsalW + 1.6 : x + 1.6;
    const nameX = teamHasFlags ? flagX + flagWRider + 1.6 : flagX;
    const nameMaxW = x + colW - 1 - nameX;

    let rowY = cellY + headerH + padY;
    b.riders.forEach(r => {
      const midY = rowY + lineH / 2;
      const baseY = midY + 0.95;
      const outEntry = (riderOutMap && r.globalRiderId && riderOutMap.get(r.globalRiderId)) || null;
      const out = !!outEntry;

      if (r.dorsal) {
        doc.setFillColor(dorsalBg);
        doc.roundedRect(x + 1, midY - dorsalH / 2, dorsalW, dorsalH, 0.4, 0.4, 'F');
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(riderFont - 0.6);
        doc.setTextColor(out ? '#9aa0a6' : textMuted);
        doc.text(String(r.dorsal), x + 1 + dorsalW / 2, baseY - 0.05, { align: 'center' });
      }
      if (teamHasFlags) drawFlag(r.countryCode, flagX, midY - flagWRider * 0.375, flagWRider);
      // Una línea: nombre, distintivos y, a la derecha, el motivo de fuera de
      // carrera, como en la web. El nombre cede el espacio que ocupan.
      let outW = 0;
      if (outEntry) {
        doc.setFont(fontFamily, 'bold');
        doc.setFontSize(riderFont - 0.9);
        doc.setTextColor(OUT_COLOR);
        const outText = enc(riderOutText(outEntry));
        outW = doc.getTextWidth(outText) + 1;
        doc.text(outText, x + colW - 1, baseY - 0.05, { align: 'right' });
      }
      // El maillot va primero, en el grupo de los distintivos, como en la web.
      const riderJerseys = jerseyOf.get(r) || [];
      const marks = riderMarks(r, race.gender);
      const slots = marks.length + riderJerseys.length;
      const marksW = slots ? slots * (markD + markGap) + 0.4 : 0;
      const nameW = drawRiderName(r, nameX, baseY, nameMaxW - marksW - outW, out);
      const marksX = nameX + nameW + 0.8;
      riderJerseys.forEach((jersey, i) => drawJerseyPdf(doc, jersey, marksX + i * (markD + markGap), midY - markD / 2, markD, { drawFlag }));
      const firstMark = riderJerseys.length;
      marks.forEach((mark, i) => drawMark(mark, marksX + (firstMark + i) * (markD + markGap), midY, markD, markFont));
      rowY += lineH;
    });

    doc.setDrawColor(border);
    doc.setLineWidth(0.25);
    if (whiteHeader) doc.rect(x, cellY, colW, rowH, 'S');
    else doc.line(x, cellY + rowH, x + colW, cellY + rowH);
  };

  y = firstGridTop;
  for (let i = 0; i < blocks.length; i += cols) {
    const row = blocks.slice(i, i + cols);
    const rowH = Math.max(...row.map(blockHeight));
    if (y + rowH > contentBottom) {
      doc.addPage();
      drawNextSiteHeader(ctx);
      y = contGridTop;
    }
    row.forEach((b, col) => drawBlock(b, margin + col * (colW + gapX), y, rowH));
    y += rowH + gapY;
  }

  // ── Pie en todas las páginas: leyenda, dominio y paginación ──
  drawFooters(ctx, { pageUrl: opts.pageUrl, beforeFooter: drawLegend });

  const safeName = (race.slug || race.name || 'inscritos').replace(/[^a-z0-9-]/gi, '-');
  const fileName = `inscritos-${safeName}.pdf`;
  await savePdf(doc, fileName, deliver);
}

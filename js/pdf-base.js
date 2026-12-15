// ─────────────────────────────────────────────────────────────────
//  PDF-BASE — piezas comunes de los PDF de la web (inscritos y orden de salida)
//  Dependencia: jsPDF (cargada dinámicamente)
//  Fuente:      Cronometro Sans (TTF autoalojado en /fonts/pdf/) para UTF-8;
//               si falla, Helvetica sin diacríticos.
//
//  Página A4 vertical en el tema claro de la web: cabecera de la web en todas
//  las páginas, cabecera de la carrera en la primera y pie con el dominio y la
//  paginación. La opción `identity` cambia nombre, logotipo, tipografías,
//  colores y dominio para generar el mismo PDF con la imagen de otra web.
// ─────────────────────────────────────────────────────────────────

import { getLang, t as i18nT } from './i18n.js';
import { flagIconUrl } from './flag-url.js';

let jsPDFPromise = null;
const fontsPromises = new Map();   // URL de los TTF → promesa con su base64

const JSPDF_URLS = [
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
  'https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js',
];

// Cronometro Sans (OFL 1.1), la tipografía de la web, sin tablas de
// maquetación. Los genera fonts/cronometro/construir.py.
const FONT_BASE = (typeof CONFIG !== 'undefined' && CONFIG.basePath) || '';
const FONT_WEIGHTS = ['Regular', 'Medium', 'Bold'];
const FONT_STYLES = ['normal', 'medium', 'bold'];

// Identidad por defecto: la de Calendario Ciclismo. Otra web pasa la suya en
// `identity` (mismas claves; `colors` se combina con estos).
//   siteName   nombre en la cabecera de cada página y creador del documento
//   logoUrl    imagen del logotipo de la cabecera; sin ella, los iconos de
//              calendario y bicicleta de la cabecera web
//   logoHeight alto del logotipo en mm
//   fonts      { family, files: [regular, medium, bold] }: TTF (no WOFF2)
//   nameFont   { family, file }: TTF opcional para el nombre de la cabecera
//   colors     tokens del tema claro
//   host       texto del enlace del pie; por defecto, el dominio de la página
//   generatedDate  si la cabecera de la primera página lleva «Generado el …» (por
//              defecto, sí); sin ella, el PDF no cambia de un día a otro
//   headerText texto a la derecha de la cabecera de la web en todas las páginas;
//              por defecto, la fecha en la primera y el nombre de la carrera en las demás
//   raceHeader si va la cabecera de la carrera (logotipo, bandera, nombre,
//              fechas y cifras) bajo la de la web; por defecto, sí
//   pageNumbers si el pie lleva «Página n de m»; por defecto, sí
const CC_IDENTITY = {
  siteName: 'Calendario Ciclismo',
  logoUrl: null,
  logoHeight: 4.4,
  fonts: { family: 'CronometroSans', files: FONT_WEIGHTS.map(w => `${FONT_BASE}/fonts/pdf/CronometroSans-${w}.ttf`) },
  nameFont: null,
  colors: {
    text: '#1f1f1f',
    textMuted: '#5f6368',
    textDim: '#63686d',
    accent: '#1a73e8',
    border: '#d8dee8',
    headerNeutral: '#e9edf3',   // --bg-card-hover
    dorsalBg: '#eeeff2',        // --dorsal-bg-a
    riderText: null,            // nombre del corredor; sin valor, el de text
  },
  host: null,
  generatedDate: true,
  headerText: null,
  raceHeader: true,
  pageNumbers: true,
};

function resolveIdentity(identity) {
  return { ...CC_IDENTITY, ...identity, colors: { ...CC_IDENTITY.colors, ...identity?.colors } };
}

const IMAGE_TIMEOUT_MS = 5000;

function loadJsPDF() {
  if (jsPDFPromise) return jsPDFPromise;
  jsPDFPromise = (async () => {
    for (const url of JSPDF_URLS) {
      try {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = url;
          script.onload = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
        if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
      } catch { /* try next CDN */ }
    }
    jsPDFPromise = null;
    throw new Error('No se pudo cargar jsPDF');
  })();
  return jsPDFPromise;
}

// Fetch TTF as base64 string for jsPDF addFileToVFS
async function fetchFontBase64(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font fetch failed: ${res.status}`);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

// Preload fonts into memory (cached per URL list, retries on failure)
function preloadFonts(files) {
  const key = files.join('|');
  if (fontsPromises.has(key)) return fontsPromises.get(key);
  const promise = Promise.all(files.map(fetchFontBase64)).catch((err) => {
    console.warn('Font preload failed, will retry:', err);
    fontsPromises.delete(key);
    return null;
  });
  fontsPromises.set(key, promise);
  return promise;
}

// Registra las tipografías de la identidad en el documento. Devuelve la
// familia a usar, el estilo equivalente al peso 500 de la web ('medium' o
// 'bold' en Helvetica) y la familia del nombre de la cabecera.
async function registerFonts(doc, identity) {
  const { family, files } = identity.fonts;
  const [fonts, nameFont] = await Promise.all([
    preloadFonts(files),
    identity.nameFont ? preloadFonts([identity.nameFont.file]) : null,
  ]);
  let result = { family: 'helvetica', medium: 'bold', nameFamily: null };
  if (fonts && !fonts.some(f => !f)) {
    try {
      files.forEach((file, i) => {
        doc.addFileToVFS(`${family}-${FONT_WEIGHTS[i]}.ttf`, fonts[i]);
        doc.addFont(`${family}-${FONT_WEIGHTS[i]}.ttf`, family, FONT_STYLES[i]);
      });
      result = { family, medium: 'medium', nameFamily: null };
    } catch (err) {
      console.warn('Font registration failed, falling back to Helvetica:', err);
    }
  }
  if (nameFont?.[0] && result.family !== 'helvetica') {
    try {
      const name = identity.nameFont.family;
      doc.addFileToVFS(`${name}.ttf`, nameFont[0]);
      doc.addFont(`${name}.ttf`, name, 'normal');
      result.nameFamily = name;
    } catch { /* el nombre va en la familia general */ }
  }
  return result;
}

/**
 * Preload jsPDF + fonts so click-time generation is instant.
 * Call on mouseenter / touchstart of the button.
 */
export function preload(identity) {
  const id = resolveIdentity(identity);
  loadJsPDF();
  preloadFonts(id.fonts.files);
  if (id.nameFont) preloadFonts([id.nameFont.file]);
}

// ── Imágenes ─────────────────────────────────────────────────────
// Toda imagen se rasteriza a PNG mediante canvas: jsPDF no admite SVG (banderas
// de flag-icons, logotipos vectoriales) y así se unifica el formato.

function loadHtmlImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), IMAGE_TIMEOUT_MS);
    img.crossOrigin = 'anonymous';
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

// Devuelve { dataUrl, width, height } o null. `maxPx` limita el lado mayor.
async function rasterize(url, maxPx, forcedRatio = null) {
  if (!url) return null;
  const img = await loadHtmlImage(url);
  if (!img) return null;
  const w = img.naturalWidth || 300;
  const h = forcedRatio ? w / forcedRatio : (img.naturalHeight || 150);
  const scale = Math.min(1, maxPx / Math.max(w, h)) || 1;
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
    return { dataUrl: canvas.toDataURL('image/png'), width: cw, height: ch };
  } catch {
    return null; // canvas contaminado (sin CORS)
  }
}

async function loadFlags(codes) {
  const unique = [...new Set(codes.filter(Boolean).map(c => String(c).toLowerCase()))];
  const entries = await Promise.all(unique.map(async (code) => {
    const img = await rasterize(flagIconUrl(code), 96, 4 / 3);
    return [code, img];
  }));
  return new Map(entries.filter(([, img]) => img));
}

export const isHex = value => typeof value === 'string' && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value.trim());

// ── Logotipo de la web ───────────────────────────────────────────
// Reproduce logoSvg de header-html.js: iconos Lucide de calendario y bicicleta
// (viewBox 24×24, trazo 2, extremos redondeados) en blanco sobre una placa de
// 62×32 del color de acento, seguidos del nombre. `size` es el lado de un icono.
function drawSiteLogoIcons(doc, plateX, y, size, color) {
  const p = v => v * size / 24;
  doc.setFillColor(color);
  doc.roundedRect(plateX, y - p(4), p(62), p(32), p(8), p(8), 'F');
  const x = plateX + p(4);
  doc.setDrawColor('#ffffff');
  doc.setLineWidth(p(2));
  doc.setLineCap('round');
  doc.setLineJoin('round');

  // Calendario: rect x=3 y=4 18×18 rx=2 · líneas x=16 y x=8 (2→6) · y=10
  doc.roundedRect(x + p(3), y + p(4), p(18), p(18), p(2), p(2), 'S');
  doc.line(x + p(16), y + p(2), x + p(16), y + p(6));
  doc.line(x + p(8), y + p(2), x + p(8), y + p(6));
  doc.line(x + p(3), y + p(10), x + p(21), y + p(10));

  // Bicicleta (desplazada un icono + margen de 0.25em, como en la web)
  const bx = x + size * 1.25;
  doc.circle(bx + p(18.5), y + p(17.5), p(3.5), 'S');
  doc.circle(bx + p(5.5), y + p(17.5), p(3.5), 'S');
  doc.circle(bx + p(15), y + p(5), p(1), 'S');
  // M12 17.5V14l-3-3 4-3 2 3h2
  doc.lines([[0, p(-3.5)], [p(-3), p(-3)], [p(4), p(-3)], [p(2), p(3)], [p(2), 0]],
    bx + p(12), y + p(17.5), [1, 1], 'S', false);

  doc.setLineCap('butt');
  doc.setLineJoin('miter');
  return p(62) + size * 0.35; // ancho de la placa + margen final
}

// Translitera o retira los caracteres que Helvetica (WinAnsi) no cubre,
// conservando tildes, eñes, el punto medio (·) y los guiones (–, —).
const WINANSI_EXTRA = new Set([
  0x20AC, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030,
  0x0160, 0x2039, 0x0152, 0x017D, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022,
  0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0x017E, 0x0178,
]);
const isWinAnsi = cp => (cp >= 0x20 && cp <= 0x7E) || (cp >= 0xA0 && cp <= 0xFF) || WINANSI_EXTRA.has(cp);

function toWinAnsi(str) {
  return Array.from(str, ch => {
    if (isWinAnsi(ch.codePointAt(0))) return ch;
    const mapped = ch
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .replace(/ł/g, 'l').replace(/Ł/g, 'L')
      .replace(/ı/g, 'i').replace(/İ/g, 'I')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return Array.from(mapped, c => (isWinAnsi(c.codePointAt(0)) ? c : '')).join('');
  }).join('');
}

// ── Documento ────────────────────────────────────────────────────

/**
 * Crea el documento A4 vertical con las fuentes, el logotipo de la carrera y
 * las banderas de `flagCodes` cargados. Devuelve el contexto que usan las
 * funciones de dibujo: `doc`, medidas, colores, `enc` (texto en la fuente
 * activa), `fit` (recorte con puntos suspensivos) y `drawFlag`.
 */
export async function createPdf({ identity: identityOpt, race, flagCodes = [] }) {
  const identity = resolveIdentity(identityOpt);
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

  // Carga en paralelo: fuentes, logotipo de la carrera y banderas.
  const [font, raceLogoImg, siteLogoImg, flags] = await Promise.all([
    registerFonts(doc, identity),
    rasterize(race.logoUrl, 480),
    rasterize(identity.logoUrl, 600),
    loadFlags([race.countryCode, ...flagCodes]),
  ]);
  const fontFamily = font.family;
  const hasUnicodeFont = fontFamily !== 'helvetica';
  const enc = hasUnicodeFont ? (s) => s : toWinAnsi;
  const ellipsis = '…';
  const isEn = getLang() === 'en';

  // Recorta `str` con puntos suspensivos hasta `maxW` con la fuente activa.
  const fit = (str, maxW) => {
    if (doc.getTextWidth(str) <= maxW) return str;
    let out = str;
    while (out.length > 1 && doc.getTextWidth(out + ellipsis) > maxW) out = out.slice(0, -1);
    return out.trimEnd() + ellipsis;
  };

  const drawFlag = (code, x, y, w) => {
    const key = code && String(code).toLowerCase();
    const img = key && flags.get(key);
    if (!img) return false;
    // El alias reutiliza el mismo objeto de imagen en todo el documento.
    doc.addImage(img.dataUrl, 'PNG', x, y, w, w * 0.75, `flag-${key}`);
    return true;
  };

  const raceName = (isEn && race.nameEn) ? race.nameEn : (race.name || i18nT('race.unknown'));
  const generatedText = (isEn ? 'Generated on ' : 'Generado el ')
    + new Date().toLocaleDateString(isEn ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

  return {
    doc, identity, race, raceName, isEn, font, fontFamily, enc, ellipsis, fit, flags, drawFlag,
    raceLogoImg, siteLogoImg, generatedText,
    colors: identity.colors,
    pageW: 210, pageH: 297, margin: 10, siteHeaderH: 9,
  };
}

/** Cabecera de la web: logotipo a la izquierda; a la derecha, `rightText`. Filete inferior. */
function drawSiteHeader(ctx, rightText, rightStyle) {
  const { doc, identity, siteLogoImg, font, fontFamily, enc, fit, margin, pageW, siteHeaderH } = ctx;
  const { text, textMuted, accent, border } = ctx.colors;
  const siteName = identity.siteName || '';
  const iconSize = 4.4;
  let iconsW;
  if (siteLogoImg) {
    // Logotipo de la identidad, centrado en la línea de los iconos.
    const lh = identity.logoHeight;
    const lw = siteLogoImg.width * lh / siteLogoImg.height;
    doc.addImage(siteLogoImg.dataUrl, 'PNG', margin, margin + iconSize / 2 - lh / 2, lw, lh, 'site-logo');
    iconsW = lw + (siteName ? 2.2 : 0);
  } else {
    iconsW = drawSiteLogoIcons(doc, margin, margin, iconSize, accent);
  }
  if (font.nameFamily) doc.setFont(font.nameFamily, 'normal');
  else doc.setFont(fontFamily, font.medium);
  doc.setFontSize(12);
  doc.setTextColor(text);
  if (siteName) doc.text(enc(siteName), margin + iconsW, margin + iconSize * 0.84);
  const nameEnd = margin + iconsW + (siteName ? doc.getTextWidth(enc(siteName)) : 0);

  doc.setFont(fontFamily, rightStyle);
  doc.setFontSize(7.5);
  doc.setTextColor(textMuted);
  doc.text(fit(enc(rightText), pageW - margin - nameEnd - 8), pageW - margin, margin + iconSize * 0.84, { align: 'right' });

  doc.setDrawColor(border);
  doc.setLineWidth(0.25);
  doc.line(margin, margin + siteHeaderH - 1, pageW - margin, margin + siteHeaderH - 1);
}

/** Cabecera de la web de la primera página: la fecha de generación o el texto de la identidad. */
export function drawFirstSiteHeader(ctx) {
  const { identity } = ctx;
  drawSiteHeader(ctx, identity.headerText ?? (identity.generatedDate ? ctx.generatedText : ''), 'normal');
}

/** Cabecera de la web de las páginas siguientes: el nombre de la carrera. */
export function drawNextSiteHeader(ctx) {
  drawSiteHeader(ctx, ctx.identity.headerText ?? ctx.raceName, ctx.font.medium);
}

/**
 * Cabecera de la carrera bajo la de la web, como la de la página: logotipo y
 * bandera a la izquierda; nombre, `label` en negrita con `detail` atenuado y
 * `statsText` debajo. Las dos columnas se centran en vertical entre sí.
 * Devuelve la altura donde sigue el contenido.
 */
export function drawRaceHeader(ctx, { label, detail = '', statsText = '' }) {
  const { doc, identity, race, raceLogoImg, flags, drawFlag, fontFamily, enc, fit, margin, pageW, siteHeaderH } = ctx;
  const { text, textMuted, textDim } = ctx.colors;
  const y = margin + siteHeaderH + 5;
  if (!identity.raceHeader) return margin + siteHeaderH + 4;

  // Columna izquierda: logotipo de la carrera y bandera debajo (como la web).
  const logoMaxH = 14;
  const logoMaxW = 18;
  let leftW = 0;
  let logo = null;
  if (raceLogoImg) {
    const ratio = Math.min(logoMaxW / raceLogoImg.width, logoMaxH / raceLogoImg.height);
    logo = { w: raceLogoImg.width * ratio, h: raceLogoImg.height * ratio };
    leftW = Math.max(logo.w, 6);
  }
  const flagW = raceLogoImg ? 5.6 : 8;
  const hasFlag = !!race.countryCode && flags.has(String(race.countryCode).toLowerCase());
  if (hasFlag) leftW = Math.max(leftW, flagW);
  const flagGap = logo ? 1.4 : 0;
  const leftH = (logo ? logo.h : 0) + (hasFlag ? flagGap + flagW * 0.75 : 0);
  const textX = leftW ? margin + leftW + 4.5 : margin;
  const textMaxW = pageW - margin - textX;

  // Nombre de la carrera: reduce el cuerpo hasta que quepa (mínimo 14 pt).
  doc.setFont(fontFamily, 'bold');
  let nameSize = 22;
  const nameText = enc(ctx.raceName);
  doc.setFontSize(nameSize);
  while (nameSize > 14 && doc.getTextWidth(nameText) > textMaxW) {
    nameSize -= 0.5;
    doc.setFontSize(nameSize);
  }
  // Bloque de texto: de la altura de mayúscula del nombre (0,72 del cuerpo;
  // pt → mm: 0,3528) al pie de las cifras.
  const capH = nameSize * 0.3528 * 0.72;
  const textH = capH + 6 + 4.6 + 0.6;
  const blockH = Math.max(leftH, textH);
  const leftTop = y + (blockH - leftH) / 2;
  const textTop = y + (blockH - textH) / 2;

  if (logo) {
    doc.addImage(raceLogoImg.dataUrl, 'PNG', margin + (leftW - logo.w) / 2, leftTop, logo.w, logo.h, 'race-logo');
  }
  if (hasFlag) {
    drawFlag(race.countryCode, margin + (leftW - flagW) / 2, leftTop + (logo ? logo.h + flagGap : 0), flagW);
  }

  doc.setTextColor(text);
  const nameY = textTop + capH;
  doc.text(fit(nameText, textMaxW), textX, nameY);

  // Subtítulo: etiqueta en color de texto + detalle atenuado.
  let lineY = nameY + 6;
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(text);
  const labelText = enc(label);
  doc.text(labelText, textX, lineY);
  if (detail) {
    const labelW = doc.getTextWidth(labelText);
    doc.setTextColor(textMuted);
    doc.text(fit(enc(` · ${detail}`), textMaxW - labelW), textX + labelW, lineY);
  }

  lineY += 4.6;
  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(textDim);
  doc.text(enc(statsText), textX, lineY);

  return y + blockH + 5;
}

/**
 * Pie de todas las páginas: dominio enlazado a `pageUrl` y paginación.
 * `beforeFooter(page)` dibuja lo que vaya sobre el pie (leyendas).
 */
export function drawFooters(ctx, { pageUrl, beforeFooter = null }) {
  const { doc, identity, fontFamily, enc, isEn, margin, pageW, pageH } = ctx;
  const host = identity.host || window.location.hostname;
  const url = pageUrl || (window.location.origin + window.location.pathname);
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageH - 7;
    beforeFooter?.(p);
    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(ctx.colors.textDim);
    doc.textWithLink(enc(host), margin, footerY, { url });
    if (identity.pageNumbers) {
      const pageText = isEn ? `Page ${p} of ${totalPages}` : `Página ${p} de ${totalPages}`;
      doc.text(enc(pageText), pageW - margin, footerY, { align: 'right' });
    }
  }
}

/**
 * Entrega el documento: con `deliver({ blob, fileName })` (página de las apps)
 * o como descarga del navegador.
 */
export async function savePdf(doc, fileName, deliver = null) {
  const blob = doc.output('blob');
  if (deliver) {
    await deliver({ blob, fileName });
    return;
  }
  // Descarga con Blob y <a>: evita el bloqueo de ventanas emergentes de Chrome.
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

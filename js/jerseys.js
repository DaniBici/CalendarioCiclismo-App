// Maillots junto al nombre del corredor: líder de una clasificación de la
// vuelta o campeón mundial, continental o nacional vigente. El cálculo vive en
// la base (race_jerseys, champion_titles); aquí solo se carga y se dibuja.
// Reglas y diseño: docs/plans/maillots-campeones-lideres.md.
// Módulo sin DOM: lo usan el navegador y el prerender, que deben producir el
// mismo HTML.

import { flagIconUrl } from './flag-url.js';

// Dibujo común (18 × 18 unidades), igual en iOS y Android.
export const JERSEY_PATH = 'M6.4 .7 Q9 3.2 11.6 .7 L14.6 1.5 L17.8 6.9 L15.3 8.6 L14 6.6 V17.3 H4 V6.6 L2.7 8.6 L.2 6.9 L3.4 1.5 Z';
const SLEEVES_PATH = 'M11.6 .7 L14.6 1.5 L17.8 6.9 L15.3 8.6 L14 6.6 V2 Z M6.4 .7 L3.4 1.5 L.2 6.9 L2.7 8.6 L4 6.6 V2 Z';
export const TORSO = { x: 4, y: 0.7, w: 10, h: 16.6 };
export const CUFF_DEPTH = 1.9;
// Las mismas siluetas en coordenadas, para dibujar sin SVG (js/jersey-pdf.js):
// contorno con el cuello como curva cuadrática y mangas, como JERSEY_PATH y
// SLEEVES_PATH.
export const JERSEY_OUTLINE = {
  start: [6.4, 0.7],
  collar: [[9, 3.2], [11.6, 0.7]],
  points: [[14.6, 1.5], [17.8, 6.9], [15.3, 8.6], [14, 6.6], [14, 17.3], [4, 17.3], [4, 6.6], [2.7, 8.6], [0.2, 6.9], [3.4, 1.5]],
};
export const SLEEVE_POLYGONS = [
  [[11.6, 0.7], [14.6, 1.5], [17.8, 6.9], [15.3, 8.6], [14, 6.6], [14, 2]],
  [[6.4, 0.7], [3.4, 1.5], [0.2, 6.9], [2.7, 8.6], [4, 6.6], [4, 2]],
];
// Puño de profundidad `t` en cada manga: cuatro esquinas desde el borde del bajo.
export function cuffPolygons(t) {
  return [
    [[0.2 + 0.51 * t, 6.9 - 0.86 * t], [2.7 + 0.51 * t, 8.6 - 0.86 * t], [2.7, 8.6], [0.2, 6.9]],
    [[17.8 - 0.51 * t, 6.9 - 0.86 * t], [15.3 - 0.51 * t, 8.6 - 0.86 * t], [15.3, 8.6], [17.8, 6.9]],
  ];
}
const HEX = /^#[0-9a-f]{6}$/i;
const n = (v) => Math.round(v * 100) / 100;

function cuffPaths(t) {
  return `M${n(0.2 + 0.51 * t)} ${n(6.9 - 0.86 * t)}L${n(2.7 + 0.51 * t)} ${n(8.6 - 0.86 * t)}L2.7 8.6L.2 6.9Z`
    + `M${n(17.8 - 0.51 * t)} ${n(6.9 - 0.86 * t)}L${n(15.3 - 0.51 * t)} ${n(8.6 - 0.86 * t)}L15.3 8.6L17.8 6.9Z`;
}

function color(value, fallback = null) {
  return HEX.test(value || '') ? value : fallback;
}

// Capas de un diseño (`champion_jersey_designs.spec`).
function specLayers(spec) {
  const out = [`<rect width="18" height="18" fill="${color(spec.base, '#FFFFFF')}"/>`];
  if (color(spec.sleeves)) out.push(`<path d="${SLEEVES_PATH}" fill="${spec.sleeves}"/>`);
  for (const band of Array.isArray(spec.bands) ? spec.bands.slice(0, 8) : []) {
    const fill = color(band?.color);
    const from = Math.max(0, Math.min(1, Number(band?.from)));
    const to = Math.max(from, Math.min(1, Number(band?.to)));
    if (!fill || !(to > from)) continue;
    if (band.dir === 'v') {
      out.push(`<rect x="${n(TORSO.x + TORSO.w * from)}" y="0" width="${n(TORSO.w * (to - from))}" height="18" fill="${fill}"/>`);
    } else {
      const all = band.region === 'all';
      out.push(`<rect x="${all ? 0 : TORSO.x}" y="${n(TORSO.y + TORSO.h * from)}" width="${all ? 18 : TORSO.w}" height="${n(TORSO.h * (to - from))}" fill="${fill}"/>`);
    }
  }
  // Formas sueltas (estrellas resumidas, motivos de un logotipo), en fracciones
  // del cuerpo: x, y de la esquina (rect) o del centro (ellipse); w, h, ancho y alto.
  for (const shape of Array.isArray(spec.shapes) ? spec.shapes.slice(0, 8) : []) {
    const fill = color(shape?.color);
    const [x, y, w, h] = ['x', 'y', 'w', 'h'].map((k) => Math.max(0, Math.min(1, Number(shape?.[k]) || 0)));
    if (!fill || !(w > 0) || !(h > 0)) continue;
    if (shape.type === 'ellipse') {
      out.push(`<ellipse cx="${n(TORSO.x + TORSO.w * x)}" cy="${n(TORSO.y + TORSO.h * y)}" rx="${n(TORSO.w * w / 2)}" ry="${n(TORSO.h * h / 2)}" fill="${fill}"/>`);
    } else {
      out.push(`<rect x="${n(TORSO.x + TORSO.w * x)}" y="${n(TORSO.y + TORSO.h * y)}" width="${n(TORSO.w * w)}" height="${n(TORSO.h * h)}" fill="${fill}"/>`);
    }
  }
  // Capas trazadas del modelo real: polígonos en unidades de la silueta
  // (x1, y1, x2, y2…), regla par-impar para los huecos.
  for (const layer of Array.isArray(spec.layers) ? spec.layers.slice(0, 24) : []) {
    const fill = color(layer?.fill);
    const polys = Array.isArray(layer?.polys) ? layer.polys : [];
    const d = polys.map((p) => {
      if (!Array.isArray(p) || p.length < 6) return '';
      let out = '';
      for (let i = 0; i + 1 < p.length; i += 2) out += `${i ? 'L' : 'M'}${n(Number(p[i]) || 0)} ${n(Number(p[i + 1]) || 0)}`;
      return `${out}Z`;
    }).join('');
    if (fill && d) out.push(`<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`);
  }
  const cuffs = (Array.isArray(spec.cuffs) ? spec.cuffs : []).map((c) => color(c)).filter(Boolean).slice(0, 5);
  // De dentro afuera: cada puño tapa al siguiente más interior.
  for (let i = cuffs.length - 1; i >= 0; i--) {
    out.push(`<path d="${cuffPaths(CUFF_DEPTH * (i + 1) / cuffs.length)}" fill="${cuffs[i]}"/>`);
  }
  return out.join('');
}

function fillLayers(fill) {
  if (fill.color) return `<rect width="18" height="18" fill="${fill.color}"/>`;
  if (fill.flag) {
    const href = flagIconUrl(fill.flag);
    return `<image href="${href}" x="-3" y="0" width="24" height="18" preserveAspectRatio="xMidYMid slice"/>`;
  }
  return specLayers(fill.spec);
}

const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// SVG del maillot. `id` debe ser único en la página y estable entre el build y
// el navegador (p. ej. derivado del corredor); `label`, el texto accesible.
export function jerseySvg(fill, { id, label = '', className = 'cc-jersey' } = {}) {
  if (!fill) return '';
  const clip = `ccj-${String(id || 'x').replace(/[^a-z0-9_-]/gi, '')}`;
  const a11y = label ? ` role="img" aria-label="${escAttr(label)}"` : ' aria-hidden="true"';
  return `<svg class="${className}" viewBox="-.6 -.6 19.2 19.2" focusable="false"${a11y}>`
    + (label ? `<title>${escAttr(label)}</title>` : '')
    + `<clipPath id="${clip}"><path d="${JERSEY_PATH}"/></clipPath>`
    // Filete debajo del dibujo y con el doble de grosor: solo asoma su mitad
    // exterior y no tapa el borde del diseño.
    + `<path class="cc-jersey__edge" d="${JERSEY_PATH}" fill="none" vector-effect="non-scaling-stroke"/>`
    + `<g clip-path="url(#${clip})">${fillLayers(fill)}</g>`
    + '</svg>';
}

// Maillot de líder con lunares (race_classifications."jerseyPattern" = 'dots',
// designKey 'leader:<clase>:dots'): blanco con lunares de su color, en filas
// alternas. Mismas medidas en iOS y Android (JerseySpec.dots).
const DOTS = { r: 1, dx: 3.6, dy: 3.1, x0: 0.6, y0: 1.8, sides: 16 };
export function dotsSpec(fill) {
  const polys = [];
  for (let row = 0, y = DOTS.y0; y < 18 + DOTS.r; row++, y += DOTS.dy) {
    for (let x = DOTS.x0 + (row % 2 ? DOTS.dx / 2 : 0); x < 18 + DOTS.r; x += DOTS.dx) {
      const p = [];
      for (let k = 0; k < DOTS.sides; k++) {
        const a = (2 * Math.PI * k) / DOTS.sides;
        p.push(x + DOTS.r * Math.cos(a), y + DOTS.r * Math.sin(a));
      }
      polys.push(p);
    }
  }
  return { base: '#FFFFFF', sleeves: '#FFFFFF', layers: [{ fill, polys }] };
}

// Maillot de líder con rayas horizontales (race_classifications."jerseyPattern"
// = 'stripes', designKey 'leader:<clase>:stripes'): blanco con dos rayas
// horizontales de su color en el cuerpo y mangas blancas, como los de la Volta
// a Catalunya. Mismas medidas en iOS y Android (JerseySpec.stripes).
const STRIPES = [[0.26, 0.43], [0.57, 0.74]];
export function stripesSpec(fill) {
  return {
    base: '#FFFFFF',
    sleeves: '#FFFFFF',
    bands: STRIPES.map(([from, to]) => ({ dir: 'h', from, to, color: fill })),
  };
}

// Relleno del maillot de una fila de race_jerseys.
//   líder sin color → null (sin icono, la reasignación sigue valiendo);
//   líder con lunares o rayas → blanco con el motivo de su color;
//   campeón nacional sin diseño documentado → bandera del país.
//   carrera femenina → primero la variante «clave:female» si existe.
export function jerseyFill(entry, designs, gender) {
  if (!entry) return null;
  if (entry.jerseyKind === 'leader') {
    const c = color(entry.colorHex);
    if (!c) return null;
    const key = entry.designKey || '';
    if (/:dots$/.test(key)) return { spec: dotsSpec(c) };
    if (/:stripes$/.test(key)) return { spec: stripesSpec(c) };
    return { color: c };
  }
  const key = entry.designKey || '';
  const design = (gender === 'female' && designs?.get(`${key}:female`)) || designs?.get(key);
  if (design?.spec && typeof design.spec === 'object') return { spec: design.spec };
  const national = /^national:([A-Z]{2})$/.exec(key);
  return national ? { flag: national[1].toLowerCase() } : null;
}

const LEADER_LABELS = {
  gc: { es: 'Líder de la general', en: 'General classification leader' },
  points: { es: 'Líder de la clasificación por puntos', en: 'Points classification leader' },
  kom: { es: 'Líder de la montaña', en: 'Mountains classification leader' },
  youth: { es: 'Mejor joven', en: 'Best young rider' },
};
// Reasignado (isReassigned): el líder ya viste otro maillot y este pasa al
// siguiente de la tabla, que lo porta sin ser el líder.
const HOLDER_LABELS = {
  gc: { es: 'Porta el maillot de la general', en: 'Wears the general classification jersey' },
  points: { es: 'Porta el maillot de la clasificación por puntos', en: 'Wears the points classification jersey' },
  kom: { es: 'Porta el maillot de la montaña', en: 'Wears the mountains classification jersey' },
  youth: { es: 'Porta el maillot de mejor joven', en: 'Wears the best young rider jersey' },
};
// Carrera terminada (isFinal): ganador de cada clasificación; jóvenes no cambia.
const WINNER_LABELS = {
  gc: { es: 'Ganador de la general', esF: 'Ganadora de la general', en: 'General classification winner' },
  points: { es: 'Ganador de la clasificación por puntos', esF: 'Ganadora de la clasificación por puntos', en: 'Points classification winner' },
  kom: { es: 'Ganador de la montaña', esF: 'Ganadora de la montaña', en: 'Mountains classification winner' },
};
const CONTINENTS = {
  europe: { es: 'de Europa', en: 'European' },
  asia: { es: 'de Asia', en: 'Asian' },
  americas: { es: 'panamericano', esF: 'panamericana', en: 'Pan American' },
  oceania: { es: 'de Oceanía', en: 'Oceanian' },
  africa: { es: 'de África', en: 'African' },
};
const regionNames = {};
function countryName(code, lang) {
  try {
    regionNames[lang] ||= new Intl.DisplayNames([lang], { type: 'region' });
    return regionNames[lang].of(code) || code;
  } catch { return code; }
}

// Texto accesible y de la descripción emergente.
export function jerseyLabel(entry, { lang = 'es', gender = 'male', classLabel = '' } = {}) {
  if (!entry) return '';
  const en = lang === 'en';
  const female = gender === 'female';
  if (entry.jerseyKind === 'leader') {
    // Quien lleva el maillot sin ser el primero de la tabla lo porta.
    if (entry.isReassigned) {
      if (classLabel) return en ? `Wears the jersey: ${classLabel}` : `Porta el maillot: ${classLabel}`;
      return HOLDER_LABELS[entry.classKind]?.[en ? 'en' : 'es'] || (en ? 'Wears the jersey' : 'Porta el maillot');
    }
    // Tras la última etapa (isFinal), «Ganador»; el mejor joven no cambia.
    const winner = entry.isFinal && entry.classKind !== 'youth';
    // `classLabel`: rótulo propio de la carrera (race_classifications.labelEs/En).
    if (classLabel) {
      if (!winner) return en ? `Leader: ${classLabel}` : `Líder: ${classLabel}`;
      return en ? `Winner: ${classLabel}` : `${female ? 'Ganadora' : 'Ganador'}: ${classLabel}`;
    }
    if (winner && WINNER_LABELS[entry.classKind]) {
      const w = WINNER_LABELS[entry.classKind];
      return en ? w.en : (female ? w.esF : w.es);
    }
    return LEADER_LABELS[entry.classKind]?.[en ? 'en' : 'es'] || (en ? (winner ? 'Winner' : 'Leader') : (winner ? (female ? 'Ganadora' : 'Ganador') : 'Líder'));
  }
  const champ = en ? 'champion' : (female ? 'Campeona' : 'Campeón');
  const key = entry.designKey || '';
  if (key === 'world') return en ? 'World champion' : `${champ} del mundo`;
  const continental = /^continental:(\w+)$/.exec(key);
  if (continental) {
    const c = CONTINENTS[continental[1]];
    if (!c) return en ? 'Continental champion' : `${champ} continental`;
    return en ? `${c.en} champion` : `${champ} ${female && c.esF ? c.esF : c.es}`;
  }
  const national = /^national:([A-Z]{2})$/.exec(key);
  if (national) {
    const name = countryName(national[1], en ? 'en' : 'es');
    return en ? `${name} national champion` : `${champ} de ${name}`;
  }
  return '';
}

// HTML del maillot de un corredor en una tabla, o '' si no lleva ninguno. En
// Inscritos con la carrera terminada, quien ha ganado varias clasificaciones
// lleva un maillot por cada una: el de la fila y los de `extraLeaders`.
export function riderJerseyHtml(entry, { designs, lang, gender, classLabels, idPrefix = '' } = {}) {
  const extras = Array.isArray(entry?.extraLeaders)
    ? entry.extraLeaders.map((x) => ({ ...entry, ...x, extraLeaders: null, isReassigned: null }))
    : [];
  return [entry, ...extras].map((one, i) => {
    const fill = jerseyFill(one, designs, gender);
    if (!fill) return '';
    const classLabel = one.jerseyKind === 'leader' ? (classLabels?.get(one.classKind) || '') : '';
    // Botón con su texto en aria-label, como los distintivos J, W, P, D y S:
    // js/rider-tooltip.js lo muestra al pasar el ratón, con el foco o al tocar.
    const label = jerseyLabel(one, { lang, gender, classLabel });
    return `<button type="button" class="cc-jersey-mark" aria-label="${escAttr(label)}">`
      + jerseySvg(fill, { id: `${idPrefix}${entry.globalRiderId}${i ? `-${one.classKind}` : ''}` })
      + '</button>';
  }).join('');
}

// Rellenos de todos los maillots de una fila (el principal y los adicionales),
// para el PDF.
export function riderJerseyFills(entry, designs, gender) {
  const extras = Array.isArray(entry?.extraLeaders)
    ? entry.extraLeaders.map((x) => ({ ...entry, ...x, extraLeaders: null }))
    : [];
  return [entry, ...extras].map((one) => jerseyFill(one, designs, gender)).filter(Boolean);
}

// Maillots de una carrera: Map(stageRef → Map(globalRiderId → fila)); la
// clave '' guarda el estado de Inscritos. Un error deja la tabla sin maillots.
export function groupRaceJerseys(rows) {
  const byStage = new Map();
  for (const row of rows || []) {
    if (!row?.globalRiderId) continue;
    const key = row.stageRef || '';
    if (!byStage.has(key)) byStage.set(key, new Map());
    byStage.get(key).set(row.globalRiderId, row);
  }
  return byStage;
}

// Orden de salida: Map(id de la fila de inscritos → fila 'day:<raceDayId>').
// `riderIds`: filas { id, globalRiderId } de startlist_riders_resolved.
export function startOrderJerseyMap(byStage, riderIds, raceDayId) {
  const rows = byStage?.get?.(`day:${raceDayId}`);
  const out = new Map();
  if (!rows) return out;
  for (const r of riderIds || []) {
    const row = r?.globalRiderId && rows.get(r.globalRiderId);
    if (row) out.set(r.id, row);
  }
  return out;
}

// Maillots de un orden de salida: { byRiderId, designs } o null sin ninguno.
// Lo usan js/orden-salida.js y la página del PDF de las apps.
export async function loadStartOrderJerseys(client, byStage, riderIds, raceDayId) {
  const byRiderId = startOrderJerseyMap(byStage, riderIds, raceDayId);
  if (!byRiderId.size) return null;
  const keys = new Set();
  for (const row of byRiderId.values()) {
    if (row.jerseyKind === 'champion' && row.designKey) keys.add(row.designKey).add(`${row.designKey}:female`);
  }
  return { byRiderId, designs: await loadJerseyDesigns(client, keys) };
}

export async function loadRaceJerseys(client, raceId) {
  try {
    const { data, error } = await client.rpc('race_jerseys', { p_race_id: raceId });
    return error ? new Map() : groupRaceJerseys(data);
  } catch { return new Map(); }
}

// Diseños de campeón: solo los de las claves que aparecen en la carrera (y su
// variante «:female»), con caché por clave durante la visita. La tabla entera
// pesa demasiado para leerla en cada página.
export function designsMap(rows) {
  return new Map((rows || []).filter((r) => r?.key).map((r) => [r.key, r]));
}
const designCache = new Map();
const designRequested = new Set();
export function designKeysOf(byStage) {
  const keys = new Set();
  for (const rows of byStage?.values?.() || []) {
    for (const row of rows.values()) {
      if (row?.jerseyKind === 'champion' && row.designKey) keys.add(row.designKey).add(`${row.designKey}:female`);
    }
  }
  return keys;
}
export async function loadJerseyDesigns(client, keys) {
  const missing = [...(keys || [])].filter((k) => !designRequested.has(k));
  if (missing.length) {
    missing.forEach((k) => designRequested.add(k));
    try {
      const { data, error } = await client.from('champion_jersey_designs').select('key, spec').in('key', missing);
      if (!error) for (const row of data || []) if (row?.key) designCache.set(row.key, row);
    } catch { /* sin diseños: bandera o nada */ }
  }
  return designCache;
}

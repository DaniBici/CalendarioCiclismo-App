const DEFAULT_TARGET_POINTS = 350;
const ELEVATION_THRESHOLD_M = 3;
const LOOP_ENDPOINT_TOLERANCE = 0.03;

function assertFinite(value, message) {
  if (!Number.isFinite(value)) throw new Error(message);
}

function interpolateY(points, x) {
  if (x <= points[0].x) return points[0].y;
  if (x >= points[points.length - 1].x) return points[points.length - 1].y;

  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (points[mid].x <= x) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  const ratio = (x - a.x) / (b.x - a.x);
  return a.y + (b.y - a.y) * ratio;
}

function computeGainLoss(points, threshold = ELEVATION_THRESHOLD_M) {
  let gain = 0;
  let loss = 0;
  let reference = points[0].alt;
  for (let i = 1; i < points.length; i++) {
    const diff = points[i].alt - reference;
    if (diff >= threshold) {
      gain += diff;
      reference = points[i].alt;
    } else if (diff <= -threshold) {
      loss += Math.abs(diff);
      reference = points[i].alt;
    }
  }
  return { gain: Math.round(gain), loss: Math.round(loss) };
}

/**
 * Repite un tramo de la línea de control y encaja el resultado entre los
 * extremos originales. `lapCount` incluye la pasada ya dibujada.
 * Exportada para `perfil-raster-build.mjs` (skill cc-jornadas-perfiles), que
 * construye el perfil del raster oficial con este cálculo.
 */
export function repeatControlPointRegion({
  controlPoints,
  startPointId,
  endPointId,
  lapCount,
  nextId = 1,
}) {
  if (!Array.isArray(controlPoints) || controlPoints.length < 2) {
    throw new Error('Dibuja al menos dos puntos del perfil.');
  }
  const laps = Number(lapCount);
  if (!Number.isInteger(laps) || laps < 2 || laps > 50) {
    throw new Error('El número de vueltas debe ser un entero entre 2 y 50.');
  }

  const points = controlPoints.map(point => ({ ...point })).sort((a, b) => a.x - b.x);
  const startIndex = points.findIndex(point => point.id === startPointId);
  const endIndex = points.findIndex(point => point.id === endPointId);
  if (startIndex < 0 || endIndex < 0 || startIndex >= endIndex) {
    throw new Error('Marca un inicio y un final de vuelta en ese orden.');
  }

  const firstX = points[0].x;
  const lastX = points.at(-1).x;
  const start = points[startIndex];
  const end = points[endIndex];
  const loopLength = end.x - start.x;
  if (loopLength <= 0) throw new Error('El tramo de vuelta no tiene longitud.');
  if (Math.abs(start.y - end.y) > LOOP_ENDPOINT_TOLERANCE) {
    throw new Error('El inicio y el final de la vuelta deben quedar a una altitud similar.');
  }

  const prefixLength = start.x - firstX;
  const suffixLength = lastX - end.x;
  const expandedLength = prefixLength + loopLength * laps + suffixLength;
  const output = [];
  const usedIds = new Set();
  let generatedId = Math.max(nextId, ...points.map(point => Number(point.id) + 1 || 1));
  const append = (point, position, preserveId = false) => {
    let id = preserveId && !usedIds.has(point.id) ? point.id : generatedId++;
    while (usedIds.has(id)) id = generatedId++;
    usedIds.add(id);
    output.push({
      ...point,
      id,
      x: firstX + (position / expandedLength) * (lastX - firstX),
    });
  };

  points.slice(0, startIndex).forEach(point => append(point, point.x - firstX, true));
  const region = points.slice(startIndex, endIndex + 1);
  for (let lap = 0; lap < laps; lap++) {
    region.forEach((point, index) => {
      // La frontera entre vueltas es un único punto. El final de una vuelta
      // actúa como inicio de la siguiente para mantener una curva continua.
      if (lap > 0 && index === 0) return;
      append(point, prefixLength + lap * loopLength + (point.x - start.x), lap === 0);
    });
  }
  points.slice(endIndex + 1).forEach(point => {
    append(point, prefixLength + laps * loopLength + (point.x - end.x), true);
  });

  return { points: output, nextId: generatedId };
}

/**
 * Convierte puntos normalizados sobre una imagen en el elevationProfile nativo.
 * El primer/último punto son km 0/meta. Dos puntos de la curva calibran la Y.
 * Exportada para `perfil-raster-build.mjs` (skill cc-jornadas-perfiles).
 */
export function buildDigitizedElevationProfile({
  controlPoints,
  distanceKm,
  lowReference,
  highReference,
  targetPointCount = DEFAULT_TARGET_POINTS,
}) {
  assertFinite(distanceKm, 'Introduce una distancia válida.');
  if (distanceKm <= 0) throw new Error('La distancia debe ser mayor que 0 km.');
  if (!Array.isArray(controlPoints) || controlPoints.length < 2) {
    throw new Error('Dibuja al menos dos puntos del perfil.');
  }

  const points = controlPoints
    .map(p => ({ id: p.id, x: Number(p.x), y: Number(p.y) }))
    .sort((a, b) => a.x - b.x);
  points.forEach(p => {
    assertFinite(p.x, 'Hay un punto con posición horizontal inválida.');
    assertFinite(p.y, 'Hay un punto con posición vertical inválida.');
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) {
      throw new Error('Todos los puntos deben quedar dentro de la imagen.');
    }
  });
  for (let i = 1; i < points.length; i++) {
    if (points[i].x - points[i - 1].x < 1e-6) {
      throw new Error('Dos puntos ocupan el mismo kilómetro; sepáralos horizontalmente.');
    }
  }

  const lowPoint = points.find(p => p.id === lowReference?.pointId);
  const highPoint = points.find(p => p.id === highReference?.pointId);
  if (!lowPoint || !highPoint) throw new Error('Marca los puntos de menor y mayor altitud.');
  const lowAltitude = Number(lowReference.altitude);
  const highAltitude = Number(highReference.altitude);
  assertFinite(lowAltitude, 'Introduce la altitud del punto más bajo.');
  assertFinite(highAltitude, 'Introduce la altitud del punto más alto.');
  if (lowAltitude >= highAltitude) {
    throw new Error('La altitud máxima debe ser mayor que la mínima.');
  }
  if (lowPoint.y <= highPoint.y) {
    throw new Error('El punto de menor altitud debe quedar visualmente por debajo del de mayor altitud.');
  }

  const firstX = points[0].x;
  const lastX = points[points.length - 1].x;
  if (lastX - firstX < 0.01) throw new Error('El perfil dibujado es demasiado estrecho.');

  const altitudeAtY = y => highAltitude
    + ((y - highPoint.y) / (lowPoint.y - highPoint.y)) * (lowAltitude - highAltitude);

  const requestedCount = Math.max(points.length, Math.round(targetPointCount));
  const xValues = points.map(p => p.x);
  const extraCount = requestedCount - points.length;
  for (let i = 1; i <= extraCount; i++) {
    xValues.push(firstX + ((lastX - firstX) * i) / (extraCount + 1));
  }
  xValues.sort((a, b) => a - b);

  const sampled = [];
  for (const x of xValues) {
    const km = Math.round((((x - firstX) / (lastX - firstX)) * distanceKm) * 100) / 100;
    const alt = Math.round(altitudeAtY(interpolateY(points, x)));
    const previous = sampled[sampled.length - 1];
    if (previous?.km === km) {
      previous.alt = alt;
    } else {
      sampled.push({ km, alt });
    }
  }
  sampled[0].km = 0;
  sampled[sampled.length - 1].km = Math.round(distanceKm * 10) / 10;

  const altitudes = sampled.map(p => p.alt);
  const { gain, loss } = computeGainLoss(sampled);
  return {
    distance: Math.round(distanceKm * 10) / 10,
    elevationGain: gain,
    elevationLoss: loss,
    minElevation: Math.min(...altitudes),
    maxElevation: Math.max(...altitudes),
    points: sampled,
  };
}

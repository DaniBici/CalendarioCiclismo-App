#!/usr/bin/env node
// Detecta el pie (`startKm`) de las cimas de `race_days.profileSummits` que no lo
// tienen, con `detectClimb` de js/stage/climb-detection.js sobre
// `elevationProfile.points`. Solo lee la base. Por defecto imprime un informe JSON;
// con --sql emite el SQL de las jornadas aceptadas (nunca lo ejecuta). Cada UPDATE
// lleva la guarda `"profileSummits" = <valor leído>` para no pisar una edición
// concurrente y fija `"updatedAt" = now()` (cc-nucleo). Es idempotente: tras
// aplicarlo, las cimas ya tienen `startKm` y el script no las vuelve a tocar.
//
//   node scripts/perfiles/puertos-pie.mjs            # informe
//   node scripts/perfiles/puertos-pie.mjs --sql      # SQL de las aceptadas
//   node scripts/perfiles/puertos-pie.mjs --sql --incluir-revision   # también las dudosas
//
// Aceptada: la detección (directa o con el pico a ±1 km) da longitud 0,5 a 30 km y pendiente media 2 a 20 %, y la
// altitud guardada de la cima difiere menos de 60 m de la del perfil. Las cimas sin
// categoría (`M`) se informan aparte y solo se escriben con --incluir-m.
import { withClient } from '../db/env.mjs';
import { detectClimb, effectiveSummitAlt } from '../../js/stage/climb-detection.js';

const args = new Set(process.argv.slice(2));
const MAX_ALT_DIFF_M = 60;
const MAX_LENGTH_KM = 30;
const MAX_GRADIENT_PCT = 20;

// El km nominal de la cima puede quedar unos metros antes o después del pico real del
// perfil; en ese caso `detectClimb` falla porque el perfil ya baja en la cima. Se
// reintenta con el pico del perfil a ±1 km y, si tampoco, a ±2 km (este último pasa
// siempre a revisión). El km de la cima del dato no se toca.
function peakKm(points, km, window) {
  let best = null;
  for (const q of points) if (q.km >= km - window && q.km <= km + window && (!best || q.alt > best.alt)) best = q;
  return best ? best.km : km;
}

function evaluate(summit, points) {
  let via = 'directa';
  let detected = detectClimb(points, summit.km);
  if (!detected) { via = 'pico_1km'; detected = detectClimb(points, peakKm(points, summit.km, 1)); }
  if (!detected) { via = 'pico_2km'; detected = detectClimb(points, peakKm(points, summit.km, 2)); }
  if (!detected) return { status: 'sin_deteccion' };
  const altProfile = effectiveSummitAlt(summit, points);
  const altDiff = summit.altitude != null && altProfile != null ? Math.abs(summit.altitude - altProfile) : null;
  const flags = [];
  if (via === 'pico_2km') flags.push('pico_a_2km');
  if (detected.lengthKm > MAX_LENGTH_KM) flags.push('longitud_excesiva');
  if (detected.avgGradient > MAX_GRADIENT_PCT) flags.push('pendiente_excesiva');
  if (altDiff != null && altDiff > MAX_ALT_DIFF_M) flags.push('altitud_no_coincide');
  return { status: flags.length ? 'revision' : 'aceptada', via, flags, ...detected, altDiff };
}

function sqlString(value) {
  const json = JSON.stringify(value);
  let tag = 'pie';
  while (json.includes(`$${tag}$`)) tag += 'x';
  return `$${tag}$${json}$${tag}$::jsonb`;
}

await withClient(async client => {
  const { rows } = await client.query(`
    select id, slug, "profileSummits" as summits, "elevationProfile"->'points' as points
    from race_days
    where "profileSummits" is not null and jsonb_array_length("profileSummits") > 0
      and exists (select 1 from jsonb_array_elements("profileSummits") s where not (s ? 'startKm'))
    order by date, slug`);

  const report = { jornadas: rows.length, cimas: 0, por_estado: {}, por_categoria: {}, sin_perfil: 0, ejemplos_revision: [] };
  const updates = [];

  for (const row of rows) {
    const points = Array.isArray(row.points) && row.points.length >= 2 ? row.points : null;
    let changed = false;
    const next = row.summits.map(summit => {
      if (summit.startKm != null) return summit;
      report.cimas += 1;
      const category = summit.category || '?';
      const bucket = (report.por_categoria[category] ||= {});
      if (!points) {
        report.sin_perfil += 1;
        bucket.sin_perfil = (bucket.sin_perfil || 0) + 1;
        return summit;
      }
      const result = evaluate(summit, points);
      report.por_estado[result.status] = (report.por_estado[result.status] || 0) + 1;
      bucket[result.status] = (bucket[result.status] || 0) + 1;
      if (result.status === 'revision' && report.ejemplos_revision.length < 25) {
        report.ejemplos_revision.push({ slug: row.slug, name: summit.name, km: summit.km, cat: category, ...result });
      }
      const write = result.status === 'aceptada' || (result.status === 'revision' && args.has('--incluir-revision'));
      if (!write || (category === 'M' && !args.has('--incluir-m'))) return summit;
      changed = true;
      return { ...summit, startKm: result.startKm };
    });
    if (changed) updates.push({ id: row.id, slug: row.slug, before: row.summits, after: next });
  }

  report.jornadas_a_actualizar = updates.length;
  if (!args.has('--sql')) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  const out = [`-- puertos-pie: ${updates.length} jornadas`];
  for (const u of updates) {
    out.push(`UPDATE race_days SET "profileSummits" = ${sqlString(u.after)}, "updatedAt" = now()`
      + ` WHERE id = '${u.id}' AND "profileSummits" = ${sqlString(u.before)};`);
  }
  console.log(out.join('\n'));
});

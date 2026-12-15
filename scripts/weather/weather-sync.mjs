#!/usr/bin/env node
// Resumen del tiempo por jornada para la tarjeta Horario (fase 1) y capa del «Mapa del tiempo» (fase 2).
//
//   node scripts/weather/weather-sync.mjs [--days 6] [--max-locations 2000] [--write] [--rollback]
//
// Lee las jornadas de carretera y las carreras de ciclocross de la ventana que tienen ubicación en
// race_locations, pide a MET una previsión por ubicación y calcula el valor único. Las jornadas con GPX y
// previsión horaria llevan además franjas, flechas y marcadores sobre el trazado (route-weather.mjs), con
// una petición por punto de previsión (como mucho 25 por jornada). Sin --write solo
// informa. --write escribe en race_weather (rol cc_weather_worker en el VPS, DATABASE_URL) y solo si
// el resumen cambia; --rollback escribe dentro de una transacción que se revierte.
// No programa nada: el timer del VPS queda fuera de esta fase.
import { withClient } from '../db/env.mjs';
import { createMetClient, normalizeForecast, roundCoord } from './met-client.mjs';
import { digest, localToUtc, summarizeRace, writeRaceWeather } from './race-summary.mjs';
import { computeRouteWeather } from './route-weather.mjs';

const DAY = 86_400_000;
const DAILY_CAP = 9000; // peticiones a MET al día, contadas en private.weather_usage

// Pasos repetidos (circuitos, tramos recorridos dos veces, ida y vuelta): cuando varios pasos coinciden
// sobre la misma geometría, el dato es el del último paso (el más cercano a la meta). La tarjeta usa la
// hora de llegada, que ya es la del último paso; el mapa descarta los pasos anteriores (route-weather.mjs).
async function main() {
  const args = process.argv.slice(2);
  const opt = (name, def) => { const k = args.indexOf(name); return k >= 0 ? Number(args[k + 1]) : def; };
  const days = opt('--days', 6), maxLocations = opt('--max-locations', 2000);
  const write = args.includes('--write') || args.includes('--rollback');
  const now = Date.now();
  const from = new Date(now - DAY * 1.5).toISOString().slice(0, 10), to = new Date(now + days * DAY).toISOString().slice(0, 10);

  await withClient(async c => {
    const road = (await c.query(`SELECT rd.id, rd."dateKey", rd.timezone, rd."neutralStartTimeUtc" AS s, rd."estimatedFinishTimeUtc" AS f,
        rd."startLocation" AS "startName", rd."routeGpxUrl", rd."distanceKm", rd."primaryType", rd."realStartTimeUtc",
        rd."profileSummits", rd."profileWaypoints",
        (SELECT row_to_json(l) FROM public.race_locations l WHERE l."raceDayId" = rd.id AND l.role = 'start') AS ls,
        (SELECT row_to_json(l) FROM public.race_locations l WHERE l."raceDayId" = rd.id AND l.role = 'finish') AS lf
      FROM public.race_days rd WHERE rd."dateKey" BETWEEN $1 AND $2 AND NOT rd."isRestDay" AND NOT rd."isCancelledDay"`, [from, to])).rows
      .map(r => ({ kind: 'raceDayId', id: r.id, dateKey: r.dateKey, tz: r.timezone || r.ls?.timezone, s: r.s, f: r.f, ls: r.ls, lf: r.lf ?? r.ls,
        rd: r.routeGpxUrl ? { routeGpxUrl: r.routeGpxUrl, distanceKm: r.distanceKm, primaryType: r.primaryType,
          neutralStartTimeUtc: r.s && new Date(r.s).toISOString(), realStartTimeUtc: r.realStartTimeUtc && new Date(r.realStartTimeUtc).toISOString(),
          estimatedFinishTimeUtc: r.f && new Date(r.f).toISOString(), profileSummits: r.profileSummits, profileWaypoints: r.profileWaypoints } : null }));
    // Ciclocross: un solo día, el de la Elite masculina o, sin ella, el último con mangas (pruebas de
    // varios días). Ventana de la primera salida a la última llegada estimada de ese día; sin llegadas
    // estimadas, hasta la salida de la última manga. Mismo día en js/cx/weather.js y en las apps.
    const cx = (await c.query(`SELECT r.id, coalesce(d.day, r."dateKey")::text AS "dateKey", r.timezone,
        (SELECT min(t."startTimeUtc") FROM public.cx_category_timing t WHERE t."raceId" = r.id AND t."dateKey" = d.day) AS s,
        (SELECT coalesce(max(t."estimatedEndTimeUtc"), max(t."startTimeUtc")) FROM public.cx_category_timing t WHERE t."raceId" = r.id AND t."dateKey" = d.day) AS f,
        (SELECT row_to_json(l) FROM public.race_locations l WHERE l."cxRaceId" = r.id AND l.role = 'venue') AS ls
      FROM public.cx_races r
      CROSS JOIN LATERAL (SELECT coalesce(
          (SELECT t."dateKey" FROM public.cx_category_timing t WHERE t."raceId" = r.id AND t.category = 'ME' AND t."startTimeUtc" IS NOT NULL LIMIT 1),
          (SELECT max(t."dateKey") FROM public.cx_category_timing t WHERE t."raceId" = r.id AND t."startTimeUtc" IS NOT NULL)) AS day) d
      WHERE r."dateKey" BETWEEN $1 AND $2 AND r."editorialStatus" = 'published'`, [from, to])).rows
      .map(r => ({ kind: 'cxRaceId', id: r.id, dateKey: r.dateKey, tz: r.timezone || r.ls?.timezone, s: r.s, f: r.f, ls: r.ls, lf: r.ls }));

    const jobs = [...road, ...cx].filter(j => j.ls);
    const client = createMetClient();
    const usedToday = write ? Number((await c.query(`SELECT coalesce(max(requests), 0) AS n FROM private.weather_usage WHERE day = (now() AT TIME ZONE 'UTC')::date`)).rows[0].n) : 0;
    const forecasts = new Map();
    const getSeries = async loc => {
      const key = `${roundCoord(loc.lat)},${roundCoord(loc.lon)},${Math.round(loc.elevationM ?? 0)}`;
      if (!forecasts.has(key)) {
        if (forecasts.size >= maxLocations) throw new Error('Tope de ubicaciones por ejecución');
        if (usedToday + client.requests >= DAILY_CAP) throw new Error('Tope diario de peticiones a MET');
        const res = await client.fetchForecast({ lat: loc.lat, lon: loc.lon, altitude: loc.elevationM ?? undefined });
        forecasts.set(key, normalizeForecast(res.json));
      }
      return forecasts.get(key);
    };

    const stats = { jobs: jobs.length, sinUbicacion: road.length + cx.length - jobs.length, inserted: 0, updated: 0, unchanged: 0, sinHora: 0, sinCobertura: 0, pasadas: 0, fallos: 0, mapas: 0 };
    const gpxCache = new Map();
    const fetchGpx = async url => {
      if (!gpxCache.has(url)) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`GPX ${res.status}`);
        gpxCache.set(url, await res.text());
      }
      return gpxCache.get(url);
    };
    let consecutiveFailures = 0;
    if (args.includes('--rollback')) await c.query('BEGIN');
    try {
      for (const j of jobs) {
        let s = j.s, f = j.f;
        if (!s && !f) {
          if (!j.tz) { stats.sinHora++; continue; }
          s = localToUtc(j.dateKey, '12:00', j.tz); f = localToUtc(j.dateKey, '16:00', j.tz);
        }
        s = new Date(s ?? f).toISOString();
        f = f ? new Date(f).toISOString() : null;
        // MET no da datos pasados: la última previsión se congela como final y no se vuelve a pedir.
        if (Date.parse(f ?? s) < now) {
          if (write) await c.query(`UPDATE public.race_weather SET status = 'final', "updatedAt" = now() WHERE "${j.kind}" = $1 AND status <> 'final'`, [j.id]);
          stats.pasadas++;
          continue;
        }
        let start, finish;
        try {
          start = await getSeries(j.ls); finish = j.lf === j.ls ? start : await getSeries(j.lf);
          consecutiveFailures = 0;
        } catch (error) {
          stats.fallos++;
          console.error(`${j.kind} ${j.id}: ${error.message}`);
          if (++consecutiveFailures >= 3) throw new Error('Tres fallos seguidos de MET; se corta la pasada y se conservan los datos anteriores');
          continue;
        }
        const summary = summarizeRace({ startUtc: s, finishUtc: f, startSeries: start.series, finishSeries: finish.series });
        if (!summary) { stats.sinCobertura++; continue; }
        // Capa del mapa: solo con GPX, horas y previsión horaria en todo el recorrido. Un fallo conserva la fila anterior.
        let route = null;
        if (j.rd && !summary.approx) {
          try {
            route = await computeRouteWeather({ gpxXml: await fetchGpx(j.rd.routeGpxUrl), rd: j.rd, getSeries });
            consecutiveFailures = 0;
          } catch (error) {
            stats.fallos++;
            console.error(`${j.kind} ${j.id} (mapa): ${error.message}`);
            if (/^Tope /.test(error.message)) throw error;
            if (++consecutiveFailures >= 3) throw new Error('Tres fallos seguidos de MET; se corta la pasada y se conservan los datos anteriores');
            continue;
          }
          if (route) stats.mapas++;
        }
        if (!write) { stats.unchanged++; continue; }
        const end = f ?? s;
        const out = await writeRaceWeather(c.query.bind(c), {
          [j.kind]: j.id, summary, segments: route?.segments ?? null, points: route?.points ?? null,
          windowStartUtc: s, windowEndUtc: end, forecastIssuedAt: start.issuedAt,
          inputDigest: digest({ s, f, a: [j.ls.lat, j.ls.lon], b: [j.lf.lat, j.lf.lon], g: j.rd?.routeGpxUrl ?? null }),
          status: Date.parse(end) < now ? 'final' : 'forecast',
        });
        stats[out]++;
      }
    } finally {
      if (write && client.requests) {
        try {
          await c.query(`INSERT INTO private.weather_usage (day, requests) VALUES ((now() AT TIME ZONE 'UTC')::date, $1)
            ON CONFLICT (day) DO UPDATE SET requests = private.weather_usage.requests + EXCLUDED.requests, "updatedAt" = now()`, [client.requests]);
        } catch (error) { console.error(`No se pudo anotar el uso diario: ${error.message}`); }
      }
      if (args.includes('--rollback')) await c.query('ROLLBACK');
    }
    console.log(JSON.stringify({ ...stats, peticionesAMet: client.requests, ubicaciones: forecasts.size, escritura: write ? (args.includes('--rollback') ? 'revertida' : 'real') : 'no' }));
  }, { variables: ['AGENT_DATABASE_URL', 'DATABASE_URL'] });
}

main().catch(e => { console.error(e.message); process.exit(1); });

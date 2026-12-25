// ─────────────────────────────────────────────────────────────────
//  ORDEN-SALIDA-PDF-APP — genera el PDF del orden de salida para las apps
//  URL: /orden-salida-pdf.html?day=RACE_DAY_ID[&lang=en]
//
//  Las apps cargan esta página en una vista web invisible. Genera el mismo PDF
//  que la web (orden-salida-pdf.js) y lo entrega al puente nativo
//  (js/pdf-app-bridge.js). Sin cabecera, aviso de cookies ni analítica.
// ─────────────────────────────────────────────────────────────────

import { initI18n, getLang } from './i18n.js';
import { supabase } from './shared/supabase.js';
import { enBase } from './shared/urls.js';
import { startlistTeamsQuery } from './team-appearance.js';
import { startOrderTeamResolver } from './orden-salida-html.js';
import { generateStartOrderPDF } from './orden-salida-pdf.js';
import { loadRaceJerseys, loadStartOrderJerseys } from './jerseys.js';
import { deliverToApp, runForApp } from './pdf-app-bridge.js';

runForApp(async () => {
  await initI18n();
  const dayId = new URLSearchParams(window.location.search).get('day');
  if (!dayId) throw new Error('day-missing');
  const isEn = getLang() === 'en';
  const { data: row } = await supabase.from('race_days').select('*,race:races(*)').eq('id', dayId).maybeSingle();
  if (!row?.race) throw new Error('day-not-found');
  const { race, ...rd } = row;
  // Mismo orden que la página: sortOrder y desempate por id.
  // Maillots de la jornada, como js/orden-salida.js (en una CRE no hay).
  const withJerseys = rd.raceId && rd.primaryType !== 'ttt';
  const [{ data: entries }, { data: startlistRows }, raceJerseys, { data: riderIds }] = await Promise.all([
    supabase.from('start_order_entries_resolved').select('*').eq('raceDayId', rd.id).order('sortOrder', { ascending: true }).order('id'),
    startlistTeamsQuery(supabase, rd.raceId, race.year, 'teamId'),
    withJerseys ? loadRaceJerseys(supabase, rd.raceId) : Promise.resolve(new Map()),
    withJerseys
      ? supabase.from('startlist_riders_resolved').select('id,globalRiderId').eq('raceId', rd.raceId).not('globalRiderId', 'is', null)
      : Promise.resolve({ data: null }),
  ]);
  if (!entries?.length) throw new Error('start-order-empty');
  const jerseys = await loadStartOrderJerseys(supabase, raceJerseys, riderIds, rd.id);

  const slug = isEn ? (rd.slugEn || rd.slug) : rd.slug;
  const path = slug
    ? (isEn ? `${enBase()}/start-order/${encodeURIComponent(slug)}/` : `/orden-salida/${encodeURIComponent(slug)}/`)
    : `/orden-salida.html?id=${encodeURIComponent(rd.id)}`;
  await generateStartOrderPDF({
    rd, race, entries,
    teamFor: startOrderTeamResolver(startlistRows, race.year),
    jerseys,
    pageUrl: new URL(path, window.location.origin).href,
    deliver: deliverToApp,
  });
});

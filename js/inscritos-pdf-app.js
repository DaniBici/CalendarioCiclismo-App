// ─────────────────────────────────────────────────────────────────
//  INSCRITOS-PDF-APP — genera el PDF de inscritos para las apps
//  URL: /inscritos-pdf.html?race=RACE_ID[&lang=en]
//
//  Las apps cargan esta página en una vista web invisible. Genera el mismo PDF
//  que la web (inscritos-pdf.js) y lo entrega al puente nativo
//  (js/pdf-app-bridge.js). Sin cabecera, aviso de cookies ni analítica.
// ─────────────────────────────────────────────────────────────────

import { initI18n, getLang } from './i18n.js';
import { supabase } from './shared/supabase.js';
import { enBase } from './shared/urls.js';
import { loadRaceJerseys, loadJerseyDesigns, designKeysOf } from './jerseys.js';
import { generateStartlistPDF } from './inscritos-pdf.js';
import { resolveStartlistRace, loadStartlistData, startlistHeroInfo, startlistPdfOptions } from './startlist/data.js';
import { deliverToApp, runForApp } from './pdf-app-bridge.js';

runForApp(async () => {
  await initI18n();
  const params = new URLSearchParams(window.location.search);
  const isEn = getLang() === 'en';
  const race = await resolveStartlistRace({ raceId: params.get('race'), slug: params.get('slug'), isEn });
  if (!race) throw new Error('race-not-found');
  const [data, raceJerseys] = await Promise.all([loadStartlistData(race), loadRaceJerseys(supabase, race.id)]);
  if (!data) throw new Error('startlist-empty');
  // Maillots vigentes, como js/inscritos.js.
  data.jerseys = { byRider: raceJerseys.get(data.jerseyStageRef ?? ''), designs: await loadJerseyDesigns(supabase, designKeysOf(raceJerseys)) };

  const hero = startlistHeroInfo(race, data.raceDays);
  const path = isEn
    ? `${enBase()}/startlist/${encodeURIComponent(race.slugEn || race.slug)}/`
    : `/inscritos/${encodeURIComponent(race.slug)}/`;
  await generateStartlistPDF({
    ...startlistPdfOptions(race, data, hero),
    pageUrl: new URL(path, window.location.origin).href,
    deliver: deliverToApp,
  });
});

import {cxDateInSeason} from './season.js';

const HAS_CX = /(?:ciclocross|ciclocrós|cyclo-?cross|\bcx\b)/i;

// Paridad con cx_tournament_seo_name / cx_tournament_title de tools/site/gen_og_pages.py.
export function cxTournamentSeoName(tournament, lang = 'es') {
  const season = tournament.seasonKey || '';
  const seasonSuffix = season && !(tournament.name || '').includes(season) ? ` ${season}` : '';
  if (lang === 'en') {
    const raw = (tournament.nameEn || tournament.name || '').trim();
    const base = HAS_CX.test(raw) ? raw : `${raw} Cyclocross`;
    return `${base}${season && !base.includes(season) ? ` ${season}` : ''}`;
  }
  const raw = (tournament.name || '').trim();
  const clean = raw.toLowerCase() === 'copa del mundo uci' ? 'Copa del Mundo' : raw;
  const base = HAS_CX.test(clean) ? clean : `${clean} de ciclocross`;
  return `${base}${seasonSuffix}`;
}

export function cxTournamentTitle(tournament, lang = 'es') {
  const seoName = cxTournamentSeoName(tournament, lang);
  return lang === 'en'
    ? `${seoName}: calendar and standings - Calendario Ciclismo`
    : `${seoName}: calendario y clasificación - Calendario Ciclismo`;
}

// Paridad con cx_tournament_description de tools/site/gen_og_pages.py.
export function cxTournamentDescription(tournament,races,lang='es') {
  const seoName=cxTournamentSeoName(tournament,lang);
  const own=[...new Map(races.filter(race=>
    (race.tournamentId||race.cx_tournaments?.id)===tournament.id&&!race.isCancelled&&
    cxDateInSeason(tournament.seasonKey,race.dateKey)
  ).map(race=>[race.id,race])).values()];
  const dates=own.flatMap(race=>[race.dateKey,race.endDateKey,
    ...(race.cx_race_categories||[]).map(category=>category.dateKey)])
    .filter(date=>cxDateInSeason(tournament.seasonKey,date)).sort();
  if(lang==='en'){
    const label=date=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'UTC'})
      .format(new Date(`${date}T12:00:00Z`));
    const range=dates.length?` from ${label(dates[0])} to ${label(dates.at(-1))}`:'';
    return `${seoName} (${own.length} ${own.length===1?'round':'rounds'}${range}): calendar, schedule, overall standings, results and how to watch on TV.`;
  }
  const dateLabel=date=>new Intl.DateTimeFormat('es-ES',{
    day:'numeric',month:'long',timeZone:'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
  const range=dates.length?` del ${dateLabel(dates[0])} al ${dateLabel(dates.at(-1))}`:'';
  return `${seoName} (${own.length} ${own.length===1?'prueba':'pruebas'}${range}): calendario, horarios, clasificación general, resultados y TV.`;
}

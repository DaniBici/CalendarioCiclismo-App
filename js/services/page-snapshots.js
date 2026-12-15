// ─────────────────────────────────────────────────────────────────
//  Instantáneas de las páginas de la web en GitHub Pages (sin DOM)
//  El build (tools/site/snapshot-paginas.mjs) deja en /d/ las mismas
//  lecturas que hacen Próximas, Vídeos, Resultados, Calendario y Fichajes al
//  abrirse; la página pinta con ellas mientras llegan los datos vivos, que las
//  sustituyen si cambian. Las lecturas compartidas por la página y el build viven aquí.
// ─────────────────────────────────────────────────────────────────
import {fetchAllRows,fetchAllRowsParallel,fetchByIds} from './paged-query.js';
import {roadWithResults} from './proximas-road.js';
import {PROFILE_PROBE_COLUMN} from '../stage/profile-availability.js';
import {SEASON,PREV_SEASON,SEASON_COLUMNS,PREV_SEASON_COLUMNS,RIDER_COLUMNS,RIDER_TABLES,TEAM_COUNTRY_COLUMNS,marketRiderIds,marketExtraTeamIds,marketSeasonTeamIds,attachRiders} from '../fichajes-html.js';

const readSnapshot=(url,options)=>fetch(url,options).then(response=>(response.ok?response.json():null))
  .then(snapshot=>(snapshot&&snapshot.v===1?snapshot:null)).catch(()=>null);

// Las que el VPS regenera (scripts/instantaneas/instantaneas.mjs): con las lecturas por el proxy de datos
// (SUPABASE_URL de js/config.js), se piden antes a él; las del build envejecen hasta 6 horas.
const LIVE_SNAPSHOTS=new Set(['resultados-carretera-es.json','resultados-carretera-en.json','temporada-cx.json','proximas-carretera.json','videos-carretera.json']);
const LIVE_SEASON=/^temporada-\d{4}\.json$/;
const LIVE_FICHAJES=/^fichajes-\d{4}\.json$/;
const LIVE_ORIGIN='https://datos.calendariociclismo.app';
const LIVE_TIMEOUT_MS=3000;

/**
 * Instantánea `<name>` con `v` 1, o null (sin archivo, sin red o de otro formato). Primero la del VPS, si la hay
 * para `name`; si falla, `/d/<name>` del build.
 */
export function fetchSnapshot(name) {
  const fromBuild=()=>readSnapshot(`/d/${name}`);
  const live=(LIVE_SNAPSHOTS.has(name)||LIVE_SEASON.test(name)||LIVE_FICHAJES.test(name))&&typeof SUPABASE_URL==='string'&&SUPABASE_URL.replace(/\/$/,'')===LIVE_ORIGIN;
  if (!live) return fromBuild();
  const signal=typeof AbortSignal.timeout==='function'?AbortSignal.timeout(LIVE_TIMEOUT_MS):undefined;
  return readSnapshot(`${LIVE_ORIGIN}/d/${name}`,{cache:'no-cache',signal}).then(snapshot=>snapshot||fromBuild());
}

// ── Próximas de carretera ────────────────────────────────────────
const ROAD_COLUMNS='id,name,nameEn,slug,slugEn,year,startDate,endDate,raceFormat,uciCategory,eventClass,gender,countryCode,colorHex,logoUrl,hideFlag,isCancelled,isGrandTour,startlistImportedAt,startlistProvisional';
const DAY_COLUMNS='id,slug,slugEn,dateKey,stageNumber,isRestDay,isCancelledDay,hasAssets,profileNotViewable,routeGpxUrl,tvStatus,finishLocation,finishLocationEn,estimatedFinishTimeUtc';

/** Clasificaciones propias de esas carreras (keepForWeb y rowCount > 0): la consulta de jornada.js y app.js, por lotes. */
async function loadRoadStages(client,raceIds) {
  // El icono «Resultados» es decoración: si falla la consulta, la página sigue sin él.
  try {
    return await fetchByIds(client,'race_uci_stages','raceId,raceDayId,stageNumber,rowCount','raceId',raceIds,q=>q.eq('keepForWeb',true).gt('rowCount',0));
  } catch {
    return [];
  }
}

/**
 * Pruebas de carretera de Próximas: de 5 días antes a 70 después de `todayKey`, con sus jornadas publicadas, más las
 * últimas terminadas antes (sin jornadas, salvo la de una prueba de un día) para que «Recientes» tenga de dónde
 * completar su mínimo con cualquier filtro. Mismo alcance que `ruta` de tools/publicacion/portada.sql.
 */
const ROAD_HISTORY_RACES=150;
export async function loadProximasRoadRows(client,todayKey) {
  const from=new Date(Date.parse(`${todayKey}T12:00:00Z`)-5*86400000).toISOString().slice(0,10);
  const to=new Date(Date.parse(`${todayKey}T12:00:00Z`)+70*86400000).toISOString().slice(0,10);
  const [{data,error},{data:older,error:olderError}]=await Promise.all([
    client.from('races').select(`${ROAD_COLUMNS},race_days(${DAY_COLUMNS},editorialStatus,race_day_videos(id))`)
      .gte('endDate',from).lte('startDate',to).order('startDate'),
    client.from('races').select(`${ROAD_COLUMNS},race_days(id,slug,slugEn,isRestDay,isCancelledDay,editorialStatus)`)
      .eq('isCancelled',false).lt('endDate',from).order('endDate',{ascending:false}).limit(ROAD_HISTORY_RACES),
  ]);
  if(error)throw new Error(error.message);
  // Sin las terminadas antes, Próximas sigue funcionando: solo le faltan para completar «Recientes».
  if(olderError)console.error('[proximas] anteriores',olderError.message);
  // El perfil «visible» y el GPX de cada jornada, sin bajar el perfil entero (el servidor lo calcula en el SQL publicado).
  // `hasVideos`: alguna jornada publicada tiene vídeos (race_day_videos, cualquier tipo).
  const recent=data.map(race=>{
    const published=(race.race_days||[]).filter(day=>day.editorialStatus==='published');
    return {...race,days:published.map(day=>({...day,hasProfile:!!day.hasAssets&&!day.profileNotViewable,hasRoute:!!day.routeGpxUrl})),
      hasVideos:published.some(day=>(day.race_day_videos||[]).length>0)};
  });
  const earlier=(olderError?[]:older).map(race=>({...race,days:race.raceFormat==='one_day'?(race.race_days||[]).filter(day=>day.editorialStatus==='published'):[]}));
  const rows=[...earlier.reverse(),...recent];
  // «Resultados» de cada prueba: alguna de sus jornadas publicadas tiene clasificaciones propias.
  return roadWithResults(rows,await loadRoadStages(client,rows.map(race=>race.id)));
}

// ── Calendario (Temporada) ───────────────────────────────────────
const SEASON_RACE_COLUMNS='id,name,nameEn,slug,slugEn,year,startDate,endDate,raceFormat,uciCategory,eventClass,gender,countryCode,colorHex,logoUrl,hideFlag,isCancelled,isNoClickable,websiteUrl';
// Lo que leen renderRaceRow y hasModalData; el modal pide la jornada completa.
const SEASON_DAY_COLUMNS=`id,raceId,dateKey,slug,slugEn,hasAssets,profileNotViewable,${PROFILE_PROBE_COLUMN},startLocation,distanceKm,primaryType,neutralStartTimeUtc,estimatedFinishTimeUtc,tvStatus,description,notes`;

// De los textos solo importa si existen (hasModalData): la copia local no los guarda.
const withoutTexts=day=>({...day,description:day.description?'1':null,notes:day.notes?'1':null});

/** Carreras, jornadas publicadas y grupos de desafío del año `year`. */
export async function fetchSeasonBundle(client,year) {
  const [races,days,groups]=await Promise.all([
    fetchAllRowsParallel(()=>client.from('races').select(SEASON_RACE_COLUMNS).eq('year',year).order('id')),
    fetchAllRowsParallel(()=>client.from('race_days').select(SEASON_DAY_COLUMNS)
      .eq('editorialStatus','published').gte('dateKey',`${year}-01-01`).lte('dateKey',`${year}-12-31`).order('id')),
    client.from('challenge_groups').select('*').then(({data,error})=>{
      if(error)throw error;
      return data||[];
    }),
  ]);
  return {races,days:days.map(withoutTexts),groups};
}

// ── Fichajes (mercado) ───────────────────────────────────────────
/**
 * Mercado de Fichajes de la temporada en curso: team_seasons de la temporada de
 * mercado y la anterior, movimientos de rider_transfers con su ficha, equipos
 * fuera de ambas temporadas y país de los equipos. Mismas lecturas que hacía
 * js/fichajes.js y que usa el generador de instantáneas.
 */
export async function fetchMarket(client) {
  const [seasons, prevSeasons, transfers] = await Promise.all([
    fetchAllRows(() => client.from('team_seasons')
      .select(SEASON_COLUMNS)
      .eq('year', SEASON).order('teamId'), 1000),
    fetchAllRowsParallel(() => client.from('team_seasons')
      .select(PREV_SEASON_COLUMNS)
      .eq('year', PREV_SEASON).order('teamId')),
    fetchAllRows(() => client.from('rider_transfers')
      .select('*')
      .eq('season', SEASON)
      .order('announcedAt', { ascending: false })
      .order('createdAt', { ascending: false })
      .order('id'), 1000),
  ]);

  // Fichas (nombre + bandera) en bulk por género, en trozos paralelos.
  const menIds   = marketRiderIds(transfers, 'male');
  const womenIds = marketRiderIds(transfers, 'female');
  const refIds = marketExtraTeamIds(seasons, prevSeasons, transfers);
  // País de cada equipo de la temporada (teams.countryCode) para las losetas y la
  // cabecera del equipo.
  const seasonTeamIds = marketSeasonTeamIds(seasons);
  const [men, women, extraTeams, teamCountries] = await Promise.all([
    menIds.length ? fetchByIds(client, RIDER_TABLES.male, RIDER_COLUMNS, 'id', menIds) : [],
    womenIds.length ? fetchByIds(client, RIDER_TABLES.female, RIDER_COLUMNS, 'id', womenIds) : [],
    refIds.length ? fetchByIds(client, 'teams', 'id, name', 'id', refIds) : [],
    seasonTeamIds.length ? fetchByIds(client, 'teams', TEAM_COUNTRY_COLUMNS, 'id', seasonTeamIds) : [],
  ]);
  attachRiders(transfers, men, women);
  return { seasons, prevSeasons, transfers, extraTeams, teamCountries };
}

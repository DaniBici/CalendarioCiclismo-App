// Datos de Equipos y Corredores (6.0): mercado de 2027, plantillas, fichas, trayectorias, victorias,
// pruebas disputadas, próximas pruebas y resultados por corredor, con las lecturas de
// supabase/migrations/20261220172739_equipos_corredores_lecturas.sql, …_equipos_anteriores_y_victorias.sql
// y …_trayectoria_hasta_contrato.sql. Solo lee.
//
// Los resultados de cada corredor (rider_season_results) son lo caro: unos 0,3 s por corredor
// y temporada. Se leen por tandas y se guardan en un archivo: un arranque solo vuelve a leer lo
// que ha cambiado (ResultadosCorredores).
import { existsSync, readFileSync } from 'node:fs';
import { leerPorFilas } from './datos.mjs';
import { DIVISIONES_EQUIPOS, RUTA_ALCANCE, TEMPORADA_EQUIPOS, teamSeasonSlug, teamSlugMaps } from '../../js/equipos-alcance.js';

export { TEMPORADA_EQUIPOS };
/** Ruta del índice de alcance en el árbol publicado (RUTA_ALCANCE sin la barra inicial). */
export const RUTA_ALCANCE_PUBLICADA = RUTA_ALCANCE.replace(/^\//, '');
/** Temporadas de la ficha: la de las plantillas y la anterior. */
export const ANIOS_EQUIPOS = [TEMPORADA_EQUIPOS, TEMPORADA_EQUIPOS - 1];
const TANDA = 20;

const FICHA = `id, "firstName", "lastName", nationality, "birthDate"::text as "birthDate", "birthPlace", "birthPlaceCountry",
  "heightCm", "weightKg", "photoUrl", "photoThumbUrl", "profileSource"`;

const agrupar = (filas, clave) => {
  const mapa = new Map();
  for (const fila of filas) (mapa.get(fila[clave]) || mapa.set(fila[clave], []).get(fila[clave])).push(fila);
  return mapa;
};
const sinClave = (filas, clave) => filas.map(({ [clave]: _, ...resto }) => resto);

/**
 * `leer` dentro de una transacción de solo lectura que se cierra al acabar. Nada de SET de sesión: por el
 * pooler de transacciones se quedaría en la conexión compartida (como servicio.mjs, publicarLoteCarreras).
 */
export async function enLectura(cliente, leer) {
  await cliente.query('begin read only');
  try {
    await cliente.query("set local timezone = 'UTC'");
    const resultado = await leer();
    await cliente.query('commit');
    return resultado;
  } catch (error) {
    await cliente.query('rollback').catch(() => {});
    throw error;
  }
}

/**
 * Todo menos los resultados por corredor. `equipos`: los de las cuatro divisiones, con su slug;
 * `plantillas`: teamId → filas de season_team_riders; `fichas`: riderId → ficha de riders_*.
 */
export async function leerBaseEquipos(cliente) {
  const mercado = await leerPorFilas(cliente, '../site/prerender-fichajes.sql', { claves: ['seasons', 'prevSeasons', 'teamCountries'] });
  const { teamIdToSlug, repeatedFemaleTeamIds } = teamSlugMaps(mercado.seasons);
  return enLectura(cliente, async () => {
    const { rows: temporada } = await cliente.query('select * from season_teams($1)', [TEMPORADA_EQUIPOS]);
    const equipos = temporada.filter(fila => DIVISIONES_EQUIPOS.includes(fila.category) && teamIdToSlug.has(fila.teamId))
      .map(fila => {
        const marketSlug = teamIdToSlug.get(fila.teamId);
        return {
          ...fila,
          marketSlug,
          slug: teamSeasonSlug(marketSlug, TEMPORADA_EQUIPOS),
          femeninoRepetido: repeatedFemaleTeamIds.has(fila.teamId),
        };
      });
    const ids = equipos.map(equipo => equipo.teamId);
    const { rows: afiliaciones } = await cliente.query(`select "teamId", "riderId", "riderGender", "firstName", "lastName", nationality,
        "birthDate"::text as "birthDate", "birthPlace", "birthPlaceCountry", "heightCm", "weightKg", "photoThumbUrl", "uciRank" from season_team_riders($1) where "teamId" = any($2::text[]) order by "teamId", "riderId"`,
    [TEMPORADA_EQUIPOS, ids]);
    const plantillas = agrupar(afiliaciones, 'teamId');
    // Un corredor con dos afiliaciones de la temporada (cambio a mitad): su ficha va con la última.
    const equipoDe = new Map();
    const { rows: vigencia } = await cliente.query(`select "riderId", "teamId", "dateFrom"::text as desde from season_team_riders($1)
        where "teamId" = any($2::text[]) order by "riderId", "dateFrom" nulls first`, [TEMPORADA_EQUIPOS, ids]);
    for (const fila of vigencia) equipoDe.set(fila.riderId, fila.teamId);

    const porGenero = agrupar(afiliaciones, 'riderGender');
    const fichas = new Map();
    for (const [genero, tabla] of [['male', 'riders_men'], ['female', 'riders_women']]) {
      const riders = [...new Set((porGenero.get(genero) || []).map(fila => fila.riderId))];
      if (!riders.length) continue;
      const { rows } = await cliente.query(`select ${FICHA} from ${tabla} where id = any($1::text[]) order by id`, [riders]);
      for (const fila of rows) fichas.set(fila.id, { ...fila, gender: genero });
    }

    const disputadas = {};
    for (const anio of ANIOS_EQUIPOS) {
      const { rows } = await cliente.query(`select e.id as "teamId", x.* from unnest($1::text[]) with ordinality e(id, n),
          lateral team_season_results(e.id, $2) x order by e.n`, [ids, anio]);
      disputadas[anio] = agrupar(rows, 'teamId');
    }
    const { rows: proximasEquipo } = await cliente.query(`select e.id as "teamId", x.* from unnest($1::text[]) with ordinality e(id, n),
        lateral team_upcoming_races(e.id) x order by e.n`, [ids]);
    const corredores = [...equipoDe.keys()].filter(id => fichas.has(id));
    const { rows: proximasCorredor } = await cliente.query(`select c.id as "riderId", x.* from unnest($1::text[]) with ordinality c(id, n),
        lateral rider_upcoming_races(c.id) x order by c.n`, [corredores]);
    // Sin ficha publicada (hasDays = false) pero con lista de inscritos, Calendario previsto enlaza a la lista;
    // en pruebas de un día con ficha publicada enlaza a su jornada.
    const proximasIds = [...new Set([...proximasEquipo, ...proximasCorredor].map(fila => fila.raceId).filter(Boolean))];
    const metaProximas = new Map();
    if (proximasIds.length) {
      const { rows } = await cliente.query(`select r.id, r."startlistImportedAt", r."isCancelled", r."raceFormat",
          d.id as "firstDayId", d.slug as "firstDaySlug", d."slugEn" as "firstDaySlugEn"
          from races r
          left join lateral (
            select id, slug, "slugEn"
              from race_days
             where "raceId" = r.id and "isRestDay" is not true
             order by "dateKey", "stageNumber" nulls first
             limit 1
          ) d on true
          where r.id = any($1::text[])`, [proximasIds]);
      for (const fila of rows) metaProximas.set(fila.id, fila);
    }
    const enriquecerProxima = fila => {
      const meta = metaProximas.get(fila.raceId);
      if (!meta) return fila;
      const firstDay = meta.firstDayId ? { id: meta.firstDayId, slug: meta.firstDaySlug || null, slugEn: meta.firstDaySlugEn || null } : null;
      return { ...fila, hasDays: Boolean(meta.firstDayId), raceFormat: meta.raceFormat || null, firstDay, startlistImportedAt: meta.startlistImportedAt || null, isCancelled: Boolean(meta.isCancelled) };
    };
    const { rows: [{ trayectorias }] } = await cliente.query('select season_rider_careers($1) as trayectorias', [TEMPORADA_EQUIPOS]);
    const { rows: victorias } = await cliente.query('select * from season_wins($1) where "teamId" = any($2::text[]) or "riderId" = any($3::text[])', [TEMPORADA_EQUIPOS, ids, corredores]);
    const { rows: disenos } = await cliente.query('select key, spec from champion_jersey_designs order by key');

    // Fichas de corredor de ciclocross (Opción B, temporada vigente con carreras publicadas).
    const { rows: [cxTemporadaRow] } = await cliente.query(
      `select max("seasonKey") as sk from cx_races where "editorialStatus" = 'published'`
    );
    const cxTemporada = cxTemporadaRow?.sk || '2026-27';
    const { rows: cxFichasLista } = await cliente.query(
      `select r."riderId" as id, r.gender, r."firstName", r."lastName", r.nationality,
              r."birthDate"::text as "birthDate", r."birthDatePrecision",
              r."birthPlace", r."birthPlaceCountry", r."heightCm", r."weightKg",
              r."photoUrl", r."photoThumbUrl", r."photoSeason", r."photoCredit",
              r."teamId", r."teamName", r."teamCategory", r."roadRiderId", r."hasRoadPage",
              t."badgeTorsoSides", t."badgeTorsoCenter", t."badgeShorts"
         from cx_season_riders($1) r
         left join cx_teams t on t.id = r."teamId"`,
      [cxTemporada]
    );
    const cxFichas = new Map(cxFichasLista.map(fila => [fila.id, fila]));
    const cxCorredores = cxFichasLista.map(fila => fila.id);
    const cxPorRoadId = new Map();
    for (const fila of cxFichasLista) {
      if (fila.roadRiderId && fila.hasRoadPage) cxPorRoadId.set(fila.roadRiderId, fila.id);
    }
    let cxResultados = new Map();
    let cxProximas = new Map();
    let cxGenerales = new Map();
    if (cxCorredores.length) {
      const { rows: rCx } = await cliente.query(
        `select c.id as "riderId", x."raceId", x.slug, x."slugEn", x.name, x."nameEn",
                x."dateKey"::text as "dateKey", x."endDateKey"::text as "endDateKey",
                x.class, x.category, x."countryCode", x."logoUrl", x."colorHex",
                x."tournamentId", x."tournamentName", x."tournamentNameEn", x."tournamentSlug",
                x.rank, x."rankText", x."rankTie", x.irm, x."timeText", x."gapText",
                x."timeSeconds", x.points, x."bonusPoints", x."bonusSeconds", x."teamName", x."resultsStatus"
           from unnest($1::text[]) with ordinality c(id, n),
           lateral cx_rider_season_results(c.id, $2) x
           order by c.n, x."dateKey" desc, x.name`,
        [cxCorredores, cxTemporada]
      );
      const { rows: pCx } = await cliente.query(
        `select c.id as "riderId", x."raceId", x.slug, x."slugEn", x.name, x."nameEn",
                x."dateKey"::text as "dateKey", x."endDateKey"::text as "endDateKey",
                x.class, x.category, x."countryCode", x."logoUrl", x."colorHex",
                x."tournamentId", x."tournamentName", x."tournamentNameEn", x."tournamentSlug", x.bib
           from unnest($1::text[]) with ordinality c(id, n),
           lateral cx_rider_upcoming_races(c.id) x
           order by c.n, x."dateKey" asc, x.name`,
        [cxCorredores]
      );
      const { rows: gCx } = await cliente.query(
        `select c.id as "riderId", x.*
           from unnest($1::text[]) with ordinality c(id, n),
           lateral cx_rider_tournament_standings(c.id, $2) x
           order by c.n`,
        [cxCorredores, cxTemporada]
      );
      cxResultados = agrupar(rCx, 'riderId');
      cxProximas = agrupar(pCx, 'riderId');
      cxGenerales = agrupar(gCx, 'riderId');
    }

    return {
      mercado, equipos, plantillas, fichas, equipoDe, corredores,
      disputadas,
      proximasEquipo: agrupar(proximasEquipo.map(enriquecerProxima), 'teamId'),
      proximasCorredor: agrupar(proximasCorredor.map(enriquecerProxima), 'riderId'),
      trayectorias: trayectorias || {},
      victoriasEquipo: agrupar(victorias, 'teamId'),
      victoriasCorredor: agrupar(victorias, 'riderId'),
      disenos,
      cxTemporada, cxFichas, cxCorredores, cxPorRoadId, cxResultados, cxProximas, cxGenerales,
    };
  });
}

/**
 * Resultados por corredor y temporada, con archivo propio (`archivo`, opcional). `leer(cliente, ids, anio)`
 * lee por tandas y cede entre una y otra (`ceder`, para que el servicio atienda lo demás).
 */
export class ResultadosCorredores {
  constructor(archivo = null) {
    this.archivo = archivo;
    this.porAnio = new Map(ANIOS_EQUIPOS.map(anio => [anio, new Map()]));
    if (archivo && existsSync(archivo)) {
      try {
        const guardado = JSON.parse(readFileSync(archivo, 'utf8'));
        for (const anio of ANIOS_EQUIPOS) for (const [id, filas] of Object.entries(guardado[anio] || {})) this.porAnio.get(anio).set(id, filas);
      } catch { /* archivo a medias: se vuelve a leer todo */ }
    }
  }

  tiene(id) {
    return ANIOS_EQUIPOS.every(anio => this.porAnio.get(anio).has(id));
  }

  de(id) {
    return Object.fromEntries(ANIOS_EQUIPOS.map(anio => [anio, this.porAnio.get(anio).get(id) || []]));
  }

  async leer(cliente, ids, { anios = ANIOS_EQUIPOS, ceder = null, tanda = TANDA } = {}) {
    for (const anio of anios) {
      for (let at = 0; at < ids.length; at += tanda) {
        const parte = ids.slice(at, at + tanda);
        const { rows } = await enLectura(cliente, () => cliente.query(`select c.id as "riderId", x.* from unnest($1::text[]) with ordinality c(id, n),
            lateral rider_season_results(c.id, $2) x order by c.n, x."startDate" desc`, [parte, anio]));
        const filas = agrupar(rows, 'riderId');
        for (const id of parte) this.porAnio.get(anio).set(id, sinClave(filas.get(id) || [], 'riderId'));
        if (ceder) await ceder();
      }
    }
  }

  /** Solo los corredores `vigentes` (el resto se olvida). */
  podar(vigentes) {
    for (const mapa of this.porAnio.values()) for (const id of [...mapa.keys()]) if (!vigentes.has(id)) mapa.delete(id);
  }

  serializar() {
    return JSON.stringify(Object.fromEntries([...this.porAnio].map(([anio, mapa]) => [anio, Object.fromEntries(mapa)])));
  }
}

/** Índice de alcance publicado en /equipos/alcance.json (js/equipos-alcance.js). */
export function indiceAlcance(base) {
  return {
    season: TEMPORADA_EQUIPOS,
    teams: base.equipos.map(({ teamId, slug, name, category, gender }) => ({ teamId, slug, name, category, gender })),
    riders: [...base.corredores].sort(),
    cxSeason: base.cxTemporada || null,
    cxRiders: [...(base.cxCorredores || [])].sort(),
  };
}

/**
 * Entradas de la familia `equipos` (publicador.mjs): portada, una por equipo y una por corredor. Cada equipo lleva
 * su temporada de mercado y la anterior (`colores`), de las que el proceso de pintado saca sus colores como el
 * mercado (teamColors de js/fichajes-html.js). `solo`: { equipos: Set, corredores: Set } para pintar solo esas
 * fichas (la portada siempre va).
 */
export function entradasEquipos(base, resultados, { solo = null } = {}) {
  const temporada = new Map(base.mercado.seasons.map(fila => [fila.teamId, fila]));
  const anterior = new Map(base.mercado.prevSeasons.map(fila => [fila.teamId, fila]));
  const equipos = new Map(base.equipos.map(fila => [fila.teamId, {
    ...fila, colores: { season: temporada.get(fila.teamId) || null, prev: anterior.get(fila.teamId) || null },
  }]));
  const conFicha = new Set(base.corredores);
  const maillots = Object.fromEntries(base.equipos.filter(fila => fila.jerseyUrl).map(fila => [fila.teamId, fila.jerseyUrl]));
  const salida = [{ familia: 'equipos', slug: 'portada', tipo: 'portada', mercado: base.mercado, equipos: base.equipos.map(fila => fila.teamId), maillots }];
  for (const equipo of equipos.values()) {
    if (solo && !solo.equipos.has(equipo.teamId)) continue;
    salida.push({
      familia: 'equipos', slug: `equipo/${equipo.slug}`, tipo: 'equipo', equipo,
      plantilla: (base.plantillas.get(equipo.teamId) || []).map(fila => {
        const ficha = base.fichas.get(fila.riderId);
        return {
          ...(ficha ? {
            birthPlace: ficha.birthPlace,
            birthPlaceCountry: ficha.birthPlaceCountry,
            heightCm: ficha.heightCm,
            weightKg: ficha.weightKg,
            photoUrl: ficha.photoUrl,
          } : {}),
          ...fila,
          ficha: conFicha.has(fila.riderId),
        };
      }),
      proximas: sinClave(base.proximasEquipo.get(equipo.teamId) || [], 'teamId').map(fila => ({
        ...fila,
        riders: Array.isArray(fila.riders) ? fila.riders.map(r => ({ ...r, ficha: Boolean(r.riderId && conFicha.has(r.riderId)) })) : [],
      })),
      victorias: base.victoriasEquipo.get(equipo.teamId) || [],
      disputadas: Object.fromEntries(ANIOS_EQUIPOS.map(anio => [anio, sinClave(base.disputadas[anio].get(equipo.teamId) || [], 'teamId')])),
    });
  }
  const claves = new Map(base.disenos.map(fila => [fila.key, fila]));
  for (const id of base.corredores) {
    if (solo && !solo.corredores.has(id)) continue;
    const ficha = base.fichas.get(id);
    const equipo = equipos.get(base.equipoDe.get(id));
    if (!ficha || !equipo) continue;
    const propios = resultados.de(id);
    // Diseños de campeón que usa la ficha: los de sus maillots y su variante femenina.
    const usados = new Set();
    const anotar = jersey => {
      if (jersey?.jerseyKind === 'champion' && jersey.designKey) usados.add(jersey.designKey).add(`${jersey.designKey}:female`);
    };
    for (const filas of Object.values(propios)) {
      for (const fila of filas) {
        anotar(fila.jersey);
        for (const clase of fila.classifications || []) anotar(clase.jersey);
        for (const etapa of fila.stages || []) anotar(etapa.jersey);
      }
    }
    salida.push({
      familia: 'equipos', slug: `corredor/${id}`, tipo: 'corredor', ficha, equipo, resultados: propios,
      proximas: sinClave(base.proximasCorredor.get(id) || [], 'riderId'),
      trayectoria: (base.trayectorias[id] || []).map(({ teamName, yearFrom, yearTo = null, isTrainee = false, teamId }) => ({ teamName, yearFrom, yearTo, isTrainee, slug: equipos.get(teamId)?.slug || null })),
      victorias: base.victoriasCorredor.get(id) || [],
      disenos: [...usados].filter(clave => claves.has(clave)).map(clave => claves.get(clave)),
      cxRiderId: base.cxPorRoadId?.get(id) || null,
    });
  }
  for (const id of base.cxCorredores || []) {
    if (solo && !solo.cxCorredores?.has(id)) continue;
    const ficha = base.cxFichas?.get(id);
    if (!ficha) continue;
    salida.push({
      familia: 'equipos',
      slug: `cx-corredor/${id}`,
      tipo: 'corredor-cx',
      seasonKey: base.cxTemporada,
      ficha,
      resultados: sinClave(base.cxResultados?.get(id) || [], 'riderId'),
      proximas: sinClave(base.cxProximas?.get(id) || [], 'riderId'),
      generales: sinClave(base.cxGenerales?.get(id) || [], 'riderId'),
    });
  }
  return salida;
}

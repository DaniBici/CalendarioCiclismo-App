// ─────────────────────────────────────────────────────────────────
//  i18n — Sistema de internacionalización para calendariociclismo.app
//  Idiomas: es (default), en
//  Detecta idioma desde: ruta /en/*, host EN_DOMAIN (config.js), o
//  localStorage cc_lang.
// ─────────────────────────────────────────────────────────────────

// ── Diccionario ES (fuente de verdad) ────────────────────────────
const LOCALES = {
  es: {
    next: {
      title: "Próximas carreras de ciclocross",
      week: "Esta semana",
      nextEvent: "Próxima cita",
      later: "Más adelante",
      recent: "Recientes",
      today: "Hoy",
      tomorrow: "Mañana",
      inDays: "En {n} días",
      inDay: "En 1 día",
      underway: "En marcha",
      agoDays: "Hace {n} días",
      agoDay: "Hace 1 día",
      and: "y",
      categories: "{n} categorías",
      category: "1 categoría",
      nationalMore: "{n} pruebas nacionales más",
      nationalOne: "1 prueba nacional más",
      seeDayInToday: "Ver todas en Hoy",
      calendar: "Calendario",
      fullCalendar: "Calendario completo",
      allResults: "Todos los resultados",
      empty: "No hay carreras programadas en los próximos días.",
      titleRoad: "Próximas carreras de carretera",
      stage: "1 etapa",
      stages: "{n} etapas",
      roadMoreOne: "1 prueba más",
      roadMore: "{n} pruebas más",
      mat: { list: "Dorsales", schedule: "Horarios", guide: "Libro de ruta", map: "Mapa", tv: "TV", results: "Resultados", entries: "Inscritos", bibs: "Dorsales", route: "Recorrido", profile: "Perfil", profiles: "Perfiles" },
    },
    cx: {
      "title": "Ciclocross",
      "metaTitle": "Ciclocross - Calendario Ciclismo",
      "metaDescription": "Calendario de ciclocross UCI 2026-27: horarios por categoría, dorsales, resultados y clasificaciones de la Copa del Mundo, Superprestige, X2O y Copa de España.",
      "season": "Temporada",
      "filter": { "big": "Big", "uci": "UCI", "national": "Nacional" },
      "noRaces": "No hay carreras programadas",
      "categories": "Categorías",
      "programme": "Programa",
      "schedule": "Horarios",
      "result": "Resultado",
      "round": "{n}/{total}",
      "roundAria": "Prueba {n} de {total}",
      "loading": "Cargando ciclocross",
      "estimatedFinished": "Final estimado alcanzado",
      "pendingShort": "Pendiente",
      "phFuture": "Por ahora sin información extra",
      "phNoInfo": "Sin información extra",
      "scheduled": "Manga prevista",
      "estimatedEnd": "Final estimado: {time}",
      "loadError": "No se pudo cargar el calendario.",
      "back": "Agenda de ciclocross",
      "bibShort": "Dor.",
      "rider": "Corredor",
      "riderFemale": "Corredora",
      "team": "Equipo",
      "time": "Tiempo",
      "bonuses": "Bonificaciones",
      "bonus": "Bonif.",
      "totalTime": "Tiempo total",
      "points": "Puntos",
      "lapOne": "-1 vuelta",
      "laps": "-{n} vueltas",
      "lapped": "vuelta perdida",
      "startlist": "Dorsales",
      "noStartlist": "Dorsales pendientes.",
      "noResults": "Resultados pendientes.",
      "noStandings": "Clasificación general pendiente.",
      "noCategories": "Programa de categorías pendiente.",
      "noRules": "Reglamento de categoría pendiente de verificar.",
      "retry": "Reintentar",
      "notFound": "Carrera de ciclocross no encontrada.",
      "tv": "TV y streaming",
      "revive": "Revive",
      "videos": "Vídeos",
      "summary": "Resumen",
      "fullRace": "Carrera completa {category}",
      "fullBroadcast": "Retransmisión completa",
      "noVideos": "Vídeos pendientes.",
      "standings": "Clasificación general",
      "general": "General",
      "races": "Carreras",
      "roundList": "Pruebas",
      "raceCount": "{n} pruebas",
      "raceCountOne": "1 prueba",
      "droppedResult": "Resultado descartado",
      "moreRounds": "Más rondas",
      "official": "Resultados oficiales",
      "provisional": "Resultados provisionales",
      "raceDescription": "Horarios, dorsales, TV, resultados y vídeos de {name} ({class}, {date})",
      "category": {
        "ME": "Elite masculina",
        "WE": "Elite femenina",
        "MU": "Sub23 masculina",
        "WU": "Sub23 femenina",
        "MJ": "Júnior masculina",
        "WJ": "Júnior femenina"
      },
      "regions": {
        "ALL": "Todo el mundo",
        "ES": "España",
        "EUROPA": "Europa",
        "PT": "Portugal",
        "FR": "Francia",
        "BE": "Bélgica",
        "NL": "Países Bajos",
        "IT": "Italia",
        "DE_AT_CH": "Alemania, Austria y Suiza",
        "UK_IE": "Reino Unido e Irlanda",
        "SCANDI": "Escandinavia",
        "EE": "Europa del Este",
        "LATAM": "Latinoamérica",
        "NORTEAM": "Norteamérica",
        "ASIAPAC": "Asia y Pacífico",
        "AFRICA": "África",
        "MENA": "Oriente Medio y norte de África"
      }
    },
    nav: {
      today: 'Hoy', month: 'Mes', apps: 'Apps', about: 'Sobre',
      search: 'Buscar',
      subscribe: 'Suscribirse', privacy: 'Privacidad',
    },
    cal: {
      noRaces: 'Sin carreras',
    },
    transfers: {
      title: 'Fichajes',
      heading: 'Mercado de Fichajes {season}',
      feedTitle: 'Últimas confirmaciones',
      feedSignings: 'Fichajes',
      midSeason: 'M. temporada',
      feedRenewals: 'Renovaciones',
      feedEmpty: 'Todavía no hay movimientos confirmados.',
      retires: 'se retira',
      retired: 'Se retira',
      until: '{year}',
      rumor: 'Rumor',
      doubt: 'Duda',
      teamDoubt: 'En duda',
      divNameWT: 'UCI WorldTeam',
      divNamePT: 'UCI ProTeam',
      divNameWWT: "UCI Women's WorldTeam",
      divNamePRW: "UCI Women's ProTeam",
      teamDoubtNotice: 'La continuidad del equipo en {season} no está confirmada.',
      teamsTitle: 'Equipos {season}',
      teamsEmpty: 'Sin equipos en esta división.',
      back: 'Todos los equipos',
      doubtful: 'En duda',
      contractEnds: 'Terminan contrato',
      arrivals: 'Llegan',
      departures: 'Se marchan',
      doubtfulEmpty: 'Sin corredores en duda por ahora.',
      contractEndsEmpty: 'Sin finales de contrato anunciados por ahora.',
      arrivalsEmpty: 'Sin llegadas anunciadas por ahora.',
      departuresEmpty: 'Sin salidas anunciadas por ahora.',
      teamEmpty: 'Sin movimientos anunciados por ahora.',
      unknownTeam: 'Por confirmar',
      loading: 'Cargando mercado de fichajes',
      loadError: 'No se pudo cargar el mercado de fichajes.',
      filtersTitle: 'Filtros',
      filterGender: 'Categoría',
      genderMale: 'Masculino',
      genderFemale: 'Femenino',
      filterDivision: 'División',
      divWorld: 'WorldTeam',
      divPro: 'ProTeam',
      clearFilters: 'Limpiar filtros',
      squad: 'Plantilla {season}',
      squadCount_one: '{n} ciclista confirmado',
      squadCount_other: '{n} ciclistas confirmados',
      squadCountFemale_one: '{n} ciclista confirmada',
      squadCountFemale_other: '{n} ciclistas confirmadas',
      arrivalCue: 'Llega',
      squadOrderAlpha: 'Ordenar alfabéticamente',
      squadOrderContract: 'Ordenar por año de contrato',
      legendContract: 'Fin de contrato',
      legendOrLater: '{year} o más',
      legendArrival: 'Tono más intenso: fichaje para la nueva temporada',
    },
    stage: {
      prologue: 'Prólogo', prologueShort: 'Pról', stage: 'Etapa', stageShort: 'E',
      restDay: 'Descanso', cancelled: 'Cancelada',
      // Las usa competicion.js; existían solo en i18n/en.json → en ES el badge
      // imprimía la clave cruda ("stage.stageCancelledBadge").
      stageCancelledBadge: 'Cancelada', stageCancelledTooltip: 'Etapa cancelada',
      noExtraInfoSoon: 'Por ahora sin información extra', noExtraInfo: 'Sin información extra',
      noStages: 'Etapas aún no publicadas', noRaces: 'Carreras aún no publicadas',
      previous: 'Etapa anterior', next: 'Etapa siguiente',
      viewAll: 'Ver todas las etapas', summary: 'Resumen',
      gcRow: 'Clasificación general final',
      // Migas de pan, pestaña «Información» y enlaces laterales (js/shared.js).
      info: 'Información', raceSheet: 'Ficha de la carrera', classificationsTab: 'Clasificaciones',
      pickStage: 'Elegir etapa',
      oneDay: 'Clásica', stageTour: 'Vuelta por etapas',
      route: 'Recorrido', distanceAndType: 'Distancia y tipo',
      schedule: 'Horario', yourTimezone: 'Tu zona horaria', madridTimezone: 'España peninsular',
      noData: 'Sin datos', noSchedule: 'Sin horarios',
      weather: {
        title: 'Tiempo', mapLink: 'Mapa del tiempo', source: 'Datos de MET Norway',
        srStart: 'Salida',
        sr: '{where}: {cond}, {temp} grados, viento del {dir} de {speed} km/h',
        srApprox: '{where}: {cond}, unos {temp} grados, viento del {dir} de unos {speed} km/h',
        cond: { clear: 'despejado', fair: 'poco nuboso', partly: 'intervalos nubosos', cloudy: 'nublado', fog: 'niebla', drizzle: 'llovizna', rain: 'lluvia', heavyRain: 'lluvia fuerte', showers: 'chubascos', sleet: 'aguanieve', snow: 'nieve', thunder: 'tormenta' },
        dirShort: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'],
        dir: ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'],
      },
      results: 'Resultados',
      viewResults: 'Ver clasificaciones',
      sameTime: 'm.t.',
      alsoOn: 'También en',
      previousResults: 'Así está la carrera',
      descriptionRace: 'Descripción de la carrera', descriptionStage: 'Info de la etapa',
      bonuses: 'Bonificaciones', notes: 'Notas',
      websiteLabel: 'Web oficial', startlistLabel: 'Dorsales', startlistLabelFemale: 'Dorsales', startlistProvisional: 'Lista provisional',
      bibSearch: 'Busca dorsal',
      stagesCount_one: '{n} etapa', stagesCount_other: '{n} etapas',
      racesCount_one: '{n} carrera', racesCount_other: '{n} carreras',
      addToCalendar: 'Añadir al calendario',
      watch: 'Ver',
      startFirstRider: 'Salida 1º corredor', startFirstRiderF: 'Salida 1ª corredora',
      startFirstTeam: 'Salida 1º equipo', neutralStart: 'Salida neutralizada',
      finishLastRider: 'Meta último corredor', finishLastRiderF: 'Meta última corredora',
      finishLastTeam: 'Meta último equipo', estimatedFinish: 'Llegada prevista',
      guide: {
        open: 'Ver horarios de paso', title: 'Horarios de paso',
        estimatedNote: 'Las horas con * son estimaciones; el resto provienen del rutómetro.',
        start: 'Salida', finish: 'Llegada',
        climbFoot: 'Pie de {name}', climbFootGeneric: 'Pie de puerto',
        summit: 'Cima', kmToGo: 'a {km} km', atFinish: 'Meta',
        intermediate_sprint: 'Sprint intermedio', bonus_sprint: 'Sprint bonificación',
        intermediate_split: 'Punto intermedio', cobblestone: 'Pavé',
        sterrato: 'Sterrato', town: 'Localidad',
      },
      climb: {
        profile: 'Perfil', data: 'Datos del puerto', hint: 'Toca el perfil para ver km, pendiente y altitud',
        close: 'Cerrar', special: 'Categoría especial', category: 'Categoría {n}',
        slider: 'Recorrer el perfil del puerto',
        class0: 'Menos del 3 %', class1: 'Del 3 al 6 %', class2: 'Del 6 al 9 %', class3: 'Del 9 al 12 %', class4: 'Más del 12 %',
        length: 'Longitud', average: 'Pendiente media', gain: 'Desnivel', summit: 'Cima', max: 'Máxima en 1 km', raceKm: 'Km de carrera',
      },
    },
    types: {
      flat: 'Llana', rolling: 'Sinuosa', cotas: 'Cotas',
      medium_mountain: 'Media montaña', high_mountain: 'Alta montaña',
      cobbles: 'Adoquines', sterrato: 'Sterrato', itt: 'CRI', ttt: 'CRE',
      summit_finish: 'Final en alto', uphill_finish: 'Final en repecho',
      chrono_climb: 'Cronoescalada', monopuerto: 'Monopuerto', ribinou: 'Ribinou',
    },
    tv: {
      title: 'Televisión', reviveRace: 'Revive', reviveStage: 'Revive', reviveRaceTitle: 'Revive la carrera', reviveStageTitle: 'Revive la etapa',
      localTimezone: 'Horarios en tu hora local ({tz})', madridLabel: 'Madrid: {time}',
      noInfo: 'Sin información de TV', noBroadcast: 'No hay televisión', noTvRegion: 'No hay TV en tu región', fullStage: 'Íntegra', live: 'En directo',
      filterAll: 'Todas', filterMine: 'Mi región',
      status: { pending: 'Sin confirmar', none: 'Sin TV', unavailable_es: 'No TV España' },
    },
    videos: {
      title: 'Vídeos', stageBroadcast: 'Emisión de la etapa', raceBroadcast: 'Emisión de la carrera',
      full: 'Completa', broadcast: 'Emisión', menu: 'Vídeos o emisión completa',
      pageTitle: 'Vídeos de ciclismo', goStage: 'Ir a la etapa', goRace: 'Ir a la carrera', goCx: 'Ir a la prueba',
    },
    assets: {
      startOrder: 'Orden de salida', technicalGuide: 'Libro de ruta', roadbook: 'Rutómetro', profile: 'Perfil',
      profileOfficial: 'Perfil oficial', profileInteractive: 'Perfil interactivo',
      ports: 'Puertos', pave: 'Pavé', sterrato: 'Sterrato', ribinou: 'Ribinou',
      map: 'Mapa', mapOfficial: 'Mapa', mapInteractive: 'Mapa 3D',
      live_text: 'Live texto', general: 'General', classifications: 'Clasificaciones',
    },
    months: {
      short: ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],
      long: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'],
      all: 'Todos',
    },
    days: { short: ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'], abbr: ['dom.','lun.','mar.','mié.','jue.','vie.','sáb.'], singular: 'día', plural: 'días' },
    terrain: { cobblestone: 'Pavé', sterrato: 'Sterrato', ribinou: 'Ribinou' },
    filter: {
      title: 'Filtros', clear: 'Limpiar filtros',
      tipTitle: 'Filtros', tipNext: 'Siguiente', tipDone: 'Entendido', tipSortTitle: 'Ordenar',
      tipSort: 'Organiza las carreras que has elegido por categoría, por hora de final o por hora de TV (las que la tengan). También se queda guardado.',
      tipRoad: 'Elige si quieres ver las pruebas masculinas o femeninas del WorldTour, el resto de pruebas profesionales (ProSeries, .1), los Campeonatos (Mundiales, Continentales y Nacionales) o las carreras .2. Puedes mezclarlas y lo que elijas se guarda.',
      tipCx: 'Elige si quieres ver los grandes torneos (Big), el resto de pruebas UCI o las pruebas Nacionales españolas. Puedes mezclarlas y lo que elijas se guarda.',
      tipResults: 'Los filtros que apliques en las secciones Hoy o Calendario se trasladan a Resultados. Así solo ves las clasificaciones que te interesan.',
      resultsEmpty: 'No hay resultados con estos filtros en este periodo.',
      worldtour: 'WorldTour', professional: 'Profesional', championships: 'Campeonatos', male: 'Masculino', female: 'Femenino',
      pinDefault: 'Fijar «{cat}» como predeterminada', unpinDefault: 'Quitar «{cat}» como predeterminada',
    },
    sort: { label: 'Ordenar', level: 'Nivel', category: 'Cat. UCI', tvtime: 'Hora TV', finishtime: 'Hora de meta' },
    search: {
      placeholder: 'Buscar carreras…', noResults: 'Sin resultados', loading: 'Cargando datos',
      error: 'Error al cargar los datos', inDescription: 'En descripción',
      start: 'Salida', finish: 'Meta', startAndFinish: 'Salida y meta',
    },
    startlist: {
      loading: 'Cargando inscritos', notFound: 'No se encontró la carrera solicitada.',
      empty: 'No hay lista de inscritos disponible para esta carrera.',
      label: 'Dorsales', labelFemale: 'Dorsales', provisional: 'Lista provisional',
      provisionalNote: ' (provisional, sujeta a cambios)',
      downloadPdf: 'Descargar PDF', generatingPdf: 'Generando…',
      // Nota de la lista (js/startlist/level.js).
      levelTooltip: 'Nivel de la carrera calculado con el ránking UCI de los inscritos',
      levelTooltipFemale: 'Nivel de la carrera calculado con el ránking UCI de las inscritas',
      levelAria: 'Nivel {grade}, {score} puntos',
      // Motivo de abandono en el tooltip del corredor (lista con resultados in-house).
      // Busca dorsal de la tarjeta de Hoy (js/bib-search.js).
      bibHint: 'Escribe el número que ves en pantalla.', bibNone: 'Sin corredor con el dorsal {n}.',
      bibMates: 'Compañeros', bibMatesFemale: 'Compañeras', bibFullList: 'Lista completa',
      bibNumber: 'Número de dorsal', bibError: 'No se han podido cargar los dorsales.',
      dnfReasonStage: '{label} · etapa {n}',
      dnfReasonPrologue: '{label} · prólogo',
      dnfReason: '{label}',
      // Distintivos junto al nombre (js/inscritos-html.js).
      markYouthLetter: 'J', markYouth: 'Opta a la clasificación de jóvenes',
      markWorldTeam: 'Corredor del equipo WorldTour', markWorldTeamFemale: 'Corredora del equipo WorldTour',
      markDevelopment: 'Corredor del equipo de desarrollo', markDevelopmentFemale: 'Corredora del equipo de desarrollo',
      markProTeam: 'Corredor del equipo ProTeam', markProTeamFemale: 'Corredora del equipo ProTeam',
      markTrainee: 'Stagiaire: corredor a prueba en el equipo', markTraineeFemale: 'Stagiaire: corredora a prueba en el equipo',
      // Leyenda del PDF (js/inscritos-pdf.js).
      markYouthShort: 'Jóvenes', markWorldTeamShort: 'WorldTour', markProTeamShort: 'ProTeam',
      markDevelopmentShort: 'Desarrollo', markTraineeShort: 'Stagiaire',
    },
    results: {
      chip: 'Resultados', feedTitle: 'Últimos resultados', chipBack: 'Calendario',
    },
    race: {
      cancelled: 'Carrera cancelada', stageCancelled: 'Etapa cancelada',
      unknown: 'Carrera desconocida', error: 'Error al cargar la carrera',
      errorCompetition: 'Error al cargar la competición', errorChallenge: 'Error al cargar el challenge',
      viewFull: 'Ver carrera completa',
    },
    loading: {
      stages: 'Cargando jornadas', month: 'Cargando calendario de mes',
      season: 'Cargando temporada', data: 'Cargando datos',
    },
    today: {
      heading: 'Hoy', todayBtn: 'Hoy', yesterday: 'Ayer', tomorrow: 'Mañana',
      races_one: '{n} carrera', races_other: '{n} carreras',
      noRaces: 'No hay carreras programadas para este día',
      noRacesFilter: 'No hay carreras con este filtro para el día seleccionado',
      nextDay: 'Ir al próximo día con carreras →',
      prevDayLabel: 'Día anterior',
      nextDayLabel: 'Día siguiente',
      racesFor: '{n}, {date}',
      discipline: 'Disciplina',
      cyclocross: 'Ciclocross', cyclocrossShort: 'CX',
      road: 'Carretera', roadShort: 'Ruta',
    },
    ical: {
      title: 'Suscripción al calendario',
      closeLabel: 'Cerrar',
      thisStageSection: 'Esta jornada',
      onlyThisStage: 'Solo esta jornada',
      orSubscribeSeason: 'o suscríbete a toda la temporada',
      season: 'Temporada',
      copyLabel: 'Copiar URL',
      subscribeLabel: 'Suscribirse',
      thisStageDefault: 'Esta jornada',
      feeds: {
        todo: 'Todo', todoDesc: 'Todas las categorías, ambos géneros',
        pro: 'Pro', proDesc: 'Todas las categorías hasta .1',
        wt: 'WorldTour', wtDesc: 'UCI WorldTour masculino (1.UWT / 2.UWT)',
        wwt: 'WWT', wwtDesc: 'UCI WorldTour femenino (1.WWT / 2.WWT)',
        masc: 'Masculino', mascDesc: 'Todas las pruebas masculinas hasta .1',
        fem: 'Femenino', femDesc: 'Todas las pruebas femeninas hasta .1 y también .2 europeas',
      },
    },
    season: { countryPlaceholder: 'Países', monthEmpty: 'Sin carreras este mes.' },
    footer: { credits: 'Ideado y editado por' },
    seo: {
      siteName: 'Calendario Ciclismo App',
      defaultTitle: 'Calendario Ciclismo App',
      defaultDesc: 'Todas las carreras ciclistas profesionales, con horario, recorrido, perfil y cómo ver por TV y online streaming.',
    },
    locale: { code: 'es-ES', lang: 'es' },
    profile: {
      notFound: 'Perfil no encontrado.',
      notAvailable: 'Perfil no disponible.',
      noElevation: 'Sin datos de elevación GPX para esta jornada.',
      bonusSprint: 'Bonificación',
      intSprint: 'Sprint Int.',
      distance: 'Distancia',
      startMadrid: 'Salida, Madrid: {time}',
      finishMadrid: 'Llegada, Madrid: {time}',
      seoDesc: 'Perfil de elevación de {title}: {n} puertos, {s} sprints.',
      seoDescNoAnnot: 'Perfil de elevación de {title}: recorrido, distancia y horarios.',
      pageTitle: 'Perfil',
      backToStage: 'Volver a la jornada',
      kmLabel: 'km',
      cat: 'Cat.',
      climbsOne: 'Puerto',
      splitsOne: 'Punto intermedio',
    },
    map: {
      pageTitle: 'Mapa del recorrido',
      notAvailable: 'Mapa no disponible para esta jornada.',
      loadError: 'No se pudo cargar el mapa del recorrido.',
      start: 'Salida',
      finish: 'Meta',
      baseMap: 'Mapa',
      satellite: 'Satélite',
      fullscreen: 'Pantalla completa',
      exitFullscreen: 'Salir de pantalla completa',
      // Capa del «Mapa del tiempo» y botón (i) (js/stage/weather-map.js, js/route-map.js).
      info: { label: 'Créditos del mapa', metNorway: 'Datos de MET Norway', weatherSource: '{source}, previsión de las {time}' },
      legend: { crosswind: 'Viento lateral', moderate: 'Moderado', strong: 'Fuerte', veryStrong: 'Muy fuerte' },
      weatherMarkerSr: 'Km {km}, hacia las {time}: {cond}, {temp} grados, viento del {dir}',
    },
  },
};

// EN se carga desde i18n/en.json en tiempo de build (y en runtime como fallback)
// Para uso síncrono en módulos, se importa el JSON directamente:
let _enLoaded = false;
async function _loadEN() {
  if (_enLoaded || LOCALES.en) return;
  try {
    const res = await fetch('/i18n/en.json?v=20260930cxgenerales');
    LOCALES.en = await res.json();
    _enLoaded = true;
  } catch { /* fallback to ES */ }
}

// ── Detección de idioma ──────────────────────────────────────────
// Prioridad: hostname === EN_DOMAIN > pathname /en/ > ?lang=
// El idioma lo determina exclusivamente la URL/hostname, no localStorage,
// para evitar que cc_lang='en' contamine páginas del dominio español.
function _detectLang() {
  // Entorno sin navegador (pruebas node): español por defecto.
  if (typeof window === 'undefined') return 'es';
  // EN_DOMAIN se inyecta desde config.js (vacío hasta que exista el dominio inglés)
  const _enHost = (typeof CONFIG !== 'undefined' && CONFIG.enDomain) || window.EN_DOMAIN || null;
  if (_enHost && window.location.hostname === _enHost) {
    return 'en';
  }
  if (window.location.pathname.startsWith('/en/') || window.location.pathname === '/en') {
    return 'en';
  }
  // Fallback desde ?lang= (usado al redirigir desde 404 hacia jornada.html)
  try {
    const qs = new URLSearchParams(window.location.search);
    const qLang = qs.get('lang');
    if (qLang === 'en' || qLang === 'es') return qLang;
  } catch { /* ignore */ }
  return 'es';
}

let _lang = _detectLang();

export function getLang() { return _lang; }

// ── t(key) — función de traducción ──────────────────────────────
// key: notación dot-path, ej. 'types.flat', 'months.short'
// interpolation: t('tv.localTimezone', { tz: 'GMT+2' }) → 'Times in your local timezone (GMT+2)'
export function t(key, vars) {
  const dict = (LOCALES[_lang] ?? LOCALES.es);
  const parts = key.split('.');
  let val = dict;
  for (const p of parts) {
    if (val == null) break;
    val = val[p];
  }
  // Fallback a ES si la clave no existe en el idioma activo
  if (val == null && _lang !== 'es') {
    val = LOCALES.es;
    for (const p of parts) {
      if (val == null) break;
      val = val[p];
    }
  }
  if (val == null) return key;
  if (typeof val !== 'string') return val; // arrays/objects los devuelve tal cual
  if (!vars) return val;
  return val.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
}

export function getLocale() {
  return t('locale.code') || (_lang === 'en' ? 'en-GB' : 'es-ES');
}

// Carga asíncrona del diccionario EN (llamar desde el entry point de páginas EN)
export async function initI18n() {
  if (_lang === 'en') await _loadEN();
}


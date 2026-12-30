package app.calendariociclismo.android.ui.navigation

/**
 * Rutas de Navigation Compose.
 *
 * Se mapean a los deep links (`race/{id}`, `stage/{id}`, pestañas) y también
 * a los Android App Links publicados en el manifest.
 */
object Routes {
    const val TODAY = "today"
    // Feed cronológico de resultados (apps 3.1) — espejo de /resultados/ web.
    const val RESULTS_FEED = "results_feed"
    // Calendario = fusión de las antiguas pestañas Mes y Temporada (la subvista
    // activa se recuerda en AppPreferences.calendarSubview). Desde la 6.0 no es
    // pestaña: se abre desde la fecha de Hoy y Próximas, con retorno, en la pila
    // de la pestaña en curso. month (AAAA-MM), opcional: mes con que abre.
    const val CALENDAR = "calendar?month={month}"
    fun calendar(month: String? = null): String = if (month == null) "calendar" else "calendar?month=$month"
    const val CYCLOCROSS = "cyclocross"
    // Sección Vídeos (apps 5.2), cuarta pestaña.
    const val VIDEOS = "videos"
    // Próximas (apps 5.6): segunda pestaña, con el conmutador «CX | Ruta».
    const val UPCOMING = "upcoming"
    const val CX_TOURNAMENT = "cx_tournament/{tournamentId}?season={season}&name={name}&logo={logo}&section={section}&category={category}"
    fun cxTournament(
        tournamentId: String,
        season: String,
        name: String,
        logo: String? = null,
        section: String? = null,
        category: String? = null,
    ): String =
        "cx_tournament/${android.net.Uri.encode(tournamentId)}?season=${android.net.Uri.encode(season)}&name=${android.net.Uri.encode(name)}" +
            (logo?.let { "&logo=${android.net.Uri.encode(it)}" } ?: "") +
            (section?.let { "&section=${android.net.Uri.encode(it)}" } ?: "") +
            (category?.let { "&category=${android.net.Uri.encode(it)}" } ?: "")
    // title: nombre de la prueba para rotular la pantalla de carga.
    const val CX_RACE = "cx_race/{raceId}?category={category}&title={title}"
    fun cxRace(raceId: String, category: String? = null, title: String? = null): String {
        val params = buildList {
            category?.let { add("category=$it") }
            title?.takeIf { it.isNotBlank() }?.let { add("title=${android.net.Uri.encode(it)}") }
        }
        return if (params.isEmpty()) "cx_race/$raceId" else "cx_race/$raceId?${params.joinToString("&")}"
    }
    // Mercado de fichajes: fuera de la barra desde la 5.6; se abre desde el
    // cintillo y los enlaces `tab/transfers` y `team/<id>`, con retorno.
    const val TRANSFERS_HIGHLIGHT = "transfers_highlight"
    const val SETTINGS = "settings"

    const val RACE = "race/{raceId}"
    // raceId es opcional — se usa como hint para prefetchear si la jornada no está en caché local
    // title: «Carrera · Etapa 3» para rotular la pantalla de carga.
    // section: «videos» abre la jornada desplazada a su panel Vídeos.
    const val STAGE = "stage/{stageId}?raceId={raceId}&title={title}&section={section}"
    // La ruta registrada en AppNavHost es "elevation_profile/{rdId}"; mantener
    // sincronizados constante, helper y el `composable` de AppNavHost.
    const val ELEVATION_PROFILE = "elevation_profile/{rdId}"
    // Ficha de un puerto: la jornada y la posición del puerto en `profileSummits`.
    const val CLIMB = "climb/{rdId}/{index}"
    // Mapa del recorrido nativo (MapLibre). Espejo de /mapa/ web; prioridad GPX.
    const val ROUTE_MAP = "route_map/{rdId}"
    const val STARTLIST = "startlist/{raceId}?placeholder={placeholder}"
    const val START_ORDER = "start_order/{raceDayId}"
    // stage es opcional: número de etapa (0=prólogo) o ausente = última/final.
    // class es opcional: clasificación inicial ("gc" para abrir en la General) o
    // ausente = la primera de la etapa (stage). Lo usa "Así está la carrera".
    const val RESULTS = "results/{raceId}?stage={stage}&sfx={sfx}&class={class}"
    const val FOLLOWED_RACES = "followed_races"
    const val FOLLOWED_STAGES = "followed_stages"
    const val FOLLOWED_CX_RACES = "followed_cx_races"
    const val CHAMPIONSHIPS = "championships"
    // Detalle de equipo del mercado (continúan / llegan / se marchan).
    const val TRANSFERS_TEAM = "transfers_team/{teamId}"
    // Equipos y Corredores (6.0): Equipos de la temporada, ficha de equipo y
    // ficha de corredor (ids globales de equipo y de corredor).
    const val TEAMS = "teams"
    const val TEAM = "team/{teamId}"
    const val RIDER = "rider/{riderId}"
    const val CX_RIDER = "cx_rider/{riderId}"

    fun race(raceId: String) = "race/$raceId"
    fun stage(stageId: String, raceId: String? = null, title: String? = null, section: String? = null): String {
        val params = buildList {
            raceId?.let { add("raceId=$it") }
            title?.takeIf { it.isNotBlank() }?.let { add("title=${android.net.Uri.encode(it)}") }
            section?.let { add("section=$it") }
        }
        return if (params.isEmpty()) "stage/$stageId" else "stage/$stageId?${params.joinToString("&")}"
    }

    /** «Nombre de la carrera · Etapa 3»; sin etapa, solo el nombre. */
    fun jornadaTitle(raceName: String?, raceDay: app.calendariociclismo.android.data.model.RaceDay?): String? =
        listOfNotNull(raceName, raceDay?.stageLabel).filter { it.isNotBlank() }.joinToString(" · ").ifEmpty { null }
    fun elevationProfile(rdId: String) = "elevation_profile/$rdId"
    fun climb(rdId: String, index: Int) = "climb/$rdId/$index"
    fun routeMap(rdId: String) = "route_map/$rdId"
    /**
     * Inscritos. `fromPlaceholder`: abiertos desde el aviso de una prueba sin
     * ficha; la lista no lleva entonces a la carrera ni a sus jornadas.
     */
    fun startlist(raceId: String, fromPlaceholder: Boolean = false) =
        if (fromPlaceholder) "startlist/$raceId?placeholder=true" else "startlist/$raceId"
    fun startOrder(raceDayId: String) = "start_order/$raceDayId"
    fun results(raceId: String, stage: Int? = null, classKind: String? = null, suffix: String? = null): String {
        val params = buildList {
            if (stage != null) add("stage=$stage")
            if (!suffix.isNullOrEmpty()) add("sfx=$suffix")   // sector A/B (doble sector)
            if (classKind != null) add("class=$classKind")
        }
        return if (params.isEmpty()) "results/$raceId" else "results/$raceId?${params.joinToString("&")}"
    }
    val followedRaces = FOLLOWED_RACES
    val followedStages = FOLLOWED_STAGES
    val followedCxRaces = FOLLOWED_CX_RACES
    fun transfersTeam(teamId: String) = "transfers_team/$teamId"
    fun team(teamId: String) = "team/${android.net.Uri.encode(teamId)}"
    fun rider(riderId: String) = "rider/${android.net.Uri.encode(riderId)}"
    fun cxRider(riderId: String) = "cx_rider/${android.net.Uri.encode(riderId)}"

    /** Destinos principales de la suite adaptativa de navegación, en orden
     *  (6.0): Hoy (la ruta [CYCLOCROSS], con la agenda de Ciclocross y Hoy de
     *  carretera tras el conmutador «CX | Ruta»), Próximas, Resultados, Equipos
     *  y Vídeos. Fichajes salió de la barra en la 5.6 y Calendario en la 6.0. */
    val MAIN_TABS: List<String> = listOf(CYCLOCROSS, UPCOMING, RESULTS_FEED, TEAMS, VIDEOS)

    /** Pestaña Hoy. */
    const val HOME = CYCLOCROSS

    /** Pestaña inicial: Próximas hasta el primer lunes de 2027 y Hoy después
     *  ([RoadTodayAvailability.isUpcomingDefault]). */
    fun initialTab(): String =
        if (app.calendariociclismo.android.util.RoadTodayAvailability.isUpcomingDefault()) UPCOMING else HOME
}

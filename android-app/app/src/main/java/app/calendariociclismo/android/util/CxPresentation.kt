package app.calendariociclismo.android.util

import androidx.annotation.StringRes
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.*
import java.net.URI
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.text.NumberFormat
import java.util.Locale
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Enlace de Revive; `category` es null en las emisiones comunes a toda la prueba. */
data class CxReplayLink(val title: String, val url: String, val sortOrder: Int, val category: String? = null)
/** Fila de TV con su URL validada; `foreign` marca las de otra región. */
data class CxTVRow(val broadcast: CxBroadcast, val url: String, val foreign: Boolean)
/** Bloque de TV: sin categoría (filas comunes, sin encabezado) o de una categoría en directo. */
data class CxTVGroup(val category: String?, val rows: List<CxTVRow>)
/**
 * Medios de la ficha: `tv` son los bloques a pintar (región o todas),
 * `showsLiveTV` indica que hay TV en directo de cualquier región,
 * `hasHiddenTV` que alguna fila es de otra región y `tvStatus` el estado
 * `pending`, `none` o `unavailable_es` de la prueba mientras quede alguna
 * categoría en directo (null en el resto de casos y, en inglés, con
 * `unavailable_es`).
 */
data class CxMediaSelection(val tv: List<CxTVGroup>, val revive: List<CxReplayLink>, val hasHiddenTV: Boolean, val showsLiveTV: Boolean, val tvStatus: String? = null) {
    /** La sección TV se muestra: emisiones en directo o estado de TV aplicable. */
    val showsTV: Boolean get() = showsLiveTV || tvStatus != null
}
/** Estado de una categoría (sin código: la carrera sin categorías) para los medios. */
data class CxMediaUnit(val code: String?, val cancelled: Boolean, val hasResults: Boolean, val concluded: Boolean) {
    val live: Boolean get() = !cancelled && !hasResults && !concluded
    /** Admite Revive: resultados publicados o cancelación. */
    val finished: Boolean get() = hasResults || cancelled
}
enum class CxCategoryCardState { TIME, AWAITING, RESULTS, CANCELLED }
/**
 * Badge de TV de la tarjeta de la agenda, espejo de `cxAgendaBroadcast` (web)
 * con la regla del `TVBadge` de carretera. [tvStatus] es el estado de TV de la
 * prueba. Con emisión: [broadcast] enlazada y su [url] validada, hora de la
 * primera emisión del día ([firstStartUtc]) y estado en directo ([live]). Sin
 * emisión: chip de estado ([statusChip]) o «TV» de cobertura confirmada sin
 * canal, ambos sin enlace.
 */
data class CxAgendaTV(
    val tvStatus: String?,
    val broadcast: CxBroadcast? = null,
    val url: String? = null,
    val firstStartUtc: String? = null,
    val live: Boolean = false,
) {
    /** «Sin TV», «No TV España» o «Sin confirmar»: prioridad sobre las emisiones. */
    val statusChip: Boolean get() = tvStatus in CxPresentation.TV_STATUS_CHIPS
}

enum class CxDetailSection { PROGRAMME, STARTLIST, RESULTS, GENERAL, VIDEOS }

/** Orden de Hoy de Ciclocross, con las opciones de Hoy de carretera. */
enum class CxAgendaSort(@param:StringRes val labelRes: Int) {
    CATEGORY(R.string.today_sort_category),
    TV_TIME(R.string.today_sort_tv_time),
    FINISH_TIME(R.string.today_sort_finish_time),
}

/** Secciones de la página de torneo: carreras y general. */
enum class CxTournamentSection { RACES, GENERAL }

/** Celda de ronda del desglose de una general: puntos, o "-" sin puntuación;
 *  `dropped` marca el resultado descartado (se tacha). */
data class CxRoundCell(val text: String, val dropped: Boolean)

/** Desglose por ronda de una general por puntos calculada automáticamente. */
class CxStandingsBreakdown(val roundIds: List<String>, private val riders: Map<String, Map<String, CxBreakdownRound>>, private val locale: Locale) {
    fun cells(row: CxStanding): List<CxRoundCell> = roundIds.map { id ->
        val round = row.globalRiderId?.let { riders[it]?.get(id) }
        val points = round?.points
        if (round == null || round.missing == true || points == null || points == 0.0) CxRoundCell("-", false)
        else CxRoundCell(NumberFormat.getNumberInstance(locale).format(points), round.retained == false)
    }
}

/** Prueba numerada de un torneo (número de ronda) para la lista de la general. */
data class CxRoundListItem(val race: CxRace, val number: Int)

object CxPresentation {
    /** Categoría femenina (WE, WU, WJ). Espejo de `cxRiderHeader` (web). */
    fun isFemaleCategory(category: String?): Boolean = category?.startsWith("W") == true

    /** Cabecera de la columna de corredores: «Corredora» en las categorías femeninas. */
    @StringRes
    fun riderHeader(category: String?): Int =
        if (isFemaleCategory(category)) R.string.results_col_rider_female else R.string.results_col_rider

    /**
     * Caja y horario de una categoría de la tarjeta (Hoy y torneo) abren sus
     * dorsales mientras muestra la hora y tiene lista cargada; con copa,
     * espera, aspa o sin lista conservan su destino (`cxCategoryOpensStartlist`
     * de js/cx/presentation.js).
     */
    fun categoryOpensStartlist(race: CxRace, category: CxCategory, at: Instant): Boolean =
        category.startlistImportedAt != null && categoryCardState(race, category, at) == CxCategoryCardState.TIME

    fun categoryCardState(race: CxRace, category: CxCategory, at: Instant): CxCategoryCardState = when {
        race.isCancelled || category.isCancelled -> CxCategoryCardState.CANCELLED
        category.resultsStatus in listOf("official", "provisional") -> CxCategoryCardState.RESULTS
        CyclocrossLogic.timing(race, category, at).temporalState == CxTemporalState.ESTIMATED_FINISHED && awaitsResults(race) -> CxCategoryCardState.AWAITING
        else -> CxCategoryCardState.TIME
    }

    /**
     * Foco de estado en Hoy CX y Torneos: únicamente la manga en marcha (`LIVE`)
     * del día actual cuando todavía muestra horario (sin resultados publicados ni
     * cancelada). Nunca resalta mangas futuras ni jornadas pasadas o futuras.
     * Espejo de `cxCardFocusState` en `js/cx-agenda-html.js`.
     */
    fun isCategoryLiveFocus(
        race: CxRace,
        category: CxCategory,
        date: String,
        at: Instant,
        todayKey: String = LocalDate.now().toString(),
    ): Boolean {
        if (date != todayKey) return false
        if (categoryCardState(race, category, at) != CxCategoryCardState.TIME) return false
        return CyclocrossLogic.timing(race, category, at).temporalState == CxTemporalState.LIVE
    }
    /**
     * La espera de resultados solo se muestra en pruebas con servidor de
     * resultados inmediato: Mundiales (CM), Continentales (CC) y Copa del Mundo
     * (CDM), más las pruebas de los torneos Copa del Mundo, Superprestige y X2O.
     * El resto de carreras nacionales no hacen esperar: sus resultados llegan
     * por la UCI más tarde o no se publican.
     */
    /**
     * En los Campeonatos del Mundo (CM) y Continentales (CC), y en júnior y sub-23
     * masculino (MJ, WJ, MU) de la Copa del Mundo (CDM, art. UCI 5.3.010), se compite
     * por selección nacional: el equipo que se muestra es la selección del país del
     * corredor, aunque la ficha y el resultado conserven su equipo. Espejo de
     * `cxCompetesBySelection` (web).
     */
    fun competesBySelection(race: CxRace, category: String? = null): Boolean =
        race.raceClass == "CM" || race.raceClass == "CC" ||
            (race.raceClass == "CDM" && category in listOf("MJ", "WJ", "MU"))

    fun isWorldCupTournament(tournament: CxTournament?): Boolean {
        if (tournament == null) return false
        val identity = java.text.Normalizer.normalize(tournament.slug + " " + tournament.name, java.text.Normalizer.Form.NFD)
            .lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]"), "")
        return "worldcup" in identity || "copadelmundo" in identity
    }

    fun tournamentCompetesBySelection(tournament: CxTournament?, category: String?): Boolean =
        isWorldCupTournament(tournament) && category in listOf("MJ", "WJ", "MU")

    /** Filas con la selección del país del corredor en lugar del equipo, sin franjas. */
    fun withSelections(rows: List<UciResultsLogic.ResultRowVM>, isEnglish: Boolean): List<UciResultsLogic.ResultRowVM> =
        rows.map { it.copy(teamName = TeamNames.selectionName(it.countryCode, isEnglish).orEmpty(), team = null) }

    fun awaitsResults(race: CxRace): Boolean {
        if (race.raceClass in listOf("CM", "CC", "CDM")) return true
        val tournament = race.tournament ?: return false
        val identity = java.text.Normalizer.normalize(tournament.slug + " " + tournament.name, java.text.Normalizer.Form.NFD)
            .lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]"), "")
        return "superprestige" in identity || "x2o" in identity || "worldcup" in identity || "copadelmundo" in identity
    }
    /**
     * Clases de carrera ocultas con la app en inglés: la categoría nacional
     * española (y los futuros calendarios nacionales) está dirigida al público
     * hispanohablante. Espejo de `CyclocrossPresentation.hiddenClasses` (iOS)
     * y de `cxHiddenClasses` (web).
     */
    val hiddenClasses: List<String>
        get() = if (LocaleHolder.current.language == "en") listOf("NAC") else emptyList()

    fun isHidden(race: CxRace): Boolean = race.raceClass in hiddenClasses

    /**
     * Carrera visible en la agenda: no está cancelada en su totalidad ni oculta
     * por idioma. Las categorías canceladas siguen visibles. Espejo de
     * `CyclocrossPresentation.listedInAgenda` (iOS) y `cxListedInAgenda` (web).
     */
    fun listedInAgenda(race: CxRace): Boolean = !race.isCancelled && !isHidden(race)

    /** Aviso al abrir en inglés una carrera o un torneo solo nacional. */
    const val SPANISH_AUDIENCE_TITLE = "Available in Spanish"
    const val SPANISH_AUDIENCE_NOTICE = "This content is intended for Spanish-speaking audiences, mainly in Spain. Switch the app to Spanish to view it."

    /** Una prueba sin ningún horario asociado usa badges en vez de cuadros. */
    fun usesCategoryBadges(race: CxRace, categories: List<CxCategory>, at: Instant): Boolean =
        categories.isNotEmpty() && categories.all {
            it.startTimeUtc.isNullOrEmpty() && categoryCardState(race, it, at) == CxCategoryCardState.TIME
        }
    fun link(value: String?): String? = value?.trim()?.takeIf { url ->
        runCatching { URI(url).let { it.scheme?.lowercase() in listOf("http", "https") && it.host != null } }.getOrDefault(false)
    }
    fun youtubeVideoId(value: String?): String? {
        val uri = runCatching { URI(value?.trim() ?: return null) }.getOrNull() ?: return null
        if (uri.scheme != "https") return null
        val parts = uri.path.orEmpty().split('/').filter { it.isNotEmpty() }
        val id = when (uri.host?.lowercase(Locale.ROOT)) {
            "youtu.be" -> parts.singleOrNull()
            "youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com" -> when {
                parts == listOf("watch") -> uri.rawQuery?.split('&')?.firstOrNull { it.startsWith("v=") }?.removePrefix("v=")
                parts.size == 2 && parts[0] in listOf("live", "shorts", "embed") -> parts[1]
                else -> null
            }
            else -> null
        }
        return id?.takeIf { Regex("^[A-Za-z0-9_-]{11}$").matches(it) }
    }
    /**
     * Posición de una categoría en TV, Revive y vídeos: ME, WE, MU, WU, MJ, WJ.
     * Lo común (sin categoría) va delante (-1) y una categoría desconocida, al
     * final (decisión de Dani, 2026-11-14). Espejo de `cxCategoryRank` (web).
     */
    fun categoryRank(code: String?): Int {
        if (code.isNullOrEmpty()) return -1
        val index = CyclocrossLogic.categories.indexOf(code)
        return if (index < 0) CyclocrossLogic.categories.size else index
    }

    /** Vídeos de la ficha: los de la prueba y, al final, las emisiones de
     *  YouTube que ya son vídeo ([replayVideoRows]), sin repetir un vídeo. */
    fun videos(detail: CxDetail, allowedGroups: Set<String> = RegionDetector.allowedBroadcastGroups()): List<CxVideo> {
        val categories = actualCategories(detail).toSet()
        val own = detail.videos.filter { it.category.isNullOrEmpty() || it.category in categories }
            .sortedBy { it.sortOrder }.distinctBy { youtubeVideoId(it.url) ?: it.id }
            .filter { youtubeVideoId(it.url) != null }
        val seen = own.mapNotNull { youtubeVideoId(it.url) }.toMutableSet()
        val fullRaces = replayVideoRows(detail.broadcasts, mediaUnits(detail, Instant.now()), allowedGroups)
            .filter { (_, id) -> seen.add(id) }.map { (row, id) -> fullRaceVideo(row, id) }
        // Primero los vídeos de la prueba y, al final, las emisiones convertidas en
        // «Carrera completa»; unos y otras por categoría, con orden estable
        // (decisión de Dani, 2026-11-14, que sustituye a la de 2026-11-11:
        // carrera completa delante). Espejo de `cxRaceMedia` (web).
        return own.sortedBy { categoryRank(it.category) } + fullRaces.sortedBy { categoryRank(it.category) }
    }

    /**
     * Filas del acordeón de Vídeos de la ficha CX, espejo de `videoMedia`
     * (`js/cx-race-html.js`), `byCxOrder` (`js/services/video-feed-entries.js`)
     * y `CyclocrossPresentation.videoEntries` (iOS): vídeos propios por
     * categoría canónica y tipo (completa, resumen, meta, resto), emisiones de
     * YouTube convertidas al final y, tras ellas, las emisiones de Revive
     * restantes de la región. Sin vídeos propios ni convertidos devuelve vacío.
     */
    fun videoEntries(
        detail: CxDetail,
        allowedGroups: Set<String> = RegionDetector.allowedBroadcastGroups(),
        now: Instant = Instant.now(),
    ): List<StageVideoLogic.Entry> {
        val list = videos(detail, allowedGroups)
        if (list.isEmpty()) return emptyList()
        val broadcastIds = detail.broadcasts.mapTo(mutableSetOf()) { it.id }
        data class Ranked(val entry: StageVideoLogic.Entry, val converted: Boolean, val categoryRank: Int)
        val orderedVideos = list.map { video ->
            val converted = video.id in broadcastIds
            val kind = if (converted) "full" else VideosFeedLogic.cxVideoKind(video.title)
            Ranked(
                entry = StageVideoLogic.Entry(
                    id = video.id,
                    kind = kind,
                    title = video.title,
                    titleEn = video.titleEn?.takeIf { it.isNotBlank() },
                    channel = video.channel,
                    url = video.url,
                    embeddable = null,
                    country = null,
                    sortOrder = video.sortOrder,
                    converted = false,
                ),
                converted = converted,
                categoryRank = categoryRank(video.category),
            )
        }.withIndex().sortedWith(
            compareBy<IndexedValue<Ranked>>(
                { it.value.converted },
                { it.value.categoryRank },
                { StageVideoLogic.kindRank(it.value.entry.kind) },
                { it.index },
            ),
        ).map { it.value.entry }
        val revive = programmeMedia(detail, allowedGroups, at = now).revive.map { link ->
            val (es, en) = fullRaceTitle(link.category)
            StageVideoLogic.Entry(
                id = "revive-${link.url}-${link.category.orEmpty()}",
                kind = "full",
                title = es,
                titleEn = en,
                channel = link.title,
                url = link.url,
                embeddable = null,
                country = null,
                sortOrder = 0,
                converted = false,
            )
        }
        return orderedVideos + revive
    }
    /** Emisiones que la ficha muestra en Vídeos y no en Revive, espejo de
     *  `cxRaceMedia` (web): de la región del usuario, de YouTube con vídeo fijo
     *  e insertable, y con resultados en todas sus categorías no canceladas
     *  (al menos una). */
    private fun replayVideoRows(broadcasts: List<CxBroadcast>, units: List<CxMediaUnit>, allowedGroups: Set<String>): List<Pair<CxBroadcast, String>> =
        broadcasts.sortedWith(compareBy({ it.sortOrder }, { it.id })).mapNotNull { row ->
            val id = youtubeVideoId(row.url)?.takeIf { row.embeddable != false && RaceLogic.broadcastMatchesRegion(row.country, allowedGroups) }
                ?: return@mapNotNull null
            val own = units.filter { row.category.isNullOrEmpty() || row.category == it.code }
            if (own.any { it.hasResults } && own.all { it.finished }) row to id else null
        }
    private val FULL_RACE_CATEGORIES = mapOf(
        "ME" to ("Elite masculina" to "Men Elite"), "WE" to ("Elite femenina" to "Women Elite"),
        "MU" to ("Sub23 masculina" to "Men Under 23"), "WU" to ("Sub23 femenina" to "Women Under 23"),
        "MJ" to ("Júnior masculina" to "Men Junior"), "WJ" to ("Júnior femenina" to "Women Junior"),
    )
    /** «Carrera completa <categoría>» o, sin categoría, «Retransmisión
     *  completa», en castellano y en inglés. */
    fun fullRaceTitle(category: String?): Pair<String, String> =
        category?.takeIf { it.isNotEmpty() }?.let { FULL_RACE_CATEGORIES[it] ?: (it to it) }
            ?.let { (es, en) -> "Carrera completa $es" to "$en full race" }
            ?: ("Retransmisión completa" to "Full broadcast")

    /** Emisión de YouTube convertida en vídeo de la ficha, con su canal. */
    private fun fullRaceVideo(row: CxBroadcast, videoId: String): CxVideo {
        val code = row.category?.takeIf { it.isNotEmpty() }
        val (title, titleEn) = fullRaceTitle(code)
        return CxVideo(row.id, row.raceId, code, title, titleEn, "https://www.youtube.com/watch?v=$videoId", row.sortOrder, row.channel)
    }
    /** Manga n/total de una prueba en su torneo; sin ella o con total ≤ 1, nada. */
    fun roundLabel(round: CxRound?): String? = round?.takeIf { it.total > 1 }?.let { "${it.n}/${it.total}" }

    fun tournamentRoundTotal(tournamentId: String, races: List<CxRace>, rounds: Map<String, CxRound>): Int =
        races.asSequence().filter { it.tournamentId == tournamentId }
            .mapNotNull { rounds[it.id]?.total }.maxOrNull() ?: 0
    /** Logo propio o, si no, el del torneo. Los Campeonatos Nacionales (clase
     *  CN) nunca muestran logo: los que hubiera se ocultan sin borrarlos. */
    /** Sede en el idioma de la app: en inglés, [CxRace.venueEn] si existe; si
     *  no, [CxRace.venue]. Espejo de `cxVenue` (web) y
     *  `CyclocrossPresentation.venue` (iOS). */
    fun venue(race: CxRace, english: Boolean = LocaleHolder.current.language == "en"): String? =
        (if (english) race.venueEn?.takeIf { it.isNotBlank() } else null) ?: race.venue

    /** Sede de la línea secundaria: null si está vacía o repite el nombre. */
    fun venueLabel(race: CxRace, english: Boolean = LocaleHolder.current.language == "en"): String? {
        val name = if (english) race.nameEn?.takeIf { it.isNotBlank() } ?: race.name else race.name
        return venue(race, english)?.trim()?.takeIf { it.isNotEmpty() && it != name }
    }

    fun logo(race: CxRace): String? =
        if (race.raceClass == "CN") null else link(race.logoUrl) ?: link(race.tournament?.logoUrl)
    fun raceClass(code: String, english: Boolean): String = if (code == "NAC") if (english) "Nat" else "Nac" else code
    /** Nombre completo de la clase para la cabecera de la ficha: las siglas sin
     *  contexto (Nac, CC, CM) se escriben enteras, como en la jornada de
     *  carretera. Espejo de `cxClassName` (`js/cx/presentation.js`). */
    fun className(code: String?, english: Boolean): String {
        val names = if (english) mapOf(
            "CM" to "World Championships", "CDM" to "UCI World Cup", "CC" to "Continental Championships",
            "CN" to "National Championships", "NAC" to "National",
        ) else mapOf(
            "CM" to "Campeonato del mundo", "CDM" to "Copa del Mundo UCI", "CC" to "Campeonato continental",
            "CN" to "Campeonato nacional", "NAC" to "Nacional",
        )
        if (code.isNullOrEmpty()) return ""
        names[code]?.let { return it }
        return if (Regex("^C\\d$").matches(code)) "UCI $code" else code
    }
    /** Clase de la cabecera de la ficha. En la Copa del Mundo el torneo ya nombra
     *  la competición: repetirla bajo el nombre de la carrera duplicaba «Copa del
     *  Mundo UCI». Espejo de `cxHeaderClassName` (`js/cx/presentation.js`). */
    fun headerClassName(race: CxRace, english: Boolean): String =
        if (race.raceClass == "CDM" && race.tournament != null) "" else className(race.raceClass, english)
    private fun configured(race: CxRace): JsonObject? = race.tournament?.pointsScheme?.get("categories") as? JsonObject
    fun actualCategories(detail: CxDetail): List<String> = CyclocrossLogic.categories.filter { code ->
        detail.race.categories.any { it.category == code && (it.dateKey ?: detail.race.dateKey) in CyclocrossLogic.dates(detail.race) }
    }
    fun resultCategories(detail: CxDetail): List<String> = actualCategories(detail).filter { code ->
        detail.race.categories.any { it.category == code && it.resultsStatus in listOf("official", "provisional") }
            && detail.results.any { it.category == code }
    }
    /** General de la ficha: solo con la manga que la alimenta en oficial y la ronda ya incluida en la publicación. */
    fun generalCategories(detail: CxDetail): List<String> = CyclocrossLogic.categories.filter { code ->
        if (detail.standings.none { it.category == code }) return@filter false
        val extras = (configured(detail.race)?.get(code) as? JsonObject)?.get("extras") as? JsonObject
        val derived = extras?.get("derived") as? JsonObject
        val source = (derived?.get("fromCategory") as? JsonPrimitive)?.content ?: code
        val official = detail.race.categories.any { it.category == source && it.resultsStatus == "official" }
        val state = detail.standingsState.firstOrNull { it.category == code }
        source in resultCategories(detail) && official && state != null
            && state.status in listOf("ready", "manual") && detail.race.id in state.roundIds
    }
    private fun hasScheduledProgramme(detail: CxDetail): Boolean {
        val actual = actualCategories(detail).toSet()
        return detail.race.categories.any { it.category in actual && it.startTimeUtc != null }
    }
    /**
     * Hay sección TV (emisiones en directo de cualquier región o estado de TV
     * aplicable) o Revive: la pestaña Programa aparece aunque ninguna
     * categoría tenga horario, como en la web.
     */
    fun hasProgrammeMedia(detail: CxDetail, allowedGroups: Set<String>, at: Instant = Instant.now()): Boolean =
        programmeMedia(detail, allowedGroups, at = at).let { it.showsTV || it.revive.isNotEmpty() }
    /** `hasMedia`: resultado de [hasProgrammeMedia] para la región y el momento de la vista. */
    fun detailSections(detail: CxDetail, hasMedia: Boolean = false): List<CxDetailSection> {
        val hasStartlist = detail.startlist.isNotEmpty()
        return (if (hasScheduledProgramme(detail) || hasMedia) listOf(CxDetailSection.PROGRAMME) else emptyList()) +
            (if (hasStartlist) listOf(CxDetailSection.STARTLIST) else emptyList()) +
            (if (resultCategories(detail).isEmpty()) emptyList() else listOf(CxDetailSection.RESULTS)) +
            (if (generalCategories(detail).isEmpty()) emptyList() else listOf(CxDetailSection.GENERAL)) +
            (if (videos(detail).isEmpty()) emptyList() else listOf(CxDetailSection.VIDEOS))
    }
    fun showsSectionSelector(detail: CxDetail, hasMedia: Boolean = false): Boolean = detailSections(detail, hasMedia).size > 1 &&
        (hasScheduledProgramme(detail) || hasMedia || detail.startlist.isNotEmpty() || videos(detail).isNotEmpty())
    fun detailCategories(detail: CxDetail, section: CxDetailSection): List<String> = when (section) {
        CxDetailSection.RESULTS -> resultCategories(detail)
        CxDetailSection.GENERAL -> generalCategories(detail)
        CxDetailSection.VIDEOS -> emptyList()
        else -> actualCategories(detail)
    }
    fun normalizeSelection(detail: CxDetail, section: CxDetailSection, category: String?, hasMedia: Boolean = false): Pair<CxDetailSection, String?> {
        val sections = detailSections(detail, hasMedia)
        val available = section.takeIf { it in sections } ?: sections.firstOrNull() ?: CxDetailSection.PROGRAMME
        val codes = detailCategories(detail, available)
        return available to (category?.takeIf { available == section && it in codes } ?: "ME".takeIf { it in codes } ?: codes.firstOrNull())
    }
    fun standingMode(race: CxRace, category: String?): String? = standingMode(race.tournament, category)
    fun standingMode(tournament: CxTournament?, category: String?): String? =
        category?.let { code -> (((tournament?.pointsScheme?.get("categories") as? JsonObject)?.get(code) as? JsonObject)?.get("mode") as? JsonPrimitive)?.content?.takeIf { it in listOf("time", "points") } }
    /** Modo configurado; sin configurar, tiempo si alguna fila lo tiene. */
    fun standingMode(tournament: CxTournament?, category: String?, rows: List<CxStanding>): String =
        standingMode(tournament, category) ?: if (rows.any { it.timeSeconds != null }) "time" else "points"
    /**
     * Categorías de la general en la página de torneo: filas publicadas y un
     * estado utilizable (o sin estado). Sin la condición de ronda de la ficha.
     */
    fun tournamentGeneralCategories(standings: List<CxStanding>, states: List<CxStandingState>): List<String> =
        CyclocrossLogic.categories.filter { code ->
            if (standings.none { it.category == code }) return@filter false
            val state = states.firstOrNull { it.category == code }
            state == null || state.status in listOf("ready", "manual")
        }
    /**
     * Desglose por ronda: solo en generales por puntos calculadas (estado
     * `ready`) con desglose y rondas. Una general manual no lo conserva.
     */
    fun standingsBreakdown(state: CxStandingState?, mode: String?, locale: Locale): CxStandingsBreakdown? {
        if (mode != "points" || state?.status != "ready" || state.breakdown.isEmpty() || state.roundIds.isEmpty()) return null
        return CxStandingsBreakdown(state.roundIds, state.breakdown.associate { entry -> entry.globalRiderId to entry.rounds.associateBy { it.raceId } }, locale)
    }
    /** Cabecera de ronda: número de la prueba en el torneo o, sin él, la posición. */
    fun roundHeader(raceId: String, index: Int, rounds: Map<String, CxRound>): String = "#${rounds[raceId]?.n ?: (index + 1)}"
    /**
     * Pruebas del torneo con el número de ronda de las cabeceras «#n» de la
     * general, por número; las canceladas no tienen número y las ocultas en el
     * idioma activo no se listan. Espejo de `cxRoundsContextHtml` (web).
     */
    fun roundList(races: List<CxRace>, rounds: Map<String, CxRound>): List<CxRoundListItem> =
        races.mapNotNull { race ->
            val round = rounds[race.id]?.takeUnless { isHidden(race) } ?: return@mapNotNull null
            CxRoundListItem(race, round.n)
        }.sortedBy { it.number }
    /** Diferencia de tiempo con el líder en formato prensa; 0 → m.t. / s.t. */
    fun standingGap(gapSeconds: Long, english: Boolean): String =
        if (gapSeconds == 0L) (if (english) "s.t." else "m.t.") else UciResultsLogic.secondsToGap(gapSeconds.toInt()).orEmpty()
    fun standingValue(row: CxStanding, mode: String?, locale: Locale): String = when (mode) {
        "time" -> CyclocrossLogic.duration(row.timeSeconds)
        "points" -> row.points?.let { NumberFormat.getNumberInstance(locale).format(it) } ?: "-"
        else -> "-"
    }
    /** Vueltas acreditadas por LAP o por su unidad explícita; nunca son un tiempo. */
    fun lapsLost(row: CxResult): Int? {
        if (row.irm != "LAP" && !Regex("LAPS?", RegexOption.IGNORE_CASE).containsMatchIn(row.gapText.orEmpty())) return null
        for (candidate in listOf(row.gapText, row.timeText.takeIf { row.irm == "LAP" })) {
            val text = candidate.orEmpty().trim().trim('\'', '"').removePrefix("@").trim()
            val match = Regex("^-?\\s*([1-9]\\d*)\\s*LAPS?$", RegexOption.IGNORE_CASE).matchEntire(text)
                ?: if (row.irm == "LAP") Regex("^-?\\s*([1-9]\\d*)$").matchEntire(text) else null
            match?.groupValues?.get(1)?.toIntOrNull()?.let { return it }
        }
        return null
    }
    /** DataRide expresa algunos tiempos inferiores a una hora como MM:SS:00
     *  (`isCxExactSubhourDataRideTime` en `js/cx/time.js`). */
    fun dataRideSubhourSeconds(text: String?): Double? =
        Regex("^(0[1-9]|[1-5]\\d):([0-5]\\d):00$").matchEntire(text.orEmpty().trim())
            ?.let { it.groupValues[1].toDouble() * 60 + it.groupValues[2].toDouble() }

    /** Como la web: `timeSeconds` ya resuelve el formato de la fuente; el
     *  texto solo se interpreta cuando falta. */
    private fun finishSeconds(row: CxResult?): Double? =
        (row?.timeSeconds?.toDouble() ?: dataRideSubhourSeconds(row?.timeText) ?: UciResultsLogic.tttToSeconds(row?.timeText))
            ?.takeIf { it.isFinite() && it > 0 }

    fun resultRows(rows: List<CxResult>, locale: Locale, teams: List<Team> = emptyList()): List<UciResultsLogic.ResultRowVM> =
        resultRows(rows, locale, UciResultsLogic.TeamMatcher(teams))
    fun resultRows(rows: List<CxResult>, locale: Locale, matcher: UciResultsLogic.TeamMatcher): List<UciResultsLogic.ResultRowVM> {
        val winnerSeconds = finishSeconds(rows.firstOrNull { it.rank == 1 && it.irm.isNullOrBlank() })
        var head = true
        val sorted = rows.sortedWith(compareBy<CxResult> { it.rank ?: Int.MAX_VALUE }.thenBy { it.sortOrder })
        val ties = UciResultsLogic.rankTieKinds(sorted.map { it.rank }, sorted.map { it.irm }, sorted.map { it.rankTie })
        return sorted.mapIndexed { index, row ->
            val vm = resultRow(row, locale, winnerSeconds, head, matcher)
            if (row.rank != 1 && vm.valueKind != UciResultsLogic.ValueKind.SAME_TIME) head = false
            if (vm.isOut) vm else vm.copy(tie = ties[index])
        }
    }
    /**
     * Bonificaciones concedidas en la ronda (X2O: sprint y vuelta rápida, en
     * segundos): solo las filas con `bonusSeconds` positivo, que es 0 en las demás
     * y nulo si se desconoce; de mayor a menor y, a igualdad, por puesto. Espejo de
     * `cxBonusRows` (web).
     */
    fun bonusRows(rows: List<CxResult>, locale: Locale, matcher: UciResultsLogic.TeamMatcher): List<UciResultsLogic.ResultRowVM> =
        rows.filter { (it.bonusSeconds ?: 0) > 0 }
            .sortedWith(compareByDescending<CxResult> { it.bonusSeconds }.thenBy { it.rank ?: Int.MAX_VALUE }.thenBy { it.sortOrder })
            .map { row ->
                val irm = row.irm?.takeIf(String::isNotBlank)
                val rank = row.rank.takeUnless { UciResultsLogic.isAbandonIrm(irm) }
                val badge = if (rank != null) null else irm?.let { UciResultsLogic.irmLabel(it, locale.language == "en") } ?: row.rankText ?: "–"
                classificationRow(rank, badge, row.riderDisplay, row.isoCode2, row.teamName, matcher, null,
                    UciResultsLogic.ValueKind.POINTS, "${row.bonusSeconds}\"", row.globalRiderId)
            }
    fun resultRow(row: CxResult, locale: Locale, winnerSeconds: Double? = null, head: Boolean = true, teams: List<Team> = emptyList()): UciResultsLogic.ResultRowVM =
        resultRow(row, locale, winnerSeconds, head, UciResultsLogic.TeamMatcher(teams))
    private fun resultRow(row: CxResult, locale: Locale, winnerSeconds: Double?, head: Boolean, matcher: UciResultsLogic.TeamMatcher): UciResultsLogic.ResultRowVM {
        val isEn = locale.language == "en"
        val irm = row.irm?.takeIf(String::isNotBlank)
        val seconds = finishSeconds(row)
        val laps = lapsLost(row)
        var gap = row.gapText?.takeIf(String::isNotBlank)
        if (irm.isNullOrEmpty() && laps == null && row.rank != 1) {
            val gapSeconds = UciResultsLogic.tttToSeconds(gap?.removePrefix("+"))
            if (gapSeconds != null && winnerSeconds != null && gapSeconds % 1.0 != 0.0)
                gap = UciResultsLogic.secondsToGap(kotlin.math.floor(winnerSeconds + gapSeconds) - kotlin.math.floor(winnerSeconds))
            if (gap == null && seconds != null && winnerSeconds != null && seconds >= winnerSeconds)
                gap = UciResultsLogic.secondsToGap(kotlin.math.floor(seconds) - kotlin.math.floor(winnerSeconds))
        }
        val formattedGap = UciResultsLogic.formatGap(gap).orEmpty()
        val (kind, value) = when {
            irm != null && irm != "LAP" -> UciResultsLogic.ValueKind.EMPTY to ""
            laps != null -> UciResultsLogic.ValueKind.RAW to if (isEn) "-$laps ${if (laps == 1) "lap" else "laps"}" else "-$laps ${if (laps == 1) "vuelta" else "vueltas"}"
            irm == "LAP" -> UciResultsLogic.ValueKind.RAW to if (isEn) "lap lost" else "vuelta perdida"
            row.rank != 1 && formattedGap.isNotEmpty() ->
                if (head && formattedGap == "+0\"") UciResultsLogic.ValueKind.SAME_TIME to ""
                else UciResultsLogic.ValueKind.GAP to formattedGap
            seconds != null -> (if (row.rank == 1) UciResultsLogic.ValueKind.WINNER_TIME else UciResultsLogic.ValueKind.RAW) to
                if (dataRideSubhourSeconds(row.timeText) != null) UciResultsLogic.secondsToAbsText(seconds)
                else UciResultsLogic.cleanTimeText(row.timeText?.takeIf(String::isNotBlank) ?: CyclocrossLogic.duration(row.timeSeconds))
            else -> UciResultsLogic.ValueKind.EMPTY to ""
        }
        val rank = row.rank.takeUnless { UciResultsLogic.isAbandonIrm(irm) }
        val badge = if (rank != null) null else irm?.let { UciResultsLogic.irmLabel(it, isEn) } ?: row.rankText ?: "–"
        return classificationRow(rank, badge, row.riderDisplay, row.isoCode2, row.teamName, matcher, row.points, kind, value, row.globalRiderId)
            .copy(rowGap = if (kind == UciResultsLogic.ValueKind.GAP && value != "+0\"") value else "")
    }
    /**
     * Filas de una general, por puesto. En tiempo, el líder lleva el total y el
     * resto la diferencia con él (m.t. si es nula); sin tiempo comparable, el total.
     */
    fun standingRows(rows: List<CxStanding>, mode: String?, locale: Locale, matcher: UciResultsLogic.TeamMatcher): List<UciResultsLogic.ResultRowVM> {
        val sorted = rows.sortedBy { it.rank }
        val base = sorted.firstOrNull()?.timeSeconds
        return sorted.mapIndexed { index, row ->
            val vm = standingRow(row, mode, locale, matcher)
            val gap = if (mode != "time" || index == 0 || base == null) null else row.timeSeconds?.minus(base)?.takeIf { it >= 0 }
            when {
                mode != "time" -> vm
                index == 0 -> vm.copy(valueKind = UciResultsLogic.ValueKind.WINNER_TIME)
                gap == null -> vm.copy(valueKind = UciResultsLogic.ValueKind.RAW)
                gap == 0L -> vm.copy(valueKind = UciResultsLogic.ValueKind.SAME_TIME, valueText = standingGap(0, locale.language == "en"))
                else -> vm.copy(valueKind = UciResultsLogic.ValueKind.GAP, valueText = standingGap(gap, locale.language == "en"))
            }
        }
    }
    fun standingRow(row: CxStanding, mode: String?, locale: Locale, matcher: UciResultsLogic.TeamMatcher): UciResultsLogic.ResultRowVM = classificationRow(
        row.rank, null, row.riderDisplay, row.isoCode2, row.teamName, matcher, null,
        if (mode == "points") UciResultsLogic.ValueKind.POINTS else if (row.rank == 1) UciResultsLogic.ValueKind.WINNER_TIME else UciResultsLogic.ValueKind.RAW,
        standingValue(row, mode, locale), row.globalRiderId)
    private fun classificationRow(rank: Int?, badge: String?, rider: String, country: String?, team: String?, matcher: UciResultsLogic.TeamMatcher, points: Double?,
                                  kind: UciResultsLogic.ValueKind, value: String, globalRiderId: String? = null) = UciResultsLogic.ResultRowVM(
        rank = rank, rankBadge = badge, isOut = rank == null, riderName = rider, countryCode = country.orEmpty(),
        teamName = team.orEmpty(), team = matcher.match(team), uciPoints = points, valueKind = kind, valueText = value, rowGap = "",
        globalRiderId = globalRiderId, linkRiderId = globalRiderId)

    /**
     * Momento en que una categoría sin resultados deja de emitirse en directo:
     * llegada estimada + 30 min, como las jornadas de carretera. Sin duración
     * reglamentaria verificada cuenta 60 min; sin hora de salida, las 06:00 UTC
     * del día siguiente a la fecha de la categoría.
     */
    fun concludedAt(race: CxRace, category: CxCategory): Instant? {
        val start = CyclocrossLogic.parseInstant(category.startTimeUtc)
        if (start != null) return (CyclocrossLogic.timing(race, category, start).estimatedEnd ?: start.plusSeconds(3600)).plusSeconds(1800)
        return runCatching { LocalDate.parse(category.dateKey ?: race.dateKey) }.getOrNull()
            ?.plusDays(1)?.atTime(6, 0)?.toInstant(ZoneOffset.UTC)
    }

    /**
     * Orden del programa: fecha de la categoría, hora de salida (sin hora al
     * final) y, a igualdad, el orden CX.
     */
    fun programmeOrder(race: CxRace, categories: List<CxCategory>): List<CxCategory> = categories.sortedWith(
        compareBy<CxCategory> { it.dateKey ?: race.dateKey }
            .thenBy { CyclocrossLogic.parseInstant(it.startTimeUtc) ?: Instant.MAX }
            .thenBy { CyclocrossLogic.categories.indexOf(it.category) })

    /**
     * Estado de cada categoría real de la ficha para TV y Revive, en el orden
     * del programa. Sin categorías, una unidad de carrera sin código a la que
     * solo aplican las filas sin categoría. El paso del tiempo sin resultados
     * retira el directo pero no activa Revive.
     */
    fun mediaUnits(detail: CxDetail, at: Instant): List<CxMediaUnit> {
        val race = detail.race
        val actual = actualCategories(detail)
        val categories = programmeOrder(race, race.categories.filter { it.category in actual })
        if (categories.isEmpty()) {
            val concluded = concludedAt(race, CxCategory("", dateKey = race.endDateKey ?: race.dateKey))?.let { at >= it } ?: false
            return listOf(CxMediaUnit(null, race.isCancelled, hasResults = false, concluded = concluded))
        }
        return categories.map { category ->
            val hasResults = category.resultsStatus in listOf("official", "provisional") && detail.results.any { it.category == category.category }
            val concluded = concludedAt(race, category)?.let { at >= it } ?: false
            CxMediaUnit(category.category, race.isCancelled || category.isCancelled, hasResults, concluded)
        }
    }

    /** Emisiones visibles en la región del usuario (`filterBroadcastsByRegion`). */
    fun regionBroadcasts(rows: List<CxBroadcast>, allowedGroups: Set<String>): List<CxBroadcast> =
        rows.filter { RaceLogic.broadcastMatchesRegion(it.country, allowedGroups) }

    /** Estados de TV que el badge muestra como chip sin enlace, con prioridad
     *  sobre las emisiones (`TVBadge` de carretera). */
    val TV_STATUS_CHIPS = setOf("none", "unavailable_es", "pending")
    private val TV_STATUS_CONFIRMED = setOf("confirmed_time", "confirmed_notime")

    /** Estado de TV mostrado como chip; en inglés `unavailable_es` no se
     *  muestra, como en el `TVBadge` de carretera. */
    private fun tvStatusChip(status: String?, english: Boolean): String? =
        status?.takeIf { it in TV_STATUS_CHIPS && !(english && it == "unavailable_es") }

    /**
     * Badge de TV de la tarjeta de la agenda para [dateKey], con la regla del
     * `TVBadge` de carretera. Solo se evalúa mientras quede alguna categoría
     * del día en directo (sin resultados, sin cancelación y antes de
     * [concludedAt]); después no hay badge.
     *
     * - `none`, `unavailable_es` y `pending`: chip de estado sin enlace,
     *   aunque haya emisiones. En inglés, `unavailable_es` no muestra badge.
     * - Emisiones de la región ([allowedGroups]) con URL válida aplicables a
     *   las categorías en directo: hora de la primera emisión del día (o «TV»
     *   sin hora); «En directo» solo con `confirmed_time` y la primera emisión
     *   empezada. El enlace va a la primera emisión y, al alcanzarse la hora
     *   de otra posterior de una categoría aún en directo, a la última que ha
     *   empezado. Sin horas, la primera por orden.
     * - `confirmed_time`/`confirmed_notime` sin ninguna emisión aplicable de
     *   ninguna región: «TV» sin enlace (cobertura sin canal aún). Con
     *   emisiones aplicables, todas de otra región: sin badge.
     *
     * Espejo de `cxAgendaBroadcast` (web).
     */
    fun agendaBroadcast(
        race: CxRace,
        dateKey: String,
        allowedGroups: Set<String>,
        at: Instant,
        english: Boolean = LocaleHolder.current.language == "en",
    ): CxAgendaTV? {
        val categories = CyclocrossLogic.categoriesOn(race, dateKey)
        if (race.isCancelled || categories.isEmpty()) return null
        val open = categories.filterNot { it.isCancelled }
        val live = open.filter { category ->
            category.resultsStatus !in listOf("official", "provisional") && concludedAt(race, category)?.let { at < it } != false
        }
        if (live.isEmpty()) return null
        if (race.tvStatus in TV_STATUS_CHIPS) return tvStatusChip(race.tvStatus, english)?.let { CxAgendaTV(it) }
        val linked = race.broadcasts.mapNotNull { row -> link(row.url)?.let { row to it } }
            .sortedWith(compareBy<Pair<CxBroadcast, String>> { it.first.sortOrder }.thenBy { it.first.id })
        val rows = linked.filter { (row) -> RaceLogic.broadcastMatchesRegion(row.country, allowedGroups) }
        fun rowsFor(source: List<Pair<CxBroadcast, String>>, codes: Set<String>) = source
            .filter { (row) -> codes.isNotEmpty() && (row.category.isNullOrEmpty() || row.category in codes) }
            .distinctBy { (row, url) -> listOf(row.category.orEmpty(), url, row.country ?: "ALL", row.channel.orEmpty()) }
        val liveCodes = live.map { it.category }.toSet()
        val tv = rowsFor(rows, liveCodes)
        if (tv.isEmpty()) {
            val confirmedWithoutChannel = race.tvStatus in TV_STATUS_CONFIRMED && rowsFor(linked, liveCodes).isEmpty()
            return if (confirmedWithoutChannel) CxAgendaTV(race.tvStatus) else null
        }
        fun time(row: CxBroadcast): Instant = CyclocrossLogic.parseInstant(row.startTimeUtc) ?: Instant.MAX
        fun earliest(list: List<Pair<CxBroadcast, String>>) = list.minByOrNull { time(it.first) }
        val first = earliest(rowsFor(rows, open.map { it.category }.toSet())) ?: earliest(tv)!!
        val started = tv.filter { time(it.first) <= at }
        // A igualdad de hora, la posterior en el orden (criterio de la web).
        val current = started.lastOrNull { time(it.first) == started.maxOf { row -> time(row.first) } } ?: earliest(tv)!!
        val showLive = race.tvStatus == "confirmed_time" && time(first.first) <= at
        return CxAgendaTV(race.tvStatus, current.first, current.second, first.first.startTimeUtc, showLive)
    }

    /**
     * Pruebas de [date] en el orden elegido, espejo de `cxSortDayRaces` (web).
     * Categoría: orden de la agenda, con las destacadas primero. Hora TV y
     * Hora de meta: por esa hora, sin hora al final y, a igualdad, el orden
     * canónico sin destacadas, como Hoy de carretera.
     */
    fun agendaRaces(races: List<CxRace>, date: String, featured: Set<String>, sort: CxAgendaSort, allowedGroups: () -> Set<String>): List<CxRace> {
        if (sort == CxAgendaSort.CATEGORY) return CyclocrossLogic.racesOn(races, date, featured)
        val canonical = CyclocrossLogic.racesOn(races, date)
        if (sort == CxAgendaSort.TV_TIME) {
            val groups = allowedGroups()
            return canonical.map { it to agendaTvKey(it, date, groups) }
                .sortedWith(compareBy({ it.second.first }, { it.second.second }))
                .map { it.first }
        }
        return canonical.sortedBy { agendaFinish(it, date) ?: Instant.MAX }
    }

    /**
     * Clave del orden por TV: 0 con emisión con hora (la primera del día), 1
     * con emisión sin hora, 2 con TV pendiente (`pending`) y 3 el resto. Cuenta
     * las emisiones de la región con URL válida que aplican a una categoría no
     * cancelada del día, con independencia de la hora actual: el orden no
     * cambia cuando el badge desaparece. Espejo de `cxAgendaTvKey` (web).
     */
    fun agendaTvKey(race: CxRace, date: String, allowedGroups: Set<String>): Pair<Int, Instant> {
        val codes = CyclocrossLogic.categoriesOn(race, date).filterNot { it.isCancelled }.map { it.category }.toSet()
        if (race.isCancelled || codes.isEmpty()) return 3 to Instant.MAX
        val rows = regionBroadcasts(race.broadcasts, allowedGroups)
            .filter { link(it.url) != null && (it.category.isNullOrEmpty() || it.category in codes) }
        rows.mapNotNull { CyclocrossLogic.parseInstant(it.startTimeUtc) }.minOrNull()?.let { return 0 to it }
        // Como tvTier de carretera: «pendiente» antes que la emisión sin hora.
        if (race.tvStatus == "pending") return 2 to Instant.MAX
        return (if (rows.isNotEmpty()) 1 else 3) to Instant.MAX
    }

    /** Fin estimado de la prueba en [date]: la llegada más tardía de sus
     *  categorías no canceladas con hora (duración reglamentaria verificada o
     *  60 min). null sin horas o con la prueba cancelada. */
    fun agendaFinish(race: CxRace, date: String): Instant? {
        if (race.isCancelled) return null
        return CyclocrossLogic.categoriesOn(race, date).filterNot { it.isCancelled }.mapNotNull { category ->
            CyclocrossLogic.parseInstant(category.startTimeUtc)?.let { start ->
                CyclocrossLogic.timing(race, category, start).estimatedEnd ?: start.plusSeconds(3600)
            }
        }.maxOrNull()
    }

    /** Badge de resumen de la tarjeta de la agenda: primer vídeo de YouTube de la
     *  prueba aplicable a las categorías del día (sin categoría o de una de
     *  ellas); sin ninguno, la primera emisión de la región que la ficha ya
     *  muestra como vídeo. Una prueba cancelada no lo muestra. Espejo de
     *  `cxAgendaVideo`. */
    fun agendaVideo(race: CxRace, dateKey: String, allowedGroups: Set<String>): CxVideo? {
        val codes = CyclocrossLogic.categoriesOn(race, dateKey).map { it.category }.toSet()
        if (race.isCancelled || codes.isEmpty()) return null
        fun appliesToDay(code: String?) = code.isNullOrEmpty() || code in codes
        race.videos.sortedWith(compareBy({ it.sortOrder }, { it.id })).firstOrNull {
            appliesToDay(it.category) && youtubeVideoId(it.url) != null
        }?.let { return it }
        // Estado de todas las categorías de la prueba: una emisión global
        // espera a la última, aunque sea de otro día.
        val actual = actualCategories(CxDetail(race)).toSet()
        val units = race.categories.filter { it.category in actual }.map {
            CxMediaUnit(it.category, race.isCancelled || it.isCancelled, it.resultsStatus in listOf("official", "provisional"), concluded = true)
        }
        return replayVideoRows(race.broadcasts, units, allowedGroups).firstOrNull { (row) -> appliesToDay(row.category) }
            ?.let { (row, id) -> fullRaceVideo(row, id) }
    }

    /** Badge de dorsales de la tarjeta de la agenda: primera categoría del día
     *  con lista cargada sin resultados ni cancelación. Desaparece, aunque
     *  falten resultados, cuando ninguna categoría del día sigue en disputa
     *  (sin cancelar, sin resultados y antes de [concludedAt]). Solo cuenta
     *  el horario de las categorías, haya o no emisiones. Espejo de
     *  `cxAgendaStartlistCategory`. */
    fun agendaStartlistCategory(race: CxRace, dateKey: String, at: Instant): CxCategory? {
        if (race.isCancelled) return null
        val categories = CyclocrossLogic.categoriesOn(race, dateKey)
        val live = categories.any { category ->
            !category.isCancelled && category.resultsStatus !in listOf("official", "provisional") &&
                concludedAt(race, category)?.let { at < it } != false
        }
        if (!live) return null
        return categories.firstOrNull {
            it.startlistImportedAt != null && categoryCardState(race, it, at) !in setOf(CxCategoryCardState.RESULTS, CxCategoryCardState.CANCELLED)
        }
    }

    /**
     * TV en directo y Revive de la ficha. La lista de TV reúne las filas que
     * aplican a alguna categoría en directo, de todas las regiones, y la vista
     * pinta `tv` sin volver a filtrar. Revive toma las filas de la región con
     * resultados o cancelación y el criterio de carretera (o Sporza), sin
     * repetir las que siguen en directo por otra categoría. El estado de TV
     * `pending`, `none` o `unavailable_es` (este, no en inglés) se conserva
     * mientras quede alguna categoría en directo. Los bloques de TV y las filas
     * de Revive siguen el orden canónico de categorías ([categoryRank]); solo
     * [mediaUnits] y la lista de horarios conservan el orden del programa.
     */
    fun programmeMedia(
        detail: CxDetail,
        allowedGroups: Set<String>,
        showAll: Boolean = false,
        at: Instant = Instant.now(),
        english: Boolean = LocaleHolder.current.language == "en",
    ): CxMediaSelection {
        val units = mediaUnits(detail, at)
        fun applies(row: CxBroadcast, unit: CxMediaUnit) = row.category.isNullOrEmpty() || row.category == unit.code
        val rows = detail.broadcasts.mapNotNull { row -> link(row.url)?.let { row to it } }
            .sortedWith(compareBy<Pair<CxBroadcast, String>> { it.first.sortOrder }.thenBy { it.first.id })
        val live = units.filter { it.live }
        val liveRows = rows.filter { (row) -> live.any { applies(row, it) } }
        val tv = liveRows.distinctBy { (row, url) -> listOf(row.category.orEmpty(), url, row.country ?: "ALL", row.channel.orEmpty()) }
            .map { (row, url) -> CxTVRow(row, url, !RaceLogic.broadcastMatchesRegion(row.country, allowedGroups)) }
        val visible = if (showAll) tv else tv.filterNot { it.foreign }
        val groups = buildList {
            visible.filter { it.broadcast.category.isNullOrEmpty() }.takeIf { it.isNotEmpty() }?.let { add(CxTVGroup(null, it)) }
            // Un bloque por categoría en directo en el orden ME, WE, MU, WU, MJ, WJ,
            // no en el del programa (decisión de Dani, 2026-11-14).
            for (unit in live.sortedBy { categoryRank(it.code) }) {
                val code = unit.code ?: continue
                visible.filter { it.broadcast.category == code }.takeIf { it.isNotEmpty() }?.let { add(CxTVGroup(code, it)) }
            }
        }
        val liveIds = liveRows.map { it.first.id }.toSet()
        fun replay(row: CxBroadcast, unit: CxMediaUnit) = if (unit.cancelled) row.showInRevive
            else RaceLogic.isReviveBroadcast(row.channel, row.url, row.showInRevive) || row.isSporza
        // Las emisiones que ya figuran en Vídeos no se repiten en Revive.
        val videoIds = replayVideoRows(rows.map { it.first }, units, allowedGroups).map { it.first.id }.toSet()
        val revive = rows.filter { (row) ->
            row.id !in liveIds && row.id !in videoIds && RaceLogic.broadcastMatchesRegion(row.country, allowedGroups) &&
                units.any { it.finished && applies(row, it) && replay(row, it) }
        }.distinctBy { it.second }.map { (row, url) -> CxReplayLink(row.channel ?: "TV", url, row.sortOrder, row.category?.takeIf { it.isNotEmpty() }) }
        // Como la TV: primero las filas comunes y después las de cada categoría
        // en el orden ME, WE, MU, WU, MJ, WJ (decisión de Dani, 2026-11-14), con
        // orden estable; la vista encabeza cada bloque.
        val sortedRevive = revive.sortedBy { categoryRank(it.category) }
        val tvStatus = tvStatusChip(detail.race.tvStatus, english)?.takeIf { live.isNotEmpty() }
        return CxMediaSelection(groups, sortedRevive, hasHiddenTV = tv.any { it.foreign }, showsLiveTV = tv.isNotEmpty(), tvStatus = tvStatus)
    }
}

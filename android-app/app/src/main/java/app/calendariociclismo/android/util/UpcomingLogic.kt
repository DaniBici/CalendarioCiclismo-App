package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxRound
import app.calendariociclismo.android.data.model.CxRoundEntry
import app.calendariociclismo.android.data.model.CxRoundRow
import app.calendariociclismo.android.data.model.CxTournament
import app.calendariociclismo.android.data.model.Race
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters
import java.util.Locale
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull

// ─────────────────────────────────────────────────────────────────
//  PRÓXIMAS — lógica pura de selección y formato (Ciclocross y Carretera)
//  Espejo de `js/services/proximas.js`, `js/services/proximas-road.js`,
//  `js/proximas-cx.js`, `js/proximas-road.js` y `js/proximas-html.js`,
//  y de `Services/UpcomingLogic.swift` en iOS.
// ─────────────────────────────────────────────────────────────────

/** Fila cruda de PostgREST para derivar `hasProfile` y `hasRoute` sin descargar los puntos del perfil. */
@Serializable
data class UpcomingRoadDayRaw(
    val id: String,
    val raceId: String? = null,
    val dateKey: String,
    val stageNumber: Int? = null,
    val isRestDay: Boolean = false,
    val isCancelledDay: Boolean = false,
    val tvStatus: String? = null,
    val routeGpxUrl: String? = null,
    val profileNotViewable: Boolean = false,
    val finishLocation: String? = null,
    val finishLocationEn: String? = null,
    val estimatedFinishTimeUtc: String? = null,
    val startOrderImportedAt: String? = null,
    val profilePoint: JsonElement? = null,
) {
    fun toSummary(): UpcomingRoadDay = UpcomingRoadDay(
        id = id,
        raceId = raceId,
        dateKey = dateKey,
        stageNumber = stageNumber,
        isRestDay = isRestDay,
        isCancelledDay = isCancelledDay,
        tvStatus = tvStatus,
        hasProfile = profilePoint != null && profilePoint !is JsonNull && !profileNotViewable,
        hasRoute = !routeGpxUrl.isNullOrBlank(),
        finishLocation = finishLocation,
        finishLocationEn = finishLocationEn,
        estimatedFinishTimeUtc = estimatedFinishTimeUtc,
        hasStartOrder = !startOrderImportedAt.isNullOrEmpty(),
    )
}

/** Resumen persistido de una jornada publicada para Próximas de carretera. */
@Serializable
data class UpcomingRoadDay(
    val id: String,
    val raceId: String? = null,
    val dateKey: String,
    val stageNumber: Int? = null,
    val isRestDay: Boolean = false,
    val isCancelledDay: Boolean = false,
    val tvStatus: String? = null,
    val hasProfile: Boolean = false,
    val hasRoute: Boolean = false,
    val finishLocation: String? = null,
    val finishLocationEn: String? = null,
    /** Meta prevista (UTC); nula si la jornada no la tiene. */
    val estimatedFinishTimeUtc: String? = null,
    /** Orden de salida importado (`startOrderImportedAt`). */
    val hasStartOrder: Boolean = false,
)

/** Prueba o campeonato agrupado de carretera para Próximas. */
data class UpcomingRoadEvent(
    val id: String,
    val race: Race,
    val name: String,
    val nameEn: String?,
    val startDate: String,
    val endDate: String,
    val gender: String?,
    val days: List<UpcomingRoadDay>,
    val members: List<Race>,
    val isGroup: Boolean,
) {
    val uciCategory: String? get() = race.uciCategory
    val countryCode: String? get() = race.countryCode
    val logoUrl: String? get() = race.logoUrl
    val hideFlag: Boolean get() = race.hideFlag
    val isGrandTour: Boolean get() = race.isGrandTour
    val raceFormat: String? get() = race.raceFormat
    val startlistImportedAt: String?
        get() = race.startlistImportedAt?.takeIf { it.isNotEmpty() }
            ?: members.firstNotNullOfOrNull { it.startlistImportedAt?.takeIf { s -> s.isNotEmpty() } }
    val startlistProvisional: Boolean
        get() = if (race.startlistImportedAt != null) race.startlistProvisional == true
        else members.firstOrNull { it.startlistImportedAt != null }?.startlistProvisional == true

    val liveDays: List<UpcomingRoadDay>
        get() = days.filter { !it.isRestDay && !it.isCancelledDay }

    val isStageRace: Boolean
        get() = raceFormat != "one_day" && !isGroup

    val singleDay: UpcomingRoadDay?
        get() {
            val live = liveDays
            return if (!isStageRace && !isGroup && live.size == 1) live[0] else null
        }

    val localizedName: String
        get() = if (LocaleHolder.shouldShowEnglishContent && !nameEn.isNullOrEmpty()) nameEn else name

    val singleDayPlace: String?
        get() {
            val day = singleDay ?: return null
            val en = LocaleHolder.current.language == "en"
            val value = if (en) day.finishLocationEn?.takeIf { it.isNotEmpty() } ?: day.finishLocation else day.finishLocation
            return value?.takeIf { it.isNotEmpty() }
        }
}

enum class UpcomingMaterialKind {
    LIST, START_ORDER, SCHEDULE, GUIDE, MAP, ROUTE, PROFILE, TV, VIDEOS, RESULTS
}

data class UpcomingMaterial(
    val kind: UpcomingMaterialKind,
    val label: String,
    val isProvisionalList: Boolean = false,
    val isPluralProfile: Boolean = false,
)

/**
 * Datos que los materiales de Próximas necesitan además de la propia prueba: la
 * hora de la pantalla y lo leído de clasificaciones y vídeos. Un conjunto null
 * significa que la consulta no se pudo leer; entonces no se aplica lo que dependa
 * de él.
 */
data class UpcomingMediaFacts(
    val now: Instant,
    val roadResultDayIds: Set<String>? = null,
    val roadVideoDayIds: Set<String>? = null,
    val cxVideoRaceIds: Set<String>? = null,
)

data class UpcomingDaySection<T>(
    val date: String,
    val cards: List<T>,
    val grouped: List<T>,
)

data class UpcomingLaterSection<T>(
    val feature: List<T>,
    val featureGrouped: List<T> = emptyList(),
    val rows: List<T>,
) {
    val isEmpty: Boolean get() = feature.isEmpty() && rows.isEmpty()
}

data class UpcomingSections<T>(
    val week: List<UpcomingDaySection<T>>,
    val weekIsNext: Boolean,
    val later: UpcomingLaterSection<T>,
    val recent: List<T>,
) {
    val isEmpty: Boolean get() = week.isEmpty() && later.isEmpty && recent.isEmpty()
}

object UpcomingLogic {
    const val LATER_DAYS = 60
    const val FETCH_AHEAD_DAYS = 70
    const val RECENT_DAYS = 3
    const val MAX_ROWS = 10
    const val MAX_RECENT = 5
    const val MAX_CHAMPIONSHIPS_PER_DAY = 5
    const val ROAD_WEEK_MIN_CARDS = 4
    const val ROAD_RECENT_MIN = 3

    private fun <T> capChampionships(list: List<T>, isChampionship: (T) -> Boolean): Pair<List<T>, List<T>> {
        val kept = mutableListOf<T>()
        val overflow = mutableListOf<T>()
        var champs = 0
        for (item in list) {
            if (isChampionship(item)) {
                if (champs < MAX_CHAMPIONSHIPS_PER_DAY) {
                    kept.add(item)
                    champs++
                } else {
                    overflow.add(item)
                }
            } else {
                kept.add(item)
            }
        }
        return kept to overflow
    }

    private fun <T> capRowsChampionships(list: List<T>, isChampionship: (T) -> Boolean, dateOf: (T) -> String): List<T> {
        val byDate = mutableMapOf<String, Int>()
        val kept = mutableListOf<T>()
        for (item in list) {
            if (isChampionship(item)) {
                val key = dateOf(item)
                val count = byDate[key] ?: 0
                if (count >= MAX_CHAMPIONSHIPS_PER_DAY) continue
                byDate[key] = count + 1
            }
            kept.add(item)
        }
        return kept
    }

    fun addDays(dateKey: String, days: Int): String =
        runCatching { LocalDate.parse(dateKey).plusDays(days.toLong()).toString() }.getOrDefault(dateKey)

    fun dayDiff(from: String, to: String): Int =
        runCatching { ChronoUnit.DAYS.between(LocalDate.parse(from), LocalDate.parse(to)).toInt() }.getOrDefault(0)

    /** Domingo de la semana de `dateKey`: la semana va de lunes a domingo. */
    fun endOfWeek(dateKey: String): String =
        runCatching { LocalDate.parse(dateKey).with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY)).toString() }.getOrDefault(dateKey)

    // MARK: - Ciclocross

    fun cxTier(race: CxRace): Int {
        val rank = CyclocrossLogic.classRank(race)
        return when {
            rank <= 2 -> 0
            rank == 3 -> 1
            rank == 5 || rank == 6 -> 2
            rank == 4 -> 3
            else -> 4
        }
    }

    fun cxSpan(race: CxRace): Pair<String, String> {
        val dates = (CyclocrossLogic.dates(race) + listOfNotNull(race.dateKey, race.endDateKey))
            .filter { it.isNotEmpty() }
            .sorted()
        val start = dates.firstOrNull() ?: race.dateKey
        val end = dates.lastOrNull() ?: race.endDateKey ?: race.dateKey
        return start to end
    }

    private val cxCompare = Comparator<CxRace> { a, b ->
        val r = CyclocrossLogic.classRank(a).compareTo(CyclocrossLogic.classRank(b))
        if (r != 0) return@Comparator r
        if (a.raceClass == "CN" && b.raceClass == "CN") {
            val c = ChampionshipsConfig.cxCountryIndex(a.countryCode).compareTo(ChampionshipsConfig.cxCountryIndex(b.countryCode))
            if (c != 0) return@Comparator c
        }
        val d = a.dateKey.compareTo(b.dateKey)
        if (d != 0) return@Comparator d
        a.name.compareTo(b.name, ignoreCase = true)
    }

    private val cxByDate = Comparator<CxRace> { a, b ->
        val s = cxSpan(a).first.compareTo(cxSpan(b).first)
        if (s != 0) s else cxCompare.compare(a, b)
    }

    fun cxGroupedLabel(items: List<CxRace>): String {
        val count = items.size
        val champs = items.count(::cxIsChampionship)
        return when {
            champs > 0 && champs == count -> if (count == 1) {
                LocaleHolder.t("1 campeonato más", "1 more championship")
            } else {
                LocaleHolder.t("$count campeonatos más", "$count more championships")
            }
            champs > 0 -> if (count == 1) {
                LocaleHolder.t("1 prueba más", "1 more race")
            } else {
                LocaleHolder.t("$count pruebas más", "$count more races")
            }
            else -> if (count == 1) {
                LocaleHolder.t("1 prueba nacional más", "1 more national race")
            } else {
                LocaleHolder.t("$count pruebas nacionales más", "$count more national races")
            }
        }
    }

    fun roadGroupedLabel(items: List<UpcomingRoadEvent>): String {
        val count = items.size
        val champs = items.count(::roadIsChampionship)
        return if (champs > 0 && champs == count) {
            if (count == 1) {
                LocaleHolder.t("1 campeonato más", "1 more championship")
            } else {
                LocaleHolder.t("$count campeonatos más", "$count more championships")
            }
        } else {
            if (count == 1) {
                LocaleHolder.t("1 prueba más", "1 more race")
            } else {
                LocaleHolder.t("$count pruebas más", "$count more races")
            }
        }
    }

    fun cxRoundsFromRaces(races: List<CxRace>, season: String): Map<String, CxRound> {
        val rows = races.map { r ->
            CxRoundRow(
                id = r.id,
                tournamentId = r.tournamentId,
                dateKey = r.dateKey,
                seasonKey = r.seasonKey,
                categories = r.categories.map { CxRoundEntry(it.dateKey, it.startTimeUtc) },
                isCancelled = r.isCancelled,
            )
        }
        return CyclocrossLogic.tournamentRounds(rows, season)
    }

    fun proximasCx(rows: List<CxRace>, todayKey: String, filtered: Boolean = false): UpcomingSections<CxRace> {
        val races = rows.filter(CxPresentation::listedInAgenda).map { it to cxSpan(it) }
        val weekEnd = endOfWeek(todayKey)
        val laterEnd = addDays(todayKey, LATER_DAYS)
        val recentStart = addDays(todayKey, -RECENT_DAYS)

        val byDay = linkedMapOf<String, MutableList<CxRace>>()
        for ((race, span) in races) {
            val (start, end) = span
            if (end < todayKey || start > weekEnd) continue
            val day = if (start < todayKey) todayKey else start
            byDay.getOrPut(day) { mutableListOf() }.add(race)
        }
        var week = byDay.keys.sorted().map { date ->
            val list = byDay.getValue(date).sortedWith(cxCompare)
            val (kept, _) = capChampionships(list.filter { cxTier(it) < 4 }, ::cxIsChampionship)
            val promotedIds = if (filtered) {
                val needed = (2 - kept.size).coerceAtLeast(0)
                list.filter { cxTier(it) == 4 }.take(needed).mapTo(mutableSetOf()) { it.id }
            } else {
                emptySet()
            }
            val cardIds = kept.mapTo(mutableSetOf()) { it.id }.apply { addAll(promotedIds) }
            UpcomingDaySection(
                date = date,
                cards = list.filter { it.id in cardIds },
                grouped = list.filterNot { it.id in cardIds },
            )
        }

        var eligible = races
            .filter { (_, span) -> span.first > weekEnd && span.first <= laterEnd }
            .map { it.first }
            .sortedWith(cxByDate)
        fun pickFeature(list: List<CxRace>): List<CxRace> {
            val top = list.minOfOrNull(::cxTier) ?: return emptyList()
            val first = list.firstOrNull { cxTier(it) == top } ?: return emptyList()
            val firstStart = cxSpan(first).first
            return list.filter { cxTier(it) == top && cxSpan(it).first == firstStart }
        }

        var feature = pickFeature(eligible)
        var weekIsNext = false
        // Sin pruebas de hoy al domingo, la destacada de «Más adelante» sube a «Próxima cita» y no se repite abajo.
        if (week.isEmpty() && feature.isNotEmpty()) {
            val (kept, overflow) = capChampionships(feature, ::cxIsChampionship)
            week = listOf(UpcomingDaySection(date = cxSpan(feature[0]).first, cards = kept, grouped = overflow))
            weekIsNext = true
            val promotedIds = feature.mapTo(mutableSetOf()) { it.id }
            eligible = eligible.filterNot { it.id in promotedIds }
            feature = pickFeature(eligible)
        }
        val featureIds = feature.mapTo(mutableSetOf()) { it.id }
        val (featureCards, featureGrouped) = capChampionships(feature, ::cxIsChampionship)
        val laterRows = capRowsChampionships(
            eligible.filterNot { it.id in featureIds },
            ::cxIsChampionship,
            dateOf = { cxSpan(it).first },
        )
        val later = UpcomingLaterSection(
            feature = featureCards,
            featureGrouped = featureGrouped,
            rows = laterRows.take(MAX_ROWS),
        )

        var recent = races
            .filter { (_, span) -> span.second < todayKey && span.second >= recentStart }
            .map { it.first }
            .sortedWith { a, b ->
                val t = cxTier(a).compareTo(cxTier(b))
                if (t != 0) return@sortedWith t
                val e = cxSpan(b).second.compareTo(cxSpan(a).second)
                if (e != 0) return@sortedWith e
                cxCompare.compare(a, b)
            }
            .take(MAX_RECENT)
        // Un mínimo, como Últimos resultados y Vídeos: con menos de MAX_RECENT, se completa con las últimas terminadas
        // antes de esos días que pasen el filtro, de cualquier fecha.
        if (recent.size < MAX_RECENT) {
            recent = recent + races
                .filter { (_, span) -> span.second < recentStart }
                .map { it.first }
                .sortedWith { a, b ->
                    val e = cxSpan(b).second.compareTo(cxSpan(a).second)
                    if (e != 0) return@sortedWith e
                    val t = cxTier(a).compareTo(cxTier(b))
                    if (t != 0) return@sortedWith t
                    cxCompare.compare(a, b)
                }
                .take(MAX_RECENT - recent.size)
        }
        return UpcomingSections(week = week, weekIsNext = weekIsNext, later = later, recent = recent)
    }

    fun cxMaterials(race: CxRace, media: UpcomingMediaFacts): List<UpcomingMaterial> {
        if (cxComplete(race)) {
            return if (media.cxVideoRaceIds?.contains(race.id) == true) listOf(videosMaterial()) else emptyList()
        }
        val activeCategories = race.categories.filterNot { it.isCancelled }
        val docTypes = race.assets.mapNotNull { it.type }.toSet()
        val result = mutableListOf<UpcomingMaterial>()
        if (activeCategories.any { !it.startlistImportedAt.isNullOrEmpty() }) {
            result.add(UpcomingMaterial(UpcomingMaterialKind.LIST, LocaleHolder.t("Dorsales", "Startlist")))
        }
        if (activeCategories.any { !it.startTimeUtc.isNullOrEmpty() }) {
            result.add(UpcomingMaterial(UpcomingMaterialKind.SCHEDULE, LocaleHolder.t("Horarios", "Schedule")))
        }
        if ("technicalGuide" in docTypes) {
            result.add(UpcomingMaterial(UpcomingMaterialKind.GUIDE, LocaleHolder.t("Libro de ruta", "Technical guide")))
        }
        if ("map" in docTypes) {
            result.add(UpcomingMaterial(UpcomingMaterialKind.MAP, LocaleHolder.t("Mapa", "Map")))
        }
        when (cxEndMedia(race, media)) {
            EndMedia.VIDEOS -> result.add(videosMaterial())
            EndMedia.NONE -> Unit
            EndMedia.TV -> if (race.tvStatus == "confirmed_time" || race.tvStatus == "confirmed_notime" || race.broadcasts.isNotEmpty()) {
                result.add(UpcomingMaterial(UpcomingMaterialKind.TV, "TV"))
            }
        }
        return result
    }

    private val tournamentShortList = listOf(
        Triple("uci-world-cup", "C. del Mundo", "World Cup"),
        Triple("x2o-trofee", "X2O", "X2O"),
        Triple("telenet-superprestige", "SP", "SP"),
        Triple("janev-cup", "Janev", "Janev"),
        Triple("coupe-de-france", "C. Francia", "Coupe de France"),
        Triple("copa-espana", "CdE", "Spanish Cup"),
        Triple("copa-catalana", "Copa Cat", "Copa Cat"),
        Triple("superprestixio", "Sp Gal", "Sp Gal"),
        Triple("copa-fcpa", "Copa FCPA", "Copa FCPA"),
        Triple("copa-comunidad-madrid", "Copa MAD", "Copa MAD"),
        Triple("copa-aragon", "Copa ARA", "Copa ARA"),
        Triple("challenge-cx-cv", "CX CV", "CX CV"),
        Triple("giro-regioni", "G. Regioni", "G. Regioni"),
        Triple("torneo-federacion-vasca", "T. ETxF", "T. ETxF"),
    )

    fun shortTournamentName(tournament: CxTournament): String? {
        val slug = tournament.slug.lowercase(Locale.ROOT)
        val entry = tournamentShortList.firstOrNull { slug.startsWith(it.first) } ?: return null
        return if (LocaleHolder.current.language == "en") entry.third else entry.second
    }

    fun cxIsChampionship(race: CxRace): Boolean = race.raceClass in setOf("CN", "CC", "CM")

    fun cxEffectiveLogoUrl(race: CxRace): String? = CxPresentation.logo(race)

    fun cxFlagIsLogo(race: CxRace): Boolean = cxIsChampionship(race) && cxEffectiveLogoUrl(race) == null

    fun cxFirstStartlistCategory(race: CxRace): String {
        val withList = race.categories.filter { !it.isCancelled && !it.startlistImportedAt.isNullOrEmpty() }
        if (withList.any { it.category == "ME" }) return "ME"
        return CyclocrossLogic.categories.firstOrNull { code -> withList.any { it.category == code } } ?: "ME"
    }

    /** Si la prueba CX tiene algo que abrir (misma regla que Hoy y los torneos). */
    fun cxHasInfo(race: CxRace): Boolean = CyclocrossLogic.raceOpen(race)

    /** Etapas de una prueba por etapas en un día de «Esta semana» (misma regla que la web, services/proximas-road.js). */
    sealed interface RoadDayStages {
        /** Por orden; un doble sector lleva sufijo («3A», «3B»). */
        data class Stages(val list: List<Pair<Int, String>>) : RoadDayStages
        /** Ese día solo hay descanso. */
        data object Rest : RoadDayStages
        /** Sin jornadas numeradas ese día: la tarjeta vuelve al recuento de etapas. */
        data object Count : RoadDayStages
    }

    fun roadStagesOnDate(event: UpcomingRoadEvent, dateKey: String): RoadDayStages {
        val onDate = event.days.filter { it.dateKey == dateKey }
        val numbers = onDate.filter { !it.isRestDay && !it.isCancelledDay }.mapNotNull { it.stageNumber }
        if (numbers.isEmpty()) {
            return if (onDate.isNotEmpty() && onDate.all { it.isRestDay }) RoadDayStages.Rest else RoadDayStages.Count
        }
        val letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        val counts = numbers.groupingBy { it }.eachCount()
        return RoadDayStages.Stages(counts.keys.sorted().flatMap { n ->
            val k = counts.getValue(n)
            if (k == 1) listOf(n to "") else (0 until k).map { n to (letters.getOrNull(it)?.toString() ?: "") }
        })
    }

    /** «Etapa 3», «Etapa 3A/3B», «Etapa 3/4»; con prólogo, cada pieza entera («Prólogo/Etapa 1»). */
    fun roadStagesText(list: List<Pair<Int, String>>, stage: String, prologue: String): String =
        if (list.all { it.first != 0 }) {
            "$stage " + list.joinToString("/") { "${it.first}${it.second}" }
        } else {
            list.joinToString("/") { (n, sfx) -> if (n == 0) prologue + (if (sfx.isEmpty()) "" else " $sfx") else "$stage $n$sfx" }
        }

    /** Si la prueba de carretera tiene ficha o información que abrir (misma regla
     *  que el Calendario de Temporada: jornadas publicadas o inscritos; Recientes
     *  siempre abre su ficha/resultados). */
    fun roadHasInfo(event: UpcomingRoadEvent, recent: Boolean = false): Boolean =
        recent || event.liveDays.isNotEmpty() || !event.startlistImportedAt.isNullOrEmpty()

    /**
     * Prueba cuyos inscritos se abren directamente al tocar el evento: sin
     * jornadas publicadas, no cancelada y con lista importada (en campeonatos
     * agrupados, la primera prueba miembro con lista). Null si tiene ficha.
     */
    fun roadDirectStartlistRace(event: UpcomingRoadEvent): Race? {
        if (event.liveDays.isNotEmpty()) return null
        val race = if (event.isGroup) event.members.firstOrNull { it.startlistImportedAt != null } ?: return null
            else event.race
        return race.takeIf { RaceLogic.opensStartlistDirectly(it, hasPublishedDays = false) }
    }

    /** Carrera a abrir al tocar un evento de carretera (en campeonatos agrupados,
     *  la primera prueba miembro con jornadas publicadas). */
    fun roadOpenTarget(event: UpcomingRoadEvent): Race {
        if (event.isGroup) {
            val dayRaceId = event.liveDays.firstOrNull()?.raceId
            if (dayRaceId != null) {
                event.members.firstOrNull { it.id == dayRaceId }?.let { return it }
            }
        }
        return event.race
    }

    /** Pruebas de un campeonato agrupado como eventos sueltos, para las filas del desplegable. */
    fun roadMemberEvents(event: UpcomingRoadEvent): List<UpcomingRoadEvent> {
        if (!event.isGroup) return emptyList()
        return event.members.mapNotNull { race ->
            val start = race.startDate?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
            UpcomingRoadEvent(
                id = race.id,
                race = race,
                name = race.name,
                nameEn = race.nameEn,
                startDate = start,
                endDate = race.endDate ?: start,
                gender = race.gender,
                days = event.days.filter { it.raceId == race.id },
                members = listOf(race),
                isGroup = false,
            )
        }
    }

    // MARK: - Carretera

    fun roadTier(event: UpcomingRoadEvent): Int {
        val rank = RaceLogic.categoryRank(event.uciCategory, event.name, event.countryCode)
        return when {
            rank <= 5.0 -> 0
            rank <= 8.0 -> 1
            rank <= 12.0 -> 2
            else -> 3
        }
    }

    private val groupedChampionshipCategories = setOf("CN", "CC", "WC", "JO", "JC", "JR")
    private val disciplineRegex = Regex(
        """\s+(línea|linea|CRI|contrarreloj|ruta|fondo|time trial|road race|ITT|TTT)\b.*$""",
        RegexOption.IGNORE_CASE,
    )

    private fun baseChampionshipName(name: String?): String =
        name.orEmpty().replace(disciplineRegex, "").trim()

    // Campeonatos del mismo país y año que empiezan más de 7 días después de acabar el anterior son eventos distintos.
    private const val CHAMPIONSHIP_GAP_DAYS = 7

    private fun championshipEventKeys(races: List<Race>): Map<String, String> {
        val buckets = linkedMapOf<String, MutableList<Race>>()
        for (race in races) {
            val cat = race.uciCategory ?: continue
            if (cat !in groupedChampionshipCategories) continue
            val key = "$cat|${race.countryCode.orEmpty()}|${race.year?.toString().orEmpty()}|${baseChampionshipName(race.name)}"
            buckets.getOrPut(key) { mutableListOf() }.add(race)
        }
        val keys = mutableMapOf<String, String>()
        for ((key, list) in buckets) {
            var cluster = 0
            var last: String? = null
            val sorted = list.sortedWith(compareBy<Race>({ it.startDate.orEmpty() }, { it.id }))
            for (race in sorted) {
                val start = race.startDate.orEmpty()
                val end = race.endDate ?: start
                val previous = last
                if (previous != null && dayDiff(previous, start) > CHAMPIONSHIP_GAP_DAYS) {
                    cluster++
                    last = end
                } else if ((last ?: "") < end) {
                    last = end
                }
                keys[race.id] = "$key|$cluster"
            }
        }
        return keys
    }

    fun groupChampionships(
        races: List<Race>,
        daysByRaceId: Map<String, List<UpcomingRoadDay>>,
    ): List<UpcomingRoadEvent> {
        val groupIndex = mutableMapOf<String, Int>()
        val groups = mutableListOf<MutableList<Race>>()
        val slots = mutableListOf<Any>() // Race or Int (group index)
        val eventKeys = championshipEventKeys(races)

        for (race in races) {
            val cat = race.uciCategory
            if (cat == null || cat !in groupedChampionshipCategories) {
                slots.add(race)
                continue
            }
            val key = eventKeys[race.id].orEmpty()
            val idx = groupIndex[key]
            if (idx != null) {
                groups[idx].add(race)
            } else {
                val newIdx = groups.size
                groupIndex[key] = newIdx
                groups.add(mutableListOf(race))
                slots.add(newIdx)
            }
        }

        return slots.mapNotNull { slot ->
            when (slot) {
                is Race -> {
                    val start = slot.startDate?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                    UpcomingRoadEvent(
                        id = slot.id,
                        race = slot,
                        name = slot.name,
                        nameEn = slot.nameEn,
                        startDate = start,
                        endDate = slot.endDate ?: start,
                        gender = slot.gender,
                        days = daysByRaceId[slot.id].orEmpty(),
                        members = listOf(slot),
                        isGroup = false,
                    )
                }
                is Int -> {
                    val members = groups[slot].sortedWith(
                        compareBy<Race>({ it.startDate.orEmpty() }, { it.id }),
                    )
                    val first = members.firstOrNull() ?: return@mapNotNull null
                    val firstStart = first.startDate?.takeIf { it.isNotEmpty() } ?: return@mapNotNull null
                    if (members.size == 1) {
                        UpcomingRoadEvent(
                            id = first.id,
                            race = first,
                            name = first.name,
                            nameEn = first.nameEn,
                            startDate = firstStart,
                            endDate = first.endDate ?: firstStart,
                            gender = first.gender,
                            days = daysByRaceId[first.id].orEmpty(),
                            members = members,
                            isGroup = false,
                        )
                    } else {
                        val start = members.mapNotNull { it.startDate }.minOrNull() ?: firstStart
                        val end = members.mapNotNull { it.endDate ?: it.startDate }.maxOrNull() ?: start
                        val allDays = members.flatMap { daysByRaceId[it.id].orEmpty() }
                        val enBase = baseChampionshipName(first.nameEn).takeIf { it.isNotEmpty() }
                        UpcomingRoadEvent(
                            id = "group:${first.id}",
                            race = first,
                            name = baseChampionshipName(first.name),
                            nameEn = enBase,
                            startDate = start,
                            endDate = end,
                            gender = null,
                            days = allDays,
                            members = members,
                            isGroup = true,
                        )
                    }
                }
                else -> null
            }
        }
    }

    fun roadIsChampionship(event: UpcomingRoadEvent): Boolean =
        event.uciCategory != null && event.uciCategory in groupedChampionshipCategories

    private val roadCompare = Comparator<UpcomingRoadEvent> { a, b ->
        val t = roadTier(a).compareTo(roadTier(b))
        if (t != 0) return@Comparator t
        val r = RaceLogic.categoryRank(a.uciCategory, a.name, a.countryCode)
            .compareTo(RaceLogic.categoryRank(b.uciCategory, b.name, b.countryCode))
        if (r != 0) return@Comparator r
        if (a.uciCategory == "CN" && b.uciCategory == "CN") {
            val c = ChampionshipsConfig.countryIndex(a.countryCode).compareTo(ChampionshipsConfig.countryIndex(b.countryCode))
            if (c != 0) return@Comparator c
        }
        val f = (if (a.gender == "female") 1 else 0).compareTo(if (b.gender == "female") 1 else 0)
        if (f != 0) return@Comparator f
        a.name.compareTo(b.name, ignoreCase = true)
    }

    private val roadByDate = Comparator<UpcomingRoadEvent> { a, b ->
        val s = a.startDate.compareTo(b.startDate)
        if (s != 0) s else roadCompare.compare(a, b)
    }

    fun proximasRoad(
        races: List<Race>,
        daysByRaceId: Map<String, List<UpcomingRoadDay>>,
        todayKey: String,
    ): UpcomingSections<UpcomingRoadEvent> {
        val valid = races.filter { !it.isCancelled && !it.startDate.isNullOrEmpty() }
        val events = groupChampionships(valid, daysByRaceId)

        val weekEnd = endOfWeek(todayKey)
        val laterEnd = addDays(todayKey, LATER_DAYS)
        val recentStart = addDays(todayKey, -RECENT_DAYS)

        val inWeek = events.filter { it.endDate >= todayKey && it.startDate <= weekEnd }
        val strongCount = inWeek.count { roadTier(it) <= 2 }
        val cardTier = if (strongCount < ROAD_WEEK_MIN_CARDS) 3 else 2
        val byDay = linkedMapOf<String, MutableList<UpcomingRoadEvent>>()
        for (event in inWeek) {
            val day = if (event.startDate < todayKey) todayKey else event.startDate
            byDay.getOrPut(day) { mutableListOf() }.add(event)
        }
        var week = byDay.keys.sorted().map { date ->
            val list = byDay.getValue(date).sortedWith(roadCompare)
            val (kept, _) = capChampionships(list.filter { roadTier(it) <= cardTier }, ::roadIsChampionship)
            val cardIds = kept.mapTo(mutableSetOf()) { it.id }
            UpcomingDaySection(
                date = date,
                cards = list.filter { it.id in cardIds },
                grouped = list.filterNot { it.id in cardIds },
            )
        }

        var eligible = events
            .filter { it.startDate > weekEnd && it.startDate <= laterEnd }
            .sortedWith(roadByDate)

        fun pickFeature(list: List<UpcomingRoadEvent>): List<UpcomingRoadEvent> {
            val top = list.minOfOrNull(::roadTier) ?: return emptyList()
            val first = list.firstOrNull { roadTier(it) == top } ?: return emptyList()
            return list.filter { roadTier(it) == top && it.startDate == first.startDate }
        }

        var feature = pickFeature(eligible)
        var weekIsNext = false
        if (week.isEmpty() && feature.isNotEmpty()) {
            val (kept, overflow) = capChampionships(feature, ::roadIsChampionship)
            week = listOf(UpcomingDaySection(date = feature[0].startDate, cards = kept, grouped = overflow))
            weekIsNext = true
            val promotedIds = feature.mapTo(mutableSetOf()) { it.id }
            eligible = eligible.filterNot { it.id in promotedIds }
            feature = pickFeature(eligible)
        }
        val featureIds = feature.mapTo(mutableSetOf()) { it.id }
        val (featureCards, featureGrouped) = capChampionships(feature, ::roadIsChampionship)
        val laterRows = capRowsChampionships(
            eligible.filterNot { it.id in featureIds },
            ::roadIsChampionship,
            dateOf = { it.startDate },
        )
        val later = UpcomingLaterSection(
            feature = featureCards,
            featureGrouped = featureGrouped,
            rows = laterRows.take(MAX_ROWS),
        )

        val finished = events.filter { it.endDate < todayKey && it.endDate >= recentStart }
        val strongFinished = finished.filter { roadTier(it) <= 2 }
        val recentPool = if (strongFinished.size >= ROAD_RECENT_MIN) strongFinished else finished
        var recent = recentPool
            .sortedWith { a, b ->
                val t = roadTier(a).compareTo(roadTier(b))
                if (t != 0) return@sortedWith t
                val e = b.endDate.compareTo(a.endDate)
                if (e != 0) return@sortedWith e
                roadCompare.compare(a, b)
            }
            .take(MAX_RECENT)
        // Un mínimo, como Últimos resultados y Vídeos: con menos de MAX_RECENT, se completa con las últimas terminadas
        // antes de esos días que pasen el filtro, de cualquier fecha.
        if (recent.size < MAX_RECENT) {
            recent = recent + events
                .filter { it.endDate < recentStart }
                .sortedWith { a, b ->
                    val e = b.endDate.compareTo(a.endDate)
                    if (e != 0) e else roadCompare.compare(a, b)
                }
                .take(MAX_RECENT - recent.size)
        }

        return UpcomingSections(week = week, weekIsNext = weekIsNext, later = later, recent = recent)
    }

    /** En cualquier prueba (un día o último día de vuelta por etapas) ya resuelta
     *  con todos sus resultados publicados, se ocultan todos los materiales salvo
     *  Vídeos (y Resultados en la tarjeta). En un día intermedio ya terminado de
     *  una vuelta por etapas, se ocultan los materiales del día acabado (TV, orden
     *  de salida ya disputado y Dorsales al cerrar el 2.º día) y siguen solo los
     *  de las etapas pendientes (o Vídeos si la etapa terminada hoy tiene vídeo). */
    fun roadMaterials(event: UpcomingRoadEvent, media: UpcomingMediaFacts, todayKey: String): List<UpcomingMaterial> {
        val resultDayIds = media.roadResultDayIds
        val complete = resultDayIds != null && roadEventComplete(event, resultDayIds, todayKey)
        if (!event.isGroup && complete) {
            val videoDayIds = media.roadVideoDayIds
            return if (videoDayIds != null && event.days.any { it.id in videoDayIds }) listOf(videosMaterial()) else emptyList()
        }
        val days = event.liveDays
        val stageRace = event.isStageRace
        val todayFinished = stageRace && resultDayIds != null && roadTodayStagesFinished(event, resultDayIds, todayKey)
        val knownResults = resultDayIds.orEmpty()
        val activeDays = if (stageRace && resultDayIds != null) {
            days.filter { it.id !in resultDayIds && it.dateKey >= todayKey }
        } else {
            days
        }
        val result = mutableListOf<UpcomingMaterial>()
        if (event.startlistImportedAt != null && (!stageRace || (if (todayFinished) todayKey < addDays(event.startDate, 1) else todayKey <= addDays(event.startDate, 1)))) {
            val provisional = event.startlistProvisional
            result.add(
                UpcomingMaterial(
                    kind = UpcomingMaterialKind.LIST,
                    label = if (provisional) LocaleHolder.t("Inscritos", "Entries") else LocaleHolder.t("Dorsales", "Startlist"),
                    isProvisionalList = provisional,
                ),
            )
        }
        if (roadStartOrderDay(event, todayKey, knownResults) != null) {
            result.add(UpcomingMaterial(UpcomingMaterialKind.START_ORDER, LocaleHolder.t("Orden de salida", "Start order")))
        }
        if (stageRace && activeDays.any { it.hasRoute }) {
            result.add(UpcomingMaterial(UpcomingMaterialKind.ROUTE, LocaleHolder.t("Recorrido", "Route")))
        }
        // En vueltas por etapas, Perfil solo existe en días de carrera; siempre en singular.
        val hasProfile = if (stageRace) {
            activeDays.any { it.dateKey == todayKey && it.hasProfile }
        } else {
            activeDays.any { it.hasProfile }
        }
        if (hasProfile) {
            result.add(
                UpcomingMaterial(
                    kind = UpcomingMaterialKind.PROFILE,
                    label = LocaleHolder.t("Perfil", "Profile"),
                ),
            )
        }
        if (todayFinished) {
            val videoDayIds = media.roadVideoDayIds
            if (videoDayIds != null && roadTodayLiveStages(event, todayKey).any { it.id in videoDayIds }) {
                result.add(videosMaterial())
            }
        } else {
            when (roadEndMedia(event, media, todayKey)) {
                EndMedia.VIDEOS -> result.add(videosMaterial())
                EndMedia.NONE -> Unit
                EndMedia.TV -> if (activeDays.any { it.tvStatus == "confirmed_time" || it.tvStatus == "confirmed_notime" }) {
                    result.add(UpcomingMaterial(UpcomingMaterialKind.TV, "TV"))
                }
            }
        }
        return result
    }

    /** Jornada con orden de salida de hoy o la siguiente pendiente que lo tenga. */
    fun roadStartOrderDay(
        event: UpcomingRoadEvent,
        todayKey: String,
        resultDayIds: Set<String> = emptySet(),
    ): UpcomingRoadDay? =
        event.liveDays
            .filter { it.hasStartOrder && it.id !in resultDayIds && it.dateKey >= todayKey }
            .minWithOrNull(compareBy({ it.dateKey }, { it.stageNumber ?: 0 }))

    /** Jornada de vídeo a la que lleva «Vídeos»: en un día intermedio ya terminado con vídeo propio, esa etapa;
     *  en una prueba de un día, su jornada; con la vuelta completa, null (abre la competición). */
    fun roadVideoDay(event: UpcomingRoadEvent, media: UpcomingMediaFacts, todayKey: String): UpcomingRoadDay? {
        val resultDayIds = media.roadResultDayIds
        val videoDayIds = media.roadVideoDayIds
        if (event.isStageRace &&
            resultDayIds != null &&
            videoDayIds != null &&
            !roadEventComplete(event, resultDayIds, todayKey) &&
            roadTodayStagesFinished(event, resultDayIds, todayKey)
        ) {
            return roadTodayLiveStages(event, todayKey)
                .filter { it.id in videoDayIds }
                .maxWithOrNull(compareBy({ it.dateKey }, { it.stageNumber ?: 0 }))
        }
        return event.singleDay
    }

    /**
     * «Así está la carrera»: prueba por etapas en curso con clasificaciones de
     * una etapa anterior y ninguna de las jornadas de hoy (aún sin disputar o
     * descanso). El trofeo abre entonces la General de la última etapa con datos.
     */
    fun roadStandings(event: UpcomingRoadEvent, resultDayIds: Set<String>, todayKey: String): Boolean {
        if (!event.isStageRace || todayKey < event.startDate || todayKey > event.endDate) return false
        val days = event.liveDays
        return days.any { it.dateKey < todayKey && it.id in resultDayIds } &&
            days.none { it.dateKey == todayKey && it.id in resultDayIds }
    }

    /**
     * Jornada concreta a la que lleva un material (TV o Perfil):
     * - Perfil: únicamente si hoy es día de carrera (`dateKey == todayKey`) con
     *   perfil, o en una prueba de un día (`singleDay`).
     * - TV: nunca abre la competición; lleva a la jornada de hoy en curso
     *   cuando hay día de competición con TV, a la primera jornada pendiente
     *   con TV si aún no se ha disputado (o en día de descanso) y, en pruebas
     *   de un día, siempre a su única jornada.
     */
    fun roadMaterialDay(
        event: UpcomingRoadEvent,
        kind: UpcomingMaterialKind,
        todayKey: String,
        resultDayIds: Set<String> = emptySet(),
        nowMs: Long = System.currentTimeMillis(),
    ): UpcomingRoadDay? {
        val days = event.liveDays.filter { day ->
            when (kind) {
                UpcomingMaterialKind.TV -> day.tvStatus == "confirmed_time" || day.tvStatus == "confirmed_notime"
                UpcomingMaterialKind.PROFILE -> day.hasProfile
                else -> false
            }
        }.sortedWith(compareBy({ it.dateKey }, { it.stageNumber ?: 0 }))
        val todayDays = days.filter { it.dateKey == todayKey }
        if (todayDays.isNotEmpty()) {
            // Dobles sectores y etapas de hoy ya terminadas: prioriza las pendientes sin clasificación.
            val pendingToday = todayDays.filter { it.id !in resultDayIds }
            val live = pendingToday.firstOrNull { day ->
                val end = day.estimatedFinishTimeUtc?.let { DateFormatting.parseIso(it) }
                end == null || end.plusSeconds(30 * 60).toEpochMilli() >= nowMs
            }
            val chosen = live ?: pendingToday.lastOrNull()
            if (chosen != null) return chosen
            if (kind == UpcomingMaterialKind.TV) {
                days.firstOrNull { it.id !in resultDayIds && it.dateKey > todayKey }?.let { return it }
            }
            return todayDays.lastOrNull()
        }
        // Prueba de un día: su única jornada, aunque aún no sea el día de carrera.
        val single = event.singleDay
        if (single != null && days.any { it.id == single.id }) return single
        if (kind == UpcomingMaterialKind.TV) {
            // Vueltas aún no iniciadas o días sin etapa: primera jornada pendiente con TV (p. ej. Etapa 1).
            return days.firstOrNull { it.id !in resultDayIds && it.dateKey > todayKey }
                ?: days.firstOrNull { it.dateKey >= todayKey }
                ?: days.lastOrNull()
        }
        return null
    }

    // MARK: - Último material: Vídeos, nada o TV

    /**
     * Qué ocupa el último lugar del material de una prueba (la TV de siempre o
     * «Vídeos» en su misma posición): VIDEOS si está completa y tiene vídeos; NONE
     * si la ventana ya cerró sin estar completa; TV en el resto de casos.
     */
    private enum class EndMedia { VIDEOS, NONE, TV }

    private fun videosMaterial(): UpcomingMaterial =
        UpcomingMaterial(UpcomingMaterialKind.VIDEOS, LocaleHolder.t("Vídeos", "Videos"))

    /** Ciclocross completa: no cancelada, con al menos una categoría activa y todas con clasificación publicada. */
    fun cxComplete(race: CxRace): Boolean {
        if (race.isCancelled) return false
        val active = race.categories.filterNot { it.isCancelled }
        return active.isNotEmpty() && active.all { it.resultsStatus in CyclocrossLogic.publishedResultsStatuses }
    }

    /**
     * Fin de la ventana CX: inicio más duración de la última categoría no cancelada
     * (la de hora de salida más tardía; si son varias a la misma hora, la que acabe
     * más tarde). Null si falta la hora o la duración de alguna de ellas.
     */
    private fun cxWindowEnd(race: CxRace): Instant? {
        val timed = race.categories.filterNot { it.isCancelled }
            .mapNotNull { category -> CyclocrossLogic.parseInstant(category.startTimeUtc)?.let { it to category } }
        val lastStart = timed.maxOfOrNull { it.first } ?: return null
        return timed.filter { it.first == lastStart }
            .map { (start, category) ->
                val minutes = category.durationMinutes?.takeIf { it > 0 } ?: return null
                start.plusSeconds(minutes.toLong() * 60)
            }
            .maxOrNull()
    }

    private fun cxEndMedia(race: CxRace, media: UpcomingMediaFacts): EndMedia {
        val complete = cxComplete(race)
        if (complete && media.cxVideoRaceIds?.contains(race.id) == true) return EndMedia.VIDEOS
        val end = cxWindowEnd(race)
        if (!complete && end != null && !media.now.isBefore(end)) return EndMedia.NONE
        return EndMedia.TV
    }

    /** Carretera: todas sus jornadas de carrera (sin descanso ni cancelación) tienen clasificación. */
    private fun roadDaysComplete(liveDays: List<UpcomingRoadDay>, resultDayIds: Set<String>): Boolean =
        liveDays.isNotEmpty() && liveDays.all { it.id in resultDayIds }

    /** Prueba completa teniendo en cuenta si en una vuelta aún faltan días por publicar hasta `endDate`. */
    private fun roadEventComplete(event: UpcomingRoadEvent, resultDayIds: Set<String>, todayKey: String): Boolean {
        if (!roadDaysComplete(event.liveDays, resultDayIds)) return false
        if (!event.isStageRace) return true
        return todayKey >= event.endDate || event.days.any { it.dateKey >= event.endDate }
    }

    private fun roadTodayLiveStages(event: UpcomingRoadEvent, todayKey: String): List<UpcomingRoadDay> =
        event.liveDays.filter { it.dateKey == todayKey }

    private fun roadTodayStagesFinished(event: UpcomingRoadEvent, resultDayIds: Set<String>, todayKey: String): Boolean {
        val todayLive = roadTodayLiveStages(event, todayKey)
        return todayLive.isNotEmpty() && todayLive.all { it.id in resultDayIds }
    }

    /** Carreras de carretera completas (por raceId). Ninguna si no se leyeron las clasificaciones. */
    fun roadCompleteRaceIds(days: List<UpcomingRoadDay>, resultDayIds: Set<String>?): Set<String> {
        if (resultDayIds == null) return emptySet()
        return days.filter { it.raceId != null && !it.isRestDay && !it.isCancelledDay }
            .groupBy { it.raceId!! }
            .filterValues { live -> roadDaysComplete(live, resultDayIds) }
            .keys
    }

    /** Carreras de carretera con alguna jornada clasificada (para el icono de Resultados). */
    fun roadResultRaceIds(days: List<UpcomingRoadDay>, resultDayIds: Set<String>): Set<String> =
        days.filter { it.id in resultDayIds }.mapNotNullTo(HashSet()) { it.raceId }

    /**
     * Ventana de carretera cerrada: la meta estimada de la última jornada de carrera
     * ya pasó. Sin meta no se sabe, y la ventana no se cierra.
     */
    private fun roadWindowClosed(event: UpcomingRoadEvent, now: Instant): Boolean {
        val last = event.liveDays.maxWithOrNull(compareBy<UpcomingRoadDay>({ it.dateKey }, { it.stageNumber ?: 0 }))
            ?: return false
        // La ventana cierra 30 min después de la meta estimada, como en web e iOS.
        val finish = last.estimatedFinishTimeUtc?.let { DateFormatting.parseIso(it)?.plusSeconds(30 * 60) } ?: return false
        return !now.isBefore(finish)
    }

    private fun roadEndMedia(event: UpcomingRoadEvent, media: UpcomingMediaFacts, todayKey: String): EndMedia {
        // Sin clasificaciones leídas no se sabe si la prueba está completa: queda la TV de siempre.
        val resultDayIds = media.roadResultDayIds ?: return EndMedia.TV
        val complete = roadEventComplete(event, resultDayIds, todayKey)
        val videoDayIds = media.roadVideoDayIds
        if (complete && videoDayIds != null && event.days.any { it.id in videoDayIds }) return EndMedia.VIDEOS
        if (!complete && roadWindowClosed(event, media.now)) return EndMedia.NONE
        return EndMedia.TV
    }

    fun roadFlagIsLogo(event: UpcomingRoadEvent): Boolean =
        event.logoUrl.isNullOrBlank() && event.uciCategory in groupedChampionshipCategories

    fun roadShowsFlag(event: UpcomingRoadEvent): Boolean =
        !event.hideFlag && !event.countryCode.isNullOrBlank()

    fun roadNeedsFemaleMark(event: UpcomingRoadEvent, femaleOnlyFilter: Boolean): Boolean {
        if (event.isGroup || femaleOnlyFilter || event.gender != "female") return false
        val cat = event.uciCategory.orEmpty()
        if ("WWT" in cat) return false
        val lower = event.localizedName.lowercase(Locale.ROOT)
        val hints = listOf("fem", "women", "ladies", "donne", "dames", "vrouwen", "fémin", "♀")
        return hints.none { it in lower }
    }

    // MARK: - Formateo de fechas

    private fun contentLocale(): Locale =
        if (LocaleHolder.current.language == "en") Locale.UK else Locale("es", "ES")

    private fun capitalizeFirst(text: String): String =
        text.replaceFirstChar { if (it.isLowerCase()) it.titlecase(contentLocale()) else it.toString() }

    private fun cleanShortToken(text: String): String =
        text.replace(".", "").replace(",", "")

    fun weekdayDay(dateKey: String): String = runCatching {
        val date = LocalDate.parse(dateKey)
        val fmt = DateTimeFormatter.ofPattern("EEEE d", contentLocale())
        capitalizeFirst(date.format(fmt))
    }.getOrDefault(dateKey)

    private fun monthShort(dateKey: String): String = runCatching {
        val date = LocalDate.parse(dateKey)
        val fmt = DateTimeFormatter.ofPattern("MMM", contentLocale())
        date.format(fmt).replace(".", "")
    }.getOrDefault("")

    private fun shortDate(dateKey: String): String = runCatching {
        val date = LocalDate.parse(dateKey)
        val fmt = DateTimeFormatter.ofPattern("EEE d MMM", contentLocale())
        capitalizeFirst(cleanShortToken(date.format(fmt)))
    }.getOrDefault(dateKey)

    private fun weekdayDayMonth(dateKey: String): String = runCatching {
        val date = LocalDate.parse(dateKey)
        val fmt = DateTimeFormatter.ofPattern("EEEE d MMM", contentLocale())
        capitalizeFirst(cleanShortToken(date.format(fmt)))
    }.getOrDefault(dateKey)

    /**
     * Fechas de la cabecera de la destacada de «Más adelante»: las de la primera prueba y, si con ella coinciden otras
     * el mismo día, el rango solo cuando todas acaban el mismo día; si no, solo el día de inicio y cada tarjeta lleva
     * su rango (`range` falso). Espejo de `featureSpan` de js/proximas-html.js.
     * @property range la cabecera lleva un rango de varios días: las tarjetas no lo repiten.
     */
    data class FeatureSpan(val start: String, val end: String, val range: Boolean)

    fun featureSpan(spans: List<Pair<String, String>>): FeatureSpan? {
        val first = spans.firstOrNull() ?: return null
        val shared = spans.all { it.second == first.second }
        return FeatureSpan(first.first, if (shared) first.second else first.first, shared && first.first != first.second)
    }

    /** «Sábado 20 dic» (un día) o «29–31 ene» (varios): fecha de la cabecera de la destacada. */
    fun featureDate(start: String, end: String): String =
        if (start == end) weekdayDayMonth(start) else spanText(start, end)

    fun spanText(start: String, end: String): String {
        if (start == end) return ""
        val fromDay = start.takeLast(2).toIntOrNull() ?: 0
        val toDay = end.takeLast(2).toIntOrNull() ?: 0
        if (start.take(7) != end.take(7)) {
            return "$fromDay ${monthShort(start)}–$toDay ${monthShort(end)}"
        }
        return if (dayDiff(start, end) == 1) {
            "$fromDay ${LocaleHolder.t("y", "and")} $toDay ${monthShort(end)}"
        } else {
            "$fromDay–$toDay ${monthShort(end)}"
        }
    }

    fun rowDate(start: String, end: String): String {
        // Los espacios no se parten (NBSP): solo un rango que cruza de mes salta de línea, tras el guion (ZWSP).
        if (start == end) return shortDate(start).replace(' ', '\u00A0')
        val fromDay = start.takeLast(2).toIntOrNull() ?: 0
        val toDay = end.takeLast(2).toIntOrNull() ?: 0
        if (start.take(7) != end.take(7)) {
            return "$fromDay\u00A0${monthShort(start)}–\u200B$toDay\u00A0${monthShort(end)}"
        }
        return "$fromDay–$toDay\u00A0${monthShort(end)}"
    }

    fun rowDateShort(start: String, end: String): String {
        if (start != end) return rowDate(start, end)
        return runCatching {
            val date = LocalDate.parse(start)
            val wd = capitalizeFirst(cleanShortToken(date.format(DateTimeFormatter.ofPattern("EEE", contentLocale()))))
            val day = date.dayOfMonth
            if (LocaleHolder.current.language == "en") "$wd $day" else "$wd. $day"
        }.getOrDefault(start)
    }

    /** «En marcha» desde el segundo día de una prueba de varios días; la cabecera del día sigue siendo «Hoy». */
    fun isUnderway(startDateKey: String, todayKey: String): Boolean = startDateKey < todayKey

    /** Resultados aparece con la prueba en marcha con ficha o con resultados publicados (también una prueba de un día ya corrida). Sin contenido: enlaza a Resultados. */
    /** Con `standings`, el mismo trofeo se titula «Así está la carrera». */
    fun withResults(
        materials: List<UpcomingMaterial>,
        underway: Boolean,
        hasInfo: Boolean,
        hasResults: Boolean,
        standings: Boolean = false,
    ): List<UpcomingMaterial> =
        if (!((underway && hasInfo) || hasResults) || materials.any { it.kind == UpcomingMaterialKind.RESULTS }) materials
        else materials + UpcomingMaterial(
            UpcomingMaterialKind.RESULTS,
            if (standings) LocaleHolder.t("Así está la carrera", "Race standings") else LocaleHolder.t("Resultados", "Results"),
        )

    /** Prueba de carretera (no agrupada) con resultados in-house publicados; los campeonatos agrupados muestran materiales en sus pruebas. */
    fun roadHasResults(event: UpcomingRoadEvent, resultRaceIds: Set<String>): Boolean =
        !event.isGroup && event.race.id in resultRaceIds

    fun underwayText(startDateKey: String, todayKey: String): String? =
        if (isUnderway(startDateKey, todayKey)) LocaleHolder.t("En marcha", "Underway") else null

    fun whenText(dateKey: String, todayKey: String): String {
        val diff = dayDiff(todayKey, dateKey)
        return when {
            diff == 0 -> LocaleHolder.t("Hoy", "Today")
            diff == 1 -> LocaleHolder.t("Mañana", "Tomorrow")
            diff == 2 -> LocaleHolder.t("Pasado mañana", "In 2 days")
            diff == -1 -> LocaleHolder.t("Hace 1 día", "1 day ago")
            diff > 0 -> LocaleHolder.t("En $diff días", "In $diff days")
            else -> LocaleHolder.t("Hace ${-diff} días", "${-diff} days ago")
        }
    }

    fun whenTextLowercase(dateKey: String, todayKey: String): String {
        val text = whenText(dateKey, todayKey)
        return text.replaceFirstChar { it.lowercase(contentLocale()) }
    }
}

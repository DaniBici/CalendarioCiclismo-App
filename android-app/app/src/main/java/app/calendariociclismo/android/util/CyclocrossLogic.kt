package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.CxCategory
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxRound
import app.calendariociclismo.android.data.model.CxRoundRow
import app.calendariociclismo.android.data.model.CxTournamentSchemeRow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.YearMonth
import java.util.Locale

enum class CxTemporalState { UNKNOWN, SCHEDULED, LIVE, ESTIMATED_FINISHED, CANCELLED }

data class CxTiming(
    val temporalState: CxTemporalState,
    val resultsStatus: String,
    val estimatedEnd: Instant?,
)

object CyclocrossLogic {
    val categories = listOf("ME", "WE", "MU", "WU", "MJ", "WJ")
    /**
     * Orden de clases de la agenda, como el de carretera: Mundial, Copa del
     * Mundo, Europeo, C1, C2, otros Continentales, Nacionales y NAC. Espejo de
     * `cxClassRank` (web) y `CyclocrossLogic.classRank` (iOS).
     */
    private val classOrder = listOf("CM", "CDM", "CC_EU", "C1", "C2", "CC", "CN", "NAC")
    fun classRank(race: CxRace): Int {
        val european = race.raceClass == "CC" && "${race.name} ${race.nameEn.orEmpty()}".contains("europ", ignoreCase = true)
        return classOrder.indexOf(if (european) "CC_EU" else race.raceClass).takeIf { it >= 0 } ?: classOrder.size
    }
    const val durationVersion = "2026-07-01"

    fun season(date: LocalDate): String {
        val year = date.year - if (date.monthValue <= 2) 1 else 0
        return String.format(Locale.ROOT, "%04d-%02d", year, (year + 1) % 100)
    }

    /** Temporada anterior y siguiente (`2026-27` → `2025-26` / `2027-28`). */
    fun previousSeason(season: String): String = shiftSeason(season, -1)
    fun nextSeason(season: String): String = shiftSeason(season, 1)
    private fun shiftSeason(season: String, by: Int): String {
        val year = season.substringBefore('-').toInt() + by
        return String.format(Locale.ROOT, "%04d-%02d", year, (year + 1) % 100)
    }

    fun months(season: String): List<YearMonth> {
        val start = season.substringBefore('-').toInt()
        require(season == String.format(Locale.ROOT, "%04d-%02d", start, (start + 1) % 100))
        return (0L..6L).map { YearMonth.of(start, 8).plusMonths(it) }
    }

    fun offlineMonths(date: LocalDate): List<YearMonth> {
        val opening = YearMonth.from(date).takeIf { it in months(season(date)) } ?: YearMonth.of(date.year, 8)
        return listOf(opening, opening.plusMonths(1)).filter { it in months(season(opening.atDay(1))) }
    }

    fun raceInSeason(race: CxRace): Boolean = runCatching {
        val allowed = months(race.seasonKey)
        listOfNotNull(race.dateKey, race.endDateKey).all { YearMonth.from(LocalDate.parse(it)) in allowed }
    }.getOrDefault(false)

    /** Documento de carrera (Libro de Ruta o Mapa) cargado en el panel. */
    fun hasDocuments(race: CxRace): Boolean {
        val docs = setOf("technicalGuide", "map")
        return race.assets.any { !it.url.isNullOrEmpty() && it.type in docs }
    }

    /** La ficha se abre desde Hoy, Próximas y los torneos en cuanto tiene algo
     *  que mostrar: un documento, algún horario, inscritos en alguna de las
     *  pruebas o clasificaciones publicadas. Solo una prueba sin nada es
     *  placeholder. */
    fun raceOpen(race: CxRace): Boolean =
        hasDocuments(race) ||
            race.categories.any { it.startTimeUtc != null || it.startlistImportedAt != null } ||
            hasClassifications(race)

    /** Estados de `resultsStatus` con clasificación publicada. */
    fun hasClassifications(race: CxRace): Boolean =
        race.categories.any { it.resultsStatus in publishedResultsStatuses }

    val publishedResultsStatuses = setOf("official", "provisional")

    /** Manga en modo live de meta (clasificación parcial en curso).
     *  Espejo de `cxCategoryIsUpdating` (web) y `CyclocrossLogic.categoryIsUpdating` (iOS). */
    fun categoryIsUpdating(category: CxCategory): Boolean =
        category.resultsStatus == "provisional" && category.resultsEvidence?.partial == true

    fun categoriesOn(race: CxRace, date: String): List<CxCategory> =
        race.categories.filter { it.category in categories && date.take(7) in months(race.seasonKey).map(YearMonth::toString) && (it.dateKey ?: race.dateKey) == date }
            .sortedBy { categories.indexOf(it.category) }

    fun dates(race: CxRace): List<String> {
        val dates = if (race.categories.isEmpty()) listOf(race.dateKey)
        else race.categories.filter { it.category in categories }.map { it.dateKey ?: race.dateKey }.distinct().sorted()
        val allowed = months(race.seasonKey).map(YearMonth::toString)
        return dates.filter { it.take(7) in allowed }
    }

    // MARK: - Agenda diaria (vista Hoy de ciclocross)

    /** Primer día de la temporada CX: 1 de agosto. */
    fun seasonFirstDay(season: String): LocalDate = months(season).first().atDay(1)

    /** Último día de la temporada CX: último día de febrero. */
    fun seasonLastDay(season: String): LocalDate = months(season).last().atEndOfMonth()

    /** Día «hoy» de la agenda: la fecha local acotada a su temporada; de marzo
     *  a julio, el 1 de agosto de la temporada siguiente. */
    fun agendaDay(date: LocalDate): LocalDate {
        val season = season(date)
        val first = seasonFirstDay(season)
        val last = seasonLastDay(season)
        return if (date < first) first else if (date > last) last else date
    }

    /** Días con carreras de [races], ordenados y sin repetir. */
    fun raceDays(races: List<CxRace>): List<String> = races.flatMap(::dates).distinct().sorted()

    /** Primer día de [days] posterior a [after]. */
    fun nextRaceDay(days: List<String>, after: String): String? = days.firstOrNull { it > after }

    /** Último día de [days] anterior a [before]. */
    fun previousRaceDay(days: List<String>, before: String): String? = days.lastOrNull { it < before }

    /** Día de apertura: [today] si tiene carreras; si no, el siguiente día con
     *  carreras; sin ninguno, [today]. */
    fun openingDay(days: List<String>, today: String): String =
        if (today in days) today else nextRaceDay(days, today) ?: today

    /**
     * Destino de las flechas y del deslizamiento: el día con carreras más
     * próximo en ese sentido o, si no lo hay, el día contiguo. `null` en el
     * primer (hacia atrás) o el último (hacia delante) día de la temporada.
     */
    fun stepDay(days: List<String>, current: String, forward: Boolean, season: String): String? {
        val first = seasonFirstDay(season).toString()
        val last = seasonLastDay(season).toString()
        val date = runCatching { LocalDate.parse(current) }.getOrNull() ?: return null
        return if (forward) {
            if (current >= last) null
            else nextRaceDay(days, current)?.takeIf { it <= last } ?: date.plusDays(1).toString()
        } else {
            if (current <= first) null
            else previousRaceDay(days, current)?.takeIf { it >= first } ?: date.minusDays(1).toString()
        }
    }

    /** Tira de [size] días centrada en [selected] y desplazada en los extremos
     *  para no salir del intervalo [first]–[last]. */
    fun dayStrip(selected: LocalDate, first: LocalDate, last: LocalDate, size: Int): List<LocalDate> {
        val count = minOf(size.toLong(), java.time.temporal.ChronoUnit.DAYS.between(first, last) + 1).coerceAtLeast(0)
        if (count == 0L) return emptyList()
        var start = selected.minusDays((count - 1) / 2)
        if (start.plusDays(count - 1) > last) start = last.minusDays(count - 1)
        if (start < first) start = first
        return (0 until count).map { start.plusDays(it) }
    }

    /**
     * Pruebas de [date] en el orden de la agenda: las destacadas ([featured],
     * `cx_race_featured`) encabezan el día; entre ellas y en el resto rige el
     * orden canónico (clase, hora de la categoría de mayor rango y nombre).
     */
    fun racesOn(races: List<CxRace>, date: String, featured: Set<String> = emptySet()): List<CxRace> = races.filter { date in dates(it) }
        .sortedWith(compareBy<CxRace> { if (it.id in featured) 0 else 1 }
            .thenBy { classRank(it) }
            .thenBy { if (it.raceClass == "CN") ChampionshipsConfig.cxCountryIndex(it.countryCode) else 0 }
            .thenBy { race -> agendaTime(race, date) }
            .thenBy { it.name.lowercase(Locale.ROOT) })

    /** Hora de la categoría programada de mayor rango, según `categories`. */
    private fun agendaTime(race: CxRace, date: String): Instant =
        categoriesOn(race, date).asSequence().filterNot { it.isCancelled }
            .mapNotNull { parseInstant(it.startTimeUtc) }
            .firstOrNull() ?: Instant.MAX

    fun parseInstant(value: String?): Instant? = value?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() }

    fun timing(race: CxRace, category: CxCategory, at: Instant = Instant.now()): CxTiming {
        val verified = category.durationRuleVersion == durationVersion &&
            (category.durationFormat == "individual" ||
                (category.durationFormat == "WE_WJ" && category.category in listOf("WE", "WJ")) ||
                (category.durationFormat == "WITH_ELITE" && category.category in listOf("MU", "WU")))
        val start = parseInstant(category.startTimeUtc)
        val minutes = category.durationMinutes?.takeIf { verified && it > 0 }
        val end = if (start != null && minutes != null) start.plusSeconds(minutes.toLong() * 60) else null
        val state = when {
            race.isCancelled || category.isCancelled -> CxTemporalState.CANCELLED
            start == null || end == null -> CxTemporalState.UNKNOWN
            at < start -> CxTemporalState.SCHEDULED
            at < end -> CxTemporalState.LIVE
            else -> CxTemporalState.ESTIMATED_FINISHED
        }
        return CxTiming(state, category.resultsStatus, end)
    }

    /** Duración acumulada: nunca se formatea como hora civil ni se recorta a 24 h; sin horas por debajo de una hora. */
    fun duration(seconds: Long?): String = seconds?.takeIf { it >= 0 }?.let {
        if (it < 3600) String.format(Locale.ROOT, "%d:%02d", it / 60, it % 60)
        else String.format(Locale.ROOT, "%d:%02d:%02d", it / 3600, it / 60 % 60, it % 60)
    } ?: "-"

    /** Fecha civil válida dentro de los meses de la temporada CX. */
    private fun dateInSeason(date: String, allowed: List<String>): Boolean =
        runCatching { YearMonth.from(LocalDate.parse(date)).toString() in allowed }.getOrDefault(false)

    /**
     * Número de prueba (n/total) por carrera y torneo, con el orden del contrato
     * de generales CX: coalesce(fecha de categoría, fecha de carrera), hora de
     * salida con nulos al final y race.id. Una carrera con varias categorías
     * cuenta como una sola ronda. Una carrera cancelada en su totalidad sale de
     * la numeración; una manga cancelada no la altera.
     */
    fun externalRoundIds(pointsScheme: JsonObject?): List<String> {
        val categories = (pointsScheme?.get("categories") as? JsonObject) ?: return emptyList()
        val ids = LinkedHashSet<String>()
        for (rule in categories.values) {
            val extras = ((rule as? JsonObject)?.get("extras") as? JsonObject) ?: continue
            val external = (extras["externalRounds"] as? JsonArray) ?: continue
            for (item in external) {
                val id = ((item as? JsonObject)?.get("raceId")?.jsonPrimitive?.contentOrNull)?.takeIf { it.isNotBlank() }
                if (id != null) ids.add(id)
            }
        }
        return ids.toList()
    }

    fun externalRoundsMap(tournaments: List<CxTournamentSchemeRow>): Map<String, List<String>> =
        buildMap {
            for (tournament in tournaments) {
                val ids = externalRoundIds(tournament.pointsScheme)
                if (ids.isNotEmpty()) put(tournament.id, ids)
            }
        }

    fun tournamentRounds(
        rows: List<CxRoundRow>,
        season: String,
        externalByTournament: Map<String, List<String>> = emptyMap(),
    ): Map<String, CxRound> {
        val allowed = runCatching { months(season).map(YearMonth::toString) }.getOrNull() ?: return emptyMap()
        val valid = rows.filter { !it.isCancelled && it.seasonKey == season && dateInSeason(it.dateKey, allowed) }
        val byId = valid.associateBy { it.id }
        val groups = valid.filter { !it.tournamentId.isNullOrEmpty() }.groupBy { it.tournamentId!! }
        fun key(row: CxRoundRow): Pair<String, Instant> {
            val entries = row.categories.map { (it.dateKey ?: row.dateKey) to (parseInstant(it.startTimeUtc) ?: Instant.MAX) }
                .filter { dateInSeason(it.first, allowed) }
            val list = if (entries.isEmpty()) listOf(row.dateKey to Instant.MAX) else entries
            return list.minWith(compareBy({ it.first }, { it.second }))
        }
        val rounds = mutableMapOf<String, CxRound>()
        for ((tournamentId, ownRows) in groups) {
            val seen = ownRows.mapTo(mutableSetOf()) { it.id }
            val pool = ownRows.toMutableList()
            for (extId in externalByTournament[tournamentId].orEmpty()) {
                val extRow = byId[extId]
                if (extRow != null && seen.add(extId)) pool.add(extRow)
            }
            val ordered = pool.map { it to key(it) }
                .sortedWith(compareBy({ it.second.first }, { it.second.second }, { it.first.id }))
            ordered.forEachIndexed { index, (row, _) ->
                if (row.tournamentId == tournamentId) rounds[row.id] = CxRound(index + 1, ordered.size)
            }
        }
        return rounds
    }
}

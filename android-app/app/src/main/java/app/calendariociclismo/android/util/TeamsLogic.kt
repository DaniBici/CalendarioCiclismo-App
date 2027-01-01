package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.RiderSeasonResultRow
import app.calendariociclismo.android.data.model.SeasonTeamRiderRow
import app.calendariociclismo.android.data.model.SeasonWinRow
import app.calendariociclismo.android.data.model.TeamsRider
import app.calendariociclismo.android.data.model.TeamsRiderResult
import app.calendariociclismo.android.data.model.TeamsRiderResultRow
import app.calendariociclismo.android.data.model.TeamsWin
import java.text.Normalizer
import java.time.LocalDate
import java.time.Period
import java.util.Locale
import kotlin.math.roundToLong

/**
 * Presentación de Equipos, Equipo y Corredor (6.0): fechas, ordinales, días de
 * carrera, resumen del año, modo de los resultados, slugs de URL y paso de las
 * filas de Supabase a los modelos de pantalla. Espejo de la maqueta aprobada
 * de Equipos y de buildMarket (js/fichajes-html.js).
 */
object TeamsLogic {
    /** Temporada del mercado: la de las plantillas y las fichas. */
    const val SEASON = 2027

    /** Divisiones con ficha, en el orden del selector de Equipos. */
    val DIVISIONS = listOf("WT", "PT", "WWT", "PRW")

    /** Nombre completo en plural de cada división (igual que la portada web). */
    fun divisionPluralName(division: String): String = when (division) {
        "WT" -> "UCI WorldTeams"
        "PT" -> "UCI ProTeams"
        "WWT" -> "UCI Women’s WorldTeams"
        "PRW" -> "UCI Women’s ProTeams"
        else -> division
    }

    /** Filas visibles antes de «Ver todas» / «Ver todos» / «Más». */
    const val ROSTER_VISIBLE = 12
    const val TEAM_UPCOMING_VISIBLE = 10
    const val TEAM_RESULTS_VISIBLE = 16
    const val RIDER_UPCOMING_VISIBLE = 3
    const val RIDER_RESULTS_VISIBLE = 12
    const val WINS_VISIBLE = 5

    /** Con menos días de carrera en el año en curso, el anterior va debajo y sin selector. */
    const val MIN_DAYS_FOR_TABS = 5

    private fun parts(iso: String): List<Int> = iso.take(10).split("-").map { it.toIntOrNull() ?: 0 }

    /** «d/m»: fecha numérica para columnas estrechas. */
    fun numericDate(iso: String): String = parts(iso).let { (_, m, d) -> "$d/$m" }

    /**
     * Rango numérico de fechas: mismo día → «17/1»; mismo mes → «17-22/1»;
     * distinto mes → «22/8-13/9» (con [splitCrossMonth] = true, dos líneas
     * «22/8-\n13/9» como en iOS).
     */
    fun dateRange(startIso: String, endIso: String?, splitCrossMonth: Boolean = false): String {
        val start = parts(startIso)
        if (start.size < 3 || start[1] == 0 || start[2] == 0) return ""
        val (sy, sm, sd) = start
        val end = endIso?.takeIf { it.isNotBlank() }?.let(::parts)
        if (end == null || end.size < 3 || end[1] == 0 || end[2] == 0 || end == start) return "$sd/$sm"
        val (ey, em, ed) = end
        return when {
            sy == ey && sm == em -> {
                val single = "$sd-$ed/$sm"
                if (splitCrossMonth && single.length > 5) "$sd-\n$ed/$sm" else single
            }
            splitCrossMonth -> "$sd/$sm-\n$ed/$em"
            else -> "$sd/$sm-$ed/$em"
        }
    }

    /** Rango compacto para columnas estrechas: mismo mes «17-22/1»; distinto mes en dos líneas «22/8-\n13/9». */
    fun compactDateRange(startIso: String, endIso: String?): String =
        dateRange(startIso, endIso, splitCrossMonth = true)

    /** «d.m.aaaa»: fecha de nacimiento en la cabecera compacta. */
    fun shortDate(iso: String): String = parts(iso).let { (y, m, d) -> "$d.$m.$y" }

    /** País sin región («es-ct» → «es»), para comparar nacimiento y nacionalidad. */
    fun countryBase(code: String): String = code.substringBefore('-').lowercase(Locale.ROOT)

    /** Edad exacta en [today]; null sin fecha válida. */
    fun age(birthDate: String?, today: LocalDate): Int? {
        val birth = birthDate?.take(10)?.let { runCatching { LocalDate.parse(it) }.getOrNull() } ?: return null
        return Period.between(birth, today).years.takeIf { it in 0..120 }
    }

    /** Ordinal del puesto: 1.º, 12.º (en equipos femeninos y corredoras, 1.ª, 12.ª); en inglés, 1st, 12th. */
    fun ordinal(position: Int, feminine: Boolean): String =
        if (LocaleHolder.shouldShowEnglishContent) "$position${englishOrdinalSuffix(position)}" else "$position.${if (feminine) "ª" else "º"}"

    fun englishOrdinalSuffix(n: Int): String = when {
        n % 100 in 11..13 -> "th"
        n % 10 == 1 -> "st"
        n % 10 == 2 -> "nd"
        n % 10 == 3 -> "rd"
        else -> "th"
    }

    /** Puesto ordinal; con IRM su etiqueta corta (ABN/NS/FC/EXP en ES; DNF/DNS/OTL/DSQ en EN); «—» sin puesto. */
    fun positionText(position: Int?, irm: String? = null, feminine: Boolean): String = when {
        UciResultsLogic.showsIrm(position, irm) -> UciResultsLogic.irmLabel(irm, LocaleHolder.shouldShowEnglishContent)
        position == null -> "—"
        else -> ordinal(position, feminine)
    }

    /** Iniciales sin la partícula del apellido: «Mathieu van der Poel» → «MP». */
    fun initials(firstName: String, lastName: String): String {
        val surname = lastName.replace(Regex("^(de la |de |van der |van )", RegexOption.IGNORE_CASE), "")
        return listOfNotNull(firstName.firstOrNull(), surname.firstOrNull()).joinToString("").uppercase()
    }

    fun initials(rider: TeamsRider): String = initials(rider.firstName, rider.lastName)

    /** Iniciales del cintillo, como la web: primera letra del nombre y del apellido. */
    fun bannerInitials(firstName: String?, lastName: String?): String =
        listOfNotNull(firstName?.trim()?.firstOrNull(), lastName?.trim()?.firstOrNull())
            .joinToString("").uppercase()

    /** «1,77 m», para la fila de escritorio o para unir en la cabecera compacta. */
    fun heightText(heightCm: Int?): String? =
        heightCm?.let { String.format(Locale.forLanguageTag("es"), "%.2f m", it / 100.0) }

    /** «61 kg», para la fila de escritorio o para unir en la cabecera compacta. */
    fun weightText(weightKg: Int?): String? =
        weightKg?.let { "$it kg" }

    /** «1,77 m · 61 kg», con la parte que falte fuera; null sin ninguna. */
    fun bodyText(heightCm: Int?, weightKg: Int?): String? = listOfNotNull(
        heightText(heightCm),
        weightText(weightKg),
    ).joinToString(" · ").ifEmpty { null }

    /** Puntos con un decimal como mucho, redondeado, y coma decimal: 25, 12,1; vacío sin puntos o con 0. */
    fun pointsText(points: Double?): String {
        if (points == null) return ""
        val tenths = (points * 10).roundToLong()
        if (tenths == 0L) return ""
        val whole = tenths / 10
        val decimal = kotlin.math.abs(tenths % 10)
        return if (decimal == 0L) whole.toString() else "$whole,$decimal"
    }

    /**
     * Entero con separador de miles desde cuatro cifras: «2.823» en español
     * («2,823» en inglés). Se agrupa a mano porque el formateador del español no
     * agrupa las cifras de cuatro dígitos.
     */
    fun groupedInteger(value: Long, english: Boolean = false): String {
        val digits = kotlin.math.abs(value).toString()
        if (digits.length < 4) return value.toString()
        val sep = if (english) ',' else '.'
        val grouped = digits.reversed().chunked(3).joinToString(sep.toString()).reversed()
        return if (value < 0) "-$grouped" else grouped
    }

    /** «X por la etapa + Y por el liderato»; null sin liderato. */
    fun stagePointsDetail(stagePoints: Double?, leaderPoints: Double?): String? {
        if (leaderPoints == null || leaderPoints == 0.0) return null
        val stage = pointsText(stagePoints).ifEmpty { "0" }
        return LocaleHolder.t(
            "$stage por la etapa + ${pointsText(leaderPoints)} por el liderato",
            "$stage for the stage + ${pointsText(leaderPoints)} for the lead",
        )
    }

    /** «Prólogo» o «Etapa N». */
    fun stageLabel(stage: Int?): String = when (stage) {
        null -> ""
        0 -> LocaleHolder.t("Prólogo", "Prologue")
        else -> LocaleHolder.t("Etapa $stage", "Stage $stage")
    }

    /** CRI, CRE o Cronoescalada (ITT, TTT, Mountain TT). */
    fun chronoLabel(timeTrial: String?): String? = when (timeTrial) {
        "itt" -> LocaleHolder.t("CRI", "ITT")
        "ttt" -> LocaleHolder.t("CRE", "TTT")
        "chrono_climb" -> LocaleHolder.t("Cronoescalada", "Mountain TT")
        else -> null
    }

    /** Rótulo de una clasificación final bajo la vuelta. */
    fun classificationLabel(classKind: String?): String = when (classKind) {
        "points" -> LocaleHolder.t("Puntos", "Points")
        "kom" -> LocaleHolder.t("Montaña", "Mountains")
        "youth" -> LocaleHolder.t("Jóvenes", "Youth")
        else -> classKind.orEmpty()
    }

    /** Resumen del año: días y puntos («N días de carrera», «X puntos UCI»). */
    data class SeasonSummary(val days: Int, val points: Long) {
        val daysText: String
            get() = if (days == 1) LocaleHolder.t("1 día de carrera", "1 race day")
            else LocaleHolder.t("${groupedInteger(days.toLong())} días de carrera", "${groupedInteger(days.toLong(), true)} race days")
        val pointsText: String
            get() = LocaleHolder.t(
                "${groupedInteger(points)} puntos UCI",
                "${groupedInteger(points, true)} UCI points",
            )
    }

    /** Días (uno por clásica y uno por etapa sin DNS) y puntos del año, en número entero redondeado. */
    fun summary(results: List<TeamsRiderResult>): SeasonSummary =
        SeasonSummary(results.sumOf { it.raceDays }, Math.round(results.sumOf { it.totalPoints }))

    /** Cómo se presentan los resultados del corredor según sus temporadas. */
    sealed interface ResultsMode {
        /** Una sola temporada: «Resultados 2026» con su resumen. */
        data class Single(val season: Int?) : ResultsMode
        /** Temporada recién empezada: una lista con rótulo y resumen por año. */
        data class Stacked(val seasons: List<Int>) : ResultsMode
        /** Selector segmentado por temporada (la más reciente primero). */
        data class Tabs(val seasons: List<Int>) : ResultsMode
    }

    fun resultsMode(results: List<TeamsRiderResult>): ResultsMode {
        val seasons = results.map { it.season }.distinct().sortedDescending()
        if (seasons.size < 2) return ResultsMode.Single(seasons.firstOrNull())
        val latestDays = results.filter { it.season == seasons.first() }.sumOf { it.raceDays }
        if (latestDays < MIN_DAYS_FOR_TABS) return ResultsMode.Stacked(seasons)
        return ResultsMode.Tabs(seasons)
    }

    /** Rótulos de año cuando la lista mezcla temporadas (2027 arriba y 2026 debajo). */
    fun <T> groupBySeason(items: List<T>, season: (T) -> Int): List<Pair<Int, List<T>>> {
        val groups = mutableListOf<Pair<Int, MutableList<T>>>()
        for (item in items) {
            val year = season(item)
            if (groups.lastOrNull()?.first != year) groups += year to mutableListOf()
            groups.last().second += item
        }
        return groups
    }

    // ─── Destino en Resultados ─────────────────────────────────────

    /** Etapa y clasificación que abre cada fila en la pantalla de Resultados. */
    data class ResultsTarget(
        val raceId: String,
        val stage: Int? = null,
        val classKind: String? = null,
        /** «A» o «B» en los dobles sectores. */
        val suffix: String? = null,
    )

    /** Fila de la carrera: la general final en vueltas; en clásicas, su clasificación. */
    fun raceTarget(raceId: String, isStageRace: Boolean) =
        ResultsTarget(raceId, classKind = if (isStageRace) "gc" else null)

    /** Clasificación final de puntos, montaña o jóvenes. */
    fun classificationTarget(raceId: String, classKind: String?) = ResultsTarget(raceId, classKind = classKind)

    /** La etapa, o la general tras ella con [gc]. */
    fun stageTarget(raceId: String, stage: Int?, gc: Boolean = false) =
        ResultsTarget(raceId, stage = stage, classKind = if (gc) "gc" else "stage")

    /** La clasificación de una victoria: su etapa, la general o la prueba de un día. */
    fun winTarget(win: TeamsWin): ResultsTarget =
        if (win.kind == "stage" && win.stage != null) stageTarget(win.raceId, win.stage).copy(suffix = win.suffix)
        else raceTarget(win.raceId, win.isStageRace)

    /** «Etapa 4», «Prólogo» o «General»; null en una prueba de un día. */
    fun winDetail(win: TeamsWin): String? = when (win.kind) {
        "gc" -> LocaleHolder.t("General", "GC")
        "stage" -> win.stage?.let { stageLabel(it) + if (it > 0) win.suffix.orEmpty() else "" }
        else -> null
    }

    // ─── Filas de Supabase → pantalla ──────────────────────────────

    fun win(row: SeasonWinRow) = TeamsWin(
        raceId = row.raceId, nameEs = row.name, nameEn = row.nameEn, startDate = row.startDate, endDate = row.endDate,
        format = row.raceFormat, category = row.uciCategory,
        countryCode = row.countryCode.takeUnless { row.hideFlag == true }, logoUrl = row.logoUrl,
        kind = row.kind, date = row.winDate ?: row.startDate, stage = row.stageNumber, suffix = row.stageSuffix,
        timeTrial = row.timeTrial,
        riderName = listOfNotNull(row.riderFirstName, row.riderLastName).joinToString(" ").trim().ifEmpty { null },
        riderLastName = row.riderLastName,
    )

    /** Resultado del corredor [riderId] en una prueba de [season]. */
    fun riderResult(row: RiderSeasonResultRow, riderId: String, season: Int): TeamsRiderResult {
        val stageRace = row.raceFormat == "stage_race"
        val rows = if (!stageRace) emptyList() else {
            row.classifications.orEmpty().map { c ->
                TeamsRiderResultRow(
                    isStage = false,
                    classKind = c.classKind,
                    jersey = c.jersey?.toRow(riderId),
                    position = c.rank,
                    irm = c.irm,
                    points = c.uciPoints,
                )
            } + row.stages.orEmpty().map { s ->
                TeamsRiderResultRow(
                    isStage = true,
                    stage = s.stageNumber,
                    date = s.stageDate,
                    timeTrial = s.timeTrial,
                    routeEs = s.route,
                    routeEn = s.routeEn,
                    jersey = s.jersey?.toRow(riderId),
                    position = s.rank,
                    irm = s.irm,
                    stagePoints = s.stageUciPoints,
                    leaderPoints = s.leaderUciPoints,
                    gcAfter = s.gcRank,
                    points = s.uciPoints,
                )
            }
        }
        return TeamsRiderResult(
            raceId = row.raceId,
            nameEs = row.name,
            nameEn = row.nameEn,
            startDate = row.startDate,
            endDate = row.endDate,
            format = row.raceFormat,
            category = row.uciCategory,
            countryCode = row.countryCode.takeUnless { row.hideFlag == true },
            logoUrl = row.logoUrl,
            gender = row.gender,
            position = row.rank,
            // En vueltas, el IRM de una etapa (NS, ABN, FT) va solo en esa etapa y
            // no se repite en la fila de la carrera; en clásicas sí.
            irm = row.irm.takeUnless { stageRace && row.irmStageNumber != null },
            points = row.uciPoints,
            timeTrial = row.timeTrial.takeUnless { stageRace },
            jersey = row.jersey?.toRow(riderId),
            rows = rows,
            season = season,
            raceDays = row.raceDays ?: if (stageRace) rows.count { it.isStage } else 1,
            totalPoints = row.totalUciPoints ?: 0.0,
        )
    }

    /** Corredor de una plantilla a partir de su fila de `season_team_riders`. */
    fun rosterRider(row: SeasonTeamRiderRow, today: LocalDate): TeamsRider {
        val first = row.firstName.orEmpty().trim()
        val last = row.lastName.orEmpty().trim()
        return TeamsRider(
            id = row.riderId,
            name = "$first $last".trim().ifEmpty { row.riderId },
            firstName = first,
            lastName = last,
            countryCode = row.nationality,
            birthDate = row.birthDate,
            age = age(row.birthDate, today),
            birthPlace = row.birthPlace?.takeIf(String::isNotBlank),
            birthPlaceCountryCode = row.birthPlaceCountry,
            heightCm = row.heightCm,
            weightKg = row.weightKg,
            photoUrl = largePhotoUrl(row.photoThumbUrl),
            thumbnailUrl = row.photoThumbUrl,
            gender = row.riderGender,
            uciRank = row.uciRank,
        )
    }

    /** Orden de la plantilla: ciclo A-Z → Ránking UCI → Edad → A-Z. */
    enum class RosterOrder {
        Alphabetical, Rank, Age;
        fun next(): RosterOrder = when (this) {
            Alphabetical -> Rank
            Rank -> Age
            Age -> Alphabetical
        }
    }

    fun sortedRoster(riders: List<TeamsRider>, order: RosterOrder): List<TeamsRider> = when (order) {
        RosterOrder.Alphabetical -> rosterAlphabetical(riders)
        RosterOrder.Rank -> rosterByRank(riders)
        RosterOrder.Age -> rosterByAge(riders)
    }

    /** Plantilla de la A a la Z por apellido (y nombre), sin tildes. */
    fun rosterAlphabetical(riders: List<TeamsRider>): List<TeamsRider> =
        riders.sortedWith(compareBy { sortKey("${it.lastName} ${it.firstName}") })

    /**
     * Plantilla por ránking UCI individual, el mejor primero; los que no tienen
     * puesto, detrás y de la A a la Z por apellido.
     */
    fun rosterByRank(riders: List<TeamsRider>): List<TeamsRider> {
        val (ranked, unranked) = riders.partition { it.uciRank != null }
        return ranked.sortedWith(compareBy<TeamsRider> { it.uciRank }.thenBy { sortKey("${it.lastName} ${it.firstName}") }) +
            rosterAlphabetical(unranked)
    }

    /**
     * Plantilla por edad, el más veterano primero (fecha de nacimiento anterior);
     * sin fecha ni edad, detrás y de la A a la Z por apellido.
     */
    fun rosterByAge(riders: List<TeamsRider>): List<TeamsRider> {
        val (dated, undated) = riders.partition { !it.birthDate.isNullOrBlank() || it.age != null }
        return dated.sortedWith(
            compareBy<TeamsRider> { it.birthDate?.take(10) ?: "9999-99-99" }
                .thenByDescending { it.age ?: -1 }
                .thenBy { sortKey("${it.lastName} ${it.firstName}") },
        ) + rosterAlphabetical(undated)
    }

    private fun sortKey(value: String): String = java.text.Normalizer
        .normalize(value, java.text.Normalizer.Form.NFD)
        .replace("\\p{M}+".toRegex(), "")
        .lowercase(java.util.Locale.ROOT)

    /**
     * Foto de 256 px a partir de la miniatura: las dos se suben juntas con la
     * misma clave (`riders/{id}/{epochMs}-64.webp` y `…-256.webp`).
     */
    fun largePhotoUrl(thumbUrl: String?): String? =
        thumbUrl?.takeIf { it.endsWith("-64.webp") }?.let { it.removeSuffix("-64.webp") + "-256.webp" }

    /**
     * Equipo de un corredor en la temporada: el de la afiliación vigente en
     * [today]; si no hay, la que empieza más tarde.
     */
    fun currentAffiliation(rows: List<SeasonTeamRiderRow>, today: LocalDate): SeasonTeamRiderRow? {
        if (rows.size <= 1) return rows.firstOrNull()
        val key = today.toString()
        return rows.firstOrNull { (it.dateFrom == null || it.dateFrom <= key) && (it.dateTo == null || it.dateTo >= key) }
            ?: rows.maxByOrNull { it.dateFrom.orEmpty() }
    }

    // ─── Slugs del mercado ─────────────────────────────────────────

    /** Slug legible de un nombre de equipo, como teamSlug de js/fichajes-html.js. */
    fun teamSlug(name: String): String =
        Normalizer.normalize(name, Normalizer.Form.NFD)
            .replace(Regex("[\\u0300-\\u036f]"), "")
            .lowercase(Locale.ROOT)
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
            .ifEmpty { "equipo" }

    /** Fila de team_seasons de la temporada para calcular los slugs. */
    data class SlugSeason(val teamId: String, val name: String?, val gender: String?, val category: String?)

    private val DIVISION_GENDER = mapOf("WT" to "male", "PT" to "male", "WWT" to "female", "PRW" to "female")
    private val YEAR_SUFFIX = Regex("-\\d{4}$")

    /**
     * teamId → slug base, réplica de `teamSlugMaps` (`js/equipos-alcance.js`):
     * sobre todas las filas de team_seasons de la temporada (ordenadas por
     * teamId e id), el masculino conserva el slug corto, el femenino con mismo
     * nombre que un masculino añade `-we` y un resto de colisión añade `-N`.
     */
    fun teamSlugs(seasons: List<SlugSeason>): Map<String, String> {
        val baseOf = seasons.map { teamSlug(it.name?.takeIf(String::isNotEmpty) ?: it.teamId) }
        val basesWithMale = HashSet<String>()
        seasons.forEachIndexed { index, s ->
            val gender = s.gender?.takeIf(String::isNotEmpty) ?: DIVISION_GENDER[s.category]
            if (gender == "male") basesWithMale += baseOf[index]
        }
        val taken = HashSet<String>()
        val out = LinkedHashMap<String, String>()
        seasons.forEachIndexed { index, s ->
            val base = baseOf[index]
            val gender = s.gender?.takeIf(String::isNotEmpty) ?: DIVISION_GENDER[s.category]
            val slug = if (gender == "female" && base in basesWithMale) "$base-we" else base
            var candidate = slug
            var n = 1
            while (candidate in taken) { n++; candidate = "$slug-$n" }
            taken += candidate
            out[s.teamId] = candidate
        }
        return out
    }

    /**
     * Variantes de un slug web de equipo para enlaces universales: tal cual,
     * sin sufijo de temporada (`-2027`) y sin el antiguo sufijo `-me`.
     */
    fun teamSlugCandidates(raw: String): List<String> {
        val trimmed = raw.trim().lowercase(Locale.ROOT)
        if (trimmed.isEmpty()) return emptyList()
        val candidates = ArrayList<String>(4)
        candidates += trimmed
        val withoutYear = trimmed.replace(YEAR_SUFFIX, "")
        if (withoutYear != trimmed && withoutYear.isNotEmpty()) candidates += withoutYear
        for (base in candidates.toList()) {
            if (base.endsWith("-me")) {
                val clean = base.removeSuffix("-me")
                if (clean.isNotEmpty() && clean !in candidates) candidates += clean
            }
        }
        return candidates
    }
}

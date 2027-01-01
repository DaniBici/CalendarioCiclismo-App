package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.data.model.TeamSeason
import java.text.Normalizer
import java.util.Locale

/**
 * Buscador: índice, coincidencia y orden. Espejo de `js/services/search-index.js`
 * (web) y de `SearchLogic.swift` (iOS).
 *
 * Solo entra lo que tiene pantalla a la que ir: la carrera con jornadas
 * publicadas (por etapas, su competición; de un día, su jornada), cada jornada
 * de etapa, las pruebas de ciclocross publicadas y los equipos de las cuatro
 * divisiones del mercado (con vista propia en Fichajes) y, desde la 6.0, los
 * corredores con ficha de la temporada. Las carreras sin
 * jornadas publicadas, las canceladas y las `isNoClickable` no entran.
 *
 * Años: el civil anterior, el actual y el siguiente. La frontera entre ellos no
 * es un corte de datos sino el orden: a igual coincidencia de texto, primero lo
 * que está en curso o por venir (del más cercano al más lejano) y después lo
 * disputado (del más reciente al más antiguo).
 */
object SearchLogic {
    const val MAX_RESULTS = 24
    private const val MIN_CHARS = 2

    enum class Kind { RACE, STAGE, CX, TEAM, RIDER }

    /** Lecturas del índice. */
    data class Source(
        val races: List<Race>,
        val days: List<RaceDay>,
        val cxRaces: List<CxRace>,
        val seasons: List<TeamSeason>,
        val prevSeasons: List<TeamSeason>,
        /** Corredores con ficha (directorio de Equipos y Corredores). */
        val riders: List<Rider> = emptyList(),
    )

    /** Corredor con ficha: nombre, equipo de la temporada y colores para sus iniciales. */
    data class Rider(
        val riderId: String,
        val name: String,
        val teamName: String?,
        val countryCode: String?,
        val thumbnailUrl: String?,
        val initials: String,
        val backgroundHex: String?,
        val textHex: String?,
        val isCx: Boolean = false,
    )

    /** Equipo del mercado con su nombre anterior y la temporada de la que salen sus colores. */
    data class Team(
        val teamId: String,
        val name: String,
        val prevName: String?,
        val category: String?,
        val badge: TeamSeason?,
        /** Miniatura del maillot de la temporada de mercado, aunque sus colores no estén publicados. */
        val jerseyThumbUrl: String? = null,
    )

    /**
     * Entrada buscable. `main` es el nombre y `extra` lo que solo cuenta como
     * coincidencia secundaria (salida y llegada, sede, torneo, nombre anterior),
     * ambos plegados y con un espacio delante.
     */
    data class Entry(
        val kind: Kind,
        val race: Race? = null,
        val day: RaceDay? = null,
        val cx: CxRace? = null,
        val team: Team? = null,
        val rider: Rider? = null,
        val main: String,
        val extra: String,
        val start: String,
        val end: String,
        val rank: Double,
        /** Prueba sin jornadas publicadas con inscritos: abre directamente la lista. */
        val startlistOnly: Boolean = false,
    )

    /** `score` 2: la coincidencia está en lo secundario, no en el nombre. */
    data class Result(val entry: Entry, val score: Int) {
        /** Clave única de la fila: Compose cierra la app si dos filas la repiten. */
        val key: String
            get() = with(entry) {
                val id = race?.id ?: cx?.id ?: team?.teamId ?: rider?.riderId
                "$kind:$id:${day?.id}"
            }
    }

    /** Años del índice para la fecha local `todayKey` (AAAA-MM-DD). */
    fun searchYears(todayKey: String): List<Int> {
        val year = todayKey.take(4).toInt()
        return listOf(year - 1, year, year + 1)
    }

    // Plegado equivalente a `foldName` de la web: minúsculas, ligaduras, NFD sin
    // marcas y letras latinas sin descomposición canónica a ASCII.
    private val ligatures = listOf("ß" to "ss", "æ" to "ae", "œ" to "oe", "þ" to "th", "ĳ" to "ij")
    private const val FROM = "đłøıħŧŀðŋĸƒ"
    private const val TO = "dloihtldnkf"
    private val marks = Regex("\\p{M}+")
    private val separators = Regex("[^a-z0-9]+")

    fun fold(value: String?): String {
        var text = (value ?: "").lowercase(Locale.ROOT)
        for ((from, to) in ligatures) text = text.replace(from, to)
        text = Normalizer.normalize(text, Normalizer.Form.NFD).replace(marks, "")
        val builder = StringBuilder(text.length)
        for (char in text) {
            val index = FROM.indexOf(char)
            builder.append(if (index < 0) char else TO[index])
        }
        return builder.toString().replace(separators, " ").trim()
    }

    private fun foldAll(vararg values: String?): String =
        " " + fold(values.filter { !it.isNullOrBlank() }.joinToString(" "))

    /** Entradas buscables del índice. `hidden`: pruebas de ciclocross que el idioma oculta. */
    fun entries(source: Source, hidden: (CxRace) -> Boolean): List<Entry> {
        val entries = mutableListOf<Entry>()

        val days = source.days.filter { it.isPublished }
        RaceLogic.annotateDoubleSectors(days.toMutableList())
        val daysByRace = days.groupBy { it.raceId }
        for (race in source.races) {
            if (race.isCancelled || race.isNoClickable) continue
            val own = daysByRace[race.id].orEmpty()
            val rank = RaceLogic.raceCategoryRank(race)
            val raceStart = race.startDate ?: continue
            val raceEnd = race.endDate ?: raceStart
            if (own.isEmpty()) {
                // Sin jornadas publicadas: solo con inscritos importados (6.0),
                // que se abren directamente.
                if (RaceLogic.opensStartlistDirectly(race, hasPublishedDays = false)) {
                    entries += Entry(
                        kind = Kind.RACE, race = race,
                        main = foldAll(race.name, race.nameEn), extra = "",
                        start = raceStart, end = raceEnd, rank = rank, startlistOnly = true,
                    )
                }
                continue
            }
            val playable = own.filter { !it.isRestDay && !it.isCancelledDay }
            if (race.isOneDay) {
                val day = playable.firstOrNull() ?: own.first()
                entries += Entry(
                    kind = Kind.RACE, race = race, day = day,
                    main = foldAll(race.name, race.nameEn),
                    extra = foldAll(day.startLocation, day.startLocationEn, day.finishLocation, day.finishLocationEn),
                    start = raceStart, end = raceEnd, rank = rank,
                )
            } else {
                entries += Entry(
                    kind = Kind.RACE, race = race,
                    main = foldAll(race.name, race.nameEn), extra = "",
                    start = raceStart, end = raceEnd, rank = rank,
                )
                for (day in playable) {
                    entries += Entry(
                        kind = Kind.STAGE, race = race, day = day,
                        main = "",
                        extra = foldAll(day.startLocation, day.startLocationEn, day.finishLocation, day.finishLocationEn),
                        start = day.dateKey, end = day.dateKey, rank = rank,
                    )
                }
            }
        }

        for (race in source.cxRaces) {
            if (race.isCancelled || hidden(race)) continue
            entries += Entry(
                kind = Kind.CX, cx = race,
                main = foldAll(race.name, race.nameEn),
                extra = foldAll(race.venue, race.venueEn, race.tournament?.name, race.tournament?.nameEn),
                start = race.dateKey, end = race.endDateKey ?: race.dateKey,
                rank = CyclocrossLogic.classRank(race).toDouble(),
            )
        }

        val previous = source.prevSeasons.associateBy { it.teamId }
        for (season in source.seasons) {
            val index = TransfersLogic.DIVISIONS.indexOf(season.category)
            val name = season.name
            if (index < 0 || name.isNullOrBlank()) continue
            val team = Team(season.teamId, name, previous[season.teamId]?.name, season.category,
                TransfersLogic.badgeSeason(season, previous), season.jerseyThumbUrl)
            entries += Entry(
                kind = Kind.TEAM, team = team,
                main = foldAll(name), extra = foldAll(team.prevName),
                start = "", end = "", rank = index.toDouble(),
            )
        }

        for (rider in source.riders) {
            entries += Entry(
                kind = Kind.RIDER, rider = rider,
                main = foldAll(rider.name), extra = "",
                start = "", end = "", rank = TransfersLogic.DIVISIONS.size.toDouble(),
            )
        }
        return entries
    }

    private fun hasWords(text: String, words: List<String>): Boolean = words.all { text.contains(" $it") }

    /** 4: empieza por lo tecleado; 3: todas las palabras empiezan palabras del nombre; 2: coincide lo secundario. */
    private fun textScore(entry: Entry, words: List<String>, joined: String): Int {
        if (entry.main.isNotEmpty()) {
            if (entry.main.startsWith(" $joined")) return 4
            if (hasWords(entry.main, words)) return 3
        }
        return if (entry.extra.isNotEmpty() && hasWords(entry.extra, words)) 2 else 0
    }

    // Equipos y corredores antes que pruebas (-1); después, lo que está en curso o por venir (0) y lo disputado (1).
    private fun band(entry: Entry, todayKey: String): Int =
        if (entry.kind == Kind.TEAM || entry.kind == Kind.RIDER) -1 else if (entry.end >= todayKey) 0 else 1

    private fun comparator(todayKey: String) = Comparator<Result> { a, b ->
        if (a.score != b.score) return@Comparator b.score - a.score
        val bandA = band(a.entry, todayKey)
        val bandB = band(b.entry, todayKey)
        if (bandA != bandB) return@Comparator bandA - bandB
        if (bandA == 0 && a.entry.start != b.entry.start) return@Comparator a.entry.start.compareTo(b.entry.start)
        if (bandA == 1 && a.entry.end != b.entry.end) return@Comparator b.entry.end.compareTo(a.entry.end)
        a.entry.rank.compareTo(b.entry.rank)
    }

    /** Resultados para `query` (al menos dos caracteres), ordenados por relevancia. */
    fun search(entries: List<Entry>, query: String, todayKey: String): List<Result> {
        val words = fold(query).split(' ').filter { it.isNotEmpty() }
        val joined = words.joinToString(" ")
        if (joined.length < MIN_CHARS) return emptyList()
        return entries
            .mapNotNull { entry -> textScore(entry, words, joined).takeIf { it > 0 }?.let { Result(entry, it) } }
            .sortedWith(comparator(todayKey))
            .distinctBy { it.key }
            .take(MAX_RESULTS)
    }
}

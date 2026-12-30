package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.SeasonWinRankingRow

/** Puesto del ránking de victorias. */
data class SeasonWinRankingItem(
    val row: SeasonWinRankingRow,
    val rank: Int,
    val gc: Int,
    val stages: Int,
    val oneDay: Int,
) {
    val total: Int get() = gc + stages + oneDay
}

/** Espejo de `winRanking` en `js/results/wins.js` y de `SeasonWinRankingLogic` en iOS. */
object SeasonWinRankingLogic {
    /** Temporadas a elegir; abre en la más reciente con victorias. */
    val SEASONS = listOf(TeamsLogic.SEASON, TeamsLogic.SEASON - 1)

    /** Si el año nuevo llega vacío, cae al anterior mientras no haya victorias. */
    fun fallbackSeason(season: Int, rows: List<SeasonWinRankingRow>): Int? =
        if (season == SEASONS.first() && rows.isEmpty() && SEASONS.size > 1) SEASONS[1] else null

    /**
     * Clasificación de [entity] (`rider` o `team`) en un género con los niveles
     * marcados en los filtros. Con todos, cuenta todo, también las categorías
     * sin nivel. A igual número de victorias comparten puesto, con más generales
     * y pruebas de un día por delante.
     */
    fun ranking(rows: List<SeasonWinRankingRow>, gender: String, entity: String, levels: Set<String>): List<SeasonWinRankingItem> {
        val all = levels.size == RoadRaceFilter.ALL_LEVELS.size
        val collator = java.text.Collator.getInstance(java.util.Locale.forLanguageTag("es"))
        val items = rows.filter { it.gender == gender && it.entity == entity }.mapNotNull { row ->
            val sum = IntArray(3)
            row.wins.forEach { (category, counts) ->
                if (all || RoadRaceFilter.level(category) in levels) counts.take(3).forEachIndexed { kind, count -> sum[kind] += count }
            }
            SeasonWinRankingItem(row, rank = 0, gc = sum[0], stages = sum[1], oneDay = sum[2]).takeIf { it.total > 0 }
        }.sortedWith(
            compareByDescending<SeasonWinRankingItem> { it.total }
                .thenByDescending { it.gc }
                .thenByDescending { it.oneDay }
                .thenComparing({ it.row.name }, collator),
        )
        var rank = 0
        return items.mapIndexed { index, item ->
            if (index == 0 || items[index - 1].total != item.total) rank = index + 1
            item.copy(rank = rank)
        }
    }
}

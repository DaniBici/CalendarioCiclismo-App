package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.SeasonWinRankingRow
import org.junit.Assert.assertEquals
import org.junit.Test

/** Mismos casos que `js/__tests__/wins.test.js` y `SeasonWinRankingLogicTests` en iOS. */
class SeasonWinRankingLogicTest {
    private fun row(name: String, wins: Map<String, List<Int>>, gender: String = "male", entity: String = "rider") =
        SeasonWinRankingRow(gender = gender, entity = entity, id = name, lastName = name, teamName = name, wins = wins)

    /** `[generales, etapas, un día]` por categoría UCI de la carrera. */
    private val rows = listOf(
        row("Ana", mapOf("2.UWT" to listOf(0, 3, 0), "1.2" to listOf(0, 0, 1))),
        row("Bea", mapOf("1.UWT" to listOf(0, 0, 2), "CN" to listOf(0, 0, 1), "2.1" to listOf(1, 0, 0))),
        row("Cruz", mapOf("2.2" to listOf(0, 1, 0))),
        row("Equipo", mapOf("1.UWT" to listOf(0, 0, 9)), entity = "team"),
        row("Femenina", mapOf("1.WWT" to listOf(0, 0, 9)), gender = "female"),
    )

    private fun resumen(levels: Set<String>) =
        SeasonWinRankingLogic.ranking(rows, "male", "rider", levels)
            .map { "${it.rank} ${it.row.name} ${it.gc}-${it.stages}-${it.oneDay}" }

    @Test
    fun `sin filtro cuenta todo y el empate comparte el puesto`() {
        assertEquals(listOf("1 Bea 1-0-3", "1 Ana 0-3-1", "3 Cruz 0-1-0"), resumen(RoadRaceFilter.ALL_LEVELS.toSet()))
    }

    @Test
    fun `con filtro suma solo sus categorias`() {
        assertEquals(listOf("1 Ana 0-3-0", "2 Bea 0-0-2"), resumen(setOf("wt")))
        assertEquals(listOf("1 Ana 0-0-1", "1 Bea 0-0-1", "1 Cruz 0-1-0"), resumen(setOf("champ", "dev")))
    }
}

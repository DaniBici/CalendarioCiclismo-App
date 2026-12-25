package app.calendariociclismo.android.util

import java.time.LocalDate

/** Pestañas de la sección Resultados. */
enum class ResultsSection { CYCLOCROSS, ROAD, WINS, RANKING }

/**
 * Pestañas visibles, pestaña inicial y etiqueta de la de carretera:
 * con [roadLabelShort] se rotula «Carretera»; sin él, «Resultados».
 */
data class ResultsSectionsLayout(
    val sections: List<ResultsSection>,
    val initial: ResultsSection,
    val roadLabelShort: Boolean,
)

/**
 * Regla de pestañas de Resultados según la fecha civil local
 * ([RoadTodayAvailability]):
 * - Periodo de Ciclocross (del día siguiente a la Chrono des Nations al
 *   domingo anterior al primer lunes del año): Ciclocross, Carretera, Victorias
 *   y Ránking UCI, con Ciclocross inicial.
 * - Hasta el primer lunes de marzo y desde el tercer lunes de agosto:
 *   Carretera, Ciclocross, Victorias y Ránking UCI, con Carretera inicial.
 * - Entre esas fechas: Últimos resultados, Victorias y Ránking UCI.
 * Espejo de la regla de la web y de iOS.
 */
object ResultsSections {
    fun layout(today: LocalDate = LocalDate.now()): ResultsSectionsLayout = when {
        !RoadTodayAvailability.isVisible(today) -> ResultsSectionsLayout(
            listOf(ResultsSection.CYCLOCROSS, ResultsSection.ROAD, ResultsSection.WINS, ResultsSection.RANKING),
            ResultsSection.CYCLOCROSS,
            roadLabelShort = true,
        )
        RoadTodayAvailability.isCyclocrossAvailable(today) -> ResultsSectionsLayout(
            listOf(ResultsSection.ROAD, ResultsSection.CYCLOCROSS, ResultsSection.WINS, ResultsSection.RANKING),
            ResultsSection.ROAD,
            roadLabelShort = true,
        )
        else -> ResultsSectionsLayout(
            listOf(ResultsSection.ROAD, ResultsSection.WINS, ResultsSection.RANKING),
            ResultsSection.ROAD,
            roadLabelShort = false,
        )
    }
}

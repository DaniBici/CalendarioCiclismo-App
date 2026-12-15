package app.calendariociclismo.android.util

import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/**
 * Disciplina inicial de Hoy, Resultados y Vídeos según la fecha civil local.
 * Cada año es Ciclocross desde el día siguiente a la Chrono des Nations (el
 * tercer domingo de octubre: 18-10-2026, 17-10-2027) hasta el domingo anterior
 * al primer lunes del año siguiente (el de 2027 es el 4 de enero); el resto del
 * año, Ruta. El primer periodo empieza el 19 de octubre de 2026. Del primer
 * lunes de marzo al domingo anterior al tercer lunes de agosto, Ciclocross
 * desaparece de Hoy, Resultados y Vídeos ([isCyclocrossAvailable]). Sin
 * ediciones anuales. Espejo de `RoadTodayAvailability` en iOS y de
 * `cyclocrossHome` y `cyclocrossAvailable` en la web.
 */
object RoadTodayAvailability {
    val FIRST_CYCLOCROSS_DAY: LocalDate = LocalDate.of(2026, 10, 19)

    /** Tercer domingo de octubre de [year]: día de la Chrono des Nations. */
    fun chronoDesNationsDay(year: Int): LocalDate =
        LocalDate.of(year, 10, 1).with(TemporalAdjusters.dayOfWeekInMonth(3, DayOfWeek.SUNDAY))

    /** Primer lunes de enero de [year]: día en que se vuelve a Ruta. */
    fun firstMondayOfYear(year: Int): LocalDate =
        LocalDate.of(year, 1, 1).with(TemporalAdjusters.firstInMonth(DayOfWeek.MONDAY))

    /** Primer lunes de marzo de [year]: Ciclocross desaparece de Hoy, Resultados y Vídeos. */
    fun firstMondayOfMarch(year: Int): LocalDate =
        LocalDate.of(year, 3, 1).with(TemporalAdjusters.firstInMonth(DayOfWeek.MONDAY))

    /** Tercer lunes de agosto de [year]: Ciclocross vuelve, tras Carretera. */
    fun thirdMondayOfAugust(year: Int): LocalDate =
        LocalDate.of(year, 8, 1).with(TemporalAdjusters.dayOfWeekInMonth(3, DayOfWeek.MONDAY))

    /**
     * True si Ciclocross figura en Hoy (conmutador «CX | Ruta»), Resultados y
     * Vídeos: todo el año salvo del primer lunes de marzo al domingo anterior
     * al tercer lunes de agosto.
     */
    fun isCyclocrossAvailable(today: LocalDate = LocalDate.now()): Boolean =
        today.isBefore(firstMondayOfMarch(today.year)) || !today.isBefore(thirdMondayOfAugust(today.year))

    /** True si, en `today`, la disciplina inicial es Ciclocross. */
    fun isCyclocrossPeriod(today: LocalDate = LocalDate.now()): Boolean {
        if (today.isBefore(FIRST_CYCLOCROSS_DAY)) return false
        return if (today.monthValue >= 7) today.isAfter(chronoDesNationsDay(today.year))
        else today.isBefore(firstMondayOfYear(today.year))
    }

    /**
     * Último día (exclusivo) en que Próximas es la pestaña inicial (5.6): el
     * primer lunes de 2027, el mismo en que Ruta pasa a ser la disciplina
     * inicial. Desde entonces abre Hoy.
     */
    val UPCOMING_DEFAULT_UNTIL: LocalDate = firstMondayOfYear(2027)

    /** True si la app abre en Próximas y no en Hoy. */
    fun isUpcomingDefault(today: LocalDate = LocalDate.now()): Boolean = today.isBefore(UPCOMING_DEFAULT_UNTIL)

    /** True si Hoy de carretera es la pestaña inicial. */
    fun isVisible(today: LocalDate = LocalDate.now()): Boolean = !isCyclocrossPeriod(today)
}

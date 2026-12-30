package app.calendariociclismo.android.ui.upcoming

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxRound
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.repository.CalendarRepository
import app.calendariociclismo.android.data.repository.CyclocrossRepository
import app.calendariociclismo.android.ui.components.HomeDiscipline
import app.calendariociclismo.android.util.CxRaceFilter
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.RoadRaceFilter
import app.calendariociclismo.android.util.UpcomingLogic
import app.calendariociclismo.android.util.UpcomingRoadDay
import app.calendariociclismo.android.util.UpcomingRoadEvent
import app.calendariociclismo.android.util.UpcomingSections
import java.time.LocalDate
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope

/**
 * Estado de la pantalla Próximas (Ciclocross y Carretera).
 * Lee primero la caché local para pintar en un solo acto con los filtros
 * guardados y refresca desde Supabase en segundo plano o al tirar.
 */
class UpcomingState(
    private val repository: CalendarRepository,
    private val cxRepository: CyclocrossRepository,
) {
    var todayKey by mutableStateOf(DateFormatting.todayKey())
        private set

    // Ciclocross
    var cxRaces by mutableStateOf<List<CxRace>>(emptyList())
        private set
    var cxRounds by mutableStateOf<Map<String, CxRound>>(emptyMap())
        private set
    var cxLoaded by mutableStateOf(false)
        private set
    var cxError by mutableStateOf<String?>(null)
        private set
    /** Pruebas CX completas con vídeos; null si no se pudo leer. */
    var cxVideoRaceIds by mutableStateOf<Set<String>?>(null)
        private set

    // Carretera
    var roadRaces by mutableStateOf<List<Race>>(emptyList())
        private set
    var roadDaysByRace by mutableStateOf<Map<String, List<UpcomingRoadDay>>>(emptyMap())
        private set
    /** Pruebas de carretera con resultados publicados: Resultados en sus tarjetas y filas. */
    var roadResultRaceIds by mutableStateOf<Set<String>>(emptySet())
        private set
    /** Jornadas de carretera con clasificación publicada; null si no se pudo leer. */
    var roadResultDayIds by mutableStateOf<Set<String>?>(null)
        private set
    /** Jornadas con vídeos, solo de las pruebas completas; null si no se pudo leer. */
    var roadVideoDayIds by mutableStateOf<Set<String>?>(null)
        private set
    var roadLoaded by mutableStateOf(false)
        private set
    var roadError by mutableStateOf<String?>(null)
        private set

    var isRefreshing by mutableStateOf(false)
        private set

    private var lastCxRefreshMs = 0L
    private var lastRoadRefreshMs = 0L

    fun cxSections(filter: CxRaceFilter): UpcomingSections<CxRace> {
        val filtered = cxRaces.filter { filter.matches(it) }
        return UpcomingLogic.proximasCx(filtered, todayKey, filtered = filter.isActive)
    }

    fun roadSections(filter: RoadRaceFilter): UpcomingSections<UpcomingRoadEvent> {
        val filtered = roadRaces.filter { filter.matches(it) }
        return UpcomingLogic.proximasRoad(filtered, roadDaysByRace, todayKey)
    }

    fun advanceIfNewLocalDay(): Boolean {
        val nowKey = DateFormatting.todayKey()
        if (nowKey == todayKey) return false
        todayKey = nowKey
        return true
    }

    suspend fun load(discipline: HomeDiscipline, force: Boolean = false) {
        todayKey = DateFormatting.todayKey()
        if (force) isRefreshing = true
        try {
            when (discipline) {
                HomeDiscipline.CYCLOCROSS -> loadCx(force)
                HomeDiscipline.ROAD -> loadRoad(force)
            }
        } finally {
            if (force) isRefreshing = false
        }
    }

    private suspend fun loadCx(force: Boolean) {
        val season = CyclocrossLogic.season(LocalDate.parse(todayKey))
        if (!cxLoaded) {
            val cached = cxRepository.cachedIndex(season)
            if (cached != null) {
                cxRaces = cached.data
                cxRounds = UpcomingLogic.cxRoundsFromRaces(cached.data, season)
                cxLoaded = true
            }
        }
        val nowMs = System.currentTimeMillis()
        if (!force && cxLoaded && nowMs - lastCxRefreshMs < 120_000L) return
        try {
            val fresh = cxRepository.seasonIndex(season)
            cxRaces = fresh.data
            cxRounds = cxRepository.rounds(season).ifEmpty { UpcomingLogic.cxRoundsFromRaces(fresh.data, season) }
            cxLoaded = true
            cxError = null
            lastCxRefreshMs = System.currentTimeMillis()
            // Vídeos solo de las pruebas completas que siguen en pantalla (Esta semana y Más adelante).
            cxVideoRaceIds = repository.upcomingCxVideoRaceIds(
                fresh.data
                    .filter { UpcomingLogic.cxComplete(it) && UpcomingLogic.cxSpan(it).second >= todayKey }
                    .map { it.id },
            )
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            if (!cxLoaded) {
                cxError = e.localizedMessage ?: "Error"
                cxLoaded = true
            }
        }
    }

    private fun relevantRoadYears(): List<Int> {
        val today = LocalDate.parse(todayKey)
        val ahead = today.plusDays(UpcomingLogic.FETCH_AHEAD_DAYS.toLong())
        val recent = today.minusDays(30)
        val years = mutableSetOf(today.year, ahead.year)
        if (recent.year < today.year) years.add(recent.year)
        return years.sorted()
    }

    private suspend fun loadRoad(force: Boolean) {
        val years = relevantRoadYears()
        val fromKey = UpcomingLogic.addDays(todayKey, -5)
        val toKey = UpcomingLogic.addDays(todayKey, UpcomingLogic.FETCH_AHEAD_DAYS)

        if (!roadLoaded) {
            val cachedRaces = repository.cachedRacesForYears(years)
            val cachedDays = repository.cachedUpcomingRoadDays(fromKey, toKey)
            if (cachedRaces.isNotEmpty()) {
                roadRaces = cachedRaces
                roadDaysByRace = cachedDays.filter { it.raceId != null }.groupBy { it.raceId!! }
                roadLoaded = true
            }
        }

        val nowMs = System.currentTimeMillis()
        if (!force && roadLoaded && nowMs - lastRoadRefreshMs < 120_000L) return

        try {
            coroutineScope {
                val daysJob = async { repository.refreshUpcomingRoadDays(fromKey, toKey) }
                for (year in years) {
                    repository.refreshRacesYear(year, force = force)
                }
                val fetchedDays = daysJob.await()
                val resultDayIds = repository.upcomingRoadResultDayIds(fetchedDays)
                val fetchedRaces = repository.cachedRacesForYears(years)
                roadRaces = fetchedRaces
                roadDaysByRace = fetchedDays.filter { it.raceId != null }.groupBy { it.raceId!! }
                roadResultDayIds = resultDayIds
                roadResultRaceIds = UpcomingLogic.roadResultRaceIds(fetchedDays, resultDayIds.orEmpty())
                roadLoaded = true
                roadError = null
                lastRoadRefreshMs = System.currentTimeMillis()
                // Vídeos de pruebas completas y de etapas de hoy ya terminadas (día intermedio de una vuelta).
                val completeRaceIds = UpcomingLogic.roadCompleteRaceIds(fetchedDays, resultDayIds)
                roadVideoDayIds = repository.upcomingRoadVideoDayIds(
                    fetchedDays
                        .filter { day ->
                            day.raceId?.let { it in completeRaceIds } == true ||
                                (day.dateKey == todayKey && resultDayIds != null && day.id in resultDayIds)
                        }
                        .map { it.id },
                )
            }
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            if (!roadLoaded) {
                roadError = e.localizedMessage ?: "Error"
                roadLoaded = true
            }
        }
    }
}

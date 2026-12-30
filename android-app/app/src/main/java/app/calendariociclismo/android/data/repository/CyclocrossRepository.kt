package app.calendariociclismo.android.data.repository

import app.calendariociclismo.android.data.local.dao.CX_FEATURED_CACHE_KEY
import app.calendariociclismo.android.data.local.dao.CxCacheDao
import app.calendariociclismo.android.data.local.entity.CxDetailCacheEntity
import app.calendariociclismo.android.data.local.entity.CxMonthCacheEntity
import app.calendariociclismo.android.data.model.CxCategory
import app.calendariociclismo.android.data.model.CxDetail
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxRound
import app.calendariociclismo.android.data.model.CxTournament
import app.calendariociclismo.android.data.model.CxTournamentGeneral
import app.calendariociclismo.android.util.CxPresentation
import app.calendariociclismo.android.util.CyclocrossLogic
import java.time.YearMonth
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

interface CxRemote {
    suspend fun cxMonth(season: String, month: YearMonth): List<CxRace>
    /** Índice ligero de la temporada (sin documentos ni emisiones): días con
     *  carreras, filtros y numeración de Hoy. Respaldo por meses. */
    suspend fun cxSeasonIndex(season: String): List<CxRace> =
        CyclocrossLogic.months(season).flatMap { cxMonth(season, it) }.distinctBy { it.id }
    /** Carreras con alguna categoría el [dateKey], con las columnas completas
     *  de la agenda (documentos y emisiones). Respaldo por mes. */
    suspend fun cxDay(season: String, dateKey: String): List<CxRace> =
        cxMonth(season, YearMonth.from(java.time.LocalDate.parse(dateKey))).filter { dateKey in CyclocrossLogic.dates(it) }
    suspend fun cxNextDate(season: String, date: String): String?
    suspend fun cxTournamentNextDate(season: String, date: String, tournamentId: String): String? = throw java.io.IOException("Offline")
    suspend fun cxDetail(id: String): CxDetail?
    suspend fun cxRaceForSlug(slug: String): CxRace?
    suspend fun cxTournamentForSlug(slug: String): CxTournament? = throw java.io.IOException("Offline")
    suspend fun cxSeasonRounds(season: String): Map<String, CxRound> = throw java.io.IOException("Offline")
    /** Variantes que ignoran las clases ocultas en el idioma activo (`CxPresentation.hiddenClasses`). */
    suspend fun cxNextDate(season: String, date: String, excluding: List<String>): String? = cxNextDate(season, date)
    suspend fun cxTournamentNextDate(season: String, date: String, tournamentId: String, excluding: List<String>): String? =
        cxTournamentNextDate(season, date, tournamentId)
    /** `true` si el torneo tiene alguna carrera publicada fuera de [excluding]. */
    suspend fun cxTournamentHasRaces(tournamentId: String, excluding: List<String>): Boolean = true
    suspend fun cxRacesByIds(ids: List<String>): List<CxRace> = throw java.io.IOException("Offline")
    suspend fun cxTournamentGeneral(tournamentId: String, seasonKey: String): CxTournamentGeneral = throw java.io.IOException("Offline")
    /** Identificadores de `cx_race_featured`. */
    suspend fun cxFeaturedRaceIds(): Set<String> = throw java.io.IOException("Offline")
}

data class CxCached<T>(val data: T, val offline: Boolean = false, val cachedAt: Long)

class CyclocrossRepository(private val dao: CxCacheDao, private val remote: CxRemote) {
    private val json = Json { ignoreUnknownKeys = true }

    private data class ObservedCategories(val categories: List<CxCategory>, val observedAt: Long)

    private data class CategorySnapshot(
        val category: String,
        val startTimeUtc: String?,
        val dateKey: String?,
        val isCancelled: Boolean,
        val resultsStatus: String,
        val resultsPartial: Boolean,
        val winnerName: String?,
        val winnerTie: String?,
        val startlistImportedAt: String?,
    )

    private val observedCategories = ConcurrentHashMap<String, ObservedCategories>()
    private val _categoriesRevision = MutableStateFlow(0)

    /** Sube cuando una descarga de red trae estados de categoría distintos
     *  (p. ej. resultados nuevos desde Resultados o la ficha), para que Hoy
     *  los refleje sin esperar al siguiente latido. */
    val categoriesRevision: StateFlow<Int> = _categoriesRevision.asStateFlow()

    private fun snapshot(categories: List<CxCategory>): List<CategorySnapshot> =
        categories.map {
            CategorySnapshot(
                category = it.category,
                startTimeUtc = it.startTimeUtc,
                dateKey = it.dateKey,
                isCancelled = it.isCancelled,
                resultsStatus = it.resultsStatus,
                resultsPartial = it.resultsEvidence?.partial == true,
                winnerName = it.winnerName,
                winnerTie = it.winnerTie,
                startlistImportedAt = it.startlistImportedAt,
            )
        }

    /** Combina categorías observadas más recientemente conservando `winnerResults`
     *  si la lectura entrante no las pedía (consulta de día o ficha). */
    private fun mergedCategories(existing: List<CxCategory>, fresher: List<CxCategory>): List<CxCategory> {
        val existingResults = existing.mapNotNull { cat -> cat.winnerResults?.let { cat.category to it } }.toMap()
        return fresher.map { cat ->
            val preserved = if (cat.winnerResults == null) existingResults[cat.category] else null
            if (preserved != null) cat.copy(winnerResults = preserved) else cat
        }
    }

    private fun recordObservedCategories(races: List<CxRace>, observedAt: Long) {
        var changed = false
        for (race in races) {
            val previous = observedCategories[race.id]
            if (previous != null && previous.observedAt > observedAt) continue
            val merged = previous?.let { mergedCategories(it.categories, race.categories) } ?: race.categories
            if (previous == null || snapshot(previous.categories) != snapshot(merged)) {
                changed = true
            }
            observedCategories[race.id] = ObservedCategories(merged, observedAt)
        }
        if (changed) _categoriesRevision.update { it + 1 }
    }

    /** Aplica a [races] las categorías observadas en lecturas de red más
     *  recientes que [cachedAt]. Devuelve `(races, changed)`. */
    fun applyObservedCategories(races: List<CxRace>, cachedAt: Long): Pair<List<CxRace>, Boolean> {
        if (observedCategories.isEmpty()) return races to false
        var changed = false
        val updated = races.map { race ->
            val observed = observedCategories[race.id]
            if (observed == null || observed.observedAt <= cachedAt) return@map race
            val merged = mergedCategories(race.categories, observed.categories)
            if (snapshot(race.categories) == snapshot(merged)) return@map race
            changed = true
            race.copy(categories = merged)
        }
        return updated to changed
    }

    suspend fun cachedMonth(season: String, month: YearMonth): CxCached<List<CxRace>>? =
        if (month !in CyclocrossLogic.months(season)) null else dao.month("$season:$month")?.let {
            val decoded = json.decodeFromString<List<CxRace>>(it.payload)
            val merged = applyObservedCategories(decoded, it.cachedAt).first
            CxCached(merged.filter(CxPresentation::listedInAgenda), true, it.cachedAt)
        }

    suspend fun month(season: String, month: YearMonth): CxCached<List<CxRace>> {
        require(month in CyclocrossLogic.months(season))
        return try {
            val races = remote.cxMonth(season, month)
            val now = System.currentTimeMillis()
            recordObservedCategories(races, now)
            // La caché guarda el mes completo; el idioma y las cancelaciones se
            // aplican al leer.
            dao.saveMonth(CxMonthCacheEntity("$season:$month", season, month.toString(), json.encodeToString(races), now))
            CxCached(races.filter(CxPresentation::listedInAgenda), false, now)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            cachedMonth(season, month) ?: throw error
        }
    }

    private fun inSeason(dateKey: String, season: String): Boolean =
        dateKey.take(7) in CyclocrossLogic.months(season).map(YearMonth::toString)

    /** Índice ligero de la temporada: lectura local. */
    suspend fun cachedIndex(season: String): CxCached<List<CxRace>>? =
        dao.month("index:$season")?.let {
            val decoded = json.decodeFromString<List<CxRace>>(it.payload)
            val merged = applyObservedCategories(decoded, it.cachedAt).first
            CxCached(merged.filter(CxPresentation::listedInAgenda), true, it.cachedAt)
        }

    /** Índice ligero de la temporada; sin red conserva la última copia local. */
    suspend fun seasonIndex(season: String): CxCached<List<CxRace>> {
        require(CyclocrossLogic.months(season).isNotEmpty())
        return try {
            val races = remote.cxSeasonIndex(season)
            val now = System.currentTimeMillis()
            recordObservedCategories(races, now)
            dao.saveMonth(CxMonthCacheEntity("index:$season", season, "index", json.encodeToString(races), now))
            CxCached(races.filter(CxPresentation::listedInAgenda), false, now)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            cachedIndex(season) ?: throw error
        }
    }

    /** Carreras de un día guardadas localmente. */
    suspend fun cachedDay(season: String, dateKey: String): CxCached<List<CxRace>>? =
        if (!inSeason(dateKey, season)) null else dao.month("day:$season:$dateKey")?.let {
            val decoded = json.decodeFromString<List<CxRace>>(it.payload)
            val merged = applyObservedCategories(decoded, it.cachedAt).first
            CxCached(merged.filter(CxPresentation::listedInAgenda), true, it.cachedAt)
        }

    /** Carreras con alguna categoría el [dateKey], con documentos y emisiones;
     *  sin red conserva la copia local del día. */
    suspend fun day(season: String, dateKey: String): CxCached<List<CxRace>> {
        require(inSeason(dateKey, season))
        return try {
            val races = remote.cxDay(season, dateKey)
            val now = System.currentTimeMillis()
            recordObservedCategories(races, now)
            dao.saveMonth(CxMonthCacheEntity("day:$season:$dateKey", season, dateKey, json.encodeToString(races), now))
            CxCached(races.filter(CxPresentation::listedInAgenda), false, now)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            cachedDay(season, dateKey) ?: throw error
        }
    }

    suspend fun cachedDetail(id: String): CxCached<CxDetail>? = dao.detail(id)?.let { row ->
        val value = json.decodeFromString<CxDetail>(row.payload)
        value.takeIf { CyclocrossLogic.raceInSeason(it.race) }?.let { CxCached(it, true, row.cachedAt) }
    }

    suspend fun detail(id: String): CxCached<CxDetail>? = try {
        remote.cxDetail(id)?.takeIf { CyclocrossLogic.raceInSeason(it.race) }?.let { value ->
            val now = System.currentTimeMillis()
            recordObservedCategories(listOf(value.race), now)
            dao.saveDetail(CxDetailCacheEntity(id, value.race.slug, value.race.slugEn, json.encodeToString(value), now))
            CxCached(value, false, now)
        }
    } catch (error: Exception) {
        if (error is CancellationException) throw error
        cachedDetail(id) ?: throw error
    }

    suspend fun raceIdForSlug(slug: String): String? = try {
        remote.cxRaceForSlug(slug)?.id
    } catch (error: Exception) {
        if (error is CancellationException) throw error
        dao.detailBySlug(slug)?.id ?: dao.monthsFromSlug(slug)
    }

    /** Resolución slug → torneo para los App Links de página de serie. */
    suspend fun tournamentForSlug(slug: String): CxTournament? = try {
        remote.cxTournamentForSlug(slug)
    } catch (error: Exception) {
        if (error is CancellationException) throw error
        null
    }

    /** `false` si, en el idioma activo, todas las carreras del torneo están
     *  ocultas (torneo solo nacional en inglés). Sin conexión se muestra. */
    suspend fun tournamentIsVisible(tournamentId: String): Boolean {
        val hidden = CxPresentation.hiddenClasses
        if (hidden.isEmpty()) return true
        return try {
            remote.cxTournamentHasRaces(tournamentId, hidden)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            true
        }
    }

    // Numeración n/total por temporada, en memoria; sin cachear el fallo para
    // que un reintento vuelva a consultar. Fallo → mapa vacío (insignia ausente),
    // o el mapa ya guardado si [force] pedía renovarlo.
    private val roundsCache = mutableMapOf<String, Map<String, CxRound>>()

    suspend fun rounds(season: String, force: Boolean = false): Map<String, CxRound> {
        if (!force) roundsCache[season]?.let { return it }
        return try {
            remote.cxSeasonRounds(season).also { roundsCache[season] = it }
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            roundsCache[season] ?: emptyMap()
        }
    }

    // Destacadas de la sesión; cada cambio se guarda también en la fila
    // [CX_FEATURED_CACHE_KEY] de la caché local.
    private var featuredCache: Set<String>? = null

    /** Última lectura de las destacadas: la de la sesión o, sin ella, la copia
     *  local; sin ninguna, el orden canónico (conjunto vacío). La primera
     *  pintura desde la caché las aplica para no recolocar la lista al llegar
     *  la red. */
    suspend fun cachedFeaturedRaceIds(): Set<String> = featuredCache
        ?: dao.month(CX_FEATURED_CACHE_KEY)?.let { json.decodeFromString<List<String>>(it.payload).toSet() }
        ?: emptySet()

    /** Destacadas de la red; un fallo de lectura conserva la última lectura
     *  ([cachedFeaturedRaceIds]). */
    suspend fun featuredRaceIds(): Set<String> = try {
        remote.cxFeaturedRaceIds().also { ids ->
            val changed = ids != featuredCache
            featuredCache = ids
            if (changed) dao.saveMonth(CxMonthCacheEntity(CX_FEATURED_CACHE_KEY, "", CX_FEATURED_CACHE_KEY,
                json.encodeToString(ids.sorted()), System.currentTimeMillis()))
        }
    } catch (error: Exception) {
        if (error is CancellationException) throw error
        cachedFeaturedRaceIds()
    }

    /** Clasificaciones generales de un torneo; el fallo se propaga. */
    suspend fun tournamentGeneral(tournamentId: String, seasonKey: String): CxTournamentGeneral =
        remote.cxTournamentGeneral(tournamentId, seasonKey)

    /** Carreras de las rondas de una general (nombre y enlace de cada columna).
     *  Sin conexión, las que ya estén en la caché de meses. */
    suspend fun roundRaces(ids: List<String>): List<CxRace> {
        if (ids.isEmpty()) return emptyList()
        return try {
            remote.cxRacesByIds(ids)
        } catch (error: Exception) {
            if (error is CancellationException) throw error
            val wanted = ids.toSet()
            dao.allMonths().flatMap { json.decodeFromString<List<CxRace>>(it.payload) }.filter { it.id in wanted }.distinctBy { it.id }
        }
    }

    // Buscar en los meses ya guardados no provoca una descarga de temporada.
    private suspend fun CxCacheDao.monthsFromSlug(slug: String): String? =
        allMonths().asSequence().flatMap { json.decodeFromString<List<CxRace>>(it.payload).asSequence() }
            .firstOrNull { it.slug == slug || it.slugEn == slug }?.id

    suspend fun nextDate(season: String, date: String, tournamentId: String? = null): String? = try {
        val hidden = CxPresentation.hiddenClasses
        if (tournamentId == null) remote.cxNextDate(season, date, hidden) else remote.cxTournamentNextDate(season, date, tournamentId, hidden)
    } catch (error: Exception) {
        if (error is CancellationException) throw error
        dao.months(season).flatMap { json.decodeFromString<List<CxRace>>(it.payload) }
            .filter { CxPresentation.listedInAgenda(it) && (tournamentId == null || it.tournamentId == tournamentId) }
            .flatMap { race -> if (race.categories.isEmpty()) listOf(race.dateKey) else
                race.categories.filterNot { it.isCancelled }.map { it.dateKey ?: race.dateKey } }
            .filter { it >= date && it.take(7) in CyclocrossLogic.months(season).map(YearMonth::toString) }.minOrNull()
    }

    suspend fun clear() {
        dao.clearMonths()
        dao.clearDetails()
    }

    suspend fun artworkUrls(): Set<String> {
        val races = dao.allMonths().flatMap { json.decodeFromString<List<CxRace>>(it.payload) } +
            dao.allDetails().map { json.decodeFromString<CxDetail>(it.payload).race }
        return races.flatMap { listOfNotNull(it.logoUrl, it.tournament?.logoUrl) }.filter { it.isNotBlank() }.toSet()
    }

    /** Solo estos dos meses; no consulta ni descarga una temporada CX completa. */
    suspend fun prepareOfflineMonth(month: YearMonth) {
        val season = CyclocrossLogic.season(month.atDay(1))
        for (race in month(season, month).data) detail(race.id)
    }
}

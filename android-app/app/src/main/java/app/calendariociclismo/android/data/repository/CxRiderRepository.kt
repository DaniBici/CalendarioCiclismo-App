package app.calendariociclismo.android.data.repository

import android.content.Context
import app.calendariociclismo.android.data.model.CxRiderDetailData
import app.calendariociclismo.android.data.model.CxRiderDirectory
import app.calendariociclismo.android.data.remote.SupabaseService
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.SearchLogic
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap

/** Directorio y fichas de corredores de ciclocross, con caché local. */
class CxRiderRepository(
    private val api: SupabaseService,
    private val context: Context,
) {
    companion object {
        private const val DIRECTORY_TTL_MS = 6L * 60 * 60 * 1000
        private const val DETAIL_TTL_MS = 10L * 60 * 1000
        private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    }

    val currentSeason: String get() = CyclocrossLogic.season(LocalDate.now())

    private val _directory = MutableStateFlow<CxRiderDirectory?>(null)
    val directory: StateFlow<CxRiderDirectory?> = _directory.asStateFlow()

    private val directoryMutex = Mutex()
    private val detailsCache = ConcurrentHashMap<String, CxRiderDetailData>()

    private fun directoryFile(season: String): File = File(context.cacheDir, "cx_riders_dir_v1_$season.json")

    suspend fun loadDirectory(force: Boolean = false): CxRiderDirectory? = directoryMutex.withLock {
        val season = currentSeason
        val now = System.currentTimeMillis()
        val current = _directory.value
        if (!force && current != null && current.season == season && now - current.fetchedAtMs < DIRECTORY_TTL_MS) {
            return current
        }
        if (current == null) {
            readCache(season)?.let {
                _directory.value = it
                if (!force && now - it.fetchedAtMs < DIRECTORY_TTL_MS) return it
            }
        }
        return try {
            val rows = api.cxSeasonRiders(season)
            val fresh = CxRiderDirectory(season = season, fetchedAtMs = System.currentTimeMillis(), riders = rows)
            _directory.value = fresh
            writeCache(season, fresh)
            fresh
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            _directory.value
        }
    }

    suspend fun loadDetail(riderId: String, force: Boolean = false): CxRiderDetailData {
        val season = currentSeason
        val key = "$season|$riderId"
        val now = System.currentTimeMillis()
        if (!force) {
            detailsCache[key]?.takeIf { now - it.fetchedAtMs < DETAIL_TTL_MS }?.let { return it }
        }
        return coroutineScope {
            val profileDef = async { api.cxRiderProfile(riderId, season) }
            val standingsDef = async { api.cxRiderStandings(riderId, season) }
            val upcomingDef = async { api.cxRiderUpcoming(riderId) }
            val resultsDef = async { api.cxRiderResults(riderId, season) }
            val data = CxRiderDetailData(
                season = season,
                fetchedAtMs = System.currentTimeMillis(),
                profile = profileDef.await(),
                standings = standingsDef.await(),
                upcoming = upcomingDef.await(),
                results = resultsDef.await(),
            )
            detailsCache[key] = data
            data
        }
    }

    /** Corredores solo-CX para el buscador unificado (excluye duales ya presentes en carretera). */
    fun searchRiders(directory: CxRiderDirectory, roadRiderIds: Set<String>): List<SearchLogic.Rider> {
        val seen = HashSet<String>()
        return directory.riders.mapNotNull { row ->
            if (!seen.add(row.riderId) || row.fullName.isEmpty()) return@mapNotNull null
            if (row.hasRoadPage == true) return@mapNotNull null
            if (!row.roadRiderId.isNullOrEmpty() && row.roadRiderId in roadRiderIds) return@mapNotNull null
            SearchLogic.Rider(
                riderId = row.riderId,
                name = row.fullName,
                teamName = row.teamName,
                countryCode = row.nationality,
                thumbnailUrl = row.photo,
                initials = row.initials,
                backgroundHex = null,
                textHex = null,
                isCx = true,
            )
        }
    }

    private suspend fun readCache(season: String): CxRiderDirectory? = withContext(Dispatchers.IO) {
        val file = directoryFile(season)
        if (!file.exists()) return@withContext null
        runCatching { json.decodeFromString<CxRiderDirectory>(file.readText()) }.getOrNull()
    }

    private suspend fun writeCache(season: String, directory: CxRiderDirectory) = withContext(Dispatchers.IO) {
        runCatching { directoryFile(season).writeText(json.encodeToString(directory)) }
    }
}

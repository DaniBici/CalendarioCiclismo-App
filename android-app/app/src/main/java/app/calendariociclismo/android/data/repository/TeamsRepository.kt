package app.calendariociclismo.android.data.repository

import android.content.Context
import app.calendariociclismo.android.data.model.RiderProfileRow
import app.calendariociclismo.android.data.model.ChampionJerseyDesign
import app.calendariociclismo.android.data.model.SeasonTeamRiderRow
import app.calendariociclismo.android.data.model.SeasonTeamRow
import app.calendariociclismo.android.data.model.TeamsRiderResult
import app.calendariociclismo.android.data.model.TeamsDirectory
import app.calendariociclismo.android.data.model.TeamsFeaturedRider
import app.calendariociclismo.android.data.model.TeamsRider
import app.calendariociclismo.android.data.model.TeamsRiderProfile
import app.calendariociclismo.android.data.model.TeamsTeam
import app.calendariociclismo.android.data.model.TeamsTeamDetail
import app.calendariociclismo.android.data.model.TeamsTeamResult
import app.calendariociclismo.android.data.model.TeamsUpcomingRace
import app.calendariociclismo.android.data.model.TeamsUpcomingRider
import app.calendariociclismo.android.data.model.TeamsWin
import app.calendariociclismo.android.data.model.UpcomingRaceRow
import app.calendariociclismo.android.data.remote.SupabaseService
import app.calendariociclismo.android.util.SearchLogic
import app.calendariociclismo.android.util.TeamsLogic
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import java.io.File
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.ConcurrentHashMap

/**
 * Equipos y Corredores (6.0). El directorio de la temporada (equipos con ficha,
 * plantillas, slugs y ediciones especiales) se guarda en un fichero y en
 * memoria: pinta la portada y las plantillas sin red y decide, con una sola
 * lectura, qué corredores y equipos del resto de la app enlazan a su ficha.
 * Las pruebas y resultados de cada ficha se guardan en memoria durante la
 * sesión, como los diseños de maillot.
 */
class TeamsRepository(
    private val api: SupabaseService,
    private val appContext: Context,
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val file get() = File(appContext.filesDir, "teams_directory_v6_${TeamsLogic.SEASON}.json")
    private val mutex = Mutex()

    private val _directory = MutableStateFlow<TeamsDirectory?>(null)
    /** Directorio de la temporada; null hasta la primera lectura. */
    val directory: StateFlow<TeamsDirectory?> = _directory.asStateFlow()

    private class Timed<T>(val value: T, val at: Long)
    private val teamRaces = ConcurrentHashMap<String, Timed<TeamRaces>>()
    private val riderDetails = ConcurrentHashMap<String, Timed<RiderExtras>>()

    private fun today(): LocalDate = LocalDate.now(ZoneId.of("Europe/Madrid"))

    /**
     * Directorio: el de memoria o el del fichero, y se refresca de la red si
     * tiene más de [DIRECTORY_TTL_MS] (o con [force]). Sin red, el guardado.
     */
    suspend fun loadDirectory(force: Boolean = false): TeamsDirectory? = mutex.withLock {
        val current = _directory.value ?: readFile()?.also { _directory.value = it }
        val fresh = current != null && System.currentTimeMillis() - current.fetchedAt < DIRECTORY_TTL_MS
        if (fresh && !force) return@withLock current
        val fetched = runCatching { fetchDirectory() }.getOrNull() ?: return@withLock current
        _directory.value = fetched
        writeFile(fetched)
        fetched
    }

    private suspend fun readFile(): TeamsDirectory? = withContext(Dispatchers.IO) {
        runCatching {
            file.takeIf(File::exists)?.readText()?.let { json.decodeFromString<TeamsDirectory>(it) }
        }.getOrNull()?.takeIf { it.season == TeamsLogic.SEASON }
    }

    private suspend fun writeFile(directory: TeamsDirectory) = withContext(Dispatchers.IO) {
        runCatching { file.writeText(json.encodeToString(TeamsDirectory.serializer(), directory)) }
    }

    private suspend fun fetchDirectory(): TeamsDirectory = coroutineScope {
        val season = TeamsLogic.SEASON
        val teams = async { api.seasonTeams(season) }
        val riders = async { api.seasonTeamRiders(season) }
        val seasons = async { api.teamSeasons(season) }
        val specials = async { api.specialEditionTeams() }
        // Si falla solo esta lectura, se quedan las trayectorias que ya había.
        val careers = async { runCatching { api.seasonCareers(season) }.getOrNull() }
        // Slugs sobre todas las filas de la temporada, en el orden de la web (teamId, id).
        val slugs = TeamsLogic.teamSlugs(
            seasons.await().sortedBy { it.teamId }.map { TeamsLogic.SlugSeason(it.teamId, it.name, it.gender, it.category) },
        )
        TeamsDirectory(
            season = season,
            teams = teams.await(),
            riders = riders.await(),
            slugs = slugs,
            specialEditions = specials.await().mapNotNull { row -> row.parentTeamId?.let { row.id to it } }.toMap(),
            doubtfulTeamIds = seasons.await().filter { it.continuityDoubt }.map { it.teamId }.toSet(),
            careers = careers.await() ?: _directory.value?.careers.orEmpty(),
            fetchedAt = System.currentTimeMillis(),
        )
    }

    fun clearCache() {
        _directory.value = null
        teamRaces.clear()
        riderDetails.clear()
        runCatching { file.delete() }
    }

    // ─── Lecturas del directorio ───────────────────────────────────

    private fun teamOf(directory: TeamsDirectory, row: SeasonTeamRow) = TeamsTeam(
        id = row.teamId,
        name = row.name,
        backgroundHex = row.headerBg,
        textHex = row.headerText,
        division = row.category,
        countryCode = row.countryCode,
        gender = row.gender,
        riderCount = row.riderCount,
        badgeTorsoSides = row.badgeTorsoSides,
        badgeTorsoCenter = row.badgeTorsoCenter,
        badgeShorts = row.badgeShorts,
        badgeInnerCircle = row.badgeInnerCircle,
        continuityDoubt = row.teamId in directory.doubtfulTeamIds,
        jerseyUrl = row.jerseyUrl,
        websiteUrl = row.websiteUrl,
        instagramUrl = row.instagramUrl,
        xUrl = row.xUrl,
        tiktokUrl = row.tiktokUrl,
    )

    fun teams(directory: TeamsDirectory): List<TeamsTeam> = directory.teams.map { teamOf(directory, it) }

    fun team(directory: TeamsDirectory, teamId: String): TeamsTeam? =
        directory.teams.firstOrNull { it.teamId == teamId }?.let { teamOf(directory, it) }

    fun roster(directory: TeamsDirectory, teamId: String): List<TeamsRider> {
        val today = today()
        return directory.riders.filter { it.teamId == teamId }.map { TeamsLogic.rosterRider(it, today) }
    }

    /** Corredores del directorio para el buscador, con su equipo vigente. */
    fun searchRiders(directory: TeamsDirectory): List<SearchLogic.Rider> {
        val today = today()
        val teams = directory.teams.associateBy { it.teamId }
        return directory.riders.groupBy { it.riderId }.mapNotNull { (_, rows) ->
            val row = TeamsLogic.currentAffiliation(rows, today) ?: return@mapNotNull null
            val rider = TeamsLogic.rosterRider(row, today)
            val team = teams[row.teamId]
            SearchLogic.Rider(
                riderId = rider.id,
                name = rider.name,
                teamName = team?.name,
                countryCode = rider.countryCode,
                thumbnailUrl = rider.thumbnailUrl,
                initials = TeamsLogic.initials(rider.firstName, rider.lastName),
                backgroundHex = team?.headerBg,
                textHex = team?.headerText,
            )
        }
    }

    fun teamIdForSlug(directory: TeamsDirectory, slug: String): String? {
        for (candidate in TeamsLogic.teamSlugCandidates(slug)) {
            val id = directory.slugs.entries.firstOrNull { it.value == candidate }?.key
                ?.takeIf { key -> directory.teams.any { it.teamId == key } }
            if (id != null) return id
        }
        return null
    }

    private fun affiliation(directory: TeamsDirectory, riderId: String): SeasonTeamRiderRow? =
        TeamsLogic.currentAffiliation(directory.riders.filter { it.riderId == riderId }, today())

    // ─── Fichas ────────────────────────────────────────────────────

    /** Lo que se puede pintar ya de una ficha de equipo: cabecera y plantilla. */
    fun teamSkeleton(directory: TeamsDirectory, teamId: String): TeamsTeamDetail? {
        val team = team(directory, teamId) ?: return null
        return TeamsTeamDetail(team, roster(directory, teamId), emptyList(), emptyList())
    }

    /** Próximas pruebas, pruebas disputadas y victorias de un equipo. */
    data class TeamRaces(
        val upcoming: List<TeamsUpcomingRace>,
        val results: List<TeamsTeamResult>,
        val wins: List<TeamsWin>,
    )

    /** Pruebas del equipo ya en memoria, para pintar al volver sin perder el desplazamiento. */
    fun cachedTeamRaces(teamId: String): TeamRaces? = teamRaces[teamId]?.value

    /** Ficha, programa y resultados del corredor ya en memoria. */
    fun cachedRiderExtras(riderId: String): RiderExtras? = riderDetails[riderId]?.value

    /** Próximas pruebas, pruebas disputadas (temporada y anterior) y victorias de la temporada del equipo. */
    suspend fun teamRaces(teamId: String, force: Boolean = false): TeamRaces {
        if (!force) {
            teamRaces[teamId]?.takeIf { System.currentTimeMillis() - it.at < DETAIL_TTL_MS }?.let { return it.value }
        }
        val value = coroutineScope {
            val upcoming = async { api.teamUpcomingRaces(teamId) }
            val wins = async { runCatching { api.seasonWins(TeamsLogic.SEASON, teamId = teamId) }.getOrDefault(emptyList()) }
            val current = async { api.teamSeasonResults(teamId, TeamsLogic.SEASON) }
            val previous = async { api.teamSeasonResults(teamId, TeamsLogic.SEASON - 1) }
            val results = listOf(TeamsLogic.SEASON to current.await(), TeamsLogic.SEASON - 1 to previous.await())
                .flatMap { (season, rows) ->
                    rows.map { r ->
                        TeamsTeamResult(
                            raceId = r.raceId, nameEs = r.name, nameEn = r.nameEn, startDate = r.startDate,
                            endDate = r.endDate, format = r.raceFormat, category = r.uciCategory,
                            countryCode = r.countryCode.takeUnless { r.hideFlag == true }, logoUrl = r.logoUrl,
                            position = r.rank,
                            riderName = "${r.riderFirstName.orEmpty()} ${r.riderLastName.orEmpty()}".trim().ifEmpty { null },
                            riderLastName = r.riderLastName,
                            riderId = r.riderId,
                            season = season,
                        )
                    }
                }
            TeamRaces(upcoming.await().map(::upcomingRace), results, wins.await().map(TeamsLogic::win))
        }
        teamRaces[teamId] = Timed(value, System.currentTimeMillis())
        return value
    }

    /** Datos de ficha, programa y resultados de un corredor. */
    data class RiderExtras(
        val profile: RiderProfileRow?,
        val upcoming: List<TeamsUpcomingRace>,
        val results: List<TeamsRiderResult>,
        val jerseyDesigns: List<ChampionJerseyDesign>,
        val wins: List<TeamsWin>,
    )

    /** Ficha a partir del directorio, sin lo que llega por red. */
    fun riderSkeleton(directory: TeamsDirectory, riderId: String): TeamsRiderProfile? {
        val row = affiliation(directory, riderId) ?: return null
        return TeamsRiderProfile(
            rider = TeamsLogic.rosterRider(row, today()),
            team = team(directory, row.teamId),
            upcoming = emptyList(),
            results = emptyList(),
            career = directory.careers[riderId].orEmpty(),
        )
    }

    suspend fun riderExtras(riderId: String, gender: String?, force: Boolean = false): RiderExtras {
        if (!force) {
            riderDetails[riderId]?.takeIf { System.currentTimeMillis() - it.at < DETAIL_TTL_MS }?.let { return it.value }
        }
        val value = coroutineScope {
            val profile = async { api.riderProfile(riderId, gender) }
            val upcoming = async { api.riderUpcomingRaces(riderId) }
            val wins = async { runCatching { api.seasonWins(TeamsLogic.SEASON, riderId = riderId) }.getOrDefault(emptyList()) }
            val current = async { api.riderSeasonResults(riderId, TeamsLogic.SEASON) }
            val previous = async { api.riderSeasonResults(riderId, TeamsLogic.SEASON - 1) }
            val results = current.await().map { TeamsLogic.riderResult(it, riderId, TeamsLogic.SEASON) } +
                previous.await().map { TeamsLogic.riderResult(it, riderId, TeamsLogic.SEASON - 1) }
            val jerseyRows = results.flatMap { r -> listOfNotNull(r.jersey) + r.rows.mapNotNull { it.jersey } }
            val designs = runCatching { api.championJerseyDesigns(jerseyRows) }.getOrDefault(emptyList())
            RiderExtras(
                profile.await(), upcoming.await().map(::upcomingRace), results, designs, wins.await().map(TeamsLogic::win),
            )
        }
        riderDetails[riderId] = Timed(value, System.currentTimeMillis())
        return value
    }

    /**
     * Ficha completa: el esqueleto con los datos de [extras]. La cabecera ya
     * sale entera del directorio; la ficha leída solo la pone al día.
     */
    fun riderProfile(skeleton: TeamsRiderProfile, extras: RiderExtras): TeamsRiderProfile {
        val rider = extras.profile?.let { p ->
            skeleton.rider.copy(
                birthDate = p.birthDate ?: skeleton.rider.birthDate,
                age = TeamsLogic.age(p.birthDate ?: skeleton.rider.birthDate, today()),
                birthPlace = p.birthPlace?.takeIf(String::isNotBlank),
                birthPlaceCountryCode = p.birthPlaceCountry,
                heightCm = p.heightCm,
                weightKg = p.weightKg,
                photoUrl = p.photoUrl ?: skeleton.rider.photoUrl,
                thumbnailUrl = p.photoThumbUrl ?: skeleton.rider.thumbnailUrl,
            )
        } ?: skeleton.rider
        return skeleton.copy(
            rider = rider, upcoming = extras.upcoming, results = extras.results, jerseyDesigns = extras.jerseyDesigns,
            wins = extras.wins,
        )
    }

    /** Caras del cintillo de Equipos: se leen en el momento, sin caché. */
    suspend fun featuredRiders(ids: List<String>): List<TeamsFeaturedRider> =
        api.featuredRiders(ids).distinctBy { it.riderId }.map { r ->
            TeamsFeaturedRider(
                id = r.riderId,
                initials = TeamsLogic.bannerInitials(r.firstName, r.lastName),
                thumbnailUrl = r.photoThumbUrl,
                backgroundHex = r.headerBg,
                textHex = r.headerText,
                name = listOfNotNull(r.firstName, r.lastName).filter(String::isNotBlank).joinToString(" "),
            )
        }

    private fun upcomingRace(r: UpcomingRaceRow) = TeamsUpcomingRace(
        raceId = r.raceId, nameEs = r.name, nameEn = r.nameEn, startDate = r.startDate, endDate = r.endDate,
        format = r.raceFormat, category = r.uciCategory,
        countryCode = r.countryCode.takeUnless { r.hideFlag == true }, logoUrl = r.logoUrl,
        isProvisional = r.isProvisional == true,
        isConfirmed = r.isConfirmed == true,
        riders = r.riders.map { x ->
            TeamsUpcomingRider(
                riderId = x.riderId,
                firstName = x.firstName.orEmpty(),
                lastName = x.lastName.orEmpty(),
                countryCode = x.countryCode?.takeIf(String::isNotBlank)?.lowercase(),
                dorsal = x.dorsal?.takeIf { it > 0 },
                photoThumbUrl = x.photoThumbUrl,
            )
        },
    )

    companion object {
        /** El directorio cambia con las altas del mercado: se relee cada seis horas. */
        private const val DIRECTORY_TTL_MS = 6 * 60 * 60 * 1000L
        private const val DETAIL_TTL_MS = 10 * 60 * 1000L
    }
}

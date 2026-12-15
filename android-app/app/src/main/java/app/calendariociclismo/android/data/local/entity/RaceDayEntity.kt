package app.calendariociclismo.android.data.local.entity

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
import app.calendariociclismo.android.data.model.ElevationProfile
import app.calendariociclismo.android.data.model.ProfileSummit
import app.calendariociclismo.android.data.model.ProfileWaypoint
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.data.model.RaceDayTranslations
import app.calendariociclismo.android.data.model.TimeLimitBasis
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.decodeFromJsonElement

@Entity(
    tableName = "race_days",
    indices = [
        Index("dateKey"),
        Index("raceId"),
    ],
)
data class RaceDayEntity(
    @PrimaryKey val id: String,
    val raceId: String?,
    val dateKey: String,
    val date: String?,
    val slug: String?,
    val isRestDay: Boolean,
    val isCancelledDay: Boolean,
    val stageNumber: Int?,
    val startLocation: String?,
    val finishLocation: String?,
    val startLocationEn: String?,
    val finishLocationEn: String?,
    val distanceKm: Double?,
    val primaryType: String?,
    val secondaryType: String?,
    val neutralStartTimeUtc: String?,
    val realStartTimeUtc: String?,
    val estimatedFinishTimeUtc: String?,
    val tvStatus: String?,
    val description: String?,
    val bonuses: String?,
    val notes: String?,
    val translationsJson: String? = null,
    val editorialStatus: String,
    val hasAssets: Boolean,
    val updatedAt: String?,
    val countryCode: String?,
    val elevationProfileJson: String? = null,
    val profileSummitsJson: String? = null,
    val profileWaypointsJson: String? = null,
    val profileNotViewable: Boolean = false,
    val routeGpxUrl: String? = null,
    val raceStatus: String? = null,
    val competitiveDistanceKm: Double? = null,
    val timingPolicy: String = "standard",
    val raceTimeSeconds: Double? = null,
    val averageSpeedKmh: Double? = null,
    val timeLimitSeconds: Double? = null,
    val timeLimitBasisJson: String? = null,
    val metricsUpdatedAt: String? = null,
    val cachedAt: Long,
) {
    fun toModel(): RaceDay = RaceDay(
        id = id,
        raceId = raceId,
        dateKey = dateKey,
        date = date,
        slug = slug,
        isRestDay = isRestDay,
        isCancelledDay = isCancelledDay,
        stageNumber = stageNumber,
        startLocation = startLocation,
        finishLocation = finishLocation,
        startLocationEn = startLocationEn,
        finishLocationEn = finishLocationEn,
        distanceKm = distanceKm,
        primaryType = primaryType,
        secondaryType = secondaryType,
        neutralStartTimeUtc = neutralStartTimeUtc,
        realStartTimeUtc = realStartTimeUtc,
        estimatedFinishTimeUtc = estimatedFinishTimeUtc,
        tvStatus = tvStatus,
        description = description,
        bonuses = bonuses,
        notes = notes,
        translations = translationsJson?.let {
            runCatching { entityJson.decodeFromString<RaceDayTranslations>(it) }.getOrNull()
        },
        editorialStatus = editorialStatus,
        hasAssets = hasAssets,
        updatedAt = updatedAt,
        countryCode = countryCode,
        elevationProfile = elevationProfileJson?.let {
            runCatching { entityJson.decodeFromString<ElevationProfile>(it) }.getOrNull()
        },
        profileSummits = profileSummitsJson?.let {
            decodeElements<ProfileSummit>(it)
        },
        profileWaypoints = profileWaypointsJson?.let {
            decodeElements<ProfileWaypoint>(it)
        },
        profileNotViewable = profileNotViewable,
        routeGpxUrl = routeGpxUrl,
        raceStatus = raceStatus,
        competitiveDistanceKm = competitiveDistanceKm,
        timingPolicy = timingPolicy,
        raceTimeSeconds = raceTimeSeconds,
        averageSpeedKmh = averageSpeedKmh,
        timeLimitSeconds = timeLimitSeconds,
        timeLimitBasis = timeLimitBasisJson?.let {
            runCatching { entityJson.decodeFromString<TimeLimitBasis>(it) }.getOrNull()
        },
        metricsUpdatedAt = metricsUpdatedAt,
    )

    companion object {
        private val entityJson = Json { ignoreUnknownKeys = true }

        /**
         * Decodifica una lista elemento a elemento: una fila mala se descarta y
         * el resto de la lista se conserva. Un JSON que no es una lista da null.
         */
        private inline fun <reified T> decodeElements(raw: String): List<T>? {
            val array = runCatching { entityJson.parseToJsonElement(raw) as? kotlinx.serialization.json.JsonArray }
                .getOrNull() ?: return null
            return array.mapNotNull { element ->
                runCatching { entityJson.decodeFromJsonElement<T>(element) }.getOrNull()
            }
        }

        /** Las consultas amplias no incluyen elevación. Conservar esos campos de
         * una descarga completa al actualizar la fila slim; la salida real llega
         * en la consulta slim y solo se conserva la anterior si viene vacía. */
        fun fromSlim(rd: RaceDay, cachedAt: Long, previous: RaceDayEntity?): RaceDayEntity =
            from(rd, cachedAt).copy(
                realStartTimeUtc = rd.realStartTimeUtc ?: previous?.realStartTimeUtc,
                elevationProfileJson = previous?.elevationProfileJson,
                profileSummitsJson = previous?.profileSummitsJson,
                profileWaypointsJson = previous?.profileWaypointsJson,
                profileNotViewable = previous?.profileNotViewable ?: false,
            )

        /**
         * Fila de una instantánea de carrera: completa si la jornada trae perfil
         * ([profileDayIds] null o la contiene); si no, fusionada con [previous]
         * como en [fromSlim] para no perder el perfil guardado.
         */
        fun fromSnapshot(
            rd: RaceDay,
            cachedAt: Long,
            previous: RaceDayEntity?,
            profileDayIds: Set<String>?,
        ): RaceDayEntity =
            if (profileDayIds == null || rd.id in profileDayIds) from(rd, cachedAt)
            else fromSlim(rd, cachedAt, previous)

        fun from(rd: RaceDay, cachedAt: Long): RaceDayEntity = RaceDayEntity(
            id = rd.id,
            raceId = rd.raceId,
            dateKey = rd.dateKey,
            date = rd.date,
            slug = rd.slug,
            isRestDay = rd.isRestDay,
            isCancelledDay = rd.isCancelledDay,
            stageNumber = rd.stageNumber,
            startLocation = rd.startLocation,
            finishLocation = rd.finishLocation,
            startLocationEn = rd.startLocationEn,
            finishLocationEn = rd.finishLocationEn,
            distanceKm = rd.distanceKm,
            primaryType = rd.primaryType,
            secondaryType = rd.secondaryType,
            neutralStartTimeUtc = rd.neutralStartTimeUtc,
            realStartTimeUtc = rd.realStartTimeUtc,
            estimatedFinishTimeUtc = rd.estimatedFinishTimeUtc,
            tvStatus = rd.tvStatus,
            description = rd.description,
            bonuses = rd.bonuses,
            notes = rd.notes,
            translationsJson = rd.translations?.let {
                entityJson.encodeToString(RaceDayTranslations.serializer(), it)
            },
            editorialStatus = rd.editorialStatus,
            hasAssets = rd.hasAssets,
            updatedAt = rd.updatedAt,
            countryCode = rd.countryCode,
            elevationProfileJson = rd.elevationProfile?.let { entityJson.encodeToString(ElevationProfile.serializer(), it) },
            profileSummitsJson = rd.profileSummits?.let { entityJson.encodeToString(kotlinx.serialization.builtins.ListSerializer(ProfileSummit.serializer()), it) },
            profileWaypointsJson = rd.profileWaypoints?.let { entityJson.encodeToString(kotlinx.serialization.builtins.ListSerializer(ProfileWaypoint.serializer()), it) },
            profileNotViewable = rd.profileNotViewable,
            routeGpxUrl = rd.routeGpxUrl,
            raceStatus = rd.raceStatus,
            competitiveDistanceKm = rd.competitiveDistanceKm,
            timingPolicy = rd.timingPolicy,
            raceTimeSeconds = rd.raceTimeSeconds,
            averageSpeedKmh = rd.averageSpeedKmh,
            timeLimitSeconds = rd.timeLimitSeconds,
            timeLimitBasisJson = rd.timeLimitBasis?.let {
                entityJson.encodeToString(TimeLimitBasis.serializer(), it)
            },
            metricsUpdatedAt = rd.metricsUpdatedAt,
            cachedAt = cachedAt,
        )
    }
}

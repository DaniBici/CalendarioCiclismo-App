package app.calendariociclismo.android.data.model

import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamsLogic
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Corredor CX devuelto por `cx_season_riders` o `cx_rider_profile`. */
@Serializable
data class CxRiderProfileRow(
    val riderId: String,
    val gender: String,
    val firstName: String? = null,
    val lastName: String? = null,
    val nationality: String? = null,
    val birthDate: String? = null,
    val birthDatePrecision: String? = null,
    val birthPlace: String? = null,
    val birthPlaceCountry: String? = null,
    val heightCm: Int? = null,
    val weightKg: Int? = null,
    val photoUrl: String? = null,
    val photoThumbUrl: String? = null,
    val photoSeason: Int? = null,
    val photoCredit: String? = null,
    val teamId: String? = null,
    val teamName: String? = null,
    val teamCategory: String? = null,
    val roadRiderId: String? = null,
    val hasRoadPage: Boolean? = null,
    val hasCxPage: Boolean? = null,
    val badgeTorsoSides: String? = null,
    val badgeTorsoCenter: String? = null,
    val badgeShorts: String? = null,
) {
    val isFemale: Boolean get() = gender == "female"
    val fullName: String
        get() = listOfNotNull(firstName?.trim()?.takeIf { it.isNotEmpty() }, lastName?.trim()?.takeIf { it.isNotEmpty() })
            .joinToString(" ")
    val initials: String get() = TeamsLogic.initials(firstName.orEmpty(), lastName.orEmpty())
    val photo: String?
        get() = photoUrl?.takeIf { it.isNotBlank() } ?: photoThumbUrl?.takeIf { it.isNotBlank() }

    /** Tira tricolor curada del equipo (excluye la paleta sin curar #000000/#ffffff/#000000). */
    val hasCuratedStripes: Boolean
        get() {
            val s = badgeTorsoSides?.trim()?.lowercase() ?: return false
            val c = badgeTorsoCenter?.trim()?.lowercase() ?: return false
            val sh = badgeShorts?.trim()?.lowercase() ?: return false
            if (s.isEmpty() || c.isEmpty() || sh.isEmpty()) return false
            return !(s == "#000000" && c == "#ffffff" && sh == "#000000")
        }
}

/** General activa de un torneo CX para un corredor (`cx_rider_tournament_standings`). */
@Serializable
data class CxRiderStandingRow(
    val tournamentId: String,
    val slug: String,
    val name: String,
    val nameEn: String? = null,
    val logoUrl: String? = null,
    val colorHex: String? = null,
    val category: String,
    val rank: Int,
    val points: Double? = null,
    val timeSeconds: Long? = null,
    val leaderTimeSeconds: Long? = null,
    val mode: String = "points",
) {
    val displayName: String get() = LocaleHolder.t(name, nameEn?.takeIf { it.isNotBlank() } ?: name)
}

/** Próxima carrera CX donde figura inscrito un corredor (`cx_rider_upcoming_races`). */
@Serializable
data class CxRiderUpcomingRow(
    val raceId: String,
    val slug: String,
    val slugEn: String? = null,
    val name: String,
    val nameEn: String? = null,
    val dateKey: String,
    val endDateKey: String? = null,
    @SerialName("class") val raceClass: String,
    val category: String,
    val countryCode: String? = null,
    val logoUrl: String? = null,
    val colorHex: String? = null,
    val tournamentId: String? = null,
    val tournamentName: String? = null,
    val tournamentNameEn: String? = null,
    val tournamentSlug: String? = null,
    val bib: String? = null,
) {
    val displayName: String get() = LocaleHolder.t(name, nameEn?.takeIf { it.isNotBlank() } ?: name)
}

/** Resultado CX de temporada de un corredor (`cx_rider_season_results`). */
@Serializable
data class CxRiderResultRow(
    val raceId: String,
    val slug: String,
    val slugEn: String? = null,
    val name: String,
    val nameEn: String? = null,
    val dateKey: String,
    val endDateKey: String? = null,
    @SerialName("class") val raceClass: String,
    val category: String,
    val countryCode: String? = null,
    val logoUrl: String? = null,
    val colorHex: String? = null,
    val tournamentId: String? = null,
    val tournamentName: String? = null,
    val tournamentNameEn: String? = null,
    val tournamentSlug: String? = null,
    val rank: Int? = null,
    val rankText: String? = null,
    val rankTie: String? = null,
    val irm: String? = null,
    val timeText: String? = null,
    val gapText: String? = null,
    val timeSeconds: Long? = null,
    val points: Double? = null,
    val bonusPoints: Double? = null,
    val bonusSeconds: Int? = null,
) {
    val displayName: String get() = LocaleHolder.t(name, nameEn?.takeIf { it.isNotBlank() } ?: name)
    val isWin: Boolean get() = rank == 1 && irm.isNullOrBlank()
}

@Serializable
data class CxRiderDirectory(
    val season: String,
    val fetchedAtMs: Long,
    val riders: List<CxRiderProfileRow>,
) {
    private val byId: Map<String, CxRiderProfileRow> by lazy { riders.associateBy { it.riderId } }
    private val byRoadId: Map<String, CxRiderProfileRow> by lazy {
        riders.mapNotNull { r -> r.roadRiderId?.takeIf { it.isNotBlank() }?.let { it to r } }.toMap()
    }

    fun hasRider(id: String?): Boolean = !id.isNullOrEmpty() && byId.containsKey(id)
    fun rider(id: String?): CxRiderProfileRow? = id?.takeIf { it.isNotEmpty() }?.let { byId[it] }
    fun cxRiderIdForRoad(roadId: String?): String? = roadId?.takeIf { it.isNotEmpty() }?.let { byRoadId[it]?.riderId }
}

@Serializable
data class CxRiderDetailData(
    val season: String,
    val fetchedAtMs: Long,
    val profile: CxRiderProfileRow?,
    val standings: List<CxRiderStandingRow>,
    val upcoming: List<CxRiderUpcomingRow>,
    val results: List<CxRiderResultRow>,
)

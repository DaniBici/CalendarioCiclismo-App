package app.calendariociclismo.android.data.model

import kotlinx.serialization.Serializable

/** Una fila del ránking publicado `uci_team_rankings`: última instantánea
 *  oficial de la UCI más las clasificaciones oficiales y las penalizaciones
 *  posteriores. Las columnas de temporada y desglose llegan desde la 5.2.6. */
@Serializable
data class UciTeamRankingRow(
    val gender: String,
    val rank: Int,
    val previousRank: Int? = null,
    val uciTeamId: Long,
    val teamId: String? = null,
    val teamCategory: String? = null,
    val sourceName: String,
    val displayName: String,
    val teamCode: String? = null,
    val countryCode: String? = null,
    val points: Double,
    val rankingDate: String,
    val sourceUrl: String,
    val seasonYear: Int? = null,
    val officialPoints: Double? = null,
    val provisionalPoints: Double? = null,
    val penaltyPoints: Double? = null,
    val officialRankingDate: String? = null,
    /** ProTeams con invitación obligatoria al WorldTour: depende de cuántos
     *  WorldTeams haya (2.1.007 bis) y lo calcula la base. */
    val mandatoryInvitations: Int? = null,
    /** Última reescritura del ránking (varias al día). */
    val syncedAt: String? = null,
) {
    /** La temporada del ránking (19-10-2026 a 17-10-2027 para 2027) define
     *  las invitaciones del año siguiente. */
    val invitationSeason: Int
        get() = (seasonYear ?: rankingDate.take(4).toIntOrNull() ?: java.time.LocalDate.now().year) + 1
}

/** Una fila de `uci_team_triennial_rankings`: puntos de las tres temporadas que
 *  cuentan para las licencias WorldTour. */
@Serializable
data class UciTriennialRankingRow(
    val gender: String,
    val rank: Int,
    val teamId: String? = null,
    val teamCategory: String? = null,
    val displayName: String,
    val countryCode: String? = null,
    val points: Double,
    /** Primera temporada del trienio. */
    val cycleStart: Int,
    /** Puestos que cumplen el criterio deportivo de las licencias. */
    val licencePlaces: Int,
    val rankingDate: String,
    val syncedAt: String? = null,
) {
    val meetsLicence: Boolean get() = rank <= licencePlaces
}

/** Fila de `season_win_ranking`: un corredor o un equipo con sus victorias de la
 *  temporada por categoría UCI de la carrera (`[generales, etapas, un día]`). */
@Serializable
data class SeasonWinRankingRow(
    val gender: String,
    /** `rider` o `team`. */
    val entity: String,
    val id: String,
    val firstName: String? = null,
    val lastName: String? = null,
    val teamId: String? = null,
    val teamName: String? = null,
    val countryCode: String? = null,
    val wins: Map<String, List<Int>>,
) {
    val isTeam: Boolean get() = entity == "team"
    val name: String
        get() = if (isTeam) teamName.orEmpty() else listOfNotNull(firstName, lastName).filter { it.isNotEmpty() }.joinToString(" ")
}

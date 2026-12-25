package app.calendariociclismo.android.data.model

import kotlinx.serialization.Serializable

/**
 * Destacado del cintillo "Hoy" (tabla `today_highlights`).
 * Editado desde panel admin. Cada entrada apunta a una jornada, startlist u orden de salida.
 */
@Serializable
data class TodayHighlight(
    val id: String,
    val position: Int = 0,
    val targetType: String,                 // "raceDay" | "startlist" | "startOrder" | "season" | "cxRace" | "cxTournament"
    val scope: String? = null,              // "road" | "cx". Ausente en documentos antiguos.
    val raceId: String? = null,
    val raceDayId: String? = null,
    val cxRaceId: String? = null,
    val cxTournamentId: String? = null,
    val seasonYear: Int? = null,            // Solo "season": temporada del calendario.
    val customTitle: String? = null,
    val customTitleEn: String? = null,
    val customDetail: String? = null,
    val customDetailEn: String? = null,
    val visibleFrom: String? = null,
    val visibleUntil: String? = null,
    val updatedAt: String? = null,
    /** Solo "teams": los cuatro corredores del cintillo, en orden. */
    val featuredRiderIds: List<String>? = null,
    /** Solo "team": ficha de un equipo concreto. */
    val teamId: String? = null,
    /** Solo "rider": ficha de un corredor concreto. */
    val riderId: String? = null,
)

package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.RaceDay

/**
 * Niveles 1–5 (de más fácil a más duro) de las teselas de la ficha de etapa.
 * Espejo de `stageTileLevels` de `js/shared.js` y de iOS; umbrales en
 * `docs/memory/apps-rediseno.md`. Funciones puras, sin Compose.
 */
object StageTileLevels {
    data class Levels(val distance: Int?, val elevation: Int?, val type: Int?, val finish: Int?)

    private val DISTANCE_LIMITS = listOf(150.0, 175.0, 200.0, 225.0)
    private val ELEVATION_LIMITS = listOf(1000.0, 1750.0, 2500.0, 3250.0)
    private val FINISH_LIMITS = listOf(3.0, 4.5, 6.0, 8.0)

    private val TYPE_LEVEL = mapOf(
        "flat" to 1, "ttt" to 1, "itt" to 2, "rolling" to 2,
        "cotas" to 3, "cobbles" to 3, "sterrato" to 3, "ribinou" to 3, "uphill_finish" to 3,
        "medium_mountain" to 4, "high_mountain" to 5, "chrono_climb" to 5,
    )

    /** Primer límite que supera el valor (1-based); si no supera ninguno, límites + 1. */
    fun level(value: Double, limits: List<Double>): Int {
        val i = limits.indexOfFirst { value < it }
        return if (i == -1) limits.size + 1 else i + 1
    }

    fun distanceLevel(km: Double?): Int? =
        if (km != null && km > 0.0) level(km, DISTANCE_LIMITS) else null

    fun elevationLevel(gainMeters: Int?): Int? =
        gainMeters?.let { level(it.toDouble(), ELEVATION_LIMITS) }

    /** Perfil por tipo; un final en alto o una cronoescalada secundaria sube un nivel (máx. 5). */
    fun typeLevel(primaryType: String?, secondaryType: String?): Int? {
        val base = TYPE_LEVEL[primaryType] ?: return null
        val bump = secondaryType == "summit_finish" || secondaryType == "chrono_climb"
        return if (bump) minOf(5, base + 1) else base
    }

    /** Pendiente media (%) del puerto de meta. */
    fun finishLevel(avgGradient: Double?): Int? = avgGradient?.let { level(it, FINISH_LIMITS) }

    /**
     * Puerto de meta: la cima más lejana que acaba a ≤ 0,5 km de la meta y
     * con pie conocido; null sin perfil GPX o sin cima de ese tipo.
     */
    fun finishClimb(rd: RaceDay): app.calendariociclismo.android.data.model.ProfileSummit.ClimbStats? {
        val profile = rd.elevationProfile ?: return null
        val distance = rd.distanceKm ?: profile.distance
        if (profile.points.size < 2 || distance <= 0.0) return null
        val top = rd.profileSummits.orEmpty()
            .filter { s ->
                val km = s.km
                val start = s.startKm
                km != null && start != null && start < km && distance - km <= 0.5
            }
            .maxByOrNull { it.km ?: 0.0 } ?: return null
        return top.climbStats(profile.points)
    }

    fun levels(rd: RaceDay): Levels = Levels(
        distance = distanceLevel(rd.distanceKm),
        elevation = elevationLevel(rd.elevationProfile?.elevationGain),
        type = typeLevel(rd.primaryType, rd.secondaryType),
        finish = finishLevel(finishClimb(rd)?.avgGradient),
    )
}

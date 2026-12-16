package app.calendariociclismo.android.ui.components

import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Color de Tour, Giro o Vuelta y el texto que va sobre él, igual en claro y en
 * oscuro (web: `--race-accent` de `css/app.css`). Lo llevan la etapa actual y la
 * pestaña activa de sus clasificaciones.
 */
data class RaceAccent(val fill: Color, val ink: Color) {
    companion object {
        private val Tour = RaceAccent(Color(0xFFFFE100), Color(0xFF10233F))
        private val Giro = RaceAccent(Color(0xFFEF5A9D), Color.White)
        private val Vuelta = RaceAccent(Color(0xFFE30613), Color.White)

        // El «-2» del año evita otras carreras (giro-della-…, la-vuelta-a-…).
        private val SLUGS = listOf(
            Tour to listOf("tour-de-francia", "tour-de-francia-femenino", "tour-de-france", "tour-de-france-femmes"),
            Giro to listOf("giro-de-italia", "giro-de-italia-femenino", "giro-ditalia", "giro-ditalia-women"),
            Vuelta to listOf("la-vuelta", "la-vuelta-femenina"),
        )

        fun forSlug(slug: String?): RaceAccent? {
            if (slug == null) return null
            return SLUGS.firstOrNull { (_, bases) -> bases.any { slug.startsWith("$it-2") } }?.first
        }
    }
}

/** Color de la Gran Vuelta en pantalla; null en el resto de carreras. */
val LocalRaceAccent = compositionLocalOf<RaceAccent?> { null }

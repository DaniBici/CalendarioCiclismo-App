package app.calendariociclismo.android.ui.components

import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.graphics.Color
import app.calendariociclismo.android.ui.theme.CCColors
import app.calendariociclismo.android.util.GrandTour

/** Acento de una Gran Vuelta y la tinta que da contraste sobre él. */
data class RaceAccent(val accent: Color, val ink: Color) {
    companion object {
        fun forSlug(slug: String?): RaceAccent? = when (GrandTour.fromSlug(slug)) {
            GrandTour.TOUR -> RaceAccent(CCColors.TourAccent, CCColors.TourInk)
            GrandTour.GIRO -> RaceAccent(CCColors.GiroAccent, CCColors.GiroInk)
            GrandTour.VUELTA -> RaceAccent(CCColors.VueltaAccent, CCColors.VueltaInk)
            null -> null
        }
    }
}

/** Acento de la carrera en pantalla (null salvo en Grandes Vueltas); lo fijan Carrera y Resultados. */
val LocalRaceAccent = compositionLocalOf<RaceAccent?> { null }

package app.calendariociclismo.android.util

/**
 * Grandes Vueltas (Tour, Giro, Vuelta; masculinas y femeninas), detectadas por
 * el slug de la carrera. Se casa el prefijo con el año («-20xx») para no coger
 * otras carreras (giro-della-toscana, la-vuelta-a-burgos…), como el CSS de la
 * web (`--race-accent`).
 */
enum class GrandTour {
    TOUR, GIRO, VUELTA;

    companion object {
        private val SLUG = Regex(
            "^(tour-de-francia|tour-de-france|giro-de-italia|giro-ditalia|la-vuelta)" +
                "(?:-femenina|-femenino|-femmes|-women)?-20\\d\\d",
        )

        fun fromSlug(slug: String?): GrandTour? {
            val base = SLUG.find(slug.orEmpty().lowercase())?.groupValues?.get(1) ?: return null
            return when (base) {
                "tour-de-francia", "tour-de-france" -> TOUR
                "giro-de-italia", "giro-ditalia" -> GIRO
                else -> VUELTA
            }
        }
    }
}

package app.calendariociclismo.android.ui.stage

import androidx.compose.ui.graphics.Color

/**
 * Colores de cima, sprint y bonificación del perfil según la carrera.
 *
 * Tabla única, espejo de `js/stage/profile-theme.js`. Cada tema es una fila:
 * `cima`, `sprint` y `bonus`, con el color de la letra cuando no es blanco.
 * Ningún otro archivo repite estos colores: el perfil, la ficha de puerto y
 * Puntos clave los leen de aquí. Criterio y casos pendientes:
 * `docs/plans/perfiles-colores-worldtour.md`. La letra del icono supera 4,5 a 1
 * sobre el relleno de cada tema.
 */
internal data class ProfileThemeColors(
    val cima: Color,
    val sprint: Color,
    val bonus: Color,
    val sprintText: Color = Color.White,
    val bonusText: Color = Color.Black,
)

internal object ProfileThemes {
    const val DEFAULT = "tour"

    private val ambar = Color(0xFFF9AB00)
    private fun theme(cima: Long, sprint: Long, sprintText: Color = Color.White) =
        ProfileThemeColors(Color(cima), Color(sprint), ambar, sprintText, Color.Black)

    val table: Map<String, ProfileThemeColors> = mapOf(
        // Tour de Francia, Tour Femmes y París-Niza. Tema por defecto.
        "tour" to theme(0xFFC53030, 0xFF0B7A45),
        // Giro: maglia azzurra y ciclamino (tono más violeta que el oficial).
        "giro" to theme(0xFF0B5FA5, 0xFF8A2F9A),
        // Giro Women: la clasificación de puntos es la maglia rossa.
        "giro_f" to theme(0xFF0B5FA5, 0xFFB4182C),
        // La Vuelta, Vuelta Femenina, Auvernia-Ródano-Alpes, Dauphiné, Itzulia, Guangxi.
        "vuelta" to theme(0xFF0B5FA5, 0xFF0B7A45),
        "tirreno" to theme(0xFF0B7A45, 0xFF8A2F9A),
        "catalunya" to theme(0xFFC53030, 0xFF0B5FA5),
        "romandia" to theme(0xFF0A4F94, 0xFFE97A00, Color.Black),
        "suiza" to theme(0xFF0B7A45, 0xFF0B5FA5),
        "gran_bretana" to theme(0xFF0B5FA5, 0xFFC53030),
        "uae" to theme(0xFF0B5FA5, 0xFF5B6472),
        "renewi" to theme(0xFFC53030, 0xFF007C7C),
        "polonia" to theme(0xFF0B5FA5, 0xFF0B7A45),
    )

    // Carreras con tema propio, por slug. El orden importa: la variante
    // femenina va antes que el prefijo masculino.
    private val bySlug = listOf(
        Regex("^giro-d(e-)?italia-(femenino|women)") to "giro_f",
        Regex("^giro-d(e-)?italia") to "giro",
        Regex("^la-vuelta") to "vuelta",
        Regex("^tour-auvernia-rodano-alpes|^tour-auvergne-rhone-alpes|dauphine") to "vuelta",
        Regex("^itzulia") to "vuelta",
        Regex("^tour-de-guangxi") to "vuelta",
        Regex("^tirreno-adriatico") to "tirreno",
        Regex("^volta-a-catalunya") to "catalunya",
        Regex("^tour-de-(romandia|romandie)") to "romandia",
        Regex("^(vuelta-a-suiza|tour-de-suisse|tour-down-under)") to "suiza",
        Regex("^(vuelta-a-gran-bretana-femenina|tour-of-britain-women)") to "gran_bretana",
        Regex("^uae-tour") to "uae",
        Regex("^(tour-del-benelux|renewi-tour)") to "renewi",
        Regex("^(vuelta-a-polonia|tour-de-pologne)") to "polonia",
    )

    /** Tema de la carrera o, si no tiene slug, el de la jornada. */
    fun name(raceSlug: String?, daySlug: String? = null): String {
        for (slug in listOf(raceSlug, daySlug)) {
            if (slug.isNullOrEmpty()) continue
            for ((pattern, name) in bySlug) if (pattern.containsMatchIn(slug)) return name
        }
        return DEFAULT
    }

    fun colors(name: String): ProfileThemeColors = table[name] ?: table.getValue(DEFAULT)
}

/** Colores fijos de los demás tipos de punto del perfil. */
internal object ProfilePointColors {
    val split = Color(0xFF00838F)
    val sterrato = Color(0xFF9C7A3C)
    val pave = Color(0xFF6B6F78)
    /** Banda de sectores de sterrato bajo la regla de kilómetros. */
    val sterratoBand = Color(0xFFC4975A)
}

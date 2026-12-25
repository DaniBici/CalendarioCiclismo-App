package app.calendariociclismo.android.data.model

import kotlinx.serialization.Serializable

@Serializable
data class Team(
    val id: String,
    val name: String,
    val badgeTorsoCenter: String,
    val badgeTorsoSides: String,
    val badgeShorts: String,
    val badgeInnerCircle: String? = null,
    val headerBg: String,
    val headerText: String,
    /** Alias de matching (uno por línea) — para casar nombres crudos de fuentes
     *  externas (UCI/Tissot) por nombre, como `findMatchingTeam` en la web. */
    val nameAliases: String? = null,
    /** Categoría UCI (WT/WWT/PT/PRW/CT/CTW/NTM/NTW/CLUBM/CLUBW).
     *  Opcional con default para no romper selects existentes. */
    val category: String? = null,
    /** Identidad de selección (`selection`/`club`, `national`/`regional`) y su
     *  código: `countryCode` ISO en minúscula o, sin país, `selectionCode`. */
    val teamKind: String? = null,
    val selectionScope: String? = null,
    val countryCode: String? = null,
    val selectionCode: String? = null,
    /** Ilustración frontal del maillot (1024 px; -256.webp para miniatura),
     *  propia en ediciones especiales/selecciones o heredada de `team_seasons`. */
    val jerseyUrl: String? = null,
) {
    /** Miniatura de 256 px del maillot para listas y clasificaciones WT/WWT. */
    val jerseyThumbUrl: String?
        get() = jerseyUrl?.takeIf(String::isNotBlank)?.let {
            if (it.endsWith("-1024.webp")) it.removeSuffix("-1024.webp") + "-256.webp" else it
        }
    /** Selección nacional: en resultados se muestra como país, sin franjas. */
    val isNationalSelection: Boolean
        get() = teamKind == "selection" && selectionScope == "national"

    /**
     * Franjas en una tabla de resultados: cuadrado con colores curados. Una
     * selección nacional lo lleva solo si la tabla mezcla clubes y selecciones
     * (`mixed`), para que todas las filas queden alineadas.
     */
    fun hasResultBadge(mixed: Boolean = false): Boolean = hasVisibleBadge && (!isNationalSelection || mixed)

    /** El cuadrado solo se muestra con colores curados del equipo. */
    val hasVisibleBadge: Boolean
        get() {
            val center = normalizeBadgeColor(badgeTorsoCenter) ?: return false
            val sides = normalizeBadgeColor(badgeTorsoSides) ?: return false
            val shorts = normalizeBadgeColor(badgeShorts) ?: return false
            val innerRaw = badgeInnerCircle?.trim().orEmpty()
            if (innerRaw.isNotEmpty()) return normalizeBadgeColor(innerRaw) != null

            return center != "#ffffff"
                || sides !in DEFAULT_BADGE_DARKS
                || shorts !in DEFAULT_BADGE_DARKS
        }

    private companion object {
        val DEFAULT_BADGE_DARKS = setOf("#000000", "#111111")

        fun normalizeBadgeColor(value: String?): String? {
            val color = value?.trim()?.lowercase() ?: return null
            if (Regex("^#[0-9a-f]{6}$").matches(color)) return color
            if (Regex("^#[0-9a-f]{3}$").matches(color)) {
                return "#" + color.drop(1).map { "$it$it" }.joinToString("")
            }
            return null
        }
    }
}

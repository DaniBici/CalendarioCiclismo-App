package app.calendariociclismo.android.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color

/**
 * Port Kotlin del enum de colores de badges de `ios-app/.../Theme/AppTheme.swift`.
 *
 * Cada badge tiene color de fondo (con opacidad baja) y color de texto/icono.
 */
data class BadgeColor(val background: Color, val foreground: Color)

private fun mix(bg: Color): Color = bg.copy(alpha = 0.15f)

/**
 * Categoría UCI y género: superficie neutra (el color queda para el tipo de
 * etapa y los estados).
 */
@Composable
@ReadOnlyComposable
@Suppress("UNUSED_PARAMETER")
fun categoryBadgeColor(category: String?): BadgeColor = neutralBadgeColor()

/** Etiqueta neutra con texto atenuado (categoría, género). */
@Composable
@ReadOnlyComposable
fun neutralBadgeColor(): BadgeColor =
    BadgeColor(neutralFill, MaterialTheme.colorScheme.onSurfaceVariant)

/**
 * Etiqueta neutra de enlace (TV, Íntegra, dorsales, orden de salida,
 * resultados): texto principal sobre la superficie neutra.
 */
@Composable
@ReadOnlyComposable
fun neutralLinkBadgeColor(): BadgeColor =
    BadgeColor(neutralFill, MaterialTheme.colorScheme.onSurface)

/** Colores de badge por tipo de etapa (llana, media montaña, CRI, etc). */
@Composable
@ReadOnlyComposable
fun stageTypeBadgeColor(type: String?): BadgeColor {
    val dark = isSystemInDarkTheme()
    // Claro con los tokens `--type-*` de la web (texto de 4,5:1 sobre su
    // fondo); oscuro con el tinte al 15 % y el color vivo.
    fun tint(lightBg: Long, lightFg: Long, darkFg: Long): BadgeColor =
        if (dark) BadgeColor(mix(Color(darkFg)), Color(darkFg))
        else BadgeColor(Color(lightBg), Color(lightFg))
    return when (type) {
        "flat" -> tint(0xFFE8F5E9, 0xFF2E7D32, 0xFF8CDC64)
        "rolling" -> tint(0xFFDCEDC8, 0xFF3F6B1F, 0xFF7AB85A)
        "cotas" -> tint(0xFFEDF0D4, 0xFF7A5410, 0xFFBCB755)
        "medium_mountain" -> tint(0xFFFFF3E0, 0xFFB34700, 0xFFFFB750)
        "high_mountain", "summit_finish" -> tint(0xFFFCE4EC, 0xFFB71C1C, 0xFFFF7864)
        "uphill_finish" -> tint(0xFFFFF0D8, 0xFF8F4A00, 0xFFFFA030)
        // Cronoescalada con el azul de contrarreloj, como `stage-type--chrono`
        // de la web.
        "itt", "ttt", "chrono_climb" -> tint(0xFFE8F4FD, 0xFF1565C0, 0xFF64C8FF)
        "cobbles" -> tint(0xFFF0F0F0, 0xFF616161, 0xFFA8A8A8)
        "sterrato" -> tint(0xFFF5EDE0, 0xFF795548, 0xFFD4BC8C)
        else -> neutralBadgeColor()
    }
}

/**
 * Colores del badge de TV. Color con significado solo en los estados: en
 * directo verde, «No TV España» rojo, sin confirmar naranja. Emisión con hora,
 * Íntegra y Live texto previo van en la etiqueta neutra de enlace.
 */
@Composable
@ReadOnlyComposable
fun tvStatusBadgeColor(
    status: String?,
    hasBroadcasts: Boolean,
    isLiveText: Boolean = false,
    isLiveTextPre: Boolean = false,
    isTvLive: Boolean = false,
): BadgeColor {
    val dark = isSystemInDarkTheme()
    val green = if (dark) CCColors.DarkGreen else CCColors.LightGreen
    return when {
        isLiveTextPre -> neutralLinkBadgeColor()
        isTvLive -> BadgeColor(mix(green), green)
        isLiveText -> BadgeColor(mix(green), green)
        status == "none" -> neutralBadgeColor()
        status == "unavailable_es" -> {
            val fg = if (dark) CCColors.DarkRed else CCColors.LightRed
            BadgeColor(mix(fg), fg)
        }
        status == "pending" -> {
            val fg = if (dark) CCColors.DarkOrange else CCColors.LightOrange
            BadgeColor(mix(fg), fg)
        }
        hasBroadcasts || status == "confirmed" -> neutralLinkBadgeColor()
        else -> neutralBadgeColor()
    }
}

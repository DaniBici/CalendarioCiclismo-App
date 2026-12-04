package app.calendariociclismo.android.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Parsea un hex string ("#RRGGBB" o "RRGGBB", con o sin alpha) a `Color`.
 * Devuelve `fallback` si la cadena es nula o inválida, para que las call sites
 * no tengan que envolver todo en try/catch.
 */
fun colorFromHex(hex: String?, fallback: Color = Color(0xFF888888)): Color {
    if (hex.isNullOrEmpty()) return fallback
    val clean = hex.removePrefix("#")
    return try {
        when (clean.length) {
            6 -> Color(
                red = clean.substring(0, 2).toInt(16) / 255f,
                green = clean.substring(2, 4).toInt(16) / 255f,
                blue = clean.substring(4, 6).toInt(16) / 255f,
            )
            8 -> Color(
                alpha = clean.substring(0, 2).toInt(16) / 255f,
                red = clean.substring(2, 4).toInt(16) / 255f,
                green = clean.substring(4, 6).toInt(16) / 255f,
                blue = clean.substring(6, 8).toInt(16) / 255f,
            )
            else -> fallback
        }
    } catch (_: NumberFormatException) {
        fallback
    }
}

/**
 * Paleta de la app (`docs/memory/apps-rediseno.md`): claro = Figma, oscuro =
 * Grafito. Mismos nombres y cifras que iOS `AppTheme`.
 */
object CCColors {
    // ─── Dark ───
    val DarkBg = Color(0xFF0B0C0F)
    val DarkCard = Color(0xFF24262B)
    val DarkCardHover = Color(0xFF2E3036)
    val DarkSecondary = Color(0xFF2E3036)
    val DarkHeader = Color(0xFF222429)
    val DarkTint = Color(0xFF2E3036)
    val DarkBorder = Color(0xFF3A3D44)
    val DarkBorderLight = Color(0xFF4C5058)
    val DarkBorderStrong = Color(0xFF8F949D)
    val DarkControlBorder = Color(0xFF6C6D70)
    val DarkOutline = Color(0xFF8F949D)  // para Switch thumb, OutlinedTextField, etc.
    val DarkText = Color(0xFFF2F3F5)
    val DarkTextMuted = Color(0xFFA9ADB5)
    val DarkTextDim = Color(0xFF8F949D)
    val DarkAccent = Color(0xFF1A73E8)
    val DarkAccentText = Color(0xFF6AA6F8)
    // Lima de marca en oscuro (logotipo y splash); en claro sigue el azul.
    val DarkBrand = Color(0xFFB7F34A)
    val DarkInverseBg = Color(0xFFF2F3F5)
    val DarkInverseText = Color(0xFF0B0C0F)
    val DarkRed = Color(0xFFFFB4AB)
    val DarkGreen = Color(0xFF6DD58C)
    val DarkBlue = Color(0xFF7FCFFF)
    val DarkOrange = Color(0xFFFFB77C)
    val DarkFemale = Color(0xFFF48FB1)
    val DarkMale = Color(0xFF90CAF9)

    // ─── Light ───
    val LightBg = Color(0xFFF5F8FD)
    val LightCard = Color(0xFFF5F8FD)
    val LightCardHover = Color(0xFFE8F1FF)
    val LightHeader = Color(0xFFF5F8FD)
    val LightTint = Color(0xFFE8F1FF)
    val LightBorder = Color(0xFFC3CCD8)
    val LightBorderLight = Color(0xFFCFD7E2)
    val LightBorderStrong = Color(0xFF7C8A9F)
    val LightControlBorder = Color(0xFF959FAD)
    val LightOutline = Color(0xFF747775)  // para Switch thumb, OutlinedTextField, etc.
    val LightText = Color(0xFF10233F)
    val LightTextMuted = Color(0xFF44546B)
    val LightTextDim = Color(0xFF56657B)
    val LightAccent = Color(0xFF1769E0)
    val LightAccentText = Color(0xFF1455C0)
    val LightBrand = Color(0xFF1769E0)
    val LightInverseBg = Color(0xFF10233F)
    val LightInverseText = Color(0xFFFFFFFF)
    val LightRed = Color(0xFFC5221F)
    val LightGreen = Color(0xFF137333)
    val LightBlue = Color(0xFF1A73E8)
    val LightOrange = Color(0xFFE37400)
    val LightFemale = Color(0xFFAD1457)
    val LightMale = Color(0xFF1565C0)

    // ─── Grandes Vueltas (acento y tinta, iguales en claro y oscuro) ───
    val TourAccent = Color(0xFFFFE100)
    val TourInk = Color(0xFF10233F)
    val GiroAccent = Color(0xFFEF5A9D)
    val GiroInk = Color(0xFF10233F)
    val VueltaAccent = Color(0xFFE30613)
    val VueltaInk = Color(0xFFFFFFFF)

    // ─── Teselas de la etapa: nivel 1–5 (fondo / borde / texto) ───
    val TileLabel = Color(0xFF10233F)
    val TileBg = listOf(
        Color(0xFFC9F6C2), Color(0xFFC2F6E7), Color(0xFFEEF6C2), Color(0xFFF6E7C2), Color(0xFFF6C2C2),
    )
    val TileBorder = listOf(
        Color(0xFF18B400), Color(0xFF4FD3A5), Color(0xFF9CB400), Color(0xFFE0BF62), Color(0xFFB40000),
    )
    val TileText = listOf(
        Color(0xFF1A6410), Color(0xFF006B43), Color(0xFF546300), Color(0xFF6B4E00), Color(0xFF8F0000),
    )
}

/** Paleta resuelta para el tema activo (claro u oscuro); ver [LocalCCPalette]. */
data class CCPalette(
    val tint: Color,
    val header: Color,
    val borderStrong: Color,
    val controlBorder: Color,
    val brand: Color,
    val inverseBg: Color,
    val inverseText: Color,
    val accentText: Color,
    val textDim: Color,
    val female: Color,
    val male: Color,
)

val CCLightPalette = CCPalette(
    tint = CCColors.LightTint,
    header = CCColors.LightHeader,
    borderStrong = CCColors.LightBorderStrong,
    controlBorder = CCColors.LightControlBorder,
    brand = CCColors.LightBrand,
    inverseBg = CCColors.LightInverseBg,
    inverseText = CCColors.LightInverseText,
    accentText = CCColors.LightAccentText,
    textDim = CCColors.LightTextDim,
    female = CCColors.LightFemale,
    male = CCColors.LightMale,
)

val CCDarkPalette = CCPalette(
    tint = CCColors.DarkTint,
    header = CCColors.DarkHeader,
    borderStrong = CCColors.DarkBorderStrong,
    controlBorder = CCColors.DarkControlBorder,
    brand = CCColors.DarkBrand,
    inverseBg = CCColors.DarkInverseBg,
    inverseText = CCColors.DarkInverseText,
    accentText = CCColors.DarkAccentText,
    textDim = CCColors.DarkTextDim,
    female = CCColors.DarkFemale,
    male = CCColors.DarkMale,
)

/** Proporcionada por `CalendarioCiclismoTheme`; por defecto, la paleta clara. */
val LocalCCPalette = staticCompositionLocalOf { CCLightPalette }

/** Acceso corto: `MaterialTheme.cc.borderStrong`. */
val MaterialTheme.cc: CCPalette
    @Composable @ReadOnlyComposable
    get() = LocalCCPalette.current

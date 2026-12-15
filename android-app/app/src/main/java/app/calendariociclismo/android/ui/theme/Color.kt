package app.calendariociclismo.android.ui.theme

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
 * Paleta de la app, portada desde `css/app.css` para mantener paridad visual
 * con la web y el iOS (que también reutiliza esos tokens vía SwiftUI).
 */
object CCColors {
    // ─── Dark ───
    // Paleta Grafito de la web (`css/tokens.css`): superficies casi sin croma.
    val DarkBg = Color(0xFF0B0C0F)
    val DarkCard = Color(0xFF24262B)
    val DarkCardHover = Color(0xFF2E3036)
    val DarkSecondary = Color(0xFF2E3036)
    val DarkBorder = Color(0xFF3A3D44)
    val DarkOutline = Color(0xFF8F949D)  // para Switch thumb, OutlinedTextField, etc.
    val DarkText = Color(0xFFF2F3F5)
    val DarkTextMuted = Color(0xFFA9ADB5)
    // Lima de marca en oscuro (`--brand` de `css/tokens.css`); en claro sigue el azul.
    val DarkAccent = Color(0xFFB7F34A)
    val DarkRed = Color(0xFFFFB4AB)
    val DarkGreen = Color(0xFF6DD58C)
    val DarkBlue = Color(0xFF7FCFFF)
    val DarkOrange = Color(0xFFFFB77C)
    // Fondo del segmento activo del SegmentedButton (secondaryContainer) — lima
    // de marca al 15 % horneado sobre la superficie oscura DarkCard (el
    // `--accent-dim` de la web), para sustituir el morado por defecto de M3.
    // Texto/icono = DarkAccent.
    val DarkSegmentedActive = Color(0xFF3A4530)

    // ─── Light ───
    // `--bg` de la web y fondo de iOS: las tarjetas se separan por tono.
    val LightBg = Color(0xFFEEF1F5)
    val LightCard = Color(0xFFFFFFFF)
    // Gris neutro balanceado para superficies elevadas neutras (tarjetas de
    // detalle y Ajustes). Antes 0xFFF1F3F4, que tenía un punto cálido y, al
    // mezclarse sobre blanco, daba un tono rosado/lila perceptible. Este valor
    // tiene R=G=B equilibrados (gris puro) para que la superficie no tire ni a
    // rosa ni a azul.
    val LightCardHover = Color(0xFFE9EDF3)
    val LightHeader = Color(0xFFEDF1F6)
    val LightBorder = Color(0xFFD8DEE8)
    val LightOutline = Color(0xFF747775)  // para Switch thumb, OutlinedTextField, etc.
    val LightText = Color(0xFF1F1F1F)
    val LightTextMuted = Color(0xFF5F6368)
    val LightAccent = Color(0xFF1A73E8)
    // Texto en acento sobre el tinte de acento (`--accent-text` de la web): el
    // #1A73E8 se quedaba en ~3,7:1 sobre el tinte del 15 %; este pasa 4,5:1.
    val LightAccentText = Color(0xFF1560BD)
    // Rojo y naranja algo más oscuros que `--red` y `--orange` de la web: se
    // usan como texto sobre su propio tinte y así pasan de 4,5:1.
    val LightRed = Color(0xFFB3261E)
    val LightGreen = Color(0xFF137333)
    val LightBlue = Color(0xFF1A73E8)
    val LightOrange = Color(0xFF954C00)
    // Fondo del segmento activo del SegmentedButton (secondaryContainer) — azul
    // de marca al ~14% horneado sobre blanco (el segmento se rellena opaco), para
    // sustituir el lavanda por defecto de M3. Texto/icono = LightAccent.
    val LightSegmentedActive = Color(0xFFDFEBFC)

    // ─── Iconos de materiales de Próximas (css/proximas.css + tokens.css) ───
    // Solo el icono lleva color; el texto del botón va en onSurface.
    val DarkMatList = Color(0xFF6AA6F8)
    val LightMatList = Color(0xFF1560BD)
    val DarkMatSchedule = Color(0xFF45D9E0)
    val LightMatSchedule = Color(0xFF006F80)
    val DarkMatTv = Color(0xFFD2B4FF)
    val LightMatTv = Color(0xFF7B1FA2)
    val DarkMatResults = Color(0xFFF0DC3C)
    val LightMatResults = Color(0xFF6E6000)
}

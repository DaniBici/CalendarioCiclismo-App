package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import android.graphics.Paint
import android.graphics.Typeface
import app.calendariociclismo.android.data.model.ElevationProfile
import app.calendariociclismo.android.data.model.ProfileSummit
import app.calendariociclismo.android.data.model.ProfileWaypoint
import app.calendariociclismo.android.ui.stage.ProfileThemeColors
import app.calendariociclismo.android.ui.stage.ProfileThemes
import kotlinx.coroutines.delay
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * Porción pendiente (`--profile-pending-color` de la web): #657185 al 30 % en
 * claro y #465568 al 50 % en oscuro. La recorrida usa el color de la carrera
 * al 60 %. Sin trazo, como `.race-card__elevation`.
 */
private val PENDING_LIGHT = Color(0xFF657185).copy(alpha = 0.30f)
private val PENDING_DARK = Color(0xFF465568).copy(alpha = 0.50f)
private const val TRAVERSED_ALPHA = 0.60f
/** Separación perpendicular entre rayas del avance de CRI/CRE (web: 1 px cada 4 px). */
private val HATCH_SPACING = 4.dp
private val COLOR_SPLIT   = Color(0xFF00838F)
private val COLOR_COBBLE  = Color(0xFFB0B0B0)
private val COLOR_STERRA  = Color(0xFFC8A870)

private val SUPPORTED_WAYPOINT_TYPES = setOf(
    "intermediate_sprint", "bonus_sprint", "intermediate_split",
    "cobblestone", "sterrato",
)

/** Umbrales exactos de `profileThemeColor()` en el miniperfil web. */
internal const val MINI_PROFILE_DARK_MIN_LUMINANCE = 0.27
internal const val MINI_PROFILE_LIGHT_MAX_LUMINANCE = 0.17

internal fun miniProfileRelativeLuminance(color: Color): Double {
    fun linear(component: Float): Double {
        val value = component.toDouble()
        return if (value <= 0.04045) value / 12.92
        else ((value + 0.055) / 1.055).pow(2.4)
    }
    return 0.2126 * linear(color.red) +
        0.7152 * linear(color.green) +
        0.0722 * linear(color.blue)
}

/**
 * Conserva el matiz y mezcla solo lo necesario hacia blanco en oscuro o hacia
 * negro en claro, con la misma búsqueda binaria y los mismos umbrales que web.
 */
internal fun adjustedMiniProfileColor(color: Color, darkTheme: Boolean): Color {
    val threshold = if (darkTheme) MINI_PROFILE_DARK_MIN_LUMINANCE
        else MINI_PROFILE_LIGHT_MAX_LUMINANCE
    fun needsCorrection(candidate: Color): Boolean = if (darkTheme) {
        miniProfileRelativeLuminance(candidate) < threshold
    } else {
        miniProfileRelativeLuminance(candidate) > threshold
    }
    if (!needsCorrection(color)) return color

    val target = if (darkTheme) 1f else 0f
    fun mixed(amount: Double) = Color(
        red = color.red + (target - color.red) * amount.toFloat(),
        green = color.green + (target - color.green) * amount.toFloat(),
        blue = color.blue + (target - color.blue) * amount.toFloat(),
        alpha = color.alpha,
    )

    var lowerBound = 0.0
    var upperBound = 1.0
    repeat(16) {
        val amount = (lowerBound + upperBound) / 2
        if (needsCorrection(mixed(amount))) lowerBound = amount else upperBound = amount
    }
    return mixed(upperBound)
}

private fun waypointColor(type: String, themeColors: ProfileThemeColors): Color = when (type) {
    "intermediate_sprint" -> themeColors.sprint
    "bonus_sprint"        -> themeColors.bonus
    "intermediate_split"  -> COLOR_SPLIT
    "cobblestone"         -> COLOR_COBBLE
    "sterrato"            -> COLOR_STERRA
    else                  -> Color(0xFF8E9099)
}

/**
 * Mini-perfil de elevación compacto para racecards de "Hoy".
 *
 * Renderiza la silueta de altimetría más indicadores circulares sobre la
 * curva: summits (rojo) + waypoints (sprint, bonif., split, pavé, sterrato).
 *
 * Escala Y idéntica a `sparklineYBounds` (`buildElevationSparkline`) de la web:
 * `padding = max(100, 300 - range·0.1)`, `yMin = max(0, minAlt - padding)`,
 * `yMax = maxAlt + padding`. Esta referencia común evita exagerar el relieve
 * en las apps frente a la web.
 *
 * Sin etiquetas, sin grid, sin interactividad.
 */
@Composable
fun MiniElevationProfile(
    profile: ElevationProfile,
    tint: Color,
    modifier: Modifier = Modifier,
    height: Dp = 22.dp,
    summits: List<ProfileSummit> = emptyList(),
    waypoints: List<ProfileWaypoint> = emptyList(),
    /**
     * Tipo primario de la etapa. Se conserva por compatibilidad de llamadas;
     * la escala vertical es común para todos los tipos, igual que en la web.
     */
    primaryType: String? = null,
    /**
     * Horas (epoch ms) de salida y llegada. Cuando ambas existen y no es
     * contrarreloj, activan el relleno temporal: la silueta se pinta gris y se
     * tiñe de izquierda a derecha según el % de tiempo transcurrido, con
     * auto-refresco cada 60 s (paridad con la web).
     */
    startTimeMs: Long? = null,
    endTimeMs: Long? = null,
    /** CRI/CRE: el reloj de pelotón no representa un avance único → sin relleno. */
    isTimeTrial: Boolean = false,
    /** Competición iguala una crono sin horario a una jornada en línea; Hoy no. */
    usesLineFallbackWithoutTimeTrialSchedule: Boolean = false,
    /** Fuerza 100% cuando la tarjeta ya muestra Resultados o Revive. */
    forceCompleted: Boolean = false,
    /**
     * Avance ya resuelto por el llamador (Hoy: `RaceLogic.profileProgress`).
     * Tiene prioridad sobre el resto de reglas; null conserva el cálculo propio.
     */
    fixedProgress: Float? = null,
    /**
     * CRI/CRE en Hoy (`RaceLogic.profileUsesTimeHatch`): el avance es tiempo de
     * la sesión, no distancia. La silueta queda gris entera y la parte
     * transcurrida lleva rayas diagonales finas del color de la carrera
     * (`.race-card__ep-hatch` de la web: 1 dp cada 4 dp, a 45°).
     */
    timeHatch: Boolean = false,
    /** Tema de color de cima, sprint y bonificación según la carrera (`ProfileThemes`). */
    themeName: String = ProfileThemes.DEFAULT,
) {
    val darkTheme = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    val adjustedTint = adjustedMiniProfileColor(tint, darkTheme = darkTheme)
    val pendingColor = if (darkTheme) PENDING_DARK else PENDING_LIGHT
    val themeColors = ProfileThemes.colors(themeName)
    // Reloj que avanza cada 60 s mientras la etapa está en curso. `remember`
    // y `LaunchedEffect` se invocan siempre (las condiciones van dentro) para
    // no romper las reglas de composición.
    val nowState = remember { mutableStateOf(System.currentTimeMillis()) }
    LaunchedEffect(startTimeMs, endTimeMs, isTimeTrial, fixedProgress) {
        if (fixedProgress != null || startTimeMs == null || endTimeMs == null || endTimeMs <= startTimeMs || isTimeTrial) {
            return@LaunchedEffect
        }
        while (true) {
            nowState.value = System.currentTimeMillis()
            if (nowState.value >= endTimeMs) break
            delay(60_000L)
        }
    }
    val progress: Float? = when {
        fixedProgress != null -> fixedProgress.coerceIn(0f, 1f)
        // CRI/CRE: siempre 0% (silueta gris, sin teñir). Cada corredor o equipo
        // sale en un momento distinto, así que un único reloj de salida→llegada
        // no representa el avance (paridad con la web).
        forceCompleted -> 1f
        // Hoy conserva el gris de las cronos sin horario. Competición puede
        // optar por el fallback teñido de una jornada en línea en ese caso.
        isTimeTrial && (!usesLineFallbackWithoutTimeTrialSchedule ||
            (startTimeMs != null && endTimeMs != null)) -> 0f
        startTimeMs != null && endTimeMs != null && endTimeMs > startTimeMs ->
            ((nowState.value - startTimeMs).toFloat() / (endTimeMs - startTimeMs).toFloat()).coerceIn(0f, 1f)
        else -> null
    }

    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .clearAndSetSemantics { }
    ) {
        val pts = profile.points
        if (pts.size < 2) return@Canvas

        // Paridad con iOS: buscar extremos en lugar de asumir orden.
        val xMin = pts.minOf { it.km }
        val xMax = pts.maxOf { it.km }
        if (xMax <= xMin) return@Canvas

        val indicatorRadius = 6.dp.toPx()
        // La silueta llega a sangre por el ancho [0, width]. Un mínimo de padding
        // superior evita que el trazo del pico se recorte arriba, y un padding
        // inferior deja una franja libre sobre el borde de abajo para que la
        // silueta no quede pegada al borde de la tarjeta. Los indicadores tienen
        // su propio clamp.
        // `bottomPad` eleva la BASELINE de la curva: el valor más bajo de la
        // silueta no se aplasta contra el borde, sino que se mantiene a
        // `bottomPad` del fondo. El relleno (fill) SÍ baja hasta el borde
        // inferior real (suelo de color hasta el borde, sin hueco) y el clip de
        // progreso lo tiñe igual → el suelo avanza de color con la barra.
        val topPad = 1f
        val bottomPad = 3.dp.toPx()
        val plotW = max(1f, size.width)
        val plotH = max(1f, size.height - topPad - bottomPad)

        val minAlt = (profile.minElevation?.toDouble()
            ?: pts.minOf { it.alt.toDouble() })
        val maxAlt = (profile.maxElevation?.toDouble()
            ?: pts.maxOf { it.alt.toDouble() })
        // Misma escala que el miniperfil web (`sparklineYBounds`), para todos los tipos de etapa.
        val range = maxAlt - minAlt
        val padding = max(100.0, 300.0 - range * 0.1)
        val yMin = max(0.0, minAlt - padding)
        val yMax = maxAlt + padding
        val yRange = max(yMax - yMin, 1.0)

        fun project(km: Double, alt: Double): Offset {
            val xRatio = (km - xMin) / (xMax - xMin)
            val yRatio = (alt - yMin) / yRange
            return Offset(
                x = (plotW * xRatio).toFloat(),
                y = (topPad + plotH * (1.0 - yRatio)).toFloat(),
            )
        }

        fun clampIndicator(pt: Offset): Offset {
            // La silueta llega a sangre, pero los círculos del indicador se
            // mantienen dentro del canvas para no recortarse contra los bordes.
            val r = indicatorRadius + 1f
            return Offset(pt.x.coerceIn(r, size.width - r), pt.y.coerceIn(r, size.height - r))
        }

        fun interpAlt(km: Double): Double {
            if (km <= pts.first().km) return pts.first().alt.toDouble()
            if (km >= pts.last().km)  return pts.last().alt.toDouble()
            for (i in 0 until pts.size - 1) {
                val p0 = pts[i]; val p1 = pts[i + 1]
                if (km in p0.km..p1.km) {
                    val span = p1.km - p0.km
                    if (span <= 0) return p0.alt.toDouble()
                    val t = (km - p0.km) / span
                    return p0.alt + t * (p1.alt - p0.alt)
                }
            }
            return pts.last().alt.toDouble()
        }

        fun pointAt(index: Int): Offset = project(pts[index].km, pts[index].alt.toDouble())

        // Fill
        val fillPath = Path().apply {
            val first = pointAt(0)
            moveTo(first.x, size.height)
            lineTo(first.x, first.y)
            for (i in 1 until pts.size) {
                val p = pointAt(i)
                lineTo(p.x, p.y)
            }
            val last = pointAt(pts.size - 1)
            lineTo(last.x, size.height)
            close()
        }
        // Silueta tenue y sin trazo: parte pendiente en gris y recorrida con
        // el color de la carrera recortada al avance (de izquierda a derecha).
        val traversed = adjustedTint.copy(alpha = TRAVERSED_ALPHA)
        if (progress != null && timeHatch) {
            drawPath(fillPath, color = pendingColor)
            val elapsedWidth = size.width * progress
            if (elapsedWidth > 0f) {
                clipPath(fillPath) {
                    clipRect(left = 0f, top = 0f, right = elapsedWidth, bottom = size.height) {
                        // Rayas «/» de 1 dp con 3 dp de hueco perpendicular.
                        val step = HATCH_SPACING.toPx() * sqrt(2f)
                        val strokeWidth = 1.dp.toPx()
                        var x = -size.height
                        while (x < elapsedWidth) {
                            drawLine(adjustedTint, Offset(x, size.height), Offset(x + size.height, 0f), strokeWidth)
                            x += step
                        }
                    }
                }
            }
        } else if (progress != null) {
            drawPath(fillPath, color = pendingColor)
            clipRect(left = 0f, top = 0f, right = size.width * progress, bottom = size.height) {
                drawPath(fillPath, color = traversed)
            }
        } else {
            drawPath(fillPath, color = traversed)
        }

        // Indicadores: summits primero, luego waypoints (mismo orden que iOS).
        for (summit in summits) {
            val summitKm = summit.km ?: continue
            if (summitKm < xMin || summitKm > xMax) continue
            val alt = interpAlt(summitKm)
            val center = clampIndicator(project(summitKm, alt))
            drawSummitIndicator(center, indicatorRadius, summit.category, themeColors)
        }
        for (wp in waypoints) {
            if (wp.type !in SUPPORTED_WAYPOINT_TYPES) continue
            val wpKm = wp.km ?: continue
            if (wpKm < xMin || wpKm > xMax) continue
            val alt = interpAlt(wpKm)
            val center = clampIndicator(project(wpKm, alt))
            drawWaypointIndicator(center, indicatorRadius, wp.type, themeColors)
        }
    }
}

private fun DrawScope.drawSummitIndicator(
    center: Offset,
    radius: Float,
    category: String?,
    themeColors: ProfileThemeColors,
) {
    drawCircle(color = themeColors.cima, radius = radius, center = center)
    drawCircle(color = Color.White, radius = radius, center = center, style = Stroke(width = 0.8f))

    // Glifo: categoría o triángulo para montañas sin cat / 'M'
    val glyph = if (!category.isNullOrEmpty() && category != "M") category else "▲"
    val fontSize = if (glyph.length >= 2) radius * 0.95f else radius * 1.25f

    val paint = Paint().apply {
        color = android.graphics.Color.WHITE
        textSize = fontSize
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
        isAntiAlias = true
    }
    val textY = center.y - (paint.ascent() + paint.descent()) / 2f
    drawContext.canvas.nativeCanvas.drawText(glyph, center.x, textY, paint)
}

private fun DrawScope.drawWaypointIndicator(
    center: Offset,
    radius: Float,
    type: String,
    themeColors: ProfileThemeColors,
) {
    val color = waypointColor(type, themeColors)
    drawCircle(color = color, radius = radius, center = center)
    drawCircle(color = Color.White, radius = radius, center = center, style = Stroke(width = 0.8f))

    if (type == "cobblestone") {
        // Pavé: rejilla 3 × 3, la misma del perfil y del mapa.
        drawPath(
            app.calendariociclismo.android.ui.stage.paveGridPath(radius * 0.5f, center.x, center.y), Color.White,
            style = Stroke(width = maxOf(1f, radius * 0.16f), cap = androidx.compose.ui.graphics.StrokeCap.Round,
                join = androidx.compose.ui.graphics.StrokeJoin.Round),
        )
        return
    }
    val (glyph, textColor, sizeMultiplier) = when (type) {
        "intermediate_sprint" -> Triple("S", themeColors.sprintText.toArgb(), 1.25f)
        "bonus_sprint"        -> Triple("B", themeColors.bonusText.toArgb(), 1.25f)
        "intermediate_split"  -> Triple("⏱", android.graphics.Color.WHITE, 1.15f)
        "sterrato"            -> Triple("●", android.graphics.Color.WHITE, 0.9f)
        else                  -> return
    }

    val paint = Paint().apply {
        setColor(textColor)
        textSize = radius * sizeMultiplier
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
        isAntiAlias = true
    }
    val textY = center.y - (paint.ascent() + paint.descent()) / 2f
    drawContext.canvas.nativeCanvas.drawText(glyph, center.x, textY, paint)
}

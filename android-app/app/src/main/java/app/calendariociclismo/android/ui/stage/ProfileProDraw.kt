package app.calendariociclismo.android.ui.stage

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.ProfileSegment
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * Colores resueltos del perfil: superficie de la tarjeta, texto, silueta y
 * tema de la carrera. Todo el dibujo se hace en unidades dp (el `Canvas` se
 * escala con la densidad), con las mismas cifras que la web.
 */
internal class ProStyle(
    val text: Color,
    val muted: Color,
    val card: Color,
    val border: Color,
    val accentText: Color,
    val silhouette: Color,
    val tone: Color,
    val theme: ProfileThemeColors,
)

/** Letra de los rótulos: Cronometro Sans en regular y negrita. */
internal class ProPaints(regular: Typeface, bold: Typeface) {
    val regular = regular
    val bold = bold
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
}

private fun luminance(hex: String?): Double? {
    val clean = hex?.removePrefix("#") ?: return null
    val full = when (clean.length) {
        3 -> clean.map { "$it$it" }.joinToString("")
        6 -> clean
        else -> return null
    }
    if (!full.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) return null
    val v = (0..2).map { i ->
        val c = full.substring(i * 2, i * 2 + 2).toInt(16) / 255.0
        if (c <= 0.04045) c / 12.92 else ((c + 0.055) / 1.055).pow(2.4)
    }
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
}

private fun parseHex(hex: String): Color {
    val clean = hex.removePrefix("#")
    val full = if (clean.length == 3) clean.map { "$it$it" }.joinToString("") else clean
    return Color(
        red = full.substring(0, 2).toInt(16) / 255f,
        green = full.substring(2, 4).toInt(16) / 255f,
        blue = full.substring(4, 6).toInt(16) / 255f,
    )
}

/** Mezcla en sRGB, como `color-mix(in srgb, a (1 - t), b t)`. */
internal fun mixSrgb(a: Color, b: Color, t: Float) = Color(
    red = a.red + (b.red - a.red) * t,
    green = a.green + (b.green - a.green) * t,
    blue = a.blue + (b.blue - a.blue) * t,
)

/**
 * Silueta y tono de los tramos de puerto. Es el color de la carrera: en oscuro
 * se apaga un 28 % y los puertos un 50 %; en claro, los puertos un 28 % más
 * oscuros. Con un color casi blanco (contraste con el blanco menor de 1,15 a 1)
 * o sin color se usa una tinta neutra, porque no se distinguiría del fondo. Los
 * claros como el amarillo del Tour valen: el contorno oscuro los separa del
 * fondo.
 */
internal fun silhouetteColors(raceColorHex: String?, dark: Boolean, muted: Color, card: Color): Pair<Color, Color> {
    val lum = luminance(raceColorHex)
    val contrastWhite = if (lum == null) 1.0 else 1.05 / (lum + 0.05)
    if (lum == null || contrastWhite < 1.15) {
        return mixSrgb(card, muted, 0.55f) to mixSrgb(card, muted, 0.85f)
    }
    val hex = parseHex(raceColorHex!!)
    val base = if (dark) mixSrgb(hex, Color.Black, 0.28f) else hex
    val tone = mixSrgb(hex, Color.Black, if (dark) 0.50f else 0.28f)
    return base to tone
}

// ─── Dibujo ──────────────────────────────────────────────────────────

/** Perfil general. `range` y `pointKm` son la selección del usuario (km). */
internal fun DrawScope.drawProfilePro(
    layout: ProLayout,
    style: ProStyle,
    paints: ProPaints,
    density: Float,
    range: Pair<Double, Double>?,
    pointKm: Double?,
    accent: Color,
    veil: Color,
) {
    withTransform({ scale(density, density, Offset.Zero) }) {
        val l = layout
        // Silueta, tramos de puerto, textura y trazo.
        drawPath(l.silhouettePath, style.silhouette)
        drawPath(l.climbTonePath, style.tone)
        if (l.height >= TEXTURE_MIN_HEIGHT) drawTexture(l, style)
        drawAltitudeScale(l, style, paints)
        drawPath(
            l.linePath, style.text,
            style = Stroke(width = if (l.compact) 1.1f else 1.25f, cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        drawRuler(l, style, paints)
        drawSectors(l, style, paints)
        for (a in l.annotations) drawAnnotation(a, style, paints)
        drawEnds(l, style, paints)

        // Tramo seleccionado: conserva su color y el resto queda velado.
        range?.let { (a, b) ->
            val x1 = l.x(min(a, b).coerceIn(0.0, l.xMax))
            val x2 = l.x(max(a, b).coerceIn(0.0, l.xMax))
            val bottom = l.bl + 1f
            if (x1 > l.ml) drawRect(veil, Offset(l.ml, 0f), Size(x1 - l.ml, bottom))
            if (l.ml + l.pw > x2) drawRect(veil, Offset(x2, 0f), Size(l.ml + l.pw - x2, bottom))
        }
        // Punto señalado: línea discontinua en acento.
        pointKm?.let { km ->
            val cx = l.x(km.coerceIn(0.0, l.xMax))
            drawLine(
                accent, Offset(cx, l.mt), Offset(cx, l.bl), strokeWidth = 1.5f,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 3f)),
            )
        }
    }
}

/**
 * Textura vectorial de baja opacidad dentro de la silueta: ocho líneas de eco
 * de la curva y trazos a 45° (`docs/plans/perfiles-estetica-puertos.md`,
 * sección G). Solo decorativa.
 */
private fun DrawScope.drawTexture(l: ProLayout, style: ProStyle) {
    clipPath(l.silhouettePath) {
        l.echoPaths.forEachIndexed { index, path ->
            val alpha = TEXTURE_OPACITY * 1.5f * (1f - index / 8f)
            drawPath(path, style.text.copy(alpha = alpha), style = Stroke(width = 1f, join = StrokeJoin.Round))
        }
        val gap = if (l.compact) 6f else 7f
        val hatch = Path()
        var x = l.ml - l.ph
        while (x < l.ml + l.pw) {
            hatch.moveTo(x, l.bl)
            hatch.lineTo(x + l.ph, l.mt)
            x += gap
        }
        drawPath(hatch, style.text.copy(alpha = TEXTURE_OPACITY), style = Stroke(width = 0.7f))
    }
}

/** Escala de altitud: rejilla fina discontinua y cifras a la izquierda. */
private fun DrawScope.drawAltitudeScale(l: ProLayout, style: ProStyle, paints: ProPaints) {
    val range = l.yMax - l.yMin
    val step = if (range <= 120) 25 else if (range <= 250) 50 else if (range < 600) 100 else if (range > 2500) 500 else 200
    var alt = ceil(l.yMin / step) * step
    val english = LocaleHolder.shouldShowEnglishContent
    while (alt <= l.yMax) {
        val cy = l.y(alt)
        drawLine(
            style.text.copy(alpha = 0.16f), Offset(l.ml, cy), Offset(l.ml + l.pw, cy), strokeWidth = 0.8f,
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 3f)),
        )
        drawText(paints, ProfileSegment.formatMeters(alt, english), l.ml - 7, cy + 3.8f, 11f, style.muted, bold = false, align = Paint.Align.RIGHT)
        alt += step
    }
    drawText(paints, "m", l.ml - 7, l.mt - 12, 10f, style.muted, bold = false, align = Paint.Align.RIGHT)
}

private fun DrawScope.drawRuler(l: ProLayout, style: ProStyle, paints: ProPaints) {
    val bandH = 7f
    var k = 0.0
    var i = 0
    while (k < l.xMax) {
        val b = min(l.xMax, k + 10)
        drawRect(
            if (i % 2 == 1) style.border else style.text,
            Offset(l.x(k), l.bl), Size(l.x(b) - l.x(k), bandH),
        )
        k += 10; i++
    }
    // Paso de rótulos: el menor que deja sitio al más ancho («190 km») y 10 de aire.
    val rulerSize = if (l.compact) 10f else 11f
    val step = listOf(10, 20, 50, 100).firstOrNull { s ->
        val widest = "${floor(l.xMax / s).toInt() * s} km".length * rulerSize * 0.6f
        (s / l.xMax * l.pw).toFloat() >= widest + 10
    } ?: 100
    var label = 0
    while (label <= l.xMax + 0.01) {
        val text = "$label km"
        val cx = l.x(label.toDouble())
        drawText(
            paints, text, cx, l.bl + bandH + 13, rulerSize, style.muted, bold = false,
            align = if (label == 0) Paint.Align.LEFT else Paint.Align.CENTER, clampWidth = l.width,
        )
        label += step
    }
}

private fun DrawScope.drawSectors(l: ProLayout, style: ProStyle, paints: ProPaints) {
    val y = l.bl + 7f + 20f
    for (s in l.sectors) {
        drawRect(if (s.cobble) style.muted else ProfilePointColors.sterratoBand, Offset(s.x, y), Size(s.width, 5f))
    }
    l.sectorSummary?.let {
        drawText(paints, it, l.ml + l.pw, y + 17, 10.5f, style.muted, bold = false, align = Paint.Align.RIGHT)
    }
}

private fun DrawScope.drawAnnotation(a: ProAnnotation, style: ProStyle, paints: ProPaints) {
    val lead = a.lead
    drawLine(style.text, Offset(lead.cx, a.poleTop), Offset(lead.cx, lead.cy), strokeWidth = a.poleWidth)
    if (a.label != null) {
        // Punto del perfil al pie del palo.
        drawCircle(style.text, 3f, Offset(lead.cx, lead.cy))
        drawCircle(style.card, 3f, Offset(lead.cx, lead.cy), style = Stroke(width = 1.2f))
        drawVerticalLabel(a.label, style, paints)
    }
    for (m in a.markers) drawMarker(m.item.cx, m.cy, a.markerR, m.item, style, paints)
}

private fun DrawScope.drawVerticalLabel(label: ProLabel, style: ProStyle, paints: ProPaints) {
    drawIntoCanvas { canvas ->
        val native = canvas.nativeCanvas
        val p = paints.paint
        native.save()
        native.translate(label.bx, label.base)
        native.rotate(-90f)
        // La composición estima el ancho por carácter; aquí se mide el texto real
        // y se recorta al hueco disponible para que nunca salga del dibujo.
        val available = label.rect.y1 - label.rect.y0 - 2f
        p.typeface = paints.bold
        p.textSize = 12f
        p.textAlign = Paint.Align.LEFT
        fun fit(text: String, max: Float): String {
            if (max <= 0f) return ""
            if (p.measureText(text) <= max) return text
            val ellipsis = p.measureText("…")
            if (max <= ellipsis) return ""
            val count = p.breakText(text, true, max - ellipsis, null)
            return text.take(count).trimEnd() + "…"
        }
        // Nombre del puerto siempre; el nombre propio y el detalle van detrás, solo
        // si la composición los ha dado por caber.
        var dx = 0f
        val name = fit(label.name, available)
        p.color = style.text.toArgb()
        native.drawText(name, dx, 0f, p)
        dx += p.measureText(name)
        label.honor?.let {
            p.color = style.accentText.toArgb()
            native.drawText(it, dx + 8f, 0f, p)
            dx += 8f + p.measureText(it)
        }
        label.detail?.let {
            p.typeface = paints.regular
            p.textSize = 10.5f
            if (dx + 8f + p.measureText(it) <= available) {
                p.color = style.muted.toArgb()
                native.drawText(it, dx + 8f, 0f, p)
            }
        }
        native.restore()
    }
}

private fun DrawScope.drawEnds(l: ProLayout, style: ProStyle, paints: ProPaints) {
    val sx = l.startX
    val sy = l.startY
    drawLine(style.text, Offset(sx, sy - 20), Offset(sx, sy), strokeWidth = 1.6f)
    val flag = Path().apply {
        moveTo(sx, sy - 20); lineTo(sx + 11, sy - 15.5f); lineTo(sx, sy - 11f); close()
    }
    drawPath(flag, style.text)

    if (!l.showsFinishFlag) return
    val fx = l.finishX
    val fy = l.finishY
    drawLine(style.text, Offset(fx, fy - 22), Offset(fx, fy), strokeWidth = 1.6f)
    for (i in 0 until 2) for (j in 0 until 3) {
        val topLeft = Offset(fx + 1 + j * 6, fy - 22 + i * 6)
        drawRect(if ((i + j) % 2 == 1) style.card else style.text, topLeft, Size(6f, 6f))
        drawRect(style.text, topLeft, Size(6f, 6f), style = Stroke(width = 0.6f))
    }
    if (l.startName.isNotEmpty() || l.finishName.isNotEmpty()) {
        // Localidades bajo la regla (o bajo los sectores), con 12 de margen hasta el borde.
        val namesY = l.bl + if (l.sectors.isEmpty()) 38f else 58f
        drawText(paints, l.startName, l.ml, namesY, 12.5f, style.text, bold = true, align = Paint.Align.LEFT)
        drawText(paints, l.finishName, l.ml + l.pw, namesY, 12.5f, style.text, bold = true, align = Paint.Align.RIGHT)
    }
}

/** Texto en unidades dp; `clampWidth` lo mantiene dentro del dibujo. */
internal fun DrawScope.drawText(
    paints: ProPaints,
    text: String,
    x: Float,
    y: Float,
    size: Float,
    color: Color,
    bold: Boolean,
    align: Paint.Align,
    clampWidth: Float? = null,
) {
    if (text.isEmpty()) return
    drawIntoCanvas { canvas ->
        val p = paints.paint
        p.typeface = if (bold) paints.bold else paints.regular
        p.textSize = size
        p.color = color.toArgb()
        p.textAlign = align
        var px = x
        if (clampWidth != null && align == Paint.Align.CENTER) {
            val half = p.measureText(text) / 2f
            px = x.coerceIn(half + 2f, clampWidth - half - 2f)
        }
        canvas.nativeCanvas.drawText(text, px, y, p)
    }
}

private fun DrawScope.drawCentered(paints: ProPaints, text: String, size: Float, color: Color) {
    drawIntoCanvas { canvas ->
        val p = paints.paint
        p.typeface = paints.bold
        p.textSize = size
        p.color = color.toArgb()
        p.textAlign = Paint.Align.CENTER
        val fm = p.fontMetrics
        // `dominant-baseline: middle` con un desplazamiento de 0,5.
        canvas.nativeCanvas.drawText(text, 0f, 0.5f - (fm.ascent + fm.descent) / 2f, p)
    }
}

private fun fillOf(item: ProItem, theme: ProfileThemeColors): Color = when (item.kind) {
    ProKind.CIMA -> theme.cima
    ProKind.SPRINT -> theme.sprint
    ProKind.BONUS -> theme.bonus
    ProKind.SPLIT -> ProfilePointColors.split
    ProKind.STERRATO -> ProfilePointColors.sterrato
    else -> ProfilePointColors.pave
}

/**
 * Marcador de un punto: círculo con aro del color de la tarjeta, o rombo para
 * la categoría especial (HC). Glifos para un radio de 9, escalados a `r`.
 */
internal fun DrawScope.drawMarker(
    cx: Float,
    cy: Float,
    r: Float,
    item: ProItem,
    style: ProStyle,
    paints: ProPaints,
) {
    val fill = fillOf(item, style.theme)
    val ring = Stroke(width = 2.4f)
    val hc = item.kind == ProKind.CIMA && item.category == "HC"
    if (hc) {
        rotate(45f, Offset(cx, cy)) {
            val side = r * 1.9f
            val topLeft = Offset(cx - side / 2, cy - side / 2)
            drawRoundRect(fill, topLeft, Size(side, side), CornerRadius(2f))
            drawRoundRect(style.card, topLeft, Size(side, side), CornerRadius(2f), style = ring)
        }
    } else {
        drawCircle(fill, r, Offset(cx, cy))
        drawCircle(style.card, r, Offset(cx, cy), style = ring)
    }
    val k = r / 9f
    withTransform({ translate(cx, cy); scale(k, k, Offset.Zero) }) {
        when (item.kind) {
            ProKind.CIMA -> {
                val cat = item.category
                if (cat.isNullOrEmpty() || cat == "M") drawPath(GlyphMountain, Color.White)
                else drawCentered(paints, cat, if (hc) 8f else 11f, Color.White)
            }
            ProKind.SPRINT -> drawCentered(paints, "S", 11f, style.theme.sprintText)
            ProKind.BONUS -> drawCentered(paints, "B", 11f, style.theme.bonusText)
            ProKind.SPLIT -> {
                val w = 1.6f
                drawLine(Color.White, Offset(0f, -4f), Offset(0f, -0.6f), w, StrokeCap.Round)
                drawLine(Color.White, Offset(0f, 0f), Offset(2.6f, 0f), w, StrokeCap.Round)
                drawLine(Color.White, Offset(-2f, -7f), Offset(2f, -7f), w, StrokeCap.Round)
            }
            // Rejilla 3 × 3 (Lucide `grid-3x3`), la misma del mapa y del botón del documento.
            ProKind.PAVE -> drawPath(paveGridPath(5.5f), Color.White,
                style = Stroke(width = 1.6f, cap = StrokeCap.Round, join = StrokeJoin.Round))
            ProKind.STERRATO -> {
                val s = Stroke(width = 1.8f)
                drawOval(Color.White, Offset(-6.6f, -0.1f), Size(6.8f, 4.6f), style = s)
                drawOval(Color.White, Offset(0.6f, 0.1f), Size(6f, 4.2f), style = s)
                drawOval(Color.White, Offset(-3.4f, -5.3f), Size(6.8f, 4.6f), style = s)
            }
            ProKind.TOWN -> Unit
        }
    }
}

private val GlyphMountain = Path().apply {
    moveTo(-7f, 3.5f); lineTo(-2.5f, -3.5f); lineTo(0f, 0f); lineTo(2.5f, -4f); lineTo(7f, 3.5f); close()
}

/**
 * Rejilla 3 × 3 del pavé (Lucide `grid-3x3`) centrada en ([cx], [cy]) con
 * semilado [half]: cuadrado de esquinas redondeadas y dos líneas por eje.
 * Única fuente del icono de pavé dibujado en Android (perfil, Puntos clave,
 * miniperfil).
 */
internal fun paveGridPath(half: Float, cx: Float = 0f, cy: Float = 0f): Path = Path().apply {
    addRoundRect(androidx.compose.ui.geometry.RoundRect(cx - half, cy - half, cx + half, cy + half, CornerRadius(half * 0.27f)))
    val third = half * 2 / 3
    for (i in 1..2) {
        val o = -half + third * i
        moveTo(cx - half, cy + o); lineTo(cx + half, cy + o)
        moveTo(cx + o, cy - half); lineTo(cx + o, cy + half)
    }
}

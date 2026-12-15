package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.Canvas
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.material3.rememberTooltipState
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.Text
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.data.model.JerseyFill
import app.calendariociclismo.android.data.model.JerseyLayer
import app.calendariociclismo.android.data.model.JerseyMark
import app.calendariociclismo.android.data.model.JerseySpec
import app.calendariociclismo.android.data.model.RaceJerseys
import coil3.compose.AsyncImage
import coil3.request.ImageRequest

/** Maillots de la tabla visible por globalRiderId; las filas los leen de aquí. */
val LocalRiderJerseys = compositionLocalOf<Map<String, JerseyMark>> { emptyMap() }

// Silueta común (18 × 18 unidades, viewBox con 0,6 de margen para el filete),
// igual que JERSEY_PATH de js/jerseys.js y JerseyShape de iOS.
private const val VIEW = 19.2f
private const val MARGIN = 0.6f

private fun jerseyPath(size: Size): Path {
    val u = minOf(size.width, size.height) / VIEW
    fun x(v: Float) = (v + MARGIN) * u
    fun y(v: Float) = (v + MARGIN) * u
    return Path().apply {
        moveTo(x(6.4f), y(0.7f))
        quadraticTo(x(9f), y(3.2f), x(11.6f), y(0.7f))
        lineTo(x(14.6f), y(1.5f))
        lineTo(x(17.8f), y(6.9f))
        lineTo(x(15.3f), y(8.6f))
        lineTo(x(14f), y(6.6f))
        lineTo(x(14f), y(17.3f))
        lineTo(x(4f), y(17.3f))
        lineTo(x(4f), y(6.6f))
        lineTo(x(2.7f), y(8.6f))
        lineTo(x(0.2f), y(6.9f))
        lineTo(x(3.4f), y(1.5f))
        close()
    }
}

private val JerseyShape = GenericShape { size, _ -> addPath(jerseyPath(size)) }

private fun parseHex(hex: String?): Color? =
    hex?.takeIf(RaceJerseys::isHex)?.let { Color(android.graphics.Color.parseColor(it)) }

/**
 * Maillot de líder o de campeón junto al nombre (16 dp), con el filete del
 * color de borde de la web (#c8cacf claro, #4c5058 oscuro) por fuera de la
 * silueta para que el blanco no desaparezca.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JerseyIcon(mark: JerseyMark, modifier: Modifier = Modifier, size: Dp = 16.dp) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    val edge = if (dark) Color(0xFF4C5058) else Color(0xFFC8CACF)
    // Como los distintivos J, W, P, D y S de Inscritos: un toque (o una
    // pulsación larga) muestra su texto.
    val tooltipState = rememberTooltipState(isPersistent = false)
    val scope = rememberCoroutineScope()
    TooltipBox(
        positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
        tooltip = { PlainTooltip { Text(mark.label) } },
        state = tooltipState,
        modifier = modifier,
    ) {
        Box(
            Modifier
                .size(size)
                .clickable(onClickLabel = mark.label) { scope.launch { tooltipState.show() } }
                .semantics { contentDescription = mark.label },
        ) {
            // Filete debajo del dibujo y con el doble de grosor: solo asoma su
            // mitad exterior y no tapa el borde del diseño.
            Canvas(Modifier.size(size)) {
                drawPath(jerseyPath(this.size), edge, style = Stroke(width = 2.dp.toPx(), join = StrokeJoin.Round))
            }
            when (val fill = mark.fill) {
                is JerseyFill.Flag -> {
                    val context = LocalContext.current
                    val request = remember(fill.code) {
                        val key = "flag_${fill.code}"
                        ImageRequest.Builder(context)
                            .data("file:///android_asset/flags/${fill.code}.svg")
                            .memoryCacheKey(key)
                            .placeholderMemoryCacheKey(key)
                            .build()
                    }
                    AsyncImage(
                        model = request,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.size(size).clip(JerseyShape),
                    )
                }
                else -> Canvas(Modifier.size(size).clip(JerseyShape)) {
                    when (fill) {
                        is JerseyFill.Solid -> drawRect(parseHex(fill.hex) ?: Color.Transparent)
                        is JerseyFill.Design -> drawSpec(fill.spec)
                        else -> Unit
                    }
                }
            }
        }
    }
}

/** Trazado de cada capa en unidades de la silueta, construido una sola vez. */
private val layerPaths = java.util.WeakHashMap<JerseyLayer, Path>()

private fun layerPath(layer: JerseyLayer): Path = layerPaths.getOrPut(layer) {
    Path().apply {
        fillType = PathFillType.EvenOdd
        for (poly in layer.polys) {
            moveTo(poly[0], poly[1])
            var i = 2
            while (i + 1 < poly.size) { lineTo(poly[i], poly[i + 1]); i += 2 }
            close()
        }
    }
}

/** Capas del diseño, en el orden de js/jerseys.js (specLayers). */
private fun DrawScope.drawSpec(spec: JerseySpec) {
    val u = minOf(size.width, size.height) / VIEW
    fun p(x: Float, y: Float) = Offset((x + MARGIN) * u, (y + MARGIN) * u)
    fun rect(x: Float, y: Float, w: Float, h: Float, color: Color) =
        drawRect(color, topLeft = p(x, y), size = Size(w * u, h * u))
    fun polygon(points: List<Pair<Float, Float>>, color: Color) {
        val path = Path().apply {
            points.forEachIndexed { i, (x, y) -> val o = p(x, y); if (i == 0) moveTo(o.x, o.y) else lineTo(o.x, o.y) }
            close()
        }
        drawPath(path, color)
    }

    drawRect(parseHex(spec.base) ?: Color.White)
    parseHex(spec.sleeves)?.let { sleeves ->
        polygon(listOf(11.6f to 0.7f, 14.6f to 1.5f, 17.8f to 6.9f, 15.3f to 8.6f, 14f to 6.6f, 14f to 2f), sleeves)
        polygon(listOf(6.4f to 0.7f, 3.4f to 1.5f, 0.2f to 6.9f, 2.7f to 8.6f, 4f to 6.6f, 4f to 2f), sleeves)
    }
    val tx = 4f; val ty = 0.7f; val tw = 10f; val th = 16.6f
    for (band in spec.bands) {
        val color = parseHex(band.color) ?: continue
        if (band.to <= band.from) continue
        if (band.vertical) {
            rect(tx + tw * band.from, -MARGIN, tw * (band.to - band.from), VIEW, color)
        } else if (band.fullWidth) {
            rect(-MARGIN, ty + th * band.from, VIEW, th * (band.to - band.from), color)
        } else {
            rect(tx, ty + th * band.from, tw, th * (band.to - band.from), color)
        }
    }
    for (shape in spec.shapes) {
        val color = parseHex(shape.color) ?: continue
        if (shape.w <= 0f || shape.h <= 0f) continue
        val w = tw * shape.w; val h = th * shape.h
        if (shape.ellipse) {
            drawOval(color, topLeft = p(tx + tw * shape.x - w / 2, ty + th * shape.y - h / 2), size = Size(w * u, h * u))
        } else {
            rect(tx + tw * shape.x, ty + th * shape.y, w, h, color)
        }
    }
    if (spec.layers.isNotEmpty()) {
        withTransform({
            translate(MARGIN * u, MARGIN * u)
            scale(u, u, pivot = Offset.Zero)
        }) {
            for (layer in spec.layers) {
                val color = parseHex(layer.fill) ?: continue
                drawPath(layerPath(layer), color)
            }
        }
    }
    val cuffs = spec.cuffs.mapNotNull(::parseHex)
    for (index in cuffs.indices.reversed()) {
        val t = 1.9f * (index + 1) / cuffs.size
        polygon(listOf(0.2f + 0.51f * t to 6.9f - 0.86f * t, 2.7f + 0.51f * t to 8.6f - 0.86f * t, 2.7f to 8.6f, 0.2f to 6.9f), cuffs[index])
        polygon(listOf(17.8f - 0.51f * t to 6.9f - 0.86f * t, 15.3f - 0.51f * t to 8.6f - 0.86f * t, 15.3f to 8.6f, 17.8f to 6.9f), cuffs[index])
    }
}

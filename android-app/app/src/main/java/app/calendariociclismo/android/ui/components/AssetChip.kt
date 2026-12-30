package app.calendariociclismo.android.ui.components

import app.calendariociclismo.android.ui.theme.scaledByFont
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.R
import kotlinx.coroutines.launch

/** Ancho mínimo de una celda en la tira de utilidades integrada. */
private val AssetTileMinWidth = 76.dp
private val AssetStripHeight = 52.dp

/**
 * Celda de la tira de utilidades integrada en la cabecera (Web oficial,
 * Libro de ruta, Inscritos, Orden de salida, Clasificaciones, etc.).
 *
 * Sin caja anidada ni fondo propio: vive directamente sobre la tarjeta de
 * cabecera con texto a `12 sp` SemiBold (sin cortar rótulos).
 */
@Composable
fun AssetChip(
    icon: ImageVector? = null,
    iconPainter: Painter? = null,
    label: String,
    onClick: () -> Unit,
    highlighted: Boolean = false,
) {
    val colors = MaterialTheme.colorScheme
    val iconColor = if (highlighted) colors.accentText else colors.onSurfaceVariant
    val labelColor = if (highlighted) colors.accentText else colors.onSurface
    Column(
        modifier = Modifier
            .widthIn(min = AssetTileMinWidth)
            .height(AssetStripHeight.scaledByFont())
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
    ) {
        if (iconPainter != null) {
            Icon(
                painter = iconPainter,
                contentDescription = null,
                tint = iconColor,
                modifier = Modifier.size(14.dp.scaledByFont()),
            )
        } else if (icon != null) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = iconColor,
                modifier = Modifier.size(14.dp.scaledByFont()),
            )
        }
        Text(
            text = label,
            style = CCText.S12,
            fontWeight = if (highlighted) FontWeight.Bold else FontWeight.SemiBold,
            color = labelColor,
            maxLines = 1,
            softWrap = false,
        )
    }
}

/**
 * Tira única de utilidades integrada directamente en la tarjeta de cabecera
 * bajo un separador fino (`HorizontalDivider`), sin recuadro flotante ni sombra
 * interior (láminas `02`, `08`, `10`, `12`, `13`).
 */
@Composable
fun AssetActionStrip(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Column(modifier = modifier.fillMaxWidth()) {
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .height(AssetStripHeight.scaledByFont()),
        ) {
            ScrollingAssetStrip(stripWidthPx = with(LocalDensity.current) { maxWidth.roundToPx() }, content)
        }
    }
}

/**
 * Celdas de la tira: reparten `stripWidthPx` a partes iguales si todas caben
 * con su rótulo entero; si no, cada una mide su ancho natural (mínimo
 * `AssetTileMinWidth`) y la tira se desplaza suavemente con flechas compactas.
 */
@Composable
private fun AssetTiles(stripWidthPx: Int, content: @Composable () -> Unit) {
    Layout(content = content) { measurables, constraints ->
        val count = measurables.size
        val height = constraints.maxHeight
        if (count == 0) return@Layout layout(0, 0) {}
        val minWidth = AssetTileMinWidth.roundToPx()
        val share = stripWidthPx / count
        val distribute = count * minWidth <= stripWidthPx &&
            measurables.all { it.maxIntrinsicWidth(height) <= share }
        val placeables = if (distribute) {
            val width = stripWidthPx / count
            measurables.map { it.measure(Constraints.fixed(width, height)) }
        } else {
            measurables.map {
                it.measure(Constraints(minWidth = minWidth, maxWidth = Constraints.Infinity, minHeight = height, maxHeight = height))
            }
        }
        val total = if (distribute) stripWidthPx else placeables.sumOf { it.width }
        layout(total, height) {
            var x = 0
            placeables.forEach { placeable ->
                placeable.placeRelative(x, 0)
                x += placeable.width
            }
        }
    }
}

@Composable
private fun ScrollingAssetStrip(stripWidthPx: Int, content: @Composable () -> Unit) {
    val scrollState = rememberScrollState()
    val scope = rememberCoroutineScope()
    val animationsEnabled = android.animation.ValueAnimator.areAnimatorsEnabled()

    Row(
        modifier = Modifier.fillMaxWidth().fillMaxHeight(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val hasOverflow = scrollState.maxValue in 1 until Int.MAX_VALUE
        if (hasOverflow) {
            RailArrow(
                forward = false,
                enabled = scrollState.value > 0,
                label = stringResource(R.string.asset_actions_previous),
                onClick = {
                    scope.launch {
                        val step = maxOf(80, scrollState.viewportSize * 3 / 4)
                        val target = (scrollState.value - step).coerceAtLeast(0)
                        if (animationsEnabled) scrollState.animateScrollTo(target)
                        else scrollState.scrollTo(target)
                    }
                },
            )
        }
        Box(
            modifier = Modifier
                .weight(1f)
                .horizontalScroll(scrollState)
                .height(AssetStripHeight.scaledByFont()),
        ) {
            AssetTiles(stripWidthPx, content)
        }
        if (hasOverflow) {
            RailArrow(
                forward = true,
                enabled = scrollState.value < scrollState.maxValue,
                label = stringResource(R.string.asset_actions_more),
                onClick = {
                    scope.launch {
                        val step = maxOf(80, scrollState.viewportSize * 3 / 4)
                        val target = (scrollState.value + step).coerceAtMost(scrollState.maxValue)
                        if (animationsEnabled) scrollState.animateScrollTo(target)
                        else scrollState.scrollTo(target)
                    }
                },
            )
        }
    }
}

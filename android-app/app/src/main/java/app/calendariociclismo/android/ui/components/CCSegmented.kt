package app.calendariociclismo.android.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButtonColors
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.calendariociclismo.android.ui.theme.cc

/**
 * Colores de los controles segmentados nativos (`SegmentedButton`): estado
 * seleccionado único de la app (relleno `inverseBg`, texto `inverseText`) y
 * contorno suave `controlBorder` en los segmentos sin seleccionar.
 */
@Composable
fun ccSegmentedColors(): SegmentedButtonColors {
    val palette = MaterialTheme.cc
    return SegmentedButtonDefaults.colors(
        activeContainerColor = palette.inverseBg,
        activeContentColor = palette.inverseText,
        activeBorderColor = palette.inverseBg,
        inactiveContainerColor = Color.Transparent,
        inactiveContentColor = MaterialTheme.colorScheme.onSurface,
        inactiveBorderColor = palette.controlBorder,
        disabledActiveBorderColor = palette.controlBorder,
        disabledInactiveBorderColor = palette.controlBorder,
    )
}

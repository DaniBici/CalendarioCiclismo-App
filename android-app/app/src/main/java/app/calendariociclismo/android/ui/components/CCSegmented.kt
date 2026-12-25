package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButtonColors
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SingleChoiceSegmentedButtonRowScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.theme.scaledByFont

/**
 * Selector de opciones con el aspecto del control segmentado de iOS, común a
 * las dos apps y a la web móvil: pista gris en cápsula y la opción activa como
 * una pastilla clara dentro de ella, con el texto en el color principal. Sin
 * bordes ni tinte de acento.
 */
@Composable
fun CCSegmentedRow(
    modifier: Modifier = Modifier,
    content: @Composable SingleChoiceSegmentedButtonRowScope.() -> Unit,
) {
    SingleChoiceSegmentedButtonRow(
        modifier = modifier
            .heightIn(min = CCSegmentedHeight.scaledByFont(1.8f))
            .background(neutralFill, CircleShape)
            .padding(3.dp),
        space = 0.dp,
        content = content,
    )
}

/** Alto de la pista: 3 dp de margen y una pastilla de 32 dp. */
private val CCSegmentedHeight = 38.dp

/** Forma de cada opción: cápsula, igual en todas las posiciones. */
val CCSegmentedShape: Shape = CircleShape

/** Pastilla clara para la opción activa; el resto, transparente sobre la pista. */
@Composable
fun ccSegmentedColors(): SegmentedButtonColors {
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val content = MaterialTheme.colorScheme.onSurface
    return SegmentedButtonDefaults.colors(
        activeContainerColor = if (dark) Color(0xFF5A5E66) else Color.White,
        activeContentColor = content,
        activeBorderColor = Color.Transparent,
        inactiveContainerColor = Color.Transparent,
        inactiveContentColor = content,
        inactiveBorderColor = Color.Transparent,
        disabledActiveBorderColor = Color.Transparent,
        disabledInactiveBorderColor = Color.Transparent,
    )
}

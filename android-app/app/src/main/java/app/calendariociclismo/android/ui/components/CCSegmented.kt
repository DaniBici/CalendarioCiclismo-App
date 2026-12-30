package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.brandSoft
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.theme.scaledByFont

/**
 * Selector segmentado unificado (6.2): pista neutra con radio de control (`4 dp`),
 * relleno uniforme de `2 dp` y opción activa en `brandSoft` + `accentText`
 * llenando por completo su hueco vertical y horizontal (sin el recorte 40/48 dp
 * de `SegmentedButton` de Material 3). Espejo exacto de `CCSegmentedControl` en iOS.
 */
@Composable
fun CCSegmentedRow(
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit,
) {
    Row(
        modifier = modifier
            .clip(CCSegmentedShape)
            .background(neutralFill)
            .padding(2.dp)
            .height(IntrinsicSize.Min)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content,
    )
}

/** Opción individual dentro de [CCSegmentedRow]. */
@Composable
fun CCSegment(
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: (@Composable () -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
    label: @Composable () -> Unit,
) {
    val bg = if (selected) MaterialTheme.colorScheme.brandSoft else Color.Transparent
    val fg = if (selected) MaterialTheme.colorScheme.accentText else MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        modifier = modifier
            .fillMaxHeight()
            .heightIn(min = CCSegmentMinHeight.scaledByFont(1.8f))
            .clip(CCSegmentedShape)
            .background(bg)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .padding(contentPadding),
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CompositionLocalProvider(LocalContentColor provides fg) {
            if (icon != null) icon()
            ProvideTextStyle(
                CCText.S14.copy(
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                    color = fg,
                ),
            ) {
                label()
            }
        }
    }
}

/** Alto interno de cada pastilla: 32 dp + 2 dp arriba y abajo = 36 dp totales. */
private val CCSegmentMinHeight = 32.dp

/** Forma de cada opción y de la pista: radio de control (`4 dp`, escala `4 / 8`). */
val CCSegmentedShape: Shape = RoundedCornerShape(CCRadius.Control)

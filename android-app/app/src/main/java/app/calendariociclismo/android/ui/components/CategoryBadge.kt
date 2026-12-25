package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.categoryBadgeColor
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText

/**
 * Badge de categoría UCI ("1.UWT", "WC", "1.Pro", …).
 *
 * Equivalente compose-nativo de `ios-app/.../Views/Components/CategoryBadge.swift`.
 * `height`: alto mínimo; en la línea del nombre, el del acceso a la competición (20 dp),
 * creciendo si la escala de letra del sistema lo requiere.
 */
@Composable
fun CategoryBadge(category: String?, modifier: Modifier = Modifier, height: Dp? = null) {
    if (category.isNullOrBlank()) return
    val colors = categoryBadgeColor(category)
    val shaped = modifier.background(color = colors.background, shape = RoundedCornerShape(CCRadius.Control))
    val largeFont = LocalDensity.current.fontScale >= 1.3f
    val text: @Composable () -> Unit = {
        Text(
            text = category,
            style = CCText.S12,
            fontWeight = FontWeight.SemiBold,
            color = colors.foreground,
            maxLines = 1,
            softWrap = false,
        )
    }
    if (height != null) {
        Box(
            shaped
                .heightIn(min = height)
                .padding(horizontal = 8.dp, vertical = if (largeFont) 2.dp else 0.dp),
            contentAlignment = Alignment.Center,
        ) { text() }
    } else {
        Box(shaped.padding(horizontal = 8.dp, vertical = 3.dp)) { text() }
    }
}

package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
 * `height`: alto fijo; en la línea del nombre, el del acceso a la competición (20 dp).
 */
@Composable
fun CategoryBadge(category: String?, modifier: Modifier = Modifier, height: Dp? = null) {
    if (category.isNullOrBlank()) return
    val colors = categoryBadgeColor(category)
    val shaped = modifier.background(color = colors.background, shape = RoundedCornerShape(CCRadius.Control))
    val text: @Composable () -> Unit = {
        Text(
            text = category,
            style = CCText.S12,
            fontWeight = FontWeight.SemiBold,
            color = colors.foreground,
        )
    }
    if (height != null) {
        Box(shaped.height(height).padding(horizontal = 8.dp), contentAlignment = Alignment.Center) { text() }
    } else {
        Box(shaped.padding(horizontal = 8.dp, vertical = 3.dp)) { text() }
    }
}

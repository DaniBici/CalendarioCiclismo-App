package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.CCColors
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.cc

/**
 * Tesela de la ficha de etapa (`.stage-tile` de la web): etiqueta pequeña y
 * valor centrado. Con `level` 1–5 lleva los colores de su nivel (iguales en
 * claro y oscuro); sin nivel es neutra, con el contorno suave de los controles.
 * `content` recibe el color de texto del valor.
 */
@Composable
fun StageTile(
    label: String,
    level: Int?,
    modifier: Modifier = Modifier,
    content: @Composable (textColor: Color) -> Unit,
) {
    val idx = level?.minus(1)?.takeIf { it in 0..4 }
    val shape = RoundedCornerShape(CCRadius.Control)
    val bg = if (idx != null) CCColors.TileBg[idx] else Color.Transparent
    val border = if (idx != null) BorderStroke(1.dp, CCColors.TileBorder[idx]) else BorderStroke(1.dp, MaterialTheme.cc.controlBorder)
    val textColor = if (idx != null) CCColors.TileText[idx] else MaterialTheme.colorScheme.onSurface
    val labelColor = if (idx != null) CCColors.TileLabel else MaterialTheme.colorScheme.onSurfaceVariant
    Column(
        modifier = modifier
            .heightIn(min = 52.dp)
            .background(bg, shape)
            .border(border, shape)
            .padding(start = 12.dp, end = 12.dp, top = 4.dp, bottom = 6.dp),
    ) {
        Text(text = label, style = CCText.S12, color = labelColor)
        Box(modifier = Modifier.fillMaxWidth().padding(top = 2.dp), contentAlignment = Alignment.Center) {
            content(textColor)
        }
    }
}

/** Valor de una tesela: 20 sp semibold, centrado. */
@Composable
fun StageTileValue(text: String, color: Color) {
    Text(text = text, style = CCText.S20, fontWeight = FontWeight.SemiBold, color = color)
}

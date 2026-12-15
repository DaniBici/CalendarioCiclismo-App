package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.dropShadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.shadow.Shadow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.CCRadius

/**
 * Sombra única de las tarjetas: cintillo, listados, detalle y mosaicos. Es la
 * de iOS (`ccCardShadow`) y `--card-shadow` de la web: difusa, 3 dp hacia
 * abajo, negro al 6 % en claro y al 50 % en oscuro. Sustituye a la elevación
 * de Material, que dibujaba un contorno más duro.
 */
@Composable
fun Modifier.ccCardShadow(shape: Shape): Modifier {
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    return dropShadow(
        shape = shape,
        shadow = Shadow(radius = 16.dp, offset = DpOffset(0.dp, 3.dp), color = Color.Black, alpha = if (dark) 0.5f else 0.06f),
    )
}

/**
 * Tarjeta canónica de la app: superficie neutra (`surface`) con el radio de
 * superficie ([CCRadius.Surface], 8 dp) y la sombra común. Sin tinte de
 * carrera ni filete: el color de carrera solo marca el avance de una jornada
 * en directo y el perfil recorrido. `cornerRadius = 0` queda para superficies
 * a sangre (listas a ancho completo).
 *
 * El contenido recibe el área interna ya recortada a la forma de la tarjeta;
 * cualquier `clickable`/ripple del contenido queda confinado a las esquinas.
 *
 * `containerColor` y `contentColor` sustituyen la superficie neutra cuando la
 * tarjeta lleva colores propios (losetas de equipo de Fichajes).
 *
 * Paridad: iOS `CCCard` / `ccCardSurface`.
 */
@Composable
fun CCCard(
    modifier: Modifier = Modifier,
    cornerRadius: Dp = CCRadius.Surface,
    containerColor: Color = MaterialTheme.colorScheme.surface,
    contentColor: Color = MaterialTheme.colorScheme.onSurface,
    content: @Composable () -> Unit,
) {
    val shape = RoundedCornerShape(cornerRadius)
    Surface(
        shape = shape,
        color = containerColor,
        contentColor = contentColor,
        modifier = modifier.ccCardShadow(shape),
    ) {
        Box(modifier = Modifier.clip(shape)) {
            content()
        }
    }
}

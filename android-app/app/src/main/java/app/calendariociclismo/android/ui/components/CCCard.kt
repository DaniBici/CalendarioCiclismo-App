package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.cc

/** Sin elevación ni sombra: las tarjetas se delimitan con el contorno [ccCardBorder]. */
val CC_CARD_ELEVATION: Dp = 0.dp

/** Contorno de tarjeta: 1 dp `borderStrong`, el más fuerte de la app. */
@Composable
fun ccCardBorder(): BorderStroke = BorderStroke(1.dp, MaterialTheme.cc.borderStrong)

/**
 * Tarjeta canónica de la app: superficie neutra (`surface`) con el radio de
 * superficie ([CCRadius.Surface], 8 dp) y contorno `borderStrong` de 1 dp, sin
 * elevación. Sin tinte de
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
    Card(
        shape = shape,
        colors = CardDefaults.cardColors(containerColor = containerColor, contentColor = contentColor),
        elevation = CardDefaults.cardElevation(defaultElevation = CC_CARD_ELEVATION),
        border = ccCardBorder(),
        modifier = modifier,
    ) {
        Box(modifier = Modifier.clip(shape)) {
            content()
        }
    }
}

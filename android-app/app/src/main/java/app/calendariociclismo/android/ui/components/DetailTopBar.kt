package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.layout.Box
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.R
import app.calendariociclismo.android.ui.theme.CCText

/**
 * Fila fija sobre las fichas (competición, jornada, inscritos, orden de salida,
 * resultados, perfil, mapa y ciclocross), como la barra de navegación de iOS:
 * la flecha de volver a la izquierda, el título centrado y las acciones de la
 * pantalla ([actions]) a la derecha. La cabecera de la ficha va debajo, sin
 * flecha. Carrera y etapa del título van separadas por « · », que se dibuja
 * como filete ([metaSeparated]).
 */
/**
 * Acceso de la fila superior a la competición completa (vuelta por etapas o
 * torneo de ciclocross) desde una etapa, sus clasificaciones, su perfil o una
 * prueba: lista de etapas, en lugar del logo que ya lleva la cabecera. Mismo
 * dibujo que el acceso de la tarjeta (`RaceCompetitionButton`), la web e iOS.
 */
@Composable
fun CompetitionLinkAction(contentDescription: String, onClick: () -> Unit) {
    IconButton(onClick = onClick) {
        Icon(painter = painterResource(R.drawable.ic_competition_milestones), contentDescription = contentDescription, modifier = Modifier.size(20.dp))
    }
}

@Composable
fun DetailTopBar(
    onBack: () -> Unit,
    title: String?,
    modifier: Modifier = Modifier,
    titleHorizontalPadding: Dp = 96.dp,
    actions: @Composable RowScope.() -> Unit = {},
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = CCLayout.TopBarHeight)
            .padding(horizontal = 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (!title.isNullOrEmpty()) {
            // Centrado en la pantalla, con hueco a cada lado para la flecha y
            // dos acciones.
            Text(
                text = metaSeparated(title),
                inlineContent = metaSeparatorContent(),
                style = CCText.S16,
                fontWeight = FontWeight.SemiBold,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .padding(horizontal = titleHorizontalPadding)
                    .semantics { heading() },
            )
        }
        IconButton(onClick = onBack, modifier = Modifier.align(Alignment.CenterStart)) {
            Icon(
                imageVector = CCIcons.ArrowLeft,
                contentDescription = stringResource(R.string.action_back),
            )
        }
        Row(
            modifier = Modifier.align(Alignment.CenterEnd),
            verticalAlignment = Alignment.CenterVertically,
            content = actions,
        )
    }
}

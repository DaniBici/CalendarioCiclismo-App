package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.rememberHaptics

/**
 * Fecha de la fila de Hoy y Próximas como botón (6.0): icono de calendario,
 * fecha y flecha. Abre Calendario en el mes de esa fecha, que ya no es pestaña.
 * Mismo texto y color que la fecha de antes; si no cabe, se acorta la fecha.
 */
@Composable
fun CalendarDateButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val haptic = rememberHaptics()
    val label = LocaleHolder.t("Abrir calendario", "Open calendar")
    val open = {
        haptic(Haptics.Event.Navigation)
        onClick()
    }
    val tint = MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(CCRadius.Control))
            .clickable(role = Role.Button, onClick = open)
            .clearAndSetSemantics {
                contentDescription = label
                stateDescription = text
                role = Role.Button
                onClick { open(); true }
            }
            .heightIn(min = 32.dp)
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Icon(imageVector = CCIcons.Calendar, contentDescription = null, tint = tint, modifier = Modifier.size(15.dp))
        Text(
            text = text,
            style = CCText.S14,
            fontWeight = FontWeight.Medium,
            color = tint,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false),
        )
        Icon(imageVector = CCIcons.ChevronRight, contentDescription = null, tint = tint, modifier = Modifier.size(14.dp))
    }
}

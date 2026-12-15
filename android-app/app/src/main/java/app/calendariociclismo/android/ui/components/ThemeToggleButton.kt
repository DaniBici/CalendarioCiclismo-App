package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.CalendarioCiclismoApp
import app.calendariociclismo.android.data.prefs.ThemePreference
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.rememberHaptics
import kotlinx.coroutines.launch

/**
 * Botón de tema de la cabecera, como el de la web: alterna entre claro y
 * oscuro y guarda la elección (la misma preferencia que Ajustes, Apariencia).
 * Muestra la luna en claro y el sol en oscuro.
 */
@Composable
fun ThemeToggleButton(modifier: Modifier = Modifier) {
    val app = LocalContext.current.applicationContext as CalendarioCiclismoApp
    val scope = rememberCoroutineScope()
    val haptic = rememberHaptics()
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    IconButton(
        onClick = {
            haptic(Haptics.Event.Selection)
            scope.launch { app.preferences.setThemePreference(if (dark) ThemePreference.LIGHT else ThemePreference.DARK) }
        },
        modifier = modifier.size(40.dp),
    ) {
        Icon(
            imageVector = if (dark) CCIcons.Sun else CCIcons.Moon,
            contentDescription = if (dark) {
                LocaleHolder.t("Cambiar a tema claro", "Switch to light theme")
            } else {
                LocaleHolder.t("Cambiar a tema oscuro", "Switch to dark theme")
            },
            tint = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.size(22.dp),
        )
    }
}

package app.calendariociclismo.android.ui.search

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.rememberHaptics

/** Abre el buscador. Lo provee [app.calendariociclismo.android.ui.navigation.AppNavHost]. */
val LocalOpenSearch = staticCompositionLocalOf<() -> Unit> { {} }

/**
 * Lupa de las cabeceras de las pestañas principales: abre la hoja del
 * buscador sin cambiar de vista. Espejo de `#navSearchBtn` de la web.
 */
@Composable
fun CCSearchButton(modifier: Modifier = Modifier) {
    val open = LocalOpenSearch.current
    val haptic = rememberHaptics()
    IconButton(
        onClick = {
            haptic(Haptics.Event.Navigation)
            open()
        },
        modifier = modifier.size(44.dp),
    ) {
        Icon(
            imageVector = CCIcons.Search,
            contentDescription = LocaleHolder.t("Buscar", "Search"),
            tint = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.size(22.dp),
        )
    }
}

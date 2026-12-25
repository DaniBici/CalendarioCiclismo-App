package app.calendariociclismo.android.ui.teams

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.navigation.NavController
import app.calendariociclismo.android.ui.components.PlaceholderItem
import app.calendariociclismo.android.ui.components.PlaceholderModalOverlay
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.util.RaceLogic
import kotlinx.coroutines.launch

/**
 * Abre una prueba de los programas de equipos y corredores como el
 * calendario: la jornada en las de un día, la ficha en las de etapas; sin
 * ficha (sin jornadas publicadas), sus inscritos si los tiene y, si no o si
 * está cancelada, el aviso «Por ahora sin información extra». Así ningún
 * enlace lleva a una ficha vacía.
 */
@Composable
fun rememberRaceOpener(navController: NavController): (String) -> Unit {
    val app = rememberApp()
    val scope = rememberCoroutineScope()
    var placeholder by remember { mutableStateOf<PlaceholderItem?>(null) }

    PlaceholderModalOverlay(item = placeholder, onDismiss = { placeholder = null })

    return remember(navController) {
        { raceId: String ->
            scope.launch {
                val complete = runCatching { app.repository.refreshRaceComplete(raceId) }.getOrNull()
                    ?: runCatching { app.repository.cachedRaceComplete(raceId) }.getOrNull()
                if (complete == null) {
                    // Sin red ni caché: la ficha muestra su propio aviso de error.
                    navController.navigate(Routes.race(raceId))
                    return@launch
                }
                val (race, days) = complete
                val firstDay = days.firstOrNull { !it.raceDay.isRestDay }
                when {
                    race.isCancelled -> placeholder = PlaceholderItem(race, null)
                    RaceLogic.opensStartlistDirectly(race, hasPublishedDays = firstDay != null) ->
                        navController.navigate(Routes.startlist(raceId, fromPlaceholder = true))
                    firstDay == null -> placeholder = PlaceholderItem(race, null, race.websiteUrl)
                    race.isOneDay -> navController.navigate(
                        Routes.stage(firstDay.id, title = Routes.jornadaTitle(race.localizedName, firstDay.raceDay)),
                    )
                    else -> navController.navigate(Routes.race(raceId))
                }
            }
        }
    }
}

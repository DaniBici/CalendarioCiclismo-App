package app.calendariociclismo.android.ui.navigation

import app.calendariociclismo.android.CalendarioCiclismoApp
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.util.RaceLogic

/**
 * Inscritos de una prueba sin ficha propia (sin jornadas publicadas) que tiene
 * lista importada y no está cancelada: al tocarla se abren directamente, sin
 * el aviso. Null si tiene ficha, no tiene lista o no se ha podido comprobar.
 */
suspend fun directStartlistRoute(app: CalendarioCiclismoApp, race: Race): String? {
    if (race.isCancelled || race.startlistImportedAt == null) return null
    val hasDays = runCatching { app.repository.hasPublishedDays(race.id) }.getOrNull() ?: return null
    return if (RaceLogic.opensStartlistDirectly(race, hasDays)) Routes.startlist(race.id, fromPlaceholder = true) else null
}

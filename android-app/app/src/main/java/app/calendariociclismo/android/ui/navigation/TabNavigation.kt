package app.calendariociclismo.android.ui.navigation

import androidx.navigation.NavController
import androidx.navigation.NavGraph.Companion.findStartDestination

/**
 * Selecciona una pestaña de la barra como al tocarla: guarda la pila de la
 * pestaña actual y recupera la que tenía la elegida.
 */
fun NavController.selectTab(route: String) {
    navigate(route) {
        popUpTo(graph.findStartDestination().id) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

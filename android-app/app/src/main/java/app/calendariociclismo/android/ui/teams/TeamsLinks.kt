package app.calendariociclismo.android.ui.teams

import androidx.compose.foundation.clickable
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfo
import androidx.window.core.layout.WindowSizeClass
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import app.calendariociclismo.android.data.model.CxRiderDirectory
import app.calendariociclismo.android.data.model.TeamsDirectory
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.CCRadius

/**
 * Qué corredores y equipos enlazan a su ficha (6.0): solo los corredores con
 * afiliación regular en la temporada y los equipos WT, PT, WWT y PRW (una
 * edición especial cuenta como su equipo). Fuera de eso, texto sin enlace.
 * Lo decide el directorio de [app.calendariociclismo.android.data.repository.TeamsRepository].
 */
@Stable
class TeamsLinks internal constructor(
    private val directory: TeamsDirectory?,
    private val cxDirectory: CxRiderDirectory? = null,
    private val navigate: (String) -> Unit = {},
) {
    private val riderIds: Set<String> = directory?.riders?.mapTo(HashSet()) { it.riderId }.orEmpty()
    private val teamIds: Set<String> = directory?.teams?.mapTo(HashSet()) { it.teamId }.orEmpty()
    private val specialEditions: Map<String, String> = directory?.specialEditions.orEmpty()

    fun hasRider(riderId: String?): Boolean = !riderId.isNullOrEmpty() && riderId in riderIds
    fun hasCxRider(riderId: String?): Boolean = cxDirectory?.hasRider(riderId) == true

    /** Equipo con ficha de [teamId]; null si no tiene. */
    fun pageTeamId(teamId: String?): String? {
        if (teamId.isNullOrEmpty()) return null
        val id = specialEditions[teamId] ?: teamId
        return id.takeIf { it in teamIds }
    }

    fun riderRoute(riderId: String?): String? = riderId?.takeIf(::hasRider)?.let(Routes::rider)

    fun cxRiderRoute(riderId: String?): String? = riderId?.takeIf(::hasCxRider)?.let(Routes::cxRider)

    fun teamRoute(teamId: String?): String? = pageTeamId(teamId)?.let(Routes::team)

    /** Abre la ficha del corredor; false si no tiene. */
    fun openRider(riderId: String?): Boolean = riderRoute(riderId)?.also(navigate) != null

    /** Abre la ficha CX del corredor; false si no tiene. */
    fun openCxRider(riderId: String?): Boolean = cxRiderRoute(riderId)?.also(navigate) != null

    /** Abre la ficha del equipo; false si no tiene. */
    fun openTeam(teamId: String?): Boolean = teamRoute(teamId)?.also(navigate) != null

    /** Los mismos enlaces, pero antes de abrir la ficha corre [before] (cerrar una hoja). */
    fun before(before: () -> Unit): TeamsLinks = TeamsLinks(directory, cxDirectory) { route -> before(); navigate(route) }

    companion object {
        val Empty = TeamsLinks(null)
    }
}

/** Enlaces de toda la app; AppNavHost los da con [rememberTeamsLinks]. */
val LocalTeamsLinks = compositionLocalOf { TeamsLinks.Empty }

/** Enlaces de Equipos y Corredores; lee el directorio guardado y lo refresca si caducó. */
@Composable
fun rememberTeamsLinks(navigate: (String) -> Unit = {}): TeamsLinks {
    val app = rememberApp()
    val repository = app.teamsRepository
    val cxRepository = app.cxRiderRepository
    val directory by repository.directory.collectAsState()
    val cxDirectory by cxRepository.directory.collectAsState()
    LaunchedEffect(repository) { runCatching { repository.loadDirectory() } }
    LaunchedEffect(cxRepository) { runCatching { cxRepository.loadDirectory() } }
    return remember(directory, cxDirectory, navigate) { TeamsLinks(directory, cxDirectory, navigate) }
}

/**
 * El nombre del corredor abre su ficha si la tiene; si no, el modificador no
 * cambia nada. [onClickLabel] para lectores de pantalla.
 */
fun Modifier.riderLink(riderId: String?, onClickLabel: String? = null): Modifier = composed {
    val links = LocalTeamsLinks.current
    if (!links.hasRider(riderId)) Modifier
    else Modifier.clip(RoundedCornerShape(CCRadius.Control)).clickable(onClickLabel = onClickLabel) { links.openRider(riderId) }
}

/** Abre la ficha CX del corredor si tiene ficha activa (`has_cx_rider_page`). */
fun Modifier.cxRiderLink(riderId: String?, onClickLabel: String? = null): Modifier = composed {
    val links = LocalTeamsLinks.current
    if (!links.hasCxRider(riderId)) Modifier
    else Modifier.clip(RoundedCornerShape(CCRadius.Control)).clickable(onClickLabel = onClickLabel) { links.openCxRider(riderId) }
}

/** El nombre del equipo abre su ficha si la tiene. */
fun Modifier.teamLink(teamId: String?, onClickLabel: String? = null): Modifier = composed {
    val links = LocalTeamsLinks.current
    if (links.pageTeamId(teamId) == null) Modifier
    else Modifier.clip(RoundedCornerShape(CCRadius.Control)).clickable(onClickLabel = onClickLabel) { links.openTeam(teamId) }
}

/**
 * Fila con corredor y equipo (clasificaciones, Busca dorsal, orden de salida):
 * en móvil (ancho compacto) los dos nombres quedan demasiado juntos, así que
 * la fila entera abre al corredor y el equipo no es un enlace aparte. En
 * tableta o ventana ancha, cada nombre es su enlace.
 */
@Composable
fun splitRowLinks(): Boolean =
    // Sin los pliegues de [rememberAdaptiveLayoutInfo]: se llama en cada fila de la tabla.
    currentWindowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND)

/** Enlace de la fila entera al corredor; solo en ancho compacto ([split] false). */
fun Modifier.riderRowLink(riderId: String?, split: Boolean): Modifier =
    if (split) this else this.riderLink(riderId)

/** Enlace del nombre del corredor dentro de la fila; solo en ancho amplio. */
fun Modifier.riderNameLink(riderId: String?, split: Boolean): Modifier =
    if (split) this.riderLink(riderId) else this

/** Enlace del equipo dentro de una fila de corredor; solo en ancho amplio. */
fun Modifier.rowTeamLink(teamId: String?, split: Boolean): Modifier =
    if (split) this.teamLink(teamId) else this

/** Sin el subrayado ni el color de enlace por defecto: el nombre conserva su estilo. */
private val PlainLink = TextLinkStyles(style = SpanStyle(textDecoration = TextDecoration.None))

/** Tramo de texto que abre la ficha del corredor, si la tiene (sin cambiar su estilo). */
fun AnnotatedString.Builder.appendRiderLink(links: TeamsLinks, riderId: String?, text: String) {
    if (!links.hasRider(riderId)) { append(text); return }
    withLink(LinkAnnotation.Clickable("rider:$riderId", PlainLink) { links.openRider(riderId) }) { append(text) }
}

/** Tramo de texto que abre la ficha del equipo, si la tiene. */
fun AnnotatedString.Builder.appendTeamLink(links: TeamsLinks, teamId: String?, text: String) {
    if (links.pageTeamId(teamId) == null) { append(text); return }
    withLink(LinkAnnotation.Clickable("team:$teamId", PlainLink) { links.openTeam(teamId) }) { append(text) }
}

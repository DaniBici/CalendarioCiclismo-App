package app.calendariociclismo.android.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.data.model.Team
import app.calendariociclismo.android.ui.startlist.TeamColorBands
import app.calendariociclismo.android.ui.teams.TeamJerseyImage

/**
 * Tamaños canónicos del maillot mini (`ResultTeamMark`), espejo de web y de iOS
 * `ResultTeamMarkSize`:
 * - [Compact] (`16.dp`): subtítulos de equipo en móvil y tablet estrecha.
 * - [Regular] (`20.dp`): tablas de escritorio, Fichajes, Inscritos y cabecera de corredor.
 */
object ResultTeamMarkSize {
    val Compact: Dp = 16.dp
    val Regular: Dp = 20.dp
}

/**
 * Marca visual unificada de un equipo en Clasificaciones, Orden de salida,
 * Inscritos, Fichajes y Equipos (disponible en todas las categorías, sin
 * restricción exclusiva WorldTour / `LocalUseResultTeamJerseys`):
 * 1. Si `team.jerseyThumbUrl != null` → solo miniatura `-256.webp` (`797:1024`),
 *    nunca [TeamColorBands] a la vez.
 * 2. Si `team.jerseyThumbUrl == null` → [TeamColorBands] solo si tiene colores
 *    curados y cumple la regla de selecciones nacionales (`!isNationalSelection || mixed`).
 */
@Composable
fun ResultTeamMark(
    team: Team,
    mixed: Boolean = false,
    height: Dp = ResultTeamMarkSize.Regular,
    modifier: Modifier = Modifier,
) {
    val thumb = team.jerseyThumbUrl
    if (thumb != null) {
        TeamJerseyImage(url = thumb, height = height, modifier = modifier)
    } else if (team.hasResultBadge(mixed)) {
        TeamColorBands(team, modifier = modifier)
    }
}

/**
 * Sobrecarga para pantallas que trabajan con `TeamsTeam` o `TeamSeason`
 * (Equipos, Corredor y Fichajes) pasando directamente `jerseyThumbUrl` y su
 * equipo de respaldo [fallbackTeam].
 */
@Composable
fun ResultTeamMark(
    jerseyThumbUrl: String?,
    fallbackTeam: Team?,
    mixed: Boolean = false,
    height: Dp = ResultTeamMarkSize.Regular,
    modifier: Modifier = Modifier,
) {
    if (jerseyThumbUrl != null) {
        TeamJerseyImage(url = jerseyThumbUrl, height = height, modifier = modifier)
    } else if (fallbackTeam != null && fallbackTeam.hasResultBadge(mixed)) {
        TeamColorBands(fallbackTeam, modifier = modifier)
    }
}

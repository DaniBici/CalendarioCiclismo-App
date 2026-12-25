package app.calendariociclismo.android.data.model

import kotlinx.serialization.Serializable

/**
 * Versión de un equipo en una temporada concreta (tabla `team_seasons`).
 * El render de inscritos prefiere estos atributos visuales sobre los de `teams`
 * cuando existe una fila para el año de la carrera; si no existe, se mantiene
 * `teams` como fallback (ver [Team.applySeason]). En 2026 ambos coinciden.
 */
@Serializable
data class TeamSeason(
    val teamId: String,
    val year: Int,
    val name: String? = null,
    val badgeTorsoCenter: String? = null,
    val badgeTorsoSides: String? = null,
    val badgeShorts: String? = null,
    val badgeInnerCircle: String? = null,
    val headerBg: String? = null,
    val headerText: String? = null,
    /** Categoría UCI del año (un equipo puede ascender CT→PT→WT entre años).
     *  Forma parte del override de temporada igual que en la web (SEASON_VISUAL
     *  de corredor.js/equipo.js incluye `category`). */
    val category: String? = null,
    val gender: String? = null,
    /** Colores publicables por temporada (mig. 122): las filas 2027 nacen sin
     *  publicar porque los colores no se anuncian hasta dentro de meses; el panel
     *  los activa en equipos estables. Solo la consume la pantalla de Fichajes.
     *
     *  Opt-in: el default es `false` para que un dato ausente cuente como
     *  oculta — enseñar unos colores 2027 inventados es peor que no enseñar ninguno.
     *  (La columna en BD es NOT NULL, así que esto solo aplica si el select
     *  no la pide.) */
    val badgeVisible: Boolean = false,
    /** Continuidad del equipo en duda (mig. 123): sigue listado en su división,
     *  con chip y aviso (ej.: sin sponsor todavía). Distinto de la AUSENCIA de
     *  fila, que sigue significando "no continúa". Solo Fichajes lo consume. */
    val continuityDoubt: Boolean = false,
    /** Sin colores en Fichajes mientras [badgeVisible] es false (denominación
     *  sin confirmar): no se usan los de la temporada anterior. Solo Fichajes
     *  lo consume. */
    val prevColorsHidden: Boolean = false,
    /** URL del maillot dibujado del equipo para esta temporada (1024 px, frente). */
    val jerseyUrl: String? = null,
) {
    /** Miniatura del maillot (256 px) para las losetas de equipos de Fichajes. */
    val jerseyThumbUrl: String?
        get() = jerseyUrl?.takeIf(String::isNotBlank)?.let {
            if (it.endsWith("-1024.webp")) it.removeSuffix("-1024.webp") + "-256.webp" else it
        }

    /** Vista trasera del maillot (1024 px) para el giro en la cabecera del equipo. */
    val jerseyBackUrl: String?
        get() = jerseyUrl?.takeIf { it.endsWith("-frente-1024.webp") }?.let {
            it.removeSuffix("-frente-1024.webp") + "-espalda-1024.webp"
        }
}

/**
 * Devuelve una copia de este equipo con los atributos VISUALES de la temporada
 * sobrescritos cuando la season los aporta (no nulos). Si [season] es null, devuelve
 * el equipo intacto. `teams` es siempre el fallback → nunca se pierden los colores.
 */
fun Team.applySeason(season: TeamSeason?): Team {
    if (season == null) return this
    return copy(
        name = season.name ?: name,
        badgeTorsoCenter = season.badgeTorsoCenter ?: badgeTorsoCenter,
        badgeTorsoSides = season.badgeTorsoSides ?: badgeTorsoSides,
        badgeShorts = season.badgeShorts ?: badgeShorts,
        badgeInnerCircle = season.badgeInnerCircle ?: badgeInnerCircle,
        headerBg = season.headerBg ?: headerBg,
        headerText = season.headerText ?: headerText,
        category = season.category ?: category,
        jerseyUrl = season.jerseyUrl ?: jerseyUrl,
    )
}

/**
 * Materializa una identidad limitada a una temporada cuando su fila base está
 * aislada del catálogo que consumen los clientes publicados.
 */
fun TeamSeason.asTeam(): Team? {
    val seasonName = name ?: return null
    return Team(
        id = teamId,
        name = seasonName,
        badgeTorsoCenter = badgeTorsoCenter ?: "#ffffff",
        badgeTorsoSides = badgeTorsoSides ?: "#000000",
        badgeShorts = badgeShorts ?: "#000000",
        badgeInnerCircle = badgeInnerCircle,
        headerBg = headerBg ?: "#1f2937",
        headerText = headerText ?: "#ffffff",
        nameAliases = null,
        category = category,
        jerseyUrl = jerseyUrl,
    )
}

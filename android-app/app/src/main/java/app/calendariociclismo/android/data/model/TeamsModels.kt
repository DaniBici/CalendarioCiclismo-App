package app.calendariociclismo.android.data.model

import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.RaceLogic
import kotlinx.serialization.Serializable

// Equipos y Corredores (6.0). Filas de las lecturas de Supabase (RPC de
// 20261220172739_equipos_corredores_lecturas.sql y cintillo_featured_riders) y
// modelos de las pantallas Equipos, Equipo y Corredor y del cintillo de Hoy.
// Plan: docs/plans/equipos-corredores-6-0.md.

// ─── Filas de Supabase ───────────────────────────────────────────────

private val HTTP_URL_REGEX = Regex("^https?://\\S+$", RegexOption.IGNORE_CASE)

/** Fila de `season_teams(p_season)`: equipo con ficha y colores del mercado. */
@Serializable
data class SeasonTeamRow(
    val teamId: String,
    val name: String,
    val category: String,
    val gender: String? = null,
    val countryCode: String? = null,
    val headerBg: String? = null,
    val headerText: String? = null,
    val badgeTorsoSides: String? = null,
    val badgeTorsoCenter: String? = null,
    val badgeShorts: String? = null,
    val badgeInnerCircle: String? = null,
    val riderCount: Int = 0,
    val jerseyUrl: String? = null,
    val websiteUrl: String? = null,
    val instagramUrl: String? = null,
    val xUrl: String? = null,
    val tiktokUrl: String? = null,
)

/** Fila de `season_team_riders(p_season)`: corredor con afiliación regular en un equipo con ficha. */
@Serializable
data class SeasonTeamRiderRow(
    val teamId: String,
    val riderId: String,
    val riderGender: String? = null,
    val firstName: String? = null,
    val lastName: String? = null,
    val nationality: String? = null,
    val birthDate: String? = null,
    val photoThumbUrl: String? = null,
    val dateFrom: String? = null,
    val dateTo: String? = null,
    /** Puesto en el último ránking UCI individual publicado de su género; null sin puesto. */
    val uciRank: Int? = null,
    val heightCm: Int? = null,
    val weightKg: Int? = null,
    val birthPlace: String? = null,
    val birthPlaceCountry: String? = null,
)

/** Equipo de edición especial y el suyo propio (cuenta como él en la regla de enlaces). */
@Serializable
data class SpecialEditionRow(val id: String, val parentTeamId: String? = null)

/**
 * Directorio de la temporada: equipos y plantillas con ficha, slugs de URL y
 * ediciones especiales. Se guarda en un fichero y decide qué nombres enlazan.
 */
@Serializable
data class TeamsDirectory(
    val season: Int,
    val teams: List<SeasonTeamRow>,
    val riders: List<SeasonTeamRiderRow>,
    /** teamId → slug del mercado (`/equipos/<slug>/`). */
    val slugs: Map<String, String>,
    /** Edición especial → equipo con ficha. */
    val specialEditions: Map<String, String> = emptyMap(),
    /** Equipos con la continuidad en duda (`team_seasons.continuityDoubt`). */
    val doubtfulTeamIds: Set<String> = emptySet(),
    /** Trayectoria de cada corredor, con el equipo actual delante. */
    val careers: Map<String, List<TeamsCareerTeam>> = emptyMap(),
    val fetchedAt: Long = 0,
)

/** Corredor previsto en una carrera de `team_upcoming_races`. */
@Serializable
data class UpcomingRiderRow(
    val riderId: String? = null,
    val firstName: String? = null,
    val lastName: String? = null,
    val countryCode: String? = null,
    val dorsal: Int? = null,
    val photoThumbUrl: String? = null,
)

/** Fila de `rider_upcoming_races` y `team_upcoming_races`. */
@Serializable
data class UpcomingRaceRow(
    val raceId: String,
    val slug: String? = null,
    val name: String,
    val nameEn: String? = null,
    val startDate: String,
    val endDate: String? = null,
    val raceFormat: String? = null,
    val gender: String? = null,
    val uciCategory: String? = null,
    val countryCode: String? = null,
    val hideFlag: Boolean? = null,
    val logoUrl: String? = null,
    val colorHex: String? = null,
    val isProvisional: Boolean? = null,
    val isConfirmed: Boolean? = null,
    val riders: List<UpcomingRiderRow> = emptyList(),
)

/** Fila de `team_season_results`: mejor corredor del equipo en una prueba. */
@Serializable
data class TeamSeasonResultRow(
    val raceId: String,
    val slug: String? = null,
    val name: String,
    val nameEn: String? = null,
    val startDate: String,
    val endDate: String? = null,
    val raceFormat: String? = null,
    val gender: String? = null,
    val uciCategory: String? = null,
    val countryCode: String? = null,
    val hideFlag: Boolean? = null,
    val logoUrl: String? = null,
    val colorHex: String? = null,
    val resultClassKind: String? = null,
    val rank: Int? = null,
    val riderId: String? = null,
    val riderFirstName: String? = null,
    val riderLastName: String? = null,
)

/** Maillot de una fila de `rider_season_results` (sin el corredor: es el de la ficha). */
@Serializable
data class TeamsJerseyJson(
    val jerseyKind: String,
    val classKind: String? = null,
    val designKey: String? = null,
    val colorHex: String? = null,
    val isFinal: Boolean = false,
    val isReassigned: Boolean? = null,
    val extraLeaders: List<RaceJerseyExtra>? = null,
) {
    fun toRow(riderId: String) = RaceJerseyRow(
        globalRiderId = riderId,
        jerseyKind = jerseyKind,
        classKind = classKind,
        designKey = designKey,
        colorHex = colorHex,
        isFinal = isFinal,
        isReassigned = isReassigned,
        extraLeaders = extraLeaders,
    )
}

@Serializable
data class RiderClassificationJson(
    val classKind: String,
    val rank: Int? = null,
    val irm: String? = null,
    val uciPoints: Double? = null,
    val jersey: TeamsJerseyJson? = null,
)

@Serializable
data class RiderStageJson(
    val stageNumber: Int? = null,
    val stageDate: String? = null,
    val route: String? = null,
    val routeEn: String? = null,
    val timeTrial: String? = null,
    val rank: Int? = null,
    val irm: String? = null,
    val stageUciPoints: Double? = null,
    val leaderUciPoints: Double? = null,
    val uciPoints: Double? = null,
    val gcRank: Int? = null,
    val jersey: TeamsJerseyJson? = null,
)

/** Fila de `rider_season_results`: una prueba del corredor en la temporada. */
@Serializable
data class RiderSeasonResultRow(
    val raceId: String,
    val slug: String? = null,
    val name: String,
    val nameEn: String? = null,
    val startDate: String,
    val endDate: String? = null,
    val raceFormat: String? = null,
    val gender: String? = null,
    val uciCategory: String? = null,
    val countryCode: String? = null,
    val hideFlag: Boolean? = null,
    val logoUrl: String? = null,
    val colorHex: String? = null,
    val resultClassKind: String? = null,
    val rank: Int? = null,
    val irm: String? = null,
    val irmStageNumber: Int? = null,
    val uciPoints: Double? = null,
    val timeTrial: String? = null,
    val route: String? = null,
    val routeEn: String? = null,
    val jersey: TeamsJerseyJson? = null,
    val classifications: List<RiderClassificationJson>? = null,
    val stages: List<RiderStageJson>? = null,
    val raceDays: Int? = null,
    val totalUciPoints: Double? = null,
)

/** Tramo de `season_rider_careers`: etapa seguida del corredor en un equipo. */
@Serializable
data class TeamsCareerTeam(
    val teamName: String,
    val yearFrom: Int,
    /** En el equipo actual, el año en que acaba el contrato; nulo si no se conoce o es vitalicio. */
    val yearTo: Int? = null,
    val isTrainee: Boolean = false,
    /** Solo si ese equipo tiene ficha en la temporada. */
    val teamId: String? = null,
) {
    /** Un tramo, en dos cifras («’22-25») abierto si no tiene final («’26-»); un año suelto, con las cuatro. */
    val years: String
        get() = if (yearFrom == yearTo) "$yearFrom" else "’${"$yearFrom".takeLast(2)}-${yearTo?.toString()?.takeLast(2).orEmpty()}"

    /** Años completos, para TalkBack. */
    val spokenYears: String
        get() = when (yearTo) {
            null -> LocaleHolder.t("Desde $yearFrom", "Since $yearFrom")
            yearFrom -> "$yearTo"
            else -> "$yearFrom-$yearTo"
        }
}

/** Fila de `season_wins`: general final, etapa o prueba de un día ganada en la temporada. */
@Serializable
data class SeasonWinRow(
    val kind: String,
    val winDate: String? = null,
    val raceId: String,
    val name: String,
    val nameEn: String? = null,
    val startDate: String,
    val endDate: String? = null,
    val raceFormat: String? = null,
    val uciCategory: String? = null,
    val countryCode: String? = null,
    val hideFlag: Boolean? = null,
    val logoUrl: String? = null,
    val stageNumber: Int? = null,
    val stageSuffix: String? = null,
    val timeTrial: String? = null,
    val riderId: String? = null,
    val riderFirstName: String? = null,
    val riderLastName: String? = null,
)

/** Datos de ficha de `riders_men` / `riders_women`. */
@Serializable
data class RiderProfileRow(
    val id: String,
    val firstName: String? = null,
    val lastName: String? = null,
    val nationality: String? = null,
    val birthDate: String? = null,
    val birthPlace: String? = null,
    val birthPlaceCountry: String? = null,
    val heightCm: Int? = null,
    val weightKg: Int? = null,
    val photoUrl: String? = null,
    val photoThumbUrl: String? = null,
)

/** Fila de `cintillo_featured_riders`: cara del cintillo con los colores de su equipo. */
@Serializable
data class FeaturedRiderRow(
    val riderId: String,
    val firstName: String? = null,
    val lastName: String? = null,
    val photoThumbUrl: String? = null,
    val headerBg: String? = null,
    val headerText: String? = null,
)

// ─── Modelos de pantalla ─────────────────────────────────────────────

/** Datos de una carrera comunes a las listas de Equipo y Corredor. */
interface TeamsRace {
    val raceId: String
    val nameEs: String
    val nameEn: String?
    val startDate: String
    val endDate: String?
    /** "one_day" o "stage_race". */
    val format: String?
    val category: String?
    val countryCode: String?
    val logoUrl: String?

    val name: String
        get() = if (LocaleHolder.shouldShowEnglishContent) nameEn?.takeIf { it.isNotBlank() } ?: nameEs else nameEs
    val isStageRace: Boolean get() = format == "stage_race"
    val isNationalChampionship: Boolean get() = category == "CN"
    val year: Int get() = startDate.take(4).toIntOrNull() ?: 0

    /** Nombre visible; en equipos femeninos y corredoras se limpia el sufijo femenino y el símbolo ♀. */
    fun displayName(cleanFeminine: Boolean = false): String =
        if (cleanFeminine) RaceLogic.cleanFeminineDisplayName(name) else name
}

/** Equipo de la temporada: colores de cabecera, división y país. */
data class TeamsTeam(
    val id: String,
    val name: String,
    val backgroundHex: String? = null,
    val textHex: String? = null,
    /** WT, PT, WWT o PRW. */
    val division: String,
    val countryCode: String? = null,
    val gender: String? = null,
    val riderCount: Int = 0,
    /** Franjas del equipo (lados, centro, culote), como en resultados e inscritos. */
    val badgeTorsoSides: String? = null,
    val badgeTorsoCenter: String? = null,
    val badgeShorts: String? = null,
    val badgeInnerCircle: String? = null,
    /** Continuidad en duda: etiqueta «En duda» en la portada, como en Fichajes. */
    val continuityDoubt: Boolean = false,
    /** URL pública en R2 de la ilustración frontal del maillot (1024 px); null sin maillot. */
    val jerseyUrl: String? = null,
    val websiteUrl: String? = null,
    val instagramUrl: String? = null,
    val xUrl: String? = null,
    val tiktokUrl: String? = null,
) {
    enum class SocialKind { Website, Instagram, X, TikTok }

    data class SocialLink(val kind: SocialKind, val url: String)

    val socialLinks: List<SocialLink>
        get() = listOf(
            SocialKind.Website to websiteUrl,
            SocialKind.Instagram to instagramUrl,
            SocialKind.X to xUrl,
            SocialKind.TikTok to tiktokUrl,
        ).mapNotNull { (kind, raw) ->
            val trimmed = raw?.trim() ?: return@mapNotNull null
            if (!HTTP_URL_REGEX.matches(trimmed)) null else SocialLink(kind, trimmed)
        }
    /** Equipo femenino (género explícito o división WWT/PRW). */
    val isFemale: Boolean
        get() = gender == "female" || division == "WWT" || division == "PRW"

    /** Miniatura de 256 px del maillot (misma clave que la de 1024 px). */
    val jerseyThumbUrl: String?
        get() = jerseyUrl?.takeIf(String::isNotBlank)?.let {
            if (it.endsWith("-1024.webp")) it.removeSuffix("-1024.webp") + "-256.webp" else it
        }

    /** Vista trasera del maillot (1024 px); null si no sigue `-frente-1024.webp`. */
    val jerseyBackUrl: String?
        get() = jerseyUrl?.takeIf { it.endsWith("-frente-1024.webp") }?.let {
            it.removeSuffix("-frente-1024.webp") + "-espalda-1024.webp"
        }

    /** Las franjas solo se muestran con colores curados (misma regla que [Team.hasVisibleBadge]). */
    val hasStripes: Boolean
        get() {
            val sides = badgeTorsoSides ?: return false
            val center = badgeTorsoCenter ?: return false
            val shorts = badgeShorts ?: return false
            return Team(
                id = id, name = name,
                badgeTorsoCenter = center, badgeTorsoSides = sides, badgeShorts = shorts,
                badgeInnerCircle = badgeInnerCircle, headerBg = "", headerText = "",
            ).hasVisibleBadge
        }
}

/** Corredor de una plantilla. */
data class TeamsRider(
    val id: String,
    val name: String,
    val firstName: String,
    val lastName: String,
    val countryCode: String? = null,
    val birthDate: String? = null,
    val age: Int? = null,
    val birthPlace: String? = null,
    val birthPlaceCountryCode: String? = null,
    val heightCm: Int? = null,
    val weightKg: Int? = null,
    /** Foto de 256 px. */
    val photoUrl: String? = null,
    /** Miniatura de 64 px. */
    val thumbnailUrl: String? = null,
    val gender: String? = null,
    /** Puesto en el ránking UCI individual (menor es mejor); null sin puesto. Solo ordena. */
    val uciRank: Int? = null,
)

/** Ficha completa de un corredor: datos, equipo y resultados por carrera (lo último primero). */
data class TeamsRiderProfile(
    val rider: TeamsRider,
    val team: TeamsTeam?,
    val upcoming: List<TeamsUpcomingRace>,
    val results: List<TeamsRiderResult>,
    /** Maillots de campeón de los resultados. */
    val jerseyDesigns: List<ChampionJerseyDesign> = emptyList(),
    /** Del más reciente al más antiguo. */
    val career: List<TeamsCareerTeam> = emptyList(),
    val wins: List<TeamsWin> = emptyList(),
)

/** Ficha de equipo: plantilla, próximas pruebas, victorias y pruebas disputadas. */
data class TeamsTeamDetail(
    val team: TeamsTeam,
    val roster: List<TeamsRider>,
    val upcoming: List<TeamsUpcomingRace>,
    val results: List<TeamsTeamResult>,
    val wins: List<TeamsWin> = emptyList(),
)

/** Cara del cintillo: miniatura o iniciales en los colores de su equipo. */
data class TeamsFeaturedRider(
    val id: String,
    val initials: String,
    val thumbnailUrl: String? = null,
    val backgroundHex: String? = null,
    val textHex: String? = null,
    /** Nombre completo, para lectores de pantalla. */
    val name: String = "",
)

/** Carrera prevista en el programa de un equipo o de un corredor. */
data class TeamsUpcomingRider(
    val riderId: String?,
    val firstName: String,
    val lastName: String,
    val countryCode: String?,
    val dorsal: Int?,
    val photoThumbUrl: String?,
) {
    val name: String get() = listOf(firstName, lastName).filter(String::isNotBlank).joinToString(" ")
}

data class TeamsUpcomingRace(
    override val raceId: String,
    override val nameEs: String,
    override val nameEn: String?,
    override val startDate: String,
    override val endDate: String?,
    override val format: String?,
    override val category: String?,
    override val countryCode: String?,
    override val logoUrl: String?,
    val isProvisional: Boolean = false,
    val isConfirmed: Boolean = false,
    val riders: List<TeamsUpcomingRider> = emptyList(),
) : TeamsRace {
    /** Alineación confirmada del equipo (anuncio oficial o lista definitiva). */
    val isLineupConfirmed: Boolean get() = isConfirmed || (!isProvisional && riders.isNotEmpty())
}

/**
 * Victoria de la temporada: general final, etapa o prueba de un día. Una
 * contrarreloj por equipos llega sin corredor.
 */
data class TeamsWin(
    override val raceId: String,
    override val nameEs: String,
    override val nameEn: String?,
    override val startDate: String,
    override val endDate: String?,
    override val format: String?,
    override val category: String?,
    override val countryCode: String?,
    override val logoUrl: String?,
    /** gc, stage u one_day. */
    val kind: String,
    /** Día de la victoria. */
    val date: String,
    /** Número de etapa; 0 = prólogo. */
    val stage: Int?,
    /** «A» o «B» en los dobles sectores. */
    val suffix: String?,
    val timeTrial: String?,
    val riderName: String?,
    val riderLastName: String?,
) : TeamsRace

/** Prueba disputada por un equipo: su mejor corredor en la clasificación final. */
data class TeamsTeamResult(
    override val raceId: String,
    override val nameEs: String,
    override val nameEn: String?,
    override val startDate: String,
    override val endDate: String?,
    override val format: String?,
    override val category: String?,
    override val countryCode: String?,
    override val logoUrl: String?,
    val position: Int?,
    val riderName: String?,
    val riderLastName: String?,
    val riderId: String?,
    val season: Int,
) : TeamsRace

/**
 * Resultado de un corredor en una carrera. En una vuelta, [position] es la
 * general final y [rows] lleva las clasificaciones finales y las etapas, de la
 * última a la primera.
 */
data class TeamsRiderResult(
    override val raceId: String,
    override val nameEs: String,
    override val nameEn: String?,
    override val startDate: String,
    override val endDate: String?,
    override val format: String?,
    override val category: String?,
    override val countryCode: String?,
    override val logoUrl: String?,
    val gender: String?,
    val position: Int?,
    /** DNF, DNS, OTL o DSQ: el puesto se muestra como «ABN». */
    val irm: String?,
    /** Puntos UCI de la general final o de la clásica. */
    val points: Double?,
    /** "itt", "ttt" o "chrono_climb" en una contrarreloj de un día. */
    val timeTrial: String?,
    val jersey: RaceJerseyRow?,
    val rows: List<TeamsRiderResultRow>,
    val season: Int,
    /** Días de carrera (uno por clásica, uno por etapa sin DNS). */
    val raceDays: Int,
    /** Puntos UCI de la prueba: general o clásica, clasificaciones y etapas con lideratos. */
    val totalPoints: Double,
) : TeamsRace

/** Fila bajo una vuelta: clasificación final o etapa. */
data class TeamsRiderResultRow(
    val isStage: Boolean,
    /** points, kom o youth (solo clasificaciones). */
    val classKind: String? = null,
    /** Número de etapa; 0 = prólogo. */
    val stage: Int? = null,
    val date: String? = null,
    val timeTrial: String? = null,
    val routeEs: String? = null,
    val routeEn: String? = null,
    val jersey: RaceJerseyRow? = null,
    val position: Int? = null,
    val irm: String? = null,
    /** Puntos UCI de la etapa, sin el liderato. */
    val stagePoints: Double? = null,
    /** Puntos UCI del liderato de la general ese día. */
    val leaderPoints: Double? = null,
    /** Puesto en la general tras la etapa (nulo en la última). */
    val gcAfter: Int? = null,
    /** Puntos UCI de la fila: etapa + liderato, o los de la clasificación. */
    val points: Double? = null,
) {
    val route: String?
        get() = if (LocaleHolder.shouldShowEnglishContent) routeEn?.takeIf { it.isNotBlank() } ?: routeEs else routeEs
}

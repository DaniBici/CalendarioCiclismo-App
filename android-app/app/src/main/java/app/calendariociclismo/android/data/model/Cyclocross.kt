package app.calendariociclismo.android.data.model

import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement

@Serializable
data class CxTournament(
    val id: String,
    val name: String,
    val nameEn: String? = null,
    val slug: String,
    val colorHex: String? = null,
    val logoUrl: String? = null,
    val pointsScheme: JsonObject? = null,
    val seasonKey: String? = null,
)

@Serializable
data class CxStandingState(
    val category: String,
    val status: String,
    val roundIds: List<String> = emptyList(),
    /** Desglose por ronda de la general calculada; ausente en cachés antiguas. */
    @Serializable(with = CxBreakdownListSerializer::class) val breakdown: List<CxBreakdownEntry> = emptyList(),
)

@Serializable
data class CxBreakdownEntry(val globalRiderId: String, val eligible: Boolean? = null, val rounds: List<CxBreakdownRound> = emptyList())

@Serializable
data class CxBreakdownRound(
    val raceId: String,
    /** La base de datos lo publica como texto ("40") o como número. */
    @Serializable(with = CxLenientNumberSerializer::class) val points: Double? = null,
    val retained: Boolean? = null,
    val missing: Boolean? = null,
    val sourceRank: Int? = null,
)

/** Número tolerante: acepta número o texto JSON; lo no numérico queda en null. */
object CxLenientNumberSerializer : KSerializer<Double?> {
    override val descriptor: SerialDescriptor = JsonPrimitive.serializer().descriptor
    override fun deserialize(decoder: Decoder): Double? {
        val element = (decoder as? JsonDecoder)?.decodeJsonElement() ?: return decoder.decodeDouble()
        return (element as? JsonPrimitive)?.takeUnless { it is JsonNull }?.content?.trim()?.toDoubleOrNull()?.takeIf { it.isFinite() }
    }
    override fun serialize(encoder: Encoder, value: Double?) {
        JsonPrimitive.serializer().serialize(encoder, if (value == null) JsonNull else JsonPrimitive(value))
    }
}

/** Entero largo tolerante: acepta número o texto JSON; lo no numérico queda en null. */
object CxLenientLongSerializer : KSerializer<Long?> {
    override val descriptor: SerialDescriptor = JsonPrimitive.serializer().descriptor
    override fun deserialize(decoder: Decoder): Long? {
        val element = (decoder as? JsonDecoder)?.decodeJsonElement() ?: return decoder.decodeLong()
        return (element as? JsonPrimitive)?.takeUnless { it is JsonNull }?.content?.trim()?.toLongOrNull()
    }
    override fun serialize(encoder: Encoder, value: Long?) {
        JsonPrimitive.serializer().serialize(encoder, if (value == null) JsonNull else JsonPrimitive(value))
    }
}

/** Lista de desglose tolerante: un valor que no sea lista queda vacío y las
 *  entradas mal formadas se descartan sin invalidar el estado. */
object CxBreakdownListSerializer : KSerializer<List<CxBreakdownEntry>> {
    private val list = ListSerializer(CxBreakdownEntry.serializer())
    private val lenient = Json { ignoreUnknownKeys = true }
    override val descriptor: SerialDescriptor = list.descriptor
    override fun deserialize(decoder: Decoder): List<CxBreakdownEntry> {
        val element = (decoder as? JsonDecoder)?.decodeJsonElement() ?: return list.deserialize(decoder)
        return (element as? JsonArray)?.mapNotNull { entry ->
            runCatching { lenient.decodeFromJsonElement<CxBreakdownEntry>(entry) }.getOrNull()
        } ?: emptyList()
    }
    override fun serialize(encoder: Encoder, value: List<CxBreakdownEntry>) = list.serialize(encoder, value)
}

/** Fila mínima para leer las rondas externas (`extras.externalRounds`) de cada torneo. */
@Serializable
data class CxTournamentSchemeRow(val id: String, val pointsScheme: JsonObject? = null)

/** Fila mínima para numerar las rondas de un torneo; espejo del select ligero web. */
@Serializable
data class CxRoundEntry(val dateKey: String? = null, val startTimeUtc: String? = null)

@Serializable
data class CxRoundRow(
    val id: String,
    val tournamentId: String? = null,
    val dateKey: String,
    val seasonKey: String? = null,
    @SerialName("cx_race_categories") val categories: List<CxRoundEntry> = emptyList(),
    val isCancelled: Boolean = false,
)

/** Número de prueba de una carrera dentro de su torneo (1-indexado). */
data class CxRound(val n: Int, val total: Int)

/** Evidencia mínima de resultados de una categoría CX (JSONB `resultsEvidence`).
 *  `partial == true` marca una clasificación live de meta todavía en curso. */
@Serializable
data class CxResultsEvidence(
    val partial: Boolean? = null,
    val inputSource: String? = null,
)

@Serializable
data class CxCategory(
    val category: String,
    val startTimeUtc: String? = null,
    val dateKey: String? = null,
    val sortOrder: Int = 0,
    val isCancelled: Boolean = false,
    val resultsStatus: String = "pending",
    val resultsEvidence: CxResultsEvidence? = null,
    val winnerName: String? = null,
    /** Empate en la primera plaza: `winnerName` lleva los nombres unidos por « / ». */
    val winnerTie: String? = null,
    val durationFormat: String? = null,
    val durationRuleVersion: String? = null,
    val durationMinutes: Int? = null,
    val durationRuleSourceUrl: String? = null,
    val startlistImportedAt: String? = null,
    /** Filas rank 1 de cx_results de la categoría, solo en la consulta por
     *  meses (Últimos resultados). Null en el resto y en cachés anteriores. */
    @SerialName("cx_results") val winnerResults: List<CxWinnerResult>? = null,
) {
    /** Equipo del ganador: el de la fila rank 1 del ganador publicado o, sin
     *  ella, el de la primera con equipo. Espejo de `resolveCxWinnerTeams` web. */
    val winnerTeam: String?
        get() {
            if (winnerTie != null) return null
            val rows = winnerResults.orEmpty().filter { !it.teamName.isNullOrBlank() }
            return (rows.firstOrNull { it.riderDisplay == winnerName } ?: rows.firstOrNull())?.teamName?.trim()
        }

    /** País del ganador (ISO-2) desde la fila rank 1 de cx_results. */
    val winnerCountryCode: String?
        get() {
            if (winnerTie != null) return null
            val rows = winnerResults.orEmpty().filter { !it.isoCode2.isNullOrBlank() }
            return (rows.firstOrNull { it.riderDisplay == winnerName } ?: rows.firstOrNull())?.isoCode2?.trim()
        }
}

/** Fila rank 1 de cx_results embebida en su categoría: ganador, equipo y país. */
@Serializable
data class CxWinnerResult(
    val riderDisplay: String? = null,
    val teamName: String? = null,
    val isoCode2: String? = null,
)

/** Documento de carrera CX (Libro de Ruta / Mapa); espejo de `assets` con cxRaceId. */
@Serializable
data class CxAsset(
    val id: String? = null,
    val type: String? = null,
    val url: String? = null,
)

@Serializable
data class CxRace(
    val id: String,
    val name: String,
    val nameEn: String? = null,
    val slug: String,
    val slugEn: String? = null,
    val seasonKey: String,
    val dateKey: String,
    val endDateKey: String? = null,
    @SerialName("class") val raceClass: String,
    val countryCode: String? = null,
    val venue: String? = null,
    /** Sede en inglés (Amberes → Antwerpen); null si coincide con [venue] y en
     *  cachés anteriores. Se muestra con [app.calendariociclismo.android.util.CxPresentation.venue]. */
    val venueEn: String? = null,
    val tournamentId: String? = null,
    val colorHex: String? = null,
    val logoUrl: String? = null,
    val websiteUrl: String? = null,
    val timezone: String? = null,
    val isCancelled: Boolean = false,
    /** Estado de TV de la prueba (`confirmed_time`, `confirmed_notime`,
     *  `pending`, `none`, `unavailable_es`), semántica de `race_days`; null
     *  sin información o en cachés anteriores a la columna. */
    val tvStatus: String? = null,
    val assets: List<CxAsset> = emptyList(),
    @SerialName("cx_tournaments") val tournament: CxTournament? = null,
    @SerialName("cx_race_categories") val categories: List<CxCategory> = emptyList(),
    /** Emisiones de la prueba en la consulta de la agenda (badge de TV de la
     *  tarjeta); la ficha las lee aparte en [CxDetail.broadcasts]. */
    @SerialName("cx_broadcasts") val broadcasts: List<CxBroadcast> = emptyList(),
    /** Vídeos de la prueba en la consulta de la agenda (badge de resumen de la
     *  tarjeta); la ficha los lee aparte en [CxDetail.videos]. */
    @SerialName("cx_videos") val videos: List<CxVideo> = emptyList(),
)

@Serializable
data class CxStartlistRider(
    val id: String,
    val raceId: String,
    val category: String,
    val bib: String? = null,
    val firstName: String,
    val lastName: String,
    val countryCode: String? = null,
    val teamId: String? = null,
    val globalRiderId: String? = null,
    val sortOrder: Int = 0,
)

@Serializable
data class CxTeam(
    val id: String,
    val name: String,
    val uciCode: String,
    val colorHex: String,
    val countryCode: String? = null,
    // Identidad cromática alineada con carretera (teams). Defaults = paleta
    // neutra de la base de datos: sin colores curados no se dibuja el cuadrado.
    val headerBg: String = "#1f2937",
    val headerText: String = "#ffffff",
    val badgeTorsoCenter: String = "#ffffff",
    val badgeTorsoSides: String = "#000000",
    val badgeInnerCircle: String? = null,
    val badgeShorts: String = "#000000",
    val nameAliases: List<String>? = null,
) {
    /** Equipo en el modelo de carretera: resultados, generales y dorsales CX
     *  usan `findMatchingTeam`, `hasVisibleBadge` y `TeamColorBands` de ruta. */
    val roadTeam: Team
        get() = Team(
            id = id, name = name,
            badgeTorsoCenter = badgeTorsoCenter, badgeTorsoSides = badgeTorsoSides, badgeShorts = badgeShorts,
            badgeInnerCircle = badgeInnerCircle, headerBg = headerBg, headerText = headerText,
            nameAliases = nameAliases?.joinToString("\n"),
        )

    /** El cuadrado solo se muestra con colores curados del equipo (regla de carretera). */
    val hasVisibleBadge: Boolean get() = roadTeam.hasVisibleBadge
}

@Serializable
data class CxResult(
    val id: Long,
    val raceId: String,
    val category: String,
    val rank: Int? = null,
    val rankText: String? = null,
    val bib: String? = null,
    val riderDisplay: String,
    val teamName: String? = null,
    val isoCode2: String? = null,
    val timeText: String? = null,
    val gapText: String? = null,
    val points: Double? = null,
    val bonusPoints: Double? = null,
    val timeSeconds: Long? = null,
    val bonusSeconds: Int? = null,
    val irm: String? = null,
    val rankTie: String? = null,
    val globalRiderId: String? = null,
    val sortOrder: Int = 0,
)

@Serializable
data class CxStanding(
    val id: String,
    val tournamentId: String,
    val seasonKey: String,
    val category: String,
    val rank: Int,
    val riderDisplay: String,
    val teamName: String? = null,
    val isoCode2: String? = null,
    val points: Double? = null,
    val timeSeconds: Long? = null,
    val globalRiderId: String? = null,
)

/** Fila de una instantánea de general por prueba (`cx_race_standings.rows`). */
@Serializable
data class CxRaceStandingRow(
    val rank: Int,
    val riderDisplay: String,
    val teamName: String? = null,
    val isoCode2: String? = null,
    @Serializable(with = CxLenientNumberSerializer::class) val points: Double? = null,
    @Serializable(with = CxLenientLongSerializer::class) val timeSeconds: Long? = null,
    val globalRiderId: String? = null,
)

/** Instantánea de la general de un torneo al término de una prueba (`cx_race_standings`). */
@Serializable
data class CxRaceStandingSnapshot(
    val tournamentId: String,
    val seasonKey: String,
    val raceId: String,
    val category: String,
    val status: String,
    val roundIds: List<String> = emptyList(),
    val rows: List<CxRaceStandingRow> = emptyList(),
    @Serializable(with = CxBreakdownListSerializer::class) val breakdown: List<CxBreakdownEntry> = emptyList(),
) {
    fun toState(): CxStandingState = CxStandingState(
        category = category,
        status = status,
        roundIds = roundIds,
        breakdown = breakdown,
    )

    fun toStandings(): List<CxStanding> = rows.mapIndexed { index, row ->
        CxStanding(
            id = "$tournamentId:$raceId:$category:${row.globalRiderId ?: index}",
            tournamentId = tournamentId,
            seasonKey = seasonKey,
            category = category,
            rank = row.rank,
            riderDisplay = row.riderDisplay,
            teamName = row.teamName,
            isoCode2 = row.isoCode2,
            points = row.points,
            timeSeconds = row.timeSeconds,
            globalRiderId = row.globalRiderId,
        )
    }
}

@Serializable
data class CxBroadcast(
    val id: String,
    val raceId: String,
    val category: String? = null,
    val channel: String? = null,
    val startTimeUtc: String? = null,
    val url: String? = null,
    val note: String? = null,
    val country: String? = null,
    val sortOrder: Int = 0,
    val showInRevive: Boolean = false,
    val isSporza: Boolean = false,
    /** Inserción permitida según oEmbed; null sin verificar. */
    val embeddable: Boolean? = null,
)

@Serializable
data class CxVideo(
    val id: String,
    val raceId: String,
    val category: String? = null,
    val title: String,
    val titleEn: String? = null,
    val url: String,
    val sortOrder: Int = 0,
    /** Emisor del vídeo (canal de YouTube, cadena); null sin identificar. */
    val channel: String? = null,
)

@Serializable
data class CxDetail(
    val race: CxRace,
    val startlist: List<CxStartlistRider> = emptyList(),
    val results: List<CxResult> = emptyList(),
    val broadcasts: List<CxBroadcast> = emptyList(),
    val videos: List<CxVideo> = emptyList(),
    val teams: List<CxTeam> = emptyList(),
    val standings: List<CxStanding> = emptyList(),
    val standingsState: List<CxStandingState> = emptyList(),
    val assets: List<CxAsset> = emptyList(),
)

/** Clasificaciones generales de un torneo y lo necesario para pintarlas:
 *  catálogo de equipos y carreras de sus rondas (nombre y enlace de columna). */
data class CxTournamentGeneral(
    val tournament: CxTournament?,
    val states: List<CxStandingState>,
    val standings: List<CxStanding>,
    val teams: List<CxTeam>,
    val races: List<CxRace>,
)

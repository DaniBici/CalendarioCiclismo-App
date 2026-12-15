package app.calendariociclismo.android.ui.stage

import app.calendariociclismo.android.ui.components.CompetitionLinkAction
import app.calendariociclismo.android.ui.components.MetaText
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.mutableIntStateOf
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.util.GuideRow
import androidx.compose.foundation.layout.heightIn
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.foundation.layout.statusBarsPadding
import app.calendariociclismo.android.ui.components.DetailTopBar
import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.ElevationPoint
import app.calendariociclismo.android.data.model.ElevationProfile
import app.calendariociclismo.android.data.model.ProfileSummit
import app.calendariociclismo.android.ui.components.adjustedMiniProfileColor
import app.calendariociclismo.android.data.model.ProfileWaypoint
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.core.content.res.ResourcesCompat
import app.calendariociclismo.android.ui.theme.colorFromHex
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.ProfileSegment
import kotlin.math.abs
import kotlin.math.roundToInt

// ─── Colores ──────────────────────────────────────────────────────

private val ColorSplit = Color(0xFF00838F)
private val ColorCobblestone = Color(0xFF8C8C8C)
private val ColorSterrato = Color(0xFFC4975A)

private fun waypointColor(type: String, theme: ProfileThemeColors): Color = when (type) {
    "bonus_sprint" -> theme.bonus
    "intermediate_sprint" -> theme.sprint
    "intermediate_split" -> ColorSplit
    "cobblestone" -> ColorCobblestone
    "sterrato" -> ColorSterrato
    else -> Color.Gray
}

private fun waypointLetter(type: String): String = when (type) {
    "bonus_sprint" -> "B"
    "intermediate_sprint" -> "S"
    "intermediate_split" -> "P"
    "cobblestone" -> "P"
    "sterrato" -> "S"
    else -> "?"
}

private fun summitLetter(category: String?): String = when (category) {
    "HC" -> "HC"
    "1" -> "1"
    "2" -> "2"
    "3" -> "3"
    "4" -> "4"
    "M" -> "M"
    else -> "C"
}

private fun waypointDisplayName(waypoint: ProfileWaypoint): String {
    val explicit = waypoint.name?.trim().orEmpty()
    if (explicit.isNotEmpty()) return explicit
    return when (waypoint.type) {
        "bonus_sprint" -> LocaleHolder.t("Bonificación", "Bonus sprint")
        "intermediate_sprint" -> LocaleHolder.t("Sprint intermedio", "Intermediate sprint")
        "intermediate_split" -> LocaleHolder.t("Punto intermedio", "Intermediate point")
        "cobblestone" -> LocaleHolder.t("Pavé", "Cobbles")
        "sterrato" -> LocaleHolder.t("Sterrato", "Gravel")
        else -> waypoint.type
    }
}

// ─── Screen ───────────────────────────────────────────────────────

@Composable
fun ElevationProfileScreen(rdId: String, navController: NavHostController) {
    val app = rememberApp()
    var raceDay by remember { mutableStateOf<RaceDay?>(null) }
    var race by remember { mutableStateOf<Race?>(null) }
    var loading by remember { mutableStateOf(true) }
    // Datos de la jornada para la cabecera con su tira de documentación.
    var stageHeader by remember { mutableStateOf<StageData?>(null) }
    var offlineAlert by remember { mutableStateOf<OfflineAccessAlert?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(rdId) {
        val rd = app.database.raceDaysDao().getById(rdId)?.toModel()
        raceDay = rd
        race = rd?.raceId?.let { app.database.racesDao().getById(it)?.toModel() }
        loading = false
        stageHeader = loadStageHeaderData(app, rdId, rd?.raceId)
    }

    // Analytics: paridad con stage_detail (race_day_id + stage_name + race_name)
    // para sumar en "etapas más vistas". `race` se resuelve en el mismo
    // LaunchedEffect que raceDay → reaccionar a ambos para no perder race_name.
    LaunchedEffect(raceDay, race) {
        val rd = raceDay ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "elevation_profile",
            android.os.Bundle().apply {
                putString("race_day_id", rdId)
                putString("stage_name", rd.stageLabel)
                race?.let { putString("race_name", it.name) }
            },
        )
    }

    // Fila superior con la flecha y el título, como la barra de iOS; debajo,
    // los datos generales de la etapa (StageInfoHeaderCard).
    Scaffold(
        topBar = {
            DetailTopBar(
                onBack = { navController.popBackStack() },
                title = Routes.jornadaTitle(race?.localizedName, raceDay) ?: LocaleHolder.t("Perfil", "Profile"),
                modifier = Modifier.statusBarsPadding(),
            ) {
                race?.takeIf { it.isStageRace }?.let { stageRace ->
                    CompetitionLinkAction(LocaleHolder.t("Ver todas las etapas de " + stageRace.localizedName, "View all stages of " + stageRace.localizedName)) {
                        navController.navigate(Routes.race(stageRace.id))
                    }
                }
            }
        },
    ) { padding ->
        when {
            loading -> Box(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentAlignment = Alignment.Center,
            ) { CircularProgressIndicator() }

            raceDay?.hasElevationProfile != true -> Box(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = stringResource(R.string.profile_unavailable),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            else -> {
                val rd = raceDay!!
                val profile = rd.elevationProfile!!
                val summits = rd.profileSummits.orEmpty()
                val waypoints = rd.profileWaypoints.orEmpty()

                ElevationProfileContent(
                    raceDay = rd,
                    race = race,
                    stageHeader = stageHeader,
                    navController = navController,
                    onOfflineAlert = { offlineAlert = it },
                    profile = profile,
                    summits = summits,
                    waypoints = waypoints,
                    // Solo carreras por etapas enlazan a competición ("ver todas
                    // las etapas"); una de un día no tiene lista de etapas, así que
                    // su cabecera no es tappable (paridad con iOS y la jornada).
                    onRaceTap = race?.takeIf { it.isStageRace }?.id
                        ?.let { id -> { navController.navigate(Routes.race(id)) } },
                    modifier = Modifier.padding(padding),
                )
            }
        }
    }
    offlineAlert?.let { alert ->
        OfflineAccessDialog(
            alert = alert,
            onDismiss = { offlineAlert = null },
            onEnableOffline = {
                offlineAlert = null
                scope.launch { app.offlineManager.enable() }
            },
        )
    }
}

// ─── Content ──────────────────────────────────────────────────────

@Composable
private fun ElevationProfileContent(
    raceDay: RaceDay,
    race: Race?,
    stageHeader: StageData?,
    navController: NavHostController,
    onOfflineAlert: (OfflineAccessAlert) -> Unit,
    profile: ElevationProfile,
    summits: List<ProfileSummit>,
    waypoints: List<ProfileWaypoint>,
    onRaceTap: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val otherWaypoints = waypoints.filter { it.type != "town" }
    val themeName = ProfileThemes.name(race?.slug, raceDay.slug)

    val selection = remember(raceDay.id) { ProfileSelection() }
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val keyPoints = remember(raceDay) { keyPointsFor(raceDay) }
    val openClimb: (Int) -> Unit = { index -> navController.navigate(Routes.climb(raceDay.id, index)) }
    // Una cima con pie abre su ficha. Cualquier otro punto clave marca su
    // tramo; pulsarlo de nuevo lo retira. Como en la ficha de jornada.
    val onKeyRowTap: (GuideRow, String) -> Unit = tap@{ row, label ->
        climbIndexForKeyRow(raceDay, row)?.let { openClimb(it); return@tap }
        val wasMarked = selection.isMarked(row.km)
        selection.clearAll()
        if (!wasMarked) {
            selection.official = false
            val footKm = keyPoints?.footBySummitKm?.get(row.km)
            if (footKm != null) selection.measure(footKm, row.km, label)
            else selection.pinnedKm = row.km
            selection.markedRowKm = row.km
        }
    }

    BoxWithConstraints(modifier.fillMaxSize()) {
        // Pantalla ancha (tablets), como `perfil.html`: perfil en la columna
        // principal y Puntos clave en una lateral de 330 dp que no supera su
        // alto; en una columna, Puertos y Otros puntos bajo el perfil.
        val sideLayout = keyPoints != null &&
            AdaptiveLayoutPolicy.usesWideDetail(maxWidth.value, adaptiveInfo)
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Datos generales de la etapa por encima del perfil: el mismo bloque
            // que en la jornada aparece encima de la documentación. La flecha
            // integrada vuelve a la jornada.
            item {
                // Con la jornada cargada, la tira de documentación de la web
                // (sin el acceso al perfil y con el de vuelta a la jornada).
                if (stageHeader != null) {
                    StageHeader(
                        data = stageHeader,
                        navController = navController,
                        onOfflineAlert = onOfflineAlert,
                        headerContext = StageHeaderContext.PROFILE,
                    )
                } else {
                    StageInfoHeaderCard(
                        raceDay = raceDay,
                        race = race,
                        onBack = null,
                        onRaceTap = onRaceTap,
                    )
                }
            }
            if (sideLayout && keyPoints != null) {
                item {
                    var profileHeightPx by remember { mutableIntStateOf(0) }
                    val density = LocalDensity.current
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(adaptiveInfo.paneSpacing),
                        verticalAlignment = Alignment.Top,
                    ) {
                        StageProfileSection(
                            raceDay = raceDay,
                            race = race,
                            officialProfile = null,
                            onOfficialProfileTap = {},
                            selection = selection,
                            onOpenClimb = openClimb,
                            modifier = Modifier.weight(1f).onSizeChanged { profileHeightPx = it.height },
                        )
                        KeyPointsPanel(
                            raceDay = raceDay,
                            data = keyPoints,
                            selection = selection,
                            interactive = true,
                            onRowTap = onKeyRowTap,
                            scrollable = profileHeightPx > 0,
                            modifier = Modifier.width(StageSideColumnWidth).then(
                                if (profileHeightPx > 0) {
                                    Modifier.heightIn(max = with(density) { profileHeightPx.toDp() })
                                } else Modifier
                            ),
                        )
                    }
                }
            } else {
                item {
                    StageProfileSection(
                        raceDay = raceDay,
                        race = race,
                        officialProfile = null,
                        onOfficialProfileTap = {},
                        selection = selection,
                        onOpenClimb = openClimb,
                    )
                }
                if (summits.isNotEmpty()) {
                    item { SummitsSection(summits, profile.distance, profile.points, ProfileThemes.colors(themeName)) }
                }
                if (otherWaypoints.isNotEmpty()) {
                    item { WaypointsSection(otherWaypoints, profile.distance, ProfileThemes.colors(themeName)) }
                }
            }
        }
    }
}

// ─── Formato ──────────────────────────────────────────────────────

private fun formatAlt(meters: Int): String {
    return if (meters >= 1000) {
        val thousands = meters / 1000
        val hundreds = meters % 1000
        // Separador de miles según el idioma de contenido (EN→coma, ES→punto),
        // no el locale del dispositivo — igual que el desnivel y el kilometraje.
        val sep = if (LocaleHolder.shouldShowEnglishContent) ',' else '.'
        "${thousands}${sep}${"%03d".format(hundreds)} m"
    } else {
        "$meters m"
    }
}

private fun formatDistance(km: Double): String {
    if (km % 1.0 == 0.0) return "%.0f km".format(km)
    // Separador decimal según el idioma de contenido (EN→punto, ES→coma), no el
    // locale del dispositivo.
    val raw = String.format(java.util.Locale.US, "%.1f", km)
    val str = if (LocaleHolder.shouldShowEnglishContent) raw else raw.replace('.', ',')
    return "$str km"
}

// ─── Chart ────────────────────────────────────────────────────────

/** Umbral del arrastre horizontal que mide un tramo (6 px en la web). */
private val SegmentDragThreshold = 6.dp

/**
 * Perfil interactivo con la estética de gran vuelta (`ProfileProLayout`,
 * `ProfileProDraw`). Gestos (espejo de `js/stage/profile.js`):
 * - arrastrar en horizontal mide un tramo; el desplazamiento vertical de la
 *   página sigue funcionando porque el arrastre solo se reconoce cuando el
 *   movimiento es predominantemente horizontal más allá de 6 dp;
 * - un toque sobre el marcador o el rótulo de un puerto con pie abre su ficha;
 * - cualquier otro toque sin arrastre fija un punto;
 * - con ratón, el puntero recorre el perfil sin fijar el punto.
 *
 * El tramo conserva el color del perfil y el resto se vela con el color de
 * la tarjeta. La lectura vive en la cabecera del panel ([ProfileReadout]).
 */
@Composable
internal fun ElevationChart(
    profile: ElevationProfile,
    summits: List<ProfileSummit>,
    waypoints: List<ProfileWaypoint>,
    race: Race? = null,
    selection: ProfileSelection = remember { ProfileSelection() },
    modifier: Modifier = Modifier,
    themeName: String = ProfileThemes.DEFAULT,
    startLocation: String = "",
    finishLocation: String = "",
    onClimbTap: ((Int) -> Unit)? = null,
) {
    if (profile.points.size < 2) return
    val density = LocalDensity.current.density
    val context = LocalContext.current
    val scheme = MaterialTheme.colorScheme
    val dark = scheme.surface.luminance() < 0.5f
    val english = LocaleHolder.shouldShowEnglishContent
    val (silhouette, tone) = remember(race?.colorHex, dark, scheme.onSurfaceVariant, scheme.surface) {
        silhouetteColors(race?.colorHex, dark, scheme.onSurfaceVariant, scheme.surface)
    }
    val style = ProStyle(
        text = scheme.onSurface,
        muted = scheme.onSurfaceVariant,
        card = scheme.surface,
        border = scheme.outlineVariant,
        accentText = scheme.accentText,
        silhouette = silhouette,
        tone = tone,
        theme = ProfileThemes.colors(themeName),
    )
    val paints = remember(context) {
        ProPaints(
            regular = ResourcesCompat.getFont(context, R.font.cronometro_sans_regular) ?: Typeface.DEFAULT,
            bold = ResourcesCompat.getFont(context, R.font.cronometro_sans_bold) ?: Typeface.DEFAULT_BOLD,
        )
    }
    val veilColor = scheme.surface.copy(alpha = 0.72f)
    val accentColor = scheme.primary

    BoxWithConstraints(modifier) {
        val widthDp = maxWidth.value
        val heightDp = maxHeight.value
        val layout = remember(profile, summits, waypoints, widthDp, heightDp, english, startLocation, finishLocation, paints) {
            val ruler = Paint(Paint.ANTI_ALIAS_FLAG)
            ProLayout.build(
                profile, summits, waypoints, widthDp, heightDp, startLocation, finishLocation, english,
                measure = { text, bold, size ->
                    ruler.typeface = if (bold) paints.bold else paints.regular
                    ruler.textSize = size
                    ruler.measureText(text)
                },
            )
        } ?: return@BoxWithConstraints
        val distance = layout.xMax
        val points = profile.points

        val accessibilityKm = selection.pointKm ?: 0.0
        val accessibilityState = "${ProfileSegment.formatKm(accessibilityKm)} km, " +
            "${ProfileSegment.formatMeters(ProfileSegment.interpolateAlt(points, accessibilityKm))} m"
        val climbActions = layout.annotations
            .flatMap { it.markers }
            .mapNotNull { m ->
                val index = m.item.summitIndex ?: return@mapNotNull null
                if (m.item.stats == null || onClimbTap == null) return@mapNotNull null
                val name = m.item.name.ifEmpty { LocaleHolder.t("Puerto", "Climb") }
                CustomAccessibilityAction(LocaleHolder.t("Abrir $name", "Open $name")) { onClimbTap(index); true }
            }
        Box(
            modifier = Modifier.fillMaxSize().semantics(mergeDescendants = true) {
                contentDescription = LocaleHolder.t(
                    "Consultar distancia y altitud del recorrido",
                    "Explore route distance and altitude",
                )
                stateDescription = accessibilityState
                progressBarRangeInfo = ProgressBarRangeInfo(
                    current = accessibilityKm.toFloat(),
                    range = 0f..distance.toFloat(),
                    steps = 0,
                )
                setProgress { target ->
                    selection.pin(target.toDouble().coerceIn(0.0, distance))
                    true
                }
                customActions = climbActions
            },
        ) {
            Canvas(
                modifier = Modifier
                    .fillMaxSize()
                    .pointerInput(layout, selection, onClimbTap) {
                        val slop = SegmentDragThreshold.toPx()
                        awaitEachGesture {
                            val down = awaitFirstDown(requireUnconsumed = false)
                            val startX = down.position.x
                            val startY = down.position.y
                            val startKm = layout.kmAt(startX / density)
                            var dragging = false
                            var released = false
                            while (true) {
                                val event = awaitPointerEvent()
                                val change = event.changes.firstOrNull { it.id == down.id } ?: break
                                if (!change.pressed) {
                                    released = true
                                    break
                                }
                                if (!dragging) {
                                    // El contenedor ya desplaza la página: el gesto es suyo.
                                    if (change.isConsumed) break
                                    val dx = change.position.x - startX
                                    val dy = change.position.y - startY
                                    if (abs(dx) > slop && abs(dx) > abs(dy)) {
                                        dragging = true
                                    } else if (abs(dy) > slop) {
                                        break
                                    }
                                }
                                if (dragging) {
                                    change.consume()
                                    val km = layout.kmAt(change.position.x / density)
                                    if (km != startKm) selection.measure(startKm, km)
                                }
                            }
                            if (released && !dragging) {
                                val climb = if (onClimbTap != null) layout.climbAt(startX / density, startY / density) else null
                                if (climb != null) onClimbTap?.invoke(climb) else selection.pin(startKm)
                            }
                        }
                    }
                    .pointerInput(layout, selection) {
                        // Ratón: el puntero recorre el perfil; al salir queda el
                        // punto fijado o el tramo medido.
                        awaitPointerEventScope {
                            while (true) {
                                val event = awaitPointerEvent()
                                val change = event.changes.firstOrNull() ?: continue
                                if (change.type != PointerType.Mouse || change.pressed) continue
                                when (event.type) {
                                    PointerEventType.Enter, PointerEventType.Move ->
                                        if (selection.range == null) selection.hoverKm = layout.kmAt(change.position.x / density)
                                    PointerEventType.Exit -> selection.hoverKm = null
                                    else -> Unit
                                }
                            }
                        }
                    },
            ) {
                drawProfilePro(
                    layout = layout,
                    style = style,
                    paints = paints,
                    density = density,
                    range = selection.range?.let { it.a to it.b },
                    pointKm = selection.pointKm,
                    accent = accentColor,
                    veil = veilColor,
                )
            }
        }
    }
}

/**
 * Lectura del perfil en una sola línea de altura fija, dentro de la cabecera
 * del panel: vacía sin selección; «88,2 km · 939 m» con un punto; nombre del
 * puerto o «Tramo», distancia, desnivel positivo y negativo, pendiente media y
 * «Quitar» con un tramo.
 */
@Composable
internal fun ProfileReadout(
    profile: ElevationProfile,
    selection: ProfileSelection,
    modifier: Modifier = Modifier,
    visible: Boolean = true,
    alignEnd: Boolean = true,
) {
    val points = profile.points
    val distance = profile.distance.takeIf { it > 0 } ?: points.lastOrNull()?.km ?: 0.0
    val interpolate: (Double) -> Double = { km -> ProfileSegment.interpolateAlt(points, km) }
    val range = selection.range
    val stats = range?.let {
        ProfileSegment.stats(points, it.a.coerceIn(0.0, distance), it.b.coerceIn(0.0, distance), interpolate)
    }
    val pointKm = selection.pointKm
    val textStyle = CCText.S13.copy(fontFeatureSettings = "tnum")
    Row(
        modifier = modifier.heightIn(min = ReadoutHeight).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(10.dp, if (alignEnd) Alignment.End else Alignment.Start),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        when {
            !visible -> Unit
            range != null && stats != null -> {
                Text(
                    text = range.label ?: LocaleHolder.t("Tramo", "Section"),
                    style = textStyle,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                ReadoutFigure("${ProfileSegment.formatKm(stats.distance)} km", textStyle, bold = true)
                ReadoutFigure("+${ProfileSegment.formatMeters(stats.ascent)} m", textStyle, bold = true)
                ReadoutFigure("−${ProfileSegment.formatMeters(stats.descent)} m", textStyle, bold = false)
                ReadoutFigure("${ProfileSegment.formatGradient(stats.gradient)} %", textStyle, bold = false)
                // La lectura tiene altura fija: el botón no amplía la fila.
                CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides 0.dp) {
                    PanelTextAction(
                        label = LocaleHolder.t("Quitar", "Clear"),
                        onClick = { selection.range = null; selection.markedRowKm = null },
                        modifier = Modifier.height(ReadoutHeight),
                        contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp),
                    )
                }
            }
            pointKm != null -> {
                val km = pointKm.coerceIn(0.0, distance)
                ReadoutFigure(
                    "${ProfileSegment.formatKm(km)} km · ${ProfileSegment.formatMeters(interpolate(km))} m",
                    textStyle,
                    bold = true,
                )
            }
            else -> Unit
        }
    }
}

/** Altura fija de la lectura: aparecer o desaparecer no desplaza el perfil. */
internal val ReadoutHeight = 20.dp

@Composable
private fun ReadoutFigure(text: String, style: TextStyle, bold: Boolean) {
    MetaText(
        text = text,
        style = style,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
        color = MaterialTheme.colorScheme.onSurface,
        maxLines = 1,
        softWrap = false,
    )
}

// ─── Summits section ──────────────────────────────────────────────

@Composable
private fun SummitsSection(
    summits: List<ProfileSummit>,
    totalDistance: Double,
    profilePoints: List<ElevationPoint> = emptyList(),
    theme: ProfileThemeColors = ProfileThemes.colors(ProfileThemes.DEFAULT),
) {
    StagePanel {
        PanelHeader(title = stringResource(R.string.profile_section_summits))
        val sorted = summits.sortedBy { it.km }
        sorted.forEachIndexed { index, summit ->
            if (index > 0) PanelDivider()
            val stats = summit.climbStats(profilePoints)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                SummitBadge(category = summit.category, color = theme.cima)
                Text(
                    text = summit.name ?: stringResource(R.string.profile_climb_fallback),
                    style = CCText.S14,
                    modifier = Modifier.weight(1f),
                )
                Column(horizontalAlignment = Alignment.End) {
                    summit.km?.let { km ->
                        val remaining = totalDistance - km
                        val label = if (remaining < 0.5) stringResource(R.string.profile_summit_finish)
                                    else "${ProfileSegment.formatKm(remaining)} km"
                        Text(
                            text = label,
                            style = CCText.S13.copy(fontFeatureSettings = "tnum"),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    val detail = if (stats != null) {
                        "${ProfileSegment.formatKm(stats.lengthKm)} km · ${ProfileSegment.formatGradient(stats.avgGradient)} %"
                    } else summit.altitude?.let { formatAlt(it) }
                    detail?.let {
                        MetaText(
                            text = it,
                            style = CCText.S12,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SummitBadge(category: String?, color: Color) {
    val letter = summitLetter(category)
    Surface(
        shape = CircleShape,
        color = color,
        modifier = Modifier.size(28.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(
                text = letter,
                style = CCText.S12,
                color = Color.White,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}

// ─── Waypoints section ────────────────────────────────────────────

private val waypointTypeLabelRes = mapOf(
    "intermediate_sprint" to R.string.profile_waypoint_intermediate_sprint,
    "bonus_sprint" to R.string.profile_waypoint_bonus_sprint,
    "intermediate_split" to R.string.profile_waypoint_intermediate_split,
    "cobblestone" to R.string.profile_waypoint_cobblestone,
    "sterrato" to R.string.profile_waypoint_sterrato,
)

@Composable
private fun waypointTypeLabel(type: String): String {
    val res = waypointTypeLabelRes[type] ?: return type
    return stringResource(res)
}

@Composable
private fun WaypointsSection(
    waypoints: List<ProfileWaypoint>,
    totalDistance: Double,
    theme: ProfileThemeColors = ProfileThemes.colors(ProfileThemes.DEFAULT),
) {
    StagePanel {
        PanelHeader(title = stringResource(R.string.profile_section_other_points))
        waypoints.sortedBy { it.km }.forEachIndexed { index, wp ->
            if (index > 0) PanelDivider()
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                WaypointBadge(type = wp.type, theme = theme)
                Column(modifier = Modifier.weight(1f)) {
                    val typeLabel = waypointTypeLabel(wp.type)
                    Text(text = wp.name ?: typeLabel, style = CCText.S14)
                    if (wp.name != null) {
                        Text(
                            text = typeLabel,
                            style = CCText.S12,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    wp.km?.let { km ->
                        Text(
                            text = "${ProfileSegment.formatKm(maxOf(0.0, totalDistance - km))} km",
                            style = CCText.S13.copy(fontFeatureSettings = "tnum"),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    wp.lengthKm?.let {
                        Text(
                            text = formatDistance(it),
                            style = CCText.S12,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun WaypointBadge(type: String, theme: ProfileThemeColors) {
    if (type == "cobblestone" || type == "sterrato") {
        GuideMarker(type, null, Modifier.size(28.dp))
        return
    }
    val color = waypointColor(type, theme)
    val letter = waypointLetter(type)
    Surface(
        shape = CircleShape,
        color = color,
        modifier = Modifier.size(28.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(
                text = letter,
                style = CCText.S12,
                color = when (type) {
                    "bonus_sprint" -> theme.bonusText
                    "intermediate_sprint" -> theme.sprintText
                    else -> Color.White
                },
                fontWeight = FontWeight.Bold,
            )
        }
    }
}

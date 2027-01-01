package app.calendariociclismo.android.ui.stage

import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CompetitionLinkAction
import app.calendariociclismo.android.ui.components.MetaText
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.GuideRow
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.rememberHaptics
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
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.ElevationProfile
import app.calendariociclismo.android.data.model.ProfileSummit
import app.calendariociclismo.android.data.model.ProfileWaypoint
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.brandSoftSolid
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.core.content.res.ResourcesCompat
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.ProfileSegment
import kotlin.math.abs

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
                ElevationProfileContent(
                    raceDay = rd,
                    race = race,
                    stageHeader = stageHeader,
                    navController = navController,
                    onOfflineAlert = { offlineAlert = it },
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
    onRaceTap: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val theme = ProfileThemes.colors(ProfileThemes.name(race?.slug, raceDay.slug))
    val selection = remember(raceDay.id) { ProfileSelection() }
    val keyPoints = remember(raceDay) { keyPointsFor(raceDay) }
    val wideRows = keyPoints?.wideRows.orEmpty()
    val summaryRows = remember(raceDay, wideRows) {
        if (wideRows.isEmpty()) profileSummaryRows(raceDay) else emptyList()
    }
    val haptic = rememberHaptics()
    val openClimb: (Int) -> Unit = { index ->
        haptic(Haptics.Event.Selection)
        navController.navigate(Routes.climb(raceDay.id, index))
    }
    // Un puerto con pie abre su ficha; el resto de puntos marca su posición o
    // tramo en el perfil (y pulsarlo de nuevo lo retira).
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
            haptic(Haptics.Event.Selection)
        }
    }
    val finishLabel = raceDay.localizedFinishLocation?.takeIf { it.isNotEmpty() }
        ?: raceDay.localizedStartLocation?.takeIf { it.isNotEmpty() }
    val points = raceDay.elevationProfile?.points.orEmpty()

    BoxWithConstraints(modifier.fillMaxSize()) {
        val fontScale = LocalDensity.current.fontScale
        val contentWidthDp = (maxWidth.value - 24f).coerceAtLeast(0f)
        // Rejilla adaptable como en la web (`repeat(auto-fill, minmax(272px, 1fr))`
        // y 1 columna en móvil hasta 600 dp o con escalado de accesibilidad).
        val columns = if (maxWidth.value <= 600f || fontScale >= 1.5f) {
            1
        } else {
            maxOf(2, ((contentWidthDp + 12f) / (272f + 12f)).toInt())
        }
        val rowChunks = remember(wideRows, columns) { wideRows.chunked(columns) }
        val stackSummary = maxWidth.value < 360f || fontScale >= 1.5f

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Datos generales de la etapa por encima del perfil: el mismo bloque
            // que en la jornada aparece encima de la documentación.
            item {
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
            // Perfil a todo el ancho también en tablet (diferenciado de Jornada).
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
            if (keyPoints != null && wideRows.isNotEmpty()) {
                item {
                    PanelTitle(
                        text = LocaleHolder.t("Puntos clave", "Key points"),
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                items(rowChunks) { chunk ->
                    if (columns == 1) {
                        val row = chunk.first()
                        ProfileKeyPointCard(
                            row = row,
                            raceDay = raceDay,
                            data = keyPoints,
                            points = points,
                            finishLabel = finishLabel,
                            theme = theme,
                            marked = selection.isMarked(row.km),
                            onTap = onKeyRowTap,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Max),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            chunk.forEach { row ->
                                ProfileKeyPointCard(
                                    row = row,
                                    raceDay = raceDay,
                                    data = keyPoints,
                                    points = points,
                                    finishLabel = finishLabel,
                                    theme = theme,
                                    marked = selection.isMarked(row.km),
                                    onTap = onKeyRowTap,
                                    modifier = Modifier.weight(1f).fillMaxHeight(),
                                )
                            }
                            repeat(columns - chunk.size) {
                                Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
            } else if (summaryRows.isNotEmpty()) {
                item {
                    PanelTitle(
                        text = LocaleHolder.t("Datos del perfil", "Profile data"),
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                item {
                    if (stackSummary) {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            summaryRows.forEach { (label, value) ->
                                ProfileSummaryCard(label, value, Modifier.fillMaxWidth())
                            }
                        }
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Max),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            summaryRows.forEach { (label, value) ->
                                ProfileSummaryCard(label, value, Modifier.weight(1f).fillMaxHeight())
                            }
                        }
                    }
                }
            }
        }
    }
}

// ─── Cuadros de puntos clave y datos del perfil ──────────────────

@Composable
private fun ProfileKeyPointCard(
    row: GuideRow,
    raceDay: RaceDay,
    data: KeyPointsData,
    points: List<app.calendariociclismo.android.data.model.ElevationPoint>,
    finishLabel: String?,
    theme: ProfileThemeColors,
    marked: Boolean,
    onTap: (GuideRow, String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val label = keyRowLabel(row, finishLabel, omitSecondaryFinish = true)
    val kmText = row.kmToGo?.let { km ->
        if (row.type == "finish" || km <= 0.05) {
            LocaleHolder.t("Meta", "Finish")
        } else {
            "-${ProfileSegment.formatKm(maxOf(0.0, km))} km"
        }
    }
    val climbStats = if (row.type == "summit") {
        data.footBySummitKm[row.km]?.let { foot ->
            val stats = ProfileSegment.stats(points, foot, row.km) { km ->
                ProfileSegment.interpolateAlt(points, km)
            }
            val length = "${ProfileSegment.formatKm(row.km - foot)} km"
            if (stats != null) {
                "$length ${LocaleHolder.t("al", "at")} ${ProfileSegment.formatGradient(stats.gradient)} %"
            } else length
        }
    } else null
    val sectorStats = if (row.type == "cobblestone" || row.type == "sterrato") {
        data.sectorLengthByKm[row.km]?.let { "${ProfileSegment.formatKm(it)} km" }
    } else null
    val timeText = row.timeUtc?.takeIf { data.passageTimes }
        ?.let { DateFormatting.formatTimeLocal(it) }
        ?.let { if (row.isEstimated) "≈ $it" else it }
    val metaText = listOfNotNull(kmText, climbStats ?: sectorStats, timeText)
        .filter { it.isNotEmpty() }
        .joinToString(" · ")
    val hasClimbSheet = row.type == "summit" && climbIndexForKeyRow(raceDay, row) != null
    val scheme = MaterialTheme.colorScheme

    CCCard(
        modifier = modifier,
        containerColor = if (marked) scheme.brandSoftSolid else scheme.surface,
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .clickable(role = Role.Button) { onTap(row, label) }
                .semantics { selected = marked }
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                modifier = Modifier
                    .width(if (row.secondaryType == null) 20.dp else 37.dp)
                    .height(20.dp)
                    .clearAndSetSemantics { },
            ) {
                GuideMarker(type = row.type, category = row.category, modifier = Modifier.size(20.dp), theme = theme)
                row.secondaryType?.let { secondaryType ->
                    GuideMarker(
                        type = secondaryType,
                        category = null,
                        theme = theme,
                        modifier = Modifier
                            .offset(x = 17.dp)
                            .size(20.dp),
                    )
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                MetaText(
                    text = label,
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = if (marked) scheme.accentText else scheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (metaText.isNotEmpty()) {
                    MetaText(
                        text = metaText,
                        style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                        color = scheme.onSurfaceVariant,
                    )
                }
            }
            if (hasClimbSheet) {
                Icon(
                    imageVector = CCIcons.ChevronRight,
                    contentDescription = null,
                    tint = if (marked) scheme.accentText else scheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp),
                )
            }
        }
    }
}

@Composable
private fun ProfileSummaryCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
) {
    CCCard(modifier = modifier) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .semantics(mergeDescendants = true) {}
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = label,
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                text = value,
                style = CCText.S16.copy(fontFeatureSettings = "tnum"),
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }
    }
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
    val textStyle = CCText.S12.copy(fontFeatureSettings = "tnum")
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

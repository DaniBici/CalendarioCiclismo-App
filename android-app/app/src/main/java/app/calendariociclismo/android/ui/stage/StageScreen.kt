package app.calendariociclismo.android.ui.stage

import app.calendariociclismo.android.ui.components.CompetitionLinkAction
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import app.calendariociclismo.android.ui.theme.brandSoft
import app.calendariociclismo.android.ui.components.MetaText
import app.calendariociclismo.android.data.model.RaceDayVideo
import app.calendariociclismo.android.util.RaceWeatherDisplay
import app.calendariociclismo.android.util.RaceWeatherCache
import app.calendariociclismo.android.util.RaceWeatherLogic
import androidx.compose.ui.text.font.FontStyle
import app.calendariociclismo.android.util.StageVideoLogic
import android.content.Context
import android.content.Intent
import android.provider.CalendarContract
import android.webkit.MimeTypeMap
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.automirrored.filled.ShowChart
import androidx.compose.material.icons.automirrored.outlined.InsertDriveFile
import androidx.compose.material.icons.filled.Grain
import androidx.compose.material.icons.filled.Terrain
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Cancel
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LocalRippleConfiguration
import androidx.compose.material3.RippleConfiguration
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import kotlinx.coroutines.flow.first
import androidx.compose.runtime.withFrameNanos
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import androidx.core.net.toUri
import androidx.navigation.NavController
import app.calendariociclismo.android.CalendarioCiclismoApp
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.Asset
import app.calendariociclismo.android.data.model.Broadcast
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.ui.components.AssetChip
import app.calendariociclismo.android.ui.components.AssetActionStrip
import app.calendariociclismo.android.ui.components.CCActionButton
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CategoryBadge
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.MarkdownText
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.components.StageTypeText
import app.calendariociclismo.android.ui.components.isRedundantTimeTrialType
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.TVBadge
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.components.DetailTopBar
import androidx.compose.foundation.layout.statusBarsPadding
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.util.Constants
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.NetworkMonitor
import app.calendariociclismo.android.util.GuideRow
import app.calendariociclismo.android.util.RaceLogic
import app.calendariociclismo.android.util.CachedRacePolicy
import app.calendariociclismo.android.util.InhouseStageMap
import app.calendariociclismo.android.data.model.RaceUciStage
import app.calendariociclismo.android.util.RegionDetector
import app.calendariociclismo.android.util.openBroadcastLink
import app.calendariociclismo.android.util.openExternalLink
import app.calendariociclismo.android.util.SimplifiedGuide
import app.calendariociclismo.android.util.rememberHaptics
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.theme.stageTypeBadgeColor
import app.calendariociclismo.android.util.ProfileSegment
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.components.appendMetaSeparator
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.components.MetaSeparatorGap

/**
 * Detalle de una jornada / etapa — equivalente a `StageDetailView.swift`.
 *
 * Secciones:
 *   - Cabecera: carrera + nombre de etapa + fecha + recorrido + badges
 *   - Horario: salida neutralizada + meta estimada
 *   - Retransmisión: canales con hora Madrid + enlace externo
 *   - Documentación: pastillas con iconos para assets (perfil, mapa, roadbook…)
 *   - Descripción / Bonificaciones / Notas
 */
@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun StageScreen(
    stageId: String,
    raceId: String? = null,
    navController: NavController,
    titleHint: String? = null,
    section: String? = null,
) {
    val app = rememberApp()
    val context = LocalContext.current
    val haptic = rememberHaptics()
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    var state by remember { mutableStateOf<StageState>(StageState.Loading) }
    var isRefreshing by remember { mutableStateOf(false) }
    var refreshAnalyticsToken by remember { mutableStateOf(0) }
    var offlineAlert by remember { mutableStateOf<OfflineAccessAlert?>(null) }
    val scope = rememberCoroutineScope()
    // Usado por la lógica de "sin red" para decidir entre modal "fuera de rango"
    // (offline ON) o modal "Sin conexión" con CTA a activar offline (offline OFF).
    val offlineEnabled by app.preferences.offlineEnabled.collectAsState(initial = false)
    val networkErrorFallback = stringResource(R.string.startlist_error_unknown)
    // Selección del perfil compartida por el panel de perfil y Puntos clave.
    val profileSelection = remember(stageId) { ProfileSelection() }
    // Enlace con `#videos` (tarjeta, sección Vídeos, App Link): la jornada se
    // desplaza una vez a su panel Vídeos. El panel está en el último ítem de la
    // lista, solo o en la columna lateral de la mampostería.
    val listState = rememberLazyListState()
    val videosRequester = remember { BringIntoViewRequester() }
    val tvRequester = remember { BringIntoViewRequester() }
    var pendingSection by rememberSaveable(stageId) { mutableStateOf(section) }
    // Clave solo el estado: limpiar la sección pendiente no reinicia el efecto
    // ni cancela el desplazamiento; la caché sin vídeos espera a la red.
    LaunchedEffect(state) {
        val ready = state as? StageState.Ready ?: return@LaunchedEffect
        when (pendingSection) {
            "videos" -> {
                val media = StageVideoLogic.mediaState(ready.data.broadcasts, ready.data.videos,
                    ready.data.hasActualResults, ready.data.raceDay.isCancelledDay)
                if (media.entries.isEmpty()) return@LaunchedEffect
                val count = snapshotFlow { listState.layoutInfo.totalItemsCount }.first { it > 0 }
                listState.scrollToItem(count - 1)
                withFrameNanos { }
                videosRequester.bringIntoView()
                pendingSection = null
            }
            // Próximas → TV: la jornada se desplaza a su panel de Televisión.
            "tv" -> {
                val count = snapshotFlow { listState.layoutInfo.totalItemsCount }.first { it > 0 }
                listState.scrollToItem((count - 1).coerceAtLeast(0))
                withFrameNanos { }
                tvRequester.bringIntoView()
                pendingSection = null
            }
        }
    }
    LaunchedEffect(stageId) {
        state = StageState.Loading
        // Room primero: si la jornada ya está completa en caché se pinta sin
        // esperar a la carrera; la instantánea de red la sustituye al llegar.
        val cached = runCatching { cachedStageData(app, stageId) }.getOrNull()
        if (cached != null) state = StageState.Ready(cached.data)
        runCatching { loadStageData(app, stageId, raceId, cached?.inhouse) }
            .onSuccess { state = StageState.Ready(it) }
            .onFailure { error ->
                if (error is kotlinx.coroutines.CancellationException) throw error
                // Con la caché en pantalla se conserva el contenido.
                if (cached == null) state = StageState.Error(error.message ?: networkErrorFallback)
            }
    }

    // Analytics: paridad con iOS — race_day_id + stage_name + race_name.
    // Se dispara cuando state pasa a Ready porque necesitamos los nombres
    // del ViewModel. Ver docs/memory/analytics.md.
    // Una vez por carga visible (apertura o pull-to-refresh): la sustitución
    // de la caché por la red no repite el evento.
    LaunchedEffect(state is StageState.Ready, refreshAnalyticsToken) {
        val ready = state as? StageState.Ready ?: return@LaunchedEffect
        val race = ready.data.race ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "stage_detail",
            android.os.Bundle().apply {
                putString("race_day_id", ready.data.raceDay.id)
                putString("stage_name", ready.data.raceDay.stageLabel)
                putString("race_name", race.name)
            },
        )
    }

    Scaffold(
        topBar = {
            val ready = (state as? StageState.Ready)?.data
            DetailTopBar(
                onBack = { navController.popBackStack() },
                title = ready?.let { Routes.jornadaTitle(it.race?.localizedName, it.raceDay) } ?: titleHint,
                modifier = Modifier.statusBarsPadding(),
            ) {
                ready?.race?.takeIf { it.isStageRace }?.let { race ->
                    CompetitionLinkAction(LocaleHolder.t("Ver todas las etapas de " + race.localizedName, "View all stages of " + race.localizedName)) {
                        navController.navigate(Routes.race(race.id))
                    }
                }
            }
        },
    ) { padding ->
        when (val s = state) {
            StageState.Loading -> {
                RouteLoadingView(
                    message = stringResource(R.string.loading),
                    modifier = Modifier.padding(padding),
                    title = titleHint ?: LocaleHolder.t("Jornada", "Stage"),
                )
            }
            is StageState.Error -> Box(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentAlignment = Alignment.Center,
            ) { Text(s.message, color = MaterialTheme.colorScheme.error) }
            is StageState.Ready -> PullToRefreshBox(
                isRefreshing = isRefreshing,
                onRefresh = {
                    // Sin red no tiene sentido pegar a Supabase — el spinner
                    // colgaría hasta el timeout. Reutilizamos el mismo patrón
                    // de modales que usamos al tocar un asset sin conexión: si
                    // el modo sin conexión está OFF, ofrecemos activarlo; si
                    // está ON pero la jornada cae fuera de la ventana
                    // sincronizada, avisamos específicamente de que los datos
                    // pueden no estar al día.
                    if (!NetworkMonitor.isOnline(app)) {
                        val outOfRange = offlineEnabled &&
                            !app.offlineManager.isInOfflineRange(s.data.raceDay.dateKey)
                        offlineAlert = if (outOfRange) {
                            OfflineAccessAlert.RefreshOutOfRange
                        } else {
                            OfflineAccessAlert.RefreshOffline(offlineEnabled = offlineEnabled)
                        }
                        haptic(Haptics.Event.Warning)
                    } else {
                        scope.launch {
                            isRefreshing = true
                            runCatching { loadStageData(app, stageId, raceId) }
                                .onSuccess {
                                    state = StageState.Ready(it)
                                    refreshAnalyticsToken++
                                    haptic(Haptics.Event.Success)
                                }
                            // Errores silenciados: mantenemos el contenido visible.
                            isRefreshing = false
                        }
                    }
                },
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding),
            ) {
                BoxWithConstraints(Modifier.fillMaxSize()) {
                val wideDetail = AdaptiveLayoutPolicy.usesWideDetail(maxWidth.value, adaptiveInfo)
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    state = listState,
                    contentPadding = PaddingValues(start = CCLayout.PageSide, end = CCLayout.PageSide, top = CCLayout.PageTop, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val race = s.data.race

                    item {
                        StageHeader(
                            data = s.data,
                            navController = navController,
                            onOfflineAlert = { offlineAlert = it },
                        )
                    }

                    val rd = s.data.raceDay
                    val officialProfile = s.data.assets.firstOrNull {
                        it.type == "profile" && !it.url.isNullOrEmpty() && !rd.profileNotViewable
                    }
                    val hasInteractiveProfile = rd.hasElevationProfile &&
                        (rd.elevationProfile?.points?.size ?: 0) >= 2
                    val hasProfile = hasInteractiveProfile || officialProfile != null
                    val weather = if (rd.isCancelledDay) null else RaceWeatherLogic.display(s.data.weather, rd.dateKey)
                    val hasTime = !rd.isCancelledDay &&
                        (rd.neutralStartTimeUtc != null || rd.estimatedFinishTimeUtc != null || weather != null)
                    val keyPoints = keyPointsFor(rd)
                    val hasMetrics = rd.competitiveDistanceKm != null || rd.hasValidTimeLimit
                    val description = rd.localizedDescription?.takeIf { it.isNotEmpty() }
                    val localizedBonuses = rd.localizedBonuses?.takeIf { it.isNotEmpty() }
                    val localizedNotes = rd.localizedNotes?.takeIf { it.isNotEmpty() }
                    val hasEditorial = description != null || localizedBonuses != null || localizedNotes != null
                    // Sin puntos clave, la columna lateral muestra las cifras del
                    // perfil interactivo para conservar las dos columnas.
                    val profileSummary = if (wideDetail && hasInteractiveProfile && keyPoints == null) {
                        profileSummaryRows(rd)
                    } else emptyList()
                    // Pantalla ancha con perfil y Puntos clave (o Datos del
                    // perfil): la columna va al lado del perfil, sin superar su
                    // alto; Televisión (una emisión) y Descripción toman el
                    // ancho del panel de perfil.
                    val sideLayout = wideDetail && hasProfile && (keyPoints != null || profileSummary.isNotEmpty())
                    val sideGap = adaptiveInfo.paneSpacing
                    val profileWidthInset = if (sideLayout) StageSideColumnWidth + sideGap else 0.dp
                    val selection = profileSelection
                    val openOfficialProfile: (Asset) -> Unit = { asset ->
                        scope.launch { onAssetTap(app, context, asset, offlineEnabled) { offlineAlert = it } }
                    }
                    val openClimb: (Int) -> Unit = { index -> navController.navigate(Routes.climb(rd.id, index)) }
                    val onKeyRowTap: (GuideRow, String) -> Unit = tap@{ row, label ->
                        // Un puerto con pie abre su ficha. Cualquier otro punto
                        // clave marca su tramo; pulsarlo de nuevo lo retira.
                        climbIndexForKeyRow(rd, row)?.let { openClimb(it); return@tap }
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

                    // Vídeos y Revive de la jornada (docs/plans/videos-5-2.md, fase 7).
                    val media = StageVideoLogic.mediaState(
                        s.data.broadcasts, s.data.videos, s.data.hasActualResults, rd.isCancelledDay)
                    // Terminada (Revive), la Información va antes que la TV.
                    val infoFirst = media.hasRevive
                    // Con vídeos en pantalla ancha (D9): dos columnas que crecen por separado.
                    // Principal: Perfil, Información y Revive; lateral: Puntos clave (o Datos
                    // del perfil) y Vídeos.
                    val masonry = wideDetail && media.entries.isNotEmpty()
                    val videoKeys = media.entries.mapTo(mutableSetOf()) { StageVideoLogic.videoKey(it.url) }
                    val withoutVideos: (List<Broadcast>) -> List<Broadcast> = { list ->
                        if (!s.data.hasActualResults) list
                        else list.filter { StageVideoLogic.videoKey(it.url) !in videoKeys }
                    }
                    val sectionBroadcasts = withoutVideos(s.data.broadcasts)
                    val sectionAllBroadcasts = withoutVideos(s.data.allBroadcasts)
                    // En una cancelada solo se muestra Revive con clasificaciones propias y
                    // una emisión seleccionada para reproducción.
                    val cancelledWithoutRevive = rd.isCancelledDay && !media.hasRevive
                    val liveTextUrl = if (
                        !rd.isCancelledDay &&
                        !rd.isRestDay &&
                        !s.data.hasActualResults &&
                        rd.raceStatus != "finished"
                    ) {
                        s.data.assets.firstOrNull {
                            it.type == "live_text" && !it.url.isNullOrEmpty()
                        }?.url
                    } else null
                    val hasBroadcastSection = !cancelledWithoutRevive && (
                        sectionBroadcasts.isNotEmpty() ||
                            sectionAllBroadcasts.isNotEmpty() ||
                            rd.tvStatus == "pending" ||
                            liveTextUrl != null)
                    val onBroadcast: (String) -> Unit = { url ->
                        openBroadcastLink(context, url) { offlineAlert = OfflineAccessAlert.ExternalLinkOffline }
                    }
                    val broadcastPanel: @Composable (Dp, Boolean) -> Unit = { inset, fill ->
                        BroadcastSection(
                            raceDay = rd,
                            race = race,
                            hasResults = s.data.hasActualResults,
                            broadcasts = sectionBroadcasts,
                            allBroadcasts = sectionAllBroadcasts,
                            media = media,
                            liveTextUrl = liveTextUrl,
                            profileWidthInset = inset,
                            columnGap = sideGap,
                            onExternalLinkTap = onBroadcast,
                            fillWidth = fill,
                        )
                    }
                    val descriptionPanel: @Composable (Dp) -> Unit = { inset ->
                        BoxWithConstraints(Modifier.fillMaxWidth()) {
                            DescriptionPanel(
                                title = if (race?.isOneDay == true) {
                                    LocaleHolder.t("Descripción de la carrera", "Race description")
                                } else {
                                    LocaleHolder.t("Info de la etapa", "Stage info")
                                },
                                body = description,
                                bonuses = localizedBonuses,
                                notes = localizedNotes,
                                showAutoTranslationNotice = rd.isDescriptionAutoTranslated,
                                modifier = Modifier.width(maxWidth - inset),
                            )
                        }
                    }
                    val videosPanel: @Composable () -> Unit = {
                        StageVideosPanel(media.entries, race?.isOneDay == true, stateKey = rd.id, onExternalLinkTap = onBroadcast,
                            modifier = Modifier.bringIntoViewRequester(videosRequester))
                    }

                    if (hasTime) item {
                        TimeSection(
                            rd, race, weather,
                            onOpenWeatherMap = if (rd.routeGpxUrl.isNullOrEmpty()) null
                            else { { navController.navigate(Routes.routeMap(rd.id)) } },
                        )
                    }
                    if (masonry) {
                        if (hasMetrics) item { RaceMetricsSection(rd) }
                        item(key = "videos") {
                            var profileHeightPx by remember { mutableIntStateOf(0) }
                            val density = LocalDensity.current
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(sideGap),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (hasProfile) {
                                        StageProfileSection(
                                            raceDay = rd,
                                            race = race,
                                            officialProfile = officialProfile,
                                            onOfficialProfileTap = openOfficialProfile,
                                            onOpenClimb = openClimb,
                                            selection = selection,
                                            modifier = Modifier.onSizeChanged { profileHeightPx = it.height },
                                        )
                                    }
                                    if (infoFirst) {
                                        if (hasEditorial) descriptionPanel(0.dp)
                                        if (hasBroadcastSection) Box(Modifier.bringIntoViewRequester(tvRequester)) { broadcastPanel(0.dp, true) }
                                    } else {
                                        if (hasBroadcastSection) Box(Modifier.bringIntoViewRequester(tvRequester)) { broadcastPanel(0.dp, true) }
                                        if (hasEditorial) descriptionPanel(0.dp)
                                    }
                                }
                                Column(Modifier.width(StageSideColumnWidth), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (keyPoints != null) {
                                        KeyPointsPanel(
                                            raceDay = rd,
                                            data = keyPoints,
                                            selection = selection,
                                            interactive = hasInteractiveProfile,
                                            onRowTap = onKeyRowTap,
                                            scrollable = profileHeightPx > 0,
                                            modifier = if (profileHeightPx > 0) {
                                                Modifier.heightIn(max = with(density) { profileHeightPx.toDp() })
                                            } else Modifier,
                                        )
                                    } else if (profileSummary.isNotEmpty()) {
                                        ProfileSummaryPanel(profileSummary)
                                    }
                                    videosPanel()
                                }
                            }
                        }
                    } else {
                        if (hasProfile) {
                            item {
                                if (sideLayout) {
                                    var profileHeightPx by remember { mutableIntStateOf(0) }
                                    val density = LocalDensity.current
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(sideGap),
                                        verticalAlignment = Alignment.Top,
                                    ) {
                                        StageProfileSection(
                                            raceDay = rd,
                                            race = race,
                                            officialProfile = officialProfile,
                                            onOfficialProfileTap = openOfficialProfile,
                                            onOpenClimb = openClimb,
                                            selection = selection,
                                            modifier = Modifier
                                                .weight(1f)
                                                .onSizeChanged { profileHeightPx = it.height },
                                        )
                                        Column(
                                            modifier = Modifier
                                                .width(StageSideColumnWidth)
                                                .then(
                                                    if (profileHeightPx > 0) {
                                                        Modifier.heightIn(max = with(density) { profileHeightPx.toDp() })
                                                    } else Modifier,
                                                ),
                                            verticalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            if (keyPoints != null) {
                                                KeyPointsPanel(
                                                    raceDay = rd,
                                                    data = keyPoints,
                                                    selection = selection,
                                                    interactive = hasInteractiveProfile,
                                                    onRowTap = onKeyRowTap,
                                                    // Con el alto del perfil ya medido, la lista se
                                                    // desplaza dentro del alto disponible.
                                                    scrollable = profileHeightPx > 0,
                                                    modifier = if (profileHeightPx > 0) Modifier.weight(1f, fill = false) else Modifier,
                                                )
                                            } else {
                                                ProfileSummaryPanel(profileSummary)
                                            }
                                        }
                                    }
                                } else {
                                    StageProfileSection(
                                        raceDay = rd,
                                        race = race,
                                        officialProfile = officialProfile,
                                        onOfficialProfileTap = openOfficialProfile,
                                        onOpenClimb = openClimb,
                                        selection = selection,
                                    )
                                }
                            }
                        }
                        if (!sideLayout && keyPoints != null) {
                            item {
                                KeyPointsPanel(
                                    raceDay = rd,
                                    data = keyPoints,
                                    selection = selection,
                                    interactive = hasInteractiveProfile,
                                    onRowTap = onKeyRowTap,
                                    scrollable = false,
                                )
                            }
                        }
                        if (hasMetrics) item { RaceMetricsSection(rd) }

                        // Una columna: Perfil, Puntos clave, Información, Revive y Vídeos
                        // (sin terminar, la TV va encima de la Información).
                        if (infoFirst) {
                            if (hasEditorial) item { descriptionPanel(profileWidthInset) }
                            if (hasBroadcastSection) item { Box(Modifier.bringIntoViewRequester(tvRequester)) { broadcastPanel(profileWidthInset, false) } }
                        } else {
                            if (hasBroadcastSection) item { Box(Modifier.bringIntoViewRequester(tvRequester)) { broadcastPanel(profileWidthInset, false) } }
                            if (hasEditorial) item { descriptionPanel(profileWidthInset) }
                        }
                        if (media.entries.isNotEmpty()) item(key = "videos") { videosPanel() }
                    }
                }
                }
            }
        }
    }

    // Modales según las 3 casuísticas definidas en producto.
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

// ─── Carga de datos ───────────────────────────────────────────────

/** Jornada pintable desde Room y las clasificaciones in-house ya consultadas. */
private class CachedStage(val data: StageData, val inhouse: InhouseForRace)

/** Clasificaciones in-house de una carrera (consulta ligera reutilizable). */
private class InhouseForRace(val raceId: String, val stages: List<RaceUciStage>?) {
    /** La consulta respondió (aunque sea vacía): se puede reutilizar. */
    val isLoaded: Boolean get() = stages != null
}

/**
 * Jornada desde Room si la caché basta para pintarla sin saltos: la jornada
 * con su perfil (o sin perfil que mostrar) y su carrera. La única consulta es
 * la ligera de clasificaciones in-house, que decide el acceso a resultados
 * antes de publicar la pantalla.
 */
private suspend fun cachedStageData(app: CalendarioCiclismoApp, stageId: String): CachedStage? {
    val cached = app.database.raceDaysDao().getById(stageId)?.toModel() ?: return null
    if (!CachedRacePolicy.dayHasProfileData(cached)) return null
    val rid = cached.raceId ?: return null
    if (app.database.racesDao().getById(rid) == null) return null
    val inhouse = InhouseForRace(rid, app.repository.inhouseStages(rid))
    return CachedStage(buildStageData(app, stageId, inhouse), inhouse)
}

/**
 * Carga la jornada — refresca desde Supabase la carrera para poblar Room con
 * la última versión y construye la `StageData` desde Room con carrera,
 * retransmisiones ordenadas, assets ordenados y flag de startlist. Se reutiliza
 * tanto en la carga inicial (`LaunchedEffect`) como en el pull-to-refresh.
 * Solo la jornada abierta descarga perfil; las hermanas conservan el de Room.
 */
private suspend fun loadStageData(
    app: CalendarioCiclismoApp,
    stageId: String,
    raceId: String?,
    knownInhouse: InhouseForRace? = null,
): StageData = coroutineScope {
    // Intentar cargar desde caché local
    val cached = app.database.raceDaysDao().getById(stageId)?.toModel()

    // Si no está en caché local y tenemos un raceId (ej: navegación desde búsqueda
    // por ciudad de una carrera futura como la Vuelta a España), prefetchamos la
    // carrera completa para poblar Room antes de continuar. Camino normal:
    // refrescar desde red usando el raceId de la jornada cacheada.
    // Sin caché ni carrera (enlace a una jornada antigua, p. ej. `#videos`), la
    // carrera se lee de la propia jornada.
    val targetRaceId = cached?.raceId ?: raceId.takeIf { cached == null }
        ?: if (cached == null) app.repository.raceDayById(stageId)?.raceId else null
    // Se reutiliza la consulta de la caché solo si respondió; tras un fallo de
    // red se repite para no perder el acceso a clasificaciones.
    val reusable = knownInhouse?.takeIf { it.isLoaded }
    val inhouseDeferred = targetRaceId?.takeIf { reusable?.raceId != it }?.let { rid ->
        async { InhouseForRace(rid, app.repository.inhouseStages(rid)) }
    }
    // Previsión (race_weather): sin red o sin fila, la tarjeta queda como siempre.
    val weatherDeferred = async {
        runCatching { app.supabaseService.raceWeatherByRaceDay(stageId) }
            .onSuccess { RaceWeatherCache.put(stageId, it) }
    }
    targetRaceId?.let { app.repository.refreshRaceComplete(it, profileDayIds = setOf(stageId)) }
    weatherDeferred.await()

    val latestRaceId = app.database.raceDaysDao().getById(stageId)?.raceId
    val inhouse = listOfNotNull(reusable, inhouseDeferred?.await())
        .firstOrNull { it.raceId == latestRaceId }
        ?: latestRaceId?.let { InhouseForRace(it, app.repository.inhouseStages(it)) }
    buildStageData(app, stageId, inhouse)
}

/** Construye la `StageData` desde Room con las clasificaciones in-house dadas. */
private suspend fun buildStageData(
    app: CalendarioCiclismoApp,
    stageId: String,
    inhouse: InhouseForRace?,
): StageData {
    val latest = app.database.raceDaysDao().getById(stageId)
        ?.toModel() ?: error(app.getString(R.string.stage_label_route_unknown))
    val race = latest.raceId?.let { app.database.racesDao().getById(it)?.toModel() }
    val allBroadcasts = app.database.broadcastsDao()
        .getByRaceDay(stageId)
        .map { it.toModel() }
        .sortedBy { it.sortOrder }
    val broadcasts = RaceLogic.filterBroadcastsByRegion(
        allBroadcasts,
        RegionDetector.allowedBroadcastGroups(),
    )
    val stageAssets = app.database.assetsDao()
        .getByRaceDay(stageId).map { it.toModel() }
    // Vídeos de la jornada (race_day_videos) visibles en la región del usuario.
    val videos = StageVideoLogic.filterByRegion(
        app.database.raceDayVideosDao().getByRaceDay(stageId).map { it.toModel() },
        RegionDetector.allowedBroadcastGroups(),
    )
    // Derivado de `races.startlistImportedAt` (ya cargado con la carrera).
    // Evita un roundtrip extra a `startlist_teams` que retrasaba el botón.
    val hasStartlist = race?.startlistImportedAt != null
    val siblings = latest.raceId?.let { rid ->
        val allDays = app.database.raceDaysDao().getByRace(rid).map { it.toModel() }.toMutableList()
        RaceLogic.annotateDoubleSectors(allDays)
        allDays.toList()
    } ?: emptyList()
    // El gate llega antes de publicar StageData: así la tarjeta no aparece sin
    // clasificaciones y se transforma después en "Ver clasificaciones".
    val navigable = siblings
        .filter { !it.isRestDay && !it.isCancelledDay }
        .sortedWith(compareBy({ it.stageNumber ?: Int.MAX_VALUE }, { it.dateKey }))
    val previous = navigable.indexOfFirst { it.id == latest.id }
        .takeIf { it > 0 }
        ?.let { navigable[it - 1] }
    val inhouseByDay = inhouse?.takeIf { it.raceId == latest.raceId }?.let {
        val days = listOfNotNull(
            latest.id to latest.stageNumber,
            previous?.let { day -> day.id to day.stageNumber },
        )
        InhouseStageMap.forDays(it.stages.orEmpty(), days)
    }.orEmpty()
    val currentInhouseStage = inhouseByDay[latest.id]
    val technicalGuide = app.repository.cachedAssetsForRaceDays(siblings.map { it.id })
        .firstOrNull { it.type == "technicalGuide" }
    val assets = (listOfNotNull(technicalGuide) + stageAssets.filter { it.type != "technicalGuide" })
        .distinctBy { it.type }
        .sortedBy { asset ->
            val idx = Constants.ASSET_ORDER.indexOf(asset.type.orEmpty())
            if (idx < 0) Int.MAX_VALUE else idx
        }
    return StageData(
        raceDay = latest,
        race = race,
        broadcasts = broadcasts,
        allBroadcasts = allBroadcasts,
        assets = assets,
        videos = videos,
        weather = RaceWeatherCache.get(stageId),
        hasStartlist = hasStartlist,
        siblings = siblings,
        hasInhouseResults = inhouseByDay.containsKey(latest.id) || latest.isCancelledDay,
        hasActualResults = inhouseByDay.containsKey(latest.id),
        resultsStageNumber = currentInhouseStage ?: latest.stageNumber,
        prevHasInhouse = previous?.let { inhouseByDay.containsKey(it.id) } == true,
        prevResultsStageNumber = previous?.let { inhouseByDay[it.id] },
    )
}

// ─── Modales de acceso sin conexión ───────────────────────────────

/**
 * Tres casos definidos por producto para enlaces que no pueden abrirse porque
 * no hay red (o porque no hay caché):
 *   - [OutOfRange]: offline ON, pero el asset NO está cacheado.
 *   - [ExternalLinkOffline]: el enlace es externo (no nuestro) y no hay red.
 *   - [OfflineDisabled]: offline OFF + asset propio + sin red → ofrecemos activar.
 */
sealed class OfflineAccessAlert {
    object OutOfRange : OfflineAccessAlert()
    object ExternalLinkOffline : OfflineAccessAlert()
    object OfflineDisabled : OfflineAccessAlert()
    data class RefreshOffline(val offlineEnabled: Boolean) : OfflineAccessAlert()
    /**
     * Pull-to-refresh sin red + offline ON, pero la jornada cae FUERA de la
     * ventana sincronizada (mes actual/mes siguiente). Los datos cacheados
     * pueden estar desactualizados y el sync no los mantiene al día.
     */
    object RefreshOutOfRange : OfflineAccessAlert()
}

/** `true` si el modal debe ofrecer el botón "Activar modo sin conexión". */
private val OfflineAccessAlert.offersEnableOfflineCTA: Boolean
    get() = when (this) {
        OfflineAccessAlert.OfflineDisabled -> true
        is OfflineAccessAlert.RefreshOffline -> !offlineEnabled
        else -> false
    }

@Composable
internal fun OfflineAccessDialog(
    alert: OfflineAccessAlert,
    onDismiss: () -> Unit,
    onEnableOffline: () -> Unit,
) {
    val title: String
    val message: String
    when (alert) {
        OfflineAccessAlert.OutOfRange -> {
            title = stringResource(R.string.stage_dialog_out_of_range_title)
            message = stringResource(R.string.stage_dialog_out_of_range_body)
        }
        OfflineAccessAlert.ExternalLinkOffline -> {
            title = stringResource(R.string.stage_dialog_external_link_title)
            message = stringResource(R.string.stage_dialog_external_link_body)
        }
        OfflineAccessAlert.OfflineDisabled -> {
            title = stringResource(R.string.stage_dialog_offline_disabled_title)
            message = stringResource(R.string.stage_dialog_offline_disabled_body)
        }
        is OfflineAccessAlert.RefreshOffline -> {
            title = stringResource(R.string.stage_dialog_refresh_offline_title)
            message = if (alert.offlineEnabled) {
                stringResource(R.string.stage_dialog_refresh_offline_body_active)
            } else {
                stringResource(R.string.stage_dialog_refresh_offline_body_inactive)
            }
        }
        OfflineAccessAlert.RefreshOutOfRange -> {
            title = stringResource(R.string.stage_dialog_refresh_out_of_range_title)
            message = stringResource(R.string.stage_dialog_refresh_out_of_range_body)
        }
    }

    val showCTA = alert.offersEnableOfflineCTA
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(message) },
        confirmButton = {
            if (showCTA) {
                TextButton(onClick = onEnableOffline) {
                    Text(stringResource(R.string.stage_dialog_action_activate_offline))
                }
            } else {
                TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) }
            }
        },
        dismissButton = if (showCTA) {
            { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } }
        } else null,
    )
}

// ─── Lógica de apertura de enlaces ────────────────────────────────

/**
 * Abre un asset: si tiene fichero local (R2 descargado), FileProvider + Intent
 * VIEW (funciona sin red). Si no, decide entre abrir Custom Tabs (hay red) o
 * mostrar un modal según sea enlace externo o asset propio.
 */
private suspend fun onAssetTap(
    app: CalendarioCiclismoApp,
    context: Context,
    asset: Asset,
    offlineEnabled: Boolean,
    showAlert: (OfflineAccessAlert) -> Unit,
) {
    // 1. Fichero local → abrir con la app predeterminada del sistema.
    val localFile: File? = withContext(Dispatchers.IO) {
        app.offlineManager.assetCache().localFile(asset)
    }
    if (localFile != null) {
        openLocalFile(app, localFile, asset.fileExtension)
        return
    }

    val remoteUrl = asset.url?.takeIf { it.isNotEmpty() } ?: return

    // 2. Sin fichero local: si es R2 propio aplicar reglas offline.
    if (asset.isDownloadableR2) {
        openOwnAsset(context, remoteUrl, offlineEnabled, showAlert)
    } else {
        openExternal(context, remoteUrl, showAlert)
    }
}

/**
 * Tap en el chip "Perfil" cuando la jornada tiene perfil SVG web. Con red,
 * abre la página de perfil en el navegador (comportamiento original). Sin red
 * y con modo sin conexión activo, si existe un asset estático de tipo "profile"
 * descargado en local lo abre con la app predeterminada del sistema en vez de
 * caer en el modal de "Enlace externo".
 */
private suspend fun onWebProfileTap(
    app: CalendarioCiclismoApp,
    context: Context,
    url: String,
    profileAsset: Asset?,
    offlineEnabled: Boolean,
    showAlert: (OfflineAccessAlert) -> Unit,
) {
    if (NetworkMonitor.isOnline(context)) {
        openExternal(context, url, showAlert)
        return
    }
    if (offlineEnabled && profileAsset != null) {
        val localFile: File? = withContext(Dispatchers.IO) {
            app.offlineManager.assetCache().localFile(profileAsset)
        }
        if (localFile != null) {
            openLocalFile(app, localFile, profileAsset.fileExtension)
            return
        }
    }
    openExternal(context, url, showAlert)
}

private fun openOwnAsset(
    context: Context,
    url: String,
    offlineEnabled: Boolean,
    showAlert: (OfflineAccessAlert) -> Unit,
) {
    if (NetworkMonitor.isOnline(context)) {
        runCatching {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(context, url.toUri())
        }
        return
    }
    showAlert(if (offlineEnabled) OfflineAccessAlert.OutOfRange else OfflineAccessAlert.OfflineDisabled)
}

/** YouTube, HBO Max y X deben abrirse en su app nativa si está instalada. */
private fun openExternal(
    context: Context,
    url: String,
    showAlert: (OfflineAccessAlert) -> Unit,
) = openExternalLink(context, url) { showAlert(OfflineAccessAlert.ExternalLinkOffline) }

// ACTION_INSERT para que el evento entre al calendario primario sin permisos
// y sin la latencia/visibilidad oculta del flujo `?cid=` (que suscribe el .ics).
private fun addStageToCalendar(context: Context, race: Race?, rd: RaceDay) {
    if (!RaceLogic.hasCalendarForYear(race?.year) || rd.isRestDay || rd.isCancelledDay) return
    val title = buildCalendarTitle(race, rd)
    val description = buildCalendarDescription(context, rd)
    val location = listOfNotNull(
        rd.localizedStartLocation?.takeUnless { it.isEmpty() },
        rd.localizedFinishLocation?.takeUnless { it.isEmpty() },
    ).distinct().joinToString(" → ")

    val intent = Intent(Intent.ACTION_INSERT).apply {
        data = CalendarContract.Events.CONTENT_URI
        putExtra(CalendarContract.Events.TITLE, title)
        if (description.isNotEmpty()) {
            putExtra(CalendarContract.Events.DESCRIPTION, description)
        }
        if (location.isNotEmpty()) {
            putExtra(CalendarContract.Events.EVENT_LOCATION, location)
        }

        val beginMs = rd.neutralStartTimeUtc?.let { DateFormatting.parseIso(it)?.toEpochMilli() }
        val endMs = rd.estimatedFinishTimeUtc?.let { DateFormatting.parseIso(it)?.toEpochMilli() }

        when {
            beginMs != null -> {
                putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, beginMs)
                putExtra(
                    CalendarContract.EXTRA_EVENT_END_TIME,
                    endMs ?: (beginMs + 3 * 60 * 60 * 1000L),
                )
            }
            else -> {
                val day = DateFormatting.parseLocalDate(rd.dateKey)
                if (day != null) {
                    val dayStart = day.atStartOfDay(java.time.ZoneId.of("Europe/Madrid"))
                        .toInstant().toEpochMilli()
                    putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, dayStart)
                    putExtra(CalendarContract.EXTRA_EVENT_END_TIME, dayStart + 24 * 60 * 60 * 1000L)
                    putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, true)
                }
            }
        }

        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    runCatching { context.startActivity(intent) }
}

private fun buildCalendarTitle(race: Race?, rd: RaceDay): String {
    val raceName = race?.name.orEmpty()
    val year = race?.year?.toString().orEmpty()
    val base = listOf(raceName, year).filter { it.isNotEmpty() }.joinToString(" ")
    val stage = rd.stageLabel
    return if (stage.isNotEmpty() && race?.isStageRace == true) {
        if (base.isEmpty()) stage else "$base, $stage"
    } else {
        base.ifEmpty { stage }
    }
}

private fun buildCalendarDescription(context: Context, rd: RaceDay): String {
    val parts = mutableListOf<String>()
    rd.routeDescription?.takeUnless { it.isEmpty() }?.let { parts += it }
    rd.distanceFormatted?.let { parts += it }
    val typeLabel = RaceLogic.resolveTypeLabel(context, rd.primaryType, rd.secondaryType)
    if (typeLabel.isNotEmpty()) parts += typeLabel
    val header = parts.joinToString(", ")
    val slug = rd.slug
    val url = if (!slug.isNullOrEmpty()) {
        "https://calendariociclismo.app/jornada/$slug/"
    } else null
    return listOfNotNull(header.takeIf { it.isNotEmpty() }, url).joinToString("\n\n")
}

/**
 * Lanza un Intent.ACTION_VIEW apuntando al fichero local con el MIME adecuado.
 * Usa FileProvider — no admite `file://` directos desde Android 7.
 */
private fun openLocalFile(app: CalendarioCiclismoApp, file: File, extension: String) {
    runCatching {
        val authority = "${app.packageName}.fileprovider"
        val uri = FileProvider.getUriForFile(app, authority, file)
        val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
            ?: when (extension.lowercase()) {
                "pdf" -> "application/pdf"
                "png", "jpg", "jpeg", "gif", "webp" -> "image/*"
                else -> "*/*"
            }
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mime)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        app.startActivity(intent)
    }
}

// ─── Cards ────────────────────────────────────────────────────────

@Composable
internal fun SectionCard(content: @Composable () -> Unit) {
    // Tarjeta canónica neutra (CCCard, radio 8) con padding interno de 14 dp.
    // Los paneles con cabecera (Perfil, Puntos clave, Televisión, Descripción)
    // usan StagePanel.
    CCCard(
        modifier = Modifier.fillMaxWidth(),
    ) {
        Box(modifier = Modifier.padding(14.dp)) {
            content()
        }
    }
}

@Composable
internal fun SectionTitle(text: String) {
    // Título de panel: 16 seminegrita (criterio común de la web y de iOS).
    PanelTitle(text)
}

/**
 * Acción canónica de Jornada. Unifica los CTA propios, los enlaces alternativos,
 * los controles de retransmisión y los selectores sin sacrificar el objetivo
 * táctil mínimo de 48 dp.
 */
@Composable
internal fun StageActionButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    primaryAction: Boolean = false,
    selected: Boolean? = null,
) = CCActionButton(label, onClick, modifier, icon, primaryAction, selected)

// ─── Cabecera ─────────────────────────────────────────────────────

/**
 * Datos generales de la etapa (flecha de retroceso integrada, carrera, jornada,
 * fecha, recorrido y badges de tipo/distancia/desnivel). Es el bloque que en la
 * jornada aparece encima de la documentación. Emite sus elementos como hijos
 * directos de la [Column] contenedora, por lo que debe invocarse dentro de una
 * `Column(verticalArrangement = Arrangement.spacedBy(10.dp))`.
 *
 * Se comparte entre la jornada ([StageHeaderCard]) y el perfil de elevación
 * ([StageInfoHeaderCard]) para mantener el contexto de la etapa por encima del
 * perfil. La flecha llama a [onBack] (en el perfil, vuelve a la jornada).
 */
@Composable
internal fun RaceDayHeading(
    name: String?, logoUrl: String?, countryCode: String?, dateLabel: String, onBack: (() -> Unit)?,
    showFlag: Boolean = true, stageLabel: String = "", onRaceTap: (() -> Unit)? = null,
    categoryName: String? = null,
    nameMaxLines: Int = 3,
    /** Sin logo, el hueco de la marca (no en los Campeonatos Nacionales). */
    logoPlaceholder: Boolean = false,
) {
    // Cabecera unificada (6.2): logo 36 dp a la izquierda (o bandera 28×21 en CN
    // sin logo) y bandera en línea junto al nombre (nunca apilada bajo el logo).
    val showsLogo = !logoUrl.isNullOrBlank() || logoPlaceholder
    val showsFlag = showFlag && !countryCode.isNullOrBlank()
    val flagIsLogo = !showsLogo && showsFlag
    val leadingHeight = 36.dp
    if (name != null) {
        Row(
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            // Sin [onBack] (fichas con la flecha en la fila superior, detalle de
            // lista y detalle), sin flecha.
            if (onBack != null) {
                Box(Modifier.height(leadingHeight), contentAlignment = Alignment.Center) {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier.size(32.dp),
                    ) {
                        Icon(
                            imageVector = CCIcons.ArrowLeft,
                            contentDescription = stringResource(R.string.stage_action_back_cd),
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }
            Row(
                modifier = Modifier
                    .weight(1f)
                    .then(
                        if (onRaceTap != null) Modifier.clickable(role = Role.Button, onClick = onRaceTap)
                        else Modifier
                    ),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (showsLogo || flagIsLogo) {
                    Box(Modifier.size(36.dp), contentAlignment = Alignment.Center) {
                        if (flagIsLogo) {
                            CountryFlag(countryCode = countryCode, height = 21.dp, outlined = true)
                        } else {
                            RaceLogo(url = logoUrl, size = 36.dp, placeholder = logoPlaceholder)
                        }
                    }
                }
                Box(Modifier.weight(1f).heightIn(min = leadingHeight), contentAlignment = Alignment.CenterStart) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = name,
                                style = CCText.S16,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = nameMaxLines,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false).semantics { heading() },
                            )
                            if (showsFlag && !flagIsLogo) {
                                CountryFlag(countryCode = countryCode, height = 13.dp, outlined = true)
                            }
                        }
                        if (!categoryName.isNullOrEmpty()) {
                            Text(
                                text = categoryName,
                                style = CCText.S12,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }

    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

    // Etapa y fecha: título y subtítulo, a 4 dp como en iOS.
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (stageLabel.isNotEmpty()) {
            Text(
                text = stageLabel,
                style = CCText.S20,
                fontWeight = FontWeight.Bold,
            )
        }
        Text(
            // La cabecera de etapa va en el idioma del CONTENIDO (igual que el
            // nombre de carrera, la ruta y el km), no en el del chrome de la UI.
            text = dateLabel,
            style = CCText.S14,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

/** Recorrido o sede con su icono, como `RaceDayLocation` de iOS: lugar a 16 y detalle a 13. */
@Composable
internal fun RaceDayLocation(location: String, detail: String? = null, category: String? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        category?.let { CategoryBadge(it) }
        if (location.isNotEmpty()) {
            Icon(
                imageVector = CCIcons.MapPin,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(18.dp),
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            if (location.isNotEmpty()) Text(location, style = CCText.S16)
            detail?.let { Text(it, style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
    }
}

@Composable
internal fun StageInfoBlock(
    raceDay: RaceDay,
    race: Race?,
    onBack: (() -> Unit)?,
    onRaceTap: (() -> Unit)? = null,
) {
    val rd = raceDay

    RaceDayHeading(name = race?.localizedName, logoUrl = race?.logoUrl, countryCode = rd.countryCode ?: race?.countryCode,
        logoPlaceholder = race != null && race.uciCategory != "CN",
        dateLabel = DateFormatting.formatDateLongContent(rd.dateKey), onBack = onBack, showFlag = race?.hideFlag != true || rd.countryCode != null,
        stageLabel = rd.stageLabel, onRaceTap = onRaceTap,
        categoryName = RaceLogic.uciCategoryName(race?.uciCategory))

    rd.routeDescription?.let { route ->
        RaceDayLocation(route, detail = if (rd.isSingleCity) stringResource(R.string.stage_label_start_finish) else null)
    }

    // Tipo, distancia y desnivel en una sola fila, separados por filetes como
    // en iOS. Si el tipo es muy largo se parte en dos líneas dentro de su
    // hueco; la distancia y el desnivel no se comprimen.
    val showType = !rd.isRestDay && !rd.isCancelledDay && !rd.primaryType.isNullOrBlank() &&
        !isRedundantTimeTrialType(rd.primaryType, rd.secondaryType, race?.localizedName)
    val hasFigures = rd.distanceFormatted != null || rd.elevationGainFormatted != null
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(MetaSeparatorGap),
    ) {
        if (showType) {
            StageTypeText(
                primaryType = rd.primaryType,
                secondaryType = rd.secondaryType,
                countryCode = race?.countryCode,
                modifier = Modifier.weight(1f, fill = false),
                raceName = race?.localizedName,
            )
        }
        if (showType && hasFigures) {
            MetaSeparator(style = CCText.S12)
        }
        rd.distanceFormatted?.let { dist ->
            Text(
                text = dist,
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (rd.distanceFormatted != null && rd.elevationGainFormatted != null) {
            MetaSeparator(style = CCText.S12)
        }
        rd.elevationGainFormatted?.let { elev ->
            Text(
                text = elev,
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }

    // Aviso de jornada cancelada — espejo del `jornada-cancelled-banner` de la
    // web: la ficha sigue siendo accesible (recorrido, perfil, documentación),
    // pero deja claro de entrada que la etapa no se corrió.
    if (rd.isCancelledDay) {
        Row(
            modifier = Modifier
                .background(
                    color = MaterialTheme.colorScheme.error.copy(alpha = 0.10f),
                    shape = RoundedCornerShape(CCRadius.Control),
                )
                .padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = CCIcons.CircleX,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.error,
                modifier = Modifier.size(16.dp),
            )
            Text(
                text = stringResource(
                    if (race?.raceFormat == "one_day") R.string.race_cancelled
                    else R.string.race_stage_cancelled,
                ),
                style = CCText.S12,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.error,
            )
        }
    }
}

/**
 * Tarjeta de datos generales de la etapa lista para usar fuera de la jornada
 * (p. ej. encima del perfil de elevación). Reutiliza [StageInfoBlock] dentro de
 * la misma [SectionCard] que usa la jornada, sin los chips de documentación.
 */
@Composable
internal fun StageInfoHeaderCard(
    raceDay: RaceDay,
    race: Race?,
    onBack: (() -> Unit)?,
    onRaceTap: (() -> Unit)? = null,
) {
    SectionCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            StageInfoBlock(
                raceDay = raceDay,
                race = race,
                onBack = onBack,
                onRaceTap = onRaceTap,
            )
        }
    }
}

/** Pantalla que muestra la cabecera de la jornada. */
internal enum class StageHeaderContext {
    /** La propia jornada. */
    STAGE,

    /**
     * Orden de salida: la tira omite su acceso y añade el de vuelta a la
     * jornada («Ir a la carrera» o «Ir a la etapa»).
     */
    START_ORDER,

    /**
     * Inscritos de una prueba de un día: identidad propia (nombre, fecha,
     * equipos y corredores, nivel), tira sin filete y sin su acceso, y con el
     * de vuelta a la carrera.
     */
    STARTLIST,

    /** Perfil interactivo: la tira omite su acceso y añade el de vuelta a la jornada, como `perfil.html`. */
    PROFILE,

    /** Mapa interactivo: la tira omite su acceso y añade el de vuelta a la jornada, como `mapa.html`. */
    MAP,
}

/**
 * Datos de la jornada para la cabecera del orden de salida: la misma
 * [StageData] que pinta la jornada. Sin red conserva la de Room; sin la jornada
 * en Room necesita [raceId] para descargar la carrera. `null` si no hay datos.
 */
internal suspend fun loadStageHeaderData(
    app: CalendarioCiclismoApp,
    stageId: String,
    raceId: String?,
): StageData? {
    val cached = try {
        cachedStageData(app, stageId)
    } catch (error: Exception) {
        if (error is kotlinx.coroutines.CancellationException) throw error
        null
    }
    return try {
        loadStageData(app, stageId, raceId, cached?.inhouse)
    } catch (error: Exception) {
        if (error is kotlinx.coroutines.CancellationException) throw error
        cached?.data
    }
}

/**
 * Primera tarjeta de la jornada con sus acciones: carrera, assets con las
 * reglas sin conexión, enlaces externos y clasificaciones propias. La comparten
 * la jornada y el orden de salida ([StageHeaderContext.START_ORDER]); los
 * avisos sin conexión los presenta la pantalla con [onOfflineAlert].
 */
@Composable
internal fun StageHeader(
    data: StageData,
    navController: NavController,
    onOfflineAlert: (OfflineAccessAlert) -> Unit,
    headerContext: StageHeaderContext = StageHeaderContext.STAGE,
    /** Sustituye al bloque de datos de la etapa (inscritos). */
    identity: (@Composable () -> Unit)? = null,
) {
    val app = rememberApp()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    // Usado por la lógica de "sin red" para decidir entre modal "fuera de rango"
    // (offline ON) o modal "Sin conexión" con CTA a activar offline (offline OFF).
    val offlineEnabled by app.preferences.offlineEnabled.collectAsState(initial = false)
    val raceDay = data.raceDay
    val navSiblings = data.siblings
        .filter { !it.isRestDay && !it.isCancelledDay }
        .sortedWith(compareBy({ it.stageNumber ?: Int.MAX_VALUE }, { it.dateKey }))
    val currentIdx = navSiblings.indexOfFirst { it.id == raceDay.id }
    val prevRd = if (currentIdx > 0) navSiblings[currentIdx - 1] else null

    // Clasificaciones propias (in-house): de esta jornada si ya están
    // volcadas; en su defecto, la GENERAL de la etapa anterior (vueltas por
    // etapas). Se ofrece como PRIMER chip de la tira de assets; sin
    // clasificaciones no hay chip. Espejo de jornada.js (web).
    val raceId = data.race?.id
    val currentResultsNav: () -> Unit = {
        navController.navigate(
            Routes.results(raceId ?: "", data.resultsStageNumber, suffix = raceDay.stageSuffix),
        )
    }
    val prevResultsNav: () -> Unit = {
        navController.navigate(
            Routes.results(
                raceId ?: "",
                data.prevResultsStageNumber,
                classKind = "gc",
                suffix = prevRd?.stageSuffix,
            ),
        )
    }
    val resultsNav: (() -> Unit)? = when {
        raceId == null -> null
        data.hasInhouseResults -> currentResultsNav
        data.prevHasInhouse && prevRd != null -> prevResultsNav
        else -> null
    }

    StageHeaderCard(
        data = data,
        navController = navController,
        headerContext = headerContext,
        identity = identity,
        // Solo las carreras por etapas enlazan a la pantalla de competición
        // ("ver todas las etapas"). Una carrera de un día no tiene lista de
        // etapas, así que su cabecera no es tappable (paridad con iOS, que
        // oculta el logo→RaceDetail salvo `isStageRace`).
        onRaceTap = data.race
            ?.takeIf { it.isStageRace }
            ?.id
            ?.let { id ->
                { navController.navigate(Routes.race(id)) }
            },
        onAssetTap = { asset ->
            scope.launch {
                onAssetTap(app, context, asset, offlineEnabled, onOfflineAlert)
            }
        },
        onExternalLinkTap = { url ->
            openExternal(context, url, onOfflineAlert)
        },
        onWebProfileTap = { url ->
            scope.launch {
                onWebProfileTap(
                    app,
                    context,
                    url,
                    data.assets.firstOrNull { it.type == "profile" },
                    offlineEnabled,
                    onOfflineAlert,
                )
            }
        },
        onResultsTap = resultsNav,
        // La general de la etapa anterior va sin destacar, como en iOS y la web.
        resultsHighlighted = data.hasInhouseResults,
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StageHeaderCard(
    data: StageData,
    navController: NavController,
    headerContext: StageHeaderContext,
    identity: (@Composable () -> Unit)? = null,
    onRaceTap: (() -> Unit)? = null,
    onAssetTap: (Asset) -> Unit = {},
    onExternalLinkTap: (String) -> Unit = {},
    onWebProfileTap: (String) -> Unit = onExternalLinkTap,
    onResultsTap: (() -> Unit)? = null,
    resultsHighlighted: Boolean = true,
) {
    val rd = data.raceDay
    val race = data.race
    val context = LocalContext.current
    val app = rememberApp()
    val isStartOrder = headerContext == StageHeaderContext.START_ORDER
    val isStartlist = headerContext == StageHeaderContext.STARTLIST
    // Orden de salida, inscritos, perfil y mapa: vuelta a la jornada en la tira.
    val linksStage = headerContext != StageHeaderContext.STAGE
    // Documentos de la jornada por tipo, en el orden común de las tres
    // plataformas (docs/plans/web-tableta.md, «Tira de botones»).
    val assets = data.assets.filter {
        it.type != "live_text" && !(rd.profileNotViewable && it.type == "profile") && !it.url.isNullOrEmpty()
    }
    fun assetOf(type: String) = assets.firstOrNull { it.type == type }
    val technicalGuideAsset = assetOf("technicalGuide")
    // En el orden de salida se omite su propio acceso.
    val hasStartOrder = !isStartOrder && data.assets.any { it.type == "startOrder" }
    val roadbookAsset = assetOf("roadbook")
    val profileAsset = assetOf("profile")
    val mapAsset = assetOf("map")
    val portsAsset = assetOf("ports")
    val hasGpxProfile = rd.hasElevationProfile
    // Con perfil oficial y GPX, «Perfil oficial» y «Perfil interactivo»; con
    // uno solo, «Perfil». Igual con el mapa: «Mapa» y «Mapa 3D», o «Mapa».
    val bothProfiles = hasGpxProfile && profileAsset != null
    val hasRouteMap = !rd.routeGpxUrl.isNullOrEmpty()
    val bothMaps = hasRouteMap && mapAsset != null
    // Puertos: «Sterrato» (o «Ribinou» en Francia) en las jornadas de sterrato.
    val isSterrato = rd.primaryType == "sterrato"
    val isFrance = race?.countryCode?.uppercase() == "FR"
    val followedStageIds by app.preferences.followedStageIds.collectAsState(initial = emptySet())
    // El control debe seguir visible aunque el usuario todavía no haya activado
    // los permisos: es el punto de entrada para personalizar esta jornada.
    val showNotifChip = !rd.isRestDay && !rd.isCancelledDay
    val hasICalSubscribe = RaceLogic.hasCalendarForYear(race?.year) && !rd.slug.isNullOrEmpty() && !rd.isRestDay && !rd.isCancelledDay
    val hasDocs = linksStage || hasGpxProfile || hasRouteMap || assets.isNotEmpty() || hasStartOrder || data.hasStartlist || !race?.websiteUrl.isNullOrEmpty() || hasICalSubscribe || showNotifChip || onResultsTap != null

    SectionCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (identity != null) {
                identity()
            } else {
                // La flecha va en la fila superior de la pantalla (DetailTopBar).
                StageInfoBlock(
                    raceDay = rd,
                    race = race,
                    onBack = null,
                    onRaceTap = onRaceTap,
                )
            }

            // Chips de documentación dentro de la primera card, sin titular —
            // igual que en iOS y equivalente a la disposición de la web, donde
            // estos enlaces aparecen en la parte superior de la jornada.
            if (hasDocs) {
                // Sin filete sobre la tira, como en el resto de cabeceras.
                AssetActionStrip {
                    // Orden común: acceso a la jornada · Clasificaciones · Web
                    // oficial · Libro de Ruta · Dorsales · Orden de salida ·
                    // Rutómetro · Perfil oficial · Perfil interactivo · Mapa ·
                    // Mapa 3D · Puertos · Notificaciones · Añadir al calendario.
                    // El de la vista actual no se muestra.
                    if (linksStage) {
                        AssetChip(
                            iconPainter = painterResource(R.drawable.ic_action_cursor),
                            label = if (race?.isOneDay == true) {
                                LocaleHolder.t("Ir a la carrera", "Go to the race")
                            } else {
                                LocaleHolder.t("Ir a la etapa", "Go to the stage")
                            },
                            onClick = {
                                navController.navigate(
                                    Routes.stage(rd.id, rd.raceId, Routes.jornadaTitle(race?.localizedName, rd)),
                                )
                            },
                        )
                    }

                    onResultsTap?.let { tap ->
                        AssetChip(
                            icon = CCIcons.Trophy,
                            label = stringResource(R.string.stage_doc_classifications),
                            onClick = tap,
                            highlighted = resultsHighlighted,
                        )
                    }

                    val websiteUrl = race?.websiteUrl
                    if (!websiteUrl.isNullOrEmpty()) {
                        AssetChip(
                            icon = CCIcons.Globe,
                            label = stringResource(R.string.stage_doc_web_official),
                            onClick = { onExternalLinkTap(websiteUrl) },
                        )
                    }

                    technicalGuideAsset?.let { asset ->
                        AssetChip(
                            icon = assetIcon(asset.type),
                            label = asset.typeLabel(context),
                            onClick = { onAssetTap(asset) },
                        )
                    }

                    if (data.hasStartlist && race != null && !isStartlist) {
                        val label = when {
                            race.startlistProvisional -> stringResource(R.string.stage_doc_startlist_provisional)
                            race.isFemale -> stringResource(R.string.stage_doc_startlist_female)
                            else -> stringResource(R.string.stage_doc_startlist_male)
                        }
                        AssetChip(
                            icon = ImageVector.vectorResource(R.drawable.ic_startlist_bib),
                            label = label,
                            onClick = { navController.navigate(Routes.startlist(race.id)) },
                        )
                    }

                    // Orden de salida: abre la vista nativa.
                    if (hasStartOrder) {
                        AssetChip(
                            icon = CCIcons.AssetStartOrder,
                            label = stringResource(R.string.start_order_title),
                            onClick = { navController.navigate(Routes.startOrder(rd.id)) },
                        )
                    }

                    roadbookAsset?.let { asset ->
                        AssetChip(icon = assetIcon(asset.type), label = asset.typeLabel(context), onClick = { onAssetTap(asset) })
                    }

                    // Perfil oficial (documento): «Perfil oficial» con GPX; si no, «Perfil».
                    profileAsset?.let { asset ->
                        AssetChip(
                            icon = assetIcon(asset.type),
                            label = stringResource(
                                if (bothProfiles) R.string.stage_doc_profile_official else R.string.stage_doc_profile
                            ),
                            onClick = { onAssetTap(asset) },
                        )
                    }

                    if (hasGpxProfile && headerContext != StageHeaderContext.PROFILE) {
                        AssetChip(
                            icon = CCIcons.Mountain,
                            label = stringResource(
                                if (bothProfiles) R.string.stage_doc_profile_interactive
                                else R.string.stage_doc_profile
                            ),
                            onClick = { navController.navigate("elevation_profile/${rd.id}") },
                        )
                    }

                    // Mapa oficial (documento): siempre «Mapa».
                    mapAsset?.let { asset ->
                        AssetChip(
                            icon = CCIcons.Map,
                            label = stringResource(R.string.stage_doc_map),
                            onClick = { onAssetTap(asset) },
                        )
                    }

                    if (hasRouteMap && headerContext != StageHeaderContext.MAP) {
                        AssetChip(
                            icon = CCIcons.Map,
                            label = stringResource(
                                if (bothMaps) R.string.stage_doc_map_interactive
                                else R.string.stage_doc_map
                            ),
                            onClick = { navController.navigate(Routes.routeMap(rd.id)) },
                        )
                    }

                    portsAsset?.let { asset ->
                        AssetChip(
                            icon = if (isSterrato) CCIcons.AssetSterrato else assetIcon(asset.type),
                            label = when {
                                isSterrato && isFrance -> stringResource(R.string.stage_doc_ribinou)
                                isSterrato -> stringResource(R.string.stage_doc_sterrato)
                                else -> asset.typeLabel(context)
                            },
                            onClick = { onAssetTap(asset) },
                        )
                    }

                    if (showNotifChip) {
                        StageNotificationChip(
                            raceDayId = rd.id,
                            isFollowing = followedStageIds.contains(rd.id),
                            app = app,
                        )
                    }

                    if (hasICalSubscribe) {
                        ICalChip(onClick = { addStageToCalendar(context, race, rd) })
                    }
                }
            }
        }
    }
}

// ─── Chip de notificaciones de jornada ────────────────────────────

@Composable
private fun StageNotificationChip(
    raceDayId: String,
    isFollowing: Boolean,
    app: CalendarioCiclismoApp,
) {
    val scope = rememberCoroutineScope()
    val haptic = rememberHaptics()
    val label = stringResource(R.string.race_notifications)
    val icon = if (isFollowing) CCIcons.BellFilled else CCIcons.Bell

    AssetChip(
        icon = icon,
        label = label,
        onClick = {
                haptic(Haptics.Event.Selection)
                scope.launch {
                    val current = app.preferences.snapshotFollowedStageIds().toMutableSet()
                    if (isFollowing) current.remove(raceDayId) else current.add(raceDayId)
                    app.preferences.setFollowedStageIds(current)
                    app.pushManager.syncCategories()
                }
        },
    )
}

// ─── Horario ──────────────────────────────────────────────────────

/**
 * Panel «Horario»: mismo panel y titular que Perfil, Puntos clave y
 * Televisión; horas a 16 seminegrita y rótulos a 13.
 */
@Composable
private fun TimeSection(
    rd: RaceDay,
    race: Race?,
    weather: RaceWeatherDisplay? = null,
    onOpenWeatherMap: (() -> Unit)? = null,
) {
    val startStr = rd.neutralStartTimeUtc?.let { DateFormatting.formatTimeLocal(it) }
    val finishStr = rd.estimatedFinishTimeUtc?.let { DateFormatting.formatTimeLocal(it) }
    val isItt = rd.primaryType == "itt"
    val isTtt = rd.primaryType == "ttt"
    val fem = race?.isFemale == true
    val startLabel = stringResource(
        when {
            isItt && fem -> R.string.stage_label_start_first_rider_female
            isItt -> R.string.stage_label_start_first_rider
            isTtt -> R.string.stage_label_start_first_team
            else -> R.string.stage_label_start_neutralized
        },
    )
    val finishLabel = stringResource(
        when {
            isItt && fem -> R.string.stage_label_finish_last_rider_female
            isItt -> R.string.stage_label_finish_last_rider
            isTtt -> R.string.stage_label_finish_last_team
            else -> R.string.stage_label_estimated_finish
        },
    )
    val times: @Composable () -> Unit = {
        Column(Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (startStr != null) {
                    TimeBlock(
                        time = startStr,
                        day = rd.neutralStartTimeUtc?.let { DateFormatting.otherDayLabel(it, rd.dateKey) },
                        label = startLabel,
                        modifier = Modifier.weight(1f),
                    )
                }
                if (startStr != null && finishStr != null) {
                    Icon(
                        imageVector = CCIcons.ArrowRight,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp),
                    )
                }
                if (finishStr != null) {
                    TimeBlock(
                        time = finishStr,
                        day = rd.estimatedFinishTimeUtc?.let { DateFormatting.otherDayLabel(it, rd.dateKey) },
                        label = finishLabel,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
            if (startStr == null && finishStr == null) {
                Text(
                    text = stringResource(R.string.stage_weather_no_schedule),
                    style = CCText.S14,
                    fontStyle = FontStyle.Italic,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
    if (weather == null) {
        StagePanel {
            CenteredPanelHeader(stringResource(R.string.stage_section_schedule))
            times()
        }
    } else {
        // Horario y Tiempo en dos columnas dentro de un mismo panel, también en
        // el móvil; los dos titulares comparten altura para alinear el divisor
        // y el contenido de cada columna queda centrado en vertical.
        StagePanel {
            Row(Modifier.height(IntrinsicSize.Min)) {
                Column(Modifier.weight(1f).fillMaxHeight()) {
                    CenteredPanelHeader(stringResource(R.string.stage_section_schedule))
                    HorizontalDivider()
                    Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { times() }
                }
                VerticalDivider()
                Column(Modifier.width(148.dp).fillMaxHeight()) {
                    CenteredPanelHeader(stringResource(R.string.stage_weather_title))
                    HorizontalDivider()
                    Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                        WeatherColumnBody(rd, weather, onOpenWeatherMap)
                    }
                }
            }
        }
    }
}

/** Titular de panel centrado (Horario, Tiempo), con la altura común de las cabeceras. */
@Composable
private fun CenteredPanelHeader(title: String) {
    Box(
        modifier = Modifier.fillMaxWidth().heightIn(min = PanelHeaderMinHeight).padding(horizontal = 8.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center,
    ) { PanelTitle(title) }
}

/** Hora, el día "(sáb.)" cuando cae en otra fecha que la jornada, y rótulo. */
@Composable
private fun TimeBlock(time: String, day: String?, label: String, modifier: Modifier = Modifier) {
    Column(modifier = modifier.semantics(mergeDescendants = true) {}, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = time,
            style = CCText.S16.copy(fontFeatureSettings = "tnum"),
            fontWeight = FontWeight.SemiBold,
        )
        if (day != null) {
            Text(
                text = "($day)",
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(
            text = label,
            style = CCText.S12,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
    }
}

// ─── Puntos clave del recorrido ────────────────────────────────

/** Ancho de la columna lateral de Puntos clave en pantallas anchas (330 px en la web). */
internal val StageSideColumnWidth = 330.dp

/** Filas de Puntos clave: lista completa, resumida, cuadros de Perfil, pie de cada cima y sectores. */
internal class KeyPointsData(
    val all: List<GuideRow>,
    val initial: List<GuideRow>,
    val wideRows: List<GuideRow>,
    val passageTimes: Boolean,
    val footBySummitKm: Map<Double, Double>,
    val sectorLengthByKm: Map<Double, Double>,
)

/**
 * Filas de Puntos clave, como `js/stage/profile.js`: sin la salida; la lista
 * resumida va sin pies de puerto (si solo hay poblaciones, todas menos los
 * pies; si no, las filas relevantes sin pies ni poblaciones, las seis
 * últimas). Los pies aparecen solo con «Ver todos». En la vista Perfil
 * (`wideRows`), se muestran de entrada todos los puntos reales sin recorte ni
 * pies de puerto.
 */
internal fun keyPointsFor(rd: RaceDay): KeyPointsData? {
    if (rd.isCancelledDay) return null
    val summits = rd.profileSummits.orEmpty()
    val waypoints = rd.profileWaypoints.orEmpty()
    if (summits.isEmpty() && waypoints.isEmpty()) return null
    val guide = SimplifiedGuide.build(
        distanceKm = rd.distanceKm ?: rd.elevationProfile?.distance,
        neutralStartTimeUtc = rd.neutralStartTimeUtc,
        estimatedFinishTimeUtc = rd.estimatedFinishTimeUtc,
        summits = summits,
        waypoints = waypoints,
        primaryType = rd.primaryType,
        realStartTimeUtc = rd.realStartTimeUtc,
    )
    val keyRows = guide.filter { it.type != "start" }
    if (keyRows.isEmpty()) return null
    val onlyTowns = keyRows.any { it.type == "town" } &&
        keyRows.all { it.type == "town" || it.type == "finish" }
    val relevant = keyRows.filter { it.type != "climb_foot" && it.type != "town" }
    val wideRows = if (onlyTowns) keyRows.filter { it.type != "climb_foot" } else relevant
    val initial = when {
        onlyTowns -> wideRows
        relevant.size > 6 -> relevant.takeLast(6)
        else -> relevant
    }
    val footBySummitKm = summits.mapNotNull { s ->
        val km = s.km ?: return@mapNotNull null
        val foot = s.startKm ?: return@mapNotNull null
        if (foot < km) km to foot else null
    }.toMap()
    val sectorLengthByKm = waypoints.mapNotNull { w ->
        val km = w.km ?: return@mapNotNull null
        val len = w.lengthKm ?: return@mapNotNull null
        if ((w.type == "cobblestone" || w.type == "sterrato") && len > 0.0) km to len else null
    }.toMap()
    return KeyPointsData(keyRows, initial, wideRows, SimplifiedGuide.hasGuide(guide), footBySummitKm, sectorLengthByKm)
}

@Composable
internal fun KeyPointsPanel(
    raceDay: RaceDay,
    data: KeyPointsData,
    selection: ProfileSelection,
    interactive: Boolean,
    onRowTap: (GuideRow, String) -> Unit,
    scrollable: Boolean,
    modifier: Modifier = Modifier,
    surface: Boolean = true,
) {
    var showAll by remember(raceDay.id) { mutableStateOf(false) }
    val theme = ProfileThemes.colors(ProfileThemes.name(null, raceDay.slug))
    val rows = if (showAll) data.all else data.initial
    val points = raceDay.elevationProfile?.points.orEmpty()
    val finishLabel = raceDay.localizedFinishLocation?.takeIf { it.isNotEmpty() }
        ?: raceDay.localizedStartLocation?.takeIf { it.isNotEmpty() }
    StagePanel(modifier, surface = surface) {
        PanelHeader(
            title = LocaleHolder.t("Puntos clave", "Key points"),
            actions = {
                if (data.all.size > data.initial.size) {
                    PanelTextAction(
                        label = if (showAll) LocaleHolder.t("Ver menos", "Show less")
                            else LocaleHolder.t("Ver todos", "Show all"),
                        onClick = { showAll = !showAll },
                    )
                }
            },
        )
        // Lista con desplazamiento nativo cuando el panel tiene alto máximo
        // (al lado del perfil); en columna, crece con su contenido.
        Column(
            modifier = if (scrollable) {
                Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState())
            } else Modifier,
        ) {
            rows.forEachIndexed { index, row ->
                if (index > 0) PanelDivider()
                val marked = interactive && selection.isMarked(row.km)
                val time = row.timeUtc?.takeIf { data.passageTimes }
                    ?.let { DateFormatting.formatTimeLocal(it) }
                    ?.let { if (row.isEstimated) "≈ $it" else it }
                if (row.type == "climb_foot") {
                    val footLabel = guideTypeLabel(row.type, row.label)
                    KeyPointFootRow(
                        row = row,
                        time = time,
                        marked = marked,
                        onClick = if (interactive) ({ onRowTap(row, footLabel) }) else null,
                    )
                } else {
                    val label = keyRowLabel(row, finishLabel)
                    val footKm = if (row.type == "summit") data.footBySummitKm[row.km] else null
                    val climbText = footKm?.let { foot ->
                        val stats = ProfileSegment.stats(points, foot, row.km) { km ->
                            ProfileSegment.interpolateAlt(points, km)
                        }
                        val length = "${ProfileSegment.formatKm(row.km - foot)} km"
                        if (stats != null) {
                            "$length ${LocaleHolder.t("al", "at")} ${ProfileSegment.formatGradient(stats.gradient)} %"
                        } else length
                    }
                    val small = listOfNotNull(time, climbText).joinToString(" · ").takeIf { it.isNotEmpty() }
                    KeyPointRow(
                        row = row,
                        label = label,
                        small = small,
                        marked = marked,
                        theme = theme,
                        onClick = if (interactive) ({ onRowTap(row, label) }) else null,
                    )
                }
            }
        }
    }
}

/** Columna de distancia a meta de Puntos clave (`5,25 em` a 14 px en la web). */
private val KeyPointKmWidth = 72.dp

@Composable
private fun keyPointKmText(row: GuideRow): String =
    row.kmToGo?.let { km ->
        if (km <= 0.05) "0 km" else "-${ProfileSegment.formatKm(maxOf(0.0, km))} km"
    }.orEmpty()

@Composable
private fun KeyPointRow(
    row: GuideRow,
    label: String,
    small: String?,
    marked: Boolean,
    onClick: (() -> Unit)?,
    theme: ProfileThemeColors,
) {
    // Relleno de `.stage-key-row` de la web (10 px arriba y abajo, 12 a los
    // lados) y de iOS, sin el alto mínimo de 72 dp de `ListItem`.
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(if (marked) Modifier.background(MaterialTheme.colorScheme.brandSoft) else Modifier)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .semantics { selected = marked }
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            text = keyPointKmText(row),
            style = CCText.S14.copy(fontFeatureSettings = "tnum"),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            modifier = Modifier.width(KeyPointKmWidth),
        )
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
            MetaText(text = label, style = CCText.S14, maxLines = 2, overflow = TextOverflow.Ellipsis)
            small?.let {
                MetaText(
                    text = it,
                    style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

/**
 * Pie de puerto (solo con «Ver todos»): fila secundaria más baja y en gris,
 * sin icono de marcador (un hueco en su lugar), con la distancia a meta en su
 * columna y «Pie de <puerto> · hora».
 */
@Composable
private fun KeyPointFootRow(
    row: GuideRow,
    time: String?,
    marked: Boolean,
    onClick: (() -> Unit)?,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val name = row.label?.let { stringResource(R.string.stage_guide_climb_foot, it) }
        ?: stringResource(R.string.stage_guide_climb_foot_generic)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(if (marked) Modifier.background(MaterialTheme.colorScheme.brandSoft) else Modifier)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .semantics { selected = marked }
            .padding(horizontal = 12.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = keyPointKmText(row),
            style = CCText.S12.copy(fontFeatureSettings = "tnum"),
            color = muted,
            maxLines = 1,
            modifier = Modifier.width(KeyPointKmWidth),
        )
        // Hueco del marcador: 8 + 20 + 8 dp, como en las filas de puntos.
        Spacer(Modifier.width(36.dp))
        MetaText(
            text = listOfNotNull(name, time).joinToString(" · "),
            style = CCText.S12,
            color = muted,
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
internal fun keyRowLabel(
    row: GuideRow,
    finishLabel: String?,
    omitSecondaryFinish: Boolean = false,
): String {
    val primary = if (row.type == "finish") {
        finishLabel ?: guideTypeLabel(row.type, row.label)
    } else guideTypeLabel(row.type, row.label)
    val secondary = row.secondaryType
        ?.takeUnless { omitSecondaryFinish && it == "finish" }
        ?.let { guideTypeLabel(it, row.secondaryLabel) }
    return secondary?.takeIf { it != primary }?.let { "$primary · $it" } ?: primary
}

/**
 * «Añadir al calendario» en su sitio de la barra de recursos, como enlace con
 * icono en gris y sin caja (`TextButton` nativo con la geometría de la celda).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ICalChip(onClick: () -> Unit) {
    val label = stringResource(R.string.stage_doc_add_to_calendar)
    val gray = MaterialTheme.colorScheme.onSurfaceVariant
    CompositionLocalProvider(
        LocalRippleConfiguration provides RippleConfiguration(color = MaterialTheme.colorScheme.onSurface),
    ) {
        TextButton(
            onClick = onClick,
            modifier = Modifier
                .widthIn(min = 100.dp)
                .height(60.dp),
            shape = RectangleShape,
            colors = ButtonDefaults.textButtonColors(contentColor = gray),
            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 7.dp),
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
            ) {
                Icon(CCIcons.Calendar, contentDescription = null, modifier = Modifier.size(14.dp))
                Text(
                    text = label,
                    style = CCText.S12,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

/**
 * Cifras del perfil para la columna lateral de las jornadas sin puntos clave,
 * como `mountStageProfile` (`js/stage/profile.js`): desnivel positivo, punto
 * más alto y punto más bajo, omitiendo los ausentes.
 */
internal fun profileSummaryRows(rd: RaceDay): List<Pair<String, String>> {
    if (rd.isCancelledDay) return emptyList()
    val profile = rd.elevationProfile ?: return emptyList()
    fun meters(value: Int, sign: String): String {
        val sep = LocaleHolder.t(".", ",")
        val digits = kotlin.math.abs(value).toString()
            .reversed().chunked(3).joinToString(sep).reversed()
        return "$sign$digits m"
    }
    return listOfNotNull(
        profile.elevationGain?.let { LocaleHolder.t("Desnivel positivo", "Elevation gain") to meters(it, "+") },
        profile.maxElevation?.let { LocaleHolder.t("Punto más alto", "Highest point") to meters(it, "") },
        profile.minElevation?.let { LocaleHolder.t("Punto más bajo", "Lowest point") to meters(it, "") },
    )
}

@Composable
private fun ProfileSummaryPanel(rows: List<Pair<String, String>>) {
    StagePanel {
        PanelHeader(title = LocaleHolder.t("Datos del perfil", "Profile data"))
        rows.forEachIndexed { index, (label, value) ->
            if (index > 0) PanelDivider()
            Box(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) {
                MetricRow(label, value)
            }
        }
    }
}

@Composable
private fun RaceMetricsSection(rd: RaceDay) {
    val timeLimit = if (rd.hasValidTimeLimit) RaceDay.formatDuration(rd.timeLimitSeconds) else null
    if (rd.competitiveDistanceKm == null && timeLimit == null) return

    StagePanel {
        PanelHeader(title = LocaleHolder.t("Datos de carrera", "Race data"))
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            rd.competitiveDistanceKm?.let {
                MetricRow(LocaleHolder.t("Distancia competitiva", "Competitive distance"), "${ProfileSegment.formatKm(it)} km")
            }
            timeLimit?.let { MetricRow(LocaleHolder.t("Fuera de control", "Time limit"), it) }
        }
    }
}

@Composable
private fun MetricRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = CCText.S14.copy(fontFeatureSettings = "tnum"), fontWeight = FontWeight.SemiBold)
    }
}

private fun guideMarkerColor(type: String, theme: ProfileThemeColors): Color = when (type) {
    "start" -> Color(0xFF3DBA6F)
    "finish" -> Color(0xFFE63D3D)
    // Cima, sprint y bonificación llevan los colores del tema de la carrera.
    "climb_foot", "summit" -> theme.cima
    "intermediate_sprint" -> theme.sprint
    "bonus_sprint" -> theme.bonus
    "intermediate_split" -> Color(0xFF1A5CA8)
    "cobblestone" -> Color(0xFF8C8C8C)
    "sterrato" -> Color(0xFFC4975A)
    else -> Color(0xFF8C8C8C)
}

/**
 * Marcador circular de una fila de la guía. Los glifos se dibujan con Canvas
 * (formas vectoriales blancas centradas y bien dimensionadas dentro del círculo),
 * salvo las categorías de puerto (HC/1..4/M/B/S), que van como texto centrado.
 * Espejo del `guideMarkerSVG` de la web (js/elevation-profile.js).
 */
@Composable
internal fun GuideMarker(
    type: String,
    category: String?,
    modifier: Modifier = Modifier,
    theme: ProfileThemeColors = ProfileThemes.colors(ProfileThemes.DEFAULT),
) {
    val circleColor = guideMarkerColor(type, theme)
    // Categoría de puerto o letra de sprint/bonif → texto centrado.
    val letter: String? = when (type) {
        "summit" -> category?.trim()?.takeIf { it.isNotEmpty() } ?: "M"
        "intermediate_sprint" -> "S"
        "bonus_sprint" -> "B"
        else -> null
    }
    val letterColor = when (type) {
        "bonus_sprint" -> theme.bonusText
        "intermediate_sprint" -> theme.sprintText
        else -> Color.White
    }
    Box(
        modifier = modifier.background(circleColor, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        if (letter != null) {
            Text(
                text = letter,
                color = letterColor,
                fontSize = if (letter.length >= 2) 10.sp else 12.sp,
                fontWeight = FontWeight.Bold,
                lineHeight = 12.sp,
            )
        } else {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val w = size.width
                val cx = w / 2f
                val cy = size.height / 2f
                val u = w / 20f // 1 unidad de diseño = 1/20 del diámetro (círculo Ø20)
                val white = Color.White
                fun p(x: Float, y: Float) = androidx.compose.ui.geometry.Offset(cx + x * u, cy + y * u)
                when (type) {
                    "start" -> {
                        // Triángulo "play" apuntando a la derecha.
                        val path = androidx.compose.ui.graphics.Path().apply {
                            moveTo(cx - 3.3f * u, cy - 5f * u)
                            lineTo(cx + 5f * u, cy)
                            lineTo(cx - 3.3f * u, cy + 5f * u)
                            close()
                        }
                        drawPath(path, white)
                    }
                    "finish" -> {
                        // Bandera de cuadros 2×2 (tile = 4 unidades → tablero 8×8).
                        val t = 4f * u
                        val x0 = cx - 4f * u
                        val y0 = cy - 4f * u
                        drawRect(white.copy(alpha = 0.3f),
                            topLeft = androidx.compose.ui.geometry.Offset(x0, y0),
                            size = androidx.compose.ui.geometry.Size(t * 2, t * 2))
                        drawRect(white,
                            topLeft = androidx.compose.ui.geometry.Offset(x0, y0),
                            size = androidx.compose.ui.geometry.Size(t, t))
                        drawRect(white,
                            topLeft = androidx.compose.ui.geometry.Offset(x0 + t, y0 + t),
                            size = androidx.compose.ui.geometry.Size(t, t))
                    }
                    "climb_foot" -> {
                        // Flecha ascendente (pie de puerto).
                        val sw = 1.7f * u
                        drawLine(white, p(-4f, 4f), p(4f, -4f), strokeWidth = sw,
                            cap = androidx.compose.ui.graphics.StrokeCap.Round)
                        drawLine(white, p(0.5f, -4f), p(4f, -4f), strokeWidth = sw,
                            cap = androidx.compose.ui.graphics.StrokeCap.Round)
                        drawLine(white, p(4f, -0.5f), p(4f, -4f), strokeWidth = sw,
                            cap = androidx.compose.ui.graphics.StrokeCap.Round)
                    }
                    "intermediate_split" -> {
                        // Cronómetro: manecilla vertical + horizontal + coronita.
                        val sw = 1.6f * u
                        drawLine(white, p(0f, -4f), p(0f, -0.6f), strokeWidth = sw,
                            cap = androidx.compose.ui.graphics.StrokeCap.Round)
                        drawLine(white, p(0f, 0f), p(2.6f, 0f), strokeWidth = sw,
                            cap = androidx.compose.ui.graphics.StrokeCap.Round)
                        drawLine(white, p(-2f, -7f), p(2f, -7f), strokeWidth = 1.5f * u,
                            cap = androidx.compose.ui.graphics.StrokeCap.Round)
                    }
                    "cobblestone", "sterrato" -> drawSurfaceGlyph(type, androidx.compose.ui.geometry.Offset(cx, cy), w)
                    else -> {
                        // Localidad / town: punto sólido.
                        drawCircle(white, radius = 2.6f * u, center = androidx.compose.ui.geometry.Offset(cx, cy))
                    }
                }
            }
        }
    }
}

@Composable
private fun guideTypeLabel(type: String, label: String?): String = when (type) {
    "start" -> stringResource(R.string.stage_guide_start)
    "finish" -> stringResource(R.string.stage_guide_finish)
    "climb_foot" -> label?.let { stringResource(R.string.stage_guide_climb_foot, it) }
        ?: stringResource(R.string.stage_guide_climb_foot_generic)
    "summit" -> label ?: stringResource(R.string.stage_guide_summit)
    "intermediate_sprint" -> label ?: stringResource(R.string.stage_guide_intermediate_sprint)
    "bonus_sprint" -> label ?: stringResource(R.string.stage_guide_bonus_sprint)
    "intermediate_split" -> label ?: stringResource(R.string.stage_guide_intermediate_split)
    "cobblestone" -> label ?: stringResource(R.string.stage_guide_cobblestone)
    "sterrato" -> label ?: stringResource(R.string.stage_guide_sterrato)
    "town" -> label ?: stringResource(R.string.stage_guide_town)
    else -> label ?: type
}

// ─── Retransmisión / Revive ───────────────────────────────────────

private fun isReviveBroadcast(b: Broadcast): Boolean {
    return RaceLogic.isReviveBroadcast(b)
}

private fun broadcastRegionLabel(country: String?): String? {
    if (country == null || country == "ALL") return null
    if (LocaleHolder.current.language != "en") {
        return when (country) {
            "UK_IE" -> "GB / IRL"
            "SCANDI" -> "ESCANDI"
            else -> country
        }
    }
    return when (country) {
        "EUROPA" -> "EUROPE"
        "UK_IE" -> "UK / IRL"
        "NORTEAM" -> "NORTH AM."
        else -> country
    }
}

/**
 * Panel de Televisión, como Puntos clave: cabecera con el título
 * («Televisión» o «Revive…»), la etiqueta «Sin confirmar» si procede y las
 * acciones «Live texto» y «Todas/Mi región» como texto en acento; emisiones
 * como filas separadas por filete. En pantallas anchas, dos columnas; con
 * una sola emisión, el panel ocupa media anchura (o el ancho del perfil si
 * Puntos clave va a su lado).
 */
@Composable
private fun BroadcastSection(
    raceDay: RaceDay,
    race: Race?,
    hasResults: Boolean,
    broadcasts: List<Broadcast>,
    allBroadcasts: List<Broadcast>,
    media: StageVideoLogic.MediaState,
    liveTextUrl: String?,
    profileWidthInset: Dp,
    columnGap: Dp,
    onExternalLinkTap: (String) -> Unit,
    fillWidth: Boolean = false,
) {
    var showAllBroadcasts by remember(raceDay.id) { mutableStateOf(false) }
    val regionalIds = remember(broadcasts) { broadcasts.mapTo(mutableSetOf()) { it.id } }
    val hasHiddenBroadcasts = allBroadcasts.any { it.id !in regionalIds }

    // Revive aparece con clasificaciones de esta jornada y una emisión recuperable.
    // Conserva el filtro regional y no ofrece el selector «Todas». No repite lo
    // que ya está en Vídeos (la emisión de YouTube convertida).
    val hasReviveBroadcast = media.hasRevive

    val selectedBroadcasts = if (showAllBroadcasts) allBroadcasts else broadcasts
    val visibleBroadcasts = if (hasReviveBroadcast) media.revive else selectedBroadcasts
    val showNoRegion = visibleBroadcasts.isEmpty() && hasHiddenBroadcasts && !showAllBroadcasts
    // Solo Live texto: sin emisiones ni estado de TV pendiente o confirmado, el
    // panel indica que no hay televisión en lugar de quedarse vacío.
    val noTelevisionText = when {
        liveTextUrl == null || hasReviveBroadcast ||
            visibleBroadcasts.isNotEmpty() || hasHiddenBroadcasts -> null
        raceDay.tvStatus == null || raceDay.tvStatus == "none" ->
            stringResource(R.string.stage_broadcast_none)
        raceDay.tvStatus == "unavailable_es" -> stringResource(R.string.tv_badge_no_tv_spain)
        else -> null
    }

    val title = if (hasReviveBroadcast) {
        if (race?.isOneDay == true) stringResource(R.string.stage_section_broadcast_revive_one_day)
        else stringResource(R.string.stage_section_broadcast_revive_stage)
    } else {
        LocaleHolder.t("Televisión", "TV")
    }

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val wide = maxWidth >= BroadcastTwoColumnMinWidth
        val rowCount = visibleBroadcasts.size + if (showNoRegion || noTelevisionText != null) 1 else 0
        val single = rowCount <= 1
        val panelWidth = when {
            fillWidth || !wide || !single -> maxWidth
            profileWidthInset > 0.dp -> maxWidth - profileWidthInset
            else -> (maxWidth - columnGap) / 2
        }
        val columns = if (wide && !single) 2 else 1
        StagePanel(Modifier.width(panelWidth)) {
            PanelHeader(
                title = title,
                titleExtra = {
                    if (!hasReviveBroadcast && raceDay.tvStatus == "pending") {
                        TVBadge(tvStatus = "pending", broadcasts = emptyList())
                    }
                },
                actions = {
                    if (liveTextUrl != null) {
                        PanelTextAction(
                            label = stringResource(R.string.asset_live_text),
                            onClick = { onExternalLinkTap(liveTextUrl) },
                        )
                    }
                    if (hasHiddenBroadcasts && !hasReviveBroadcast) {
                        PanelTextAction(
                            label = if (showAllBroadcasts) {
                                stringResource(R.string.stage_broadcast_filter_region)
                            } else {
                                stringResource(R.string.stage_broadcast_filter_all)
                            },
                            onClick = { showAllBroadcasts = !showAllBroadcasts },
                        )
                    }
                },
            )
            if (showNoRegion) {
                ListItem(
                    colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                    headlineContent = {
                        Text(
                            text = stringResource(R.string.stage_broadcast_no_region),
                            style = CCText.S14,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    },
                )
            }
            if (noTelevisionText != null) {
                ListItem(
                    colors = ListItemDefaults.colors(containerColor = Color.Transparent),
                    headlineContent = {
                        Text(
                            text = noTelevisionText,
                            style = CCText.S14,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    },
                )
            }
            visibleBroadcasts.chunked(columns).forEachIndexed { index, pair ->
                if (index > 0 || showNoRegion) PanelDivider()
                val rowContent: @Composable (Broadcast, Modifier) -> Unit = { b, m ->
                    BroadcastRow(
                        b,
                        isRevive = hasReviveBroadcast,
                        hasResults = hasResults,
                        showsRegion = showAllBroadcasts && !hasReviveBroadcast,
                        onExternalLinkTap = onExternalLinkTap,
                        modifier = m,
                    )
                }
                if (columns == 2) {
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
                        rowContent(pair[0], Modifier.weight(1f))
                        VerticalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        if (pair.size > 1) rowContent(pair[1], Modifier.weight(1f))
                        else Spacer(Modifier.weight(1f))
                    }
                } else {
                    rowContent(pair[0], Modifier.fillMaxWidth())
                }
            }
        }
    }
}

/** Ancho a partir del cual Televisión reparte las emisiones en dos columnas (761 px en la web). */
private val BroadcastTwoColumnMinWidth = 600.dp

/**
 * Fila de emisión de 48 dp, como en iOS y la web: emisora (14 normal, hasta
 * dos líneas) con el icono de información de la nota y, con «Todas», su región
 * como etiqueta neutra; a la derecha, en una línea, la hora (gris, cifras
 * tabulares) y «Ver ↗». Sin relleno vertical: la acción de 48 dp fija el alto.
 * Compartida con Ciclocross.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun BroadcastRow(
    b: Broadcast,
    isRevive: Boolean = false,
    hasResults: Boolean = false,
    showsRegion: Boolean = false,
    onExternalLinkTap: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val url = b.url?.takeIf { it.isNotEmpty() }
    val channelFallback = stringResource(R.string.stage_broadcast_channel_fallback)
    val note = b.note?.takeIf {
        it.isNotEmpty() && RaceLogic.shouldShowBroadcastNote(hasResults, isRevive, b.showInRevive)
    }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .semantics(mergeDescendants = true) {}
            .padding(start = 16.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = b.channel ?: channelFallback,
                style = CCText.S14,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            note?.let { BroadcastNoteButton(it) }
            if (showsRegion) {
                broadcastRegionLabel(b.country)?.let { region ->
                    Text(
                        text = region,
                        style = CCText.S12,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        modifier = Modifier
                            .background(neutralFill, RoundedCornerShape(CCRadius.Control))
                            .padding(horizontal = 6.dp, vertical = 2.dp),
                    )
                }
            }
        }
        if (url != null || (!isRevive && b.startTimeLocal != null)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                if (!isRevive) {
                    b.startTimeLocal?.let { time ->
                        Text(
                            text = time,
                            style = CCText.S14.copy(fontFeatureSettings = "tnum"),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                        )
                    }
                }
                if (url != null) {
                    PanelTextAction(
                        label = "${LocaleHolder.t("Ver", "Watch")} ↗︎",
                        onClick = { onExternalLinkTap(url) },
                    )
                }
            }
        }
    }
}

/** Nota de la emisión tras un icono de información: se muestra al pulsarlo. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BroadcastNoteButton(note: String) {
    val tooltipState = rememberTooltipState(isPersistent = true)
    val scope = rememberCoroutineScope()
    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Below),
        tooltip = { PlainTooltip { Text(note, style = CCText.S12) } },
        state = tooltipState,
    ) {
        IconButton(
            onClick = { scope.launch { tooltipState.show() } },
            modifier = Modifier.size(32.dp),
        ) {
            Icon(
                imageVector = CCIcons.Info,
                contentDescription = note,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp),
            )
        }
    }
}

// ─── Documentación ────────────────────────────────────────────────
// AssetChip vive ahora en `ui/components/AssetChip.kt` para reusar el estilo
// en RaceScreen (web oficial, inscritos) con paridad total con StageScreen.

@Composable
// Los iconos de la tira de la web (`_ACT_SVGS` de js/shared.js).
private fun assetIcon(type: String?): ImageVector = when (type) {
    "technicalGuide" -> CCIcons.AssetTechnicalGuide
    "startOrder" -> CCIcons.AssetStartOrder
    "profile" -> CCIcons.Mountain
    "map" -> CCIcons.Map
    "roadbook" -> CCIcons.AssetRoadbook
    "ports" -> CCIcons.AssetPorts
    "live_text" -> CCIcons.Message
    "pave" -> CCIcons.Grid3x3
    "startlist" -> ImageVector.vectorResource(R.drawable.ic_startlist_bib)
    else -> CCIcons.File
}

// ─── Descripción / Bonificaciones / Notas ─────────────────────────

/**
 * Panel de descripción: título a 16 seminegrita («Info de la etapa» o
 * «Descripción de la carrera»), el texto y, dentro del mismo panel, las filas
 * «Bonificaciones» y «Notas», sin doble filete.
 */
@Composable
private fun DescriptionPanel(
    title: String,
    body: String?,
    bonuses: String?,
    notes: String?,
    showAutoTranslationNotice: Boolean,
    modifier: Modifier = Modifier,
) {
    val paragraphs = remember(body) {
        body.orEmpty().split("\n").filter { it.trim().replace(" ", "").isNotEmpty() }
    }
    StagePanel(modifier) {
        PanelHeader(
            title = title,
            titleExtra = {
                if (showAutoTranslationNotice) {
                    Text(
                        text = "AI translated from Spanish, might contain errors",
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                }
            },
        )
        var hasContent = false
        if (paragraphs.isNotEmpty()) {
            hasContent = true
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                paragraphs.forEach { para ->
                    MarkdownText(
                        source = para,
                        style = CCText.S14,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
        }
        listOfNotNull(
            bonuses?.let { stringResource(R.string.stage_section_bonuses) to it },
            notes?.let { stringResource(R.string.stage_section_notes) to it },
        ).forEach { (label, value) ->
            if (hasContent) PanelDivider()
            hasContent = true
            // Rótulo en su columna a la izquierda, como en iOS y la web: encima
            // del texto, con el mismo gris, no se distinguía de él.
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    label,
                    style = CCText.S12,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier
                        .width(160.dp)
                        .alignByBaseline()
                        .semantics { heading() },
                )
                MarkdownText(
                    source = value,
                    style = CCText.S14,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f).alignByBaseline(),
                )
            }
        }
    }
}

// ─── State ────────────────────────────────────────────────────────

internal data class StageData(
    val raceDay: RaceDay,
    val race: Race?,
    val broadcasts: List<Broadcast>,
    val allBroadcasts: List<Broadcast>,
    val assets: List<Asset>,
    val videos: List<RaceDayVideo> = emptyList(),
    val weather: app.calendariociclismo.android.data.model.RaceWeather? = null,
    val hasStartlist: Boolean = false,
    val siblings: List<RaceDay> = emptyList(),
    val hasInhouseResults: Boolean = false,
    val hasActualResults: Boolean = false,
    val resultsStageNumber: Int? = null,
    val prevHasInhouse: Boolean = false,
    val prevResultsStageNumber: Int? = null,
)

private sealed class StageState {
    data object Loading : StageState()
    data class Error(val message: String) : StageState()
    data class Ready(val data: StageData) : StageState()
}

/** Glifo compartido por la guía, el perfil y sus etiquetas. */
internal fun androidx.compose.ui.graphics.drawscope.DrawScope.drawSurfaceGlyph(
    type: String,
    center: androidx.compose.ui.geometry.Offset,
    diameter: Float,
) {
    val cx = center.x
    val cy = center.y
    val u = diameter / 20f
    val white = Color.White
    fun p(x: Float, y: Float) = androidx.compose.ui.geometry.Offset(cx + x * u, cy + y * u)
    when (type) {
        "cobblestone" -> {
            // Pavé: rejilla 3 × 3, la misma del mapa y del perfil.
            val sw = 1.2f * u
            drawPath(paveGridPath(4.4f * u, cx, cy), white, style = androidx.compose.ui.graphics.drawscope.Stroke(
                width = sw, cap = androidx.compose.ui.graphics.StrokeCap.Round,
                join = androidx.compose.ui.graphics.StrokeJoin.Round))
        }
        "sterrato" -> {
            // Sterrato: tres guijarros.
            val sw = 1.2f * u
            val st = androidx.compose.ui.graphics.drawscope.Stroke(width = sw)
            fun ellipse(cxr: Float, cyr: Float, rx: Float, ry: Float) {
                drawOval(white,
                    topLeft = androidx.compose.ui.geometry.Offset(cx + (cxr - rx) * u, cy + (cyr - ry) * u),
                    size = androidx.compose.ui.geometry.Size(rx * 2 * u, ry * 2 * u), style = st)
            }
            ellipse(-3f, 2.5f, 2.5f, 1.65f)
            ellipse(2.5f, 2.5f, 2.2f, 1.55f)
            ellipse(0f, -1.7f, 2.5f, 1.65f)
        }
    }
}

package app.calendariociclismo.android.ui.today

import app.calendariociclismo.android.ui.search.CCSearchButton
import androidx.compose.material.icons.filled.Check
import app.calendariociclismo.android.ui.components.ThemeToggleButton
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import app.calendariociclismo.android.ui.components.FinishedVideoTargets
import app.calendariociclismo.android.ui.components.FinishedVideoAction
import app.calendariociclismo.android.ui.components.RoadFiltersMenu
import app.calendariociclismo.android.ui.components.TodayFiltersTipAnchor
import app.calendariociclismo.android.ui.components.TodaySortTipAnchor
import app.calendariociclismo.android.ui.components.TodayTipDiscipline
import app.calendariociclismo.android.ui.components.rememberTodayTips
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.SwapVert
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Tv
import androidx.compose.material.icons.outlined.Bedtime
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.IconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.IntrinsicMeasurable
import androidx.compose.ui.layout.IntrinsicMeasureScope
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layoutId
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.layout.MultiContentMeasurePolicy
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.delay
import androidx.navigation.NavController
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.EnrichedRaceDay
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.ui.startlist.BibSearchSheet
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CCHeaderBrand
import app.calendariociclismo.android.ui.components.HomeDiscipline
import app.calendariociclismo.android.ui.components.HomeDisciplineSwitch
import app.calendariociclismo.android.ui.components.CategoryBadge
import app.calendariociclismo.android.ui.components.RaceCompetitionButton
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.MiniElevationProfile
import app.calendariociclismo.android.ui.components.PlaceholderItem
import app.calendariociclismo.android.ui.components.PlaceholderModalOverlay
import app.calendariociclismo.android.ui.components.WaitingResultsIndicator
import app.calendariociclismo.android.ui.components.RaceActionBadge
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.stageTypeAnnotated
import app.calendariociclismo.android.ui.components.TVBadge
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.AdaptiveWidthClass
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.colorFromHex
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.NetworkMonitor
import app.calendariociclismo.android.util.RaceLogic
import app.calendariociclismo.android.util.openBroadcastUrl
import app.calendariociclismo.android.util.rememberHaptics
import kotlinx.coroutines.launch
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.components.appendMetaSeparator

/**
 * [onSelectCyclocross]: dentro de la pestaña Hoy, que alterna la agenda de
 * Ciclocross y Hoy de carretera, la cabecera lleva el conmutador «CX | Ruta».
 * Nulo sin Ciclocross (del primer lunes de marzo al tercer lunes de agosto).
 */
@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun TodayScreen(
    navController: NavController,
    onSelectCyclocross: (() -> Unit)? = null,
    highlights: HighlightsBannerState? = null,
    isRoadPinned: Boolean = false,
    onToggleRoadPin: (() -> Unit)? = null,
    initialDateKey: String? = null,
) {
    val app = rememberApp()
    val haptic = rememberHaptics()
    val vm: TodayViewModel = viewModel(
        factory = TodayViewModelFactory(app.repository, app.preferences)
    )
    LaunchedEffect(initialDateKey) {
        if (initialDateKey != null && initialDateKey != vm.state.value.dateKey) {
            vm.navigateTo(initialDateKey)
        }
    }
    val scope = rememberCoroutineScope()
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val state by vm.state.collectAsState()
    val data = remember(state) { vm.visibleData() }
    var placeholderItem by remember { mutableStateOf<PlaceholderItem?>(null) }
    // Carrera de la hoja «Busca dorsal».
    var bibSearchRace by remember { mutableStateOf<Race?>(null) }
    // Jornadas visibles con resultados in-house (raceDayId → stageNumber): el
    // acceso de esas etapas navega a la pantalla nativa. Sin clasificación
    // publicada, Hoy mantiene «Esperando resultados» y no ofrece enlaces
    // provisionales a proveedores externos.
    var inhouseByDay by remember { mutableStateOf<Map<String, Int?>>(emptyMap()) }
    // Burbujas de la primera visita (Filtros y Ordenar), con la agenda cargada.
    val todayTips = rememberTodayTips(TodayTipDiscipline.Road, ready = state.data != null)
    // Cargar el mapa de jornadas con resultados in-house de las carreras visibles
    // (clave para redirigir el trofeo). Se recalcula al cambiar el día/filtro.
    // Agrupa por carrera y pasa sus jornadas para resolver el caso de un día/
    // general (la stage 'gc' no trae raceDayId). Clave = raceId + el raceDayId
    // de cada jornada, para que el efecto reaccione al cambiar de día.
    val visibleByRace = data?.raceDays
        ?.filter { it.race != null }
        ?.groupBy { it.race!!.id }
        ?: emptyMap()
    val visibleKey = visibleByRace.keys.sorted().joinToString(",") +
        "|" + (data?.raceDays?.joinToString(",") { it.id } ?: "")
    LaunchedEffect(visibleKey, state.refreshToken) {
        if (visibleByRace.isEmpty()) { inhouseByDay = emptyMap(); return@LaunchedEffect }
        // Una sola consulta para todas las carreras visibles.
        val daysByRace = visibleByRace.mapValues { (_, days) -> days.map { it.raceDay.id to it.raceDay.stageNumber } }
        val cancelled = visibleByRace.values.flatten()
            .filter { it.raceDay.isCancelledDay }.map { it.raceDay.id }.toSet()
        inhouseByDay = app.repository.inhouseStagesForRaces(daysByRace, cancelled)
    }

    // Al recuperar conectividad, recargar automáticamente si estamos mostrando
    // un error o no tenemos datos — equivalente al `onChange(of: network.isOnline)`
    // de iOS. El usuario no debería tener que cambiar de día para ver los datos
    // frescos tras recuperar la red.
    val context = LocalContext.current
    LaunchedEffect(Unit) {
        var wasOffline = false
        NetworkMonitor.online(context).collect { online ->
            if (!online) {
                wasOffline = true
            } else if (wasOffline) {
                wasOffline = false
                val s = vm.state.value
                val needsReload = s.error != null || s.data == null
                if (needsReload && !s.isLoading && !s.isRefreshing) {
                    vm.refresh()
                }
            }
        }
    }

    // Auto-avance de medianoche: el día por defecto es la fecha local del usuario.
    // Si deja la app abierta y cruza la medianoche local (latido de 60 s) o vuelve
    // a primer plano (ON_RESUME), pasa solo al día nuevo — pero SOLO si está viendo
    // "hoy" (la lógica de respetar la navegación manual vive en el ViewModel).
    var statusNow by remember { mutableStateOf(java.time.Instant.now()) }
    val lifecycleOwner = LocalLifecycleOwner.current
    LaunchedEffect(lifecycleOwner) {
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            statusNow = java.time.Instant.now()
            vm.advanceIfNewLocalDay()
            vm.refreshAutomatically()
            while (true) {
                delay(60_000)
                statusNow = java.time.Instant.now()
                vm.advanceIfNewLocalDay()
                vm.refreshAutomatically()
            }
        }
    }

    // Analytics con parámetros
    LaunchedEffect(state.filter, state.sortMode) {
        app.analytics.logScreenView(
            "today",
            android.os.Bundle().apply {
                putString("category_filter", state.filter.encoded)
                putString("sort_mode", state.sortMode.id)
            },
        )
    }

    // Slide animation state
    val contentOffsetX = remember { Animatable(0f) }
    var isAnimatingNav by remember { mutableStateOf(false) }
    var contentWidthPx by remember { mutableStateOf(0f) }

    val todayButtonLabel = stringResource(R.string.today_button_today)
    Box(modifier = Modifier.fillMaxSize()) {
    Scaffold { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding)) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = CCLayout.TopBarHeight)
                    .padding(horizontal = CCLayout.PageSide),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                // Con el conmutador «CX | Ruta», solo los símbolos.
                CCHeaderBrand(
                    showsTitle = onSelectCyclocross == null,
                    modifier = Modifier
                        .semantics { contentDescription = todayButtonLabel }
                        .clickable(role = Role.Button) {
                            haptic(Haptics.Event.Navigation)
                            val target = vm.currentDayKey()
                            val forward = target >= state.dateKey
                            scope.launch {
                                animateDayNavigation(contentOffsetX, contentWidthPx, forward, { isAnimatingNav = it }) {
                                    vm.navigateTo(target)
                                }
                            }
                        },
                )
                Spacer(Modifier.weight(1f))
                if (onSelectCyclocross != null) {
                    HomeDisciplineSwitch(
                        selection = HomeDiscipline.ROAD,
                        onSelect = { if (it == HomeDiscipline.CYCLOCROSS) onSelectCyclocross() },
                        isRoadPinned = isRoadPinned,
                        onToggleRoadPin = onToggleRoadPin,
                    )
                    Spacer(Modifier.width(4.dp))
                }
                CCSearchButton()
                ThemeToggleButton()
                IconButton(
                    onClick = {
                        haptic(Haptics.Event.Navigation)
                        navController.navigate(Routes.SETTINGS) { launchSingleTop = true }
                    },
                    modifier = Modifier.size(44.dp),
                ) {
                    Icon(
                        imageVector = CCIcons.Settings,
                        contentDescription = LocaleHolder.t("Ajustes", "Settings"),
                        tint = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.size(22.dp),
                    )
                }
            }
            // Con el conmutador, el cintillo común de la pestaña inicial.
            TodayHighlightsBanner(navController = navController, state = highlights)

            // Las carreras de Campeonatos Nacionales (uciCategory='CN') se muestran
            // como cualquier otra carrera del día. La rejilla país×prueba sigue
            // accesible aparte, pero no sustituye ni oculta nada en Hoy.

            // Sin límite de fechas: la tira abarca ±10 años (LazyRow, solo se
            // componen los días visibles) y se ancla en un centro que solo cambia
            // si el día elegido sale de ella, de modo que el usuario se desplaza
            // tantos días como quiera sin que la tira se rehaga a cada selección.
            var anchor by remember { mutableStateOf(state.dateKey) }
            if (kotlin.math.abs(java.time.temporal.ChronoUnit.DAYS.between(
                    java.time.LocalDate.parse(anchor), java.time.LocalDate.parse(state.dateKey))) > DATE_BAR_SPAN - 60) anchor = state.dateKey
            val dateKeys = remember(anchor) {
                DateFormatting.dateRangeAround(anchor, offset = DATE_BAR_SPAN).filter { it >= DateFormatting.EARLIEST_ROAD_DATE }
            }
            DateBarWithControls(
                selectedDateKey = state.dateKey,
                isToday = state.dateKey == vm.currentDayKey(),
                dateKeys = dateKeys,
                canGoPrevious = state.dateKey > DateFormatting.EARLIEST_ROAD_DATE,
                canGoNext = true,
                onSelect = { newDate ->
                    haptic(Haptics.Event.Navigation)
                    val forward = newDate > state.dateKey
                    scope.launch {
                        animateDayNavigation(contentOffsetX, contentWidthPx, forward, { isAnimatingNav = it }) {
                            vm.navigateTo(newDate)
                        }
                    }
                },
                onPrevious = {
                    haptic(Haptics.Event.Navigation)
                    scope.launch {
                        animateDayNavigation(contentOffsetX, contentWidthPx, false, { isAnimatingNav = it }) {
                            vm.navigateToPreviousDay()
                        }
                    }
                },
                onToday = {
                    haptic(Haptics.Event.Navigation)
                    val target = vm.currentDayKey()
                    val forward = target >= state.dateKey
                    scope.launch {
                        animateDayNavigation(contentOffsetX, contentWidthPx, forward, { isAnimatingNav = it }) {
                            vm.navigateTo(target)
                        }
                    }
                },
                onNext = {
                    haptic(Haptics.Event.Navigation)
                    scope.launch {
                        animateDayNavigation(contentOffsetX, contentWidthPx, true, { isAnimatingNav = it }) {
                            vm.navigateToNextDay()
                        }
                    }
                },
            )
            // Fila de la fecha, como en iOS: día y mes a la izquierda (la tira ya
            // muestra el día de la semana) y «Categoría» y «Ordenar» a la derecha.
            // Los desplegables conservan su ancho; si no cabe, se acorta la fecha.
            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = DateFormatting.formatDayMonth(state.dateKey),
                    style = CCText.S14,
                    fontWeight = FontWeight.Medium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f).padding(start = 12.dp),
                )
                TodayFiltersTipAnchor(todayTips) {
                    RoadFiltersMenu(
                        filter = state.filter,
                        onChange = {
                            haptic(Haptics.Event.Selection)
                            vm.setFilter(it)
                        },
                    )
                }
                TodaySortTipAnchor(todayTips) {
                    SortMenu(
                        current = state.sortMode,
                        options = TodayViewModel.SortMode.entries,
                        labelRes = { it.labelRes },
                        onPick = {
                            if (it != state.sortMode) haptic(Haptics.Event.Selection)
                            vm.setSortMode(it)
                        },
                    )
                }
            }
            // Filete bajo la fila de la fecha, como en iOS: separa la cabecera fija
            // de la lista que se desplaza.
            HorizontalDivider(modifier = Modifier.padding(top = 4.dp), color = MaterialTheme.colorScheme.outlineVariant)
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .onSizeChanged { contentWidthPx = it.width.toFloat() }
                    .graphicsLayer { translationX = contentOffsetX.value }
                    .clipToBounds()
                    .daySwipeNavigation(
                        key = Unit,
                        canNavigate = { !isAnimatingNav },
                    ) { forward ->
                        haptic(Haptics.Event.Navigation)
                        scope.launch {
                            animateDayNavigation(
                                contentOffsetX, contentWidthPx, forward,
                                { isAnimatingNav = it },
                            ) {
                                if (forward) vm.navigateToNextDay() else vm.navigateToPreviousDay()
                            }
                        }
                    },
            ) {
                PullToRefreshBox(
                    isRefreshing = state.isRefreshing,
                    onRefresh = { vm.refresh() },
                    modifier = Modifier.fillMaxSize(),
                ) {
                    when {
                        (state.isLoading && data == null) || (state.resolvingJump && data?.raceDays.isNullOrEmpty()) -> RouteLoadingView(
                            message = stringResource(R.string.loading),
                            title = LocaleHolder.t("Carreras de hoy", "Today's races"),
                        )
                        state.error != null && data == null -> CenteredText(state.error?.takeIf { it.isNotEmpty() } ?: stringResource(R.string.startlist_error_unknown))
                        data == null || data.raceDays.isEmpty() -> DayEmptyState(
                            title = stringResource(R.string.today_empty_title),
                            body = stringResource(R.string.today_empty_body),
                            nextLabel = stringResource(R.string.today_empty_next_race),
                            nextRaceDate = state.nextRaceDate,
                            onNextRaceDay = {
                                haptic(Haptics.Event.Navigation)
                                scope.launch {
                                    animateDayNavigation(
                                        contentOffsetX, contentWidthPx, true,
                                        { isAnimatingNav = it },
                                    ) { vm.navigateToNextRaceDay() }
                                }
                            },
                        )
                        else -> BoxWithConstraints(Modifier.fillMaxSize()) {
                            val columns = AdaptiveLayoutPolicy.feedColumns(maxWidth.value, adaptiveInfo)
                            // Las destacadas solo cambian el orden: misma tarjeta y
                            // misma columna. Una tarjeta suelta, también la única del
                            // día, conserva media anchura a la izquierda, como Resultados.
                            val rows = AdaptiveLayoutPolicy.rows(data.raceDays, columns)
                            val isPhone = adaptiveInfo.widthClass == AdaptiveWidthClass.Compact
                            val renderDay: @Composable (EnrichedRaceDay, Modifier) -> Unit = { day, cardModifier ->
                                // In-house: si la jornada tiene clasificación propia, el
                                // acceso va a la pantalla nativa.
                                val inhouseStage = inhouseByDay[day.id]
                                val hasInhouse = inhouseByDay.containsKey(day.id)
                                // Revive/TV solo acompaña a Resultados: alcanzar
                                // la hora de meta sin clasificaciones no lo activa.
                                // Vídeos propios y emisión íntegra (docs/plans/videos-5-2.md):
                                // con los dos, el botón de TV es un menú «Vídeos» / «Completa».
                                val videoTargets = FinishedVideoTargets.of(day, hasInhouse)
                                val reviveUrl = videoTargets.reviveUrl
                                val raceState = RaceLogic.todayRaceState(
                                    day.raceDay,
                                    hasInhouseResults = hasInhouse,
                                    now = statusNow,
                                )
                                val isWaiting = raceState == RaceLogic.TodayRaceState.WAITING
                                val showsFinishTime = state.sortMode == TodayViewModel.SortMode.FINISH_TIME ||
                                    raceState == RaceLogic.TodayRaceState.RUNNING
                                val isFinalStage = day.race?.isStageRace == true &&
                                    !day.raceDay.isRestDay &&
                                    !day.raceDay.isCancelledDay &&
                                    day.raceDay.dateKey == day.race?.endDate
                                RaceCard(
                                    day = day,
                                    femaleOnly = state.filter.femaleOnly,
                                    modifier = cardModifier,
                                    isFinalStage = isFinalStage,
                                    showsFinishTimeOnly = showsFinishTime,
                                    isWaitingForResults = isWaiting,
                                    isPhone = isPhone,
                                    now = statusNow,
                                    onShowResults = if (hasInhouse && day.race != null) { {
                                        haptic(Haptics.Event.PrimaryAction)
                                        navController.navigate(Routes.results(day.race!!.id, inhouseStage, suffix = day.raceDay.stageSuffix))
                                    } } else null,
                                    onRevive = reviveUrl?.let { url -> {
                                        haptic(Haptics.Event.PrimaryAction)
                                        openBroadcastUrl(context, url)
                                    } },
                                    onShowVideos = if (videoTargets.hasVideos) { {
                                        haptic(Haptics.Event.Navigation)
                                        navController.navigate(Routes.stage(day.raceDay.id, raceId = day.raceDay.raceId,
                                            title = Routes.jornadaTitle(day.race?.localizedName, day.raceDay), section = "videos"))
                                    } } else null,
                                    onShowStartlist = if (day.race?.startlistImportedAt != null) { {
                                        haptic(Haptics.Event.PrimaryAction)
                                        navController.navigate(Routes.startlist(day.race!!.id))
                                    } } else null,
                                    onSearchBib = if (raceState == RaceLogic.TodayRaceState.RUNNING) { {
                                        haptic(Haptics.Event.PrimaryAction)
                                        bibSearchRace = day.race
                                    } } else null,
                                    onShowStartOrder = {
                                        haptic(Haptics.Event.PrimaryAction)
                                        navController.navigate(Routes.startOrder(day.raceDay.id))
                                    },
                                    onShowCompetition = if (day.race?.isStageRace == true && day.race?.startDate != day.race?.endDate) { {
                                        haptic(Haptics.Event.Navigation)
                                        navController.navigate(Routes.race(day.race!!.id))
                                    } } else null,
                                    onClick = {
                                        haptic(Haptics.Event.Navigation)
                                        val race = day.race
                                        when {
                                            day.isPlaceholder && race != null ->
                                                placeholderItem = PlaceholderItem(race, day.raceDay)
                                            race?.isCancelled == true ->
                                                placeholderItem = PlaceholderItem(race, day.raceDay)
                                            else -> navController.navigate(Routes.stage(day.id, title = Routes.jornadaTitle(race?.localizedName, day.raceDay)))
                                        }
                                    },
                                )
                            }
                            LazyColumn(
                                contentPadding = PaddingValues(start = CCLayout.PageSide, end = CCLayout.PageSide, top = CCLayout.PageTop, bottom = 8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                items(rows, key = { row -> row.items.joinToString("|") { it.id } }) { row ->
                                    if (columns == 1 || row.spansAllColumns) {
                                        renderDay(row.items.first(), Modifier)
                                    } else {
                                        // Misma altura para las tarjetas de la fila: la fila
                                        // toma el alto de la más alta (rejilla de la web).
                                        Row(
                                            modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            row.items.forEach { day ->
                                                Box(Modifier.weight(1f).fillMaxHeight()) { renderDay(day, Modifier.fillMaxHeight()) }
                                            }
                                            repeat(columns - row.items.size) { Spacer(Modifier.weight(1f)) }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    PlaceholderModalOverlay(
        item = placeholderItem,
        onDismiss = { placeholderItem = null },
    )
    bibSearchRace?.let { race ->
        BibSearchSheet(
            race = race,
            onDismiss = { bibSearchRace = null },
            onShowFullList = {
                bibSearchRace = null
                navController.navigate(Routes.startlist(race.id))
            },
        )
    }
    }
}

/** Menú «Ordenar» de Hoy, compartido por carretera y Ciclocross. */
@Composable
internal fun <T> SortMenu(
    current: T,
    options: List<T>,
    labelRes: (T) -> Int,
    onPick: (T) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    val label = stringResource(labelRes(current))
    val actionLabel = stringResource(R.string.today_sort_action)
    Box(modifier = Modifier.padding(end = 4.dp)) {
        CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides 0.dp) {
            TextButton(
                onClick = { expanded = true },
                // 32 dp en lugar de los 40 dp mínimos de TextButton: la fila
                // de la fecha no se estira bajo la barra de días.
                modifier = Modifier.heightIn(min = 32.dp).semantics { contentDescription = "$actionLabel: $label" },
                shape = RoundedCornerShape(CCRadius.Control),
                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.onSurfaceVariant),
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
            ) {
                Icon(
                    imageVector = CCIcons.ArrowUpDown,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    text = label,
                    style = CCText.S13,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                )
            }
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            options.forEach { mode ->
                DropdownMenuItem(
                    text = { Text(stringResource(labelRes(mode))) },
                    modifier = Modifier.semantics { selected = mode == current },
                    trailingIcon = if (mode == current) {
                        { Icon(CCIcons.Check, contentDescription = null) }
                    } else null,
                    onClick = {
                        onPick(mode)
                        expanded = false
                    },
                )
            }
        }
    }
}

// ─── Race card ─────────────────────────────────────────────────────

/**
 * Tarjeta de carrera de Hoy (`buildCard` de js/app.js). Estructura común a
 * todos los anchos: columna de logotipo (con la bandera debajo); a su derecha,
 * el nombre (hasta dos líneas, nunca cortado) con la hora o los accesos de
 * jornada terminada arriba a la derecha, la línea de cifras debajo y las
 * etiquetas a todo el ancho a 6 dp de las cifras. El miniperfil ocupa la
 * banda inferior (36 dp en teléfono, 58 dp en pantallas anchas).
 *
 * Altura única: todas las tarjetas miden lo que una tarjeta completa (nombre,
 * cifras, una fila de etiquetas y banda del miniperfil), tengan o no perfil,
 * cifras, etiquetas o botón de competición, como `--road-card-h` de la web. El
 * contenido se alinea arriba y el perfil queda anclado al pie. Nombre, cifras y
 * etiquetas ocupan una línea cada uno: las etiquetas que no caben se omiten.
 *
 * Superficie neutra: el color de la carrera solo marca el avance de una
 * jornada en directo (perfil recorrido o, sin perfil, relleno del 8 % hasta el
 * porcentaje de avance). Las destacadas no tienen diseño propio.
 */
@Composable
private fun RaceCard(
    day: EnrichedRaceDay,
    femaleOnly: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    onShowResults: (() -> Unit)? = null,
    onRevive: (() -> Unit)? = null,
    onShowVideos: (() -> Unit)? = null,
    onShowStartlist: (() -> Unit)? = null,
    onSearchBib: (() -> Unit)? = null,
    onShowStartOrder: (() -> Unit)? = null,
    onShowCompetition: (() -> Unit)? = null,
    isFinalStage: Boolean = false,
    showsFinishTimeOnly: Boolean = false,
    isWaitingForResults: Boolean = false,
    isPhone: Boolean = true,
    now: java.time.Instant = java.time.Instant.now(),
) {
    val race = day.race
    val rd = day.raceDay
    val raceColor = colorFromHex(race?.colorHex, fallback = MaterialTheme.colorScheme.primary)
    val liveTextUrl = day.assets.firstOrNull { it.type == "live_text" }?.url
    val isFinishedMode = onShowResults != null || onRevive != null || onShowVideos != null
    val isTimeTrial = rd.primaryType == "itt" || rd.primaryType == "ttt"
    val isFemaleFilterActive = femaleOnly
    val displayName = race?.localizedName?.let {
        if (isFemaleFilterActive && race?.isFemale == true) RaceLogic.cleanFeminineDisplayName(it) else it
    } ?: stringResource(R.string.today_race_fallback)

    val app = rememberApp()
    // Mini-perfil + etiqueta de dorsales se liberaron al plan gratuito: visibles
    // siempre (gateados por featuresUnlocked, no por la suscripción).
    val featuresUnlocked = app.premium.featuresUnlocked
    val showsMiniProfile = featuresUnlocked && !rd.isRestDay && !rd.isCancelledDay &&
        rd.elevationProfile?.points?.let { it.size >= 2 } == true
    // Paridad con web: clásicas siempre; vueltas por etapas solo el primer día.
    val isFirstOrOnlyDay = race?.raceFormat != "stage_race" || rd.dateKey == race?.startDate
    // Crono de etapa única: el orden de salida sustituye a los dorsales.
    val isSingleTimeTrial = isTimeTrial && race?.raceFormat != "stage_race"
    val showsStartlistBadge = featuresUnlocked && !rd.isRestDay && !rd.isCancelledDay &&
        onShowStartlist != null && race?.startlistImportedAt != null && isFirstOrOnlyDay && !isSingleTimeTrial
    val startOrderAsset = day.assets.firstOrNull { it.type == "startOrder" && !it.url.isNullOrEmpty() }
    val showsStartOrderBadge = startOrderAsset != null && !rd.isCancelledDay && isTimeTrial
    // Etiquetas de enlace (TV, dorsales, orden de salida) solo mientras la
    // jornada no ha terminado ni espera resultados (paridad con la web).
    val showsLinkBadges = !isFinishedMode && !isWaitingForResults
    // «Busca dorsal»: el llamador solo pasa `onSearchBib` con la jornada en
    // curso; hacen falta dorsales definitivos y en las cronos manda el orden de salida.
    val showsBibSearch = featuresUnlocked && showsLinkBadges && onSearchBib != null &&
        !rd.isRestDay && !rd.isCancelledDay && !isTimeTrial &&
        race?.startlistImportedAt != null && race.startlistProvisional != true
    // Tipo solo en contrarreloj (CRI, CRE y cronoescalada), como la web: el
    // resto de tipos no se rotula, haya o no miniperfil. Va como texto de color
    // en la línea de datos, tras la etapa.
    val showsStageType = !rd.isCancelledDay &&
        (isTimeTrial || rd.secondaryType == "chrono_climb")
    // Relleno de avance: jornadas en directo sin miniperfil.
    val liveFill = if (!showsMiniProfile && !isFinishedMode && !isWaitingForResults &&
        !rd.isRestDay && !rd.isCancelledDay && !isTimeTrial
    ) {
        RaceLogic.profileProgress(rd, hasInhouseResults = false, now = now).takeIf { it > 0f && it < 1f }
    } else null
    val liveFillColor = raceColor.copy(alpha = 0.08f)
    val horizontalPadding = if (isPhone) 16.dp else 20.dp
    val verticalPadding = if (isPhone) 14.dp else 16.dp

    CCCard(modifier = modifier.fillMaxWidth()) {
        RaceCardColumn(
            template = { RaceCardHeightTemplate(isPhone) },
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight()
                .drawBehind {
                    liveFill?.let { progress ->
                        drawRect(liveFillColor, size = Size(size.width * progress, size.height))
                    }
                }
                .clickable(role = Role.Button, onClick = onClick),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(
                        start = horizontalPadding,
                        end = horizontalPadding,
                        top = verticalPadding,
                        bottom = if (showsMiniProfile) 12.dp else verticalPadding,
                    ),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RaceIdentityColumn(
                    logoUrl = race?.logoUrl,
                    placeholder = race != null && race.uciCategory != "CN",
                    countryCode = if (race?.hideFlag != true || rd.countryCode != null) {
                        rd.countryCode ?: race?.countryCode
                    } else null,
                )
                // Nombre y cifras a la izquierda; accesos de jornada terminada,
                // espera de resultados u horario arriba a la derecha, alineados con
                // la primera línea del nombre; etiquetas a 6 dp de las cifras.
                RaceCardHeader(
                    modifier = Modifier.weight(1f),
                    main = {
                        Column(
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            RaceNameRow(
                                name = displayName,
                                category = race?.uciCategory,
                                onShowCompetition = onShowCompetition,
                                showFemale = !isFemaleFilterActive && RaceLogic.shouldShowFemaleIndicator(race),
                            )
                            if (rd.isRestDay) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(
                                        imageVector = CCIcons.Moon,
                                        contentDescription = null,
                                        modifier = Modifier.size(14.dp),
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Text(
                                        text = stringResource(R.string.today_subtitle_rest),
                                        style = CCText.S13,
                                        fontWeight = FontWeight.SemiBold,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            } else {
                                val type = if (showsStageType) {
                                    stageTypeAnnotated(rd.primaryType, rd.secondaryType, rd.countryCode ?: race?.countryCode)
                                } else null
                                val metrics = buildSubtitle(day, isFinalStage, MaterialTheme.colorScheme.onSurface, type)
                                if (metrics.isNotEmpty()) {
                                    Text(
                                        text = metrics,
                                        inlineContent = metaSeparatorContent(),
                                        style = CCText.S13,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    },
                    trailing = {
                        if (!rd.isRestDay && !rd.isCancelledDay) {
                            when {
                                isFinishedMode -> FinishedActions(onShowResults, onRevive, onShowVideos, isPhone)
                                isWaitingForResults -> Box(
                                    Modifier.semantics {
                                        contentDescription = LocaleHolder.t("Esperando resultados", "Awaiting results")
                                    },
                                ) { WaitingResultsIndicator() }
                                else -> ScheduleColumn(rd, showsFinishTimeOnly, isTimeTrial, isPhone)
                            }
                        }
                    },
                    // Etiquetas de estado en el orden de la web: Cancelada → TV →
                    // Dorsales → Orden de salida. La categoría va junto al nombre.
                    badges = {
                        if (!rd.isRestDay) {
                            if (rd.isCancelledDay) {
                                CancelledDayBadge()
                            }
                            if (showsLinkBadges) {
                                // Una jornada cancelada no se emite: ni TV ni Live
                                // texto (no hay nada que seguir). Paridad con la web.
                                if (!rd.isCancelledDay) {
                                    TVBadge(
                                        tvStatus = rd.tvStatus,
                                        broadcasts = day.broadcasts,
                                        neutralStartTimeUtc = rd.neutralStartTimeUtc,
                                        liveTextUrl = liveTextUrl,
                                    )
                                }
                                if (showsBibSearch && onSearchBib != null) {
                                    BibSearchBadges(
                                        startlistLabel = startlistBadgeLabel(race?.isFemale == true, isProvisional = false)
                                            .takeIf { showsStartlistBadge },
                                        onShowStartlist = onShowStartlist,
                                        onSearchBib = onSearchBib,
                                        modifier = Modifier.layoutId(BibSearchLayoutId),
                                    )
                                } else if (showsStartlistBadge && onShowStartlist != null) {
                                    StartlistBadge(
                                        onClick = onShowStartlist,
                                        isFemale = race?.isFemale == true,
                                        isProvisional = race?.startlistProvisional == true,
                                    )
                                }
                                if (showsStartOrderBadge && onShowStartOrder != null) {
                                    val startOrderHaptic = rememberHaptics()
                                    StartOrderBadge {
                                        startOrderHaptic(Haptics.Event.PrimaryAction)
                                        onShowStartOrder()
                                    }
                                }
                            }
                        }
                    },
                )
            }

            if (showsMiniProfile) {
                // Con el alto único, o en una tarjeta estirada por su pareja de
                // fila, el perfil queda anclado al pie, como en la web.
                Spacer(Modifier.weight(1f))
                rd.elevationProfile?.let { profile ->
                    MiniElevationProfile(
                        profile = profile,
                        tint = raceColor,
                        height = if (isPhone) 36.dp else 58.dp,
                        summits = rd.profileSummits ?: emptyList(),
                        waypoints = rd.profileWaypoints ?: emptyList(),
                        primaryType = rd.primaryType,
                        fixedProgress = RaceLogic.profileProgress(rd, hasInhouseResults = isFinishedMode, now = now),
                        timeHatch = RaceLogic.profileUsesTimeHatch(rd, hasInhouseResults = isFinishedMode),
                    )
                }
            }
        }
    }
}

/**
 * Cabecera de la tarjeta de Hoy: [main] (nombre y cifras) a la izquierda,
 * [trailing] (horario o accesos) arriba a la derecha y [badges] en una sola
 * línea a 6 dp de las cifras: la etiqueta que no cabe, y las que la siguen, se
 * omiten para que todas las tarjetas midan lo mismo. Cuando el horario es más
 * alto que las cifras («(sáb.)» bajo la hora), la línea de etiquetas, que
 * empieza a su altura, dispone solo del ancho de las cifras. Mismo reparto que
 * `RaceCardHeaderLayout` en iOS.
 */
@Composable
private fun RaceCardHeader(
    main: @Composable () -> Unit,
    trailing: @Composable () -> Unit,
    badges: @Composable () -> Unit,
    modifier: Modifier = Modifier,
) {
    Layout(contents = listOf(main, trailing, badges), modifier = modifier, measurePolicy = RaceCardHeaderPolicy)
}

/** Medidas de [RaceCardHeader]. Las intrínsecas siguen el mismo reparto para
 *  que la fila de dos tarjetas (`IntrinsicSize.Min`) tome el alto real. */
private object RaceCardHeaderPolicy : MultiContentMeasurePolicy {
    private val ColumnGap = 12.dp
    private val BadgesTop = 6.dp
    private val BadgeGap = 6.dp

    /** Posición de cada etiqueta; null = omitida (no cabe en la línea o no tiene tamaño). */
    private class Slots(val height: Int, val badges: List<IntOffset?>)

    override fun MeasureScope.measure(measurables: List<List<Measurable>>, constraints: Constraints): MeasureResult {
        val (mainItems, trailingItems, badgeItems) = measurables
        val trailing = trailingItems.map { it.measure(Constraints(maxWidth = constraints.maxWidth)) }
        val trailingSize = IntSize(trailing.maxOfOrNull { it.width } ?: 0, trailing.maxOfOrNull { it.height } ?: 0)
        val width = if (constraints.hasBoundedWidth) {
            constraints.maxWidth
        } else {
            (mainItems.maxOfOrNull { it.maxIntrinsicWidth(Constraints.Infinity) } ?: 0) + reserved(trailingSize.width)
        }
        val mainWidth = (width - reserved(trailingSize.width)).coerceAtLeast(0)
        val main = mainItems.map { it.measure(Constraints.fixedWidth(mainWidth)) }
        val mainHeight = main.maxOfOrNull { it.height } ?: 0
        // «Busca dorsal» recibe el ancho que queda en la línea y elige con él
        // su versión con rótulo o solo con la lupa.
        val lineWidth = if (mainHeight + BadgesTop.roundToPx() < trailingSize.height) mainWidth else width
        var used = 0
        val badges = badgeItems.map { item ->
            val maxWidth = if (item.layoutId == BibSearchLayoutId) (lineWidth - used).coerceAtLeast(0) else width
            item.measure(Constraints(maxWidth = maxWidth)).also { if (it.width > 0) used += it.width + BadgeGap.roundToPx() }
        }
        val slots = slots(width, trailingSize, mainHeight, badges.map { IntSize(it.width, it.height) })
        return layout(width, slots.height.coerceIn(constraints.minHeight, constraints.maxHeight)) {
            main.forEach { it.placeRelative(0, 0) }
            trailing.forEach { it.placeRelative(width - it.width, 0) }
            // Las etiquetas omitidas no se colocan: ni se pintan ni reciben toques.
            badges.forEachIndexed { index, placeable -> slots.badges[index]?.let { placeable.placeRelative(it) } }
        }
    }

    override fun IntrinsicMeasureScope.minIntrinsicHeight(measurables: List<List<IntrinsicMeasurable>>, width: Int): Int =
        intrinsicHeight(measurables, width, max = false)

    override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurables: List<List<IntrinsicMeasurable>>, width: Int): Int =
        intrinsicHeight(measurables, width, max = true)

    override fun IntrinsicMeasureScope.minIntrinsicWidth(measurables: List<List<IntrinsicMeasurable>>, height: Int): Int {
        val (mainItems, trailingItems, badgeItems) = measurables
        val trailingWidth = trailingItems.maxOfOrNull { it.maxIntrinsicWidth(Constraints.Infinity) } ?: 0
        val mainWidth = mainItems.maxOfOrNull { it.minIntrinsicWidth(Constraints.Infinity) } ?: 0
        val badgeWidth = badgeItems.maxOfOrNull { it.minIntrinsicWidth(Constraints.Infinity) } ?: 0
        return maxOf(mainWidth + reserved(trailingWidth), badgeWidth)
    }

    override fun IntrinsicMeasureScope.maxIntrinsicWidth(measurables: List<List<IntrinsicMeasurable>>, height: Int): Int {
        val (mainItems, trailingItems, badgeItems) = measurables
        val trailingWidth = trailingItems.maxOfOrNull { it.maxIntrinsicWidth(Constraints.Infinity) } ?: 0
        val mainWidth = mainItems.maxOfOrNull { it.maxIntrinsicWidth(Constraints.Infinity) } ?: 0
        val badgesWidth = badgeItems.sumOf { it.maxIntrinsicWidth(Constraints.Infinity) } +
            BadgeGap.roundToPx() * (badgeItems.size - 1).coerceAtLeast(0)
        return maxOf(mainWidth + reserved(trailingWidth), badgesWidth)
    }

    private fun IntrinsicMeasureScope.intrinsicHeight(
        measurables: List<List<IntrinsicMeasurable>>,
        width: Int,
        max: Boolean,
    ): Int {
        val (mainItems, trailingItems, badgeItems) = measurables
        fun IntrinsicMeasurable.height(w: Int) = if (max) maxIntrinsicHeight(w) else minIntrinsicHeight(w)
        val trailingWidth = trailingItems.maxOfOrNull { it.maxIntrinsicWidth(Constraints.Infinity) } ?: 0
        val trailingSize = IntSize(trailingWidth, trailingItems.maxOfOrNull { it.height(trailingWidth) } ?: 0)
        val mainWidth = (width - reserved(trailingWidth)).coerceAtLeast(0)
        val badges = badgeItems.map {
            val w = it.maxIntrinsicWidth(Constraints.Infinity).coerceAtMost(width)
            IntSize(w, it.height(w))
        }
        return slots(width, trailingSize, mainItems.maxOfOrNull { it.height(mainWidth) } ?: 0, badges).height
    }

    private fun Density.reserved(trailingWidth: Int): Int =
        if (trailingWidth > 0) trailingWidth + ColumnGap.roundToPx() else 0

    /** Etiquetas en una sola línea, alineadas arriba: la que no cabe, y las que la
     *  siguen, se omiten para que todas las tarjetas midan lo mismo. Una línea que
     *  empieza a la altura del horario dispone solo del ancho de las cifras. */
    private fun Density.slots(width: Int, trailing: IntSize, mainHeight: Int, badges: List<IntSize>): Slots {
        val gap = BadgeGap.roundToPx()
        val narrow = (width - reserved(trailing.width)).coerceAtLeast(0)
        val positions = ArrayList<IntOffset?>(badges.size)
        var x = 0
        var y = mainHeight + BadgesTop.roundToPx()
        var lineHeight = 0
        var overflowed = false
        fun available() = if (y < trailing.height) narrow else width
        badges.forEach { size ->
            if (size.width == 0 && size.height == 0) {
                positions += null
                return@forEach
            }
            if (x > 0 && x + size.width > available()) overflowed = true
            if (overflowed) {
                positions += null
                return@forEach
            }
            // Etiqueta que no cabe junto al horario: la línea empieza bajo él.
            if (x == 0 && size.width > available() && y < trailing.height) y = trailing.height + gap
            positions += IntOffset(x, y)
            lineHeight = maxOf(lineHeight, size.height)
            x += size.width + gap
        }
        return Slots(maxOf(trailing.height, mainHeight, y + lineHeight), positions)
    }
}

/** Alto mínimo de la fila del nombre: el del botón de competición, igual con y sin
 *  él, para que las cifras y las etiquetas queden a la misma altura en todas las
 *  tarjetas (`.race-card__name` de la web). */
private val RaceNameRowMinHeight = 20.dp

/**
 * Plantilla invisible de una tarjeta completa: relleno superior, nombre, cifras
 * (o el rótulo de un descanso), una fila de etiquetas (la de icono y texto, la
 * más alta), 12 dp sobre la banda y la banda del miniperfil. [RaceCardColumn] la
 * mide con las mismas tipografías que la tarjeta, así que el alto sigue la escala
 * de fuente. Al cambiar el relleno, las separaciones o las tipografías del
 * contenido, cambiarlos aquí.
 */
@Composable
private fun RaceCardHeightTemplate(isPhone: Boolean) {
    Column(Modifier.clearAndSetSemantics { }) {
        Column(Modifier.padding(top = if (isPhone) 14.dp else 16.dp, bottom = 12.dp)) {
            Box(Modifier.heightIn(min = RaceNameRowMinHeight), contentAlignment = Alignment.CenterStart) {
                Text("Ag", style = CCText.S16, fontWeight = FontWeight.Medium, maxLines = 1)
            }
            Spacer(Modifier.height(2.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Spacer(Modifier.size(14.dp))
                Text("Ag", style = CCText.S13, fontWeight = FontWeight.SemiBold, maxLines = 1)
            }
            Spacer(Modifier.height(6.dp))
            Row(Modifier.padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                Spacer(Modifier.size(12.dp))
                Text("Ag", style = CCText.S12, fontWeight = FontWeight.SemiBold, maxLines = 1)
            }
        }
        Spacer(Modifier.height(if (isPhone) 36.dp else 58.dp))
    }
}

/**
 * Columna de la tarjeta de Hoy con el alto de una tarjeta completa como mínimo.
 * Mide la [template] y da ese alto al contenido, que con `Spacer(weight)` ancla
 * el miniperfil al pie. La plantilla no se coloca.
 */
@Composable
private fun RaceCardColumn(
    template: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    val column: @Composable () -> Unit = { Column(modifier = modifier, content = content) }
    Layout(contents = listOf(template, column), measurePolicy = RaceCardMinHeightPolicy)
}

/** Medidas de [RaceCardColumn]. Las intrínsecas incluyen el alto de la plantilla
 *  para que la fila de dos tarjetas (`IntrinsicSize.Min`) tome el alto real. */
private object RaceCardMinHeightPolicy : MultiContentMeasurePolicy {
    override fun MeasureScope.measure(measurables: List<List<Measurable>>, constraints: Constraints): MeasureResult {
        val (templateItems, contentItems) = measurables
        val templateHeight = templateItems.maxOfOrNull { it.measure(Constraints(maxWidth = constraints.maxWidth)).height } ?: 0
        val minHeight = maxOf(constraints.minHeight, templateHeight).coerceAtMost(constraints.maxHeight)
        val content = contentItems.map { it.measure(constraints.copy(minHeight = minHeight)) }
        val width = content.maxOfOrNull { it.width } ?: constraints.minWidth
        val height = content.maxOfOrNull { it.height } ?: minHeight
        return layout(width, height) { content.forEach { it.placeRelative(0, 0) } }
    }

    override fun IntrinsicMeasureScope.minIntrinsicHeight(measurables: List<List<IntrinsicMeasurable>>, width: Int): Int =
        measurables.flatten().maxOfOrNull { it.minIntrinsicHeight(width) } ?: 0

    override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurables: List<List<IntrinsicMeasurable>>, width: Int): Int =
        measurables.flatten().maxOfOrNull { it.maxIntrinsicHeight(width) } ?: 0

    override fun IntrinsicMeasureScope.minIntrinsicWidth(measurables: List<List<IntrinsicMeasurable>>, height: Int): Int =
        measurables[1].maxOfOrNull { it.minIntrinsicWidth(height) } ?: 0

    override fun IntrinsicMeasureScope.maxIntrinsicWidth(measurables: List<List<IntrinsicMeasurable>>, height: Int): Int =
        measurables[1].maxOfOrNull { it.maxIntrinsicWidth(height) } ?: 0
}

/** Columna izquierda: logotipo en caja de lista con la bandera debajo; sin
 *  logotipo, solo la bandera (`cardLogoHtml` de la web). */
@Composable
private fun RaceIdentityColumn(logoUrl: String?, countryCode: String?, placeholder: Boolean = false) {
    // Sin logo, el hueco de la marca salvo en los Campeonatos Nacionales.
    val hasLogo = !logoUrl.isNullOrBlank() || placeholder
    if (!hasLogo && countryCode == null) return
    Column(
        modifier = Modifier.width(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (hasLogo) RaceLogo(logoUrl, size = 32.dp, placeholder = placeholder)
        if (countryCode != null) CountryFlag(countryCode = countryCode, outlined = true)
    }
}

/** Nombre de la carrera en una línea; se recorta con puntos suspensivos. */
@Composable
private fun RaceNameRow(name: String, category: String?, onShowCompetition: (() -> Unit)?, showFemale: Boolean) {
    Row(
        modifier = Modifier.heightIn(min = RaceNameRowMinHeight),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            text = name,
            modifier = Modifier.weight(1f, fill = false),
            style = CCText.S16,
            fontWeight = FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        // La categoría califica a la carrera: junto al nombre, antes del acceso
        // a la competición (paridad con la web).
        CategoryBadge(category = category, height = 20.dp)
        if (onShowCompetition != null) {
            RaceCompetitionButton(LocaleHolder.t("Ver competición", "View race"), onShowCompetition)
        }
        if (showFemale) {
            val femaleCd = stringResource(R.string.season_female_indicator_cd)
            Text(
                text = "♀",
                style = CCText.S13,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.semantics { contentDescription = femaleCd },
            )
        }
    }
}

/** Copa (resultados) y TV (Revive) juntas arriba a la derecha. */
@Composable
private fun FinishedActions(onShowResults: (() -> Unit)?, onRevive: (() -> Unit)?, onShowVideos: (() -> Unit)?, isPhone: Boolean) {
    val glyph = if (isPhone) 20.dp else 22.dp
    // El botón nativo conserva su área táctil; se desplaza hacia arriba para que
    // el glifo quede a la altura de la primera línea del nombre.
    Row(modifier = Modifier.offset(x = 8.dp, y = (-8).dp)) {
        onShowResults?.let { action ->
            IconButton(onClick = action, modifier = Modifier.size(40.dp)) {
                Icon(
                    imageVector = CCIcons.Trophy,
                    contentDescription = stringResource(R.string.today_results_cd),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(glyph),
                )
            }
        }
        FinishedVideoAction(onShowVideos = onShowVideos, onRevive = onRevive, glyph = glyph, buttonSize = 40.dp)
    }
}

/** Rótulo (Salida/Meta/Inicio/Final) apilado sobre la hora. */
@Composable
private fun ScheduleColumn(rd: RaceDay, showsFinishTimeOnly: Boolean, isTimeTrial: Boolean, isPhone: Boolean) {
    val startStr = rd.neutralStartTimeUtc?.let { DateFormatting.formatTimeLocal(it) }
    val finishStr = rd.estimatedFinishTimeUtc?.let { DateFormatting.formatTimeLocal(it) }
    val startLabel = if (isTimeTrial) LocaleHolder.t("Inicio", "Start") else LocaleHolder.t("Salida", "Start")
    val finishLabel = if (isTimeTrial) LocaleHolder.t("Final", "End") else LocaleHolder.t("Meta", "Finish")
    val showsFinish = when {
        showsFinishTimeOnly && finishStr != null -> true
        startStr != null -> false
        finishStr != null -> true
        else -> return
    }
    val label = if (showsFinish) finishLabel else startLabel
    val value = if (showsFinish) "~$finishStr" else startStr.orEmpty()
    // Día de la hora cuando cae en otra fecha que la jornada: "(sáb.)" bajo la hora.
    val day = (if (showsFinish) rd.estimatedFinishTimeUtc else rd.neutralStartTimeUtc)
        ?.let { DateFormatting.otherDayLabel(it, rd.dateKey) }
    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Text(
            text = label,
            style = CCText.S12,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
        Text(
            text = value,
            style = if (isPhone) CCText.S14 else CCText.S16,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
        )
        if (day != null) {
            Text(
                text = "($day)",
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
            )
        }
    }
}

/** Etiqueta «Dorsales»: abre la lista de inscritos sin pasar por la jornada. */
@Composable
private fun StartlistBadge(
    onClick: () -> Unit,
    isFemale: Boolean = false,
    isProvisional: Boolean = false,
) {
    RaceActionBadge(label = startlistBadgeLabel(isFemale, isProvisional), icon = ImageVector.vectorResource(R.drawable.ic_startlist_bib), primaryAction = true, onClick = onClick)
}

@Composable
private fun startlistBadgeLabel(isFemale: Boolean, isProvisional: Boolean): String = when {
    isProvisional -> stringResource(R.string.stage_doc_startlist_provisional)
    isFemale -> stringResource(R.string.stage_doc_startlist_female)
    else -> stringResource(R.string.today_startlist_badge)
}

/** Identifica «Busca dorsal» en [RaceCardHeaderPolicy], que le da el ancho que queda en la línea. */
private const val BibSearchLayoutId = "bibSearch"

/**
 * «Busca dorsal», unida a «Dorsales» cuando la tarjeta también la lleva
 * ([startlistLabel] no nulo). Si el ancho recibido no da para el rótulo, queda
 * solo la lupa; si tampoco cabe así, no ocupa sitio.
 */
@Composable
private fun BibSearchBadges(
    startlistLabel: String?,
    onShowStartlist: (() -> Unit)?,
    onSearchBib: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val searchLabel = stringResource(R.string.today_bib_search_badge)
    val joined = startlistLabel != null && onShowStartlist != null
    val radius = CCRadius.Control
    val variant: @Composable (Boolean) -> Unit = { compact ->
        Row(horizontalArrangement = Arrangement.spacedBy(1.dp)) {
            if (startlistLabel != null && onShowStartlist != null) {
                RaceActionBadge(
                    label = startlistLabel,
                    icon = ImageVector.vectorResource(R.drawable.ic_startlist_bib),
                    primaryAction = true,
                    onClick = onShowStartlist,
                    shape = RoundedCornerShape(topStart = radius, bottomStart = radius),
                )
            }
            RaceActionBadge(
                label = searchLabel,
                icon = ImageVector.vectorResource(R.drawable.ic_bib_search),
                primaryAction = true,
                showLabel = !compact,
                onClick = onSearchBib,
                shape = if (joined) RoundedCornerShape(topEnd = radius, bottomEnd = radius) else RoundedCornerShape(radius),
            )
        }
    }
    Layout(contents = listOf({ variant(false) }, { variant(true) }), modifier = modifier) { (full, compact), constraints ->
        val chosen = full.first().measure(Constraints()).takeIf { it.width <= constraints.maxWidth }
            ?: compact.first().measure(Constraints()).takeIf { it.width <= constraints.maxWidth }
        if (chosen == null) layout(0, 0) {} else layout(chosen.width, chosen.height) { chosen.placeRelative(0, 0) }
    }
}

@Composable
private fun StartOrderBadge(onClick: () -> Unit) {
    RaceActionBadge(label = stringResource(R.string.asset_start_order), icon = CCIcons.Timer, primaryAction = true, onClick = onClick)
}

/** Etiqueta de jornada cancelada, idéntica en geometría y color a la web. */
@Composable
private fun CancelledDayBadge() {
    Text(
        text = stringResource(R.string.today_subtitle_cancelled),
        style = CCText.S12,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.error,
        modifier = Modifier
            .background(MaterialTheme.colorScheme.error.copy(alpha = 0.12f), RoundedCornerShape(CCRadius.Control))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}

/**
 * Cifras "Etapa N · Distancia · Desnivel". Etapa y distancia en seminegrita y
 * en el color de texto principal (`.race-card__stage`, `.race-card__km`).
 */
private fun buildSubtitle(
    day: EnrichedRaceDay,
    isFinalStage: Boolean = false,
    strongColor: Color = Color.Unspecified,
    type: AnnotatedString? = null,
): AnnotatedString {
    val race = day.race
    val rd = day.raceDay
    val bold = SpanStyle(fontWeight = FontWeight.SemiBold, color = strongColor)
    return buildAnnotatedString {
        var first = true
        fun appendSeparator() {
            if (!first) appendMetaSeparator()
            first = false
        }
        if (race != null && race.isStageRace && rd.stageLabel.isNotEmpty()) {
            appendSeparator()
            val label = if (isFinalStage) "${rd.stageLabel} (Final)" else rd.stageLabel
            withStyle(bold) { append(label) }
        }
        type?.let {
            appendSeparator()
            append(it)
        }
        rd.distanceFormatted?.let { dist ->
            appendSeparator()
            withStyle(bold) { append(dist) }
        }
        rd.elevationGainFormatted?.let { elev ->
            appendSeparator()
            append(elev)
        }
    }
}

// ─── Estados auxiliares ────────────────────────────────────────────

@Composable
private fun CenteredText(text: String) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        contentAlignment = Alignment.Center,
    ) {
        Text(text = text, color = MaterialTheme.colorScheme.error)
    }
}

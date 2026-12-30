package app.calendariociclismo.android.ui.cyclocross

import app.calendariociclismo.android.ui.components.CCSectionTopBar
import app.calendariociclismo.android.ui.search.CCSearchButton
import app.calendariociclismo.android.ui.components.DetailTopBar
import app.calendariociclismo.android.ui.components.ThemeToggleButton
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Surface
import androidx.compose.ui.graphics.vector.ImageVector
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.theme.neutralFillPressed
import app.calendariociclismo.android.ui.month.CalendarFilterChip
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.layoutId
import app.calendariociclismo.android.ui.today.HighlightsBannerState
import app.calendariociclismo.android.ui.today.TodayHighlightsBanner
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.material.icons.filled.Settings
import app.calendariociclismo.android.ui.components.CxFiltersMenu
import app.calendariociclismo.android.util.CxAgendaSort
import app.calendariociclismo.android.util.CxAgendaTV
import app.calendariociclismo.android.util.RegionDetector
import app.calendariociclismo.android.util.openBroadcastUrl
import app.calendariociclismo.android.ui.theme.tvStatusBadgeColor
import androidx.compose.material.icons.filled.FastRewind
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.filled.TvOff
import app.calendariociclismo.android.util.CxCategoryCardState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.NavController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.CxCategory
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxRound
import app.calendariociclismo.android.data.model.CxTournamentGeneral
import app.calendariociclismo.android.ui.results.ResultsClassificationTab
import app.calendariociclismo.android.ui.results.classificationSwipe
import app.calendariociclismo.android.ui.results.rememberClassificationSwipeState
import app.calendariociclismo.android.util.CxTournamentSection
import app.calendariociclismo.android.util.UciResultsLogic
import androidx.compose.foundation.lazy.LazyRow
import kotlinx.coroutines.CancellationException
import app.calendariociclismo.android.ui.components.CCActionButton
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.components.WaitingResultsIndicator
import app.calendariociclismo.android.ui.components.*
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.AdaptiveWidthClass
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.stage.SectionCard
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.results.ResultsStageSelector
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.util.CxTemporalState
import app.calendariociclismo.android.util.CxPresentation
import app.calendariociclismo.android.util.CxRoundListItem
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.NetworkMonitor
import androidx.compose.ui.platform.LocalContext
import app.calendariociclismo.android.util.rememberHaptics
import java.time.Instant
import java.time.LocalDate
import androidx.compose.foundation.lazy.LazyListState
import app.calendariociclismo.android.ui.today.DATE_BAR_RADIUS
import app.calendariociclismo.android.ui.today.DateBarWithControls
import app.calendariociclismo.android.ui.today.DayEmptyState
import app.calendariociclismo.android.ui.today.SortMenu
import app.calendariociclismo.android.ui.today.TodayCompactButton
import app.calendariociclismo.android.ui.today.animateDayNavigation
import app.calendariociclismo.android.ui.today.daySwipeNavigation
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import app.calendariociclismo.android.ui.components.MetaSeparator

/** Prueba de la agenda en uno de sus días. */
private class AgendaRace(val race: CxRace, val date: String) {
    val key get() = "race:$date:${race.id}"
}

/** Día de la página de torneo: la fecha y sus pruebas. */
private class AgendaDay(val date: String, val races: List<AgendaRace>) {
    val key get() = "day:$date"
}

@Composable
internal fun cxClock(): Instant {
    var now by remember { mutableStateOf(Instant.now()) }
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) { now = Instant.now(); delay(30_000) }
        }
    }
    return now
}

@Composable
internal fun cxCategoryName(code: String): String = stringResource(when (code) {
    "ME" -> R.string.cx_me; "WE" -> R.string.cx_we; "MU" -> R.string.cx_mu
    "WU" -> R.string.cx_wu; "MJ" -> R.string.cx_mj; else -> R.string.cx_wj
})

internal fun cxColor(value: String?): Color? = value?.let { runCatching { Color(android.graphics.Color.parseColor(it)) }.getOrNull() }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CyclocrossScreen(
    nav: NavController,
    tournamentId: String? = null,
    selectedSeason: String? = null,
    tournamentName: String? = null,
    tournamentLogo: String? = null,
    initialSection: String? = null,
    initialCategory: String? = null,
    showSettingsShortcut: Boolean = false,
    roadTodayVisible: Boolean = true,
    onSelectRoad: (() -> Unit)? = null,
    highlights: HighlightsBannerState? = null,
    isRoadPinned: Boolean = false,
    onToggleRoadPin: (() -> Unit)? = null,
    initialDateKey: String? = null,
) {
    val app = rememberApp()
    val state = remember(tournamentId) { CyclocrossAgendaState(app.cxRepository, tournamentId = tournamentId) }
    val season = state.season
    val scope = rememberCoroutineScope()
    val haptic = rememberHaptics()
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val list = rememberLazyListState()
    // Cambio de día con la animación de Hoy en Carretera: la lista sale
    // deslizada, cambia el día y entra el nuevo desde el lado contrario.
    val contentOffsetX = remember { Animatable(0f) }
    var isAnimatingNav by remember { mutableStateOf(false) }
    var contentWidthPx by remember { mutableStateOf(0f) }
    // Torneo formado solo por carreras ocultas en el idioma activo.
    var tournamentHidden by remember(tournamentId) { mutableStateOf(false) }
    LaunchedEffect(tournamentId) {
        if (tournamentId != null) {
            tournamentHidden = !app.cxRepository.tournamentIsVisible(tournamentId)
            // Página de torneo: el torneo viaja en los parámetros de carrera
            // (race_id y race_name), ya registrados como dimensiones de GA4,
            // igual que iOS. El nombre es el de la ruta, localizado.
            if (!tournamentHidden) {
                app.analytics.logScreenView(
                    "cx_tournament",
                    android.os.Bundle().apply {
                        putString("race_id", tournamentId)
                        putString("race_name", tournamentName.orEmpty())
                    },
                )
            }
        }
    }
    if (tournamentHidden) {
        Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars), contentAlignment = Alignment.Center) {
            CxSpanishAudienceNotice(onBack = { nav.popBackStack() })
        }
        return
    }
    // Día elegido a mano: se recupera al volver a la pestaña. Sin navegación
    // manual, la apertura recalcula hoy o el siguiente día con carreras.
    var savedDay by rememberSaveable { mutableStateOf<String?>(null) }
    // Clasificación general del torneo: la sección solo existe con generales
    // publicadas; sin ellas la página queda como lista de carreras sin selector.
    val generalSeason = selectedSeason ?: season
    var general by remember(tournamentId, generalSeason) { mutableStateOf<CxTournamentGeneral?>(null) }
    var generalRefreshing by remember(tournamentId) { mutableStateOf(false) }
    var tournamentSection by rememberSaveable(tournamentId, initialSection) {
        mutableStateOf(if (initialSection == "general") CxTournamentSection.GENERAL else CxTournamentSection.RACES)
    }
    var generalCategory by rememberSaveable(tournamentId, initialCategory) { mutableStateOf(initialCategory) }
    suspend fun loadGeneral() {
        val id = tournamentId ?: return
        try { general = app.cxRepository.tournamentGeneral(id, generalSeason) }
        catch (failure: Exception) { if (failure is CancellationException) throw failure }
    }
    LaunchedEffect(tournamentId, generalSeason) { loadGeneral() }
    val generalCategories = general?.let { CxPresentation.tournamentGeneralCategories(it.standings, it.states) }.orEmpty()
    val activeSection = if (generalCategories.isEmpty()) CxTournamentSection.RACES else tournamentSection
    val activeGeneralCategory = generalCategory?.takeIf { it in generalCategories } ?: "ME".takeIf { it in generalCategories } ?: generalCategories.firstOrNull()
    val generalSwipe = rememberClassificationSwipeState()
    val locale = LocalConfiguration.current.locales[0]
    val clock = cxClock()
    val filter = state.filter
    // Página de torneo: todas sus pruebas de la temporada, agrupadas por día.
    val days = if (tournamentId == null) emptyList() else buildList {
        for (month in CyclocrossLogic.months(season)) {
            val monthRaces = state.cache[month]?.data ?: continue
            val races = monthRaces.filter { it.tournamentId == tournamentId }
            val dates = races.flatMap { CyclocrossLogic.dates(it) }.distinct().sorted().filter { it.startsWith(month.toString()) }
            for (date in dates) {
                add(AgendaDay(date, CyclocrossLogic.racesOn(races, date, state.featured).map { AgendaRace(it, date) }))
            }
        }
    }
    val roundTotal = tournamentId?.let { id ->
        CxPresentation.tournamentRoundTotal(id, days.flatMap { day -> day.races.map { it.race } }, state.rounds)
    } ?: 0
    LaunchedEffect(tournamentId) {
        if (tournamentId != null) {
            state.open(selectedSeason ?: season)
        } else {
            app.analytics.logScreenView("cyclocross")
            CxAgendaSort.entries.firstOrNull { it.name == app.preferences.snapshotTodaySort("cx") }?.let { state.sort = it }
            state.open(season, initialDateKey ?: savedDay, app.preferences.snapshotCxRaceFilter())
        }
    }
    LaunchedEffect(initialDateKey) {
        if (tournamentId == null && initialDateKey != null && state.loaded && initialDateKey != state.dateKey) {
            state.navigateTo(initialDateKey)
        }
    }
    // Cambios posteriores de los filtros (menú «Filtros»).
    LaunchedEffect(tournamentId) {
        if (tournamentId == null) app.preferences.cxRaceFilter.distinctUntilChanged().drop(1)
            .collect { state.selectFilter(it) }
    }
    LaunchedEffect(season) { state.loadRounds() }
    LaunchedEffect(state.dateKey) { if (state.navigated) savedDay = state.dateKey }
    // Hoy carga el día mostrado, como Hoy de carretera: al cambiar de día se
    // piden sus documentos y emisiones y, después, los del día con carreras
    // anterior y el siguiente. Sin detalle vigente, la lista muestra la carga
    // hasta tenerlo.
    LaunchedEffect(state.dateKey, state.loaded) {
        if (tournamentId == null) {
            state.showDay()
            state.prefetchNeighbors()
        }
    }
    // Propaga al instante a Hoy los estados de categoría más recientes leídos
    // desde Resultados o la ficha de carrera.
    LaunchedEffect(tournamentId) {
        app.cxRepository.categoriesRevision.drop(1).collect { state.applyObservedCategories() }
    }
    // Latido de Hoy (al volver a primer plano o desde una ficha, y cada 20 s
    // mientras haya mangas esperando resultados o cada 60 s en el resto).
    val lifecycleOwner = LocalLifecycleOwner.current
    LaunchedEffect(lifecycleOwner, tournamentId) {
        if (tournamentId != null) return@LaunchedEffect
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            var firstTick = true
            while (true) {
                state.applyObservedCategories()
                state.advanceIfNewLocalDay()
                if (firstTick) {
                    firstTick = false
                    state.refreshQuietly()
                } else {
                    state.refreshSilently()
                }
                delay(if (state.hasAwaitingResults()) 20_000L else 60_000L)
            }
        }
    }
    // Al recuperar la conectividad, recarga si hubo error o no hay datos,
    // como Hoy en carretera.
    val context = LocalContext.current
    LaunchedEffect(tournamentId) {
        if (tournamentId != null) return@LaunchedEffect
        var wasOffline = false
        NetworkMonitor.online(context).collect { online ->
            if (!online) {
                wasOffline = true
            } else if (wasOffline) {
                wasOffline = false
                if ((state.error != null || !state.loaded) && !state.busy) state.refresh()
            }
        }
    }
    // Cambio de día unificado (tira de fechas, flechas, «Hoy», botón de
    // siguiente día y deslizamiento) con la animación de Hoy en Carretera.
    fun changeDay(forward: Boolean, action: suspend () -> Unit) {
        haptic(Haptics.Event.Navigation)
        scope.launch { animateDayNavigation(contentOffsetX, contentWidthPx, forward, { isAnimatingNav = it }, action) }
    }
    // La página de torneo usa la estructura de las vueltas por etapas de
    // carretera: cabecera en tarjeta con identidad y retroceso, sin el logo
    // simplificado en la barra superior. La agenda general conserva su barra.
    // Como pestaña inicial (Hoy de carretera oculta), la firma de Hoy sustituye
    // al título; su toque lleva al día de hoy. Con el conmutador «CX | Ruta»,
    // solo los símbolos.
    val todayBrand: @Composable () -> Unit = {
        val todayLabel = LocaleHolder.t("Ir al día de hoy", "Go to today")
        CCHeaderBrand(
            showsTitle = onSelectRoad == null,
            modifier = Modifier
                .semantics { contentDescription = todayLabel }
                .clickable(role = Role.Button) {
                    changeDay(state.todayKey() >= state.dateKey) { state.navigateToToday() }
                },
        )
    }
    // Mientras Hoy de carretera está oculta, su acceso a Ajustes pasa a esta
    // cabecera, con la misma presentación.
    val settingsButton: @Composable () -> Unit = {
        CCSearchButton()
        ThemeToggleButton()
        IconButton(
            onClick = {
                haptic(Haptics.Event.Navigation)
                nav.navigate(Routes.SETTINGS) { launchSingleTop = true }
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
    Scaffold(contentWindowInsets = WindowInsets(0), topBar = {
        if (tournamentId == null && onSelectRoad != null) {
            // Con el conmutador «CX | Ruta», la cabecera de Hoy de carretera
            // (`TodayScreen`): fila sobre el fondo de la pantalla con 16 dp de
            // margen, sin la superficie de TopAppBar, para que el color, el
            // alto y la posición del conmutador y de Ajustes no cambien al
            // alternar.
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = CCLayout.TopBarHeight)
                    .padding(horizontal = CCLayout.PageSide),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                todayBrand()
                Spacer(Modifier.weight(1f))
                HomeDisciplineSwitch(
                    selection = HomeDiscipline.CYCLOCROSS,
                    onSelect = { if (it == HomeDiscipline.ROAD) onSelectRoad() },
                    isRoadPinned = isRoadPinned,
                    onToggleRoadPin = onToggleRoadPin,
                )
                Spacer(Modifier.width(4.dp))
                settingsButton()
            }
        } else if (tournamentId == null) {
            // Titular de sección, como en Mercado de Fichajes o Resultados.
            // Sin botón de refresco: la agenda se actualiza al tirar.
            if (showSettingsShortcut) {
                // Como la cabecera de Hoy: firma a la izquierda y acciones a la derecha.
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .heightIn(min = CCLayout.TopBarHeight)
                        .padding(horizontal = CCLayout.PageSide),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    todayBrand()
                    Spacer(Modifier.weight(1f))
                    settingsButton()
                }
            } else {
                CCSectionTopBar(title = stringResource(R.string.tab_cyclocross))
            }
        } else {
            // Torneo: fila superior con la flecha y su nombre, como la barra de iOS.
            DetailTopBar(
                onBack = { nav.popBackStack() },
                title = tournamentName,
                modifier = Modifier.statusBarsPadding(),
            )
        }
    }) { padding ->
        val base = Modifier.padding(padding).consumeWindowInsets(padding)
        Column(if (tournamentId != null) base.windowInsetsPadding(WindowInsets.statusBars) else base) {
            // Con Hoy de carretera oculta, cintillo único: entradas de
            // Ciclocross seguidas de las de carretera, con el estado común
            // ([highlights]) que comparte con Ruta.
            if (tournamentId == null) TodayHighlightsBanner(navController = nav, scopes = if (roadTodayVisible) listOf("cx") else listOf("cx", "road"), state = highlights)
            else CCCard(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 8.dp)) {
                // El número de rondas va bajo el nombre, en la columna principal; sin la
                // temporada, que el torneo ya implica.
                Column(Modifier.fillMaxWidth().padding(14.dp)) {
                    RaceCompetitionIdentity(tournamentName.orEmpty(), tournamentLogo, null, hideFlag = true,
                        subtitle = if (roundTotal > 1) ({ CxRoundsCount(roundTotal) }) else null,
                        onBack = null)
                }
            }
            // Secciones del torneo con el selector de la ficha de carrera.
            if (generalCategories.isNotEmpty()) {
                LazyRow(Modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(CxTournamentSection.entries) { part ->
                        ResultsClassificationTab(label = stringResource(when (part) {
                            CxTournamentSection.RACES -> R.string.cx_races
                            CxTournamentSection.GENERAL -> R.string.cx_general
                        }), selected = activeSection == part, onClick = { tournamentSection = part })
                    }
                }
                if (activeSection == CxTournamentSection.GENERAL) Box(Modifier.padding(start = 16.dp, end = 16.dp, top = 8.dp)) {
                    ResultsStageSelector(stageKeys = generalCategories, activeKey = activeGeneralCategory, isEn = locale.language != "es",
                        labelForKey = { it }, accessibilityLabelForKey = { cxCategoryName(it) }, onSelect = { generalCategory = it })
                }
            }
            // La agenda general es una vista de un día con la barra de fechas de
            // Hoy, acotada a la temporada (1 de agosto – último día de febrero).
            // Barra de fechas, fila de orden y lista se pintan en el mismo
            // paso: antes de la primera carga la barra mostraría hoy y saltaría
            // después al día de apertura, con «Hoy» apareciendo a continuación.
            val dayBarsVisible = tournamentId == null && state.agendaReady
            val isCompactWidth = rememberAdaptiveLayoutInfo().widthClass == AdaptiveWidthClass.Compact
            val isToday = state.dateKey == state.todayKey()
            val goToToday: () -> Unit = { changeDay(state.todayKey() >= state.dateKey) { state.navigateToToday() } }
            if (dayBarsVisible) {
                val dateKey = state.dateKey
                // Sin límite de fechas: la tira no se acota a la temporada.
                val dateKeys = remember(dateKey) {
                    LocalDate.parse(dateKey).let { center -> (-DATE_BAR_RADIUS..DATE_BAR_RADIUS).map { center.plusDays(it.toLong()).toString() }.filter { it >= DateFormatting.EARLIEST_CX_DATE } }
                }
                DateBarWithControls(
                    selectedDateKey = dateKey,
                    isToday = isToday,
                    dateKeys = dateKeys,
                    canGoPrevious = state.canGoPrevious,
                    canGoNext = state.canGoNext,
                    showInlineToday = !isCompactWidth,
                    onSelect = { target -> changeDay(target > state.dateKey) { state.navigateTo(target) } },
                    onPrevious = { changeDay(false) { state.navigateToPreviousDay() } },
                    onToday = goToToday,
                    onNext = { changeDay(true) { state.navigateToNextDay() } },
                )
            }
            // Fila de la fecha con categoría y orden de la agenda, con la misma
            // presentación y posición que Hoy en Carretera, bajo la barra de fechas.
            // En móvil fuera de hoy (Lámina 06), «Hoy» pasa a la derecha de la fecha.
            if (dayBarsVisible) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        modifier = Modifier.weight(1f).heightIn(min = 32.dp).padding(start = 12.dp, end = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = DateFormatting.formatDayMonth(state.dateKey),
                            style = CCText.S14,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        if (isCompactWidth && !isToday) {
                            TodayCompactButton(onClick = goToToday)
                        }
                    }
                    CxFiltersMenu(
                        filter = filter,
                        onChange = {
                            haptic(Haptics.Event.Selection)
                            state.selectFilter(it)
                            scope.launch { app.preferences.setCxRaceFilter(it) }
                        },
                    )
                    SortMenu(
                        current = state.sort,
                        options = CxAgendaSort.entries,
                        labelRes = { it.labelRes },
                        onPick = {
                            if (it != state.sort) haptic(Haptics.Event.Selection)
                            state.sort = it
                            scope.launch { app.preferences.setTodaySort("cx", it.name) }
                        },
                    )
                }
            }
            if (dayBarsVisible) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            if (activeSection == CxTournamentSection.GENERAL) {
                val data = general
                PullToRefreshBox(
                    isRefreshing = generalRefreshing,
                    onRefresh = { scope.launch { generalRefreshing = true; try { loadGeneral() } finally { generalRefreshing = false } } },
                    modifier = Modifier.weight(1f),
                ) {
                    if (data != null) CxTournamentGeneralContent(
                        general = data,
                        category = activeGeneralCategory,
                        categories = generalCategories,
                        rounds = state.rounds,
                        swipeState = generalSwipe,
                        onCategory = { generalCategory = it },
                        onOpenRace = { nav.navigate(Routes.cxRace(it.id, title = cxTitle(it))) },
                    )
                }
                return@Column
            }
            // Solo en la página de torneo: en Hoy, como en Hoy de carretera, la
            // descarga posterior a la caché no inserta una barra que desplace
            // la lista.
            if (tournamentId != null && state.busy && !state.isRefreshing) LinearProgressIndicator(Modifier.fillMaxWidth())
            state.error?.let { error ->
                Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(error, Modifier.weight(1f), color = MaterialTheme.colorScheme.error)
                    TextButton(onClick = { scope.launch { state.retry() } }) { Text(stringResource(R.string.cx_retry)) }
                }
            }
            if (tournamentId == null) {
                CxDayAgenda(
                    state = state,
                    clock = clock,
                    contentOffsetX = { contentOffsetX.value },
                    onWidth = { contentWidthPx = it },
                    canNavigate = { forward -> !isAnimatingNav && (if (forward) state.canGoNext else state.canGoPrevious) },
                    onSwipe = { forward -> changeDay(forward) { if (forward) state.navigateToNextDay() else state.navigateToPreviousDay() } },
                    onNextRaceDay = { changeDay(true) { state.navigateToNextRaceDay() } },
                    openTournament = { race ->
                        race.tournament?.let { nav.navigate(Routes.cxTournament(it.id, race.seasonKey, if (locale.language != "es") it.nameEn ?: it.name else it.name, it.logoUrl)) }
                    },
                    openRace = { race, category -> nav.navigate(Routes.cxRace(race.id, category, cxTitle(race))) },
                    modifier = Modifier.weight(1f),
                )
                return@Column
            }
            // Torneo: pantalla de carga completa (sin perfil inferior) mientras
            // llega la primera tanda de carreras.
            if (state.busy && !state.isRefreshing && days.isEmpty()) {
                RouteLoadingView(message = stringResource(R.string.loading), showProfile = false, modifier = Modifier.weight(1f), title = LocaleHolder.t("Ciclocross", "Cyclocross"))
            } else PullToRefreshBox(
                isRefreshing = state.isRefreshing,
                onRefresh = { scope.launch { state.refresh() } },
                modifier = Modifier.weight(1f),
            ) {
                BoxWithConstraints(Modifier.fillMaxSize()) {
                    // Un día por fila o, en pantalla ancha, dos días por fila
                    // (izquierda y derecha), como la web desde 761 px.
                    val columns = AdaptiveLayoutPolicy.feedColumns(maxWidth.value, adaptiveInfo)
                    val dayRows = remember(days, columns) { days.chunked(columns) }
                    LaunchedEffect(state.jumpDate, dayRows) {
                        state.jumpDate?.let { date ->
                            val index = dayRows.indexOfFirst { row ->
                                row.any { it.date == date }
                            }.takeIf { it >= 0 } ?: 0
                            list.scrollToItem(index)
                            state.consumeJump()
                        }
                    }
                    LazyColumn(modifier = Modifier.fillMaxSize(), state = list, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        items(dayRows, key = { row -> row.joinToString("|") { it.key } }) { row ->
                            Row(
                                modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                row.forEach { day ->
                                    CxTournamentDay(day, clock, state.rounds, Modifier.weight(1f).fillMaxHeight()) { race, category ->
                                        nav.navigate(Routes.cxRace(race.id, category, cxTitle(race)))
                                    }
                                }
                                // Un día suelto ocupa media fila a la izquierda, como la web.
                                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Día de la página de torneo: la fecha encima de sus pruebas, en una columna. */
@Composable
private fun CxTournamentDay(
    day: AgendaDay,
    clock: Instant,
    rounds: Map<String, CxRound>,
    modifier: Modifier,
    openRace: (CxRace, String?) -> Unit,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Fecha del día en gris, como en Resultados, Fichajes y Calendario.
        Text(
            DateFormatting.formatDateLabel(day.date),
            style = CCText.S14,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.semantics { heading() },
        )
        val stretchSingle = day.races.size == 1
        day.races.forEach { row ->
            if (stretchSingle) {
                Box(Modifier.fillMaxWidth().weight(1f)) {
                    CxRaceCard(row.race, row.date, clock, round = rounds[row.race.id], showTournamentLink = false,
                        fillHeight = true, openTournament = {}) { category -> openRace(row.race, category) }
                }
            } else {
                CxRaceCard(row.race, row.date, clock, round = rounds[row.race.id], showTournamentLink = false,
                    fillHeight = false, openTournament = {}) { category -> openRace(row.race, category) }
            }
        }
    }
}

/** Fila de la rejilla: una tarjeta por columna; los huecos conservan su ancho,
 *  de modo que una prueba suelta ocupa la columna izquierda. */
@Composable
private fun CxRaceRow(
    group: List<AgendaRace>,
    columns: Int,
    clock: Instant,
    rounds: Map<String, CxRound>,
    showTournamentLink: Boolean,
    openTournament: (CxRace) -> Unit,
    openRace: (CxRace, String?) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.Top,
    ) {
        group.forEach { row ->
            Box(Modifier.weight(1f).fillMaxHeight()) {
                CxRaceCard(row.race, row.date, clock, round = rounds[row.race.id], showTournamentLink = showTournamentLink,
                    fillHeight = true, openTournament = { openTournament(row.race) }) { category -> openRace(row.race, category) }
            }
        }
        repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
    }
}

/**
 * Contenido del día de la agenda general: tarjetas CX del día en la rejilla
 * adaptable, sin cabecera de día (la indica la barra de fechas), con
 * deslizamiento lateral y pull-to-refresh como Hoy en carretera.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CxDayAgenda(
    state: CyclocrossAgendaState,
    clock: Instant,
    contentOffsetX: () -> Float,
    onWidth: (Float) -> Unit,
    canNavigate: (Boolean) -> Boolean,
    onSwipe: (Boolean) -> Unit,
    onNextRaceDay: () -> Unit,
    openTournament: (CxRace) -> Unit,
    openRace: (CxRace, String?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val scope = rememberCoroutineScope()
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    // El gesto se instala una vez; lee siempre las acciones vigentes.
    val currentCanNavigate by rememberUpdatedState(canNavigate)
    val currentOnSwipe by rememberUpdatedState(onSwipe)
    val dateKey = state.dateKey
    val races = state.races
    val dayRaces = state.dayRaces
    val nextRaceDay = CyclocrossLogic.nextRaceDay(CyclocrossLogic.raceDays(races), dateKey)
    Box(
        modifier = modifier
            .fillMaxWidth()
            .onSizeChanged { onWidth(it.width.toFloat()) }
            .graphicsLayer { translationX = contentOffsetX() }
            .clipToBounds()
            .daySwipeNavigation(key = Unit, canNavigate = { currentCanNavigate(it) }, onNavigate = { currentOnSwipe(it) }),
    ) {
        PullToRefreshBox(
            isRefreshing = state.isRefreshing,
            onRefresh = { scope.launch { state.refresh() } },
            modifier = Modifier.fillMaxSize(),
        ) {
            when {
                // Un día sin detalle vigente espera a tenerlo: sus tarjetas
                // salen con todos los botones en la misma pintura.
                !state.agendaReady || state.dayAwaiting -> RouteLoadingView(
                    message = stringResource(R.string.loading),
                    showProfile = false,
                    title = LocaleHolder.t("Ciclocross", "Cyclocross"),
                )
                dayRaces.isEmpty() -> DayEmptyState(
                    title = stringResource(R.string.cx_empty_title),
                    body = stringResource(if (!state.filter.isActive) R.string.cx_empty_body else R.string.cx_empty_filter_body),
                    nextLabel = stringResource(R.string.cx_empty_next_race),
                    nextRaceDate = nextRaceDay,
                    onNextRaceDay = onNextRaceDay,
                )
                else -> BoxWithConstraints(Modifier.fillMaxSize()) {
                    val columns = AdaptiveLayoutPolicy.feedColumns(maxWidth.value, adaptiveInfo)
                    val layoutRows = remember(dayRaces, dateKey, columns) {
                        dayRaces.map { AgendaRace(it, dateKey) }.chunked(columns)
                    }
                    // Cada día empieza arriba.
                    val dayList = remember(dateKey) { LazyListState() }
                    LazyColumn(modifier = Modifier.fillMaxSize(), state = dayList, contentPadding = PaddingValues(start = CCLayout.PageSide, end = CCLayout.PageSide, top = CCLayout.PageTop, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(layoutRows, key = { group -> group.joinToString("|") { it.key } }) { group ->
                            CxRaceRow(group, columns, clock, state.rounds, showTournamentLink = true,
                                openTournament = openTournament, openRace = openRace)
                        }
                    }
                }
            }
        }
    }
}

/** Clasificación general de la página de torneo: la tabla de la ficha de
 *  carrera para la categoría elegida; deslizar cambia de categoría. */
@Composable
private fun CxTournamentGeneralContent(
    general: CxTournamentGeneral,
    category: String?,
    categories: List<String>,
    rounds: Map<String, CxRound>,
    swipeState: app.calendariociclismo.android.ui.results.ClassificationSwipeState,
    onCategory: (String) -> Unit,
    onOpenRace: (CxRace) -> Unit,
) {
    val teamMatcher = remember(general.teams) { UciResultsLogic.TeamMatcher(general.teams.map { it.roadTeam }) }
    val races = remember(general.races) { general.races.associateBy { it.id } }
    val rows = general.standings.filter { it.category == category }
    val roundList = remember(general.races, rounds) { CxPresentation.roundList(general.races, rounds) }
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    BoxWithConstraints(Modifier.fillMaxSize()) {
        // En pantalla ancha, las pruebas con su número y fecha ocupan una segunda
        // columna (web: `res-layout--context`); en estrecho no se muestran.
        val wide = roundList.isNotEmpty() && AdaptiveLayoutPolicy.usesWideDetail(maxWidth.value, adaptiveInfo)
        val table: @Composable () -> Unit = {
            Box(Modifier.classificationSwipe(categories, category, swipeState, onCategory)) {
                CxStandingsTable(
                    rows = rows,
                    state = general.states.firstOrNull { it.category == category },
                    mode = CxPresentation.standingMode(general.tournament, category, rows),
                    teamMatcher = teamMatcher,
                    rounds = rounds,
                    races = races,
                    onOpenRace = onOpenRace,
                    bySelection = CxPresentation.tournamentCompetesBySelection(general.tournament, category),
                )
            }
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp)) {
            item(key = "general:${category.orEmpty()}") {
                if (wide) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(adaptiveInfo.paneSpacing), verticalAlignment = Alignment.Top) {
                        Box(Modifier.weight(1f)) { table() }
                        Box(Modifier.width(300.dp)) { CxRoundsCard(roundList, onOpenRace) }
                    }
                } else {
                    table()
                }
            }
        }
    }
}

/**
 * Pruebas del torneo con su número de ronda y su fecha, y nada más: columna
 * lateral de la general del torneo en pantalla ancha (web: `cxRoundsContextHtml`).
 * Cada fila abre la prueba, como las cabeceras «#n» de la tabla.
 */
@Composable
private fun CxRoundsCard(items: List<CxRoundListItem>, onOpenRace: (CxRace) -> Unit) {
    SectionCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(stringResource(R.string.cx_round_list), style = CCText.S16, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
            items.forEach { item ->
                Row(
                    modifier = Modifier.fillMaxWidth().clickable(role = Role.Button) { onOpenRace(item.race) },
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.Top,
                ) {
                    Text("#${item.number}", style = CCText.S14, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(cxTitle(item.race), Modifier.weight(1f), style = CCText.S14, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(DateFormatting.formatDayMonthContent(item.race.dateKey), style = CCText.S14, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

// MARK: - Caja de categoría y enlaces

/**
 * Caja de categoría de la agenda (ME, WE, MJ…): gris neutro con texto
 * principal y radio de control; al pulsar, la onda neutra la oscurece
 * (`.cx-category-box` de `css/ciclocross.css`). Espejo de `CxCategoryBoxStyle`
 * de iOS.
 */
@Composable
internal fun CxCategoryBox(
    label: String,
    onClick: (() -> Unit)?,
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    fillWidth: Boolean = false,
) {
    val boxModifier = modifier
        .then(if (fillWidth) Modifier.fillMaxWidth() else Modifier.widthIn(min = 40.dp))
        .height(CxCategoryBoxHeight)
        .semantics { this.selected = selected }
    val shape = RoundedCornerShape(CCRadius.Control)
    val color = if (selected) neutralFillPressed else neutralFill
    val content: @Composable () -> Unit = {
        Box(Modifier.padding(horizontal = if (fillWidth) 5.dp else 8.dp), contentAlignment = Alignment.Center) {
            Text(label, style = CCText.S12, fontWeight = FontWeight.SemiBold, maxLines = 1)
        }
    }
    // Sin acción propia, la caja forma parte de un objetivo táctil mayor (la
    // columna de categoría de la agenda).
    if (onClick == null) {
        Surface(shape = shape, color = color, contentColor = MaterialTheme.colorScheme.onSurface, modifier = boxModifier, content = content)
    } else {
        Surface(onClick = onClick, shape = shape, color = color, contentColor = MaterialTheme.colorScheme.onSurface, modifier = boxModifier, content = content)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CxRaceCard(
    race: CxRace,
    date: String,
    clock: Instant,
    round: CxRound?,
    showTournamentLink: Boolean,
    fillHeight: Boolean = false,
    openTournament: () -> Unit,
    open: (String?) -> Unit,
) {
    val english = LocalConfiguration.current.locales[0].language != "es"
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val isPhone = adaptiveInfo.widthClass == AdaptiveWidthClass.Compact
    val horizontalPad = if (isPhone) 16.dp else 20.dp
    val verticalPad = if (isPhone) 12.dp else 16.dp
    val categories = CyclocrossLogic.categoriesOn(race, date)
    // Sin documento, horarios, inscritos ni clasificaciones, la ficha no tiene
    // nada que mostrar: card placeholder de Hoy en Carretera. El toque abre el
    // aviso de información en vez de navegar.
    val openRace = CyclocrossLogic.raceOpen(race)
    var showPlaceholder by remember { mutableStateOf(false) }
    // Prueba sin ningún horario asociado: misma tira tipográfica pero sin fila de horas.
    val badges = CxPresentation.usesCategoryBadges(race, categories, clock)
    val showSchedule = !badges
    val hasProgrammeStrip = categories.isNotEmpty()
    val todayKey = DateFormatting.todayKey()
    val onOpen: (String?) -> Unit = { if (openRace) open(it) else showPlaceholder = true }
    val cardModifier = if (fillHeight) Modifier.fillMaxSize() else Modifier.fillMaxWidth()
    CCCard(modifier = cardModifier) {
        // Card entera clicable (patrón de Hoy): cualquier zona abre la jornada
        // (Programa), también con resultados; los botones internos
        // (categorías, torneo) conservan su acción.
        Column(cardModifier.clickable(role = Role.Button) { if (openRace) open("programme") else showPlaceholder = true }) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(
                        start = horizontalPad,
                        end = horizontalPad,
                        top = verticalPad,
                        bottom = if (hasProgrammeStrip) 10.dp else verticalPad,
                    ),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RaceCardIdentity(CxPresentation.logo(race), countryCode = race.countryCode, stackedFlag = true, logoPlaceholder = race.raceClass != "CN", title = {
                    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        // Paridad web: nombre, clase y hamburguesa de torneo en la
                        // primera línea, torneo | manga | sede en la segunda (14 sp)
                        // y botones TV / Resumen / Dorsales en fila propia debajo.
                        val flagIsLogo = CxPresentation.logo(race).isNullOrEmpty() && race.raceClass == "CN"
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(modifier = Modifier.weight(1f, fill = false), text = if (english) race.nameEn?.takeIf { it.isNotBlank() } ?: race.name else race.name, style = CCText.S16, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (!flagIsLogo && !race.countryCode.isNullOrEmpty()) {
                                CountryFlag(race.countryCode, height = 12.dp, outlined = true)
                            }
                            // La clase califica a la prueba: junto al nombre, antes del acceso al torneo.
                            CategoryBadge(CxPresentation.raceClass(race.raceClass, english), height = 20.dp)
                            // Hamburguesa compartida con Hoy: acceso directo al torneo.
                            if (showTournamentLink && race.tournament != null) RaceCompetitionButton(LocaleHolder.t("Ver torneo", "View series"), openTournament)
                        }
                        val tournament = if (showTournamentLink) race.tournament else null
                        CxMetaLine(
                            tournament = tournament?.let { LocaleHolder.t(it.name, it.nameEn ?: it.name) },
                            round = CxPresentation.roundLabel(round),
                            venue = CxPresentation.venueLabel(race),
                            style = CCText.S14,
                            emphasize = true,
                        )
                    }
                }, details = {})
            }
            val onSummary: (() -> Unit)? = if (openRace) { { open("videos") } } else null
            val onStartlist: ((String) -> Unit)? = if (openRace) { code -> open("inscritos-$code") } else null
            CxCardBadgesRow(
                race = race,
                date = date,
                clock = clock,
                onSummary = onSummary,
                onStartlist = onStartlist,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(
                        start = horizontalPad,
                        end = horizontalPad,
                        bottom = if (hasProgrammeStrip) 10.dp else verticalPad,
                    ),
            )
            if (hasProgrammeStrip) {
                // En dos columnas, alinea el filete superior de la tira de
                // programa de las dos tarjetas de una misma fila.
                if (fillHeight) Spacer(Modifier.weight(1f))
                HorizontalDivider(
                    modifier = Modifier.padding(horizontal = horizontalPad),
                    thickness = 1.dp,
                    color = MaterialTheme.colorScheme.outlineVariant,
                )
                CxProgrammeStrip(
                    race = race,
                    categories = categories,
                    date = date,
                    clock = clock,
                    todayKey = todayKey,
                    showSchedule = showSchedule,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(
                            start = horizontalPad,
                            end = horizontalPad,
                            top = 8.dp,
                            bottom = if (isPhone) 10.dp else 14.dp,
                        ),
                    onSelect = { category, phase ->
                        val destination = when {
                            phase == CxCategoryCardState.RESULTS -> "resultados-${category.category}"
                            showSchedule && CxPresentation.categoryOpensStartlist(race, category, clock) -> "inscritos-${category.category}"
                            else -> category.category
                        }
                        onOpen(destination)
                    },
                )
            }
        }
    }
    if (showPlaceholder) CxPlaceholderModal(race = race, onDismiss = { showPlaceholder = false })
}

/** «12 pruebas» (cabecera de la página de torneo), en peso normal: la negrita es de la manga «n/total» de cada prueba. */
@Composable
private fun CxRoundsCount(total: Int) {
    Text(
        text = stringResource(R.string.cx_rounds_count, total),
        style = CCText.S12,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun MetaDot(modifier: Modifier = Modifier, style: TextStyle = CCText.S12) {
    MetaSeparator(modifier, style)
}

/**
 * Línea secundaria de la tarjeta (torneo · ronda · sede) en una sola línea.
 * Si no cabe, sale primero la sede (antes se recorta si le quedan al menos
 * 72 dp), después la ronda, y el primer dato se recorta con puntos
 * suspensivos; cada dato sale con su separador. Mismo orden que la web e iOS.
 * Compartida con la pestaña Ciclocross de Resultados. `emphasize`: torneo en
 * negrita y color principal, y manga en negrita y gris (Hoy y Últimos
 * resultados); la sede va siempre en peso normal.
 */
@Composable
internal fun CxMetaLine(tournament: String?, round: String?, venue: String?, style: TextStyle = CCText.S14, emphasize: Boolean = false) {
    // Sin datos, la línea conserva su altura para no alterar la de la tarjeta.
    if (tournament == null && round == null && venue == null) { Text("", style = style); return }
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    val parts = listOfNotNull(tournament?.let { "t" to it }, round?.let { "r" to it }, venue?.let { "v" to it })
    Layout(
        modifier = Modifier.fillMaxWidth(),
        content = {
            parts.forEachIndexed { index, (id, text) ->
                if (index > 0) MetaDot(Modifier.layoutId("d$id"), style)
                val strong = emphasize && id != "v"
                Text(
                    text, modifier = Modifier.layoutId(id), style = style,
                    fontWeight = if (strong) FontWeight.SemiBold else null,
                    color = if (strong && id == "t") MaterialTheme.colorScheme.onSurface else color,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, softWrap = false,
                )
            }
        },
    ) { measurables, constraints ->
        val gap = 5.dp.roundToPx()
        val minVenue = 72.dp.roundToPx()
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val byId = measurables.associateBy { it.layoutId as String }
        val ids = parts.map { it.first }
        val natural = ids.associateWith { byId.getValue(it).maxIntrinsicWidth(Constraints.Infinity) }
        val dotWidths = ids.drop(1).associateWith { byId.getValue("d$it").maxIntrinsicWidth(Constraints.Infinity) }
        fun extra(id: String): Int = dotWidths[id]?.let { it + 2 * gap } ?: 0
        fun widthOf(shown: List<String>): Int = shown.sumOf { natural.getValue(it) + extra(it) }
        val max = constraints.maxWidth
        val withoutVenue = if (ids.size > 1) ids.filter { it != "v" } else ids
        val venueSpace = max - widthOf(withoutVenue) - extra("v")
        // Ancho de cada dato mostrado: todo; con la sede recortada si le
        // quedan al menos 72 dp; sin la sede; o solo el primero, recortado.
        val widths: Map<String, Int> = when {
            widthOf(ids) <= max -> natural
            "v" in ids && ids.first() != "v" && venueSpace >= minOf(minVenue, natural.getValue("v")) -> natural + ("v" to venueSpace)
            widthOf(withoutVenue) <= max -> withoutVenue.associateWith { natural.getValue(it) }
            else -> mapOf(ids.first() to max)
        }
        val shown = ids.filter { it in widths }.map { id -> id to byId.getValue(id).measure(loose.copy(maxWidth = widths.getValue(id).coerceAtMost(max))) }
        val dots = shown.drop(1).associate { (id, _) -> id to byId.getValue("d$id").measure(loose) }
        val height = (shown.map { it.second.height } + dots.values.map { it.height }).maxOrNull() ?: 0
        layout(constraints.maxWidth, height) {
            var x = 0
            shown.forEachIndexed { index, (id, placeable) ->
                if (index > 0) dots[id]?.let { dot ->
                    x += gap
                    dot.placeRelative(x, (height - dot.height) / 2)
                    x += dot.width + gap
                }
                placeable.placeRelative(x, (height - placeable.height) / 2)
                x += placeable.width
            }
        }
    }
}

@Composable
internal fun CxCategoryActions(race: CxRace, category: CxCategory, clock: Instant, selected: Boolean = false, compact: Boolean = false, expanded: Boolean = false, modifier: Modifier = Modifier, onProgramme: () -> Unit, onResults: () -> Unit) {
    val phase = CxPresentation.categoryCardState(race, category, clock)
    val description = cxCategoryName(category.category)
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (compact) {
            // Prueba sin horarios: badge plano que mantiene su acción por fase.
            CxCategoryBox(category.category, if (phase == CxCategoryCardState.RESULTS) onResults else onProgramme, selected = selected, modifier = Modifier.semantics { contentDescription = description })
        } else {
            // Con horarios: la caja solo lleva el código (mismo ancho, menos
            // alta); hora o copa se muestran debajo, fuera de la caja, con la
            // tipografía de salida/meta de Hoy en Carretera.
            // Los dorsales se enlazan desde la fila de badges de la tarjeta.
            // Caja y fila de estado forman un único objetivo táctil que abre
            // la categoría (sus dorsales con hora y lista, que decide quien
            // llama; sus resultados, con la copa): ninguna zona de la columna
            // cae en la tarjeta.
            Column(
                Modifier
                    .then(if (expanded) Modifier.fillMaxWidth() else Modifier)
                    .clip(RoundedCornerShape(CCRadius.Control))
                    .clickable(role = Role.Button, onClick = if (phase == CxCategoryCardState.RESULTS) onResults else onProgramme),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                CxCategoryBox(category.category, null,
                    selected = selected, fillWidth = expanded,
                    modifier = Modifier.semantics { contentDescription = description })
                CxCategorySchedule(phase, category)
            }
        }
    }
}

/**
 * Fila propia de badges bajo el subtítulo (TV, Resumen, Dorsales), igual que
 * Hoy Ruta y Próximas: botones 12 sp SemiBold con alto táctil mínimo de 26 dp.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CxCardBadgesRow(
    race: CxRace,
    date: String,
    clock: Instant,
    onSummary: (() -> Unit)?,
    onStartlist: ((String) -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val tv = CxPresentation.agendaBroadcast(race, date, RegionDetector.allowedBroadcastGroups(), clock)
    val hasSummary = onSummary != null && CxPresentation.agendaVideo(race, date, RegionDetector.allowedBroadcastGroups()) != null
    val startlist = onStartlist?.let { CxPresentation.agendaStartlistCategory(race, date, clock) }
    if (tv == null && !hasSummary && startlist == null) return
    FlowRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        tv?.let { CxAgendaTVBadge(it) }
        if (hasSummary && onSummary != null) RaceActionBadge(
            label = stringResource(R.string.cx_summary_badge),
            icon = CCIcons.Tv,
            primaryAction = true,
            onClick = onSummary,
        )
        if (startlist != null && onStartlist != null) RaceActionBadge(
            label = stringResource(R.string.today_startlist_badge),
            icon = ImageVector.vectorResource(R.drawable.ic_startlist_bib),
            primaryAction = true,
            onClick = { onStartlist(startlist.category) },
        )
    }
}

/** Badge de TV de la tarjeta con la superficie, los textos y los colores del
 *  `TVBadge` de Hoy de carretera: chip de estado («Sin TV», «No TV España»,
 *  «Sin confirmar») sin enlace; con emisión, hora de la primera, «En directo»
 *  o «TV»; con cobertura confirmada sin canal, «TV» sin enlace. */
@Composable
private fun CxAgendaTVBadge(tv: CxAgendaTV) {
    val context = LocalContext.current
    // Emisión o cobertura confirmada: etiqueta neutra de enlace, como el
    // badge de carretera con emisiones.
    val hasTV = !tv.statusChip
    val colors = tvStatusBadgeColor(status = tv.tvStatus, hasBroadcasts = hasTV, isTvLive = tv.live)
    val label = when {
        tv.live -> stringResource(R.string.tv_badge_live)
        tv.tvStatus == "none" -> stringResource(R.string.tv_badge_no_tv)
        tv.tvStatus == "unavailable_es" -> stringResource(R.string.tv_badge_no_tv_spain)
        tv.tvStatus == "pending" -> stringResource(R.string.tv_badge_pending)
        else -> tv.firstStartUtc?.let(DateFormatting::formatTimeLocal) ?: stringResource(R.string.tv_badge_tv)
    }
    val icon = if (hasTV || tv.tvStatus == "pending") CCIcons.Tv else CCIcons.TvOff
    CCBadgeSurface(
        colors = colors,
        onClick = tv.url?.let { url -> { openBroadcastUrl(context, url) } },
        modifier = Modifier.semantics { contentDescription = listOfNotNull(tv.broadcast?.channel, label).joinToString(", ") },
    ) {
        Icon(icon, contentDescription = null, tint = colors.foreground, modifier = Modifier.size(12.dp))
        Text(label, style = CCText.S12, fontWeight = FontWeight.SemiBold, color = colors.foreground, maxLines = 1)
    }
}

/** Ancho máximo de cada columna de la tira tipográfica de programa (web: 4.75rem). */
private val CxProgrammeColumnMaxWidth = 76.dp

/** Altura mínima táctil de cada columna con horarios/resultados (~44 dp). */
private val CxProgrammeCellMinHeight = 44.dp

/** Altura mínima de cada columna en pruebas sin horarios o placeholder (web: 20 px). */
private val CxProgrammeNoScheduleMinHeight = 20.dp

/**
 * Tira tipográfica de programa de Hoy CX y Torneos: columnas limpias sin caja
 * ni separadores verticales, alineadas a la izquierda con tope de 76 dp para
 * que 2 mangas no se estiren a media tarjeta y 5 mangas quepan holgadas en
 * 360 dp. Espejo de `.race-card--cx .cx-category-times` en `css/ciclocross.css`.
 */
@Composable
private fun CxProgrammeStrip(
    race: CxRace,
    categories: List<CxCategory>,
    date: String,
    clock: Instant,
    todayKey: String,
    showSchedule: Boolean = true,
    modifier: Modifier = Modifier,
    onSelect: (CxCategory, CxCategoryCardState) -> Unit,
) {
    val maxColPx = with(LocalDensity.current) { CxProgrammeColumnMaxWidth.roundToPx() }
    Layout(
        modifier = modifier,
        content = {
            categories.forEach { category ->
                val phase = CxPresentation.categoryCardState(race, category, clock)
                val isLiveFocus = showSchedule && CxPresentation.isCategoryLiveFocus(race, category, date, clock, todayKey)
                CxProgrammeCell(
                    category = category,
                    phase = phase,
                    showSchedule = showSchedule,
                    isLiveFocus = isLiveFocus,
                    onClick = { onSelect(category, phase) },
                )
            }
        },
    ) { measurables, constraints ->
        if (measurables.isEmpty()) return@Layout layout(constraints.minWidth, 0) {}
        val count = measurables.size
        val colWidth = if (constraints.hasBoundedWidth) {
            minOf(maxColPx, (constraints.maxWidth / count).coerceAtLeast(1))
        } else {
            maxColPx
        }
        val childConstraints = Constraints(
            minWidth = colWidth,
            maxWidth = colWidth,
            minHeight = 0,
            maxHeight = constraints.maxHeight,
        )
        val placeables = measurables.map { it.measure(childConstraints) }
        val height = (placeables.maxOfOrNull { it.height } ?: 0)
            .coerceIn(constraints.minHeight, constraints.maxHeight)
        val width = if (constraints.hasBoundedWidth) {
            constraints.maxWidth
        } else {
            (colWidth * count).coerceAtLeast(constraints.minWidth)
        }
        layout(width, height) {
            var x = 0
            placeables.forEach { placeable ->
                placeable.placeRelative(x, 0)
                x += colWidth
            }
        }
    }
}

/** Columna tipográfica individual de una manga: sigla arriba y, cuando hay horarios, hora/estado abajo. */
@Composable
private fun CxProgrammeCell(
    category: CxCategory,
    phase: CxCategoryCardState,
    showSchedule: Boolean,
    isLiveFocus: Boolean,
    onClick: () -> Unit,
) {
    val categoryFullName = cxCategoryName(category.category)
    val timeText = category.startTimeUtc?.let(DateFormatting::formatTimeLocal) ?: "-"
    val stateLabel = when {
        !showSchedule -> LocaleHolder.t("Horario pendiente", "Time pending")
        phase == CxCategoryCardState.RESULTS -> stringResource(R.string.cx_results)
        phase == CxCategoryCardState.AWAITING -> LocaleHolder.t("Esperando resultados", "Awaiting results")
        phase == CxCategoryCardState.CANCELLED -> stringResource(R.string.today_subtitle_cancelled)
        else -> timeText
    }
    val codeColor = if (isLiveFocus) MaterialTheme.colorScheme.accentText else MaterialTheme.colorScheme.onSurfaceVariant
    Column(
        modifier = Modifier
            .clip(RoundedCornerShape(CCRadius.Control))
            .clickable(role = Role.Button, onClick = onClick)
            .heightIn(min = if (showSchedule) CxProgrammeCellMinHeight else CxProgrammeNoScheduleMinHeight)
            .padding(end = 8.dp, top = 2.dp, bottom = 2.dp)
            .semantics(mergeDescendants = true) {
                contentDescription = "$categoryFullName: $stateLabel"
            },
        horizontalAlignment = Alignment.Start,
        verticalArrangement = Arrangement.spacedBy(if (showSchedule) 2.dp else 0.dp, Alignment.CenterVertically),
    ) {
        Text(
            text = category.category,
            style = CCText.S12,
            fontWeight = FontWeight.SemiBold,
            color = codeColor,
            maxLines = 1,
            softWrap = false,
        )
        if (showSchedule) {
            Box(
                modifier = Modifier.heightIn(min = 20.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                when (phase) {
                    CxCategoryCardState.RESULTS -> Icon(
                        imageVector = CCIcons.Trophy,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(16.dp),
                    )
                    CxCategoryCardState.AWAITING -> WaitingResultsIndicator()
                    CxCategoryCardState.CANCELLED -> CxCancelledCross()
                    CxCategoryCardState.TIME -> Text(
                        text = timeText,
                        style = CCText.S14.copy(fontFeatureSettings = "tnum"),
                        fontWeight = if (isLiveFocus) FontWeight.Bold else FontWeight.SemiBold,
                        color = if (isLiveFocus) MaterialTheme.colorScheme.accentText else MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        softWrap = false,
                        autoSize = TextAutoSize.StepBased(
                            minFontSize = CxScheduleMinFontSize,
                            maxFontSize = CCText.S14.fontSize,
                            stepSize = 0.5.sp,
                        ),
                    )
                }
            }
        }
    }
}

/** Altura de la caja de categoría en modo sin horarios (`.cx-category-badge`). */
private val CxCategoryBoxHeight = 24.dp

/** Fila de estado reservada en modo sin horarios. */
private val CxStatusRowHeight = 24.dp

/** Cuerpo mínimo de la hora bajo la sigla (escala par: 14 sp, mínimo 10 sp). */
private val CxScheduleMinFontSize = 10.sp

/** Hora, copa, espera o cancelación bajo la caja de categoría, fuera de ella. */
@Composable
private fun CxCategorySchedule(phase: CxCategoryCardState, category: CxCategory) {
    Box(Modifier.fillMaxWidth().heightIn(min = CxStatusRowHeight), contentAlignment = Alignment.Center) {
    when (phase) {
        // Copa compacta: misma altura contenida que el horario que acompaña;
        // la acción es la de la columna de categoría.
        CxCategoryCardState.RESULTS -> Icon(CCIcons.Trophy, contentDescription = stringResource(R.string.cx_results),
            tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp))
        CxCategoryCardState.AWAITING -> WaitingResultsIndicator()
        CxCategoryCardState.CANCELLED -> CxCancelledCross()
        // Una línea en la fila de estado: 14 sp SemiBold para que el nombre (16 sp) mande siempre.
        CxCategoryCardState.TIME -> Text(category.startTimeUtc?.let(DateFormatting::formatTimeLocal) ?: "-",
            style = CCText.S14.copy(fontFeatureSettings = "tnum"), fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1, softWrap = false,
            autoSize = TextAutoSize.StepBased(minFontSize = CxScheduleMinFontSize, maxFontSize = CCText.S14.fontSize, stepSize = 0.5.sp))
    }
    }
}

/**
 * Aspa roja de una categoría cancelada: 14×10 dp con trazo grueso y extremos
 * redondeados, alineada a la izquierda en la fila de estado (web: `.cx-category-cross`).
 */
@Composable
private fun CxCancelledCross() {
    val color = MaterialTheme.colorScheme.error
    val description = stringResource(R.string.today_subtitle_cancelled)
    Canvas(Modifier.size(width = 14.dp, height = 10.dp).semantics { contentDescription = description }) {
        val stroke = 3.dp.toPx()
        drawLine(color, Offset(0f, 0f), Offset(size.width, size.height), stroke, StrokeCap.Round)
        drawLine(color, Offset(size.width, 0f), Offset(0f, size.height), stroke, StrokeCap.Round)
    }
}

package app.calendariociclismo.android.ui.navigation

import androidx.compose.material.icons.outlined.SmartDisplay
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.videos.VideosFeedScreen
import android.app.Activity
import androidx.activity.compose.BackHandler
import android.os.Bundle
import androidx.compose.foundation.background
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.SyncAlt
import app.calendariociclismo.android.ui.cyclocross.CyclocrossScreen
import app.calendariociclismo.android.ui.cyclocross.CxRaceScreen
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfo
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.material3.adaptive.navigationsuite.rememberNavigationSuiteScaffoldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import android.content.res.Configuration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import app.calendariociclismo.android.R
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.navArgument
import app.calendariociclismo.android.ui.calendar.CalendarScreen
import app.calendariociclismo.android.ui.championships.ChampionshipsScreen
import app.calendariociclismo.android.ui.race.RaceScreen
import app.calendariociclismo.android.ui.resultsfeed.ResultsFeedScreen
import app.calendariociclismo.android.ui.resultsfeed.ResultsSectionRequest
import app.calendariociclismo.android.ui.settings.FollowedCxRacesScreen
import app.calendariociclismo.android.ui.settings.FollowedRacesScreen
import app.calendariociclismo.android.ui.settings.FollowedStagesScreen
import app.calendariociclismo.android.ui.settings.SettingsScreen

import app.calendariociclismo.android.ui.stage.StageScreen
import app.calendariociclismo.android.ui.stage.ElevationProfileScreen
import app.calendariociclismo.android.ui.stage.ClimbScreen
import app.calendariociclismo.android.ui.map.RouteMapScreen
import app.calendariociclismo.android.ui.results.ResultsScreen
import app.calendariociclismo.android.ui.startlist.StartlistScreen
import app.calendariociclismo.android.ui.startorder.StartOrderScreen
import app.calendariociclismo.android.ui.teams.CxRiderProfileScreen
import app.calendariociclismo.android.ui.teams.RiderProfileScreen
import app.calendariociclismo.android.ui.teams.TeamScreen
import app.calendariociclismo.android.ui.teams.TeamsScreen
import app.calendariociclismo.android.ui.teams.LocalTeamsLinks
import app.calendariociclismo.android.ui.teams.rememberTeamsLinks
import app.calendariociclismo.android.ui.transfers.TransfersScreen
import app.calendariociclismo.android.ui.transfers.TransfersTeamScreen
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.search.LocalOpenSearch
import app.calendariociclismo.android.ui.search.SearchSheet
import app.calendariociclismo.android.ui.today.HighlightsBannerState
import app.calendariociclismo.android.ui.today.TodayScreen
import app.calendariociclismo.android.ui.upcoming.UpcomingScreen
import app.calendariociclismo.android.ui.components.HomeDiscipline
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.ResultsSection
import app.calendariociclismo.android.util.RoadTodayAvailability
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.compose.runtime.rememberCoroutineScope
import app.calendariociclismo.android.util.rememberHaptics
import com.google.android.play.core.review.ReviewManagerFactory
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import java.time.YearMonth

/**
 * Enlace interno para fijar la disciplina de Hoy y Próximas desde un deep link
 * o App Link antes de navegar a su pestaña. Mismo patrón que
 * `TransfersDeepLink`.
 */
object HomeDeepLink {
    data class Request(val road: Boolean? = null, val nonce: Long = System.nanoTime())
    private val _pending = MutableStateFlow<Request?>(null)
    val pending: StateFlow<Request?> = _pending
    fun open(road: Boolean? = null) { _pending.value = Request(road) }
    fun consume() { _pending.value = null }
}

/**
 * Navegación principal adaptativa: barra inferior en móvil y rail en ventanas
 * amplias, con Hoy, Próximas, Resultados, Equipos y Vídeos (6.0). Ajustes se abre desde la cabecera de Hoy o, mientras Hoy está
 * oculta ([RoadTodayAvailability]), desde la de Ciclocross, en paridad con iOS.
 */
@Composable
fun AppNavHost(navController: NavHostController) {
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route
    val haptic = rememberHaptics()
    val app = rememberApp()
    val context = LocalContext.current
    val isSubscribed by app.premium.isSubscribed.collectAsState()
    val legacyPremiumActive by app.premium.isLegacyPremiumActive.collectAsState()
    var showContributionPrompt by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val initialRoadPinned = remember { runBlocking { app.preferences.snapshotIsRoadPinned() } }
    val isRoadPinned by app.preferences.isRoadPinned.collectAsState(initial = initialRoadPinned)
    // Temporada de carretera (fuera del periodo de Ciclocross de [RoadTodayAvailability]):
    // abre en Ruta; si Ruta está fijada con la chincheta, también abre en Ruta.
    var todayVisible by remember { mutableStateOf(RoadTodayAvailability.isVisible()) }
    // Sin Ciclocross (del primer lunes de marzo al tercer lunes de agosto), la
    // primera pestaña muestra siempre carretera, sin conmutador.
    var cyclocrossAvailable by remember { mutableStateOf(RoadTodayAvailability.isCyclocrossAvailable()) }
    // Disciplina compartida por Próximas y Hoy.
    var showsRoadToday by rememberSaveable { mutableStateOf(todayVisible || !cyclocrossAvailable || initialRoadPinned) }
    // Fecha concreta al entrar en Hoy desde la línea de pruebas agrupadas de Próximas.
    var pendingTodayDateKey by rememberSaveable { mutableStateOf<String?>(null) }
    // Sección concreta al abrir Resultados desde «Todos los resultados» en Próximas.
    var pendingResultsSection by remember { mutableStateOf<ResultsSectionRequest?>(null) }
    // Cintillo común (Ciclocross y carretera): un único estado para Hoy y
    // Próximas, de modo que cambiar de pestaña no lo recarga ni reinicia el
    // carrusel.
    val homeHighlights = remember { HighlightsBannerState(listOf("cx", "road")) }

    val homeRequest by HomeDeepLink.pending.collectAsState()
    LaunchedEffect(homeRequest) {
        val req = homeRequest ?: return@LaunchedEffect
        if (req.road != null) showsRoadToday = req.road
        pendingTodayDateKey = null
        HomeDeepLink.consume()
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    LaunchedEffect(lifecycleOwner) {
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            cyclocrossAvailable = RoadTodayAvailability.isCyclocrossAvailable()
            val visible = RoadTodayAvailability.isVisible()
            if (visible != todayVisible) {
                todayVisible = visible
                if (visible || !cyclocrossAvailable || isRoadPinned) showsRoadToday = true
            } else if (!cyclocrossAvailable) {
                showsRoadToday = true
            }
        }
    }
    val mainTabs = Routes.MAIN_TABS
    val homeRoute = Routes.HOME
    // El destino inicial se fija al crear el grafo: cambiarlo reiniciaría la
    // pila de navegación al reanudar. Próximas hasta el primer lunes de 2027.
    val startRoute = remember { Routes.initialTab() }
    // La pestaña Ciclocross se rotula Hoy, con su icono: alberga la agenda de
    // Ciclocross y, desde el conmutador, Hoy de carretera.
    val tabs = mainTabs.map { route ->
        if (route == Routes.CYCLOCROSS) HomeTab
        else allTabs.first { it.route == route }
    }

    // Registrar pantalla visible en Firebase Analytics.
    // today, results_feed, calendar (month/season), transfers se loggean desde
    // sus pantallas con parámetros. race_detail, stage_detail, elevation_profile
    // también se loggean desde sus pantallas. Mantener paridad con iOS.
    LaunchedEffect(currentRoute) {
        if (currentRoute == null) return@LaunchedEffect

        val screenName = when {
            currentRoute == Routes.TODAY -> return@LaunchedEffect
            // Hoy registra `today` o `cyclocross` y Próximas, `upcoming` o
            // `upcoming_cx`, desde su pantalla activa.
            currentRoute == Routes.CYCLOCROSS -> return@LaunchedEffect
            currentRoute == Routes.UPCOMING -> return@LaunchedEffect
            currentRoute == Routes.RESULTS_FEED -> return@LaunchedEffect
            // Vídeos registra `videos` o `videos_cx` según la disciplina.
            currentRoute == Routes.VIDEOS -> return@LaunchedEffect
            currentRoute == Routes.CALENDAR -> return@LaunchedEffect
            currentRoute == Routes.TRANSFERS_HIGHLIGHT -> return@LaunchedEffect
            currentRoute == Routes.SETTINGS -> "settings"
            currentRoute.startsWith("race/") -> return@LaunchedEffect
            currentRoute.startsWith("stage/") -> return@LaunchedEffect
            currentRoute.startsWith("elevation_profile/") -> return@LaunchedEffect
            // La ficha de puerto loggea "climb_detail" desde su pantalla.
            currentRoute.startsWith("climb/") -> return@LaunchedEffect
            // El mapa del recorrido loggea "route_map" desde su pantalla.
            currentRoute.startsWith("route_map/") -> return@LaunchedEffect
            // La ficha de corredor loggea "rider_profile" / "cx_rider_profile" desde su pantalla.
            currentRoute.startsWith("rider/") || currentRoute.startsWith("cx_rider/") -> return@LaunchedEffect
            // Equipos y Corredores (6.0): la portada es "teams"; la ficha de
            // equipo loggea "team_profile" desde su pantalla, con el nombre.
            currentRoute == Routes.TEAMS -> "teams"
            currentRoute.startsWith("team/") -> return@LaunchedEffect
            // La ficha y la página de torneo de ciclocross loggean "cx_race" y
            // "cx_tournament" desde su pantalla, con el nombre; aquí solo
            // llegaría la plantilla de la ruta, sin identidad.
            currentRoute.startsWith("cx_race/") -> return@LaunchedEffect
            currentRoute.startsWith("cx_tournament/") -> return@LaunchedEffect
            else -> currentRoute
        }

        app.analytics.logScreenView(screenName)
    }

    LaunchedEffect(currentRoute, isSubscribed, legacyPremiumActive) {
        val route = currentRoute ?: return@LaunchedEffect
        val contentRoute = route in mainTabs || route.startsWith("race/") ||
            route.startsWith("stage/") || route.startsWith("elevation_profile/") ||
            route.startsWith("climb/") || route.startsWith("route_map/") || route.startsWith("startlist/") ||
            route.startsWith("start_order/") || route.startsWith("results/") ||
            route.startsWith("transfers_team/") || route == Routes.CALENDAR
        if (!contentRoute) return@LaunchedEffect
        val meaningfulAction = route.startsWith("race/") || route.startsWith("stage/") ||
            route.startsWith("elevation_profile/") || route.startsWith("climb/") ||
            route.startsWith("route_map/") || route.startsWith("startlist/") || route.startsWith("start_order/") ||
            route.startsWith("results/") || route.startsWith("transfers_team/")
        if (app.preferences.recordContributionContentView(
                route == startRoute,
                isSubscribed || legacyPremiumActive,
                meaningfulAction,
            )
        ) {
            showContributionPrompt = true
            app.analytics.logEvent("contribution_prompt_view")
        }
        if (app.preferences.recordReviewContentView(route == startRoute, meaningfulAction)) {
            val activity = context as? Activity ?: return@LaunchedEffect
            app.preferences.markReviewRequested()
            runCatching {
                val manager = ReviewManagerFactory.create(context)
                val reviewInfo = manager.requestReviewFlow().await()
                manager.launchReviewFlow(activity, reviewInfo).await()
            }.onFailure { error ->
                app.analytics.logEvent("review_prompt_error", Bundle().apply {
                    putString("reason", error::class.simpleName)
                })
            }
        }
    }

    // Buscador: hoja sobre la pestaña en curso, abierta desde la lupa de cada cabecera.
    var showSearch by rememberSaveable { mutableStateOf(false) }
    val showPrimaryNavigation = currentRoute in mainTabs
    val navigationSuiteState = rememberNavigationSuiteScaffoldState()
    val tabLabels = tabs.map { stringResource(it.labelRes) }
    LaunchedEffect(showPrimaryNavigation) {
        if (showPrimaryNavigation) navigationSuiteState.show() else navigationSuiteState.hide()
    }

    // La suite cambia automáticamente entre barra inferior y rail lateral según
    // la ventana disponible. Las rutas de detalle —incluidos dorsales y orden de
    // salida— siguen siendo destinos jerárquicos y ocultan la navegación primaria.
    // Barra inferior y rail sobre la superficie de las tarjetas (blanca en
    // claro, tono de tarjeta en oscuro). Pestaña activa en acento, sin la
    // píldora indicadora de Material.
    val colors = MaterialTheme.colorScheme
    val itemColors = NavigationSuiteDefaults.itemColors(
        navigationBarItemColors = NavigationBarItemDefaults.colors(
            selectedIconColor = colors.primary,
            selectedTextColor = colors.primary,
            indicatorColor = Color.Transparent,
            unselectedIconColor = colors.onSurfaceVariant,
            unselectedTextColor = colors.onSurfaceVariant,
        ),
        navigationRailItemColors = NavigationRailItemDefaults.colors(
            selectedIconColor = colors.primary,
            selectedTextColor = colors.primary,
            indicatorColor = Color.Transparent,
            unselectedIconColor = colors.onSurfaceVariant,
            unselectedTextColor = colors.onSurfaceVariant,
        ),
    )
    val navigationSuiteColors = NavigationSuiteDefaults.colors(
        navigationBarContainerColor = colors.surface,
        navigationRailContainerColor = colors.surface,
    )
    // En horizontal, también en el móvil, el carril lateral a la izquierda: la
    // barra inferior se comería la poca altura disponible.
    val isLandscape = LocalConfiguration.current.orientation == Configuration.ORIENTATION_LANDSCAPE
    val layoutType = if (isLandscape) NavigationSuiteType.NavigationRail
        else NavigationSuiteScaffoldDefaults.calculateFromAdaptiveInfo(currentWindowAdaptiveInfo())
    val bottomBar = layoutType == NavigationSuiteType.NavigationBar
    fun isSelected(tab: TabItem) = currentRoute == tab.route ||
        (currentRoute != null && tab.route == currentRoute.split("/").firstOrNull())
    val onTabClick: (TabItem) -> Unit = { tab ->
        if (!isSelected(tab)) {
            haptic(Haptics.Event.Navigation)
            navController.selectTab(tab.route)
        }
    }
    val tabIcon: @Composable (TabItem, String) -> Unit = { tab, label ->
        Icon(
            painter = tab.iconResource?.let { painterResource(it) }
                ?: rememberVectorPainter(requireNotNull(tab.icon)),
            // La etiqueta visible ya nombra la pestaña: sin repetirla.
            contentDescription = null,
            // 27 dp: el tamaño con que iOS pinta los mismos iconos en su barra.
            modifier = Modifier.size(
                width = if (tab.iconResource == R.drawable.ic_cyclocross) 40.dp else 27.dp,
                height = 27.dp,
            ),
        )
    }
    val density = LocalDensity.current
    val tabLabel: @Composable (String, Boolean) -> Unit = { label, _ ->
        // Con 5 pestañas («Resultados», «Próximas»), acotar la escala efectiva a 1,15×
        // evita recortes en la barra inferior en pantallas de 360 dp a 2,0×.
        val cappedFactor = density.fontScale.coerceAtMost(1.15f) / density.fontScale
        Text(
            text = label,
            // 10 sp Medium, igual que los rótulos de la barra inferior en iOS.
            style = MaterialTheme.typography.labelSmall.copy(
                fontSize = (10f * cappedFactor).sp,
                lineHeight = (12f * cappedFactor).sp,
                fontWeight = FontWeight.Medium,
            ),
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis,
        )
    }
    // Fichas de Equipos y Corredores: cualquier nombre con ficha la abre.
    val openTeamsRoute: (String) -> Unit = remember(navController) { { route -> navController.navigate(route) } }
    val teamsLinks = rememberTeamsLinks(openTeamsRoute)
    CompositionLocalProvider(LocalOpenSearch provides { showSearch = true }, LocalTeamsLinks provides teamsLinks) {
    NavigationSuiteScaffold(
        state = navigationSuiteState,
        // En móvil la barra inferior se dibuja aquí debajo (ancho acotado por
        // pestaña); la suite solo aporta el rail lateral de pantallas anchas.
        layoutType = if (bottomBar) NavigationSuiteType.None else layoutType,
        containerColor = MaterialTheme.colorScheme.background,
        navigationSuiteColors = navigationSuiteColors,
        navigationSuiteItems = {
            tabs.forEachIndexed { index, tab ->
                val selected = isSelected(tab)
                val label = tabLabels[index]
                item(
                    selected = selected,
                    onClick = { onTabClick(tab) },
                    icon = { tabIcon(tab, label) },
                    label = { tabLabel(label, selected) },
                    colors = itemColors,
                )
            }
        },
    ) {
        Column(modifier = Modifier.fillMaxSize()) {
            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            NavHost(
                navController = navController,
                startDestination = startRoute,
                modifier = Modifier
                    .background(MaterialTheme.colorScheme.background),
            ) {
                composable(Routes.TODAY) { TodayScreen(navController) }
                composable(Routes.RESULTS_FEED) {
                    ResultsFeedScreen(
                        navController = navController,
                        requestedSection = pendingResultsSection,
                        onConsumeRequestedSection = { pendingResultsSection = null },
                    )
                }
                // Calendario (6.0): fuera de la barra, con retorno, en la pila de
                // la pestaña desde la que se abre.
                composable(
                    route = Routes.CALENDAR,
                    arguments = listOf(navArgument("month") { type = NavType.StringType; nullable = true; defaultValue = null }),
                ) { entry ->
                    CalendarScreen(
                        navController,
                        initialMonth = entry.arguments?.getString("month")?.let { runCatching { YearMonth.parse(it) }.getOrNull() },
                        onBack = { navController.popBackStack() },
                    )
                }
                composable(Routes.VIDEOS) { VideosFeedScreen(navController) }
                composable(Routes.CYCLOCROSS) {
                    val showsRoad = showsRoadToday || !cyclocrossAvailable
                    val onToggleRoadPin: () -> Unit = {
                        scope.launch { app.preferences.setRoadPinned(!isRoadPinned) }
                    }
                    // Cada disciplina conserva su estado guardado al alternar.
                    val disciplineStates = rememberSaveableStateHolder()
                    disciplineStates.SaveableStateProvider(if (showsRoad) "road" else "cyclocross") {
                        if (showsRoad) {
                            TodayScreen(
                                navController,
                                onSelectCyclocross = if (cyclocrossAvailable) ({ showsRoadToday = false }) else null,
                                highlights = homeHighlights,
                                isRoadPinned = isRoadPinned,
                                onToggleRoadPin = onToggleRoadPin,
                                initialDateKey = pendingTodayDateKey,
                            )
                        } else {
                            CyclocrossScreen(
                                navController,
                                showSettingsShortcut = true,
                                roadTodayVisible = false,
                                onSelectRoad = { showsRoadToday = true },
                                highlights = homeHighlights,
                                isRoadPinned = isRoadPinned,
                                onToggleRoadPin = onToggleRoadPin,
                                initialDateKey = pendingTodayDateKey,
                            )
                        }
                    }
                }
                composable(Routes.UPCOMING) {
                    val showsRoad = showsRoadToday || !cyclocrossAvailable
                    fun openTab(route: String) = navController.selectTab(route)
                    UpcomingScreen(
                        navController = navController,
                        discipline = if (showsRoad) HomeDiscipline.ROAD else HomeDiscipline.CYCLOCROSS,
                        showsDisciplineSwitch = cyclocrossAvailable,
                        isRoadPinned = isRoadPinned,
                        onSelectDiscipline = { showsRoadToday = it == HomeDiscipline.ROAD },
                        onToggleRoadPin = { scope.launch { app.preferences.setRoadPinned(!isRoadPinned) } },
                        onSelectToday = { dateKey ->
                            pendingTodayDateKey = dateKey
                            openTab(Routes.CYCLOCROSS)
                        },
                        onOpenCalendar = { navController.navigate(Routes.calendar()) { launchSingleTop = true } },
                        onOpenResults = { targetDiscipline ->
                            pendingResultsSection = ResultsSectionRequest(
                                if (targetDiscipline == HomeDiscipline.CYCLOCROSS) ResultsSection.CYCLOCROSS else ResultsSection.ROAD,
                            )
                            openTab(Routes.RESULTS_FEED)
                            navController.popBackStack(Routes.RESULTS_FEED, inclusive = false)
                        },
                        highlights = homeHighlights,
                    )
                }
                composable(Routes.CX_TOURNAMENT, arguments = listOf(
                    navArgument("tournamentId") { type = NavType.StringType },
                    navArgument("season") { type = NavType.StringType },
                    navArgument("name") { type = NavType.StringType },
                    navArgument("logo") { type = NavType.StringType; nullable = true; defaultValue = null },
                    navArgument("section") { type = NavType.StringType; nullable = true; defaultValue = null },
                    navArgument("category") { type = NavType.StringType; nullable = true; defaultValue = null },
                )) { entry ->
                    CyclocrossScreen(
                        nav = navController,
                        tournamentId = entry.arguments?.getString("tournamentId"),
                        selectedSeason = entry.arguments?.getString("season"),
                        tournamentName = entry.arguments?.getString("name"),
                        tournamentLogo = entry.arguments?.getString("logo"),
                        initialSection = entry.arguments?.getString("section"),
                        initialCategory = entry.arguments?.getString("category"),
                    )
                }
                composable(Routes.CX_RACE, arguments = listOf(
                    navArgument("raceId") { type = NavType.StringType },
                    navArgument("category") { type = NavType.StringType; nullable = true; defaultValue = null },
                    navArgument("title") { type = NavType.StringType; nullable = true; defaultValue = null },
                )) { entry -> CxRaceScreen(navController, entry.arguments?.getString("raceId").orEmpty(), entry.arguments?.getString("category"), entry.arguments?.getString("title")) }
                composable(Routes.TRANSFERS_HIGHLIGHT) { TransfersScreen(navController, showBackArrow = true) }
                composable(Routes.SETTINGS) { SettingsScreen(navController) }

                composable(
                    route = Routes.TRANSFERS_TEAM,
                    arguments = listOf(navArgument("teamId") { type = NavType.StringType }),
                ) { entry ->
                    TransfersTeamScreen(
                        teamId = entry.arguments?.getString("teamId").orEmpty(),
                        navController = navController,
                    )
                }

                composable(route = Routes.TEAMS) {
                    TeamsScreen(navController = navController)
                }

                composable(
                    route = Routes.TEAM,
                    arguments = listOf(navArgument("teamId") { type = NavType.StringType }),
                ) { entry ->
                    TeamScreen(
                        navController = navController,
                        teamId = entry.arguments?.getString("teamId").orEmpty(),
                    )
                }

                composable(
                    route = Routes.RIDER,
                    arguments = listOf(navArgument("riderId") { type = NavType.StringType }),
                ) { entry ->
                    RiderProfileScreen(
                        navController = navController,
                        riderId = entry.arguments?.getString("riderId").orEmpty(),
                    )
                }

                composable(
                    route = Routes.CX_RIDER,
                    arguments = listOf(navArgument("riderId") { type = NavType.StringType }),
                ) { entry ->
                    CxRiderProfileScreen(
                        navController = navController,
                        riderId = entry.arguments?.getString("riderId").orEmpty(),
                    )
                }

                composable(
                    route = Routes.RACE,
                    arguments = listOf(navArgument("raceId") { type = NavType.StringType }),
                ) { entry ->
                    RaceScreen(
                        raceId = entry.arguments?.getString("raceId").orEmpty(),
                        navController = navController,
                    )
                }
                composable(
                    route = Routes.STAGE,
                    arguments = listOf(
                        navArgument("stageId") { type = NavType.StringType },
                        navArgument("raceId") { type = NavType.StringType; nullable = true; defaultValue = null },
                        navArgument("title") { type = NavType.StringType; nullable = true; defaultValue = null },
                        navArgument("section") { type = NavType.StringType; nullable = true; defaultValue = null },
                    ),
                ) { entry ->
                    StageScreen(
                        stageId = entry.arguments?.getString("stageId").orEmpty(),
                        raceId = entry.arguments?.getString("raceId"),
                        titleHint = entry.arguments?.getString("title"),
                        section = entry.arguments?.getString("section"),
                        navController = navController,
                    )
                }

                composable(
                    route = "elevation_profile/{rdId}",
                    arguments = listOf(navArgument("rdId") { type = NavType.StringType }),
                ) { entry ->
                    ElevationProfileScreen(
                        rdId = entry.arguments?.getString("rdId").orEmpty(),
                        navController = navController,
                    )
                }

                composable(
                    route = Routes.CLIMB,
                    arguments = listOf(
                        navArgument("rdId") { type = NavType.StringType },
                        navArgument("index") { type = NavType.IntType },
                    ),
                ) { entry ->
                    ClimbScreen(
                        rdId = entry.arguments?.getString("rdId").orEmpty(),
                        index = entry.arguments?.getInt("index") ?: 0,
                        navController = navController,
                    )
                }

                composable(
                    route = Routes.ROUTE_MAP,
                    arguments = listOf(navArgument("rdId") { type = NavType.StringType }),
                ) { entry ->
                    RouteMapScreen(
                        rdId = entry.arguments?.getString("rdId").orEmpty(),
                        navController = navController,
                    )
                }

                composable(
                    route = Routes.STARTLIST,
                    arguments = listOf(
                        navArgument("raceId") { type = NavType.StringType },
                        navArgument("placeholder") { type = NavType.BoolType; defaultValue = false },
                    ),
                ) { entry ->
                    StartlistScreen(
                        raceId = entry.arguments?.getString("raceId").orEmpty(),
                        fromPlaceholder = entry.arguments?.getBoolean("placeholder") ?: false,
                        navController = navController,
                        app = app,
                        context = LocalContext.current,
                    )
                }

                composable(
                    route = Routes.START_ORDER,
                    arguments = listOf(navArgument("raceDayId") { type = NavType.StringType }),
                ) { entry ->
                    StartOrderScreen(
                        raceDayId = entry.arguments?.getString("raceDayId").orEmpty(),
                        navController = navController,
                    )
                }

                composable(
                    route = Routes.RESULTS,
                    arguments = listOf(
                        navArgument("raceId") { type = NavType.StringType },
                        navArgument("stage") { type = NavType.StringType; nullable = true; defaultValue = null },
                        navArgument("sfx") { type = NavType.StringType; nullable = true; defaultValue = null },
                        navArgument("class") { type = NavType.StringType; nullable = true; defaultValue = null },
                    ),
                ) { entry ->
                    ResultsScreen(
                        raceId = entry.arguments?.getString("raceId").orEmpty(),
                        initialStageNumber = entry.arguments?.getString("stage")?.toIntOrNull(),
                        initialStageSuffix = entry.arguments?.getString("sfx"),
                        initialClassKind = entry.arguments?.getString("class"),
                        navController = navController,
                    )
                }

                composable(route = Routes.FOLLOWED_RACES) {
                    FollowedRacesScreen(navController = navController)
                }

                composable(route = Routes.FOLLOWED_STAGES) {
                    FollowedStagesScreen(navController = navController)
                }

                composable(route = Routes.FOLLOWED_CX_RACES) {
                    FollowedCxRacesScreen(navController = navController)
                }

                composable(route = Routes.CHAMPIONSHIPS) {
                    ChampionshipsScreen(navController = navController)
                }
            }
            }
            // Con cuatro pestañas la barra de Material las repartía por todo el
            // ancho y quedaban muy separadas: cada pestaña ocupa como máximo
            // BottomBarItemMaxWidth y el conjunto se centra sobre la superficie.
            AnimatedVisibility(visible = bottomBar && showPrimaryNavigation) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(colors.surface),
                    contentAlignment = Alignment.TopCenter,
                ) {
                    NavigationBar(
                        modifier = Modifier.widthIn(max = BottomBarItemMaxWidth * tabs.size),
                        containerColor = Color.Transparent,
                    ) {
                        tabs.forEachIndexed { index, tab ->
                            val selected = isSelected(tab)
                            val label = tabLabels[index]
                            NavigationBarItem(
                                selected = selected,
                                onClick = { onTabClick(tab) },
                                icon = { tabIcon(tab, label) },
                                label = { tabLabel(label, selected) },
                                colors = itemColors.navigationBarItemColors,
                            )
                        }
                    }
                }
            }
        }
    }
    }

    if (showSearch) SearchSheet(navController) { showSearch = false }

    if (showContributionPrompt) {
        AlertDialog(
            onDismissRequest = {
                showContributionPrompt = false
                app.analytics.logEvent("contribution_prompt_action")
            },
            title = { Text(stringResource(R.string.contribution_prompt_title)) },
            text = { Text(stringResource(R.string.contribution_prompt_body)) },
            confirmButton = {
                TextButton(onClick = {
                    showContributionPrompt = false
                    app.analytics.logEvent("contribution_prompt_action")
                    app.premium.presentSupport()
                }) { Text(stringResource(R.string.contribution_prompt_open)) }
            },
            dismissButton = {
                TextButton(onClick = {
                    showContributionPrompt = false
                    app.analytics.logEvent("contribution_prompt_action")
                }) { Text(stringResource(R.string.contribution_prompt_later)) }
            },
        )
        LaunchedEffect(Unit) { app.preferences.recordContributionPromptDecision() }
    }

}

/**
 * `labelRes` se resuelve via `stringResource(...)` en cada render —
 * cambia automáticamente al idioma activo cuando el usuario lo modifica.
 */
private data class TabItem(
    val route: String,
    val labelRes: Int,
    val icon: ImageVector? = null,
    val iconResource: Int? = null,
)

private val BottomBarItemMaxWidth = 80.dp

private val allTabs = listOf(
    TabItem(Routes.TODAY, R.string.tab_today, CCIcons.TabToday),
    TabItem(Routes.RESULTS_FEED, R.string.tab_results, CCIcons.Trophy),
    TabItem(Routes.TEAMS, R.string.tab_teams, CCIcons.TabTeams),
    TabItem(Routes.VIDEOS, R.string.tab_videos, CCIcons.TabVideos),
    TabItem(Routes.UPCOMING, R.string.tab_upcoming, CCIcons.TabUpcoming),
    TabItem(Routes.CYCLOCROSS, R.string.tab_cyclocross, iconResource = R.drawable.ic_cyclocross),
)

/** Pestaña Ciclocross rotulada Hoy mientras Hoy de carretera está oculta. */
private val HomeTab = TabItem(Routes.CYCLOCROSS, R.string.tab_today, CCIcons.TabToday)

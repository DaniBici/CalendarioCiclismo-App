package app.calendariociclismo.android.ui.teams

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.key
import androidx.compose.ui.res.painterResource
import app.calendariociclismo.android.R
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.rememberHaptics
import androidx.navigation.NavController
import app.calendariociclismo.android.data.model.TeamsRider
import app.calendariociclismo.android.data.model.TeamsRiderProfile
import app.calendariociclismo.android.data.model.TeamsTeam
import app.calendariociclismo.android.data.model.TeamsTeamDetail
import app.calendariociclismo.android.data.model.TeamsTeamResult
import app.calendariociclismo.android.data.model.TeamsUpcomingRace
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.DetailTopBar
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.components.MetaSeparatorGap
import app.calendariociclismo.android.ui.components.metaSeparated
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.navigation.selectTab
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.scaledByFont
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamsLogic
import java.util.Locale

/**
 * Ficha de un equipo de la temporada: cabecera con sus colores, plantilla,
 * próximas pruebas, victorias y pruebas disputadas. La cabecera y la plantilla
 * salen del directorio guardado; las pruebas llegan después.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TeamScreen(navController: NavController, teamId: String) {
    val app = rememberApp()
    val context = LocalContext.current
    val openRace = rememberRaceOpener(navController)
    val repository = app.teamsRepository
    val directory by repository.directory.collectAsState()
    var directoryLoaded by remember { mutableStateOf(directory != null) }
    var jerseyReady by remember(teamId) { mutableStateOf(false) }
    var showJerseyViewer by remember(teamId) { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    var isRefreshing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(attempt) {
        runCatching { repository.loadDirectory() }
        directoryLoaded = true
    }
    val skeleton = remember(directory, teamId) { directory?.let { repository.teamSkeleton(it, teamId) } }
    val skeletonJersey = skeleton?.team?.jerseyUrl
    LaunchedEffect(teamId, skeleton != null, skeletonJersey) {
        if (skeleton == null) {
            jerseyReady = false
            return@LaunchedEffect
        }
        if (!skeletonJersey.isNullOrBlank()) {
            preloadTeamJerseys(context, listOf(skeletonJersey))
        }
        jerseyReady = true
    }
    var races by remember(teamId) { mutableStateOf(repository.cachedTeamRaces(teamId)) }
    var racesFailed by remember(teamId) { mutableStateOf(false) }
    LaunchedEffect(teamId, attempt) {
        racesFailed = false
        runCatching { repository.teamRaces(teamId) }
            .onSuccess { races = it }
            .onFailure { racesFailed = true }
    }
    val onRefresh: () -> Unit = {
        if (!isRefreshing) {
            scope.launch {
                isRefreshing = true
                try {
                    runCatching { repository.loadDirectory(force = true) }
                    runCatching { repository.teamRaces(teamId, force = true) }
                        .onSuccess {
                            races = it
                            racesFailed = false
                        }
                        .onFailure {
                            if (races == null) racesFailed = true
                        }
                } finally {
                    isRefreshing = false
                }
            }
        }
    }
    val teamName = skeleton?.team?.name
    LaunchedEffect(teamName) {
        if (teamName != null) {
            app.analytics.logScreenView(
                "team_profile",
                android.os.Bundle().apply {
                    putString("team_id", teamId)
                    putString("team_name", teamName)
                },
            )
        }
    }
    if (showJerseyViewer) {
        val t = skeleton?.team
        val front = t?.jerseyUrl?.takeIf(String::isNotBlank)
        if (t != null && front != null) {
            TeamJerseyViewerDialog(
                teamName = t.name,
                frontUrl = front,
                backUrl = t.jerseyBackUrl,
                onDismiss = { showJerseyViewer = false },
            )
        }
    }
    Scaffold(
        topBar = {
            DetailTopBar(
                onBack = { navController.popBackStack() },
                title = teamName.orEmpty(),
                modifier = Modifier.statusBarsPadding(),
            )
        },
    ) { padding ->
        when {
            skeleton != null && jerseyReady -> PullToRefreshBox(
                isRefreshing = isRefreshing,
                onRefresh = onRefresh,
                modifier = Modifier.fillMaxSize().padding(padding),
            ) {
                TeamContent(
                    detail = skeleton.copy(
                        upcoming = races?.upcoming.orEmpty(),
                        results = races?.results.orEmpty(),
                        wins = races?.wins.orEmpty(),
                    ),
                    racesState = when {
                        races != null -> RacesState.Ready
                        racesFailed -> RacesState.Failed
                        else -> RacesState.Loading
                    },
                    onRetryRaces = { attempt++ },
                    onOpenRider = { riderId -> navController.navigate(Routes.rider(riderId)) },
                    onOpenRace = openRace,
                    onOpenStartlist = { raceId -> navController.navigate(Routes.startlist(raceId)) },
                    onOpenResults = { target ->
                        navController.navigate(Routes.results(target.raceId, target.stage, target.classKind, target.suffix))
                    },
                    onOpenTransfers = { navController.navigate(Routes.transfersTeam(teamId)) },
                    onEnlargeJersey = { showJerseyViewer = true },
                    modifier = Modifier.fillMaxSize(),
                )
            }
            !directoryLoaded || skeleton != null -> TeamsLoading(Modifier.padding(padding))
            else -> TeamsUnavailable(
                onRetry = if (directory == null) ({ directoryLoaded = false; attempt++ }) else ({ navController.selectTab(Routes.TEAMS) }),
                message = if (directory == null) {
                    LocaleHolder.t("No se ha podido cargar el equipo. Comprueba la conexión.", "The team could not be loaded. Check your connection.")
                } else {
                    LocaleHolder.t("Este equipo no tiene ficha en ${TeamsLogic.SEASON}.", "This team has no ${TeamsLogic.SEASON} page.")
                },
                actionLabel = if (directory == null) LocaleHolder.t("Reintentar", "Retry") else LocaleHolder.t("Ver equipos", "See teams"),
                modifier = Modifier.padding(padding),
            )
        }
    }
}

/** Estado de las secciones que llegan por red (pruebas y resultados). */
internal enum class RacesState { Loading, Ready, Failed }

@Composable
private fun TeamContent(
    detail: TeamsTeamDetail,
    racesState: RacesState,
    onRetryRaces: () -> Unit,
    onOpenRider: (String) -> Unit,
    onOpenRace: (String) -> Unit,
    onOpenStartlist: (String) -> Unit,
    onOpenResults: (TeamsLogic.ResultsTarget) -> Unit,
    onOpenTransfers: () -> Unit,
    onEnlargeJersey: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var rosterExpanded by rememberSaveable { mutableStateOf(false) }
    // Orden elegido; sin elegir, por ránking en móvil y de la A a la Z en vistas anchas.
    var rosterOrder by rememberSaveable { mutableStateOf<TeamsLogic.RosterOrder?>(null) }
    val haptic = rememberHaptics()
    val changeOrder: (TeamsLogic.RosterOrder) -> Unit = {
        haptic(Haptics.Event.Selection)
        rosterOrder = it
    }
    var upcomingExpanded by rememberSaveable { mutableStateOf(false) }
    var expandedLineupIds by rememberSaveable { mutableStateOf(listOf<String>()) }
    val toggleLineup: (String) -> Unit = { raceId ->
        haptic(Haptics.Event.Selection)
        expandedLineupIds = if (raceId in expandedLineupIds) expandedLineupIds - raceId else expandedLineupIds + raceId
    }
    var resultsExpanded by rememberSaveable { mutableStateOf(false) }
    val team = detail.team
    val isFemaleTeam = team.isFemale
    val colors = team.headerColors()
    val links = LocalTeamsLinks.current
    var photoViewerRiderId by rememberSaveable(team.id) { mutableStateOf<String?>(null) }
    val photoViewerData = remember(photoViewerRiderId, detail.roster, team) {
        val rider = photoViewerRiderId?.let { id -> detail.roster.firstOrNull { it.id == id } } ?: return@remember null
        RiderPhotoViewerData.fromRoad(
            TeamsRiderProfile(rider = rider, team = team, upcoming = emptyList(), results = emptyList()),
        )
    }
    photoViewerData?.let { data ->
        RiderPhotoViewerDialog(data = data, onDismiss = { photoViewerRiderId = null })
    }
    val openRiderPhoto: (TeamsRider) -> Unit = { rider ->
        haptic(Haptics.Event.Selection)
        photoViewerRiderId = rider.id
    }
    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val adaptiveInfo = rememberAdaptiveLayoutInfo()
        val isDesktop = AdaptiveLayoutPolicy.usesLandscapeDesktopLayout(
            containerWidthDp = maxWidth.value,
            containerHeightDp = maxHeight.value,
            info = adaptiveInfo,
        )
        val containerMaxWidth = if (isDesktop) 1120.dp else AdaptiveLayoutPolicy.HEADER_STRIP_MAX_DP.dp
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier.widthIn(max = containerMaxWidth).fillMaxWidth().fillMaxHeight(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            ) {
                item(key = "header") {
                    TeamHeader(team, detail.roster.size, isDesktop = isDesktop, onEnlargeJersey = onEnlargeJersey)
                }

                if (isDesktop) {
                    // Estética web de escritorio (tablet en horizontal): plantilla en
                    // lista a la izquierda y calendario/pruebas a la derecha.
                    item(key = "desktop-columns") {
                        val order = rosterOrder ?: TeamsLogic.RosterOrder.Alphabetical
                        val ordered = TeamsLogic.sortedRoster(detail.roster, order)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(24.dp),
                        ) {
                            Column(modifier = Modifier.width(340.dp)) {
                                RosterHeader(detail.roster.size, order, onOrder = changeOrder, onOpenTransfers = onOpenTransfers)
                                TeamsListCard {
                                    ordered.forEachIndexed { index, rider ->
                                        if (index > 0) TeamsRowDivider()
                                        key(rider.id) {
                                            RosterRow(
                                                rider = rider,
                                                colors = colors,
                                                showRank = order == TeamsLogic.RosterOrder.Rank,
                                                feminine = isFemaleTeam,
                                                onClick = { onOpenRider(rider.id) },
                                                onEnlargePhoto = { openRiderPhoto(rider) },
                                            )
                                        }
                                    }
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                TeamRacesColumn(
                                    detail = detail,
                                    racesState = racesState,
                                    teamColors = colors,
                                    isFemaleTeam = isFemaleTeam,
                                    upcomingExpanded = upcomingExpanded,
                                    expandedLineupIds = expandedLineupIds,
                                    resultsExpanded = resultsExpanded,
                                    hasProfile = links::hasRider,
                                    onExpandUpcoming = { upcomingExpanded = true },
                                    onToggleLineup = toggleLineup,
                                    onExpandResults = { resultsExpanded = true },
                                    onRetryRaces = onRetryRaces,
                                    onOpenRider = onOpenRider,
                                    onOpenRace = onOpenRace,
                                    onOpenStartlist = onOpenStartlist,
                                    onOpenResults = onOpenResults,
                                )
                            }
                        }
                    }
                    return@LazyColumn
                }

                // Móvil y tablet en vertical (6.1.x): dos corredores por fila (uno con letra muy grande).
                item(key = "roster") {
                    val order = rosterOrder ?: TeamsLogic.RosterOrder.Rank
                    val ordered = TeamsLogic.sortedRoster(detail.roster, order)
                    val visibleRiders = if (rosterExpanded) ordered else ordered.take(TeamsLogic.ROSTER_VISIBLE)
                    Column {
                        RosterHeader(detail.roster.size, order, onOrder = changeOrder, onOpenTransfers = onOpenTransfers)
                        RosterPairs(
                            riders = visibleRiders,
                            colors = colors,
                            showRank = order == TeamsLogic.RosterOrder.Rank,
                            feminine = isFemaleTeam,
                            onOpenRider = onOpenRider,
                            onEnlargePhoto = openRiderPhoto,
                        )
                    }
                }
                if (!rosterExpanded && detail.roster.size > TeamsLogic.ROSTER_VISIBLE) {
                    item(key = "roster-more") {
                        val count = detail.roster.size
                        val label = if (isFemaleTeam) {
                            LocaleHolder.t("Ver las $count corredoras", "See all $count riders")
                        } else {
                            LocaleHolder.t("Ver los $count corredores", "See all $count riders")
                        }
                        TeamsMoreButton(label) { rosterExpanded = true }
                    }
                }

                // Sin carreras anunciadas, «Calendario previsto» no aparece (ni
                // cabecera ni aviso), como en la ficha de corredor. Mientras cargan
                // las carreras (o si fallan), la cabecera acompaña al aviso común.
                if (racesState != RacesState.Ready) {
                    item(key = "upcoming-title") {
                        TeamsSectionTitle(LocaleHolder.t("Calendario previsto", "Planned schedule"))
                    }
                    item(key = "races-state") { RacesPlaceholder(racesState, onRetryRaces) }
                    return@LazyColumn
                }
                if (detail.upcoming.isNotEmpty()) {
                    item(key = "upcoming-title") {
                        TeamsSectionTitle(LocaleHolder.t("Calendario previsto", "Planned schedule"))
                    }
                }
                val upcoming = if (upcomingExpanded) detail.upcoming else detail.upcoming.take(TeamsLogic.TEAM_UPCOMING_VISIBLE)
                val hasAnyLineup = detail.upcoming.any { it.riders.isNotEmpty() }
                // Con años mezclados (2027 y 2028), un rótulo por año como en disputadas.
                val upcomingGroups = TeamsLogic.groupBySeason(upcoming) { it.year }
                upcomingGroups.forEach { (year, races) ->
                    item(key = "upcoming-$year") {
                        Column {
                            if (upcomingGroups.size > 1) {
                                TeamsYearLabel(year, modifier = Modifier.padding(top = 4.dp), horizontalPadding = 0.dp)
                            }
                            TeamsListCard {
                                races.forEachIndexed { index, race ->
                                    if (index > 0) TeamsRowDivider()
                                    TeamUpcomingRaceLine(
                                        race = race,
                                        teamColors = colors,
                                        cleanFeminine = isFemaleTeam,
                                        hasAnyLineup = hasAnyLineup,
                                        expanded = race.raceId in expandedLineupIds,
                                        isDesktop = false,
                                        hasProfile = links::hasRider,
                                        onOpenRace = { onOpenRace(race.raceId) },
                                        onToggleLineup = { toggleLineup(race.raceId) },
                                        onOpenRider = onOpenRider,
                                        onOpenStartlist = { onOpenStartlist(race.raceId) },
                                    )
                                }
                            }
                        }
                    }
                }
                if (!upcomingExpanded && detail.upcoming.size > TeamsLogic.TEAM_UPCOMING_VISIBLE) {
                    item(key = "upcoming-more") {
                        TeamsMoreButton(LocaleHolder.t("Ver todas", "See all")) { upcomingExpanded = true }
                    }
                }

                if (detail.wins.isNotEmpty()) {
                    item(key = "wins") {
                        TeamsWinsSection(detail.wins, showsRider = true, onOpen = onOpenResults, cleanFeminine = isFemaleTeam)
                    }
                }

                item(key = "results-title") {
                    TeamsSectionTitle(LocaleHolder.t("Pruebas disputadas", "Races ridden"))
                }
                if (detail.results.isEmpty()) {
                    item(key = "results-empty") { TeamsEmptyLine(LocaleHolder.t("Todavía sin pruebas disputadas.", "No races ridden yet.")) }
                }
                val results = if (resultsExpanded) detail.results else detail.results.take(TeamsLogic.TEAM_RESULTS_VISIBLE)
                teamResults(
                    results = results,
                    cleanFeminine = isFemaleTeam,
                    hasProfile = links::hasRider,
                    onOpenRider = onOpenRider,
                    onOpenResults = onOpenResults,
                )
                if (!resultsExpanded && detail.results.size > TeamsLogic.TEAM_RESULTS_VISIBLE) {
                    item(key = "results-more") {
                        TeamsMoreButton(LocaleHolder.t("Ver todas", "See all")) { resultsExpanded = true }
                    }
                }
            }
        }
    }
}

@Composable
private fun TeamRacesColumn(
    detail: TeamsTeamDetail,
    racesState: RacesState,
    teamColors: Pair<androidx.compose.ui.graphics.Color, androidx.compose.ui.graphics.Color>?,
    isFemaleTeam: Boolean,
    upcomingExpanded: Boolean,
    expandedLineupIds: List<String>,
    resultsExpanded: Boolean,
    hasProfile: (String) -> Boolean,
    onExpandUpcoming: () -> Unit,
    onToggleLineup: (String) -> Unit,
    onExpandResults: () -> Unit,
    onRetryRaces: () -> Unit,
    onOpenRider: (String) -> Unit,
    onOpenRace: (String) -> Unit,
    onOpenStartlist: (String) -> Unit,
    onOpenResults: (TeamsLogic.ResultsTarget) -> Unit,
) {
    if (racesState != RacesState.Ready) {
        TeamsSectionTitle(LocaleHolder.t("Calendario previsto", "Planned schedule"))
        RacesPlaceholder(racesState, onRetryRaces)
        return
    }
    if (detail.upcoming.isNotEmpty()) {
        TeamsSectionTitle(LocaleHolder.t("Calendario previsto", "Planned schedule"))
        val upcoming = if (upcomingExpanded) detail.upcoming else detail.upcoming.take(TeamsLogic.TEAM_UPCOMING_VISIBLE)
        val hasAnyLineup = detail.upcoming.any { it.riders.isNotEmpty() }
        val upcomingGroups = TeamsLogic.groupBySeason(upcoming) { it.year }
        upcomingGroups.forEach { (year, races) ->
            if (upcomingGroups.size > 1) {
                TeamsYearLabel(year, modifier = Modifier.padding(top = 4.dp), horizontalPadding = 0.dp)
            }
            TeamsListCard {
                races.forEachIndexed { index, race ->
                    if (index > 0) TeamsRowDivider()
                    TeamUpcomingRaceLine(
                        race = race,
                        teamColors = teamColors,
                        cleanFeminine = isFemaleTeam,
                        hasAnyLineup = hasAnyLineup,
                        expanded = race.raceId in expandedLineupIds,
                        isDesktop = true,
                        hasProfile = hasProfile,
                        onOpenRace = { onOpenRace(race.raceId) },
                        onToggleLineup = { onToggleLineup(race.raceId) },
                        onOpenRider = onOpenRider,
                        onOpenStartlist = { onOpenStartlist(race.raceId) },
                    )
                }
            }
        }
        if (!upcomingExpanded && detail.upcoming.size > TeamsLogic.TEAM_UPCOMING_VISIBLE) {
            TeamsMoreButton(LocaleHolder.t("Ver todas", "See all"), onClick = onExpandUpcoming)
        }
    }
    TeamsWinsSection(detail.wins, showsRider = true, onOpen = onOpenResults, cleanFeminine = isFemaleTeam)
    TeamsSectionTitle(LocaleHolder.t("Pruebas disputadas", "Races ridden"))
    if (detail.results.isEmpty()) {
        TeamsEmptyLine(LocaleHolder.t("Todavía sin pruebas disputadas.", "No races ridden yet."))
        return
    }
    val results = if (resultsExpanded) detail.results else detail.results.take(TeamsLogic.TEAM_RESULTS_VISIBLE)
    TeamsLogic.groupBySeason(results) { it.season }.forEach { (season, races) ->
        TeamsYearLabel(season, modifier = Modifier.padding(top = 4.dp), horizontalPadding = 0.dp)
        TeamsListCard {
            races.forEachIndexed { index, race ->
                if (index > 0) TeamsRowDivider()
                TeamsRaceLine(
                    race = race,
                    cleanFeminine = isFemaleTeam,
                    onClick = { onOpenResults(TeamsLogic.raceTarget(race.raceId, race.isStageRace)) },
                ) {
                    val riderId = race.riderId?.takeIf(hasProfile)
                    Text(
                        text = race.riderLastName ?: race.riderName.orEmpty(),
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .widthIn(max = 96.dp)
                            .then(
                                if (riderId != null) {
                                    Modifier
                                        .clip(RoundedCornerShape(CCRadius.Control))
                                        .clickable(onClickLabel = race.riderName) { onOpenRider(riderId) }
                                        .padding(vertical = 4.dp)
                                } else {
                                    Modifier
                                },
                            ),
                    )
                    PositionText(race.position, irm = null, feminine = isFemaleTeam, modifier = Modifier.width(positionColumnWidth()))
                }
            }
        }
    }
    if (!resultsExpanded && detail.results.size > TeamsLogic.TEAM_RESULTS_VISIBLE) {
        TeamsMoreButton(LocaleHolder.t("Ver todas", "See all"), onClick = onExpandResults)
    }
}

/** Una tarjeta por temporada, con su año encima: 2027 arriba y 2026 debajo. */
private fun LazyListScope.teamResults(
    results: List<TeamsTeamResult>,
    cleanFeminine: Boolean,
    hasProfile: (String) -> Boolean,
    onOpenRider: (String) -> Unit,
    onOpenResults: (TeamsLogic.ResultsTarget) -> Unit,
) {
    TeamsLogic.groupBySeason(results) { it.season }.forEach { (season, races) ->
        item(key = "results-$season") {
            Column {
                TeamsYearLabel(season, modifier = Modifier.padding(top = 4.dp), horizontalPadding = 0.dp)
                TeamsListCard {
                    races.forEachIndexed { index, race ->
                        if (index > 0) TeamsRowDivider()
                        TeamsRaceLine(
                            race = race,
                            cleanFeminine = cleanFeminine,
                            onClick = { onOpenResults(TeamsLogic.raceTarget(race.raceId, race.isStageRace)) },
                        ) {
                            // El apellido abre la ficha del corredor; el resto de la fila, la clasificación.
                            val riderId = race.riderId?.takeIf(hasProfile)
                            Text(
                                text = race.riderLastName ?: race.riderName.orEmpty(),
                                style = CCText.S12,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier
                                    .widthIn(max = 96.dp)
                                    .then(
                                        if (riderId != null) {
                                            Modifier
                                                .clip(RoundedCornerShape(CCRadius.Control))
                                                .clickable(onClickLabel = race.riderName) { onOpenRider(riderId) }
                                                .padding(vertical = 4.dp)
                                        } else {
                                            Modifier
                                        },
                                    ),
                            )
                            PositionText(race.position, irm = null, feminine = cleanFeminine, modifier = Modifier.width(positionColumnWidth()))
                        }
                    }
                }
            }
        }
    }
}

/** Cabecera de equipo (6.2 con colores de equipo de 6.1.4): maillot 3D en banda neutra
 *  a la izquierda en escritorio/tablet y a la derecha en móvil, nombre 28 Bold en escritorio /
 *  20 Bold en móvil y línea única de metadatos. «Altas y bajas» vive en RosterHeader. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TeamHeader(
    team: TeamsTeam,
    rosterSize: Int,
    isDesktop: Boolean = false,
    onEnlargeJersey: () -> Unit = {},
) {
    val colors = team.headerColors()
    val ink = colors?.second ?: MaterialTheme.colorScheme.onSurface
    val dim = colors?.second ?: MaterialTheme.colorScheme.onSurfaceVariant
    val jerseyUrl = team.jerseyUrl?.takeIf(String::isNotBlank)
    val links = team.socialLinks
    val largeFont = LocalDensity.current.fontScale >= 1.3f
    val factsStyle = if (isDesktop) CCText.S14 else CCText.S12
    CCCard(
        modifier = Modifier.fillMaxWidth(),
        containerColor = colors?.first ?: MaterialTheme.colorScheme.surface,
        contentColor = ink,
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (isDesktop && jerseyUrl != null) {
                    FlippableTeamJersey(
                        frontUrl = jerseyUrl,
                        backUrl = team.jerseyBackUrl,
                        height = 74.dp,
                        teamName = team.name,
                        onTap = onEnlargeJersey,
                    )
                }
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 44.dp)
                        .padding(horizontal = if (isDesktop) 18.dp else 14.dp, vertical = if (isDesktop) 14.dp else 10.dp),
                    verticalArrangement = Arrangement.spacedBy(if (isDesktop) 6.dp else 4.dp),
                ) {
                    Text(
                        team.name,
                        style = (if (isDesktop && !largeFont) CCText.S28 else CCText.S20).copy(lineBreak = LineBreak.Heading),
                        fontWeight = FontWeight.Bold,
                        maxLines = if (largeFont) 3 else if (isDesktop) 1 else 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.fillMaxWidth().semantics { heading() },
                    )
                    FlowRow(
                        verticalArrangement = Arrangement.Center,
                        itemVerticalAlignment = Alignment.CenterVertically,
                    ) {
                        team.countryCode?.let { code ->
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                CountryFlag(countryCode = code, height = if (isDesktop) 13.dp else 11.dp)
                                Text(countryName(code), style = factsStyle, color = dim, maxLines = 1)
                            }
                            MetaSeparator(
                                modifier = Modifier.padding(horizontal = MetaSeparatorGap),
                                style = factsStyle,
                                color = dim,
                            )
                        }
                        Text(
                            team.division,
                            style = factsStyle,
                            fontWeight = FontWeight.SemiBold,
                            color = dim,
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.semantics {
                                contentDescription = TeamsLogic.divisionPluralName(team.division)
                            },
                        )
                        MetaSeparator(
                            modifier = Modifier.padding(horizontal = MetaSeparatorGap),
                            style = factsStyle,
                            color = dim,
                        )
                        Text(
                            TeamsLogic.SEASON.toString(),
                            style = factsStyle,
                            color = dim,
                            maxLines = 1,
                        )
                        MetaSeparator(
                            modifier = Modifier.padding(horizontal = MetaSeparatorGap),
                            style = factsStyle,
                            color = dim,
                        )
                        Text(
                            buildAnnotatedString {
                                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(rosterSize.toString()) }
                                append(LocaleHolder.t(" ciclistas", " riders"))
                            },
                            style = factsStyle,
                            color = dim,
                        )
                    }
                }
                if (isDesktop && links.isNotEmpty()) {
                    TeamSocialLinksRow(
                        links = links,
                        teamName = team.name,
                        tintColor = ink,
                        circleSize = 36.dp,
                        hitWidth = 36.dp,
                        hitHeight = 48.dp,
                        iconSize = 16.dp,
                        spacing = 8.dp,
                        modifier = Modifier.padding(end = 18.dp),
                    )
                }
                if (!isDesktop && jerseyUrl != null) {
                    FlippableTeamJersey(
                        frontUrl = jerseyUrl,
                        backUrl = team.jerseyBackUrl,
                        height = 60.dp,
                        teamName = team.name,
                        onTap = onEnlargeJersey,
                    )
                }
            }
            if (!isDesktop && links.isNotEmpty()) {
                HorizontalDivider(
                    thickness = 1.dp,
                    color = ink.copy(alpha = 0.15f),
                )
                TeamSocialLinksRow(
                    links = links,
                    teamName = team.name,
                    tintColor = ink,
                    circleSize = 32.dp,
                    hitWidth = 44.dp,
                    hitHeight = 48.dp,
                    iconSize = 15.dp,
                    spacing = 0.dp,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp),
                )
            }
        }
    }
}

@Composable
private fun TeamSocialLinksRow(
    links: List<TeamsTeam.SocialLink>,
    teamName: String,
    tintColor: Color,
    circleSize: androidx.compose.ui.unit.Dp,
    hitWidth: androidx.compose.ui.unit.Dp,
    hitHeight: androidx.compose.ui.unit.Dp,
    iconSize: androidx.compose.ui.unit.Dp,
    spacing: androidx.compose.ui.unit.Dp,
    modifier: Modifier = Modifier,
) {
    val uriHandler = LocalUriHandler.current
    val haptics = rememberHaptics()
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(spacing),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        links.forEach { link ->
            val icon = when (link.kind) {
                TeamsTeam.SocialKind.Website -> CCIcons.Globe
                TeamsTeam.SocialKind.Instagram -> CCIcons.Instagram
                TeamsTeam.SocialKind.X -> CCIcons.BrandX
                TeamsTeam.SocialKind.TikTok -> CCIcons.TikTok
            }
            val label = when (link.kind) {
                TeamsTeam.SocialKind.Website -> LocaleHolder.t("Web oficial de $teamName", "$teamName official website")
                TeamsTeam.SocialKind.Instagram -> LocaleHolder.t("Instagram de $teamName", "$teamName on Instagram")
                TeamsTeam.SocialKind.X -> LocaleHolder.t("X de $teamName", "$teamName on X")
                TeamsTeam.SocialKind.TikTok -> LocaleHolder.t("TikTok de $teamName", "$teamName on TikTok")
            }
            Box(
                modifier = Modifier
                    .size(width = hitWidth, height = hitHeight)
                    .clickable(role = Role.Button, onClickLabel = label) {
                        haptics(Haptics.Event.Selection)
                        runCatching { uriHandler.openUri(link.url) }
                    }
                    .semantics(mergeDescendants = true) {
                        contentDescription = label
                        role = Role.Button
                    },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier
                        .size(circleSize)
                        .clip(CircleShape)
                        .background(tintColor.copy(alpha = 0.10f))
                        .border(BorderStroke(1.dp, tintColor.copy(alpha = 0.22f)), CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = tintColor,
                        modifier = Modifier.size(iconSize),
                    )
                }
            }
        }
    }
}

/** Nombre del país en el idioma de la app («España»). */
internal fun countryName(code: String): String {
    val locale = if (LocaleHolder.shouldShowEnglishContent) Locale.ENGLISH else Locale.forLanguageTag("es")
    return Locale("", code.substringBefore('-').uppercase()).getDisplayCountry(locale)
}

/** Título de la plantilla con el enlace a sus altas y bajas en Fichajes y el conmutador del orden. */
@Composable
private fun RosterHeader(
    count: Int,
    order: TeamsLogic.RosterOrder,
    onOrder: (TeamsLogic.RosterOrder) -> Unit,
    onOpenTransfers: () -> Unit,
) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        TeamsSectionTitle(
            LocaleHolder.t("Plantilla ${TeamsLogic.SEASON}", "${TeamsLogic.SEASON} roster"),
            modifier = Modifier.weight(1f),
        )
        Text(
            text = LocaleHolder.t("Altas y bajas", "Ins and outs"),
            style = CCText.S12,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.accentText,
            maxLines = 1,
            modifier = Modifier
                .offset(x = if (count > 1) 14.dp else 0.dp, y = 6.dp)
                .clip(RoundedCornerShape(CCRadius.Control))
                .clickable(role = Role.Button, onClick = onOpenTransfers)
                .padding(horizontal = 6.dp, vertical = 6.dp),
        )
        if (count > 1) {
            // Icono a la altura del título (que lleva más aire por encima) y pegado al borde.
            RosterOrderButton(order = order, modifier = Modifier.offset(x = 14.dp, y = 6.dp)) { onOrder(order.next()) }
        }
    }
}

/** Plantilla de móvil: tarjeta con dos corredores por fila (uno con letra muy grande). */
@Composable
private fun RosterPairs(
    riders: List<TeamsRider>,
    colors: Pair<androidx.compose.ui.graphics.Color, androidx.compose.ui.graphics.Color>?,
    showRank: Boolean,
    feminine: Boolean,
    onOpenRider: (String) -> Unit,
    onEnlargePhoto: (TeamsRider) -> Unit,
) {
    val columns = if (LocalDensity.current.fontScale >= 1.5f) 1 else 2
    val lineColor = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)
    TeamsListCard {
        riders.chunked(columns).forEachIndexed { index, line ->
            if (index > 0) TeamsRowDivider()
            Row(
                modifier = Modifier.fillMaxWidth().drawBehind {
                    if (line.size == 2) {
                        drawLine(lineColor, Offset(size.width / 2, 0f), Offset(size.width / 2, size.height), 1.dp.toPx())
                    }
                },
            ) {
                line.forEach { rider ->
                    key(rider.id) {
                        RosterCell(
                            rider = rider,
                            colors = colors,
                            showRank = showRank,
                            feminine = feminine,
                            onOpen = { onOpenRider(rider.id) },
                            onEnlargePhoto = { onEnlargePhoto(rider) },
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
                repeat(columns - line.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** Celda de móvil: foto, bandera, nombre y edad (o puesto UCI en modo ránking) arriba y el apellido debajo. */
@Composable
private fun RosterCell(
    rider: TeamsRider,
    colors: Pair<androidx.compose.ui.graphics.Color, androidx.compose.ui.graphics.Color>?,
    showRank: Boolean,
    feminine: Boolean,
    onOpen: () -> Unit,
    onEnlargePhoto: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val label = when {
        showRank -> rider.uciRank?.let {
            LocaleHolder.t("${rider.name}, ránking UCI ${TeamsLogic.ordinal(it, feminine)}", "${rider.name}, UCI rank ${TeamsLogic.ordinal(it, feminine)}")
        }
        else -> rider.age?.let { LocaleHolder.t("${rider.name}, $it años", "${rider.name}, $it years old") }
    } ?: rider.name
    Row(
        modifier = modifier
            .clickable(role = Role.Button, onClickLabel = label, onClick = onOpen)
            .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        RiderAvatar(
            photoUrl = rider.photoUrl ?: rider.thumbnailUrl,
            initials = TeamsLogic.initials(rider),
            colors = colors,
            size = 40.dp,
            onClick = onEnlargePhoto,
            clickLabel = LocaleHolder.t("Ampliar foto de ${rider.name}", "Enlarge photo of ${rider.name}"),
        )
        Column(
            modifier = Modifier
                .weight(1f)
                .clearAndSetSemantics { contentDescription = label },
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                CountryFlag(countryCode = rider.countryCode, height = 11.dp)
                Text(
                    text = rider.firstName,
                    style = CCText.S12,
                    color = muted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                val figure = if (showRank) TeamsLogic.positionText(rider.uciRank, feminine = feminine) else rider.age?.toString()
                figure?.let {
                    Text(
                        text = it,
                        fontWeight = if (showRank) FontWeight.SemiBold else null,
                        style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                        color = muted,
                        maxLines = 1,
                    )
                }
            }
            Text(
                text = rider.lastName,
                style = CCText.S14,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/** Fila de la lista de la plantilla (vista ancha): [puesto UCI,] cara, bandera, nombre y edad. */
@Composable
private fun RosterRow(
    rider: TeamsRider,
    colors: Pair<androidx.compose.ui.graphics.Color, androidx.compose.ui.graphics.Color>?,
    showRank: Boolean,
    feminine: Boolean,
    onClick: () -> Unit,
    onEnlargePhoto: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (showRank) {
            val rankText = TeamsLogic.positionText(rider.uciRank, feminine = feminine)
            val rankDesc = rider.uciRank?.let {
                LocaleHolder.t("Ránking UCI $rankText", "UCI rank $rankText")
            } ?: LocaleHolder.t("Sin ránking UCI", "Unranked")
            Text(
                text = rankText,
                style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.End,
                maxLines = 1,
                modifier = Modifier
                    .width(46.dp.scaledByFont())
                    .semantics { contentDescription = rankDesc },
            )
        }
        RiderAvatar(
            photoUrl = rider.thumbnailUrl ?: rider.photoUrl,
            initials = TeamsLogic.initials(rider),
            colors = colors,
            size = 32.dp,
            onClick = onEnlargePhoto,
            clickLabel = LocaleHolder.t("Ampliar foto de ${rider.name}", "Enlarge photo of ${rider.name}"),
        )
        CountryFlag(countryCode = rider.countryCode, height = 13.dp)
        Text(
            text = rider.name,
            style = CCText.S14,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        rider.age?.let { age ->
            Text(
                text = age.toString(),
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
            )
        }
    }
}

/**
 * Conmutador del orden de la plantilla en tres estados (A-Z → Ránking UCI →
 * Edad → A-Z): muestra el icono del orden al que cambia.
 */
@Composable
private fun RosterOrderButton(
    order: TeamsLogic.RosterOrder,
    modifier: Modifier = Modifier,
    onToggle: () -> Unit,
) {
    val currentState = when (order) {
        TeamsLogic.RosterOrder.Alphabetical -> LocaleHolder.t("Orden actual: alfabético", "Current sort: alphabetical")
        TeamsLogic.RosterOrder.Rank -> LocaleHolder.t("Orden actual: ránking UCI", "Current sort: UCI ranking")
        TeamsLogic.RosterOrder.Age -> LocaleHolder.t("Orden actual: edad", "Current sort: age")
    }
    val mod = modifier.semantics { stateDescription = currentState }
    when (order.next()) {
        TeamsLogic.RosterOrder.Rank -> IconButton(onClick = onToggle, modifier = mod) {
            Icon(
                painterResource(R.drawable.ic_squad_order_rank),
                contentDescription = LocaleHolder.t("Ordenar por ránking UCI", "Sort by UCI ranking"),
                modifier = Modifier.size(20.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        TeamsLogic.RosterOrder.Age -> IconButton(onClick = onToggle, modifier = mod) {
            Icon(
                CCIcons.Calendar,
                contentDescription = LocaleHolder.t("Ordenar por edad (más veterano primero)", "Sort by age (oldest first)"),
                modifier = Modifier.size(20.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        TeamsLogic.RosterOrder.Alphabetical -> IconButton(onClick = onToggle, modifier = mod) {
            Icon(
                painterResource(R.drawable.ic_squad_order_az),
                contentDescription = LocaleHolder.t("Ordenar alfabéticamente", "Sort alphabetically"),
                modifier = Modifier.size(20.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

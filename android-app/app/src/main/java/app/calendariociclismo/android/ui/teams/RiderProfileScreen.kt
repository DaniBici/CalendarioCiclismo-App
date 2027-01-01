package app.calendariociclismo.android.ui.teams

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import app.calendariociclismo.android.data.model.TeamsRiderProfile
import app.calendariociclismo.android.data.model.TeamsRiderResult
import app.calendariociclismo.android.data.model.TeamsTeam
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.DetailTopBar
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.components.MetaSeparatorGap
import app.calendariociclismo.android.ui.components.metaSeparated
import app.calendariociclismo.android.ui.components.ResultTeamMark
import app.calendariociclismo.android.ui.components.ResultTeamMarkSize
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.navigation.selectTab
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.startlist.TeamColorBands
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.transfers.MarketSegments
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamsLogic
import kotlinx.coroutines.launch

/**
 * Ficha de un corredor: cabecera compacta con su trayectoria plegada,
 * calendario previsto, victorias de la temporada y resultados por temporada.
 * La cabecera sale entera del directorio guardado; el programa, la trayectoria y los resultados
 * llegan después.
 */
@Composable
fun RiderProfileScreen(navController: NavController, riderId: String) {
    val app = rememberApp()
    val openRace = rememberRaceOpener(navController)
    val repository = app.teamsRepository
    val directory by repository.directory.collectAsState()
    val cxDirectory by app.cxRiderRepository.directory.collectAsState()
    LaunchedEffect(riderId) { runCatching { app.cxRiderRepository.loadDirectory() } }
    val dualCxRiderId = cxDirectory?.cxRiderIdForRoad(riderId)
    var directoryLoaded by remember { mutableStateOf(directory != null) }
    var attempt by remember { mutableIntStateOf(0) }
    var isRefreshing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(attempt) {
        runCatching { repository.loadDirectory() }
        directoryLoaded = true
    }
    val skeleton = remember(directory, riderId) { directory?.let { repository.riderSkeleton(it, riderId) } }
    var extras by remember(riderId) { mutableStateOf(repository.cachedRiderExtras(riderId)) }
    var extrasFailed by remember(riderId) { mutableStateOf(false) }
    val gender = skeleton?.rider?.gender
    LaunchedEffect(riderId, skeleton != null, attempt) {
        if (skeleton == null) return@LaunchedEffect
        extrasFailed = false
        runCatching { repository.riderExtras(riderId, gender) }
            .onSuccess { extras = it }
            .onFailure { extrasFailed = true }
    }
    val onRefresh: () -> Unit = {
        if (!isRefreshing) {
            scope.launch {
                isRefreshing = true
                try {
                    val freshDir = runCatching { repository.loadDirectory(force = true) }.getOrNull()
                    val freshGender = freshDir?.let { repository.riderSkeleton(it, riderId)?.rider?.gender } ?: gender
                    runCatching { repository.riderExtras(riderId, freshGender, force = true) }
                        .onSuccess {
                            extras = it
                            extrasFailed = false
                        }
                        .onFailure {
                            if (extras == null) extrasFailed = true
                        }
                } finally {
                    isRefreshing = false
                }
            }
        }
    }
    val profile = remember(skeleton, extras) {
        skeleton?.let { base -> extras?.let { repository.riderProfile(base, it) } ?: base }
    }
    val name = profile?.rider?.name.orEmpty()
    LaunchedEffect(skeleton?.rider?.name) {
        val riderName = skeleton?.rider?.name ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "rider_profile",
            android.os.Bundle().apply {
                putString("rider_id", riderId)
                putString("rider_name", riderName)
            },
        )
    }
    Scaffold(
        topBar = {
            DetailTopBar(
                onBack = { navController.popBackStack() },
                title = name,
                modifier = Modifier.statusBarsPadding(),
                titleHorizontalPadding = if (dualCxRiderId != null) 108.dp else 96.dp,
                actions = {
                    if (dualCxRiderId != null) {
                        RiderDisciplineSwitch(
                            active = RiderProfileDiscipline.ROAD,
                            onSelect = {
                                if (it == RiderProfileDiscipline.CX) {
                                    navController.navigate(Routes.cxRider(dualCxRiderId)) {
                                        popUpTo(Routes.RIDER) { inclusive = true }
                                    }
                                }
                            },
                            modifier = Modifier.padding(end = 8.dp),
                        )
                    }
                },
            )
        },
    ) { padding ->
        when {
            profile != null -> RiderContent(
                profile = profile,
                racesState = when {
                    extras != null -> RacesState.Ready
                    extrasFailed -> RacesState.Failed
                    else -> RacesState.Loading
                },
                isRefreshing = isRefreshing,
                onRefresh = onRefresh,
                onRetry = { attempt++ },
                onOpenTeam = { teamId -> navController.navigate(Routes.team(teamId)) },
                onOpenRace = openRace,
                onOpenResults = { target ->
                    navController.navigate(Routes.results(target.raceId, target.stage, target.classKind, target.suffix))
                },
                modifier = Modifier.padding(padding),
            )
            !directoryLoaded -> TeamsLoading(Modifier.padding(padding))
            directory == null -> TeamsUnavailable(
                onRetry = { directoryLoaded = false; attempt++ },
                message = LocaleHolder.t(
                    "No se ha podido cargar el corredor. Comprueba la conexión.",
                    "The rider could not be loaded. Check your connection.",
                ),
                modifier = Modifier.padding(padding),
            )
            else -> TeamsUnavailable(
                onRetry = { navController.selectTab(Routes.TEAMS) },
                message = LocaleHolder.t(
                    "Este corredor no tiene ficha en ${TeamsLogic.SEASON}.",
                    "This rider has no ${TeamsLogic.SEASON} page.",
                ),
                actionLabel = LocaleHolder.t("Ver equipos", "See teams"),
                modifier = Modifier.padding(padding),
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RiderContent(
    profile: TeamsRiderProfile,
    racesState: RacesState,
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    onRetry: () -> Unit,
    onOpenTeam: (String) -> Unit,
    onOpenRace: (String) -> Unit,
    onOpenResults: (TeamsLogic.ResultsTarget) -> Unit,
    modifier: Modifier = Modifier,
) {
    val upcoming = profile.upcoming
    val isFemaleRider = profile.rider.gender == "female" || profile.team?.isFemale == true
    var upcomingExpanded by rememberSaveable { mutableStateOf(false) }
    val mode = remember(profile.results) { TeamsLogic.resultsMode(profile.results) }
    var resultsExpanded by rememberSaveable { mutableStateOf(false) }
    var season by rememberSaveable(mode) { mutableStateOf((mode as? TeamsLogic.ResultsMode.Tabs)?.seasons?.first()) }
    var showPhotoViewer by remember(profile.rider.id) { mutableStateOf(false) }
    if (showPhotoViewer) {
        RiderPhotoViewerData.fromRoad(profile)?.let { viewerData ->
            RiderPhotoViewerDialog(data = viewerData, onDismiss = { showPhotoViewer = false })
        }
    }
    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val adaptiveInfo = rememberAdaptiveLayoutInfo()
        val isDesktop = AdaptiveLayoutPolicy.usesLandscapeDesktopLayout(
            containerWidthDp = maxWidth.value,
            containerHeightDp = maxHeight.value,
            info = adaptiveInfo,
        )
        val mainList: @Composable (Modifier, Boolean) -> Unit = { listModifier, includeHeader ->
            val topSectionGap = if (includeHeader) 20.dp else 0.dp
            LazyColumn(
                modifier = listModifier.fillMaxHeight(),
                contentPadding = PaddingValues(
                    start = if (includeHeader) 16.dp else 0.dp,
                    end = if (includeHeader) 16.dp else 0.dp,
                    top = if (includeHeader) 8.dp else 0.dp,
                    bottom = 24.dp,
                ),
            ) {
                if (includeHeader) {
                    item(key = "header") {
                        RiderCompactHeader(
                            profile = profile,
                            isFemale = isFemaleRider,
                            onOpenTeam = onOpenTeam,
                            onPhotoTap = { showPhotoViewer = true },
                        )
                    }
                }

                if (racesState != RacesState.Ready) {
                    item(key = "races-state") {
                        Column(Modifier.padding(top = topSectionGap)) { RacesPlaceholder(racesState, onRetry) }
                    }
                    return@LazyColumn
                }

                if (upcoming.isNotEmpty()) {
                    item(key = "upcoming-title") {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(top = topSectionGap, bottom = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(
                                text = LocaleHolder.t("Calendario previsto", "Planned schedule"),
                                style = CCText.S16,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.weight(1f).semantics { heading() },
                            )
                            if (upcoming.size > TeamsLogic.RIDER_UPCOMING_VISIBLE) {
                                TeamsMoreToggle(upcomingExpanded) { upcomingExpanded = !upcomingExpanded }
                            }
                        }
                    }
                    item(key = "upcoming") {
                        TeamsListCard {
                            val visible = if (upcomingExpanded) upcoming else upcoming.take(TeamsLogic.RIDER_UPCOMING_VISIBLE)
                            visible.forEachIndexed { index, race ->
                                if (index > 0) TeamsRowDivider()
                                UpcomingRaceLine(race, cleanFeminine = isFemaleRider, onClick = { onOpenRace(race.raceId) })
                            }
                        }
                    }
                }

                if (profile.wins.isNotEmpty()) {
                    item(key = "wins") {
                        TeamsWinsSection(
                            wins = profile.wins,
                            showsRider = false,
                            onOpen = onOpenResults,
                            cleanFeminine = isFemaleRider,
                            topPadding = if (includeHeader || upcoming.isNotEmpty()) 20.dp else 0.dp,
                        )
                    }
                }

                if (profile.results.isNotEmpty()) {
                    val activeSeason = when (mode) {
                        is TeamsLogic.ResultsMode.Tabs -> season ?: mode.seasons.first()
                        is TeamsLogic.ResultsMode.Single -> mode.season ?: profile.results.maxOfOrNull { it.season }
                        is TeamsLogic.ResultsMode.Stacked -> profile.results.maxOfOrNull { it.season }
                    }
                    if (activeSeason != null) {
                        val seasonResults = profile.results.filter { it.season == activeSeason }
                        item(key = "season-stats-$activeSeason") {
                            RiderSeasonStatsCard(
                                season = activeSeason,
                                results = seasonResults,
                                topPadding = if (includeHeader || upcoming.isNotEmpty() || profile.wins.isNotEmpty()) 20.dp else 0.dp,
                            )
                        }
                    }
                }

                val resultsTopGap = if (includeHeader || upcoming.isNotEmpty() || profile.wins.isNotEmpty() || profile.results.isNotEmpty()) 20.dp else 0.dp
                if (profile.results.isEmpty()) {
                    item(key = "results-title") {
                        TeamsSectionTitle(
                            LocaleHolder.t("Resultados", "Results"),
                            topPadding = resultsTopGap,
                        )
                    }
                    item(key = "results-empty") {
                        TeamsEmptyLine(LocaleHolder.t("Todavía sin resultados.", "No results yet."))
                    }
                    return@LazyColumn
                }
                val results: List<TeamsRiderResult>
                when (mode) {
                    is TeamsLogic.ResultsMode.Single -> {
                        results = profile.results
                        item(key = "results-title") {
                            TeamsSectionTitle(
                                LocaleHolder.t("Resultados", "Results") + (mode.season?.let { " $it" }.orEmpty()),
                                topPadding = resultsTopGap,
                            )
                        }
                    }
                    is TeamsLogic.ResultsMode.Stacked -> {
                        results = profile.results
                        item(key = "results-title") {
                            TeamsSectionTitle(
                                LocaleHolder.t("Resultados", "Results"),
                                topPadding = resultsTopGap,
                            )
                        }
                    }
                    is TeamsLogic.ResultsMode.Tabs -> {
                        val selected = season ?: mode.seasons.first()
                        results = profile.results.filter { it.season == selected }
                        item(key = "results-title") {
                            TeamsSectionTitle(
                                LocaleHolder.t("Resultados", "Results"),
                                topPadding = resultsTopGap,
                            )
                        }
                        item(key = "results-tabs") {
                            SeasonTabs(
                                seasons = mode.seasons,
                                selected = selected,
                                summary = TeamsLogic.summary(results),
                                onSelect = { season = it; resultsExpanded = false },
                            )
                        }
                    }
                }
                val visible = if (resultsExpanded) results else results.take(TeamsLogic.RIDER_RESULTS_VISIBLE)
                item(key = "results-${season ?: 0}") {
                    RiderResultsTable(
                        results = visible,
                        jerseyDesigns = profile.jerseyDesigns,
                        seasonSummaries = if (mode is TeamsLogic.ResultsMode.Stacked) {
                            profile.results.groupBy { it.season }.mapValues { TeamsLogic.summary(it.value) }
                        } else {
                            null
                        },
                        cleanFeminine = isFemaleRider,
                        onOpen = onOpenResults,
                    )
                }
                if (!resultsExpanded && results.size > TeamsLogic.RIDER_RESULTS_VISIBLE) {
                    item(key = "results-more") {
                        TeamsMoreButton(LocaleHolder.t("Ver todos", "See all")) { resultsExpanded = true }
                    }
                }
            }
        }

        if (isDesktop) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
                Row(
                    modifier = Modifier
                        .widthIn(max = 1120.dp)
                        .fillMaxSize()
                        .padding(start = 16.dp, end = 16.dp, top = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(24.dp),
                ) {
                    Column(Modifier.width(320.dp).verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
                        RiderDesktopCard(
                            profile = profile,
                            isFemale = isFemaleRider,
                            onOpenTeam = onOpenTeam,
                            onPhotoTap = { showPhotoViewer = true },
                        )
                    }
                    PullToRefreshBox(
                        isRefreshing = isRefreshing,
                        onRefresh = onRefresh,
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                    ) {
                        mainList(Modifier.fillMaxSize(), false)
                    }
                }
            }
        } else {
            PullToRefreshBox(
                isRefreshing = isRefreshing,
                onRefresh = onRefresh,
                modifier = Modifier.fillMaxSize(),
            ) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
                    mainList(Modifier.widthIn(max = AdaptiveLayoutPolicy.HEADER_STRIP_MAX_DP.dp).fillMaxWidth(), true)
                }
            }
        }
    }
}

/**
 * Cabecera compacta del corredor (móvil y tableta en vertical): foto cuadrada
 * y máximo 3 líneas (bandera + nombre; equipo con elipsis | fecha; altura |
 * peso | lugar con elipsis). Una cuarta despliega su trayectoria; su
 * hueco está desde el principio, así que la cabecera no cambia de tamaño al
 * cargar.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RiderCompactHeader(
    profile: TeamsRiderProfile,
    isFemale: Boolean,
    onOpenTeam: (String) -> Unit,
    onPhotoTap: () -> Unit,
) {
    val rider = profile.rider
    val team = profile.team
    val career = profile.career
    var showsCareer by rememberSaveable { mutableStateOf(false) }
    val teamColors = team?.headerColors()
    val primaryText = teamColors?.second ?: MaterialTheme.colorScheme.onSurface
    val muted = teamColors?.second ?: MaterialTheme.colorScheme.onSurfaceVariant
    val sepColor = teamColors?.second?.copy(alpha = 0.65f) ?: MaterialTheme.colorScheme.outline
    val birthCountry = rider.birthPlaceCountryCode?.takeIf(String::isNotBlank)
    val foreignBirth = birthCountry != null &&
        TeamsLogic.countryBase(birthCountry) != rider.countryCode?.let(TeamsLogic::countryBase)
    val body = TeamsLogic.bodyText(rider.heightCm, rider.weightKg)
    val fontScale = LocalDensity.current.fontScale
    val largeFont = fontScale >= 1.3f
    val extraLargeFont = fontScale >= 1.5f
    CCCard(
        modifier = Modifier.fillMaxWidth(),
        contentColor = primaryText,
    ) {
        Column {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(teamColors?.first ?: MaterialTheme.colorScheme.surface)
                    .padding(12.dp),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RiderAvatar(
                    photoUrl = rider.photoUrl ?: rider.thumbnailUrl,
                    initials = TeamsLogic.initials(rider),
                    colors = teamColors,
                    size = 88.dp,
                    modifier = Modifier.border(
                        1.dp,
                        teamColors?.second?.copy(alpha = 0.22f) ?: MaterialTheme.colorScheme.outlineVariant,
                        RoundedCornerShape(CCRadius.Control),
                    ),
                    onClick = onPhotoTap,
                    clickLabel = LocaleHolder.t("Ampliar foto de ${rider.name}", "Enlarge photo of ${rider.name}"),
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(if (extraLargeFont) 6.dp else 2.dp)) {
                    // Línea 1: bandera + nombre (crece en alto con letra grande).
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        CountryFlag(
                            countryCode = rider.countryCode,
                            height = 13.dp,
                        )
                        Text(
                            text = rider.name,
                            style = CCText.S20.copy(lineHeight = if (largeFont) 26.sp else 24.sp),
                            fontWeight = FontWeight.Bold,
                            color = primaryText,
                            maxLines = if (extraLargeFont) 3 else if (largeFont) 2 else 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false).semantics { heading() },
                        )
                    }
                    if (extraLargeFont) {
                        // Escala de accesibilidad: equipo completo, fecha y datos sin recortar.
                        team?.let {
                            TeamLink(
                                team = it,
                                onClick = { onOpenTeam(it.id) },
                                textColor = primaryText,
                                compact = true,
                                maxLines = 3,
                            )
                        }
                        rider.birthDate?.let { birth ->
                            val birthText = TeamsLogic.shortDate(birth) + (rider.age?.let { " ($it)" }.orEmpty())
                            val birthSpoken = LocaleHolder.t("Fecha de nacimiento: ", "Date of birth: ") +
                                TeamsLogic.shortDate(birth) +
                                (rider.age?.let { LocaleHolder.t(", $it años", ", $it years old") }.orEmpty())
                            Text(
                                birthText,
                                style = CCText.S12,
                                color = muted,
                                maxLines = 2,
                                modifier = Modifier.semantics { contentDescription = birthSpoken },
                            )
                        }
                        if (body != null || rider.birthPlace != null) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp),
                                itemVerticalAlignment = Alignment.CenterVertically,
                            ) {
                                body?.let {
                                    Text(
                                        metaSeparated(it),
                                        inlineContent = metaSeparatorContent(sepColor),
                                        style = CCText.S12,
                                        fontWeight = FontWeight.Bold,
                                        color = primaryText,
                                        maxLines = 2,
                                    )
                                }
                                rider.birthPlace?.let { place ->
                                    if (body != null) {
                                        MetaSeparator(style = CCText.S12, color = sepColor)
                                    }
                                    val placeSpoken = LocaleHolder.t("Lugar de nacimiento: ", "Place of birth: ") + place +
                                        (birthCountry?.let { " (${countryName(it)})" }.orEmpty())
                                    Row(
                                        modifier = Modifier.clearAndSetSemantics { contentDescription = placeSpoken },
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                                    ) {
                                        if (foreignBirth) CountryFlag(countryCode = birthCountry, height = 11.dp)
                                        Text(
                                            place,
                                            style = CCText.S12,
                                            color = muted,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            }
                        }
                    } else {
                        // Línea 2: maillot/franjas + equipo | fecha (edad), una sola línea.
                        HeaderLine(sepColor) {
                            team?.let {
                                TeamLink(
                                    team = it,
                                    onClick = { onOpenTeam(it.id) },
                                    modifier = Modifier.weight(1f, fill = false),
                                    textColor = primaryText,
                                    compact = true,
                                )
                            }
                            rider.birthDate?.let { birth ->
                                if (team != null) separator()
                                val birthText = TeamsLogic.shortDate(birth) + (rider.age?.let { " ($it)" }.orEmpty())
                                val birthSpoken = LocaleHolder.t("Fecha de nacimiento: ", "Date of birth: ") +
                                    TeamsLogic.shortDate(birth) +
                                    (rider.age?.let { LocaleHolder.t(", $it años", ", $it years old") }.orEmpty())
                                Text(
                                    birthText,
                                    style = CCText.S12,
                                    color = muted,
                                    maxLines = 1,
                                    softWrap = false,
                                    modifier = Modifier.semantics { contentDescription = birthSpoken },
                                )
                            }
                        }
                        // Línea 3: altura | peso | lugar, una sola línea.
                        if (body != null || rider.birthPlace != null) {
                            HeaderLine(sepColor) {
                                body?.let {
                                    Text(
                                        metaSeparated(it),
                                        inlineContent = metaSeparatorContent(sepColor),
                                        style = CCText.S12,
                                        fontWeight = FontWeight.Bold,
                                        color = primaryText,
                                        maxLines = 1,
                                        softWrap = false,
                                    )
                                }
                                rider.birthPlace?.let { place ->
                                    if (body != null) separator()
                                    // Solo la ciudad; la bandera del país de nacimiento
                                    // solo si no es el de la nacionalidad (la del nombre).
                                    val placeSpoken = LocaleHolder.t("Lugar de nacimiento: ", "Place of birth: ") + place +
                                        (birthCountry?.let { " (${countryName(it)})" }.orEmpty())
                                    Row(
                                        modifier = Modifier
                                            .weight(1f, fill = false)
                                            .clearAndSetSemantics { contentDescription = placeSpoken },
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                                    ) {
                                        if (foreignBirth) CountryFlag(countryCode = birthCountry, height = 11.dp)
                                        Text(
                                            place,
                                            style = CCText.S12,
                                            color = muted,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f, fill = false),
                                        )
                                    }
                                }
                            }
                        }
                    }
                    if (career.isNotEmpty()) {
                        CareerToggle(
                            expanded = showsCareer,
                            color = primaryText,
                            onToggle = { showsCareer = !showsCareer },
                        )
                    }
                }
            }
            AnimatedVisibility(visible = showsCareer && career.isNotEmpty()) {
                // El color del equipo se queda en la cabecera: la lista, como las demás filas.
                CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurface) {
                    Column {
                        if (teamColors == null) TeamsRowDivider()
                        Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                            TeamsCareerList(career, isFemale, onOpenTeam)
                        }
                    }
                }
            }
        }
    }
}

/** Dato de consulta: plegado en la cabecera. */
@Composable
private fun CareerToggle(expanded: Boolean, color: Color, onToggle: () -> Unit) {
    val rotation by animateFloatAsState(if (expanded) 180f else 0f, label = "trayectoria")
    val state = if (expanded) LocaleHolder.t("Desplegado", "Expanded") else LocaleHolder.t("Plegado", "Collapsed")
    Row(
        modifier = Modifier
            .heightIn(min = 20.dp)
            .clip(RoundedCornerShape(CCRadius.Control))
            .clickable(role = Role.Button, onClick = onToggle)
            .padding(end = 4.dp)
            .semantics { stateDescription = state },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Text(
            LocaleHolder.t("Trayectoria", "Team history"),
            style = CCText.S12,
            color = color,
            maxLines = 1,
        )
        Icon(CCIcons.ChevronDown, contentDescription = null, tint = color, modifier = Modifier.size(16.dp).rotate(rotation))
    }
}

/**
 * Tarjeta lateral de corredor para tablet en horizontal, espejo de `.eq-card`
 * en la web de escritorio: foto grande, bandera y nombre arriba; filas
 * clave-valor (Equipo, Fecha, Lugar, Altura, Peso) y trayectoria debajo.
 */
@Composable
private fun RiderDesktopCard(
    profile: TeamsRiderProfile,
    isFemale: Boolean,
    onOpenTeam: (String) -> Unit,
    onPhotoTap: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val rider = profile.rider
    val team = profile.team
    val teamColors = team?.headerColors()
    val birthCountry = rider.birthPlaceCountryCode?.takeIf(String::isNotBlank)
    val foreignBirth = birthCountry != null &&
        TeamsLogic.countryBase(birthCountry) != rider.countryCode?.let(TeamsLogic::countryBase)
    val heightText = TeamsLogic.heightText(rider.heightCm)
    val weightText = TeamsLogic.weightText(rider.weightKg)
    CCCard(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                RiderAvatar(
                    photoUrl = rider.photoUrl ?: rider.thumbnailUrl,
                    initials = TeamsLogic.initials(rider),
                    colors = teamColors,
                    size = 96.dp,
                    modifier = Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(CCRadius.Control)),
                    onClick = onPhotoTap,
                    clickLabel = LocaleHolder.t("Ampliar foto de ${rider.name}", "Enlarge photo of ${rider.name}"),
                )
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    CountryFlag(
                        countryCode = rider.countryCode,
                        height = 14.dp,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                    Text(
                        text = rider.name,
                        style = CCText.S20,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.semantics { heading() },
                    )
                }
            }
            team?.let {
                TeamsRowDivider()
                FactRow(label = LocaleHolder.t("Equipo", "Team")) {
                    TeamLink(it, onClick = { onOpenTeam(it.id) })
                }
            }
            rider.birthDate?.let { birth ->
                TeamsRowDivider()
                val birthText = TeamsLogic.shortDate(birth) +
                    (rider.age?.let { " (${LocaleHolder.t("$it años", "age $it")})" }.orEmpty())
                val birthSpoken = LocaleHolder.t("Fecha de nacimiento: ", "Date of birth: ") +
                    TeamsLogic.shortDate(birth) +
                    (rider.age?.let { LocaleHolder.t(", $it años", ", $it years old") }.orEmpty())
                FactRow(label = LocaleHolder.t("Fecha", "Date")) {
                    Text(
                        birthText,
                        style = CCText.S12,
                        fontWeight = FontWeight.Medium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        modifier = Modifier.semantics { contentDescription = birthSpoken },
                    )
                }
            }
            rider.birthPlace?.let { place ->
                TeamsRowDivider()
                val placeSpoken = LocaleHolder.t("Lugar de nacimiento: ", "Place of birth: ") + place +
                    (birthCountry?.let { " (${countryName(it)})" }.orEmpty())
                FactRow(label = LocaleHolder.t("Lugar", "Place")) {
                    Row(
                        modifier = Modifier.clearAndSetSemantics { contentDescription = placeSpoken },
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        if (foreignBirth) CountryFlag(countryCode = birthCountry, height = 12.dp)
                        Text(
                            place,
                            style = CCText.S12,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
            heightText?.let {
                TeamsRowDivider()
                FactRow(label = LocaleHolder.t("Altura", "Height")) {
                    Text(
                        it,
                        style = CCText.S12,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                    )
                }
            }
            weightText?.let {
                TeamsRowDivider()
                FactRow(label = LocaleHolder.t("Peso", "Weight")) {
                    Text(
                        it,
                        style = CCText.S12,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                    )
                }
            }
            if (profile.career.isNotEmpty()) {
                TeamsRowDivider()
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                    Text(
                        LocaleHolder.t("Trayectoria", "Team history"),
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(bottom = 4.dp).semantics { heading() },
                    )
                    TeamsCareerList(profile.career, isFemale, onOpenTeam)
                }
            }
        }
    }
}

/** Fila clave-valor alineada izquierda/derecha para la tarjeta de escritorio. */
@Composable
private fun FactRow(label: String, value: @Composable () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            style = CCText.S12,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            modifier = Modifier.padding(end = 12.dp),
        )
        value()
    }
}

/** Línea de datos de la cabecera: una sola línea, con filetes entre las partes. */
@Composable
private fun HeaderLine(
    separatorColor: Color = MaterialTheme.colorScheme.outline,
    content: @Composable HeaderLineScope.() -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 20.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        HeaderLineScope(this, separatorColor).content()
    }
}

private class HeaderLineScope(
    scope: androidx.compose.foundation.layout.RowScope,
    private val separatorColor: Color,
) : androidx.compose.foundation.layout.RowScope by scope {
    @Composable
    fun separator() {
        MetaSeparator(
            modifier = Modifier.padding(horizontal = MetaSeparatorGap),
            style = CCText.S12,
            color = separatorColor,
        )
    }
}

/** Maillot del equipo (si existe) o franjas y su nombre en negrita, enlace a su ficha. */
@Composable
private fun TeamLink(
    team: TeamsTeam,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    textColor: Color = MaterialTheme.colorScheme.onSurface,
    compact: Boolean = false,
    maxLines: Int = 1,
) {
    Row(
        modifier = modifier
            .heightIn(min = 20.dp)
            .clip(RoundedCornerShape(CCRadius.Control))
            .clickable(onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        val thumb = team.jerseyThumbUrl
        if (thumb != null) {
            ResultTeamMark(
                jerseyThumbUrl = thumb,
                fallbackTeam = null,
                height = ResultTeamMarkSize.Regular,
            )
        } else if (team.hasStripes) {
            TeamColorBands(true, team.badgeTorsoSides!!, team.badgeTorsoCenter!!, team.badgeShorts!!)
        }
        Text(
            text = team.name,
            style = CCText.S12,
            fontWeight = FontWeight.Bold,
            color = textColor,
            maxLines = maxLines,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false),
        )
    }
}

/** «Resultados 2026» con el resumen del año al lado (o debajo si no cabe). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ResultsTitleBar(
    title: String,
    summary: TeamsLogic.SeasonSummary,
    topPadding: androidx.compose.ui.unit.Dp = 20.dp,
) {
    FlowRow(
        modifier = Modifier.fillMaxWidth().padding(top = topPadding, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, style = CCText.S16, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
        SeasonSummaryText(summary)
    }
}

/** Selector de temporada y, junto a él, el resumen del año elegido. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SeasonTabs(
    seasons: List<Int>,
    selected: Int,
    summary: TeamsLogic.SeasonSummary,
    onSelect: (Int) -> Unit,
) {
    FlowRow(
        modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        val tabWidth = (seasons.size * 72).dp * LocalDensity.current.fontScale.coerceIn(1f, 1.8f)
        MarketSegments(
            options = seasons,
            selected = selected,
            label = { it.toString() },
            onSelect = onSelect,
            modifier = Modifier.widthIn(max = tabWidth).fillMaxWidth(),
        )
    }
}

/** Tarjeta «Temporada YYYY» con de 1 a 3 métricas neutras tabulares (Días de carrera | Puntos UCI | Victorias). */
@Composable
private fun RiderSeasonStatsCard(
    season: Int,
    results: List<TeamsRiderResult>,
    topPadding: androidx.compose.ui.unit.Dp = 20.dp,
) {
    val summary = remember(results) { TeamsLogic.summary(results) }
    val daysCount = remember(results) {
        results.sumOf { result ->
            val stages = result.rows.count { it.isStage && it.irm != "DNS" }
            if (stages > 0) stages else if (result.irm != "DNS") 1 else 0
        }
    }
    val winsCount = remember(results) {
        results.sumOf { result ->
            val rowWins = result.rows.count { it.isStage && it.position == 1 && it.irm.isNullOrBlank() }
            val raceWin = if (result.position == 1 && result.irm.isNullOrBlank()) 1 else 0
            raceWin + rowWins
        }
    }
    val metrics = buildList {
        add(daysCount.toString() to LocaleHolder.t("Días de carrera", "Race days"))
        if (summary.points > 0L) {
            val ptsText = TeamsLogic.groupedInteger(summary.points, english = LocaleHolder.shouldShowEnglishContent)
            add(ptsText to LocaleHolder.t("Puntos UCI", "UCI points"))
        }
        if (winsCount > 0) {
            val winsLabel = if (winsCount == 1) LocaleHolder.t("Victoria", "Win") else LocaleHolder.t("Victorias", "Wins")
            add(winsCount.toString() to winsLabel)
        }
    }
    if (metrics.isEmpty()) return
    Column(modifier = Modifier.fillMaxWidth().padding(top = topPadding)) {
        Text(
            text = LocaleHolder.t("Temporada $season", "$season Season"),
            style = CCText.S16,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(bottom = 8.dp).semantics { heading() },
        )
        SeasonStatsTripleCard(items = metrics)
    }
}

/** Superficie neutra compartida de 1 a 3 métricas tabulares (usada por Ruta y CX). */
@Composable
internal fun SeasonStatsTripleCard(
    items: List<Pair<String, String>>,
    modifier: Modifier = Modifier,
) {
    if (items.isEmpty()) return
    CCCard(
        modifier = modifier.fillMaxWidth(),
        containerColor = MaterialTheme.colorScheme.surface,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            items.forEachIndexed { index, (value, label) ->
                if (index > 0) {
                    Box(
                        modifier = Modifier
                            .width(1.dp)
                            .heightIn(min = 32.dp)
                            .background(MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
                    )
                }
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .padding(horizontal = 8.dp)
                        .semantics(mergeDescendants = true) {},
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = value,
                        style = CCText.S20.copy(fontFeatureSettings = "tnum"),
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                    )
                    Text(
                        text = label,
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

/** «N días de carrera | X puntos UCI», en negrita (omite los puntos UCI si son 0). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SeasonSummaryText(summary: TeamsLogic.SeasonSummary, modifier: Modifier = Modifier) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    FlowRow(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(2.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Text(summary.daysText, style = CCText.S12, fontWeight = FontWeight.Bold, color = muted, maxLines = 1)
        if (summary.points > 0L) {
            MetaSeparator(modifier = Modifier.padding(horizontal = MetaSeparatorGap), style = CCText.S12)
            Text(summary.pointsText, style = CCText.S12, fontWeight = FontWeight.Bold, color = muted, maxLines = 1)
        }
    }
}

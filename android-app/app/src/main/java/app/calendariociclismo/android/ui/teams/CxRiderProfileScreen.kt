package app.calendariociclismo.android.ui.teams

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
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import app.calendariociclismo.android.data.model.CxRiderDetailData
import app.calendariociclismo.android.data.model.CxRiderProfileRow
import app.calendariociclismo.android.data.model.CxRiderResultRow
import app.calendariociclismo.android.data.model.CxRiderStandingRow
import app.calendariociclismo.android.data.model.CxRiderUpcomingRow
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.DetailTopBar
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.components.MetaSeparatorGap
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.metaSeparated
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.startlist.TeamColorBands
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.brandSoft
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.util.CxPresentation
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamsLogic
import app.calendariociclismo.android.util.UciResultsLogic
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Disciplina activa del conmutador fijo de fichas duales («Ruta | CX» / «Road | CX»). */
enum class RiderProfileDiscipline { ROAD, CX }

/**
 * Conmutador fijo «Ruta | CX» (ES) / «Road | CX» (EN) para corredores duales.
 * Nunca cambia el orden de los segmentos.
 */
@Composable
internal fun RiderDisciplineSwitch(
    active: RiderProfileDiscipline,
    onSelect: (RiderProfileDiscipline) -> Unit,
    modifier: Modifier = Modifier,
) {
    val selectedFill = MaterialTheme.colorScheme.brandSoft
    val onSelected = MaterialTheme.colorScheme.accentText
    val shape = RoundedCornerShape(CCRadius.Control)
    Row(
        modifier = modifier
            .background(neutralFill, shape)
            .padding(2.dp),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val options = listOf(
            Triple(RiderProfileDiscipline.ROAD, LocaleHolder.t("Ruta", "Road"), LocaleHolder.t("Ficha de carretera", "Road profile")),
            Triple(RiderProfileDiscipline.CX, "CX", LocaleHolder.t("Ficha de ciclocross", "Cyclocross profile")),
        )
        options.forEach { (discipline, label, a11y) ->
            val isSelected = discipline == active
            Box(
                modifier = Modifier
                    .widthIn(min = 40.dp)
                    .heightIn(min = 28.dp)
                    .clip(shape)
                    .background(if (isSelected) selectedFill else Color.Transparent)
                    .clickable(role = Role.Tab, enabled = !isSelected) { onSelect(discipline) }
                    .padding(horizontal = 9.dp)
                    .semantics {
                        selected = isSelected
                        contentDescription = a11y
                    },
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = if (isSelected) onSelected else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

private const val CX_UPCOMING_VISIBLE = 3
private const val CX_RESULTS_VISIBLE = 12

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CxRiderProfileScreen(navController: NavController, riderId: String) {
    val app = rememberApp()
    val directory by app.cxRiderRepository.directory.collectAsState()
    val season = app.cxRiderRepository.currentSeason
    val scope = rememberCoroutineScope()

    var detail by remember(riderId) { mutableStateOf<CxRiderDetailData?>(null) }
    var loading by remember(riderId) { mutableStateOf(true) }
    var failed by remember(riderId) { mutableStateOf(false) }
    var refreshing by remember { mutableStateOf(false) }

    val rider: CxRiderProfileRow? = detail?.profile ?: directory?.rider(riderId)

    suspend fun load(force: Boolean) {
        if (force) refreshing = true else loading = true
        failed = false
        try {
            if (directory == null) app.cxRiderRepository.loadDirectory()
            detail = app.cxRiderRepository.loadDetail(riderId, force = force)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            if (rider == null) failed = true
        } finally {
            loading = false
            refreshing = false
        }
    }

    LaunchedEffect(riderId) { load(force = false) }
    LaunchedEffect(rider?.riderId) {
        rider?.let { r ->
            app.analytics.logScreenView(
                "cx_rider_profile",
                android.os.Bundle().apply {
                    putString("rider_id", r.riderId)
                    putString("rider_name", r.fullName)
                },
            )
        }
    }

    val dualRoadId = rider?.takeIf { it.hasRoadPage == true }?.roadRiderId?.takeIf { it.isNotBlank() }

    Scaffold(
        topBar = {
            DetailTopBar(
                title = rider?.fullName.orEmpty(),
                onBack = { navController.popBackStack() },
                modifier = Modifier.statusBarsPadding(),
                titleHorizontalPadding = if (dualRoadId != null) 108.dp else 96.dp,
                actions = {
                    if (dualRoadId != null) {
                        RiderDisciplineSwitch(
                            active = RiderProfileDiscipline.CX,
                            onSelect = {
                                if (it == RiderProfileDiscipline.ROAD) {
                                    navController.navigate(Routes.rider(dualRoadId)) {
                                        popUpTo(Routes.CX_RIDER) { inclusive = true }
                                    }
                                }
                            },
                            modifier = Modifier.padding(end = 8.dp),
                        )
                    }
                },
            )
        },
        containerColor = MaterialTheme.colorScheme.background,
    ) { padding ->
        val contentModifier = Modifier.fillMaxSize().padding(padding)
        when {
            rider != null -> CxRiderContent(
                rider = rider,
                isDual = dualRoadId != null,
                season = season,
                standings = detail?.standings.orEmpty(),
                upcoming = detail?.upcoming.orEmpty(),
                results = detail?.results.orEmpty(),
                loaded = !loading,
                refreshing = refreshing,
                onRefresh = { scope.launch { load(force = true) } },
                onOpenTournament = { row ->
                    navController.navigate(
                        Routes.cxTournament(
                            tournamentId = row.tournamentId,
                            season = season,
                            name = row.displayName,
                            logo = row.logoUrl,
                            section = "general",
                            category = row.category,
                        ),
                    )
                },
                onOpenRace = { raceId, category, title ->
                    navController.navigate(Routes.cxRace(raceId, category = category, title = title))
                },
                modifier = contentModifier,
            )
            failed -> TeamsUnavailable(
                onRetry = { scope.launch { load(force = true) } },
                modifier = contentModifier,
                message = LocaleHolder.t("No se ha podido cargar la ficha. Comprueba la conexión.", "Rider profile could not be loaded. Check your connection."),
            )
            loading -> TeamsLoading(contentModifier)
            else -> Box(contentModifier, contentAlignment = Alignment.Center) {
                Text(
                    LocaleHolder.t("Corredor no disponible", "Rider not available"),
                    style = CCText.S14,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CxRiderContent(
    rider: CxRiderProfileRow,
    isDual: Boolean,
    season: String,
    standings: List<CxRiderStandingRow>,
    upcoming: List<CxRiderUpcomingRow>,
    results: List<CxRiderResultRow>,
    loaded: Boolean,
    refreshing: Boolean,
    onRefresh: () -> Unit,
    onOpenTournament: (CxRiderStandingRow) -> Unit,
    onOpenRace: (String, String, String) -> Unit,
    modifier: Modifier,
) {
    var upcomingExpanded by rememberSaveable(rider.riderId) { mutableStateOf(false) }
    var resultsExpanded by rememberSaveable(rider.riderId) { mutableStateOf(false) }
    var showPhotoViewer by remember(rider.riderId) { mutableStateOf(false) }
    if (showPhotoViewer) {
        RiderPhotoViewerData.fromCx(rider)?.let { viewerData ->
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
            val topGap = if (includeHeader) 20.dp else 0.dp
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
                    item(key = "header") { CxRiderCompactHeader(rider, isDual = isDual, onPhotoTap = { showPhotoViewer = true }) }
                }

                if (standings.isNotEmpty()) {
                    item(key = "standings-title") {
                        TeamsSectionTitle(
                            LocaleHolder.t("Generales $season", "$season Standings"),
                            topPadding = topGap,
                        )
                    }
                    item(key = "standings") {
                        TeamsListCard {
                            standings.forEachIndexed { index, row ->
                                if (index > 0) TeamsRowDivider()
                                CxStandingLine(row, feminine = rider.isFemale) { onOpenTournament(row) }
                            }
                        }
                    }
                }

                if (upcoming.isNotEmpty()) {
                    val upTop = if (includeHeader || standings.isNotEmpty()) 20.dp else 0.dp
                    item(key = "upcoming-title") {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(top = upTop, bottom = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(
                                text = LocaleHolder.t("Calendario previsto", "Planned schedule"),
                                style = CCText.S16,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.weight(1f).semantics { heading() },
                            )
                            if (upcoming.size > CX_UPCOMING_VISIBLE) {
                                TeamsMoreToggle(upcomingExpanded) { upcomingExpanded = !upcomingExpanded }
                            }
                        }
                    }
                    item(key = "upcoming") {
                        TeamsListCard {
                            val visible = if (upcomingExpanded) upcoming else upcoming.take(CX_UPCOMING_VISIBLE)
                            visible.forEachIndexed { index, row ->
                                if (index > 0) TeamsRowDivider()
                                CxUpcomingLine(row) { onOpenRace(row.raceId, row.category, row.displayName) }
                            }
                        }
                    }
                }

                if (results.isNotEmpty()) {
                    item(key = "season-stats") {
                        val raced = results.count { it.irm != "DNS" }
                        val podiums = results.count { (it.rank ?: Int.MAX_VALUE) <= 3 && it.irm.isNullOrBlank() }
                        val wins = results.count { it.isWin }
                        val metrics = buildList {
                            add(raced.toString() to LocaleHolder.t("Carreras", "Races"))
                            if (podiums > 0) {
                                val podiumsLabel = if (podiums == 1) LocaleHolder.t("Podio", "Podium") else LocaleHolder.t("Podios", "Podiums")
                                add(podiums.toString() to podiumsLabel)
                            }
                            if (wins > 0) {
                                val winsLabel = if (wins == 1) LocaleHolder.t("Victoria", "Win") else LocaleHolder.t("Victorias", "Wins")
                                add(wins.toString() to winsLabel)
                            }
                        }
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = if (includeHeader || standings.isNotEmpty() || upcoming.isNotEmpty()) 20.dp else 0.dp),
                        ) {
                            Text(
                                text = LocaleHolder.t("Temporada $season", "$season Season"),
                                style = CCText.S16,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(bottom = 8.dp).semantics { heading() },
                            )
                            SeasonStatsTripleCard(items = metrics)
                        }
                    }
                }

                val resTop = if (includeHeader || standings.isNotEmpty() || upcoming.isNotEmpty() || results.isNotEmpty()) 20.dp else 0.dp
                if (results.isEmpty() && loaded) {
                    item(key = "results-title") {
                        TeamsSectionTitle(
                            LocaleHolder.t("Resultados $season", "$season Results"),
                            topPadding = resTop,
                        )
                    }
                    item(key = "results-empty") {
                        TeamsEmptyLine(LocaleHolder.t("Todavía sin resultados.", "No results yet."))
                    }
                } else if (results.isNotEmpty()) {
                    item(key = "results-title") {
                        TeamsSectionTitle(
                            LocaleHolder.t("Resultados $season", "$season Results"),
                            topPadding = resTop,
                        )
                    }
                    item(key = "results") {
                        val visible = if (resultsExpanded) results else results.take(CX_RESULTS_VISIBLE)
                        TeamsListCard {
                            visible.forEachIndexed { index, row ->
                                if (index > 0) TeamsRowDivider()
                                CxResultLine(row, feminine = rider.isFemale) {
                                    onOpenRace(row.raceId, row.category, row.displayName)
                                }
                            }
                        }
                        if (!resultsExpanded && results.size > CX_RESULTS_VISIBLE) {
                            TeamsMoreButton(LocaleHolder.t("Ver todos", "See all")) { resultsExpanded = true }
                        }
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
                    verticalAlignment = Alignment.Top,
                ) {
                    Column(
                        modifier = Modifier
                            .width(320.dp)
                            .verticalScroll(rememberScrollState())
                            .padding(bottom = 24.dp),
                    ) {
                        CxRiderDesktopCard(rider, onPhotoTap = { showPhotoViewer = true })
                    }
                    PullToRefreshBox(
                        isRefreshing = refreshing,
                        onRefresh = onRefresh,
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                    ) {
                        mainList(Modifier.fillMaxSize(), false)
                    }
                }
            }
        } else {
            PullToRefreshBox(isRefreshing = refreshing, onRefresh = onRefresh, modifier = Modifier.fillMaxSize()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
                    mainList(Modifier.widthIn(max = AdaptiveLayoutPolicy.HEADER_STRIP_MAX_DP.dp).fillMaxWidth(), true)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CxRiderCompactHeader(rider: CxRiderProfileRow, isDual: Boolean, onPhotoTap: () -> Unit) {
    val birth = cxBirthCompact(rider)
    val bodyMetrics = TeamsLogic.bodyText(rider.heightCm, rider.weightKg)
    val abroad = !rider.birthPlaceCountry.isNullOrBlank() &&
        !rider.birthPlaceCountry.equals(rider.nationality, ignoreCase = true)
    val primaryText = MaterialTheme.colorScheme.onSurface
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val sepColor = MaterialTheme.colorScheme.outline
    val fontScale = LocalDensity.current.fontScale
    val largeFont = fontScale >= 1.3f
    val extraLargeFont = fontScale >= 1.5f
    // Duales CX + Ruta conservan 88 dp y el hueco de 20 dp de «Trayectoria»
    // para que no haya saltos al cambiar de disciplina; solo CX compacta a 68 dp.
    val avatarSize = if (isDual) 88.dp else 68.dp

    CCCard(modifier = Modifier.fillMaxWidth(), contentColor = primaryText) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surface)
                .padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = if (isDual || extraLargeFont) Alignment.Top else Alignment.CenterVertically,
        ) {
            RiderAvatar(
                photoUrl = rider.photo,
                initials = rider.initials,
                colors = null,
                size = avatarSize,
                modifier = Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(CCRadius.Control)),
                onClick = onPhotoTap,
                clickLabel = LocaleHolder.t("Ampliar foto de ${rider.fullName}", "Enlarge photo of ${rider.fullName}"),
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(if (extraLargeFont) 6.dp else 2.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    rider.nationality?.takeIf { it.isNotBlank() }?.let { CountryFlag(it, height = 13.dp) }
                    Text(
                        text = rider.fullName,
                        style = CCText.S20.copy(lineHeight = if (largeFont) 26.sp else 24.sp),
                        fontWeight = FontWeight.Bold,
                        color = primaryText,
                        maxLines = if (extraLargeFont) 3 else if (largeFont) 2 else 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false).semantics { heading() },
                    )
                }

                if (extraLargeFont) {
                    rider.teamName?.takeIf { it.isNotBlank() }?.let { teamName ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            if (rider.hasCuratedStripes) {
                                TeamColorBands(
                                    visible = true,
                                    torsoSides = rider.badgeTorsoSides.orEmpty(),
                                    torsoCenter = rider.badgeTorsoCenter.orEmpty(),
                                    torsoShorts = rider.badgeShorts.orEmpty(),
                                )
                            }
                            Text(
                                text = teamName,
                                style = CCText.S12,
                                fontWeight = FontWeight.Bold,
                                color = primaryText,
                                maxLines = 3,
                            )
                        }
                    }
                    birth?.let {
                        Text(it, style = CCText.S12, color = muted, maxLines = 2)
                    }
                    if (bodyMetrics != null || !rider.birthPlace.isNullOrBlank()) {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                            itemVerticalAlignment = Alignment.CenterVertically,
                        ) {
                            bodyMetrics?.let {
                                Text(
                                    metaSeparated(it),
                                    inlineContent = metaSeparatorContent(sepColor),
                                    style = CCText.S12,
                                    fontWeight = FontWeight.Bold,
                                    color = primaryText,
                                    maxLines = 2,
                                )
                            }
                            rider.birthPlace?.takeIf { it.isNotBlank() }?.let { city ->
                                if (bodyMetrics != null) MetaSeparator(style = CCText.S12, color = sepColor)
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    if (abroad) CountryFlag(rider.birthPlaceCountry.orEmpty(), height = 11.dp)
                                    Text(city, style = CCText.S12, color = muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                } else {
                    if (!rider.teamName.isNullOrBlank() || birth != null) {
                        Row(
                            modifier = Modifier.fillMaxWidth().heightIn(min = 20.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            rider.teamName?.takeIf { it.isNotBlank() }?.let { teamName ->
                                Row(
                                    modifier = Modifier.weight(1f, fill = false).heightIn(min = 20.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    if (rider.hasCuratedStripes) {
                                        TeamColorBands(
                                            visible = true,
                                            torsoSides = rider.badgeTorsoSides.orEmpty(),
                                            torsoCenter = rider.badgeTorsoCenter.orEmpty(),
                                            torsoShorts = rider.badgeShorts.orEmpty(),
                                        )
                                    }
                                    Text(
                                        text = teamName,
                                        style = CCText.S12,
                                        fontWeight = FontWeight.Bold,
                                        color = primaryText,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                            if (!rider.teamName.isNullOrBlank() && birth != null) {
                                MetaSeparator(
                                    modifier = Modifier.padding(horizontal = MetaSeparatorGap),
                                    style = CCText.S12,
                                    color = sepColor,
                                )
                            }
                            birth?.let {
                                Text(
                                    text = it,
                                    style = CCText.S12,
                                    color = muted,
                                    maxLines = 1,
                                    softWrap = false,
                                )
                            }
                        }
                    }

                    if (bodyMetrics != null || !rider.birthPlace.isNullOrBlank()) {
                        Row(
                            modifier = Modifier.fillMaxWidth().heightIn(min = 20.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            bodyMetrics?.let {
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
                            if (bodyMetrics != null && !rider.birthPlace.isNullOrBlank()) {
                                MetaSeparator(
                                    modifier = Modifier.padding(horizontal = MetaSeparatorGap),
                                    style = CCText.S12,
                                    color = sepColor,
                                )
                            }
                            rider.birthPlace?.takeIf { it.isNotBlank() }?.let { city ->
                                Row(
                                    modifier = Modifier.weight(1f, fill = false),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    if (abroad) CountryFlag(rider.birthPlaceCountry.orEmpty(), height = 11.dp)
                                    Text(
                                        text = city,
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
                    if (isDual) {
                        Spacer(Modifier.height(20.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun CxRiderDesktopCard(rider: CxRiderProfileRow, onPhotoTap: () -> Unit) {
    val birth = cxBirthFull(rider)
    val height = TeamsLogic.heightText(rider.heightCm)
    val weight = TeamsLogic.weightText(rider.weightKg)
    val abroad = !rider.birthPlaceCountry.isNullOrBlank() &&
        !rider.birthPlaceCountry.equals(rider.nationality, ignoreCase = true)

    CCCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                RiderAvatar(
                    photoUrl = rider.photo,
                    initials = rider.initials,
                    colors = null,
                    size = 96.dp,
                    modifier = Modifier.border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(CCRadius.Control)),
                    onClick = onPhotoTap,
                    clickLabel = LocaleHolder.t("Ampliar foto de ${rider.fullName}", "Enlarge photo of ${rider.fullName}"),
                )
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    rider.nationality?.takeIf { it.isNotBlank() }?.let {
                        CountryFlag(it, height = 14.dp, modifier = Modifier.padding(top = 4.dp))
                    }
                    Text(
                        text = rider.fullName,
                        style = CCText.S20,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.semantics { heading() },
                    )
                }
            }

            rider.teamName?.takeIf { it.isNotBlank() }?.let { teamName ->
                TeamsRowDivider()
                CxFactRow(LocaleHolder.t("Equipo", "Team")) {
                    Row(
                        modifier = Modifier.heightIn(min = 20.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        if (rider.hasCuratedStripes) {
                            TeamColorBands(
                                visible = true,
                                torsoSides = rider.badgeTorsoSides.orEmpty(),
                                torsoCenter = rider.badgeTorsoCenter.orEmpty(),
                                torsoShorts = rider.badgeShorts.orEmpty(),
                            )
                        }
                        Text(
                            teamName,
                            style = CCText.S12,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
            birth?.let {
                TeamsRowDivider()
                CxFactRow(LocaleHolder.t("Fecha", "Date")) {
                    Text(it, style = CCText.S12, fontWeight = FontWeight.Medium, color = MaterialTheme.colorScheme.onSurface, maxLines = 1)
                }
            }
            rider.birthPlace?.takeIf { it.isNotBlank() }?.let { city ->
                TeamsRowDivider()
                CxFactRow(LocaleHolder.t("Lugar", "Place")) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (abroad) CountryFlag(rider.birthPlaceCountry.orEmpty(), height = 12.dp)
                        Text(city, style = CCText.S12, fontWeight = FontWeight.Medium, color = MaterialTheme.colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
            height?.let {
                TeamsRowDivider()
                CxFactRow(LocaleHolder.t("Altura", "Height")) {
                    Text(it, style = CCText.S12, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, maxLines = 1)
                }
            }
            weight?.let {
                TeamsRowDivider()
                CxFactRow(LocaleHolder.t("Peso", "Weight")) {
                    Text(it, style = CCText.S12, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun CxFactRow(label: String, value: @Composable () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = label,
            style = CCText.S12,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
        Spacer(Modifier.weight(1f))
        Box(contentAlignment = Alignment.CenterEnd) { value() }
    }
}

@Composable
private fun CxStandingLine(row: CxRiderStandingRow, feminine: Boolean, onClick: () -> Unit) {
    val (valText, isLeader) = cxStandingValue(row)
    val suffix = cxNonEliteSuffix(row.category)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PositionText(row.rank, irm = null, feminine = feminine, modifier = Modifier.width(34.dp))
        Row(
            modifier = Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            row.logoUrl?.takeIf { it.isNotBlank() }?.let { RaceLogo(url = it, size = 20.dp) }
            Text(
                text = row.displayName,
                style = CCText.S14,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            suffix?.let {
                Text(it, style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
        }
        Text(
            text = valText,
            style = CCText.S12.copy(fontFeatureSettings = "tnum"),
            fontWeight = if (isLeader) FontWeight.Bold else FontWeight.Medium,
            color = if (isLeader) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
    }
}

@Composable
private fun CxUpcomingLine(row: CxRiderUpcomingRow, onClick: () -> Unit) {
    val suffix = cxNonEliteSuffix(row.category)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = TeamsLogic.numericDate(row.dateKey),
            style = CCText.S12.copy(fontFeatureSettings = "tnum"),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.widthIn(min = 44.dp),
            maxLines = 1,
            softWrap = false,
        )
        Row(
            modifier = Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            row.logoUrl?.takeIf { it.isNotBlank() }?.let { RaceLogo(url = it, size = 20.dp) }
            row.countryCode?.takeIf { it.isNotBlank() }?.let { CountryFlag(it, height = 12.dp) }
            Text(
                text = row.displayName,
                style = CCText.S14,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            suffix?.let {
                Text(it, style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
        }
        Text(
            text = if (row.raceClass == "NAC") LocaleHolder.t("Nac", "Nat") else row.raceClass,
            style = CCText.S12,
            fontWeight = FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
    }
}

@Composable
private fun CxResultsHeader(title: String, results: List<CxRiderResultRow>, modifier: Modifier = Modifier) {
    val raced = results.count { it.irm != "DNS" }
    val wins = results.count { it.isWin }
    val podiums = results.count { (it.rank ?: Int.MAX_VALUE) <= 3 && it.irm.isNullOrBlank() }
    val parts = buildList {
        add(if (raced == 1) LocaleHolder.t("1 carrera", "1 race") else LocaleHolder.t("$raced carreras", "$raced races"))
        if (wins > 0) add(if (wins == 1) LocaleHolder.t("1 victoria", "1 win") else LocaleHolder.t("$wins victorias", "$wins wins"))
        if (podiums > 0) add(if (podiums == 1) LocaleHolder.t("1 podio", "1 podium") else LocaleHolder.t("$podiums podios", "$podiums podiums"))
    }
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = title,
            style = CCText.S16,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.semantics { heading() },
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            parts.forEachIndexed { idx, part ->
                if (idx > 0) MetaSeparator()
                Text(part, style = CCText.S12, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun CxResultLine(row: CxRiderResultRow, feminine: Boolean, onClick: () -> Unit) {
    val suffix = cxNonEliteSuffix(row.category)
    val timeStr = cxResultTimeText(row)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = TeamsLogic.numericDate(row.dateKey),
            style = CCText.S12.copy(fontFeatureSettings = "tnum"),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.widthIn(min = 44.dp),
            maxLines = 1,
            softWrap = false,
        )
        PositionText(row.rank, irm = row.irm, feminine = feminine, modifier = Modifier.width(34.dp))
        Row(
            modifier = Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            row.logoUrl?.takeIf { it.isNotBlank() }?.let { RaceLogo(url = it, size = 20.dp) }
            row.countryCode?.takeIf { it.isNotBlank() }?.let { CountryFlag(it, height = 12.dp) }
            Text(
                text = row.displayName,
                style = CCText.S14,
                fontWeight = if (row.isWin) FontWeight.Bold else FontWeight.Medium,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            suffix?.let {
                Text(it, style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
        }
        if (timeStr.isNotEmpty()) {
            Text(
                text = timeStr,
                style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.End,
                maxLines = 1,
            )
        }
    }
}

private fun cxNonEliteSuffix(category: String): String? = when (category) {
    "MU", "WU" -> LocaleHolder.t("Sub23", "U23")
    "MJ", "WJ" -> LocaleHolder.t("Júnior", "Junior")
    else -> null
}

private fun cxBirthCompact(rider: CxRiderProfileRow): String? {
    val date = rider.birthDate?.takeIf { it.isNotBlank() } ?: return null
    if (rider.birthDatePrecision == "year") return date.take(4)
    val formatted = TeamsLogic.shortDate(date)
    val age = TeamsLogic.age(date, java.time.LocalDate.now())
    return if (age != null) "$formatted ($age)" else formatted
}

private fun cxBirthFull(rider: CxRiderProfileRow): String? {
    val date = rider.birthDate?.takeIf { it.isNotBlank() } ?: return null
    if (rider.birthDatePrecision == "year") return date.take(4)
    val formatted = TeamsLogic.shortDate(date)
    val age = TeamsLogic.age(date, java.time.LocalDate.now())
    return if (age != null) "$formatted (${LocaleHolder.t("$age años", "age $age")})" else formatted
}

private fun cxStandingValue(row: CxRiderStandingRow): Pair<String, Boolean> {
    if (row.mode == "time") {
        if (row.rank == 1 || row.leaderTimeSeconds == null || row.timeSeconds == null) {
            return (row.timeSeconds?.let { CyclocrossLogic.duration(it) } ?: "—") to (row.rank == 1)
        }
        val gap = row.timeSeconds - row.leaderTimeSeconds
        if (gap < 0) return CyclocrossLogic.duration(row.timeSeconds) to false
        if (gap == 0L) return LocaleHolder.t("m.t.", "s.t.") to false
        return (UciResultsLogic.secondsToGap(gap.toDouble()) ?: "—") to false
    }
    val pts = row.points ?: return "—" to (row.rank == 1)
    val ptsText = if (pts % 1.0 == 0.0) pts.toLong().toString() else String.format(LocaleHolder.current, "%.1f", pts)
    return "$ptsText pts" to (row.rank == 1)
}

private fun cxResultTimeText(row: CxRiderResultRow): String {
    if (row.isWin) return ""
    if (!row.irm.isNullOrBlank()) {
        if (row.irm == "LAP") {
            if (!row.gapText.isNullOrBlank()) {
                val n = Regex("\\d+").find(row.gapText)?.value?.toIntOrNull()
                if (n != null && n > 0) {
                    return if (n == 1) LocaleHolder.t("-1 vuelta", "-1 lap") else LocaleHolder.t("-$n vueltas", "-$n laps")
                }
            }
            return LocaleHolder.t("vuelta perdida", "lap lost")
        }
        return ""
    }
    val gap = row.gapText?.trim()?.takeIf { it.isNotEmpty() } ?: return ""
    if (Regex("^-\\d+\\s*LAPS?$", RegexOption.IGNORE_CASE).matches(gap)) {
        val n = Regex("\\d+").find(gap)?.value?.toIntOrNull()
        if (n != null && n > 0) {
            return if (n == 1) LocaleHolder.t("-1 vuelta", "-1 lap") else LocaleHolder.t("-$n vueltas", "-$n laps")
        }
    }
    val formatted = UciResultsLogic.formatGap(gap) ?: gap
    if (formatted == "+0\"") return LocaleHolder.t("m.t.", "s.t.")
    return formatted
}

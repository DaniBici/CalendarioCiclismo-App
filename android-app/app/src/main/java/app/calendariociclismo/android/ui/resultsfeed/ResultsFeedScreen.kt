package app.calendariociclismo.android.ui.resultsfeed

import app.calendariociclismo.android.ui.components.CCSectionTopBar
import app.calendariociclismo.android.ui.search.CCSearchButton
import app.calendariociclismo.android.ui.components.CxFiltersMenu
import app.calendariociclismo.android.ui.teams.LocalTeamsLinks
import app.calendariociclismo.android.ui.teams.TeamsLinks
import app.calendariociclismo.android.ui.teams.appendRiderLink
import app.calendariociclismo.android.ui.teams.appendTeamLink
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import app.calendariociclismo.android.ui.components.FiltersMenuStyle
import app.calendariociclismo.android.ui.components.RoadFiltersMenu
import app.calendariociclismo.android.util.CxRaceFilter
import app.calendariociclismo.android.util.RoadRaceFilter
import app.calendariociclismo.android.ui.cyclocross.cxTitle
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import app.calendariociclismo.android.ui.components.CCSegment
import app.calendariociclismo.android.ui.components.CCSegmentedRow
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.launch
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.components.FemaleBadge
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonDefaults
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.style.TextAlign
import app.calendariociclismo.android.ui.results.ResultsHeaderCell
import app.calendariociclismo.android.ui.results.ResultsTableMetrics
import app.calendariociclismo.android.ui.results.ResultsTableSurface
import app.calendariociclismo.android.ui.theme.BadgeColor
import app.calendariociclismo.android.ui.theme.CCColors
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.util.UciRankingKeyItem
import app.calendariociclismo.android.util.UciRankingKeyStyle
import androidx.navigation.NavController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.ui.components.CCHeaderMark
import app.calendariociclismo.android.data.model.SeasonWinRankingRow
import app.calendariociclismo.android.data.model.UciTeamRankingRow
import app.calendariociclismo.android.data.model.UciTriennialRankingRow
import app.calendariociclismo.android.util.SeasonWinRankingLogic
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.components.stageTypeAnnotated
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutInfo
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.StrictAdaptiveGridRow
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.colorFromHex
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.UciResultsLogic
import app.calendariociclismo.android.util.RaceLogic
import app.calendariociclismo.android.util.ResultsFeedLogic
import app.calendariociclismo.android.util.ResultsSection
import app.calendariociclismo.android.util.ResultsSections
import app.calendariociclismo.android.util.ResultsSectionsLayout
import app.calendariociclismo.android.ui.cyclocross.CyclocrossAgendaState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import app.calendariociclismo.android.util.UciTeamRankingLogic
import app.calendariociclismo.android.util.rememberHaptics
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.components.appendMetaSeparator

/** Ventana del feed: 14 días por página (espejo de WINDOW_DAYS en
 *  resultados-feed.js), contados desde el último día con resultados;
 *  "Cargar más" amplía hacia atrás hasta SEASON_START. */
private const val WINDOW_DAYS = 14
private const val SEASON_START = "2026-01-01"

private sealed class FeedState {
    object Loading : FeedState()
    data class Ready(val entries: List<ResultsFeedLogic.FeedEntry>) : FeedState()
    data class Error(val message: String) : FeedState()
}

/** Género de Victorias y del ránking UCI: una sola elección para los dos. */
internal enum class RankingGender(val value: String) { Male("male"), Female("female") }

/** Periodo del ránking UCI: la temporada o el trienio de las licencias. */
private enum class RankingPeriod { Annual, Triennial }

private sealed class RankingState {
    object Loading : RankingState()
    data class Ready(val annual: List<UciTeamRankingRow>, val triennial: List<UciTriennialRankingRow>) : RankingState()
    data class Error(val message: String) : RankingState()
}

private data class RankingExplanation(val title: String, val message: String)

/** Fila de cualquiera de los dos ránkings, ya con sus textos. [isCut]: último
 *  puesto con criterio deportivo para licencia, con el filete de corte debajo. */
private data class UciRankingDisplayRow(
    val rank: Int,
    val style: UciRankingKeyStyle?,
    val countryCode: String?,
    val name: String,
    val category: String,
    val points: String,
    val explanation: String = "",
    val isCut: Boolean = false,
)

/** Lo que cambia entre el ránking anual y el del trienio. */
private data class UciRankingView(
    val rows: List<UciRankingDisplayRow>,
    val keyTitle: String,
    val keyItems: List<UciRankingKeyItem>,
    val keyNote: String?,
    val updated: String?,
)

private fun rankingView(state: RankingState.Ready, period: RankingPeriod, gender: RankingGender, isEnglish: Boolean): UciRankingView =
    when (period) {
        RankingPeriod.Annual -> {
            val ranking = UciTeamRankingLogic.decorate(state.annual, gender.value)
            val year = UciTeamRankingLogic.invitationYear(ranking)
            UciRankingView(
                rows = ranking.map { item ->
                    UciRankingDisplayRow(
                        rank = item.row.rank,
                        style = item.rankStyle,
                        countryCode = item.row.countryCode,
                        name = item.row.displayName,
                        category = item.row.teamCategory.orEmpty(),
                        points = UciTeamRankingLogic.formatPoints(item.row.points, isEnglish),
                        explanation = item.explanation(isEnglish),
                    )
                },
                keyTitle = if (isEnglish) "Invitations $year" else "Invitaciones $year",
                keyItems = UciTeamRankingLogic.keyItems(ranking, isEnglish),
                keyNote = null,
                updated = UciTeamRankingLogic.updatedText(ranking.map { it.row.syncedAt }, ranking.firstOrNull()?.row?.rankingDate, isEnglish),
            )
        }
        RankingPeriod.Triennial -> {
            val ranking = state.triennial.filter { it.gender == gender.value }.sortedBy { it.rank }
            val key = ranking.firstOrNull()?.let { UciTeamRankingLogic.licenceKey(it, isEnglish) }
            UciRankingView(
                rows = ranking.map { row ->
                    UciRankingDisplayRow(
                        rank = row.rank,
                        style = UciRankingKeyStyle.WORLD_TOUR.takeIf { row.meetsLicence },
                        countryCode = row.countryCode,
                        name = row.displayName,
                        category = row.teamCategory.orEmpty(),
                        points = UciTeamRankingLogic.formatPoints(row.points, isEnglish),
                        isCut = row.rank == row.licencePlaces,
                    )
                },
                keyTitle = key?.title.orEmpty(),
                keyItems = listOfNotNull(key?.item),
                keyNote = key?.note,
                updated = UciTeamRankingLogic.updatedText(ranking.map { it.syncedAt }, ranking.firstOrNull()?.rankingDate, isEnglish),
            )
        }
    }

/**
 * Pestaña "Resultados" (apps 3.1) — feed nativo de últimos resultados, espejo
 * del índice /resultados/ de la web (`js/resultados-feed.js`): cronología
 * inversa agrupada por fecha, filas con el tinte de la carrera, ganador con
 * nombre canónico y "Cargar más" de 14 en 14 días.
 *
 * En tablets y plegables abiertos la pantalla es la misma, con el feed en dos
 * columnas a todo el ancho, como la web en tableta y el iPad.
 *
 * Solo-online (sin Room), como inscritos/orden de salida/resultados. La
 * construcción y orden de las entradas vive en `ResultsFeedLogic` (testeada);
 * aquí solo carga + render.
 */
/** Petición puntual para abrir la pestaña Resultados en una sección concreta. */
data class ResultsSectionRequest(
    val section: ResultsSection,
    val nonce: Long = System.nanoTime(),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ResultsFeedScreen(
    navController: NavController,
    requestedSection: ResultsSectionRequest? = null,
    onConsumeRequestedSection: () -> Unit = {},
) {
    val app = rememberApp()
    val haptic = rememberHaptics()
    val context = LocalContext.current
    val unknownError = stringResource(R.string.startlist_error_unknown)
    val adaptiveInfo = rememberAdaptiveLayoutInfo()

    val todayKey = remember { DateFormatting.todayKey() }
    var fromKey by remember {
        val initial = DateFormatting.dayOffset(todayKey, -(WINDOW_DAYS - 1)) ?: todayKey
        mutableStateOf(maxOf(initial, SEASON_START))
    }
    // La ventana inicial ya cuenta desde el último día con resultados.
    var windowAnchored by remember { mutableStateOf(false) }
    var state by remember { mutableStateOf<FeedState>(FeedState.Loading) }
    var loadingMore by remember { mutableStateOf(false) }
    var isRefreshing by remember { mutableStateOf(false) }
    // Pestañas según la fecha ([ResultsSections]); se reevalúan al volver a
    // primer plano, como la disponibilidad de Hoy en la barra.
    var sectionsLayout by remember { mutableStateOf(ResultsSections.layout()) }
    var chosenSection by rememberSaveable { mutableStateOf<ResultsSection?>(requestedSection?.section) }
    val activeSection = (requestedSection?.section ?: chosenSection)
        ?.takeIf { it in sectionsLayout.sections }
        ?: sectionsLayout.initial

    LaunchedEffect(requestedSection) {
        val req = requestedSection ?: return@LaunchedEffect
        sectionsLayout = ResultsSections.layout()
        if (req.section in sectionsLayout.sections) chosenSection = req.section
        onConsumeRequestedSection()
    }
    // Pestaña Ciclocross: meses de la temporada en curso con la caché de
    // CyclocrossRepository.
    val cxState = remember { CyclocrossAgendaState(app.cxRepository, seasonWide = true) }
    val cxPullRefreshState = rememberPullToRefreshState()
    var cxOpened by remember { mutableStateOf(false) }
    var rankingGender by rememberSaveable { mutableStateOf(RankingGender.Male) }
    var rankingPeriod by rememberSaveable { mutableStateOf(RankingPeriod.Annual) }
    var rankingState by remember { mutableStateOf<RankingState>(RankingState.Loading) }
    var rankingLoaded by remember { mutableStateOf(false) }
    var rankingRefreshing by remember { mutableStateOf(false) }
    var rankingExplanation by remember { mutableStateOf<RankingExplanation?>(null) }
    val pullRefreshState = rememberPullToRefreshState()
    val scope = rememberCoroutineScope()
    val rankingPullRefreshState = rememberPullToRefreshState()
    // Victorias por temporada, según se piden; las cargadas siguen a la vista.
    val winRows = remember { mutableStateMapOf<Int, List<SeasonWinRankingRow>>() }
    var winsSeason by rememberSaveable { mutableStateOf(SeasonWinRankingLogic.SEASONS.first()) }
    var winsSeasonChosen by rememberSaveable { mutableStateOf(false) }
    var winsEntity by rememberSaveable { mutableStateOf("rider") }
    var winsFailed by remember { mutableStateOf(false) }
    var winsRefreshing by remember { mutableStateOf(false) }
    val winsPullRefreshState = rememberPullToRefreshState()
    // Filtros de Hoy y Calendario, compartidos por disciplina. El Ránking no los lleva.
    // Sin leer aún, null: el feed de carretera espera a saber qué filtra.
    val storedRoadFilter by app.preferences.roadRaceFilter.collectAsState(initial = null)
    val roadFilter = storedRoadFilter ?: RoadRaceFilter()
    val cxFilter by app.preferences.cxRaceFilter.collectAsState(initial = CxRaceFilter())

    LaunchedEffect(Unit) { app.analytics.logScreenView("results_feed") }

    // Refetch del rango actual [fromKey, hoy]. Compartido por la carga inicial,
    // el "Cargar más" (al ampliar fromKey) y el pull-to-refresh. Igual que la
    // web: las filas existentes se mantienen visibles mientras llega la recarga.
    fun needsMoreDays(entries: List<ResultsFeedLogic.FeedEntry>): Boolean =
        fromKey > SEASON_START &&
            entries.filter { roadFilter.matches(it.race) }.map { it.date }.toSet().size < ResultsFeedLogic.MIN_DAYS
    fun olderFromKey(): String = maxOf(DateFormatting.dayOffset(fromKey, -WINDOW_DAYS) ?: SEASON_START, SEASON_START)
    // Inicio que reúne los días que faltan, según la consulta de fechas: el
    // periodo se pide en una sola lectura y no de 14 en 14 días. Si la
    // consulta falla, la ventana se amplía 14 días como antes.
    suspend fun fillFromKey(entries: List<ResultsFeedLogic.FeedEntry>): String {
        val missing = ResultsFeedLogic.MIN_DAYS - entries.filter { roadFilter.matches(it.race) }.map { it.date }.toSet().size
        val start = try {
            app.repository.filteredFillStart(fromKey, SEASON_START, missing, roadFilter)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            null
        }
        return if (start != null && start < fromKey) maxOf(start, SEASON_START) else olderFromKey()
    }

    suspend fun reload() {
        if (state !is FeedState.Ready) state = FeedState.Loading
        try {
            // Fecha de hoy en cada lectura: la pantalla puede cruzar la medianoche.
            val today = DateFormatting.todayKey()
            // Primera carga: 14 días contados desde el último día con
            // resultados, no desde hoy, para que un periodo sin carreras no
            // deje la lista vacía. Si la consulta falla, la ventana cuenta
            // desde hoy y la siguiente carga lo reintenta. Nunca la acorta.
            if (!windowAnchored) {
                val last = try {
                    app.repository.latestResultsFeedDate(today).also { windowAnchored = true }
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (error: Exception) {
                    null
                }
                if (last != null) {
                    val anchored = DateFormatting.dayOffset(minOf(last, today), -(WINDOW_DAYS - 1))
                    if (anchored != null) fromKey = minOf(fromKey, maxOf(anchored, SEASON_START))
                }
            }
            val entries = app.repository.loadResultsFeedWindow(fromKey, today)
            currentCoroutineContext().ensureActive()
            // Menos de MIN_DAYS días que pasen los filtros: se amplía la ventana
            // y la nueva lectura (LaunchedEffect(fromKey)) llega antes de pintar.
            if (needsMoreDays(entries)) {
                fromKey = fillFromKey(entries)
                return
            }
            // Commit único: el repositorio ya entrega ganadores y líderes resueltos.
            state = FeedState.Ready(entries)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            // Si la recarga falla, conservamos lo ya cargado.
            if (state !is FeedState.Ready) {
                state = FeedState.Error(error.message ?: unknownError)
            }
        }
        loadingMore = false
    }

    suspend fun reloadRanking() {
        if (!rankingLoaded) rankingState = RankingState.Loading
        runCatching {
            coroutineScope {
                val annual = async { app.repository.loadUciTeamRankings() }
                val triennial = async { app.repository.loadUciTriennialRankings() }
                RankingState.Ready(annual.await(), triennial.await())
            }
        }
            .onSuccess { loaded ->
                rankingState = loaded
                rankingLoaded = true
            }
            .onFailure {
                if (!rankingLoaded) rankingState = RankingState.Error(
                    context.getString(R.string.uci_ranking_error)
                )
            }
        rankingRefreshing = false
    }

    suspend fun reloadWins(season: Int = winsSeason) {
        winsFailed = false
        try {
            val loaded = app.repository.loadSeasonWinRanking(season)
            winRows[season] = loaded
            if (!winsSeasonChosen) {
                val fallback = SeasonWinRankingLogic.fallbackSeason(season, loaded)
                if (fallback != null) {
                    winsSeason = fallback
                }
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            winsFailed = season !in winRows
        }
    }

    // Carga inicial y recarga al ampliar la ventana ("Cargar más"), con los filtros ya leídos.
    LaunchedEffect(fromKey, storedRoadFilter != null) { if (storedRoadFilter != null) reload() }
    // Un filtro más estrecho puede dejar menos de MIN_DAYS días: la lista espera a la ventana ampliada.
    LaunchedEffect(roadFilter) {
        val current = state
        if (current is FeedState.Ready && needsMoreDays(current.entries)) {
            state = FeedState.Loading
            fromKey = fillFromKey(current.entries)
        }
    }

    // Pull-to-refresh: refetch del rango visible sin colapsar a Loading.
    LaunchedEffect(isRefreshing) {
        if (isRefreshing) {
            reload()
            isRefreshing = false
        }
    }
    LaunchedEffect(activeSection) {
        if (activeSection == ResultsSection.RANKING && !rankingLoaded) {
            app.analytics.logScreenView("uci_team_ranking")
            reloadRanking()
        }
        if (activeSection == ResultsSection.CYCLOCROSS) {
            if (!cxOpened) {
                cxOpened = true
                app.analytics.logScreenView("results_feed_cx")
            }
            if (cxState.loaded) {
                // Ya abierta: al volver a la sección se recarga sin indicador,
                // como el feed de carretera al entrar en la pantalla.
                cxState.refreshQuietly()
            } else {
                // Si el cambio de sección cortó una apertura, se repite.
                // La manga n/total de la línea secundaria llega con las filas.
                cxState.open(cxState.season)
            }
        }
    }
    // Victorias: cada vez que aparece o cambia de temporada.
    LaunchedEffect(activeSection == ResultsSection.WINS, winsSeason) {
        if (activeSection == ResultsSection.WINS) reloadWins(winsSeason)
    }
    LaunchedEffect(activeSection) {
        if (activeSection == ResultsSection.WINS) app.analytics.logScreenView("season_wins")
    }
    LaunchedEffect(winsRefreshing) {
        if (winsRefreshing) {
            reloadWins()
            winsRefreshing = false
        }
    }
    // Primer plano: reevalúa las pestañas y recarga la sección visible, también
    // Ciclocross, que además tiene su latido de 60 s. La primera entrada en
    // RESUMED ya la cubren las cargas de apertura.
    val lifecycleOwner = LocalLifecycleOwner.current
    val currentSection by rememberUpdatedState(activeSection)
    LaunchedEffect(lifecycleOwner) {
        var firstResume = true
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            sectionsLayout = ResultsSections.layout()
            if (firstResume) {
                firstResume = false
            } else {
                when (currentSection) {
                    ResultsSection.ROAD -> if (state is FeedState.Ready) reload()
                    ResultsSection.CYCLOCROSS -> cxState.refreshQuietly()
                    ResultsSection.WINS -> reloadWins()
                    ResultsSection.RANKING -> Unit
                }
            }
            // Latido de 60 s con la pantalla en primer plano: Ciclocross
            // descarga solo los meses de la ventana de 14 días.
            while (true) {
                delay(60_000)
                if (currentSection == ResultsSection.CYCLOCROSS) cxState.refreshQuietly(recentOnly = true)
            }
        }
    }
    LaunchedEffect(rankingRefreshing) {
        if (rankingRefreshing) reloadRanking()
    }

    Scaffold(
        topBar = {
            // Título nativo de la sección, como Ciclocross y Fichajes:
            // «Ránking» con el ránking UCI, que no es un resultado.
            CCSectionTopBar(
                title = stringResource(
                    if (activeSection == ResultsSection.RANKING) R.string.uci_ranking_title else R.string.tab_results
                ),
            ) {
                    CCSearchButton()
                    when (activeSection) {
                        ResultsSection.ROAD, ResultsSection.WINS -> RoadFiltersMenu(
                            filter = roadFilter,
                            onChange = {
                                haptic(Haptics.Event.Selection)
                                scope.launch { app.preferences.setRoadRaceFilter(it) }
                            },
                            style = FiltersMenuStyle.TopBar,
                            levelsOnly = activeSection == ResultsSection.WINS,
                        )
                        ResultsSection.CYCLOCROSS -> CxFiltersMenu(
                            filter = cxFilter,
                            onChange = {
                                haptic(Haptics.Event.Selection)
                                scope.launch { app.preferences.setCxRaceFilter(it) }
                            },
                            style = FiltersMenuStyle.TopBar,
                        )
                        ResultsSection.RANKING -> Unit
                    }
            }
        },
    ) { padding ->
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
            @Composable
            fun FeedColumn(modifier: Modifier) {
                Column(modifier) {
                    ResultsSectionSelector(
                        layout = sectionsLayout,
                        active = activeSection,
                        onSelect = {
                            haptic(Haptics.Event.Selection)
                            chosenSection = it
                        },
                    )
                    Box(Modifier.fillMaxWidth().weight(1f)) {
                        if (activeSection == ResultsSection.CYCLOCROSS) {
                            PullToRefreshBox(
                                isRefreshing = cxState.isRefreshing,
                                onRefresh = { scope.launch { cxState.refresh() } },
                                state = cxPullRefreshState,
                                modifier = Modifier.fillMaxSize(),
                            ) {
                                CxResultsContent(
                                    state = cxState,
                                    adaptiveInfo = adaptiveInfo,
                                    onRetry = { scope.launch { cxState.retry() } },
                                    filter = cxFilter,
                                    onEntryTap = { entry ->
                                        haptic(Haptics.Event.Navigation)
                                        val first = entry.categories.firstOrNull()?.category
                                        val category = first?.let { "resultados-$it" }
                                        navController.navigate(Routes.cxRace(entry.race.id, category, cxTitle(entry.race)))
                                    },
                                )
                            }
                        } else if (activeSection == ResultsSection.ROAD) {
                            PullToRefreshBox(
                                isRefreshing = isRefreshing,
                                onRefresh = { isRefreshing = true },
                                state = pullRefreshState,
                                modifier = Modifier.fillMaxSize(),
                            ) {
                                when (val current = state) {
                                    is FeedState.Loading -> {
                                        RouteLoadingView(message = stringResource(R.string.loading), title = LocaleHolder.t("Últimos resultados", "Latest results"))
                                    }
                                    is FeedState.Error -> Text(
                                        text = current.message,
                                        modifier = Modifier.align(Alignment.Center).padding(24.dp),
                                        color = MaterialTheme.colorScheme.error,
                                    )
                                    is FeedState.Ready -> {
                                        if (current.entries.isEmpty()) {
                                            FeedEmptyState()
                                        } else {
                                            val filtered = remember(current.entries, roadFilter) { current.entries.filter { roadFilter.matches(it.race) } }
                                            FeedList(
                                                entries = filtered,
                                                emptyMessage = if (filtered.isEmpty()) stringResource(R.string.results_feed_filter_empty) else null,
                                                adaptiveInfo = adaptiveInfo,
                                                showLoadMore = fromKey > SEASON_START,
                                                loadingMore = loadingMore,
                                                onLoadMore = {
                                                    haptic(Haptics.Event.PrimaryAction)
                                                    loadingMore = true
                                                    val next = DateFormatting.dayOffset(fromKey, -WINDOW_DAYS) ?: SEASON_START
                                                    fromKey = maxOf(next, SEASON_START)
                                                },
                                                onEntryTap = { entry ->
                                                    haptic(Haptics.Event.Navigation)
                                                    navController.navigate(
                                                        Routes.results(
                                                            entry.race.id,
                                                            entry.stageNumber,
                                                            suffix = entry.stageSuffix,
                                                        )
                                                    )
                                                },
                                            )
                                        }
                                    }
                                }
                            }
                        } else if (activeSection == ResultsSection.WINS) {
                            PullToRefreshBox(
                                isRefreshing = winsRefreshing,
                                onRefresh = { winsRefreshing = true },
                                state = winsPullRefreshState,
                                modifier = Modifier.fillMaxSize(),
                            ) {
                                WinsRankingContent(
                                    // Sin leer aún los filtros, la lista espera.
                                    rows = winRows[winsSeason].takeIf { storedRoadFilter != null },
                                    failed = winsFailed,
                                    gender = rankingGender,
                                    entity = winsEntity,
                                    season = winsSeason,
                                    levels = roadFilter.levels,
                                    onGenderSelect = {
                                        haptic(Haptics.Event.Selection)
                                        rankingGender = it
                                    },
                                    onEntitySelect = {
                                        haptic(Haptics.Event.Selection)
                                        winsEntity = it
                                    },
                                    onSeasonSelect = {
                                        haptic(Haptics.Event.Selection)
                                        winsSeasonChosen = true
                                        winsSeason = it
                                    },
                                    onRetry = { winsRefreshing = true },
                                )
                            }
                        } else {
                            PullToRefreshBox(
                                isRefreshing = rankingRefreshing,
                                onRefresh = { rankingRefreshing = true },
                                state = rankingPullRefreshState,
                                modifier = Modifier.fillMaxSize(),
                            ) {
                                UciRankingContent(
                                    state = rankingState,
                                    period = rankingPeriod,
                                    gender = rankingGender,
                                    adaptiveInfo = adaptiveInfo,
                                    onPeriodSelect = {
                                        haptic(Haptics.Event.Selection)
                                        rankingPeriod = it
                                    },
                                    onGenderSelect = {
                                        haptic(Haptics.Event.Selection)
                                        rankingGender = it
                                    },
                                    onRetry = { rankingRefreshing = true },
                                    onRowTap = { row ->
                                        haptic(Haptics.Event.Selection)
                                        rankingExplanation = RankingExplanation(row.name, row.explanation)
                                    },
                                )
                            }
                        }
                    }
                }
            }

            FeedColumn(Modifier.fillMaxSize())
        }
    }

    rankingExplanation?.let { explanation ->
        AlertDialog(
            onDismissRequest = { rankingExplanation = null },
            title = { Text(explanation.title) },
            text = { Text(explanation.message) },
            confirmButton = {
                TextButton(onClick = { rankingExplanation = null }) {
                    Text(stringResource(R.string.action_close))
                }
            },
        )
    }
}

/**
 * Selector de vista: control segmentado nativo con radio 4, como el de
 * Fichajes y el de género del ránking. El título de la pantalla es el de la
 * barra superior («Resultados»).
 */
@Composable
private fun ResultsSectionSelector(
    layout: ResultsSectionsLayout,
    active: ResultsSection,
    onSelect: (ResultsSection) -> Unit,
) {
    val options = layout.sections.map { section ->
        section to stringResource(
            when (section) {
                ResultsSection.CYCLOCROSS -> R.string.tab_cyclocross
                ResultsSection.ROAD -> if (layout.roadLabelShort) R.string.results_tab_road else R.string.tab_results
                ResultsSection.WINS -> R.string.wins_tab
                ResultsSection.RANKING -> R.string.uci_ranking_title
            }
        )
    }
    CCSegmentedRow(
        modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 12.dp),
    ) {
        options.forEach { (section, label) ->
            CCSegment(
                selected = active == section,
                onClick = { if (active != section) onSelect(section) },
                modifier = Modifier.weight(1f),
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp),
            ) {
                Text(
                    label,
                    style = CCText.S14,
                    fontWeight = if (active == section) FontWeight.SemiBold else FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

/** Colores de la etiqueta de puesto y de la explicación (`.uci-ranking-legend__item`). */
@Composable
private fun UciRankingKeyStyle.colors(): BadgeColor {
    val dark = isSystemInDarkTheme()
    return when (this) {
        UciRankingKeyStyle.WORLD_TOUR -> if (dark) {
            BadgeColor(Color(0xFFAAC7FF).copy(alpha = 0.15f), Color(0xFFAAC7FF))
        } else {
            BadgeColor(Color(0xFFD3E3FD), Color(0xFF0842A0))
        }
        UciRankingKeyStyle.ORANGE -> {
            val fg = if (dark) CCColors.DarkOrange else CCColors.LightOrange
            BadgeColor(fg.copy(alpha = 0.16f), fg)
        }
        UciRankingKeyStyle.GREEN -> {
            val fg = if (dark) Color(0xFF6DD58C) else Color(0xFF137333)
            BadgeColor(fg.copy(alpha = 0.16f), fg)
        }
        UciRankingKeyStyle.EXCLUDED -> {
            val fg = if (dark) CCColors.DarkRed else CCColors.LightRed
            BadgeColor(fg.copy(alpha = 0.14f), fg)
        }
    }
}

/** Etiqueta de color de un nivel (puesto y panel explicativo), radio 4. */
@Composable
private fun UciRankingTag(text: String, style: UciRankingKeyStyle?, modifier: Modifier = Modifier) {
    val colors = style?.colors()
    Text(
        text = text,
        style = CCText.S12,
        fontWeight = FontWeight.SemiBold,
        color = colors?.foreground ?: MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.Center,
        maxLines = 1,
        modifier = modifier
            .clip(RoundedCornerShape(CCRadius.Control))
            .background(colors?.background ?: Color.Transparent)
            .padding(horizontal = 6.dp, vertical = 2.dp),
    )
}

/** Control segmentado a su ancho; con poco margen, para que quepan dos por fila en el móvil. */
@Composable
internal fun <T> RankingSegments(options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit) {
    CCSegmentedRow {
        options.forEach { (value, label) ->
            CCSegment(
                selected = selected == value,
                onClick = { if (selected != value) onSelect(value) },
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
            ) {
                Text(
                    label,
                    style = CCText.S12,
                    fontWeight = if (selected == value) FontWeight.SemiBold else FontWeight.Medium,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

/** Masculino o femenino, en Victorias y en el ránking UCI. */
@Composable
internal fun RankingGenderSegments(gender: RankingGender, onSelect: (RankingGender) -> Unit) = RankingSegments(
    options = listOf(
        RankingGender.Male to stringResource(R.string.uci_ranking_men),
        RankingGender.Female to stringResource(R.string.uci_ranking_women),
    ),
    selected = gender,
    onSelect = onSelect,
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun UciRankingContent(
    state: RankingState,
    period: RankingPeriod,
    gender: RankingGender,
    adaptiveInfo: AdaptiveLayoutInfo,
    onPeriodSelect: (RankingPeriod) -> Unit,
    onGenderSelect: (RankingGender) -> Unit,
    onRetry: () -> Unit,
    onRowTap: (UciRankingDisplayRow) -> Unit,
) {
    when (state) {
        is RankingState.Loading -> RouteLoadingView(
            message = stringResource(R.string.loading),
            title = LocaleHolder.t("Ránking UCI", "UCI ranking"),
        )
        is RankingState.Error -> RankingErrorMessage(state.message, onRetry)
        is RankingState.Ready -> {
            val isEnglish = LocaleHolder.shouldShowEnglishContent
            val view = remember(state, period, gender, isEnglish) { rankingView(state, period, gender, isEnglish) }
            Column(Modifier.fillMaxSize()) {
                // La fecha, siempre en una línea, va al lado de los selectores
                // si cabe y, si no, debajo (como la web).
                FlowRow(
                    modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    RankingSegments(
                        options = listOf(
                            RankingPeriod.Annual to stringResource(R.string.uci_ranking_annual),
                            RankingPeriod.Triennial to stringResource(R.string.uci_ranking_triennial),
                        ),
                        selected = period,
                        onSelect = onPeriodSelect,
                    )
                    RankingGenderSegments(gender, onGenderSelect)
                    view.updated?.let { updated ->
                        Text(
                            text = updated,
                            modifier = Modifier.align(Alignment.CenterVertically),
                            style = CCText.S12,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
                if (view.rows.isEmpty()) {
                    Text(
                        text = stringResource(R.string.uci_ranking_empty),
                        modifier = Modifier.align(Alignment.CenterHorizontally).padding(24.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    BoxWithConstraints(Modifier.fillMaxSize()) {
                        val wide = adaptiveInfo.supportsTwoPanes && maxWidth >= 820.dp
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .verticalScroll(rememberScrollState())
                                .padding(start = 16.dp, end = 16.dp, bottom = 24.dp),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            if (wide) {
                                Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                                    if (view.keyItems.isNotEmpty()) UciRankingKeyPanel(view, Modifier.width(288.dp))
                                    UciRankingTable(view.rows, onRowTap, Modifier.weight(1f))
                                }
                            } else {
                                if (view.keyItems.isNotEmpty()) UciRankingKeyPanel(view, Modifier.fillMaxWidth())
                                UciRankingTable(view.rows, onRowTap, Modifier.fillMaxWidth())
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Error de carga con reintento, en Victorias y en el ránking UCI. */
@Composable
internal fun RankingErrorMessage(message: String, onRetry: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(text = message, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(24.dp))
        TextButton(onClick = onRetry) { Text(stringResource(R.string.action_retry)) }
    }
}

/** Panel «Invitaciones <año>» o «Licencias WorldTour»: cada etiqueta de puesto
 *  con su explicación. */
@Composable
private fun UciRankingKeyPanel(view: UciRankingView, modifier: Modifier) {
    CCCard(modifier = modifier) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = view.keyTitle,
                style = CCText.S16,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.semantics { heading() },
            )
            view.keyItems.forEach { item ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    UciRankingTag(item.label, item.style)
                    Text(
                        text = item.text,
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            view.keyNote?.let { note ->
                Text(text = note, style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

private val RankColumnWidth = 38.dp
private val FlagColumnWidth = 20.dp
private val CategoryColumnWidth = 40.dp
private val PointsColumnWidth = 64.dp

/** Ránking con la presentación de las clasificaciones (`ResultsTableSurface`). */
@Composable
private fun UciRankingTable(
    rows: List<UciRankingDisplayRow>,
    onRowTap: (UciRankingDisplayRow) -> Unit,
    modifier: Modifier,
) {
    ResultsTableSurface(modifier = modifier) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.HeaderVerticalPadding)
                .clearAndSetSemantics {},
            horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ResultsHeaderCell("#", Modifier.width(RankColumnWidth), align = TextAlign.Center)
            Spacer(Modifier.width(FlagColumnWidth))
            ResultsHeaderCell(stringResource(R.string.uci_ranking_team), Modifier.weight(1f))
            ResultsHeaderCell("Cat.", Modifier.width(CategoryColumnWidth), align = TextAlign.Center)
            ResultsHeaderCell(stringResource(R.string.uci_ranking_points), Modifier.width(PointsColumnWidth), align = TextAlign.End)
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        rows.forEachIndexed { index, row ->
            UciRankingRow(row, onClick = { onRowTap(row) })
            if (row.isCut) {
                HorizontalDivider(thickness = 2.dp, color = UciRankingKeyStyle.WORLD_TOUR.colors().foreground)
            } else if (index < rows.lastIndex) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            }
        }
    }
}

@Composable
private fun UciRankingRow(row: UciRankingDisplayRow, onClick: () -> Unit) {
    val clickableModifier = if (row.explanation.isNotEmpty()) {
        Modifier.clickable(role = Role.Button, onClick = onClick)
    } else {
        Modifier
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 35.dp)
            .then(clickableModifier)
            .semantics(mergeDescendants = true) {}
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.RowVerticalPadding),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
    ) {
        // Todos los puestos comparten caja: las cifras quedan alineadas.
        Box(Modifier.width(RankColumnWidth), contentAlignment = Alignment.Center) {
            UciRankingTag(row.rank.toString(), row.style, Modifier.widthIn(min = 30.dp))
        }
        Box(Modifier.width(FlagColumnWidth), contentAlignment = Alignment.Center) {
            CountryFlag(countryCode = row.countryCode, height = 13.5.dp)
        }
        Text(
            text = row.name,
            modifier = Modifier.weight(1f),
            style = CCText.S14,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = row.category,
            modifier = Modifier.width(CategoryColumnWidth),
            style = CCText.S12,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        Text(
            text = row.points,
            modifier = Modifier.width(PointsColumnWidth),
            style = CCText.S14.copy(fontFeatureSettings = "tnum"),
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.End,
            maxLines = 1,
            softWrap = false,
        )
    }
}

@Composable
private fun FeedList(
    entries: List<ResultsFeedLogic.FeedEntry>,
    adaptiveInfo: AdaptiveLayoutInfo,
    showLoadMore: Boolean,
    loadingMore: Boolean,
    onLoadMore: () -> Unit,
    onEntryTap: (ResultsFeedLogic.FeedEntry) -> Unit,
    emptyMessage: String? = null,
) {
    // Agrupación por fecha conservando el orden (las entradas ya vienen en
    // cronología inversa desde ResultsFeedLogic).
    val grouped = remember(entries) {
        val out = LinkedHashMap<String, MutableList<ResultsFeedLogic.FeedEntry>>()
        for (e in entries) out.getOrPut(e.date) { mutableListOf() }.add(e)
        out
    }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val columns = AdaptiveLayoutPolicy.feedColumns(maxWidth.value, adaptiveInfo)
        LazyColumn(
            contentPadding = PaddingValues(start = CCLayout.PageSide, end = CCLayout.PageSide, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            if (emptyMessage != null) {
                item(key = "filter-empty") { FeedFilterEmpty(emptyMessage) }
            }
            grouped.forEach { (date, dayEntries) ->
                item(key = "hdr-$date") {
                    FeedDayHeader(date = date, isFirst = date == grouped.keys.first())
                }
                // Ninguna fila ocupa las dos columnas, como la web
                // (`.feed-day>.feed-row { grid-column: auto }`).
                val rows = AdaptiveLayoutPolicy.rows(dayEntries, columns)
                items(rows, key = { row ->
                    row.items.joinToString("|") { e ->
                        e.stageRefId ?: "ext-${e.rd?.id ?: e.race.id}-${e.stageNumber ?: "f"}"
                    }
                }) { row ->
                    if (columns == 1 || row.spansAllColumns) {
                        val entry = row.items.first()
                        FeedEntryRow(entry = entry, onClick = { onEntryTap(entry) })
                    } else {
                        // Fila estricta de 2 cols (tope 50 % + misma altura por fila).
                        StrictAdaptiveGridRow(
                            items = row.items,
                            columns = columns,
                            horizontalSpacing = 8.dp,
                        ) { entry, itemModifier ->
                            FeedEntryRow(
                                entry = entry,
                                onClick = { onEntryTap(entry) },
                                modifier = itemModifier,
                            )
                        }
                    }
                }
            }
            if (showLoadMore) {
                item(key = "load-more") {
                    Box(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        OutlinedButton(
                            onClick = onLoadMore,
                            enabled = !loadingMore,
                            shape = RoundedCornerShape(CCRadius.Control),
                            border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(
                                containerColor = MaterialTheme.colorScheme.surface,
                                contentColor = MaterialTheme.colorScheme.onSurface,
                            ),
                            modifier = Modifier.semantics {
                                if (loadingMore) contentDescription = LocaleHolder.t("Cargando más resultados", "Loading more results")
                            },
                        ) {
                            if (loadingMore) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Text(
                                    stringResource(R.string.results_feed_load_more),
                                    style = CCText.S14,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Fila del feed — superficie neutra de la card de Hoy (`CCCard`, sin tinte del
 * color de carrera), logo 36dp con la bandera debajo, nombre completo con el
 * peso de los títulos de Hoy, línea "Etapa N · NN,N km · +N.NNN m" + badge de
 * tipo solo para contrarrelojes, y tercera línea trofeo + ganador en
 * SemiBold. Las generales finales conservan su etiqueta propia.
 */
@Composable
private fun FeedEntryRow(
    entry: ResultsFeedLogic.FeedEntry,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val race = entry.race
    // País efectivo: la jornada puede transcurrir en otro país que la
    // carrera (etapa que sale del extranjero) → gana el de la jornada,
    // que además vence al hideFlag de la carrera.
    val flagCc = if (!race.hideFlag || entry.rd?.countryCode != null) entry.rd?.countryCode ?: race.countryCode else null
    FeedRowFrame(
        logoUrl = race.logoUrl,
        logoPlaceholder = race.uciCategory != "CN",
        flagCountryCode = flagCc,
        alignTop = entry.isFeatured,
        onClick = onClick,
        modifier = modifier,
    ) {
        // Nombre con el peso de los títulos de Hoy (16 seminegrita), en una
        // línea con puntos suspensivos; el símbolo femenino queda visible.
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(
                text = race.localizedName,
                modifier = Modifier.weight(1f, fill = false),
                style = CCText.S16,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (RaceLogic.shouldShowFemaleIndicator(race)) {
                FemaleBadge()
            }
        }

        if (entry.isGcFinal) {
            // Las generales finales solo llevan su etiqueta (sin datos de etapa).
            Text(
                text = stringResource(R.string.results_feed_gc_final),
                style = CCText.S12,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            val rd = entry.rd
            // Tipo solo en contrarreloj, como texto de color tras la etapa.
            val type = if (rd?.primaryType == "itt" || rd?.primaryType == "ttt") {
                stageTypeAnnotated(
                    rd.primaryType,
                    if (rd.primaryType == "itt" && (rd.secondaryType == "chrono_climb" || rd.secondaryType == "summit_finish")) rd.secondaryType else null,
                    race.countryCode,
                    race.localizedName,
                )
            } else null
            val subtitle = feedSubtitle(entry, type)
            if (subtitle.isNotEmpty()) {
                Text(
                    text = subtitle,
                    inlineContent = metaSeparatorContent(),
                    style = CCText.S14,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        // Ganador (solo in-house con ganador resuelto/crudo).
        if (entry.kind == ResultsFeedLogic.Kind.INHOUSE && entry.winner.isNotEmpty()) {
            val dim = MaterialTheme.colorScheme.onSurfaceVariant
            val riderText = buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(entry.winner) }
                if (entry.winnerTie != null) {
                    withStyle(SpanStyle(color = dim, fontWeight = FontWeight.Normal)) {
                        append(" " + UciResultsLogic.tieFeedLabel(entry.winnerTie, LocaleHolder.shouldShowEnglishContent))
                    }
                }
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Icon(
                    imageVector = CCIcons.Trophy,
                    contentDescription = stringResource(R.string.results_feed_winner_cd),
                    tint = dim,
                    modifier = Modifier.size(14.dp),
                )
                // Ganador y equipo separados por filete vertical fino (`.feed-row__team` web y CX).
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = riderText,
                        style = CCText.S14,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (!entry.winnerTeam.isNullOrBlank()) {
                        Box(
                            Modifier
                                .width(1.dp)
                                .height(12.dp)
                                .background(MaterialTheme.colorScheme.outlineVariant),
                        )
                        Text(
                            text = entry.winnerTeam,
                            style = CCText.S14,
                            color = dim,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                    }
                }
            }
        }

        if (entry.isFeatured && entry.complementary.isNotEmpty()) {
            HorizontalDivider(
                modifier = Modifier.padding(vertical = 2.dp),
                color = MaterialTheme.colorScheme.outlineVariant,
            )
            val dim = MaterialTheme.colorScheme.onSurfaceVariant
            entry.complementary.forEach { item ->
                FeedComplementaryLine(
                    label = if (LocaleHolder.shouldShowEnglishContent) item.labelEn else item.labelEs,
                    value = if (item.leaders.isNotEmpty()) {
                        buildAnnotatedString {
                            item.leaders.forEachIndexed { index, leader ->
                                if (index > 0) append(" / ")
                                append(feedTeamLine(leader.name, leader.team, dim, bold = false))
                            }
                        }
                    } else {
                        AnnotatedString(item.winner)
                    },
                    colorHex = item.colorHex,
                )
            }
        }
    }
}

/**
 * Cabecera de día del feed, en el idioma de CONTENIDO (no el locale del
 * dispositivo) — mismo criterio que las fechas de cabecera de etapa.
 */
@Composable
internal fun FeedDayHeader(date: String, isFirst: Boolean) {
    Text(
        text = DateFormatting.formatDateLongContent(date),
        style = CCText.S12,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier
            .padding(top = if (isFirst) 0.dp else 8.dp, start = 4.dp)
            .semantics { heading() },
    )
}

/**
 * Armazón de la fila del feed: card neutra, logo 36dp con la bandera debajo,
 * columna de texto y chevron. Con [alignTop] (variante destacada) el logo se
 * alinea arriba.
 */
@Composable
internal fun FeedRowFrame(
    logoUrl: String?,
    /** Sin logo, el hueco de la marca (no en los Campeonatos Nacionales). */
    logoPlaceholder: Boolean = false,
    flagCountryCode: String?,
    alignTop: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit,
) {
    CCCard(
        modifier = modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight()
                .clickable(role = Role.Button, onClick = onClick)
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Columna izquierda: logo de carrera + bandera debajo (como la web).
            // Columna del logo (36 dp) aunque no lo haya (Nacionales): el nombre
            // arranca a la misma altura en todas las filas.
            Column(
                modifier = Modifier
                    .width(36.dp)
                    .align(if (alignTop) Alignment.Top else Alignment.CenterVertically),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                val flagSolo = !logoPlaceholder && logoUrl.isNullOrBlank()
                RaceLogo(url = logoUrl, size = 36.dp, placeholder = logoPlaceholder)
                if (flagCountryCode != null) CountryFlag(countryCode = flagCountryCode, height = if (flagSolo) 21.dp else 15.dp, outlined = true)
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp),
                content = content,
            )

            app.calendariociclismo.android.ui.components.RaceCardChevron()
        }
    }
}

/** Línea de clasificación complementaria: etiqueta y ganador. */
@Composable
internal fun FeedComplementaryLine(label: String, value: AnnotatedString, colorHex: String? = null) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        // Contorno interior tenue, como `.feed-row__leader-dot`: un maillot
        // blanco o muy oscuro no desaparece sobre la tarjeta.
        colorHex?.let {
            val circle = androidx.compose.foundation.shape.CircleShape
            Box(
                Modifier.size(7.dp).clip(circle).background(colorFromHex(it))
                    .border(1.dp, MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f), circle),
            )
        }
        Text(
            label,
            style = CCText.S12,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (value.isNotEmpty()) {
            Text(
                value,
                inlineContent = metaSeparatorContent(color = MaterialTheme.colorScheme.outlineVariant),
                style = CCText.S12,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/**
 * Ganador o líder con su equipo detrás sin paréntesis, separado por filete
 * vertical fino: espejo de `.feed-row__winner` y `.feed-row__team` web.
 */
internal fun feedTeamLine(
    name: String,
    team: String?,
    dim: Color,
    bold: Boolean = true,
    tie: String? = null,
    /** Enlaces a las fichas (6.0): el nombre al corredor (o al equipo, si
     *  [riderId] es null y el ganador es un equipo) y el equipo al suyo. */
    links: TeamsLinks = TeamsLinks.Empty,
    riderId: String? = null,
    teamId: String? = null,
): AnnotatedString =
    buildAnnotatedString {
        val appendName: AnnotatedString.Builder.() -> Unit = {
            when {
                riderId != null -> appendRiderLink(links, riderId, name)
                team.isNullOrBlank() && teamId != null -> appendTeamLink(links, teamId, name)
                else -> append(name)
            }
        }
        if (bold) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { appendName() } else appendName()
        if (!team.isNullOrBlank()) {
            appendMetaSeparator()
            withStyle(SpanStyle(color = dim, fontWeight = FontWeight.Normal)) {
                appendTeamLink(links, teamId, team)
            }
        }
        // Empate en la primera plaza: rótulo gris tras los nombres.
        if (tie != null) {
            withStyle(SpanStyle(color = dim, fontWeight = FontWeight.Normal)) {
                append(" " + UciResultsLogic.tieFeedLabel(tie, LocaleHolder.shouldShowEnglishContent))
            }
        }
    }

/**
 * Línea "Etapa N · NNN km · +N m" — "Etapa N" y los km en SemiBold,
 * en el idioma de CONTENIDO. Las pruebas de un día van sin etiqueta de etapa
 * (decisión 2026-06-11, igual que la web).
 */
private fun feedSubtitle(entry: ResultsFeedLogic.FeedEntry, type: AnnotatedString? = null): AnnotatedString {
    val bold = SpanStyle(fontWeight = FontWeight.SemiBold)
    return buildAnnotatedString {
        var first = true
        fun appendSeparator() {
            if (!first) appendMetaSeparator()
            first = false
        }
        val stageLabel = when {
            entry.stageNumber == 0 -> LocaleHolder.t("Prólogo", "Prologue")
            entry.stageNumber != null -> LocaleHolder.t(
                "Etapa ${entry.stageNumber}${entry.stageSuffix}",
                "Stage ${entry.stageNumber}${entry.stageSuffix}",
            )
            else -> ""
        }
        if (stageLabel.isNotEmpty()) {
            appendSeparator()
            withStyle(bold) { append(stageLabel) }
        }
        type?.let {
            appendSeparator()
            append(it)
        }
        val rd = entry.rd
        rd?.distanceFormatted?.let {
            appendSeparator()
            withStyle(bold) { append(it) }
        }
        rd?.elevationGainFormatted?.let {
            appendSeparator()
            append(it)
        }
    }
}

/** Aviso de la lista vacía por los filtros, encima de «Cargar más». */
@Composable
internal fun FeedFilterEmpty(message: String) {
    Text(
        text = message,
        textAlign = TextAlign.Center,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 48.dp),
        style = MaterialTheme.typography.titleMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
internal fun FeedEmptyState(message: String = stringResource(R.string.results_feed_empty)) {
    Column(
        modifier = Modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(
            imageVector = CCIcons.Trophy,
            contentDescription = null,
            modifier = Modifier.size(52.dp),
            tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f),
        )
        Spacer(Modifier.height(12.dp))
        Text(
            text = message,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(horizontal = 24.dp),
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

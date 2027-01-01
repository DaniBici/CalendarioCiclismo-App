package app.calendariociclismo.android.ui.videos

import app.calendariociclismo.android.ui.components.CCSectionTopBar
import app.calendariociclismo.android.ui.search.CCSearchButton
import androidx.compose.ui.semantics.stateDescription
import app.calendariociclismo.android.ui.theme.CCIcons
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.key
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.stage.RaceDayHeading
import app.calendariociclismo.android.ui.stage.RaceDayLocation
import app.calendariociclismo.android.ui.stage.SectionCard
import app.calendariociclismo.android.ui.components.StageTypeText
import app.calendariociclismo.android.ui.components.isRedundantTimeTrialType
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxRound
import app.calendariociclismo.android.ui.components.CCCard
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import app.calendariociclismo.android.ui.cyclocross.CxMetaLine
import app.calendariociclismo.android.ui.components.CCHeaderMark
import app.calendariociclismo.android.ui.components.CategoryBadge
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.FemaleBadge
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.components.CCSegment
import app.calendariociclismo.android.ui.components.CCSegmentedRow
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.stage.PanelDivider
import app.calendariociclismo.android.ui.stage.PanelTextAction
import app.calendariociclismo.android.ui.stage.StageVideoList
import app.calendariociclismo.android.ui.stage.logVideoOpen
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.brandSoft
import app.calendariociclismo.android.util.CxPresentation
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.RaceLogic
import app.calendariociclismo.android.util.RegionDetector
import app.calendariociclismo.android.util.RoadTodayAvailability
import app.calendariociclismo.android.util.VideoFeedDay
import app.calendariociclismo.android.util.VideoFeedEntry
import app.calendariociclismo.android.util.VideosFeedLogic
import androidx.compose.runtime.collectAsState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import app.calendariociclismo.android.util.CxRaceFilter
import app.calendariociclismo.android.util.RoadRaceFilter
import app.calendariociclismo.android.ui.components.FiltersMenuStyle
import app.calendariociclismo.android.ui.components.CxFiltersMenu
import app.calendariociclismo.android.ui.components.RoadFiltersMenu
import app.calendariociclismo.android.util.openBroadcastUrl
import app.calendariociclismo.android.util.rememberHaptics
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import java.time.LocalDate
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.components.MetaSeparatorGap
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.components.appendMetaSeparator

private const val ROAD = "road"
private const val CX = "cx"

/**
 * Sección Vídeos (docs/plans/videos-5-2.md, fase 5): conmutador Ciclocross /
 * Carretera (Ciclocross primero mientras la portada es Ciclocross), días con
 * cabecera y una tarjeta por carrera que se despliega hacia abajo con el
 * acordeón de vídeos de la jornada (el primero abierto, sin reproducción
 * automática) y las emisiones de Revive. Sin vídeos y con una sola emisión, la
 * tarjeta lleva «Emisión ↗» y no se despliega. Carretera desde
 * `video_feed_days` y ciclocross desde la temporada en curso, cada vista con su
 * ventana de 14 días anclada a su último día con vídeos y «Cargar más
 * carreras» hasta el principio de la temporada.
 */
/** Mínimo de días con vídeos que pasan los filtros antes de dejar de ampliar la ventana. */
private const val VIDEOS_MIN_DAYS = 15
/** Filas de la consulta de fechas: una página basta casi siempre. */
private const val VIDEOS_PROBE_ROWS = 1000L

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VideosFeedScreen(navController: NavController) {
    val app = rememberApp()
    val context = LocalContext.current
    val haptic = rememberHaptics()
    val scope = rememberCoroutineScope()
    var today by rememberSaveable { mutableStateOf(LocalDate.now().toString()) }
    val cxSeason = remember(today) { CyclocrossLogic.season(LocalDate.parse(today)) }
    val cxSeasonStart = remember(cxSeason) { CyclocrossLogic.months(cxSeason).first().atDay(1).toString() }
    var roadTodayVisible by rememberSaveable { mutableStateOf(RoadTodayAvailability.isVisible()) }
    // Sin Ciclocross (del primer lunes de marzo al tercer lunes de agosto), sin
    // conmutador y en Carretera.
    var cyclocrossAvailable by rememberSaveable { mutableStateOf(RoadTodayAvailability.isCyclocrossAvailable()) }
    var discipline by rememberSaveable { mutableStateOf(if (roadTodayVisible) ROAD else CX) }
    var roadDays by remember { mutableStateOf<List<VideoFeedDay>>(emptyList()) }
    var cxRaces by remember { mutableStateOf<List<CxRace>>(emptyList()) }
    var rounds by remember { mutableStateOf<Map<String, CxRound>>(emptyMap()) }
    // Destacadas de ciclocross (corona del panel): encabezan su día, como en Hoy.
    var cxFeatured by remember { mutableStateOf<Set<String>>(emptySet()) }
    var roadFrom by remember { mutableStateOf<String?>(null) }
    var cxFrom by remember { mutableStateOf<String?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    var loadingMore by remember { mutableStateOf(false) }
    // Ampliando la ventana hasta los días mínimos con filtros: la lista espera.
    var filling by remember { mutableStateOf(false) }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    // Carrera abierta en el detalle de lista y detalle; null, la más reciente.
    var selectedId by rememberSaveable { mutableStateOf<String?>(null) }
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val groups = remember { RegionDetector.allowedBroadcastGroups() }
    // Filtros de Hoy y Calendario, compartidos por disciplina. Sin leer aún (null), la lista espera.
    val storedRoadFilter by app.preferences.roadRaceFilter.collectAsState(initial = null)
    val roadFilter = storedRoadFilter ?: RoadRaceFilter()
    val cxFilter by app.preferences.cxRaceFilter.collectAsState(initial = CxRaceFilter())
    val filtersActive = if (discipline == ROAD) roadFilter.isActive else cxFilter.isActive

    val roadEntries = remember(roadDays) { VideosFeedLogic.roadEntries(roadDays, groups) }
    val cxEntries = remember(cxRaces, rounds) { VideosFeedLogic.cxEntries(cxRaces, groups, rounds) }

    suspend fun loadCx(targetToday: String = today) {
        val season = CyclocrossLogic.season(LocalDate.parse(targetToday))
        val months = CyclocrossLogic.months(season).filter { it.atDay(1).toString() <= targetToday }
        val rows = coroutineScope { months.map { async { app.supabaseService.cxMonth(season, it) } }.awaitAll() }.flatten()
        cxRaces = rows.distinctBy { it.id }.filter { CxPresentation.listedInAgenda(it) }
            .sortedWith(compareBy({ it.dateKey }, { it.id }))
        rounds = runCatching { app.supabaseService.cxSeasonRounds(season) }.getOrDefault(emptyMap())
        cxFeatured = runCatching { app.supabaseService.cxFeaturedRaceIds() }.getOrDefault(cxFeatured)
    }

    suspend fun load(targetToday: String = today) {
        try {
            val seasonStart = CyclocrossLogic.months(CyclocrossLogic.season(LocalDate.parse(targetToday))).first().atDay(1).toString()
            val anchor = coroutineScope {
                val anchor = async { app.supabaseService.videoFeedDays(null, targetToday) }
                runCatching { loadCx(targetToday) }
                anchor.await()
            }
            val roadLatest = anchor.map { it.dateKey }.filter { it <= targetToday }.maxOrNull() ?: targetToday
            val cxLatest = VideosFeedLogic.cxEntries(cxRaces, groups, rounds).map { it.date }.filter { it <= targetToday }.maxOrNull() ?: targetToday
            val road = roadFrom ?: maxOf(VideosFeedLogic.shift(roadLatest, -(VideosFeedLogic.WINDOW_DAYS - 1)), VideosFeedLogic.ROAD_SEASON_START)
            roadFrom = road
            cxFrom = cxFrom ?: maxOf(VideosFeedLogic.shift(cxLatest, -(VideosFeedLogic.WINDOW_DAYS - 1)), seasonStart)
            val fetched = app.supabaseService.videoFeedDays(road, targetToday)
            roadDays = fetched
            error = null
            loaded = true
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            error = LocaleHolder.t("No se han podido cargar los vídeos.", "Videos could not be loaded.")
        }
    }

    LaunchedEffect(Unit) { if (!loaded) load() }
    // Al volver a primer plano tras cruzar la frontera estacional, cambia la
    // disciplina por defecto a Carretera o Ciclocross sin reiniciar la app.
    val lifecycleOwner = LocalLifecycleOwner.current
    LaunchedEffect(lifecycleOwner) {
        var firstResume = true
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val now = LocalDate.now()
            val nowKey = now.toString()
            val dayChanged = nowKey != today
            if (dayChanged) today = nowKey
            val visible = RoadTodayAvailability.isVisible(now)
            val available = RoadTodayAvailability.isCyclocrossAvailable(now)
            if (visible != roadTodayVisible || available != cyclocrossAvailable) {
                roadTodayVisible = visible
                cyclocrossAvailable = available
                discipline = if (visible) ROAD else CX
                openId = null
                selectedId = null
            }
            if (firstResume) {
                firstResume = false
            } else if (dayChanged && loaded) {
                load(nowKey)
            }
        }
    }
    // GA4: `videos` (Carretera) y `videos_cx` (Ciclocross), al abrir y en cada
    // cambio de disciplina, como `results_feed` / `results_feed_cx`.
    LaunchedEffect(discipline) { app.analytics.logScreenView(if (discipline == ROAD) "videos" else "videos_cx") }

    // Semanas anteriores de la vista activa hasta encontrar algún día con
    // carreras o llegar al principio de la temporada.
    suspend fun loadMoreNow() {
        val current = discipline
        var from = (if (current == ROAD) roadFrom else cxFrom) ?: return
        val start = if (current == ROAD) VideosFeedLogic.ROAD_SEASON_START else cxSeasonStart
        loadingMore = true
        try {
            while (from > start) {
                val older = maxOf(VideosFeedLogic.shift(from, -VideosFeedLogic.MORE_DAYS), start)
                val to = VideosFeedLogic.shift(from, -1)
                val found = if (current == ROAD) {
                    val rows = app.supabaseService.videoFeedDays(older, to)
                    roadDays = roadDays + rows
                    VideosFeedLogic.roadEntries(rows, groups).isNotEmpty()
                } else {
                    cxEntries.any { it.date in older..to }
                }
                from = older
                if (current == ROAD) roadFrom = older else cxFrom = older
                if (found) break
            }
        } catch (e: Exception) {
            if (e is CancellationException) throw e
        } finally {
            loadingMore = false
        }
    }

    // Carretera con un filtro estrecho: los días que faltan pueden quedar meses
    // atrás. La consulta de jornadas con vídeo sitúa el inicio y el tramo se
    // pide de una vez; después se completa por semanas si aún faltan. Devuelve
    // true si amplió la ventana.
    suspend fun extendRoadToMinDays(missing: Int): Boolean {
        val from = roadFrom ?: return false
        val start = try {
            val rows = app.supabaseService.videoDayDates(from, VideosFeedLogic.ROAD_SEASON_START, VIDEOS_PROBE_ROWS)
            val seen = mutableSetOf<String>()
            rows.firstNotNullOfOrNull { row ->
                val date = row.stageDate ?: return@firstNotNullOfOrNull null
                val race = row.race ?: return@firstNotNullOfOrNull null
                if (roadFilter.matches(race.uciCategory, race.name.orEmpty(), race.gender) && seen.add(date) && seen.size >= missing) date else null
            } ?: if (rows.size < VIDEOS_PROBE_ROWS) VideosFeedLogic.ROAD_SEASON_START else rows.lastOrNull()?.stageDate
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            null
        } ?: return false
        if (start >= from) return false
        loadingMore = true
        try {
            val rows = app.supabaseService.videoFeedDays(start, VideosFeedLogic.shift(from, -1))
            if (roadFrom != from) return false
            roadDays = roadDays + rows
            roadFrom = start
            return true
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            return false
        } finally {
            loadingMore = false
        }
    }

    // Semanas anteriores de la vista activa hasta encontrar algún día con
    // carreras o llegar al principio de la temporada.
    fun loadMore() {
        scope.launch { loadMoreNow() }
    }

    val allDays = if (discipline == ROAD) VideosFeedLogic.days(roadEntries, roadFrom, today)
        else VideosFeedLogic.days(cxEntries, cxFrom, today, cxRaces, cxFeatured)
    // Solo las carreras que pasan los filtros; un día sin ninguna no aparece.
    val days = if (!filtersActive) allDays else allDays.mapNotNull { group ->
        val kept = group.entries.filter { entry ->
            if (discipline == ROAD) entry.roadRace?.let { roadFilter.matches(it.uciCategory, it.name, it.gender) } ?: true
            else entry.cxRace?.let { cxFilter.matches(it) } ?: true
        }
        if (kept.isEmpty()) null else group.copy(entries = kept)
    }
    // Mínimo de 15 días con vídeos que pasan los filtros: si la ventana deja menos, se amplía
    // hacia atrás hasta alcanzarlo o llegar al principio de la temporada.
    val currentFrom = if (discipline == ROAD) roadFrom else cxFrom
    LaunchedEffect(loaded, storedRoadFilter != null, discipline, roadFilter, cxFilter, days.size, currentFrom) {
        if (loaded && storedRoadFilter != null && !loadingMore && days.size < VIDEOS_MIN_DAYS &&
            (currentFrom ?: "") > (if (discipline == ROAD) VideosFeedLogic.ROAD_SEASON_START else cxSeasonStart)
        ) {
            filling = true
            try {
                // Si amplió la ventana, el efecto se relanza con los días nuevos.
                if (discipline != ROAD || !extendRoadToMinDays(VIDEOS_MIN_DAYS - days.size)) loadMoreNow()
            } finally {
                filling = false
            }
        }
    }
    val canLoadMore = ((if (discipline == ROAD) roadFrom else cxFrom) ?: "") >
        (if (discipline == ROAD) VideosFeedLogic.ROAD_SEASON_START else cxSeasonStart)
    val onExternal: (String) -> Unit = { url -> openBroadcastUrl(context, url) }

    Scaffold(
        topBar = {
            // Marca de CC y título de la sección, como Resultados.
            CCSectionTopBar(title = LocaleHolder.t("Vídeos", "Videos")) {
                    CCSearchButton()
                    if (discipline == ROAD) {
                        RoadFiltersMenu(
                            filter = roadFilter,
                            onChange = {
                                haptic(Haptics.Event.Selection)
                                scope.launch { app.preferences.setRoadRaceFilter(it) }
                            },
                            style = FiltersMenuStyle.TopBar,
                        )
                    } else {
                        CxFiltersMenu(
                            filter = cxFilter,
                            onChange = {
                                haptic(Haptics.Event.Selection)
                                scope.launch { app.preferences.setCxRaceFilter(it) }
                            },
                            style = FiltersMenuStyle.TopBar,
                        )
                    }
            }
        },
    ) { padding ->
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
            val containerWidth = maxWidth.value
            val listDetail = AdaptiveLayoutPolicy.usesFeedListDetail(containerWidth, adaptiveInfo)
            val ready = loaded && storedRoadFilter != null
            // Sin elección (al entrar, al cambiar de disciplina o si los filtros
            // la ocultan), el detalle muestra la carrera más reciente.
            val selected = if (listDetail && ready) {
                val entries = days.flatMap { it.entries }
                entries.firstOrNull { it.id == selectedId } ?: entries.firstOrNull()
            } else null
            val goTo: (VideoFeedEntry) -> Unit = { entry ->
                haptic(Haptics.Event.Navigation)
                if (entry.cxRaceId != null) {
                    navController.navigate(Routes.cxRace(entry.cxRaceId, "videos", entry.name))
                } else if (entry.stageId != null) {
                    navController.navigate(Routes.stage(entry.stageId, entry.raceId, entry.name, section = "videos"))
                }
            }

            @Composable
            fun FeedColumn(modifier: Modifier, sidebar: Boolean) {
                Column(modifier) {
                    if (cyclocrossAvailable) {
                        DisciplineSelector(discipline, roadFirst = roadTodayVisible) {
                            haptic(Haptics.Event.Selection)
                            discipline = it
                            openId = null
                            selectedId = null
                        }
                    }
                    PullToRefreshBox(
                        isRefreshing = refreshing,
                        onRefresh = { scope.launch { refreshing = true; load(); refreshing = false } },
                        modifier = Modifier.fillMaxWidth().weight(1f),
                    ) {
                        when {
                            (!loaded && error == null) || (loaded && storedRoadFilter == null) ||
                                (filling && days.size < VIDEOS_MIN_DAYS) -> RouteLoadingView(message = LocaleHolder.t("Cargando vídeos", "Loading videos"), title = LocaleHolder.t("Vídeos", "Videos"))
                            !loaded -> Text(
                                text = error.orEmpty(),
                                modifier = Modifier.align(Alignment.Center).padding(24.dp),
                                color = MaterialTheme.colorScheme.error,
                            )
                            else -> LazyColumn(
                                modifier = Modifier.fillMaxSize(),
                                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 16.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                if (days.isEmpty()) {
                                    item(key = "empty") {
                                        Text(
                                            text = if (filtersActive) LocaleHolder.t("No hay vídeos con estos filtros en este periodo.", "No videos match these filters in this period.")
                                            else if (discipline == CX) LocaleHolder.t("No hay vídeos de ciclocross en este periodo.", "No cyclocross videos in this period.")
                                            else LocaleHolder.t("No hay vídeos de carretera en este periodo.", "No road videos in this period."),
                                            style = MaterialTheme.typography.titleMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            textAlign = TextAlign.Center,
                                            modifier = Modifier.fillMaxWidth().padding(vertical = 96.dp, horizontal = 24.dp),
                                        )
                                    }
                                }
                                days.forEachIndexed { index, day ->
                                    item(key = "day-${discipline}-${day.date}") {
                                        Text(
                                            text = DateFormatting.formatDateLongContent(day.date),
                                            style = CCText.S12,
                                            fontWeight = FontWeight.SemiBold,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier
                                                .widthIn(max = 760.dp)
                                                .fillMaxWidth()
                                                .padding(top = if (index == 0) 0.dp else 8.dp, start = 4.dp)
                                                .semantics { heading() },
                                        )
                                    }
                                    items(day.entries, key = { it.id }) { entry ->
                                        if (sidebar) {
                                            VideoFeedSidebarRow(
                                                entry = entry,
                                                isSelected = selected?.id == entry.id,
                                                onClick = {
                                                    haptic(Haptics.Event.Selection)
                                                    selectedId = entry.id
                                                },
                                            )
                                        } else {
                                            VideoFeedCard(
                                                entry = entry,
                                                isOpen = openId == entry.id,
                                                onToggle = {
                                                    haptic(Haptics.Event.Selection)
                                                    openId = if (openId == entry.id) null else entry.id
                                                },
                                                onFull = { url, kind ->
                                                    logVideoOpen(app, url, kind)
                                                    onExternal(url)
                                                },
                                                onExternal = onExternal,
                                                onGo = { goTo(entry) },
                                                modifier = Modifier.widthIn(max = 760.dp).fillMaxWidth(),
                                            )
                                        }
                                    }
                                }
                                if (canLoadMore) {
                                    item(key = "load-more") {
                                        // Mismo botón que «Cargar más resultados» de Últimos resultados.
                                        Box(Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.Center) {
                                            OutlinedButton(
                                                onClick = { haptic(Haptics.Event.PrimaryAction); loadMore() },
                                                enabled = !loadingMore,
                                                shape = RoundedCornerShape(CCRadius.Control),
                                                border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                                colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(
                                                    containerColor = MaterialTheme.colorScheme.surface,
                                                    contentColor = MaterialTheme.colorScheme.onSurface,
                                                ),
                                                modifier = Modifier.semantics {
                                                    if (loadingMore) contentDescription = LocaleHolder.t("Cargando más carreras", "Loading more races")
                                                },
                                            ) {
                                                if (loadingMore) {
                                                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                                                } else {
                                                    Text(LocaleHolder.t("Cargar más carreras", "Load more races"), style = CCText.S14, fontWeight = FontWeight.SemiBold)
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

            if (listDetail) {
                // Tablets y plegables abiertos, como `VideosSplitView` en el
                // iPad: días y carreras en la columna lateral y los vídeos de la
                // carrera elegida en el detalle.
                Row(Modifier.fillMaxSize()) {
                    FeedColumn(Modifier.width(AdaptiveLayoutPolicy.feedSidebarDp(containerWidth).dp).fillMaxHeight(), sidebar = true)
                    VerticalDivider()
                    Box(Modifier.weight(1f).fillMaxHeight()) {
                        when {
                            selected != null -> key(selected.id) {
                                VideoFeedDetail(entry = selected, onExternal = onExternal, onGo = { goTo(selected) })
                            }
                            ready -> Text(
                                text = LocaleHolder.t("Sin vídeos", "No videos"),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.align(Alignment.Center).padding(24.dp),
                            )
                        }
                    }
                }
            } else {
                FeedColumn(Modifier.fillMaxSize(), sidebar = false)
            }
        }
    }
}

/**
 * Conmutador Ciclocross / Carretera, con el control segmentado de Resultados.
 * La disciplina inicial va primero: Carretera con [roadFirst] (desde el primer
 * lunes del año), como en Resultados.
 */
@Composable
private fun DisciplineSelector(active: String, roadFirst: Boolean, onSelect: (String) -> Unit) {
    val road = ROAD to LocaleHolder.t("Carretera", "Road")
    val cx = CX to LocaleHolder.t("Ciclocross", "Cyclocross")
    val options = if (roadFirst) listOf(road, cx) else listOf(cx, road)
    CCSegmentedRow(
        modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 12.dp),
    ) {
        options.forEach { (key, label) ->
            CCSegment(
                selected = active == key,
                onClick = { if (active != key) onSelect(key) },
                modifier = Modifier.weight(1f),
            ) {
                Text(
                    label,
                    style = CCText.S14,
                    fontWeight = if (active == key) FontWeight.SemiBold else FontWeight.Medium,
                    maxLines = 1,
                )
            }
        }
    }
}

/** Tarjeta de una carrera: plegada, la carrera y una flecha hacia abajo. */
@Composable
private fun VideoFeedCard(
    entry: VideoFeedEntry,
    isOpen: Boolean,
    onToggle: () -> Unit,
    onFull: (String, String) -> Unit,
    onExternal: (String) -> Unit,
    onGo: () -> Unit,
    modifier: Modifier = Modifier,
) {
    CCCard(modifier = modifier) {
        Column(Modifier.fillMaxWidth()) {
            VideoFeedEntryLabel(
                entry = entry,
                modifier = if (entry.expandable) {
                    Modifier
                        .clickable(role = Role.Button, onClick = onToggle)
                        .semantics(mergeDescendants = true) {
                            stateDescription = if (isOpen) LocaleHolder.t("Desplegado", "Expanded")
                            else LocaleHolder.t("Plegado", "Collapsed")
                        }
                } else Modifier,
            ) {
                if (entry.expandable) {
                    Icon(
                        imageVector = CCIcons.ChevronDown,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.outline,
                        modifier = Modifier.padding(end = 4.dp),
                    )
                } else {
                    val url = entry.fullUrl
                    if (url != null) {
                        PanelTextAction(
                            label = "${LocaleHolder.t("Emisión", "Broadcast")} ↗︎",
                            onClick = { onFull(url, "full") },
                            modifier = Modifier.semantics { entry.fullLabel?.let { contentDescription = it } },
                        )
                    }
                }
            }
            if (entry.expandable && isOpen) {
                PanelDivider()
                StageVideoList(entry.rows, entry.oneDay, stateKey = entry.id, onExternalLinkTap = onExternal)
                PanelDivider()
                VideoFeedGoButton(entry, onGo)
            }
        }
    }
}

/**
 * Fila de la columna lateral en lista y detalle: la carrera, sin acordeón; la
 * elegida lleva el acento al 15 %, como en el iPad.
 */
@Composable
private fun VideoFeedSidebarRow(entry: VideoFeedEntry, isSelected: Boolean, onClick: () -> Unit) {
    CCCard(modifier = Modifier.fillMaxWidth()) {
        VideoFeedEntryLabel(
            entry = entry,
            modifier = Modifier
                .then(if (isSelected) Modifier.background(MaterialTheme.colorScheme.brandSoft) else Modifier)
                .clickable(role = Role.Button, onClick = onClick)
                .semantics(mergeDescendants = true) { selected = isSelected },
        ) {}
    }
}

/** Logo, carrera con bandera en línea y subtítulo de una entrada, con su accesorio a la derecha. */
@Composable
private fun VideoFeedEntryLabel(
    entry: VideoFeedEntry,
    modifier: Modifier = Modifier,
    accessory: @Composable () -> Unit,
) {
    val showsLogo = !entry.logoUrl.isNullOrBlank() || entry.placeholderLogo
    val showsFlag = !entry.countryCode.isNullOrBlank()
    val flagIsLogo = !showsLogo && showsFlag
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .then(modifier)
            .padding(start = 12.dp, end = 8.dp, top = 10.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            modifier = Modifier.size(36.dp),
            contentAlignment = Alignment.Center,
        ) {
            if (flagIsLogo) {
                CountryFlag(countryCode = entry.countryCode, height = 21.dp, outlined = true)
            } else {
                RaceLogo(url = entry.logoUrl, size = 36.dp, placeholder = entry.placeholderLogo)
            }
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    entry.name,
                    style = CCText.S16,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (showsFlag && !flagIsLogo) {
                    CountryFlag(countryCode = entry.countryCode, height = 12.dp, outlined = true)
                }
                val cxRace = entry.cxRace
                val roadRace = entry.roadRace
                if (cxRace != null) {
                    val classBadge = CxPresentation.raceClass(cxRace.raceClass, LocaleHolder.current.language == "en")
                    if (classBadge.isNotEmpty()) {
                        CategoryBadge(category = classBadge, height = 20.dp)
                    }
                } else if (
                    roadRace != null &&
                    roadRace.gender == "female" &&
                    roadRace.uciCategory?.endsWith("WWT") != true &&
                    !RaceLogic.nameImpliesFemale(roadRace.name)
                ) {
                    FemaleBadge()
                }
            }
            if (entry.cxRace != null) {
                // Como en Hoy y Últimos resultados: torneo en negrita y color
                // principal, manga en negrita y gris, sede normal.
                if (entry.subtitle.isNotEmpty()) {
                    CxMetaLine(entry.tournamentName, entry.roundLabel, entry.venue, style = CCText.S14, emphasize = true)
                }
            } else if (entry.subtitle.isNotEmpty()) {
                // Como en Últimos resultados: etapa y distancia en seminegrita (14 sp).
                Text(
                    buildAnnotatedString {
                        listOfNotNull(entry.stageLabel.takeIf { it.isNotEmpty() }, entry.distanceLabel).forEachIndexed { index, part ->
                            if (index > 0) appendMetaSeparator()
                            withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(part) }
                        }
                    },
                    inlineContent = metaSeparatorContent(),
                    style = CCText.S14,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        accessory()
    }
}

/** «Ir a la etapa ›», «Ir a la carrera ›» o «Ir a la prueba ›». */
@Composable
private fun VideoFeedGoButton(entry: VideoFeedEntry, onGo: () -> Unit) {
    val goLabel = when {
        entry.cxRaceId != null -> LocaleHolder.t("Ir a la prueba", "Go to race")
        entry.oneDay -> LocaleHolder.t("Ir a la carrera", "Go to race")
        else -> LocaleHolder.t("Ir a la etapa", "Go to stage")
    }
    TextButton(onClick = onGo, modifier = Modifier.padding(horizontal = 4.dp).heightIn(min = 48.dp)) {
        Text("$goLabel ›", style = CCText.S12, fontWeight = FontWeight.SemiBold)
    }
}

/**
 * Detalle de una carrera en lista y detalle: el encabezado de la jornada
 * (identidad, etapa y fecha; tipo y distancia en carretera, sede en
 * ciclocross), como Resultados y Orden de salida, y debajo sus vídeos y
 * emisiones con el acceso a la jornada o la prueba.
 */
@Composable
private fun VideoFeedDetail(entry: VideoFeedEntry, onExternal: (String) -> Unit, onGo: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(
            modifier = Modifier.widthIn(max = AdaptiveLayoutPolicy.VIDEO_DETAIL_MAX_DP.dp).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            SectionCard {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    RaceDayHeading(
                        name = entry.name,
                        logoUrl = entry.logoUrl,
                        countryCode = entry.countryCode,
                        dateLabel = DateFormatting.formatDateLongContent(entry.date),
                        onBack = null,
                        showFlag = entry.countryCode != null,
                        stageLabel = entry.stageLabel,
                        categoryName = entry.categoryName,
                        nameMaxLines = if (entry.cxRace != null) 1 else 3,
                        logoPlaceholder = entry.placeholderLogo,
                    )
                    entry.venue?.let { RaceDayLocation(it) }
                    entry.tournamentName?.let { tournament ->
                        // Torneo y manga, como la ficha CX.
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = tournament,
                                style = CCText.S14,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false),
                            )
                            entry.roundLabel?.let { round ->
                                MetaSeparator(style = CCText.S14)
                                Text(round, style = CCText.S14, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    val showType = !entry.primaryType.isNullOrEmpty() &&
                        !isRedundantTimeTrialType(entry.primaryType, null, entry.name)
                    if (showType || entry.distanceLabel != null) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(MetaSeparatorGap)) {
                            if (showType) {
                                StageTypeText(
                                    primaryType = entry.primaryType,
                                    secondaryType = null,
                                    countryCode = entry.roadRace?.countryCode,
                                    raceName = entry.name,
                                )
                            }
                            entry.distanceLabel?.let { distance ->
                                if (showType) MetaSeparator(style = MaterialTheme.typography.bodyMedium)
                                Text(
                                    text = distance,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
            CCCard(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.fillMaxWidth()) {
                    StageVideoList(entry.rows, entry.oneDay, stateKey = entry.id, onExternalLinkTap = onExternal)
                    PanelDivider()
                    VideoFeedGoButton(entry, onGo)
                }
            }
        }
    }
}

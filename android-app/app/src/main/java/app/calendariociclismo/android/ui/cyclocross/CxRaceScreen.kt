package app.calendariociclismo.android.ui.cyclocross

import app.calendariociclismo.android.ui.components.RiderNameText
import app.calendariociclismo.android.ui.components.CompetitionLinkAction
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import app.calendariociclismo.android.ui.components.DetailTopBar
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.clickable
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.style.TextOverflow
import app.calendariociclismo.android.ui.theme.CCText
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.background
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.runtime.withFrameNanos
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.InsertDriveFile
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.NavController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.*
import app.calendariociclismo.android.data.repository.CxCached
import app.calendariociclismo.android.ui.components.*
import androidx.compose.material.icons.filled.Language
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebView
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.results.ResultsStageSelector
import app.calendariociclismo.android.ui.results.ResultsClassificationTab
import app.calendariociclismo.android.ui.results.ResultsClassificationTable
import app.calendariociclismo.android.ui.results.ResultsHeaderCell
import app.calendariociclismo.android.ui.results.ResultsTableMetrics
import app.calendariociclismo.android.ui.results.ResultsTableSurface
import app.calendariociclismo.android.ui.results.classificationSwipe
import app.calendariociclismo.android.ui.results.rememberClassificationSwipeState
import app.calendariociclismo.android.ui.startlist.TeamColorBands
import app.calendariociclismo.android.util.CxDetailSection
import app.calendariociclismo.android.util.RegionDetector
import app.calendariociclismo.android.util.UciResultsLogic
import app.calendariociclismo.android.ui.stage.RaceDayHeading
import app.calendariociclismo.android.ui.stage.RaceDayLocation
import app.calendariociclismo.android.ui.stage.SectionCard
import app.calendariociclismo.android.ui.stage.SectionTitle
import app.calendariociclismo.android.ui.stage.WeatherInline
import app.calendariociclismo.android.data.model.RaceWeather
import app.calendariociclismo.android.util.RaceWeatherCache
import app.calendariociclismo.android.util.RaceWeatherDisplay
import app.calendariociclismo.android.util.RaceWeatherLogic
import app.calendariociclismo.android.ui.stage.BroadcastRow
import app.calendariociclismo.android.ui.stage.PanelDivider
import app.calendariociclismo.android.ui.stage.PanelHeader
import app.calendariociclismo.android.ui.stage.PanelTextAction
import app.calendariociclismo.android.ui.stage.StagePanel
import app.calendariociclismo.android.ui.stage.OfflineAccessAlert
import app.calendariociclismo.android.ui.stage.OfflineAccessDialog
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.util.CxPresentation
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamNames
import app.calendariociclismo.android.util.openBroadcastLink
import app.calendariociclismo.android.util.openExternalUrl
import app.calendariociclismo.android.util.rememberHaptics
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import java.text.NumberFormat
import java.time.ZoneId
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.components.metaSeparated
import app.calendariociclismo.android.ui.components.MetaSeparator

private val CxDetailSection.label: Int get() = when (this) {
    CxDetailSection.PROGRAMME -> R.string.cx_programme
    CxDetailSection.STARTLIST -> R.string.cx_startlist
    CxDetailSection.RESULTS -> R.string.cx_results
    CxDetailSection.GENERAL -> R.string.cx_general
    CxDetailSection.VIDEOS -> R.string.cx_videos
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalFoundationApi::class)
@Composable
fun CxRaceScreen(
    nav: NavController,
    raceId: String,
    initialCategory: String? = null,
    titleHint: String? = null,
) {
    val onBack: () -> Unit = { nav.popBackStack() }
    val app = rememberApp()
    val owner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    val locale = LocalConfiguration.current.locales[0]
    val english = locale.language != "es"
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    var data by remember(raceId) { mutableStateOf<CxCached<CxDetail>?>(null) }
    // Descargas en curso y orden de lanzamiento: solo la última publica.
    var inFlight by remember(raceId) { mutableIntStateOf(0) }
    var reloadSequence by remember(raceId) { mutableIntStateOf(0) }
    val loading = inFlight > 0
    // Hasta la primera carga se muestra la pantalla de carga: sin esto, el primer
    // fotograma mostraba «Carrera no disponible».
    var loadedOnce by remember(raceId) { mutableStateOf(false) }
    var error by remember(raceId) { mutableStateOf<String?>(null) }
    /** Previsión de la carrera (`race_weather`), en la cabecera de Horarios. */
    var weather by remember(raceId) { mutableStateOf(RaceWeatherCache.get("cx:$raceId")) }
    val initialCode = initialCategory?.removePrefix("inscritos-")?.removePrefix("resultados-")?.removePrefix("general-")?.takeIf { it in CyclocrossLogic.categories } ?: "ME"
    val initialSection = when {
        initialCategory?.startsWith("general") == true -> CxDetailSection.GENERAL
        initialCategory?.startsWith("inscritos-") == true -> CxDetailSection.STARTLIST
        initialCategory?.startsWith("resultados-") == true -> CxDetailSection.RESULTS
        initialCategory == "videos" -> CxDetailSection.VIDEOS
        else -> CxDetailSection.PROGRAMME
    }
    var categoryCode by rememberSaveable(raceId) { mutableStateOf<String?>(initialCode) }
    var section by rememberSaveable(raceId) { mutableStateOf(initialSection) }
    // Última selección derivada del ancla y si ya se aplicó con un detalle no
    // cacheado: el detalle en caché puede ser anterior a los resultados que la
    // agenda ya anuncia y, normalizado contra él, el ancla caía en otra sección.
    var automatic by remember(raceId) { mutableStateOf<Pair<CxDetailSection, String?>?>(null) }
    var freshApplied by remember(raceId) { mutableStateOf(false) }
    var showAllTV by rememberSaveable(raceId) { mutableStateOf(false) }
    // Próximas → TV: el Programa se desplaza una vez a su panel de TV.
    var focusTv by rememberSaveable(raceId) { mutableStateOf(initialCategory == "tv") }
    var initialApplied by remember(raceId) { mutableStateOf(false) }
    var round by remember(raceId) { mutableStateOf<CxRound?>(null) }
    // Numeración de la temporada y carreras de las rondas: cabeceras de la general.
    var seasonRounds by remember(raceId) { mutableStateOf<Map<String, CxRound>>(emptyMap()) }
    var roundRaces by remember(raceId) { mutableStateOf<Map<String, CxRace>>(emptyMap()) }
    val swipeState = rememberClassificationSwipeState()
    val followedCxRaceIds by app.preferences.followedCxRaceIds.collectAsState(initial = emptySet())
    val context = LocalContext.current
    // URL del mapa embebible (jpg/png), la misma validación que el item del mapa.
    fun mapAssetUrl(detail: CxDetail): String? = detail.assets.firstOrNull { it.type == "map" && CxPresentation.link(it.url)?.let { url ->
        java.net.URI(url).path.substringAfterLast('.').lowercase() in listOf("jpg", "jpeg", "png")
    } == true }?.let { CxPresentation.link(it.url) }
    // Precarga del mapa en la caché de coil: el contenido se publica con el
    // mapa ya disponible, sin cargas asíncronas posteriores.
    suspend fun preloadMap(url: String?) {
        if (url == null) return
        try { SingletonImageLoader.get(context).execute(ImageRequest.Builder(context).data(url).build()) }
        catch (failure: Exception) { if (failure is CancellationException) throw failure }
    }
    // Publicación completa: nada se pinta sin la ronda y, en la primera carga,
    // sin el mapa ya en caché. Una descarga superada por otra lanzada después
    // no publica nada.
    suspend fun publish(value: CxCached<CxDetail>, sequence: Int) {
        val rounds = app.cxRepository.rounds(value.data.race.seasonKey)
        if (sequence != reloadSequence) return
        seasonRounds = rounds
        round = rounds[value.data.race.id]
        // El refresco de cada minuto trae un cachedAt nuevo: sin cambios en la
        // jornada no se publica, para no recomponer la ficha ni la clasificación.
        if (data?.data == value.data && data?.offline == value.offline) return
        data = value
    }
    // Reintentar y la carga al abrir o al volver a primer plano se lanzan
    // siempre; `heartbeat` (latido de 60 s) se omite con una descarga en curso.
    suspend fun reload(heartbeat: Boolean = false) {
        if (heartbeat && inFlight > 0) return
        // La previsión cambia cada pocas horas: se pide al abrir y al volver, no en cada latido.
        if (!heartbeat) scope.launch {
            runCatching { app.supabaseService.raceWeatherByCxRace(raceId) }
                .onSuccess { RaceWeatherCache.put("cx:$raceId", it); weather = it }
        }
        val sequence = ++reloadSequence
        inFlight++
        try {
            if (data == null) {
                // Un detalle en caché anterior a los resultados del ancla no se
                // publica: se espera al de red (que ya cae en la caché sin
                // conexión) en lugar de abrir en otra sección.
                app.cxRepository.cachedDetail(raceId)?.takeIf { cached ->
                    initialCategory?.startsWith("resultados-") != true ||
                        initialCategory.removePrefix("resultados-") in CxPresentation.resultCategories(cached.data)
                }?.let { cached ->
                    preloadMap(mapAssetUrl(cached.data))
                    publish(cached, sequence)
                }
            }
            val fresh = app.cxRepository.detail(raceId)
            if (sequence != reloadSequence) return
            if (fresh != null) {
                if (data == null) preloadMap(mapAssetUrl(fresh.data))
                publish(fresh, sequence)
                if (sequence != reloadSequence) return
            }
            error = null
        }
        catch (failure: Exception) {
            if (failure is CancellationException) throw failure
            if (sequence == reloadSequence) error = failure.message
        }
        finally { inFlight--; loadedOnce = true }
    }
    LaunchedEffect(raceId, owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            // La primera vuelta (apertura o regreso a primer plano) no se
            // omite aunque siga en vuelo la de un bloque anterior cancelado.
            var heartbeat = false
            while (true) { reload(heartbeat); heartbeat = true; delay(60_000) }
        }
    }
    val detail = data?.data
    val race = detail?.race
    val categories = race?.categories?.filter { it.category in CyclocrossLogic.categories && (it.dateKey ?: race.dateKey) in CyclocrossLogic.dates(race) }?.sortedBy { CyclocrossLogic.categories.indexOf(it.category) } ?: emptyList()
    val category = categories.firstOrNull { it.category == categoryCode } ?: categories.firstOrNull { it.category == "ME" } ?: categories.firstOrNull()
    val generalCategories = detail?.let(CxPresentation::generalCategories) ?: emptyList()
    val standingCategory = categoryCode?.takeIf { it in generalCategories } ?: "ME".takeIf { it in generalCategories } ?: generalCategories.firstOrNull()
    val roundIds = detail?.standingsState?.flatMap { it.roundIds }?.distinct().orEmpty()
    // Una vez por apertura, al disponer del nombre: el refresco de cada minuto
    // y la sustitución de la caché por la red no repiten la vista. Mismos
    // parámetros que race_detail; sin race_day_id, de modo que no suma en
    // «Etapas más vistas».
    val loggedRaceId = race?.takeUnless { CxPresentation.isHidden(it) }?.id
    LaunchedEffect(loggedRaceId) {
        val visible = race?.takeIf { it.id == loggedRaceId } ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "cx_race",
            android.os.Bundle().apply {
                putString("race_id", visible.id)
                putString("race_name", visible.name)
            },
        )
    }
    // TV o Revive sin horarios también abren la pestaña Programa.
    val clock = cxClock()
    val hasMedia = detail?.let { CxPresentation.hasProgrammeMedia(it, RegionDetector.allowedBroadcastGroups(), clock) } ?: false
    LaunchedEffect(roundIds) {
        roundRaces = try { app.cxRepository.roundRaces(roundIds).associateBy { it.id } }
            catch (failure: Exception) { if (failure is CancellationException) throw failure; emptyMap() }
    }
    val freshDetail = data?.offline == false
    LaunchedEffect(detail, section, categoryCode, hasMedia, freshDetail) {
        if (detail != null) {
            // Primera selección o primera publicación fresca sin cambios del
            // usuario: se parte del ancla y no de lo normalizado con la caché.
            val reevaluate = initialApplied && freshDetail && !freshApplied && automatic == (section to categoryCode)
            val derived = !initialApplied || reevaluate
            val baseSection = if (reevaluate) initialSection else section
            val baseCode = if (reevaluate) initialCode else categoryCode
            val defaultResults = derived && initialCategory == null && CxPresentation.resultCategories(detail).isNotEmpty()
            val requested = if (defaultResults || (derived && initialCategory in CyclocrossLogic.categories && baseCode in CxPresentation.resultCategories(detail))) CxDetailSection.RESULTS else baseSection
            val normalized = CxPresentation.normalizeSelection(detail, requested, baseCode, hasMedia)
            section = normalized.first
            categoryCode = normalized.second
            if (derived) automatic = normalized
            if (freshDetail) freshApplied = true
            initialApplied = true
        }
    }
    // Fila superior con la flecha y el título, como la barra de iOS. La
    // jornada se refresca sola cada minuto.
    Scaffold(
        contentWindowInsets = WindowInsets(0),
        topBar = {
            DetailTopBar(
                onBack = onBack,
                title = LocaleHolder.t("Ciclocross", "Cyclocross"),
                modifier = Modifier.statusBarsPadding(),
            ) {
                val tournamentRace = race
                tournamentRace?.tournament?.let { tournament ->
                    val name = LocaleHolder.t(tournament.name, tournament.nameEn ?: tournament.name)
                    CompetitionLinkAction(LocaleHolder.t("Ver torneo " + name, "View series " + name)) {
                        nav.navigate(Routes.cxTournament(tournament.id, tournamentRace.seasonKey, name, tournament.logoUrl))
                    }
                }
            }
        },
    ) { padding ->
        // Primera carga: pantalla de carga completa (sin perfil inferior, como
        // Hoy) hasta tener jornada, ronda y mapa listos.
        if ((loading || !loadedOnce) && data == null) {
            RouteLoadingView(message = stringResource(R.string.loading), showProfile = false, title = titleHint ?: LocaleHolder.t("Ciclocross", "Cyclocross"), modifier = Modifier.padding(padding).consumeWindowInsets(padding).windowInsetsPadding(WindowInsets.statusBars))
            return@Scaffold
        }
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).windowInsetsPadding(WindowInsets.statusBars)) {
        val wideDetail = AdaptiveLayoutPolicy.usesWideDetail(maxWidth.value, adaptiveInfo)
        val contextColumnWidth = AdaptiveLayoutPolicy.contextColumnDp(maxWidth.value).dp
        val videoColumns = AdaptiveLayoutPolicy.videoColumns(maxWidth.value, maxWidth > maxHeight, adaptiveInfo)
        // 12 dp bajo la fila superior, como el resto de fichas.
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = CCLayout.PageSide, end = CCLayout.PageSide, top = CCLayout.PageTop, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            // Sin indicador en línea durante el refresco periódico: insertarlo
            // como primer elemento desplazaba la clasificación cada minuto.
            error?.let { message -> item { Text(message, color = MaterialTheme.colorScheme.error); TextButton(onClick = { scope.launch { reload() } }) { Text(stringResource(R.string.cx_retry)) } } }
            if (race == null) {
                if (!loading && loadedOnce && error == null) item { Text(stringResource(R.string.cx_not_found)) }
            } else if (CxPresentation.isHidden(race)) {
                item { CxSpanishAudienceNotice(onBack = onBack) }
            } else {
                item {
                    SectionCard {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            val date = DateFormatting.formatDateLongContent(race.dateKey) + (race.endDateKey?.takeIf { it != race.dateKey }?.let { " – " + DateFormatting.formatDateLongContent(it) } ?: "")
                            RaceDayHeading(name = if (english) race.nameEn?.takeIf { it.isNotBlank() } ?: race.name else race.name,
                                logoUrl = CxPresentation.logo(race), countryCode = race.countryCode,
                                categoryName = CxPresentation.headerClassName(race, english), dateLabel = date, onBack = null, nameMaxLines = 1,
                                logoPlaceholder = race.raceClass != "CN")
                            RaceDayLocation(CxPresentation.venue(race, english) ?: "")
                            race.tournament?.let { tournament ->
                                val currentRound = round
                                // Torneo como texto enlazado, separador y número de manga (n/total).
                                val tournamentName = LocaleHolder.t(tournament.name, tournament.nameEn ?: tournament.name)
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        text = tournamentName,
                                        style = CCText.S14,
                                        fontWeight = FontWeight.SemiBold,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false).clickable(role = Role.Button) {
                                            nav.navigate(Routes.cxTournament(tournament.id, race.seasonKey, tournamentName, tournament.logoUrl))
                                        },
                                    )
                                    if (currentRound != null && currentRound.total > 1) {
                                        MetaSeparator(style = CCText.S14)
                                        Text("${currentRound.n}/${currentRound.total}", style = CCText.S14, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                            if (race.isCancelled) Text(stringResource(R.string.cx_cancelled), style = CCText.S12, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.error)
                            // Zona de documentación, idéntica a la de carretera:
                            // tira enmarcada con Web oficial · Libro de Ruta · Mapa,
                            // como la web (un único Libro de ruta y un único Mapa).
                            // La acción de seguimiento es también la puerta de
                            // entrada a los avisos. Son cuatro celdas como máximo y
                            // reparten el ancho de la tira si caben.
                            val websiteUrl = CxPresentation.link(race.websiteUrl)
                            val docs = listOf("technicalGuide", "map").mapNotNull { type ->
                                detail.assets.firstOrNull { it.type == type && !it.url.isNullOrEmpty() }
                            }
                            val notifies = CxPresentation.awaitsResults(race)
                            val tileCount = (if (websiteUrl != null) 1 else 0) + docs.size + (if (notifies) 1 else 0)
                            // Sin web, libro de ruta, mapa ni avisos, la tira quedaría vacía: no se pinta.
                            if (tileCount > 0) AssetActionStrip {
                                websiteUrl?.let { url ->
                                    AssetChip(icon = CCIcons.Globe, label = stringResource(R.string.stage_doc_web_official),
                                        onClick = { openExternalUrl(context, url) })
                                }
                                docs.forEach { asset ->
                                    val isMap = asset.type == "map"
                                    AssetChip(icon = if (isMap) CCIcons.Map else CCIcons.File,
                                        label = stringResource(if (isMap) R.string.asset_map else R.string.asset_technical_guide),
                                        onClick = { openExternalUrl(context, asset.url!!) })
                                }
                                // Los avisos de ciclocross solo se ofrecen en las
                                // pruebas con resultados en directo (Mundial,
                                // Continental, Copa del Mundo, Superprestige y
                                // X2O), igual que el indicador de espera.
                                if (notifies) {
                                    CxNotificationChip(
                                        isFollowing = race.id in followedCxRaceIds,
                                        onClick = {
                                            scope.launch {
                                                val newIds = if (race.id in followedCxRaceIds) followedCxRaceIds - race.id else followedCxRaceIds + race.id
                                                app.preferences.setFollowedCxRaceIds(newIds)
                                                app.pushManager.syncCategories()
                                            }
                                        },
                                    )
                                }
                            }
                        }
                    }
                }
                // La barra de secciones solo se clava cuando tiene contenido:
                // vacía dejaría un hueco muerto entre la cabecera y Horarios.
                if (CxPresentation.showsSectionSelector(detail, hasMedia) || section == CxDetailSection.VIDEOS || (section != CxDetailSection.PROGRAMME && CxPresentation.detailCategories(detail, section).isNotEmpty())) {
                    stickyHeader {
                        Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background)) {
                            if (CxPresentation.showsSectionSelector(detail, hasMedia)) {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    items(CxPresentation.detailSections(detail, hasMedia)) { part ->
                                        ResultsClassificationTab(label = when (part) {
                                            CxDetailSection.PROGRAMME -> LocaleHolder.t("Programa", "Programme")
                                            CxDetailSection.STARTLIST -> LocaleHolder.t("Dorsales", "Startlist")
                                            CxDetailSection.RESULTS -> LocaleHolder.t("Resultados", "Results")
                                            CxDetailSection.GENERAL -> LocaleHolder.t("General", "Standings")
                                            CxDetailSection.VIDEOS -> LocaleHolder.t("Vídeos", "Videos")
                                        }, selected = section == part, onClick = {
                                            section = part
                                            val codes = CxPresentation.detailCategories(detail, part)
                                            if (categoryCode !in codes) categoryCode = "ME".takeIf { it in codes } ?: codes.firstOrNull()
                                        })
                                    }
                                }
                            }
                            val codes = CxPresentation.detailCategories(detail, section)
                            if (section != CxDetailSection.PROGRAMME && codes.isNotEmpty()) ResultsStageSelector(stageKeys = codes,
                                activeKey = categoryCode, isEn = english,
                                labelForKey = { it }, accessibilityLabelForKey = { cxCategoryName(it) }, onSelect = { categoryCode = it })
                        }
                    }
                }
                item(key = "content:${section.name}:${categoryCode.orEmpty()}") {
                    // Deslizar sobre dorsales, resultados o general cambia de categoría.
                    val swipeCategories = if (section == CxDetailSection.PROGRAMME || section == CxDetailSection.VIDEOS) emptyList()
                        else CxPresentation.detailCategories(detail, section)
                    val swipeCurrent = if (section == CxDetailSection.GENERAL) standingCategory else categoryCode
                    val selectedContent: @Composable () -> Unit = {
                        Box(Modifier.classificationSwipe(swipeCategories, swipeCurrent, swipeState) { categoryCode = it }) {
                        CxSelectedContent(
                            detail = detail,
                            race = race,
                            categories = categories,
                            category = category,
                            section = section,
                            standingCategory = standingCategory,
                            generalCategories = generalCategories,
                            rounds = seasonRounds,
                            roundRaces = roundRaces,
                            onOpenRace = { nav.navigate(Routes.cxRace(it.id, title = cxTitle(it))) },
                            locale = locale,
                            english = english,
                            videoColumns = videoColumns,
                        )
                        }
                    }
                    val mapUrl = mapAssetUrl(detail).takeIf { section != CxDetailSection.VIDEOS }
                    if (section == CxDetailSection.PROGRAMME) {
                        CxProgrammeLayout(
                            detail = detail,
                            categories = categories,
                            weather = cxWeather(race, categories, weather),
                            allowedGroups = RegionDetector.allowedBroadcastGroups(),
                            showAllTV = showAllTV,
                            mapUrl = mapUrl,
                            wide = wideDetail,
                            sideColumnWidth = contextColumnWidth,
                            paneSpacing = adaptiveInfo.paneSpacing,
                            onToggleTV = { showAllTV = !showAllTV },
                            focusTv = focusTv,
                            onTvFocused = { focusTv = false },
                            onStartlist = { code -> categoryCode = code; section = CxDetailSection.STARTLIST },
                            onResults = { code -> categoryCode = code; section = CxDetailSection.RESULTS },
                        )
                        return@item
                    }
                    // Resultados y dorsales llevan columna lateral como en
                    // carretera: mapa en pequeño y, debajo, los datos de la
                    // jornada (el horario, con la categoría elegida resaltada).
                    val scheduled = cxScheduledCategories(race, categories)
                    val contextSection = section == CxDetailSection.RESULTS || section == CxDetailSection.STARTLIST
                    val raceData = contextSection && scheduled.isNotEmpty()
                    val sideColumn: @Composable () -> Unit = {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            mapUrl?.let { CxMapPreview(url = it, maxHeight = if (contextSection) 260.dp else 480.dp) }
                            if (raceData) CxRaceDataCard(race = race, scheduled = scheduled, activeCategory = categoryCode)
                        }
                    }
                    if (wideDetail && (mapUrl != null || raceData)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(adaptiveInfo.paneSpacing),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Box(Modifier.weight(1f)) { selectedContent() }
                            Box(Modifier.width(contextColumnWidth)) { sideColumn() }
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            selectedContent()
                            if (mapUrl != null || raceData) sideColumn()
                        }
                    }
                }
            }
        }
        }
    }
}

/** Nombre de la prueba en el idioma activo, para rotular la pantalla de carga de su ficha. */
internal fun cxTitle(race: CxRace): String =
    LocaleHolder.t(race.name, race.nameEn?.takeIf { it.isNotBlank() } ?: race.name)

@Composable
private fun CxSelectedContent(
    detail: CxDetail,
    race: CxRace,
    categories: List<CxCategory>,
    category: CxCategory?,
    section: CxDetailSection,
    standingCategory: String?,
    generalCategories: List<String>,
    rounds: Map<String, CxRound>,
    roundRaces: Map<String, CxRace>,
    onOpenRace: (CxRace) -> Unit,
    locale: Locale,
    english: Boolean,
    videoColumns: Int,
) {
    // Catálogo CX indexado una vez por publicación, y filas memorizadas: la
    // recomposición (cambios de sección) no vuelve a casar cada fila contra
    // los ~400 equipos.
    val teamMatcher = remember(detail.teams) { UciResultsLogic.TeamMatcher(detail.teams.map { it.roadTeam }) }
    when {
        // El programa se compone aparte (CxProgrammeLayout).
        section == CxDetailSection.PROGRAMME -> Unit
        section == CxDetailSection.VIDEOS -> CxVideosCard(CxPresentation.videos(detail), videoColumns)
        section == CxDetailSection.GENERAL -> {
            if (generalCategories.isEmpty()) {
                Text(stringResource(R.string.cx_no_general))
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        if (english) race.tournament?.nameEn ?: race.tournament?.name.orEmpty()
                        else race.tournament?.name.orEmpty(),
                        style = CCText.S16,
                        fontWeight = FontWeight.SemiBold,
                    )
                    val standings = detail.standings.filter { it.category == standingCategory }
                    CxStandingsTable(
                        rows = standings,
                        state = detail.standingsState.firstOrNull { it.category == standingCategory },
                        mode = CxPresentation.standingMode(race.tournament, standingCategory, standings),
                        teamMatcher = teamMatcher,
                        rounds = rounds,
                        races = roundRaces,
                        onOpenRace = onOpenRace,
                        bySelection = CxPresentation.tournamentCompetesBySelection(race.tournament, standingCategory),
                    )
                }
            }
        }
        category == null -> Text(stringResource(R.string.cx_no_categories))
        section == CxDetailSection.STARTLIST -> {
            val riders = detail.startlist.filter { it.category == category.category }.sortedBy { it.sortOrder }
            Column {
                Text(cxCategoryName(category.category), style = CCText.S14, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
                if (categories.map { it.dateKey ?: race.dateKey }.distinct().size > 1) {
                    Text(DateFormatting.formatDateLongContent(category.dateKey ?: race.dateKey), style = CCText.S13, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Spacer(Modifier.height(4.dp))
                if (riders.isEmpty()) Text(stringResource(R.string.cx_no_startlist), style = CCText.S14, color = MaterialTheme.colorScheme.onSurfaceVariant)
                else CxStartlistTable(riders, detail.teams, if (CxPresentation.competesBySelection(race, category.category)) english else null)
            }
        }
        section == CxDetailSection.RESULTS -> {
            val rows = detail.results.filter { it.category == category.category }.sortedBy { it.sortOrder }
            Column {
                CxPublicationStatus(cxCategoryName(category.category), category.resultsStatus == "official")
                if (categories.map { it.dateKey ?: race.dateKey }.distinct().size > 1) {
                    Text(category.dateKey ?: race.dateKey, style = CCText.S13, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Spacer(Modifier.height(4.dp))
                val bySelection = CxPresentation.competesBySelection(race, category.category)
                val resultRows = remember(rows, locale, teamMatcher, bySelection) {
                    CxPresentation.resultRows(rows, locale, teamMatcher).let { if (bySelection) CxPresentation.withSelections(it, english) else it }
                }
                ResultsClassificationTable(
                    resultRows,
                    showTeam = resultRows.any { it.teamName.isNotBlank() },
                    showUciPoints = rows.any { it.points != null },
                    valueHeader = stringResource(R.string.results_col_time),
                    isFemale = CxPresentation.isFemaleCategory(category.category),
                    linkEntities = false,
                )
                // Bonificaciones X2O: tabla propia bajo la clasificación, solo con las concedidas.
                val bonusRows = remember(rows, locale, teamMatcher, bySelection) {
                    CxPresentation.bonusRows(rows, locale, teamMatcher).let { if (bySelection) CxPresentation.withSelections(it, english) else it }
                }
                if (bonusRows.isNotEmpty()) {
                    Spacer(Modifier.height(20.dp))
                    Text(
                        stringResource(R.string.cx_bonuses),
                        style = CCText.S16,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.semantics { heading() },
                    )
                    Spacer(Modifier.height(8.dp))
                    ResultsClassificationTable(
                        bonusRows,
                        showTeam = bonusRows.any { it.teamName.isNotBlank() },
                        showUciPoints = false,
                        valueHeader = stringResource(R.string.results_col_bonus),
                        isFemale = CxPresentation.isFemaleCategory(category.category),
                        linkEntities = false,
                    )
                }
            }
        }
    }
}

/** Vídeos de la prueba en `columns` columnas (`AdaptiveLayoutPolicy.videoColumns`). */
@Composable
private fun CxVideosCard(videos: List<CxVideo>, columns: Int) {
    val context = LocalContext.current
    var offlineAlert by remember { mutableStateOf(false) }
    val playable = remember(videos) {
        videos.mapNotNull { video -> CxPresentation.youtubeVideoId(video.url)?.let { video to it } }
    }
    val onExternalLinkTap: (String) -> Unit = { url -> openBroadcastLink(context, url) { offlineAlert = true } }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        AdaptiveLayoutPolicy.rows(playable, columns).forEach { row ->
            if (row.spansAllColumns) {
                val (video, id) = row.items.first()
                CxVideoCard(video, id, onExternalLinkTap, Modifier.fillMaxWidth())
            } else {
                // Misma altura para las tarjetas de la fila, con el enlace de
                // YouTube al pie. Un vídeo suelto conserva el ancho de su
                // columna, a la izquierda.
                Row(
                    modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.Top,
                ) {
                    row.items.forEach { (video, id) ->
                        CxVideoCard(video, id, onExternalLinkTap, Modifier.weight(1f).fillMaxHeight())
                    }
                    repeat(columns - row.items.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
    if (offlineAlert) OfflineAccessDialog(OfflineAccessAlert.ExternalLinkOffline, onDismiss = { offlineAlert = false }, onEnableOffline = { offlineAlert = false })
}

@Composable
private fun CxVideoCard(video: CxVideo, youtubeId: String, onExternalLinkTap: (String) -> Unit, modifier: Modifier) {
    CCCard(modifier = modifier) {
        Column(Modifier.fillMaxHeight().padding(14.dp)) {
            Text(LocaleHolder.t(video.title, video.titleEn?.takeIf { it.isNotBlank() } ?: video.title), style = CCText.S16, fontWeight = FontWeight.SemiBold)
            // Emisor del vídeo, como en la web (`.cx-video-card__channel`).
            video.channel?.takeIf { it.isNotBlank() }?.let {
                Text(it, style = CCText.S13, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Spacer(Modifier.height(8.dp))
            AndroidView(
                factory = { context -> WebView(context).apply {
                    // Con WRAP_CONTENT el WebView adopta la altura del
                    // contenido y el iframe al 100 % queda a 0 px.
                    layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    webChromeClient = WebChromeClient()
                    loadDataWithBaseURL("https://calendariociclismo.app", """
                        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
                        <style>html,body{margin:0;width:100%;height:100%;background:#000}iframe{width:100%;height:100%;border:0}</style>
                        </head><body><iframe src="https://www.youtube-nocookie.com/embed/$youtubeId?playsinline=1"
                        title="YouTube" allow="accelerometer;autoplay;encrypted-media;gyroscope;picture-in-picture" allowfullscreen></iframe></body></html>
                    """.trimIndent(), "text/html", "UTF-8", null)
                } },
                modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f),
                onRelease = { it.destroy() },
            )
            // Solo ocupa alto en una fila de varias columnas (alto acotado).
            Spacer(Modifier.weight(1f))
            BroadcastRow(
                Broadcast(id = video.id, raceDayId = video.raceId, channel = "YouTube", url = video.url, showInRevive = true),
                isRevive = true,
                hasResults = true,
                onExternalLinkTap = onExternalLinkTap,
                modifier = Modifier.padding(top = 8.dp),
            )
        }
    }
}

/** Fila de estado de publicación de una clasificación CX, idéntica a
 *  `ResultsPublicationStatus` de carretera: etiqueta en negrita y
 *  Oficial/Provisional en secundario. */
@Composable
internal fun CxPublicationStatus(label: String, official: Boolean, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(label, style = CCText.S14, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
        Text(if (official) LocaleHolder.t("Oficial", "Official") else LocaleHolder.t("Provisional", "Provisional"),
            style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.weight(1f))
    }
}

/** Chip de notificaciones por carrera de ciclocross. Estilo idéntico a
 *  `AssetChip` y a `RaceNotificationChip` de carretera. Independiente del modo
 *  de carretera: seguir una carrera CX no altera el modo ni los filtros de
 *  carretera. El aviso se entrega solo con la categoría `cyclocross` activa en
 *  Ajustes y el seguimiento de esa carrera (paridad con las carreras de ruta). */
@Composable
private fun CxNotificationChip(isFollowing: Boolean, onClick: () -> Unit) {
    val haptic = rememberHaptics()
    AssetChip(
        icon = if (isFollowing) CCIcons.BellFilled else CCIcons.Bell,
        label = stringResource(R.string.race_notifications),
        onClick = {
            haptic(Haptics.Event.Selection)
            onClick()
        },
    )
}

// Solo categorías con horario verificado, por día y hora de salida: la que no
// lo tiene no se lista en Horarios ni en la columna lateral.
/**
 * Tiempo de la cabecera de Horarios: el día de la Elite masculina o, sin ella, el
 * último con mangas (`scripts/weather/weather-sync.mjs`, `js/cx-race.js`).
 */
private fun cxWeather(race: CxRace, categories: List<CxCategory>, weather: RaceWeather?): RaceWeatherDisplay? {
    if (race.isCancelled) return null
    val scheduled = categories.filter { it.startTimeUtc != null && !it.isCancelled }
    val day = scheduled.firstOrNull { it.category == "ME" }?.let { it.dateKey ?: race.dateKey }
        ?: scheduled.maxOfOrNull { it.dateKey ?: race.dateKey } ?: return null
    return RaceWeatherLogic.display(weather, day)
}

private fun cxScheduledCategories(race: CxRace, categories: List<CxCategory>): List<CxCategory> =
    categories.filter { it.startTimeUtc != null }
        .sortedWith(compareBy<CxCategory> { it.dateKey ?: race.dateKey }.thenBy { CyclocrossLogic.parseInstant(it.startTimeUtc) ?: java.time.Instant.MAX })

// Datos esenciales de la jornada junto a los resultados, como la tarjeta de
// carretera: en ciclocross, la hora de salida de cada categoría, con la
// seleccionada resaltada.
@Composable
private fun CxRaceDataCard(race: CxRace, scheduled: List<CxCategory>, activeCategory: String?) {
    val multiDate = race.categories.map { it.dateKey ?: race.dateKey }.distinct().size > 1
    SectionCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionTitle(LocaleHolder.t("Horarios", "Schedule"))
            for (category in scheduled) {
                val active = category.category == activeCategory
                val time = if (race.isCancelled || category.isCancelled) stringResource(R.string.cx_cancelled)
                    else (if (multiDate) DateFormatting.formatDateShort(category.dateKey ?: race.dateKey) + " · " else "") +
                        category.startTimeUtc?.let(DateFormatting::formatTimeLocal).orEmpty()
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(cxCategoryName(category.category), Modifier.weight(1f), style = CCText.S14,
                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (active) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(metaSeparated(time), inlineContent = metaSeparatorContent(), style = CCText.S14, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

/**
 * Sección Programa: Horarios, TV y Revive, y el mapa. En teléfono, en una
 * columna (Horarios, TV, Revive y mapa). En la maqueta ancha, el mapa ocupa
 * una columna y Horarios, TV y Revive la otra; sin mapa, Horarios a un lado y
 * TV y Revive al otro. Las emisoras van siempre en una sola columna.
 */
@Composable
private fun CxProgrammeLayout(
    detail: CxDetail,
    categories: List<CxCategory>,
    weather: RaceWeatherDisplay?,
    allowedGroups: Set<String>,
    showAllTV: Boolean,
    mapUrl: String?,
    wide: Boolean,
    sideColumnWidth: androidx.compose.ui.unit.Dp,
    paneSpacing: androidx.compose.ui.unit.Dp,
    onToggleTV: () -> Unit,
    focusTv: Boolean,
    onTvFocused: () -> Unit,
    onStartlist: (String) -> Unit,
    onResults: (String) -> Unit,
) {
    val race = detail.race
    val tvRequester = remember { androidx.compose.foundation.relocation.BringIntoViewRequester() }
    val context = LocalContext.current
    var offlineAlert by remember { mutableStateOf(false) }
    // Si ninguna categoría tiene horario verificado, Horarios no se muestra.
    val scheduled = cxScheduledCategories(race, categories)
    val media = CxPresentation.programmeMedia(detail, allowedGroups, showAllTV, cxClock())
    // Apertura de carretera: aviso sin conexión y apps nativas.
    val openLink: (String) -> Unit = { url -> openBroadcastLink(context, url) { offlineAlert = true } }
    val hasMedia = media.showsTV || media.revive.isNotEmpty()
    LaunchedEffect(focusTv, media.showsTV) {
        if (!focusTv || !media.showsTV) return@LaunchedEffect
        withFrameNanos { }
        tvRequester.bringIntoView()
        onTvFocused()
    }
    val schedule: @Composable () -> Unit = {
        if (scheduled.isNotEmpty()) CxScheduleCard(detail, scheduled, weather, onStartlist, onResults)
    }
    val mediaCards: @Composable () -> Unit = {
        if (media.showsTV) Box(Modifier.bringIntoViewRequester(tvRequester)) { CxTVCard(race, media, showAllTV, onToggleTV, openLink) }
        if (media.revive.isNotEmpty()) CxReviveCard(race, media.revive, openLink)
    }
    when {
        wide && mapUrl != null -> Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(paneSpacing),
            verticalAlignment = Alignment.Top,
        ) {
            Box(Modifier.weight(1f)) { CxMapPreview(url = mapUrl) }
            Column(Modifier.width(sideColumnWidth), verticalArrangement = Arrangement.spacedBy(12.dp)) { schedule(); mediaCards() }
        }
        wide && scheduled.isNotEmpty() && hasMedia -> Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(paneSpacing),
            verticalAlignment = Alignment.Top,
        ) {
            Box(Modifier.weight(0.60f)) { schedule() }
            Column(Modifier.weight(0.40f), verticalArrangement = Arrangement.spacedBy(12.dp)) { mediaCards() }
        }
        else -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            schedule()
            mediaCards()
            mapUrl?.let { CxMapPreview(url = it) }
        }
    }
    if (offlineAlert) OfflineAccessDialog(OfflineAccessAlert.ExternalLinkOffline, onDismiss = { offlineAlert = false }, onEnableOffline = { offlineAlert = false })
}

@Composable
private fun CxScheduleCard(detail: CxDetail, scheduled: List<CxCategory>, weather: RaceWeatherDisplay?, onStartlist: (String) -> Unit, onResults: (String) -> Unit) {
    val race = detail.race
    SectionCard {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)) { SectionTitle(LocaleHolder.t("Horarios", "Schedule")) }
                if (weather != null) WeatherInline(weather, CxPresentation.venue(race))
            }
            for ((index, category) in scheduled.withIndex()) {
                if (index > 0) HorizontalDivider()
                // Fila centrada verticalmente: hora (en negrita) y categoría
                // a la izquierda con su metadata debajo; dorsales y copa a
                // la derecha, centradas con el bloque.
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(if (race.isCancelled || category.isCancelled) stringResource(R.string.cx_cancelled)
                                else category.startTimeUtc?.let(DateFormatting::formatTimeLocal).orEmpty(), style = CCText.S16, fontWeight = FontWeight.Bold)
                            Text(cxCategoryName(category.category), style = CCText.S16)
                        }
                        if (race.categories.map { it.dateKey ?: race.dateKey }.distinct().size > 1) {
                            Text(DateFormatting.formatDateLongContent(category.dateKey ?: race.dateKey), style = CCText.S13, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (detail.startlist.any { it.category == category.category }) {
                            RaceGlyphAction(ImageVector.vectorResource(R.drawable.ic_startlist_bib), onClick = { onStartlist(category.category) }, contentDescription = stringResource(R.string.cx_startlist), boxSize = 28.dp, glyphSize = 20.dp)
                        }
                        // Copa solo-icono de las cards de Hoy en lugar del botón de texto.
                        if (category.category in CxPresentation.resultCategories(detail)) {
                            ResultsTrophyAction(onClick = { onResults(category.category) }, contentDescription = stringResource(R.string.cx_results), boxSize = 28.dp, glyphSize = 20.dp)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Televisión de la ficha CX con el panel de la jornada de carretera
 * (`BroadcastSection`): cabecera con la acción regional «Todas» / «Mi región»
 * solo con filas de otras regiones, y filas a sangre separadas por filete, sin
 * huecos añadidos entre ellas. Dividida por categorías: emisiones comunes (sin
 * categoría) sin encabezado y un bloque por categoría en directo, en el orden
 * ME, WE, MU, WU, MJ, WJ. Estado de TV como en la jornada de carretera: «Sin confirmar»
 * junto al título y, sin filas de emisión, el estado en texto atenuado.
 */
@Composable
private fun CxTVCard(race: CxRace, media: app.calendariociclismo.android.util.CxMediaSelection, showAllTV: Boolean, onToggleTV: () -> Unit, openLink: (String) -> Unit) {
    val statusText = when {
        media.showsLiveTV -> null
        media.tvStatus == "none" -> stringResource(R.string.stage_broadcast_none)
        media.tvStatus == "unavailable_es" -> stringResource(R.string.tv_badge_no_tv_spain)
        media.tvStatus == "pending" -> stringResource(R.string.tv_badge_pending)
        else -> null
    }
    StagePanel {
        PanelHeader(
            title = stringResource(R.string.cx_tv),
            titleExtra = {
                if (media.tvStatus == "pending") TVBadge(tvStatus = "pending", broadcasts = emptyList())
            },
            actions = {
                if (media.hasHiddenTV) PanelTextAction(
                    label = stringResource(if (showAllTV) R.string.stage_broadcast_filter_region else R.string.stage_broadcast_filter_all),
                    onClick = onToggleTV,
                )
            },
        )
        if (media.tv.isEmpty() && media.hasHiddenTV && !showAllTV) ListItem(
            colors = ListItemDefaults.colors(containerColor = Color.Transparent),
            headlineContent = {
                Text(
                    text = stringResource(R.string.stage_broadcast_no_region),
                    style = CCText.S14,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            },
        )
        if (statusText != null) ListItem(
            colors = ListItemDefaults.colors(containerColor = Color.Transparent),
            headlineContent = {
                Text(
                    text = statusText,
                    style = CCText.S14,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            },
        )
        media.tv.forEachIndexed { groupIndex, group ->
            if (groupIndex > 0) PanelDivider()
            group.category?.let {
                Text(
                    cxCategoryName(it),
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                )
                PanelDivider()
            }
            group.rows.forEachIndexed { index, tv ->
                if (index > 0) PanelDivider()
                BroadcastRow(
                    Broadcast(
                        id = tv.broadcast.id,
                        raceDayId = race.id,
                        channel = tv.broadcast.channel,
                        startTimeUtc = tv.broadcast.startTimeUtc,
                        url = tv.url,
                        note = tv.broadcast.note,
                        sortOrder = tv.broadcast.sortOrder,
                        showInRevive = tv.broadcast.showInRevive,
                        country = tv.broadcast.country,
                    ),
                    showsRegion = showAllTV,
                    onExternalLinkTap = openLink,
                )
            }
        }
    }
}

@Composable
private fun CxReviveCard(race: CxRace, revive: List<app.calendariociclismo.android.util.CxReplayLink>, openLink: (String) -> Unit) {
    StagePanel {
        PanelHeader(title = stringResource(R.string.cx_revive))
        // Un encabezado por categoría, como en TV y streaming; las filas
        // comunes van delante sin encabezado.
        revive.forEachIndexed { index, link ->
            if (index > 0) PanelDivider()
            val code = link.category
            if (code != null && (index == 0 || revive[index - 1].category != code)) {
                Text(
                    cxCategoryName(code),
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                )
                PanelDivider()
            }
            BroadcastRow(
                Broadcast(id = link.url, raceDayId = race.id, channel = link.title, url = link.url, sortOrder = link.sortOrder, showInRevive = true),
                isRevive = true,
                hasResults = true,
                onExternalLinkTap = openLink,
            )
        }
    }
}

/** Ancho a partir del cual la tabla de dorsales separa la columna Equipo. */
private val CxStartlistTeamColumnMinWidth = 480.dp

/** Columna del dorsal: cabe un dorsal de cuatro cifras (la de posición mide 32 dp). */
private val CxStartlistBibWidth = 44.dp

/**
 * Dorsales de una categoría con la superficie de tabla de Resultados:
 * Dorsal, Corredor y Equipo (franjas y nombre). En anchos estrechos el
 * equipo pasa a subtítulo bajo el corredor; sin equipo en ninguna fila no
 * hay columna de equipo. Con `selectionEnglish` (Mundiales y Continentales)
 * el equipo es la selección del país del corredor, sin franjas.
 */
@Composable
private fun CxStartlistTable(riders: List<CxStartlistRider>, teams: List<CxTeam>, selectionEnglish: Boolean? = null) {
    val byId = remember(teams) { teams.associateBy { it.id } }
    val selections = remember(riders, selectionEnglish) {
        selectionEnglish?.let { english -> riders.associate { it.id to TeamNames.selectionName(it.countryCode, english) } }
    }
    val hasTeam = if (selections != null) selections.values.any { it != null } else riders.any { it.teamId != null && it.teamId in byId }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val teamColumn = hasTeam && maxWidth >= CxStartlistTeamColumnMinWidth
        ResultsTableSurface {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.HeaderVerticalPadding),
                horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ResultsHeaderCell(stringResource(R.string.start_order_col_bib), Modifier.width(CxStartlistBibWidth), align = TextAlign.Center)
                ResultsHeaderCell(stringResource(CxPresentation.riderHeader(riders.firstOrNull()?.category)), Modifier.weight(1f))
                if (teamColumn) ResultsHeaderCell(stringResource(R.string.results_col_team), Modifier.weight(1f))
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            riders.forEachIndexed { index, rider ->
                if (selections != null) CxStartlistRow(rider, selections[rider.id], null, teamColumn)
                else {
                    val cxTeam = rider.teamId?.let(byId::get)
                    CxStartlistRow(rider, cxTeam?.name, cxTeam?.roadTeam, teamColumn)
                }
                if (index < riders.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            }
        }
    }
}

@Composable
private fun CxStartlistRow(rider: CxStartlistRider, teamName: String?, team: Team?, teamColumn: Boolean) {
    val teamLabel: @Composable () -> Unit = {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            team?.let { TeamColorBands(it) }
            Text(teamName.orEmpty(), style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
    // El equipo va en una segunda línea bajo el corredor.
    val twoLines = !teamColumn && !teamName.isNullOrEmpty()
    Row(
        Modifier.fillMaxWidth().heightIn(min = ResultsTableMetrics.minHeight(twoLines))
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.verticalPadding(twoLines)),
        horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            rider.bib.orEmpty(),
            Modifier.width(CxStartlistBibWidth),
            style = CCText.S14.copy(fontFeatureSettings = "tnum"),
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
            maxLines = 1,
        )
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                if (!rider.countryCode.isNullOrEmpty()) CountryFlag(rider.countryCode, height = 13.dp)
                RiderNameText("${rider.firstName} ${rider.lastName}", style = CCText.S14, fontWeight = FontWeight.SemiBold)
            }
            if (!teamColumn && teamName != null) teamLabel()
        }
        if (teamColumn) Box(Modifier.weight(1f)) { if (teamName != null) teamLabel() }
    }
}


/** Aviso en inglés para una carrera o un torneo solo nacional. */
@Composable
internal fun CxSpanishAudienceNotice(onBack: (() -> Unit)?, modifier: Modifier = Modifier) {
    Column(
        modifier.fillMaxWidth().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(CxPresentation.SPANISH_AUDIENCE_TITLE, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
        Text(
            CxPresentation.SPANISH_AUDIENCE_NOTICE,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        if (onBack != null) TextButton(onClick = onBack) { Text("Back") }
    }
}

package app.calendariociclismo.android.ui.startorder

import app.calendariociclismo.android.ui.components.RiderNameText
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.teams.riderLink
import app.calendariociclismo.android.ui.teams.riderNameLink
import app.calendariociclismo.android.ui.teams.riderRowLink
import app.calendariociclismo.android.ui.teams.rowTeamLink
import app.calendariociclismo.android.ui.teams.splitRowLinks
import app.calendariociclismo.android.ui.teams.teamLink
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import app.calendariociclismo.android.ui.components.RouteLoadingView
import android.os.Bundle
import android.widget.Toast
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material.icons.outlined.Search
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import app.calendariociclismo.android.util.StartlistPdfExporter
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.results.ResultsHeaderCell
import app.calendariociclismo.android.ui.results.ResultsStageSelector
import app.calendariociclismo.android.ui.results.ResultsTableMetrics
import app.calendariociclismo.android.ui.results.ResultsTableSurface
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.neutralFill
import androidx.navigation.NavController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.StartOrderData
import app.calendariociclismo.android.data.model.StartOrderEntry
import app.calendariociclismo.android.data.model.StartOrderRaceDay
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.DetailTopBar
import app.calendariociclismo.android.ui.components.ResultTeamMark
import app.calendariociclismo.android.ui.components.ResultTeamMarkSize
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.results.ResultsStageContextCard
import app.calendariociclismo.android.ui.stage.OfflineAccessAlert
import app.calendariociclismo.android.ui.stage.OfflineAccessDialog
import app.calendariociclismo.android.ui.stage.StageData
import app.calendariociclismo.android.ui.stage.StageHeader
import app.calendariociclismo.android.ui.stage.StageHeaderContext
import app.calendariociclismo.android.ui.stage.StageInfoHeaderCard
import app.calendariociclismo.android.ui.stage.loadStageHeaderData
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamNames
import app.calendariociclismo.android.util.UciResultsLogic
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import app.calendariociclismo.android.ui.theme.accentText

private sealed class StartOrderState {
    object Loading : StartOrderState()
    /** [stage]: datos de la jornada para su cabecera; `null` si no cargan. */
    data class Ready(val data: StartOrderData, val stage: StageData?) : StartOrderState()
    data class Error(val message: String) : StartOrderState()
    object Empty : StartOrderState()
}

private enum class StartOrderFilter { ALL, TT, GC }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StartOrderScreen(
    raceDayId: String,
    navController: NavController,
) {
    val app = rememberApp()
    var state by remember { mutableStateOf<StartOrderState>(StartOrderState.Loading) }
    var filter by remember { mutableStateOf(StartOrderFilter.ALL) }
    // Búsqueda abierta desde la fila superior: sustituye a los filtros mientras dura.
    var searchOpen by rememberSaveable { mutableStateOf(false) }
    var searchQuery by rememberSaveable { mutableStateOf("") }
    var isRefreshing by remember { mutableStateOf(false) }
    var offlineAlert by remember { mutableStateOf<OfflineAccessAlert?>(null) }
    val scope = rememberCoroutineScope()
    val unknownError = stringResource(R.string.startlist_error_unknown)
    val context = LocalContext.current
    var isExportingPdf by remember { mutableStateOf(false) }
    val pdfErrorMessage = stringResource(R.string.startlist_pdf_error)
    // PDF generado con el mismo código que la web (StartlistPdfExporter).
    fun exportPdf() {
        if (isExportingPdf) return
        isExportingPdf = true
        scope.launch {
            val english = LocaleHolder.current.language == "en"
            runCatching { StartlistPdfExporter.exportStartOrder(context, raceDayId, english) }
                .onSuccess { file ->
                    StartlistPdfExporter.open(context, file)
                    app.analytics.logEvent("start_order_pdf", Bundle().apply { putString("race_day_id", raceDayId) })
                }
                .onFailure { Toast.makeText(context, pdfErrorMessage, Toast.LENGTH_LONG).show() }
            isExportingPdf = false
        }
    }

    suspend fun load() {
        coroutineScope {
            // La cabecera es la de la jornada, con sus mismos datos: sale a la
            // vez que el orden de salida y, si la jornada no está en Room, con
            // la carrera que trae este.
            val header = async { loadStageHeaderData(app, raceDayId, raceId = null) }
            runCatching { app.repository.loadStartOrderData(raceDayId) }
                .onSuccess { data ->
                    state = if (data == null) {
                        header.cancel()
                        StartOrderState.Empty
                    } else {
                        val stage = header.await()
                            ?: data.raceDay.raceId?.let { loadStageHeaderData(app, raceDayId, it) }
                        StartOrderState.Ready(data, stage)
                    }
                }
                .onFailure { error ->
                    header.cancel()
                    state = StartOrderState.Error(error.message ?: unknownError)
                }
        }
    }

    LaunchedEffect(raceDayId) { load() }

    LaunchedEffect(state) {
        val ready = state as? StartOrderState.Ready ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "start_order",
            Bundle().apply {
                putString("race_day_id", raceDayId)
                putString("race_name", ready.data.race?.name.orEmpty())
                (ready.stage?.raceDay ?: ready.data.fullRaceDay)?.let { putString("stage_name", it.stageLabel) }
            }
        )
    }

    val pullRefreshState = rememberPullToRefreshState()

    // Fila superior con la flecha y el título, como la barra de iOS; debajo,
    // la cabecera de la jornada (`StageHeader`), la misma que en la jornada.
    Scaffold(
        topBar = {
            DetailTopBar(
                onBack = { navController.popBackStack() },
                title = LocaleHolder.t("Orden de salida", "Start order"),
                modifier = Modifier.statusBarsPadding(),
            ) {
                if (state is StartOrderState.Ready) {
                    IconButton(onClick = {
                        searchOpen = !searchOpen
                        if (!searchOpen) searchQuery = ""
                    }) {
                        Icon(
                            imageVector = CCIcons.Search,
                            contentDescription = stringResource(R.string.start_order_search),
                        )
                    }
                    IconButton(onClick = ::exportPdf, enabled = !isExportingPdf) {
                        if (isExportingPdf) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(
                                imageVector = CCIcons.FileDown,
                                contentDescription = stringResource(R.string.startlist_download_pdf),
                            )
                        }
                    }
                }
            }
        },
    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding)) {
        val ready = state as? StartOrderState.Ready
        if (searchOpen && ready != null) {
            val isTtt = ready.data.raceDay.primaryType == "ttt"
            StartOrderSearchField(
                query = searchQuery,
                onQueryChange = { searchQuery = it },
                hint = stringResource(
                    when {
                        isTtt -> R.string.start_order_search_hint_team
                        ready.data.race?.isFemale == true -> R.string.start_order_search_hint_female
                        else -> R.string.start_order_search_hint
                    }
                ),
                onClose = {
                    searchOpen = false
                    searchQuery = ""
                },
            )
        }
        Box(modifier = Modifier.fillMaxWidth().weight(1f)) {
            when (val current = state) {
                is StartOrderState.Loading -> RouteLoadingView(
                    message = stringResource(R.string.loading),
                    title = LocaleHolder.t("Orden de salida", "Start order"),
                )
                is StartOrderState.Error -> Text(
                    current.message,
                    modifier = Modifier.align(Alignment.Center).padding(24.dp),
                    color = MaterialTheme.colorScheme.error,
                )
                is StartOrderState.Empty -> Text(
                    stringResource(R.string.start_order_empty),
                    modifier = Modifier.align(Alignment.Center).padding(24.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                is StartOrderState.Ready -> {
                    PullToRefreshBox(
                        isRefreshing = isRefreshing,
                        onRefresh = { isRefreshing = true },
                        state = pullRefreshState,
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        LaunchedEffect(isRefreshing) {
                            if (isRefreshing) {
                                delay(300)
                                load()
                                isRefreshing = false
                            }
                        }
                        StartOrderContent(
                            data = current.data,
                            stage = current.stage,
                            navController = navController,
                            filter = filter,
                            onFilterChange = { filter = it },
                            searchQuery = searchQuery.takeIf { searchOpen },
                            onOfflineAlert = { offlineAlert = it },
                            onProfileTap = { navController.navigate(Routes.elevationProfile(it)) },
                        )
                    }
                }
            }
        }
        }
    }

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

@Composable
private fun StartOrderContent(
    data: StartOrderData,
    stage: StageData?,
    navController: NavController,
    filter: StartOrderFilter,
    onFilterChange: (StartOrderFilter) -> Unit,
    searchQuery: String?,
    onOfflineAlert: (OfflineAccessAlert) -> Unit,
    onProfileTap: (String) -> Unit,
) {
    val raceDay = data.raceDay
    // CRE (contrarreloj por equipos): salen equipos, no corredores. La vista
    // muestra solo Salida + Equipo (sin dorsal, sin bandera, sin corredor) y
    // sin los filtros TT/GC (que se basan en dorsales de corredor).
    val isTtt = raceDay.primaryType == "ttt"
    val ttSet = raceDay.startOrderTtDorsals?.toSet().orEmpty()
    val gcSet = raceDay.startOrderGcDorsals?.toSet().orEmpty()
    val hasTt = !isTtt && ttSet.isNotEmpty()
    val hasGc = !isTtt && gcSet.isNotEmpty()
    val hasAnyFilter = hasTt || hasGc

    val english = LocaleHolder.shouldShowEnglishContent
    // Texto plegado de cada fila (corredor, equipo y su nombre traducido).
    val searchKeys = remember(data, english) { mutableMapOf<String, String>() }
    val searchMatch = searchQuery?.let { query ->
        StartOrderSearch.matcher(query) { entry ->
            searchKeys.getOrPut(entry.id) {
                val team = entry.teamName.orEmpty()
                val localized = if (team.isEmpty()) "" else
                    TeamNames.localizedName(team, UciResultsLogic.findMatchingTeam(team, data.teams), english)
                StartOrderSearch.key(listOf(entry.riderName.orEmpty(), team, localized))
            }
        }
    }
    val filtered = when {
        searchMatch != null -> data.entries.filter(searchMatch)
        filter == StartOrderFilter.TT -> data.entries.filter { it.dorsal in ttSet }
        filter == StartOrderFilter.GC -> data.entries.filter { it.dorsal in gcSet }
        else -> data.entries
    }
    val isSearching = searchQuery != null

    val userTz = TimeZone.getDefault()
    val raceTzId = raceDay.timezone
    val raceTz = raceTzId?.let { runCatching { TimeZone.getTimeZone(it) }.getOrNull() }
    val shouldConvert = raceTz != null && raceTz.id != userTz.id && data.entries.isNotEmpty() && run {
        val probe = raceLocalInstant(raceDay.effectiveDate, data.entries.first().startTime, raceTz)
        probe != null && formatTime(probe, raceTz, true) != formatTime(probe, userTz, true)
    }
    // Segundos solo si alguna salida no cae en minuto exacto (salidas cada
    // 30 s); si no, «16:17». Como la web, iOS y el PDF.
    val withSeconds = data.entries.any { it.startTime.split(":").getOrNull(2)?.let { s -> s != "00" } == true }
    // Columna Salida a la medida exacta de la hora («16:17», «16:17:30», con el
    // aviso de día «+1d» si lo hay) o del rótulo si es más ancho: el hueco hasta
    // el dorsal es el mismo que del dorsal al corredor.
    val hasDayShift = shouldConvert && data.entries.any {
        convertedTime(raceDay.effectiveDate, it.startTime, raceTz!!, userTz, withSeconds).second != null
    }
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val timeLabel = stringResource(R.string.start_order_col_time)
    val timeWidth = with(density) {
        val time = measurer.measure(if (withSeconds) "00:00:00" else "00:00", TabularS14Bold, maxLines = 1).size.width.toDp()
        val shift = if (hasDayShift) {
            measurer.measure("+1d", CCText.S12.copy(fontWeight = FontWeight.SemiBold), maxLines = 1).size.width.toDp() + 6.dp + 3.dp
        } else 0.dp
        val header = measurer.measure(timeLabel, CCText.S12.copy(fontWeight = FontWeight.Bold), maxLines = 1).size.width.toDp()
        maxOf(time + shift, header) + 1.dp
    }

    val tableContent: @Composable ColumnScope.() -> Unit = {
        if (hasAnyFilter && !isSearching) {
            StartOrderFilterBar(
                filter = filter, onFilterChange = onFilterChange,
                hasTt = hasTt, hasGc = hasGc,
            )
        }
        if (shouldConvert) {
            StartOrderTimezoneNote(
                userTz = userTz,
                raceTz = raceTz!!,
                rdDate = raceDay.effectiveDate,
                locationLabel = headerLocationLabel(raceDay, raceTzId),
            )
        }
        // Misma presentación que las clasificaciones: superficie, cabecera
        // gris y filas separadas por filete fino.
        ResultsTableSurface {
            StartOrderTableHeader(isTtt = isTtt, isFemale = data.race?.isFemale == true, timeWidth = timeWidth)
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            val rowLocationLabel = headerLocationLabel(raceDay, raceTzId)
            filtered.forEachIndexed { index, entry ->
                StartOrderRow(
                    entry = entry,
                    rdDate = raceDay.effectiveDate,
                    userTz = userTz,
                    raceTz = raceTz.takeIf { shouldConvert },
                    isTtt = isTtt,
                    locationLabel = rowLocationLabel,
                    teams = data.teams,
                    withSeconds = withSeconds,
                    timeWidth = timeWidth,
                    jersey = entry.riderId?.let { data.jerseys[it] },
                    globalRiderId = entry.riderId?.let { data.globalRiderIds[it] },
                )
                if (index < filtered.lastIndex) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        }
        if (isSearching && filtered.isEmpty()) {
            Text(
                stringResource(
                    when {
                        isTtt -> R.string.start_order_search_empty_team
                        data.race?.isFemale == true -> R.string.start_order_search_empty_female
                        else -> R.string.start_order_search_empty
                    }
                ),
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                style = CCText.S14,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
    }
    // Jornada y carrera de la cabecera; sin sus datos, los del orden de salida.
    val contextDay = stage?.raceDay ?: data.fullRaceDay
    val contextRace = stage?.race ?: data.race
    val hasStageContext = contextDay?.let {
        it.hasElevationProfile || it.distanceKm != null || it.elevationProfile?.elevationGain != null
            || it.neutralStartTimeUtc != null || it.averageSpeedKmh != null
            || it.hasValidTimeLimit
    } == true && contextRace != null
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    // Cada cambio de la búsqueda lleva la tabla filtrada (segundo elemento) a la vista.
    val listState = rememberLazyListState()
    LaunchedEffect(searchQuery) {
        if (!searchQuery.isNullOrBlank()) listState.scrollToItem(1)
    }

    BoxWithConstraints(
        modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background),
    ) {
        val wide = AdaptiveLayoutPolicy.usesContextColumn(maxWidth.value, adaptiveInfo) && hasStageContext
        val contextColumnWidth = AdaptiveLayoutPolicy.contextColumnDp(maxWidth.value).dp
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            state = listState,
            // Margen de la jornada: la cabecera ocupa el mismo ancho.
            contentPadding = PaddingValues(start = CCLayout.PageSide, end = CCLayout.PageSide, top = CCLayout.PageTop, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            item {
                // Cabecera de la jornada: mismos datos y tira de documentación,
                // sin el acceso al orden de salida y con el de vuelta a la
                // jornada.
                if (stage != null) {
                    StageHeader(
                        data = stage,
                        navController = navController,
                        onOfflineAlert = onOfflineAlert,
                        headerContext = StageHeaderContext.START_ORDER,
                    )
                } else if (contextDay != null) {
                    StageInfoHeaderCard(raceDay = contextDay, race = contextRace, onBack = null)
                }
            }
            item {
                if (wide) {
                    val wideDay = requireNotNull(contextDay)
                    val wideRace = requireNotNull(contextRace)
                    Row(horizontalArrangement = Arrangement.spacedBy(adaptiveInfo.paneSpacing)) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                            content = tableContent,
                        )
                        Box(Modifier.width(contextColumnWidth)) {
                            ResultsStageContextCard(
                                raceDay = wideDay,
                                race = wideRace,
                            ) { onProfileTap(wideDay.id) }
                        }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        tableContent()
                        if (contextDay != null && contextRace != null && hasStageContext) {
                            ResultsStageContextCard(
                                raceDay = contextDay,
                                race = contextRace,
                            ) { onProfileTap(contextDay.id) }
                        }
                    }
                }
            }
        }
    }
}

// La cabecera es `StageHeader` (ui/stage), la de la jornada, con el contexto
// `StageHeaderContext.START_ORDER`.

/**
 * Búsqueda con la regla de la web (js/orden-salida-busqueda.js) e iOS: con
 * cifras, dorsales que empiezan por ellas; con letras, cada palabra tecleada
 * empieza una palabra del corredor o del equipo, sin acentos ni mayúsculas.
 */
private object StartOrderSearch {
    private val marks = Regex("\\p{Mn}+")
    private val separators = Regex("[^a-z0-9]+")
    private val replacements = listOf(
        "ß" to "ss", "æ" to "ae", "œ" to "oe", "þ" to "th", "đ" to "d", "ł" to "l", "ø" to "o",
        "ı" to "i", "ħ" to "h", "ŧ" to "t", "ŀ" to "l", "ð" to "d", "ŋ" to "n",
    )

    /** Plegado de `foldName` (js/name-fold.js). */
    fun fold(value: String): String {
        var text = value.lowercase(Locale.ROOT)
        for ((from, to) in replacements) text = text.replace(from, to)
        text = marks.replace(java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD), "")
        return separators.replace(text, " ").trim()
    }

    fun key(parts: List<String>): String = " " + fold(parts.joinToString(" "))

    /** Predicado de fila; null con la consulta vacía. */
    fun matcher(query: String, keyOf: (StartOrderEntry) -> String): ((StartOrderEntry) -> Boolean)? {
        val raw = query.trim()
        if (raw.isEmpty()) return null
        if (raw.all { it in '0'..'9' }) {
            val bib = raw.trimStart('0').ifEmpty { "0" }
            return { it.dorsal.toString().startsWith(bib) }
        }
        val words = fold(raw).split(' ').filter { it.isNotEmpty() }
        if (words.isEmpty()) return null
        return { entry ->
            val text = keyOf(entry)
            words.all { text.contains(" $it") }
        }
    }
}

/** Campo de búsqueda fijo bajo la fila superior, con la lupa y el cierre. */
@Composable
private fun StartOrderSearchField(
    query: String,
    onQueryChange: (String) -> Unit,
    hint: String,
    onClose: () -> Unit,
) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    OutlinedTextField(
        value = query,
        onValueChange = onQueryChange,
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .focusRequester(focus),
        textStyle = CCText.S16,
        placeholder = { Text(hint, style = CCText.S16) },
        leadingIcon = { Icon(CCIcons.Search, contentDescription = null) },
        trailingIcon = {
            IconButton(onClick = onClose) {
                Icon(CCIcons.Close, contentDescription = stringResource(R.string.start_order_search_close))
            }
        },
        singleLine = true,
        shape = RoundedCornerShape(CCRadius.Control),
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.None,
            autoCorrectEnabled = false,
            imeAction = ImeAction.Search,
        ),
    )
}

/**
 * Filtros Todos / Contrarrelojistas / General con la banda del selector de
 * etapas de Clasificaciones (`ResultsStageSelector`), como en la web.
 */
@Composable
private fun StartOrderFilterBar(
    filter: StartOrderFilter,
    onFilterChange: (StartOrderFilter) -> Unit,
    hasTt: Boolean,
    hasGc: Boolean,
) {
    val labels = mapOf(
        StartOrderFilter.ALL to stringResource(R.string.start_order_filter_all),
        StartOrderFilter.TT to stringResource(R.string.start_order_filter_tt),
        StartOrderFilter.GC to stringResource(R.string.start_order_filter_gc),
    )
    val filters = listOfNotNull(
        StartOrderFilter.ALL,
        StartOrderFilter.TT.takeIf { hasTt },
        StartOrderFilter.GC.takeIf { hasGc },
    )
    ResultsStageSelector(
        stageKeys = filters.map { it.name },
        activeKey = filter.name,
        isEn = LocaleHolder.shouldShowEnglishContent,
        labelForKey = { key -> labels.getValue(StartOrderFilter.valueOf(key)) },
        accessibilityLabelForKey = { key -> labels.getValue(StartOrderFilter.valueOf(key)) },
        onSelect = { key -> key?.let { onFilterChange(StartOrderFilter.valueOf(it)) } },
    )
}

@Composable
private fun StartOrderTimezoneNote(
    userTz: TimeZone,
    raceTz: TimeZone,
    rdDate: String?,
    locationLabel: String,
) {
    val refDate = rdDate?.let {
        runCatching {
            SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(it)
        }.getOrNull()
    } ?: Date()
    val userOffset = tzOffsetLabel(userTz, refDate)
    val raceOffset = tzOffsetLabel(raceTz, refDate)
    // Nota informativa en texto gris, sin caja (`.so-tz-note`).
    Text(
        stringResource(R.string.start_order_tz_note, userOffset, locationLabel, raceOffset),
        style = CCText.S12,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

private val DorsalColumnWidth = 36.dp
/** Hueco entre columnas (hora, dorsal, corredor): más que en las clasificaciones, igual en iOS. */
private val StartOrderColumnSpacing = 14.dp
private val TabularS14Bold get() = CCText.S14.copy(fontFeatureSettings = "tnum", fontWeight = FontWeight.Bold)

@Composable
private fun StartOrderTableHeader(isTtt: Boolean, isFemale: Boolean, timeWidth: Dp) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.HeaderVerticalPadding),
        horizontalArrangement = Arrangement.spacedBy(StartOrderColumnSpacing),
    ) {
        ResultsHeaderCell(stringResource(R.string.start_order_col_time), Modifier.width(timeWidth))
        if (isTtt) {
            // CRE: solo Salida + Equipo.
            ResultsHeaderCell(stringResource(R.string.start_order_col_team), Modifier.weight(1f))
        } else {
            ResultsHeaderCell(stringResource(R.string.start_order_col_bib), Modifier.width(DorsalColumnWidth), align = TextAlign.Center)
            ResultsHeaderCell(stringResource(if (isFemale) R.string.start_order_col_rider_female else R.string.start_order_col_rider), Modifier.weight(1f))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StartOrderRow(
    entry: StartOrderEntry,
    rdDate: String?,
    userTz: TimeZone,
    raceTz: TimeZone?,
    isTtt: Boolean,
    locationLabel: String,
    teams: List<app.calendariociclismo.android.data.model.Team>,
    withSeconds: Boolean,
    timeWidth: Dp,
    jersey: app.calendariociclismo.android.data.model.JerseyMark? = null,
    /** Ficha global del corredor (enlace a su ficha). */
    globalRiderId: String? = null,
) {
    val officialTime = formatStartTime(entry.startTime, withSeconds)
    val timeData = if (raceTz != null) {
        convertedTime(rdDate, entry.startTime, raceTz, userTz, withSeconds)
    } else {
        officialTime to null
    }
    val hasName = !entry.riderName.isNullOrEmpty()
    val hasTeam = !entry.teamName.isNullOrEmpty()

    // Solo es interactivo cuando se está convirtiendo a hora del usuario
    // (raceTz != null): si no, la hora mostrada YA es la oficial de la sede.
    // Al tocar, tooltip con la hora oficial original — paridad con iOS y con
    // el tooltip `title=` de la web.
    val tooltipState = rememberTooltipState(isPersistent = false)
    val scope = rememberCoroutineScope()
    val tooltipText = if (locationLabel.isEmpty()) {
        stringResource(R.string.start_order_tz_tooltip_no_loc, officialTime)
    } else {
        stringResource(R.string.start_order_tz_tooltip, officialTime, locationLabel)
    }

    // El padding VERTICAL se aplica DENTRO de la Column corredor (no en el
    // Row exterior) para que sea el mismo arriba y abajo respecto a los
    // dividers de la tabla. El Row padre sin padding vertical hace que hora
    // y dorsal se centren respecto a la altura real de la Column corredor.
    // En móvil la fila de un corredor abre al corredor entera y su equipo no
    // es un enlace aparte; en tableta, cada nombre es su enlace.
    val split = splitRowLinks()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 35.dp)
            .then(if (isTtt) Modifier else Modifier.riderRowLink(globalRiderId, split))
            .semantics(mergeDescendants = true) {}
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(StartOrderColumnSpacing),
    ) {
        val timeRow: @Composable () -> Unit = {
            Row(
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                timeData.second?.let {
                    Text(
                        it,
                        style = CCText.S12,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier
                            .clip(RoundedCornerShape(CCRadius.Control))
                            .background(neutralFill)
                            .padding(horizontal = 3.dp),
                    )
                }
                // Hora en negrita neutra con cifras tabulares, sin espaciado de letras.
                Text(
                    timeData.first,
                    style = TabularS14Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                )
            }
        }
        if (raceTz != null) {
            TooltipBox(
                positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
                tooltip = { PlainTooltip { Text(tooltipText) } },
                state = tooltipState,
                modifier = Modifier
                    .width(timeWidth)
                    .clickable { scope.launch { tooltipState.show() } },
            ) {
                timeRow()
            }
        } else {
            Box(modifier = Modifier.width(timeWidth)) { timeRow() }
        }
        if (isTtt) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .padding(vertical = ResultsTableMetrics.RowVerticalPadding),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                // El casado usa el nombre de la vista; solo el texto visible se traduce.
                val matchedTeam = UciResultsLogic.findMatchingTeam(entry.teamName, teams)
                matchedTeam?.let { ResultTeamMark(it, height = ResultTeamMarkSize.Regular) }
                Text(
                    if (hasTeam) {
                        TeamNames.localizedName(entry.teamName!!, matchedTeam, LocaleHolder.shouldShowEnglishContent)
                    } else "-",
                    modifier = Modifier.teamLink(matchedTeam?.id),
                    style = CCText.S14,
                    fontWeight = FontWeight.Medium,
                    color = if (hasTeam) MaterialTheme.colorScheme.onSurface
                            else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        } else {
            // Dorsal en recuadro gris (radio de control), como en inscritos; el
            // recuadro ocupa la columna, sin márgenes que descuadren los huecos.
            Text(
                entry.dorsal.toString(),
                style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier
                    .width(DorsalColumnWidth)
                    .clip(RoundedCornerShape(CCRadius.Control))
                    .background(neutralFill)
                    .padding(vertical = 1.dp),
            )
            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(vertical = ResultsTableMetrics.RowVerticalPadding),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    entry.countryCode?.takeIf { it.isNotEmpty() }?.let {
                        CountryFlag(countryCode = it, height = 13.dp)
                    }
                    RiderNameText(
                        if (hasName) entry.riderName!! else "-",
                        style = CCText.S14,
                        fontWeight = FontWeight.Medium,
                        color = if (hasName) MaterialTheme.colorScheme.onSurface
                                else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f, fill = false).riderNameLink(globalRiderId, split),
                    )
                    jersey?.let { app.calendariociclismo.android.ui.components.JerseyIcon(it) }
                }
                entry.teamName?.takeIf { it.isNotEmpty() }?.let {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        val matchedTeam = UciResultsLogic.findMatchingTeam(it, teams)
                        matchedTeam?.let { team -> ResultTeamMark(team, height = ResultTeamMarkSize.Compact) }
                        Text(
                            TeamNames.localizedName(it, matchedTeam, LocaleHolder.shouldShowEnglishContent),
                            modifier = Modifier.rowTeamLink(matchedTeam?.id, split),
                            style = CCText.S12,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

// MARK: - Helpers

private fun raceLocalInstant(date: String?, time: String?, tz: TimeZone): Date? {
    if (date.isNullOrEmpty() || time.isNullOrEmpty()) return null
    val dateParts = runCatching { date.split("-").map { it.toInt() } }.getOrNull()?.takeIf { it.size == 3 }
        ?: return null
    val tParts = runCatching { time.split(":").map { it.toInt() } }.getOrNull() ?: return null
    val cal = Calendar.getInstance(tz)
    cal.set(dateParts[0], dateParts[1] - 1, dateParts[2], tParts[0], tParts.getOrElse(1) { 0 }, tParts.getOrElse(2) { 0 })
    cal.set(Calendar.MILLISECOND, 0)
    return cal.time
}

/** «HH:MM[:SS]» de la base → «HH:MM», o «HH:MM:SS» con `withSeconds`. */
private fun formatStartTime(raw: String, withSeconds: Boolean): String {
    val parts = raw.split(":")
    if (parts.size < 2) return raw
    val hhmm = "${parts[0].padStart(2, '0')}:${parts[1]}"
    return if (withSeconds) "$hhmm:${parts.getOrElse(2) { "00" }}" else hhmm
}

private fun formatTime(date: Date, tz: TimeZone, withSeconds: Boolean): String {
    val f = SimpleDateFormat(if (withSeconds) "HH:mm:ss" else "HH:mm", Locale.US)
    f.timeZone = tz
    return f.format(date)
}

private fun convertedTime(
    rdDate: String?, raceTime: String, raceTz: TimeZone, userTz: TimeZone, withSeconds: Boolean,
): Pair<String, String?> {
    val instant = raceLocalInstant(rdDate, raceTime, raceTz) ?: return formatStartTime(raceTime, withSeconds) to null
    val userStr = formatTime(instant, userTz, withSeconds)
    val calUser = Calendar.getInstance(userTz).apply { time = instant }
    val userKey = "%04d-%02d-%02d".format(
        calUser.get(Calendar.YEAR),
        calUser.get(Calendar.MONTH) + 1,
        calUser.get(Calendar.DAY_OF_MONTH)
    )
    val shift = if (rdDate != null && userKey != rdDate) {
        val baseFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = userTz }
        val d1 = baseFmt.parse(rdDate)
        val d2 = baseFmt.parse(userKey)
        if (d1 != null && d2 != null) {
            val diff = ((d2.time - d1.time) / (24L * 3600 * 1000)).toInt()
            (if (diff > 0) "+" else "") + diff + "d"
        } else null
    } else null
    return userStr to shift
}

private fun tzOffsetLabel(tz: TimeZone, atDate: Date): String {
    val secs = tz.getOffset(atDate.time) / 1000
    val sign = if (secs >= 0) "+" else "-"
    val absMin = kotlin.math.abs(secs) / 60
    val h = absMin / 60
    val m = absMin % 60
    return if (m == 0) "GMT$sign$h" else "GMT$sign$h:%02d".format(m)
}

private fun headerLocationLabel(rd: StartOrderRaceDay, raceTzId: String?): String {
    val isEn = LocaleHolder.shouldShowEnglishContent
    val loc = if (isEn) rd.startLocationEn ?: rd.startLocation else rd.startLocation
    if (!loc.isNullOrEmpty()) return loc
    return raceTzId?.substringAfterLast('/')?.replace('_', ' ') ?: ""
}

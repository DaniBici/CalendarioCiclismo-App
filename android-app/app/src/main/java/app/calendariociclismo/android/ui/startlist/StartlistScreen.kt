package app.calendariociclismo.android.ui.startlist

import app.calendariociclismo.android.data.model.JerseyMark
import app.calendariociclismo.android.ui.components.JerseyIcon
import androidx.compose.foundation.layout.Box
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.layout.Layout
import app.calendariociclismo.android.ui.components.RiderNameText
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.teams.riderLink
import app.calendariociclismo.android.ui.teams.teamLink
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import app.calendariociclismo.android.ui.components.MetaText
import android.widget.Toast
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.runtime.rememberCoroutineScope
import app.calendariociclismo.android.util.StartlistPdfExporter
import kotlinx.coroutines.launch
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.RaceLogo
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.material.icons.outlined.Info
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import app.calendariociclismo.android.ui.theme.scaledByFont
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.neutralFill
import androidx.navigation.NavController
import app.calendariociclismo.android.CalendarioCiclismoApp
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.*
import android.os.Bundle
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamNames
import app.calendariociclismo.android.util.UciResultsLogic
import kotlinx.coroutines.delay
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import app.calendariociclismo.android.ui.components.RaceCompetitionIdentity
import app.calendariociclismo.android.ui.components.DetailTopBar
import app.calendariociclismo.android.ui.components.appendMetaSeparator
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.race.RaceDocumentationChips
import app.calendariociclismo.android.ui.race.RaceSummaryLine
import app.calendariociclismo.android.ui.stage.OfflineAccessAlert
import app.calendariociclismo.android.ui.stage.OfflineAccessDialog
import app.calendariociclismo.android.ui.stage.StageData
import app.calendariociclismo.android.ui.stage.StageHeader
import app.calendariociclismo.android.ui.stage.StageHeaderContext
import app.calendariociclismo.android.ui.stage.loadStageHeaderData
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.RaceLogic

sealed class StartlistState {
    object Loading : StartlistState()
    data class Ready(val data: StartlistData) : StartlistState()
    data class Error(val message: String) : StartlistState()
}

@Composable
fun StartlistScreen(
    raceId: String,
    navController: NavController,
    app: CalendarioCiclismoApp,
    context: Context,
    /**
     * Abierta al tocar una prueba sin ficha propia (sin jornadas publicadas):
     * sin enlaces a la carrera ni a sus jornadas (corredores y equipos sí
     * enlazan a sus fichas, decisión de Dani 2026-12-20). Lo mismo si al
     * cargar resulta no tener jornadas, venga de donde venga.
     */
    fromPlaceholder: Boolean = false,
) {
    var state by remember { mutableStateOf<StartlistState>(StartlistState.Loading) }
    var isRefreshing by remember { mutableStateOf(false) }

    // Cabecera: la de Competición en las vueltas por etapas y la de su
    // jornada en las pruebas de un día, como la web.
    var raceDays by remember { mutableStateOf<List<EnrichedRaceDay>>(emptyList()) }
    var stageHeader by remember { mutableStateOf<StageData?>(null) }
    var isHeaderLoaded by remember { mutableStateOf(false) }
    // Null mientras no se sabe (sin red ni caché).
    var hasRacePage by remember { mutableStateOf<Boolean?>(null) }
    var offlineAlert by remember { mutableStateOf<OfflineAccessAlert?>(null) }

    val unknownErrorFallback = stringResource(R.string.startlist_error_unknown)
    suspend fun loadHeader() {
        val cached = runCatching { app.repository.cachedRaceComplete(raceId) }.getOrNull()
        val complete = if (cached != null && app.repository.raceSnapshotIsFresh(raceId)) cached
            else runCatching { app.repository.refreshRaceComplete(raceId) }.getOrNull() ?: cached
        raceDays = complete?.second.orEmpty()
        hasRacePage = complete?.let { raceDays.any { !it.raceDay.isRestDay } }
        if (!fromPlaceholder && complete?.first?.isOneDay == true) {
            stageHeader = raceDays.firstOrNull { !it.raceDay.isRestDay }
                ?.let { day -> loadStageHeaderData(app, day.id, raceId) }
        }
        isHeaderLoaded = true
    }

    suspend fun loadStartlistData() = coroutineScope {
        val header = async { loadHeader() }
        runCatching { app.repository.loadStartlistData(raceId) }
            .onSuccess { data -> state = StartlistState.Ready(data) }
            .onFailure { error -> state = StartlistState.Error(error.message ?: unknownErrorFallback) }
        header.await()
    }

    suspend fun refresh() {
        isRefreshing = true
        delay(300) // Pequeño delay para mejor UX
        loadStartlistData()
        isRefreshing = false
    }

    val app = rememberApp()
    val scope = rememberCoroutineScope()
    var isExportingPdf by remember { mutableStateOf(false) }
    val pdfErrorMessage = stringResource(R.string.startlist_pdf_error)
    fun exportPdf() {
        if (isExportingPdf) return
        isExportingPdf = true
        scope.launch {
            val english = LocaleHolder.current.language == "en"
            runCatching { StartlistPdfExporter.export(context, raceId, english) }
                .onSuccess { file ->
                    StartlistPdfExporter.open(context, file)
                    app.analytics.logEvent("startlist_pdf", Bundle().apply { putString("race_id", raceId) })
                }
                .onFailure { Toast.makeText(context, pdfErrorMessage, Toast.LENGTH_LONG).show() }
            isExportingPdf = false
        }
    }

    LaunchedEffect(raceId) {
        loadStartlistData()
    }

    LaunchedEffect(state) {
        val ready = state as? StartlistState.Ready ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "startlist",
            Bundle().apply {
                putString("race_id", raceId)
                putString("race_name", ready.data.race.name)
            },
        )
    }

    // Prueba sin ficha: no hay «Ir a la carrera» ni enlace a jornada.
    // Corredores y equipos sí enlazan a sus fichas (también en Busca dorsal).
    val noRacePage = fromPlaceholder || hasRacePage == false
    Scaffold { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding)) {
            when (val currentState = state) {
                is StartlistState.Loading -> LoadingContent()
                is StartlistState.Error -> {
                    ErrorContent(error = currentState.message) {
                        state = StartlistState.Loading
                    }
                }
                is StartlistState.Ready -> if (!isHeaderLoaded) {
                    LoadingContent()
                } else {
                    StartlistContent(
                        data = currentState.data,
                        isRefreshing = isRefreshing,
                        onRefresh = { state = StartlistState.Loading; state = StartlistState.Ready(currentState.data) },
                        onBack = { navController.popBackStack() },
                        isExportingPdf = isExportingPdf,
                        onDownloadPdf = ::exportPdf,
                        raceDays = raceDays,
                        stageHeader = stageHeader,
                        navController = navController,
                        onOfflineAlert = { offlineAlert = it },
                        showGoToRace = !noRacePage,
                    )
                }
            }
        }
    }

    StartlistOfflineDialog(offlineAlert) { offlineAlert = null }
}

@Composable
private fun StartlistOfflineDialog(alert: OfflineAccessAlert?, onDismiss: () -> Unit) {
    val app = rememberApp()
    val scope = rememberCoroutineScope()
    alert?.let {
        OfflineAccessDialog(
            alert = it,
            onDismiss = onDismiss,
            onEnableOffline = {
                onDismiss()
                scope.launch { app.offlineManager.enable() }
            },
        )
    }
}

@Composable
private fun LoadingContent() {
    RouteLoadingView(
        message = stringResource(R.string.loading),
        title = LocaleHolder.t("Inscritos", "Startlist"),
    )
}

@Composable
private fun ErrorContent(error: String, onRetry: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                stringResource(R.string.startlist_error_title),
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )
            Text(
                error,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Button(onClick = onRetry) {
                Text(stringResource(R.string.action_retry))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StartlistContent(
    data: StartlistData,
    isRefreshing: Boolean,
    onRefresh: () -> Unit,
    onBack: () -> Unit,
    isExportingPdf: Boolean,
    onDownloadPdf: () -> Unit,
    raceDays: List<EnrichedRaceDay>,
    stageHeader: StageData?,
    navController: NavController,
    onOfflineAlert: (OfflineAccessAlert) -> Unit,
    showGoToRace: Boolean,
) {
    val pullRefreshState = rememberPullToRefreshState()
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    var showsBibSearch by remember { mutableStateOf(false) }
    // Busca dorsal solo si algún corredor tiene número.
    val hasBibs = data.riders.any { (it.dorsal ?: 0) > 0 }
    val counts = StartlistCounts(
        race = data.race,
        // Los estados sin equipo no cuentan como formaciones (sus corredores sí).
        teamCount = data.teams.count { !it.isNoTeamPlaceholder },
        riderCount = data.riders.size,
    )

    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = onRefresh,
        modifier = Modifier.fillMaxSize(),
        state = pullRefreshState,
    ) {
      Column(
          modifier = Modifier
              .fillMaxSize()
              .background(MaterialTheme.colorScheme.background),
      ) {
        // Fila fija de acciones, como la barra de iOS: volver a la izquierda;
        // Busca dorsal y PDF a la derecha.
        StartlistActionsRow(
            title = data.race.localizedName,
            onBack = onBack,
            onSearchBib = if (hasBibs) ({ showsBibSearch = true }) else null,
            isExportingPdf = isExportingPdf,
            onDownloadPdf = onDownloadPdf.takeIf { data.teams.isNotEmpty() },
        )

        BoxWithConstraints(Modifier.fillMaxWidth().weight(1f)) {
            val columns = AdaptiveLayoutPolicy.startlistColumns(maxWidth.value - 24f, adaptiveInfo)
            LazyVerticalGrid(
                columns = GridCells.Fixed(columns),
                modifier = Modifier.fillMaxSize(),
                // 12 dp bajo la fila superior, como el resto de fichas.
                contentPadding = PaddingValues(start = CCLayout.PageSide, end = CCLayout.PageSide, top = CCLayout.PageTop, bottom = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    StartlistHeader(
                        race = data.race,
                        counts = counts,
                        raceDays = raceDays,
                        stageHeader = stageHeader,
                        navController = navController,
                        onOfflineAlert = onOfflineAlert,
                        showGoToRace = showGoToRace,
                    )
                }

                if (data.race.startlistProvisional == true) {
                    item(span = { GridItemSpan(maxLineSpan) }) { ProvisionalDisclaimerCard() }
                }

                if (data.teams.isEmpty()) {
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        Text(
                            stringResource(R.string.startlist_empty),
                            modifier = Modifier.fillMaxWidth().padding(16.dp),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                } else {
                    items(count = data.teams.size, key = { index -> data.teams[index].id }) { index ->
                        val team = data.teams[index]
                        val teamRiders = data.riders
                            .filter { it.teamId == team.id }
                            .sortedWith(compareBy(nullsLast()) { it.dorsal })
                        val globalTeam = data.globalTeams.find { it.id == team.teamId }
                        StartlistTeamCard(
                            team = team,
                            riders = teamRiders,
                            globalTeam = globalTeam,
                            isProvisional = data.race.startlistProvisional == true,
                            ridersOut = data.ridersOut,
                            jerseys = data.jerseys,
                            isOneDay = data.race.raceFormat == "one_day",
                            isFemale = data.race.isFemale,
                            showsBibs = hasBibs,
                        )
                    }
                }
            }
        }
      }
    }

    if (showsBibSearch) {
        BibSearchSheet(race = data.race, onDismiss = { showsBibSearch = false }, loaded = data)
    }
}

@Composable
private fun StartlistActionsRow(
    title: String,
    onBack: () -> Unit,
    onSearchBib: (() -> Unit)?,
    isExportingPdf: Boolean,
    onDownloadPdf: (() -> Unit)?,
) {
    DetailTopBar(onBack = onBack, title = title) {
        onSearchBib?.let { search ->
            IconButton(onClick = search) {
                Icon(
                    painter = painterResource(R.drawable.ic_bib_search),
                    contentDescription = stringResource(R.string.today_bib_search_badge),
                    modifier = Modifier.size(22.dp),
                )
            }
        }
        onDownloadPdf?.let { download ->
            // PDF generado con el mismo código que la web (StartlistPdfExporter).
            IconButton(onClick = download, enabled = !isExportingPdf) {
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
}

/** Equipos, corredores y nivel de la lista para la cabecera de inscritos. */
private data class StartlistCounts(val race: Race, val teamCount: Int, val riderCount: Int)

/**
 * «22 equipos | 151 corredores» bajo las etapas y fechas o bajo la fecha, con
 * las cifras en negrita y en el color del texto, como «6 etapas». Sin equipos
 * reales (startlist 100 % ficticio "Individual") no se muestra «0 equipos».
 */
@Composable
private fun StartlistCountsLine(counts: StartlistCounts) {
    val numberColor = MaterialTheme.colorScheme.onSurface
    val race = counts.race
    val text = buildAnnotatedString {
        fun number(value: Int) = withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = numberColor)) { append(value.toString()) }
        if (counts.teamCount > 0) {
            number(counts.teamCount)
            append(" " + if (counts.teamCount == 1) LocaleHolder.t("equipo", "team") else LocaleHolder.t("equipos", "teams"))
            appendMetaSeparator()
        }
        number(counts.riderCount)
        append(" " + when {
            counts.riderCount == 1 -> LocaleHolder.t(if (race.isFemale) "corredora" else "corredor", "rider")
            else -> LocaleHolder.t(if (race.isFemale) "corredoras" else "corredores", "riders")
        })
    }
    Text(
        text = text,
        inlineContent = metaSeparatorContent(),
        style = CCText.S12,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(top = 8.dp),
    )
}

@Composable
private fun StartlistLevel(race: Race) {
    val grade = race.startlistGrade
    val score = race.startlistScore
    if (grade != null && score != null) {
        StartlistLevelBadge(grade = grade, score = score, isFemale = race.isFemale)
    }
}

/**
 * Cabecera de Competición (vuelta por etapas, con su tira dentro de la
 * tarjeta) o de la jornada (un día: nombre, fecha y la tira del
 * recorrido). Sin la jornada, la de Competición. Sin categoría y con equipos,
 * corredores y nivel.
 */
@Composable
private fun StartlistHeader(
    race: Race,
    counts: StartlistCounts,
    raceDays: List<EnrichedRaceDay>,
    stageHeader: StageData?,
    navController: NavController,
    onOfflineAlert: (OfflineAccessAlert) -> Unit,
    showGoToRace: Boolean,
) {
    val hasLevel = race.startlistGrade != null && race.startlistScore != null
    val level: (@Composable () -> Unit)? = if (hasLevel) ({ StartlistLevel(race) }) else null
    if (race.isOneDay && stageHeader != null) {
        val rd = stageHeader.raceDay
        val headerRace = stageHeader.race ?: race
        StageHeader(
            data = stageHeader,
            navController = navController,
            onOfflineAlert = onOfflineAlert,
            headerContext = StageHeaderContext.STARTLIST,
            identity = {
                RaceCompetitionIdentity(
                    headerRace.localizedName, headerRace.logoUrl, rd.countryCode ?: headerRace.countryCode,
                    hideFlag = headerRace.hideFlag && rd.countryCode == null,
                    showFemale = RaceLogic.shouldShowFemaleIndicator(headerRace),
                    logoPlaceholder = headerRace.uciCategory != "CN",
                    subtitle = {
                        Column {
                            Text(
                                DateFormatting.formatDateLongContent(rd.dateKey),
                                style = CCText.S12,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                            StartlistCountsLine(counts)
                        }
                    },
                    onBack = null,
                    trailing = level,
                )
            },
        )
    } else {
        // Tira dentro de la tarjeta, en el mismo sitio que en las pruebas de un
        // día (cabecera de la jornada): mismo margen y separación.
        CCCard(modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RaceCompetitionIdentity(
                        race.localizedName, race.logoUrl, race.countryCode, race.hideFlag,
                        RaceLogic.shouldShowFemaleIndicator(race), logoPlaceholder = race.uciCategory != "CN",
                        subtitle = {
                            Column {
                                RaceSummaryLine(race, raceDays.count { !it.raceDay.isRestDay }, showCategory = false)
                                StartlistCountsLine(counts)
                            }
                        },
                        onBack = null,
                        trailing = level,
                    )
                RaceDocumentationChips(
                    race = race, days = raceDays, navController = navController,
                    inStartlist = true, showGoToRace = showGoToRace,
                )
            }
        }
    }
}

private val HeaderSideColumn = 36.dp
private val HeaderSideLine = 20.dp

/** Fondo y letra de cada nivel, iguales en claro y en oscuro. */
private fun startlistLevelColors(grade: String): Pair<Color, Color> = when (grade) {
    "S" -> Color(0xFFB3261E) to Color.White
    "A" -> Color(0xFFE8590C) to Color.White
    "B" -> Color(0xFFF08C00) to Color(0xFF1F1F1F)
    "C" -> Color(0xFF2B8A3E) to Color.White
    "D" -> Color(0xFF1971C2) to Color.White
    "E" -> Color(0xFF5F3DC4) to Color.White
    else -> Color(0xFF6C737D) to Color.White
}

/** Puntuación con separador de miles también con cuatro cifras («2.960»). */
private fun formatStartlistScore(score: Int, english: Boolean): String {
    val digits = kotlin.math.abs(score).toString()
    val separator = if (english) ',' else '.'
    return buildString {
        digits.forEachIndexed { index, digit ->
            if (index > 0 && (digits.length - index) % 3 == 0) append(separator)
            append(digit)
        }
    }
}

/**
 * Nota de la lista de salida (S–F) que calcula la base con el ránking UCI de
 * los inscritos: cuadrado del tamaño del logo con la letra y la puntuación
 * debajo. Un toque muestra qué mide.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StartlistLevelBadge(grade: String, score: Int, isFemale: Boolean) {
    val (fill, text) = startlistLevelColors(grade)
    // Separador del idioma de los textos (recursos), no del de los contenidos.
    val english = androidx.compose.ui.platform.LocalConfiguration.current.locales[0].language != "es"
    val scoreText = formatStartlistScore(score, english = english)
    val help = stringResource(if (isFemale) R.string.startlist_level_help_female else R.string.startlist_level_help)
    val a11y = stringResource(R.string.startlist_level_a11y, grade, scoreText)
    val tooltipState = rememberTooltipState(isPersistent = false)
    val scope = rememberCoroutineScope()
    TooltipBox(
        positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
        tooltip = { PlainTooltip { Text(help) } },
        state = tooltipState,
    ) {
        Column(
            modifier = Modifier
                .widthIn(min = HeaderSideColumn)
                .clickable(onClickLabel = help) { scope.launch { tooltipState.show() } }
                .semantics(mergeDescendants = true) { contentDescription = a11y },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(HeaderSideColumn)
                    .background(fill),
                contentAlignment = Alignment.Center,
            ) {
                Text(grade, style = CCText.S20, fontWeight = FontWeight.Bold, color = text)
            }
            Box(modifier = Modifier.height(HeaderSideLine), contentAlignment = Alignment.Center) {
                Text(
                    scoreText,
                    style = CCText.S12,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

/** Aviso de lista provisional sobre tarjeta Grafito; título 14 SemiBold en accentText y cuerpo 12 atenuado, como web e iOS. */
@Composable
private fun ProvisionalDisclaimerCard() {
    CCCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    CCIcons.Info,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    stringResource(R.string.startlist_disclaimer_provisional_title),
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.accentText,
                )
            }
            Text(
                stringResource(R.string.startlist_disclaimer_provisional_body),
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun StartlistTeamCard(
    team: StartlistTeam,
    riders: List<StartlistRider>,
    globalTeam: Team?,
    isProvisional: Boolean,
    ridersOut: Map<String, RiderOut> = emptyMap(),
    jerseys: Map<String, JerseyMark> = emptyMap(),
    isOneDay: Boolean = false,
    isFemale: Boolean = false,
    showsBibs: Boolean = true,
) {
    // Cabecera con el fondo y el texto editoriales del equipo, como la web y el
    // PDF; sin colores válidos, superficie neutra.
    val headerColors = teamHeaderColors(globalTeam)
    CCCard(
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Los estados sin equipo van SIN cabecera (ocultación cosmética,
            // espejo de la web/iOS): solo se listan sus corredores.
            if (!team.isNoTeamPlaceholder) Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 38.dp)
                    .background(headerColors?.first ?: MaterialTheme.colorScheme.surfaceVariant)
                    .padding(horizontal = 12.dp)
                    .semantics(mergeDescendants = true) { heading() },
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    TeamNames.localizedName(
                        globalTeam?.name ?: team.displayName,
                        globalTeam,
                        LocaleHolder.shouldShowEnglishContent,
                    ),
                    modifier = Modifier.weight(1f).teamLink(globalTeam?.id ?: team.teamId),
                    style = CCText.S14,
                    fontWeight = FontWeight.Bold,
                    color = headerColors?.second ?: MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )

                if (isProvisional) {
                    Box(
                        modifier = Modifier
                            .size(18.dp)
                            .clip(RoundedCornerShape(CCRadius.Control))
                            .background(
                                if (team.isConfirmed) MaterialTheme.colorScheme.primary
                                else Color(0xFF6B7280)
                            ),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = if (team.isConfirmed) CCIcons.Check else CCIcons.Close,
                            contentDescription = stringResource(
                                if (team.isConfirmed) R.string.startlist_team_confirmed_cd
                                else R.string.startlist_team_pending_cd
                            ),
                            modifier = Modifier.size(12.dp),
                            // Sobre el acento (confirmado), texto oscuro en oscuro.
                            tint = if (team.isConfirmed) MaterialTheme.colorScheme.onPrimary else Color.White,
                        )
                    }
                }
            }

            // Riders
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp)
            ) {
                riders.forEach { rider ->
                    val out = rider.globalRiderId?.let { ridersOut[it] }
                    StartlistRiderRow(
                        rider,
                        out = out,
                        isOneDay = isOneDay,
                        marks = true,
                        jersey = rider.globalRiderId?.let { jerseys[it] },
                        isFemale = isFemale,
                        showsBibs = showsBibs,
                    )
                }
            }
        }
    }
}

/**
 * Fila de corredor. `marks`: distintivos junto al nombre (J/Y jóvenes, W y D),
 * solo en la lista de inscritos, no en Busca dorsal. Mismo dibujo que la web
 * (`.rider-mark` de css/app.css).
 */
@Composable
internal fun StartlistRiderRow(
    rider: StartlistRider,
    out: RiderOut? = null,
    isOneDay: Boolean = false,
    marks: Boolean = false,
    /** Maillot de líder o de campeón, detrás del nombre (solo en la lista de inscritos). */
    jersey: JerseyMark? = null,
    isFemale: Boolean = false,
    /** Columna de dorsales: se oculta cuando ningún corredor de la lista tiene dorsal (como el PDF). */
    showsBibs: Boolean = true,
) {
    val isOut = out != null
    // Fuera de carrera → fila atenuada (opacidad, no color → dark-mode safe).
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {}
            .alpha(if (isOut) 0.55f else 1f)
            .padding(horizontal = 12.dp, vertical = 5.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        // Dorsal en recuadro gris (radio de control), como la web. Sin
        // dorsales en la lista, la columna desaparece igual que en el PDF.
        if (showsBibs) {
            if (rider.dorsal != null && rider.dorsal != 0) {
                Text(
                    "${rider.dorsal}",
                    modifier = Modifier
                        .width(34.dp.scaledByFont())
                        .semantics { contentDescription = LocaleHolder.t("Dorsal ${rider.dorsal}", "Bib ${rider.dorsal}") }
                        .clip(RoundedCornerShape(CCRadius.Control))
                        .background(neutralFill)
                        .padding(vertical = 1.dp),
                    style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                )
            } else {
                Spacer(modifier = Modifier.width(34.dp.scaledByFont()))
            }
        }

        // Flag
        if (!rider.countryCode.isNullOrBlank()) {
            CountryFlag(
                countryCode = rider.countryCode,
                modifier = Modifier.width(22.dp)
            )
        }

        val reason = out?.let { o ->
            val isEn = LocaleHolder.shouldShowEnglishContent
            val label = UciResultsLogic.irmLabel(o.irm, isEn)
            if (o.stageNumber != null && !isOneDay) {
                if (o.stageNumber == 0) {
                    stringResource(R.string.startlist_dnf_reason_prologue, label)
                } else {
                    stringResource(R.string.startlist_dnf_reason_stage, label, o.stageNumber)
                }
            } else {
                stringResource(R.string.startlist_dnf_reason, label)
            }
        }
        // Una línea: nombre (tachado si fuera de carrera; con inicial y, si
        // tampoco cabe, «…»), distintivos y, a la derecha, el motivo. Si el
        // nombre entero no cabe junto al motivo, el motivo baja a otra línea.
        NameMarksAndReason(
            name = {
                RiderNameText(
                    rider.fullName,
                    modifier = Modifier.riderLink(rider.globalRiderId),
                    style = CCText.S14,
                    textDecoration = if (isOut) TextDecoration.LineThrough else null,
                )
            },
            nameText = rider.fullName,
            marks = {
                // Con la carrera terminada, un icono por clasificación ganada.
                jersey?.all?.forEach { JerseyIcon(it) }
                if (marks) RiderMarks(rider, isFemale)
            },
            reason = reason?.let { text ->
                {
                    MetaText(
                        text,
                        style = CCText.S12,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.error,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            },
            modifier = Modifier.weight(1f),
        )
    }
}

/**
 * Nombre, distintivos y motivo de baja. En una línea si el nombre entero cabe
 * junto a ellos (motivo alineado a la derecha); si no, el motivo pasa a una
 * segunda línea y el nombre recupera ese ancho.
 */
@Composable
private fun NameMarksAndReason(
    name: @Composable () -> Unit,
    nameText: String,
    marks: @Composable () -> Unit,
    reason: (@Composable () -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val measurer = rememberTextMeasurer()
    val nameStyle = CCText.S14
    Layout(
        content = {
            Box { name() }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) { marks() }
            Box { reason?.invoke() }
        },
        modifier = modifier,
    ) { measurables, constraints ->
        val maxWidth = constraints.maxWidth
        val markGap = 6.dp.roundToPx()
        val reasonGap = 10.dp.roundToPx()
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val marksP = measurables[1].measure(loose)
        val reasonP = measurables[2].measure(loose)
        val marksW = if (marksP.width > 0) marksP.width + markGap else 0
        val reasonW = if (reasonP.width > 0) reasonP.width + reasonGap else 0
        val fullNameW = measurer.measure(nameText, nameStyle, maxLines = 1, softWrap = false).size.width
        val inline = reasonP.width == 0 || fullNameW + marksW + reasonW <= maxWidth
        val nameMax = (maxWidth - marksW - (if (inline) reasonW else 0)).coerceAtLeast(0)
        val nameP = measurables[0].measure(loose.copy(maxWidth = nameMax))
        val line1H = maxOf(nameP.height, marksP.height, if (inline) reasonP.height else 0)
        val height = if (inline) line1H else line1H + reasonP.height
        layout(maxWidth, height) {
            nameP.place(0, (line1H - nameP.height) / 2)
            if (marksP.width > 0) marksP.place(nameP.width + markGap, (line1H - marksP.height) / 2)
            if (inline) reasonP.place(maxWidth - reasonP.width, (line1H - reasonP.height) / 2)
            else reasonP.place(0, line1H)
        }
    }
}

private enum class RiderMarkKind { Youth, WorldTeam, ProTeam, Development, Trainee }

/** Distintivos del corredor, en el orden de la web: J/Y, W/P/D, S. */
@Composable
private fun RiderMarks(rider: StartlistRider, isFemale: Boolean) {
    val kinds = buildList {
        if (rider.youthEligible) add(RiderMarkKind.Youth)
        when (rider.teamRole) {
            "worldteam" -> add(RiderMarkKind.WorldTeam)
            "proteam" -> add(RiderMarkKind.ProTeam)
            "development" -> add(RiderMarkKind.Development)
        }
        if (rider.isTrainee) add(RiderMarkKind.Trainee)
    }
    if (kinds.isEmpty()) return
    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        kinds.forEach { kind ->
            val (letter, label) = when (kind) {
                RiderMarkKind.Youth -> stringResource(R.string.startlist_mark_youth_letter) to
                    stringResource(R.string.startlist_mark_youth)
                RiderMarkKind.WorldTeam -> "W" to stringResource(
                    if (isFemale) R.string.startlist_mark_worldteam_female else R.string.startlist_mark_worldteam
                )
                RiderMarkKind.ProTeam -> "P" to stringResource(
                    if (isFemale) R.string.startlist_mark_proteam_female else R.string.startlist_mark_proteam
                )
                RiderMarkKind.Development -> "D" to stringResource(
                    if (isFemale) R.string.startlist_mark_development_female else R.string.startlist_mark_development
                )
                RiderMarkKind.Trainee -> "S" to stringResource(
                    if (isFemale) R.string.startlist_mark_trainee_female else R.string.startlist_mark_trainee
                )
            }
            RiderMark(kind, letter, label)
        }
    }
}

/** La S de stagiaire en la trayectoria de un corredor. */
@Composable
internal fun TraineeMark(isFemale: Boolean) = RiderMark(
    RiderMarkKind.Trainee,
    "S",
    stringResource(if (isFemale) R.string.startlist_mark_trainee_female else R.string.startlist_mark_trainee),
)

/** Círculo de 16 dp con la letra; un toque (o una pulsación larga) muestra su texto. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RiderMark(kind: RiderMarkKind, letter: String, label: String) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    // J/Y en blanco, como el maillot; W en el azul WorldTour de la web
    // (--badge-wt-*); P con relleno neutro; D solo con contorno; S con
    // contorno discontinuo.
    val (fill, stroke, text) = when (kind) {
        RiderMarkKind.Youth -> Triple(Color.White, MaterialTheme.colorScheme.outlineVariant, Color(0xFF1F1F1F))
        RiderMarkKind.WorldTeam -> if (dark) {
            Triple(Color(0x26AAC7FF), Color(0xFFAAC7FF), Color(0xFFAAC7FF))
        } else {
            Triple(Color(0xFFD3E3FD), Color(0xFF0842A0), Color(0xFF0842A0))
        }
        RiderMarkKind.ProTeam -> Triple(MaterialTheme.colorScheme.onSurface.copy(alpha = 0.14f), muted, MaterialTheme.colorScheme.onSurface)
        RiderMarkKind.Development, RiderMarkKind.Trainee -> Triple(Color.Transparent, muted, muted)
    }
    val dashed = kind == RiderMarkKind.Trainee
    val tooltipState = rememberTooltipState(isPersistent = false)
    val scope = rememberCoroutineScope()
    TooltipBox(
        positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
        tooltip = { PlainTooltip { Text(label) } },
        state = tooltipState,
    ) {
        Box(
            modifier = Modifier
                .size(16.dp)
                .clip(CircleShape)
                .background(fill)
                .then(
                    if (dashed) {
                        Modifier.drawBehind {
                            val width = 1.dp.toPx()
                            drawCircle(
                                color = stroke,
                                radius = (size.minDimension - width) / 2,
                                style = Stroke(width = width, pathEffect = PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 1.5.dp.toPx()))),
                            )
                        }
                    } else {
                        Modifier.border(1.dp, stroke, CircleShape)
                    }
                )
                .clickable(onClickLabel = label) { scope.launch { tooltipState.show() } }
                .semantics { contentDescription = label },
            contentAlignment = Alignment.Center,
        ) {
            Text(
                letter,
                style = CCText.S12.copy(fontSize = 9.5.sp, lineHeight = 9.5.sp),
                fontWeight = FontWeight.Bold,
                color = text,
            )
        }
    }
}

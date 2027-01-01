package app.calendariociclismo.android.ui.upcoming

import app.calendariociclismo.android.ui.search.CCSearchButton
import android.os.Bundle
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.navigation.NavController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.util.SeasonChallengeLogic
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxRound
import app.calendariociclismo.android.ui.adaptive.AdaptiveWidthClass
import app.calendariociclismo.android.ui.adaptive.StrictAdaptiveGridRow
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.CalendarDateButton
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CCHeaderBrand
import app.calendariociclismo.android.ui.components.CategoryBadge
import app.calendariociclismo.android.ui.components.FemaleBadge
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.CxFiltersMenu
import app.calendariociclismo.android.ui.components.CxPlaceholderModal
import app.calendariociclismo.android.ui.components.HomeDiscipline
import app.calendariociclismo.android.ui.components.HomeDisciplineSwitch
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.components.PlaceholderItem
import app.calendariociclismo.android.ui.components.PlaceholderModalOverlay
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.RoadFiltersMenu
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.components.ThemeToggleButton
import app.calendariociclismo.android.ui.components.appendMetaSeparator
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.CCColors
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCLayout
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.today.HighlightsBannerState
import app.calendariociclismo.android.ui.today.TodayHighlightsBanner
import app.calendariociclismo.android.util.CxPresentation
import app.calendariociclismo.android.util.CxRaceFilter
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.NetworkMonitor
import app.calendariociclismo.android.util.RoadRaceFilter
import app.calendariociclismo.android.util.UpcomingLogic
import app.calendariociclismo.android.util.UpcomingMaterial
import app.calendariociclismo.android.util.UpcomingMaterialKind
import app.calendariociclismo.android.util.openExternalUrl
import app.calendariociclismo.android.util.UpcomingMediaFacts
import app.calendariociclismo.android.util.UpcomingRoadEvent
import app.calendariociclismo.android.util.UpcomingSections
import app.calendariociclismo.android.util.rememberHaptics
import java.time.Instant
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Pantalla Próximas (Ciclocross y Carretera) en Compose Material 3 nativo.
 * Adapta las tres franjas de la web (`Esta semana` / `Próxima cita`,
 * `Más adelante` y `Recientes`) con el conmutador compartido `CX | Ruta`
 * (con chincheta) y los mismos menús de filtros que Hoy. Espejo de `Views/Upcoming/UpcomingView.swift`.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun UpcomingScreen(
    navController: NavController,
    discipline: HomeDiscipline,
    showsDisciplineSwitch: Boolean,
    isRoadPinned: Boolean,
    onSelectDiscipline: (HomeDiscipline) -> Unit,
    onToggleRoadPin: () -> Unit,
    onSelectToday: (dateKey: String?) -> Unit,
    onOpenCalendar: () -> Unit,
    onOpenResults: (HomeDiscipline) -> Unit,
    highlights: HighlightsBannerState? = null,
) {
    val app = rememberApp()
    val haptic = rememberHaptics()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val isWide = adaptiveInfo.widthClass != AdaptiveWidthClass.Compact
    val isCompactBar = adaptiveInfo.widthClass == AdaptiveWidthClass.Compact

    val state = remember { UpcomingState(app.repository, app.cxRepository) }
    val cxFilter by app.preferences.cxRaceFilter.collectAsState(initial = CxRaceFilter())
    val roadFilter by app.preferences.roadRaceFilter.collectAsState(initial = RoadRaceFilter())
    var placeholderItem by remember { mutableStateOf<PlaceholderItem?>(null) }
    var placeholderCxRace by remember { mutableStateOf<CxRace?>(null) }

    // GA4: `upcoming` (Carretera) y `upcoming_cx` (Ciclocross), al abrir y al cambiar disciplina.
    LaunchedEffect(discipline) {
        val screen = if (discipline == HomeDiscipline.CYCLOCROSS) "upcoming_cx" else "upcoming"
        val filterParam = if (discipline == HomeDiscipline.CYCLOCROSS) cxFilter.encoded else roadFilter.encoded
        app.analytics.logScreenView(
            screen,
            Bundle().apply { putString("category_filter", filterParam) },
        )
        state.load(discipline)
    }

    // Refresco al volver a primer plano / cambio de día local.
    val lifecycleOwner = LocalLifecycleOwner.current
    LaunchedEffect(lifecycleOwner, discipline) {
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val changed = state.advanceIfNewLocalDay()
            state.load(discipline, force = changed)
        }
    }

    // Las ventanas de cierre de los materiales dependen de la hora: se reevalúan cada minuto con la pantalla visible.
    var clock by remember { mutableStateOf(Instant.now()) }
    LaunchedEffect(lifecycleOwner) {
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                clock = Instant.now()
                delay(60_000L)
            }
        }
    }
    val media = remember(clock, state.roadResultDayIds, state.roadVideoDayIds, state.cxVideoRaceIds) {
        UpcomingMediaFacts(
            now = clock,
            roadResultDayIds = state.roadResultDayIds,
            roadVideoDayIds = state.roadVideoDayIds,
            cxVideoRaceIds = state.cxVideoRaceIds,
        )
    }

    // Auto-recarga al recuperar conectividad.
    LaunchedEffect(discipline) {
        var wasOffline = false
        NetworkMonitor.online(context).collect { online ->
            if (!online) {
                wasOffline = true
            } else if (wasOffline) {
                wasOffline = false
                val needsReload = (discipline == HomeDiscipline.CYCLOCROSS && (state.cxError != null || state.cxRaces.isEmpty())) ||
                    (discipline == HomeDiscipline.ROAD && (state.roadError != null || state.roadRaces.isEmpty()))
                if (needsReload) state.load(discipline, force = true)
            }
        }
    }

    Column(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        // Cabecera idéntica a Hoy / Ciclocross: placa, conmutador CX|Ruta con chincheta, tema y Ajustes.
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = CCLayout.TopBarHeight)
                .padding(horizontal = CCLayout.PageSide),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CCHeaderBrand(showsTitle = !showsDisciplineSwitch || !isCompactBar)
            Spacer(Modifier.weight(1f))
            if (showsDisciplineSwitch) {
                HomeDisciplineSwitch(
                    selection = discipline,
                    onSelect = onSelectDiscipline,
                    isRoadPinned = isRoadPinned,
                    onToggleRoadPin = onToggleRoadPin,
                )
                Spacer(Modifier.width(4.dp))
            }
            CCSearchButton()
            ThemeToggleButton()
            IconButton(
                onClick = {
                    haptic(Haptics.Event.Navigation)
                    navController.navigate(Routes.SETTINGS) { launchSingleTop = true }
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

        // Cintillo común fijo sobre Próximas y Hoy.
        TodayHighlightsBanner(navController = navController, scopes = listOf("cx", "road"), state = highlights)

        val loaded = if (discipline == HomeDiscipline.CYCLOCROSS) state.cxLoaded else state.roadLoaded
        val error = if (discipline == HomeDiscipline.CYCLOCROSS) state.cxError else state.roadError
        val hasAny = if (discipline == HomeDiscipline.CYCLOCROSS) state.cxRaces.isNotEmpty() else state.roadRaces.isNotEmpty()

        // Barra de acciones: día de hoy a la izquierda y «Filtros» a la derecha.
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = CCLayout.PageSide, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // Día de hoy: Próximas no tiene selector de días (ese vive en Hoy).
            // En carretera abre Calendario en su mes (6.0: ya no es pestaña); el
            // margen interior del botón se compensa para que el icono quede en el
            // borde de página. En ciclocross es texto: Calendario es solo de carretera.
            Box(Modifier.weight(1f).heightIn(min = 32.dp), contentAlignment = Alignment.CenterStart) {
                if (discipline == HomeDiscipline.CYCLOCROSS) {
                    Text(
                        text = DateFormatting.formatDayMonth(state.todayKey),
                        style = CCText.S14,
                        fontWeight = FontWeight.Medium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                } else {
                    CalendarDateButton(
                        text = DateFormatting.formatDayMonth(state.todayKey),
                        onClick = { navController.navigate(Routes.calendar(state.todayKey.take(7))) { launchSingleTop = true } },
                        modifier = Modifier.offset(x = (-8).dp),
                    )
                }
            }
            if (discipline == HomeDiscipline.CYCLOCROSS) {
                CxFiltersMenu(
                    filter = cxFilter,
                    onChange = { next ->
                        haptic(Haptics.Event.Selection)
                        scope.launch { app.preferences.setCxRaceFilter(next) }
                    },
                )
            } else {
                RoadFiltersMenu(
                    filter = roadFilter,
                    onChange = { next ->
                        haptic(Haptics.Event.Selection)
                        scope.launch { app.preferences.setRoadRaceFilter(next) }
                    },
                )
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

        // Cuerpo de las tres franjas
        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            when {
                !loaded -> RouteLoadingView(
                    message = if (discipline == HomeDiscipline.CYCLOCROSS) {
                        LocaleHolder.t("Cargando próximas de ciclocross", "Loading upcoming cyclocross")
                    } else {
                        LocaleHolder.t("Cargando próximas de carretera", "Loading upcoming road")
                    },
                    showProfile = false,
                    title = if (discipline == HomeDiscipline.CYCLOCROSS) {
                        LocaleHolder.t("Próximas carreras de ciclocross", "Upcoming cyclocross races")
                    } else {
                        LocaleHolder.t("Próximas carreras de carretera", "Upcoming road races")
                    },
                )
                error != null && !hasAny -> PullToRefreshBox(
                    isRefreshing = state.isRefreshing,
                    onRefresh = { scope.launch { state.load(discipline, force = true) } },
                    modifier = Modifier.fillMaxSize(),
                ) {
                    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text(
                                text = error,
                                style = CCText.S14,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            OutlinedButton(
                                onClick = { scope.launch { state.load(discipline, force = true) } },
                                shape = RoundedCornerShape(CCRadius.Control),
                            ) {
                                Text(LocaleHolder.t("Reintentar", "Retry"))
                            }
                        }
                    }
                }
                else -> PullToRefreshBox(
                    isRefreshing = state.isRefreshing,
                    onRefresh = {
                        scope.launch {
                            state.load(discipline, force = true)
                            haptic(Haptics.Event.Success)
                        }
                    },
                    modifier = Modifier.fillMaxSize(),
                ) {
                    if (discipline == HomeDiscipline.CYCLOCROSS) {
                        val sections = remember(state.cxRaces, cxFilter, state.todayKey) {
                            state.cxSections(cxFilter)
                        }
                        UpcomingCxBody(
                            sections = sections,
                            rounds = state.cxRounds,
                            todayKey = state.todayKey,
                            media = media,
                            isWide = isWide,
                            onOpenToday = onSelectToday,
                            onOpenResults = { onOpenResults(HomeDiscipline.CYCLOCROSS) },
                            onOpenCxRace = { race, anchor ->
                                if (!UpcomingLogic.cxHasInfo(race)) {
                                    placeholderCxRace = race
                                } else {
                                    val title = cxRaceName(race)
                                    navController.navigate(Routes.cxRace(race.id, category = anchor, title = title))
                                }
                            },
                        )
                    } else {
                        val sections = remember(state.roadRaces, state.roadDaysByRace, roadFilter, state.todayKey) {
                            state.roadSections(roadFilter)
                        }
                        UpcomingRoadBody(
                            sections = sections,
                            todayKey = state.todayKey,
                            media = media,
                            femaleOnlyFilter = roadFilter.femaleOnly,
                            isWide = isWide,
                            onOpenToday = onSelectToday,
                            onOpenCalendar = onOpenCalendar,
                            onOpenResults = { onOpenResults(HomeDiscipline.ROAD) },
                            onShowPlaceholder = { event ->
                                placeholderItem = PlaceholderItem(event.race, null, event.race.websiteUrl)
                            },
                            resultRaceIds = state.roadResultRaceIds,
                            resultDayIds = state.roadResultDayIds.orEmpty(),
                            navController = navController,
                        )
                    }
                }
            }
        }
    }

    PlaceholderModalOverlay(
        item = placeholderItem,
        onDismiss = { placeholderItem = null },
    )
    placeholderCxRace?.let { race ->
        CxPlaceholderModal(
            race = race,
            onDismiss = { placeholderCxRace = null },
        )
    }
}

// MARK: - Cuerpo Ciclocross

@Composable
private fun UpcomingCxBody(
    sections: UpcomingSections<CxRace>,
    rounds: Map<String, CxRound>,
    todayKey: String,
    isWide: Boolean,
    onOpenToday: (String?) -> Unit,
    onOpenResults: () -> Unit,
    onOpenCxRace: (CxRace, String?) -> Unit,
    media: UpcomingMediaFacts,
) {
    if (sections.isEmpty) {
        UpcomingEmptyState()
        return
    }
    val hasWeek = sections.week.isNotEmpty()
    val hasLater = !sections.later.isEmpty
    val hasRecent = sections.recent.isNotEmpty()
    val cxFeatureSpan = UpcomingLogic.featureSpan(sections.later.feature.map { UpcomingLogic.cxSpan(it) })
    val canPairNextAndLater = isWide &&
        hasWeek &&
        sections.weekIsNext &&
        hasLater &&
        sections.week.size == 1 &&
        sections.week[0].cards.size == 1 &&
        sections.week[0].grouped.isEmpty() &&
        sections.later.feature.isNotEmpty() &&
        cxFeatureSpan != null
    val context = LocalContext.current

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = CCLayout.PageSide,
            end = CCLayout.PageSide,
            top = CCLayout.PageTop,
            bottom = 28.dp,
        ),
    ) {
        if (canPairNextAndLater && cxFeatureSpan != null) {
            val weekDay = sections.week[0]
            pairedNextAndLaterItem(
                keyPrefix = "cx",
                weekDateKey = weekDay.date,
                featureSpan = cxFeatureSpan,
                todayKey = todayKey,
                weekCard = { cardModifier ->
                    val race = weekDay.cards[0]
                    CxUpcomingCard(
                        modifier = cardModifier,
                        race = race,
                        round = rounds[race.id],
                        countdown = UpcomingLogic.underwayText(UpcomingLogic.cxSpan(race).first, todayKey),
                        underway = UpcomingLogic.isUnderway(UpcomingLogic.cxSpan(race).first, todayKey),
                        abbreviated = !isWide,
                        media = media,
                        onOpenRace = { onOpenCxRace(race, "programme") },
                        onOpenMaterial = { kind -> openCxMaterial(context, race, kind, onOpenCxRace) },
                    )
                },
                featureCard = { cardModifier ->
                    val race = sections.later.feature[0]
                    CxUpcomingCard(
                        modifier = cardModifier,
                        race = race,
                        round = rounds[race.id],
                        countdown = null,
                        showSpan = !cxFeatureSpan.range,
                        abbreviated = !isWide,
                        media = media,
                        onOpenRace = { onOpenCxRace(race, "programme") },
                        onOpenMaterial = { kind -> openCxMaterial(context, race, kind, onOpenCxRace) },
                    )
                },
            )
        } else if (hasWeek) {
            item(key = "cx_band_week") {
                BandHeader(
                    title = if (sections.weekIsNext) {
                        LocaleHolder.t("Próxima cita", "Next event")
                    } else {
                        LocaleHolder.t("Esta semana", "This week")
                    },
                    isFirst = true,
                )
            }
            upcomingWeekItems(
                keyPrefix = "cx",
                days = sections.week,
                todayKey = todayKey,
                isWide = isWide,
                cardContent = { _, race, cardModifier ->
                    CxUpcomingCard(
                        modifier = cardModifier,
                        race = race,
                        round = rounds[race.id],
                        countdown = UpcomingLogic.underwayText(UpcomingLogic.cxSpan(race).first, todayKey),
                        underway = UpcomingLogic.isUnderway(UpcomingLogic.cxSpan(race).first, todayKey),
                        abbreviated = !isWide,
                        media = media,
                        onOpenRace = { onOpenCxRace(race, "programme") },
                        onOpenMaterial = { kind -> openCxMaterial(context, race, kind, onOpenCxRace) },
                    )
                },
                groupedContent = { day ->
                    if (day.grouped.isNotEmpty()) {
                        GroupedRacesLine(
                            countLabel = UpcomingLogic.cxGroupedLabel(day.grouped),
                            items = day.grouped.map { GroupedRaceItem(it.id, cxRaceName(it), UpcomingLogic.cxHasInfo(it)) },
                            onTapCount = { onOpenToday(day.date) },
                            onTapRace = { id ->
                                day.grouped.firstOrNull { it.id == id }?.let { onOpenCxRace(it, "programme") }
                            },
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                },
            )
        }

        if (hasLater) {
            val featureCards = if (canPairNextAndLater) sections.later.feature.drop(1) else sections.later.feature
            if (!canPairNextAndLater) {
                item(key = "cx_band_later") {
                    BandHeader(LocaleHolder.t("Más adelante", "Later"), isFirst = !hasWeek)
                }
                if (cxFeatureSpan != null) {
                    item(key = "cx_later_feature") {
                        Column(modifier = Modifier.padding(bottom = if (sections.later.rows.isEmpty()) 0.dp else 12.dp)) {
                            FeatureHeader(cxFeatureSpan, todayKey)
                            CardsGrid(
                                items = featureCards,
                                isWide = isWide,
                            ) { race, cardModifier ->
                                CxUpcomingCard(
                                    modifier = cardModifier,
                                    race = race,
                                    round = rounds[race.id],
                                    countdown = null,
                                    showSpan = !cxFeatureSpan.range,
                                    abbreviated = !isWide,
                                    media = media,
                                    onOpenRace = { onOpenCxRace(race, "programme") },
                                    onOpenMaterial = { kind -> openCxMaterial(context, race, kind, onOpenCxRace) },
                                )
                            }
                            if (sections.later.featureGrouped.isNotEmpty()) {
                                GroupedRacesLine(
                                    countLabel = UpcomingLogic.cxGroupedLabel(sections.later.featureGrouped),
                                    items = sections.later.featureGrouped.map { GroupedRaceItem(it.id, cxRaceName(it), UpcomingLogic.cxHasInfo(it)) },
                                    onTapCount = { onOpenToday(cxFeatureSpan.start) },
                                    onTapRace = { id ->
                                        sections.later.featureGrouped.firstOrNull { it.id == id }?.let { onOpenCxRace(it, "programme") }
                                    },
                                    modifier = Modifier.padding(top = 8.dp),
                                )
                            }
                        }
                    }
                }
            } else if (cxFeatureSpan != null && (featureCards.isNotEmpty() || sections.later.featureGrouped.isNotEmpty())) {
                item(key = "cx_later_feature_rest") {
                    Column(
                        modifier = Modifier.padding(
                            top = 12.dp,
                            bottom = if (sections.later.rows.isEmpty()) 0.dp else 12.dp,
                        ),
                    ) {
                        if (featureCards.isNotEmpty()) {
                            CardsGrid(
                                items = featureCards,
                                isWide = isWide,
                            ) { race, cardModifier ->
                                CxUpcomingCard(
                                    modifier = cardModifier,
                                    race = race,
                                    round = rounds[race.id],
                                    countdown = null,
                                    showSpan = !cxFeatureSpan.range,
                                    abbreviated = !isWide,
                                    media = media,
                                    onOpenRace = { onOpenCxRace(race, "programme") },
                                    onOpenMaterial = { kind -> openCxMaterial(context, race, kind, onOpenCxRace) },
                                )
                            }
                        }
                        if (sections.later.featureGrouped.isNotEmpty()) {
                            GroupedRacesLine(
                                countLabel = UpcomingLogic.cxGroupedLabel(sections.later.featureGrouped),
                                items = sections.later.featureGrouped.map { GroupedRaceItem(it.id, cxRaceName(it), UpcomingLogic.cxHasInfo(it)) },
                                onTapCount = { onOpenToday(cxFeatureSpan.start) },
                                onTapRace = { id ->
                                    sections.later.featureGrouped.firstOrNull { it.id == id }?.let { onOpenCxRace(it, "programme") }
                                },
                                modifier = Modifier.padding(top = 8.dp),
                            )
                        }
                    }
                }
            }
            if (sections.later.rows.isNotEmpty()) {
                item(key = "cx_later_rows") {
                    CCCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = if (canPairNextAndLater && featureCards.isEmpty() && sections.later.featureGrouped.isEmpty()) 12.dp else 0.dp),
                    ) {
                        Column {
                            sections.later.rows.forEachIndexed { idx, race ->
                                if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                CxCompactRow(
                                    race = race,
                                    round = rounds[race.id],
                                    todayKey = todayKey,
                                    isWide = isWide,
                                    recent = false,
                                    media = media,
                                    onOpenRace = { onOpenCxRace(race, "programme") },
                                    onOpenMaterial = { kind -> openCxMaterial(context, race, kind, onOpenCxRace) },
                                )
                            }
                        }
                    }
                }
            }
            item(key = "cx_later_btn") {
                BandFooterButton(LocaleHolder.t("Calendario completo", "Full calendar")) {
                    onOpenToday(null)
                }
            }
        }

        if (hasRecent) {
            item(key = "cx_band_recent") {
                BandHeader(LocaleHolder.t("Recientes", "Recent"), isFirst = !hasWeek && !hasLater)
            }
            item(key = "cx_recent_rows") {
                CCCard(modifier = Modifier.fillMaxWidth()) {
                    Column {
                        sections.recent.forEachIndexed { idx, race ->
                            if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            CxCompactRow(
                                race = race,
                                round = rounds[race.id],
                                todayKey = todayKey,
                                isWide = isWide,
                                recent = true,
                                media = media,
                                onOpenRace = { onOpenCxRace(race, null) },
                                onOpenMaterial = { kind -> openCxMaterial(context, race, kind, onOpenCxRace) },
                            )
                        }
                    }
                }
            }
            item(key = "cx_recent_btn") {
                BandFooterButton(LocaleHolder.t("Todos los resultados", "All results")) {
                    onOpenResults()
                }
            }
        }
    }
}

private fun cxRaceName(race: CxRace): String =
    if (LocaleHolder.shouldShowEnglishContent && !race.nameEn.isNullOrBlank()) race.nameEn else race.name

private fun openCxMaterial(
    context: android.content.Context,
    race: CxRace,
    kind: UpcomingMaterialKind,
    onOpenCxRace: (CxRace, String?) -> Unit,
) {
    when (kind) {
        UpcomingMaterialKind.LIST -> onOpenCxRace(race, "inscritos-${UpcomingLogic.cxFirstStartlistCategory(race)}")
        UpcomingMaterialKind.RESULTS -> onOpenCxRace(race, null)
        UpcomingMaterialKind.VIDEOS -> onOpenCxRace(race, "videos")
        // Libro de ruta y mapa abren su documento, no la ficha.
        UpcomingMaterialKind.GUIDE -> race.assets
            .firstOrNull { it.type == "technicalGuide" && !it.url.isNullOrEmpty() }
            ?.url?.let { openExternalUrl(context, it) }
            ?: onOpenCxRace(race, "programme")
        UpcomingMaterialKind.MAP -> race.assets
            .firstOrNull { it.type == "map" && !it.url.isNullOrEmpty() }
            ?.url?.let { openExternalUrl(context, it) }
            ?: onOpenCxRace(race, "programme")
        // TV: el Programa se desplaza a su panel de TV.
        UpcomingMaterialKind.TV -> onOpenCxRace(race, "tv")
        else -> onOpenCxRace(race, "programme")
    }
}

// MARK: - Cuerpo Carretera

@Composable
private fun UpcomingRoadBody(
    sections: UpcomingSections<UpcomingRoadEvent>,
    todayKey: String,
    femaleOnlyFilter: Boolean,
    isWide: Boolean,
    onOpenToday: (String?) -> Unit,
    onOpenCalendar: () -> Unit,
    onOpenResults: () -> Unit,
    onShowPlaceholder: (UpcomingRoadEvent) -> Unit,
    resultRaceIds: Set<String>,
    resultDayIds: Set<String>,
    media: UpcomingMediaFacts,
    navController: NavController,
) {
    if (sections.isEmpty) {
        UpcomingEmptyState()
        return
    }
    val hasWeek = sections.week.isNotEmpty()
    val hasLater = !sections.later.isEmpty
    val hasRecent = sections.recent.isNotEmpty()
    val roadFeatureSpan = UpcomingLogic.featureSpan(sections.later.feature.map { it.startDate to it.endDate })
    val canPairNextAndLater = isWide &&
        hasWeek &&
        sections.weekIsNext &&
        hasLater &&
        sections.week.size == 1 &&
        sections.week[0].cards.size == 1 &&
        sections.week[0].grouped.isEmpty() &&
        sections.later.feature.isNotEmpty() &&
        roadFeatureSpan != null

    fun openRoadRace(event: UpcomingRoadEvent) {
        if (!UpcomingLogic.roadHasInfo(event)) {
            onShowPlaceholder(event)
            return
        }
        // Sin jornadas publicadas pero con inscritos: la lista, sin aviso ni
        // una ficha de Competición vacía.
        UpcomingLogic.roadDirectStartlistRace(event)?.let { listRace ->
            navController.navigate(Routes.startlist(listRace.id, fromPlaceholder = true))
            return
        }
        val target = UpcomingLogic.roadOpenTarget(event)
        val single = event.singleDay
        if (single != null) navController.navigate(Routes.stage(single.id, raceId = target.id, title = event.localizedName))
        else navController.navigate(Routes.race(target.id))
    }

    fun openRoadMaterial(event: UpcomingRoadEvent, kind: UpcomingMaterialKind) {
        if (kind != UpcomingMaterialKind.RESULTS && !UpcomingLogic.roadHasInfo(event)) {
            onShowPlaceholder(event)
            return
        }
        if (kind != UpcomingMaterialKind.RESULTS && UpcomingLogic.roadDirectStartlistRace(event) != null) {
            openRoadRace(event)
            return
        }
        val target = UpcomingLogic.roadOpenTarget(event)
        when (kind) {
            UpcomingMaterialKind.LIST -> {
                val listRace = if (event.isGroup) {
                    event.members.firstOrNull { !it.startlistImportedAt.isNullOrEmpty() } ?: target
                } else {
                    event.race
                }
                navController.navigate(Routes.startlist(listRace.id))
            }
            UpcomingMaterialKind.ROUTE -> navController.navigate(Routes.race(target.id))
            UpcomingMaterialKind.PROFILE -> {
                val single = event.singleDay
                val day = UpcomingLogic.roadMaterialDay(event, UpcomingMaterialKind.PROFILE, todayKey, resultDayIds)
                when {
                    day != null -> navController.navigate(Routes.elevationProfile(day.id))
                    single != null -> navController.navigate(Routes.elevationProfile(single.id))
                    else -> navController.navigate(Routes.race(target.id))
                }
            }
            UpcomingMaterialKind.TV -> {
                val single = event.singleDay
                val day = UpcomingLogic.roadMaterialDay(event, UpcomingMaterialKind.TV, todayKey, resultDayIds)
                    ?: single
                    ?: event.liveDays.minWithOrNull(compareBy({ it.dateKey }, { it.stageNumber ?: 0 }))
                if (day != null) {
                    navController.navigate(
                        Routes.stage(day.id, raceId = target.id, title = event.localizedName, section = "tv"),
                    )
                } else {
                    navController.navigate(Routes.race(target.id))
                }
            }
            UpcomingMaterialKind.VIDEOS -> {
                val day = UpcomingLogic.roadVideoDay(event, media, todayKey)
                if (day != null) navController.navigate(Routes.stage(day.id, raceId = target.id, title = event.localizedName, section = "videos"))
                else navController.navigate(Routes.race(target.id))
            }
            UpcomingMaterialKind.START_ORDER -> {
                val day = UpcomingLogic.roadStartOrderDay(event, todayKey, resultDayIds)
                if (day != null) navController.navigate(Routes.startOrder(day.id))
                else navController.navigate(Routes.race(target.id))
            }
            // «Así está la carrera»: la General de la última etapa con resultados.
            UpcomingMaterialKind.RESULTS -> navController.navigate(
                if (UpcomingLogic.roadStandings(event, resultDayIds, todayKey)) Routes.results(event.race.id, classKind = "gc")
                else Routes.results(event.race.id),
            )
            else -> navController.navigate(Routes.race(target.id))
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = CCLayout.PageSide,
            end = CCLayout.PageSide,
            top = CCLayout.PageTop,
            bottom = 28.dp,
        ),
    ) {
        if (canPairNextAndLater && roadFeatureSpan != null) {
            val weekDay = sections.week[0]
            pairedNextAndLaterItem(
                keyPrefix = "road",
                weekDateKey = weekDay.date,
                featureSpan = roadFeatureSpan,
                todayKey = todayKey,
                weekCard = { cardModifier ->
                    val event = weekDay.cards[0]
                    RoadUpcomingCard(
                        modifier = cardModifier,
                        event = event,
                        todayKey = todayKey,
                        countdown = null,
                        underway = UpcomingLogic.isUnderway(event.startDate, todayKey),
                        dateKey = weekDay.date,
                        resultRaceIds = resultRaceIds,
                        resultDayIds = resultDayIds,
                        media = media,
                        femaleOnlyFilter = femaleOnlyFilter,
                        onOpenRace = { openRoadRace(event) },
                        onOpenMaterial = { kind -> openRoadMaterial(event, kind) },
                        onOpenMember = ::openRoadRace,
                        onOpenMemberMaterial = ::openRoadMaterial,
                    )
                },
                featureCard = { cardModifier ->
                    val event = sections.later.feature[0]
                    RoadUpcomingCard(
                        modifier = cardModifier,
                        event = event,
                        todayKey = todayKey,
                        countdown = null,
                        showSpan = !roadFeatureSpan.range,
                        resultRaceIds = resultRaceIds,
                        resultDayIds = resultDayIds,
                        media = media,
                        femaleOnlyFilter = femaleOnlyFilter,
                        onOpenRace = { openRoadRace(event) },
                        onOpenMaterial = { kind -> openRoadMaterial(event, kind) },
                        onOpenMember = ::openRoadRace,
                        onOpenMemberMaterial = ::openRoadMaterial,
                    )
                },
            )
        } else if (hasWeek) {
            item(key = "road_band_week") {
                BandHeader(
                    title = if (sections.weekIsNext) {
                        LocaleHolder.t("Próxima cita", "Next event")
                    } else {
                        LocaleHolder.t("Esta semana", "This week")
                    },
                    isFirst = true,
                )
            }
            upcomingWeekItems(
                keyPrefix = "road",
                days = sections.week,
                todayKey = todayKey,
                isWide = isWide,
                cardContent = { day, event, cardModifier ->
                    RoadUpcomingCard(
                        modifier = cardModifier,
                        event = event,
                        todayKey = todayKey,
                        countdown = null,
                        underway = UpcomingLogic.isUnderway(event.startDate, todayKey),
                        dateKey = day.date,
                        resultRaceIds = resultRaceIds,
                        resultDayIds = resultDayIds,
                        media = media,
                        femaleOnlyFilter = femaleOnlyFilter,
                        onOpenRace = { openRoadRace(event) },
                        onOpenMaterial = { kind -> openRoadMaterial(event, kind) },
                        onOpenMember = ::openRoadRace,
                        onOpenMemberMaterial = ::openRoadMaterial,
                    )
                },
                groupedContent = { day ->
                    if (day.grouped.isNotEmpty()) {
                        GroupedRacesLine(
                            countLabel = UpcomingLogic.roadGroupedLabel(day.grouped),
                            items = day.grouped.map { GroupedRaceItem(it.id, it.localizedName, it.isGroup || UpcomingLogic.roadHasInfo(it)) },
                            onTapCount = { onOpenToday(day.date) },
                            onTapRace = { id ->
                                // Un campeonato agrupado lleva al día en Hoy, donde están todas sus pruebas.
                                day.grouped.firstOrNull { it.id == id }?.let { if (it.isGroup) onOpenToday(day.date) else openRoadRace(it) }
                            },
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                },
            )
        }

        if (hasLater) {
            val featureCards = if (canPairNextAndLater) sections.later.feature.drop(1) else sections.later.feature
            if (!canPairNextAndLater) {
                item(key = "road_band_later") {
                    BandHeader(LocaleHolder.t("Más adelante", "Later"), isFirst = !hasWeek)
                }
                if (roadFeatureSpan != null) {
                    item(key = "road_later_feature") {
                        Column(modifier = Modifier.padding(bottom = if (sections.later.rows.isEmpty()) 0.dp else 12.dp)) {
                            FeatureHeader(roadFeatureSpan, todayKey)
                            CardsGrid(
                                items = featureCards,
                                isWide = isWide,
                            ) { event, cardModifier ->
                                RoadUpcomingCard(
                                    modifier = cardModifier,
                                    event = event,
                                    todayKey = todayKey,
                                    countdown = null,
                                    showSpan = !roadFeatureSpan.range,
                                    resultRaceIds = resultRaceIds,
                                    resultDayIds = resultDayIds,
                                    media = media,
                                    femaleOnlyFilter = femaleOnlyFilter,
                                    onOpenRace = { openRoadRace(event) },
                                    onOpenMaterial = { kind -> openRoadMaterial(event, kind) },
                                    onOpenMember = ::openRoadRace,
                                    onOpenMemberMaterial = ::openRoadMaterial,
                                )
                            }
                            if (sections.later.featureGrouped.isNotEmpty()) {
                                GroupedRacesLine(
                                    countLabel = UpcomingLogic.roadGroupedLabel(sections.later.featureGrouped),
                                    items = sections.later.featureGrouped.map { GroupedRaceItem(it.id, it.localizedName, it.isGroup || UpcomingLogic.roadHasInfo(it)) },
                                    onTapCount = { onOpenToday(roadFeatureSpan.start) },
                                    onTapRace = { id ->
                                        sections.later.featureGrouped.firstOrNull { it.id == id }?.let { if (it.isGroup) onOpenToday(roadFeatureSpan.start) else openRoadRace(it) }
                                    },
                                    modifier = Modifier.padding(top = 8.dp),
                                )
                            }
                        }
                    }
                }
            } else if (roadFeatureSpan != null && (featureCards.isNotEmpty() || sections.later.featureGrouped.isNotEmpty())) {
                item(key = "road_later_feature_rest") {
                    Column(
                        modifier = Modifier.padding(
                            top = 12.dp,
                            bottom = if (sections.later.rows.isEmpty()) 0.dp else 12.dp,
                        ),
                    ) {
                        if (featureCards.isNotEmpty()) {
                            CardsGrid(
                                items = featureCards,
                                isWide = isWide,
                            ) { event, cardModifier ->
                                RoadUpcomingCard(
                                    modifier = cardModifier,
                                    event = event,
                                    todayKey = todayKey,
                                    countdown = null,
                                    showSpan = !roadFeatureSpan.range,
                                    resultRaceIds = resultRaceIds,
                                    resultDayIds = resultDayIds,
                                    media = media,
                                    femaleOnlyFilter = femaleOnlyFilter,
                                    onOpenRace = { openRoadRace(event) },
                                    onOpenMaterial = { kind -> openRoadMaterial(event, kind) },
                                    onOpenMember = ::openRoadRace,
                                    onOpenMemberMaterial = ::openRoadMaterial,
                                )
                            }
                        }
                        if (sections.later.featureGrouped.isNotEmpty()) {
                            GroupedRacesLine(
                                countLabel = UpcomingLogic.roadGroupedLabel(sections.later.featureGrouped),
                                items = sections.later.featureGrouped.map { GroupedRaceItem(it.id, it.localizedName, it.isGroup || UpcomingLogic.roadHasInfo(it)) },
                                onTapCount = { onOpenToday(roadFeatureSpan.start) },
                                onTapRace = { id ->
                                    sections.later.featureGrouped.firstOrNull { it.id == id }?.let { if (it.isGroup) onOpenToday(roadFeatureSpan.start) else openRoadRace(it) }
                                },
                                modifier = Modifier.padding(top = 8.dp),
                            )
                        }
                    }
                }
            }
            if (sections.later.rows.isNotEmpty()) {
                item(key = "road_later_rows") {
                    CCCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = if (canPairNextAndLater && featureCards.isEmpty() && sections.later.featureGrouped.isEmpty()) 12.dp else 0.dp),
                    ) {
                        Column {
                            sections.later.rows.forEachIndexed { idx, event ->
                                if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                RoadCompactRow(
                                    event = event,
                                    todayKey = todayKey,
                                    femaleOnlyFilter = femaleOnlyFilter,
                                    isWide = isWide,
                                    recent = false,
                                    resultRaceIds = resultRaceIds,
                                    media = media,
                                    onOpenRace = { openRoadRace(event) },
                                    onOpenMaterial = { kind -> openRoadMaterial(event, kind) },
                                    onOpenMember = ::openRoadRace,
                                    onOpenMemberMaterial = ::openRoadMaterial,
                                )
                            }
                        }
                    }
                }
            }
            item(key = "road_later_btn") {
                BandFooterButton(LocaleHolder.t("Calendario completo", "Full calendar")) {
                    onOpenCalendar()
                }
            }
        }

        if (hasRecent) {
            item(key = "road_band_recent") {
                BandHeader(LocaleHolder.t("Recientes", "Recent"), isFirst = !hasWeek && !hasLater)
            }
            item(key = "road_recent_rows") {
                CCCard(modifier = Modifier.fillMaxWidth()) {
                    Column {
                        sections.recent.forEachIndexed { idx, event ->
                            if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                            RoadCompactRow(
                                event = event,
                                todayKey = todayKey,
                                femaleOnlyFilter = femaleOnlyFilter,
                                isWide = isWide,
                                recent = true,
                                media = media,
                                onOpenRace = { navController.navigate(Routes.results(event.race.id)) },
                                onOpenMaterial = { kind -> openRoadMaterial(event, kind) },
                                onOpenMember = { member -> navController.navigate(Routes.results(member.race.id)) },
                                onOpenMemberMaterial = ::openRoadMaterial,
                            )
                        }
                    }
                }
            }
            item(key = "road_recent_btn") {
                BandFooterButton(LocaleHolder.t("Todos los resultados", "All results")) {
                    onOpenResults()
                }
            }
        }
    }
}

// MARK: - Cabeceras de franja, día y rejilla

@Composable
private fun BandHeader(title: String, isFirst: Boolean) {
    Column(modifier = Modifier.fillMaxWidth()) {
        if (!isFirst) {
            Spacer(Modifier.height(20.dp))
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Spacer(Modifier.height(12.dp))
        }
        Text(
            text = title,
            style = CCText.S20,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier
                .padding(bottom = 6.dp)
                .semantics { heading() },
        )
    }
}

@Composable
private fun DayHeader(
    dateKey: String,
    todayKey: String,
    isFirstDay: Boolean,
    modifier: Modifier = Modifier,
) {
    val isToday = dateKey == todayKey
    val primary = if (isToday) LocaleHolder.t("Hoy", "Today") else UpcomingLogic.weekdayDay(dateKey)
    val secondary = if (isToday) UpcomingLogic.weekdayDay(dateKey) else UpcomingLogic.whenText(dateKey, todayKey)
    val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val accentColor = if (isDark) CCColors.DarkAccent else CCColors.LightAccentText

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = if (isFirstDay) 4.dp else 18.dp, bottom = 6.dp)
            .semantics(mergeDescendants = true) { heading() },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            text = primary,
            style = CCText.S14,
            fontWeight = FontWeight.SemiBold,
            color = if (isToday) accentColor else MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        MetaSeparator(style = CCText.S14)
        Text(
            text = secondary,
            style = CCText.S14,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** Cabecera de la destacada de «Más adelante», como la de un día de «Esta semana»: la fecha (o el rango) y la cuenta atrás. */
@Composable
private fun FeatureHeader(span: UpcomingLogic.FeatureSpan, todayKey: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp, bottom = 6.dp)
            .semantics(mergeDescendants = true) { heading() },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            text = UpcomingLogic.featureDate(span.start, span.end),
            style = CCText.S14,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        MetaSeparator(style = CCText.S14)
        Text(
            text = UpcomingLogic.whenText(span.start, todayKey),
            style = CCText.S14,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/**
 * En ancho (`isWide`), si «Próxima cita» ocupa una sola tarjeta y «Más adelante»
 * tiene destacada, ambas franjas arrancan en la primera fila para evitar el
 * hueco de la columna derecha.
 */
private fun androidx.compose.foundation.lazy.LazyListScope.pairedNextAndLaterItem(
    keyPrefix: String,
    weekDateKey: String,
    featureSpan: UpcomingLogic.FeatureSpan,
    todayKey: String,
    weekCard: @Composable (Modifier) -> Unit,
    featureCard: @Composable (Modifier) -> Unit,
) {
    item(key = "${keyPrefix}_paired_next_later") {
        Row(
            modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Max),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column(modifier = Modifier.weight(1f).fillMaxHeight()) {
                BandHeader(LocaleHolder.t("Próxima cita", "Next event"), isFirst = true)
                DayHeader(dateKey = weekDateKey, todayKey = todayKey, isFirstDay = true)
                weekCard(Modifier.fillMaxWidth().weight(1f))
            }
            Column(modifier = Modifier.weight(1f).fillMaxHeight()) {
                BandHeader(LocaleHolder.t("Más adelante", "Later"), isFirst = true)
                FeatureHeader(featureSpan, todayKey)
                featureCard(Modifier.fillMaxWidth().weight(1f))
            }
        }
    }
}

/**
 * En tablet/ancho (`isWide`), fluye las pruebas de «Esta semana» en una
 * rejilla continua de 2 columnas rellenando huecos libres con el día
 * siguiente, con cabeceras alineadas, la misma altura por fila y tope
 * estricto del 50 % si queda una tarjeta impar (espejo exacto de Web e iOS).
 */
private data class WeekGridSlot<T>(
    val day: app.calendariociclismo.android.util.UpcomingDaySection<T>,
    val item: T,
    val indexInDay: Int,
    val isFirstInDay: Boolean,
)

private fun <T> androidx.compose.foundation.lazy.LazyListScope.upcomingWeekItems(
    keyPrefix: String,
    days: List<app.calendariociclismo.android.util.UpcomingDaySection<T>>,
    todayKey: String,
    isWide: Boolean,
    cardContent: @Composable (app.calendariociclismo.android.util.UpcomingDaySection<T>, T, Modifier) -> Unit,
    groupedContent: @Composable (app.calendariociclismo.android.util.UpcomingDaySection<T>) -> Unit,
) {
    if (!isWide) {
        days.forEachIndexed { dayIndex, day ->
            item(key = "${keyPrefix}_day_hdr_${day.date}") {
                DayHeader(dateKey = day.date, todayKey = todayKey, isFirstDay = dayIndex == 0)
            }
            item(key = "${keyPrefix}_day_cards_${day.date}") {
                CardsGrid(items = day.cards, isWide = false) { entry, cardModifier ->
                    cardContent(day, entry, cardModifier)
                }
            }
            if (day.grouped.isNotEmpty()) {
                item(key = "${keyPrefix}_day_grouped_${day.date}") { groupedContent(day) }
            }
        }
        return
    }

    var rowOrdinal = 0
    val pending = mutableListOf<WeekGridSlot<T>>()

    fun flushRow(groupedDay: app.calendariociclismo.android.util.UpcomingDaySection<T>? = null) {
        if (pending.isNotEmpty()) {
            val rowSlots = pending.toList()
            pending.clear()
            val isFirstRow = rowOrdinal == 0
            rowOrdinal++
            val rowKey = "${keyPrefix}_week_row_${rowSlots.joinToString("_") { "${it.day.date}_${it.indexInDay}" }}"
            item(key = rowKey) {
                StrictAdaptiveGridRow(
                    items = rowSlots.withIndex().toList(),
                    columns = 2,
                    horizontalSpacing = 12.dp,
                    modifier = Modifier.padding(top = if (isFirstRow) 0.dp else 14.dp),
                ) { indexed, slotModifier ->
                    val slot = indexed.value
                    val showHeader = slot.isFirstInDay || indexed.index == 0
                    Column(modifier = slotModifier) {
                        DayHeader(
                            dateKey = slot.day.date,
                            todayKey = todayKey,
                            isFirstDay = true,
                            modifier = if (showHeader) Modifier else Modifier.alpha(0f).clearAndSetSemantics {},
                        )
                        cardContent(slot.day, slot.item, Modifier.fillMaxWidth().weight(1f))
                    }
                }
            }
        }
        if (groupedDay != null) {
            item(key = "${keyPrefix}_day_grouped_${groupedDay.date}") { groupedContent(groupedDay) }
        }
    }

    days.forEach { day ->
        if (day.cards.isEmpty()) {
            flushRow()
            if (day.grouped.isNotEmpty()) {
                val isFirst = rowOrdinal == 0
                rowOrdinal++
                item(key = "${keyPrefix}_day_hdr_${day.date}") {
                    DayHeader(dateKey = day.date, todayKey = todayKey, isFirstDay = isFirst)
                }
                item(key = "${keyPrefix}_day_grouped_${day.date}") { groupedContent(day) }
            }
        } else {
            day.cards.forEachIndexed { idx, entry ->
                pending.add(WeekGridSlot(day = day, item = entry, indexInDay = idx, isFirstInDay = idx == 0))
                val isLastWithGrouped = idx == day.cards.lastIndex && day.grouped.isNotEmpty()
                if (pending.size == 2 || isLastWithGrouped) {
                    flushRow(groupedDay = if (isLastWithGrouped) day else null)
                }
            }
        }
    }
    flushRow()
}

@Composable
private fun <T> CardsGrid(
    items: List<T>,
    isWide: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable (T, Modifier) -> Unit,
) {
    // En ancho, dos columnas estrictas (tope 50 % incluso con 1 tarjeta impar + misma altura por fila).
    if (isWide) {
        Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items.chunked(2).forEach { pair ->
                StrictAdaptiveGridRow(
                    items = pair,
                    columns = 2,
                    horizontalSpacing = 12.dp,
                ) { item, itemModifier ->
                    content(item, itemModifier)
                }
            }
        }
    } else {
        Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items.forEach { item -> content(item, Modifier) }
        }
    }
}

@Composable
private fun BandFooterButton(label: String, onClick: () -> Unit) {
    val haptic = rememberHaptics()
    Box(
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        OutlinedButton(
            onClick = {
                haptic(Haptics.Event.Navigation)
                onClick()
            },
            shape = RoundedCornerShape(CCRadius.Control),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            colors = ButtonDefaults.outlinedButtonColors(
                containerColor = MaterialTheme.colorScheme.surface,
                contentColor = MaterialTheme.colorScheme.onSurface,
            ),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            modifier = Modifier.heightIn(min = 36.dp),
        ) {
            Text(text = label, style = CCText.S14, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun UpcomingEmptyState() {
    Box(Modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
        Text(
            text = LocaleHolder.t("No hay carreras programadas en los próximos días.", "No races scheduled in the coming days."),
            style = CCText.S14,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

// MARK: - Tarjetas (Esta semana y Destacada de Más adelante)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CxUpcomingCard(
    modifier: Modifier = Modifier,
    race: CxRace,
    round: CxRound?,
    countdown: String?,
    abbreviated: Boolean,
    onOpenRace: () -> Unit,
    onOpenMaterial: (UpcomingMaterialKind) -> Unit,
    underway: Boolean = false,
    showSpan: Boolean = true,
    media: UpcomingMediaFacts,
) {
    val haptic = rememberHaptics()
    val name = cxRaceName(race)
    val badge = CxPresentation.raceClass(race.raceClass, LocaleHolder.current.language == "en")
    val logoUrl = UpcomingLogic.cxEffectiveLogoUrl(race)
    val flagIsLogo = UpcomingLogic.cxFlagIsLogo(race)
    val clickable = UpcomingLogic.cxHasInfo(race)
    val materials = remember(race, LocaleHolder.currentState, underway, media) {
        UpcomingLogic.withResults(UpcomingLogic.cxMaterials(race, media), underway, UpcomingLogic.cxHasInfo(race), CyclocrossLogic.hasClassifications(race))
    }
    val subText = buildCxSubLine(race, round, countdown, abbreviated, underway, showSpan)

    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val isPhone = adaptiveInfo.widthClass == AdaptiveWidthClass.Compact
    val horizontalPad = if (isPhone) 16.dp else 20.dp
    val verticalPad = if (isPhone) 12.dp else 16.dp

    CCCard(modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = horizontalPad, vertical = verticalPad),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                CardLogoBlock(
                    logoUrl = logoUrl,
                    countryCode = race.countryCode,
                    flagIsLogo = flagIsLogo,
                    showsFlag = !race.countryCode.isNullOrBlank(),
                )
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .then(
                            if (clickable) {
                                Modifier.clickable(role = Role.Button) {
                                    haptic(Haptics.Event.Navigation)
                                    onOpenRace()
                                }
                            } else {
                                Modifier
                            },
                        ),
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = name,
                            style = CCText.S16,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        if (!flagIsLogo && !race.countryCode.isNullOrBlank()) {
                            CountryFlag(countryCode = race.countryCode, height = 12.dp, outlined = true)
                        }
                        CategoryBadge(category = badge, height = 20.dp)
                    }
                    if (subText.isNotEmpty()) {
                        Text(
                            text = subText,
                            style = CCText.S14,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            inlineContent = metaSeparatorContent(),
                        )
                    }
                }
            }
            if (materials.isNotEmpty()) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    materials.forEach { mat ->
                        MaterialChipButton(mat, clickable = clickable) { onOpenMaterial(mat.kind) }
                    }
                }
            }
        }
    }
}

@Composable
private fun groupStateLabel(expanded: Boolean): String =
    stringResource(if (expanded) R.string.season_challenge_expanded else R.string.season_challenge_collapsed)

@Composable
private fun GroupChevron(expanded: Boolean) {
    Icon(
        imageVector = CCIcons.ChevronRight,
        contentDescription = null,
        tint = MaterialTheme.colorScheme.outline,
        modifier = Modifier.size(18.dp).rotate(if (expanded) 90f else 0f),
    )
}

/** Pruebas de un campeonato agrupado bajo su fila, con el nombre sin el del campeonato («CRI femenina»). */
@Composable
private fun RoadGroupMembers(
    event: UpcomingRoadEvent,
    todayKey: String,
    recent: Boolean,
    onOpenMember: (UpcomingRoadEvent) -> Unit,
    onOpenMemberMaterial: (UpcomingRoadEvent, UpcomingMaterialKind) -> Unit,
    resultRaceIds: Set<String> = emptySet(),
    media: UpcomingMediaFacts,
) {
    val members = remember(event) { UpcomingLogic.roadMemberEvents(event) }
    Column(modifier = Modifier.fillMaxWidth()) {
        members.forEach { member ->
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Box(modifier = Modifier.padding(start = 16.dp)) {
            RoadCompactRow(
                event = member,
                todayKey = todayKey,
                femaleOnlyFilter = false,
                isWide = false,
                recent = recent,
                onOpenRace = { onOpenMember(member) },
                onOpenMaterial = { kind -> onOpenMemberMaterial(member, kind) },
                onOpenMember = onOpenMember,
                onOpenMemberMaterial = onOpenMemberMaterial,
                resultRaceIds = resultRaceIds,
                media = media,
                memberName = SeasonChallengeLogic.nameInGroup(member.race),
            )
            }
        }
    }
}

@Composable
private fun buildCxSubLine(
    race: CxRace,
    round: CxRound?,
    countdown: String?,
    abbreviated: Boolean,
    underway: Boolean = false,
    showSpan: Boolean = true,
): AnnotatedString {
    val textPrimary = MaterialTheme.colorScheme.onSurface
    val textMuted = MaterialTheme.colorScheme.onSurfaceVariant
    val venue = CxPresentation.venueLabel(race)
    val (start, end) = UpcomingLogic.cxSpan(race)
    // Con la prueba en marcha, el rango de días lo sustituye «En marcha» (countdown).
    // Con el rango ya en la cabecera de la destacada (`showSpan` falso), la tarjeta no lo repite.
    val spanLabel = if (underway || !showSpan) "" else UpcomingLogic.spanText(start, end)
    val catCount = race.categories.count { it.category in CyclocrossLogic.categories }
    val parts = mutableListOf<AnnotatedString.Builder.() -> Unit>()

    race.tournament?.let { tournament ->
        val fullName = if (LocaleHolder.shouldShowEnglishContent && !tournament.nameEn.isNullOrBlank()) {
            tournament.nameEn
        } else {
            tournament.name
        }
        val tName = if (abbreviated) UpcomingLogic.shortTournamentName(tournament) ?: fullName else fullName
        val rLabel = CxPresentation.roundLabel(round)
        parts.add {
            withStyle(SpanStyle(color = textPrimary, fontWeight = FontWeight.SemiBold)) {
                append(tName)
            }
        }
        if (rLabel != null) {
            parts.add {
                withStyle(SpanStyle(color = textMuted, fontWeight = FontWeight.SemiBold)) {
                    append(rLabel)
                }
            }
        }
    }
    if (!venue.isNullOrBlank()) {
        parts.add { withStyle(SpanStyle(color = textMuted)) { append(venue) } }
    }
    if (spanLabel.isNotEmpty()) {
        parts.add { withStyle(SpanStyle(color = textMuted)) { append(spanLabel) } }
    }
    if (catCount > 0) {
        val catLabel = if (catCount == 1) LocaleHolder.t("1 categoría", "1 category") else LocaleHolder.t("$catCount categorías", "$catCount categories")
        parts.add { withStyle(SpanStyle(color = textMuted)) { append(catLabel) } }
    }
    if (!countdown.isNullOrEmpty()) {
        parts.add {
            withStyle(SpanStyle(color = textMuted, fontWeight = FontWeight.SemiBold)) { append(countdown) }
        }
    }
    return buildAnnotatedString {
        parts.forEachIndexed { idx, part ->
            if (idx > 0) appendMetaSeparator()
            part()
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RoadUpcomingCard(
    modifier: Modifier = Modifier,
    event: UpcomingRoadEvent,
    todayKey: String,
    countdown: String?,
    femaleOnlyFilter: Boolean,
    onOpenRace: () -> Unit,
    onOpenMaterial: (UpcomingMaterialKind) -> Unit,
    onOpenMember: (UpcomingRoadEvent) -> Unit,
    onOpenMemberMaterial: (UpcomingRoadEvent, UpcomingMaterialKind) -> Unit,
    underway: Boolean = false,
    dateKey: String? = null,
    showSpan: Boolean = true,
    resultRaceIds: Set<String> = emptySet(),
    resultDayIds: Set<String> = emptySet(),
    media: UpcomingMediaFacts,
) {
    val haptic = rememberHaptics()
    val name = event.localizedName
    val flagIsLogo = UpcomingLogic.roadFlagIsLogo(event)
    val showsFlag = UpcomingLogic.roadShowsFlag(event)
    val femaleMark = UpcomingLogic.roadNeedsFemaleMark(event, femaleOnlyFilter)
    // Un campeonato agrupado se despliega con sus pruebas, como en Temporada, en lugar de abrir una cualquiera.
    val isGroup = event.isGroup
    var expanded by rememberSaveable(event.id) { mutableStateOf(false) }
    val clickable = isGroup || UpcomingLogic.roadHasInfo(event)
    val materials = remember(event, LocaleHolder.currentState, underway, resultRaceIds, resultDayIds, media, todayKey) {
        if (isGroup) emptyList() else UpcomingLogic.withResults(
            UpcomingLogic.roadMaterials(event, media, todayKey),
            underway,
            // Sin jornadas no hay ficha de competición: la carrera en marcha
            // abre sus inscritos y no lleva el trofeo de Resultados.
            event.liveDays.isNotEmpty(),
            UpcomingLogic.roadHasResults(event, resultRaceIds),
            standings = UpcomingLogic.roadStandings(event, resultDayIds, todayKey),
        )
    }
    val subText = buildRoadSubLine(event, countdown, dateKey, todayKey, showSpan)

    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    val isPhone = adaptiveInfo.widthClass == AdaptiveWidthClass.Compact
    val horizontalPad = if (isPhone) 16.dp else 20.dp
    val verticalPad = if (isPhone) 12.dp else 16.dp

    CCCard(modifier = modifier.fillMaxWidth()) {
      Column {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = horizontalPad, vertical = verticalPad),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                CardLogoBlock(
                    logoUrl = event.logoUrl,
                    countryCode = event.countryCode,
                    flagIsLogo = flagIsLogo,
                    showsFlag = showsFlag,
                )
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clickable(role = Role.Button) {
                            haptic(if (clickable) Haptics.Event.Navigation else Haptics.Event.Selection)
                            onOpenRace()
                        },
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = name,
                            style = CCText.S16,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        if (!flagIsLogo && showsFlag && !event.countryCode.isNullOrBlank()) {
                            CountryFlag(countryCode = event.countryCode, height = 12.dp, outlined = true)
                        }
                        CategoryBadge(category = event.uciCategory, height = 20.dp)
                        if (femaleMark) FemaleBadge(height = 20.dp)
                        if (isGroup) GroupChevron(expanded)
                    }
                    if (subText.isNotEmpty()) {
                        Text(
                            text = subText,
                            style = CCText.S14,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            inlineContent = metaSeparatorContent(),
                        )
                    }
                }
            }
            if (materials.isNotEmpty()) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    materials.forEach { mat ->
                        MaterialChipButton(mat, clickable = clickable) { onOpenMaterial(mat.kind) }
                    }
                }
            }
        }
      }
    }
}

/**
 * Bajo la cabecera de hoy (`dateKey == todayKey`), la etapa de ese día («Etapa 3», «Etapa 3A/3B», «Prólogo», «Descanso»);
 * en días futuros, sin día (la destacada de «Más adelante») o sin jornada numerada ese día, el recuento de etapas.
 */
@Composable
private fun buildRoadSubLine(
    event: UpcomingRoadEvent,
    countdown: String?,
    dateKey: String? = null,
    todayKey: String = "",
    showSpan: Boolean = true,
): AnnotatedString {
    val textPrimary = MaterialTheme.colorScheme.onSurface
    val textMuted = MaterialTheme.colorScheme.onSurfaceVariant
    val spanLabel = if (showSpan) UpcomingLogic.spanText(event.startDate, event.endDate) else ""
    val stages = event.liveDays.size
    val parts = mutableListOf<AnnotatedString.Builder.() -> Unit>()

    if (spanLabel.isNotEmpty()) {
        parts.add { withStyle(SpanStyle(color = textPrimary, fontWeight = FontWeight.Bold)) { append(spanLabel) } }
    }
    if (event.isStageRace && stages > 0) {
        val onDate = if (dateKey != null && dateKey == todayKey) {
            UpcomingLogic.roadStagesOnDate(event, dateKey)
        } else null
        val label = when (onDate) {
            UpcomingLogic.RoadDayStages.Rest -> LocaleHolder.t("Descanso", "Rest day")
            is UpcomingLogic.RoadDayStages.Stages -> UpcomingLogic.roadStagesText(
                onDate.list, LocaleHolder.t("Etapa", "Stage"), LocaleHolder.t("Prólogo", "Prologue"),
            )
            else -> if (stages == 1) LocaleHolder.t("1 etapa", "1 stage") else LocaleHolder.t("$stages etapas", "$stages stages")
        }
        parts.add { withStyle(SpanStyle(color = textMuted)) { append(label) } }
    }
    if (!countdown.isNullOrEmpty()) {
        parts.add { withStyle(SpanStyle(color = textMuted, fontWeight = FontWeight.SemiBold)) { append(countdown) } }
    }
    return buildAnnotatedString {
        parts.forEachIndexed { idx, part ->
            if (idx > 0) appendMetaSeparator()
            part()
        }
    }
}

// MARK: - Filas compactas (Más adelante y Recientes)

@Composable
private fun CxCompactRow(
    race: CxRace,
    round: CxRound?,
    todayKey: String,
    isWide: Boolean,
    recent: Boolean,
    onOpenRace: () -> Unit,
    onOpenMaterial: (UpcomingMaterialKind) -> Unit,
    media: UpcomingMediaFacts,
) {
    val haptic = rememberHaptics()
    val (start, end) = UpcomingLogic.cxSpan(race)
    // Recientes no lleva cuenta atrás: cuántos días hace que se disputó no importa; el trofeo queda en el extremo derecho.
    val refDate = start
    val name = cxRaceName(race)
    val badge = CxPresentation.raceClass(race.raceClass, LocaleHolder.current.language == "en")
    val logoUrl = UpcomingLogic.cxEffectiveLogoUrl(race)
    val flagIsLogo = UpcomingLogic.cxFlagIsLogo(race)
    val clickable = UpcomingLogic.cxHasInfo(race)
    val materials = if (recent) {
        listOf(UpcomingMaterial(UpcomingMaterialKind.RESULTS, LocaleHolder.t("Resultados", "Results")))
    } else {
        remember(race, LocaleHolder.currentState, media) { UpcomingLogic.cxMaterials(race, media) }
    }

    if (isWide) {
        val placeText = buildCxRowPlace(race, round, abbreviated = false)
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = UpcomingLogic.rowDate(start, end),
                style = CCText.S14,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 2,
                modifier = Modifier.width(86.dp),
            )
            RowLogoBlock(logoUrl, race.countryCode, flagIsLogo, !race.countryCode.isNullOrBlank())
            Row(
                modifier = Modifier
                    .weight(1f)
                    .clickable(role = Role.Button) {
                        haptic(if (clickable) Haptics.Event.Navigation else Haptics.Event.Selection)
                        onOpenRace()
                    },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = name,
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                CategoryBadge(category = badge, height = 18.dp)
                if (placeText.isNotEmpty()) {
                    Text(
                        text = placeText,
                        style = CCText.S12,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        inlineContent = metaSeparatorContent(),
                        modifier = Modifier.weight(1f, fill = false),
                    )
                }
                if (!flagIsLogo && !race.countryCode.isNullOrBlank()) {
                    CountryFlag(countryCode = race.countryCode, height = 12.dp, outlined = true)
                }
            }
            RowMaterialsStrip(materials, isWide = true, clickable = clickable, onTap = onOpenMaterial)
            if (!recent) {
                Text(
                    text = UpcomingLogic.whenText(refDate, todayKey),
                    style = CCText.S12,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    modifier = Modifier.width(96.dp),
                )
            }
        }
    } else {
        val placeText = buildCxRowPlace(race, round, abbreviated = true)
        val showEndFlag = !flagIsLogo && !race.countryCode.isNullOrBlank()
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(modifier = Modifier.width(76.dp), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    text = UpcomingLogic.rowDateShort(start, end),
                    style = CCText.S12,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                )
                if (!recent) {
                    Text(
                        text = UpcomingLogic.whenTextLowercase(refDate, todayKey),
                        style = CCText.S12,
                        fontWeight = FontWeight.Normal,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                    )
                }
            }
            RowLogoBlock(logoUrl, race.countryCode, flagIsLogo, !race.countryCode.isNullOrBlank())
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clickable(role = Role.Button) {
                        haptic(if (clickable) Haptics.Event.Navigation else Haptics.Event.Selection)
                        onOpenRace()
                    },
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Text(
                        text = name,
                        style = CCText.S14,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    CategoryBadge(category = badge, height = 18.dp)
                }
                if (placeText.isNotEmpty() || showEndFlag) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                    ) {
                        if (placeText.isNotEmpty()) {
                            Text(
                                text = placeText,
                                style = CCText.S12,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                inlineContent = metaSeparatorContent(),
                                modifier = Modifier.weight(1f, fill = false),
                            )
                        }
                        if (showEndFlag) {
                            CountryFlag(countryCode = race.countryCode, height = 11.dp, outlined = true)
                        }
                    }
                }
            }
            // En pantalla estrecha, Más adelante no lleva iconos de materiales; Recientes conserva Resultados.
            if (recent) RowMaterialsStrip(materials, isWide = false, clickable = clickable, onTap = onOpenMaterial)
        }
    }
}

@Composable
private fun buildCxRowPlace(race: CxRace, round: CxRound?, abbreviated: Boolean): AnnotatedString {
    val textMuted = MaterialTheme.colorScheme.onSurfaceVariant
    val venue = CxPresentation.venueLabel(race)
    val parts = mutableListOf<AnnotatedString.Builder.() -> Unit>()
    race.tournament?.let { tournament ->
        val fullName = if (LocaleHolder.shouldShowEnglishContent && !tournament.nameEn.isNullOrBlank()) {
            tournament.nameEn
        } else {
            tournament.name
        }
        val tName = if (abbreviated) UpcomingLogic.shortTournamentName(tournament) ?: fullName else fullName
        val rLabel = CxPresentation.roundLabel(round)
        parts.add {
            withStyle(SpanStyle(color = textMuted)) {
                append(tName)
            }
        }
        if (rLabel != null) {
            parts.add {
                withStyle(SpanStyle(color = textMuted, fontWeight = FontWeight.SemiBold)) {
                    append(rLabel)
                }
            }
        }
    }
    if (!venue.isNullOrBlank()) {
        parts.add { withStyle(SpanStyle(color = textMuted)) { append(venue) } }
    }
    return buildAnnotatedString {
        parts.forEachIndexed { idx, part ->
            if (idx > 0) appendMetaSeparator()
            part()
        }
    }
}

@Composable
private fun RoadCompactRow(
    event: UpcomingRoadEvent,
    todayKey: String,
    femaleOnlyFilter: Boolean,
    isWide: Boolean,
    recent: Boolean,
    onOpenRace: () -> Unit,
    onOpenMaterial: (UpcomingMaterialKind) -> Unit,
    onOpenMember: (UpcomingRoadEvent) -> Unit,
    onOpenMemberMaterial: (UpcomingRoadEvent, UpcomingMaterialKind) -> Unit,
    resultRaceIds: Set<String> = emptySet(),
    memberName: String? = null,
    media: UpcomingMediaFacts,
) {
    val haptic = rememberHaptics()
    val refDate = event.startDate
    // Un campeonato agrupado se despliega con sus pruebas, como en Temporada; una prueba del desplegable lleva solo su nombre («CRI femenina»).
    val isGroup = event.isGroup
    var expanded by rememberSaveable(event.id) { mutableStateOf(false) }
    val groupStateText = if (isGroup) groupStateLabel(expanded) else ""
    val name = memberName ?: event.localizedName
    val flagIsLogo = UpcomingLogic.roadFlagIsLogo(event)
    val showsFlag = UpcomingLogic.roadShowsFlag(event)
    val femaleMark = UpcomingLogic.roadNeedsFemaleMark(event, femaleOnlyFilter)
    val clickable = isGroup || UpcomingLogic.roadHasInfo(event, recent = recent)
    val underway = UpcomingLogic.isUnderway(event.startDate, todayKey)
    val materials = if (isGroup) {
        emptyList()
    } else if (recent) {
        listOf(UpcomingMaterial(UpcomingMaterialKind.RESULTS, LocaleHolder.t("Resultados", "Results")))
    } else {
        remember(event, LocaleHolder.currentState, resultRaceIds, media, todayKey) {
            UpcomingLogic.withResults(
                UpcomingLogic.roadMaterials(event, media, todayKey),
                underway = false,
                hasInfo = event.liveDays.isNotEmpty(),
                hasResults = UpcomingLogic.roadHasResults(event, resultRaceIds),
            )
        }
    }

    Column(modifier = Modifier.fillMaxWidth()) {
    if (isWide) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = UpcomingLogic.rowDate(event.startDate, event.endDate),
                style = CCText.S14,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 2,
                modifier = Modifier.width(86.dp),
            )
            RowLogoBlock(event.logoUrl, event.countryCode, flagIsLogo, showsFlag)
            Row(
                modifier = Modifier
                    .weight(1f)
                    .then(if (isGroup) Modifier.semantics { stateDescription = groupStateText } else Modifier)
                    .clickable(role = Role.Button) {
                        haptic(if (isGroup || !clickable) Haptics.Event.Selection else Haptics.Event.Navigation)
                        if (isGroup) expanded = !expanded else onOpenRace()
                    },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = name,
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (memberName == null) CategoryBadge(category = event.uciCategory, height = 18.dp)
                if (memberName == null && femaleMark) FemaleBadge(height = 18.dp)
                if (!flagIsLogo && showsFlag && memberName == null) {
                    CountryFlag(countryCode = event.countryCode, height = 12.dp, outlined = true)
                }
                if (isGroup) GroupChevron(expanded)
            }
            RowMaterialsStrip(materials, isWide = true, clickable = clickable, onTap = onOpenMaterial)
            if (!recent) {
                Text(
                    text = UpcomingLogic.whenText(refDate, todayKey),
                    style = CCText.S12,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    modifier = Modifier.width(96.dp),
                )
            }
        }
    } else {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(modifier = Modifier.width(76.dp), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    text = UpcomingLogic.rowDateShort(event.startDate, event.endDate),
                    style = CCText.S12,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                )
                if (!recent) {
                    Text(
                        text = UpcomingLogic.whenTextLowercase(refDate, todayKey),
                        style = CCText.S12,
                        fontWeight = FontWeight.Normal,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                    )
                }
            }
            RowLogoBlock(event.logoUrl, event.countryCode, flagIsLogo, showsFlag)
            // Carretera en estrecho: nombre truncado + badge + bandera a 5 dp (salvo bandera-logo).
            Row(
                modifier = Modifier
                    .weight(1f)
                    .then(if (isGroup) Modifier.semantics { stateDescription = groupStateText } else Modifier)
                    .clickable(role = Role.Button) {
                        haptic(if (isGroup || !clickable) Haptics.Event.Selection else Haptics.Event.Navigation)
                        if (isGroup) expanded = !expanded else onOpenRace()
                    },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Text(
                    text = name,
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (memberName == null) CategoryBadge(category = event.uciCategory, height = 18.dp)
                if (memberName == null && femaleMark) FemaleBadge(height = 18.dp)
                if (!flagIsLogo && showsFlag && memberName == null) {
                    CountryFlag(countryCode = event.countryCode, height = 12.dp, outlined = true)
                }
                if (isGroup) GroupChevron(expanded)
            }
            if (recent) RowMaterialsStrip(materials, isWide = false, clickable = clickable, onTap = onOpenMaterial)
        }
    }
    if (isGroup && expanded) {
        RoadGroupMembers(event, todayKey = todayKey, recent = recent, onOpenMember = onOpenMember, onOpenMemberMaterial = onOpenMemberMaterial, resultRaceIds = resultRaceIds, media = media)
    }
    }
}

// MARK: - Subcomponentes de logo y materiales

@Composable
private fun CardLogoBlock(logoUrl: String?, countryCode: String?, flagIsLogo: Boolean, showsFlag: Boolean) {
    // Logotipo 40 dp centrado verticalmente (bandera en línea junto al nombre); en CN sin logo, bandera 28×21.
    Box(
        modifier = Modifier.size(40.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (flagIsLogo && showsFlag) {
            CountryFlag(countryCode = countryCode, height = 21.dp, outlined = true)
        } else {
            RaceLogo(url = logoUrl, size = 40.dp, placeholder = true)
        }
    }
}

@Composable
private fun RowLogoBlock(logoUrl: String?, countryCode: String?, flagIsLogo: Boolean, showsFlag: Boolean) {
    Box(modifier = Modifier.size(28.dp), contentAlignment = Alignment.Center) {
        if (flagIsLogo && showsFlag) {
            CountryFlag(countryCode = countryCode, height = 21.dp, outlined = true)
        } else {
            RaceLogo(url = logoUrl, size = 28.dp, placeholder = true)
        }
    }
}

@Composable
private fun MaterialChipButton(
    material: UpcomingMaterial,
    clickable: Boolean = true,
    onClick: () -> Unit,
) {
    val haptic = rememberHaptics()
    val shape = RoundedCornerShape(CCRadius.Control)
    Row(
        modifier = Modifier
            .heightIn(min = 26.dp)
            .clip(shape)
            .background(neutralFill)
            .clickable(role = Role.Button) {
                haptic(if (clickable) Haptics.Event.Navigation else Haptics.Event.Selection)
                onClick()
            }
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Icon(
            imageVector = materialIcon(material.kind),
            contentDescription = null,
            tint = materialColor(material.kind),
            modifier = Modifier.size(12.dp),
        )
        Text(
            text = material.label,
            style = CCText.S12,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            softWrap = false,
        )
    }
}

@Composable
private fun RowMaterialsStrip(
    materials: List<UpcomingMaterial>,
    isWide: Boolean,
    clickable: Boolean = true,
    onTap: (UpcomingMaterialKind) -> Unit,
) {
    if (materials.isEmpty()) return
    val haptic = rememberHaptics()
    Row(
        horizontalArrangement = Arrangement.spacedBy(if (isWide) 6.dp else 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        materials.forEach { material ->
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(RoundedCornerShape(CCRadius.Control))
                    .clickable(role = Role.Button) {
                        haptic(if (clickable) Haptics.Event.Navigation else Haptics.Event.Selection)
                        onTap(material.kind)
                    }
                    .semantics { contentDescription = material.label },
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = materialIcon(material.kind),
                    contentDescription = null,
                    tint = materialColor(material.kind),
                    modifier = Modifier.size(16.dp),
                )
            }
        }
    }
}

@Composable
private fun materialIcon(kind: UpcomingMaterialKind): ImageVector = when (kind) {
    UpcomingMaterialKind.LIST -> ImageVector.vectorResource(R.drawable.ic_startlist_bib)
    UpcomingMaterialKind.START_ORDER -> CCIcons.AssetStartOrder
    UpcomingMaterialKind.SCHEDULE -> CCIcons.Clock
    UpcomingMaterialKind.GUIDE -> CCIcons.AssetTechnicalGuide
    UpcomingMaterialKind.MAP -> CCIcons.Map
    UpcomingMaterialKind.ROUTE -> CCIcons.Route
    UpcomingMaterialKind.PROFILE -> CCIcons.Mountain
    UpcomingMaterialKind.TV -> CCIcons.Tv
    UpcomingMaterialKind.VIDEOS -> CCIcons.TabVideos
    UpcomingMaterialKind.RESULTS -> CCIcons.Trophy
}

@Composable
private fun materialColor(@Suppress("UNUSED_PARAMETER") kind: UpcomingMaterialKind): Color =
    MaterialTheme.colorScheme.onSurfaceVariant

// MARK: - Línea de pruebas agrupadas (máximo 2 líneas, espejo de js/prox-more-fit.js)

private data class GroupedRaceItem(
    val id: String,
    val name: String,
    val clickable: Boolean,
)

/**
 * Muestra el recuento en texto principal (negrita) + filete vertical 1 px +
 * pruebas tocables en como máximo dos líneas. Las pruebas que no caben se
 * ocultan enteras y dejan un «…» tocable al final que lleva a ese día en Hoy.
 */
@Composable
private fun GroupedRacesLine(
    countLabel: String,
    items: List<GroupedRaceItem>,
    onTapCount: () -> Unit,
    onTapRace: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val haptic = rememberHaptics()
    val seeAllLabel = LocaleHolder.t("Ver todas en Hoy", "See all in Today")

    Layout(
        modifier = modifier.fillMaxWidth(),
        content = {
            // Índice 0: recuento
            Text(
                text = countLabel,
                style = CCText.S12,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                modifier = Modifier.clickable(role = Role.Button) {
                    haptic(Haptics.Event.Navigation)
                    onTapCount()
                },
            )
            // Índice 1: separador vertical 1 px
            MetaSeparator(style = CCText.S12, modifier = Modifier.padding(horizontal = 2.dp))
            // Índices 2 .. 2+items.size-1: pruebas enteras (tocables solo si tienen ficha abierta)
            items.forEachIndexed { idx, item ->
                val text = if (idx < items.lastIndex) "${item.name}," else item.name
                Text(
                    text = text,
                    style = CCText.S12,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    modifier = Modifier.clickable(role = Role.Button) {
                        haptic(if (item.clickable) Haptics.Event.Navigation else Haptics.Event.Selection)
                        onTapRace(item.id)
                    },
                )
            }
            // Último índice: «…» tocable
            Text(
                text = "…",
                style = CCText.S12,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                modifier = Modifier
                    .clickable(role = Role.Button) {
                        haptic(Haptics.Event.Navigation)
                        onTapCount()
                    }
                    .semantics { contentDescription = seeAllLabel },
            )
        },
    ) { measurables, constraints ->
        val maxW = constraints.maxWidth
        val hGap = 4.dp.roundToPx()
        val vGap = 4.dp.roundToPx()
        val childConstraints = constraints.copy(minWidth = 0, minHeight = 0)
        val placeables = measurables.map { it.measure(childConstraints) }
        val countP = placeables[0]
        val sepP = placeables[1]
        val itemPs = placeables.subList(2, placeables.size - 1)
        val moreP = placeables.last()

        data class Placed(val placeable: androidx.compose.ui.layout.Placeable, val x: Int, val line: Int)

        fun tryLayout(maxItems: Int, includeMore: Boolean): List<Placed>? {
            val out = mutableListOf<Placed>()
            var line = 0
            var x = 0
            // Recuento + separador en línea 0
            out.add(Placed(countP, 0, 0))
            x = countP.width + hGap
            out.add(Placed(sepP, x, 0))
            x += sepP.width + hGap

            val list = itemPs.take(maxItems) + if (includeMore) listOf(moreP) else emptyList()
            for (p in list) {
                val gap = if (x > 0) hGap else 0
                if (x + gap + p.width <= maxW) {
                    out.add(Placed(p, x + gap, line))
                    x += gap + p.width
                } else if (line == 0) {
                    line = 1
                    if (p.width <= maxW) {
                        out.add(Placed(p, 0, 1))
                        x = p.width
                    } else {
                        return null
                    }
                } else {
                    return null
                }
            }
            return out
        }

        // Si caben todas en 2 líneas, no mostramos «…»; si no, ocultamos desde el final dejando «…».
        var chosen = tryLayout(itemPs.size, includeMore = false)
        if (chosen == null) {
            for (n in itemPs.size downTo 0) {
                val candidate = tryLayout(n, includeMore = true)
                if (candidate != null) {
                    chosen = candidate
                    break
                }
            }
        }
        val placed = chosen ?: listOf(Placed(countP, 0, 0))
        val line0H = placed.filter { it.line == 0 }.maxOfOrNull { it.placeable.height } ?: countP.height
        val line1Items = placed.filter { it.line == 1 }
        val line1H = line1Items.maxOfOrNull { it.placeable.height } ?: 0
        val totalH = if (line1Items.isEmpty()) line0H else line0H + vGap + line1H

        layout(maxW, totalH) {
            for (item in placed) {
                val lineTop = if (item.line == 0) 0 else line0H + vGap
                val lineH = if (item.line == 0) line0H else line1H
                val y = lineTop + (lineH - item.placeable.height) / 2
                item.placeable.placeRelative(item.x, y)
            }
        }
    }
}

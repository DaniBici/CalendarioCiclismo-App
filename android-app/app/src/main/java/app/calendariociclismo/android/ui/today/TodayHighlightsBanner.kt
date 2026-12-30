package app.calendariociclismo.android.ui.today

import app.calendariociclismo.android.ui.cyclocross.cxTitle
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.util.CxPresentation
import android.content.Context
import android.view.accessibility.AccessibilityManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.IconButton
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.SyncAlt
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.data.model.TodayHighlight
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.data.model.CxTournament
import app.calendariociclismo.android.util.CyclocrossLogic
import kotlinx.coroutines.isActive
import kotlinx.coroutines.CancellationException
import app.calendariociclismo.android.ui.calendar.CalendarNavigation
import app.calendariociclismo.android.ui.components.ccCardShadow
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.navigation.directStartlistRoute
import app.calendariociclismo.android.ui.navigation.selectTab
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.util.ChampionshipsConfig
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamsLogic
import app.calendariociclismo.android.data.model.TeamsFeaturedRider
import app.calendariociclismo.android.data.model.TeamsTeam
import app.calendariociclismo.android.ui.teams.RiderAvatar
import app.calendariociclismo.android.ui.teams.TeamJerseyImage
import app.calendariociclismo.android.ui.startlist.TeamColorBands
import app.calendariociclismo.android.ui.startlist.teamHeaderColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Entradas y página del cintillo. Se carga una vez por instancia: la pestaña
 * inicial comparte una sola entre Ciclocross y Ruta mientras Hoy de carretera
 * está oculta, de modo que alternar no recarga el cintillo ni reinicia el
 * carrusel.
 */
class HighlightsBannerState(val scopes: List<String>) {
    /** `null` hasta terminar la carga. */
    internal var items by mutableStateOf<List<HighlightItem>?>(null)
    internal var page by mutableIntStateOf(0)
}

/**
 * Cintillo "Hoy" — carrusel horizontal con destacados editados desde panel admin
 * (tabla `today_highlights`). Aparece encima del selector de días.
 * Cada slide apunta a una jornada, startlist u orden de salida.
 *
 * Autoavance cada 5 s y navegación manual por gesto o flechas.
 */
/**
 * [scopes]: secciones de `today_highlights` que se muestran, en ese orden y
 * cada una por `position`. La vista Hoy de Ciclocross reúne `cx` y `road`
 * mientras Hoy de carretera está oculta. [state] compartido sustituye al
 * propio (y a [scopes]).
 */
@Composable
fun TodayHighlightsBanner(navController: NavController, scopes: List<String> = listOf("road"), state: HighlightsBannerState? = null) {
    val app = rememberApp()
    val tapScope = rememberCoroutineScope()
    val ownState = remember(scopes) { HighlightsBannerState(scopes) }
    val bannerState = state ?: ownState
    val items = bannerState.items.orEmpty()

    // Solo se guarda una carga completada: el estado lo comparten Hoy y Próximas
    // durante toda la sesión, y un fallo de red o una cancelación envuelta en
    // otra excepción al salir de la pantalla dejaría el cintillo vacío. Sin
    // carga, se reintenta la próxima vez que se muestre.
    LaunchedEffect(bannerState) {
        if (bannerState.items != null) return@LaunchedEffect
        val loaded = try { loadHighlights(app, bannerState.scopes) } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { null }
        if (loaded != null && isActive) bannerState.items = loaded
    }

    AnimatedVisibility(
        visible = items.isNotEmpty(),
        enter = fadeIn(),
        exit = fadeOut(),
    ) {
        BannerCarousel(
            items = items,
            initialPage = bannerState.page,
            onPageChange = { bannerState.page = it },
            onTap = { item ->
                val race = item.race
                val tournament = item.cxTournament
                when {
                    item.highlight.targetType == "cxRace" && item.cxRace != null -> navController.navigate(Routes.cxRace(item.cxRace.id, title = cxTitle(item.cxRace)))
                    item.highlight.targetType == "cxTournament" && tournament != null ->
                        navController.navigate(Routes.cxTournament(
                            tournament.id,
                            tournament.seasonKey ?: CyclocrossLogic.season(java.time.LocalDate.now()),
                            if (LocaleHolder.shouldShowEnglishContent) tournament.nameEn?.takeIf(String::isNotBlank) ?: tournament.name else tournament.name,
                            tournament.logoUrl,
                        ))
                    item.highlight.targetType == "raceDay" && item.raceDay != null && race != null ->
                        // raceId pasado para que StageScreen pueda hidratar Room
                        // si la jornada no está cacheada localmente.
                        navController.navigate(Routes.stage(item.raceDay.id, race.id, Routes.jornadaTitle(race.localizedName, item.raceDay)))
                    item.highlight.targetType == "race" && race != null -> tapScope.launch {
                        // Sin ficha pero con inscritos: la lista.
                        navController.navigate(directStartlistRoute(app, race) ?: Routes.race(race.id))
                    }
                    item.highlight.targetType == "startlist" && race != null ->
                        navController.navigate(Routes.startlist(race.id))
                    item.highlight.targetType == "startOrder" && item.raceDay != null ->
                        navController.navigate(Routes.startOrder(item.raceDay.id))
                    item.highlight.targetType == "championships" ->
                        navController.navigate(Routes.CHAMPIONSHIPS)
                    // Equipos es pestaña desde la 6.0: se selecciona.
                    item.isTeams -> navController.selectTab(Routes.TEAMS)
                    item.isTeam && !item.highlight.teamId.isNullOrBlank() -> {
                        navController.selectTab(Routes.TEAMS)
                        navController.navigate(Routes.team(item.highlight.teamId))
                    }
                    item.isRider && !item.highlight.riderId.isNullOrBlank() -> {
                        navController.selectTab(Routes.TEAMS)
                        navController.navigate(Routes.rider(item.highlight.riderId))
                    }
                    item.highlight.targetType == "transfers" || item.isFeaturedTeams ->
                        navController.navigate(Routes.TRANSFERS_HIGHLIGHT)
                    // Se fijan antes la subvista Temporada y el año para que
                    // CalendarScreen abra ya en ellos; desde la 6.0 Calendario
                    // se abre con retorno sobre la pestaña en curso.
                    item.isSeason && item.highlight.seasonYear != null -> tapScope.launch {
                        app.preferences.setCalendarSubview("season")
                        CalendarNavigation.pendingSeasonYear.value = item.highlight.seasonYear
                        navController.navigate(Routes.calendar()) { launchSingleTop = true }
                    }
                }
            },
            // Cada cara abre la ficha del corredor dentro de la pestaña Equipos.
            onOpenRider = { riderId ->
                navController.selectTab(Routes.TEAMS)
                navController.navigate(Routes.rider(riderId))
            },
        )
    }
}

internal data class HighlightItem(
    val highlight: TodayHighlight,
    val race: Race?,
    val raceDay: RaceDay?,
    val cxRace: CxRace? = null,
    val cxTournament: CxTournament? = null,
    /** Caras de la entrada de Equipos y corredores. */
    val featuredRiders: List<TeamsFeaturedRider> = emptyList(),
    /** Solo "team": equipo resuelto para nombre y maillot/franjas. */
    val team: TeamsTeam? = null,
    /** Solo "rider": corredor resuelto para nombre y foto/iniciales. */
    val rider: TeamsFeaturedRider? = null,
) {
    companion object {
        fun forCx(highlight: TodayHighlight, race: CxRace?): HighlightItem? =
            race?.takeIf { highlight.targetType == "cxRace" && it.id == highlight.cxRaceId && CyclocrossLogic.raceInSeason(it) }
                ?.let { HighlightItem(highlight, null, null, it) }
        fun forCxTournament(highlight: TodayHighlight, tournament: CxTournament?): HighlightItem? =
            tournament?.takeIf { highlight.targetType == "cxTournament" && it.id == highlight.cxTournamentId }
                ?.let { HighlightItem(highlight, null, null, cxTournament = it) }
    }
    val logoUrl: String? get() = cxRace?.let { app.calendariociclismo.android.util.CxPresentation.logo(it) } ?: cxTournament?.logoUrl ?: race?.logoUrl
    val accentHex: String? get() = race?.colorHex ?: cxRace?.colorHex ?: cxRace?.tournament?.colorHex ?: cxTournament?.colorHex
    val isChampionships: Boolean get() = highlight.targetType == "championships"
    val isTransfers: Boolean get() = highlight.targetType == "transfers"
    val isFeaturedTeams: Boolean get() = highlight.targetType == "featuredTeams"
    val isSeason: Boolean get() = highlight.targetType == "season"
    val isTeams: Boolean get() = highlight.targetType == "teams"
    val isTeam: Boolean get() = highlight.targetType == "team"
    val isRider: Boolean get() = highlight.targetType == "rider"

    fun title(isEn: Boolean): String {
        val custom = if (isEn) highlight.customTitleEn ?: highlight.customTitle else highlight.customTitle
        if (!custom.isNullOrEmpty()) return custom
        race?.let { return it.localizedName }
        cxRace?.let { return if (isEn) it.nameEn?.takeIf(String::isNotBlank) ?: it.name else it.name }
        cxTournament?.let { return if (isEn) it.nameEn?.takeIf(String::isNotBlank) ?: it.name else it.name }
        team?.let { return it.name }
        rider?.let { if (it.name.isNotBlank()) return it.name }
        if (isChampionships) return LocaleHolder.t("Campeonatos Nacionales", "National Championships")
        if (isTransfers) return LocaleHolder.t("Mercado de Fichajes", "Transfer Market")
        if (isFeaturedTeams) return LocaleHolder.t("Todas las plantillas de 2027", "All 2027 squads")
        if (isSeason) highlight.seasonYear?.let { return LocaleHolder.t("Calendario $it", "$it calendar") }
        if (isTeams) (highlight.seasonYear ?: TeamsLogic.SEASON).let { return LocaleHolder.t("Equipos y corredores $it", "$it teams and riders") }
        return ""
    }
    fun detailFallback(isEn: Boolean, today: String, tomorrow: String): String {
        val custom = if (isEn) highlight.customDetailEn ?: highlight.customDetail else highlight.customDetail
        if (!custom.isNullOrEmpty()) return custom
        if (isTeams) return LocaleHolder.t("Plantillas, calendarios y resultados", "Squads, schedules and results")
        if (isTeam || isRider) return ""
        if (isChampionships) {
            return DateFormatting.formatDateRange(ChampionshipsConfig.RANGE_START, ChampionshipsConfig.RANGE_END)
        }
        cxRace?.let { cx ->
            if (cx.endDateKey != null && cx.endDateKey != cx.dateKey) return DateFormatting.formatDateRange(cx.dateKey, cx.endDateKey)
            if (cx.dateKey == today) return if (isEn) "Today" else "Hoy"
            if (cx.dateKey == tomorrow) return if (isEn) "Tomorrow" else "Mañana"
            return DateFormatting.formatDateShort(cx.dateKey)
        }
        cxTournament?.let { return it.seasonKey.orEmpty() }
        raceDay?.let { rd ->
            if (rd.dateKey == today)     return if (isEn) "Today"    else "Hoy"
            if (rd.dateKey == tomorrow)  return if (isEn) "Tomorrow" else "Mañana"
            return DateFormatting.formatDateShort(rd.dateKey)
        }
        return race?.startDate.orEmpty()
    }
}

private suspend fun loadHighlights(
    app: app.calendariociclismo.android.CalendarioCiclismoApp,
    scopes: List<String>,
): List<HighlightItem> {
    // Una sección que falla no impide mostrar las demás; si fallan todas, la
    // carga falla y se reintenta más tarde.
    var failure: Exception? = null
    var anyLoaded = false
    val highlights = scopes.distinct().flatMap { scope ->
        try { app.repository.todayHighlights(scope).also { anyLoaded = true } } catch (cancelled: CancellationException) { throw cancelled } catch (e: Exception) { failure = e; emptyList() }
    }
    if (!anyLoaded) failure?.let { throw it }
    if (highlights.isEmpty()) return emptyList()

    val raceIds = highlights.mapNotNull { it.raceId }.distinct()
    val rdIds   = highlights.mapNotNull { it.raceDayId }.distinct()

    val races    = if (raceIds.isNotEmpty()) app.repository.racesByIds(raceIds) else emptyList()
    val raceDays = if (rdIds.isNotEmpty())   app.repository.raceDaysByIds(rdIds) else emptyList()

    val racesById = races.associateBy { it.id }.toMutableMap()
    val raceDaysById = raceDays.associateBy { it.id }

    // Para entradas con solo raceDayId, traer carrera padre si falta
    val missingParents = raceDays.mapNotNull { it.raceId }.distinct().filterNot { racesById.containsKey(it) }
    if (missingParents.isNotEmpty()) {
        app.repository.racesByIds(missingParents).forEach { racesById[it.id] = it }
    }

    val cxIds = highlights.filter { it.targetType == "cxRace" }.mapNotNull { it.cxRaceId }.distinct()
    // En inglés se descartan las carreras nacionales y los torneos solo
    // nacionales (CxPresentation.hiddenClasses).
    val cxRows = (try { app.supabaseService.cxRacesByIds(cxIds) } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { emptyList() })
        .filterNot(CxPresentation::isHidden)
    val cxById = cxRows.associateBy { it.id }
    val cxTournamentIds = highlights.filter { it.targetType == "cxTournament" }.mapNotNull { it.cxTournamentId }.distinct()
    val cxTournamentRows = (try { app.supabaseService.cxTournamentsByIds(cxTournamentIds) } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { emptyList() })
        .filter { app.cxRepository.tournamentIsVisible(it.id) }
    val cxTournamentById = cxTournamentRows.associateBy { it.id }
    val hasTeamTarget = highlights.any { it.targetType == "team" && !it.teamId.isNullOrBlank() }
    val teamsById = if (hasTeamTarget) {
        (try { app.teamsRepository.loadDirectory() } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { null })
            ?.let { app.teamsRepository.teams(it) }?.associateBy { it.id }.orEmpty()
    } else {
        emptyMap()
    }
    val singleRiderIds = highlights.filter { it.targetType == "rider" }.mapNotNull { it.riderId?.takeIf(String::isNotBlank) }.distinct()
    val singleRidersById = if (singleRiderIds.isNotEmpty()) {
        (try { app.teamsRepository.featuredRiders(singleRiderIds) } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { emptyList() })
            .associateBy { it.id }
    } else {
        emptyMap()
    }
    return highlights.mapNotNull { h ->
        if (h.targetType == "cxRace") return@mapNotNull HighlightItem.forCx(h, h.cxRaceId?.let { cxById[it] })
        if (h.targetType == "cxTournament") return@mapNotNull HighlightItem.forCxTournament(h, h.cxTournamentId?.let { cxTournamentById[it] })
        val rd = h.raceDayId?.let { raceDaysById[it] }
        // Campeonatos, Fichajes y Calendario: destinos sin carrera (abren pantalla nativa).
        if (h.targetType == "championships" || h.targetType == "transfers" || h.targetType == "featuredTeams") {
            return@mapNotNull HighlightItem(highlight = h, race = null, raceDay = null)
        }
        if (h.targetType == "season") {
            return@mapNotNull h.seasonYear?.let { HighlightItem(highlight = h, race = null, raceDay = null) }
        }
        // Equipos y corredores: las caras elegidas, leídas al momento (sin
        // ellas, la entrada sale igual con su icono de texto).
        if (h.targetType == "teams") {
            val ids = h.featuredRiderIds.orEmpty().filter(String::isNotBlank)
            val faces = if (ids.isEmpty()) emptyList() else {
                try { app.teamsRepository.featuredRiders(ids) } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) { emptyList() }
            }
            return@mapNotNull HighlightItem(highlight = h, race = null, raceDay = null, featuredRiders = faces.take(MAX_FACES))
        }
        if (h.targetType == "team") {
            val teamId = h.teamId?.takeIf(String::isNotBlank) ?: return@mapNotNull null
            val team = teamsById[teamId]
            if (team == null && h.customTitle.isNullOrBlank() && h.customTitleEn.isNullOrBlank()) return@mapNotNull null
            return@mapNotNull HighlightItem(highlight = h, race = null, raceDay = null, team = team)
        }
        if (h.targetType == "rider") {
            val riderId = h.riderId?.takeIf(String::isNotBlank) ?: return@mapNotNull null
            val rider = singleRidersById[riderId]
            if (rider == null && h.customTitle.isNullOrBlank() && h.customTitleEn.isNullOrBlank()) return@mapNotNull null
            return@mapNotNull HighlightItem(highlight = h, race = null, raceDay = null, rider = rider)
        }
        val race = when {
            h.raceId != null     -> racesById[h.raceId]
            rd?.raceId != null   -> racesById[rd.raceId]
            else                 -> null
        } ?: return@mapNotNull null
        HighlightItem(highlight = h, race = race, raceDay = rd)
    }
}

@Composable
private fun BannerCarousel(
    items: List<HighlightItem>,
    initialPage: Int,
    onPageChange: (Int) -> Unit,
    onTap: (HighlightItem) -> Unit,
    onOpenRider: (String) -> Unit,
) {
    // Sin estado guardado: la página la conserva [HighlightsBannerState], común
    // a Ciclocross y Ruta, que guardan su estado por separado.
    val pageCount by rememberUpdatedState(items.size)
    val pagerState = remember {
        PagerState(currentPage = initialPage.coerceIn(0, (pageCount - 1).coerceAtLeast(0)), pageCount = { pageCount })
    }
    LaunchedEffect(pagerState) {
        snapshotFlow { pagerState.currentPage }.collect { onPageChange(it) }
    }
    val isEn = LocaleHolder.shouldShowEnglishContent
    val scope = rememberCoroutineScope()
    var autoAdvanceEnabled by remember(items) { mutableStateOf(true) }
    var programmaticScroll by remember { mutableStateOf(false) }
    val animationsEnabled = android.animation.ValueAnimator.areAnimatorsEnabled()
    val context = LocalContext.current
    val accessibilityManager = remember(context) {
        context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
    }
    var touchExplorationEnabled by remember(accessibilityManager) {
        mutableStateOf(accessibilityManager?.isTouchExplorationEnabled == true)
    }
    DisposableEffect(accessibilityManager) {
        val listener = AccessibilityManager.TouchExplorationStateChangeListener { enabled ->
            touchExplorationEnabled = enabled
        }
        accessibilityManager?.addTouchExplorationStateChangeListener(listener)
        onDispose {
            accessibilityManager?.removeTouchExplorationStateChangeListener(listener)
        }
    }

    // Auto-advance
    LaunchedEffect(pagerState, items.size, autoAdvanceEnabled, touchExplorationEnabled) {
        if (items.size <= 1 || !autoAdvanceEnabled || !animationsEnabled || touchExplorationEnabled) {
            return@LaunchedEffect
        }
        while (autoAdvanceEnabled) {
            delay(5000)
            val next = (pagerState.currentPage + 1) % items.size
            programmaticScroll = true
            runCatching { pagerState.animateScrollToPage(next) }
            programmaticScroll = false
        }
    }
    LaunchedEffect(pagerState) {
        snapshotFlow { pagerState.isScrollInProgress }.collect { moving ->
            if (moving && !programmaticScroll) autoAdvanceEnabled = false
        }
    }

    if (items.getOrNull(pagerState.currentPage) == null) return
    val bannerBackground = MaterialTheme.colorScheme.surface

    // Tarjeta neutra centrada con el ancho del selector de días
    // (`HEADER_STRIP_MAX_DP`, 640 dp), igual que en web e iOS.
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
    ElevatedCard(
        shape = RoundedCornerShape(CCRadius.Surface),
        colors = CardDefaults.elevatedCardColors(containerColor = bannerBackground),
        elevation = CardDefaults.elevatedCardElevation(defaultElevation = 0.dp),
        modifier = Modifier
            .widthIn(max = AdaptiveLayoutPolicy.HEADER_STRIP_MAX_DP.dp)
            .fillMaxWidth()
            .ccCardShadow(RoundedCornerShape(CCRadius.Surface)),
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            // La tarjeta toma la altura de la entrada más alta, para que no
            // cambie (ni mueva la lista) al pasar de una a otra.
            items.forEach { item ->
                SlideContent(
                    item = item,
                    isEn = isEn,
                    hasControls = items.size > 1,
                    modifier = Modifier.alpha(0f).clearAndSetSemantics {},
                )
            }
            HorizontalPager(
                state = pagerState,
                modifier = Modifier.matchParentSize(),
            ) { page ->
                val item = items[page]
                SlideContent(
                    modifier = Modifier.fillMaxHeight(),
                    item = item,
                    isEn = isEn,
                    hasControls = items.size > 1,
                    onTap = { autoAdvanceEnabled = false; onTap(item) },
                    onOpenRider = { riderId -> autoAdvanceEnabled = false; onOpenRider(riderId) },
                )
            }

            if (items.size > 1) {
                Row(
                    modifier = Modifier
                        .align(Alignment.CenterEnd)
                        .padding(end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    BannerArrow(
                        forward = false,
                        backgroundColor = bannerBackground,
                    ) {
                        autoAdvanceEnabled = false
                        val target = (pagerState.currentPage - 1 + items.size) % items.size
                        scope.launch {
                            if (animationsEnabled) pagerState.animateScrollToPage(target)
                            else pagerState.scrollToPage(target)
                        }
                    }
                    BannerArrow(
                        forward = true,
                        backgroundColor = bannerBackground,
                    ) {
                        autoAdvanceEnabled = false
                        val target = (pagerState.currentPage + 1) % items.size
                        scope.launch {
                            if (animationsEnabled) pagerState.animateScrollToPage(target)
                            else pagerState.scrollToPage(target)
                        }
                    }
                }
            }
        }
    }
    }
}

@Composable
private fun BannerArrow(
    forward: Boolean,
    backgroundColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    // Flecha compacta sin pasillo muerto a los lados (deja ancho libre al texto).
    Box(
        modifier = modifier
            .width(26.dp)
            .height(48.dp)
            .background(backgroundColor)
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            imageVector = if (forward) CCIcons.ChevronRight
            else CCIcons.ChevronLeft,
            contentDescription = if (forward) {
                LocaleHolder.t("Destacado siguiente", "Next highlight")
            } else {
                LocaleHolder.t("Destacado anterior", "Previous highlight")
            },
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(18.dp),
        )
    }
}

@Composable
private fun SlideContent(
    item: HighlightItem,
    isEn: Boolean,
    hasControls: Boolean,
    modifier: Modifier = Modifier,
    /** Sin acción (solo para medir), no se puede tocar ni recibe el foco. */
    onTap: (() -> Unit)? = null,
    onOpenRider: ((String) -> Unit)? = null,
) {
    val today = DateFormatting.todayKey()
    val tomorrow = remember(today) {
        val parts = today.split("-").map { it.toInt() }
        val cal = java.util.Calendar.getInstance().apply { set(parts[0], parts[1] - 1, parts[2]) }
        cal.add(java.util.Calendar.DAY_OF_YEAR, 1)
        "%04d-%02d-%02d".format(cal.get(java.util.Calendar.YEAR), cal.get(java.util.Calendar.MONTH) + 1, cal.get(java.util.Calendar.DAY_OF_MONTH))
    }
    val title = item.title(isEn)
    val detail = item.detailFallback(isEn, today, tomorrow)
    val extraLargeFont = LocalDensity.current.fontScale >= 1.5f
    val slideModifier = modifier
        .fillMaxWidth()
        .then(
            if (item.isTeams) {
                Modifier
            } else {
                Modifier
                    .semantics(mergeDescendants = true) {
                        contentDescription = "$title, $detail"
                    }
                    .then(if (onTap != null) Modifier.clickable(role = Role.Button, onClick = onTap) else Modifier)
            },
        )
        .padding(
            start = 12.dp,
            end = if (hasControls) 58.dp else 12.dp,
            top = 10.dp,
            bottom = 10.dp,
        )
    val textColumn: @Composable (Modifier) -> Unit = { colModifier ->
        Column(
            modifier = colModifier.then(
                if (item.isTeams) {
                    Modifier
                        .semantics(mergeDescendants = true) {
                            contentDescription = "$title, $detail"
                        }
                        .then(if (onTap != null) Modifier.clickable(role = Role.Button, onClick = onTap) else Modifier)
                } else {
                    Modifier
                },
            ),
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            Text(
                title,
                style = CCText.S14.copy(lineBreak = LineBreak.Heading),
                fontWeight = FontWeight.SemiBold,
                maxLines = if (extraLargeFont) 3 else 1,
                overflow = TextOverflow.Ellipsis,
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    detail,
                    style = CCText.S12,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = if (extraLargeFont) 2 else 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                Icon(
                    CCIcons.ChevronRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.size(12.dp),
                )
            }
        }
    }
    if (item.isTeams && extraLargeFont) {
        Column(
            modifier = slideModifier,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FeaturedRiderFaces(item.featuredRiders, onOpenRider)
            textColumn(Modifier.fillMaxWidth())
        }
        return
    }
    Row(
        modifier = slideModifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // Slot de logo de tamaño fijo (34dp): reserva el espacio aunque el logo
        // aún no haya cargado, evitando saltos de layout. Cuando NO hay logo (ni
        // icono de campeonatos) no se emite nada: el slot no ocupa espacio y el
        // texto se desplaza a la izquierda a ocuparlo (el spacing del Row solo
        // se aplica entre hijos que sí emiten). Paridad con iOS.
        if (item.isChampionships) {
            // Mismo logo que la fila de Campeonatos de Mes/Temporada: el globo
            // Europa/África (`ic_globe_europe_africa`) teñido con el accent, en vez
            // del antiguo `CCIcons.Flag`. Paridad con iOS.
            Box(
                modifier = Modifier.size(34.dp),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_globe_europe_africa),
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(26.dp),
                )
            }
        } else if (item.isTransfers) {
            // Mismo icono que la pestaña Fichajes (flechas de intercambio).
            Box(
                modifier = Modifier.size(34.dp),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    CCIcons.ArrowRightLeft,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(26.dp),
                )
            }
        } else if (item.isFeaturedTeams) {
            FeaturedTeamsIcon(modifier = Modifier.size(40.dp))
        } else if (item.isTeams) {
            FeaturedRiderFaces(item.featuredRiders, onOpenRider)
        } else if (item.isTeam && item.team != null) {
            val thumb = item.team.jerseyThumbUrl
            if (thumb != null) {
                TeamJerseyImage(url = thumb, height = 34.dp)
            } else if (item.team.hasStripes) {
                Box(modifier = Modifier.size(34.dp), contentAlignment = Alignment.Center) {
                    TeamColorBands(true, item.team.badgeTorsoSides!!, item.team.badgeTorsoCenter!!, item.team.badgeShorts!!)
                }
            }
        } else if (item.isRider && item.rider != null) {
            RiderAvatar(
                photoUrl = item.rider.thumbnailUrl,
                initials = item.rider.initials,
                colors = teamHeaderColors(item.rider.backgroundHex, item.rider.textHex),
                size = 36.dp,
            )
        } else if (item.isSeason) {
            // Mismo icono que la pestaña Calendario.
            Box(
                modifier = Modifier.size(34.dp),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    CCIcons.Calendar,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(26.dp),
                )
            }
        } else if (!item.logoUrl.isNullOrBlank()) {
            Box(
                modifier = Modifier.size(34.dp),
                contentAlignment = Alignment.Center,
            ) {
                RaceLogo(url = item.logoUrl, size = 32.dp)
            }
        }
        textColumn(Modifier.weight(1f))
    }
}

// ─── Helpers ────────────────────────────────────────────────────────

/** Caras como mucho en la entrada de Equipos y corredores. */
private const val MAX_FACES = 4

/** En móvil (< 440 dp), tres caras para no estirar el cintillo ni truncar el subtítulo. */
private const val MAX_FACES_NARROW = 3
private const val NARROW_WIDTH_DP = 440

/**
 * Hasta cuatro caras de 36 en fila, solapadas 8, con un filete de 2 del color
 * de la tarjeta para separarlas. Sin foto, sus iniciales en los colores de su
 * equipo. Cada cara abre la ficha de su corredor; el resto de la tarjeta, Equipos.
 */
@Composable
private fun FeaturedRiderFaces(riders: List<TeamsFeaturedRider>, onOpenRider: ((String) -> Unit)?) {
    val ring = MaterialTheme.colorScheme.surface
    val maxFaces = if (LocalConfiguration.current.screenWidthDp < NARROW_WIDTH_DP) MAX_FACES_NARROW else MAX_FACES
    Row(horizontalArrangement = Arrangement.spacedBy((-6).dp)) {
        riders.take(maxFaces).forEach { rider ->
            Box(
                modifier = Modifier
                    .clip(CircleShape)
                    .then(if (onOpenRider != null) Modifier.clickable(role = Role.Button) { onOpenRider(rider.id) } else Modifier)
                    .semantics { contentDescription = rider.name.ifBlank { rider.initials } }
                    .background(ring, CircleShape)
                    .padding(2.dp),
            ) {
                Box(modifier = Modifier.clip(CircleShape)) {
                    RiderAvatar(
                        photoUrl = rider.thumbnailUrl,
                        initials = rider.initials,
                        colors = teamHeaderColors(rider.backgroundHex, rider.textHex),
                        size = 32.dp,
                    )
                }
            }
        }
    }
}

private fun parseHex(hex: String): Color? {
    val h = hex.removePrefix("#")
    if (h.length != 6) return null
    return runCatching {
        val v = h.toLong(16).toInt()
        Color(android.graphics.Color.rgb((v shr 16) and 0xFF, (v shr 8) and 0xFF, v and 0xFF))
    }.getOrNull()
}

/**
 * Logos de UAE, Lease a Bike, Movistar y Lidl-Trek en rejilla 2 × 2. UAE y Lease
 * a Bike llevan una variante para la vista oscura. La web y iOS llevan los
 * mismos archivos (`flags/equipos-destacados/`).
 */
@Composable
private fun FeaturedTeamsIcon(modifier: Modifier = Modifier) {
    val dark = MaterialTheme.colorScheme.surface.luminance() < 0.5f
    val logos = listOf(
        if (dark) R.drawable.team_uae_oscuro else R.drawable.team_uae,
        if (dark) R.drawable.team_lease_a_bike_oscuro else R.drawable.team_lease_a_bike,
        R.drawable.team_movistar,
        R.drawable.team_lidl_trek,
    )
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        logos.chunked(2).forEach { pair ->
            Row(modifier = Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                pair.forEach { logo ->
                    Image(
                        painter = painterResource(logo),
                        contentDescription = null,
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                    )
                }
            }
        }
    }
}

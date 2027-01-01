package app.calendariociclismo.android.ui.search

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import androidx.navigation.NavGraph.Companion.findStartDestination
import app.calendariociclismo.android.CalendarioCiclismoApp
import app.calendariociclismo.android.data.model.CxRace
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.ResultTeamMarkSize
import app.calendariociclismo.android.ui.components.metaSeparated
import app.calendariociclismo.android.ui.components.FemaleBadge
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.startlist.TeamColorBands
import app.calendariociclismo.android.ui.startlist.teamHeaderColors
import app.calendariociclismo.android.ui.teams.LocalTeamsLinks
import app.calendariociclismo.android.ui.teams.RiderAvatar
import app.calendariociclismo.android.ui.teams.TeamJerseyImage
import app.calendariociclismo.android.ui.teams.TeamsLinks
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.util.CxPresentation
import app.calendariociclismo.android.util.CyclocrossLogic
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.RaceLogic
import app.calendariociclismo.android.util.SearchLogic
import app.calendariociclismo.android.util.rememberHaptics
import kotlinx.coroutines.launch

private sealed interface SearchLoad {
    data object Loading : SearchLoad
    data object Failed : SearchLoad
    data class Ready(val entries: List<SearchLogic.Entry>) : SearchLoad
}

/**
 * Buscador: hoja a pantalla completa sobre la pestaña en curso, sin cambiar de
 * vista. Busca carreras, jornadas de etapa, pruebas de ciclocross y equipos del
 * mercado que tienen pantalla ([SearchLogic]). Espejo del popup de la web
 * (`js/buscador.js`) y de `SearchSheet` en iOS.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchSheet(navController: NavController, onDismiss: () -> Unit) {
    val app = rememberApp()
    val haptic = rememberHaptics()
    val scope = rememberCoroutineScope()
    val keyboard = LocalSoftwareKeyboardController.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val focus = remember { FocusRequester() }
    val todayKey = remember { DateFormatting.todayKey() }
    var query by remember { mutableStateOf("") }
    var load by remember { mutableStateOf<SearchLoad>(SearchLoad.Loading) }
    val english = LocaleHolder.current.language == "en"

    LaunchedEffect(english) {
        load = try {
            // Corredores del directorio de Equipos y Corredores (sin él, el buscador sigue sin ellos).
            val directory = try { app.teamsRepository.loadDirectory() } catch (error: kotlinx.coroutines.CancellationException) { throw error } catch (_: Exception) { null }
            val cxDirectory = try { app.cxRiderRepository.loadDirectory() } catch (error: kotlinx.coroutines.CancellationException) { throw error } catch (_: Exception) { null }
            val roadRiders = directory?.let(app.teamsRepository::searchRiders).orEmpty()
            val roadIds = roadRiders.mapTo(HashSet()) { it.riderId }
            val cxRiders = cxDirectory?.let { app.cxRiderRepository.searchRiders(it, roadIds) }.orEmpty()
            val source = app.repository.searchSource(todayKey)
                .copy(riders = roadRiders + cxRiders)
            SearchLoad.Ready(SearchLogic.entries(source) { CxPresentation.isHidden(it) })
        } catch (error: kotlinx.coroutines.CancellationException) {
            throw error
        } catch (error: Exception) {
            SearchLoad.Failed
        }
    }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }

    val links = LocalTeamsLinks.current
    val results = remember(load, query) {
        (load as? SearchLoad.Ready)?.let { SearchLogic.search(it.entries, query, todayKey) }.orEmpty()
    }

    // `before` corre con la hoja oculta pero aún compuesta: tras `onDismiss`
    // el `scope` se cancela y cualquier suspensión se perdería.
    fun close(before: suspend () -> Unit = {}, then: () -> Unit) {
        keyboard?.hide()
        scope.launch {
            sheetState.hide()
            before()
            onDismiss()
            then()
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(topStart = CCRadius.Surface, topEnd = CCRadius.Surface),
        dragHandle = null,
    ) {
        Column(modifier = Modifier.fillMaxSize().imePadding().navigationBarsPadding()) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, top = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                TextField(
                    value = query,
                    onValueChange = { query = it },
                    modifier = Modifier.weight(1f).focusRequester(focus),
                    singleLine = true,
                    textStyle = CCText.S16,
                    placeholder = {
                        Text(
                            LocaleHolder.t("Buscar carrera, etapa, equipo o corredor", "Search races, stages, teams or riders"),
                            style = CCText.S16,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    },
                    leadingIcon = {
                        Icon(CCIcons.Search, contentDescription = null, modifier = Modifier.size(20.dp))
                    },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                    keyboardActions = KeyboardActions(onSearch = { results.firstOrNull()?.let { open(it, navController, app, links, ::close, haptic) } ?: keyboard?.hide() }),
                    colors = TextFieldDefaults.colors(
                        focusedContainerColor = androidx.compose.ui.graphics.Color.Transparent,
                        unfocusedContainerColor = androidx.compose.ui.graphics.Color.Transparent,
                        focusedIndicatorColor = androidx.compose.ui.graphics.Color.Transparent,
                        unfocusedIndicatorColor = androidx.compose.ui.graphics.Color.Transparent,
                    ),
                )
                IconButton(onClick = { haptic(Haptics.Event.Navigation); close {} }) {
                    Icon(CCIcons.Close, contentDescription = LocaleHolder.t("Cerrar", "Close"), modifier = Modifier.size(22.dp))
                }
            }
            val searching = query.count { it.isLetterOrDigit() } >= 2
            if (searching) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            when {
                !searching -> Unit
                load is SearchLoad.Failed -> Message(LocaleHolder.t("No se han podido cargar los datos", "The data could not be loaded"))
                load is SearchLoad.Loading -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(modifier = Modifier.size(24.dp), strokeWidth = 2.dp)
                }
                results.isEmpty() -> Message(LocaleHolder.t("Sin resultados", "No results"))
                else -> LazyColumn(modifier = Modifier.fillMaxWidth().weight(1f)) {
                    items(results, key = { it.key }) { result ->
                        SearchRow(result) { open(result, navController, app, links, ::close, haptic) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Message(text: String) {
    Text(
        text = text,
        style = CCText.S14,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.fillMaxWidth().padding(24.dp),
    )
}

/** Cierra la hoja y abre la pantalla del resultado. */
private fun open(
    result: SearchLogic.Result,
    navController: NavController,
    app: CalendarioCiclismoApp,
    links: TeamsLinks,
    close: (suspend () -> Unit, () -> Unit) -> Unit,
    haptic: (Haptics.Event) -> Unit,
) {
    haptic(Haptics.Event.Navigation)
    val entry = result.entry
    val route = when (entry.kind) {
        // Equipo con ficha → su ficha; si no, su vista de Fichajes.
        SearchLogic.Kind.TEAM -> links.teamRoute(entry.team!!.teamId) ?: Routes.transfersTeam(entry.team.teamId)
        SearchLogic.Kind.RIDER -> {
            val r = entry.rider!!
            if (r.isCx) Routes.cxRider(r.riderId) else Routes.rider(r.riderId)
        }
        SearchLogic.Kind.CX -> Routes.cxRace(entry.cx!!.id, title = cxName(entry.cx))
        SearchLogic.Kind.STAGE, SearchLogic.Kind.RACE -> {
            val race = entry.race!!
            val day = entry.day
            if (entry.startlistOnly) {
                // Sin ficha propia: sus inscritos, sin enlaces a la carrera.
                Routes.startlist(race.id, fromPlaceholder = true)
            } else if (day != null && (entry.kind == SearchLogic.Kind.STAGE || race.isOneDay)) {
                Routes.stage(day.id, race.id, Routes.jornadaTitle(race.localizedName, day))
            } else {
                Routes.race(race.id)
            }
        }
    }
    // Desde Resultados, solo se queda en esa pila lo que tiene resultados; el
    // resto se abre en Hoy, como en iOS (`openSearchResult`).
    val fromResults = navController.currentDestination?.route == Routes.RESULTS_FEED
    var toHome = false
    close({ toHome = fromResults && !hasResults(entry, app) }) {
        if (toHome) {
            navController.navigate(Routes.HOME) {
                popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        }
        navController.navigate(route)
    }
}

/**
 * Resultados publicados del destino, con los gates de sus fichas: carrera con
 * una clasificación in-house con filas, jornada con la suya o prueba CX con
 * alguna categoría oficial o provisional. Equipos y sin red, falso.
 */
private suspend fun hasResults(entry: SearchLogic.Entry, app: CalendarioCiclismoApp): Boolean = try {
    when (entry.kind) {
        SearchLogic.Kind.TEAM, SearchLogic.Kind.RIDER -> false
        SearchLogic.Kind.CX -> app.cxRepository.detail(entry.cx!!.id)?.let { CyclocrossLogic.hasClassifications(it.data.race) } == true
        SearchLogic.Kind.STAGE, SearchLogic.Kind.RACE -> {
            val race = entry.race!!
            val day = entry.day
            // Solo inscritos: sin clasificaciones.
            if (entry.startlistOnly) false
            else if (day != null && (entry.kind == SearchLogic.Kind.STAGE || race.isOneDay)) {
                app.repository.resultsStageNumberForDay(race.id, day.id, day.stageNumber).first
            } else {
                app.repository.inhouseStages(race.id).orEmpty().any { it.rowCount > 0 }
            }
        }
    }
} catch (error: kotlinx.coroutines.CancellationException) {
    throw error
} catch (_: Exception) {
    false
}

private fun cxName(race: CxRace): String =
    if (LocaleHolder.current.language == "en") race.nameEn?.takeIf { it.isNotBlank() } ?: race.name else race.name

/** Rango de fechas con el año: distingue las ediciones de 2026 y 2027. */
private fun dates(start: String, end: String): String {
    if (start.isEmpty()) return ""
    val range = DateFormatting.formatDateRange(start, end)
    val startYear = start.take(4)
    val endYear = end.take(4)
    return if (startYear == endYear) "$range $startYear" else DateFormatting.formatDateRange(start, start) + " $startYear – " + DateFormatting.formatDateRange(end, end) + " $endYear"
}

private fun divisionName(category: String?): String? = when (category) {
    "WT" -> "UCI WorldTeam"
    "PT" -> "UCI ProTeam"
    "WWT" -> "UCI Women's WorldTeam"
    "PRW" -> "UCI Women's ProTeam"
    else -> category
}

@Composable
private fun SearchRow(result: SearchLogic.Result, onClick: () -> Unit) {
    val entry = result.entry
    val english = LocaleHolder.current.language == "en"
    val race = entry.race
    val name: String
    val sub: List<String>
    when (entry.kind) {
        SearchLogic.Kind.TEAM -> {
            name = entry.team!!.name
            sub = listOfNotNull(divisionName(entry.team.category))
        }
        SearchLogic.Kind.RIDER -> {
            name = entry.rider!!.name
            sub = listOfNotNull(entry.rider.teamName)
        }
        SearchLogic.Kind.CX -> {
            val cx = entry.cx!!
            name = cxName(cx)
            sub = listOfNotNull(dates(entry.start, entry.end), CxPresentation.venueLabel(cx, english), cx.raceClass)
        }
        SearchLogic.Kind.STAGE -> {
            val day = entry.day!!
            val from = if (english) day.startLocationEn ?: day.startLocation else day.startLocation
            val to = if (english) day.finishLocationEn ?: day.finishLocation else day.finishLocation
            name = if (!from.isNullOrBlank() && !to.isNullOrBlank() && from != to) "$from › $to" else from ?: to ?: "—"
            sub = listOf(day.stageLabel, race!!.localizedName, dates(entry.start, entry.end)).filter { it.isNotBlank() }
        }
        SearchLogic.Kind.RACE -> {
            val day = entry.day
            val from = if (day != null && result.score == 2) day.localizedStartLocation else null
            val to = if (day != null && result.score == 2) day.localizedFinishLocation else null
            val place = if (!from.isNullOrBlank() && !to.isNullOrBlank() && from != to) "$from › $to" else from ?: to
            name = race!!.localizedName
            val startlistLabel = when {
                !entry.startlistOnly -> null
                race.startlistProvisional -> LocaleHolder.t("Lista provisional de inscritos", "Provisional startlist")
                else -> LocaleHolder.t("Inscritos", "Startlist")
            }
            sub = listOfNotNull(dates(entry.start, entry.end), race.uciCategory, place, startlistLabel)
        }
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(modifier = Modifier.width(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            when (entry.kind) {
                SearchLogic.Kind.TEAM -> {
                    val team = entry.team!!
                    val jersey = team.jerseyThumbUrl
                    if (jersey != null) {
                        TeamJerseyImage(url = jersey, height = ResultTeamMarkSize.Regular)
                    } else {
                        val badge = team.badge
                        val sides = badge?.badgeTorsoSides
                        val center = badge?.badgeTorsoCenter
                        val shorts = badge?.badgeShorts
                        if (sides != null && center != null && shorts != null) TeamColorBands(true, sides, center, shorts)
                    }
                }
                SearchLogic.Kind.RIDER -> {
                    val rider = entry.rider!!
                    RiderAvatar(
                        photoUrl = rider.thumbnailUrl,
                        initials = rider.initials,
                        colors = teamHeaderColors(rider.backgroundHex, rider.textHex),
                        size = 32.dp,
                    )
                }
                SearchLogic.Kind.CX -> {
                    val cx = entry.cx!!
                    RaceLogo(CxPresentation.logo(cx), size = 32.dp, placeholder = cx.raceClass != "CN")
                    CountryFlag(cx.countryCode, height = 11.dp, outlined = true)
                }
                else -> {
                    RaceLogo(race!!.logoUrl, size = 32.dp, placeholder = race.uciCategory != "CN")
                    if (!race.hideFlag) CountryFlag(entry.day?.countryCode ?: race.countryCode, height = 11.dp, outlined = true)
                }
            }
        }
        val showFemale = entry.kind == SearchLogic.Kind.RACE && RaceLogic.shouldShowFemaleIndicator(race)
        val largeFont = LocalDensity.current.fontScale >= 1.3f
        Column(modifier = Modifier.weight(1f)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = name,
                    style = CCText.S16,
                    fontWeight = androidx.compose.ui.text.font.FontWeight.Medium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = if (largeFont) 2 else 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                if (showFemale) FemaleBadge()
            }
            Text(
                text = metaSeparated(sub.joinToString(" · ")),
                inlineContent = metaSeparatorContent(),
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = if (largeFont) 2 else 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

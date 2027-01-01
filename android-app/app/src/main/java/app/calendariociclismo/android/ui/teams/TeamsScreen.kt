package app.calendariociclismo.android.ui.teams

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import app.calendariociclismo.android.ui.theme.CCRadius
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch
import androidx.compose.foundation.clickable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.TeamsTeam
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.CCSectionTopBar
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.search.CCSearchButton
import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.transfers.MarketSegments
import app.calendariociclismo.android.ui.transfers.TeamColorTile
import app.calendariociclismo.android.ui.transfers.TransferChipKind
import app.calendariociclismo.android.ui.transfers.TransferStateChip
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamsLogic

/**
 * Equipos 2027: el mercado de fichajes sin los movimientos, con el selector de
 * división y la rejilla de cuadros con los colores de cada equipo. Desde la 6.0
 * es una pestaña de la barra.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TeamsScreen(navController: NavController) {
    val context = LocalContext.current
    val repository = rememberApp().teamsRepository
    val directory by repository.directory.collectAsState()
    var attempt by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(directory == null) }
    var jerseysReady by remember { mutableStateOf(false) }
    var viewerTeam by remember { mutableStateOf<TeamsTeam?>(null) }
    var isRefreshing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(attempt) {
        loading = repository.directory.value == null
        runCatching { repository.loadDirectory() }
        loading = false
    }
    val teams = remember(directory) { directory?.let(repository::teams).orEmpty() }
    LaunchedEffect(teams) {
        if (teams.isEmpty()) {
            jerseysReady = false
            return@LaunchedEffect
        }
        val urls = teams.mapNotNull { it.jerseyThumbUrl }
        preloadTeamJerseys(context, urls)
        jerseysReady = true
    }
    val onRefresh: () -> Unit = {
        if (!isRefreshing) {
            scope.launch {
                isRefreshing = true
                try {
                    runCatching { repository.loadDirectory(force = true) }
                } finally {
                    isRefreshing = false
                }
            }
        }
    }
    viewerTeam?.let { team ->
        val front = team.jerseyUrl ?: team.jerseyThumbUrl
        if (!front.isNullOrBlank()) {
            TeamJerseyViewerDialog(
                teamName = team.name,
                frontUrl = front,
                backUrl = team.jerseyBackUrl,
                onDismiss = { viewerTeam = null },
            )
        }
    }
    Scaffold(
        // Pestaña de la barra (6.0): marca, título y buscador, como Resultados y Vídeos.
        topBar = {
            CCSectionTopBar(title = LocaleHolder.t("Equipos ${TeamsLogic.SEASON}", "${TeamsLogic.SEASON} teams")) {
                CCSearchButton()
            }
        },
    ) { padding ->
        when {
            teams.isNotEmpty() && jerseysReady -> PullToRefreshBox(
                isRefreshing = isRefreshing,
                onRefresh = onRefresh,
                modifier = Modifier.fillMaxSize().padding(padding),
            ) {
                TeamsContent(
                    teams = teams,
                    onOpenTeam = { teamId -> navController.navigate(Routes.team(teamId)) },
                    onEnlargeJersey = { team -> viewerTeam = team },
                    modifier = Modifier.fillMaxSize(),
                )
            }
            loading || teams.isNotEmpty() -> TeamsLoading(Modifier.padding(padding))
            else -> TeamsUnavailable(onRetry = { attempt++ }, modifier = Modifier.padding(padding))
        }
    }
}

@Composable
private fun TeamsContent(
    teams: List<TeamsTeam>,
    onOpenTeam: (String) -> Unit,
    onEnlargeJersey: (TeamsTeam) -> Unit,
    modifier: Modifier = Modifier,
) {
    var division by rememberSaveable { mutableStateOf(TeamsLogic.DIVISIONS.first()) }
    val adaptiveInfo = rememberAdaptiveLayoutInfo()
    BoxWithConstraints(modifier.fillMaxSize()) {
        val wide = AdaptiveLayoutPolicy.feedColumns(maxWidth.value - 32f, adaptiveInfo) == 2
        // Toda visualización no móvil (tableta vertical/horizontal, plegable abierto y escritorio):
        // todas las divisiones a la vez, sin conmutador, como en la web.
        val showAllDivisions = adaptiveInfo.supportsTwoPanes && maxWidth.value >= AdaptiveLayoutPolicy.TWO_COLUMN_MIN_DP
        val byDivision = remember(teams) {
            TeamsLogic.DIVISIONS.map { div -> div to teams.filter { it.division == div } }
                .filter { (_, list) -> list.isNotEmpty() }
        }
        val visible = remember(teams, division) { teams.filter { it.division == division } }
        val fontScale = LocalDensity.current.fontScale
        val minTileWidth = when {
            fontScale >= 1.15f -> 320.dp
            wide -> 200.dp
            else -> 160.dp
        }
        LazyVerticalGrid(
            columns = GridCells.Adaptive(minSize = minTileWidth),
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (showAllDivisions) {
                // Tableta y escritorio (todo lo que no sea móvil, como la web):
                // todas las divisiones a la vez, sin conmutador y a ancho completo.
                byDivision.forEachIndexed { index, (div, divTeams) ->
                    item(key = "header_$div", span = { GridItemSpan(maxLineSpan) }) {
                        DivisionHeader(div, divTeams.size, topPadding = if (index == 0) 4.dp else 18.dp)
                    }
                    items(divTeams, key = { it.id }) { team ->
                        TeamTile(team, onOpenTeam, onEnlargeJersey)
                    }
                }
            } else {
                item(key = "divisions", span = { GridItemSpan(maxLineSpan) }) {
                    MarketSegments(
                        options = TeamsLogic.DIVISIONS,
                        selected = division,
                        label = { it },
                        onSelect = { division = it },
                    )
                }
                item(key = "division_header", span = { GridItemSpan(maxLineSpan) }) {
                    DivisionHeader(division, visible.size, topPadding = 4.dp)
                }
                items(visible, key = { it.id }) { team ->
                    TeamTile(team, onOpenTeam, onEnlargeJersey)
                }
            }
        }
    }
}

/** Nombre de la división (sin contador ni metadatos extra). */
@Composable
private fun DivisionHeader(division: String, count: Int, topPadding: Dp) {
    Text(
        text = TeamsLogic.divisionPluralName(division),
        style = CCText.S16,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier
            .padding(top = topPadding)
            .semantics { heading() },
    )
}

/** Cuadro del equipo en sus colores: con maillot, banda neutra pulsable para abrirlo en grande. */
@Composable
private fun TeamTile(
    team: TeamsTeam,
    onOpenTeam: (String) -> Unit,
    onEnlargeJersey: (TeamsTeam) -> Unit,
) {
    val thumb = team.jerseyThumbUrl
    val openLabel = LocaleHolder.t("Ver en grande el maillot de ${team.name}", "Enlarge ${team.name} jersey")
    TeamColorTile(
        name = team.name,
        colors = team.headerColors(),
        onTap = { onOpenTeam(team.id) },
        leading = thumb?.let { url ->
            {
                Box(
                    modifier = Modifier
                        .width(48.dp)
                        .clickable(role = Role.Button, onClickLabel = openLabel) { onEnlargeJersey(team) }
                        .padding(horizontal = 5.dp, vertical = 4.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    TeamJerseyImage(url = url, height = 46.dp)
                }
            }
        },
        extra = {},
    )
}

/** Indicador centrado mientras llega la primera lectura. */
@Composable
internal fun TeamsLoading(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
    }
}

/** Sin datos (sin red y sin nada guardado): aviso y reintento. */
@Composable
internal fun TeamsUnavailable(
    onRetry: (() -> Unit)?,
    modifier: Modifier = Modifier,
    message: String = LocaleHolder.t(
        "No se han podido cargar los equipos. Comprueba la conexión.",
        "Teams could not be loaded. Check your connection.",
    ),
    actionLabel: String = LocaleHolder.t("Reintentar", "Retry"),
) {
    Box(modifier.fillMaxSize().padding(32.dp), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                message,
                style = CCText.S14,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
            if (onRetry != null) {
                OutlinedButton(
                    onClick = onRetry,
                    shape = RoundedCornerShape(CCRadius.Control),
                    border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(
                        containerColor = MaterialTheme.colorScheme.surface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    ),
                ) { Text(actionLabel) }
            }
        }
    }
}

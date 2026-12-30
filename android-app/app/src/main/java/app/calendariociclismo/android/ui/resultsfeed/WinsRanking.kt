package app.calendariociclismo.android.ui.resultsfeed

import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.SeasonWinRankingRow
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.RouteLoadingView
import app.calendariociclismo.android.ui.results.ResultsHeaderCell
import app.calendariociclismo.android.ui.results.ResultsTableMetrics
import app.calendariociclismo.android.ui.teams.LocalTeamsLinks
import app.calendariociclismo.android.ui.teams.riderLink
import app.calendariociclismo.android.ui.teams.splitRowLinks
import app.calendariociclismo.android.ui.teams.teamLink
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.util.SeasonWinRankingItem
import app.calendariociclismo.android.util.SeasonWinRankingLogic

/**
 * Victorias de la temporada: corredores y equipos por número de generales,
 * etapas y pruebas de un día ganadas. Espejo de `js/results/wins.js` y de
 * `WinsRankingView` (iOS). [levels]: el filtro de nivel de Hoy y Calendario.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun WinsRankingContent(
    rows: List<SeasonWinRankingRow>?,
    failed: Boolean,
    gender: RankingGender,
    entity: String,
    season: Int,
    levels: Set<String>,
    onGenderSelect: (RankingGender) -> Unit,
    onEntitySelect: (String) -> Unit,
    onSeasonSelect: (Int) -> Unit,
    onRetry: () -> Unit,
) {
    val female = gender == RankingGender.Female
    Column(Modifier.fillMaxSize()) {
        // Corredores o equipos, género y temporada: las filas que pida el ancho.
        FlowRow(
            modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            RankingSegments(
                options = listOf(
                    "rider" to stringResource(if (female) R.string.wins_riders_women else R.string.wins_riders),
                    "team" to stringResource(R.string.wins_teams),
                ),
                selected = entity,
                onSelect = onEntitySelect,
            )
            RankingGenderSegments(gender, onGenderSelect)
            RankingSegments(
                options = SeasonWinRankingLogic.SEASONS.map { it to it.toString() },
                selected = season,
                onSelect = onSeasonSelect,
            )
        }
        when {
            rows != null -> WinsRankingList(rows, gender, entity, season, levels)
            failed -> RankingErrorMessage(stringResource(R.string.wins_error), onRetry)
            else -> RouteLoadingView(message = stringResource(R.string.loading), title = stringResource(R.string.wins_tab))
        }
    }
}

@Composable
private fun WinsRankingList(rows: List<SeasonWinRankingRow>, gender: RankingGender, entity: String, season: Int, levels: Set<String>) {
    val ranking = remember(rows, gender, entity, levels) { SeasonWinRankingLogic.ranking(rows, gender.value, entity, levels) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val columns = WinsColumns(wide = splitRowLinks() && maxWidth >= 600.dp)
        // La tabla de las clasificaciones, por filas: una temporada pasa de 700 corredores.
        val surface = MaterialTheme.colorScheme.surface
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            if (ranking.isEmpty()) {
                item(key = "empty") {
                    val hasWins = rows.any { it.gender == gender.value && it.entity == entity }
                    Text(
                        text = if (hasWins) stringResource(R.string.wins_filter_empty) else stringResource(R.string.wins_empty, season),
                        modifier = Modifier.fillMaxWidth().padding(24.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )
                }
            } else {
                item(key = "header") {
                    Box(Modifier.clip(RoundedCornerShape(topStart = CCRadius.Surface, topEnd = CCRadius.Surface)).background(surface)) {
                        WinsRankingHeader(columns, isTeam = entity == "team", female = gender == RankingGender.Female)
                    }
                }
                itemsIndexed(ranking, key = { _, item -> item.row.id }) { index, item ->
                    val shape = if (index == ranking.lastIndex) {
                        RoundedCornerShape(bottomStart = CCRadius.Surface, bottomEnd = CCRadius.Surface)
                    } else {
                        RoundedCornerShape(0.dp)
                    }
                    Column(Modifier.clip(shape).background(surface)) {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        WinsRankingRow(item, columns)
                    }
                }
            }
        }
    }
}

/** Columnas: puesto, bandera, nombre, generales, etapas, un día y total. */
private class WinsColumns(val wide: Boolean) {
    val rank: Dp = 26.dp
    val flag: Dp = 20.dp
    val count: Dp = if (wide) 64.dp else 30.dp
    val total: Dp = if (wide) 64.dp else 36.dp
    val spacing: Dp = 4.dp
}

@Composable
private fun WinsRankingHeader(columns: WinsColumns, isTeam: Boolean, female: Boolean) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.HeaderVerticalPadding)
            .clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(columns.spacing),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ResultsHeaderCell("#", Modifier.width(columns.rank), align = TextAlign.Center)
        Spacer(Modifier.width(columns.flag + 6.dp))
        val team = stringResource(R.string.uci_ranking_team)
        ResultsHeaderCell(
            if (isTeam) team else stringResource(if (female) R.string.wins_rider_woman else R.string.wins_rider),
            Modifier.weight(1f),
        )
        if (columns.wide && !isTeam) ResultsHeaderCell(team, Modifier.weight(1f))
        listOf(R.string.wins_gc, R.string.wins_stages, R.string.wins_one_day).forEach { label ->
            ResultsHeaderCell(stringResource(label), Modifier.width(columns.count), align = TextAlign.Center)
        }
        ResultsHeaderCell(stringResource(R.string.wins_total), Modifier.width(columns.total), align = TextAlign.End)
    }
}

/** En compacto el equipo va bajo el corredor y la fila entera abre su ficha; en
 *  ancho es una columna y cada nombre abre la suya. */
@Composable
private fun WinsRankingRow(item: SeasonWinRankingItem, columns: WinsColumns) {
    val row = item.row
    val links = LocalTeamsLinks.current
    val split = columns.wide && !row.isTeam
    val hasPage = if (row.isTeam) links.teamRoute(row.id) != null else links.hasRider(row.id)
    val open: (() -> Unit)? = if (split || !hasPage) null else ({
        if (row.isTeam) links.openTeam(row.id) else links.openRider(row.id)
    })
    val description = listOfNotNull(
        "${item.rank}. ${row.name}",
        row.teamName.takeUnless { row.isTeam },
        stringResource(R.string.wins_row_cd, item.total, item.gc, item.stages, item.oneDay),
    ).joinToString(", ")
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = ResultsTableMetrics.minHeight(twoLines = !split))
            .then(if (open != null) Modifier.clickable(role = Role.Button, onClick = open) else Modifier)
            .then(if (split) Modifier else Modifier.semantics(mergeDescendants = true) { contentDescription = description })
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.verticalPadding(twoLines = !split)),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(columns.spacing),
    ) {
        val muted = MaterialTheme.colorScheme.onSurfaceVariant
        Text(
            text = item.rank.toString(),
            modifier = Modifier.width(columns.rank),
            style = CCText.S12.copy(fontFeatureSettings = "tnum"),
            fontWeight = FontWeight.SemiBold,
            color = muted,
            textAlign = TextAlign.Center,
            maxLines = 1,
        )
        Box(Modifier.width(columns.flag + 6.dp).padding(end = 6.dp), contentAlignment = Alignment.Center) {
            CountryFlag(countryCode = row.countryCode, height = 13.5.dp)
        }
        if (split) {
            Box(Modifier.weight(1f)) { WinsName(row.name, Modifier.riderLink(row.id)) }
            Box(Modifier.weight(1f)) { WinsTeam(row.teamName.orEmpty(), Modifier.teamLink(row.teamId)) }
        } else {
            Column(Modifier.weight(1f)) {
                WinsName(row.name)
                if (!row.isTeam) row.teamName?.let { WinsTeam(it) }
            }
        }
        listOf(item.gc, item.stages, item.oneDay).forEach { count ->
            Text(
                text = if (count == 0) "–" else count.toString(),
                modifier = Modifier.width(columns.count),
                style = CCText.S14.copy(fontFeatureSettings = "tnum"),
                textAlign = TextAlign.Center,
                maxLines = 1,
                softWrap = false,
            )
        }
        Text(
            text = item.total.toString(),
            modifier = Modifier.width(columns.total),
            style = CCText.S14.copy(fontFeatureSettings = "tnum"),
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.End,
            maxLines = 1,
            softWrap = false,
        )
    }
}

@Composable
private fun WinsName(name: String, modifier: Modifier = Modifier) {
    Text(name, modifier = modifier, style = CCText.S14, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

@Composable
private fun WinsTeam(name: String, modifier: Modifier = Modifier) {
    Text(
        name,
        modifier = modifier,
        style = CCText.S12,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
    )
}

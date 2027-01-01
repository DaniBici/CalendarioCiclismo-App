package app.calendariociclismo.android.ui.teams

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.data.model.ChampionJerseyDesign
import app.calendariociclismo.android.data.model.RaceJerseyRow
import app.calendariociclismo.android.data.model.RaceJerseys
import app.calendariociclismo.android.data.model.TeamsRiderResult
import app.calendariociclismo.android.data.model.TeamsRiderResultRow
import app.calendariociclismo.android.ui.adaptive.AdaptiveWidthClass
import app.calendariociclismo.android.ui.adaptive.rememberAdaptiveLayoutInfo
import app.calendariociclismo.android.ui.components.CategoryBadge
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.JerseyIcon
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.isRedundantTimeTrialType
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.scaledByFont
import app.calendariociclismo.android.ui.theme.stageTypeBadgeColor
import app.calendariociclismo.android.util.TeamsLogic
import app.calendariociclismo.android.util.UciResultsLogic
import kotlinx.coroutines.launch

/*
 * Tabla de resultados del corredor, de lo último a lo primero. Columnas: fecha,
 * puesto, carrera (logo y bandera, o el hueco del logo con la general tras la
 * etapa) y, en pantallas anchas, categoría y puntos UCI (en móvil compacto se
 * omiten como en la web para dar sitio al nombre de la carrera y al recorrido).
 * En una vuelta, la fila de la carrera lleva la general final; debajo, las
 * clasificaciones finales con su maillot y cada etapa con su recorrido. Cada
 * fila abre su clasificación en Resultados.
 */

private val RowGap = 6.dp
private val LogoSlot = 24.dp

@Composable
private fun categoryColumnWidth(): Dp = 56.dp.scaledByFont()

@Composable
private fun pointsColumnWidth(): Dp = 34.dp.scaledByFont()

/**
 * [seasonSummaries]: con valor, la lista mezcla temporadas y cada una lleva
 * delante su rótulo de año con días y puntos (temporada recién empezada).
 */
@Composable
internal fun RiderResultsTable(
    results: List<TeamsRiderResult>,
    jerseyDesigns: List<ChampionJerseyDesign>,
    seasonSummaries: Map<Int, TeamsLogic.SeasonSummary>?,
    cleanFeminine: Boolean = false,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    // Un juego de maillots por género: el diseño femenino de campeón va aparte.
    val jerseysByGender = remember(jerseyDesigns) { HashMap<String?, RaceJerseys>() }
    val wide = rememberAdaptiveLayoutInfo().widthClass != AdaptiveWidthClass.Compact
    val stacked = !wide && LocalDensity.current.fontScale >= 1.15f
    val dateWidth = (if (wide) 68.dp else 38.dp).scaledByFont()
    val showPoints = remember(results) {
        results.any { result ->
            TeamsLogic.pointsText(result.points).isNotEmpty() ||
                result.rows.any { row -> TeamsLogic.pointsText(row.points).isNotEmpty() }
        }
    }
    TeamsListCard {
        var season: Int? = null
        results.forEachIndexed { index, result ->
            val newSeason = seasonSummaries != null && result.season != season
            if (newSeason) {
                if (index > 0) TeamsRowDivider()
                TeamsYearLabel(result.season, horizontalPadding = 10.dp) {
                    seasonSummaries?.get(result.season)?.let { SeasonSummaryText(it) }
                }
                season = result.season
            } else if (index > 0) {
                TeamsRowDivider()
            }
            val jerseys = jerseysByGender.getOrPut(result.gender) { RaceJerseys(designs = jerseyDesigns, gender = result.gender) }
            if (stacked) {
                StackedRaceResultRow(result, jerseys, cleanFeminine = cleanFeminine, onOpen = onOpen)
                result.rows.forEach { row ->
                    TeamsRowDivider()
                    if (row.isStage) StackedStageResultRow(result, row, jerseys, cleanFeminine = cleanFeminine, onOpen = onOpen)
                    else StackedClassificationResultRow(result, row, jerseys, cleanFeminine = cleanFeminine, onOpen = onOpen)
                }
            } else {
                RaceResultRow(result, jerseys, wide = wide, showPoints = showPoints, dateWidth = dateWidth, cleanFeminine = cleanFeminine, onOpen = onOpen)
                result.rows.forEach { row ->
                    TeamsRowDivider()
                    if (row.isStage) StageResultRow(result, row, jerseys, wide = wide, showPoints = showPoints, dateWidth = dateWidth, gcClickable = wide, cleanFeminine = cleanFeminine, onOpen = onOpen)
                    else ClassificationResultRow(result, row, jerseys, wide = wide, showPoints = showPoints, dateWidth = dateWidth, cleanFeminine = cleanFeminine, onOpen = onOpen)
                }
            }
        }
    }
}

/** Puntos UCI con sufijo en filas de dos líneas (sin rótulos de columna). */
@Composable
private fun StackedPointsText(pointsText: String, emphasis: Boolean) {
    Text(
        text = "$pointsText UCI",
        style = CCText.S12,
        fontWeight = if (emphasis) FontWeight.Medium else FontWeight.Normal,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.End,
        maxLines = 1,
        softWrap = false,
    )
}

/** Fila de carrera en dos líneas cuando la letra está ampliada (≥ 1,15×). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StackedRaceResultRow(
    result: TeamsRiderResult,
    jerseys: RaceJerseys,
    cleanFeminine: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    val isIrm = UciResultsLogic.showsIrm(result.position, result.irm)
    val dateText = TeamsLogic.dateRange(result.startDate, result.endDate, splitCrossMonth = false)
    val pointsText = TeamsLogic.pointsText(result.points)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(if (result.isStageRace) MaterialTheme.colorScheme.surfaceTint else Color.Transparent)
            .clickable { onOpen(TeamsLogic.raceTarget(result.raceId, result.isStageRace)) }
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FlowRow(
                modifier = Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                if (dateText.isNotEmpty()) {
                    Text(
                        text = dateText,
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
                PositionText(result.position, result.irm, cleanFeminine)
                CategoryBadge(result.category, height = 20.dp)
            }
            if (pointsText.isNotEmpty()) {
                StackedPointsText(pointsText, emphasis = true)
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(RowGap),
        ) {
            if (!result.isNationalChampionship) {
                RaceLogo(url = result.logoUrl, size = LogoSlot, placeholder = true)
            }
            CountryFlag(countryCode = result.countryCode, height = 11.dp, outlined = true)
            val displayRaceName = result.displayName(cleanFeminine)
            Text(
                text = displayRaceName,
                style = CCText.S14,
                fontWeight = FontWeight.Bold,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            if (!isRedundantTimeTrialType(result.timeTrial, null, displayRaceName)) {
                TeamsLogic.chronoLabel(result.timeTrial)?.let { ChronoMark(it) }
            }
            if (!isIrm) Jersey(result.jersey, jerseys)
        }
    }
}

/** Clasificación final de una vuelta en escala de letra grande. */
@Composable
private fun StackedClassificationResultRow(
    result: TeamsRiderResult,
    row: TeamsRiderResultRow,
    jerseys: RaceJerseys,
    cleanFeminine: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    val isIrm = UciResultsLogic.showsIrm(row.position, row.irm)
    val isWin = row.position == 1 && !isIrm
    val pointsText = TeamsLogic.pointsText(row.points)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpen(TeamsLogic.classificationTarget(result.raceId, row.classKind)) }
            .padding(start = 18.dp, end = 10.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        PositionText(row.position, row.irm, cleanFeminine)
        Text(
            text = TeamsLogic.classificationLabel(row.classKind),
            style = CCText.S12,
            fontWeight = if (isWin) FontWeight.Bold else FontWeight.Normal,
            color = if (isWin) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        if (!isIrm) Jersey(row.jersey, jerseys)
        if (pointsText.isNotEmpty()) {
            StackedPointsText(pointsText, emphasis = isWin)
        }
    }
}

/** Etapa de una vuelta en escala de letra grande: datos arriba y recorrido debajo. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StackedStageResultRow(
    result: TeamsRiderResult,
    row: TeamsRiderResultRow,
    jerseys: RaceJerseys,
    cleanFeminine: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    val isIrm = UciResultsLogic.showsIrm(row.position, row.irm)
    val isWin = row.position == 1 && !isIrm
    val dateText = row.date?.let(TeamsLogic::numericDate).orEmpty()
    val pointsText = TeamsLogic.pointsText(row.points)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpen(TeamsLogic.stageTarget(result.raceId, row.stage)) }
            .padding(start = 18.dp, end = 10.dp, top = 6.dp, bottom = 6.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FlowRow(
                modifier = Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                if (dateText.isNotEmpty()) {
                    Text(
                        text = dateText,
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false,
                    )
                }
                PositionText(row.position, row.irm, cleanFeminine)
                Text(
                    text = TeamsLogic.stageLabel(row.stage),
                    style = CCText.S12,
                    fontWeight = if (isWin) FontWeight.Bold else FontWeight.Normal,
                    color = if (isWin) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    softWrap = false,
                )
                TeamsLogic.chronoLabel(row.timeTrial)?.let { ChronoMark(it) }
            }
            if (pointsText.isNotEmpty()) {
                StackedPointsText(pointsText, emphasis = isWin)
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(RowGap),
        ) {
            row.route?.takeIf { it.isNotBlank() }?.let { route ->
                Text(
                    text = route,
                    style = CCText.S12,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
            } ?: Spacer(Modifier.weight(1f))
            row.gcAfter?.let { gc ->
                Text(
                    text = gcAfterBadgeText(gc, cleanFeminine),
                    style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    softWrap = false,
                )
            }
            if (!isIrm) Jersey(row.jersey, jerseys)
        }
    }
}

/** Celdas comunes de una fila: fecha, puesto y lo demás. */
@Composable
private fun ResultRow(
    target: TeamsLogic.ResultsTarget,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
    date: String?,
    dateWidth: Dp,
    position: @Composable () -> Unit,
    minHeight: Dp,
    backgroundColor: Color = Color.Transparent,
    content: @Composable RowScope.() -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(backgroundColor)
            .heightIn(min = minHeight)
            .clickable { onOpen(target) }
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(RowGap),
    ) {
        val isMultilineDate = date?.contains('\n') == true
        Text(
            text = date.orEmpty(),
            style = if (isMultilineDate) CCText.S12.copy(lineHeight = CCText.S12.fontSize * 1.15f) else CCText.S12,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = if (isMultilineDate) 2 else 1,
            softWrap = isMultilineDate,
            modifier = Modifier.width(dateWidth),
        )
        Box(Modifier.width(positionColumnWidth() + 6.dp).padding(end = 6.dp), contentAlignment = Alignment.CenterEnd) { position() }
        content()
    }
}

@Composable
private fun RaceResultRow(
    result: TeamsRiderResult,
    jerseys: RaceJerseys,
    wide: Boolean,
    showPoints: Boolean,
    dateWidth: Dp,
    cleanFeminine: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    val isIrm = UciResultsLogic.showsIrm(result.position, result.irm)
    val dateText = if (wide) {
        TeamsLogic.dateRange(result.startDate, result.endDate)
    } else {
        TeamsLogic.compactDateRange(result.startDate, result.endDate)
    }
    ResultRow(
        target = TeamsLogic.raceTarget(result.raceId, result.isStageRace),
        onOpen = onOpen,
        date = dateText,
        dateWidth = dateWidth,
        position = { PositionText(result.position, result.irm, cleanFeminine) },
        minHeight = 40.dp,
        backgroundColor = if (result.isStageRace) MaterialTheme.colorScheme.surfaceTint else Color.Transparent,
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(RowGap),
        ) {
            // Campeonatos Nacionales sin logo ni hueco de logo, igual que en Calendario.
            if (!result.isNationalChampionship) {
                RaceLogo(url = result.logoUrl, size = LogoSlot, placeholder = true)
            }
            CountryFlag(countryCode = result.countryCode, height = 11.dp, outlined = true)
            val displayRaceName = result.displayName(cleanFeminine)
            Text(
                text = displayRaceName,
                style = CCText.S14,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            if (!isRedundantTimeTrialType(result.timeTrial, null, displayRaceName)) {
                TeamsLogic.chronoLabel(result.timeTrial)?.let { ChronoMark(it) }
            }
            if (!isIrm) Jersey(result.jersey, jerseys)
        }
        if (wide) {
            Box(Modifier.width(categoryColumnWidth()), contentAlignment = Alignment.CenterStart) {
                CategoryBadge(result.category, height = 20.dp)
            }
            if (showPoints) {
                PointsCell(result.points, detail = null, emphasis = true)
            }
        }
    }
}

@Composable
private fun ClassificationResultRow(
    result: TeamsRiderResult,
    row: TeamsRiderResultRow,
    jerseys: RaceJerseys,
    wide: Boolean,
    showPoints: Boolean,
    dateWidth: Dp,
    cleanFeminine: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    val isIrm = UciResultsLogic.showsIrm(row.position, row.irm)
    val isWin = row.position == 1 && !isIrm
    ResultRow(
        target = TeamsLogic.classificationTarget(result.raceId, row.classKind),
        onOpen = onOpen,
        date = null,
        dateWidth = dateWidth,
        position = { PositionText(row.position, row.irm, cleanFeminine) },
        minHeight = 32.dp,
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(RowGap),
        ) {
            Text(
                text = TeamsLogic.classificationLabel(row.classKind),
                style = CCText.S12,
                fontWeight = if (isWin) FontWeight.Bold else FontWeight.Normal,
                color = if (isWin) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            if (!isIrm) Jersey(row.jersey, jerseys)
        }
        if (wide) {
            Box(Modifier.width(categoryColumnWidth()))
            if (showPoints) {
                PointsCell(row.points, detail = null, emphasis = isWin)
            }
        }
    }
}

@Composable
private fun StageResultRow(
    result: TeamsRiderResult,
    row: TeamsRiderResultRow,
    jerseys: RaceJerseys,
    wide: Boolean,
    showPoints: Boolean,
    dateWidth: Dp,
    gcClickable: Boolean,
    cleanFeminine: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    val isIrm = UciResultsLogic.showsIrm(row.position, row.irm)
    val isWin = row.position == 1 && !isIrm
    ResultRow(
        target = TeamsLogic.stageTarget(result.raceId, row.stage),
        onOpen = onOpen,
        date = row.date?.let(TeamsLogic::numericDate),
        dateWidth = dateWidth,
        position = { PositionText(row.position, row.irm, cleanFeminine) },
        minHeight = 32.dp,
    ) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(RowGap)) {
                Text(
                    text = TeamsLogic.stageLabel(row.stage),
                    style = CCText.S12,
                    fontWeight = if (isWin) FontWeight.Bold else FontWeight.Normal,
                    color = if (isWin) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                )
                TeamsLogic.chronoLabel(row.timeTrial)?.let { ChronoMark(it) }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(RowGap),
            ) {
                row.route?.takeIf { it.isNotBlank() }?.let { route ->
                    Text(
                        text = route,
                        style = CCText.S12,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                } ?: Spacer(Modifier.weight(1f))
                row.gcAfter?.let { gc ->
                    GcAfterStage(
                        position = gc,
                        feminine = cleanFeminine,
                        target = TeamsLogic.stageTarget(result.raceId, row.stage, gc = true),
                        clickable = gcClickable,
                        onOpen = onOpen,
                    )
                }
                if (!isIrm) Jersey(row.jersey, jerseys)
            }
        }
        if (wide) {
            Box(Modifier.width(categoryColumnWidth()))
            if (showPoints) {
                PointsCell(
                    row.points,
                    detail = TeamsLogic.stagePointsDetail(row.stagePoints, row.leaderPoints),
                    emphasis = isWin,
                )
            }
        }
    }
}

/**
 * Puesto en la general tras la etapa, en el hueco del logo: en acento, menor y
 * más grueso si es el líder. Vacío en la última etapa (la general final va en
 * la fila de la carrera). En móvil no lleva toque propio: toda la fila abre la
 * etapa sin riesgo de confusión.
 */
@Composable
private fun GcAfterStage(
    position: Int?,
    feminine: Boolean,
    target: TeamsLogic.ResultsTarget,
    clickable: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
) {
    if (position == null) return
    Text(
        text = gcAfterBadgeText(position, feminine),
        style = CCText.S12.copy(fontFeatureSettings = "tnum"),
        fontWeight = if (position == 1) FontWeight.Bold else FontWeight.SemiBold,
        color = if (position == 1) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
        softWrap = false,
        modifier = Modifier
            .then(
                if (clickable) {
                    Modifier
                        .clickable(onClickLabel = TeamsLogic.ordinal(position, feminine)) { onOpen(target) }
                        .semantics { contentDescription = gcAfterLabel(position, feminine) }
                } else {
                    Modifier
                },
            ),
    )
}

private fun gcAfterBadgeText(position: Int, feminine: Boolean): String {
    val isEn = app.calendariociclismo.android.util.LocaleHolder.shouldShowEnglishContent
    return if (isEn) "GC ${englishOrdinal(position)}" else "CG $position.º"
}

private fun englishOrdinal(n: Int): String {
    val mod100 = n % 100
    val suffix = when {
        mod100 in 11..13 -> "th"
        n % 10 == 1 -> "st"
        n % 10 == 2 -> "nd"
        n % 10 == 3 -> "rd"
        else -> "th"
    }
    return "$n$suffix"
}

private fun gcAfterLabel(position: Int, feminine: Boolean): String =
    app.calendariociclismo.android.util.LocaleHolder.t(
        "General tras la etapa: ${TeamsLogic.ordinal(position, feminine)}",
        "GC after the stage: ${TeamsLogic.ordinal(position, feminine)}",
    )

/** CRI, CRE o Cronoescalada, en el azul de contrarreloj de los tipos de etapa. */
@Composable
internal fun ChronoMark(text: String) {
    Text(
        text = text,
        style = CCText.S12,
        fontWeight = FontWeight.SemiBold,
        color = stageTypeBadgeColor("itt").foreground,
        maxLines = 1,
    )
}

@Composable
private fun Jersey(row: RaceJerseyRow?, jerseys: RaceJerseys) {
    // Los maillots de campeón (nacional, mundial, europeo) no se repiten en cada resultado.
    if (row == null || row.jerseyKind == "champion") return
    val mark = jerseys.mark(row) ?: return
    JerseyIcon(mark)
}

/**
 * Puntos UCI de la fila. Con liderato, un toque muestra el desglose («X por la
 * etapa + Y por el liderato»).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PointsCell(points: Double?, detail: String?, emphasis: Boolean = false) {
    val text = TeamsLogic.pointsText(points)
    val modifier = Modifier.width(pointsColumnWidth())
    val label = @Composable { m: Modifier ->
        Text(
            text = text,
            style = CCText.S12,
            fontWeight = if (emphasis) FontWeight.Medium else FontWeight.Normal,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.End,
            maxLines = 1,
            softWrap = false,
            modifier = m,
        )
    }
    if (detail == null || text.isEmpty()) {
        label(modifier)
        return
    }
    val state = rememberTooltipState(isPersistent = false)
    val scope = rememberCoroutineScope()
    TooltipBox(
        positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
        tooltip = { PlainTooltip { Text(detail) } },
        state = state,
        modifier = modifier,
    ) {
        label(
            Modifier
                .fillMaxWidth()
                .clickable(onClickLabel = detail) { scope.launch { state.show() } }
                .semantics { contentDescription = "$text. $detail" },
        )
    }
}

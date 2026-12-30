package app.calendariociclismo.android.ui.results

import app.calendariociclismo.android.ui.components.LocalRaceAccent
import app.calendariociclismo.android.ui.adaptive.AdaptiveLayoutPolicy
import app.calendariociclismo.android.ui.components.JerseyIcon
import app.calendariociclismo.android.ui.components.LocalRiderJerseys
import app.calendariociclismo.android.ui.components.ResultTeamMark
import app.calendariociclismo.android.ui.components.ResultTeamMarkSize
import app.calendariociclismo.android.ui.teams.cxRiderLink
import app.calendariociclismo.android.ui.teams.riderLink
import app.calendariociclismo.android.ui.teams.rowTeamLink
import app.calendariociclismo.android.ui.teams.splitRowLinks
import app.calendariociclismo.android.ui.teams.teamLink
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.stage.StageVideosPanel
import app.calendariociclismo.android.util.StageVideoLogic
import java.math.BigDecimal
import androidx.compose.foundation.border
import androidx.compose.foundation.selection.selectable
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import app.calendariociclismo.android.ui.components.railBackground
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.outlined.Cancel
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import kotlinx.coroutines.CoroutineScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.rememberHaptics
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.addOutline
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.data.model.RaceUciResultRow
import app.calendariociclismo.android.data.model.RaceUciStage
import app.calendariociclismo.android.data.model.RaceClassificationConfig
import app.calendariociclismo.android.data.model.ResolvedRider
import app.calendariociclismo.android.data.model.Team
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.ccCardShadow
import app.calendariociclismo.android.ui.theme.scaledByFont
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.RiderNameText
import app.calendariociclismo.android.ui.components.WholeWordText
import app.calendariociclismo.android.ui.components.textWidthPx
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.components.MiniElevationProfile
import app.calendariociclismo.android.ui.stage.ProfileThemes
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.startlist.TeamColorBands
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.UciResultsLogic
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.brandSoft

// ── Etiqueta de la pestaña de clasificación ────────────────────────
@Composable
internal fun classLabel(classKind: String): String = stringResource(
    when (classKind) {
        "stage" -> R.string.results_tab_stage
        "gc" -> R.string.results_tab_gc
        "points" -> R.string.results_tab_points
        "kom" -> R.string.results_tab_kom
        "youth" -> R.string.results_tab_youth
        "teams" -> R.string.results_tab_teams
        else -> R.string.results_tab_stage
    }
)

/** Header simple para clasificación final / carrera de un día sin raceDay. */
@Composable
internal fun ResultsPlainHeader(race: Race, onBack: (() -> Unit)?) {
    CCCard(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (onBack != null) {
                IconButton(onClick = onBack, modifier = Modifier.size(32.dp)) {
                    Icon(
                        imageVector = CCIcons.ArrowLeft,
                        contentDescription = stringResource(R.string.action_back),
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
            if (!race.countryCode.isNullOrBlank()) CountryFlag(countryCode = race.countryCode)
            Text(
                race.localizedName,
                modifier = Modifier.weight(1f).semantics { heading() },
                style = CCText.S16,
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (race.logoUrl != null) RaceLogo(url = race.logoUrl, size = 36.dp)
        }
    }
}

@Composable
internal fun ResultsStageContextCard(
    raceDay: RaceDay,
    race: Race,
    officialProfileUrl: String? = null,
    onOfficialProfileTap: (String) -> Unit = {},
    videos: List<StageVideoLogic.Entry> = emptyList(),
    onVideoExternal: (String) -> Unit = {},
    onProfileTap: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ResultsStageDataCard(raceDay, race, officialProfileUrl, onOfficialProfileTap, onProfileTap)
        // Vídeos de la jornada tras «Perfil y datos»: acordeón con el primero abierto.
        if (videos.isNotEmpty()) {
            StageVideosPanel(videos, race.isOneDay, stateKey = raceDay.id, onExternalLinkTap = onVideoExternal)
        }
    }
}

@Composable
private fun ResultsStageDataCard(
    raceDay: RaceDay,
    race: Race,
    officialProfileUrl: String?,
    onOfficialProfileTap: (String) -> Unit,
    onProfileTap: () -> Unit,
) {
    val visibleOfficialProfileUrl = officialProfileUrl.takeUnless { raceDay.profileNotViewable }
    val hasMetrics = raceDay.distanceKm != null || raceDay.elevationProfile?.elevationGain != null ||
        raceDay.neutralStartTimeUtc != null || raceDay.averageSpeedKmh != null || raceDay.hasValidTimeLimit
    if (!raceDay.hasElevationProfile && visibleOfficialProfileUrl == null && !hasMetrics) return
    CCCard(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            raceDay.elevationProfile?.takeIf { raceDay.hasElevationProfile }?.let { profile ->
                Column(
                    modifier = Modifier.fillMaxWidth().clickable(onClick = onProfileTap),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        LocaleHolder.t("Perfil y datos", "Profile and data"),
                        style = CCText.S16,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.semantics { heading() },
                    )
                    MiniElevationProfile(
                        profile = profile,
                        tint = race.colorHex?.let { app.calendariociclismo.android.ui.theme.colorFromHex(it) }
                            ?: MaterialTheme.colorScheme.primary,
                        height = 58.dp,
                        summits = raceDay.profileSummits.orEmpty(),
                        waypoints = raceDay.profileWaypoints.orEmpty(),
                        primaryType = raceDay.primaryType,
                        forceCompleted = true,
                        themeName = ProfileThemes.name(race.slug, raceDay.slug),
                    )
                }
            }
            visibleOfficialProfileUrl?.let { url ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOfficialProfileTap(url) }
                        .heightIn(min = 48.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        LocaleHolder.t("Perfil oficial", "Official profile"),
                        style = CCText.S14,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f),
                    )
                    Icon(CCIcons.ChevronRight, contentDescription = null)
                }
            }
            raceDay.distanceFormatted?.let {
                ResultsContextMetric(LocaleHolder.t("Distancia", "Distance"), it)
            }
            raceDay.elevationGainFormatted?.let {
                ResultsContextMetric(LocaleHolder.t("Desnivel", "Elevation gain"), it)
            }
            raceDay.neutralStartTimeUtc?.let { raw ->
                DateFormatting.formatTimeLocal(raw)?.let {
                    ResultsContextMetric(LocaleHolder.t("Salida neutralizada", "Neutral start"), it)
                }
            }
            raceDay.averageSpeedKmh?.takeIf { it > 0 }?.let {
                ResultsContextMetric(LocaleHolder.t("Velocidad media", "Average speed"), averageSpeedText(it))
            }
            if (raceDay.hasValidTimeLimit) RaceDay.formatDuration(raceDay.timeLimitSeconds)?.let {
                ResultsContextMetric(LocaleHolder.t("Fuera de control", "Time limit"), it)
            }
        }
    }
}

/** Velocidad media con los decimales del idioma (hasta dos), como la web. */
private fun averageSpeedText(value: Double): String {
    val locale = if (LocaleHolder.shouldShowEnglishContent) java.util.Locale.UK else java.util.Locale.forLanguageTag("es-ES")
    val format = java.text.NumberFormat.getNumberInstance(locale).apply {
        minimumFractionDigits = 0
        maximumFractionDigits = 2
    }
    return "${format.format(value)} km/h"
}

@Composable
private fun ResultsContextMetric(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = CCText.S14, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = CCText.S14.copy(fontFeatureSettings = "tnum"))
    }
}

/**
 * Ancho natural de una celda de banda: el texto en negrita, para que no cambie
 * al seleccionarla, más 8 dp de relleno por lado, con un mínimo.
 */
private fun bandCellWidth(
    measurer: TextMeasurer,
    density: Density,
    label: String,
    style: TextStyle,
    minWidth: Dp,
): Dp {
    val textWidth = measurer.measure(
        text = label,
        style = style.copy(fontWeight = FontWeight.Bold),
        maxLines = 1,
    ).size.width
    return maxOf(minWidth, with(density) { textWidth.toDp() } + 16.dp)
}

/**
 * Selector de etapa (P · 1 · 2 · … · F) y de categoría de Ciclocross: banda
 * enmarcada como la tira de documentos. Si las celdas caben, la banda ocupa el
 * 100 % del ancho y cada una el 1/n; si no (21 etapas), es un carril con
 * flechas que centra la celda activa. Paridad: iOS `ResultsStageSelector`.
 */
@Composable
internal fun ResultsStageSelector(
    stageKeys: List<String>,
    activeKey: String?,
    isEn: Boolean,
    labelForKey: ((String) -> String)? = null,
    accessibilityLabelForKey: (@Composable (String) -> String)? = null,
    onSelect: (String?) -> Unit,
) {
    val finalLbl = stringResource(R.string.results_stage_final_short)
    val finalAccessibilityLabel = stringResource(R.string.results_stage_final_accessibility)
    val prologueAccessibilityLabel = stringResource(R.string.results_stage_prologue_accessibility)
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val cells = stageKeys.map { key ->
        // 'final'→F · '0'→P · '3'/'3A' → el número con su sufijo de sector.
        val (num, sfx) = UciResultsLogic.parseResultStageKey(key)
        val lbl = labelForKey?.invoke(key) ?: when {
            key == "final" -> finalLbl
            num == 0 -> "P"
            else -> "$num$sfx"
        }
        val accessibilityLabel = accessibilityLabelForKey?.invoke(key) ?: when {
            key == "final" -> finalAccessibilityLabel
            num == 0 -> prologueAccessibilityLabel
            else -> stringResource(R.string.results_stage_accessibility, "$num$sfx")
        }
        BandCell(key, bandCellWidth(measurer, density, lbl, CCText.S14, 48.dp)) { cellModifier ->
            StageBandCell(lbl, key == activeKey, accessibilityLabel, cellModifier) { onSelect(key) }
        }
    }
    ResultsBand(
        cells = cells,
        activeKey = activeKey,
        height = 48.dp,
        moreLabel = stringResource(R.string.results_rail_more),
        previousLabel = stringResource(R.string.results_rail_previous),
    )
}

/**
 * Celda de la banda de etapas y categorías: la activa, con el acento al 15 % y
 * texto de acento; en las Grandes Vueltas, con el color de la carrera.
 */
@Composable
private fun StageBandCell(
    label: String,
    selected: Boolean,
    accessibilityLabel: String,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val race = LocalRaceAccent.current
    Box(
        modifier = modifier
            .background(if (selected) race?.fill ?: colors.brandSoft else Color.Transparent)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .semantics { contentDescription = accessibilityLabel },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            label,
            modifier = Modifier.padding(horizontal = 8.dp),
            style = CCText.S14,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
            color = if (selected) race?.ink ?: colors.accentText else colors.onSurfaceVariant,
            maxLines = 1,
        )
    }
}

/**
 * Estado de la transición al cambiar de clasificación deslizando. Vive a nivel
 * de pantalla: el contenido puede recrearse al cambiar de clasificación o de
 * categoría (claves de LazyColumn) sin cortar la animación de entrada.
 */
@Stable
internal class ClassificationSwipeState(internal val scope: CoroutineScope) {
    internal val offset = Animatable(0f)
    internal var animating = false
}

@Composable
internal fun rememberClassificationSwipeState(): ClassificationSwipeState {
    val scope = rememberCoroutineScope()
    return remember(scope) { ClassificationSwipeState(scope) }
}

/**
 * Deslizamiento lateral sobre una clasificación: pasa a la anterior o a la
 * siguiente de [options] con la transición de Hoy (el contenido sale por el
 * lado del gesto y el nuevo entra por el contrario). El arrastre vertical
 * sigue desplazando la lista.
 */
internal fun Modifier.classificationSwipe(
    options: List<String>,
    current: String?,
    state: ClassificationSwipeState,
    onSelect: (String) -> Unit,
): Modifier = composed {
    val haptic = rememberHaptics()
    val threshold = with(LocalDensity.current) { 80.dp.toPx() }
    val latestOptions by rememberUpdatedState(options)
    val latestCurrent by rememberUpdatedState(current)
    val latestOnSelect by rememberUpdatedState(onSelect)
    graphicsLayer { translationX = state.offset.value }.pointerInput(state) {
        var total = 0f
        detectHorizontalDragGestures(
            onDragStart = { total = 0f },
            onHorizontalDrag = { change, amount -> total += amount; change.consume() },
            onDragEnd = {
                val index = latestCurrent?.let(latestOptions::indexOf) ?: -1
                val forward = total < 0
                val target = index + if (forward) 1 else -1
                if (!state.animating && index >= 0 && kotlin.math.abs(total) > threshold && target in latestOptions.indices) {
                    haptic(Haptics.Event.Selection)
                    val key = latestOptions[target]
                    val width = size.width.toFloat()
                    if (width <= 0f || !android.animation.ValueAnimator.areAnimatorsEnabled()) {
                        latestOnSelect(key)
                    } else {
                        state.animating = true
                        state.scope.launch {
                            val direction = if (forward) -1f else 1f
                            try {
                                state.offset.animateTo(direction * width, tween(150))
                                latestOnSelect(key)
                                state.offset.snapTo(-direction * width)
                                state.offset.animateTo(0f, tween(200))
                            } finally {
                                state.animating = false
                            }
                        }
                    }
                }
            },
        )
    }
}

/**
 * Banda de pestañas de clasificación: mismo fondo y mismos separadores que la
 * de etapas. Si caben, cada pestaña ocupa su ancho natural más una parte igual
 * del sobrante; si no, carril con flechas que centra la activa. Paridad: iOS
 * `ResultsClassTabsBar`.
 */
@Composable
internal fun ResultsClassTabsBar(
    stages: List<RaceUciStage>,
    classificationConfig: List<RaceClassificationConfig>,
    activeClassKind: String,
    isEn: Boolean,
    onSelectClass: (String) -> Unit,
) {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val cells = stages.map { st ->
        val config = classificationConfig.firstOrNull { it.classKind == st.classKind }
        val label = config?.let { UciResultsLogic.classificationLabel(it, isEn) } ?: classLabel(st.classKind)
        val tint = UciResultsLogic.classificationColor(config)?.let {
            app.calendariociclismo.android.ui.theme.colorFromHex(it)
        }
        BandCell(st.classKind, bandCellWidth(measurer, density, label, CCText.S14, 48.dp)) { cellModifier ->
            ClassBandTab(label, st.classKind == activeClassKind, tint, cellModifier) { onSelectClass(st.classKind) }
        }
    }
    ResultsBand(
        cells = cells,
        activeKey = activeClassKind,
        height = 48.dp,
        moreLabel = stringResource(R.string.results_more_classifications),
        previousLabel = stringResource(R.string.results_previous_classifications),
    )
}

/**
 * Pestaña de la banda de clasificaciones: el color del maillot, si la
 * clasificación lo declara, va pegado al borde superior de la celda (Etapa y
 * Equipos no lo llevan); la activa, con texto principal en negrita y subrayado
 * de acento de 2 dp; las inactivas, en gris. En las Grandes Vueltas la activa
 * se rellena con el color de la carrera.
 */
@Composable
private fun ClassBandTab(
    label: String,
    selected: Boolean,
    tint: Color?,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val race = LocalRaceAccent.current.takeIf { selected }
    Column(
        modifier = modifier
            .background(if (selected) race?.fill ?: colors.brandSoft else Color.Transparent)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick),
    ) {
        Box(Modifier.fillMaxWidth().height(3.dp).background(tint ?: Color.Transparent))
        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
            Text(
                label,
                modifier = Modifier.padding(horizontal = 8.dp),
                style = CCText.S12,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
                color = race?.ink ?: if (selected) colors.accentText else colors.onSurfaceVariant,
                maxLines = 1,
                // Sin partir el rótulo: la celda mide su ancho natural y, si el
                // redondeo la dejase un píxel corta, se recorta en vez de cortar letras.
                softWrap = false,
            )
        }
        Box(Modifier.fillMaxWidth().height(2.dp).background(if (selected && race == null) colors.accentText else Color.Transparent))
    }
}

/**
 * Línea de estado de la clasificación («General · Oficial») con el filtro de
 * equipos en el extremo derecho; en carreras de un día solo lleva el estado.
 * Reserva el alto del filtro: la lista de equipos llega con la tabla.
 */
@Composable
internal fun ResultsStatusFilterRow(
    stage: RaceUciStage,
    classificationLabel: String,
    showClassificationLabel: Boolean,
    teamsAvailable: List<String>,
    selectedTeam: String?,
    onSelectTeam: (String?) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.weight(1f)) {
            ResultsPublicationStatus(
                stage = stage,
                classificationLabel = classificationLabel,
                showClassificationLabel = showClassificationLabel,
            )
        }
        if (teamsAvailable.size >= 2) {
            ResultsTeamFilter(teams = teamsAvailable, selected = selectedTeam, onSelect = onSelectTeam)
        }
    }
}

/**
 * Filtro por equipo: «Equipo ▾» en reposo; con un equipo elegido, su nombre en
 * una etiqueta de acento con una x que lo quita. El menú conserva «Todos los
 * equipos» como primer elemento y marca el elegido. Es un menú anclado a un
 * botón, no el menú de un campo de texto.
 */
@Composable
private fun ResultsTeamFilter(
    teams: List<String>,
    selected: String?,
    onSelect: (String?) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    var expanded by remember { mutableStateOf(false) }
    val allLabel = stringResource(R.string.results_filter_all_teams)
    val title = stringResource(R.string.results_filter_team)
    val description = stringResource(R.string.results_filter_team_a11y)
    val clear = stringResource(R.string.results_filter_team_clear)
    val shape = RoundedCornerShape(CCRadius.Surface)
    Box {
        Row(
            modifier = Modifier
                .height(32.dp)
                .clip(shape)
                .background(if (selected == null) colors.railBackground else colors.primary.copy(alpha = 0.15f))
                .then(if (selected == null) Modifier.border(1.dp, colors.outlineVariant, shape) else Modifier),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                modifier = Modifier
                    .fillMaxHeight()
                    .clickable(role = Role.Button, onClickLabel = description) { expanded = true }
                    .semantics { stateDescription = selected ?: allLabel }
                    .padding(start = 12.dp, end = if (selected == null) 6.dp else 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    selected ?: title,
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.accentText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.widthIn(max = 140.dp),
                )
                if (selected == null) {
                    Icon(
                        CCIcons.ChevronDown,
                        contentDescription = null,
                        tint = colors.accentText,
                        modifier = Modifier.size(18.dp.scaledByFont()),
                    )
                }
            }
            if (selected != null) {
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clickable(role = Role.Button, onClickLabel = clear) { onSelect(null) },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        CCIcons.Close,
                        contentDescription = clear,
                        tint = colors.primary,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(
                text = { Text(allLabel) },
                modifier = Modifier.semantics { this.selected = selected == null },
                leadingIcon = { TeamCheck(selected == null) },
                onClick = { onSelect(null); expanded = false },
            )
            teams.forEach { team ->
                DropdownMenuItem(
                    text = { Text(team) },
                    modifier = Modifier.semantics { this.selected = team == selected },
                    leadingIcon = { TeamCheck(team == selected) },
                    onClick = { onSelect(team); expanded = false },
                )
            }
        }
    }
}

@Composable
private fun TeamCheck(checked: Boolean) {
    if (checked) Icon(CCIcons.Check, contentDescription = null) else Spacer(Modifier.size(24.dp))
}

/**
 * Pestaña de clasificación (`.res-tab`) sobre el `Tab` de Material 3: filete
 * superior con el color del maillot si la clasificación lo declara (Etapa
 * permanece neutra); la activa con texto principal y subrayado de acento de
 * 2 dp, sin fondo; las inactivas en gris. Compartida con Ciclocross.
 */
@Composable
internal fun ResultsClassificationTab(
    label: String,
    selected: Boolean,
    tint: Color? = null,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val accent = colors.accentText
    val outline = colors.outlineVariant
    Tab(
        selected = selected,
        onClick = onClick,
        selectedContentColor = colors.accentText,
        unselectedContentColor = colors.onSurfaceVariant,
        modifier = Modifier
            .widthIn(min = 48.dp)
            .height(48.dp)
            .background(if (selected) colors.brandSoft else Color.Transparent)
            // El filete del maillot y el subrayado de la activa se dibujan
            // sobre el tamaño final de la pestaña (el carril no fija anchos).
            .drawBehind {
                tint?.let {
                    val inset = 10.dp.toPx()
                    val top = 2.dp.toPx()
                    val stripe = 3.dp.toPx()
                    drawRect(
                        color = outline,
                        topLeft = Offset(inset - 1.dp.toPx(), top - 1.dp.toPx()),
                        size = Size(size.width - 2 * inset + 2.dp.toPx(), stripe + 2.dp.toPx()),
                    )
                    drawRect(color = it, topLeft = Offset(inset, top), size = Size(size.width - 2 * inset, stripe))
                }
                if (selected) {
                    val line = 2.dp.toPx()
                    drawRect(color = accent, topLeft = Offset(0f, size.height - line), size = Size(size.width, line))
                }
            },
    ) {
        Text(
            text = label,
            modifier = Modifier.padding(horizontal = 10.dp),
            style = CCText.S14,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
internal fun ResultsPublicationStatus(
    stage: RaceUciStage,
    classificationLabel: String,
    showClassificationLabel: Boolean = true,
) {
    val official = stage.publicationStatus == "official"
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp)
            .heightIn(min = 28.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (showClassificationLabel) {
                Text(
                    classificationLabel,
                    style = CCText.S16,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.alignByBaseline(),
                )
            }
            Text(
                if (official) {
                    if (LocaleHolder.shouldShowEnglishContent) "Official" else "Oficial"
                } else {
                    "Provisional"
                },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = CCText.S12,
                modifier = Modifier.alignByBaseline(),
            )
        }
        if (!official && UciResultsLogic.classificationIsUpdating(stage)) {
            val updatingLabel = if (LocaleHolder.shouldShowEnglishContent) {
                "Classification updating"
            } else {
                "Clasificación actualizándose"
            }
            // Solo el indicador giratorio, sin texto, sobre el acento atenuado
            // con 6 de relleno y sin radio, como la web.
            Box(
                modifier = Modifier
                    .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f))
                    .padding(6.dp)
                    .clearAndSetSemantics { contentDescription = updatingLabel },
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(14.dp),
                    color = MaterialTheme.colorScheme.primary,
                    strokeWidth = 2.dp,
                )
            }
        }
        Spacer(Modifier.weight(1f))
    }
}

/**
 * «Última actualización» de una clasificación provisional, en línea propia
 * bajo el estado: en la fila del filtro de equipos o en la del título no cabe
 * completa.
 */
@Composable
internal fun ResultsLastUpdate(stage: RaceUciStage) {
    if (stage.publicationStatus == "official") return
    val timeOnly = UciResultsLogic.classificationIsUpdating(stage)
    val time = stage.lastSyncedAt?.let { DateFormatting.formatResultsSyncedAt(it, timeOnly) } ?: return
    val isEn = LocaleHolder.shouldShowEnglishContent
    val label = when {
        timeOnly -> if (isEn) "Upd" else "Act"
        else -> if (isEn) "Last update" else "Última actualización"
    }
    Text(
        "$label: $time",
        modifier = Modifier.fillMaxWidth(),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = CCText.S12,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
    )
}

/**
 * Tabla de una clasificación. Carga las filas on-demand por stageRef, decide
 * individual vs CRE colapsada, y aplica el filtro por equipo (recalculando m.t.
 * sobre las filas visibles, como `applyTeamFilter` en la web).
 */
@Composable
internal fun ResultsTable(
    stage: RaceUciStage,
    byDorsal: Map<Int, ResolvedRider>,
    raceTeams: List<Team>,
    raceDayPrimaryType: String?,
    raceYear: Int?,
    isOneDay: Boolean,
    isEn: Boolean,
    selectedTeam: String?,
    /** Carrera femenina: la columna de corredores se titula «Corredora». */
    isFemale: Boolean = false,
    /** Se incrementa en cada pull-to-refresh del padre; entra en la clave del
     *  LaunchedEffect para re-pedir las filas (sin él, el swipe-down no
     *  recargaba la clasificación visible porque stage.id no cambia). */
    reloadToken: Int = 0,
    showTableHeader: Boolean = true,
    /** Desplaza la lista de la pantalla hasta una fila (saltos de relegación). */
    scroller: ResultsListScroller? = null,
    onTeamsResolved: (List<String>) -> Unit,
    onHeaderResolved: (ResultsTableHeaderSpec?) -> Unit = {},
) {
    val app = rememberApp()
    // remember SOLO por stage.id: al refrescar, `rows` conserva el valor previo
    // (la tabla anterior sigue visible) mientras el LaunchedEffect — re-clavado
    // también en reloadToken — re-pide las filas. Así no parpadea el spinner.
    // Una clasificación precargada (ResultsRowsCache) entra ya pintada.
    val cached = remember(stage.id) { ResultsRowsCache.cached(stage.id) }
    var rows by remember(stage.id) { mutableStateOf(cached?.rows) }
    // Fallback por globalRiderId para filas que no casan por dorsal. Solo el año
    // vigente puede completar además el equipo actual.
    var byRider by remember(stage.id) { mutableStateOf(cached?.byRider ?: emptyMap()) }
    // Override MANUAL de equipo (mig. 112): teamId de la fila → equipo canónico.
    var byTeamOverride by remember(stage.id) { mutableStateOf(cached?.byTeamOverride ?: emptyMap()) }
    // Relegaciones anotadas de la carrera; vacías si la consulta falla.
    var relegations by remember(stage.id) { mutableStateOf(cached?.relegations ?: emptyList()) }

    // Etapa CANCELADA: la pestaña "Etapa" no tiene clasificación que mostrar (la
    // carrera no llegó a meta). En vez de una tabla vacía ("sin datos", que se
    // lee como un volcado que falta), el aviso explica QUÉ pasó. Es un marcador
    // sintético: no hay filas que pedir. Espejo de js/resultados.js.
    if (stage.isCancelledStage) {
        LaunchedEffect(stage.id) {
            onTeamsResolved(emptyList())
            onHeaderResolved(null)
        }
        CancelledStageNotice()
        return
    }

    LaunchedEffect(stage.id, reloadToken) {
        val bundle = ResultsRowsCache.bundle(app.repository, stage.id, reloadToken, byDorsal, raceYear) ?: return@LaunchedEffect
        byRider = bundle.byRider
        byTeamOverride = bundle.byTeamOverride
        relegations = bundle.relegations
        rows = bundle.rows
    }

    val loaded = rows
    if (loaded == null) {
        Box(Modifier.fillMaxWidth().padding(24.dp), Alignment.Center) {
            CircularProgressIndicator(modifier = Modifier.size(28.dp))
        }
        return
    }
    if (loaded.isEmpty()) {
        // Publicar "sin equipos" desde un efecto (nunca mutar estado del padre
        // durante la composición).
        LaunchedEffect(stage.id) {
            onTeamsResolved(emptyList())
            onHeaderResolved(null)
        }
        Text(
            stringResource(R.string.results_no_data),
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            style = CCText.S14,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        return
    }

    val isTeams = stage.classKind == "teams"
    val isTtt = remember(loaded, stage.classKind, raceDayPrimaryType, stage.raceType) {
        UciResultsLogic.isTttStage(loaded, stage.classKind, isTeams, raceDayPrimaryType, stage.stageNumber, isOneDay, stage.raceType)
    }

    // Equipos disponibles para el filtro (vacío en CRE / pestaña Equipos).
    LaunchedEffect(loaded, isTeams, isTtt, byRider, byTeamOverride) {
        onTeamsResolved(
            if (isTeams || isTtt) emptyList()
            else UciResultsLogic.teamsInClass(loaded, byDorsal, byRider, byTeamOverride, isEn),
        )
    }
    // Anchos y disposición de la tabla individual: la cabecera fija de la
    // pantalla espera a que la tabla los mida para pintarse con los mismos.
    var columns by remember(stage.id) { mutableStateOf<ResultsColumns?>(null) }
    LaunchedEffect(loaded, isTeams, isTtt, stage.classKind, columns) {
        if (!isTtt && columns == null) return@LaunchedEffect
        onHeaderResolved(
            ResultsTableHeaderSpec(
                primaryColumnIsRider = !isTeams && !isTtt,
                showUciPoints = loaded.any { it.uciPoints != null },
                isPoints = !isTtt && UciResultsLogic.isPointsClass(stage.classKind),
                columns = if (isTtt) null else columns,
            )
        )
    }

    if (isTtt) {
        Column {
            CarriedStandingsNotice(stage)
            ResultsTttTable(
                loaded, byDorsal, isEn,
                byRider = byRider,
                byTeamOverride = byTeamOverride,
                showTableHeader = showTableHeader,
            )
        }
        return
    }

    // CRI: ganador con su tiempo oficial truncado en notación de prensa (20'52")
    // y el resto con su diferencia sobre los enteros, como una etapa en línea.
    // Señal doble: RaceTypeCode 'ITT' de la etapa o jornada 'itt' (las CRI de un
    // día llegan con el bloque final sin raceType).
    val isItt = UciResultsLogic.isIttStage(
        classKind = stage.classKind,
        isTeams = isTeams,
        stageRaceType = stage.raceType,
        raceDayPrimaryType = raceDayPrimaryType,
        stageNumber = stage.stageNumber,
        isOneDay = isOneDay,
    )
    val vms = remember(loaded, stage.classKind, isTeams, raceTeams, isItt, byRider, byTeamOverride) {
        UciResultsLogic.buildIndividualRows(loaded, stage.classKind, isTeams, byDorsal, isEn, raceTeams, isItt, byRider, byTeamOverride)
    }
    // Filtrado por equipo (si aplica) — la lista visible se deriva aquí.
    val visible = if (!isTeams && selectedTeam != null) vms.filter { it.teamName == selectedTeam } else vms
    val isPts = UciResultsLogic.isPointsClass(stage.classKind)
    val valueHeader =
        if (isPts) stringResource(R.string.results_col_points) else stringResource(R.string.results_col_time)
    // El slot UCI nace solo cuando haya al menos un dato. Al filtrar por equipo
    // se mantiene estable porque el contrato pertenece a la clasificación completa.
    val showUciPoints = vms.any { it.uciPoints != null }

    val relegationLayout = remember(relegations, stage.classKind, stage.stageNumber, vms, selectedTeam) {
        if (isTeams) null else relegationLayout(relegations, stage, vms, visible)
    }

    ResultsClassificationTable(visible, showTeam = !isTeams, showUciPoints = showUciPoints, valueHeader = valueHeader,
        showTableHeader = showTableHeader, isFemale = isFemale, notice = { CarriedStandingsNotice(stage) },
        relegations = relegationLayout, scroller = scroller, onColumnsResolved = { columns = it })
}

// ── Tabla de clasificación (`.res-table`) ──────────────────────────
//
// Presentación común de las clasificaciones, el ránking UCI por equipos y el
// orden de salida: superficie de tarjeta, cabecera de columnas en gris y filas
// separadas por un filete fino, sin franjas ni fondos por fila.

/** Medidas comunes de fila y cabecera. */
internal object ResultsTableMetrics {
    val HorizontalPadding = 9.dp
    val RowVerticalPadding = 7.dp
    /** Fila de una línea (equipo en su columna o sin equipo): 5 de relleno y
     *  29 de alto mínimo, que con el filete dan los 30 px de `.res-table` en la
     *  web. Con el equipo en una segunda línea, 7 y 35 (49 px en la web). */
    val CompactRowVerticalPadding = 5.dp
    val RowMinHeight = 35.dp
    val CompactRowMinHeight = 29.dp

    fun verticalPadding(twoLines: Boolean): Dp = if (twoLines) RowVerticalPadding else CompactRowVerticalPadding
    fun minHeight(twoLines: Boolean): Dp = if (twoLines) RowMinHeight else CompactRowMinHeight
    val HeaderVerticalPadding = 7.dp
    val ColumnSpacing = 8.dp
    val RankWidth = 32.dp
}

private val TableTopShape = RoundedCornerShape(topStart = CCRadius.Surface, topEnd = CCRadius.Surface)
private val TableBottomShape = RoundedCornerShape(bottomStart = CCRadius.Surface, bottomEnd = CCRadius.Surface)

/** Superficie de una tabla de clasificación. */
@Composable
internal fun ResultsTableSurface(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(CCRadius.Surface),
    content: @Composable ColumnScope.() -> Unit,
) {
    // La forma recorta solo el dibujo. Un Surface recortado con esquinas
    // distintas (la tabla bajo la cabecera fija solo redondea las de abajo)
    // comprueba cada pulsación contra un trazado con un rectángulo de 0,01 px,
    // que en coma flotante desaparece a partir de unos 16.000 px de la tabla:
    // las filas del fondo de una clasificación larga dejaban de recibir toques.
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .ccCardShadow(shape)
            .drawWithCache {
                val clip = Path().apply { addOutline(shape.createOutline(size, layoutDirection, this@drawWithCache)) }
                onDrawWithContent { clipPath(clip) { this@onDrawWithContent.drawContent() } }
            },
        shape = RectangleShape,
        color = MaterialTheme.colorScheme.surface,
    ) {
        Column(Modifier.fillMaxWidth(), content = content)
    }
}

/** Celda de la cabecera de columnas: 12 en negrita, gris. */
@Composable
internal fun ResultsHeaderCell(text: String, modifier: Modifier, align: TextAlign = TextAlign.Start) {
    Text(
        text,
        modifier = modifier,
        style = CCText.S12,
        fontWeight = FontWeight.Bold,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = align,
        maxLines = 1,
    )
}

@Composable
private fun ResultsTableDivider() {
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}

@Composable
internal fun ResultsClassificationTable(
    rows: List<UciResultsLogic.ResultRowVM>, showTeam: Boolean, showUciPoints: Boolean, valueHeader: String,
    showTableHeader: Boolean = true, notice: @Composable () -> Unit = {}, isFemale: Boolean = false,
    relegations: RelegationLayout? = null, scroller: ResultsListScroller? = null,
    /** Anchos medidos, para la cabecera fija de la pantalla (`showTableHeader = false`). */
    onColumnsResolved: ((ResultsColumns) -> Unit)? = null,
    /** Enlaza filas y nombres a fichas de Equipos (desactivado en ciclocross). */
    linkEntities: Boolean = true,
    /** Enlaza filas y nombres de corredores a fichas CX (`CxRiderRepository`). */
    cxRiderLinks: Boolean = false,
) {
    val sameTimeLabel = stringResource(R.string.results_same_time)
    // Saltos entre el aviso de una relegación y la fila del relegado.
    val relegationCoords = remember { mutableMapOf<String, LayoutCoordinates>() }
    val highlight = rememberRelegationHighlight(rememberCoroutineScope())
    // m.t. dinámico: el 1º visible de cada grupo de gap muestra su gap real;
    // los siguientes con el mismo gap → m.t. (igual que applyTeamFilter web).
    val displays = remember(rows, sameTimeLabel) { displayValues(rows, sameTimeLabel) }
    val mixedTeams = remember(rows) { rows.mixesNationalSelections() }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
    val columns = rememberResultsColumns(rows, displays, showTeam, showUciPoints, valueHeader, mixedTeams, maxWidth)
    if (onColumnsResolved != null) LaunchedEffect(columns) { onColumnsResolved(columns) }
    Column(Modifier.fillMaxWidth()) {
        notice()
        // Sin cabecera propia (la fija la pantalla bajo las pestañas), la
        // superficie continúa la de esa cabecera.
        ResultsTableSurface(shape = if (showTableHeader) RoundedCornerShape(CCRadius.Surface) else TableBottomShape) {
            if (showTableHeader) {
                ResultsTableHeaderRow(showTeam = showTeam, valueHeader = valueHeader, columns = columns, isFemale = isFemale)
                ResultsTableDivider()
            }
            rows.forEachIndexed { index, vm ->
                val (displayKind, displayValue) = displays[index]
                relegations?.noticesBefore?.get(index)?.forEach { mark ->
                    val noticeKey = relegationNoticeKey(mark.id)
                    val rowKey = relegationRowKey(mark.id)
                    RelegationNoticeRow(
                        mark = mark,
                        isFemale = isFemale,
                        highlight = { highlight.alphaFor(noticeKey) },
                        onClick = { highlight.jump(scroller, relegationCoords[rowKey], rowKey) },
                        modifier = Modifier.onGloballyPositioned { relegationCoords[noticeKey] = it },
                    )
                    ResultsTableDivider()
                }
                val relegationMark = relegations?.markByRow?.get(index)
                ResultsRow(
                    vm = vm,
                    showTeam = showTeam,
                    mixedTeams = mixedTeams,
                    displayKind = displayKind,
                    displayValue = displayValue,
                    columns = columns,
                    linkEntities = linkEntities,
                    cxRiderLinks = cxRiderLinks,
                    relegatedFrom = relegationMark?.fromRank,
                    onRelegationTap = relegationMark?.let { mark ->
                        {
                            val noticeKey = relegationNoticeKey(mark.id)
                            highlight.jump(scroller, relegationCoords[noticeKey], noticeKey)
                        }
                    },
                    highlight = relegationMark?.let { mark ->
                        val rowKey = relegationRowKey(mark.id)
                        ({ highlight.alphaFor(rowKey) })
                    },
                    modifier = relegationMark?.let { mark ->
                        Modifier.onGloballyPositioned { relegationCoords[relegationRowKey(mark.id)] = it }
                    } ?: Modifier,
                )
                if (index < rows.lastIndex) ResultsTableDivider()
            }
        }
    }
    }
}

/** La lista mezcla selecciones nacionales con equipos que no lo son. */
private fun List<Team>.mixesNationalSelections(): Boolean =
    any { it.isNationalSelection } && any { !it.isNationalSelection }

@JvmName("rowsMixNationalSelections")
private fun List<UciResultsLogic.ResultRowVM>.mixesNationalSelections(): Boolean =
    mapNotNull { it.team }.mixesNationalSelections()

/** Ancho de la columna Equipo, o null si el equipo va bajo el corredor. La
 *  cabecera fija de la pantalla y la tabla lo calculan con el mismo ancho. */
private fun teamColumnWidth(showTeam: Boolean, tableWidth: Dp): Dp? =
    if (showTeam) AdaptiveLayoutPolicy.teamColumnDp(tableWidth.value)?.dp else null

/**
 * Columnas de una clasificación. UCI y el valor miden lo que su dato más ancho
 * (o su cabecera) con la letra actual. Si algún nombre no cabe entero en una
 * línea junto a ellas, la tabla entera pasa a [stacked]: el nombre ocupa su
 * propia línea a todo el ancho y debajo van equipo, UCI y valor. El equipo que
 * no cabe junto a ellos acaba en puntos suspensivos. Así la letra grande del
 * sistema no corta nombres ni parte filas en tres líneas.
 */
internal data class ResultsColumns(
    val rank: Dp,
    val uci: Dp?,
    val value: Dp,
    /** Columna Equipo (tableta); null si el equipo va bajo el corredor. */
    val teamColumn: Dp?,
    val stacked: Boolean,
)

/** Columnas fijas de antes de medir (CRE y cabecera sin tabla). */
@Composable
private fun fixedResultsColumns(showTeam: Boolean, showUciPoints: Boolean, tableWidth: Dp) = ResultsColumns(
    rank = ResultsTableMetrics.RankWidth.scaledByFont(),
    uci = if (showUciPoints) 44.dp.scaledByFont() else null,
    value = 72.dp.scaledByFont(),
    teamColumn = teamColumnWidth(showTeam, tableWidth),
    stacked = false,
)

/** Valor que pinta cada fila: el primero de cada grupo de gap lleva el gap y
 *  los siguientes «m.t.». */
private fun displayValues(
    rows: List<UciResultsLogic.ResultRowVM>,
    sameTimeLabel: String,
): List<Pair<UciResultsLogic.ValueKind, String>> {
    var prevGap: String? = null
    return rows.map { vm ->
        if (vm.valueKind == UciResultsLogic.ValueKind.GAP && vm.rowGap.isNotEmpty()) {
            val same = prevGap != null && vm.rowGap == prevGap
            prevGap = vm.rowGap
            if (same) UciResultsLogic.ValueKind.SAME_TIME to sameTimeLabel
            else UciResultsLogic.ValueKind.GAP to vm.rowGap
        } else {
            vm.valueKind to if (vm.valueKind == UciResultsLogic.ValueKind.SAME_TIME) sameTimeLabel else vm.valueText
        }
    }
}

private fun uciPointsText(points: Double?): String =
    points?.let { BigDecimal.valueOf(it).stripTrailingZeros().toPlainString() }.orEmpty()

/** Bandera de 13 de alto (4:3) y cuadrado de colores de 14, cada uno con 5 de hueco. */
private val FlagLead = (13f * 4 / 3 + 5f).dp
private val BandsLead = 19.dp
private val JerseyLead = 21.dp

@Composable
private fun rememberResultsColumns(
    rows: List<UciResultsLogic.ResultRowVM>,
    displays: List<Pair<UciResultsLogic.ValueKind, String>>,
    showTeam: Boolean,
    showUciPoints: Boolean,
    valueHeader: String,
    mixedTeams: Boolean,
    tableWidth: Dp,
): ResultsColumns {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val jerseys = LocalRiderJerseys.current
    val rank = ResultsTableMetrics.RankWidth.scaledByFont()
    val maxValue = 72.dp.scaledByFont()
    val maxUci = 44.dp.scaledByFont()
    val headerStyle = CCText.S12.copy(fontWeight = FontWeight.Bold)
    val valueStyle = TabularS14.copy(fontWeight = FontWeight.Bold)
    val uciStyle = TabularS13.copy(fontWeight = FontWeight.SemiBold)
    val nameStyle = CCText.S14.copy(fontWeight = FontWeight.SemiBold)
    val teamStyle = CCText.S12
    return remember(rows, displays, showTeam, showUciPoints, valueHeader, mixedTeams, tableWidth, density, rank, maxValue, jerseys) {
        with(density) {
            fun width(text: String, style: TextStyle): Dp = textWidthPx(text, measurer, style).toDp() + 1.dp
            // Nunca más anchas que las fijas de antes: un valor largo («1 vuelta
            // perdida» en CX) sigue acabando en puntos suspensivos.
            val value = displays.fold(width(valueHeader, headerStyle)) { acc, (_, v) -> maxOf(acc, width(v, valueStyle)) }
                .coerceAtMost(maxValue)
            val uci = if (!showUciPoints) null
                else rows.fold(width("UCI", headerStyle)) { acc, vm -> maxOf(acc, width(uciPointsText(vm.uciPoints), uciStyle)) }
                    .coerceAtMost(maxUci)
            val teamColumn = teamColumnWidth(showTeam, tableWidth)
            // Clasificación por equipos: no hay equipo, corredor ni línea inferior
            // que ganar apilando. El nombre del equipo ocupa su columna y, si no
            // cabe, se parte por palabras solo en su fila.
            if (!showTeam) return@remember ResultsColumns(rank, uci, value, teamColumn, stacked = false)
            val gap = ResultsTableMetrics.ColumnSpacing
            val nameWidth = tableWidth - ResultsTableMetrics.HorizontalPadding * 2 - rank - gap -
                (teamColumn?.let { it + gap } ?: 0.dp) - (uci?.let { it + gap } ?: 0.dp) - gap - value
            val fits = rows.all { vm ->
                var lead = if (vm.countryCode.isNotEmpty()) FlagLead else 0.dp
                if (!showTeam && vm.team?.hasResultBadge(mixedTeams) == true) lead += BandsLead
                if (!vm.hasIrm && vm.globalRiderId?.let { jerseys[it] } != null) lead += JerseyLead
                lead + width(vm.riderName.ifEmpty { "-" }, nameStyle) <= nameWidth
            }
            if (fits) return@remember ResultsColumns(rank, uci, value, teamColumn, stacked = false)
            ResultsColumns(rank, uci, value, teamColumn = null, stacked = true)
        }
    }
}

/**
 * Aviso de la pestaña "Etapa" de una jornada CANCELADA (no hay tabla: la carrera
 * no llegó a meta). Mismo lenguaje que el banner de la ficha. Espejo de
 * `.res-cancelled-note` (web).
 */
@Composable
private fun CancelledStageNotice() {
    val red = MaterialTheme.colorScheme.error
    Box(Modifier.fillMaxWidth().padding(vertical = 32.dp), Alignment.Center) {
        Row(
            modifier = Modifier
                .background(color = red.copy(alpha = 0.10f), shape = RoundedCornerShape(CCRadius.Surface))
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = CCIcons.CircleX,
                contentDescription = null,
                tint = red,
                modifier = Modifier.size(16.dp),
            )
            Text(
                text = stringResource(R.string.race_stage_cancelled),
                style = CCText.S12,
                fontWeight = FontWeight.Bold,
                color = red,
            )
        }
    }
}

/**
 * Aviso de general ARRASTRADA: en una etapa cancelada las generales que se ven
 * son las de la etapa anterior (la carrera no se movió). Sin decirlo, una GC
 * idéntica a la de ayer se lee como un volcado viejo o roto. Espejo de
 * `.res-carried-note` (web).
 */
@Composable
private fun CarriedStandingsNotice(stage: RaceUciStage) {
    val fromNum = stage.carriedFromStage ?: return
    val from = "$fromNum${stage.carriedFromSuffix.orEmpty()}"   // "3A" en dobles sectores
    CCCard(modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = CCIcons.Info,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(15.dp),
            )
            Text(
                text = stringResource(R.string.results_carried_standings, from),
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

internal data class ResultsTableHeaderSpec(
    val primaryColumnIsRider: Boolean,
    val showUciPoints: Boolean,
    val isPoints: Boolean,
    /** Anchos medidos por la tabla individual; null en la CRE. */
    val columns: ResultsColumns? = null,
)

/**
 * Cabecera de columnas fijada por la pantalla bajo las pestañas: abre la
 * superficie que continúa la tabla (`showTableHeader = false`).
 */
@Composable
internal fun ResultsTableHeader(
    showTeam: Boolean,
    showUciPoints: Boolean,
    valueHeader: String,
    isFemale: Boolean = false,
    columns: ResultsColumns? = null,
) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val resolved = columns ?: fixedResultsColumns(showTeam, showUciPoints, maxWidth)
        ResultsTableSurface(shape = TableTopShape) {
            ResultsTableHeaderRow(showTeam = showTeam, valueHeader = valueHeader, columns = resolved, isFemale = isFemale)
            ResultsTableDivider()
        }
    }
}

@Composable
private fun ResultsTableHeaderRow(
    showTeam: Boolean,
    valueHeader: String,
    columns: ResultsColumns,
    isFemale: Boolean = false,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.HeaderVerticalPadding),
        horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ResultsHeaderCell("#", Modifier.width(columns.rank), align = TextAlign.Center)
        ResultsHeaderCell(
            stringResource(
                when {
                    !showTeam -> R.string.results_col_team
                    isFemale -> R.string.results_col_rider_female
                    else -> R.string.results_col_rider
                },
            ),
            Modifier.weight(1f),
        )
        columns.teamColumn?.let { ResultsHeaderCell(stringResource(R.string.results_col_team), Modifier.width(it)) }
        columns.uci?.let { ResultsHeaderCell("UCI", Modifier.width(it), align = TextAlign.End) }
        ResultsHeaderCell(valueHeader, Modifier.width(columns.value), align = TextAlign.End)
    }
}

private val TabularS14: TextStyle get() = CCText.S14.copy(fontFeatureSettings = "tnum")
private val TabularS13: TextStyle get() = CCText.S12.copy(fontFeatureSettings = "tnum")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ResultsRow(
    vm: UciResultsLogic.ResultRowVM,
    showTeam: Boolean,
    mixedTeams: Boolean,
    displayKind: UciResultsLogic.ValueKind,
    displayValue: String,
    columns: ResultsColumns,
    /** Puesto con el que cruzó la meta un corredor relegado (null si no lo es). */
    relegatedFrom: Int? = null,
    onRelegationTap: (() -> Unit)? = null,
    /** Opacidad del resaltado tras un salto (0 sin resaltar). */
    highlight: (() -> Float)? = null,
    linkEntities: Boolean = true,
    cxRiderLinks: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val teamColumn = columns.teamColumn
    val jerseys = LocalRiderJerseys.current
    // El equipo (o, apilada, la línea de valores) va en una segunda línea bajo el corredor.
    val twoLines = columns.stacked || (showTeam && teamColumn == null && vm.teamName.isNotEmpty())
    val accent = MaterialTheme.colorScheme.primary
    val goToNotice = stringResource(R.string.results_relegation_go_to_notice)
    // En móvil la fila entera abre al corredor (o al equipo, en la pestaña
    // Equipos) y el equipo de la fila no es un enlace aparte; en tableta, cada
    // nombre es su enlace. En ciclocross (`linkEntities = false`) no se enlaza.
    val split = splitRowLinks()
    val rowLink = when {
        split -> Modifier
        cxRiderLinks -> Modifier.cxRiderLink(vm.linkRiderId)
        !linkEntities -> Modifier
        vm.isTeamRow -> Modifier.teamLink(vm.team?.id)
        else -> Modifier.riderLink(vm.linkRiderId)
    }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (highlight == null) Modifier
                else Modifier.drawBehind {
                    val a = highlight()
                    if (a > 0f) drawRect(accent.copy(alpha = 0.14f * a))
                },
            )
            .heightIn(min = ResultsTableMetrics.minHeight(twoLines))
            .then(rowLink)
            .semantics(mergeDescendants = true) {
                if (onRelegationTap != null) {
                    customActions = listOf(CustomAccessibilityAction(goToNotice) { onRelegationTap(); true })
                }
            }
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.verticalPadding(twoLines)),
        horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ResultsRankCell(vm, Modifier.width(columns.rank))

        val nameColor = if (vm.riderName.isEmpty()) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
        // En tableta, el nombre abre la ficha del corredor (o del equipo, en la pestaña Equipos).
        val nameLink = when {
            !split -> Modifier
            cxRiderLinks -> Modifier.cxRiderLink(vm.linkRiderId)
            !linkEntities -> Modifier
            vm.isTeamRow -> Modifier.teamLink(vm.team?.id)
            else -> Modifier.riderLink(vm.linkRiderId)
        }
        if (columns.stacked) {
            // Nombre a todo el ancho; debajo, equipo, UCI y valor en sus columnas.
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    if (vm.countryCode.isNotEmpty()) CountryFlag(countryCode = vm.countryCode, height = 13.dp)
                    if (!showTeam) {
                        vm.team?.let { team -> ResultTeamMark(team, mixed = mixedTeams, height = ResultTeamMarkSize.Regular) }
                    }
                    RiderNameText(
                        vm.riderName.ifEmpty { "-" },
                        modifier = Modifier.weight(1f, fill = false).then(nameLink),
                        style = CCText.S14,
                        fontWeight = FontWeight.SemiBold,
                        color = nameColor,
                        abbreviate = showTeam,
                    )
                    if (!vm.hasIrm) vm.globalRiderId?.let { jerseys[it] }?.let { JerseyIcon(it) }
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
                ) {
                    Box(Modifier.weight(1f)) {
                        if (showTeam && vm.teamName.isNotEmpty()) ResultsRowTeam(vm, mixedTeams, split && linkEntities)
                    }
                    columns.uci?.let { UciPointsCell(vm.uciPoints, Modifier.width(it)) }
                    if (relegatedFrom != null) {
                        RelegatedValueCell(displayKind, displayValue, relegatedFrom, twoLines = false, columns.value, onRelegationTap)
                    } else {
                        ResultValueCell(displayKind, displayValue, Modifier.width(columns.value))
                    }
                }
            }
            return@Row
        }

        // Corredor (bandera + nombre [+ equipo como subtítulo]) o equipo.
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                if (vm.countryCode.isNotEmpty()) CountryFlag(countryCode = vm.countryCode, height = 13.dp)
                if (!showTeam) {
                    vm.team?.let { team -> ResultTeamMark(team, mixed = mixedTeams, height = ResultTeamMarkSize.Regular) }
                }
                Text(
                    vm.riderName.ifEmpty { "-" },
                    modifier = Modifier.weight(1f, fill = false).then(nameLink),
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    color = nameColor,
                    maxLines = if (showTeam) 1 else 3,
                    overflow = TextOverflow.Ellipsis,
                )
                if (!vm.hasIrm) vm.globalRiderId?.let { jerseys[it] }?.let { JerseyIcon(it) }
            }
            // Equipo como subtítulo (en filas de corredor; oculto en pestaña Equipos).
            if (showTeam && teamColumn == null && vm.teamName.isNotEmpty()) ResultsRowTeam(vm, mixedTeams, split && linkEntities)
        }

        teamColumn?.let { width ->
            Box(Modifier.width(width)) {
                if (vm.teamName.isNotEmpty()) {
                    ResultsRowTeam(vm, mixedTeams, split && linkEntities, markSize = ResultTeamMarkSize.Regular)
                }
            }
        }

        // Jerarquía compartida: puesto · identidad · [UCI] · resultado.
        columns.uci?.let { UciPointsCell(vm.uciPoints, Modifier.width(it)) }
        if (relegatedFrom != null) {
            RelegatedValueCell(displayKind, displayValue, relegatedFrom, twoLines, columns.value, onRelegationTap)
        } else {
            ResultValueCell(displayKind, displayValue, Modifier.width(columns.value))
        }
    }
}

/** Puesto, distintivo IRM, ex aequo o foto-finish de una fila. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ResultsRankCell(vm: UciResultsLogic.ResultRowVM, rankBoxModifier: Modifier) {
        val tieLabel = vm.tie?.let { UciResultsLogic.tieLabel(it, LocaleHolder.shouldShowEnglishContent) }
        Box(
            modifier = if (tieLabel == null) rankBoxModifier else rankBoxModifier.semantics { contentDescription = "$tieLabel, ${vm.rank ?: 0}" },
            contentAlignment = Alignment.Center,
        ) {
            if (tieLabel != null) {
                // Empate: pulsación larga (o toque) muestra «Ex aequo» / «Foto-finish».
                val tooltipState = rememberTooltipState(isPersistent = false)
                val tieScope = rememberCoroutineScope()
                TooltipBox(
                    positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
                    tooltip = { PlainTooltip { Text(tieLabel) } },
                    state = tooltipState,
                ) {
                    Box(Modifier.clickable { tieScope.launch { tooltipState.show() } }, contentAlignment = Alignment.Center) {
                        if (vm.tie == "photo_finish") {
                            // Foto-finish: el puesto se tapa con FF (PF en inglés).
                            Text(
                                if (LocaleHolder.shouldShowEnglishContent) "PF" else "FF",
                                style = CCText.S12,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        } else {
                            // Ex aequo: el «=» queda fuera del eje del número.
                            Text(
                                vm.rank.toString(),
                                style = TabularS14,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                "=",
                                style = CCText.S12,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.offset(x = (-9).dp),
                            )
                        }
                    }
                }
            } else if (vm.rank != null) {
                Text(
                    vm.rank.toString(),
                    style = TabularS14,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Text(
                    vm.rankBadge ?: "–",
                    style = CCText.S12,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

}

/**
 * Celda de valor del relegado: el valor de siempre y «↓ 17.º» debajo (fila de
 * dos líneas) o a su izquierda (fila de una línea, que crece hacia la izquierda
 * si no cabe). Pulsarla vuelve al aviso; la lectura accesible se suma a la de
 * la fila y el salto queda como acción de la fila.
 */
@Composable
private fun RelegatedValueCell(
    kind: UciResultsLogic.ValueKind,
    value: String,
    fromRank: Int,
    twoLines: Boolean,
    width: Dp,
    onTap: (() -> Unit)?,
) {
    val crossed = stringResource(R.string.results_relegation_crossed_line, relegationA11yRank(fromRank))
    val a11y = listOf(value, crossed).filter { it.isNotEmpty() }.joinToString(", ")
    val tapModifier = Modifier
        .clearAndSetSemantics { contentDescription = a11y }
        .then(if (onTap != null) Modifier.clickable(onClick = onTap) else Modifier)
    if (twoLines) {
        Column(
            modifier = Modifier.width(width).then(tapModifier),
            horizontalAlignment = Alignment.End,
        ) {
            ResultValueCell(kind, value, Modifier)
            RelegationFromRank(fromRank)
        }
    } else {
        Row(
            modifier = Modifier.widthIn(min = width).then(tapModifier),
            horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.End),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RelegationFromRank(fromRank)
            ResultValueCell(kind, value, Modifier)
        }
    }
}

// `ResultTeamMark` es compartido en `ui/components/ResultTeamMark.kt` (global, sin `LocalUseResultTeamJerseys`).

/** Colores y nombre del equipo: bajo el corredor o en su columna. */
@Composable
private fun ResultsRowTeam(
    vm: UciResultsLogic.ResultRowVM,
    mixedTeams: Boolean,
    split: Boolean,
    markSize: Dp = ResultTeamMarkSize.Compact,
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        vm.team?.let { team -> ResultTeamMark(team, mixed = mixedTeams, height = markSize) }
        Text(
            vm.teamName,
            modifier = Modifier.rowTeamLink(vm.team?.id, split),
            style = CCText.S12,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun UciPointsCell(points: Double?, modifier: Modifier) {
    Text(
        uciPointsText(points),
        modifier = modifier,
        style = TabularS13,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.End,
        maxLines = 1,
    )
}

@Composable
private fun ResultValueCell(kind: UciResultsLogic.ValueKind, value: String, modifier: Modifier) {
    val (color, weight) = when (kind) {
        UciResultsLogic.ValueKind.WINNER_TIME -> MaterialTheme.colorScheme.onSurface to FontWeight.Bold
        UciResultsLogic.ValueKind.POINTS -> MaterialTheme.colorScheme.onSurface to FontWeight.SemiBold
        else -> MaterialTheme.colorScheme.onSurfaceVariant to FontWeight.Normal
    }
    Text(
        value,
        modifier = modifier,
        style = TabularS14,
        fontWeight = weight,
        color = color,
        textAlign = TextAlign.End,
        maxLines = 1,
        // Textos largos («vuelta perdida» en CX) acaban en puntos suspensivos
        // como en iOS, en vez de cortarse sin indicación.
        overflow = TextOverflow.Ellipsis,
    )
}

// ── CRE (crono por equipos) colapsada ──────────────────────────────

@Composable
private fun ResultsTttTable(
    rows: List<RaceUciResultRow>,
    byDorsal: Map<Int, ResolvedRider>,
    isEn: Boolean,
    byRider: Map<String, ResolvedRider> = emptyMap(),
    byTeamOverride: Map<String, Team> = emptyMap(),
    showTableHeader: Boolean = true,
) {
    val teams = remember(rows, byRider, byTeamOverride) { UciResultsLogic.collapseTtt(rows, byDorsal, isEn, byRider, byTeamOverride) }
    val winnerSecs = remember(teams) { UciResultsLogic.tttWinnerSecs(teams) }
    val expanded = remember(rows) { mutableStateMapOf<Int, Boolean>() }
    val timeHeader = stringResource(R.string.results_col_time)
    val showUciPoints = rows.any { it.uciPoints != null }
    val mixedTeams = remember(teams) { teams.mapNotNull { it.team }.mixesNationalSelections() }
    val jerseys = LocalRiderJerseys.current

    ResultsTableSurface(shape = if (showTableHeader) RoundedCornerShape(CCRadius.Surface) else TableBottomShape) {
        if (showTableHeader) {
            ResultsTableHeaderRow(
                showTeam = false,
                valueHeader = timeHeader,
                columns = fixedResultsColumns(showTeam = false, showUciPoints = showUciPoints, tableWidth = 0.dp),
            )
            ResultsTableDivider()
        }

        teams.forEachIndexed { i, team ->
            val isOpen = expanded[i] == true
            // Fila de equipo (pulsable → despliega corredores).
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = ResultsTableMetrics.CompactRowMinHeight)
                    .clickable(role = Role.Button) { expanded[i] = !isOpen }
                    .semantics {
                        stateDescription = if (isOpen) LocaleHolder.t("Desplegado", "Expanded")
                        else LocaleHolder.t("Plegado", "Collapsed")
                    }
                    .padding(horizontal = ResultsTableMetrics.HorizontalPadding, vertical = ResultsTableMetrics.CompactRowVerticalPadding),
                horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    team.rank?.toString() ?: "–",
                    modifier = Modifier.width(ResultsTableMetrics.RankWidth.scaledByFont()),
                    style = TabularS14,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    team.team?.let { teamModel -> ResultTeamMark(teamModel, mixed = mixedTeams, height = ResultTeamMarkSize.Regular) }
                    // Hasta dos líneas sin partir palabras: con letra grande el
                    // nombre del equipo no cabe en una.
                    WholeWordText(
                        team.teamName.ifEmpty { "-" },
                        style = CCText.S14,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f, fill = false).teamLink(team.team?.id),
                    )
                    Icon(
                        imageVector = if (isOpen) CCIcons.ChevronUp else CCIcons.ChevronDown,
                        contentDescription = null,
                        tint = if (isOpen) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(16.dp.scaledByFont()),
                    )
                }
                if (showUciPoints) UciPointsCell(team.uciPoints, Modifier.width(44.dp.scaledByFont()))
                val isWinner = team.rank == 1 && team.teamTimeText != null
                val value = when {
                    team.rank == null -> ""
                    isWinner -> team.teamTimeText.orEmpty()
                    else -> UciResultsLogic.tttGapBetween(team.teamSecs, winnerSecs) ?: team.teamTimeText.orEmpty()
                }
                ResultValueCell(
                    if (isWinner) UciResultsLogic.ValueKind.WINNER_TIME else UciResultsLogic.ValueKind.GAP,
                    value,
                    Modifier.width(72.dp.scaledByFont()),
                )
            }
            // Sub-filas de corredores (al desplegar).
            if (isOpen) {
                team.riders.forEach { rider ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .semantics(mergeDescendants = true) {}
                            .background(neutralFill.copy(alpha = 0.04f))
                            .padding(
                                start = ResultsTableMetrics.HorizontalPadding + ResultsTableMetrics.RankWidth.scaledByFont() + ResultsTableMetrics.ColumnSpacing,
                                end = ResultsTableMetrics.HorizontalPadding,
                                top = 5.dp,
                                bottom = 5.dp,
                            ),
                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (rider.countryCode.isNotEmpty()) CountryFlag(countryCode = rider.countryCode, height = 13.dp)
                        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                            RiderNameText(
                                rider.name.ifEmpty { "-" },
                                modifier = Modifier.weight(1f, fill = false).riderLink(rider.globalRiderId),
                                style = CCText.S14,
                                color = MaterialTheme.colorScheme.onSurface,
                            )
                            if (rider.irm.isNullOrBlank()) {
                                rider.globalRiderId?.let { jerseys[it] }?.let { JerseyIcon(it, Modifier.padding(start = 5.dp)) }
                            }
                        }
                        val indiv = if (!rider.irm.isNullOrEmpty()) {
                            UciResultsLogic.irmLabel(rider.irm, isEn)
                        } else rider.timeText.orEmpty()
                        if (showUciPoints) UciPointsCell(rider.uciPoints, Modifier.width(44.dp.scaledByFont()))
                        Text(
                            indiv,
                            modifier = Modifier.width(72.dp.scaledByFont()),
                            style = TabularS13,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.End,
                            maxLines = 1,
                        )
                    }
                }
            }
            if (i < teams.lastIndex) ResultsTableDivider()
        }
    }
}

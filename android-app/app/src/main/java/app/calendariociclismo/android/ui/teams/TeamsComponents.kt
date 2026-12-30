package app.calendariociclismo.android.ui.teams

import android.provider.Settings
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.systemGestureExclusion
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.ButtonDefaults
import androidx.compose.foundation.BorderStroke
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.calendariociclismo.android.data.model.TeamsCareerTeam
import app.calendariociclismo.android.data.model.TeamsRace
import app.calendariociclismo.android.data.model.TeamsTeam
import app.calendariociclismo.android.data.model.TeamsUpcomingRace
import app.calendariociclismo.android.data.model.TeamsUpcomingRider
import app.calendariociclismo.android.data.model.TeamsWin
import app.calendariociclismo.android.ui.components.CCCard
import app.calendariociclismo.android.ui.components.CategoryBadge
import app.calendariociclismo.android.ui.components.CountryFlag
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.components.RaceLogo
import app.calendariociclismo.android.ui.startlist.TraineeMark
import app.calendariociclismo.android.ui.startlist.teamHeaderColors
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.theme.scaledByFont
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.TeamsLogic
import app.calendariociclismo.android.util.UciResultsLogic
import coil3.SingletonImageLoader
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import kotlin.math.abs
import kotlinx.coroutines.launch

/** Fondo y texto del equipo con contraste 4,5:1; null → superficie neutra. */
internal fun TeamsTeam.headerColors(): Pair<Color, Color>? = teamHeaderColors(backgroundHex, textHex)

/**
 * Ilustración frontal del maillot de un equipo (transparente; se pinta siempre
 * sobre fondo neutro del tema, nunca sobre `headerBg`).
 */
@Composable
internal fun TeamJerseyImage(
    url: String,
    height: Dp,
    modifier: Modifier = Modifier,
) {
    AsyncImage(
        model = url,
        contentDescription = null,
        contentScale = ContentScale.Fit,
        modifier = modifier.size(width = height * (797f / 1024f), height = height),
    )
}

/**
 * Maillot giratorio (frente ↔ espalda) para la cabecera de la ficha de equipo.
 * Precarga la espalda sin retrasar el frente; si no existe o falla, queda
 * estático y sin señal de giro.
 */
@Composable
internal fun FlippableTeamJersey(
    frontUrl: String,
    backUrl: String?,
    height: Dp,
    teamName: String? = null,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val density = LocalDensity.current
    val touchSlop = LocalViewConfiguration.current.touchSlop
    val scope = rememberCoroutineScope()
    val reduceMotion = remember(context) {
        runCatching {
            Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        }.getOrDefault(false)
    }

    var backReady by remember(backUrl) { mutableStateOf(false) }
    var showingBack by remember(frontUrl) { mutableStateOf(false) }
    var targetAngle by remember(frontUrl) { mutableFloatStateOf(0f) }
    val rotation = remember(frontUrl) { Animatable(0f) }

    LaunchedEffect(backUrl) {
        backReady = false
        if (backUrl.isNullOrBlank()) return@LaunchedEffect
        val request = ImageRequest.Builder(context).data(backUrl).build()
        val result = SingletonImageLoader.get(context).execute(request)
        backReady = result is SuccessResult
    }

    fun flip(direction: Int) {
        if (!backReady) return
        showingBack = !showingBack
        val announcement = if (showingBack) {
            if (!teamName.isNullOrBlank()) {
                LocaleHolder.t("Vista trasera del maillot de $teamName", "Back view of $teamName jersey")
            } else {
                LocaleHolder.t("Vista trasera del maillot", "Back view of team jersey")
            }
        } else {
            if (!teamName.isNullOrBlank()) {
                LocaleHolder.t("Vista delantera del maillot de $teamName", "Front view of $teamName jersey")
            } else {
                LocaleHolder.t("Vista delantera del maillot", "Front view of team jersey")
            }
        }
        view.announceForAccessibility(announcement)
        targetAngle = if (reduceMotion) {
            if (showingBack) 180f else 0f
        } else {
            targetAngle + if (direction >= 0) 180f else -180f
        }
        val dest = targetAngle
        scope.launch {
            if (reduceMotion) {
                rotation.snapTo(dest)
            } else {
                rotation.animateTo(dest, animationSpec = tween(380, easing = FastOutSlowInEasing))
            }
        }
    }

    val angle = rotation.value
    val showingBackFace = if (reduceMotion) {
        showingBack
    } else {
        val norm = ((angle % 360f) + 360f) % 360f
        norm > 90f && norm < 270f
    }

    val description = if (showingBack) {
        if (!teamName.isNullOrBlank()) {
            LocaleHolder.t("Maillot de $teamName, vista trasera", "$teamName jersey, back view")
        } else {
            LocaleHolder.t("Maillot del equipo, vista trasera", "Team jersey, back view")
        }
    } else {
        if (!teamName.isNullOrBlank()) {
            LocaleHolder.t("Maillot de $teamName, vista delantera", "$teamName jersey, front view")
        } else {
            LocaleHolder.t("Maillot del equipo, vista delantera", "Team jersey, front view")
        }
    }
    val clickActionLabel = if (showingBack) {
        LocaleHolder.t("Ver el frente", "Show front")
    } else {
        LocaleHolder.t("Ver la espalda", "Show back")
    }
    val minSwipePx = with(density) { 24.dp.toPx() }

    Box(
        modifier = modifier
            .fillMaxHeight()
            .widthIn(min = 48.dp)
            .heightIn(min = 48.dp)
            .background(MaterialTheme.colorScheme.surface)
            .then(
                if (backReady) {
                    Modifier
                        .systemGestureExclusion()
                        .semantics(mergeDescendants = true) {
                            contentDescription = description
                            role = Role.Button
                        }
                        .pointerInput(backUrl, backReady) {
                            awaitEachGesture {
                                val down = awaitFirstDown(requireUnconsumed = false)
                                var totalX = 0f
                                var totalY = 0f
                                var horizontalLocked = false
                                var flipped = false
                                while (true) {
                                    val event = awaitPointerEvent()
                                    val change = event.changes.firstOrNull { it.id == down.id } ?: break
                                    if (!change.pressed) break
                                    val delta = change.positionChange()
                                    totalX += delta.x
                                    totalY += delta.y
                                    if (!horizontalLocked) {
                                        if (abs(totalY) > touchSlop && abs(totalY) >= abs(totalX)) {
                                            // Desplazamiento vertical: no interferir con la lista.
                                            break
                                        }
                                        if (abs(totalX) > touchSlop && abs(totalX) > abs(totalY) * 1.4f) {
                                            horizontalLocked = true
                                        }
                                    }
                                    if (horizontalLocked) {
                                        change.consume()
                                        if (!flipped && abs(totalX) >= minSwipePx) {
                                            flipped = true
                                            flip(if (totalX > 0f) 1 else -1)
                                        }
                                    }
                                }
                            }
                        }
                        .clickable(onClickLabel = clickActionLabel) { flip(1) }
                } else {
                    Modifier
                },
            ),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .padding(horizontal = 10.dp, vertical = 6.dp)
                .graphicsLayer {
                    if (!reduceMotion) {
                        rotationY = angle
                        cameraDistance = 12f * density.density
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            if (showingBackFace && backUrl != null) {
                TeamJerseyImage(
                    url = backUrl,
                    height = height,
                    modifier = Modifier.graphicsLayer {
                        if (!reduceMotion) rotationY = 180f
                    },
                )
            } else {
                TeamJerseyImage(url = frontUrl, height = height)
            }
        }
        if (backReady) {
            Icon(
                imageVector = CCIcons.RotateCw,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(4.dp)
                    .size(11.dp),
            )
        }
    }
}

/**
 * Cara cuadrada del corredor (radio de control). Sin foto, o si no carga, sus
 * iniciales en los colores del equipo; sin colores, sobre el relleno neutro.
 */
@Composable
internal fun RiderAvatar(
    photoUrl: String?,
    initials: String,
    colors: Pair<Color, Color>?,
    size: Dp,
    modifier: Modifier = Modifier,
) {
    var failed by remember(photoUrl) { mutableStateOf(false) }
    val shape = RoundedCornerShape(CCRadius.Control)
    val showPhoto = !photoUrl.isNullOrBlank() && !failed
    Box(
        modifier = modifier
            .size(size)
            .clip(shape)
            .background(if (showPhoto) neutralFill else colors?.first ?: neutralFill),
        contentAlignment = Alignment.Center,
    ) {
        if (showPhoto) {
            AsyncImage(
                model = photoUrl,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                alignment = Alignment.TopCenter,
                onError = { failed = true },
                modifier = Modifier.size(size),
            )
        } else {
            Text(
                text = initials,
                // Un tercio del lado: 27 en la cabecera (80), 14 en la plantilla.
                style = CCText.S14.copy(fontSize = (size.value * 0.34f).sp, lineHeight = (size.value * 0.4f).sp),
                fontWeight = FontWeight.Bold,
                color = colors?.second ?: MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
            )
        }
    }
}

/** Título de sección (16 seminegrita), como los de la ficha de equipo del mercado. */
@Composable
internal fun TeamsSectionTitle(text: String, modifier: Modifier = Modifier, topPadding: Dp = 20.dp) {
    Text(
        text = text,
        style = CCText.S16,
        fontWeight = FontWeight.SemiBold,
        modifier = modifier.padding(top = topPadding, bottom = 8.dp).semantics { heading() },
    )
}

/** «Ver todas», «Más»…: botón con contorno, centrado bajo la lista. */
@Composable
internal fun TeamsMoreButton(text: String, onClick: () -> Unit) {
    Box(Modifier.fillMaxWidth().padding(top = 12.dp), contentAlignment = Alignment.Center) {
        OutlinedButton(
            onClick = onClick,
            shape = RoundedCornerShape(CCRadius.Control),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            colors = ButtonDefaults.outlinedButtonColors(
                containerColor = MaterialTheme.colorScheme.surface,
                contentColor = MaterialTheme.colorScheme.onSurface,
            ),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            modifier = Modifier.heightIn(min = 36.dp),
        ) {
            Text(text, style = CCText.S14, fontWeight = FontWeight.SemiBold)
        }
    }
}

/** Lista compacta en una superficie de tarjeta, con filete entre filas. */
@Composable
internal fun TeamsListCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    CCCard(modifier = modifier.fillMaxWidth()) {
        Column(content = content)
    }
}

@Composable
internal fun TeamsRowDivider() {
    HorizontalDivider(
        thickness = 1.dp,
        color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f),
    )
}

/** Rótulo de temporada dentro de una lista que mezcla años (2027 arriba, 2026 debajo). */
@Composable
internal fun TeamsYearLabel(
    year: Int,
    modifier: Modifier = Modifier,
    horizontalPadding: Dp = 12.dp,
    trailing: (@Composable RowScope.() -> Unit)? = null,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = horizontalPadding, end = horizontalPadding, top = 12.dp, bottom = 6.dp)
            .semantics(mergeDescendants = true) { heading() },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(year.toString(), style = CCText.S14, fontWeight = FontWeight.Bold)
        trailing?.invoke(this)
    }
}

/** Ancho de la columna de fecha numérica («13/10»). */
@Composable
internal fun dateColumnWidth(): Dp = 38.dp.scaledByFont()

/** Ancho de la columna de fecha con un rango entero en una línea («29/8-13/9»). */
@Composable
internal fun dateRangeColumnWidth(): Dp = 60.dp.scaledByFont()

/** Ancho de la columna de puesto («109.º», «ABN»). */
@Composable
internal fun positionColumnWidth(): Dp = 40.dp.scaledByFont()

/** Puesto ordinal: la victoria en acento; el abandono o sin puesto, atenuado. */
@Composable
internal fun PositionText(position: Int?, irm: String?, feminine: Boolean, modifier: Modifier = Modifier, bold: Boolean = true) {
    val isIrm = UciResultsLogic.showsIrm(position, irm)
    val text = TeamsLogic.positionText(position, irm, feminine)
    Text(
        text = text,
        style = if (isIrm) CCText.S12 else CCText.S14,
        fontWeight = if (isIrm) FontWeight.SemiBold else if (bold) FontWeight.Bold else FontWeight.Medium,
        color = when {
            isIrm || position == null -> MaterialTheme.colorScheme.onSurfaceVariant
            else -> MaterialTheme.colorScheme.onSurface
        },
        maxLines = 1,
        textAlign = androidx.compose.ui.text.style.TextAlign.End,
        modifier = modifier,
    )
}

/**
 * Fila de una lista de carreras: fecha numérica (el rango en las vueltas), logo, bandera y nombre (con
 * [detail] pegado a él, si lo hay), y lo que siga a la derecha (categoría,
 * corredor y puesto).
 */
@Composable
internal fun TeamsRaceLine(
    race: TeamsRace,
    onClick: (() -> Unit)?,
    cleanFeminine: Boolean = false,
    date: String = TeamsLogic.dateRange(race.startDate, race.endDate),
    dateWidth: Dp = dateRangeColumnWidth(),
    detail: (@Composable RowScope.() -> Unit)? = null,
    trailing: @Composable RowScope.() -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            text = date,
            style = CCText.S12,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            modifier = Modifier.width(dateWidth),
        )
        // Campeonatos Nacionales sin logo ni hueco de logo, igual que en Calendario.
        if (!race.isNationalChampionship) {
            RaceLogo(url = race.logoUrl, size = 24.dp, placeholder = true)
        }
        CountryFlag(countryCode = race.countryCode, height = 11.dp, outlined = true)
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(
                text = race.displayName(cleanFeminine),
                style = CCText.S14,
                fontWeight = FontWeight.SemiBold,
                maxLines = if (LocalDensity.current.fontScale >= 1.15f) 2 else 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            detail?.invoke(this)
        }
        trailing()
    }
}

/** Próxima carrera: la fila con la insignia de categoría; abre la ficha de la carrera. */
@Composable
internal fun UpcomingRaceLine(race: TeamsRace, onClick: (() -> Unit)?, cleanFeminine: Boolean = false) {
    TeamsRaceLine(race = race, onClick = onClick, cleanFeminine = cleanFeminine) {
        CategoryBadge(race.category, height = 20.dp)
    }
}

/**
 * Carrera prevista en la ficha de equipo: la fila abre la carrera directo y el
 * botón de cabecitas despliega los corredores del equipo sin contador numérico.
 */
@Composable
internal fun TeamUpcomingRaceLine(
    race: TeamsUpcomingRace,
    teamColors: Pair<Color, Color>?,
    cleanFeminine: Boolean,
    hasAnyLineup: Boolean,
    expanded: Boolean,
    isDesktop: Boolean,
    hasProfile: (String) -> Boolean,
    onOpenRace: () -> Unit,
    onToggleLineup: () -> Unit,
    onOpenRider: (String) -> Unit,
    onOpenStartlist: () -> Unit,
) {
    val hasRiders = race.riders.isNotEmpty()
    val hasDorsals = race.riders.any { (it.dorsal ?: 0) > 0 }
    val hasPhotos = race.riders.any { !it.photoThumbUrl.isNullOrBlank() }
    val date = TeamsLogic.dateRange(race.startDate, race.endDate)
    val dateWidth = 56.dp.scaledByFont()
    val raceName = race.displayName(cleanFeminine)
    val openBg = if (expanded && hasRiders) {
        MaterialTheme.colorScheme.onSurface.copy(alpha = 0.025f)
    } else {
        Color.Transparent
    }
    Column(modifier = Modifier.fillMaxWidth().background(openBg)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .padding(end = if (hasAnyLineup) 6.dp else 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp)
                    .clickable(role = Role.Button, onClick = onOpenRace)
                    .padding(start = 12.dp, top = 8.dp, bottom = 8.dp, end = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = date,
                    style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    modifier = Modifier.width(dateWidth),
                )
                if (!race.isNationalChampionship) {
                    RaceLogo(url = race.logoUrl, size = 24.dp, placeholder = true)
                }
                CountryFlag(countryCode = race.countryCode, height = 11.dp, outlined = true)
                Text(
                    text = raceName,
                    style = CCText.S14,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = if (LocalDensity.current.fontScale >= 1.15f) 2 else 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
            }
            if (race.isLineupConfirmed) {
                val confirmedLabel = LocaleHolder.t("Alineación confirmada", "Confirmed lineup")
                Box(
                    modifier = Modifier
                        .size(16.dp)
                        .clip(RoundedCornerShape(CCRadius.Control))
                        .background(MaterialTheme.colorScheme.primary)
                        .semantics { contentDescription = confirmedLabel },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = CCIcons.Check,
                        contentDescription = null,
                        modifier = Modifier.size(11.dp),
                        tint = MaterialTheme.colorScheme.onPrimary,
                    )
                }
            }
            CategoryBadge(race.category, height = 20.dp)
            if (hasAnyLineup) {
                if (hasRiders) {
                    val toggleLabel = if (expanded) {
                        LocaleHolder.t("Ocultar corredores de $raceName", "Hide riders for $raceName")
                    } else {
                        LocaleHolder.t("Ver corredores de $raceName", "Show riders for $raceName")
                    }
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(CCRadius.Control))
                            .clickable(role = Role.Button, onClickLabel = toggleLabel, onClick = onToggleLineup)
                            .semantics { contentDescription = toggleLabel },
                        contentAlignment = Alignment.Center,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .clip(RoundedCornerShape(CCRadius.Control))
                                .background(if (expanded) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f) else Color.Transparent),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = CCIcons.Users,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                                tint = if (expanded) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                } else {
                    Spacer(Modifier.size(36.dp))
                }
            }
        }

        AnimatedVisibility(visible = expanded && hasRiders) {
            val startPad = if (isDesktop) 12.dp + dateWidth + 8.dp else 12.dp
            Column(modifier = Modifier.fillMaxWidth()) {
                HorizontalDivider(
                    color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f),
                    thickness = 1.dp,
                )
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = startPad, end = 12.dp, top = 8.dp, bottom = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    val useTwoColumns = LocalDensity.current.fontScale < 1.3f
                    if (useTwoColumns) {
                        val colGap = if (isDesktop) 14.dp else 10.dp
                        race.riders.chunked(2).forEach { pair ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(colGap),
                            ) {
                                pair.forEach { rider ->
                                    Box(Modifier.weight(1f)) {
                                        UpcomingLineupRiderRow(
                                            rider = rider,
                                            teamColors = teamColors,
                                            showDorsal = hasDorsals,
                                            showPhoto = hasPhotos,
                                            compact = !isDesktop,
                                            hasProfile = hasProfile,
                                            onOpenRider = onOpenRider,
                                        )
                                    }
                                }
                                if (pair.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                    } else {
                        race.riders.forEach { rider ->
                            UpcomingLineupRiderRow(
                                rider = rider,
                                teamColors = teamColors,
                                showDorsal = hasDorsals,
                                showPhoto = hasPhotos,
                                compact = false,
                                hasProfile = hasProfile,
                                onOpenRider = onOpenRider,
                            )
                        }
                    }
                    HorizontalDivider(
                        color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f),
                        thickness = 1.dp,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = if (race.isLineupConfirmed) {
                                LocaleHolder.t("Alineación confirmada", "Confirmed lineup")
                            } else {
                                LocaleHolder.t("Previsión provisional", "Provisional lineup")
                            },
                            style = CCText.S12,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(CCRadius.Control))
                                .clickable(role = Role.Button, onClick = onOpenStartlist)
                                .padding(horizontal = 4.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text(
                                text = LocaleHolder.t("Ver inscritos", "Startlist"),
                                style = CCText.S12,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.primary,
                            )
                            Icon(
                                imageVector = CCIcons.ArrowRight,
                                contentDescription = null,
                                modifier = Modifier.size(13.dp),
                                tint = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun UpcomingLineupRiderRow(
    rider: TeamsUpcomingRider,
    teamColors: Pair<Color, Color>?,
    showDorsal: Boolean,
    showPhoto: Boolean,
    compact: Boolean = false,
    hasProfile: (String) -> Boolean,
    onOpenRider: (String) -> Unit,
) {
    val targetId = rider.riderId?.takeIf(hasProfile)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 28.dp)
            .then(
                if (targetId != null) {
                    Modifier
                        .clip(RoundedCornerShape(CCRadius.Control))
                        .clickable(role = Role.Button, onClick = { onOpenRider(targetId) })
                } else {
                    Modifier
                },
            ),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(if (compact) 5.dp else 7.dp),
    ) {
        if (showDorsal) {
            Text(
                text = rider.dorsal?.toString().orEmpty(),
                style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = androidx.compose.ui.text.style.TextAlign.End,
                maxLines = 1,
                modifier = Modifier.width((if (compact) 20.dp else 24.dp).scaledByFont()),
            )
        }
        if (showPhoto) {
            RiderAvatar(
                photoUrl = rider.photoThumbUrl,
                initials = TeamsLogic.initials(rider.firstName, rider.lastName),
                colors = teamColors,
                size = 22.dp,
            )
        }
        CountryFlag(countryCode = rider.countryCode, height = 11.dp, outlined = true)
        Text(
            text = rider.name,
            style = CCText.S12,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
    }
}

/**
 * «Victorias 2027 | 5» y sus filas, cinco a la vista: qué ganó (etapa o
 * general) y, en la ficha del equipo, el apellido; en la del corredor, la
 * categoría. Sin victorias, nada.
 */
@Composable
internal fun TeamsWinsSection(
    wins: List<TeamsWin>,
    showsRider: Boolean,
    onOpen: (TeamsLogic.ResultsTarget) -> Unit,
    cleanFeminine: Boolean = false,
    topPadding: Dp = 20.dp,
) {
    if (wins.isEmpty()) return
    var expanded by rememberSaveable { mutableStateOf(false) }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column {
        Row(
            modifier = Modifier.fillMaxWidth().padding(top = topPadding, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.weight(1f).semantics(mergeDescendants = true) { heading() },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    LocaleHolder.t("Victorias ${TeamsLogic.SEASON}", "${TeamsLogic.SEASON} wins"),
                    style = CCText.S16,
                    fontWeight = FontWeight.SemiBold,
                )
                MetaSeparator(style = CCText.S16)
                Text(wins.size.toString(), style = CCText.S16, color = muted)
            }
            if (wins.size > TeamsLogic.WINS_VISIBLE) TeamsMoreToggle(expanded) { expanded = !expanded }
        }
        TeamsListCard {
            val visible = if (expanded) wins else wins.take(TeamsLogic.WINS_VISIBLE)
            visible.forEachIndexed { index, win ->
                if (index > 0) TeamsRowDivider()
                TeamsRaceLine(
                    race = win,
                    onClick = { onOpen(TeamsLogic.winTarget(win)) },
                    cleanFeminine = cleanFeminine,
                    date = TeamsLogic.numericDate(win.date),
                    dateWidth = dateColumnWidth(),
                    detail = {
                        TeamsLogic.winDetail(win)?.let { Text(it, style = CCText.S12, color = muted, maxLines = 1) }
                        if (win.kind == "stage") TeamsLogic.chronoLabel(win.timeTrial)?.let { ChronoMark(it) }
                    },
                ) {
                    if (showsRider) {
                        Text(
                            text = win.riderLastName.orEmpty(),
                            style = CCText.S12,
                            color = muted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .widthIn(max = 112.dp)
                                .semantics { win.riderName?.let { contentDescription = it } },
                        )
                    } else {
                        CategoryBadge(win.category, height = 20.dp)
                    }
                }
            }
        }
    }
}

/** «Más» / «Menos» junto al titular de un bloque. */
@Composable
internal fun TeamsMoreToggle(expanded: Boolean, onToggle: () -> Unit) {
    Text(
        text = if (expanded) LocaleHolder.t("Menos", "Less") else LocaleHolder.t("Más", "More"),
        style = CCText.S12,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.accentText,
        maxLines = 1,
        modifier = Modifier
            .clip(RoundedCornerShape(CCRadius.Control))
            .clickable(role = Role.Button, onClick = onToggle)
            .padding(horizontal = 8.dp, vertical = 2.dp),
    )
}

/**
 * Equipos del corredor, con el actual delante: años y nombre, con la S de stagiaire de las
 * listas de inscritos en los periodos a prueba. Un equipo con ficha la abre.
 */
@Composable
internal fun TeamsCareerList(
    teams: List<TeamsCareerTeam>,
    isFemale: Boolean,
    onOpenTeam: (String) -> Unit,
) {
    Column(modifier = Modifier.fillMaxWidth()) {
        teams.forEach { team ->
            Row(
                modifier = Modifier.heightIn(min = 28.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .then(
                            team.teamId?.let { id ->
                                Modifier
                                    .clip(RoundedCornerShape(CCRadius.Control))
                                    .clickable(role = Role.Button) { onOpenTeam(id) }
                            } ?: Modifier,
                        )
                        .semantics(mergeDescendants = true) {}
                        .padding(vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        team.years,
                        style = CCText.S12.copy(fontFeatureSettings = "tnum"),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        modifier = Modifier.width(48.dp.scaledByFont()).semantics { contentDescription = team.spokenYears },
                    )
                    Text(
                        team.teamName,
                        style = CCText.S12,
                        fontWeight = FontWeight.Medium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = if (LocalDensity.current.fontScale >= 1.3f) 2 else 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                }
                if (team.isTrainee) TraineeMark(isFemale)
            }
        }
    }
}

/** Línea atenuada para una sección sin filas. */
@Composable
internal fun TeamsEmptyLine(text: String) {
    Text(
        text = text,
        style = CCText.S14,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(vertical = 4.dp),
    )
}

/** Mientras llegan las pruebas, un indicador; si fallan, aviso y reintento. */
@Composable
internal fun RacesPlaceholder(state: RacesState, onRetry: () -> Unit) {
    Box(Modifier.fillMaxWidth().padding(vertical = 16.dp), contentAlignment = Alignment.Center) {
        if (state == RacesState.Failed) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                TeamsEmptyLine(LocaleHolder.t("No se han podido cargar las pruebas.", "Races could not be loaded."))
                OutlinedButton(
                    onClick = onRetry,
                    shape = RoundedCornerShape(CCRadius.Control),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = MaterialTheme.colorScheme.surface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    ),
                ) {
                    Text(LocaleHolder.t("Reintentar", "Retry"), style = CCText.S14, fontWeight = FontWeight.SemiBold)
                }
            }
        } else {
            CircularProgressIndicator(modifier = Modifier.size(28.dp), strokeWidth = 3.dp)
        }
    }
}

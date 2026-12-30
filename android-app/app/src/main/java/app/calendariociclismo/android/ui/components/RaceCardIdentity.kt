package app.calendariociclismo.android.ui.components

import androidx.compose.ui.semantics.heading
import app.calendariociclismo.android.ui.theme.CCIcons
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.animation.core.*
import androidx.compose.runtime.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.outlined.SportsScore
import androidx.compose.material3.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun RowScope.RaceCardIdentity(logoUrl: String?, title: @Composable () -> Unit, details: @Composable ColumnScope.() -> Unit, countryCode: String? = null, @Suppress("UNUSED_PARAMETER") stackedFlag: Boolean = false, logoPlaceholder: Boolean = false) {
    val hasLogoSlot = !logoUrl.isNullOrEmpty() || logoPlaceholder
    val flagIsLogo = !hasLogoSlot && !countryCode.isNullOrEmpty()
    Box(Modifier.size(40.dp), contentAlignment = Alignment.Center) {
        if (flagIsLogo) {
            CountryFlag(countryCode, height = 21.dp, outlined = true)
        } else {
            RaceLogo(logoUrl, size = 40.dp, placeholder = logoPlaceholder)
        }
    }
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) { title(); details() }
}

@Composable
fun WaitingResultsIndicator() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        Icon(CCIcons.Flag, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp))
        WaitingDots()
    }
}

@Composable
private fun WaitingDots() {
    val animationsEnabled = android.animation.ValueAnimator.areAnimatorsEnabled()
    val transition = rememberInfiniteTransition(label = "waitingResults")
    val alpha by transition.animateFloat(
        initialValue = if (animationsEnabled) 0.35f else 1f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(650, easing = LinearEasing),
            repeatMode = androidx.compose.animation.core.RepeatMode.Reverse,
        ),
        label = "waitingResultsAlpha",
    )
    Text(
        "•••",
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        fontSize = 16.sp,
        modifier = Modifier.graphicsLayer { this.alpha = alpha },
    )
}

@Composable
fun RaceCardChevron() {
    Icon(CCIcons.ChevronRight, contentDescription = null,
        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f), modifier = Modifier.size(20.dp))
}

/** «12 pruebas», «6 etapas»: el recuento completo (número y nombre) en negrita. */
fun boldCountText(text: String): androidx.compose.ui.text.AnnotatedString =
    androidx.compose.ui.text.buildAnnotatedString {
        pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = androidx.compose.ui.text.font.FontWeight.Bold))
        append(text)
        pop()
    }

@Composable
fun RaceCompetitionIdentity(name: String, logoUrl: String?, countryCode: String?, hideFlag: Boolean = false, showFemale: Boolean = false, logoPlaceholder: Boolean = false, subtitle: (@Composable () -> Unit)? = null, onBack: (() -> Unit)?, trailing: (@Composable () -> Unit)? = null) {
    // `trailing` (nota de nivel de inscritos) va a la derecha y el resto queda
    // centrado en vertical respecto a ella.
    if (trailing != null) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Box(Modifier.weight(1f)) {
                RaceCompetitionIdentity(name, logoUrl, countryCode, hideFlag, showFemale, logoPlaceholder, subtitle, onBack)
            }
            trailing()
        }
        return
    }
    // Cabecera unificada (6.2): logo 36 dp a la izquierda (o bandera 28×21 en CN
    // sin logo) y bandera en línea junto al nombre (nunca apilada bajo el logo).
    val showsLogo = !logoUrl.isNullOrBlank() || logoPlaceholder
    val showsFlag = !hideFlag && !countryCode.isNullOrBlank()
    val flagIsLogo = !showsLogo && showsFlag
    val leadingHeight = 36.dp
    Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        // Sin [onBack] (inscritos, con su propia fila de acciones), sin flecha.
        if (onBack != null) {
            Box(Modifier.height(leadingHeight), contentAlignment = Alignment.Center) {
                IconButton(onClick = onBack, modifier = Modifier.size(32.dp)) {
                    Icon(CCIcons.ArrowLeft, androidx.compose.ui.res.stringResource(app.calendariociclismo.android.R.string.action_back), Modifier.size(18.dp))
                }
            }
        }
        if (showsLogo || flagIsLogo) {
            Box(Modifier.size(36.dp), contentAlignment = Alignment.Center) {
                if (flagIsLogo) {
                    CountryFlag(countryCode, height = 21.dp, outlined = true)
                } else {
                    RaceLogo(url = logoUrl, size = 36.dp, placeholder = logoPlaceholder)
                }
            }
        }
        Box(Modifier.weight(1f).heightIn(min = leadingHeight), contentAlignment = Alignment.CenterStart) {
          // `subtitle`: línea bajo el nombre (rondas de un torneo de ciclocross; categoría, etapas y fechas de una carrera).
          Column {
            val femaleDescription = if (showFemale) androidx.compose.ui.res.stringResource(app.calendariociclismo.android.R.string.season_female_indicator_cd) else null
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = androidx.compose.ui.text.buildAnnotatedString {
                        append(name)
                        if (showFemale) {
                            append(" ")
                            appendInlineContent(FEMALE_BADGE_INLINE_ID, "♀")
                        }
                    },
                    inlineContent = if (showFemale) femaleBadgeInlineContent() else emptyMap(),
                    style = app.calendariociclismo.android.ui.theme.CCText.S20,
                    fontWeight = androidx.compose.ui.text.font.FontWeight.Bold,
                    maxLines = 3,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false).semantics {
                        heading()
                        femaleDescription?.let { contentDescription = "$name, $it" }
                    },
                )
                if (showsFlag && !flagIsLogo) {
                    CountryFlag(countryCode, height = 14.dp, outlined = true)
                }
            }
            subtitle?.invoke()
          }
        }
    }
}

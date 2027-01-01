package app.calendariociclismo.android.ui.components

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.stageTypeBadgeColor
import app.calendariociclismo.android.util.RaceLogic

private val REDUNDANT_ITT_REGEX = Regex("""\b(?:CRI|ITT)\b""", RegexOption.IGNORE_CASE)
private val REDUNDANT_TTT_REGEX = Regex("""\b(?:CRE|TTT)\b""", RegexOption.IGNORE_CASE)

/**
 * True cuando el nombre de la carrera ya indica CRI/ITT (o CRE/TTT), de modo
 * que repetir el rótulo de tipo resulta redundante (p. ej. Campeonatos CRI).
 * Conserva «Cronoescalada» / «Uphill TT».
 */
fun isRedundantTimeTrialType(primaryType: String?, secondaryType: String?, raceName: String?): Boolean {
    if (raceName.isNullOrBlank()) return false
    if (primaryType == "itt" && secondaryType != "chrono_climb" && secondaryType != "summit_finish") {
        return REDUNDANT_ITT_REGEX.containsMatchIn(raceName)
    }
    if (primaryType == "ttt") {
        return REDUNDANT_TTT_REGEX.containsMatchIn(raceName)
    }
    return false
}

/**
 * Tipo de etapa como texto en el color de su tipo y seminegrita, sin caja: es
 * un dato fijo de la jornada, no un distintivo.
 * Principal y secundario van unidos por el filete («Alta montaña | Final en
 * alto»). Espejo de `stageTypesHtml` (web, js/shared.js) y de `StageTypeText`
 * (iOS).
 */
@Composable
fun StageTypeText(
    primaryType: String?,
    secondaryType: String?,
    countryCode: String?,
    modifier: Modifier = Modifier,
    raceName: String? = null,
) {
    val text = stageTypeAnnotated(primaryType, secondaryType, countryCode, raceName) ?: return
    Text(text = text, inlineContent = metaSeparatorContent(), style = CCText.S12, modifier = modifier)
}

/**
 * El tipo como texto anotado, para insertarlo en una línea de datos (el `Text`
 * necesita `inlineContent = metaSeparatorContent()`); `null` sin tipo.
 */
@Composable
fun stageTypeAnnotated(
    primaryType: String?,
    secondaryType: String?,
    countryCode: String?,
    raceName: String? = null,
): AnnotatedString? {
    if (primaryType.isNullOrBlank()) return null
    if (isRedundantTimeTrialType(primaryType, secondaryType, raceName)) return null
    val context = LocalContext.current
    val parts: List<Pair<String, String?>> = when {
        primaryType == "sterrato" && countryCode?.uppercase() == "FR" ->
            listOf(RaceLogic.resolveTypeLabel(context, primaryType, secondaryType, countryCode) to "sterrato")
        primaryType == "flat" && secondaryType == "summit_finish" ->
            listOf(RaceLogic.resolveTypeLabel(context, primaryType, secondaryType, countryCode) to "high_mountain")
        primaryType == "itt" && (secondaryType == "chrono_climb" || secondaryType == "summit_finish") ->
            listOf(RaceLogic.typeLabel(context, "chrono_climb") to "chrono_climb")
        primaryType == "itt" || primaryType == "ttt" || secondaryType.isNullOrEmpty() ->
            listOf(RaceLogic.typeLabel(context, primaryType) to primaryType)
        else -> listOf(
            RaceLogic.typeLabel(context, primaryType) to primaryType,
            RaceLogic.typeLabel(context, secondaryType) to secondaryType,
        )
    }
    val colors = parts.map { stageTypeBadgeColor(it.second).foreground }
    return buildAnnotatedString {
        parts.forEachIndexed { index, part ->
            if (index > 0) appendMetaSeparator()
            withStyle(SpanStyle(color = colors[index], fontWeight = FontWeight.SemiBold)) { append(part.first) }
        }
    }
}

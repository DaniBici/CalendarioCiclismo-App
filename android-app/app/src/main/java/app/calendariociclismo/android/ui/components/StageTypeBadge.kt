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

/**
 * Tipo de etapa como texto en el color de su tipo y seminegrita, sin caja: es
 * un dato fijo de la jornada, no un distintivo.
 * Principal y secundario van unidos por el filete («Alta montaña | Final en
 * alto»). Espejo de `stageTypesHtml` (web, js/shared.js) y de `StageTypeText`
 * (iOS).
 */
@Composable
fun StageTypeText(primaryType: String?, secondaryType: String?, countryCode: String?, modifier: Modifier = Modifier) {
    val text = stageTypeAnnotated(primaryType, secondaryType, countryCode) ?: return
    Text(text = text, inlineContent = metaSeparatorContent(), style = CCText.S13, modifier = modifier)
}

/**
 * El tipo como texto anotado, para insertarlo en una línea de datos (el `Text`
 * necesita `inlineContent = metaSeparatorContent()`); `null` sin tipo.
 */
@Composable
fun stageTypeAnnotated(primaryType: String?, secondaryType: String?, countryCode: String?): AnnotatedString? {
    if (primaryType.isNullOrBlank()) return null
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

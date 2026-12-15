package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.unit.sp

/**
 * Separador de datos de las líneas secundarias: filete vertical fino en lugar
 * del «·», como `.sep` de la web. Dentro de un texto va como contenido en
 * línea, que escala con la letra y se recorta con «…»; entre piezas de una
 * fila, como `MetaSeparator()`.
 */
private const val META_SEPARATOR_ID = "metaSeparator"

/** Añade el filete; el `Text` necesita `inlineContent = metaSeparatorContent()`. */
fun AnnotatedString.Builder.appendMetaSeparator() {
    appendInlineContent(META_SEPARATOR_ID, " · ")
}

/** Texto plano con sus « · » como filetes. */
fun metaSeparated(text: String): AnnotatedString = buildAnnotatedString {
    text.split(" · ").forEachIndexed { index, part ->
        if (index > 0) appendMetaSeparator()
        append(part)
    }
}

/** Contenido en línea del filete para `Text(inlineContent = …)`. */
@Composable
fun metaSeparatorContent(): Map<String, InlineTextContent> {
    val color = MaterialTheme.colorScheme.outline
    // El hueco va dentro del propio contenido: 0,43 em a cada lado del filete,
    // el mismo que deja `MetaSeparatorGap` entre piezas de una fila.
    return mapOf(
        META_SEPARATOR_ID to InlineTextContent(
            Placeholder(width = 0.94.em, height = 0.8.em, placeholderVerticalAlign = PlaceholderVerticalAlign.TextCenter),
        ) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Box(Modifier.width(1.dp).fillMaxHeight().background(color))
            }
        },
    )
}

/** Hueco a cada lado del filete suelto: 0,43 em de una letra de 13 o 14. */
val MetaSeparatorGap = 6.dp

/** El filete como pieza suelta, entre elementos de una fila. */
@Composable
fun MetaSeparator(
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
    color: Color = MaterialTheme.colorScheme.outline,
) {
    val size = if (style.fontSize.isSpecified) style.fontSize else 13.sp
    val height = with(LocalDensity.current) { (size * 0.8f).toDp() }
    Box(modifier.width(1.dp).height(height).background(color))
}

/** `Text` que dibuja como filetes los « · » de la cadena: el punto medio no se usa para separar datos. */
@Composable
fun MetaText(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
    color: Color = Color.Unspecified,
    fontWeight: FontWeight? = null,
    maxLines: Int = Int.MAX_VALUE,
    softWrap: Boolean = true,
    overflow: TextOverflow = TextOverflow.Clip,
) {
    Text(
        text = metaSeparated(text),
        modifier = modifier,
        color = color,
        fontWeight = fontWeight,
        overflow = overflow,
        softWrap = softWrap,
        maxLines = maxLines,
        inlineContent = metaSeparatorContent(),
        style = style,
    )
}

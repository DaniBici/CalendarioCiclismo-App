package app.calendariociclismo.android.ui.components

import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow

/**
 * Nombre de corredor en una línea. Va completo si cabe; si no, con la inicial
 * del nombre y el apellido entero («T. Pogačar», «M. van der Poel») y solo si
 * tampoco cabe así termina en puntos suspensivos. TalkBack lee siempre el
 * nombre completo. Con [abbreviate] a false (nombres de equipo) no se abrevia.
 */
@Composable
fun RiderNameText(
    name: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    fontWeight: FontWeight? = null,
    color: Color = Color.Unspecified,
    abbreviate: Boolean = true,
    textDecoration: TextDecoration? = null,
) {
    val measurer = rememberTextMeasurer()
    val effectiveStyle = if (fontWeight != null) style.copy(fontWeight = fontWeight) else style
    BoxWithConstraints(modifier) {
        val maxWidthPx = constraints.maxWidth
        val shown = remember(name, effectiveStyle, maxWidthPx, abbreviate) {
            if (!abbreviate) name else fittedRiderName(name, maxWidthPx, measurer, effectiveStyle)
        }
        Text(
            shown,
            modifier = if (shown != name) Modifier.semantics { contentDescription = name } else Modifier,
            style = effectiveStyle,
            color = color,
            textDecoration = textDecoration,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** El nombre completo si cabe en [maxWidthPx]; si no, su forma con inicial. */
internal fun fittedRiderName(name: String, maxWidthPx: Int, measurer: TextMeasurer, style: TextStyle): String {
    if (maxWidthPx <= 0 || maxWidthPx == Int.MAX_VALUE) return name
    if (textWidthPx(name, measurer, style) <= maxWidthPx) return name
    return riderNameWithInitial(name) ?: name
}

internal fun textWidthPx(text: String, measurer: TextMeasurer, style: TextStyle): Int =
    measurer.measure(text, style, maxLines = 1, softWrap = false).size.width

/**
 * «Tadej Pogačar» → «T. Pogačar». El nombre es la primera palabra: las fichas
 * llevan un solo nombre y el apellido completo detrás. Un nombre compuesto con
 * guion conserva las dos iniciales («Jean-Pierre Dupont» → «J.-P. Dupont»).
 * Devuelve null si no hay apellido, si ya empieza por una inicial o si el
 * nombre llega en el orden de la UCI («POGAČAR Tadej», apellido en mayúsculas
 * delante), donde la primera palabra no es el nombre.
 */
internal fun riderNameWithInitial(name: String): String? {
    val clean = name.trim()
    val space = clean.indexOf(' ')
    if (space <= 0) return null
    val first = clean.substring(0, space)
    val rest = clean.substring(space + 1).trim()
    if (rest.isEmpty() || first.endsWith('.')) return null
    val letters = first.filter { it.isLetter() }
    if (letters.length > 1 && letters.all { it.isUpperCase() }) return null
    val initials = first.split('-').filter { it.isNotEmpty() }.joinToString("-") { "${it.first()}." }
    return "$initials $rest"
}

package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.cc
import app.calendariociclismo.android.util.GenderMark
import app.calendariociclismo.android.util.LocaleHolder

/** `true` si la lista del calendario es mixta (ver [GenderMark.isMixedList]); lo fija Mes/Temporada. */
val LocalMixedGenderList = compositionLocalOf { false }

/**
 * Marca ♀/♂ del calendario: círculo de 16 dp con tinte al 12 % y el símbolo en
 * su color. No dibuja nada fuera de la lista mixta o sin género.
 */
@Composable
fun GenderMarkBadge(gender: String?, modifier: Modifier = Modifier) {
    val kind = GenderMark.kind(gender, LocalMixedGenderList.current) ?: return
    val female = kind == "female"
    val color = if (female) MaterialTheme.cc.female else MaterialTheme.cc.male
    val description = if (female) LocaleHolder.t("Femenino", "Women") else LocaleHolder.t("Masculino", "Men")
    Box(
        modifier = modifier
            .size(16.dp)
            .clip(CircleShape)
            .background(color.copy(alpha = 0.12f))
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) {
        Text(text = if (female) "♀" else "♂", style = CCText.S12, color = color)
    }
}

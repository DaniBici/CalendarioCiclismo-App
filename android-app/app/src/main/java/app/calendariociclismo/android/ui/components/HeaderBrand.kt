package app.calendariociclismo.android.ui.components

import androidx.compose.foundation.Image
import app.calendariociclismo.android.ui.theme.neutralFill
import app.calendariociclismo.android.ui.theme.CCText
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import app.calendariociclismo.android.R
import app.calendariociclismo.android.ui.theme.CCRadius
import app.calendariociclismo.android.util.Haptics
import app.calendariociclismo.android.util.RoadTodayAvailability
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.ui.theme.CronometroSans
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.Icon
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.util.rememberHaptics

/**
 * Nombre de la app en el arranque y la bienvenida con la tipografía de la
 * marca: Cronometro Sans Medium a -0,01 em, como `.site-logo` en la web.
 */
fun TextStyle.ccBrandTitle(): TextStyle = copy(
    fontFamily = CronometroSans,
    fontWeight = FontWeight.Medium,
    letterSpacing = (-0.01).em,
)

/**
 * Logotipo de Calendario Ciclismo: los símbolos calados en una placa, sin
 * tratamiento de botón. Placa de Alejandro Monteagudo Niella.
 */
@Composable
fun CCHeaderMark(
    modifier: Modifier = Modifier,
    width: Dp = 54.dp,
) {
    Image(
        painter = painterResource(R.drawable.ic_cc_header_plate),
        contentDescription = null,
        // El relleno del vector es el azul de marca; se tiñe con el acento del
        // tema (lima en oscuro, azul en claro), como el logotipo de la web.
        colorFilter = ColorFilter.tint(MaterialTheme.colorScheme.primary),
        modifier = modifier
            .width(width)
            .height(width * 32f / 62f),
    )
}

/** Firma completa de la cabecera de Hoy, equivalente a la marca de la web. */
@Composable
fun CCHeaderBrand(
    modifier: Modifier = Modifier,
    title: String = "Calendario Ciclismo",
    /** Sin título, solo la placa: deja sitio al conmutador «CX | Ruta». */
    showsTitle: Boolean = true,
) {
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CCHeaderMark()
        if (showsTitle) {
            Text(
                text = title,
                color = MaterialTheme.colorScheme.onSurface,
                fontFamily = CronometroSans,
                fontWeight = FontWeight.Medium,
                fontSize = 20.sp,
                lineHeight = 26.sp,
                maxLines = 1,
                overflow = TextOverflow.Clip,
            )
        }
    }
}

/**
 * Disciplina que muestra la pestaña Ciclocross mientras Hoy de carretera está
 * oculta ([app.calendariociclismo.android.util.RoadTodayAvailability]): su
 * agenda o Hoy de carretera.
 */
enum class HomeDiscipline { CYCLOCROSS, ROAD }

/**
 * Conmutador «CX | Ruta» de la cabecera, a la izquierda de Ajustes: control
 * segmentado nativo con los colores de Ajustes ([ccSegmentedColors]). La
 * disciplina inicial va delante: «Ruta | CX» fuera del periodo de Ciclocross.
 * Mientras existe, la firma de la cabecera muestra solo los símbolos. Espejo
 * de `HomeDisciplineSwitch` en iOS y de `js/components/discipline-switch.js`.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeDisciplineSwitch(
    selection: HomeDiscipline,
    onSelect: (HomeDiscipline) -> Unit,
    modifier: Modifier = Modifier,
    isRoadPinned: Boolean = false,
    onToggleRoadPin: (() -> Unit)? = null,
) {
    val haptic = rememberHaptics()
    val cyclocross = Triple(HomeDiscipline.CYCLOCROSS, "CX", LocaleHolder.t("Ciclocross", "Cyclocross"))
    val road = Triple(HomeDiscipline.ROAD, LocaleHolder.t("Ruta", "Road"), LocaleHolder.t("Carretera", "Road"))
    // La disciplina inicial va primero: CX en su periodo y Ruta desde el primer
    // lunes del año (5.6), como Resultados y Vídeos.
    val options = if (RoadTodayAvailability.isCyclocrossPeriod()) listOf(cyclocross, road) else listOf(road, cyclocross)
    // Con el aspecto del selector de idioma de la cabecera de la web («ES» y
    // «EN»): pieza compacta de radio 4 y la opción activa en selección
    // inversa. Igual en iOS y en la web móvil.
    val isDark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val selectedFill = if (isDark) Color(0xFFF2F3F5) else Color(0xFF1F1F1F)
    val onSelected = if (isDark) Color(0xFF0B0C0F) else Color.White
    val shape = RoundedCornerShape(CCRadius.Control)
    Row(
        modifier = modifier
            .background(neutralFill, shape)
            .padding(2.dp)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        options.forEach { (value, label, name) ->
            val active = value == selection
            val isRoad = value == HomeDiscipline.ROAD
            if (active && isRoad && onToggleRoadPin != null) {
                val pinDesc = if (isRoadPinned) {
                    LocaleHolder.t("Quitar Ruta como predeterminada", "Unpin Road as default")
                } else {
                    LocaleHolder.t("Fijar Ruta como predeterminada", "Pin Road as default")
                }
                Row(
                    modifier = Modifier
                        .defaultMinSize(minHeight = 32.dp)
                        .clip(shape)
                        .background(selectedFill)
                        .padding(start = 10.dp, end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = label,
                        style = CCText.S14,
                        fontWeight = FontWeight.Bold,
                        color = onSelected,
                    )
                    Box(
                        modifier = Modifier
                            .defaultMinSize(minWidth = 24.dp, minHeight = 28.dp)
                            .clip(shape)
                            .clickable(role = Role.Button) {
                                haptic(Haptics.Event.Selection)
                                onToggleRoadPin()
                            }
                            .semantics { contentDescription = pinDesc },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = if (isRoadPinned) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                            contentDescription = null,
                            tint = if (isRoadPinned) onSelected else onSelected.copy(alpha = 0.72f),
                            modifier = Modifier.size(13.dp),
                        )
                    }
                }
            } else {
                Row(
                    modifier = Modifier
                        .defaultMinSize(minWidth = 42.dp, minHeight = 32.dp)
                        .clip(shape)
                        .background(if (active) selectedFill else Color.Transparent)
                        .selectable(selected = active, role = Role.RadioButton) {
                            if (!active) {
                                haptic(Haptics.Event.Selection)
                                onSelect(value)
                            }
                        }
                        .padding(horizontal = 10.dp)
                        .semantics { contentDescription = name },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterHorizontally),
                ) {
                    Text(
                        text = label,
                        style = CCText.S14,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        color = if (active) onSelected else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (isRoad && isRoadPinned) {
                        Icon(
                            imageVector = Icons.Filled.PushPin,
                            contentDescription = null,
                            tint = if (active) onSelected else MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(12.dp),
                        )
                    }
                }
            }
        }
    }
}

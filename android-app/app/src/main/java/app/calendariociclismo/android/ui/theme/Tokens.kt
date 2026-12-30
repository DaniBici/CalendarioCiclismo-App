package app.calendariociclismo.android.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.material3.ColorScheme
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Escala visual común (espejo de css/app.css e iOS `AppTheme`).
 *
 * Dos radios: 4 dp para controles y etiquetas, 8 dp para superficies. Los
 * círculos usan `CircleShape` solo donde son círculos.
 */
object CCRadius {
    val Control = 4.dp
    val Surface = 8.dp
}

/**
 * Márgenes de página, comunes a Android, iOS (`AppTheme.Layout`) y la web
 * móvil: todas las barras superiores miden lo mismo, el primer elemento de
 * cada vista empieza a la misma altura bajo ellas y el contenido deja el
 * mismo margen lateral.
 */
object CCLayout {
    val TopBarHeight = 56.dp
    val PageTop = 8.dp
    val PageSide = 16.dp
}

/**
 * Escala tipográfica solo de pares (`--fs-1`, `--fs-3`..`--fs-7`): 12, 14, 16,
 * 20, 28 y 36 sp. Ningún texto fija otro tamaño.
 */
object CCText {
    val S12: TextStyle get() = CCTextStyles.s12
    val S14: TextStyle get() = CCTextStyles.s14
    val S16: TextStyle get() = CCTextStyles.s16
    val S20: TextStyle get() = CCTextStyles.s20
    val S28: TextStyle get() = CCTextStyles.s28
    val S36: TextStyle get() = CCTextStyles.s36
}

internal object CCTextStyles {
    val s12 = ccTextStyle(FontWeight.Normal, 12.sp, 16.sp)
    val s14 = ccTextStyle(FontWeight.Normal, 14.sp, 20.sp)
    val s16 = ccTextStyle(FontWeight.Normal, 16.sp, 22.sp)
    val s20 = ccTextStyle(FontWeight.Bold, 20.sp, 26.sp)
    val s28 = ccTextStyle(FontWeight.Bold, 28.sp, 34.sp)
    val s36 = ccTextStyle(FontWeight.Bold, 36.sp, 42.sp)
}

/**
 * Superficie neutra de etiquetas y estado único de pulsación: texto al 8 %
 * (`--badge-neutral-bg` y `--hover-bg` de la web).
 */
val neutralFill: Color
    @Composable @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)

/**
 * Texto e icono sobre el tinte de acento de segmentos, chips y pestañas
 * activas (`--accent-text` de la web): en claro, el azul oscuro que pasa
 * 4,5:1 sobre el tinte; en oscuro, el propio acento.
 */
val ColorScheme.accentText: Color
    get() = if (primary == CCColors.LightAccent) CCColors.LightAccentText else primary

/**
 * Relleno de acento suave unificado para todos los estados activos
 * (`--brand-soft` web / `AppTheme.brandSoft` iOS): lima al 12 % en oscuro,
 * azul al 10 % en claro.
 */
val ColorScheme.brandSoft: Color
    get() = if (primary == CCColors.LightAccent) CCColors.LightBrandSoft else CCColors.DarkBrandSoft

/**
 * Versión opaca de [brandSoft] sobre superficie de tarjeta (`#DFEBFC` claro /
 * `#3A4530` oscuro; espejo de `--brand-soft-solid` y `AppTheme.brandSoftSolid`).
 */
val ColorScheme.brandSoftSolid: Color
    get() = if (primary == CCColors.LightAccent) CCColors.LightBrandSoftSolid else CCColors.DarkBrandSoftSolid

/**
 * Superficie neutra tintada (`--bg-tint` web / `AppTheme.surfaceTint` iOS):
 * `#2E3036` en oscuro y `#F3F5F8` en claro.
 */
val ColorScheme.tintSurface: Color
    get() = if (primary == CCColors.LightAccent) CCColors.LightSurfaceTint else CCColors.DarkSurfaceTint

/**
 * Color de marca para el logotipo (`--brand`: `#1769E0` en claro, `#B7F34A` en oscuro).
 */
val ColorScheme.brandColor: Color
    get() = if (primary == CCColors.LightAccent) CCColors.LightBrand else CCColors.DarkBrand

/** Etiqueta neutra pulsada (`--badge-neutral-hover`). */
val neutralFillPressed: Color
    @Composable @ReadOnlyComposable
    get() = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.14f)

/**
 * Ancho de columna de texto (puesto, dorsal, tiempo) que crece con la escala
 * de fuente del sistema hasta [max] veces, para que las cifras no se corten.
 */
@Composable
@ReadOnlyComposable
fun Dp.scaledByFont(max: Float = 2.0f): Dp =
    this * LocalDensity.current.fontScale.coerceIn(1f, max)

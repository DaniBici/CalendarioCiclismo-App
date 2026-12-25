package app.calendariociclismo.android.ui.adaptive

import androidx.compose.material3.adaptive.collectFoldingFeaturesAsState
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfo
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass
import androidx.window.layout.FoldingFeature
import kotlin.math.max

enum class AdaptiveWidthClass { Compact, Medium, Expanded }

@Immutable
data class AdaptiveLayoutInfo(
    val widthClass: AdaptiveWidthClass,
    val heightIsCompact: Boolean,
    val verticalHingeWidth: Dp,
    val horizontalHingeHeight: Dp,
) {
    val supportsTwoPanes: Boolean
        get() = widthClass != AdaptiveWidthClass.Compact && !heightIsCompact

    val paneSpacing: Dp
        get() = max(16f, verticalHingeWidth.value + if (verticalHingeWidth > 0.dp) 12f else 0f).dp
}

@Composable
fun rememberAdaptiveLayoutInfo(): AdaptiveLayoutInfo {
    val adaptiveInfo = currentWindowAdaptiveInfo(supportLargeAndXLargeWidth = true)
    val windowSizeClass = adaptiveInfo.windowSizeClass
    val foldingFeatures by collectFoldingFeaturesAsState()
    val density = LocalDensity.current
    val verticalHinge = foldingFeatures.firstOrNull {
        it.isSeparating && it.orientation == FoldingFeature.Orientation.VERTICAL
    }
    val horizontalHinge = foldingFeatures.firstOrNull {
        it.isSeparating && it.orientation == FoldingFeature.Orientation.HORIZONTAL
    }
    return AdaptiveLayoutInfo(
        widthClass = when {
            windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND) ->
                AdaptiveWidthClass.Expanded
            windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND) ->
                AdaptiveWidthClass.Medium
            else -> AdaptiveWidthClass.Compact
        },
        heightIsCompact = !windowSizeClass.isHeightAtLeastBreakpoint(
            WindowSizeClass.HEIGHT_DP_MEDIUM_LOWER_BOUND,
        ),
        verticalHingeWidth = with(density) { (verticalHinge?.bounds?.width() ?: 0).toDp() },
        horizontalHingeHeight = with(density) { (horizontalHinge?.bounds?.height() ?: 0).toDp() },
    )
}

object AdaptiveLayoutPolicy {
    const val TWO_COLUMN_MIN_DP = 600
    const val DETAIL_MIN_DP = 840
    const val STARTLIST_CARD_MIN_DP = 290
    const val MAX_STARTLIST_COLUMNS = 3
    /** Ancho máximo del cintillo de destacadas: en tablet horizontal queda
     *  centrado en lugar de recorrer toda la ventana (iOS: `headerStripMaxWidth`). */
    const val HEADER_STRIP_MAX_DP = 640
    /** Ancho de ventana mínimo para tres columnas de vídeos: tres tarjetas de
     *  unos 280 dp, márgenes de 16 dp y dos separaciones de 12 dp (iOS:
     *  `videoThreeColumnThreshold`, medido sobre el contenido). */
    const val VIDEO_THREE_COLUMN_MIN_DP = 900
    /** Columna lateral de contexto junto a una clasificación (perfil y datos
     *  de la jornada; mapa y horarios de ciclocross): 280 dp y 320 dp desde
     *  1100 dp de contenedor, como `.res-layout--context` de la web (iOS:
     *  `contextColumnWidth`). */
    const val CONTEXT_COLUMN_DP = 280
    const val CONTEXT_COLUMN_WIDE_DP = 320
    const val CONTEXT_COLUMN_WIDE_MIN_DP = 1100

    fun contextColumnDp(containerWidthDp: Float): Int =
        if (containerWidthDp >= CONTEXT_COLUMN_WIDE_MIN_DP) CONTEXT_COLUMN_WIDE_DP else CONTEXT_COLUMN_DP

    /** Columna Equipo de las clasificaciones: con 600 dp de tabla, el equipo va
     *  a la derecha del corredor con el 36 % del ancho, como en la web; por
     *  debajo, null y va en una segunda línea (iOS: `teamColumnWidth`). */
    const val TEAM_COLUMN_MIN_DP = 600

    fun teamColumnDp(tableWidthDp: Float): Float? =
        if (tableWidthDp >= TEAM_COLUMN_MIN_DP) tableWidthDp * 0.36f else null

    data class Row<T>(val items: List<T>, val spansAllColumns: Boolean)

    fun feedColumns(containerWidthDp: Float, info: AdaptiveLayoutInfo): Int =
        if (info.supportsTwoPanes && containerWidthDp >= TWO_COLUMN_MIN_DP) 2 else 1

    /** Ancho mínimo del contenedor para Vídeos en lista y detalle: columna
     *  lateral de 320 dp y detalle de al menos 480 dp, como `VideosSplitView`
     *  en el iPad (ancho regular). Por debajo, una sola pantalla con la rejilla
     *  del feed. Resultados y Fichajes usan siempre la rejilla, como la web en
     *  tableta. */
    const val FEED_LIST_DETAIL_MIN_DP = 800
    /** Columna lateral de Vídeos: 320 dp y 360 dp desde 1100 dp
     *  de contenedor (iOS: mínimo 320 pt, ideal 360 pt). */
    const val FEED_SIDEBAR_DP = 320
    const val FEED_SIDEBAR_WIDE_DP = 360
    const val FEED_SIDEBAR_WIDE_MIN_DP = 1100
    /** Ancho máximo del detalle de Vídeos (iOS: `videoDetailWidth`). */
    const val VIDEO_DETAIL_MAX_DP = 760

    fun usesFeedListDetail(containerWidthDp: Float, info: AdaptiveLayoutInfo): Boolean =
        info.supportsTwoPanes && containerWidthDp >= FEED_LIST_DETAIL_MIN_DP

    fun feedSidebarDp(containerWidthDp: Float): Int =
        if (containerWidthDp >= FEED_SIDEBAR_WIDE_MIN_DP) FEED_SIDEBAR_WIDE_DP else FEED_SIDEBAR_DP

    /** Columnas de los vídeos de ciclocross: dos con el ancho de dos columnas de
     *  Hoy y tres en un contenedor apaisado con ancho para tres tarjetas
     *  (tablet en horizontal). En vertical, dos. */
    fun videoColumns(containerWidthDp: Float, isLandscape: Boolean, info: AdaptiveLayoutInfo): Int {
        if (feedColumns(containerWidthDp, info) < 2) return 1
        return if (isLandscape && containerWidthDp >= VIDEO_THREE_COLUMN_MIN_DP) 3 else 2
    }

    fun startlistColumns(containerWidthDp: Float, info: AdaptiveLayoutInfo, spacingDp: Float = 12f): Int {
        if (!info.supportsTwoPanes) return 1
        val fitted = ((containerWidthDp + spacingDp) / (STARTLIST_CARD_MIN_DP + spacingDp)).toInt()
        return fitted.coerceIn(1, MAX_STARTLIST_COLUMNS)
    }

    fun usesWideDetail(containerWidthDp: Float, info: AdaptiveLayoutInfo): Boolean =
        info.supportsTwoPanes && containerWidthDp >= DETAIL_MIN_DP

    /** Estética web de escritorio en tabletas en horizontal: en vertical, las
     *  fichas de Equipos y Corredores siguen la vista móvil (iOS:
     *  `usesLandscapeDesktopLayout`). */
    fun usesLandscapeDesktopLayout(
        containerWidthDp: Float,
        containerHeightDp: Float,
        info: AdaptiveLayoutInfo,
    ): Boolean = usesWideDetail(containerWidthDp, info) && containerWidthDp > containerHeightDp

    fun <T> rows(items: List<T>, columns: Int): List<Row<T>> {
        if (columns <= 1) return items.map { Row(listOf(it), true) }
        return items.chunked(columns).map { Row(it, false) }
    }
}

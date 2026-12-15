package app.calendariociclismo.android.ui.results

import app.calendariociclismo.android.ui.components.RiderNameText
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.RaceResultRelegation
import app.calendariociclismo.android.data.model.RaceUciStage
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.scaledByFont
import app.calendariociclismo.android.util.UciResultsLogic
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.CoroutineScope

// ── Relegaciones (docs/plans/relegaciones-clasificaciones.md) ──────────
//
// La clasificación oficial ya trae al corredor en su puesto final; la anotación
// de `race_result_relegations` solo añade el puesto con el que cruzó la meta.
// Se pinta una fila de aviso en el hueco que dejó y la marca «↓ 17.º» en su fila.

/** Relegación casada con una fila visible de la clasificación. */
internal data class RelegationMark(
    val id: String,
    val riderName: String,
    val fromRank: Int,
    val finalRank: Int,
)

/** Dónde van los avisos (índice de la fila visible que los sigue) y qué filas llevan marca. */
internal class RelegationLayout(
    val noticesBefore: Map<Int, List<RelegationMark>>,
    val markByRow: Map<Int, RelegationMark>,
)

/**
 * Casa las relegaciones de la carrera con la clasificación mostrada: misma
 * clasificación y etapa que la cabecera, corredor por `globalRiderId` y, si
 * falta, por dorsal. Solo cuenta si la fila ya está por debajo de `fromRank`
 * (la fuente aplicó la relegación). Con el filtro de equipos, el aviso solo
 * aparece si el relegado está entre las filas visibles, y se coloca antes de
 * la primera fila visible con puesto ≥ `fromRank`, sin contar al relegado, o
 * antes del relegado si esa fila va detrás de él.
 */
internal fun relegationLayout(
    relegations: List<RaceResultRelegation>,
    stage: RaceUciStage,
    all: List<UciResultsLogic.ResultRowVM>,
    visible: List<UciResultsLogic.ResultRowVM>,
): RelegationLayout? {
    if (relegations.isEmpty()) return null
    val matches = relegations
        .filter { it.classKind == stage.classKind && it.stageNumber == stage.stageNumber }
        .sortedBy { it.fromRank }
        .mapNotNull { rel ->
            val row = all.firstOrNull { !it.globalRiderId.isNullOrEmpty() && it.globalRiderId == rel.globalRiderId }
                ?: rel.bib?.trim()?.takeIf { it.isNotEmpty() }?.let { bib -> all.firstOrNull { it.bib?.trim() == bib } }
                ?: return@mapNotNull null
            val rank = row.rank ?: return@mapNotNull null
            if (rank <= rel.fromRank) return@mapNotNull null
            val rowIndex = visible.indexOfFirst { it === row }
            if (rowIndex < 0) return@mapNotNull null
            // Si esa fila queda por debajo del relegado (filtro de equipos), el
            // aviso va justo antes del relegado.
            val noticeIndex = visible.indexOfFirst { it !== row && (it.rank ?: -1) >= rel.fromRank }
                .takeIf { it in 0 until rowIndex } ?: rowIndex
            Triple(noticeIndex, rowIndex, RelegationMark(rel.id, row.riderName, rel.fromRank, rank))
        }
    if (matches.isEmpty()) return null
    return RelegationLayout(
        noticesBefore = matches.groupBy({ it.first }, { it.third }),
        markByRow = matches.associate { it.second to it.third },
    )
}

/**
 * Desplaza la lista de la pantalla de resultados hasta una fila de la tabla.
 * La tabla entera va en un solo `item` del `LazyColumn`, así que no hay
 * `scrollToItem` por fila: se mide la posición de la fila respecto a la lista
 * y se desplaza la diferencia para dejarla centrada bajo la cabecera fija.
 */
@Stable
internal class ResultsListScroller(private val listState: LazyListState) {
    var listCoordinates: LayoutCoordinates? = null
    var stickyHeaderHeightPx: Int = 0

    suspend fun center(target: LayoutCoordinates) {
        val list = listCoordinates?.takeIf { it.isAttached } ?: return
        if (!target.isAttached) return
        val targetCenter = list.localPositionOf(target, Offset.Zero).y + target.size.height / 2f
        val header = stickyHeaderHeightPx.toFloat().coerceAtMost(list.size.height / 2f)
        val desired = header + (list.size.height - header) / 2f
        listState.animateScrollBy(targetCenter - desired)
    }
}

/** Fila resaltada tras un salto: clave y opacidad (1 → 0 en el fundido). */
@Stable
internal class RelegationHighlight(private val scope: CoroutineScope) {
    var key by mutableStateOf<String?>(null)
        private set
    val alpha = Animatable(0f)
    private var job: Job? = null

    fun jump(scroller: ResultsListScroller?, target: LayoutCoordinates?, key: String) {
        job?.cancel()
        job = scope.launch {
            if (scroller != null && target != null) scroller.center(target)
            this@RelegationHighlight.key = key
            alpha.snapTo(1f)
            delay(900)
            alpha.animateTo(0f, tween(600))
            this@RelegationHighlight.key = null
        }
    }

    fun alphaFor(key: String): Float = if (this.key == key) alpha.value else 0f
}

internal fun relegationNoticeKey(id: String) = "notice:$id"
internal fun relegationRowKey(id: String) = "row:$id"

/** Los textos salen de `values-en`: el ordinal sigue al idioma de los recursos. */
@Composable
@ReadOnlyComposable
private fun resourcesInEnglish(): Boolean = LocalConfiguration.current.locales[0].language == "en"

/** Ordinal del puesto: «144.º» en castellano, «144th» en inglés. */
@Composable
@ReadOnlyComposable
internal fun relegationOrdinal(n: Int): String {
    if (!resourcesInEnglish()) return "$n.º"
    return "$n${englishOrdinalSuffix(n)}"
}

/** Puesto para la lectura accesible: «144» («el puesto 144») o «144th». */
@Composable
@ReadOnlyComposable
internal fun relegationA11yRank(n: Int): String =
    if (resourcesInEnglish()) "$n${englishOrdinalSuffix(n)}" else n.toString()

private fun englishOrdinalSuffix(n: Int): String {
    return when {
        n % 100 in 11..13 -> "th"
        n % 10 == 1 -> "st"
        n % 10 == 2 -> "nd"
        n % 10 == 3 -> "rd"
        else -> "th"
    }
}

/**
 * Fila de aviso entre dos filas: flecha roja en la columna # y «Nombre
 * relegado al 144.º». 24 dp visibles; el área táctil la amplía Compose hasta
 * 48 dp porque las filas vecinas no son pulsables.
 */
@Composable
internal fun RelegationNoticeRow(
    mark: RelegationMark,
    isFemale: Boolean,
    highlight: () -> Float,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val red = MaterialTheme.colorScheme.error
    val accent = MaterialTheme.colorScheme.primary
    val finalOrdinal = relegationOrdinal(mark.finalRank)
    val tail = stringResource(
        if (isFemale) R.string.results_relegated_to_female else R.string.results_relegated_to,
        finalOrdinal,
    )
    val a11y = stringResource(
        if (isFemale) R.string.results_relegation_notice_a11y_female else R.string.results_relegation_notice_a11y,
        mark.riderName,
        relegationA11yRank(mark.finalRank),
    )
    Row(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 24.dp)
            .drawBehind {
                drawRect(red.copy(alpha = 0.07f))
                val a = highlight()
                if (a > 0f) drawRect(accent.copy(alpha = 0.14f * a))
            }
            .clickable(role = Role.Button, onClick = onClick)
            .clearAndSetSemantics { contentDescription = a11y }
            .padding(horizontal = ResultsTableMetrics.HorizontalPadding),
        horizontalArrangement = Arrangement.spacedBy(ResultsTableMetrics.ColumnSpacing),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(ResultsTableMetrics.RankWidth.scaledByFont()), contentAlignment = Alignment.Center) {
            Icon(
                imageVector = Icons.Rounded.ArrowDownward,
                contentDescription = null,
                tint = red,
                modifier = Modifier.size(13.dp),
            )
        }
        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
            RiderNameText(
                mark.riderName,
                modifier = Modifier.weight(1f, fill = false),
                style = CCText.S12,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Text(
                " $tail",
                style = CCText.S12,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

/** Marca «↓ 17.º» del puesto con el que cruzó la meta, en rojo y negrita. */
@Composable
internal fun RelegationFromRank(fromRank: Int, modifier: Modifier = Modifier) {
    val red = MaterialTheme.colorScheme.error
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(1.dp),
    ) {
        Icon(
            imageVector = Icons.Rounded.ArrowDownward,
            contentDescription = null,
            tint = red,
            modifier = Modifier.size(11.dp),
        )
        Text(
            relegationOrdinal(fromRank),
            style = RelegationMarkStyle,
            fontWeight = FontWeight.Bold,
            color = red,
            maxLines = 1,
            softWrap = false,
        )
    }
}

private val RelegationMarkStyle
    get() = CCText.S12.copy(
        fontSize = 11.5.sp,
        lineHeight = 15.sp,
        fontFeatureSettings = "tnum",
    )

/** Estado de resaltado ligado al ámbito de la tabla. */
@Composable
internal fun rememberRelegationHighlight(scope: CoroutineScope): RelegationHighlight =
    remember(scope) { RelegationHighlight(scope) }

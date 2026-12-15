package app.calendariociclismo.android.ui.stage

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.res.ResourcesCompat
import androidx.navigation.NavHostController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.ElevationPoint
import app.calendariociclismo.android.data.model.ProfileSummit
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.ui.components.DetailTopBar
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.ui.theme.accentText
import app.calendariociclismo.android.util.GuideRow
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.ProfileSegment
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Ficha de puerto: perfil detallado del puerto (tramos de 1 km, o de 2 km si
 * mide más de 12 km, coloreados por su pendiente con el porcentaje dentro,
 * escala de altitud y regla de kilómetros), leyenda de las clases de
 * pendiente y seis cifras. Espejo de la ficha de la web
 * (js/stage/climb-sheet.js); decisiones en `docs/plans/perfiles-estetica-puertos.md`,
 * sección D.
 *
 * La pendiente se mide sobre el perfil de la jornada, nunca con un paso menor
 * que el tramo: no se inventa detalle que el dato no tiene.
 */

// ─── Lógica ──────────────────────────────────────────────────────────

/** Clase de pendiente: límite superior, colores en claro y oscuro y rótulos. */
internal class GradeClass(
    val limit: Double,
    val light: Color,
    val dark: Color,
    val es: String,
    val en: String,
)

/** Tramo de la ficha: de `a` a `b` km de carrera, con su pendiente y clase. */
internal class ClimbSection(val a: Double, val b: Double, val gradient: Double, val gradeClass: Int)

internal class ClimbStats(
    val lengthKm: Double,
    val footAlt: Double,
    val summitAlt: Double,
    val gain: Double,
    val averageGradient: Double,
    val maxGradient1km: Double,
    val sections: List<ClimbSection>,
    /** Longitud de los tramos completos: 1 o 2 km. */
    val unitKm: Double,
)

internal object ClimbSheetLogic {
    /** Clases de pendiente. Fuente única de límites y colores de la ficha. */
    val classes = listOf(
        GradeClass(3.0, Color(0xFFC5CFDC), Color(0xFF6B7585), "Menos del 3 %", "Under 3 %"),
        GradeClass(6.0, Color(0xFFF3C969), Color(0xFFD9A93A), "Del 3 al 6 %", "3 to 6 %"),
        GradeClass(9.0, Color(0xFFEC8B3B), Color(0xFFEC8B3B), "Del 6 al 9 %", "6 to 9 %"),
        GradeClass(12.0, Color(0xFFC9421A), Color(0xFFEF6A3C), "Del 9 al 12 %", "9 to 12 %"),
        GradeClass(Double.POSITIVE_INFINITY, Color(0xFF8A1C12), Color(0xFFFF8A6A), "Más del 12 %", "Over 12 %"),
    )

    /** Un resto final menor de este valor (km) se une al último tramo. */
    const val REST_MIN_KM = 0.3

    fun classOf(gradient: Double): Int = classes.indexOfFirst { gradient < it.limit }

    /**
     * Tramos del puerto: de 1 km (2 km en puertos de más de 12 km). El resto
     * final es un tramo propio y más estrecho; si mide menos de 0,3 km se une
     * al último tramo completo.
     */
    fun sectionLimits(footKm: Double, summitKm: Double): List<Pair<Double, Double>> {
        val unit = if (summitKm - footKm > 12) 2.0 else 1.0
        val limits = ArrayList<Pair<Double, Double>>()
        var from = footKm
        while (summitKm - from > 1e-6) {
            var to = min(summitKm, from + unit)
            if (summitKm - to < REST_MIN_KM && summitKm - to > 1e-6) to = summitKm
            limits += from to to
            from = to
        }
        return limits
    }

    fun stats(points: List<ElevationPoint>, footKm: Double, summitKm: Double): ClimbStats? {
        if (points.size < 2 || summitKm <= footKm) return null
        fun alt(km: Double) = ProfileSegment.interpolateAlt(points, km)
        val length = summitKm - footKm
        val footAlt = alt(footKm)
        val summitAlt = alt(summitKm)
        val limits = sectionLimits(footKm, summitKm)
        val sections = limits.map { (a, b) ->
            val g = (alt(b) - alt(a)) / ((b - a) * 1000) * 100
            ClimbSection(a, b, g, classOf(g))
        }
        // Máxima en 1 km: la mayor de las ventanas de 1 km (o del puerto entero si
        // mide menos) que empiezan cada 100 m, más la que acaba en la cima.
        val window = min(1.0, length)
        fun windowGradient(start: Double) = (alt(start + window) - alt(start)) / (window * 1000) * 100
        var maxGradient = windowGradient(summitKm - window)
        var start = footKm
        while (start + window <= summitKm + 1e-9) {
            maxGradient = max(maxGradient, windowGradient(start))
            start += 0.1
        }
        val average = (summitAlt - footAlt) / (length * 1000) * 100
        return ClimbStats(
            lengthKm = length, footAlt = footAlt, summitAlt = summitAlt, gain = summitAlt - footAlt,
            averageGradient = average, maxGradient1km = maxGradient, sections = sections,
            unitKm = if (length > 12) 2.0 else 1.0,
        )
    }
}

/**
 * Posición en `profileSummits` del puerto al que lleva una fila de Puntos
 * clave (la cima o su pie), o null si la fila no es de un puerto con pie.
 */
internal fun climbIndexForKeyRow(raceDay: RaceDay, row: GuideRow): Int? {
    val summits = raceDay.profileSummits.orEmpty()
    return when (row.type) {
        "summit" -> summits.indexOfFirst { it.km == row.km && it.hasFoot() }
        "climb_foot" -> summits.indexOfFirst { it.startKm == row.km && it.hasFoot() && (row.label == null || it.name == row.label) }
        else -> -1
    }.takeIf { it >= 0 }
}

/**
 * Puntos con los que se mide y se dibuja el puerto: la serie de 100 m del
 * `detail` (sin los puntos a partir de la cima y cerrada con la altitud exacta
 * de la cima) o, sin ella, los de la jornada. Igual que iOS.
 */
internal fun climbPoints(summit: ProfileSummit, profilePoints: List<ElevationPoint>): List<ElevationPoint> {
    val detail = summit.detail ?: return profilePoints
    val foot = summit.startKm ?: return profilePoints
    val end = summit.km ?: return profilePoints
    val series = detail.alts.mapIndexed { i, alt -> ElevationPoint(foot + i * detail.stepM / 1000.0, alt) }
        .filter { it.km < end - 1e-6 }
    val summitAlt = summit.altitude ?: ProfileSegment.interpolateAlt(profilePoints, end).toInt()
    return series + ElevationPoint(end, summitAlt)
}

private fun ProfileSummit.hasFoot(): Boolean {
    val end = km ?: return false
    val foot = startKm ?: return false
    return foot < end
}

// ─── Pantalla ────────────────────────────────────────────────────────

@Composable
fun ClimbScreen(rdId: String, index: Int, navController: NavHostController) {
    val app = rememberApp()
    var raceDay by remember { mutableStateOf<RaceDay?>(null) }
    var race by remember { mutableStateOf<Race?>(null) }
    var loading by remember { mutableStateOf(true) }

    LaunchedEffect(rdId) {
        val rd = app.database.raceDaysDao().getById(rdId)?.toModel()
        raceDay = rd
        race = rd?.raceId?.let { app.database.racesDao().getById(it)?.toModel() }
        loading = false
    }

    val summit = raceDay?.profileSummits?.getOrNull(index)?.takeIf { it.hasFoot() }
    val points = summit?.let { climbPoints(it, raceDay?.elevationProfile?.points.orEmpty()) }.orEmpty()
    val stats = summit?.let { ClimbSheetLogic.stats(points, it.startKm!!, it.km!!) }

    LaunchedEffect(raceDay, race) {
        val rd = raceDay ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "climb_detail",
            android.os.Bundle().apply {
                putString("race_day_id", rdId)
                putString("climb_name", summit?.name.orEmpty())
                race?.let { putString("race_name", it.name) }
            },
        )
    }

    Scaffold(
        topBar = {
            DetailTopBar(
                onBack = { navController.popBackStack() },
                title = summit?.name?.takeIf { it.isNotEmpty() } ?: stringResource(R.string.profile_climb_fallback),
                modifier = Modifier.statusBarsPadding(),
            )
        },
    ) { padding ->
        when {
            loading -> Box(Modifier.fillMaxSize().padding(padding), Alignment.Center) { CircularProgressIndicator() }
            summit == null || stats == null -> Box(Modifier.fillMaxSize().padding(padding), Alignment.Center) {
                Text(
                    text = stringResource(R.string.profile_unavailable),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            else -> ClimbSheetContent(
                summit = summit,
                points = points,
                stats = stats,
                themeName = ProfileThemes.name(race?.slug, raceDay?.slug),
                modifier = Modifier.padding(padding),
            )
        }
    }
}

/** Ancho del dibujo a partir del cual las cifras van en una sola fila. */
private const val SINGLE_ROW_MIN_WIDTH = 560f
private val MaxContentWidth = 720.dp

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ClimbSheetContent(
    summit: ProfileSummit,
    points: List<ElevationPoint>,
    stats: ClimbStats,
    themeName: String,
    modifier: Modifier = Modifier,
) {
    val english = LocaleHolder.shouldShowEnglishContent
    val scheme = MaterialTheme.colorScheme
    val dark = scheme.surface.luminance() < 0.5f
    val context = LocalContext.current
    val density = LocalDensity.current.density
    val paints = remember(context) {
        ProPaints(
            regular = ResourcesCompat.getFont(context, R.font.cronometro_sans_regular) ?: Typeface.DEFAULT,
            bold = ResourcesCompat.getFont(context, R.font.cronometro_sans_bold) ?: Typeface.DEFAULT_BOLD,
        )
    }
    val style = ProStyle(
        text = scheme.onSurface, muted = scheme.onSurfaceVariant, card = scheme.surface,
        border = scheme.outlineVariant, accentText = scheme.accentText,
        silhouette = scheme.surface, tone = scheme.surface, theme = ProfileThemes.colors(themeName),
    )
    val footKm = summit.startKm!!
    val summitKm = summit.km!!
    val categoryText = summit.honor?.takeIf { it.isNotBlank() } ?: categoryLabel(summit.category)
    // Cursor del perfil: km desde el pie del puerto, o null sin cursor.
    var cursor by remember(summit) { mutableStateOf<Double?>(null) }
    val name = summit.name?.takeIf { it.isNotEmpty() } ?: stringResource(R.string.profile_climb_fallback)

    BoxWithConstraints(modifier.fillMaxSize()) {
        val contentWidth = min(maxWidth.value, MaxContentWidth.value)
        // Las tarjetas ocupan el ancho útil menos el margen de pantalla; el
        // dibujo llega de borde a borde de su tarjeta, como el perfil normal.
        val drawingWidth = contentWidth - 24f
        val compact = drawingWidth < BREAKPOINT_COMPACT
        // En horizontal, con poco alto, el dibujo se acorta para que las cifras queden a la vista.
        val drawingHeight = if (compact) 250f else if (maxHeight.value < 480f) 220f else 290f
        // Márgenes del dibujo: la leyenda y las cifras se centran respecto al
        // dibujo, sin el eje de altitud de la izquierda ni el margen derecho.
        val ml = if (compact) 34f else 44f
        val mr = 16f
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                modifier = Modifier.widthIn(max = MaxContentWidth).fillMaxWidth().padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                // Categoría o nombre propio de la cima: una línea bajo la barra, fuera
                // de las tarjetas (igual que la web y iOS). Sin categoría, nada.
                if (!categoryText.isNullOrEmpty()) {
                    val honor = !summit.honor.isNullOrBlank()
                    Text(
                        text = categoryText,
                        style = CCText.S13,
                        fontWeight = if (honor) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (honor) scheme.accentText else scheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 4.dp),
                    )
                }
                // Perfil del puerto: tarjeta con cabecera, como el perfil de la jornada.
                StagePanel {
                    PanelHeader(
                        title = stringResource(R.string.stage_profile_title),
                        actions = {
                            // Lectura del cursor: km desde el pie, pendiente real y altitud.
                            cursor?.let { c ->
                                Text(
                                    text = cursorReading(c, footKm, stats, points, english),
                                    style = CCText.S13.copy(fontFeatureSettings = "tnum"),
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    modifier = Modifier.padding(end = 8.dp),
                                )
                            }
                        },
                    )
                    val description = climbDescription(name, stats, english)
                    val length = stats.lengthKm
                    Canvas(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 8.dp)
                            .height(drawingHeight.dp)
                            .climbCursorInput(length, density) { cursor = it }
                            .semantics {
                                contentDescription = description
                                // Slider de 100 m: el mismo valor que la lectura de la cabecera.
                                cursor?.let { c ->
                                    stateDescription = cursorReading(c, footKm, stats, points, english)
                                }
                                progressBarRangeInfo = ProgressBarRangeInfo((cursor ?: 0.0).toFloat(), 0f..length.toFloat(), 0)
                                setProgress { target -> cursor = target.toDouble().coerceIn(0.0, length); true }
                            },
                    ) {
                        drawClimbProfile(
                            width = size.width / density, height = size.height / density, density = density,
                            points = points, summit = summit, footKm = footKm, summitKm = summitKm, stats = stats,
                            dark = dark, style = style, paints = paints, english = english,
                            cursorKm = cursor,
                        )
                    }
                    FlowRow(
                        modifier = Modifier.fillMaxWidth().padding(start = ml.dp, end = mr.dp, top = 6.dp, bottom = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(14.dp, Alignment.CenterHorizontally),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        ClimbSheetLogic.classes.forEach { c ->
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Box(
                                    Modifier
                                        .size(width = 22.dp, height = 14.dp)
                                        .drawBehind { drawRect(if (dark) c.dark else c.light) },
                                )
                                Text(
                                    text = if (english) c.en else c.es,
                                    style = CCText.S12,
                                    color = scheme.onSurfaceVariant,
                                    maxLines = 1,
                                )
                            }
                        }
                    }
                }
                // Cifras del puerto: otra tarjeta. Seis columnas donde caben
                // y dos bloques de tres en pantallas estrechas.
                StagePanel {
                    PanelHeader(title = LocaleHolder.t("Datos del puerto", "Climb data"))
                    val figures = climbFigures(stats, summitKm, english)
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(start = ml.dp, end = mr.dp, top = 12.dp, bottom = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        if (drawingWidth >= SINGLE_ROW_MIN_WIDTH) {
                            FigureRow(figures)
                        } else {
                            FigureRow(figures.take(3))
                            FigureRow(figures.drop(3))
                        }
                    }
                }
            }
        }
    }
}

/**
 * Lectura del cursor: «km 5,2 | 9,8 % | 1.834 m». El porcentaje es el real en ese
 * punto, no el del tramo: la pendiente de una ventana de 200 m centrada en el
 * cursor y desplazada para no salirse del puerto en los extremos, sobre la
 * curva que se dibuja.
 */
private fun cursorReading(
    cursorKm: Double,
    footKm: Double,
    stats: ClimbStats,
    points: List<ElevationPoint>,
    english: Boolean,
): String {
    val race = footKm + cursorKm
    val window = min(0.2, stats.lengthKm)
    val from = min(max(cursorKm - window / 2, 0.0), stats.lengthKm - window)
    val gradient = (ProfileSegment.interpolateAlt(points, footKm + from + window) -
        ProfileSegment.interpolateAlt(points, footKm + from)) / (window * 1000) * 100
    val altitude = ProfileSegment.interpolateAlt(points, race)
    return "km ${ProLayout.fmt1(cursorKm, english)} | ${ProLayout.fmt1(gradient, english)} % | " +
        "${ProfileSegment.formatMeters(altitude, english)} m"
}

/**
 * Cursor del perfil del puerto: un toque o el arrastre horizontal lo mueven (el
 * desplazamiento vertical de la pantalla sigue funcionando) y el ratón lo sigue
 * al pasar. `onCursor` recibe el km desde el pie, o null al salir el ratón.
 */
private fun Modifier.climbCursorInput(lengthKm: Double, density: Float, onCursor: (Double?) -> Unit): Modifier =
    this.pointerInput(lengthKm, density) {
        fun kmAt(x: Float): Double {
            val width = size.width / density
            val ml = if (width < BREAKPOINT_COMPACT) 34f else 44f
            val plot = width - ml - 16f
            return (((x / density) - ml) / plot * lengthKm).coerceIn(0.0, lengthKm)
        }
        val slop = 6.dp.toPx()
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false)
            var dragging = false
            while (true) {
                val event = awaitPointerEvent()
                val change = event.changes.firstOrNull { it.id == down.id } ?: break
                if (!change.pressed) {
                    if (!dragging) onCursor(kmAt(down.position.x))
                    break
                }
                if (!dragging) {
                    if (change.isConsumed) break
                    val dx = change.position.x - down.position.x
                    val dy = change.position.y - down.position.y
                    if (abs(dx) > slop && abs(dx) > abs(dy)) dragging = true
                    else if (abs(dy) > slop) break
                }
                if (dragging) {
                    change.consume()
                    onCursor(kmAt(change.position.x))
                }
            }
        }
    }.pointerInput(lengthKm, density) {
        awaitPointerEventScope {
            while (true) {
                val event = awaitPointerEvent()
                val change = event.changes.firstOrNull() ?: continue
                if (change.type != PointerType.Mouse || change.pressed) continue
                val width = size.width / density
                val ml = if (width < BREAKPOINT_COMPACT) 34f else 44f
                when (event.type) {
                    PointerEventType.Enter, PointerEventType.Move ->
                        onCursor(((((change.position.x / density) - ml) / (width - ml - 16f)) * lengthKm).coerceIn(0.0, lengthKm))
                    PointerEventType.Exit -> onCursor(null)
                    else -> Unit
                }
            }
        }
    }

private fun categoryLabel(category: String?): String? = when (category) {
    null, "", "M" -> null
    "HC" -> LocaleHolder.t("Categoría especial", "Special category")
    else -> LocaleHolder.t("Categoría $category", "Category $category")
}

private fun climbDescription(name: String, s: ClimbStats, english: Boolean): String {
    val len = ProLayout.fmt1(s.lengthKm, english)
    val avg = ProLayout.fmt1(s.averageGradient, english)
    return if (english) "Climb profile of $name: $len km at $avg %, summit ${ProfileSegment.formatMeters(s.summitAlt, true)} m"
    else "Perfil del puerto $name: $len km al $avg %, cima a ${ProfileSegment.formatMeters(s.summitAlt, false)} m"
}

private fun climbFigures(s: ClimbStats, summitKm: Double, english: Boolean): List<Pair<String, String>> = listOf(
    LocaleHolder.t("Longitud", "Length") to "${ProLayout.fmt1(s.lengthKm, english)} km",
    LocaleHolder.t("Pendiente media", "Average gradient") to "${ProLayout.fmt1(s.averageGradient, english)} %",
    LocaleHolder.t("Desnivel", "Elevation gain") to "${ProfileSegment.formatMeters(s.gain, english)} m",
    LocaleHolder.t("Cima", "Summit") to "${ProfileSegment.formatMeters(s.summitAlt, english)} m",
    LocaleHolder.t("Máxima en 1 km", "Max over 1 km") to "${ProLayout.fmt1(s.maxGradient1km, english)} %",
    LocaleHolder.t("Km de carrera", "Race km") to ProLayout.fmt1(summitKm, english),
)

@Composable
private fun FigureRow(figures: List<Pair<String, String>>) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        figures.forEach { (label, value) ->
            Column(
                modifier = Modifier.weight(1f).clearAndSetSemantics { contentDescription = "$label: $value" },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = label,
                    style = CCText.S12,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                )
                Text(
                    text = value,
                    style = CCText.S16.copy(fontFeatureSettings = "tnum"),
                    fontWeight = FontWeight.SemiBold,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                )
            }
        }
    }
}

// ─── Dibujo del perfil del puerto ────────────────────────────────────

private fun DrawScope.drawClimbProfile(
    width: Float,
    height: Float,
    density: Float,
    points: List<ElevationPoint>,
    summit: ProfileSummit,
    footKm: Double,
    summitKm: Double,
    stats: ClimbStats,
    dark: Boolean,
    style: ProStyle,
    paints: ProPaints,
    english: Boolean,
    cursorKm: Double? = null,
) {
    val compact = width < BREAKPOINT_COMPACT
    val ml = if (compact) 34f else 44f
    val mr = 16f
    val mt = 20f
    val mb = 26f
    val pw = width - ml - mr
    val bl = height - mb
    val a0 = floor((stats.footAlt - 20) / 50) * 50
    val a1 = ceil((stats.summitAlt + 20) / 50) * 50
    val len = stats.lengthKm
    fun x(km: Double) = ml + ((km - footKm) / len * pw).toFloat()
    fun y(alt: Double) = (bl - (alt - a0) / (a1 - a0) * (bl - mt)).toFloat()
    fun alt(km: Double) = ProfileSegment.interpolateAlt(points, km)

    withTransform({ scale(density, density, Offset.Zero) }) {
        // Rejilla fina y escala de altitud.
        val range = a1 - a0
        val step = if (range > 700) 200.0 else if (range > 300) 100.0 else 50.0
        var a = ceil(a0 / step) * step
        while (a <= a1) {
            val gy = y(a)
            drawLine(style.border, Offset(ml, gy), Offset(width - mr, gy), strokeWidth = 1f)
            drawText(
                paints, ProfileSegment.formatMeters(a, english), ml - 6, gy + 3.5f, 10.5f, style.muted,
                bold = false, align = Paint.Align.RIGHT,
            )
            a += step
        }

        // Tramos coloreados por su pendiente, con el porcentaje dentro. Los que van
        // sobre el perfil se guardan para dibujarlos tras la curva.
        val overProfile = ArrayList<Triple<String, Offset, Float>>()
        for (s in stats.sections) {
            val c = ClimbSheetLogic.classes[s.gradeClass]
            val path = Path().apply {
                moveTo(x(s.a), y(alt(s.a)))
                for (p in points) if (p.km > s.a && p.km < s.b) lineTo(x(p.km), y(p.alt.toDouble()))
                lineTo(x(s.b), y(alt(s.b)))
                lineTo(x(s.b), bl); lineTo(x(s.a), bl); close()
            }
            drawPath(path, if (dark) c.dark else c.light)
            drawPath(path, style.card, style = Stroke(width = 1f))
            if (x(s.b) - x(s.a) >= 10f) {
                val partial = stats.sections.size > 1 && s === stats.sections.last() && (s.b - s.a) < stats.unitKm * 0.8
                val size = if (partial) (if (compact) 8f else 9f) else (if (compact) 9.5f else 11f)
                // Curva bajo el texto (ancho de unos 14 dp, tres puntos del tramo): el
                // porcentaje cabe dentro del tramo si entre la curva más baja y la
                // base sobra el alto de la letra más 14; si no, va sobre el perfil,
                // en tinta, y se dibuja tras la curva para que ningún tramo vecino
                // lo tape. Igual que iOS.
                val mid = (s.a + s.b) / 2
                val halfKm = 7f / pw * len
                val curveY = listOf(mid - halfKm, mid, mid + halfKm).map { y(alt(it.coerceIn(s.a, s.b))) }
                val text = "${floor(s.gradient + 0.5).toInt()}".replace('-', '−')
                // La letra se coloca por su línea base; el cuadro de texto baja ~0,2 de su cuerpo.
                if (bl - curveY.max() >= size + 14f) {
                    val ink = if (dark) (if (s.gradeClass == 0) Color.White else Color(0xFF111111))
                    else (if (s.gradeClass >= 3) Color.White else Color(0xFF1F1F1F))
                    drawText(paints, text, x(mid), bl - 8f - size * 0.2f, size, ink, bold = true, align = Paint.Align.CENTER)
                } else {
                    overProfile += Triple(text, Offset(x(mid), curveY.min() - 6f - size * 0.2f), size)
                }
            }
        }

        // Curva del puerto y línea base.
        val line = Path().apply {
            moveTo(x(footKm), y(alt(footKm)))
            for (p in points) if (p.km > footKm && p.km < summitKm) lineTo(x(p.km), y(p.alt.toDouble()))
            lineTo(x(summitKm), y(alt(summitKm)))
        }
        drawPath(line, style.text, style = Stroke(width = 1.5f, join = StrokeJoin.Round, cap = StrokeCap.Round))
        drawLine(style.text, Offset(ml, bl), Offset(width - mr, bl), strokeWidth = 1f)
        for ((text, at, size) in overProfile) {
            drawText(paints, text, at.x, at.y, size, style.text, bold = true, align = Paint.Align.CENTER)
        }

        // Regla de kilómetros del puerto: marca los límites de los tramos y la longitud exacta.
        val marks = listOf(0.0) + stats.sections.map { it.b - footKm }
        marks.forEachIndexed { i, km ->
            val last = i == marks.lastIndex
            val mx = x(footKm + km)
            drawLine(style.text, Offset(mx, bl), Offset(mx, bl + 5), strokeWidth = 1f)
            // Si la última marca intermedia queda a menos de 40 dp de la final, se omite.
            val nearEnd = !last && i == marks.size - 2 && (x(footKm + marks[i + 1]) - mx) < 40f
            if (nearEnd) return@forEachIndexed
            // Con un último tramo menor de medio tramo, no se rotula la longitud final;
            // en un puerto de un solo tramo se rotula siempre, como la web y iOS.
            if (last && marks.size > 2 && (km - marks[i - 1]) < 0.5 * stats.unitKm) return@forEachIndexed
            val label = when {
                last -> "${ProLayout.fmt1(km, english)} km"
                km == floor(km) -> "${km.toInt()}"
                else -> ProLayout.fmt1(km, english)
            }
            drawText(
                paints, label, mx, bl + 20, 10.5f, style.muted, bold = false,
                align = if (i == 0) Paint.Align.LEFT else if (last) Paint.Align.RIGHT else Paint.Align.CENTER,
            )
        }

        // Cursor: línea vertical discontinua y punto sobre la curva.
        cursorKm?.let { c ->
            val cx = x(footKm + c)
            drawLine(
                style.text, Offset(cx, mt), Offset(cx, bl), strokeWidth = 1.2f,
                pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(3f, 3f)),
            )
            val cy = y(alt(footKm + c))
            drawCircle(style.text, 4.5f, Offset(cx, cy))
            drawCircle(style.card, 4.5f, Offset(cx, cy), style = Stroke(width = 2f))
        }

        // Cima: el mismo marcador del perfil general.
        val cima = ProItem(
            kind = ProKind.CIMA, km = summitKm, cx = x(summitKm), cy = y(stats.summitAlt), alt = stats.summitAlt,
            name = summit.name.orEmpty(), category = summit.category?.takeIf { it.isNotEmpty() },
        )
        drawMarker(cima.cx, cima.cy, 9.5f, cima, style, paints)
    }
}

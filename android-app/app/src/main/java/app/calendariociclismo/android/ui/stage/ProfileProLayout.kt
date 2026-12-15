package app.calendariociclismo.android.ui.stage

import androidx.compose.ui.graphics.Path
import app.calendariociclismo.android.data.model.ElevationPoint
import app.calendariociclismo.android.data.model.ProfileSummit
import app.calendariociclismo.android.data.model.ProfileWaypoint
import app.calendariociclismo.android.util.ProfileSegment
import java.util.Locale
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Composición del perfil general con estética de gran vuelta: silueta sólida,
 * regla de kilómetros, palos y rótulos verticales. Función pura: depende solo
 * de los datos y del ancho, en unidades dp.
 *
 * Paridad con `js/stage/elevation-profile-pro.js` (`buildProfileProSVG`):
 * mismas constantes, mismo orden de colocación y mismas pruebas de colisión.
 * Diseño y decisiones: `docs/plans/perfiles-estetica-puertos.md` (secciones C,
 * F, G y H). Reglas:
 * - Sin pendientes en el perfil general, sin rejilla ni eje de altitud.
 * - Todos los iconos se dibujan siempre; cuando no cabe todo solo se recorta el
 *   texto, por capas de importancia (completo, nombre, solo icono).
 * - Los palos y marcadores no cruzan el texto de otro elemento; los elementos
 *   del mismo punto se apilan sin taparse.
 * - Sin texto por debajo de [BREAKPOINT_COMPACT] dp de ancho.
 */
internal const val BREAKPOINT_COMPACT = 520f

/** Textura: solo si el dibujo mide 150 dp de alto o más. */
internal const val TEXTURE_MIN_HEIGHT = 150f
internal const val TEXTURE_OPACITY = 0.08f

/** Punto de la curva dibujada, con la altitud suavizada. */
internal class ProPoint(val km: Double, val alt: Double)

/**
 * Altitud para dibujar: media de cada punto con los puntos a menos de
 * `halfWindowKm` (2 dp), con pesos en triángulo. No se remuestrea: un punto sin
 * vecinos en la ventana conserva su altitud. Misma regla que la web
 * (`displayPoints`). La lectura y las cifras usan los puntos originales.
 */
internal fun displayPoints(points: List<ElevationPoint>, halfWindowKm: Double): List<ProPoint> {
    if (!(halfWindowKm > 0)) return points.map { ProPoint(it.km, it.alt.toDouble()) }
    var lower = 0
    return points.map { p ->
        while (points[lower].km <= p.km - halfWindowKm) lower++
        var sum = 0.0
        var weights = 0.0
        var j = lower
        while (j < points.size && points[j].km < p.km + halfWindowKm) {
            val w = 1 - abs(points[j].km - p.km) / halfWindowKm
            sum += w * points[j].alt
            weights += w
            j++
        }
        ProPoint(p.km, if (weights > 0) sum / weights else p.alt.toDouble())
    }
}

internal fun interpolateOn(points: List<ProPoint>, km: Double): Double {
    if (km <= points.first().km) return points.first().alt
    val last = points.last()
    if (km >= last.km) return last.alt
    var lo = 0
    var hi = points.size - 1
    while (hi - lo > 1) { val m = (lo + hi) ushr 1; if (points[m].km <= km) lo = m else hi = m }
    val span = points[hi].km - points[lo].km
    val t = (km - points[lo].km) / (if (span == 0.0) 1.0 else span)
    return points[lo].alt + t * (points[hi].alt - points[lo].alt)
}

internal enum class ProKind { CIMA, SPRINT, BONUS, SPLIT, PAVE, STERRATO, TOWN }

/** Estadísticas de un puerto con pie, medidas sobre la curva del perfil. */
internal data class ClimbMeta(
    val startKm: Double,
    val endKm: Double,
    val lengthKm: Double,
    val avgGradient: Double,
    val gain: Int,
    val summitAlt: Int,
    val name: String?,
    val category: String?,
)

internal class ProItem(
    val kind: ProKind,
    val km: Double,
    val cx: Float,
    val cy: Float,
    val alt: Double,
    val name: String,
    val category: String? = null,
    val honor: String? = null,
    val featured: Boolean = false,
    val stats: ClimbMeta? = null,
    val points: Double = 0.0,
    val len: Double = 0.0,
    val stars: Int? = null,
    /** Posición en `profileSummits` de la jornada, solo en las cimas. */
    val summitIndex: Int? = null,
) {
    var importance = 0.0
}

internal data class ProRect(val x0: Float, val y0: Float, val x1: Float, val y1: Float, val text: Boolean = false)

/** Rótulo vertical junto a un palo: arranca en (`bx`, `base`) y sube. */
internal class ProLabel(
    val bx: Float,
    val base: Float,
    val honor: String?,
    val name: String,
    val detail: String?,
    val rect: ProRect,
)

/** Un marcador dibujado: el elemento y el centro vertical de su círculo. */
internal class ProMarker(val item: ProItem, val cy: Float)

/**
 * Grupo de elementos del mismo punto: un palo, el marcador del más importante
 * y, apilados encima, los demás.
 */
internal class ProAnnotation(
    val lead: ProItem,
    val poleTop: Float,
    val poleWidth: Float,
    val markerR: Float,
    val markers: List<ProMarker>,
    val label: ProLabel?,
)

internal class ProSector(val x: Float, val width: Float, val cobble: Boolean)

internal class ProLayout(
    val width: Float,
    val height: Float,
    val compact: Boolean,
    val ml: Float,
    val mr: Float,
    val mt: Float,
    val mb: Float,
    val pw: Float,
    val ph: Float,
    val bl: Float,
    val xMax: Double,
    val yMin: Double,
    val yMax: Double,
    val points: List<ProPoint>,
    val climbs: List<ClimbMeta>,
    val annotations: List<ProAnnotation>,
    val sectors: List<ProSector>,
    val sectorSummary: String?,
    val startName: String,
    val finishName: String,
) {
    private val yRange get() = yMax - yMin
    fun x(km: Double): Float = ml + (km / xMax * pw).toFloat()
    fun y(alt: Double): Float = (mt + ph - (alt - yMin) / yRange * ph).toFloat()
    fun altAt(km: Double): Double = interpolateOn(points, km)
    fun kmAt(xDp: Float): Double = ((xDp - ml) / pw * xMax).coerceIn(0.0, xMax)

    val startX get() = x(0.0)
    val startY get() = y(points.first().alt.toDouble())
    val finishX get() = x(xMax)
    val finishY get() = y(points.last().alt.toDouble())
    /** La bandera de meta ondea a la derecha del palo, en el margen; si no cabe (compacto), no se dibuja. */
    val showsFinishFlag get() = mr >= 20f

    private fun polyArea(a: Double, b: Double, path: Path) {
        path.moveTo(x(a), y(altAt(a)))
        for (p in points) if (p.km > a && p.km < b) path.lineTo(x(p.km), y(p.alt.toDouble()))
        path.lineTo(x(b), y(altAt(b)))
        path.lineTo(x(b), bl)
        path.lineTo(x(a), bl)
        path.close()
    }

    /** Silueta cerrada por la base. */
    val silhouettePath: Path by lazy {
        Path().apply {
            moveTo(x(points[0].km), y(points[0].alt.toDouble()))
            for (i in 1 until points.size) lineTo(x(points[i].km), y(points[i].alt.toDouble()))
            lineTo(x(xMax), bl)
            lineTo(ml, bl)
            close()
        }
    }

    /** Curva del perfil, sin cerrar. */
    val linePath: Path by lazy {
        Path().apply {
            moveTo(x(points[0].km), y(points[0].alt.toDouble()))
            for (i in 1 until points.size) lineTo(x(points[i].km), y(points[i].alt.toDouble()))
        }
    }

    /** Tramos de puerto (del pie a la cima), un tono más oscuros. */
    val climbTonePath: Path by lazy {
        Path().apply { for (c in climbs) polyArea(c.startKm, c.endKm, this) }
    }

    /** Líneas de eco: la curva repetida hacia abajo con opacidad decreciente. */
    val echoPaths: List<Path> by lazy {
        val step = max(9f, ph * 0.065f)
        (1..8).map { i ->
            Path().apply {
                moveTo(x(points[0].km), y(points[0].alt.toDouble()) + i * step)
                for (j in 1 until points.size) lineTo(x(points[j].km), y(points[j].alt.toDouble()) + i * step)
            }
        }
    }

    /** Elemento pulsable bajo (`xDp`, `yDp`): índice de la cima en `profileSummits`. */
    fun climbAt(xDp: Float, yDp: Float): Int? {
        var best: Int? = null
        var bestDistance = Float.MAX_VALUE
        fun offer(index: Int, cx: Float, cy: Float) {
            val d = abs(xDp - cx) + abs(yDp - cy)
            if (d < bestDistance) { bestDistance = d; best = index }
        }
        for (a in annotations) {
            for (m in a.markers) {
                val index = m.item.summitIndex ?: continue
                if (m.item.stats == null) continue
                val half = max(22f, a.markerR + 6f)
                if (abs(xDp - m.item.cx) <= half && abs(yDp - m.cy) <= half) offer(index, m.item.cx, m.cy)
            }
            val label = a.label
            val index = a.lead.summitIndex
            if (label != null && index != null && a.lead.stats != null) {
                val r = label.rect
                if (xDp in (r.x0 - 8f)..(r.x1 + 8f) && yDp in (r.y0 - 4f)..(r.y1 + 4f)) {
                    offer(index, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2)
                }
            }
        }
        return best
    }

    companion object {
        fun build(
            profile: app.calendariociclismo.android.data.model.ElevationProfile,
            summits: List<ProfileSummit>,
            waypoints: List<ProfileWaypoint>,
            width: Float,
            height: Float,
            startLocation: String,
            finishLocation: String,
            english: Boolean,
            measure: (text: String, bold: Boolean, size: Float) -> Float = ::estimateTextWidth,
        ): ProLayout? {
            val rawPts = profile.points
            if (rawPts.size < 2) return null
            val xMax = profile.distance.takeIf { it > 0 } ?: rawPts.last().km
            val compact = width < BREAKPOINT_COMPACT

            // Margen izquierdo para la escala de altitud.
            val ml = if (compact) 40f else 56f
            val mr = if (compact) 14f else 28f
            // Sin sectores de pavé o sterrato, las localidades van justo bajo los kilómetros.
            val hasSectors = waypoints.any { w ->
                val km = w.km
                km != null && (w.type == "cobblestone" || w.type == "sterrato") && km >= 0 && km <= xMax
            }
            val mb = if (compact) 46f else if (hasSectors) 76f else 56f
            val mt = if (compact) 22f else min(150f, max(80f, height * 0.36f)).roundToInt().toFloat()
            val pw = width - ml - mr
            val ph = height - mt - mb
            val bl = mt + ph

            val amin = rawPts.minOf { it.alt }.toDouble()
            val amax = rawPts.maxOf { it.alt }.toDouble()
            val span = max(1.0, amax - amin)
            // Escala de altitud: base 150 m bajo el mínimo y suelo de 1100 m para
            // comparar etapas de montaña entre sí; un recorrido de poco relieve
            // lo reduce (cuatro veces su altitud máxima, entre 100 y 1100 m).
            val minElevation = (profile.minElevation ?: amin.toInt()).toDouble()
            val maxElevation = (profile.maxElevation ?: amax.toInt()).toDouble()
            val yMin = max(0.0, minElevation - 150)
            val yFloor = min(1100.0, max(100.0, ceil(maxElevation * 4 / 100) * 100))
            val yMax = max(yFloor, maxElevation + min(200.0, yFloor * 0.2))
            val yRange = yMax - yMin
            val pts = displayPoints(rawPts, 2 * xMax / max(1f, pw))

            fun x(km: Double) = ml + (km / xMax * pw).toFloat()
            fun y(alt: Double) = (mt + ph - (alt - yMin) / yRange * ph).toFloat()
            fun alt(km: Double) = interpolateOn(pts, km)
            fun rawAlt(km: Double) = ProfileSegment.interpolateAlt(rawPts, km)

            // ── Puertos con pie: estadísticas y zonas ──
            val climbs = ArrayList<ClimbMeta>()
            for (s in summits) {
                val km = s.km ?: continue
                val foot = s.startKm ?: continue
                if (foot >= km) continue
                val a = max(0.0, foot)
                val b = min(km, xMax)
                if (b - a < 0.05) continue
                val startAlt = rawAlt(a)
                val summitAlt = rawAlt(b)
                val len = b - a
                climbs += ClimbMeta(
                    startKm = a,
                    endKm = b,
                    lengthKm = (len * 10).roundHalfUp() / 10,
                    avgGradient = ((summitAlt - startAlt) / (len * 1000) * 1000).roundHalfUp() / 10,
                    gain = (summitAlt - startAlt).roundHalfUp().toInt(),
                    summitAlt = summitAlt.roundHalfUp().toInt(),
                    name = s.name?.takeIf { it.isNotEmpty() },
                    category = s.category?.takeIf { it.isNotEmpty() },
                )
            }

            // ── Elementos anotados ──
            val items = ArrayList<ProItem>()
            summits.forEachIndexed { index, u ->
                val km = u.km ?: return@forEachIndexed
                if (km < 0) return@forEachIndexed
                val k = min(km, xMax)
                val name = u.name?.takeIf { it.isNotEmpty() }
                val meta = climbs.firstOrNull { it.endKm == k && it.name == name }
                val honor = u.honor?.takeIf { it.isNotBlank() }
                items += ProItem(
                    kind = ProKind.CIMA, km = k, cx = x(k), cy = y(alt(k)), alt = rawAlt(k),
                    name = name ?: "", category = u.category?.takeIf { it.isNotEmpty() },
                    honor = honor, featured = u.isFeatured, stats = meta,
                    points = meta?.let { it.lengthKm * it.avgGradient * it.avgGradient } ?: 0.0,
                    summitIndex = index,
                )
            }
            for (w in waypoints) {
                val km = w.km ?: continue
                if (km < 0 || km > xMax) continue
                val name = w.name ?: ""
                val kind = when (w.type) {
                    "intermediate_sprint" -> ProKind.SPRINT
                    "bonus_sprint" -> ProKind.BONUS
                    "intermediate_split" -> ProKind.SPLIT
                    "cobblestone" -> ProKind.PAVE
                    "sterrato" -> ProKind.STERRATO
                    "town" -> ProKind.TOWN
                    else -> continue
                }
                items += ProItem(
                    kind = kind, km = km, cx = x(km), cy = y(alt(km)), alt = alt(km), name = name,
                    len = if (kind == ProKind.PAVE || kind == ProKind.STERRATO) w.lengthKm ?: 0.0 else 0.0,
                    stars = if (kind == ProKind.PAVE || kind == ProKind.STERRATO) w.stars else null,
                )
            }

            for (it in items) it.importance = importance(it, xMax, amin, span)

            // Elementos del mismo punto: se apilan.
            class Group(val cx: Float, val items: MutableList<ProItem>) { var importance = 0.0 }
            val groups = ArrayList<Group>()
            for (it in items.sortedWith(compareBy<ProItem> { it.cx }.thenByDescending { it.importance })) {
                val g = groups.lastOrNull()
                if (g != null && abs(it.cx - g.cx) < 4 && it.kind != ProKind.TOWN && g.items[0].kind != ProKind.TOWN) g.items += it
                else groups += Group(it.cx, mutableListOf(it))
            }
            for (g in groups) {
                g.items.sortByDescending { it.importance }
                g.importance = g.items[0].importance
            }
            val order = groups.sortedWith(compareByDescending<Group> { it.importance }.thenBy { it.cx })

            val total = items.size
            val dense = total > 30
            val kFull = if (compact) 0 else floor(pw / (if (dense) 140f else 70f)).toInt()
            val kName = if (compact) 0 else floor(pw / (if (dense) 90f else 40f)).toInt()
            val r0 = if (compact) 7f else 9f
            val fs = 12f
            val top = 8f

            fun curveMinY(x0: Float, x1: Float): Float {
                var m = bl
                for (p in pts) {
                    val px = x(p.km)
                    if (px in x0..x1) m = min(m, y(p.alt.toDouble()))
                }
                fun edge(px: Float) = y(alt(((px - ml) / pw * xMax).coerceIn(0.0, xMax)))
                return min(m, min(edge(x0), edge(x1)))
            }

            val fx = x(xMax)
            val fy = y(pts.last().alt.toDouble())
            val sx = x(0.0)
            val sy = y(pts.first().alt.toDouble())
            val busy = ArrayList<ProRect>()
            if (mr >= 20f) busy += ProRect(fx + 1, fy - 26, fx + 20, fy + 1)
            busy += ProRect(sx - 2, sy - 24, sx + 14, sy + 1)
            fun overlaps(r: ProRect, o: ProRect) =
                r.x0 < o.x1 + 1.5f && r.x1 > o.x0 - 1.5f && r.y0 < o.y1 + 1.5f && r.y1 > o.y0 - 1.5f
            fun hit(r: ProRect) = busy.any { overlaps(r, it) }
            fun weight(r: ProRect) = busy.sumOf { o -> if (overlaps(r, o)) (if (o.text) 10 else 1).toInt() else 0 }

            val annotations = ArrayList<ProAnnotation>()
            for ((rank, g) in order.withIndex()) {
                val lead = g.items[0]
                val extra = g.items.drop(1)
                val isTown = lead.kind == ProKind.TOWN
                val level = if (rank < kFull) 0 else if (rank < kName) 1 else 2
                val levels = when (level) { 0 -> listOf(0, 1); 1 -> listOf(1); else -> emptyList() }

                // 1. Con rótulo vertical a un lado del palo.
                var placed = false
                if (!compact) for (nivel in levels) {
                    val (l1, l2) = labelTexts(lead, nivel, english)
                    if (l1.isEmpty()) continue
                    // El nombre propio (`honor`) nunca sustituye al nombre: va después, y solo
                    // en el rótulo completo y si cabe entero. Anchos medidos con la letra real.
                    val honorTxt = if (nivel == 0) lead.honor ?: "" else ""
                    val w0 = if (honorTxt.isNotEmpty()) measure(honorTxt, true, 12f) else 0f
                    val w1 = measure(l1, true, 12f)
                    val w2 = if (l2.isNotEmpty()) measure(l2, false, 10.5f) else 0f
                    val need = w1 + (if (l2.isNotEmpty()) 8 + w2 else 0f)
                    val needWithHonor = need + (if (honorTxt.isNotEmpty()) 8 + w0 else 0f)
                    val sides = listOf(true, false) // la derecha de la meta es de la bandera
                    for (left in sides) {
                        val x0 = if (left) lead.cx - fs - 5 else lead.cx + 3
                        val x1 = if (left) lead.cx - 2 else lead.cx + fs + 6
                        val base = min(lead.cy, curveMinY(x0, x1)) - 6
                        val hStack = extra.size * (2 * r0 + 3)
                        val free = base - top - 2 * r0 - 8 - hStack
                        if (need > free && nivel == 0) continue
                        val len = min(needWithHonor, free)
                        if (len < 40) continue
                        val topM = base - len - r0 - 4
                        val rText = ProRect(x0, base - len, x1, base + 2, text = true)
                        val rPole = ProRect(lead.cx - 1.2f, topM - hStack, lead.cx + 1.2f, lead.cy)
                        val rMark = ProRect(lead.cx - r0, topM - r0 - hStack, lead.cx + r0, topM + r0)
                        if (hit(rText) || hit(rPole) || hit(rMark)) continue
                        busy += rText; busy += rPole; busy += rMark
                        val bx = if (left) lead.cx - 5 else lead.cx + 5 + fs * 0.75f
                        // El nombre solo se recorta si no cabe.
                        var name = l1
                        while (name.length > 3 && measure(name, true, 12f) > len) {
                            name = name.dropLast(if (name.endsWith("…")) 2 else 1).trimEnd() + "…"
                        }
                        val nameW = measure(name, true, 12f)
                        val showHonor = honorTxt.isNotEmpty() && nameW + 8 + w0 <= len
                        val detail = l2.takeIf {
                            it.isNotEmpty() && nameW + (if (showHonor) 8 + w0 else 0f) + 8 + w2 <= len
                        }
                        val step = 2 * r0 + 3
                        val markers = if (isTown) emptyList() else buildList {
                            add(ProMarker(lead, topM))
                            extra.forEachIndexed { j, q -> add(ProMarker(q, topM - (j + 1) * step)) }
                        }
                        annotations += ProAnnotation(
                            lead = lead, poleTop = topM - hStack, poleWidth = 1.2f, markerR = r0, markers = markers,
                            label = ProLabel(bx, base, honorTxt.takeIf { showHonor }, name, detail, rText),
                        )
                        placed = true
                        break
                    }
                    if (placed) break
                }
                if (placed) continue
                if (isTown) continue // las localidades solo se muestran con texto

                // 2. Solo icono: siempre se dibuja. Palo corto, apilado y tamaño según densidad.
                val r = max(if (compact) 4.5f else 6f, min(r0, pw / max(1, total) * 0.62f))
                val step = 2 * r + 3
                val hStack = extra.size * step
                var best: Triple<Float, ProRect, ProRect>? = null
                var bestWeight = Int.MAX_VALUE
                for (n in 0 until 8) {
                    val yb = lead.cy - 10 - r - n * step
                    if (yb - r - hStack < top) break
                    val rPole = ProRect(lead.cx - 1.2f, yb - hStack, lead.cx + 1.2f, lead.cy)
                    val rMark = ProRect(lead.cx - r, yb - r - hStack, lead.cx + r, yb + r)
                    val w = weight(rPole) * 3 + weight(rMark)
                    if (w < bestWeight) { bestWeight = w; best = Triple(yb, rPole, rMark) }
                    if (w == 0) break
                }
                if (best == null) {
                    val yb = lead.cy - 10 - r
                    best = Triple(
                        yb,
                        ProRect(lead.cx - 1.2f, yb - hStack, lead.cx + 1.2f, lead.cy),
                        ProRect(lead.cx - r, yb - r - hStack, lead.cx + r, yb + r),
                    )
                }
                busy += best.second; busy += best.third
                val yb = best.first
                annotations += ProAnnotation(
                    lead = lead, poleTop = yb - hStack, poleWidth = 1f, markerR = r,
                    markers = buildList {
                        add(ProMarker(lead, yb))
                        extra.forEachIndexed { j, q -> add(ProMarker(q, yb - (j + 1) * step)) }
                    },
                    label = null,
                )
            }

            // ── Sectores de pavé y sterrato: banda bajo la regla. En compacto no
            // se dibuja: quedaría suelta bajo los rótulos de km y los iconos ya
            // marcan cada sector. ──
            val sectors = ArrayList<ProSector>()
            for (w in waypoints) {
                if (compact) break
                val km = w.km ?: continue
                if ((w.type != "cobblestone" && w.type != "sterrato") || km < 0 || km > xMax) continue
                val len = w.lengthKm?.takeIf { it > 0 } ?: 0.4
                sectors += ProSector(x(km), max(2f, (len / xMax * pw).toFloat()), w.type == "cobblestone")
            }
            val cobbles = waypoints.filter { it.type == "cobblestone" && it.km != null && it.km >= 0 && it.km <= xMax }
            val summary = if (cobbles.size >= 8 && !compact) {
                val km = cobbles.sumOf { it.lengthKm ?: 0.0 }
                val kmText = if (km > 0) ", ${fmt1(km, english)} km" else ""
                if (english) "${cobbles.size} cobbled sectors$kmText" else "${cobbles.size} sectores de pavé$kmText"
            } else null

            return ProLayout(
                width, height, compact, ml, mr, mt, mb, pw, ph, bl, xMax, yMin, yMax, pts, climbs,
                annotations, sectors, summary,
                startName = if (compact) "" else startLocation,
                finishName = if (compact) "" else finishLocation,
            )
        }

        /** Estimación del ancho de un texto (6,9 por carácter en negrita de 12), sin motor de texto. */
        fun estimateTextWidth(text: String, bold: Boolean, size: Float): Float =
            text.length * (if (bold) 6.9f else 6.0f) * size / (if (bold) 12f else 10.5f)

        private fun Double.roundHalfUp(): Double = floor(this + 0.5)

        fun fmt1(value: Double, english: Boolean): String {
            val text = String.format(Locale.US, "%.1f", (value * 10).roundHalfUp() / 10)
            return if (english) text else text.replace('.', ',')
        }

        /** Importancia de un elemento: decide quién conserva texto, nunca quién conserva icono. */
        private fun importance(it: ProItem, xMax: Double, amin: Double, span: Double): Double {
            when (it.kind) {
                ProKind.CIMA -> {
                    var v = when (it.category) { "HC" -> 100.0; "1" -> 80.0; "2" -> 62.0; "3" -> 48.0; "4" -> 38.0; else -> 20.0 }
                    if (it.featured) v += 80      // `featured` (y `honor`, que lo implica): titular editorial
                    else if (it.honor != null) v += 60
                    v += min(30.0, it.points / 20)
                    if (it.km >= xMax - 25) v += 25
                    if (it.km >= xMax - 3) v += 15
                    return v + (it.alt - amin) / span * 15
                }
                ProKind.SPRINT -> return 45.0
                ProKind.BONUS -> return 35.0
                ProKind.SPLIT -> return 40.0
                ProKind.TOWN -> return 5.0
                ProKind.PAVE, ProKind.STERRATO -> {
                    var v = 18 + min(20.0, it.len * 5)
                    if (it.km >= xMax - 40) v += 20
                    it.stars?.let { s -> v += s * 8 }
                    return v
                }
            }
        }

        /** Texto del rótulo por capa: 0 completo (nombre, altitud, longitud y pendiente), 1 solo nombre. */
        private fun labelTexts(it: ProItem, nivel: Int, english: Boolean): Pair<String, String> {
            if (it.kind != ProKind.CIMA) return it.name to ""
            if (nivel == 1 || it.name.isEmpty()) return it.name to ""
            val st = it.stats
            val alt = "${ProfileSegment.formatMeters(it.alt, english)} m"
            val detail = if (st != null) {
                "$alt, ${fmt1(st.lengthKm, english)} km ${if (english) "at" else "al"} ${fmt1(st.avgGradient, english)} %"
            } else alt
            return it.name to detail
        }
    }
}

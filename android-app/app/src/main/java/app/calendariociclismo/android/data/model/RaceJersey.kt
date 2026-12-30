package app.calendariociclismo.android.data.model

import app.calendariociclismo.android.util.LocaleHolder
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import java.util.Locale

// Maillots junto al nombre del corredor: líder de una clasificación de la
// vuelta o campeón mundial, continental o nacional vigente. El cálculo vive en
// la base (RPC race_jerseys); la app solo lo pinta. Espejo de js/jerseys.js.
// Reglas: docs/plans/maillots-campeones-lideres.md.

/** Fila de `race_jerseys`: un corredor en una tabla (stageRef) o, con stageRef nulo, en Inscritos. */
@Serializable
data class RaceJerseyRow(
    val stageRef: String? = null,
    val globalRiderId: String,
    /** "leader" (classKind + colorHex) o "champion" (designKey). */
    val jerseyKind: String,
    val classKind: String? = null,
    val designKey: String? = null,
    val colorHex: String? = null,
    /** Estado tras la última etapa: «Ganador» en lugar de «Líder» (salvo jóvenes). */
    val isFinal: Boolean = false,
    /** El líder ya viste otro maillot y este pasa al siguiente: lo porta sin ser el líder. La base envía null en el resto. */
    val isReassigned: Boolean? = null,
    /** Inscritos con la carrera terminada: maillots de las demás clasificaciones ganadas. */
    val extraLeaders: List<RaceJerseyExtra>? = null,
)

/** Maillot adicional de una fila de Inscritos con la carrera terminada. */
@Serializable
data class RaceJerseyExtra(
    val classKind: String? = null,
    val designKey: String? = null,
    val colorHex: String? = null,
)

/** Fila de `champion_jersey_designs`; `spec` se lee con [JerseySpec.parse]. */
@Serializable
data class ChampionJerseyDesign(
    val key: String,
    val spec: JsonElement? = null,
)

data class JerseyBand(
    val vertical: Boolean,
    val from: Float,
    val to: Float,
    val color: String,
    val fullWidth: Boolean,
)

/** Forma suelta en fracciones del cuerpo: esquina (rect) o centro (ellipse). */
data class JerseyShapeSpec(
    val ellipse: Boolean,
    val x: Float,
    val y: Float,
    val w: Float,
    val h: Float,
    val color: String,
)

/**
 * Capa trazada del modelo real: polígonos (x1, y1, x2, y2…) en unidades de la
 * silueta, pintados con la regla par-impar. Clase normal (igualdad por
 * identidad) para que el dibujo pueda guardar su trazado ya construido.
 */
class JerseyLayer(val fill: String, val polys: List<FloatArray>)

/** Diseño de maillot de campeón: fondo, mangas, franjas, formas, capas trazadas y puños. */
data class JerseySpec(
    val base: String?,
    val sleeves: String?,
    val bands: List<JerseyBand>,
    val cuffs: List<String>,
    val shapes: List<JerseyShapeSpec> = emptyList(),
    val layers: List<JerseyLayer> = emptyList(),
) {
    companion object {
        /**
         * Maillot de líder con lunares (designKey «leader:<clase>:dots»): blanco
         * con lunares de su color en filas alternas, con las medidas de dotsSpec
         * (js/jerseys.js) y de iOS.
         */
        fun dots(fill: String): JerseySpec = dotsCache.getOrPut(fill) { buildDots(fill) }

        // Una instancia por color: el dibujo guarda sus trazados por capa.
        private val dotsCache = java.util.concurrent.ConcurrentHashMap<String, JerseySpec>()

        private fun buildDots(fill: String): JerseySpec {
            val r = 1f; val dx = 3.6f; val dy = 3.1f; val x0 = 0.6f; val sides = 16
            val polys = mutableListOf<FloatArray>()
            var row = 0
            var y = 1.8f
            while (y < 18 + r) {
                var x = x0 + if (row % 2 == 1) dx / 2 else 0f
                while (x < 18 + r) {
                    val p = FloatArray(sides * 2)
                    for (k in 0 until sides) {
                        val a = 2 * Math.PI * k / sides
                        p[2 * k] = x + r * kotlin.math.cos(a).toFloat()
                        p[2 * k + 1] = y + r * kotlin.math.sin(a).toFloat()
                    }
                    polys += p
                    x += dx
                }
                y += dy
                row++
            }
            return JerseySpec("#FFFFFF", "#FFFFFF", emptyList(), emptyList(), layers = listOf(JerseyLayer(fill, polys)))
        }

        /**
         * Maillot de líder con rayas horizontales (designKey «leader:<clase>:stripes»):
         * blanco con dos rayas horizontales de su color en el cuerpo y mangas
         * blancas, como los de la Volta a Catalunya. Mismas medidas que stripesSpec
         * (js/jerseys.js) y de iOS.
         */
        fun stripes(fill: String): JerseySpec = stripesCache.getOrPut(fill) {
            val bands = listOf(0.26f to 0.43f, 0.57f to 0.74f).map { (from, to) ->
                JerseyBand(vertical = false, from = from, to = to, color = fill, fullWidth = false)
            }
            JerseySpec("#FFFFFF", "#FFFFFF", bands, emptyList())
        }

        private val stripesCache = java.util.concurrent.ConcurrentHashMap<String, JerseySpec>()

        private fun JsonElement?.string(): String? = (this as? JsonPrimitive)?.takeIf { it.isString }?.content

        fun parse(element: JsonElement?): JerseySpec? {
            val obj = element as? JsonObject ?: return null
            val bands = (obj["bands"] as? JsonArray).orEmpty().mapNotNull { item ->
                val band = item as? JsonObject ?: return@mapNotNull null
                val from = ((band["from"] as? JsonPrimitive)?.doubleOrNull ?: 0.0).coerceIn(0.0, 1.0)
                val to = ((band["to"] as? JsonPrimitive)?.doubleOrNull ?: 0.0).coerceIn(from, 1.0)
                JerseyBand(
                    vertical = band["dir"].string() == "v",
                    from = from.toFloat(),
                    to = to.toFloat(),
                    color = band["color"].string().orEmpty(),
                    fullWidth = band["region"].string() == "all",
                )
            }.take(8)
            val cuffs = (obj["cuffs"] as? JsonArray).orEmpty().mapNotNull { it.string() }.take(5)
            fun JsonObject.unit(key: String): Float =
                ((this[key] as? JsonPrimitive)?.doubleOrNull ?: 0.0).coerceIn(0.0, 1.0).toFloat()
            val shapes = (obj["shapes"] as? JsonArray).orEmpty().mapNotNull { item ->
                val shape = item as? JsonObject ?: return@mapNotNull null
                JerseyShapeSpec(
                    ellipse = shape["type"].string() == "ellipse",
                    x = shape.unit("x"), y = shape.unit("y"), w = shape.unit("w"), h = shape.unit("h"),
                    color = shape["color"].string().orEmpty(),
                )
            }.take(8)
            val layers = (obj["layers"] as? JsonArray).orEmpty().mapNotNull { item ->
                val layer = item as? JsonObject ?: return@mapNotNull null
                val polys = (layer["polys"] as? JsonArray).orEmpty().mapNotNull { poly ->
                    val values = (poly as? JsonArray)?.map { ((it as? JsonPrimitive)?.doubleOrNull ?: 0.0).toFloat() }
                    values?.takeIf { it.size >= 6 }?.toFloatArray()
                }
                JerseyLayer(layer["fill"].string().orEmpty(), polys)
            }.take(24)
            return JerseySpec(obj["base"].string(), obj["sleeves"].string(), bands, cuffs, shapes, layers)
        }
    }
}

/** Relleno del dibujo común. */
sealed interface JerseyFill {
    data class Solid(val hex: String) : JerseyFill
    data class Design(val spec: JerseySpec) : JerseyFill
    /** Campeón nacional sin diseño documentado: bandera del país (ISO-2 en minúsculas). */
    data class Flag(val code: String) : JerseyFill
}

/** Maillot listo para pintar, con su texto accesible. */
data class JerseyMark(val fill: JerseyFill, val label: String, val extras: List<JerseyMark> = emptyList()) {
    /** El maillot y sus adicionales, en orden (uno por clasificación ganada). */
    val all: List<JerseyMark> get() = listOf(copy(extras = emptyList())) + extras
}

/** Maillots de una carrera por tabla ("" = Inscritos) y corredor. */
class RaceJerseys(
    rows: List<RaceJerseyRow> = emptyList(),
    designs: List<ChampionJerseyDesign> = emptyList(),
    private val gender: String? = null,
    /** Rótulos propios de la carrera (race_classifications.labelEs/En) por classKind. */
    private val classLabels: Map<String, String> = emptyMap(),
) {
    private val byStage: Map<String, Map<String, RaceJerseyRow>> =
        rows.groupBy { it.stageRef.orEmpty() }.mapValues { (_, list) -> list.associateBy { it.globalRiderId } }
    private val specs: Map<String, JerseySpec> =
        designs.mapNotNull { d -> JerseySpec.parse(d.spec)?.let { d.key to it } }.toMap()

    /** Maillots de la tabla `stageRef` ("" = Inscritos) por globalRiderId. */
    fun marks(stageRef: String): Map<String, JerseyMark> =
        byStage[stageRef].orEmpty().mapNotNull { (rider, row) -> mark(row)?.let { rider to it } }.toMap()

    /** Líder sin color → sin icono; líder con lunares o rayas → blanco con el motivo de su color; campeón nacional sin diseño → bandera. */
    fun mark(row: RaceJerseyRow): JerseyMark? {
        val extras = row.extraLeaders.orEmpty().mapNotNull { extra ->
            single(row.copy(jerseyKind = "leader", classKind = extra.classKind, designKey = extra.designKey,
                colorHex = extra.colorHex, isReassigned = false, extraLeaders = null))
        }
        val first = single(row) ?: return extras.firstOrNull()?.copy(extras = extras.drop(1))
        return first.copy(extras = extras)
    }

    private fun single(row: RaceJerseyRow): JerseyMark? {
        val key = row.designKey.orEmpty()
        val fill: JerseyFill = when {
            row.jerseyKind == "leader" -> row.colorHex?.takeIf(::isHex)?.let {
                when {
                    key.endsWith(":dots") -> JerseyFill.Design(JerseySpec.dots(it))
                    key.endsWith(":stripes") -> JerseyFill.Design(JerseySpec.stripes(it))
                    else -> JerseyFill.Solid(it)
                }
            } ?: return null
            design(key) != null -> JerseyFill.Design(design(key)!!)
            key.startsWith("national:") && key.length == 11 -> JerseyFill.Flag(key.takeLast(2).lowercase())
            else -> return null
        }
        return JerseyMark(fill, label(row))
    }

    /** Diseño de la clave; en carreras femeninas, primero la variante «clave:female». */
    private fun design(key: String): JerseySpec? =
        (if (gender == "female") specs["$key:female"] else null) ?: specs[key]

    private fun label(row: RaceJerseyRow): String {
        val en = LocaleHolder.current.language == "en"
        val female = gender == "female"
        if (row.jerseyKind == "leader") {
            // Quien lleva el maillot sin ser el primero de la tabla lo porta.
            if (row.isReassigned == true) {
                row.classKind?.let { classLabels[it] }?.takeIf { it.isNotEmpty() }?.let { custom ->
                    return if (en) "Wears the jersey: $custom" else "Porta el maillot: $custom"
                }
                return when (row.classKind) {
                    "gc" -> if (en) "Wears the general classification jersey" else "Porta el maillot de la general"
                    "points" -> if (en) "Wears the points classification jersey" else "Porta el maillot de la clasificación por puntos"
                    "kom" -> if (en) "Wears the mountains classification jersey" else "Porta el maillot de la montaña"
                    "youth" -> if (en) "Wears the best young rider jersey" else "Porta el maillot de mejor joven"
                    else -> if (en) "Wears the jersey" else "Porta el maillot"
                }
            }
            // Tras la última etapa, «Ganador»; el mejor joven no cambia.
            val winner = row.isFinal && row.classKind != "youth"
            val g = if (female) "Ganadora" else "Ganador"
            row.classKind?.let { classLabels[it] }?.takeIf { it.isNotEmpty() }?.let { custom ->
                return if (winner) (if (en) "Winner: $custom" else "$g: $custom") else (if (en) "Leader: $custom" else "Líder: $custom")
            }
            if (winner) {
                return when (row.classKind) {
                    "gc" -> if (en) "General classification winner" else "$g de la general"
                    "points" -> if (en) "Points classification winner" else "$g de la clasificación por puntos"
                    "kom" -> if (en) "Mountains classification winner" else "$g de la montaña"
                    else -> if (en) "Winner" else g
                }
            }
            return when (row.classKind) {
                "gc" -> if (en) "General classification leader" else "Líder de la general"
                "points" -> if (en) "Points classification leader" else "Líder de la clasificación por puntos"
                "kom" -> if (en) "Mountains classification leader" else "Líder de la montaña"
                "youth" -> if (en) "Best young rider" else "Mejor joven"
                else -> if (en) "Leader" else "Líder"
            }
        }
        val champ = if (female) "Campeona" else "Campeón"
        val key = row.designKey.orEmpty()
        if (key == "world") return if (en) "World champion" else "$champ del mundo"
        if (key.startsWith("continental:")) {
            return when (key.removePrefix("continental:")) {
                "europe" -> if (en) "European champion" else "$champ de Europa"
                "asia" -> if (en) "Asian champion" else "$champ de Asia"
                "americas" -> if (en) "Pan American champion" else "$champ ${if (female) "panamericana" else "panamericano"}"
                "oceania" -> if (en) "Oceanian champion" else "$champ de Oceanía"
                "africa" -> if (en) "African champion" else "$champ de África"
                else -> if (en) "Continental champion" else "$champ continental"
            }
        }
        if (key.startsWith("national:")) {
            val code = key.takeLast(2)
            val name = Locale("", code).getDisplayCountry(Locale(if (en) "en" else "es")).ifBlank { code }
            return if (en) "$name national champion" else "$champ de $name"
        }
        return ""
    }

    companion object {
        fun isHex(value: String): Boolean =
            value.length == 7 && value[0] == '#' && value.drop(1).all { it.isDigit() || it.lowercaseChar() in 'a'..'f' }
    }
}

package app.calendariociclismo.android.util

import app.calendariociclismo.android.data.model.RaceWeather
import app.calendariociclismo.android.data.model.RaceWeatherArrow
import app.calendariociclismo.android.data.model.RaceWeatherMapRow
import app.calendariociclismo.android.data.model.RaceWeatherMarker
import app.calendariociclismo.android.data.model.RaceWeatherStripe
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.roundToInt

/** Datos listos para pintar la columna «Tiempo» (espejo de `js/stage/weather.js`). */
data class RaceWeatherDisplay(
    val condition: RaceWeatherLogic.Condition,
    val night: Boolean,
    val temp: Int,
    val windKmh: Int,
    val windFromDeg: Double,
    val approx: Boolean,
) {
    /** Índice del rumbo de donde sopla el viento: 0 = N, 1 = NE, … 7 = NO. */
    val compassIndex: Int get() = RaceWeatherLogic.compassIndex(windFromDeg)
}

object RaceWeatherLogic {
    enum class Condition { CLEAR, FAIR, PARTLY, CLOUDY, FOG, DRIZZLE, RAIN, HEAVY_RAIN, SHOWERS, SLEET, SNOW, THUNDER }

    /** Código `symbol` de MET → condición y si es de noche. */
    fun condition(symbol: String?): Pair<Condition, Boolean> {
        val raw = symbol.orEmpty()
        val night = raw.endsWith("_night")
        val base = raw.removeSuffix("_day").removeSuffix("_night").removeSuffix("_polartwilight")
        val c = when {
            "thunder" in base -> Condition.THUNDER
            base == "clearsky" -> Condition.CLEAR
            base == "fair" -> Condition.FAIR
            base == "partlycloudy" -> Condition.PARTLY
            base == "cloudy" -> Condition.CLOUDY
            base == "fog" -> Condition.FOG
            "sleet" in base -> Condition.SLEET
            "snow" in base -> Condition.SNOW
            "showers" in base -> Condition.SHOWERS
            "drizzle" in base -> Condition.DRIZZLE
            "heavyrain" in base -> Condition.HEAVY_RAIN
            "rain" in base -> Condition.RAIN
            else -> Condition.CLOUDY
        }
        return c to night
    }

    fun compassIndex(deg: Double): Int = ((((deg % 360) + 360) % 360) / 45).roundToInt() % 8

    /**
     * Una jornada disputada conserva la última previsión hasta el final del día
     * siguiente y después se oculta.
     */
    fun display(
        weather: RaceWeather?,
        dateKey: String,
        today: LocalDate = LocalDate.now(ZoneId.of("Europe/Madrid")),
    ): RaceWeatherDisplay? {
        val s = weather?.summary ?: return null
        if (s.v != 1) return null
        val temp = s.tempC ?: return null
        val wind = s.windKmh ?: return null
        val from = s.windFromDeg ?: return null
        val day = runCatching { LocalDate.parse(dateKey) }.getOrNull()
        if (day != null && today.isAfter(day.plusDays(1))) return null
        val (cond, night) = condition(s.symbol)
        return RaceWeatherDisplay(cond, night, temp.roundToInt(), wind.roundToInt(), from, s.approx == true)
    }
}

/** Capa del «Mapa del tiempo» lista para dibujar (espejo de `js/stage/weather-map.js`). */
data class RaceWeatherMapLayer(
    val stripes: List<RaceWeatherStripe>,
    val mountain: Boolean,
    val markers: List<RaceWeatherMarker>,
    val arrows: List<RaceWeatherArrow>,
    val issuedAt: String?,
)

object RaceWeatherMapLogic {
    /**
     * Capa del mapa, o null sin fila, fuera de plazo (mismas reglas que la columna
     * «Tiempo»), con previsión aproximada o sin capa.
     */
    fun layer(
        row: RaceWeatherMapRow?,
        dateKey: String,
        today: LocalDate = LocalDate.now(ZoneId.of("Europe/Madrid")),
    ): RaceWeatherMapLayer? {
        val seg = row?.segments ?: return null
        val pts = row.points ?: return null
        if (seg.v != 1 || pts.v != 1) return null
        val view = RaceWeatherLogic.display(RaceWeather(status = row.status, summary = row.summary), dateKey, today) ?: return null
        if (view.approx) return null
        val stripes = if (seg.itt == true) emptyList() else seg.stripes.orEmpty()
        val markers = pts.markers.orEmpty()
        val arrows = pts.arrows.orEmpty()
        if (stripes.isEmpty() && markers.isEmpty() && arrows.isEmpty()) return null
        return RaceWeatherMapLayer(stripes, seg.mountain == true, markers, arrows, row.forecastIssuedAt)
    }
}

/** Caché en memoria de las previsiones leídas, para repintar sin repetir la consulta. */
object RaceWeatherCache {
    private val rows = HashMap<String, RaceWeather?>()
    @Synchronized fun get(id: String): RaceWeather? = rows[id]
    @Synchronized fun put(id: String, weather: RaceWeather?) { rows[id] = weather }
}

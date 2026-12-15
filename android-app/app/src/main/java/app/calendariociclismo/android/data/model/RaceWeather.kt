package app.calendariociclismo.android.data.model

import kotlinx.serialization.Serializable

/**
 * Previsión de una jornada (tabla `race_weather`, una fila por jornada). La
 * escribe el VPS cada 4 horas con datos de MET Norway; la app solo la lee.
 * Contrato: `docs/memory/meteorologia.md`. Reglas en `RaceWeatherLogic`.
 */
@Serializable
data class RaceWeather(
    val raceDayId: String? = null,
    /** Carrera de ciclocross (una fila por carrera, en lugar de por jornada). */
    val cxRaceId: String? = null,
    val status: String? = null,
    val summary: RaceWeatherSummary? = null,
)

@Serializable
data class RaceWeatherSummary(
    val v: Int? = null,
    /** Código de MET con `_day`/`_night`. */
    val symbol: String? = null,
    val tempC: Double? = null,
    val windKmh: Double? = null,
    /** Grados de donde sopla el viento. */
    val windFromDeg: Double? = null,
    /** Previsión de 3 a 6 días: «≈» y sin acceso al mapa. */
    val approx: Boolean? = null,
)

/**
 * Fila con la capa del «Mapa del tiempo» (`race_weather.segments` y `points`): franjas
 * de viento lateral, flechas y marcadores, con coordenadas ya calculadas por el VPS
 * (`scripts/weather/route-weather.mjs`). Solo la lee la pantalla del mapa.
 */
@Serializable
data class RaceWeatherMapRow(
    val status: String? = null,
    val summary: RaceWeatherSummary? = null,
    val segments: RaceWeatherSegments? = null,
    val points: RaceWeatherPoints? = null,
    val forecastIssuedAt: String? = null,
)

@Serializable
data class RaceWeatherSegments(
    val v: Int? = null,
    val mountain: Boolean? = null,
    val itt: Boolean? = null,
    val stripes: List<RaceWeatherStripe>? = null,
)

@Serializable
data class RaceWeatherStripe(
    /** Clase 1 (moderado), 2 (fuerte) o 3 (muy fuerte). */
    val c: Int,
    /** Lado del que sopla, en el sentido de la carrera: «R» o «L». */
    val side: String,
    /** [lon, lat]. */
    val coords: List<List<Double>>,
)

@Serializable
data class RaceWeatherPoints(
    val v: Int? = null,
    val markers: List<RaceWeatherMarker>? = null,
    val arrows: List<RaceWeatherArrow>? = null,
)

@Serializable
data class RaceWeatherMarker(
    val km: Double,
    val lat: Double,
    val lon: Double,
    val passUtc: String,
    val symbol: String? = null,
    val tempC: Double,
    val windKmh: Double? = null,
    val windFromDeg: Double,
)

@Serializable
data class RaceWeatherArrow(
    val lat: Double,
    val lon: Double,
    /** Hacia donde sopla, en grados. */
    val toDeg: Double,
)

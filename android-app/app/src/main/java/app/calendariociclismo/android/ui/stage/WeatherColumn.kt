package app.calendariociclismo.android.ui.stage

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.ui.components.MetaSeparator
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.util.RaceWeatherLogic.Condition
import app.calendariociclismo.android.util.RaceWeatherDisplay

/** Icono de la columna «Tiempo»: los mismos trazados que la web y iOS. */
private fun weatherIcon(w: RaceWeatherDisplay) = weatherIconFor(w.condition, w.night)

/** Icono de una condición de MET (columna «Tiempo» y marcadores del mapa del tiempo). */
internal fun weatherIconFor(condition: Condition, night: Boolean) = when (condition) {
    Condition.CLEAR -> if (night) CCIcons.WeatherMoon else CCIcons.WeatherSun
    Condition.FAIR, Condition.PARTLY -> if (night) CCIcons.WeatherCloudMoon else CCIcons.WeatherCloudSun
    Condition.CLOUDY -> CCIcons.WeatherCloud
    Condition.FOG -> CCIcons.WeatherCloudFog
    Condition.DRIZZLE -> CCIcons.WeatherCloudDrizzle
    Condition.RAIN, Condition.HEAVY_RAIN -> CCIcons.WeatherCloudRain
    Condition.SHOWERS -> if (night) CCIcons.WeatherCloudMoonRain else CCIcons.WeatherCloudSunRain
    Condition.SLEET -> CCIcons.WeatherCloudHail
    Condition.SNOW -> CCIcons.WeatherCloudSnow
    Condition.THUNDER -> CCIcons.WeatherCloudLightning
}

internal fun conditionString(c: Condition) = when (c) {
    Condition.CLEAR -> R.string.stage_weather_cond_clear
    Condition.FAIR -> R.string.stage_weather_cond_fair
    Condition.PARTLY -> R.string.stage_weather_cond_partly
    Condition.CLOUDY -> R.string.stage_weather_cond_cloudy
    Condition.FOG -> R.string.stage_weather_cond_fog
    Condition.DRIZZLE -> R.string.stage_weather_cond_drizzle
    Condition.RAIN -> R.string.stage_weather_cond_rain
    Condition.HEAVY_RAIN -> R.string.stage_weather_cond_heavy_rain
    Condition.SHOWERS -> R.string.stage_weather_cond_showers
    Condition.SLEET -> R.string.stage_weather_cond_sleet
    Condition.SNOW -> R.string.stage_weather_cond_snow
    Condition.THUNDER -> R.string.stage_weather_cond_thunder
}

/**
 * Tiempo en la cabecera de Horarios de ciclocross: icono, temperatura y viento en
 * una línea (web: `weatherInlineHtml` en `js/stage/weather.js`). [place]: la sede.
 */
@Composable
internal fun WeatherInline(w: RaceWeatherDisplay, place: String?) {
    val letters = stringArrayResource(R.array.stage_weather_dir_short)[w.compassIndex]
    val full = stringArrayResource(R.array.stage_weather_dir)[w.compassIndex]
    val description = stringResource(
        if (w.approx) R.string.stage_weather_sr_approx else R.string.stage_weather_sr,
        place ?: stringResource(R.string.stage_weather_title), stringResource(conditionString(w.condition)), w.temp, full, w.windKmh,
    )
    Row(
        modifier = Modifier.clearAndSetSemantics { contentDescription = description },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(weatherIcon(w), contentDescription = null, modifier = Modifier.size(20.dp))
        Text(
            text = (if (w.approx) "≈" else "") + "${w.temp}°",
            style = CCText.S16.copy(fontFeatureSettings = "tnum"),
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
        )
        MetaSeparator(style = CCText.S14)
        Text(
            text = "$letters ${w.windKmh} km/h",
            style = CCText.S14.copy(fontFeatureSettings = "tnum"),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
        )
    }
}

/**
 * Cuerpo de la columna «Tiempo»: icono y temperatura; debajo, rumbo del viento
 * con letra («SO») y velocidad. Las flechas de viento quedan para el mapa. Con
 * [onOpenMap] (GPX y previsión horaria), el acceso «Mapa del tiempo».
 */
@Composable
internal fun WeatherColumnBody(rd: RaceDay, w: RaceWeatherDisplay, onOpenMap: (() -> Unit)?) {
    val letters = stringArrayResource(R.array.stage_weather_dir_short)[w.compassIndex]
    val full = stringArrayResource(R.array.stage_weather_dir)[w.compassIndex]
    val where = rd.startLocation?.takeIf { it.isNotEmpty() }
        ?.let { stringResource(R.string.stage_weather_start_at, it) }
        ?: stringResource(R.string.stage_weather_start)
    val description = stringResource(
        if (w.approx) R.string.stage_weather_sr_approx else R.string.stage_weather_sr,
        where, stringResource(conditionString(w.condition)), w.temp, full, w.windKmh,
    )
    Column(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.semantics { contentDescription = description }.clearAndSetSemantics { contentDescription = description },
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(weatherIcon(w), contentDescription = null, modifier = Modifier.size(28.dp))
                Text(
                    text = (if (w.approx) "≈" else "") + "${w.temp}°",
                    style = CCText.S20.copy(fontFeatureSettings = "tnum"),
                    fontWeight = FontWeight.SemiBold,
                )
            }
            Text(
                text = "$letters ${w.windKmh} km/h",
                style = CCText.S13.copy(fontFeatureSettings = "tnum"),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (onOpenMap != null && !w.approx) {
            Row(
                modifier = Modifier.clickable(onClick = onOpenMap).padding(top = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(CCIcons.Map, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                Text(
                    text = stringResource(R.string.stage_weather_map_link),
                    style = CCText.S13,
                    color = MaterialTheme.colorScheme.primary,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}

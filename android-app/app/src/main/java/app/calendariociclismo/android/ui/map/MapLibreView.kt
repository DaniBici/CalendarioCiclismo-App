package app.calendariociclismo.android.ui.map

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color as AndroidColor
import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.calendariociclismo.android.data.map.MapTilerConfig
import app.calendariociclismo.android.util.LatLng
import app.calendariociclismo.android.util.RaceWeatherMapLayer
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.style.expressions.Expression
import app.calendariociclismo.android.util.RoutePoint
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng as MlLatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.layers.SymbolLayer
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.Feature
import org.maplibre.geojson.FeatureCollection
import org.maplibre.geojson.LineString
import org.maplibre.geojson.Point

/** Un marcador a pintar sobre el mapa: coordenada + estilo del pin + callout. */
data class MapMarker(
    val id: String,
    val coord: LatLng,
    val fillColor: Int,      // ARGB
    val glyph: String,       // texto centrado del pin ("1", "S", "▶", "■"…)
    val calloutTitle: String,
    val calloutSubtitle: String?,
    val glyphColor: Int = AndroidColor.WHITE,
)

/**
 * Tramo que encuadrar (puntos de la traza) y punto que marcar en ella. `points`
 * vacío vuelve al recorrido completo. Padding en px: arriba, la cabecera
 * flotante; abajo, la hoja de Puntos clave.
 */
data class MapFocus(val points: List<LatLng>, val cursor: LatLng?, val padding: IntArray)

/** Info del marcador tocado + su posición en pantalla (px) para anclar el popup. */
data class TappedMarker(val title: String, val subtitle: String?, val screenX: Float, val screenY: Float)

private const val ROUTE_SOURCE = "route-src"
private const val ROUTE_CASING_LAYER = "route-casing"
private const val ROUTE_LINE_LAYER = "route-line"
private const val MARKER_SOURCE = "marker-src"
private const val MARKER_LAYER = "marker-layer"
private const val PROP_ICON = "icon"
private const val PROP_TITLE = "title"
private const val PROP_SUBTITLE = "subtitle"
private const val CURSOR_SOURCE = "cursor-src"
private const val CURSOR_LAYER = "cursor-layer"
private const val WX_STRIPE_SOURCE = "wx-stripes"
private const val WX_STRIPE_EDGE_LAYER = "wx-stripe-edge"
private const val WX_STRIPE_LAYER = "wx-stripe"
private const val WX_ARROW_SOURCE = "wx-arrows"
private const val WX_ARROW_LAYER = "wx-arrows"
private const val WX_ARROW_IMAGE = "wx-arrow"

/** Colores de las tres clases de viento lateral, iguales en la web y en iOS. */
val WeatherStripeColors = mapOf(1 to 0xFFF5C542.toInt(), 2 to 0xFFE8590C.toInt(), 3 to 0xFF8E1B4F.toInt())

/**
 * MapView de MapLibre embebido en Compose vía AndroidView (MapLibre no tiene API
 * Compose oficial). Pinta UNA polilínea (casing blanco + trazo del color de la
 * carrera) y los marcadores como SymbolLayer con iconos rasterizados a Bitmap.
 *
 * Ciclo de vida atado al LifecycleOwner (MapView exige onStart/onResume/… o
 * filtra el contexto GL). Estilo vector de OpenFreeMap según el tema (sin API key).
 */
@Composable
fun MapLibreView(
    points: List<RoutePoint>,
    markers: List<MapMarker>,
    routeColor: Int,
    darkTheme: Boolean,
    modifier: Modifier = Modifier,
    onMarkerTap: (TappedMarker?) -> Unit = {},
    focus: MapFocus? = null,
    weather: RaceWeatherMapLayer? = null,
    onCameraMove: (MapLibreMap) -> Unit = {},
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    // MapLibre.getInstance debe llamarse una vez antes de inflar el MapView.
    val mapView = remember {
        MapLibre.getInstance(context)
        MapView(context)
    }

    // Atar el ciclo de vida del MapView al del composable.
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_CREATE -> mapView.onCreate(null)
                Lifecycle.Event.ON_START -> mapView.onStart()
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                Lifecycle.Event.ON_STOP -> mapView.onStop()
                Lifecycle.Event.ON_DESTROY -> mapView.onDestroy()
                else -> {}
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        mapView.onCreate(null)
        mapView.onStart()
        mapView.onResume()
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            mapView.onPause()
            mapView.onStop()
            mapView.onDestroy()
        }
    }

    // Movimiento de cámara: la pantalla del mapa recoloca los marcadores de tiempo.
    // Un solo registro por MapView (el bloque update se repite).
    val cameraMove = androidx.compose.runtime.rememberUpdatedState(onCameraMove)
    LaunchedEffect(mapView) {
        mapView.getMapAsync { map ->
            // Los créditos del mapa base van en el botón (i) de la pantalla.
            map.uiSettings.isAttributionEnabled = false
            map.uiSettings.isLogoEnabled = false
            map.addOnCameraMoveListener { cameraMove.value(map) }
            map.addOnCameraIdleListener { cameraMove.value(map) }
        }
    }

    // Fila de Puntos clave pulsada: encuadra su tramo y sitúa el punto.
    LaunchedEffect(focus) {
        val f = focus ?: return@LaunchedEffect
        mapView.getMapAsync { map ->
            val style = map.style?.takeIf { it.isFullyLoaded } ?: return@getMapAsync
            val cursor = f.cursor?.let { Feature.fromGeometry(Point.fromLngLat(it.lon, it.lat)) }
            val data = FeatureCollection.fromFeatures(listOfNotNull(cursor))
            val src = style.getSourceAs<GeoJsonSource>(CURSOR_SOURCE)
            if (src != null) src.setGeoJson(data) else {
                style.addSource(GeoJsonSource(CURSOR_SOURCE, data))
                style.addLayer(CircleLayer(CURSOR_LAYER, CURSOR_SOURCE).withProperties(
                    PropertyFactory.circleRadius(6f),
                    PropertyFactory.circleColor(AndroidColor.WHITE),
                    PropertyFactory.circleStrokeColor(AndroidColor.argb(190, 0, 0, 0)),
                    PropertyFactory.circleStrokeWidth(3f),
                ))
            }
            val target = f.points.ifEmpty { points.map { LatLng(it.lat, it.lon) } }
            if (target.isEmpty()) return@getMapAsync
            val (l, t, r, b) = f.padding.toList()
            val update = if (target.size == 1) {
                CameraUpdateFactory.newLatLngZoom(MlLatLng(target[0].lat, target[0].lon), 12.5)
            } else {
                val builder = LatLngBounds.Builder()
                target.forEach { builder.include(MlLatLng(it.lat, it.lon)) }
                runCatching { builder.build() }.getOrNull()?.let { CameraUpdateFactory.newLatLngBounds(it, l, t, r, b) }
            }
            update?.let { map.animateCamera(it, 600) }
        }
    }

    AndroidView(
        factory = { mapView },
        modifier = modifier,
        update = { mv ->
            mv.getMapAsync { map ->
                map.setStyle(Style.Builder().fromUri(MapTilerConfig.styleUrl(darkTheme))) { style ->
                    drawRoute(style, points, routeColor)
                    weather?.let { drawWeather(style, it, darkTheme, mv.resources.displayMetrics.density) }
                    drawMarkers(style, markers)
                    // Encuadrar a la región del GPX. `newLatLngBounds` necesita el
                    // tamaño del viewport; en el callback de setStyle el MapView
                    // aún puede medir 0×0 → diferir al layout con post().
                    mv.post { fitToRoute(map, points) }
                }
                // Tap sobre el mapa: consultar la capa de marcadores en el punto.
                // Si hay un símbolo, devolver su callout (popup en Compose); si
                // no, devolver null (cierra el popup). Espejo del bindPopup web.
                map.addOnMapClickListener { latLng ->
                    val screen = map.projection.toScreenLocation(latLng)
                    val feats = map.queryRenderedFeatures(screen, MARKER_LAYER)
                    val f = feats.firstOrNull()
                    val geom = f?.geometry()
                    if (f != null && geom is Point) {
                        val title = f.getStringProperty(PROP_TITLE) ?: ""
                        val sub = if (f.hasProperty(PROP_SUBTITLE)) f.getStringProperty(PROP_SUBTITLE) else null
                        // Posición en pantalla del CENTRO del pin (su geometría),
                        // no del punto donde cayó el dedo → popup clavado al pin.
                        val pinScreen = map.projection.toScreenLocation(
                            MlLatLng(geom.latitude(), geom.longitude())
                        )
                        onMarkerTap(TappedMarker(title, sub, pinScreen.x, pinScreen.y))
                        true   // consumir el toque (no propagar al mapa)
                    } else {
                        onMarkerTap(null)
                        false
                    }
                }
            }
        },
    )
}

/** Polilínea única: casing blanco grueso debajo + trazo del color encima. */
private fun drawRoute(style: Style, points: List<RoutePoint>, routeColor: Int) {
    if (points.size < 2) return
    val line = LineString.fromLngLats(points.map { Point.fromLngLat(it.lon, it.lat) })
    val src = GeoJsonSource(ROUTE_SOURCE, Feature.fromGeometry(line))
    style.addSource(src)

    val casing = LineLayer(ROUTE_CASING_LAYER, ROUTE_SOURCE).withProperties(
        PropertyFactory.lineColor(AndroidColor.WHITE),
        PropertyFactory.lineWidth(7f),
        PropertyFactory.lineCap(org.maplibre.android.style.layers.Property.LINE_CAP_ROUND),
        PropertyFactory.lineJoin(org.maplibre.android.style.layers.Property.LINE_JOIN_ROUND),
    )
    val main = LineLayer(ROUTE_LINE_LAYER, ROUTE_SOURCE).withProperties(
        PropertyFactory.lineColor(routeColor),
        PropertyFactory.lineWidth(4f),
        PropertyFactory.lineCap(org.maplibre.android.style.layers.Property.LINE_CAP_ROUND),
        PropertyFactory.lineJoin(org.maplibre.android.style.layers.Property.LINE_JOIN_ROUND),
    )
    style.addLayer(casing)
    style.addLayer(main)
}

/**
 * Capa del tiempo: franja de viento lateral desplazada al lado del que sopla
 * (`lineOffset` en px de pantalla, positivo a la derecha del sentido de la línea)
 * bajo el trazo de la carrera, y flechas hacia donde sopla, ancladas al mapa.
 */
private fun drawWeather(style: Style, layer: RaceWeatherMapLayer, dark: Boolean, density: Float) {
    val opacity = if (layer.mountain) 0.75f else 1f
    if (layer.stripes.isNotEmpty()) {
        val features = layer.stripes.map { s ->
            Feature.fromGeometry(LineString.fromLngLats(s.coords.filter { it.size >= 2 }.map { Point.fromLngLat(it[0], it[1]) })).apply {
                addNumberProperty("c", s.c)
                addStringProperty("side", s.side)
            }
        }
        style.addSource(GeoJsonSource(WX_STRIPE_SOURCE, FeatureCollection.fromFeatures(features)))
        val offset = Expression.product(
            Expression.switchCase(Expression.eq(Expression.get("side"), Expression.literal("R")), Expression.literal(1f), Expression.literal(-1f)),
            Expression.literal(7f),
        )
        val color = Expression.match(
            Expression.toNumber(Expression.get("c")), Expression.color(WeatherStripeColors.getValue(3)),
            Expression.stop(1, Expression.color(WeatherStripeColors.getValue(1))),
            Expression.stop(2, Expression.color(WeatherStripeColors.getValue(2))),
        )
        val join = org.maplibre.android.style.layers.Property.LINE_JOIN_ROUND
        style.addLayerBelow(LineLayer(WX_STRIPE_EDGE_LAYER, WX_STRIPE_SOURCE).withProperties(
            PropertyFactory.lineColor(if (dark) AndroidColor.WHITE else AndroidColor.parseColor("#3c4043")),
            PropertyFactory.lineWidth(7f), PropertyFactory.lineOffset(offset), PropertyFactory.lineOpacity(opacity),
            PropertyFactory.lineJoin(join),
        ), ROUTE_LINE_LAYER)
        style.addLayerBelow(LineLayer(WX_STRIPE_LAYER, WX_STRIPE_SOURCE).withProperties(
            PropertyFactory.lineColor(color), PropertyFactory.lineWidth(5f), PropertyFactory.lineOffset(offset),
            PropertyFactory.lineOpacity(opacity), PropertyFactory.lineJoin(join),
        ), ROUTE_LINE_LAYER)
    }
    if (layer.arrows.isNotEmpty()) {
        style.addImage(WX_ARROW_IMAGE, arrowBitmap(dark, density))
        val features = layer.arrows.map { a ->
            Feature.fromGeometry(Point.fromLngLat(a.lon, a.lat)).apply { addNumberProperty("r", a.toDeg) }
        }
        style.addSource(GeoJsonSource(WX_ARROW_SOURCE, FeatureCollection.fromFeatures(features)))
        style.addLayer(SymbolLayer(WX_ARROW_LAYER, WX_ARROW_SOURCE).withProperties(
            PropertyFactory.iconImage(WX_ARROW_IMAGE),
            PropertyFactory.iconRotate(Expression.toNumber(Expression.get("r"))),
            PropertyFactory.iconRotationAlignment(org.maplibre.android.style.layers.Property.ICON_ROTATION_ALIGNMENT_MAP),
            PropertyFactory.iconPitchAlignment(org.maplibre.android.style.layers.Property.ICON_PITCH_ALIGNMENT_MAP),
            PropertyFactory.iconOffset(arrayOf(0f, -16f)),
            PropertyFactory.iconAllowOverlap(false),
            PropertyFactory.iconPadding(8f),
        ))
    }
}

/** Flecha de viento de tamaño fijo (unos 20 dp): trazo oscuro con halo claro, o al revés en tema oscuro. */
private fun arrowBitmap(dark: Boolean, density: Float): Bitmap {
    val size = (24 * density).toInt().coerceAtLeast(24)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val k = size / 48f
    val path = android.graphics.Path().apply {
        moveTo(24 * k, 38 * k); lineTo(24 * k, 11 * k)
        moveTo(15 * k, 20 * k); lineTo(24 * k, 11 * k); lineTo(33 * k, 20 * k)
    }
    val stroke = { color: Int, width: Float ->
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
            this.color = color; strokeWidth = width * k
        }
    }
    canvas.drawPath(path, stroke(if (dark) AndroidColor.parseColor("#1f1f1f") else AndroidColor.WHITE, 9f))
    canvas.drawPath(path, stroke(if (dark) AndroidColor.WHITE else AndroidColor.parseColor("#202124"), 4f))
    return bmp
}

/** Marcadores como SymbolLayer; cada pin se rasteriza a un Bitmap único. */
private fun drawMarkers(style: Style, markers: List<MapMarker>) {
    if (markers.isEmpty()) return
    val features = ArrayList<Feature>(markers.size)
    markers.forEachIndexed { i, m ->
        val imageId = "pin-$i"
        style.addImage(imageId, pinBitmap(m.fillColor, m.glyph, m.glyphColor))
        val f = Feature.fromGeometry(Point.fromLngLat(m.coord.lon, m.coord.lat))
        f.addStringProperty(PROP_ICON, imageId)
        f.addStringProperty(PROP_TITLE, m.calloutTitle)
        m.calloutSubtitle?.let { f.addStringProperty(PROP_SUBTITLE, it) }
        features.add(f)
    }
    style.addSource(GeoJsonSource(MARKER_SOURCE, FeatureCollection.fromFeatures(features)))
    style.addLayer(
        SymbolLayer(MARKER_LAYER, MARKER_SOURCE).withProperties(
            PropertyFactory.iconImage("{$PROP_ICON}"),
            PropertyFactory.iconAllowOverlap(true),
            PropertyFactory.iconIgnorePlacement(true),
        ),
    )
}

/** Encuadra la cámara a toda la traza con un margen (instantáneo). */
private fun fitToRoute(map: org.maplibre.android.maps.MapLibreMap, points: List<RoutePoint>) {
    if (points.isEmpty()) return
    val builder = LatLngBounds.Builder()
    points.forEach { builder.include(MlLatLng(it.lat, it.lon)) }
    val bounds = runCatching { builder.build() }.getOrNull() ?: return
    // Vía 1: newLatLngBounds (usa el tamaño del viewport, ya medido tras post()).
    val ok = runCatching {
        map.moveCamera(CameraUpdateFactory.newLatLngBounds(bounds, 80))
    }.isSuccess
    // Vía 2 (respaldo): si el viewport aún no estuviese medido, getCameraForLatLngBounds
    // calcula la posición sin depender de easeCamera y la aplicamos directamente.
    if (!ok) {
        runCatching {
            map.getCameraForLatLngBounds(bounds, intArrayOf(80, 80, 80, 80))?.let {
                map.moveCamera(CameraUpdateFactory.newCameraPosition(it))
            }
        }
    }
}

/**
 * Rasteriza un pin circular: halo blanco + círculo de color + glyph centrado.
 * Mismo lenguaje visual que los círculos del perfil y que el pin de iOS.
 */
/** Glyph especial del pin: dibuja la rejilla del pavé en lugar de texto. */
internal const val PIN_GLYPH_GRID = "grid"

private fun pinBitmap(fillColor: Int, glyph: String, glyphColor: Int = AndroidColor.WHITE): Bitmap {
    val sizePx = 72                      // ~24dp a densidad media; nítido en symbol
    val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val cx = sizePx / 2f
    val cy = sizePx / 2f

    val halo = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = AndroidColor.WHITE }
    canvas.drawCircle(cx, cy, sizePx * 0.46f, halo)

    val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fillColor }
    canvas.drawCircle(cx, cy, sizePx * 0.40f, fill)

    if (glyph == PIN_GLYPH_GRID) {
        // Rejilla 3 × 3 (Lucide `grid-3x3`), blanca, en el 42 % del pin.
        val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = AndroidColor.WHITE
            style = Paint.Style.STROKE
            strokeWidth = sizePx * 0.06f
            strokeCap = Paint.Cap.ROUND
        }
        val half = sizePx * 0.21f
        val l = cx - half; val t = cy - half; val r = cx + half; val b = cy + half
        canvas.drawRoundRect(l, t, r, b, sizePx * 0.05f, sizePx * 0.05f, stroke)
        val third = (2 * half) / 3f
        for (i in 1..2) {
            canvas.drawLine(l, t + third * i, r, t + third * i, stroke)
            canvas.drawLine(l + third * i, t, l + third * i, b, stroke)
        }
        return bmp
    }

    val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = glyphColor
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        // Glyphs largos ("HC") más pequeños para que quepan.
        textSize = if (glyph.length > 1) sizePx * 0.32f else sizePx * 0.42f
    }
    val fm = text.fontMetrics
    val baseline = cy - (fm.ascent + fm.descent) / 2f
    canvas.drawText(glyph, cx, baseline, text)
    return bmp
}

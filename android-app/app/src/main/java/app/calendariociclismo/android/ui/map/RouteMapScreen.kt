package app.calendariociclismo.android.ui.map

import app.calendariociclismo.android.ui.navigation.Routes
import app.calendariociclismo.android.ui.components.DetailTopBar
import androidx.compose.foundation.layout.statusBarsPadding
import app.calendariociclismo.android.ui.components.RouteLoadingView
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.BottomSheetScaffold
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import app.calendariociclismo.android.ui.theme.CCRadius
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberBottomSheetScaffoldState
import androidx.compose.material3.rememberStandardBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.layout.Row
import androidx.compose.ui.text.style.TextOverflow
import app.calendariociclismo.android.ui.theme.CCText
import app.calendariociclismo.android.util.RaceLogic
import app.calendariociclismo.android.ui.components.metaSeparatorContent
import app.calendariociclismo.android.ui.components.metaSeparated
import app.calendariociclismo.android.ui.components.RaceLogo
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import app.calendariociclismo.android.R
import app.calendariociclismo.android.data.map.RouteGpxLoader
import app.calendariociclismo.android.data.model.ElevationPoint
import app.calendariociclismo.android.data.model.ProfileSummit
import app.calendariociclismo.android.data.model.ProfileWaypoint
import app.calendariociclismo.android.data.model.Race
import app.calendariociclismo.android.data.model.RaceDay
import app.calendariociclismo.android.data.prefs.ThemePreference
import app.calendariociclismo.android.ui.rememberApp
import app.calendariociclismo.android.ui.stage.StageInfoBlock
import app.calendariociclismo.android.ui.stage.loadStageHeaderData
import app.calendariociclismo.android.ui.stage.OfflineAccessDialog
import app.calendariociclismo.android.ui.stage.OfflineAccessAlert
import app.calendariociclismo.android.ui.stage.StageHeaderContext
import app.calendariociclismo.android.ui.stage.StageHeader
import app.calendariociclismo.android.ui.stage.StageData
import app.calendariociclismo.android.ui.stage.ProfileThemeColors
import app.calendariociclismo.android.ui.stage.ProfileThemes
import app.calendariociclismo.android.ui.theme.colorFromHex
import app.calendariociclismo.android.util.LatLng
import app.calendariociclismo.android.util.LocaleHolder
import app.calendariociclismo.android.util.RouteMapLogic
import app.calendariociclismo.android.util.RoutePoint
import app.calendariociclismo.android.ui.stage.KeyPointsPanel
import app.calendariociclismo.android.ui.stage.ProfileSelection
import app.calendariociclismo.android.ui.stage.keyPointsFor
import app.calendariociclismo.android.util.GuideRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.border
import androidx.compose.material3.Icon
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import app.calendariociclismo.android.data.model.RaceWeatherMarker
import app.calendariociclismo.android.ui.stage.conditionString
import app.calendariociclismo.android.ui.stage.weatherIconFor
import app.calendariociclismo.android.ui.theme.CCIcons
import app.calendariociclismo.android.util.DateFormatting
import app.calendariociclismo.android.util.RaceWeatherLogic
import app.calendariociclismo.android.util.RaceWeatherMapLayer
import app.calendariociclismo.android.util.RaceWeatherMapLogic
import kotlinx.coroutines.withTimeoutOrNull
import org.maplibre.android.geometry.LatLng as MlLatLng

// ─── Colores (espejo del perfil y del pin de iOS) ─────────────────

private val ColorSplit = Color(0xFF1A5CA8)
private val ColorCobblestone = Color(0xFF8C8C8C)
private val ColorSterrato = Color(0xFFC4975A)
private val ColorStart = Color(0xFF3DBA6F)
private val ColorFinish = Color(0xFFE63D3D)

private fun waypointColor(type: String, theme: ProfileThemeColors): Color = when (type) {
    "bonus_sprint" -> theme.bonus
    "intermediate_sprint" -> theme.sprint
    "intermediate_split" -> ColorSplit
    "cobblestone" -> ColorCobblestone
    "sterrato" -> ColorSterrato
    else -> Color.Gray
}

private fun waypointGlyphColor(type: String, theme: ProfileThemeColors): Color = when (type) {
    "bonus_sprint" -> theme.bonusText
    "intermediate_sprint" -> theme.sprintText
    else -> Color.White
}

private fun summitGlyph(category: String?): String = when (category) {
    "HC", "1", "2", "3", "4" -> category!!
    else -> "•"
}

/** Glyph del pin del waypoint en el MAPA. A diferencia del perfil, pavé/sterrato
 *  NO usan letra (confunde: "P"/"S" chocan con sprint): el pavé lleva la
 *  rejilla 3 × 3 de iOS y la web ([PIN_GLYPH_GRID]) y el sterrato, un punto. */
private fun waypointMapGlyph(type: String): String = when (type) {
    "bonus_sprint" -> "B"
    "intermediate_sprint" -> "S"
    "intermediate_split" -> "◷"
    "cobblestone" -> PIN_GLYPH_GRID
    "sterrato" -> "•"
    else -> "•"
}

private enum class LoadState { LOADING, READY, ERROR }

// ─── Screen ───────────────────────────────────────────────────────

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RouteMapScreen(rdId: String, navController: NavHostController) {
    val app = rememberApp()
    val context = LocalContext.current
    // El tema del mapa debe seguir la PREFERENCIA de la app (Sistema/Claro/Oscuro),
    // no solo el ajuste del sistema — igual que MainActivity resuelve el tema global.
    // Con isSystemInDarkTheme() suelto, elegir "Oscuro" en la app con el sistema en
    // claro dejaba el mapa con el estilo claro mientras el resto de la app iba oscura.
    val themePref by app.preferences.themePreference.collectAsState(initial = ThemePreference.SYSTEM)
    val systemDark = isSystemInDarkTheme()
    val darkTheme = when (themePref) {
        ThemePreference.SYSTEM -> systemDark
        ThemePreference.LIGHT -> false
        ThemePreference.DARK -> true
    }

    var raceDay by remember { mutableStateOf<RaceDay?>(null) }
    var race by remember { mutableStateOf<Race?>(null) }
    // Datos de la jornada para la cabecera con su tira de documentación.
    var stageHeader by remember { mutableStateOf<StageData?>(null) }
    var offlineAlert by remember { mutableStateOf<OfflineAccessAlert?>(null) }
    LaunchedEffect(rdId, raceDay?.raceId) {
        if (stageHeader == null) stageHeader = loadStageHeaderData(app, rdId, raceDay?.raceId)
    }
    var points by remember { mutableStateOf<List<RoutePoint>>(emptyList()) }
    var markers by remember { mutableStateOf<List<MapMarker>>(emptyList()) }
    var state by remember { mutableStateOf(LoadState.LOADING) }
    var reloadToken by remember { mutableStateOf(0) }
    // Popup del marcador tocado (espejo del bindPopup web / callout iOS).
    var tappedMarker by remember { mutableStateOf<TappedMarker?>(null) }
    val selection = remember(rdId) { ProfileSelection() }
    var focus by remember(rdId) { mutableStateOf<MapFocus?>(null) }
    // Capa del «Mapa del tiempo» y posición en pantalla de sus marcadores.
    var weatherLayer by remember { mutableStateOf<RaceWeatherMapLayer?>(null) }
    val weatherPositions = remember { mutableStateListOf<Offset?>() }
    var mapBearing by remember { mutableFloatStateOf(0f) }
    val onCameraMove = remember {
        { map: org.maplibre.android.maps.MapLibreMap ->
            val layer = weatherLayer
            if (layer != null) {
                val positions = layer.markers.map { m ->
                    map.projection.toScreenLocation(MlLatLng(m.lat, m.lon)).let { Offset(it.x, it.y) }
                }
                weatherPositions.clear()
                weatherPositions.addAll(positions)
                mapBearing = map.cameraPosition.bearing.toFloat()
            }
        }
    }
    val scope = rememberCoroutineScope()

    LaunchedEffect(rdId, reloadToken) {
        state = LoadState.LOADING
        val rd = app.database.raceDaysDao().getById(rdId)?.toModel()
        raceDay = rd
        race = rd?.raceId?.let { app.database.racesDao().getById(it)?.toModel() }

        val url = rd?.routeGpxUrl
        if (rd == null || url.isNullOrEmpty()) { state = LoadState.ERROR; return@LaunchedEffect }

        val parsed = runCatching {
            val gpx = RouteGpxLoader.load(context, url)
            withContext(Dispatchers.Default) { RouteMapLogic.parseGpx(gpx) }
        }.getOrDefault(emptyList())
        if (parsed.size < 2) { state = LoadState.ERROR; return@LaunchedEffect }

        points = parsed
        markers = buildMarkers(context, rd, race, parsed)
        // La capa del tiempo se lee antes de pintar el mapa: así el estilo se carga una vez.
        weatherLayer = if (rd.isCancelledDay) null else runCatching {
            withTimeoutOrNull(4_000) { app.supabaseService.raceWeatherMapByRaceDay(rdId) }
        }.getOrNull()?.let { RaceWeatherMapLogic.layer(it, rd.dateKey) }
        state = LoadState.READY
    }

    LaunchedEffect(raceDay, race) {
        val rd = raceDay ?: return@LaunchedEffect
        app.analytics.logScreenView(
            "route_map",
            android.os.Bundle().apply {
                putString("race_day_id", rdId)
                putString("stage_name", rd.stageLabel)
                race?.let { putString("race_name", it.name) }
            },
        )
    }

    // Fila superior con la flecha y el título, como la barra de iOS; el mapa
    // ocupa el resto, con la cabecera de la etapa flotando encima.
    Column(Modifier.fillMaxSize()) {
    DetailTopBar(
        onBack = { navController.popBackStack() },
        title = Routes.jornadaTitle(race?.localizedName, raceDay) ?: LocaleHolder.t("Mapa", "Map"),
        modifier = Modifier.statusBarsPadding(),
    )
    Box(Modifier.fillMaxWidth().weight(1f)) {
    when (state) {
        LoadState.LOADING -> RouteLoadingView(
            message = stringResource(R.string.loading),
            title = stringResource(R.string.map_loading_title),
        )
        LoadState.ERROR -> RouteMapError(onRetry = { reloadToken++ })
        LoadState.READY -> {
            val rd = raceDay!!
            val routeColor = (race?.colorHex?.let { colorFromHex(it) } ?: Color(0xFFD8442E))
            val sheetState = rememberBottomSheetScaffoldState(
                bottomSheetState = rememberStandardBottomSheetState(initialValue = SheetValue.PartiallyExpanded),
            )
            // Fila pulsada: su tramo (el puerto entero, del pie a la cima) se
            // encuadra en el mapa y la hoja baja a su altura mínima; pulsarla de
            // nuevo vuelve al recorrido completo. Espejo de map.selectRoute (web).
            val density = LocalDensity.current
            val focusPadding = with(density) { intArrayOf(64.dp.roundToPx(), 170.dp.roundToPx(), 64.dp.roundToPx(), 200.dp.roundToPx()) }
            val total = rd.distanceKm ?: 0.0
            val onRowTap: (GuideRow, String) -> Unit = { row, _ ->
                val wasMarked = selection.isMarked(row.km)
                selection.clearAll()
                tappedMarker = null
                if (wasMarked) {
                    focus = MapFocus(emptyList(), null, focusPadding)
                } else {
                    selection.markedRowKm = row.km
                    val foot = keyPointsFor(rd)?.footBySummitKm?.get(row.km) ?: row.km
                    val cursor = RouteMapLogic.kmToLatLng(points, row.km, total)
                    focus = MapFocus(if (foot < row.km) routeSegment(points, foot, row.km, total) else listOfNotNull(cursor), cursor, focusPadding)
                    scope.launch { sheetState.bottomSheetState.partialExpand() }
                }
            }
            BottomSheetScaffold(
                scaffoldState = sheetState,
                sheetPeekHeight = 150.dp,
                sheetContainerColor = MaterialTheme.colorScheme.surface,
                sheetContent = { KeyPointsSheet(rd, selection, onRowTap) },
            ) { _ ->
                Box(Modifier.fillMaxSize()) {
                    MapLibreView(
                        points = points,
                        markers = markers,
                        routeColor = routeColor.toArgb(),
                        darkTheme = darkTheme,
                        modifier = Modifier.fillMaxSize(),
                        onMarkerTap = { tappedMarker = it },
                        focus = focus,
                        weather = weatherLayer,
                        onCameraMove = onCameraMove,
                    )
                    weatherLayer?.let { WeatherMarkersOverlay(it, weatherPositions, mapBearing) }
                    // Header de etapa flotante. Mismo padding (14dp) y mismo
                    // espaciado vertical (spacedBy 8dp) que StageInfoHeaderCard
                    // del perfil, para que el bloque respire igual (sin esto las
                    // líneas quedaban comprimidas respecto al perfil).
                    // Con la jornada cargada, cabecera de la jornada con la tira
                    // de documentación de la web (sin el acceso al mapa y con el
                    // de vuelta a la jornada), como `mapa.html`.
                    val header = stageHeader
                    // Móvil, y tableta en horizontal con poca altura: solo carrera y
                    // etapa, para dejar sitio al mapa (5.6).
                    val config = LocalConfiguration.current
                    val compactHeader = config.smallestScreenWidthDp < 600 ||
                        (config.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE && config.screenHeightDp < 900)
                    Column(
                        Modifier
                            .align(Alignment.TopCenter)
                            .fillMaxWidth()
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (compactHeader) {
                            Surface(
                                shape = RoundedCornerShape(CCRadius.Surface),
                                color = MaterialTheme.colorScheme.surface,
                                shadowElevation = 4.dp,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                MapCompactHeader(raceDay = header?.raceDay ?: rd, race = header?.race ?: race)
                            }
                        } else if (header != null) {
                            StageHeader(
                                data = header,
                                navController = navController,
                                onOfflineAlert = { offlineAlert = it },
                                headerContext = StageHeaderContext.MAP,
                            )
                        } else Surface(
                            shape = MaterialTheme.shapes.large,
                            tonalElevation = 3.dp,
                            shadowElevation = 6.dp,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                StageInfoBlock(
                                    raceDay = rd,
                                    race = race,
                                    onBack = null,
                                )
                            }
                        }
                        // Leyenda de la franja e (i) con los créditos del mapa
                        // (la atribución de MapLibre queda desactivada).
                        WeatherBar(weatherLayer, darkTheme)
                    }
                    // Popup del marcador tocado (nombre + km + cat/altitud),
                    // espejo del bindPopup de Leaflet: anclado SOBRE el pin (en su
                    // posición de pantalla). Tap sobre él lo cierra.
                    tappedMarker?.let { tm ->
                        MarkerPopup(
                            marker = tm,
                            onDismiss = { tappedMarker = null },
                            modifier = Modifier.align(Alignment.TopStart),
                        )
                    }
                }
            }
        }
    }
    }
    }

    offlineAlert?.let { alert ->
        OfflineAccessDialog(
            alert = alert,
            onDismiss = { offlineAlert = null },
            onEnableOffline = {
                offlineAlert = null
                scope.launch { app.offlineManager.enable() }
            },
        )
    }
}

// ─── Capa del tiempo ──────────────────────────────────────────────

private val MapSurfaceShape = RoundedCornerShape(CCRadius.Surface)

/** Marcadores de tiempo sobre el mapa, colocados encima de su punto. No se pulsan. */
@Composable
private fun WeatherMarkersOverlay(layer: RaceWeatherMapLayer, positions: List<Offset?>, bearing: Float) {
    val gap = with(LocalDensity.current) { 10.dp.toPx() }
    Box(Modifier.fillMaxSize()) {
        layer.markers.forEachIndexed { i, m ->
            val p = positions.getOrNull(i) ?: return@forEachIndexed
            WeatherMarkerChip(m, bearing, Modifier.layout { measurable, constraints ->
                val placeable = measurable.measure(constraints.copy(minWidth = 0, minHeight = 0))
                layout(placeable.width, placeable.height) {
                    placeable.place((p.x - placeable.width / 2f).roundToInt(), (p.y - placeable.height - gap).roundToInt())
                }
            })
        }
    }
}

/** Icono, temperatura con la flecha del viento (hacia donde sopla) y hora de paso. */
@Composable
private fun WeatherMarkerChip(m: RaceWeatherMarker, bearing: Float, modifier: Modifier) {
    val (cond, night) = RaceWeatherLogic.condition(m.symbol)
    val time = DateFormatting.formatTimeLocal(m.passUtc).orEmpty()
    val temp = m.tempC.roundToInt()
    val dirs = androidx.compose.ui.res.stringArrayResource(R.array.stage_weather_dir)
    val condText = stringResource(conditionString(cond))
    val km = m.km.toString().removeSuffix(".0").let { if (LocaleHolder.shouldShowEnglishContent) it else it.replace('.', ',') }
    val description = LocaleHolder.t(
        "Km $km, hacia las $time: $condText, $temp grados, viento del ${dirs[RaceWeatherLogic.compassIndex(m.windFromDeg)]}",
        "Km $km, around $time: $condText, $temp degrees, wind from the ${dirs[RaceWeatherLogic.compassIndex(m.windFromDeg)]}",
    )
    Surface(
        shape = MapSurfaceShape,
        shadowElevation = 3.dp,
        color = MaterialTheme.colorScheme.surface,
        modifier = modifier.semantics { contentDescription = description },
    ) {
        Row(
            Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(weatherIconFor(cond, night), contentDescription = null, modifier = Modifier.size(20.dp))
            Column {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("$temp°", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Icon(
                        CCIcons.ArrowUp, contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(start = 2.dp).size(11.dp).rotate(((m.windFromDeg + 180) % 360).toFloat() - bearing),
                    )
                }
                Text(time, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/**
 * Fila bajo la cabecera: leyenda de la franja (si la hay) y botón (i). El panel
 * lleva la línea de MET Norway con la hora de la previsión (con capa) y los
 * créditos del mapa base.
 */
@Composable
private fun WeatherBar(layer: RaceWeatherMapLayer?, darkTheme: Boolean) {
    var open by remember { mutableStateOf(false) }
    val uri = LocalUriHandler.current
    val edge = if (darkTheme) Color.White else Color(0xFF3C4043)
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (layer != null && layer.stripes.isNotEmpty()) {
                Surface(shape = MapSurfaceShape, shadowElevation = 3.dp, color = MaterialTheme.colorScheme.surface) {
                    Row(
                        Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(LocaleHolder.t("Viento lateral", "Crosswind"), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                        listOf(
                            1 to LocaleHolder.t("Moderado", "Moderate"),
                            2 to LocaleHolder.t("Fuerte", "Strong"),
                            3 to LocaleHolder.t("Muy fuerte", "Very strong"),
                        ).forEach { (c, label) ->
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Box(Modifier.width(16.dp).height(5.dp).background(Color(WeatherStripeColors.getValue(c))).border(1.dp, edge))
                                Text(label, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.weight(1f))
            Surface(
                shape = MapSurfaceShape, shadowElevation = 3.dp, color = MaterialTheme.colorScheme.surface,
                modifier = Modifier.size(34.dp).clickable(onClickLabel = LocaleHolder.t("Créditos del mapa", "Map credits")) { open = !open },
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(CCIcons.Info, contentDescription = LocaleHolder.t("Créditos del mapa", "Map credits"), modifier = Modifier.size(20.dp))
                }
            }
        }
        if (open) {
            Surface(shape = MapSurfaceShape, shadowElevation = 3.dp, color = MaterialTheme.colorScheme.surface, modifier = Modifier.widthIn(max = 280.dp)) {
                Column(Modifier.padding(horizontal = 12.dp, vertical = 9.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    val link = SpanStyle(color = MaterialTheme.colorScheme.primary)
                    if (layer != null) {
                        val time = layer.issuedAt?.let { DateFormatting.formatTimeLocal(it) }
                        Text(
                            buildAnnotatedString {
                                withStyle(link) { append(LocaleHolder.t("Datos de MET Norway", "Data from MET Norway")) }
                                if (time != null) append(LocaleHolder.t(", previsión de las $time", ", forecast issued at $time"))
                            },
                            fontSize = 12.sp,
                            modifier = Modifier.clickable { uri.openUri("https://www.met.no/en") },
                        )
                    }
                    Text(
                        buildAnnotatedString { withStyle(link) { append("© OpenFreeMap © OpenMapTiles © OpenStreetMap") } },
                        fontSize = 12.sp,
                        modifier = Modifier.clickable { uri.openUri("https://www.openstreetmap.org/copyright") },
                    )
                }
            }
        }
    }
}

// ─── Proyección de marcadores ─────────────────────────────────────

private fun buildMarkers(ctx: android.content.Context, rd: RaceDay, race: Race?, pts: List<RoutePoint>): List<MapMarker> {
    val result = ArrayList<MapMarker>()
    val theme = ProfileThemes.colors(ProfileThemes.name(race?.slug, rd.slug))
    val total = rd.distanceKm ?: 0.0
    val summits = (rd.profileSummits ?: emptyList()).filter { it.km != null }
    val isTt = rd.primaryType == "itt" || rd.primaryType == "ttt"
    val sprints = (rd.profileWaypoints ?: emptyList()).filter {
        it.km != null && if (isTt) it.type == "intermediate_split"
        else it.type == "intermediate_sprint" || it.type == "bonus_sprint"
    }
    val sectors = (rd.profileWaypoints ?: emptyList()).filter {
        it.km != null && (it.type == "cobblestone" || it.type == "sterrato")
    }

    val kmUnit = if (LocaleHolder.shouldShowEnglishContent) "km" else " km"

    pts.firstOrNull()?.let {
        result.add(MapMarker("start", LatLng(it.lat, it.lon), ColorStart.toArgb(),
            "▶", ctx.getString(R.string.map_start), "km 0"))
    }
    pts.lastOrNull()?.let {
        val finishKm = if (total > 0) "km ${total.roundToInt()}" else null
        result.add(MapMarker("finish", LatLng(it.lat, it.lon), ColorFinish.toArgb(),
            "■", ctx.getString(R.string.map_finish), finishKm))
    }

    summits.forEach { s ->
        val km = s.km ?: return@forEach
        val ll = RouteMapLogic.markerLatLng(pts, km, total, s.altitude?.toDouble()) ?: return@forEach
        val cat = if (s.category != null && s.category != "M") ", ${ctx.getString(R.string.map_cat)} ${s.category}" else ""
        val alt = s.altitude?.let { ", ${formatAltMap(it)}" } ?: ""
        val title = s.name ?: ctx.getString(R.string.profile_climb_fallback)
        result.add(MapMarker("summit-$km-${s.name}", ll, theme.cima.toArgb(),
            summitGlyph(s.category), title, "${km.roundToInt()}$kmUnit$cat$alt"))
    }
    sprints.forEach { w ->
        val km = w.km ?: return@forEach
        val ll = RouteMapLogic.kmToLatLng(pts, km, total) ?: return@forEach
        val label = waypointLabelFor(ctx, w.type)
        result.add(MapMarker("wp-$km-${w.type}", ll, waypointColor(w.type, theme).toArgb(),
            waypointMapGlyph(w.type), w.name ?: label, "$label, ${km.roundToInt()}$kmUnit",
            glyphColor = waypointGlyphColor(w.type, theme).toArgb()))
    }
    sectors.forEach { w ->
        val km = w.km ?: return@forEach
        val ll = RouteMapLogic.kmToLatLng(pts, km, total) ?: return@forEach
        val label = waypointLabelFor(ctx, w.type)
        result.add(MapMarker("sec-$km-${w.type}", ll, waypointColor(w.type, theme).toArgb(),
            waypointMapGlyph(w.type), w.name ?: label, "$label, ${km.roundToInt()}$kmUnit",
            glyphColor = waypointGlyphColor(w.type, theme).toArgb()))
    }
    return result
}

/** Label de tipo de waypoint resuelto con Context (no-Composable; para callouts). */
private fun waypointLabelFor(ctx: android.content.Context, type: String): String = when (type) {
    "intermediate_sprint" -> ctx.getString(R.string.profile_waypoint_intermediate_sprint)
    "bonus_sprint" -> ctx.getString(R.string.profile_waypoint_bonus_sprint)
    "intermediate_split" -> ctx.getString(R.string.profile_waypoint_intermediate_split)
    "cobblestone" -> ctx.getString(R.string.profile_waypoint_cobblestone)
    "sterrato" -> ctx.getString(R.string.profile_waypoint_sterrato)
    else -> type
}

// ─── Hoja de Puntos clave: el panel de la ficha de jornada ─────────

@Composable
private fun KeyPointsSheet(rd: RaceDay, selection: ProfileSelection, onRowTap: (GuideRow, String) -> Unit) {
    val data = remember(rd) { keyPointsFor(rd) }
    // La hoja inferior ya es la superficie: sin tarjeta interior para evitar
    // una caja dentro de otra (mismo criterio que iOS).
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(bottom = 24.dp),
    ) {
        if (data == null) {
            Text(
                text = stringResource(R.string.map_key_points_empty),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
            )
        } else {
            KeyPointsPanel(
                raceDay = rd,
                data = data,
                selection = selection,
                interactive = true,
                onRowTap = onRowTap,
                scrollable = false,
                surface = false,
            )
        }
    }
}

/** Puntos de la traza entre dos km oficiales (escalados al GPX), con sus extremos. */
private fun routeSegment(pts: List<RoutePoint>, fromKm: Double, toKm: Double, total: Double): List<LatLng> {
    val gpxTotal = pts.lastOrNull()?.km ?: 0.0
    val scale = if (total > 0) gpxTotal / total else 1.0
    val inner = pts.filter { it.km >= fromKm * scale && it.km <= toKm * scale }.map { LatLng(it.lat, it.lon) }
    return listOfNotNull(RouteMapLogic.kmToLatLng(pts, fromKm, total)) + inner +
        listOfNotNull(RouteMapLogic.kmToLatLng(pts, toKm, total))
}

@Composable
private fun MarkerPopup(
    marker: TappedMarker,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    // Posicionado SOBRE el pin: el ancla (TopStart) + offset = posición de
    // pantalla del pin, centrado en horizontal (−ancho/2) y elevado por encima
    // (−alto − 14dp de separación). Se mide el tamaño propio para centrar.
    var size by remember { mutableStateOf(IntSize.Zero) }
    val gap = with(LocalDensity.current) { 14.dp.roundToPx() }
    Surface(
        shape = MaterialTheme.shapes.medium,
        tonalElevation = 3.dp,
        shadowElevation = 6.dp,
        modifier = modifier
            .onSizeChanged { size = it }
            .offset {
                IntOffset(
                    x = (marker.screenX.roundToInt() - size.width / 2).coerceAtLeast(0),
                    y = (marker.screenY.roundToInt() - size.height - gap).coerceAtLeast(0),
                )
            }
            .clickable(onClick = onDismiss),
    ) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
            Text(
                text = marker.title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
            )
            marker.subtitle?.takeIf { it.isNotEmpty() }?.let {
                Text(
                    text = it,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun RouteMapError(onRetry: () -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = stringResource(R.string.map_load_error),
                style = MaterialTheme.typography.titleMedium,
            )
            OutlinedButton(
                onClick = onRetry,
                shape = androidx.compose.foundation.shape.RoundedCornerShape(CCRadius.Control),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.onSurface),
            ) { Text(stringResource(R.string.map_retry)) }
        }
    }
}

// ─── Formato (idioma de CONTENIDO, igual que el perfil) ───────────

private fun formatAltMap(meters: Int): String {
    return if (meters >= 1000) {
        val sep = if (LocaleHolder.shouldShowEnglishContent) ',' else '.'
        "${meters / 1000}${sep}${"%03d".format(meters % 1000)} m"
    } else "$meters m"
}



/**
 * Cabecera mínima del mapa en el móvil: logo, carrera y categoría y, debajo,
 * la etapa con su distancia y desnivel. Sin fecha, localidad, tipo ni tira de
 * documentos: se vuelve a la jornada con la flecha de atrás. Espejo de
 * `MapCompactHeader` en iOS.
 */
@Composable
private fun MapCompactHeader(raceDay: RaceDay, race: Race?) {
    Row(
        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (!race?.logoUrl.isNullOrBlank()) RaceLogo(race?.logoUrl, size = 28.dp)
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = race?.localizedName.orEmpty(),
                    style = CCText.S16,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                val category = RaceLogic.uciCategoryName(race?.uciCategory)
                if (category.isNotBlank()) {
                    Text(category, style = CCText.S12, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, softWrap = false)
                }
            }
            val parts = listOfNotNull(raceDay.stageLabel, raceDay.distanceFormatted, raceDay.elevationGainFormatted).filter { it.isNotBlank() }
            if (parts.isNotEmpty()) {
                Text(
                    text = metaSeparated(parts.joinToString(" · ")),
                    inlineContent = metaSeparatorContent(),
                    style = CCText.S12,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

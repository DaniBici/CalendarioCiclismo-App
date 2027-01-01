package app.calendariociclismo.android.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/**
 * Iconos de la familia de la web (Lucide, de trazo de 2 sobre 24) como
 * `ImageVector`, para que Android, iOS y la web compartan los mismos. Los de
 * la barra inferior (`Tab…`) usan los vectores exactos de la barra de la web.
 * Generado desde los SVG; no editar a mano los trazados.
 */
object CCIcons {
    private fun icon(name: String, fill: Int, vararg paths: String): ImageVector {
        val builder = ImageVector.Builder(name = name, defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        val black = SolidColor(Color.Black)
        for (d in paths) {
            builder.addPath(
                pathData = addPathNodes(d),
                fill = if (fill > 0) black else null,
                stroke = if (fill < 2) black else null,
                strokeLineWidth = 1.6f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
                pathFillType = PathFillType.EvenOdd,
            )
        }
        return builder.build()
    }

    val ChevronRight: ImageVector by lazy { icon("ChevronRight", 0, "m9 18 6-6-6-6") }
    val ChevronLeft: ImageVector by lazy { icon("ChevronLeft", 0, "m15 18-6-6 6-6") }
    val ChevronDown: ImageVector by lazy { icon("ChevronDown", 0, "m6 9 6 6 6-6") }
    val ChevronUp: ImageVector by lazy { icon("ChevronUp", 0, "m18 15-6-6-6 6") }
    val ArrowLeft: ImageVector by lazy { icon("ArrowLeft", 0, "m12 19-7-7 7-7", "M19 12H5") }
    val ArrowRight: ImageVector by lazy { icon("ArrowRight", 0, "M5 12h14", "m12 5 7 7-7 7") }
    val ArrowUp: ImageVector by lazy { icon("ArrowUp", 0, "m5 12 7-7 7 7", "M12 19V5") }
    val Trophy: ImageVector by lazy { icon("Trophy", 0, "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2", "M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2", "M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3", "M4 22h16", "M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z", "M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3") }
    val Bell: ImageVector by lazy { icon("Bell", 0, "M10.268 21a2 2 0 0 0 3.464 0", "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326") }
    val BellFilled: ImageVector by lazy { icon("BellFilled", 1, "M10.268 21a2 2 0 0 0 3.464 0", "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326") }
    val Map: ImageVector by lazy { icon("Map", 0, "M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z", "M15 5.764v15", "M9 3.236v15") }
    val Calendar: ImageVector by lazy { icon("Calendar", 0, "M8 2v3", "M16 2v3", "M5,3 H19 A2 2 0 0 1 21,5 V19 A2 2 0 0 1 19,21 H5 A2 2 0 0 1 3,19 V5 A2 2 0 0 1 5,3 Z", "M3 9h18") }
    val Timer: ImageVector by lazy { icon("Timer", 0, "M10,2 L14,2", "M12,14 L15,11", "M20,14 A8 8 0 1 1 4,14 A8 8 0 1 1 20,14 Z") }
    val Close: ImageVector by lazy { icon("Close", 0, "M18 6 6 18", "m6 6 12 12") }
    val File: ImageVector by lazy { icon("File", 0, "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z", "M14 2v5a1 1 0 0 0 1 1h5") }
    val Globe: ImageVector by lazy { icon("Globe", 0, "M22,12 A10 10 0 1 1 2,12 A10 10 0 1 1 22,12 Z", "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20", "M2 12h20") }
    val Instagram: ImageVector by lazy { icon("Instagram", 0, "M7,2 H17 A5 5 0 0 1 22,7 V17 A5 5 0 0 1 17,22 H7 A5 5 0 0 1 2,17 V7 A5 5 0 0 1 7,2 Z", "M16,12 A4 4 0 1 1 8,12 A4 4 0 1 1 16,12 Z", "M17.5 6.5h.01") }
    val BrandX: ImageVector by lazy { icon("BrandX", 2, "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z") }
    val TikTok: ImageVector by lazy { icon("TikTok", 2, "M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z") }
    val ListFilter: ImageVector by lazy { icon("ListFilter", 0, "M2 5h20", "M6 12h12", "M9 19h6") }
    val Check: ImageVector by lazy { icon("Check", 0, "M20 6 9 17l-5-5") }
    val TrendingUp: ImageVector by lazy { icon("TrendingUp", 0, "M16 7h6v6", "m22 7-8.5 8.5-5-5L2 17") }
    val Info: ImageVector by lazy { icon("Info", 0, "M22,12 A10 10 0 1 1 2,12 A10 10 0 1 1 22,12 Z", "M12 16v-4", "M12 8h.01") }
    val Mountain: ImageVector by lazy { icon("Mountain", 0, "m8 3 4 8 5-5 5 15H2z") }
    val ArrowRightLeft: ImageVector by lazy { icon("ArrowRightLeft", 0, "m16 3 4 4-4 4", "M20 7H4", "m8 21-4-4 4-4", "M4 17h16") }
    val Grip: ImageVector by lazy { icon("Grip", 0, "M13,5 A1 1 0 1 1 11,5 A1 1 0 1 1 13,5 Z", "M20,5 A1 1 0 1 1 18,5 A1 1 0 1 1 20,5 Z", "M6,5 A1 1 0 1 1 4,5 A1 1 0 1 1 6,5 Z", "M13,12 A1 1 0 1 1 11,12 A1 1 0 1 1 13,12 Z", "M20,12 A1 1 0 1 1 18,12 A1 1 0 1 1 20,12 Z", "M6,12 A1 1 0 1 1 4,12 A1 1 0 1 1 6,12 Z", "M13,19 A1 1 0 1 1 11,19 A1 1 0 1 1 13,19 Z", "M20,19 A1 1 0 1 1 18,19 A1 1 0 1 1 20,19 Z", "M6,19 A1 1 0 1 1 4,19 A1 1 0 1 1 6,19 Z") }
    val FileText: ImageVector by lazy { icon("FileText", 0, "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z", "M14 2v5a1 1 0 0 0 1 1h5", "M10 9H8", "M16 13H8", "M16 17H8") }
    val Tv: ImageVector by lazy { icon("Tv", 0, "m17 2-5 5-5-5", "M4,7 H20 A2 2 0 0 1 22,9 V20 A2 2 0 0 1 20,22 H4 A2 2 0 0 1 2,20 V9 A2 2 0 0 1 4,7 Z") }
    val TvOff: ImageVector by lazy { icon("TvOff", 0, "M12 17v4", "M17 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 1.184-1.826", "m2 2 20 20", "M8 21h8", "M8.656 3H20a2 2 0 0 1 2 2v10a2 2 0 0 1-.293 1.042") }
    /** Bandera de cuadros de la web: mástil y contorno de trazo y cuatro cuadros rellenos. */
    val Flag: ImageVector by lazy {
        val black = SolidColor(Color.Black)
        val builder = ImageVector.Builder(name = "Flag", defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        for (d in listOf("M4 21V3", "M4 5c3-1.8 5.7-1.45 8.3-.52 3.05 1.1 5.85 1.18 8.7-.58v9.6c-2.85 1.76-5.65 1.68-8.7.58-2.6-.93-5.3-1.28-8.3.52V5Z")) {
            builder.addPath(
                pathData = addPathNodes(d), stroke = black, strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
            )
        }
        builder.addPath(pathData = addPathNodes("M4.85 4.58c1.35-.55 2.67-.63 3.95-.48v4.75c-1.28-.15-2.6-.07-3.95.48V4.58Zm7.45-.1c1.52.55 2.98.82 4.4.63v4.74c-1.42.19-2.88-.08-4.4-.63V4.48ZM8.8 8.85c1.14.13 2.3.43 3.5.86v4.75c-1.2-.43-2.36-.73-3.5-.86V8.85Zm7.9 1c1.45-.19 2.87-.68 4.3-1.56v4.75c-1.43.88-2.85 1.37-4.3 1.56V9.85Z"), fill = black)
        builder.build()
    }
    val Search: ImageVector by lazy { icon("Search", 0, "m21 21-4.34-4.34", "M19,11 A8 8 0 1 1 3,11 A8 8 0 1 1 19,11 Z") }
    val FileDown: ImageVector by lazy { icon("FileDown", 0, "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z", "M14 2v5a1 1 0 0 0 1 1h5", "M12 18v-6", "m9 15 3 3 3-3") }
    val CircleX: ImageVector by lazy { icon("CircleX", 0, "M22,12 A10 10 0 1 1 2,12 A10 10 0 1 1 22,12 Z", "m15 9-6 6", "m9 9 6 6") }
    val Moon: ImageVector by lazy { icon("Moon", 0, "M9.44 3.37 A8 8 0 0 0 20.63 14.56 A9 9 0 1 1 9.44 3.37 Z") }
    val Settings: ImageVector by lazy { icon("Settings", 0, "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915", "M15,12 A3 3 0 1 1 9,12 A3 3 0 1 1 15,12 Z") }
    val MapPin: ImageVector by lazy { icon("MapPin", 0, "M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0", "M15,10 A3 3 0 1 1 9,10 A3 3 0 1 1 15,10 Z") }
    val Heart: ImageVector by lazy { icon("Heart", 0, "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5") }
    val HeartFilled: ImageVector by lazy { icon("HeartFilled", 1, "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5") }
    val CalendarX: ImageVector by lazy { icon("CalendarX", 0, "M8 2v3", "M16 2v3", "M5,3 H19 A2 2 0 0 1 21,5 V19 A2 2 0 0 1 19,21 H5 A2 2 0 0 1 3,19 V5 A2 2 0 0 1 5,3 Z", "M3 9h18", "m14 13-4 4", "m10 13 4 4") }
    val Message: ImageVector by lazy { icon("Message", 0, "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z", "M7 11h10", "M7 15h6", "M7 7h8") }
    val ArrowUpDown: ImageVector by lazy { icon("ArrowUpDown", 0, "m21 16-4 4-4-4", "M17 20V4", "m3 8 4-4 4 4", "M7 4v16") }
    val RotateCw: ImageVector by lazy { icon("RotateCw", 0, "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8", "M21 3v5h-5") }
    val Medal: ImageVector by lazy { icon("Medal", 0, "M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15", "M11 12 5.12 2.2", "m13 12 5.88-9.8", "M8 7h8", "M17,17 A5 5 0 1 1 7,17 A5 5 0 1 1 17,17 Z", "M12 18v-2h-.5") }
    val Sun: ImageVector by lazy { icon("Sun", 0, "M16,12 A4 4 0 1 1 8,12 A4 4 0 1 1 16,12 Z", "M12 2v2", "M12 20v2", "m4.93 4.93 1.41 1.41", "m17.66 17.66 1.41 1.41", "M2 12h2", "M20 12h2", "m6.34 17.66-1.41 1.41", "m19.07 4.93-1.41 1.41") }
    val Rewind: ImageVector by lazy { icon("Rewind", 0, "M12 6a2 2 0 0 0-3.414-1.414l-6 6a2 2 0 0 0 0 2.828l6 6A2 2 0 0 0 12 18z", "M22 6a2 2 0 0 0-3.414-1.414l-6 6a2 2 0 0 0 0 2.828l6 6A2 2 0 0 0 22 18z") }
    val CircleCheck: ImageVector by lazy { icon("CircleCheck", 0, "M22,12 A10 10 0 1 1 2,12 A10 10 0 1 1 22,12 Z", "m16 9-5.5 5.5L8 12") }
    val Contrast: ImageVector by lazy { icon("Contrast", 0, "M22,12 A10 10 0 1 1 2,12 A10 10 0 1 1 22,12 Z", "M12 18a6 6 0 0 0 0-12z") }
    val TabToday: ImageVector by lazy { icon("TabToday", 2, "M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2Zm0 16H5V9h14v11ZM7 11h5v5H7Z") }
    val TabResults: ImageVector by lazy { icon("TabResults", 0, "M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z") }
    val TabVideos: ImageVector by lazy { icon("TabVideos", 0, "M4,4 H20 A2 2 0 0 1 22,6 V18 A2 2 0 0 1 20,20 H4 A2 2 0 0 1 2,18 V6 A2 2 0 0 1 4,4 Z", "M10 9l5 3-5 3z") }
    val TabTransfers: ImageVector by lazy { icon("TabTransfers", 0, "M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3") }
    // Pavé (5.6): Lucide `grid-3x3`, el mismo icono en mapa, perfil y documento.
    val Grid3x3: ImageVector by lazy { icon("Grid3x3", 0, "M5,3 H19 A2 2 0 0 1 21,5 V19 A2 2 0 0 1 19,21 H5 A2 2 0 0 1 3,19 V5 A2 2 0 0 1 5,3 Z", "M3 9h18", "M3 15h18", "M9 3v18", "M15 3v18") }
    // Próximas (5.6): Lucide `calendar-clock`.
    val TabUpcoming: ImageVector by lazy { icon("TabUpcoming", 0, "M16 14v2.2l1.6 1", "M16 2v4", "M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5", "M3 10h5", "M8 2v4", "M22,16 A6 6 0 1 1 10,16 A6 6 0 1 1 22,16 Z") }
    // Equipos (6.0): Lucide `users`, el icono de Equipos en la navegación de la web.
    val TabTeams: ImageVector by lazy { icon("TabTeams", 0, "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M13,7 A4 4 0 1 1 5,7 A4 4 0 1 1 13,7 Z", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75") }
    val TabCalendar: ImageVector by lazy { icon("TabCalendar", 0, "M5,4 H19 A2 2 0 0 1 21,6 V20 A2 2 0 0 1 19,22 H5 A2 2 0 0 1 3,20 V6 A2 2 0 0 1 5,4 Z", "M16 2v4M8 2v4M3 10h18") }
    // Tira de documentos: los iconos de la web (`_ACT_SVGS` de js/shared.js).
    val AssetStartOrder: ImageVector by lazy { icon("AssetStartOrder", 0, "M20,13 A8 8 0 1 1 4,13 A8 8 0 1 1 20,13 Z", "M12 9v4l2 2", "M5 3 2 6", "m22 6-3-3", "M12 5V3", "M10 2h4") }
    val AssetRoadbook: ImageVector by lazy { icon("AssetRoadbook", 0, "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2", "M9,2 H15 A1 1 0 0 1 16,3 V5 A1 1 0 0 1 15,6 H9 A1 1 0 0 1 8,5 V3 A1 1 0 0 1 9,2 Z") }
    val AssetTechnicalGuide: ImageVector by lazy { icon("AssetTechnicalGuide", 0, "M4 3h11l5 5v13H4z", "M14 3v6h6", "M8 13h8M8 17h6") }
    val AssetPorts: ImageVector by lazy { icon("AssetPorts", 0, "m8 3-4 4 4 4", "m16 3 4 4-4 4", "M4,7 L20,7", "m8 17-4 4 4 4", "m16 17 4 4-4 4", "M4,21 L20,21") }
    val AssetSterrato: ImageVector by lazy { icon("AssetSterrato", 0, "M11.5,15 A4.5 3 0 1 1 2.5,15 A4.5 3 0 1 1 11.5,15 Z", "M21,15 A4 2.8 0 1 1 13,15 A4 2.8 0 1 1 21,15 Z", "M17,9 A4.5 3 0 1 1 8,9 A4.5 3 0 1 1 17,9 Z") }
    // Próximas: reloj (Horarios / botón Hoy) y recorrido (puntos unidos, Lucide `route`).
    // Alineación del equipo en Calendario previsto: Lucide `users`.
    val Users: ImageVector by lazy { icon("Users", 0, "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M13,7 A4 4 0 1 1 5,7 A4 4 0 1 1 13,7 Z", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75") }
    val Clock: ImageVector by lazy { icon("Clock", 0, "M22,12 A10 10 0 1 1 2,12 A10 10 0 1 1 22,12 Z", "M12 6v6l4 2") }
    val Route: ImageVector by lazy { icon("Route", 0, "M9,19 A3 3 0 1 1 3,19 A3 3 0 1 1 9,19 Z", "M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15", "M21,5 A3 3 0 1 1 15,5 A3 3 0 1 1 21,5 Z") }
    // Tiempo: los iconos de la columna «Tiempo» de la web (`PATHS` de js/stage/weather.js).
    val WeatherSun: ImageVector by lazy { icon("WeatherSun", 0, "M16,12 A4 4 0 1 1 8,12 A4 4 0 1 1 16,12 Z", "M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41") }
    val WeatherMoon: ImageVector by lazy { icon("WeatherMoon", 0, "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z") }
    val WeatherCloud: ImageVector by lazy { icon("WeatherCloud", 0, "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z") }
    val WeatherCloudSun: ImageVector by lazy { icon("WeatherCloudSun", 0, "M12 2v2m-7.07.93 1.41 1.41M20 12h2m-2.93-7.07-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z") }
    val WeatherCloudMoon: ImageVector by lazy { icon("WeatherCloudMoon", 0, "M13 16a3 3 0 0 1 0 6H7a5 5 0 1 1 4.9-6Z", "M10.1 9A6 6 0 0 1 16 4a4.24 4.24 0 0 0 6 6 6 6 0 0 1-3 5.197") }
    val WeatherCloudRain: ImageVector by lazy { icon("WeatherCloudRain", 0, "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 14v6M8 14v6M12 16v6") }
    val WeatherCloudDrizzle: ImageVector by lazy { icon("WeatherCloudDrizzle", 0, "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M8 19v1M8 14v1M16 19v1M16 14v1M12 21v1M12 16v1") }
    val WeatherCloudLightning: ImageVector by lazy { icon("WeatherCloudLightning", 0, "M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973M13 12l-3 5h4l-3 5") }
    val WeatherCloudSnow: ImageVector by lazy { icon("WeatherCloudSnow", 0, "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01") }
    val WeatherCloudHail: ImageVector by lazy { icon("WeatherCloudHail", 0, "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 14v2M8 14v2M16 20h.01M8 20h.01M12 16v2M12 22h.01") }
    val WeatherCloudFog: ImageVector by lazy { icon("WeatherCloudFog", 0, "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 17H7M17 21H9") }
    val WeatherCloudSunRain: ImageVector by lazy { icon("WeatherCloudSunRain", 0, "M12 2v2m-7.07.93 1.41 1.41M20 12h2m-2.93-7.07-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M3 20a5 5 0 1 1 8.9-4H13a3 3 0 0 1 2 5.24M11 20v2M7 19v2") }
    val WeatherCloudMoonRain: ImageVector by lazy { icon("WeatherCloudMoonRain", 0, "M11 20v2M7 19v2M3 20a5 5 0 1 1 8.9-4H13a3 3 0 0 1 2 5.24", "M18.376 14.512a6 6 0 0 0 3.461-4.127c.148-.625-.659-.97-1.248-.714a4 4 0 0 1-5.259-5.26c.255-.589-.09-1.395-.716-1.248a6 6 0 0 0-4.594 5.36") }
}

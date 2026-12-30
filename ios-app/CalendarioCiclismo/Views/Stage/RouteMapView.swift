import SwiftUI
import MapKit

// MARK: - Marker model (mapa)

/// Punto-clave proyectado sobre el mapa: coordenada + estilo (color/letra) +
/// metadatos para el callout. Reutiliza la MISMA semántica de color/letra que
/// `ChartMarker` del perfil (`ElevationProfileView`), de modo que los pines del
/// mapa y los círculos del perfil hablan el mismo lenguaje visual.
private struct RouteMarker: Identifiable {
    enum Kind {
        case start
        case finish
        case summit(ProfileSummit)
        case waypoint(ProfileWaypoint)
    }
    let id: String
    let coordinate: CLLocationCoordinate2D
    let kind: Kind
    let theme: ProfileTheme
    /// Texto del popup (nombre + km + categoría/altitud), ya localizado.
    let calloutTitle: String
    let calloutSubtitle: String?

    var color: Color {
        switch kind {
        case .start:  return .routeStartGreen
        case .finish: return .routeFinishRed
        case .summit: return theme.colors.cima
        case .waypoint(let wp):
            switch wp.type {
            case "bonus_sprint":        return theme.colors.bonus
            case "intermediate_sprint": return theme.colors.sprint
            case "intermediate_split":  return Color(red: 0.10, green: 0.36, blue: 0.66)
            case "cobblestone":         return Color(white: 0.55)
            case "sterrato":            return Color(red: 0.77, green: 0.59, blue: 0.35)
            default:                    return .gray
            }
        }
    }

    var glyphColor: Color {
        switch kind {
        case .waypoint(let wp):
            switch wp.type {
            case "bonus_sprint":        return theme.colors.bonusText
            case "intermediate_sprint": return theme.colors.sprintText
            default:                    return .white
            }
        default: return .white
        }
    }

    /// Glyph del centro del pin. Salida ▶ y meta ■, como Android; el ▶ lleva
    /// el selector de variante de texto (U+FE0E) para que iOS no lo pinte como
    /// emoji. El resto usa letra (cat. de puerto, S/B) o símbolo para
    /// sprint-intermedio/sectores.
    var glyph: PinGlyph {
        switch kind {
        case .start:  return .text("\u{25B6}\u{FE0E}")
        case .finish: return .text("\u{25A0}")
        case .summit(let s):
            return .text((s.category != nil && s.category != "M") ? s.category! : "•")
        case .waypoint(let wp):
            switch wp.type {
            case "bonus_sprint":        return .text("B")
            case "intermediate_sprint": return .text("S")
            case "intermediate_split":  return .symbol("stopwatch.fill")
            case "cobblestone":         return .symbol("square.grid.3x3.fill")
            case "sterrato":            return .symbol("circle.dotted")
            default:                    return .text("?")
            }
        }
    }

    enum PinGlyph {
        case text(String)
        case symbol(String)
    }
}

// MARK: - Pin view

/// Pin circular: círculo de color con halo blanco + glyph centrado. Mismo
/// lenguaje visual que los círculos del perfil de elevación.
private struct RoutePinView: View {
    let marker: RouteMarker

    var body: some View {
        ZStack {
            Circle()
                .fill(.white)
                .frame(width: 26, height: 26)
                .shadow(color: .black.opacity(0.25), radius: 2, x: 0, y: 1)
            Circle()
                .fill(marker.color)
                .frame(width: 22, height: 22)
            switch marker.glyph {
            case .text(let s):
                Text(s)
                    .ccFont(.s12, weight: .bold)
                    .foregroundStyle(marker.glyphColor)
            case .symbol(let name):
                Image(ccSymbol: name)
                    .font(.cc(10, weight: .bold))
                    .foregroundStyle(marker.glyphColor)
            }
        }
        .accessibilityLabel(marker.calloutTitle)
    }
}

// MARK: - Cabecera compacta (iPhone)

/// Cabecera mínima del mapa en iPhone: logo, carrera y categoría y, debajo,
/// la etapa con su distancia y desnivel. Sin fecha, localidad, tipo ni tira de
/// documentos: se vuelve a la jornada con la flecha de atrás.
private struct MapCompactHeader: View {
    let raceDay: RaceDay
    let race: Race?

    var body: some View {
        HStack(spacing: 10) {
            if race?.logoUrl?.isEmpty == false {
                RaceLogo(race?.logoUrl, size: 28, placeholder: false)
            }
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(race?.localizedName ?? "")
                        .ccFont(.s16, weight: .semibold)
                        .lineLimit(1)
                    let category = RaceLogic.uciCategoryName(race?.uciCategory)
                    if !category.isEmpty {
                        Text(category)
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(1)
                            .fixedSize()
                    }
                }
                let parts = [raceDay.stageLabel, raceDay.distanceFormatted, raceDay.elevationGainFormatted]
                    .compactMap { $0 }.filter { !$0.isEmpty }
                if !parts.isEmpty {
                    MetaSeparator.text(parts.joined(separator: " · "))
                        .ccFont(.s12)
                        .monospacedDigit()
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(1)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Callout (popup del marcador, espejo del bindPopup de Leaflet)

private struct RouteCallout: View {
    let marker: RouteMarker

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(marker.calloutTitle)
                .ccFont(.s14, weight: .semibold)
                .lineLimit(2)
            if let sub = marker.calloutSubtitle, !sub.isEmpty {
                Text(sub)
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 7)
        .frame(maxWidth: 220, alignment: .leading)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: AppTheme.Radius.surface))
        .shadow(color: .black.opacity(0.18), radius: 5, x: 0, y: 2)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Capa del tiempo (franjas, flechas y marcadores)

/// Colores de las tres clases de viento lateral, iguales en la web y Android.
private let weatherStripeColors: [Int: Color] = [1: Color(hex: "F5C542"), 2: Color(hex: "E8590C"), 3: Color(hex: "8E1B4F")]

/// Franja ya desplazada para la escala actual de la cámara.
private struct WeatherStripeLine: Identifiable {
    let id: Int
    let c: Int
    let coords: [CLLocationCoordinate2D]
}

/// Flecha de viento sobre el trazado: tamaño fijo, hacia donde sopla y desplazada
/// 16 pt en su propia dirección (cae a sotavento de la franja).
private struct WeatherArrowView: View {
    let degrees: Double
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        let dark = colorScheme == .dark
        Image(systemName: "arrow.up")
            .font(.system(size: 16, weight: .heavy))
            .foregroundStyle(dark ? Color.white : Color(hex: "202124"))
            .shadow(color: dark ? .black : .white, radius: 0.5)
            .shadow(color: dark ? .black : .white, radius: 1.5)
            .offset(y: -16)
            .frame(width: 52, height: 52)
            .rotationEffect(.degrees(degrees))
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

/// Marcador de tiempo: icono, temperatura con la flecha del viento y hora de paso.
/// No se pulsa.
private struct WeatherMarkerView: View {
    let marker: RaceWeatherMapRow.Points.Marker
    let heading: Double

    var body: some View {
        let time = DateFormatting.formatTimeLocal(marker.passUtc) ?? ""
        HStack(spacing: 6) {
            Image(ccSymbol: RaceWeatherLogic.symbolInfo(marker.symbol).name)
                .font(.system(size: 20))
                .symbolRenderingMode(.monochrome)
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 2) {
                    Text("\(Int(marker.tempC.rounded()))°")
                        .ccFont(.s12, weight: .bold)
                        .monospacedDigit()
                    Image(systemName: "arrow.up")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(AppTheme.textMuted)
                        .rotationEffect(.degrees(marker.windFromDeg + 180 - heading))
                }
                Text(time)
                    .ccFont(.s12)
                    .monospacedDigit()
                    .foregroundStyle(AppTheme.textMuted)
            }
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .ccCardSurface()
        .padding(.bottom, 10)
        .allowsHitTesting(false)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(RaceWeatherLogic.markerAccessibilityLabel(marker, time: time, english: LocaleService.isEnglish))
    }
}

// MARK: - Main view

/// Mapa del recorrido de una etapa: gemelo del perfil de elevación pero con un
/// mapa MapKit a pantalla completa en lugar del gráfico. La línea sale del GPX
/// crudo (`raceDay.routeGpxUrl`, Supabase Storage); los marcadores de
/// `profileSummits`/`profileWaypoints` se proyectan por km sobre la traza con
/// `RouteMapLogic`. Header de etapa flotante arriba + bottom sheet con Puntos
/// clave, el mismo panel de la ficha de jornada. Espejo nativo de `js/mapa-pub.js`.
struct RouteMapView: View {
    let raceDay: RaceDay
    let race: Race?

    @State private var loadState: LoadState = .loading
    @State private var points: [RoutePoint] = []
    @State private var markers: [RouteMarker] = []
    @State private var lineCoords: [CLLocationCoordinate2D] = []
    @State private var camera: MapCameraPosition = .automatic
    @State private var detent: PresentationDetent = .height(180)
    // Marcador seleccionado (tap) → muestra un callout con nombre + km +
    // categoría/altitud, igual que el popup de Leaflet en la web. nil = ninguno.
    @State private var selectedMarkerId: String?
    @State private var showAllKeyPoints = false
    /// Fila de Puntos clave pulsada y su punto en la traza.
    @State private var selectedRowID: String?
    @State private var routeCursor: CLLocationCoordinate2D?
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Datos de la jornada para la cabecera con su tira de documentación.
    @State private var stage = StageDetailViewModel()
    @State private var safariURL: URL?
    @State private var quickLookURL: URL?
    @State private var offlineAlert: OfflineAccessAlert?
    /// Capa del «Mapa del tiempo» (nil sin previsión horaria sobre el trazado).
    @State private var weatherLayer: RaceWeatherMapLayer?
    @State private var weatherStripes: [WeatherStripeLine] = []
    @State private var cameraHeading: Double = 0
    @State private var mapWidth: CGFloat = 390
    @State private var lastRegion: MKCoordinateRegion?
    @State private var showWeatherInfo = false
    @Environment(\.colorScheme) private var colorScheme

    /// En ancho regular (iPad), Puntos clave va en un inspector lateral: la
    /// hoja con alturas solo existe en ancho compacto y en iPad sería un
    /// formulario modal sobre el mapa.
    /// Panel lateral de Puntos clave solo con ventana ancha (iPad, desde 1000
    /// pt): en pantallas medianas, como la interior del iPhone Duo, el panel
    /// dejaba el mapa en la mitad y cortaba la cabecera; allí va la hoja
    /// inferior con la cabecera compacta, como en el iPhone. Se mide la
    /// ventana y no el mapa, que encoge al abrir el panel.
    private var usesSidePanel: Bool {
        guard horizontalSizeClass == .regular else { return false }
        let window = (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.keyWindow
        return (window?.bounds.width ?? 1024) >= 1000
    }

    private enum LoadState: Equatable { case loading, ready, error }

    private var routeColor: Color {
        if let hex = race?.colorHex { return Color(hex: hex) }
        return Color(hex: "d8442e")
    }

    private var navigationTitle: String {
        let stage = raceDay.stageLabel
        let raceName = race?.name ?? ""
        if stage.isEmpty { return raceName.isEmpty ? LocaleService.t("Mapa", "Map") : raceName }
        if raceName.isEmpty { return stage }
        return "\(raceName) · \(stage)"
    }

    var body: some View {
        ZStack {
            switch loadState {
            case .loading:
                LoadingView(title: navigationTitle)
            case .error:
                errorState
            case .ready:
                mapContent
            }
        }
        .ccNavigationTitle(navigationTitle)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .task { await load() }
        .task { await stage.load(raceDayId: raceDay.id, raceIdHint: race?.id, knownRaceDay: raceDay) }
        .task { await loadWeather() }
        .safariSheet(url: $safariURL)
        .quickLookSheet(url: $quickLookURL)
        .offlineAccessAlert($offlineAlert)
        .onAppear {
            AnalyticsService.shared.logScreenView("route_map", parameters: [
                "race_day_id": raceDay.id,
                "stage_name": raceDay.stageLabel,
                "race_name": race?.name ?? "",
            ])
        }
    }

    // MARK: Map

    @ViewBuilder
    private var mapContent: some View {
        Map(position: $camera, selection: $selectedMarkerId) {
            // Recorrido: casing blanco grueso debajo + trazo del color encima.
            MapPolyline(coordinates: lineCoords)
                .stroke(.white, style: StrokeStyle(lineWidth: 7, lineCap: .round, lineJoin: .round))
            // Franja de viento lateral: al lado del trazado, en el lado del que sopla.
            ForEach(weatherStripes) { stripe in
                MapPolyline(coordinates: stripe.coords)
                    .stroke((colorScheme == .dark ? Color.white : Color(hex: "3c4043")).opacity(weatherStripeOpacity),
                            style: StrokeStyle(lineWidth: 7, lineCap: .butt, lineJoin: .round))
                MapPolyline(coordinates: stripe.coords)
                    .stroke((weatherStripeColors[stripe.c] ?? .black).opacity(weatherStripeOpacity),
                            style: StrokeStyle(lineWidth: 5, lineCap: .butt, lineJoin: .round))
            }
            MapPolyline(coordinates: lineCoords)
                .stroke(routeColor, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))

            if let layer = weatherLayer {
                ForEach(Array(layer.arrows.enumerated()), id: \.offset) { _, arrow in
                    Annotation("", coordinate: CLLocationCoordinate2D(latitude: arrow.lat, longitude: arrow.lon), anchor: .center) {
                        WeatherArrowView(degrees: arrow.toDeg - cameraHeading)
                    }
                    .annotationTitles(.hidden)
                }
                ForEach(Array(layer.markers.enumerated()), id: \.offset) { _, marker in
                    Annotation("", coordinate: CLLocationCoordinate2D(latitude: marker.lat, longitude: marker.lon), anchor: .bottom) {
                        WeatherMarkerView(marker: marker, heading: cameraHeading)
                    }
                    .annotationTitles(.hidden)
                }
            }

            // Marcadores (salida/meta, puertos, sprints, sectores). Cada uno es
            // seleccionable (.tag) → al tocarlo se muestra su callout.
            ForEach(markers) { marker in
                Annotation("", coordinate: marker.coordinate, anchor: .center) {
                    // Un Button (no onTapGesture) recibe el tap de forma fiable
                    // dentro de una Annotation de MapKit; el gesture recognizer
                    // del mapa se come los onTapGesture del contenido custom.
                    Button {
                        selectedMarkerId = (selectedMarkerId == marker.id) ? nil : marker.id
                    } label: {
                        RoutePinView(marker: marker)
                            .minimumHitArea(CGSize(width: 26, height: 26))
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selectedMarkerId == marker.id ? .isSelected : [])
                }
                .tag(marker.id)
            }

            if let routeCursor {
                Annotation("", coordinate: routeCursor, anchor: .center) {
                    Circle()
                        .fill(.white)
                        .stroke(.black.opacity(0.75), lineWidth: 3)
                        .frame(width: 14, height: 14)
                        .allowsHitTesting(false)
                }
                .annotationTitles(.hidden)
            }

            // Callout del marcador seleccionado: popup anclado encima del pin,
            // espejo del bindPopup de Leaflet (nombre + km + cat/altitud).
            if let sel = selectedMarkerId, let m = markers.first(where: { $0.id == sel }) {
                Annotation("", coordinate: m.coordinate, anchor: .bottom) {
                    RouteCallout(marker: m)
                        .offset(y: -18)   // por encima del pin
                        .onTapGesture { selectedMarkerId = nil }
                        .accessibilityAddTraits(.isButton)
                        .accessibilityHint(LocaleService.t("Cierra la información del punto", "Closes the point information"))
                        .accessibilityAction { selectedMarkerId = nil }
                }
                .annotationTitles(.hidden)
            }
        }
        .mapStyle(.standard(elevation: .realistic))
        .mapControls {
            MapCompass()
            MapScaleView()
        }
        .onMapCameraChange(frequency: .continuous) { context in
            if weatherLayer != nil { cameraHeading = context.camera.heading }
        }
        .onMapCameraChange(frequency: .onEnd) { context in
            lastRegion = context.region
            updateWeatherStripes()
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width in
            mapWidth = width
            updateWeatherStripes()
        }
        .ignoresSafeArea(edges: .bottom)
        // Velo de blur que se DESVANECE hacia abajo detrás del header: blur total
        // bajo el status bar (para que hora/batería se lean sobre el mapa) que se
        // atenúa en gradiente hasta desaparecer. Evita el corte duro entre la
        // zona superior difuminada y el mapa nítido (se notaba en dispositivo).
        .overlay(alignment: .top) { topBlurVeil }
        .safeAreaInset(edge: .top) { floatingHeader }
        .sheet(isPresented: .constant(!usesSidePanel)) {
            keyPointsSheet
                .presentationDetents([.height(180), .medium, .large], selection: $detent)
                .presentationBackgroundInteraction(.enabled(upThrough: .medium))
                .presentationBackground(.regularMaterial)
                .presentationDragIndicator(.visible)
                .interactiveDismissDisabled(true)
        }
        .inspector(isPresented: .constant(usesSidePanel)) {
            keyPointsSheet
                .inspectorColumnWidth(min: 300, ideal: 340, max: 420)
        }
    }

    // MARK: Floating header

    /// Cabecera de la jornada sobre el mapa. Con la jornada cargada lleva la
    /// tira de documentación de la web (sin el acceso al mapa y con el de
    /// vuelta a la jornada), como `mapa.html`.
    @ViewBuilder
    private var floatingHeader: some View {
        VStack(alignment: .trailing, spacing: 8) {
            stageHeader
            if let layer = weatherLayer { weatherBar(layer) }
        }
    }

    @ViewBuilder
    private var stageHeader: some View {
        Group {
            if !usesSidePanel {
                // iPhone: solo carrera y etapa, para dejar sitio al mapa (5.6).
                MapCompactHeader(raceDay: stage.raceDay ?? raceDay, race: stage.race ?? race)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .ccCardSurface()
            } else if stage.raceDay != nil {
                StageHeaderCard(viewModel: stage, context: .map, safariURL: $safariURL,
                                quickLookURL: $quickLookURL, offlineAlert: $offlineAlert)
            } else {
                StageInfoHeader(raceDay: raceDay, race: race)
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(.regularMaterial, in: RoundedRectangle(cornerRadius: AppTheme.Radius.surface))
            }
        }
        .shadow(color: .black.opacity(0.12), radius: 6, x: 0, y: 2)
        .padding(.horizontal, 12)
        .padding(.top, 4)
    }

    // MARK: Leyenda y (i) de la capa del tiempo

    private var weatherStripeOpacity: Double { weatherLayer?.mountain == true ? 0.75 : 1 }

    /// Fila bajo la cabecera: leyenda de la franja (si la hay) y botón (i) con la
    /// fuente y la hora de la previsión. El aviso legal de Apple sigue en su sitio.
    private func weatherBar(_ layer: RaceWeatherMapLayer) -> some View {
        HStack(alignment: .top, spacing: 8) {
            if !layer.stripes.isEmpty {
                HStack(spacing: 10) {
                    Text(LocaleService.t("Viento lateral", "Crosswind"))
                        .ccFont(.s12, weight: .semibold)
                    ForEach(1...3, id: \.self) { c in
                        HStack(spacing: 4) {
                            Rectangle()
                                .fill(weatherStripeColors[c] ?? .black)
                                .frame(width: 16, height: 5)
                                .overlay(Rectangle().stroke(colorScheme == .dark ? Color.white : Color(hex: "3c4043"), lineWidth: 1))
                            Text(c == 1 ? LocaleService.t("Moderado", "Moderate")
                                 : c == 2 ? LocaleService.t("Fuerte", "Strong") : LocaleService.t("Muy fuerte", "Very strong"))
                                .ccFont(.s12)
                                .foregroundStyle(AppTheme.textMuted)
                        }
                    }
                }
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .ccCardSurface()
                .accessibilityElement(children: .combine)
            }
            Spacer(minLength: 0)
            Button {
                showWeatherInfo.toggle()
            } label: {
                Image(systemName: "info.circle")
                    .font(.system(size: 18))
                    .frame(width: 34, height: 34)
                    .ccCardSurface()
            }
            .buttonStyle(.plain)
            .accessibilityLabel(LocaleService.t("Créditos del mapa", "Map credits"))
        }
        // El panel se superpone al mapa: abrirlo no mueve la cabecera ni el encuadre.
        .overlay(alignment: .topTrailing) {
            if showWeatherInfo {
                Button {
                    safariURL = URL(string: "https://www.met.no/en")
                } label: {
                    Text(weatherCreditText(layer))
                        .ccFont(.s12)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 9)
                        .frame(width: 260, alignment: .leading)
                        .ccCardSurface()
                }
                .buttonStyle(.plain)
                .offset(y: 40)
            }
        }
        .padding(.horizontal, 12)
    }

    /// «Datos de MET Norway, previsión de las 09:20», con la fuente como enlace.
    private func weatherCreditText(_ layer: RaceWeatherMapLayer) -> AttributedString {
        var source = AttributedString(LocaleService.t("Datos de MET Norway", "Data from MET Norway"))
        source.foregroundColor = AppTheme.accentText
        guard let time = layer.issuedAt.flatMap({ DateFormatting.formatTimeLocal($0) }) else { return source }
        var rest = AttributedString(LocaleService.t(", previsión de las \(time)", ", forecast issued at \(time)"))
        rest.foregroundColor = AppTheme.textPrimary
        return source + rest
    }

    // Velo translúcido bajo el área de estado, con el blur desvaneciéndose hacia
    // abajo (máscara de gradiente opaco→transparente). Solo cubre la franja
    // superior; la tarjeta del header va por encima y queda intacta.
    @ViewBuilder
    private var topBlurVeil: some View {
        Rectangle()
            .fill(.regularMaterial)
            .mask(
                LinearGradient(
                    stops: [
                        .init(color: .black, location: 0.0),
                        .init(color: .black, location: 0.55),
                        .init(color: .clear, location: 1.0),
                    ],
                    startPoint: .top,
                    endPoint: .bottom
                )
            )
            .frame(height: 130)
            .ignoresSafeArea(edges: .top)
            .allowsHitTesting(false)
    }

    // MARK: Error state

    @ViewBuilder
    private var errorState: some View {
        ContentUnavailableView {
            Label(LocaleService.t("No se pudo cargar el mapa", "Couldn't load the map"), ccSymbol: "map")
        } actions: {
            Button(LocaleService.t("Reintentar", "Retry")) {
                Task { await load(force: true) }
            }
            .buttonStyle(.bordered)
            .tint(.primary)
        }
    }

    // MARK: Bottom sheet — cajas de puntos clave

    private var summits: [ProfileSummit] {
        (raceDay.profileSummits ?? []).filter { $0.km != nil }
    }
    private var isTimeTrial: Bool {
        raceDay.primaryType == "itt" || raceDay.primaryType == "ttt"
    }
    private var sprints: [ProfileWaypoint] {
        let wps = raceDay.profileWaypoints ?? []
        return isTimeTrial
            ? wps.filter { $0.type == "intermediate_split" && $0.km != nil }
            : wps.filter { ($0.type == "intermediate_sprint" || $0.type == "bonus_sprint") && $0.km != nil }
    }
    private var sectors: [ProfileWaypoint] {
        (raceDay.profileWaypoints ?? []).filter { ($0.type == "cobblestone" || $0.type == "sterrato") && $0.km != nil }
    }

    /// Puntos clave como en la ficha de jornada (`KeyPoints`): la lista se
    /// toma de la guía de horarios de paso, sin la salida.
    private var keyPointRows: (all: [GuideRow], initial: [GuideRow], passageTimes: Bool) {
        guard !raceDay.isCancelledDay,
              !(raceDay.profileSummits ?? []).isEmpty || !(raceDay.profileWaypoints ?? []).isEmpty else { return ([], [], false) }
        return KeyPoints.rows(raceDay)
    }

    @ViewBuilder
    private var keyPointsSheet: some View {
        let points = keyPointRows
        let feet = KeyPoints.feet(raceDay)
        let rows = showAllKeyPoints ? points.all : points.initial
        ScrollView {
            // Tanto la hoja de iPhone como el inspector lateral de iPad ya son
            // la superficie del sistema: sin tarjeta dentro (evita caja en caja).
            StagePanel(surface: false) {
                HStack(spacing: 12) {
                    StagePanelTitle(LocaleService.t("Puntos clave", "Key points"))
                    Spacer(minLength: 8)
                    if points.all.count > points.initial.count {
                        Button(showAllKeyPoints
                               ? LocaleService.t("Ver menos", "Show less")
                               : LocaleService.t("Ver todos", "Show all")) {
                            showAllKeyPoints.toggle()
                        }
                        .stagePanelAction()
                    }
                }
            } content: {
                if rows.isEmpty {
                    Text(LocaleService.t("Sin puntos destacados", "No key points"))
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                        .padding(12)
                } else {
                    VStack(spacing: 0) {
                        ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                            if index > 0 { Divider() }
                            KeyPointRowView(row: row, rd: raceDay, feet: feet, passageTimes: points.passageTimes,
                                            selected: selectedRowID == row.id,
                                            onTap: { selectRow(row, footKm: feet[row.km]) })
                        }
                    }
                }
            }
            .padding(.horizontal, 4)
            .padding(.top, usesSidePanel ? 8 : 20)
            .padding(.bottom, 24)
        }
    }

    /// Pulsar un punto clave lo encuadra en el mapa (el puerto entero, del pie
    /// a la cima) y sitúa el punto en la traza; pulsarlo de nuevo vuelve al
    /// recorrido completo. Espejo de `map.selectRoute` (`js/route-map.js`).
    private func selectRow(_ row: GuideRow, footKm: Double?) {
        selectedMarkerId = nil
        guard selectedRowID != row.id else {
            selectedRowID = nil
            routeCursor = nil
            withAnimation(reduceMotion ? nil : .default) { camera = .region(regionForRoute(points)) }
            return
        }
        let total = raceDay.distanceKm ?? 0
        guard let ll = RouteMapLogic.kmToLatLng(points, officialKm: row.km, officialTotal: total) else { return }
        selectedRowID = row.id
        routeCursor = CLLocationCoordinate2D(latitude: ll.lat, longitude: ll.lon)
        let from = footKm ?? row.km
        let gpxTotal = points.last?.km ?? 0
        let scale = total > 0 ? gpxTotal / total : 1
        var segment = points.filter { $0.km >= from * scale && $0.km <= row.km * scale }
        if let foot = RouteMapLogic.kmToLatLng(points, officialKm: from, officialTotal: total) {
            segment.append(RoutePoint(lat: foot.lat, lon: foot.lon, km: from * scale, ele: nil))
        }
        segment.append(RoutePoint(lat: ll.lat, lon: ll.lon, km: row.km * scale, ele: nil))
        // Margen para la cabecera flotante y la hoja: el tramo queda en el hueco
        // visible, algo por debajo del centro de la pantalla.
        var region = regionForRoute(segment)
        region.span.latitudeDelta = max(region.span.latitudeDelta * 1.9, 0.05)
        region.span.longitudeDelta = max(region.span.longitudeDelta * 1.4, 0.05)
        region.center.latitude += region.span.latitudeDelta * 0.08
        // En iPhone la hoja baja a su altura mínima para dejar ver el tramo.
        if !usesSidePanel { detent = .height(180) }
        withAnimation(reduceMotion ? nil : .default) { camera = .region(region) }
        Haptics.play(.selection)
    }

    // MARK: Capa del tiempo

    private func loadWeather() async {
        guard !raceDay.isCancelledDay,
              let row = try? await SupabaseService.shared.raceWeatherMap(byRaceDayId: raceDay.id) else { return }
        weatherLayer = RaceWeatherLogic.mapLayer(row, dateKey: raceDay.dateKey)
        updateWeatherStripes()
    }

    /// MapKit no desplaza líneas en pantalla: cada franja se desplaza 7 pt (casing,
    /// hueco y media franja) convertidos a metros con la escala de la cámara, al
    /// terminar cada gesto.
    private func updateWeatherStripes() {
        guard let layer = weatherLayer, !layer.stripes.isEmpty else { weatherStripes = []; return }
        let region = lastRegion ?? regionForRoute(points)
        let metersPerPoint = region.span.longitudeDelta * 111_320 * cos(region.center.latitude * .pi / 180) / Double(max(mapWidth, 1))
        let offset = 7 * metersPerPoint
        weatherStripes = layer.stripes.enumerated().map { i, s in
            WeatherStripeLine(id: i, c: s.c, coords: RaceWeatherLogic.offsetPolyline(s.coords, meters: s.side == "R" ? offset : -offset)
                .map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) })
        }
    }

    // MARK: Loading + projection

    private func load(force: Bool = false) async {
        if !force, loadState == .ready { return }
        loadState = .loading
        guard let urlStr = raceDay.routeGpxUrl, let url = URL(string: urlStr) else {
            loadState = .error
            return
        }
        do {
            let (data, _) = try await URLSession.shared.data(from: url)
            let xml = String(decoding: data, as: UTF8.self)
            // Parsear fuera del hilo principal (GPX grandes).
            let parsed = await Task.detached(priority: .userInitiated) {
                RouteMapLogic.parseGpx(xml)
            }.value
            guard parsed.count >= 2 else {
                loadState = .error
                return
            }
            await MainActor.run {
                self.points = parsed
                self.lineCoords = parsed.map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) }
                self.markers = buildMarkers(parsed)
                self.camera = .region(regionForRoute(parsed))
                self.loadState = .ready
            }
        } catch {
            await MainActor.run { self.loadState = .error }
        }
    }

    private func buildMarkers(_ pts: [RoutePoint]) -> [RouteMarker] {
        var result: [RouteMarker] = []
        let totalKm = raceDay.distanceKm ?? 0
        let kmUnit = LocaleService.shouldShowEnglishContent ? "km" : " km"
        let theme = ProfileTheme.of(race: stage.race ?? race, raceDay: stage.raceDay ?? raceDay)

        // Salida y meta.
        if let first = pts.first {
            result.append(RouteMarker(
                id: "start",
                coordinate: CLLocationCoordinate2D(latitude: first.lat, longitude: first.lon),
                kind: .start,
                theme: theme,
                calloutTitle: LocaleService.t("Salida", "Start"),
                calloutSubtitle: "km 0"
            ))
        }
        if let last = pts.last {
            result.append(RouteMarker(
                id: "finish",
                coordinate: CLLocationCoordinate2D(latitude: last.lat, longitude: last.lon),
                kind: .finish,
                theme: theme,
                calloutTitle: LocaleService.t("Meta", "Finish"),
                calloutSubtitle: totalKm > 0 ? "km \(formatKmIntMap(totalKm))" : nil
            ))
        }

        // Puertos — snap por altitud.
        for s in summits {
            guard let km = s.km else { continue }
            let alt = s.altitude.map(Double.init)
            guard let ll = RouteMapLogic.markerLatLng(pts, officialKm: km, officialTotal: totalKm, altTarget: alt) else { continue }
            let cat = (s.category != nil && s.category != "M") ? ", \(LocaleService.t("Cat.", "Cat.")) \(s.category!)" : ""
            let altTxt = s.altitude.map { ", \(formatAltitudeMap($0))" } ?? ""
            result.append(RouteMarker(
                id: "summit-\(km)-\(s.name ?? "")",
                coordinate: CLLocationCoordinate2D(latitude: ll.lat, longitude: ll.lon),
                kind: .summit(s),
                theme: theme,
                calloutTitle: s.name ?? LocaleService.t("Puerto", "Climb"),
                calloutSubtitle: "\(formatKmIntMap(km))\(kmUnit)\(cat)\(altTxt)"
            ))
        }

        // Sprints / puntos intermedios — escalado por km.
        for w in sprints {
            guard let km = w.km,
                  let ll = RouteMapLogic.kmToLatLng(pts, officialKm: km, officialTotal: totalKm) else { continue }
            result.append(RouteMarker(
                id: "wp-\(km)-\(w.type)",
                coordinate: CLLocationCoordinate2D(latitude: ll.lat, longitude: ll.lon),
                kind: .waypoint(w),
                theme: theme,
                calloutTitle: w.name ?? waypointLabel(w.type),
                calloutSubtitle: "\(waypointLabel(w.type)), \(formatKmIntMap(km))\(kmUnit)"
            ))
        }

        // Sectores (pavé / sterrato) — escalado por km.
        for w in sectors {
            guard let km = w.km,
                  let ll = RouteMapLogic.kmToLatLng(pts, officialKm: km, officialTotal: totalKm) else { continue }
            result.append(RouteMarker(
                id: "sec-\(km)-\(w.type)",
                coordinate: CLLocationCoordinate2D(latitude: ll.lat, longitude: ll.lon),
                kind: .waypoint(w),
                theme: theme,
                calloutTitle: w.name ?? waypointLabel(w.type),
                calloutSubtitle: "\(waypointLabel(w.type)), \(formatKmIntMap(km))\(kmUnit)"
            ))
        }

        return result
    }

    /// Región que encuadra toda la traza, con un margen del 15 %.
    private func regionForRoute(_ pts: [RoutePoint]) -> MKCoordinateRegion {
        let lats = pts.map(\.lat), lons = pts.map(\.lon)
        guard let minLat = lats.min(), let maxLat = lats.max(),
              let minLon = lons.min(), let maxLon = lons.max() else {
            return MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 0, longitude: 0),
                                      span: MKCoordinateSpan(latitudeDelta: 1, longitudeDelta: 1))
        }
        let center = CLLocationCoordinate2D(latitude: (minLat + maxLat) / 2,
                                            longitude: (minLon + maxLon) / 2)
        let span = MKCoordinateSpan(
            latitudeDelta: max(0.01, (maxLat - minLat) * 1.3),
            longitudeDelta: max(0.01, (maxLon - minLon) * 1.3)
        )
        return MKCoordinateRegion(center: center, span: span)
    }

    // MARK: Waypoint helpers

    private func waypointLabel(_ type: String) -> String {
        switch type {
        case "bonus_sprint":        return LocaleService.t("Bonificación", "Bonus sprint")
        case "intermediate_sprint": return LocaleService.t("Sprint intermedio", "Intermediate sprint")
        case "intermediate_split":  return LocaleService.t("Punto intermedio", "Split")
        case "cobblestone":         return LocaleService.t("Pavé", "Cobbles")
        case "sterrato":            return LocaleService.t("Sterrato", "Gravel")
        default:                    return type
        }
    }
}

// MARK: - Colors (mapa)

private extension Color {
    static let mapSummitRed   = Color(hex: "c53030")
    static let mapBonusSprint = Color(hex: "f9ab00")
    static let mapIntSprint   = Color(hex: "0f9d58")
    static let mapIntSplit    = Color(hex: "00838f")
    static let mapCobblestone = Color(hex: "b0b0b0")
    static let mapSterratoTan = Color(hex: "c8a870")
    static let routeStartGreen = Color(hex: "0f9d58")
    static let routeFinishRed  = Color(hex: "c53030")
}

// MARK: - Formatting (file-private; idioma de CONTENIDO, como el perfil)

private func formatAltitudeMap(_ alt: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    let isEn = LocaleService.shouldShowEnglishContent
    f.groupingSeparator = isEn ? "," : "."
    f.locale = Locale(identifier: isEn ? "en_US" : "es_ES")
    return (f.string(from: NSNumber(value: alt)) ?? "\(alt)") + " m"
}

private func formatKmIntMap(_ km: Double) -> String {
    "\(Int(km.rounded()))"
}

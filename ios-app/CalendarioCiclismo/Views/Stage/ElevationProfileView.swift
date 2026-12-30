import SwiftUI
import UIKit.UIGestureRecognizerSubclass

// MARK: - Fila de otros puntos

/// Punto de la lista «Otros puntos» (sprints, bonificaciones, sectores).
private struct ChartMarker: Identifiable {
    let id: String
    let km: Double
    let waypoint: ProfileWaypoint

    var kind: String { waypoint.type }
    var name: String? { waypoint.name }
    var lengthKm: Double? { waypoint.lengthKm }
}

// MARK: - Selección del perfil

/// Tramo marcado sobre el perfil, en cualquier sentido.
struct ProfileRange: Equatable {
    var a: Double
    var b: Double
    /// Nombre del puerto o del punto clave; sin nombre se lee «Tramo».
    var label: String?
}

/// Selección compartida entre el perfil interactivo, su lectura en la cabecera
/// del panel y Puntos clave. Espejo del estado de `mountStageProfile`
/// (`js/stage/profile.js`).
struct ProfileSelection: Equatable {
    /// Punto a la vista: el del puntero o el fijado.
    var pointKm: Double?
    /// Punto fijado con un toque o desde Puntos clave.
    var pinnedKm: Double?
    var range: ProfileRange?
    /// Fila de Puntos clave pulsada.
    var pressedRowID: String?
}

/// Alto común del perfil interactivo y del oficial: el panel no cambia de
/// tamaño al alternar. Espejo de `graphicHeight` (`js/stage/profile.js`).
struct ProfileGraphicLayout: Layout {
    /// Los rótulos verticales de los puertos necesitan altura libre sobre la
    /// silueta: 264 por debajo de 520 pt y de 330 a 450 pt por encima.
    static func height(forWidth width: CGFloat) -> CGFloat {
        width < ProfileProLayout.compactBreakpoint ? 264 : max(330, min(450, width * 0.55))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let proposed = proposal.width ?? 320
        let width = proposed.isFinite ? proposed : 320
        return CGSize(width: width, height: Self.height(forWidth: width))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for subview in subviews {
            subview.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
        }
    }
}

/// Lectura del perfil en una sola línea de altura fija: el punto señalado
/// («88,2 km · 939 m») o el tramo marcado (nombre, distancia, desniveles y
/// pendiente media, con «Quitar»). Sin selección queda vacía.
struct ProfileReadout: View {
    let points: [ElevationPoint]
    @Binding var selection: ProfileSelection
    var alignment: Alignment = .leading

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            if let range = selection.range,
               let stats = ProfileSegment.stats(points: points, from: range.a, to: range.b, interpolateAlt: { ProfileSegment.interpolateAlt(points: points, km: $0) }) {
                Text(range.label ?? LocaleService.t("Tramo", "Section"))
                    .fontWeight(.semibold)
                    .foregroundStyle(AppTheme.textMuted)
                    .truncationMode(.tail)
                Group {
                    Text("\(ProfileFormat.km(stats.distance)) km").fontWeight(.bold)
                    Text("+\(ProfileFormat.meters(stats.ascent)) m").fontWeight(.bold)
                    Text("\u{2212}\(ProfileFormat.meters(stats.descent)) m")
                    Text("\(ProfileFormat.gradient(stats.gradient)) %")
                    Button(LocaleService.t("Quitar", "Clear")) {
                        selection.range = nil
                        selection.pressedRowID = nil
                    }
                    .buttonStyle(.borderless)
                    .foregroundStyle(AppTheme.textPrimary)
                    .tint(.primary)
                    .fontWeight(.semibold)
                }
                .fixedSize()
                .layoutPriority(1)
            } else if let km = selection.pointKm {
                let altitude = ProfileSegment.interpolateAlt(points: points, km: km)
                MetaSeparator.text("\(ProfileFormat.km(km)) km · \(ProfileFormat.meters(altitude)) m")
                    .fontWeight(.bold)
            }
        }
        .ccFont(.s12)
        .monospacedDigit()
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: alignment)
        .frame(minHeight: 24)
        .accessibilityElement(children: .contain)
    }
}

// MARK: - Chart Card

/// Memoria del cálculo del perfil: la geometría solo cambia con el tamaño o
/// los datos, no con la selección que se mueve al arrastrar.
private final class ProfileLayoutCache {
    struct Key: Equatable {
        let size: CGSize
        let distance: Double
        let pointCount: Int
        let summits: [ProfileSummit]
        let waypoints: [ProfileWaypoint]
        let startName: String
        let finishName: String
    }

    private var key: Key?
    private var layout: ProfileProLayout?

    func layout(for key: Key, profile: ElevationProfile) -> ProfileProLayout {
        if self.key == key, let layout { return layout }
        let built = ProfileProLayout(
            profile: profile, summits: key.summits, waypoints: key.waypoints,
            startLocation: key.startName, finishLocation: key.finishName,
            width: key.size.width, height: key.size.height
        )
        self.key = key
        layout = built
        return built
    }
}

/// Capa fija del perfil: no se vuelve a dibujar mientras la selección cambia.
private struct ProfileProStaticLayer: View, Equatable {
    let layout: ProfileProLayout
    let style: ProfileProStyle
    let key: ProfileLayoutCache.Key

    nonisolated static func == (lhs: Self, rhs: Self) -> Bool { lhs.key == rhs.key && lhs.style == rhs.style }

    var body: some View {
        Canvas { ctx, _ in
            var context = ctx
            ProfileProDrawing.draw(ctx: &context, layout: layout, style: style)
        }
    }
}

/// Perfil interactivo con estética de gran vuelta: silueta del color de la
/// carrera, puertos con palo y rótulo vertical, regla de kilómetros y todos
/// los iconos siempre visibles (solo se recorta el texto). Arrastrar en
/// horizontal mide un tramo, un toque fija un punto y un toque sobre un puerto
/// (marcador, nombre o tramo) abre su ficha. El tramo conserva el color del
/// perfil y el resto queda velado; la lectura vive en la cabecera del panel.
struct ElevationChartCard: View {
    let profile: ElevationProfile
    let summits: [ProfileSummit]
    let waypoints: [ProfileWaypoint]
    /// Color de la carrera (`#rrggbb`); sin él, silueta de tinta neutra.
    var colorHex: String? = nil
    var theme: ProfileTheme = .tour
    var startLocation: String = ""
    var finishLocation: String = ""
    @Binding var selection: ProfileSelection
    /// Abre la ficha del puerto `summits[índice]`.
    var onOpenClimb: ((Int) -> Void)? = nil

    @Environment(\.colorScheme) private var colorScheme
    @State private var dragStartKm: Double?
    @State private var cache = ProfileLayoutCache()

    private var style: ProfileProStyle {
        ProfileProStyle(theme: theme, colorHex: colorHex, dark: colorScheme == .dark)
    }

    /// Puertos con ficha: tienen pie anterior a la cima.
    private var openableClimbs: [(index: Int, name: String)] {
        summits.enumerated().compactMap { index, summit in
            guard let km = summit.km, let start = summit.startKm, start < km, onOpenClimb != nil else { return nil }
            let name = summit.name?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return (index, name.isEmpty ? LocaleService.t("Puerto", "Climb") : name)
        }
    }

    var body: some View {
        GeometryReader { geo in
            let key = ProfileLayoutCache.Key(
                size: geo.size, distance: profile.distance, pointCount: profile.points.count,
                summits: summits, waypoints: waypoints, startName: startLocation, finishName: finishLocation
            )
            let layout = cache.layout(for: key, profile: profile)
            ZStack {
                ProfileProStaticLayer(layout: layout, style: style, key: key).equatable()
                Canvas { ctx, _ in drawSelection(ctx: &ctx, layout: layout) }
                    .allowsHitTesting(false)
            }
            .contentShape(Rectangle())
            .gesture(ProfileTouchGesture { event in
                handle(event, layout: layout)
            })
            .onContinuousHover { phase in
                // Puntero (iPad): el punto sigue al puntero; al salir queda el
                // fijado. Con un tramo marcado, el puntero no lo sustituye.
                guard dragStartKm == nil, selection.range == nil else { return }
                switch phase {
                case .active(let location):
                    selection.pointKm = layout.km(forX: location.x)
                    selection.pressedRowID = nil
                case .ended:
                    selection.pointKm = selection.pinnedKm
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(LocaleService.t("Perfil interactivo", "Interactive profile"))
        .accessibilityValue(accessibilityCursorValue)
        .accessibilityHint(LocaleService.t(
            "Desliza hacia arriba o abajo para consultar distancia y altitud",
            "Swipe up or down to explore distance and altitude"
        ))
        .accessibilityAdjustableAction { direction in
            let current = selection.pinnedKm ?? 0
            let next: Double
            switch direction {
            case .increment: next = min(profile.distance, current + 1)
            case .decrement: next = max(0, current - 1)
            @unknown default: return
            }
            selection.range = nil
            selection.pressedRowID = nil
            selection.pinnedKm = next
            selection.pointKm = next
        }
        .accessibilityActions {
            ForEach(openableClimbs, id: \.index) { climb in
                Button(LocaleService.t("Abrir ficha de \(climb.name)", "Open \(climb.name) details")) {
                    onOpenClimb?(climb.index)
                }
            }
        }
    }

    private var accessibilityCursorValue: String {
        let km = selection.pointKm ?? 0
        let altitude = ProfileSegment.interpolateAlt(points: profile.points, km: km)
        return "\(ProfileFormat.km(km)) km, \(ProfileFormat.meters(altitude)) m"
    }

    // MARK: Gestos

    /// Puerto bajo el dedo: primero su marcador o su rótulo y, si no, el tramo
    /// de pie a cima (el más corto si se solapan).
    private func climbIndex(at point: CGPoint, layout: ProfileProLayout) -> Int? {
        guard onOpenClimb != nil else { return nil }
        let direct = layout.hitAreas.filter { $0.rect.contains(point) }.min { a, b in
            hypot(a.rect.midX - point.x, a.rect.midY - point.y) < hypot(b.rect.midX - point.x, b.rect.midY - point.y)
        }
        if let direct { return direct.summitIndex }
        guard point.y <= layout.bl else { return nil }
        let km = layout.km(forX: point.x)
        return layout.climbs
            .filter { km >= $0.startKm && km <= $0.endKm }
            .min { ($0.endKm - $0.startKm) < ($1.endKm - $1.startKm) }?
            .summitIndex
    }

    private func handle(_ event: ProfileTouchGesture.Event, layout: ProfileProLayout) {
        switch event {
        case .tap(let location):
            if let index = climbIndex(at: location, layout: layout) {
                Haptics.play(.selection)
                onOpenClimb?(index)
                return
            }
            let km = layout.km(forX: location.x)
            selection.range = nil
            selection.pressedRowID = nil
            selection.pinnedKm = km
            selection.pointKm = km
        case .dragBegan(let start, let current):
            let startKm = layout.km(forX: start.x)
            dragStartKm = startKm
            setRange(startKm, layout.km(forX: current.x))
        case .dragChanged(let current):
            guard let startKm = dragStartKm else { return }
            setRange(startKm, layout.km(forX: current.x))
        case .dragEnded:
            dragStartKm = nil
            if selection.range != nil { Haptics.play(.selection) }
        case .dragCancelled:
            dragStartKm = nil
        }
    }

    private func setRange(_ a: Double, _ b: Double) {
        guard ProfileSegment.stats(points: profile.points, from: a, to: b, interpolateAlt: { ProfileSegment.interpolateAlt(points: profile.points, km: $0) }) != nil else { return }
        selection.range = ProfileRange(a: a, b: b, label: nil)
        selection.pressedRowID = nil
    }

    // MARK: Selección

    /// Tramo: el resto del perfil se vela con el color de la tarjeta, de
    /// arriba a la regla. Punto: guía vertical discontinua en el color de acento.
    private func drawSelection(ctx: inout GraphicsContext, layout g: ProfileProLayout) {
        if let range = selection.range {
            let from = max(0, min(profile.distance, min(range.a, range.b)))
            let to = max(0, min(profile.distance, max(range.a, range.b)))
            let x1 = g.x(from), x2 = g.x(to)
            let left = g.ml, right = g.ml + g.pw, bottom = g.bl + 1
            var dim = Path()
            dim.addRect(CGRect(x: left, y: 0, width: max(0, x1 - left), height: bottom))
            dim.addRect(CGRect(x: x2, y: 0, width: max(0, right - x2), height: bottom))
            ctx.fill(dim, with: .color(AppTheme.cardBackground.opacity(0.72)))
        } else if let km = selection.pointKm {
            let x = g.x(max(0, min(profile.distance, km)))
            var line = Path()
            line.move(to: CGPoint(x: x, y: g.mt))
            line.addLine(to: CGPoint(x: x, y: g.bl))
            ctx.stroke(line, with: .color(.accentColor), style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
        }
    }
}

// MARK: - Gesto del perfil

/// Reconocedor del perfil (gráfico propio, sin control nativo equivalente).
/// Un arrastre que, superado el umbral de 6 pt, es predominantemente
/// horizontal mide un tramo; si es vertical, falla y deja paso al
/// desplazamiento de la página. Sin movimiento, es un toque.
final class ProfileTouchRecognizer: UIGestureRecognizer {
    enum Kind { case none, tap, drag }

    static let threshold: CGFloat = 6

    private(set) var kind: Kind = .none
    private(set) var translation: CGPoint = .zero
    private var startLocation: CGPoint = .zero
    private weak var trackedTouch: UITouch?

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        guard trackedTouch == nil, touches.count == 1, let touch = touches.first else {
            if state == .possible { state = .failed } else if kind == .drag { state = .cancelled }
            return
        }
        trackedTouch = touch
        kind = .none
        translation = .zero
        startLocation = touch.location(in: view)
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
        guard let touch = trackedTouch, touches.contains(touch) else { return }
        let location = touch.location(in: view)
        translation = CGPoint(x: location.x - startLocation.x, y: location.y - startLocation.y)
        switch state {
        case .possible:
            guard hypot(translation.x, translation.y) >= Self.threshold else { return }
            if abs(translation.x) > abs(translation.y) {
                kind = .drag
                state = .began
            } else {
                state = .failed
            }
        case .began, .changed:
            state = .changed
        default:
            break
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
        guard let touch = trackedTouch, touches.contains(touch) else { return }
        if state == .possible {
            kind = .tap
            state = .ended
        } else if state == .began || state == .changed {
            state = .ended
        }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
        state = state == .possible ? .failed : .cancelled
    }

    override func reset() {
        super.reset()
        trackedTouch = nil
        kind = .none
        translation = .zero
    }

    /// El desplazamiento de la página espera a que el perfil descarte el
    /// gesto (movimiento vertical) para empezar.
    override func shouldBeRequiredToFail(by otherGestureRecognizer: UIGestureRecognizer) -> Bool {
        otherGestureRecognizer is UIPanGestureRecognizer && otherGestureRecognizer.view is UIScrollView
    }
}

struct ProfileTouchGesture: UIGestureRecognizerRepresentable {
    enum Event {
        case tap(CGPoint)
        case dragBegan(start: CGPoint, current: CGPoint)
        case dragChanged(CGPoint)
        case dragEnded
        case dragCancelled
    }

    let onEvent: (Event) -> Void

    func makeUIGestureRecognizer(context: Context) -> ProfileTouchRecognizer {
        ProfileTouchRecognizer()
    }

    func handleUIGestureRecognizerAction(_ recognizer: ProfileTouchRecognizer, context: Context) {
        let location = context.converter.localLocation
        switch recognizer.state {
        case .began:
            let start = CGPoint(x: location.x - recognizer.translation.x, y: location.y - recognizer.translation.y)
            onEvent(.dragBegan(start: start, current: location))
        case .changed:
            onEvent(.dragChanged(location))
        case .ended:
            onEvent(recognizer.kind == .tap ? .tap(location) : .dragEnded)
        case .cancelled, .failed:
            if recognizer.kind == .drag { onEvent(.dragCancelled) }
        default:
            break
        }
    }
}

// MARK: - Summit list row

private struct SummitRow: View {
    var theme: ProfileTheme = .tour
    let summit: ProfileSummit
    let totalDistance: Double
    let profilePoints: [ElevationPoint]

    var body: some View {
        let stats = summit.climbStats(points: profilePoints)
        HStack(spacing: 8) {
            GuideMarkerView(type: "summit", category: summit.category, theme: theme)
                .frame(width: 20, height: 20)
                .accessibilityHidden(true)
            if let name = summit.name, !name.isEmpty {
                Text(name)
                    .ccFont(.s14)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                if let km = summit.km {
                    let remaining = totalDistance - km
                    Text(remaining < 0.5 ? LocaleService.t("Meta", "Finish") : "\(ProfileFormat.km(remaining)) km")
                        .ccFont(.s14)
                        .monospacedDigit()
                        .foregroundStyle(AppTheme.textMuted)
                }
                if let s = stats {
                    Text("\(ProfileFormat.km(s.lengthKm)) km \(LocaleService.t("al", "at")) \(ProfileFormat.gradient(s.avgGradient)) %")
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                } else if let alt = summit.altitude {
                    Text("\(ProfileFormat.meters(Double(alt))) m")
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Waypoint list row

private struct WaypointRow: View {
    var theme: ProfileTheme = .tour
    let marker: ChartMarker
    let totalDistance: Double

    private var typeLabel: String {
        let wp = marker.waypoint
        switch wp.type {
        case "bonus_sprint":        return LocaleService.t("Sprint bonificación", "Bonus sprint")
        case "intermediate_sprint": return LocaleService.t("Sprint intermedio", "Intermediate sprint")
        case "intermediate_split":  return LocaleService.t("Punto intermedio", "Intermediate point")
        case "cobblestone":         return LocaleService.t("Pavé", "Cobbles")
        case "sterrato":            return LocaleService.t("Sterrato", "Gravel")
        default:                    return wp.type
        }
    }

    var body: some View {
        HStack(spacing: 8) {
            GuideMarkerView(type: marker.kind, category: nil, theme: theme)
                .frame(width: 20, height: 20)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                if let name = marker.name, !name.isEmpty {
                    Text(name)
                        .ccFont(.s14)
                    Text(typeLabel)
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                } else {
                    Text(typeLabel)
                        .ccFont(.s14)
                }
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text("\(ProfileFormat.km(max(0, totalDistance - marker.km))) km")
                    .ccFont(.s14)
                    .monospacedDigit()
                    .foregroundStyle(AppTheme.textMuted)
                if let len = marker.lengthKm {
                    Text("\(ProfileFormat.km(len)) km")
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Main view

/// Perfil de una jornada. En pantalla ancha (iPad), como `perfil.html`:
/// perfil en la columna principal y Puntos clave en una lateral de 330 pt;
/// en una columna, Puertos y Otros puntos bajo el perfil.
struct ElevationProfileView: View {
    let raceDay: RaceDay
    let race: Race?

    @State private var selection = ProfileSelection()
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @State private var viewWidth: CGFloat = 0
    @State private var showAllKeyPoints = false
    /// Alto del panel de perfil: Puntos clave, a su lado, no lo supera.
    @State private var profilePanelHeight: CGFloat = 0
    @State private var keyListHeight: CGFloat = 0
    /// Datos de la jornada para la cabecera con su tira de documentación.
    @State private var stage = StageDetailViewModel()
    @State private var safariURL: URL?
    @State private var quickLookURL: URL?
    @State private var offlineAlert: OfflineAccessAlert?
    /// Ficha de puerto abierta desde el perfil o desde Puntos clave.
    @State private var climbRoute: ClimbRoute?

    /// Columna lateral de Puntos clave, la de la ficha de jornada (web: 330 px).
    private static let sideColumnWidth: CGFloat = 330

    private var profile: ElevationProfile { raceDay.elevationProfile! }
    private var summits: [ProfileSummit]  { raceDay.profileSummits ?? [] }
    private var waypoints: [ProfileWaypoint] { raceDay.profileWaypoints ?? [] }

    private var theme: ProfileTheme { .of(race: race, raceDay: raceDay) }

    /// Localidades de salida y meta que rotula el perfil, en el idioma de la interfaz.
    private var stageLocations: (start: String, finish: String) {
        let en = LocaleService.isEnglish
        func pick(_ es: String?, _ english: String?) -> String {
            let value = en && english?.isEmpty == false ? english : es
            return value ?? ""
        }
        return (pick(raceDay.startLocation, raceDay.startLocationEn), pick(raceDay.finishLocation, raceDay.finishLocationEn))
    }

    private func openClimb(summitIndex: Int) {
        guard let route = ClimbRoute.make(raceDay: raceDay, race: race, summitIndex: summitIndex) else { return }
        climbRoute = route
    }

    private var navigationTitle: String {
        let stage = raceDay.stageLabel
        let raceName = race?.localizedName ?? ""
        if stage.isEmpty { return raceName.isEmpty ? LocaleService.t("Perfil", "Profile") : raceName }
        if raceName.isEmpty { return stage }
        return "\(raceName) · \(stage)"
    }

    private var listWaypoints: [ChartMarker] {
        waypoints
            .filter { $0.type != "town" }
            .compactMap { wp in
                guard let km = wp.km else { return nil }
                return ChartMarker(id: "wp-\(km)-\(wp.type)", km: km, waypoint: wp)
            }
    }

    /// Puntos clave como en la ficha de jornada y el mapa (`KeyPoints`).
    private var keyPoints: (all: [GuideRow], initial: [GuideRow], passageTimes: Bool) {
        guard !raceDay.isCancelledDay, !summits.isEmpty || !waypoints.isEmpty else { return ([], [], false) }
        return KeyPoints.rows(raceDay)
    }

    private var usesSideColumn: Bool {
        AdaptiveLayoutPolicy.usesWideDetail(width: viewWidth, isRegular: horizontalSizeClass == .regular)
            && !keyPoints.all.isEmpty
    }

    private var profilePanel: some View {
        StagePanel {
            VStack(alignment: .leading, spacing: 8) {
                StagePanelTitle(LocaleService.t("Perfil", "Profile"))
                ProfileReadout(points: profile.points, selection: $selection)
            }
        } content: {
            ProfileGraphicLayout {
                ElevationChartCard(
                    profile: profile,
                    summits: summits,
                    waypoints: waypoints,
                    colorHex: race?.colorHex,
                    theme: theme,
                    startLocation: stageLocations.start,
                    finishLocation: stageLocations.finish,
                    selection: $selection,
                    onOpenClimb: { openClimb(summitIndex: $0) }
                )
            }
            .padding(.vertical, 8)
        }
    }

    /// Panel de Puntos clave de la columna lateral: no supera el alto del
    /// perfil y desplaza su lista. Pulsar una fila marca su tramo en el
    /// perfil (el puerto entero si es una cima) o fija el punto.
    private var keyPointsPanel: some View {
        let points = keyPoints
        let feet = KeyPoints.feet(raceDay)
        let rows = showAllKeyPoints ? points.all : points.initial
        return StagePanel {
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
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                        if index > 0 { Divider() }
                        KeyPointRowView(row: row, rd: raceDay, feet: feet, passageTimes: points.passageTimes,
                                        selected: isKeyRowSelected(row),
                                        onTap: { tapKeyRow(row, feet: feet) })
                    }
                }
            }
            .scrollBounceBehavior(.basedOnSize)
            .onScrollGeometryChange(for: CGFloat.self) { $0.contentSize.height } action: { _, height in
                keyListHeight = height
            }
            .frame(height: min(keyListHeight, max(120, max(160, profilePanelHeight) - 49)))
        }
    }

    private func isKeyRowSelected(_ row: GuideRow) -> Bool {
        if let pressed = selection.pressedRowID { return pressed == row.id }
        guard selection.range == nil, let km = selection.pointKm else { return false }
        // El punto del perfil marca las filas a ±1 km.
        return abs(row.km - km) <= 1
    }

    /// Mismo comportamiento que en la ficha de jornada: pulsar de nuevo la
    /// fila retira la selección.
    private func tapKeyRow(_ row: GuideRow, feet: [Double: Double]) {
        // Un puerto abre su ficha; el resto de puntos marca el perfil.
        if let route = ClimbRoute.make(row: row, raceDay: raceDay, race: race) {
            Haptics.play(.selection)
            climbRoute = route
            return
        }
        let wasSelected = isKeyRowSelected(row)
        selection = ProfileSelection()
        guard !wasSelected else { return }
        if let foot = feet[row.km] {
            let label = row.type == "climb_foot"
                ? (row.label ?? LocaleService.t("Puerto", "Climb"))
                : KeyPoints.label(row, rd: raceDay)
            selection.range = ProfileRange(a: foot, b: row.km, label: label)
        } else {
            selection.pinnedKm = row.km
            selection.pointKm = row.km
        }
        selection.pressedRowID = row.id
        Haptics.play(.selection)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                // Datos generales de la etapa, el mismo bloque que en la
                // jornada aparece encima de la documentación. Mantiene el
                // contexto (carrera, etapa, recorrido, distancia/desnivel)
                // por encima del perfil.
                // Con la jornada cargada, la tira de documentación de la web
                // (sin el acceso al perfil y con el de vuelta a la jornada).
                if stage.raceDay != nil {
                    StageHeaderCard(viewModel: stage, context: .profile, safariURL: $safariURL,
                                    quickLookURL: $quickLookURL, offlineAlert: $offlineAlert)
                } else {
                    StageInfoHeader(raceDay: raceDay, race: race)
                        .padding()
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .ccCardSurface()
                }

                if usesSideColumn {
                    HStack(alignment: .top, spacing: 24) {
                        profilePanel
                            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { profilePanelHeight = $0 }
                            .frame(maxWidth: .infinity, alignment: .top)
                        keyPointsPanel
                            .frame(width: Self.sideColumnWidth, alignment: .top)
                    }
                } else {
                    profilePanel
                }

                if !usesSideColumn, !summits.isEmpty {
                    StagePanel {
                        StagePanelTitle(LocaleService.t("Puertos", "Climbs"))
                    } content: {
                        ForEach(Array(summits.enumerated()), id: \.offset) { index, summit in
                            if index > 0 { Divider() }
                            SummitRow(theme: theme, summit: summit, totalDistance: profile.distance, profilePoints: profile.points)
                        }
                    }
                }

                if !usesSideColumn, !listWaypoints.isEmpty {
                    StagePanel {
                        StagePanelTitle(LocaleService.t("Otros puntos", "Other points"))
                    } content: {
                        ForEach(Array(listWaypoints.enumerated()), id: \.offset) { index, marker in
                            if index > 0 { Divider() }
                            WaypointRow(theme: theme, marker: marker, totalDistance: profile.distance)
                        }
                    }
                }
            }
            .padding()
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { viewWidth = $0 }
        .background(AppTheme.background.ignoresSafeArea())
        .task { await stage.load(raceDayId: raceDay.id, raceIdHint: race?.id, knownRaceDay: raceDay) }
        .safariSheet(url: $safariURL)
        .quickLookSheet(url: $quickLookURL)
        .offlineAccessAlert($offlineAlert)
        .climbDetailDestination($climbRoute)
        .ccNavigationTitle(navigationTitle)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if let race, race.isStageRace {
                CCToolbarItem(placement: .topBarTrailing) {
                    NavigationLink(destination: RaceDetailView(raceId: race.id)) {
                        CompetitionLinkIcon()
                    }
                    .accessibilityLabel(LocaleService.t("Ver todas las etapas de \(race.localizedName)", "View all stages of \(race.localizedName)"))
                }
            }
        }
        .onAppear {
            AnalyticsService.shared.logScreenView("elevation_profile", parameters: [
                "race_day_id": raceDay.id,
                "stage_name": raceDay.stageLabel,
                "race_name": race?.name ?? "",
            ])
        }
    }
}

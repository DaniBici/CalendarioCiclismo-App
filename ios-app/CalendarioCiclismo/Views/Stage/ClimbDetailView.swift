import SwiftUI

// MARK: - Ruta

/// Puerto que abre la ficha. Se compara y se identifica por la jornada y el
/// km de la cima.
struct ClimbRoute: Hashable, Identifiable {
    let id: String
    let summit: ProfileSummit
    let points: [ElevationPoint]
    let theme: ProfileTheme

    static func == (lhs: ClimbRoute, rhs: ClimbRoute) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }

    /// Ficha del puerto de `raceDay` que acaba en el km indicado (la cima, o
    /// el pie si es el de ese puerto). Sin perfil o sin pie no hay ficha.
    static func make(raceDay: RaceDay, race: Race?, summitIndex: Int) -> ClimbRoute? {
        guard let summits = raceDay.profileSummits, summits.indices.contains(summitIndex),
              let points = raceDay.elevationProfile?.points else { return nil }
        let summit = summits[summitIndex]
        guard ClimbDetail(summit: summit, points: points) != nil, let km = summit.km else { return nil }
        return ClimbRoute(id: "\(raceDay.id)-\(km)-\(summit.name ?? "")", summit: summit, points: points,
                          theme: .of(race: race, raceDay: raceDay))
    }

    /// Puerto de una fila de Puntos clave: la cima, o el pie de ese puerto.
    static func make(row: GuideRow, raceDay: RaceDay, race: Race?) -> ClimbRoute? {
        guard row.type == "summit" || row.type == "climb_foot",
              let summits = raceDay.profileSummits else { return nil }
        let index = summits.firstIndex { summit in
            guard let km = summit.km, let start = summit.startKm, start < km else { return false }
            return row.type == "summit" ? km == row.km : start == row.km
        }
        return index.flatMap { make(raceDay: raceDay, race: race, summitIndex: $0) }
    }
}

extension View {
    /// Destino de la ficha de puerto: una pantalla apilada con la barra nativa.
    func climbDetailDestination(_ route: Binding<ClimbRoute?>) -> some View {
        navigationDestination(item: route) { ClimbDetailView(route: $0) }
    }
}

// MARK: - Orientación

/// La app es vertical en iPhone; la ficha de puerto puede girar a horizontal
/// para dar más ancho al dibujo de los puertos largos.
enum AppOrientation {
    nonisolated(unsafe) static var allowsLandscapeOnPhone = false

    static func mask(idiom: UIUserInterfaceIdiom) -> UIInterfaceOrientationMask {
        if idiom == .pad { return .all }
        return allowsLandscapeOnPhone ? .allButUpsideDown : .portrait
    }

    @MainActor
    static func setLandscapeAllowed(_ allowed: Bool) {
        guard UIDevice.current.userInterfaceIdiom == .phone else { return }
        allowsLandscapeOnPhone = allowed
        guard let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene else { return }
        scene.windows.first?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
        if !allowed {
            scene.requestGeometryUpdate(.iOS(interfaceOrientations: .portrait))
        }
    }
}

// MARK: - Pantalla

/// Ficha de un puerto: perfil detallado con la pendiente de cada tramo,
/// leyenda de clases y seis cifras. Pantalla propia con la barra nativa.
/// Diseño: `docs/plans/perfiles-estetica-puertos.md`, sección D.
struct ClimbDetailView: View {
    let route: ClimbRoute

    @Environment(\.colorScheme) private var colorScheme
    /// Ancho de la tarjeta: decide el margen del dibujo y la disposición de
    /// la leyenda y las cifras.
    @State private var cardWidth: CGFloat = 0
    /// Cursor del perfil: km desde el pie del puerto; sin él, no hay lectura.
    @State private var cursorKm: Double?

    private var detail: ClimbDetail? { ClimbDetail(summit: route.summit, points: route.points) }

    /// Márgenes del dibujo, los mismos que usa el `Canvas`.
    private var margins: (leading: CGFloat, trailing: CGFloat) {
        (cardWidth < ClimbProfileChart.compactBreakpoint ? 34 : 44, 16)
    }

    /// Una sola fila de seis cifras desde 560 pt de ancho de dibujo.
    private var singleRow: Bool { cardWidth - margins.leading - margins.trailing >= 560 }

    var body: some View {
        ScrollView {
            if let detail {
                VStack(alignment: .leading, spacing: 12) {
                    if let categoryText = detail.categoryText {
                        // Nombre propio de la cima en color de acento y seminegrita;
                        // la categoría, en gris y normal.
                        let honor = detail.honor != nil
                        Text(categoryText)
                            .ccFont(.s16, weight: honor ? .semibold : .regular)
                            .foregroundStyle(honor ? AppTheme.accentText : AppTheme.textMuted)
                            .padding(.horizontal, 4)
                    }
                    card(detail)
                }
                .padding()
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .ccNavigationTitle(route.summit.name ?? LocaleService.t("Puerto", "Climb"))
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .onAppear { AppOrientation.setLandscapeAllowed(true) }
        .onDisappear { AppOrientation.setLandscapeAllowed(false) }
    }

    /// Dos tarjetas, como el resto de pantallas de la jornada: el perfil del
    /// puerto con su leyenda y, aparte, las cifras. Leyenda y cifras se centran
    /// respecto al dibujo, sin el eje de altitud ni el margen derecho.
    private func card(_ detail: ClimbDetail) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            StagePanel {
                HStack(spacing: 12) {
                    StagePanelTitle(LocaleService.t("Perfil", "Profile"))
                    readout(detail)
                }
            } content: {
                VStack(spacing: 16) {
                    ClimbProfileChart(detail: detail, theme: route.theme, cursorKm: $cursorKm)
                    legend
                        .padding(.leading, margins.leading)
                        .padding(.trailing, margins.trailing)
                }
                .padding(.vertical, 14)
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { cardWidth = $0 }
            }
            StagePanel {
                StagePanelTitle(LocaleService.t("Datos del puerto", "Climb data"))
            } content: {
                figures(detail)
                    .padding(.leading, margins.leading)
                    .padding(.trailing, margins.trailing)
                    .padding(.vertical, 14)
            }
        }
    }

    // MARK: Lectura

    /// Lectura del cursor en la cabecera, en una línea de altura fija: «km 5,2 |
    /// 9,8 % | 1.834 m». El km se cuenta desde el pie, el porcentaje es el del
    /// tramo en que cae el cursor y la altitud sale de la misma curva que el
    /// dibujo. Sin cursor queda vacía.
    private func readout(_ detail: ClimbDetail) -> some View {
        Group {
            if let cursorKm {
                MetaSeparator.text(detail.readout(atCursor: cursorKm))
                    .fontWeight(.bold)
            } else {
                Color.clear
            }
        }
        .ccFont(.s13)
        .monospacedDigit()
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .frame(minHeight: 24)
    }

    // MARK: Leyenda

    private func legendItem(_ cls: GradientClass) -> some View {
        HStack(spacing: 6) {
            Rectangle()
                .fill(cls.color(dark: colorScheme == .dark))
                .frame(width: 22, height: 14)
            Text(cls.legend)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .fixedSize()
        }
    }

    /// Clases de pendiente a todo color: una línea donde cabe y, en móvil,
    /// dos líneas centradas respecto al dibujo.
    private var legend: some View {
        let all = GradientClass.allCases
        return ViewThatFits(in: .horizontal) {
            HStack(spacing: 14) { ForEach(all, id: \.self) { legendItem($0) } }
            VStack(spacing: 8) {
                HStack(spacing: 14) { ForEach(all.prefix(3), id: \.self) { legendItem($0) } }
                HStack(spacing: 14) { ForEach(all.suffix(2), id: \.self) { legendItem($0) } }
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }

    // MARK: Cifras

    private func figure(_ label: String, _ value: String) -> some View {
        VStack(spacing: 2) {
            Text(label)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
            Text(value)
                .ccFont(.s16, weight: .semibold)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }

    /// Longitud, pendiente media, desnivel, cima, máxima en 1 km y km de
    /// carrera: seis columnas donde caben y dos bloques de tres en móvil.
    private func figures(_ detail: ClimbDetail) -> some View {
        let items: [(String, String)] = [
            (LocaleService.t("Longitud", "Length"), "\(ProfileFormat.fixed(detail.length)) km"),
            (LocaleService.t("Pendiente media", "Average gradient"), "\(ProfileFormat.fixed(detail.averageGradient)) %"),
            (LocaleService.t("Desnivel", "Elevation gain"), "\(ProfileFormat.meters(detail.gain)) m"),
            (LocaleService.t("Cima", "Summit"), "\(ProfileFormat.meters(detail.summitAltitude)) m"),
            (LocaleService.t("Máxima en 1 km", "Max over 1 km"), "\(ProfileFormat.fixed(detail.maxGradient1km)) %"),
            (LocaleService.t("Km de carrera", "Race km"), ProfileFormat.fixed(detail.km)),
        ]
        return VStack(spacing: 12) {
            if singleRow {
                HStack(alignment: .top, spacing: 8) {
                    ForEach(items.indices, id: \.self) { figure(items[$0].0, items[$0].1) }
                }
            } else {
                HStack(alignment: .top, spacing: 8) {
                    ForEach(0..<3, id: \.self) { figure(items[$0].0, items[$0].1) }
                }
                HStack(alignment: .top, spacing: 8) {
                    ForEach(3..<6, id: \.self) { figure(items[$0].0, items[$0].1) }
                }
            }
        }
    }
}

// MARK: - Perfil del puerto

/// Perfil detallado del puerto: cada tramo coloreado según su pendiente con el
/// porcentaje redondeado dentro, escala de altitud con rejilla fina, regla de
/// kilómetros del puerto y la cima con el marcador del perfil general.
/// Espejo de `buildClimbSheetSVG` (web, js/stage/climb-sheet.js).
struct ClimbProfileChart: View {
    static let compactBreakpoint: CGFloat = 520

    let detail: ClimbDetail
    let theme: ProfileTheme
    @Binding var cursorKm: Double?

    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.verticalSizeClass) private var verticalSizeClass

    private var dark: Bool { colorScheme == .dark }

    @State private var width: CGFloat = 0

    var body: some View {
        Canvas { ctx, size in
            draw(ctx: &ctx, size: size)
        }
        .frame(maxWidth: .infinity)
        .frame(height: chartHeight(width: width))
        .contentShape(Rectangle())
        .gesture(ProfileTouchGesture { event in handle(event) })
        .onContinuousHover { phase in
            // Puntero (iPad): el cursor sigue al puntero y se retira al salir.
            switch phase {
            case .active(let location): cursorKm = km(forX: location.x)
            case .ended: cursorKm = nil
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(LocaleService.t("Perfil del puerto \(detail.name)", "Profile of \(detail.name)"))
        .accessibilityValue(accessibilityValue)
        .accessibilityHint(LocaleService.t("Desliza hacia arriba o abajo para recorrer el puerto de 100 en 100 m",
                                           "Swipe up or down to move along the climb in 100 m steps"))
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: cursorKm = min(detail.length, (cursorKm ?? 0) + 0.1)
            case .decrement: cursorKm = max(0, (cursorKm ?? 0) - 0.1)
            @unknown default: break
            }
        }
    }

    /// Alto del dibujo: 260 en móvil y hasta 320 en pantallas anchas; en
    /// horizontal de iPhone (poca altura) 200.
    private func chartHeight(width: CGFloat) -> CGFloat {
        if verticalSizeClass == .compact { return 200 }
        return width < Self.compactBreakpoint ? 260 : min(320, max(240, width * 0.36))
    }

    /// Igual que la lectura, con comas para VoiceOver: «km 3, 9,0 %, 1.538 m».
    private var accessibilityValue: String {
        detail.readout(atCursor: cursorKm ?? 0).replacingOccurrences(of: " · ", with: ", ")
    }

    // MARK: Gestos

    /// Km desde el pie del puerto bajo una x del dibujo, acotado al puerto.
    private func km(forX x: CGFloat) -> Double {
        let ml: CGFloat = width < Self.compactBreakpoint ? 34 : 44
        let pw = width - ml - 16
        guard pw > 0 else { return 0 }
        return Double(max(0, min(1, (x - ml) / pw))) * detail.length
    }

    /// Un toque o un arrastre horizontal colocan el cursor; el arrastre vertical
    /// deja paso al desplazamiento de la pantalla (`ProfileTouchRecognizer`).
    private func handle(_ event: ProfileTouchGesture.Event) {
        switch event {
        case .tap(let location): cursorKm = km(forX: location.x)
        case .dragBegan(_, let current), .dragChanged(let current): cursorKm = km(forX: current.x)
        case .dragEnded, .dragCancelled: break
        }
    }

    // MARK: Dibujo

    private func draw(ctx: inout GraphicsContext, size: CGSize) {
        let compact = size.width < Self.compactBreakpoint
        let ml: CGFloat = compact ? 34 : 44, mr: CGFloat = 16, mt: CGFloat = 14, mb: CGFloat = 26
        let pw = size.width - ml - mr
        let bl = size.height - mb
        let a0 = (floor((detail.startAltitude - 20) / 50)) * 50
        let a1 = (ceil((detail.summitAltitude + 20) / 50)) * 50
        let startKm = detail.startKm
        let x: (Double) -> CGFloat = { ml + CGFloat(($0 - startKm) / detail.length) * pw }
        let y: (Double) -> CGFloat = { bl - CGFloat(($0 - a0) / (a1 - a0)) * (bl - mt) }
        let ink = AppTheme.textPrimary, muted = AppTheme.textMuted, card = AppTheme.cardBackground
        let gridColor = Color(hex: dark ? "3a3d44" : "e3e7ee")

        // Escala de altitud con rejilla fina.
        let range = a1 - a0
        let step: Double = range > 700 ? 200 : range > 300 ? 100 : 50
        var level = ceil(a0 / step) * step
        while level <= a1 {
            var grid = Path()
            grid.move(to: CGPoint(x: ml, y: y(level)))
            grid.addLine(to: CGPoint(x: size.width - mr, y: y(level)))
            ctx.stroke(grid, with: .color(gridColor), lineWidth: 1)
            ctx.draw(Text(ProfileFormat.meters(level)).font(.cc(10.5)).foregroundStyle(muted),
                     at: CGPoint(x: ml - 6, y: y(level)), anchor: .trailing)
            level += step
        }

        // Tramos coloreados por pendiente, con el porcentaje dentro.
        // Porcentajes que van sobre el perfil: se dibujan tras la curva para que
        // ningún tramo vecino los tape.
        var overProfile: [(text: Text, at: CGPoint)] = []
        for seg in detail.segments {
            var poly: [CGPoint] = [CGPoint(x: x(seg.from), y: y(detail.altitude(atKm: seg.from)))]
            for p in detail.curve where p.km > seg.from && p.km < seg.to {
                poly.append(CGPoint(x: x(p.km), y: y(p.alt)))
            }
            poly.append(CGPoint(x: x(seg.to), y: y(detail.altitude(atKm: seg.to))))
            poly.append(CGPoint(x: x(seg.to), y: bl))
            poly.append(CGPoint(x: x(seg.from), y: bl))
            var path = Path()
            path.addLines(poly)
            path.closeSubpath()
            let cls = seg.gradientClass
            ctx.fill(path, with: .color(cls.color(dark: dark)))
            ctx.stroke(path, with: .color(card), lineWidth: 1)
            if x(seg.to) - x(seg.from) >= 10 {
                let partial = (seg.to - seg.from) < detail.segmentLength * 0.8
                let fontSize: CGFloat = partial ? (compact ? 8 : 9) : (compact ? 9.5 : 11)
                let value = Int(seg.gradient.rounded())
                let text = value < 0 ? "\u{2212}\(abs(value))" : "\(value)"
                let midKm = (seg.from + seg.to) / 2
                let midX = (x(seg.from) + x(seg.to)) / 2
                // Curva más baja bajo el texto (ancho de unos 14 pt): el
                // porcentaje cabe dentro del tramo si queda sitio sobre la base;
                // si no, va sobre el perfil, en tinta, para no pisar la curva.
                let halfKm = 7 / pw * detail.length
                let lowestCurve = [midKm - halfKm, midKm, midKm + halfKm]
                    .map { y(detail.altitude(atKm: min(max($0, seg.from), seg.to))) }
                    .max() ?? bl
                let inside = bl - lowestCurve >= fontSize + 14
                if inside {
                    ctx.draw(Text(text).font(.cc(fontSize, weight: .bold)).foregroundStyle(cls.labelColor(dark: dark)),
                             at: CGPoint(x: midX, y: bl - 8), anchor: .bottom)
                } else {
                    let highestCurve = [midKm - halfKm, midKm, midKm + halfKm]
                        .map { y(detail.altitude(atKm: min(max($0, seg.from), seg.to))) }
                        .min() ?? bl
                    overProfile.append((Text(text).font(.cc(fontSize, weight: .bold)).foregroundStyle(ink),
                                        CGPoint(x: midX, y: highestCurve - 6)))
                }
            }
        }

        // Curva del puerto y línea base.
        var curve = Path()
        curve.addLines(detail.curve.map { CGPoint(x: x($0.km), y: y($0.alt)) })
        ctx.stroke(curve, with: .color(ink), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
        var base = Path()
        base.move(to: CGPoint(x: ml, y: bl))
        base.addLine(to: CGPoint(x: size.width - mr, y: bl))
        ctx.stroke(base, with: .color(ink), lineWidth: 1)

        for label in overProfile { ctx.draw(label.text, at: label.at, anchor: .bottom) }

        // Regla de km del puerto: marca los límites de los tramos y la
        // longitud exacta al final. Si la última marca intermedia queda a
        // menos de 40 pt de la final, se omite.
        let marks = [0] + detail.segments.map { $0.to - startKm }
        for (i, mark) in marks.enumerated() {
            let isLast = i == marks.count - 1
            let px = x(startKm + mark)
            var tick = Path()
            tick.move(to: CGPoint(x: px, y: bl))
            tick.addLine(to: CGPoint(x: px, y: bl + 5))
            ctx.stroke(tick, with: .color(ink), lineWidth: 1)
            let nearEnd = !isLast && i == marks.count - 2 && (x(startKm + marks[i + 1]) - px) < 40
            if nearEnd { continue }
            // Longitud final omitida si el último tramo mide menos de medio tramo,
            // salvo en un puerto de un solo tramo, donde se muestra siempre.
            if isLast && marks.count > 2 && (mark - marks[i - 1]) < 0.5 * detail.segmentLength { continue }
            let text: String
            if isLast {
                text = "\(ProfileFormat.fixed(mark)) km"
            } else if abs(mark - mark.rounded()) < 1e-6 {
                text = "\(Int(mark.rounded()))"
            } else {
                text = ProfileFormat.fixed(mark)
            }
            ctx.draw(Text(text).font(.cc(10.5)).foregroundStyle(muted),
                     at: CGPoint(x: px, y: bl + 11),
                     anchor: i == 0 ? .topLeading : isLast ? .topTrailing : .top)
        }

        // Cursor: línea vertical discontinua y punto sobre la curva.
        if let cursorKm {
            let km = startKm + cursorKm
            let cx = x(km), cy = y(detail.altitude(atKm: km))
            var line = Path()
            line.move(to: CGPoint(x: cx, y: mt))
            line.addLine(to: CGPoint(x: cx, y: bl))
            ctx.stroke(line, with: .color(ink), style: StrokeStyle(lineWidth: 1.2, dash: [3, 3]))
            let dot = CGRect(x: cx - 4.5, y: cy - 4.5, width: 9, height: 9)
            ctx.fill(Path(ellipseIn: dot), with: .color(ink))
            ctx.stroke(Path(ellipseIn: dot), with: .color(card), lineWidth: 2)
        }

        // Cima: el marcador del perfil general.
        let hc = detail.category == "HC"
        ProfileProDrawing.drawMarker(
            ctx: &ctx, center: CGPoint(x: x(detail.km), y: y(detail.summitAltitude)),
            radius: hc ? 9 : 9.5, kind: .cima, category: detail.category,
            style: ProfileProStyle(theme: theme, colorHex: nil, dark: dark)
        )
    }
}

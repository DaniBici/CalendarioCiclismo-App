import SwiftUI

/// Silueta del maillot común (18 × 18 unidades, viewBox con 0,6 de margen para
/// el filete), igual que `JERSEY_PATH` de js/jerseys.js y `JerseyIcon` de Android.
struct JerseyShape: Shape {
    func path(in rect: CGRect) -> Path {
        let u = min(rect.width, rect.height) / 19.2
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + (x + 0.6) * u, y: rect.minY + (y + 0.6) * u)
        }
        var path = Path()
        path.move(to: p(6.4, 0.7))
        path.addQuadCurve(to: p(11.6, 0.7), control: p(9, 3.2))
        path.addLine(to: p(14.6, 1.5))
        path.addLine(to: p(17.8, 6.9))
        path.addLine(to: p(15.3, 8.6))
        path.addLine(to: p(14, 6.6))
        path.addLine(to: p(14, 17.3))
        path.addLine(to: p(4, 17.3))
        path.addLine(to: p(4, 6.6))
        path.addLine(to: p(2.7, 8.6))
        path.addLine(to: p(0.2, 6.9))
        path.addLine(to: p(3.4, 1.5))
        path.closeSubpath()
        return path
    }
}

/// Maillot de líder o de campeón junto al nombre (16 pt, filete del color de
/// borde de la web para que el blanco no desaparezca). Al tocarlo, su texto.
struct JerseyIcon: View {
    let mark: JerseyMark
    var size: CGFloat = 16

    private static let edge = Color(light: "c8cacf", dark: "4c5058")

    @State private var showsLabel = false

    /// Como los distintivos J, W, P, D y S (`RiderMarkView`): al tocarlo, un
    /// globo con su texto; con puntero, la ayuda al pasar por encima.
    var body: some View {
        Button {
            showsLabel = true
        } label: {
            drawing
                .padding(.vertical, 6)
                .minimumHitArea(CGSize(width: size, height: size + 12))
        }
        .buttonStyle(.plain)
        .padding(.vertical, -6)
        .help(mark.label)
        .accessibilityLabel(mark.label)
        .popover(isPresented: $showsLabel) {
            Text(mark.label)
                .ccFont(.s13)
                .padding(12)
                .presentationCompactAdaptation(.popover)
        }
    }

    /// Filete debajo del dibujo y con el doble de grosor: solo asoma su mitad
    /// exterior y no tapa el borde del diseño.
    private var drawing: some View {
        fill
            .frame(width: size, height: size)
            .clipShape(JerseyShape())
            .background { JerseyShape().stroke(Self.edge, style: StrokeStyle(lineWidth: 2, lineJoin: .round)) }
    }

    @ViewBuilder
    private var fill: some View {
        switch mark.fill {
        case .color(let hex):
            Color(hex: hex)
        case .flag(let code):
            Image("Flags/\(code)")
                .resizable()
                .interpolation(.high)
                .scaledToFill()
        case .spec(let spec):
            Canvas { context, canvas in
                Self.draw(spec, in: &context, size: canvas)
            }
        }
    }

    /// Capas del diseño, en el orden de js/jerseys.js (specLayers).
    private static func draw(_ spec: JerseySpec, in context: inout GraphicsContext, size: CGSize) {
        let u = min(size.width, size.height) / 19.2
        func r(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> CGRect {
            CGRect(x: (x + 0.6) * u, y: (y + 0.6) * u, width: w * u, height: h * u)
        }
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: (x + 0.6) * u, y: (y + 0.6) * u) }
        func color(_ hex: String?) -> Color? { hex.flatMap { RaceJerseys.isHex($0) ? Color(hex: $0) : nil } }

        context.fill(Path(r(-0.6, -0.6, 19.2, 19.2)), with: .color(color(spec.base) ?? .white))
        if let sleeves = color(spec.sleeves) {
            var path = Path()
            for side in [[(11.6, 0.7), (14.6, 1.5), (17.8, 6.9), (15.3, 8.6), (14, 6.6), (14, 2)],
                         [(6.4, 0.7), (3.4, 1.5), (0.2, 6.9), (2.7, 8.6), (4, 6.6), (4, 2)]] {
                path.addLines(side.map { p($0.0, $0.1) })
                path.closeSubpath()
            }
            context.fill(path, with: .color(sleeves))
        }
        let torso = (x: 4.0, y: 0.7, w: 10.0, h: 16.6)
        for band in spec.bands {
            guard let fill = color(band.color), band.to > band.from else { continue }
            let rect = band.vertical
                ? r(torso.x + torso.w * band.from, -0.6, torso.w * (band.to - band.from), 19.2)
                : r(band.fullWidth ? -0.6 : torso.x, torso.y + torso.h * band.from,
                    band.fullWidth ? 19.2 : torso.w, torso.h * (band.to - band.from))
            context.fill(Path(rect), with: .color(fill))
        }
        for shape in spec.shapes {
            guard let fill = color(shape.color), shape.w > 0, shape.h > 0 else { continue }
            let w = torso.w * shape.w, h = torso.h * shape.h
            let path = shape.ellipse
                ? Path(ellipseIn: r(torso.x + torso.w * shape.x - w / 2, torso.y + torso.h * shape.y - h / 2, w, h))
                : Path(r(torso.x + torso.w * shape.x, torso.y + torso.h * shape.y, w, h))
            context.fill(path, with: .color(fill))
        }
        for layer in spec.layers {
            guard let fill = color(layer.fill) else { continue }
            var path = Path()
            for poly in layer.polys {
                var points: [CGPoint] = []
                var i = 0
                while i + 1 < poly.count { points.append(p(poly[i], poly[i + 1])); i += 2 }
                path.addLines(points)
                path.closeSubpath()
            }
            context.fill(path, with: .color(fill), style: FillStyle(eoFill: true, antialiased: true))
        }
        let cuffs = spec.cuffs.compactMap(color)
        for index in cuffs.indices.reversed() {
            let t = 1.9 * CGFloat(index + 1) / CGFloat(cuffs.count)
            var path = Path()
            path.addLines([p(0.2 + 0.51 * t, 6.9 - 0.86 * t), p(2.7 + 0.51 * t, 8.6 - 0.86 * t), p(2.7, 8.6), p(0.2, 6.9)])
            path.closeSubpath()
            path.addLines([p(17.8 - 0.51 * t, 6.9 - 0.86 * t), p(15.3 - 0.51 * t, 8.6 - 0.86 * t), p(15.3, 8.6), p(17.8, 6.9)])
            path.closeSubpath()
            context.fill(path, with: .color(cuffs[index]))
        }
    }
}

/// Maillots de la tabla visible por globalRiderId; las filas los leen del entorno.
private struct RiderJerseysKey: EnvironmentKey {
    static let defaultValue: [String: JerseyMark] = [:]
}

extension EnvironmentValues {
    var riderJerseys: [String: JerseyMark] {
        get { self[RiderJerseysKey.self] }
        set { self[RiderJerseysKey.self] = newValue }
    }
}

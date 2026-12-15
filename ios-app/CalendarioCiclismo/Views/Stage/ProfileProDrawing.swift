import SwiftUI

/// Colores que usa el dibujo del perfil: silueta de la carrera, tinta,
/// superficie y tema de marcadores. Espejo de `silhouetteColors` y de las
/// variables CSS que lee `js/stage/elevation-profile-pro.js`.
struct ProfileProStyle: Equatable {
    let theme: ProfileTheme
    let colorHex: String?
    let dark: Bool

    /// Silueta del color de la carrera. Con un color casi blanco (contraste
    /// menor de 1,15 a 1 con el blanco) o ausente se usa una tinta neutra: no
    /// se distinguiría del fondo. Los claros como el amarillo del Tour valen,
    /// porque el contorno oscuro los separa. En oscuro la silueta se apaga un
    /// 28 % y los tramos de puerto un 50 %.
    var silhouette: (base: Color, tone: Color) {
        let muted = AppTheme.textMuted, card = AppTheme.cardBackground
        guard let hex = Self.normalizedHex(colorHex), let lum = Self.luminance(hex),
              1.05 / (lum + 0.05) >= 1.15 else {
            return (muted.mix(with: card, by: 0.45), muted.mix(with: card, by: 0.15))
        }
        let color = Color(hex: hex)
        return (color.mix(with: .black, by: dark ? 0.28 : 0),
                color.mix(with: .black, by: dark ? 0.50 : 0.28))
    }

    var ink: Color { AppTheme.textPrimary }
    var card: Color { AppTheme.cardBackground }
    var border: Color { AppTheme.border }
    var muted: Color { AppTheme.textMuted }

    /// Relleno del marcador de cada tipo de elemento.
    func fill(for kind: ProfileProLayout.Kind) -> Color {
        let colors = theme.colors
        switch kind {
        case .cima: return colors.cima
        case .sprint: return colors.sprint
        case .bonus: return colors.bonus
        case .split: return Color(hex: "00838f")
        case .sterrato: return Color(hex: "9c7a3c")
        case .pave, .town: return Color(hex: "6b6f78")
        }
    }

    private static func normalizedHex(_ value: String?) -> String? {
        guard var hex = value?.trimmingCharacters(in: .whitespaces) else { return nil }
        if !hex.hasPrefix("#") { hex = "#" + hex }
        if hex.count == 4 {
            hex = "#" + hex.dropFirst().map { "\($0)\($0)" }.joined()
        }
        return hex.count == 7 ? hex : nil
    }

    private static func luminance(_ hex: String) -> Double? {
        guard let rgb = UInt64(hex.dropFirst(), radix: 16) else { return nil }
        func linear(_ shift: UInt64) -> Double {
            let c = Double((rgb >> shift) & 0xFF) / 255
            return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * linear(16) + 0.7152 * linear(8) + 0.0722 * linear(0)
    }
}

/// Dibujo del perfil con estética de gran vuelta a partir de `ProfileProLayout`.
enum ProfileProDrawing {

    // MARK: Perfil completo

    static func draw(ctx: inout GraphicsContext, layout g: ProfileProLayout, style: ProfileProStyle) {
        guard g.line.count >= 2 else { return }
        let colors = style.silhouette
        let ml = g.ml, bl = g.bl

        var silhouette = Path()
        silhouette.move(to: CGPoint(x: g.line[0].x, y: bl))
        for p in g.line { silhouette.addLine(to: p) }
        silhouette.addLine(to: CGPoint(x: g.line[g.line.count - 1].x, y: bl))
        silhouette.closeSubpath()
        ctx.fill(silhouette, with: .color(colors.base))

        // Tramos de puerto: un tono más oscuro; no indican pendiente.
        for zone in g.climbZones {
            var path = Path()
            path.addLines(zone.points)
            path.closeSubpath()
            ctx.fill(path, with: .color(colors.tone))
        }

        if g.showTexture { drawTexture(ctx: &ctx, layout: g, style: style, silhouette: silhouette) }

        // Escala de altitud: rejilla fina discontinua y rótulos a la izquierda.
        for tick in g.altitudeTicks {
            var grid = Path()
            grid.move(to: CGPoint(x: ml, y: tick.y))
            grid.addLine(to: CGPoint(x: ml + g.pw, y: tick.y))
            ctx.stroke(grid, with: .color(style.ink.opacity(0.16)),
                       style: StrokeStyle(lineWidth: 0.8, dash: [4, 3]))
            ctx.draw(Text(tick.text).font(.cc(11)).foregroundStyle(style.muted),
                     at: CGPoint(x: ml - 7, y: tick.y), anchor: .trailing)
        }
        ctx.draw(Text("m").font(.cc(10)).foregroundStyle(style.muted),
                 at: CGPoint(x: ml - 7, y: g.mt - 12), anchor: .trailing)

        var outline = Path()
        outline.addLines(g.line)
        ctx.stroke(outline, with: .color(style.ink),
                   style: StrokeStyle(lineWidth: g.compact ? 1.1 : 1.25, lineCap: .round, lineJoin: .round))

        // Regla de kilómetros.
        for band in g.rulerBands {
            ctx.fill(Path(CGRect(x: band.x0, y: bl, width: band.x1 - band.x0, height: 7)),
                     with: .color(band.dark ? style.ink : style.border))
        }
        let rulerFont = Font.cc(g.compact ? 10 : 11)
        for label in g.rulerLabels {
            ctx.draw(Text(label.text).font(rulerFont).foregroundStyle(style.muted),
                     at: CGPoint(x: label.x, y: bl + 11),
                     anchor: label.leading ? .topLeading : .top)
        }

        // Sectores de pavé y sterrato.
        for sector in g.sectors {
            ctx.fill(Path(sector.rect), with: .color(sector.cobblestone ? style.muted : Color(hex: "c4975a")))
        }
        if let summary = g.sectorSummary {
            ctx.draw(Text(summary).font(.cc(10.5)).foregroundStyle(style.muted),
                     at: CGPoint(x: ml + g.pw, y: bl + 46), anchor: .bottomTrailing)
        }

        for annotation in g.annotations { drawAnnotation(ctx: &ctx, annotation, style: style) }

        drawFlags(ctx: &ctx, layout: g, style: style)

        if !g.compact {
            // Localidades bajo la regla (o bajo los sectores), con 12 de margen hasta el borde.
            let namesY = bl + (g.sectors.isEmpty ? 40 : 60)
            ctx.draw(Text(g.startName).font(.cc(12.5, weight: .bold)).foregroundStyle(style.ink),
                     at: CGPoint(x: ml, y: namesY), anchor: .bottomLeading)
            ctx.draw(Text(g.finishName).font(.cc(12.5, weight: .bold)).foregroundStyle(style.ink),
                     at: CGPoint(x: ml + g.pw, y: namesY), anchor: .bottomTrailing)
        }
    }

    /// Líneas de eco del relieve y trazos diagonales de baja opacidad (8 %)
    /// recortados por la silueta (excepción acotada de los
    /// criterios de interfaz). Decorativa: sin información.
    private static func drawTexture(ctx: inout GraphicsContext, layout g: ProfileProLayout,
                                    style: ProfileProStyle, silhouette: Path) {
        let ink = style.dark ? Color.white : Color(hex: "10131a")
        ctx.drawLayer { layer in
            layer.clip(to: silhouette)
            for i in 1...8 {
                let opacity = ProfileProLayout.textureOpacity * 1.5 * (1 - Double(i - 1) / 8)
                var echo = Path()
                echo.addLines(g.line.map { CGPoint(x: $0.x, y: $0.y + CGFloat(i) * g.echoStep) })
                layer.stroke(echo, with: .color(ink.opacity(opacity)),
                             style: StrokeStyle(lineWidth: 1, lineJoin: .round))
            }
            let gap: CGFloat = g.compact ? 6 : 7
            var hatch = Path()
            var x = g.ml - g.ph
            while x < g.ml + g.pw {
                hatch.move(to: CGPoint(x: x, y: g.bl))
                hatch.addLine(to: CGPoint(x: x + g.ph, y: g.mt))
                x += gap
            }
            layer.stroke(hatch, with: .color(ink.opacity(ProfileProLayout.textureOpacity)), lineWidth: 0.7)
        }
    }

    private static func drawAnnotation(ctx: inout GraphicsContext, _ a: ProfileProLayout.Annotation, style: ProfileProStyle) {
        var pole = Path()
        pole.move(to: CGPoint(x: a.poleX, y: a.poleTop))
        pole.addLine(to: CGPoint(x: a.poleX, y: a.poleBottom))
        ctx.stroke(pole, with: .color(style.ink), lineWidth: a.poleWidth)
        if let dot = a.dot {
            let rect = CGRect(x: dot.x - 3, y: dot.y - 3, width: 6, height: 6)
            ctx.fill(Path(ellipseIn: rect), with: .color(style.ink))
            ctx.stroke(Path(ellipseIn: rect), with: .color(style.card), lineWidth: 1.2)
        }
        if let label = a.label { drawLabel(ctx: &ctx, label, style: style) }
        for marker in a.markers {
            drawMarker(ctx: &ctx, center: marker.center, radius: marker.radius,
                       kind: marker.item.kind, category: marker.item.category, style: style)
        }
    }

    /// Rótulo girado 90° junto al palo: nombre propio (acento), nombre en
    /// negrita y, si cabe, altitud, longitud y pendiente media.
    private static func drawLabel(ctx: inout GraphicsContext, _ label: ProfileProLayout.Label, style: ProfileProStyle) {
        var c = ctx
        c.translateBy(x: label.origin.x, y: label.origin.y)
        c.rotate(by: .degrees(-90))
        let fs = ProfileProLayout.fontSize
        let descent = fs * 0.22
        var x: CGFloat = 0
        func put(_ text: Text) {
            let resolved = c.resolve(text)
            let size = resolved.measure(in: CGSize(width: 10_000, height: 100))
            c.draw(resolved, at: CGPoint(x: x, y: descent), anchor: .bottomLeading)
            x += size.width + 8
        }
        // Nombre siempre; el nombre propio de la cima, después y en acento.
        put(Text(label.name).font(.cc(fs, weight: .bold)).foregroundStyle(style.ink))
        if let honor = label.honor {
            put(Text(honor).font(.cc(fs, weight: .bold)).foregroundStyle(AppTheme.accentText))
        }
        if let detail = label.detail {
            put(Text(detail).font(.cc(fs - 1.5)).foregroundStyle(style.muted))
        }
    }

    // MARK: Marcador

    /// Círculo con la categoría, rombo con «HC», o el glifo del tipo, con un
    /// aro del color de la superficie. `radius` 9 es el tamaño de escritorio.
    static func drawMarker(ctx: inout GraphicsContext, center: CGPoint, radius r: CGFloat,
                           kind: ProfileProLayout.Kind, category: String?, style: ProfileProStyle) {
        let hc = kind == .cima && category == "HC"
        let fill = style.fill(for: kind)
        let ring = style.card
        if hc {
            let side = r * 1.9
            var path = Path(roundedRect: CGRect(x: -side / 2, y: -side / 2, width: side, height: side), cornerRadius: 2)
            path = path.applying(CGAffineTransform(rotationAngle: .pi / 4).concatenating(CGAffineTransform(translationX: center.x, y: center.y)))
            ctx.fill(path, with: .color(fill))
            ctx.stroke(path, with: .color(ring), lineWidth: 2.4)
        } else {
            let rect = CGRect(x: center.x - r, y: center.y - r, width: r * 2, height: r * 2)
            ctx.fill(Path(ellipseIn: rect), with: .color(fill))
            ctx.stroke(Path(ellipseIn: rect), with: .color(ring), lineWidth: 2.4)
        }
        var c = ctx
        c.translateBy(x: center.x, y: center.y)
        c.scaleBy(x: r / 9, y: r / 9)
        let white = GraphicsContext.Shading.color(.white)
        switch kind {
        case .cima:
            let cat = category?.trimmingCharacters(in: .whitespaces) ?? ""
            if cat.isEmpty || cat == "M" {
                var m = Path()
                m.addLines([CGPoint(x: -7, y: 3.5), CGPoint(x: -2.5, y: -3.5), CGPoint(x: 0, y: 0),
                            CGPoint(x: 2.5, y: -4), CGPoint(x: 7, y: 3.5)])
                m.closeSubpath()
                c.fill(m, with: white)
            } else {
                c.draw(Text(cat).font(.cc(hc ? 8 : 11, weight: .bold)).foregroundStyle(.white),
                       at: CGPoint(x: 0, y: 0.5), anchor: .center)
            }
        case .sprint, .bonus:
            let color = kind == .bonus ? style.theme.colors.bonusText : style.theme.colors.sprintText
            c.draw(Text(kind == .bonus ? "B" : "S").font(.cc(11, weight: .bold)).foregroundStyle(color),
                   at: CGPoint(x: 0, y: 0.5), anchor: .center)
        case .split:
            let st = StrokeStyle(lineWidth: 1.6, lineCap: .round)
            var a = Path(); a.move(to: CGPoint(x: 0, y: -4)); a.addLine(to: CGPoint(x: 0, y: -0.6))
            var b = Path(); b.move(to: .zero); b.addLine(to: CGPoint(x: 2.6, y: 0))
            var t = Path(); t.move(to: CGPoint(x: -2, y: -7)); t.addLine(to: CGPoint(x: 2, y: -7))
            c.stroke(a, with: white, style: st); c.stroke(b, with: white, style: st); c.stroke(t, with: white, style: st)
        case .pave:
            // Rejilla 3 × 3 (Lucide `grid-3x3`), la misma del mapa y del botón del documento.
            c.stroke(paveGridPath(half: 5.5), with: white,
                     style: StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round))
        case .sterrato:
            let st = StrokeStyle(lineWidth: 1.8)
            for e in [(-3.2, 2.2, 3.4, 2.3), (3.6, 2.2, 3.0, 2.1), (0.0, -3.0, 3.4, 2.3)] {
                c.stroke(Path(ellipseIn: CGRect(x: e.0 - e.2, y: e.1 - e.3, width: e.2 * 2, height: e.3 * 2)),
                         with: white, style: st)
            }
        case .town:
            break
        }
    }

    // MARK: Banderas

    private static func drawFlags(ctx: inout GraphicsContext, layout g: ProfileProLayout, style: ProfileProStyle) {
        let sx = g.startFlag.x, sy = g.startFlag.y
        var pole = Path()
        pole.move(to: CGPoint(x: sx, y: sy - 20)); pole.addLine(to: CGPoint(x: sx, y: sy))
        ctx.stroke(pole, with: .color(style.ink), lineWidth: 1.6)
        var flag = Path()
        flag.addLines([CGPoint(x: sx, y: sy - 20), CGPoint(x: sx + 11, y: sy - 15.5), CGPoint(x: sx, y: sy - 11)])
        flag.closeSubpath()
        ctx.fill(flag, with: .color(style.ink))

        guard g.showsFinishFlag else { return }
        let fx = g.finishFlag.x, fy = g.finishFlag.y
        var fpole = Path()
        fpole.move(to: CGPoint(x: fx, y: fy - 22)); fpole.addLine(to: CGPoint(x: fx, y: fy))
        ctx.stroke(fpole, with: .color(style.ink), lineWidth: 1.6)
        for i in 0..<2 {
            for j in 0..<3 {
                let rect = CGRect(x: fx + 1 + CGFloat(j) * 6, y: fy - 22 + CGFloat(i) * 6, width: 6, height: 6)
                ctx.fill(Path(rect), with: .color((i + j) % 2 == 1 ? style.card : style.ink))
                ctx.stroke(Path(rect), with: .color(style.ink), lineWidth: 0.6)
            }
        }
    }
}

/// Rejilla 3 × 3 del pavé (Lucide `grid-3x3`) centrada en el origen, con
/// semilado `half`: un cuadrado de esquinas redondeadas y dos líneas por eje.
/// Única fuente del icono de pavé en iOS (perfil, Puntos clave, miniperfil).
func paveGridPath(half: CGFloat) -> Path {
    var p = Path(roundedRect: CGRect(x: -half, y: -half, width: half * 2, height: half * 2),
                 cornerRadius: half * 0.27)
    let third = half * 2 / 3
    for i in 1...2 {
        let o = -half + third * CGFloat(i)
        p.move(to: CGPoint(x: -half, y: o)); p.addLine(to: CGPoint(x: half, y: o))
        p.move(to: CGPoint(x: o, y: -half)); p.addLine(to: CGPoint(x: o, y: half))
    }
    return p
}

import SwiftUI

/// Geometría del perfil de altimetría con estética de gran vuelta: silueta,
/// regla de kilómetros, palos, marcadores y rótulos verticales. Función pura
/// de los datos y del tamaño; el dibujo (`ProfileProCanvas`) solo recorre el
/// resultado.
///
/// Espejo de `buildProfileProSVG` (`js/stage/elevation-profile-pro.js`).
/// Diseño y decisiones: `docs/plans/perfiles-estetica-puertos.md`, secciones C,
/// F, G y H. Reglas que cumple:
/// - Sin pendientes en el perfil general ni rejilla.
/// - Todos los iconos (puertos, sprints, bonificaciones, sectores) se dibujan
///   siempre. Cuando no cabe todo solo se recorta el texto, por capas de
///   importancia: completo, nombre y solo icono.
/// - Los palos y marcadores no cruzan el texto de otro elemento (prueba de
///   rectángulos con margen de 1,5). Los elementos del mismo punto se apilan.
/// - Sin texto por debajo de 520 puntos de ancho.
/// Mantener las constantes en paridad con la web y con Android.
struct ProfileProLayout {

    // MARK: Constantes (mismas que la web)

    /// Por debajo de este alto el dibujo no lleva textura.
    static let textureMinHeight: CGFloat = 150
    static let textureOpacity: Double = 0.08
    /// Por debajo de este ancho el perfil va sin texto.
    static let compactBreakpoint: CGFloat = 520
    static let fontSize: CGFloat = 12
    private static let topMargin: CGFloat = 8
    private static let collisionMargin: CGFloat = 1.5

    // MARK: Tipos

    enum Kind: Equatable {
        case cima, sprint, bonus, split, pave, sterrato, town
    }

    /// Longitud y pendiente de un puerto sobre la curva del perfil.
    struct ClimbMeta: Equatable {
        let summitIndex: Int
        let startKm: Double
        let endKm: Double
        let lengthKm: Double
        let avgGradient: Double
    }

    struct Item {
        let kind: Kind
        let km: Double
        let cx: CGFloat
        let cy: CGFloat
        /// Altitud de la curva en `km` (la de la cima, como `effectiveSummitAlt`).
        let alt: Double
        let category: String?
        let honor: String?
        let featured: Bool
        let name: String
        let stats: ClimbMeta?
        let points: Double
        let length: Double
        let stars: Int?
        let summitIndex: Int?
        var importance: Double = 0
    }

    struct Marker {
        let center: CGPoint
        let radius: CGFloat
        let item: Item
    }

    struct Label {
        /// Origen del texto girado 90°: x del eje de la línea de base, y de la base.
        let origin: CGPoint
        let length: CGFloat
        let honor: String?
        let name: String
        let detail: String?
        let rect: CGRect
    }

    struct Annotation {
        let poleX: CGFloat
        let poleTop: CGFloat
        let poleBottom: CGFloat
        let poleWidth: CGFloat
        /// Punto del perfil que señala el palo (solo con rótulo).
        let dot: CGPoint?
        let markers: [Marker]
        let label: Label?
    }

    struct RulerBand {
        let x0: CGFloat
        let x1: CGFloat
        let dark: Bool
    }

    struct RulerLabel {
        let x: CGFloat
        let text: String
        let leading: Bool
    }

    struct Sector {
        let rect: CGRect
        let cobblestone: Bool
    }

    /// Zona sensible a un toque: abre la ficha del puerto `summitIndex`.
    struct HitArea {
        let rect: CGRect
        let summitIndex: Int
    }

    // MARK: Resultado

    let width: CGFloat
    let height: CGFloat
    let compact: Bool
    let ml: CGFloat
    let mr: CGFloat
    let mt: CGFloat
    let mb: CGFloat
    let pw: CGFloat
    let ph: CGFloat
    let bl: CGFloat
    let distance: Double

    /// Curva suavizada que se dibuja (los datos originales siguen mandando en
    /// las lecturas).
    let line: [CGPoint]
    let climbZones: [(summitIndex: Int, points: [CGPoint])]
    let climbs: [ClimbMeta]
    let annotations: [Annotation]
    let hitAreas: [HitArea]
    let rulerBands: [RulerBand]
    let rulerLabels: [RulerLabel]
    let sectors: [Sector]
    let sectorSummary: String?
    let startFlag: CGPoint
    let finishFlag: CGPoint
    /// La bandera de meta ondea a la derecha del palo, en el margen; si no
    /// cabe (modo compacto) no se dibuja.
    let showsFinishFlag: Bool
    let startName: String
    let finishName: String
    let showTexture: Bool
    let echoStep: CGFloat
    /// Escala de altitud: rejilla fina y rótulo de cada nivel.
    let altitudeTicks: [(y: CGFloat, text: String)]

    func x(_ km: Double) -> CGFloat { ml + CGFloat(km / distance) * pw }

    func km(forX x: CGFloat) -> Double {
        Double((max(ml, min(ml + pw, x)) - ml) / pw) * distance
    }

    // MARK: Cálculo

    init(
        profile: ElevationProfile,
        summits: [ProfileSummit],
        waypoints: [ProfileWaypoint],
        startLocation: String,
        finishLocation: String,
        width: CGFloat,
        height: CGFloat
    ) {
        let pts = profile.points
        let xMax = profile.distance
        let compact = width < Self.compactBreakpoint
        self.width = width
        self.height = height
        self.compact = compact
        distance = xMax

        let ML: CGFloat = compact ? 40 : 56
        let MR: CGFloat = compact ? 14 : 28
        // Sin sectores de pavé o sterrato, las localidades van justo bajo los kilómetros.
        let hasSectors = waypoints.contains { w in
            guard let km = w.km else { return false }
            return (w.type == "cobblestone" || w.type == "sterrato") && km >= 0 && km <= xMax
        }
        let MB: CGFloat = compact ? 46 : (hasSectors ? 76 : 56)
        let MT: CGFloat = compact ? 22 : (min(150, max(80, height * 0.36))).rounded()
        let PW = width - ML - MR
        let PH = height - MT - MB
        let BL = MT + PH
        ml = ML; mr = MR; mt = MT; mb = MB; pw = PW; ph = PH; bl = BL

        let amin = Double(pts.map(\.alt).min() ?? 0)
        let amax = Double(pts.map(\.alt).max() ?? 1)
        let span = max(1, amax - amin)
        // Escala de altitud: base 150 m bajo el mínimo y suelo de 1100 m para
        // comparar etapas de montaña entre sí; un recorrido de poco relieve lo
        // reduce (cuatro veces su altitud máxima, entre 100 y 1100 m).
        let minElevation = profile.minElevation.map(Double.init) ?? amin
        let maxElevation = profile.maxElevation.map(Double.init) ?? amax
        let yMin = max(0, minElevation - 150)
        let yFloor = min(1100, max(100, ceil(maxElevation * 4 / 100) * 100))
        let yMax = max(yFloor, maxElevation + min(200, yFloor * 0.2))
        let yRange = yMax - yMin
        let X: (Double) -> CGFloat = { ML + CGFloat($0 / xMax) * PW }
        let Y: (Double) -> CGFloat = { MT + PH - CGFloat(($0 - yMin) / yRange) * PH }

        // Curva suavizada: muchos GPX alternan subidas y bajadas de 10 a 50 m
        // entre puntos contiguos, que a esta escala se ven como dientes (y los
        // ecos de la textura los amplificarían). Cada punto se promedia con los
        // que caen a menos de 2 pt, con pesos en triángulo.
        let shown = Self.displayPoints(pts, halfWindowKm: 2 * xMax / Double(max(PW, 1)))
        line = shown.map { CGPoint(x: X($0.km), y: Y($0.alt)) }
        let shownAlt: (Double) -> Double = { Self.interpolate(shown, km: $0) }
        let rawAlt: (Double) -> Double = { ProfileSegment.interpolateAlt(points: pts, km: $0) }

        // Puertos con pie: estadísticas y zonas.
        var climbsMeta: [ClimbMeta] = []
        var zones: [(summitIndex: Int, points: [CGPoint])] = []
        for (index, s) in summits.enumerated() {
            guard let km = s.km, let start = s.startKm, start < km else { continue }
            let a = max(0, start), b = min(km, xMax)
            guard b - a >= 0.05 else { continue }
            let startAlt = rawAlt(a), summitAlt = rawAlt(b), len = b - a
            var q: [(Double, Double)] = [(a, shownAlt(a))]
            q += shown.filter { $0.km > a && $0.km < b }.map { ($0.km, $0.alt) }
            q.append((b, shownAlt(b)))
            var poly = q.map { CGPoint(x: X($0.0), y: Y($0.1)) }
            poly.append(CGPoint(x: X(b), y: BL))
            poly.append(CGPoint(x: X(a), y: BL))
            zones.append((index, poly))
            climbsMeta.append(ClimbMeta(
                summitIndex: index, startKm: a, endKm: b,
                lengthKm: (len * 10).rounded() / 10,
                avgGradient: ((summitAlt - startAlt) / (len * 1000) * 1000).rounded() / 10
            ))
        }
        climbs = climbsMeta
        climbZones = zones

        let yStep: Double = yRange <= 120 ? 25 : yRange <= 250 ? 50 : yRange < 600 ? 100 : yRange > 2500 ? 500 : 200
        var ticks: [(y: CGFloat, text: String)] = []
        var level = ceil(yMin / yStep) * yStep
        while level <= yMax {
            ticks.append((Y(level), ProfileFormat.meters(level)))
            level += yStep
        }
        altitudeTicks = ticks

        showTexture = height >= Self.textureMinHeight
        echoStep = max(9, PH * 0.065)

        // Regla de kilómetros: bandas alternas cada 10 km.
        var bands: [RulerBand] = []
        var k = 0.0, i = 0
        while k < xMax {
            let b = min(xMax, k + 10)
            bands.append(RulerBand(x0: X(k), x1: X(b), dark: i % 2 == 0))
            k += 10; i += 1
        }
        rulerBands = bands
        // Paso de rótulos: el menor que deja sitio al más ancho («190 km») y 10 de aire.
        let rulerSize: CGFloat = compact ? 10 : 11
        let labelStep = [10.0, 20, 50, 100].first { s in
            let widest = CGFloat("\(Int(floor(xMax / s) * s)) km".count) * rulerSize * 0.6
            return CGFloat(s / xMax) * PW >= widest + 10
        } ?? 100
        var labels: [RulerLabel] = []
        k = 0
        while k <= xMax + 0.01 {
            labels.append(RulerLabel(x: X(k), text: "\(Int(k)) km", leading: k == 0))
            k += labelStep
        }
        rulerLabels = labels

        // Sectores de pavé y sterrato: banda bajo la regla. En compacto no se
        // dibuja: quedaría suelta bajo los rótulos de km y los iconos ya marcan
        // cada sector.
        let bandH: CGFloat = 7
        let sectorY = BL + bandH + 20
        var sectorRects: [Sector] = []
        for w in waypoints where !compact {
            guard let wkm = w.km, (w.type == "cobblestone" || w.type == "sterrato"), wkm >= 0, wkm <= xMax else { continue }
            let len = (w.lengthKm ?? 0) > 0 ? w.lengthKm! : 0.4
            sectorRects.append(Sector(
                rect: CGRect(x: X(wkm), y: sectorY, width: max(2, CGFloat(len / xMax) * PW), height: 5),
                cobblestone: w.type == "cobblestone"
            ))
        }
        sectors = sectorRects
        let cobbles = waypoints.filter { $0.type == "cobblestone" && ($0.km ?? -1) >= 0 && ($0.km ?? -1) <= xMax }
        if cobbles.count >= 8 && !compact {
            let km = cobbles.reduce(0.0) { $0 + ($1.lengthKm ?? 0) }
            let total = km > 0 ? ", \(ProfileFormat.fixed(km)) km" : ""
            sectorSummary = LocaleService.shouldShowEnglishContent
                ? "\(cobbles.count) cobbled sectors\(total)"
                : "\(cobbles.count) sectores de pavé\(total)"
        } else {
            sectorSummary = nil
        }

        // Elementos anotados.
        var items: [Item] = []
        for (index, u) in summits.enumerated() {
            guard let ukm = u.km, ukm >= 0 else { continue }
            let kk = min(ukm, xMax)
            let meta = climbsMeta.first { $0.summitIndex == index }
            items.append(Item(
                kind: .cima, km: kk, cx: X(kk), cy: Y(shownAlt(kk)), alt: rawAlt(kk),
                category: u.category, honor: u.honor, featured: u.isFeatured,
                name: u.name ?? "", stats: meta,
                points: meta.map { $0.lengthKm * $0.avgGradient * $0.avgGradient } ?? 0,
                length: 0, stars: nil, summitIndex: meta != nil ? index : nil
            ))
        }
        for w in waypoints {
            guard let wkm = w.km, wkm >= 0, wkm <= xMax else { continue }
            let kind: Kind
            switch w.type {
            case "intermediate_sprint": kind = .sprint
            case "bonus_sprint": kind = .bonus
            case "intermediate_split": kind = .split
            case "cobblestone": kind = .pave
            case "sterrato": kind = .sterrato
            case "town": kind = .town
            default: continue
            }
            items.append(Item(
                kind: kind, km: wkm, cx: X(wkm), cy: Y(shownAlt(wkm)), alt: rawAlt(wkm),
                category: nil, honor: nil, featured: false, name: w.name ?? "", stats: nil,
                points: 0, length: w.lengthKm ?? 0,
                stars: (kind == .pave || kind == .sterrato) ? w.stars : nil, summitIndex: nil
            ))
        }

        // Importancia: decide quién conserva texto, nunca quién conserva icono.
        for n in items.indices {
            items[n].importance = Self.importance(of: items[n], xMax: xMax, amin: amin, span: span)
        }

        // Elementos del mismo punto (a menos de 4 pt): se apilan.
        struct Group { var cx: CGFloat; var its: [Item] }
        var groups: [Group] = []
        let sortedItems = items.enumerated().sorted { a, b in
            if a.element.cx != b.element.cx { return a.element.cx < b.element.cx }
            if a.element.importance != b.element.importance { return a.element.importance > b.element.importance }
            return a.offset < b.offset
        }.map(\.element)
        for it in sortedItems {
            if let last = groups.last, abs(it.cx - last.cx) < 4, it.kind != .town, last.its[0].kind != .town {
                groups[groups.count - 1].its.append(it)
            } else {
                groups.append(Group(cx: it.cx, its: [it]))
            }
        }
        for n in groups.indices {
            groups[n].its.sort { $0.importance > $1.importance }
        }
        let order = groups.enumerated().sorted { a, b in
            let ai = a.element.its[0].importance, bi = b.element.its[0].importance
            if ai != bi { return ai > bi }
            if a.element.cx != b.element.cx { return a.element.cx < b.element.cx }
            return a.offset < b.offset
        }.map(\.element)

        let total = items.count
        let dense = total > 30
        let kFull = compact ? 0 : Int(floor(PW / (dense ? 140 : 70)))
        let kName = compact ? 0 : Int(floor(PW / (dense ? 90 : 40)))
        let R: CGFloat = compact ? 7 : 9
        let FS = Self.fontSize, TOP = Self.topMargin, margin = Self.collisionMargin

        // Altura mínima de la curva bajo una columna de texto.
        let curveMinY: (CGFloat, CGFloat) -> CGFloat = { x0, x1 in
            var m = BL
            for p in shown {
                let x = X(p.km)
                if x >= x0 && x <= x1 { m = min(m, Y(p.alt)) }
            }
            let edge: (CGFloat) -> CGFloat = { x in
                Y(shownAlt(max(0, min(xMax, Double((x - ML) / PW) * xMax))))
            }
            return min(m, edge(x0), edge(x1))
        }

        // Banderas de salida y meta (reservan su sitio).
        let fx = X(xMax), fy = Y(shownAlt(xMax)), sx = X(0), sy = Y(shownAlt(0))
        startFlag = CGPoint(x: sx, y: sy)
        finishFlag = CGPoint(x: fx, y: fy)
        showsFinishFlag = MR >= 20
        struct Busy { var x0: CGFloat; var x1: CGFloat; var y0: CGFloat; var y1: CGFloat; var text = false }
        var busy: [Busy] = [Busy(x0: sx - 2, x1: sx + 14, y0: sy - 24, y1: sy + 1)]
        if showsFinishFlag { busy.append(Busy(x0: fx + 1, x1: fx + 20, y0: fy - 26, y1: fy + 1)) }
        func overlaps(_ r: Busy, _ o: Busy) -> Bool {
            r.x0 < o.x1 + margin && r.x1 > o.x0 - margin && r.y0 < o.y1 + margin && r.y1 > o.y0 - margin
        }
        func hit(_ r: Busy) -> Bool { busy.contains { overlaps(r, $0) } }
        func weight(_ r: Busy) -> Int { busy.reduce(0) { $0 + (overlaps(r, $1) ? ($1.text ? 10 : 1) : 0) } }

        func texto(_ it: Item, full: Bool) -> (String, String) {
            guard it.kind == .cima else { return (it.name, "") }
            if !full || it.name.isEmpty { return (it.name, "") }
            guard let st = it.stats else { return (it.name, "\(ProfileFormat.meters(it.alt)) m") }
            let al = LocaleService.shouldShowEnglishContent ? "at" : "al"
            return (it.name, "\(ProfileFormat.meters(it.alt)) m, \(ProfileFormat.fixed(st.lengthKm)) km \(al) \(ProfileFormat.fixed(st.avgGradient)) %")
        }

        var result: [Annotation] = []
        var hits: [HitArea] = []

        rankLoop: for (rank, g) in order.enumerated() {
            let it = g.its[0]
            let extra = Array(g.its.dropFirst())
            let nExtra = extra.count
            let isTown = it.kind == .town
            let levels: [Bool] = rank < kFull ? [true, false] : rank < kName ? [false] : []

            // 1. Con rótulo vertical a un lado del palo.
            if !compact {
                for full in levels {
                    let (l1, l2) = texto(it, full: full)
                    if l1.isEmpty { continue }
                    // Anchos medidos con Cronometro Sans (3 % de holgura): una
                    // estimación por letra recortaba nombres que cabían enteros.
                    let gap: CGFloat = 8
                    let nameW = Self.textWidth(l1, size: FS, weight: .bold)
                    let honorText = it.honor ?? ""
                    let honorW = honorText.isEmpty ? 0 : gap + Self.textWidth(honorText, size: FS, weight: .bold)
                    let detailW = l2.isEmpty ? 0 : gap + Self.textWidth(l2, size: FS - 1.5, weight: .regular)
                    let sides: [Bool] = [true, false] // true = izquierda; la derecha de la meta es de la bandera
                    for left in sides {
                        let x0 = left ? it.cx - FS - 5 : it.cx + 3
                        let x1 = left ? it.cx - 2 : it.cx + FS + 6
                        let base = min(it.cy, curveMinY(x0, x1)) - 6
                        let hStack = CGFloat(nExtra) * (2 * R + 3)
                        let free = base - TOP - 2 * R - 8 - hStack
                        if nameW > free && full { continue }
                        // El rótulo lleva siempre el nombre. El nombre propio va
                        // después, solo en la capa completa y si el nombre y él
                        // caben; la altitud y la longitud, si aún queda hueco.
                        let showHonor = full && !honorText.isEmpty && nameW + honorW <= free
                        let showDetail = full && !l2.isEmpty && nameW + (showHonor ? honorW : 0) + detailW <= free
                        let need = nameW + (showHonor ? honorW : 0) + (showDetail ? detailW : 0)
                        let L = min(need, free)
                        if L < 40 { continue }
                        let topM = base - L - R - 4
                        let rText = Busy(x0: x0, x1: x1, y0: base - L, y1: base + 2, text: true)
                        let rPole = Busy(x0: it.cx - 1.2, x1: it.cx + 1.2, y0: topM - hStack, y1: it.cy)
                        let rMark = Busy(x0: it.cx - R, x1: it.cx + R, y0: topM - R - hStack, y1: topM + R)
                        if hit(rText) || hit(rPole) || hit(rMark) { continue }
                        busy.append(contentsOf: [rText, rPole, rMark])
                        let bx = left ? it.cx - 5 : it.cx + 5 + FS * 0.75
                        var name = l1
                        if nameW > L { name = Self.truncated(l1, toWidth: L, size: FS, weight: .bold) }
                        let label = Label(
                            origin: CGPoint(x: bx, y: base), length: L,
                            honor: showHonor ? honorText : nil, name: name,
                            detail: showDetail ? l2 : nil,
                            rect: CGRect(x: rText.x0, y: rText.y0, width: rText.x1 - rText.x0, height: rText.y1 - rText.y0)
                        )
                        var markers: [Marker] = []
                        if !isTown {
                            markers.append(Marker(center: CGPoint(x: it.cx, y: topM), radius: R, item: it))
                            for (j, q) in extra.enumerated() {
                                markers.append(Marker(center: CGPoint(x: it.cx, y: topM - CGFloat(j + 1) * (2 * R + 3)), radius: R, item: q))
                            }
                        }
                        result.append(Annotation(
                            poleX: it.cx, poleTop: topM - hStack, poleBottom: it.cy, poleWidth: 1.2,
                            dot: CGPoint(x: it.cx, y: it.cy), markers: markers, label: label
                        ))
                        Self.addHits(for: g.its, markers: markers, label: label, into: &hits)
                        continue rankLoop
                    }
                }
            }
            if isTown { continue }

            // 2. Solo icono: siempre se dibuja. Palo corto, apilado y tamaño según densidad.
            let r = max(compact ? CGFloat(4.5) : 6, min(R, (PW / CGFloat(max(1, total))) * 0.62))
            let step = 2 * r + 3
            let hStack = CGFloat(nExtra) * step
            var best: (yb: CGFloat, pole: Busy, mark: Busy)?
            var bestWeight = Int.max
            for n in 0..<8 {
                let yb = it.cy - 10 - r - CGFloat(n) * step
                if yb - r - hStack < TOP { break }
                let rPole = Busy(x0: it.cx - 1.2, x1: it.cx + 1.2, y0: yb - hStack, y1: it.cy)
                let rMark = Busy(x0: it.cx - r, x1: it.cx + r, y0: yb - r - hStack, y1: yb + r)
                let w = weight(rPole) * 3 + weight(rMark)
                if w < bestWeight { bestWeight = w; best = (yb, rPole, rMark) }
                if w == 0 { break }
            }
            if best == nil {
                let yb = it.cy - 10 - r
                best = (yb,
                        Busy(x0: it.cx - 1.2, x1: it.cx + 1.2, y0: yb - hStack, y1: it.cy),
                        Busy(x0: it.cx - r, x1: it.cx + r, y0: yb - r - hStack, y1: yb + r))
            }
            let chosen = best!
            busy.append(contentsOf: [chosen.pole, chosen.mark])
            var markers = [Marker(center: CGPoint(x: it.cx, y: chosen.yb), radius: r, item: it)]
            for (j, q) in extra.enumerated() {
                markers.append(Marker(center: CGPoint(x: it.cx, y: chosen.yb - CGFloat(j + 1) * step), radius: r, item: q))
            }
            result.append(Annotation(
                poleX: it.cx, poleTop: chosen.yb - hStack, poleBottom: it.cy, poleWidth: 1,
                dot: nil, markers: markers, label: nil
            ))
            Self.addHits(for: g.its, markers: markers, label: nil, into: &hits)
        }
        annotations = result
        hitAreas = hits
        startName = startLocation
        finishName = finishLocation
    }

    // MARK: Auxiliares

    /// Ancho de un texto con Cronometro Sans y un 3 % de holgura.
    private static func textWidth(_ text: String, size: CGFloat, weight: Font.Weight) -> CGFloat {
        ceil((text as NSString).size(withAttributes: [.font: CCTypeface.uiFont(size, weight)]).width * 1.03)
    }

    /// Recorta con «…» al mayor número de letras que caben en `width`.
    private static func truncated(_ text: String, toWidth width: CGFloat, size: CGFloat, weight: Font.Weight) -> String {
        var count = text.count
        while count > 3 {
            let candidate = String(text.prefix(count - 1)).trimmingCharacters(in: .whitespaces) + "…"
            if textWidth(candidate, size: size, weight: weight) <= width { return candidate }
            count -= 1
        }
        return String(text.prefix(2)) + "…"
    }

    /// Zonas táctiles de los puertos de un grupo: cada marcador (con un mínimo
    /// de 36 pt para el dedo) y el rótulo.
    private static func addHits(for group: [Item], markers: [Marker], label: Label?, into hits: inout [HitArea]) {
        for marker in markers {
            guard let index = marker.item.summitIndex else { continue }
            let side = max(36, marker.radius * 2 + 12)
            hits.append(HitArea(
                rect: CGRect(x: marker.center.x - side / 2, y: marker.center.y - side / 2, width: side, height: side),
                summitIndex: index
            ))
        }
        if let label, let index = group[0].summitIndex {
            hits.append(HitArea(rect: label.rect.insetBy(dx: -6, dy: -2), summitIndex: index))
        }
    }

    private static func importance(of it: Item, xMax: Double, amin: Double, span: Double) -> Double {
        switch it.kind {
        case .cima:
            var v: Double
            switch it.category {
            case "HC": v = 100
            case "1": v = 80
            case "2": v = 62
            case "3": v = 48
            case "4": v = 38
            default: v = 20
            }
            if it.featured { v += 80 } // `featured` (y `honor`, que lo implica): titular editorial
            v += min(30, it.points / 20)
            if it.km >= xMax - 25 { v += 25 }
            if it.km >= xMax - 3 { v += 15 }
            return v + ((it.alt - amin) / span) * 15
        case .sprint: return 45
        case .bonus: return 35
        case .split: return 40
        case .town: return 5
        case .pave, .sterrato:
            var v = 18 + min(20, it.length * 5)
            if it.km >= xMax - 40 { v += 20 }
            if let stars = it.stars { v += Double(stars) * 8 }
            return v
        }
    }

    /// Media de cada punto con los que caen a menos de `halfWindowKm`, con
    /// pesos en triángulo. Un punto sin vecinos en la ventana conserva su altitud.
    static func displayPoints(_ points: [ElevationPoint], halfWindowKm: Double) -> [(km: Double, alt: Double)] {
        guard halfWindowKm > 0 else { return points.map { ($0.km, Double($0.alt)) } }
        var lower = 0
        return points.indices.map { i in
            let km = points[i].km
            while points[lower].km <= km - halfWindowKm { lower += 1 }
            var sum = 0.0, weights = 0.0
            var j = lower
            while j < points.count, points[j].km < km + halfWindowKm {
                let weight = 1 - abs(points[j].km - km) / halfWindowKm
                sum += weight * Double(points[j].alt)
                weights += weight
                j += 1
            }
            return (km, weights > 0 ? sum / weights : Double(points[i].alt))
        }
    }

    private static func interpolate(_ points: [(km: Double, alt: Double)], km: Double) -> Double {
        guard let first = points.first, let last = points.last else { return 0 }
        if km <= first.km { return first.alt }
        if km >= last.km { return last.alt }
        var lo = 0, hi = points.count - 1
        while hi - lo > 1 {
            let mid = (lo + hi) / 2
            if points[mid].km <= km { lo = mid } else { hi = mid }
        }
        let span = points[hi].km - points[lo].km
        let t = span > 0 ? (km - points[lo].km) / span : 0
        return points[lo].alt + t * (points[hi].alt - points[lo].alt)
    }
}

import SwiftUI

/// Clases de pendiente de la ficha de puerto, de menos a más dura. Límites
/// superiores en %. Espejo de `gradientClass` (web, js/stage/climb-sheet.js).
enum GradientClass: Int, CaseIterable {
    case under3, from3to6, from6to9, from9to12, over12

    static func of(_ gradient: Double) -> GradientClass {
        switch gradient {
        case ..<3: return .under3
        case ..<6: return .from3to6
        case ..<9: return .from6to9
        case ..<12: return .from9to12
        default: return .over12
        }
    }

    func color(dark: Bool) -> Color {
        switch self {
        case .under3: return Color(hex: dark ? "6b7585" : "c5cfdc")
        case .from3to6: return Color(hex: dark ? "d9a93a" : "f3c969")
        case .from6to9: return Color(hex: "ec8b3b")
        case .from9to12: return Color(hex: dark ? "ef6a3c" : "d1491f")
        case .over12: return Color(hex: dark ? "ff8a6a" : "8a1c12")
        }
    }

    /// Letra del porcentaje dentro del tramo: blanca sobre los dos tonos más
    /// oscuros en claro y siempre casi negra en oscuro, donde los rellenos son
    /// claros.
    func labelColor(dark: Bool) -> Color {
        if dark { return Color(hex: "111111") }
        return self.rawValue >= 3 ? .white : Color(hex: "1f1f1f")
    }

    var legend: String {
        switch self {
        case .under3: return LocaleService.t("Menos del 3 %", "Under 3 %")
        case .from3to6: return LocaleService.t("Del 3 al 6 %", "3 to 6 %")
        case .from6to9: return LocaleService.t("Del 6 al 9 %", "6 to 9 %")
        case .from9to12: return LocaleService.t("Del 9 al 12 %", "9 to 12 %")
        case .over12: return LocaleService.t("Más del 12 %", "Over 12 %")
        }
    }
}

/// Cifras y tramos de un puerto, calculados sobre el perfil de la jornada.
/// Espejo de `climbSheetModel` (web, js/stage/climb-sheet.js). Función pura.
///
/// Resolución: la pendiente de cada tramo sale de la curva del perfil con una
/// ventana igual al tramo (1 km, 2 km en puertos de más de 12 km). No se
/// imprimen tramos más finos que el dato.
struct ClimbDetail {
    struct Segment {
        let from: Double
        let to: Double
        /// Pendiente del tramo en %.
        let gradient: Double
        var gradientClass: GradientClass { .of(gradient) }
    }

    let name: String
    let category: String?
    let honor: String?
    /// Km de carrera del pie y de la cima.
    let startKm: Double
    let km: Double
    let length: Double
    let startAltitude: Double
    let summitAltitude: Double
    let gain: Double
    let averageGradient: Double
    /// Pendiente máxima medida en ventanas de 1 km.
    let maxGradient1km: Double
    let segments: [Segment]
    /// Longitud de los tramos completos (1 o 2 km).
    let segmentLength: Double
    /// Curva del puerto sobre la que se mide y se dibuja: `detail` si existe y,
    /// si no, el perfil de la jornada.
    let curve: [(km: Double, alt: Double)]
    let passageTimeUtc: String?

    /// Un resto final menor de este valor se une al último tramo completo.
    static let minimumRest = 0.3

    init?(summit: ProfileSummit, points: [ElevationPoint]) {
        guard let km = summit.km, let start = summit.startKm, start < km, points.count >= 2 else { return nil }
        // Curva: `detail` (altitudes cada 100 m medidas sobre el GPX) cuando
        // existe y, si no, el perfil de la jornada. Con `detail`: `alts[i]` a
        // `startKm + i·stepM/1000`, sin los puntos con km ≥ cima, y la serie se
        // cierra con `altitude` en la cima (o con la curva del perfil si falta).
        // Cima, desnivel y pendiente media salen de esa serie. Acordado con las
        // sesiones web y Android (12-12-2026).
        var curve: [(km: Double, alt: Double)] = []
        if let samples = summit.detail {
            let step = Double(samples.stepM) / 1000
            for (i, a) in samples.alts.enumerated() {
                let k = start + Double(i) * step
                if k < km - 1e-6 { curve.append((k, Double(a))) }
            }
            if curve.count >= 1 {
                let top = summit.altitude.map(Double.init) ?? ProfileSegment.interpolateAlt(points: points, km: km)
                curve.append((km, top))
            }
        }
        if curve.count < 2 {
            curve = [(start, ProfileSegment.interpolateAlt(points: points, km: start))]
            curve += points.filter { $0.km > start && $0.km < km }.map { ($0.km, Double($0.alt)) }
            curve.append((km, ProfileSegment.interpolateAlt(points: points, km: km)))
        }
        let alt: (Double) -> Double = { Self.interpolate(curve, km: $0) }
        let length = km - start
        guard length > 0 else { return nil }
        let a0 = alt(start), a1 = alt(km)

        // Pendiente máxima: la mayor de las ventanas de 1 km (o del puerto
        // entero si mide menos) que empiezan cada 100 m, más la que acaba en la
        // cima. Nunca puntual: una ventana más corta que el dato inventaría detalle.
        let window = min(1.0, length)
        let windowGradient: (Double) -> Double = { (alt($0 + window) - alt($0)) / (window * 1000) * 100 }
        var best = windowGradient(km - window)
        var windowStart = start
        while windowStart + window <= km + 1e-9 {
            best = max(best, windowGradient(windowStart))
            windowStart += 0.1
        }
        let average = (a1 - a0) / (length * 1000) * 100

        let unit = length > 12 ? 2.0 : 1.0
        var segs: [Segment] = []
        var from = start
        while km - from > 1e-6 {
            var to = min(km, from + unit)
            if km - to < Self.minimumRest && km - to > 1e-6 { to = km }
            let gradient = (alt(to) - alt(from)) / ((to - from) * 1000) * 100
            segs.append(Segment(from: from, to: to, gradient: gradient))
            from = to
        }

        name = summit.name ?? ""
        category = summit.category
        honor = summit.honor
        startKm = start
        self.km = km
        self.length = length
        startAltitude = a0
        summitAltitude = a1
        gain = a1 - a0
        averageGradient = average
        maxGradient1km = best
        segments = segs
        segmentLength = unit
        self.curve = curve
        passageTimeUtc = summit.timeUtc
    }

    func altitude(atKm km: Double) -> Double { Self.interpolate(curve, km: km) }

    private static func interpolate(_ curve: [(km: Double, alt: Double)], km: Double) -> Double {
        guard let first = curve.first, let last = curve.last else { return 0 }
        if km <= first.km { return first.alt }
        if km >= last.km { return last.alt }
        var lo = 0, hi = curve.count - 1
        while hi - lo > 1 {
            let mid = (lo + hi) / 2
            if curve[mid].km <= km { lo = mid } else { hi = mid }
        }
        let span = curve[hi].km - curve[lo].km
        return curve[lo].alt + (span > 0 ? (km - curve[lo].km) / span : 0) * (curve[hi].alt - curve[lo].alt)
    }

    /// Pendiente real en el cursor, en %: la de una ventana de 200 m centrada en
    /// él, desplazada si hace falta para no salirse del
    /// puerto. No es la del tramo de color ni la de un kilómetro entero.
    func gradient(atCursor cursorKm: Double) -> Double {
        let window = min(0.2, length)
        let center = startKm + cursorKm
        let from = min(max(center - window / 2, startKm), km - window)
        return (altitude(atKm: from + window) - altitude(atKm: from)) / (window * 1000) * 100
    }

    /// Lectura del cursor, a `cursorKm` desde el pie: «km 5,2 · 9,8 % · 1.834 m».
    /// El porcentaje es la pendiente real en ese punto (`gradient(atCursor:)`);
    /// la altitud, la de la curva del dibujo.
    func readout(atCursor cursorKm: Double) -> String {
        let km = startKm + cursorKm
        return "km \(ProfileFormat.fixed(cursorKm)) · \(ProfileFormat.gradient(gradient(atCursor: cursorKm))) % · \(ProfileFormat.meters(altitude(atKm: km))) m"
    }

    /// Categoría en texto: el nombre propio de la cima si lo tiene («Cima
    /// Coppi»), «Categoría especial» para HC o «Categoría 2». Sin categoría (o
    /// `M`), nada: la ficha no escribe «Sin categoría».
    var categoryText: String? {
        if let honor { return honor }
        switch category?.trimmingCharacters(in: .whitespaces) {
        case "HC": return LocaleService.t("Categoría especial", "Special category")
        case let c? where ["1", "2", "3", "4"].contains(c): return LocaleService.t("Categoría \(c)", "Category \(c)")
        default: return nil
        }
    }
}

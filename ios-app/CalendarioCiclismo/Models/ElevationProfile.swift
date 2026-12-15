import Foundation

struct ElevationProfile: Codable, Equatable {
    let distance: Double
    let elevationGain: Int?
    let elevationLoss: Int?
    let minElevation: Int?
    let maxElevation: Int?
    let points: [ElevationPoint]
}

/// Altitudes del puerto cada `stepM` metros desde el pie (`startKm`), medidas
/// sobre el GPX: `alts[i]` es la altitud entera en `startKm + i·stepM/1000`.
/// La cima exacta sigue siendo `ProfileSummit.altitude`. Opcional.
struct ClimbSamples: Codable, Equatable {
    let stepM: Int
    let alts: [Int]
}

struct ElevationPoint: Codable, Equatable {
    let km: Double
    let alt: Int
}

/// Cima o puerto sobre el perfil. `km` es opcional para tolerar registros
/// incompletos: si una fila queda en DB con `km: null`, el decode no rompe
/// (lo que antes provocaba un fallo en cascada en `loadDayComplete` y la
/// pantalla "Hoy" mostraba "datos no disponibles offline"). Los consumidores
/// deben filtrar `km == nil` antes de pintar.
struct ProfileSummit: Codable, Identifiable, Equatable {
    var id: String { "\(km ?? -1)-\(name ?? "")" }
    let name: String?
    let km: Double?
    let altitude: Int?
    let category: String?
    let side: String?
    let startKm: Double?
    /// Hora de paso por la cima (ISO 8601 UTC), introducida desde el rutómetro.
    /// Opcional: si falta, la guía de horarios la estima por interpolación.
    let timeUtc: String?
    /// Hora de paso por el pie del puerto (ISO 8601 UTC) del rutómetro.
    /// Opcional: si falta, el pie se estima por interpolación.
    let footTimeUtc: String?
    /// Nombre propio de la cima más alta de la edición (p. ej. «Cima Coppi»),
    /// con `category` HC. Opcional: las apps anteriores lo ignoran.
    let honor: String?
    /// Cima que conserva el texto completo del perfil cuando hay muchos
    /// elementos. `honor` lo implica (`isFeatured`).
    let featured: Bool
    /// Altitudes cada 100 m del pie a la cima (puertos con GPX). Sin él, la
    /// ficha usa la resolución del perfil.
    let detail: ClimbSamples?

    private enum CodingKeys: String, CodingKey {
        case name, km, altitude, category, side, startKm, timeUtc, footTimeUtc, honor, featured, detail
    }

    init(
        name: String?, km: Double?, altitude: Int?, category: String?, side: String?,
        startKm: Double?, timeUtc: String?, footTimeUtc: String?,
        honor: String? = nil, featured: Bool = false, detail: ClimbSamples? = nil
    ) {
        self.name = name
        self.km = km
        self.altitude = altitude
        self.category = category
        self.side = side
        self.startKm = startKm
        self.timeUtc = timeUtc
        self.footTimeUtc = footTimeUtc
        self.honor = honor
        self.featured = featured
        self.detail = detail
    }

    /// `honor` y `featured` son opcionales y se leen con tolerancia: un tipo
    /// incorrecto en uno de ellos los descarta sin anular la lista entera.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = try c.decodeIfPresent(String.self, forKey: .name)
        km = try c.decodeIfPresent(Double.self, forKey: .km)
        altitude = try c.decodeIfPresent(Int.self, forKey: .altitude)
        category = try c.decodeIfPresent(String.self, forKey: .category)
        side = try c.decodeIfPresent(String.self, forKey: .side)
        startKm = try c.decodeIfPresent(Double.self, forKey: .startKm)
        timeUtc = try c.decodeIfPresent(String.self, forKey: .timeUtc)
        footTimeUtc = try c.decodeIfPresent(String.self, forKey: .footTimeUtc)
        let honorText = (try? c.decodeIfPresent(String.self, forKey: .honor))?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        honor = honorText.flatMap { $0.isEmpty ? nil : $0 }
        featured = (try? c.decodeIfPresent(Bool.self, forKey: .featured)) ?? false
        let samples = try? c.decodeIfPresent(ClimbSamples.self, forKey: .detail)
        detail = samples.flatMap { $0.stepM > 0 && $0.alts.count >= 2 ? $0 : nil }
    }

    var isFeatured: Bool { featured || honor != nil }

    /// Longitud y pendiente media derivadas del GPX. Devuelve nil si
    /// startKm no está fijado o si es inconsistente.
    func climbStats(points: [ElevationPoint]) -> (lengthKm: Double, avgGradient: Double)? {
        guard let km, let start = startKm, start < km, points.count >= 2 else { return nil }

        func interp(_ k: Double) -> Double {
            if k <= points.first!.km { return Double(points.first!.alt) }
            if k >= points.last!.km  { return Double(points.last!.alt) }
            for i in 0..<(points.count - 1) {
                let p0 = points[i], p1 = points[i + 1]
                if k >= p0.km && k <= p1.km {
                    let span = p1.km - p0.km
                    if span <= 0 { return Double(p0.alt) }
                    let t = (k - p0.km) / span
                    return Double(p0.alt) + t * Double(p1.alt - p0.alt)
                }
            }
            return Double(points.last!.alt)
        }

        let summitAlt = altitude.map(Double.init) ?? interp(min(km, points.last!.km))
        let startAlt  = interp(start)
        let length    = km - start
        guard length > 0 else { return nil }
        let gradient = ((summitAlt - startAlt) / (length * 1000)) * 100
        return (length, gradient)
    }
}

/// Waypoint del perfil (sprint, paso intermedio, sector empedrado, etc.).
/// `km` opcional por el mismo motivo que en `ProfileSummit`.
struct ProfileWaypoint: Codable, Identifiable, Equatable {
    var id: String { "\(km ?? -1)-\(type)" }
    let name: String?
    let km: Double?
    let type: String
    let lengthKm: Double?
    /// Hora de paso (ISO 8601 UTC) del rutómetro. Opcional (se estima si falta).
    let timeUtc: String?
    /// Gradación de un sector `cobblestone` o `sterrato` (1 a 5). Solo pesa en
    /// la importancia del perfil; nunca se muestra como texto.
    let stars: Int?

    private enum CodingKeys: String, CodingKey {
        case name, km, type, lengthKm, timeUtc, stars
    }

    init(name: String?, km: Double?, type: String, lengthKm: Double?, timeUtc: String?, stars: Int? = nil) {
        self.name = name
        self.km = km
        self.type = type
        self.lengthKm = lengthKm
        self.timeUtc = timeUtc
        self.stars = stars
    }

    /// `stars` se lee con tolerancia: solo vale un entero de 1 a 5; cualquier
    /// otro valor o tipo se descarta sin anular la lista entera.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = try c.decodeIfPresent(String.self, forKey: .name)
        km = try c.decodeIfPresent(Double.self, forKey: .km)
        type = try c.decode(String.self, forKey: .type)
        lengthKm = try c.decodeIfPresent(Double.self, forKey: .lengthKm)
        timeUtc = try c.decodeIfPresent(String.self, forKey: .timeUtc)
        let raw = try? c.decodeIfPresent(Int.self, forKey: .stars)
        stars = raw.flatMap { (1...5).contains($0) ? $0 : nil }
    }
}

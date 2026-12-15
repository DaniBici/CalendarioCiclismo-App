import Foundation

/// Previsión de una jornada (tabla `race_weather`, una fila por jornada). La
/// escribe el VPS cada 4 horas con datos de MET Norway; la app solo la lee.
/// Contrato: `docs/memory/meteorologia.md`. Espejo de `js/stage/weather.js`.
struct RaceWeather: Codable, Hashable, Sendable {
    struct Summary: Codable, Hashable, Sendable {
        let v: Int?
        /// Código de MET con `_day`/`_night`.
        let symbol: String?
        let tempC: Double?
        let windKmh: Double?
        /// Grados de donde sopla el viento.
        let windFromDeg: Double?
        /// Previsión de 3 a 6 días: «≈» y sin acceso al mapa.
        let approx: Bool?
    }

    let raceDayId: String?
    /// Carrera de ciclocross (una fila por carrera, en lugar de por jornada).
    let cxRaceId: String?
    let status: String?
    let summary: Summary?
}

/// Datos listos para pintar la columna «Tiempo».
struct RaceWeatherDisplay: Hashable, Sendable {
    let symbolName: String
    /// Clave de condición para el texto accesible.
    let condition: RaceWeatherLogic.Condition
    let temp: Int
    let windKmh: Int
    let windFromDeg: Double
    let approx: Bool

    /// Rumbo de donde sopla el viento, con letra («SO»); la flecha queda para el mapa.
    var windFromLetters: String { RaceWeatherLogic.letters(windFromDeg) }
}

enum RaceWeatherLogic {
    enum Condition: String, Hashable, Sendable {
        case clear, fair, partly, cloudy, fog, drizzle, rain, heavyRain, showers, sleet, snow, thunder

        var text: (es: String, en: String) {
            switch self {
            case .clear: ("despejado", "clear")
            case .fair: ("poco nuboso", "mostly clear")
            case .partly: ("intervalos nubosos", "partly cloudy")
            case .cloudy: ("nublado", "cloudy")
            case .fog: ("niebla", "fog")
            case .drizzle: ("llovizna", "drizzle")
            case .rain: ("lluvia", "rain")
            case .heavyRain: ("lluvia fuerte", "heavy rain")
            case .showers: ("chubascos", "showers")
            case .sleet: ("aguanieve", "sleet")
            case .snow: ("nieve", "snow")
            case .thunder: ("tormenta", "thunderstorm")
            }
        }
    }

    /// Código `symbol` de MET → símbolo propio `cc.weather.*` (los trazados de la
    /// columna «Tiempo» de la web) y condición.
    static func symbolInfo(_ symbol: String?) -> (name: String, condition: Condition) {
        let raw = symbol ?? ""
        let night = raw.hasSuffix("_night")
        var base = raw
        for suffix in ["_day", "_night", "_polartwilight"] where base.hasSuffix(suffix) {
            base = String(base.dropLast(suffix.count))
        }
        if base.contains("thunder") { return ("weather.cloudLightning", .thunder) }
        switch base {
        case "clearsky": return (night ? "weather.moon" : "weather.sun", .clear)
        case "fair": return (night ? "weather.cloudMoon" : "weather.cloudSun", .fair)
        case "partlycloudy": return (night ? "weather.cloudMoon" : "weather.cloudSun", .partly)
        case "cloudy": return ("weather.cloud", .cloudy)
        case "fog": return ("weather.cloudFog", .fog)
        default: break
        }
        if base.contains("sleet") { return ("weather.cloudHail", .sleet) }
        if base.contains("snow") { return ("weather.cloudSnow", .snow) }
        if base.contains("showers") { return (night ? "weather.cloudMoonRain" : "weather.cloudSunRain", .showers) }
        if base.contains("drizzle") { return ("weather.cloudDrizzle", .drizzle) }
        if base.contains("heavyrain") { return ("weather.cloudRain", .heavyRain) }
        if base.contains("rain") { return ("weather.cloudRain", .rain) }
        return ("weather.cloud", .cloudy)
    }

    /// Día de hoy en España peninsular (`YYYY-MM-DD`).
    private static func madridToday(_ now: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Madrid") ?? .current
        let c = calendar.dateComponents([.year, .month, .day], from: now)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// Una jornada disputada conserva la última previsión hasta el final del día
    /// siguiente y después se oculta.
    static func display(_ weather: RaceWeather?, dateKey: String, now: Date = Date()) -> RaceWeatherDisplay? {
        guard let s = weather?.summary, s.v == 1,
              let temp = s.tempC, let wind = s.windKmh, let from = s.windFromDeg else { return nil }
        if let next = DateFormatting.dayOffset(from: dateKey, by: 1), madridToday(now) > next { return nil }
        let info = symbolInfo(s.symbol)
        return RaceWeatherDisplay(symbolName: info.name, condition: info.condition,
                                  temp: Int(temp.rounded()), windKmh: Int(wind.rounded()),
                                  windFromDeg: from, approx: s.approx == true)
    }

    private static let lettersEs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"]
    private static let lettersEn = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]

    private static func compassIndex(_ deg: Double) -> Int {
        Int((((deg.truncatingRemainder(dividingBy: 360)) + 360).truncatingRemainder(dividingBy: 360) / 45).rounded()) % 8
    }

    static func letters(_ deg: Double) -> String {
        (LocaleService.isEnglish ? lettersEn : lettersEs)[compassIndex(deg)]
    }

    private static let compassEs = ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"]
    private static let compassEn = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]

    /// «Salida, Blankenberge: intervalos nubosos, 19 grados, viento del suroeste de 42 km/h».
    /// `atStart` false: solo el lugar (sede de ciclocross), sin «Salida».
    static func accessibilityLabel(_ d: RaceWeatherDisplay, place: String?, english: Bool, atStart: Bool = true) -> String {
        let index = compassIndex(d.windFromDeg)
        let start = english ? "Start" : "Salida"
        let whereText = atStart ? (place.map { "\(start), \($0)" } ?? start) : (place ?? (english ? "Weather" : "Tiempo"))
        let cond = english ? d.condition.text.en : d.condition.text.es
        if english {
            let about = d.approx ? "about " : ""
            return "\(whereText): \(cond), \(about)\(d.temp) degrees, wind from the \(compassEn[index]) at \(about)\(d.windKmh) km/h"
        }
        let unos = d.approx ? "unos " : ""
        return "\(whereText): \(cond), \(unos)\(d.temp) grados, viento del \(compassEs[index]) de \(unos)\(d.windKmh) km/h"
    }
}

// MARK: - Mapa del tiempo

/// Capa del «Mapa del tiempo» (`race_weather.segments` y `points`, fase 2): franjas
/// de viento lateral junto al trazado, flechas de viento y marcadores de tiempo.
/// El VPS ya calcula las coordenadas (`scripts/weather/route-weather.mjs`); la app
/// solo las dibuja. Espejo de `js/stage/weather-map.js`.
struct RaceWeatherMapRow: Codable, Sendable {
    struct Segments: Codable, Sendable {
        struct Stripe: Codable, Sendable {
            /// Clase 1 (moderado), 2 (fuerte) o 3 (muy fuerte).
            let c: Int
            /// Lado del que sopla, en el sentido de la carrera: «R» o «L».
            let side: String
            /// [lon, lat].
            let coords: [[Double]]
        }
        let v: Int?
        let mountain: Bool?
        let itt: Bool?
        let stripes: [Stripe]?
    }
    struct Points: Codable, Sendable {
        struct Marker: Codable, Sendable {
            let km: Double
            let lat: Double
            let lon: Double
            let passUtc: String
            let symbol: String?
            let tempC: Double
            let windKmh: Double?
            let windFromDeg: Double
        }
        struct Arrow: Codable, Sendable {
            let lat: Double
            let lon: Double
            /// Hacia donde sopla, en grados.
            let toDeg: Double
        }
        let v: Int?
        let markers: [Marker]?
        let arrows: [Arrow]?
    }

    let status: String?
    let summary: RaceWeather.Summary?
    let segments: Segments?
    let points: Points?
    let forecastIssuedAt: String?
}

struct RaceWeatherMapLayer: Sendable {
    let stripes: [RaceWeatherMapRow.Segments.Stripe]
    let mountain: Bool
    let markers: [RaceWeatherMapRow.Points.Marker]
    let arrows: [RaceWeatherMapRow.Points.Arrow]
    let issuedAt: String?
}

extension RaceWeatherLogic {
    /// Capa del mapa, o nil sin fila, fuera de plazo (mismas reglas que la columna
    /// «Tiempo»), con previsión aproximada o sin capa.
    static func mapLayer(_ row: RaceWeatherMapRow?, dateKey: String, now: Date = Date()) -> RaceWeatherMapLayer? {
        guard let row, let seg = row.segments, let pts = row.points, seg.v == 1, pts.v == 1 else { return nil }
        let summaryOnly = RaceWeather(raceDayId: nil, cxRaceId: nil, status: row.status, summary: row.summary)
        guard let view = display(summaryOnly, dateKey: dateKey, now: now), !view.approx else { return nil }
        let stripes = seg.itt == true ? [] : (seg.stripes ?? [])
        let markers = pts.markers ?? [], arrows = pts.arrows ?? []
        if stripes.isEmpty && markers.isEmpty && arrows.isEmpty { return nil }
        return RaceWeatherMapLayer(stripes: stripes, mountain: seg.mountain == true, markers: markers,
                                   arrows: arrows, issuedAt: row.forecastIssuedAt)
    }

    /// «Km 60, hacia las 14:35: nublado, 20 grados, viento del suroeste».
    static func markerAccessibilityLabel(_ m: RaceWeatherMapRow.Points.Marker, time: String, english: Bool) -> String {
        let cond = symbolInfo(m.symbol).condition.text
        let index = compassIndex(m.windFromDeg)
        let km = english ? String(format: "%g", m.km) : String(format: "%g", m.km).replacingOccurrences(of: ".", with: ",")
        if english {
            return "Km \(km), around \(time): \(cond.en), \(Int(m.tempC.rounded())) degrees, wind from the \(compassEn[index])"
        }
        return "Km \(km), hacia las \(time): \(cond.es), \(Int(m.tempC.rounded())) grados, viento del \(compassEs[index])"
    }

    /// Desplaza una polilínea `meters` metros a la derecha (positivo) o a la izquierda
    /// del sentido de la línea. MapKit no tiene `line-offset`: la app recalcula al
    /// terminar cada gesto con la escala de la cámara.
    static func offsetPolyline(_ coords: [[Double]], meters: Double) -> [(lat: Double, lon: Double)] {
        let pts = coords.compactMap { $0.count >= 2 ? (lat: $0[1], lon: $0[0]) : nil }
        guard pts.count >= 2 else { return pts }
        let lat0 = pts[0].lat * .pi / 180
        let mx = 111_320 * cos(lat0), my = 110_540.0
        func dir(_ a: (lat: Double, lon: Double), _ b: (lat: Double, lon: Double)) -> (Double, Double) {
            let dx = (b.lon - a.lon) * mx, dy = (b.lat - a.lat) * my
            let len = max(hypot(dx, dy), 1e-9)
            return (dx / len, dy / len)
        }
        return pts.indices.map { i in
            let a = dir(pts[max(0, i - 1)], pts[min(pts.count - 1, max(i, 1))])
            let b = dir(pts[min(i, pts.count - 2)], pts[min(pts.count - 1, i + 1)])
            var nx = a.0 + b.0, ny = a.1 + b.1
            let len = max(hypot(nx, ny), 1e-9)
            nx /= len; ny /= len
            // Normal a la derecha del avance (dx, dy) → (dy, −dx).
            return (lat: pts[i].lat + (-nx) * meters / my, lon: pts[i].lon + ny * meters / mx)
        }
    }
}

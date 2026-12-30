import Foundation

// Maillots junto al nombre del corredor: líder de una clasificación de la
// vuelta o campeón mundial, continental o nacional vigente. El cálculo vive en
// la base (RPC race_jerseys); la app solo lo pinta. Espejo de js/jerseys.js.
// Reglas: docs/plans/maillots-campeones-lideres.md.

/// Fila de `race_jerseys`: un corredor en una tabla (stageRef) o, con
/// stageRef nulo, en Inscritos.
struct RaceJerseyRow: Decodable, Hashable {
    let stageRef: String?
    let globalRiderId: String
    /// "leader" (classKind + colorHex) o "champion" (designKey).
    let jerseyKind: String
    let classKind: String?
    let designKey: String?
    let colorHex: String?
    /// Estado tras la última etapa: «Ganador» en lugar de «Líder» (salvo jóvenes).
    let isFinal: Bool
    /// El líder ya viste otro maillot y este pasa al siguiente de la tabla: lo
    /// porta sin ser el líder («Porta el maillot de…»).
    let isReassigned: Bool
    /// Inscritos con la carrera terminada: maillots de las demás clasificaciones
    /// que ganó el corredor, además del de la fila.
    let extraLeaders: [RaceJerseyExtra]

    private enum CodingKeys: String, CodingKey { case stageRef, globalRiderId, jerseyKind, classKind, designKey, colorHex, isFinal, isReassigned, extraLeaders }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        stageRef = try c.decodeIfPresent(String.self, forKey: .stageRef)
        // Las lecturas de corredor (`rider_season_results`) traen el maillot sin
        // corredor: es el suyo.
        globalRiderId = (try c.decodeIfPresent(String.self, forKey: .globalRiderId)) ?? ""
        jerseyKind = try c.decode(String.self, forKey: .jerseyKind)
        classKind = try c.decodeIfPresent(String.self, forKey: .classKind)
        designKey = try c.decodeIfPresent(String.self, forKey: .designKey)
        colorHex = try c.decodeIfPresent(String.self, forKey: .colorHex)
        isFinal = (try? c.decodeIfPresent(Bool.self, forKey: .isFinal)) ?? false
        isReassigned = (try? c.decodeIfPresent(Bool.self, forKey: .isReassigned)) ?? false
        extraLeaders = (try? c.decodeIfPresent([RaceJerseyExtra].self, forKey: .extraLeaders)) ?? []
    }

    /// La misma fila con otra clasificación ganada (un maillot adicional).
    init(extra: RaceJerseyExtra, of row: RaceJerseyRow) {
        stageRef = row.stageRef
        globalRiderId = row.globalRiderId
        jerseyKind = "leader"
        classKind = extra.classKind
        designKey = extra.designKey
        colorHex = extra.colorHex
        isFinal = row.isFinal
        isReassigned = false
        extraLeaders = []
    }
}

/// Maillot adicional de una fila de Inscritos con la carrera terminada.
struct RaceJerseyExtra: Decodable, Hashable {
    let classKind: String?
    let designKey: String?
    let colorHex: String?
}

/// Franja de un diseño de campeón (`champion_jersey_designs.spec.bands`).
struct JerseyBand: Decodable, Hashable {
    let vertical: Bool
    let from: Double
    let to: Double
    let color: String
    let fullWidth: Bool

    private enum CodingKeys: String, CodingKey { case dir, from, to, color, region }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        vertical = (try? c.decode(String.self, forKey: .dir)) == "v"
        let start = min(max((try? c.decode(Double.self, forKey: .from)) ?? 0, 0), 1)
        from = start
        to = min(max((try? c.decode(Double.self, forKey: .to)) ?? 0, start), 1)
        color = (try? c.decode(String.self, forKey: .color)) ?? ""
        fullWidth = (try? c.decode(String.self, forKey: .region)) == "all"
    }

    init(vertical: Bool = false, from: Double, to: Double, color: String, fullWidth: Bool = false) {
        self.vertical = vertical
        self.from = from
        self.to = to
        self.color = color
        self.fullWidth = fullWidth
    }
}

/// Forma suelta en fracciones del cuerpo: esquina (rect) o centro (ellipse).
struct JerseyShapeSpec: Decodable, Hashable {
    let ellipse: Bool
    let x: Double, y: Double, w: Double, h: Double
    let color: String

    private enum CodingKeys: String, CodingKey { case type, x, y, w, h, color }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func unit(_ key: CodingKeys) -> Double { min(max((try? c.decode(Double.self, forKey: key)) ?? 0, 0), 1) }
        ellipse = (try? c.decode(String.self, forKey: .type)) == "ellipse"
        x = unit(.x); y = unit(.y); w = unit(.w); h = unit(.h)
        color = (try? c.decode(String.self, forKey: .color)) ?? ""
    }
}

/// Capa trazada del modelo real: polígonos (x1, y1, x2, y2…) en unidades de la
/// silueta, pintados con la regla par-impar.
struct JerseyLayer: Decodable, Hashable {
    let fill: String
    let polys: [[Double]]

    private enum CodingKeys: String, CodingKey { case fill, polys }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        fill = (try? c.decode(String.self, forKey: .fill)) ?? ""
        polys = ((try? c.decode([[Double]].self, forKey: .polys)) ?? []).filter { $0.count >= 6 }
    }

    init(fill: String, polys: [[Double]]) {
        self.fill = fill
        self.polys = polys
    }
}

/// Diseño de maillot de campeón: fondo, mangas, franjas, formas, capas trazadas
/// y puños, en el orden de specLayers (js/jerseys.js).
struct JerseySpec: Decodable, Hashable {
    let base: String?
    let sleeves: String?
    let bands: [JerseyBand]
    let shapes: [JerseyShapeSpec]
    let layers: [JerseyLayer]
    let cuffs: [String]

    private enum CodingKeys: String, CodingKey { case base, sleeves, bands, shapes, layers, cuffs }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        base = try? c.decode(String.self, forKey: .base)
        sleeves = try? c.decode(String.self, forKey: .sleeves)
        bands = Array(((try? c.decode([JerseyBand].self, forKey: .bands)) ?? []).prefix(8))
        shapes = Array(((try? c.decode([JerseyShapeSpec].self, forKey: .shapes)) ?? []).prefix(8))
        layers = Array(((try? c.decode([JerseyLayer].self, forKey: .layers)) ?? []).prefix(24))
        cuffs = Array(((try? c.decode([String].self, forKey: .cuffs)) ?? []).prefix(5))
    }

    private init(base: String, bands: [JerseyBand] = [], layers: [JerseyLayer] = []) {
        self.base = base
        sleeves = base
        self.bands = bands
        shapes = []
        self.layers = layers
        cuffs = []
    }

    /// Maillot de líder con lunares (designKey «leader:<clase>:dots»): blanco
    /// con lunares de su color en filas alternas, con las medidas de dotsSpec
    /// (js/jerseys.js) y de Android.
    static func dots(_ fill: String) -> JerseySpec {
        let r = 1.0, dx = 3.6, dy = 3.1, x0 = 0.6, sides = 16
        var polys: [[Double]] = []
        var row = 0
        var y = 1.8
        while y < 18 + r {
            var x = x0 + (row % 2 == 1 ? dx / 2 : 0)
            while x < 18 + r {
                var p: [Double] = []
                for k in 0..<sides {
                    let a = 2 * Double.pi * Double(k) / Double(sides)
                    p.append(x + r * cos(a))
                    p.append(y + r * sin(a))
                }
                polys.append(p)
                x += dx
            }
            y += dy
            row += 1
        }
        return JerseySpec(base: "#FFFFFF", layers: [JerseyLayer(fill: fill, polys: polys)])
    }

    /// Maillot de líder con rayas horizontales (designKey «leader:<clase>:stripes»):
    /// blanco con dos rayas horizontales de su color en el cuerpo y mangas
    /// blancas, como los de la Volta a Catalunya. Mismas medidas que stripesSpec
    /// (js/jerseys.js) y Android.
    static func stripes(_ fill: String) -> JerseySpec {
        let bands = [(0.26, 0.43), (0.57, 0.74)].map {
            JerseyBand(from: $0.0, to: $0.1, color: fill)
        }
        return JerseySpec(base: "#FFFFFF", bands: bands)
    }
}

struct ChampionJerseyDesign: Decodable {
    let key: String
    let spec: JerseySpec?

    private enum CodingKeys: String, CodingKey { case key, spec }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        key = try c.decode(String.self, forKey: .key)
        spec = try? c.decode(JerseySpec.self, forKey: .spec)
    }
}

/// Relleno del dibujo común.
enum JerseyFill: Hashable {
    case color(String)
    case spec(JerseySpec)
    /// Campeón nacional sin diseño documentado: bandera del país (ISO-2 en minúsculas).
    case flag(String)
}

/// Maillot listo para pintar, con su texto accesible.
struct JerseyMark: Hashable {
    let fill: JerseyFill
    let label: String
    /// Maillots de las demás clasificaciones ganadas (Inscritos, carrera terminada).
    var extras: [JerseyMark] = []

    /// El maillot y sus adicionales, en orden.
    var all: [JerseyMark] { [JerseyMark(fill: fill, label: label)] + extras }
}

/// Maillots de una carrera por tabla ("" = Inscritos) y corredor.
struct RaceJerseys {
    var byStage: [String: [String: RaceJerseyRow]] = [:]
    var designs: [String: JerseySpec] = [:]
    var gender: String?
    /// Rótulos propios de la carrera (race_classifications.labelEs/En) por classKind.
    var classLabels: [String: String] = [:]

    init() {}

    init(rows: [RaceJerseyRow], designs: [ChampionJerseyDesign], gender: String?, classLabels: [String: String]) {
        for row in rows {
            byStage[row.stageRef ?? "", default: [:]][row.globalRiderId] = row
        }
        for design in designs {
            if let spec = design.spec { self.designs[design.key] = spec }
        }
        self.gender = gender
        self.classLabels = classLabels
    }

    var isEmpty: Bool { byStage.isEmpty }

    /// Maillots de la tabla `stageRef` ("" = Inscritos) por globalRiderId.
    func marks(stageRef: String) -> [String: JerseyMark] {
        guard let rows = byStage[stageRef] else { return [:] }
        var out: [String: JerseyMark] = [:]
        for (rider, row) in rows {
            if let mark = mark(row) { out[rider] = mark }
        }
        return out
    }

    /// Líder sin color → sin icono; líder con lunares o rayas → blanco con el
    /// motivo de su color; campeón nacional sin diseño → bandera.
    func mark(_ row: RaceJerseyRow) -> JerseyMark? {
        let extras = row.extraLeaders.compactMap { single(RaceJerseyRow(extra: $0, of: row)) }
        guard let first = single(row) else {
            // Sin color en la clasificación de la fila: el primer adicional la sustituye.
            guard let promoted = extras.first else { return nil }
            return JerseyMark(fill: promoted.fill, label: promoted.label, extras: Array(extras.dropFirst()))
        }
        return JerseyMark(fill: first.fill, label: first.label, extras: extras)
    }

    private func single(_ row: RaceJerseyRow) -> JerseyMark? {
        let fill: JerseyFill
        if row.jerseyKind == "leader" {
            guard let hex = row.colorHex, Self.isHex(hex) else { return nil }
            if row.designKey?.hasSuffix(":dots") == true {
                fill = .spec(.dots(hex))
            } else if row.designKey?.hasSuffix(":stripes") == true {
                fill = .spec(.stripes(hex))
            } else {
                fill = .color(hex)
            }
        } else if let key = row.designKey, let spec = design(key) {
            fill = .spec(spec)
        } else if let key = row.designKey, key.hasPrefix("national:"), key.count == 11 {
            fill = .flag(String(key.suffix(2)).lowercased())
        } else {
            return nil
        }
        return JerseyMark(fill: fill, label: label(row))
    }

    /// Diseño de la clave; en carreras femeninas, primero la variante «clave:female».
    private func design(_ key: String) -> JerseySpec? {
        if gender == "female", let spec = designs[key + ":female"] { return spec }
        return designs[key]
    }

    static func isHex(_ value: String) -> Bool {
        value.count == 7 && value.hasPrefix("#") && value.dropFirst().allSatisfy(\.isHexDigit)
    }

    private func label(_ row: RaceJerseyRow) -> String {
        let en = LocaleService.isEnglish
        let female = gender == "female"
        if row.jerseyKind == "leader" {
            // Quien lleva el maillot sin ser el primero de la tabla lo porta.
            if row.isReassigned {
                if let custom = row.classKind.flatMap({ classLabels[$0] }), !custom.isEmpty {
                    return en ? "Wears the jersey: \(custom)" : "Porta el maillot: \(custom)"
                }
                switch row.classKind {
                case "gc": return en ? "Wears the general classification jersey" : "Porta el maillot de la general"
                case "points": return en ? "Wears the points classification jersey" : "Porta el maillot de la clasificación por puntos"
                case "kom": return en ? "Wears the mountains classification jersey" : "Porta el maillot de la montaña"
                case "youth": return en ? "Wears the best young rider jersey" : "Porta el maillot de mejor joven"
                default: return en ? "Wears the jersey" : "Porta el maillot"
                }
            }
            // Tras la última etapa, «Ganador»; el mejor joven no cambia.
            let winner = row.isFinal && row.classKind != "youth"
            if let custom = row.classKind.flatMap({ classLabels[$0] }), !custom.isEmpty {
                if winner { return en ? "Winner: \(custom)" : "\(female ? "Ganadora" : "Ganador"): \(custom)" }
                return en ? "Leader: \(custom)" : "Líder: \(custom)"
            }
            if winner {
                let g = female ? "Ganadora" : "Ganador"
                switch row.classKind {
                case "gc": return en ? "General classification winner" : "\(g) de la general"
                case "points": return en ? "Points classification winner" : "\(g) de la clasificación por puntos"
                case "kom": return en ? "Mountains classification winner" : "\(g) de la montaña"
                default: return en ? "Winner" : g
                }
            }
            switch row.classKind {
            case "gc": return en ? "General classification leader" : "Líder de la general"
            case "points": return en ? "Points classification leader" : "Líder de la clasificación por puntos"
            case "kom": return en ? "Mountains classification leader" : "Líder de la montaña"
            case "youth": return en ? "Best young rider" : "Mejor joven"
            default: return en ? "Leader" : "Líder"
            }
        }
        let champ = female ? "Campeona" : "Campeón"
        let key = row.designKey ?? ""
        if key == "world" { return en ? "World champion" : "\(champ) del mundo" }
        if key.hasPrefix("continental:") {
            switch key.dropFirst("continental:".count) {
            case "europe": return en ? "European champion" : "\(champ) de Europa"
            case "asia": return en ? "Asian champion" : "\(champ) de Asia"
            case "americas": return en ? "Pan American champion" : "\(champ) \(female ? "panamericana" : "panamericano")"
            case "oceania": return en ? "Oceanian champion" : "\(champ) de Oceanía"
            case "africa": return en ? "African champion" : "\(champ) de África"
            default: return en ? "Continental champion" : "\(champ) continental"
            }
        }
        if key.hasPrefix("national:") {
            let code = String(key.suffix(2))
            let name = Locale(identifier: en ? "en" : "es").localizedString(forRegionCode: code) ?? code
            return en ? "\(name) national champion" : "\(champ) de \(name)"
        }
        return ""
    }
}

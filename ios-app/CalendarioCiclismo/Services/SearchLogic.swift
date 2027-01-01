import Foundation

/// Buscador: índice, coincidencia y orden. Espejo de `js/services/search-index.js`
/// (web) y de `SearchLogic.kt` (Android).
///
/// Solo entra lo que tiene pantalla a la que ir: la carrera con jornadas
/// publicadas (por etapas, su competición; de un día, su jornada), cada jornada
/// de etapa, las pruebas de ciclocross publicadas y los equipos de las cuatro
/// divisiones del mercado (con vista propia en Fichajes). Una carrera sin
/// jornadas publicadas entra solo con lista importada, y abre esa lista. Las
/// canceladas y las `isNoClickable` no entran.
///
/// Años: el civil anterior, el actual y el siguiente. La frontera entre ellos no
/// es un corte de datos sino el orden: a igual coincidencia de texto, primero lo
/// que está en curso o por venir (del más cercano al más lejano) y después lo
/// disputado (del más reciente al más antiguo).

// MARK: - Filas de lectura

/// Carrera con solo lo que muestra y filtra el buscador.
struct SearchRaceRow: Codable, Sendable {
    let id: String
    let name: String
    let nameEn: String?
    let uciCategory: String?
    let gender: String?
    let raceFormat: String?
    let countryCode: String?
    let logoUrl: String?
    let hideFlag: Bool?
    let isNoClickable: Bool?
    let isCancelled: Bool?
    let startDate: String?
    let endDate: String?
    let eventClass: String?
    let startlistImportedAt: String?
    let startlistProvisional: Bool?

    /// Categoría con la clase del evento (JO, JC, JR) sobre la de la prueba.
    var category: String? { eventClass ?? uciCategory }
    var isOneDay: Bool { raceFormat == "one_day" }
}

/// Jornada publicada con salida, llegada y hora (para el doble sector).
struct SearchDayRow: Codable, Sendable {
    let id: String
    let raceId: String?
    let dateKey: String
    let isRestDay: Bool?
    let isCancelledDay: Bool?
    let stageNumber: Int?
    let startLocation: String?
    let finishLocation: String?
    let startLocationEn: String?
    let finishLocationEn: String?
    let neutralStartTimeUtc: String?
    let countryCode: String?
    /// Letra del doble sector («A», «B»); la asigna `SearchLogic.entries`.
    var stageSuffix: String? = nil

    private enum CodingKeys: String, CodingKey {
        case id, raceId, dateKey, isRestDay, isCancelledDay, stageNumber, startLocation, finishLocation
        case startLocationEn, finishLocationEn, neutralStartTimeUtc, countryCode
    }
}

struct SearchTournamentRow: Codable, Sendable {
    let name: String
    let nameEn: String?
    let logoUrl: String?
}

/// Prueba de ciclocross.
struct SearchCxRow: Codable, Sendable {
    let id: String
    let name: String
    let nameEn: String?
    let raceClass: String
    let countryCode: String?
    let venue: String?
    let venueEn: String?
    let dateKey: String
    let endDateKey: String?
    let logoUrl: String?
    let isCancelled: Bool?
    let tournament: SearchTournamentRow?

    private enum CodingKeys: String, CodingKey {
        case id, name, nameEn, countryCode, venue, venueEn, dateKey, endDateKey, logoUrl, isCancelled
        case raceClass = "class"
        case tournament = "cx_tournaments"
    }
}

/// Lecturas del índice.
struct SearchSource: Sendable {
    let races: [SearchRaceRow]
    let days: [SearchDayRow]
    let cxRaces: [SearchCxRow]
    let seasons: [TeamSeason]
    let prevSeasons: [TeamSeason]
}

// MARK: - Lógica

enum SearchLogic {
    static let maxResults = 24
    private static let minChars = 2

    enum Kind: Sendable { case race, stage, cx, team, rider }

    /// Corredor con ficha (afiliación de la temporada en WT, PT, WWT o PRW).
    struct Rider: Sendable {
        let riderId: String
        let name: String
        let teamName: String?
        let nationality: String?
        var photoThumbUrl: String? = nil
        var initials: String = ""
        var backgroundHex: String? = nil
        var textHex: String? = nil
        var isCx: Bool = false
    }

    /// Equipo del mercado con su nombre anterior y la temporada de la que salen sus colores.
    struct Team: Sendable {
        let teamId: String
        let name: String
        let prevName: String?
        let category: String?
        let badge: TeamSeason?
        /// Miniatura del maillot de la temporada de mercado, aunque sus colores
        /// todavía no estén publicados; nil sin maillot.
        var jerseyThumbUrl: String? = nil
    }

    /// Entrada buscable. `main` es el nombre y `extra` lo que solo cuenta como
    /// coincidencia secundaria (salida y llegada, sede, torneo, nombre anterior),
    /// ambos plegados y con un espacio delante.
    struct Entry: Sendable {
        let kind: Kind
        var race: SearchRaceRow? = nil
        var day: SearchDayRow? = nil
        var cx: SearchCxRow? = nil
        var team: Team? = nil
        var rider: Rider? = nil
        /// Carrera sin jornadas publicadas con lista importada: abre la lista.
        var opensStartlist = false
        let main: String
        let extra: String
        let start: String
        let end: String
        let rank: Double
    }

    /// `score` 2: la coincidencia está en lo secundario, no en el nombre.
    struct Result: Sendable {
        let entry: Entry
        let score: Int
    }

    /// Años del índice para la fecha local `todayKey` (AAAA-MM-DD).
    static func searchYears(todayKey: String) -> [Int] {
        let year = Int(todayKey.prefix(4)) ?? Calendar.current.component(.year, from: Date())
        return [year - 1, year, year + 1]
    }

    // Plegado equivalente a `foldName` de la web: minúsculas, ligaduras, sin
    // marcas y letras latinas sin descomposición canónica a ASCII.
    private static let ligatures: [(String, String)] = [("ß", "ss"), ("æ", "ae"), ("œ", "oe"), ("þ", "th"), ("ĳ", "ij")]
    private static let latin: [Character: Character] = [
        "đ": "d", "ł": "l", "ø": "o", "ı": "i", "ħ": "h", "ŧ": "t", "ŀ": "l", "ð": "d", "ŋ": "n", "ĸ": "k", "ƒ": "f",
    ]

    static func fold(_ value: String?) -> String {
        var text = (value ?? "").lowercased()
        for (from, to) in ligatures { text = text.replacingOccurrences(of: from, with: to) }
        text = text.folding(options: .diacriticInsensitive, locale: nil)
        var out = ""
        var pendingSpace = false
        for raw in text {
            let char = latin[raw] ?? raw
            if char.isASCII && (char.isLetter || char.isNumber) {
                if pendingSpace && !out.isEmpty { out.append(" ") }
                pendingSpace = false
                out.append(char)
            } else {
                pendingSpace = true
            }
        }
        return out
    }

    private static func foldAll(_ values: String?...) -> String {
        " " + fold(values.compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " "))
    }

    // Orden de clases de ciclocross, como `CyclocrossLogic.classRank`.
    private static let cxClassOrder = ["CM", "CDM", "CC_EU", "C1", "C2", "CC", "CN", "NAC"]
    private static func cxClassRank(_ race: SearchCxRow) -> Double {
        let european = race.raceClass == "CC" && "\(race.name) \(race.nameEn ?? "")".localizedCaseInsensitiveContains("europ")
        let key = european ? "CC_EU" : race.raceClass
        return Double(cxClassOrder.firstIndex(of: key) ?? cxClassOrder.count)
    }

    /// Dobles sectores: jornadas de la misma carrera, día y número de etapa, por hora de salida.
    private static func annotatingDoubleSectors(_ days: [SearchDayRow]) -> [SearchDayRow] {
        var groups: [String: [Int]] = [:]
        for (index, day) in days.enumerated() {
            guard let number = day.stageNumber, day.isRestDay != true, day.isCancelledDay != true else { continue }
            groups["\(day.raceId ?? "")|\(day.dateKey)|\(number)", default: []].append(index)
        }
        var result = days
        let letters = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        for indexes in groups.values where indexes.count > 1 {
            let ordered = indexes.sorted { (days[$0].neutralStartTimeUtc ?? "~") < (days[$1].neutralStartTimeUtc ?? "~") }
            for (position, index) in ordered.enumerated() where position < letters.count {
                result[index].stageSuffix = String(letters[position])
            }
        }
        return result
    }

    /// Entradas buscables del índice. `hidden`: pruebas de ciclocross que el idioma oculta.
    static func entries(_ source: SearchSource, hidden: (SearchCxRow) -> Bool) -> [Entry] {
        var entries: [Entry] = []

        let days = annotatingDoubleSectors(source.days)
        let daysByRace = Dictionary(grouping: days, by: { $0.raceId ?? "" })
        for race in source.races {
            if race.isCancelled == true || race.isNoClickable == true { continue }
            guard let raceStart = race.startDate else { continue }
            let raceEnd = race.endDate ?? raceStart
            let rank = RaceLogic.categoryRank(category: race.category, name: race.name, country: race.countryCode)
            guard let own = daysByRace[race.id], !own.isEmpty else {
                // Sin jornadas publicadas: solo con lista importada, que es lo que abre.
                if !(race.startlistImportedAt ?? "").isEmpty {
                    entries.append(Entry(
                        kind: .race, race: race, opensStartlist: true,
                        main: foldAll(race.name, race.nameEn), extra: "",
                        start: raceStart, end: raceEnd, rank: rank))
                }
                continue
            }
            let playable = own.filter { $0.isRestDay != true && $0.isCancelledDay != true }
            if race.isOneDay {
                let day = playable.first ?? own[0]
                entries.append(Entry(
                    kind: .race, race: race, day: day,
                    main: foldAll(race.name, race.nameEn),
                    extra: foldAll(day.startLocation, day.startLocationEn, day.finishLocation, day.finishLocationEn),
                    start: raceStart, end: raceEnd, rank: rank))
            } else {
                entries.append(Entry(
                    kind: .race, race: race,
                    main: foldAll(race.name, race.nameEn), extra: "",
                    start: raceStart, end: raceEnd, rank: rank))
                for day in playable {
                    entries.append(Entry(
                        kind: .stage, race: race, day: day,
                        main: "",
                        extra: foldAll(day.startLocation, day.startLocationEn, day.finishLocation, day.finishLocationEn),
                        start: day.dateKey, end: day.dateKey, rank: rank))
                }
            }
        }

        for race in source.cxRaces where race.isCancelled != true && !hidden(race) {
            entries.append(Entry(
                kind: .cx, cx: race,
                main: foldAll(race.name, race.nameEn),
                extra: foldAll(race.venue, race.venueEn, race.tournament?.name, race.tournament?.nameEn),
                start: race.dateKey, end: race.endDateKey ?? race.dateKey,
                rank: cxClassRank(race)))
        }

        let previous = Dictionary(source.prevSeasons.map { ($0.teamId, $0) }, uniquingKeysWith: { first, _ in first })
        for season in source.seasons {
            guard let index = TransfersLogic.divisions.firstIndex(of: season.category ?? ""),
                  let name = season.name, !name.isEmpty else { continue }
            let team = Team(teamId: season.teamId, name: name, prevName: previous[season.teamId]?.name,
                            category: season.category, badge: TransfersLogic.badgeSeason(for: season, prev: previous),
                            jerseyThumbUrl: season.jerseyThumbUrl)
            entries.append(Entry(
                kind: .team, team: team,
                main: foldAll(name), extra: foldAll(team.prevName),
                start: "", end: "", rank: Double(index)))
        }
        return entries
    }

    /// Entradas de los corredores con ficha, detrás de los equipos a igual coincidencia.
    static func riderEntries(_ riders: [Rider]) -> [Entry] {
        riders.map { rider in
            Entry(kind: .rider, rider: rider, main: foldAll(rider.name), extra: "",
                  start: "", end: "", rank: 10)
        }
    }

    private static func hasWords(_ text: String, _ words: [String]) -> Bool {
        words.allSatisfy { text.contains(" \($0)") }
    }

    /// 4: empieza por lo tecleado; 3: todas las palabras empiezan palabras del nombre; 2: coincide lo secundario.
    private static func textScore(_ entry: Entry, _ words: [String], _ joined: String) -> Int {
        if !entry.main.isEmpty {
            if entry.main.hasPrefix(" \(joined)") { return 4 }
            if hasWords(entry.main, words) { return 3 }
        }
        return !entry.extra.isEmpty && hasWords(entry.extra, words) ? 2 : 0
    }

    // Equipos y corredores antes que pruebas (-1); después, lo que está en curso
    // o por venir (0) y lo disputado (1).
    private static func band(_ entry: Entry, _ todayKey: String) -> Int {
        entry.kind == .team || entry.kind == .rider ? -1 : (entry.end >= todayKey ? 0 : 1)
    }

    private static func isBefore(_ a: Result, _ b: Result, todayKey: String) -> Bool {
        if a.score != b.score { return a.score > b.score }
        let bandA = band(a.entry, todayKey)
        let bandB = band(b.entry, todayKey)
        if bandA != bandB { return bandA < bandB }
        if bandA == 0 && a.entry.start != b.entry.start { return a.entry.start < b.entry.start }
        if bandA == 1 && a.entry.end != b.entry.end { return a.entry.end > b.entry.end }
        return a.entry.rank < b.entry.rank
    }

    /// Resultados para `query` (al menos dos caracteres), ordenados por relevancia.
    static func search(_ entries: [Entry], query: String, todayKey: String) -> [Result] {
        let words = fold(query).split(separator: " ").map(String.init)
        let joined = words.joined(separator: " ")
        guard joined.count >= minChars else { return [] }
        var results: [Result] = []
        for entry in entries {
            let score = textScore(entry, words, joined)
            if score > 0 { results.append(Result(entry: entry, score: score)) }
        }
        // El orden de Swift no es estable: se desempata por posición.
        let indexed = results.enumerated().sorted { lhs, rhs in
            if isBefore(lhs.element, rhs.element, todayKey: todayKey) { return true }
            if isBefore(rhs.element, lhs.element, todayKey: todayKey) { return false }
            return lhs.offset < rhs.offset
        }
        return indexed.prefix(maxResults).map(\.element)
    }
}

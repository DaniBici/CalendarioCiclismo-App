import Foundation

enum CxTemporalState: String, Sendable {
    case unknown, scheduled, live, estimatedFinished, cancelled
}

struct CxTiming: Sendable {
    let temporalState: CxTemporalState
    let resultsStatus: String
    let estimatedEnd: Date?
}

struct CxMonth: Codable, Sendable, Hashable, Comparable {
    let year: Int
    let month: Int
    var key: String { String(format: "%04d-%02d", year, month) }
    var firstDate: String { key + "-01" }
    var lastDate: String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let date = calendar.date(from: DateComponents(year: year, month: month, day: 1))!
        return String(format: "%@-%02d", key, calendar.range(of: .day, in: .month, for: date)!.count)
    }
    var next: CxMonth { month == 12 ? CxMonth(year: year + 1, month: 1) : CxMonth(year: year, month: month + 1) }
    var previous: CxMonth { month == 1 ? CxMonth(year: year - 1, month: 12) : CxMonth(year: year, month: month - 1) }
    var isActive: Bool { (8...12).contains(month) || (1...2).contains(month) }
    var season: String { String(format: "%04d-%02d", month <= 2 ? year - 1 : year, (month <= 2 ? year : year + 1) % 100) }
    static func < (lhs: CxMonth, rhs: CxMonth) -> Bool { lhs.key < rhs.key }
}

enum CyclocrossLogic {
    static let categories = ["ME", "WE", "MU", "WU", "MJ", "WJ"]
    static let classes = ["CM", "CDM", "CC", "C1", "C2", "CN", "NAC"]
    /// Orden de clases de la agenda, como el de carretera: Mundial, Copa del
    /// Mundo, Europeo, C1, C2, otros Continentales, Nacionales y NAC. Espejo de
    /// `cxClassRank` (web) y `CyclocrossLogic.classRank` (Android).
    private static let classOrder = ["CM", "CDM", "CC_EU", "C1", "C2", "CC", "CN", "NAC"]
    static func classRank(_ race: CxRace) -> Int {
        let european = race.raceClass == "CC"
            && "\(race.name) \(race.nameEn ?? "")".range(of: "europ", options: .caseInsensitive) != nil
        return classOrder.firstIndex(of: european ? "CC_EU" : race.raceClass) ?? classOrder.count
    }
    static let durationVersion = "2026-07-01"

    static func offlineMonths(at date: Date = Date()) -> [CxMonth] {
        let calendar = Calendar.current
        let current = CxMonth(year: calendar.component(.year, from: date), month: calendar.component(.month, from: date))
        let opening = current.isActive ? current : CxMonth(year: current.year, month: 8)
        return [opening, opening.next].filter { $0.isActive && $0.season == opening.season }
    }

    static func categories(on date: String, race: CxRace) -> [CxCategory] {
        race.categories.filter { categories.contains($0.category) && dateInSeason(date, season: race.seasonKey) && ($0.dateKey ?? race.dateKey) == date }
            .sorted { categories.firstIndex(of: $0.category)! < categories.firstIndex(of: $1.category)! }
    }

    static func dates(_ race: CxRace) -> [String] {
        let dates = race.categories.isEmpty ? [race.dateKey] : Array(Set(race.categories.filter { categories.contains($0.category) }.map { $0.dateKey ?? race.dateKey })).sorted()
        return dates.filter { dateInSeason($0, season: race.seasonKey) }
    }

    static func dateInSeason(_ date: String, season: String) -> Bool {
        guard let year = Int(date.prefix(4)), let month = Int(date.dropFirst(5).prefix(2)) else { return false }
        let value = CxMonth(year: year, month: month)
        return value.isActive && value.season == season
    }

    // MARK: - Agenda del día (pestaña Ciclocross)

    /// Primer y último día navegables de la temporada: del 1 de agosto al
    /// último día de febrero. Nil si la clave de temporada no es válida.
    static func seasonBounds(_ season: String) -> (first: String, last: String)? {
        guard let year = Int(season.prefix(4)), CxMonth(year: year, month: 8).season == season else { return nil }
        return (CxMonth(year: year, month: 8).firstDate, CxMonth(year: year + 1, month: 2).lastDate)
    }

    /// Temporada a la que pertenece `date` (de agosto a febrero; marzo a julio, la que empieza ese agosto).
    static func season(of date: String) -> String {
        CxMonth(year: Int(date.prefix(4)) ?? 2026, month: Int(date.dropFirst(5).prefix(2)) ?? 1).season
    }

    /// Temporada contigua: `by` = -1 la anterior, 1 la siguiente.
    static func adjacentSeason(_ season: String, by: Int) -> String {
        let year = (Int(season.prefix(4)) ?? 2026) + by
        return String(format: "%04d-%02d", year, (year + 1) % 100)
    }

    /// Fecha acotada al rango navegable de la temporada.
    static func clamp(_ date: String, season: String) -> String {
        guard let bounds = seasonBounds(season) else { return date }
        return min(max(date, bounds.first), bounds.last)
    }

    /// Días con alguna carrera de `races`, ordenados y sin repetir.
    static func raceDays(_ races: [CxRace]) -> [String] {
        Set(races.flatMap { dates($0) }).sorted()
    }

    /// Día con el que abre la agenda: `today` si tiene carreras; si no, el
    /// siguiente día con carreras o, sin ninguno, `today`.
    static func openingDay(today: String, raceDays: [String]) -> String {
        if raceDays.contains(today) { return today }
        return raceDays.first { $0 > today } ?? today
    }

    /// Destino de las flechas: el día con carreras más próximo en la dirección
    /// pedida o, sin ninguno, el día contiguo. Nil en el extremo de la temporada.
    static func stepDay(from date: String, forward: Bool, raceDays: [String], season: String) -> String? {
        guard let bounds = seasonBounds(season) else { return nil }
        if forward {
            guard date < bounds.last else { return nil }
            if let next = raceDays.first(where: { $0 > date && $0 <= bounds.last }) { return next }
            return DateFormatting.nextDay(date).map { min($0, bounds.last) }
        }
        guard date > bounds.first else { return nil }
        if let previous = raceDays.last(where: { $0 < date && $0 >= bounds.first }) { return previous }
        return DateFormatting.previousDay(date).map { max($0, bounds.first) }
    }

    static func raceInSeason(_ race: CxRace) -> Bool {
        dateInSeason(race.dateKey, season: race.seasonKey) && (race.endDateKey.map { dateInSeason($0, season: race.seasonKey) } ?? true)
    }

    /// Documento de carrera (Libro de Ruta o Mapa) cargado en el panel.
    static func hasDocuments(_ race: CxRace) -> Bool {
        let docs = ["technicalGuide", "map"]
        return race.assets?.contains { doc in
            doc.url?.isEmpty == false && doc.type.map { docs.contains($0) } == true
        } ?? false
    }

    /// La ficha se abre desde Hoy, Próximas y los torneos en cuanto tiene algo
    /// que mostrar: un documento, algún horario, inscritos en alguna de las
    /// pruebas o clasificaciones publicadas. Solo una prueba sin nada es
    /// placeholder.
    static func raceOpen(_ race: CxRace) -> Bool {
        hasDocuments(race)
            || race.categories.contains { $0.startTimeUtc != nil || $0.startlistImportedAt != nil }
            || hasClassifications(race)
    }

    /// Estados de `resultsStatus` con clasificación publicada.
    static func hasClassifications(_ race: CxRace) -> Bool {
        race.categories.contains { publishedResultsStatuses.contains($0.resultsStatus) }
    }

    static let publishedResultsStatuses: Set<String> = ["official", "provisional"]

    /// Manga en modo live de meta (clasificación parcial en curso).
    /// Espejo de `cxCategoryIsUpdating` (web) y `CyclocrossLogic.categoryIsUpdating` (Android).
    static func categoryIsUpdating(_ category: CxCategory) -> Bool {
        category.resultsStatus == "provisional" && category.resultsEvidence?.partial == true
    }

    /// Pruebas del día en el orden de la agenda. Las destacadas (`featured`,
    /// corona del panel en `cx_race_featured`) encabezan el día; el resto, y
    /// las destacadas entre sí, siguen el orden canónico: clase, hora de la
    /// categoría programada de mayor rango y nombre.
    static func races(on date: String, races: [CxRace], featured: Set<String> = []) -> [CxRace] {
        races.filter { dates($0).contains(date) }.sorted { lhs, rhs in
            let lFeatured = featured.contains(lhs.id), rFeatured = featured.contains(rhs.id)
            if lFeatured != rFeatured { return lFeatured }
            let lClass = classRank(lhs)
            let rClass = classRank(rhs)
            if lClass != rClass { return lClass < rClass }
            if lhs.raceClass == "CN" && rhs.raceClass == "CN" {
                let lCountry = ChampionshipsConfig.cxCountryIndex(lhs.countryCode)
                let rCountry = ChampionshipsConfig.cxCountryIndex(rhs.countryCode)
                if lCountry != rCountry { return lCountry < rCountry }
            }
            let lTime = agendaTime(on: date, race: lhs)
            let rTime = agendaTime(on: date, race: rhs)
            if lTime != rTime { return lTime < rTime }
            return lhs.name.localizedCaseInsensitiveCompare(rhs.name) == .orderedAscending
        }
    }

    /// Hora de la categoría programada de mayor rango, según `categories`.
    private static func agendaTime(on date: String, race: CxRace) -> Date {
        for category in categories(on: date, race: race) where !category.isCancelled {
            if let time = instant(category.startTimeUtc) { return time }
        }
        return .distantFuture
    }

    static func instant(_ value: String?) -> Date? {
        guard let value else { return nil }
        return DateFormatting.parseISO(value)
    }

    static func timing(race: CxRace, category: CxCategory, at: Date = Date()) -> CxTiming {
        let verified = category.durationRuleVersion == durationVersion &&
            (category.durationFormat == "individual"
                || (category.durationFormat == "WE_WJ" && ["WE", "WJ"].contains(category.category))
                || (category.durationFormat == "WITH_ELITE" && ["MU", "WU"].contains(category.category)))
        let start = instant(category.startTimeUtc)
        var end: Date?
        if verified, let start, let minutes = category.durationMinutes, minutes > 0 {
            end = start.addingTimeInterval(Double(minutes) * 60)
        }
        let state: CxTemporalState
        if race.isCancelled || category.isCancelled { state = .cancelled }
        else if let start, let end { state = at < start ? .scheduled : (at < end ? .live : .estimatedFinished) }
        else { state = .unknown }
        return CxTiming(temporalState: state, resultsStatus: category.resultsStatus, estimatedEnd: end)
    }

    /// Instante en que una categoría deja de admitir TV en directo. Con hora de
    /// salida: fin estimado (duración reglamentaria verificada o, sin ella,
    /// 60 min) más 30 min. Sin hora: día siguiente a su fecha a las 06:00 UTC.
    /// `category` nil es la pseudocategoría de una carrera sin categorías, con
    /// el último día de la carrera (paridad con `cxCategoryConcludedAt` web).
    static func concludedAt(race: CxRace, category: CxCategory?) -> Date {
        if let category, let start = instant(category.startTimeUtc) {
            let end = timing(race: race, category: category, at: start).estimatedEnd ?? start.addingTimeInterval(60 * 60)
            return end.addingTimeInterval(30 * 60)
        }
        guard let day = instant((category.map { $0.dateKey ?? race.dateKey } ?? race.endDateKey ?? race.dateKey) + "T06:00:00Z") else { return .distantFuture }
        return day.addingTimeInterval(24 * 60 * 60)
    }

    static func duration(_ seconds: Int64?) -> String {
        guard let seconds, seconds >= 0 else { return "-" }
        if seconds < 3600 { return String(format: "%lld:%02lld", seconds / 60, seconds % 60) }
        return String(format: "%lld:%02lld:%02lld", seconds / 3600, seconds / 60 % 60, seconds % 60)
    }

    // MARK: - Numeración de rondas por torneo (n/total)

    /// Clave de orden de una carrera con el contrato de generales CX:
    /// coalesce(fecha de categoría, fecha de carrera), hora de salida con nulos
    /// al final y race.id. Una carrera con varias categorías cuenta como una
    /// sola ronda y se ordena por su primera manga válida.
    private static func roundKey(_ row: CxRoundRow, season: String) -> (String, Date, String) {
        var entries = row.cx_race_categories.map { ($0.dateKey ?? row.dateKey, instant($0.startTimeUtc) ?? .distantFuture) }
            .filter { dateInSeason($0.0, season: season) }
        if entries.isEmpty { entries = [(row.dateKey, .distantFuture)] }
        let first = entries.min { lhs, rhs in lhs.0 != rhs.0 ? lhs.0 < rhs.0 : lhs.1 < rhs.1 } ?? (row.dateKey, .distantFuture)
        return (first.0, first.1, row.id)
    }

    /// Número de prueba por carrera y torneo. Una carrera cancelada en su
    /// totalidad sale de la numeración; una manga cancelada no la altera. Sin
    /// torneo o fuera de temporada no se numeran.
    /// Numeración calculada con las carreras ya descargadas (caché por mes), sin
    /// la consulta de la temporada. Una carrera que abarca dos meses figura en
    /// ambos y se cuenta una vez. Solo es completa con todos los meses de la
    /// temporada.
    static func tournamentRounds(races: [CxRace], season: String) -> [String: CxRound] {
        var seen = Set<String>()
        let rows = races.filter { seen.insert($0.id).inserted }.map { race in
            CxRoundRow(
                id: race.id, tournamentId: race.tournamentId, dateKey: race.dateKey, seasonKey: race.seasonKey,
                isCancelled: race.isCancelled,
                cx_race_categories: race.categories.map { CxRoundEntry(dateKey: $0.dateKey, startTimeUtc: $0.startTimeUtc) }
            )
        }
        return tournamentRounds(rows, season: season)
    }

    static func externalRoundIds(from scheme: CxPointsScheme?) -> [String] {
        var seen = Set<String>()
        var ids: [String] = []
        for category in (scheme?.categories ?? [:]).values {
            for item in category.extras?.externalRounds ?? [] {
                if let id = item.raceId, !id.isEmpty, seen.insert(id).inserted { ids.append(id) }
            }
        }
        return ids
    }

    static func externalRoundsMap(_ tournaments: [CxTournamentSchemeRow]) -> [String: [String]] {
        var map: [String: [String]] = [:]
        for tournament in tournaments {
            let ids = externalRoundIds(from: tournament.pointsScheme)
            if !ids.isEmpty { map[tournament.id] = ids }
        }
        return map
    }

    static func tournamentRounds(_ rows: [CxRoundRow], season: String, externalByTournament: [String: [String]] = [:]) -> [String: CxRound] {
        var byId: [String: CxRoundRow] = [:]
        var groups: [String: [CxRoundRow]] = [:]
        for row in rows where row.isCancelled != true && row.seasonKey == season && dateInSeason(row.dateKey, season: season) {
            byId[row.id] = row
            guard let tid = row.tournamentId, !tid.isEmpty else { continue }
            groups[tid, default: []].append(row)
        }
        var rounds: [String: CxRound] = [:]
        for (tournamentId, ownRows) in groups {
            var seen = Set(ownRows.map(\.id))
            var pool = ownRows
            for extId in externalByTournament[tournamentId] ?? [] {
                if let extRow = byId[extId], seen.insert(extId).inserted { pool.append(extRow) }
            }
            // La clave de cada fila se calcula una sola vez: dentro del
            // comparador se recalculaba (con el análisis de horas) en cada
            // comparación.
            let keyed = pool.map { (key: roundKey($0, season: season), row: $0) }
            let ordered = keyed.sorted { $0.key < $1.key }.map(\.row)
            for (index, row) in ordered.enumerated() where row.tournamentId == tournamentId {
                rounds[row.id] = CxRound(n: index + 1, total: ordered.count)
            }
        }
        return rounds
    }
}

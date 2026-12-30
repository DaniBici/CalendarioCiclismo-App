import Foundation

struct CxReplayLink: Identifiable {
    var id: String { url.absoluteString }
    let title: String
    /// Categoría de la emisión; nil en las comunes a toda la prueba.
    let category: String?
    let url: URL
}

/// Estado de una categoría de la ficha para TV y Revive. `code` nil es la
/// pseudocategoría de una carrera sin categorías.
struct CxMediaCategory: Equatable {
    let code: String?
    let dateKey: String
    let start: Date?
    let cancelled: Bool
    let hasResults: Bool
    let concludedAt: Date
    let concluded: Bool
    var live: Bool { !cancelled && !hasResults && !concluded }
    /// Admite Revive. El paso del tiempo sin resultados no lo activa.
    var finished: Bool { hasResults || cancelled }
}

/// Bloque de la lista de TV: filas sin categoría (sin encabezado) o filas de
/// una categoría en directo.
struct CxTVGroup: Identifiable {
    var id: String { category ?? "" }
    let category: String?
    let rows: [CxBroadcast]
}

struct CxMediaSelection {
    /// Bloques de TV en directo con el filtro regional aplicado.
    let tv: [CxTVGroup]
    let revive: [CxReplayLink]
    /// Hay filas de TV en directo fuera de la región del usuario.
    let hasHiddenTV: Bool
    /// La lista de TV en directo (todas las regiones) no está vacía.
    let showsLiveTV: Bool
    /// Filas de TV en directo de la región del usuario: con «Todas», el resto
    /// lleva la etiqueta de región.
    let regionalIds: Set<String>
    /// Estado de TV de la prueba que abre la sección aunque no haya emisiones:
    /// `pending`, `none` o `unavailable_es` (este, solo en castellano), con
    /// alguna categoría en directo. Nil en el resto.
    var tvStatus: String? = nil
    var tvRows: [CxBroadcast] { tv.flatMap(\.rows) }
    /// Hay TV en directo, pero ninguna fila visible con el filtro actual.
    var showsRegionEmpty: Bool { showsLiveTV && tv.isEmpty }
    /// Sección de TV: emisiones en directo de cualquier región o un estado de
    /// TV sin emisión.
    var showsTVSection: Bool { showsLiveTV || tvStatus != nil }
    /// Línea atenuada de la sección sin emisiones en directo: rótulo del estado.
    @MainActor var tvStatusText: String? { showsLiveTV ? nil : CyclocrossPresentation.tvStatusLabel(tvStatus) }
}
enum CxCategoryCardState { case time, awaiting, results, cancelled }

/// Badge de TV de la tarjeta de Agenda, con los casos del `TVBadge` de Hoy de
/// carretera.
enum CxAgendaTV {
    /// `pending`, `none` o `unavailable_es`: chip del estado sin enlace,
    /// aunque haya emisiones.
    case status
    /// Emisión visible de la región: hora de la primera o «En directo», con
    /// enlace.
    case broadcast(CxAgendaBroadcast)
    /// TV confirmada sin ninguna emisión aplicable: «TV» sin enlace.
    case coverage
}

/// Emisión del badge de TV de la tarjeta de Agenda: emisión enlazada, hora de
/// la primera emisión del día y si el día ya está en directo.
struct CxAgendaBroadcast {
    /// Emisión enlazada: la primera hasta que empieza otra posterior de una
    /// categoría aún en directo; después, la última que ha empezado.
    let row: CxBroadcast
    /// Hora UTC de la primera emisión del día (nil sin hora).
    let firstStartUtc: String?
    /// La primera emisión ya ha empezado.
    let live: Bool
}

/// Celda de total de una general: puntos, o tiempo del líder y diferencia
/// del resto.
struct CxStandingValue: Equatable {
    let text: String
    let kind: UciResultsLogic.ValueKind
}

/// Celda de una ronda en el desglose de la general.
struct CxRoundCell: Equatable {
    let text: String
    /// Resultado descartado (no computa en el total).
    let dropped: Bool
}

/// Cabecera de una columna de ronda: número de ronda del torneo y, si la
/// carrera es visible, su nombre (etiqueta accesible) y el enlace a su ficha.
struct CxRoundHeader: Equatable, Identifiable {
    var id: String { raceId }
    let raceId: String
    let label: String
    let title: String?
    let linked: Bool
}

/// Prueba numerada de un torneo con su fecha corta («25 oct»).
struct CxRoundListItem: Equatable, Identifiable {
    var id: String { raceId }
    let raceId: String
    let number: Int
    let title: String
    let date: String
}

/// Desglose por ronda de una general por puntos calculada automáticamente.
struct CxStandingsBreakdown {
    let roundIds: [String]
    let riders: [String: [String: CxStandingRound]]

    @MainActor func cells(_ row: CxStanding) -> [CxRoundCell] {
        let rounds = row.globalRiderId.flatMap { riders[$0] } ?? [:]
        return roundIds.map { CyclocrossPresentation.roundCell(rounds[$0]) }
    }
}

/// Orden de Hoy de Ciclocross, con las opciones de Hoy de carretera.
enum CxAgendaSort: String, CaseIterable {
    case category, tvTime, finishTime
    @MainActor var label: String {
        switch self {
        case .category: return CyclocrossPresentation.t("Cat. UCI", "UCI Cat.")
        case .tvTime: return CyclocrossPresentation.t("Hora TV", "TV time")
        case .finishTime: return CyclocrossPresentation.t("Hora de meta", "Finish time")
        }
    }
}

@MainActor
enum CyclocrossPresentation {
    /// Categoría femenina (WE, WU, WJ). Espejo de `cxRiderHeader` (web).
    static func isFemaleCategory(_ category: String?) -> Bool { category?.hasPrefix("W") == true }
    /// Cabecera de la columna de corredores: «Corredora» en las categorías femeninas.
    static func riderHeader(category: String?) -> String {
        t(isFemaleCategory(category) ? "Corredora" : "Corredor", "Rider")
    }
    static func categoryCardState(race: CxRace, category: CxCategory, at: Date) -> CxCategoryCardState {
        if race.isCancelled || category.isCancelled { return .cancelled }
        if ["official", "provisional"].contains(category.resultsStatus) { return .results }
        guard CyclocrossLogic.timing(race: race, category: category, at: at).temporalState == .estimatedFinished else { return .time }
        return awaitsResults(race) ? .awaiting : .time
    }
    /// Foco de estado en Hoy CX y Torneos: únicamente la manga en marcha (`live`)
    /// del día actual mientras muestra la hora (nunca mangas futuras, días
    /// pasados o futuros, ni mangas con resultados o canceladas). Espejo de
    /// `cxCardFocusState` (`js/cx-agenda-html.js`).
    static func isCategoryLiveOnCard(
        race: CxRace,
        category: CxCategory,
        date: String,
        at: Date,
        todayKey: String? = nil
    ) -> Bool {
        let today = todayKey ?? DateFormatting.toDateKey(at)
        guard date == today else { return false }
        guard categoryCardState(race: race, category: category, at: at) == .time else { return false }
        return CyclocrossLogic.timing(race: race, category: category, at: at).temporalState == .live
    }
    /// Caja y horario de una categoría de la tarjeta (Hoy y torneo) abren sus
    /// dorsales mientras muestra la hora y tiene lista cargada; con copa,
    /// espera, aspa o sin lista conservan su destino (`cxCategoryOpensStartlist`
    /// de js/cx/presentation.js).
    static func categoryOpensStartlist(race: CxRace, category: CxCategory, at: Date) -> Bool {
        category.startlistImportedAt != nil && categoryCardState(race: race, category: category, at: at) == .time
    }
    /// La espera de resultados solo se muestra en pruebas con servidor de
    /// resultados inmediato: Mundiales (CM), Continentales (CC) y Copa del Mundo
    /// (CDM), más las pruebas de los torneos Copa del Mundo, Superprestige y X2O.
    /// El resto de carreras nacionales no hacen esperar: sus resultados llegan
    /// por la UCI más tarde o no se publican.
    /// En los Campeonatos del Mundo (CM) y Continentales (CC), y en júnior y
    /// sub-23 masculino (MJ, WJ, MU) de la Copa del Mundo (CDM, art. UCI 5.3.010),
    /// se compite por selección nacional: el equipo que se muestra es la selección
    /// del país del corredor, aunque la ficha y el resultado conserven su equipo.
    /// Espejo de `cxCompetesBySelection` (web).
    nonisolated static func competesBySelection(_ race: CxRace, category: String? = nil) -> Bool {
        if race.raceClass == "CM" || race.raceClass == "CC" { return true }
        guard race.raceClass == "CDM", let category else { return false }
        return ["MJ", "WJ", "MU"].contains(category)
    }

    nonisolated static func isWorldCupTournament(_ tournament: CxTournament?) -> Bool {
        guard let tournament else { return false }
        let identity = (tournament.slug + " " + tournament.name)
            .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
            .lowercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
        return identity.contains("worldcup") || identity.contains("copadelmundo")
    }

    nonisolated static func tournamentCompetesBySelection(_ tournament: CxTournament?, category: String?) -> Bool {
        guard isWorldCupTournament(tournament), let category else { return false }
        return ["MJ", "WJ", "MU"].contains(category)
    }

    /// Filas con la selección del país del corredor en lugar del equipo, sin franjas.
    static func withSelections(_ rows: [UciResultsLogic.ResultRowVM]) -> [UciResultsLogic.ResultRowVM] {
        rows.map { vm in
            UciResultsLogic.ResultRowVM(
                rank: vm.rank, rankBadge: vm.rankBadge, isOut: vm.isOut, riderName: vm.riderName, countryCode: vm.countryCode,
                teamName: Team.selectionName(vm.countryCode, isEnglish: LocaleService.isEnglish) ?? "", team: nil,
                uciPoints: vm.uciPoints, valueKind: vm.valueKind, valueText: vm.valueText, rowGap: vm.rowGap,
                globalRiderId: vm.globalRiderId, bib: vm.bib, tie: vm.tie
            )
        }
    }

    static func awaitsResults(_ race: CxRace) -> Bool {
        if ["CM", "CC", "CDM"].contains(race.raceClass) { return true }
        guard let tournament = race.tournament else { return false }
        let identity = (tournament.slug + " " + tournament.name).folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
            .lowercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }
        return identity.contains("superprestige") || identity.contains("x2o")
            || identity.contains("worldcup") || identity.contains("copadelmundo")
    }
    /// Clases de carrera ocultas con la app en inglés: la categoría nacional
    /// española (y los futuros calendarios nacionales) está dirigida al público
    /// hispanohablante. Espejo de `CxPresentation.hiddenClasses` (Android) y de
    /// `cxHiddenClasses` (web).
    nonisolated static var hiddenClasses: [String] { LocaleService.isEnglish ? ["NAC"] : [] }
    nonisolated static func isHidden(_ race: CxRace) -> Bool { hiddenClasses.contains(race.raceClass) }
    /// Carrera visible en la agenda: no está cancelada en su totalidad ni
    /// oculta por idioma. Las categorías canceladas siguen visibles. Espejo de
    /// `CxPresentation.listedInAgenda` (Android) y `cxListedInAgenda` (web).
    nonisolated static func listedInAgenda(_ race: CxRace) -> Bool { !race.isCancelled && !isHidden(race) }
    /// Aviso al abrir en inglés una carrera o un torneo solo nacional.
    static let spanishAudienceNotice = "This content is intended for Spanish-speaking audiences, mainly in Spain. Switch the app to Spanish to view it."
    /// Una prueba sin ningún horario asociado usa badges en vez de cuadros.
    static func usesCategoryBadges(race: CxRace, categories: [CxCategory], at: Date) -> Bool {
        !categories.isEmpty && categories.allSatisfy {
            $0.startTimeUtc == nil && categoryCardState(race: race, category: $0, at: at) == .time
        }
    }
    static func t(_ es: String, _ en: String) -> String { LocaleService.shared.t(es, en) }
    static func name(_ race: CxRace) -> String { LocaleService.shared.current.rawValue == "en" ? race.nameEn.flatMap { $0.isEmpty ? nil : $0 } ?? race.name : race.name }
    /// Sede en el idioma de la app: en inglés, `venueEn` si existe; si no,
    /// `venue`. Espejo de `cxVenue` (web) y `CxPresentation.venue` (Android).
    static func venue(_ race: CxRace) -> String? {
        let english = LocaleService.shared.current.rawValue == "en" ? race.venueEn.flatMap { $0.isEmpty ? nil : $0 } : nil
        return english ?? race.venue
    }
    /// Sede de la línea secundaria: nil si está vacía o repite el nombre.
    static func venueLabel(_ race: CxRace) -> String? {
        guard let venue = venue(race)?.trimmingCharacters(in: .whitespaces), !venue.isEmpty, venue != name(race) else { return nil }
        return venue
    }
    static func title(_ video: CxVideo) -> String { LocaleService.shared.current.rawValue == "en" ? video.titleEn.flatMap { $0.isEmpty ? nil : $0 } ?? video.title : video.title }
    static func category(_ code: String) -> String {
        switch code {
        case "ME": t("Elite masculina", "Men Elite")
        case "WE": t("Elite femenina", "Women Elite")
        case "MU": t("Sub23 masculina", "Men Under 23")
        case "WU": t("Sub23 femenina", "Women Under 23")
        case "MJ": t("Júnior masculina", "Men Junior")
        case "WJ": t("Júnior femenina", "Women Junior")
        default: code
        }
    }
    /// Logo propio o, si no, el del torneo. Los Campeonatos Nacionales (clase
    /// CN) nunca muestran logo: los que hubiera se ocultan sin borrarlos.
    static func logo(_ race: CxRace) -> String? {
        guard race.raceClass != "CN" else { return nil }
        return link(race.logoUrl)?.absoluteString ?? link(race.tournament?.logoUrl)?.absoluteString
    }
    static func raceClass(_ code: String) -> String { code == "NAC" ? t("Nac", "Nat") : code }
    /// Nombre completo de la clase para la cabecera de la ficha: las siglas
    /// sin contexto (Nac, CC, CM) se escriben enteras, como en la jornada de
    /// carretera. Espejo de `cxClassName` (`js/cx/presentation.js`).
    nonisolated static func className(_ code: String?, english: Bool) -> String {
        let names: [String: String] = english
            ? ["CM": "World Championships", "CDM": "UCI World Cup", "CC": "Continental Championships",
               "CN": "National Championships", "NAC": "National"]
            : ["CM": "Campeonato del mundo", "CDM": "Copa del Mundo UCI", "CC": "Campeonato continental",
               "CN": "Campeonato nacional", "NAC": "Nacional"]
        guard let code, !code.isEmpty else { return "" }
        if let name = names[code] { return name }
        if code.count == 2, code.first == "C", code.last?.isNumber == true { return "UCI \(code)" }
        return code
    }
    static func className(_ code: String?) -> String {
        className(code, english: LocaleService.shared.current.rawValue == "en")
    }
    /// Clase de la cabecera de la ficha. En la Copa del Mundo el torneo ya
    /// nombra la competición: repetirla bajo el nombre de la carrera duplicaba
    /// «Copa del Mundo UCI». Espejo de `cxHeaderClassName` (`js/cx/presentation.js`).
    static func headerClassName(_ race: CxRace) -> String {
        race.raceClass == "CDM" && race.tournament != nil ? "" : className(race.raceClass)
    }
    static func date(_ key: String, format: String = "d MMMM yyyy") -> String {
        guard let value = CyclocrossLogic.instant(key + "T12:00:00Z") else { return key }
        let formatter = DateFormatting.formatter(
            locale: LocaleService.shared.current.locale, format: format, timeZone: TimeZone(secondsFromGMT: 0) ?? .gmt
        )
        return formatter.string(from: value)
    }
    static func localTime(_ utc: String?) -> String? {
        guard let value = CyclocrossLogic.instant(utc) else { return nil }
        return localTime(value, format: "HH:mm")
    }
    static func localTime(_ date: Date, format: String) -> String {
        let formatter = DateFormatting.formatter(locale: LocaleService.shared.current.locale, format: format)
        return formatter.string(from: date)
    }
    static func status(_ race: CxRace, _ category: CxCategory, at: Date) -> String {
        let timing = CyclocrossLogic.timing(race: race, category: category, at: at)
        if timing.temporalState == .cancelled { return t("Cancelada", "Cancelled") }
        if category.resultsStatus == "official" { return t("Resultado", "Result") }
        if category.resultsStatus == "provisional" { return t("Provisional", "Provisional") }
        switch timing.temporalState {
        case .live: return t("En curso", "In progress")
        case .estimatedFinished: return t("Pendiente", "Pending")
        default: return localTime(category.startTimeUtc) ?? "-"
        }
    }
    static func number(_ value: Double?) -> String {
        guard let value else { return "-" }
        let formatter = NumberFormatter()
        formatter.locale = LocaleService.shared.current.locale
        formatter.maximumFractionDigits = 3
        return formatter.string(from: NSNumber(value: value)) ?? "-"
    }
    /// Vueltas acreditadas por LAP o por su unidad explícita; nunca son un tiempo.
    static func lapsLost(_ row: CxResult) -> Int? {
        guard row.irm == "LAP" || (row.gapText ?? "").range(of: "LAPS?", options: [.caseInsensitive, .regularExpression]) != nil else { return nil }
        for candidate in [row.gapText, row.irm == "LAP" ? row.timeText : nil] {
            let text = (candidate ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                .trimmingCharacters(in: CharacterSet(charactersIn: "'\""))
                .replacingOccurrences(of: "^@\\s*", with: "", options: .regularExpression)
            let pattern = row.irm == "LAP" ? "^-?\\s*([1-9]\\d*)(?:\\s*LAPS?)?$" : "^-?\\s*([1-9]\\d*)\\s*LAPS?$"
            guard let regex = try? NSRegularExpression(pattern: pattern, options: .caseInsensitive),
                  let match = regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
                  let range = Range(match.range(at: 1), in: text), let laps = Int(text[range]) else { continue }
            return laps
        }
        return nil
    }
    /// DataRide expresa algunos tiempos inferiores a una hora como MM:SS:00
    /// (`isCxExactSubhourDataRideTime` en `js/cx/time.js`).
    static func dataRideSubhourSeconds(_ text: String?) -> Double? {
        let value = (text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard value.range(of: "^(?:0[1-9]|[1-5]\\d):[0-5]\\d:00$", options: .regularExpression) != nil else { return nil }
        let parts = value.split(separator: ":").compactMap { Double($0) }
        return parts[0] * 60 + parts[1]
    }
    /// Como la web: `timeSeconds` ya resuelve el formato de la fuente; el
    /// texto solo se interpreta cuando falta.
    private static func finishSeconds(_ row: CxResult?) -> Double? {
        let seconds = row?.timeSeconds.map(Double.init) ?? dataRideSubhourSeconds(row?.timeText) ?? UciResultsLogic.tttToSeconds(row?.timeText)
        return seconds.flatMap { $0.isFinite && $0 > 0 ? $0 : nil }
    }
    static func resultRows(_ rows: [CxResult], matcher: UciResultsLogic.TeamMatcher) -> [UciResultsLogic.ResultRowVM] {
        let winnerSeconds = finishSeconds(rows.first { $0.rank == 1 && ($0.irm ?? "").isEmpty })
        var head = true
        let sorted = rows.sorted { ($0.rank ?? Int.max, $0.sortOrder) < ($1.rank ?? Int.max, $1.sortOrder) }
        let ties = UciResultsLogic.rankTieKinds(ranks: sorted.map(\.rank), irms: sorted.map(\.irm), marks: sorted.map(\.rankTie))
        return sorted.enumerated().map { index, row in
            var vm = resultRow(row, winnerSeconds: winnerSeconds, head: head, matcher: matcher)
            vm.tie = vm.isOut ? nil : ties[index]
            if row.rank != 1 && vm.valueKind != .sameTime { head = false }
            return vm
        }
    }
    private static func resultRow(_ row: CxResult, winnerSeconds: Double?, head: Bool, matcher: UciResultsLogic.TeamMatcher) -> UciResultsLogic.ResultRowVM {
        let isEn = LocaleService.shared.current.rawValue == "en"
        let irm = (row.irm ?? "").isEmpty ? nil : row.irm
        let seconds = finishSeconds(row), laps = lapsLost(row)
        var gap = (row.gapText ?? "").isEmpty ? nil : row.gapText
        if irm == nil && laps == nil && row.rank != 1 {
            if let gapSeconds = UciResultsLogic.tttToSeconds(gap?.replacingOccurrences(of: "^\\+", with: "", options: .regularExpression)),
               let winnerSeconds, gapSeconds.truncatingRemainder(dividingBy: 1) != 0 {
                gap = UciResultsLogic.secondsToGap((winnerSeconds + gapSeconds).rounded(.down) - winnerSeconds.rounded(.down))
            }
            if gap == nil, let seconds, let winnerSeconds, seconds >= winnerSeconds {
                gap = UciResultsLogic.secondsToGap(seconds.rounded(.down) - winnerSeconds.rounded(.down))
            }
        }
        let formattedGap = UciResultsLogic.formatGap(gap) ?? ""
        let kind: UciResultsLogic.ValueKind, value: String
        if let irm, irm != "LAP" { kind = .empty; value = "" }
        else if let laps { kind = .raw; value = isEn ? "-\(laps) \(laps == 1 ? "lap" : "laps")" : "-\(laps) \(laps == 1 ? "vuelta" : "vueltas")" }
        else if irm == "LAP" { kind = .raw; value = t("vuelta perdida", "lap lost") }
        else if row.rank != 1 && !formattedGap.isEmpty {
            kind = head && formattedGap == "+0\"" ? .sameTime : .gap
            value = kind == .sameTime ? "" : formattedGap
        } else if seconds != nil {
            kind = row.rank == 1 ? .winnerTime : .raw
            value = dataRideSubhourSeconds(row.timeText) != nil ? UciResultsLogic.secondsToAbsText(seconds)
                : UciResultsLogic.cleanTimeText(row.timeText ?? CyclocrossLogic.duration(row.timeSeconds))
        } else { kind = .empty; value = "" }
        let rank = UciResultsLogic.isAbandonIrm(irm) ? nil : row.rank
        let badge = rank == nil ? (irm.map { UciResultsLogic.irmLabel($0, isEn: isEn) } ?? row.rankText ?? "–") : nil
        return UciResultsLogic.ResultRowVM(rank: rank, rankBadge: badge, isOut: rank == nil, riderName: row.riderDisplay,
            countryCode: row.isoCode2 ?? "", teamName: row.teamName ?? "", team: matcher.match(row.teamName), uciPoints: row.points,
            valueKind: kind, valueText: value, rowGap: kind == .gap && value != "+0\"" ? value : "",
            globalRiderId: row.globalRiderId, bib: row.bib)
    }
    /// Bonificaciones concedidas en la ronda (X2O: sprint y vuelta rápida, en
    /// segundos): solo las filas con `bonusSeconds` positivo, que es 0 en las
    /// demás y nil si se desconoce; de mayor a menor y, a igualdad, por puesto.
    /// Espejo de `cxBonusRows` (web).
    static func bonusRows(_ rows: [CxResult], matcher: UciResultsLogic.TeamMatcher) -> [UciResultsLogic.ResultRowVM] {
        let isEn = LocaleService.shared.current.rawValue == "en"
        return rows.filter { ($0.bonusSeconds ?? 0) > 0 }
            .sorted { a, b in
                let (bonusA, bonusB) = (a.bonusSeconds ?? 0, b.bonusSeconds ?? 0)
                if bonusA != bonusB { return bonusA > bonusB }
                let (rankA, rankB) = (a.rank ?? Int.max, b.rank ?? Int.max)
                if rankA != rankB { return rankA < rankB }
                return a.sortOrder < b.sortOrder
            }
            .map { row in
                let irm = (row.irm ?? "").isEmpty ? nil : row.irm
                let rank = UciResultsLogic.isAbandonIrm(irm) ? nil : row.rank
                let badge = rank == nil ? (irm.map { UciResultsLogic.irmLabel($0, isEn: isEn) } ?? row.rankText ?? "–") : nil
                return classificationRow(rank: rank, badge: badge, rider: row.riderDisplay, country: row.isoCode2, team: row.teamName,
                                         matcher: matcher, points: nil, kind: .points, value: "\(row.bonusSeconds ?? 0)\"", globalRiderId: row.globalRiderId)
            }
    }
    static func standingRow(_ row: CxStanding, mode: String, matcher: UciResultsLogic.TeamMatcher) -> UciResultsLogic.ResultRowVM {
        classificationRow(rank: row.rank, badge: nil, rider: row.riderDisplay, country: row.isoCode2, team: row.teamName, matcher: matcher,
                          points: nil, kind: mode == "points" ? .points : row.rank == 1 ? .winnerTime : .raw,
                          value: mode == "time" ? CyclocrossLogic.duration(row.timeSeconds) : number(row.points), globalRiderId: row.globalRiderId)
    }
    // MARK: - Generales de torneo

    /// Orden de una general: puesto y, a igualdad, orden de publicación.
    static func rankSorted(_ rows: [CxStanding]) -> [CxStanding] {
        rows.sorted { ($0.rank, $0.sortOrder ?? 0) < ($1.rank, $1.sortOrder ?? 0) }
    }
    /// Modo de la general: el configurado en el reglamento o, sin él, tiempo
    /// si alguna fila lo trae.
    static func standingMode(scheme: CxPointsScheme?, category: String, rows: [CxStanding]) -> String {
        if let mode = scheme?.categories?[category]?.mode, ["points", "time"].contains(mode) { return mode }
        return rows.contains { $0.timeSeconds != nil } ? "time" : "points"
    }
    /// Categorías con general en la página de torneo: filas publicadas y, si
    /// hay estado, listo o manual. Sin la condición de ronda de la ficha.
    static func tournamentGeneralCategories(standings: [CxStanding], states: [CxStandingState]) -> [String] {
        CyclocrossLogic.categories.filter { code in
            guard standings.contains(where: { $0.category == code }) else { return false }
            guard let state = states.first(where: { $0.category == code }) else { return true }
            return ["ready", "manual"].contains(state.status)
        }
    }
    /// Diferencia con el líder de una general por tiempo, en formato prensa;
    /// 0 es «m.t.» («s.t.» en inglés).
    static func standingGap(_ seconds: Int64, isEn: Bool) -> String {
        seconds == 0 ? (isEn ? "s.t." : "m.t.") : UciResultsLogic.secondsToGap(Int(seconds)) ?? ""
    }
    /// Columna de total, en el orden de `rankSorted`: puntos, o tiempo total
    /// del líder y diferencia del resto.
    static func standingValues(_ rows: [CxStanding], mode: String, isEn: Bool) -> [(row: CxStanding, value: CxStandingValue)] {
        let sorted = rankSorted(rows)
        guard mode == "time" else {
            return sorted.map { ($0, CxStandingValue(text: number($0.points), kind: .points)) }
        }
        let leader = sorted.first, base = leader?.timeSeconds
        return sorted.enumerated().map { index, row in
            let total = CyclocrossLogic.duration(row.timeSeconds)
            if index == 0 { return (row, CxStandingValue(text: total, kind: .winnerTime)) }
            guard let base, let seconds = row.timeSeconds, seconds >= base else { return (row, CxStandingValue(text: total, kind: .gap)) }
            let gap = seconds - base
            return (row, CxStandingValue(text: standingGap(gap, isEn: isEn), kind: gap == 0 ? .sameTime : .gap))
        }
    }
    /// Desglose por ronda: solo en generales por puntos calculadas (estado
    /// listo con desglose). Una general manual no conserva un desglose
    /// coherente con sus totales.
    static func standingsBreakdown(state: CxStandingState?, mode: String) -> CxStandingsBreakdown? {
        guard mode == "points", let state, state.status == "ready", let entries = state.breakdown, !entries.isEmpty,
              !state.roundIds.isEmpty else { return nil }
        let riders = Dictionary(entries.map { entry in
            (entry.globalRiderId, Dictionary(entry.rounds.map { ($0.raceId, $0) }, uniquingKeysWith: { _, last in last }))
        }, uniquingKeysWith: { _, last in last })
        return CxStandingsBreakdown(roundIds: state.roundIds, riders: riders)
    }
    /// Celda de una ronda: sus puntos; «-» si falta, no la disputó o no
    /// puntuó. Un resultado descartado se presenta tachado.
    static func roundCell(_ round: CxStandingRound?) -> CxRoundCell {
        guard let round, round.missing != true, let points = round.points, points.isFinite, points != 0 else {
            return CxRoundCell(text: "-", dropped: false)
        }
        return CxRoundCell(text: number(points), dropped: round.retained == false)
    }
    /// Cabeceras de ronda: «#n» con el número de ronda del torneo (o la
    /// posición en el desglose); carreras ocultas o desconocidas sin enlace.
    static func roundHeaders(_ roundIds: [String], rounds: [String: CxRound], races: [CxRaceRef]) -> [CxRoundHeader] {
        let byId = Dictionary(races.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let isEn = LocaleService.shared.current.rawValue == "en"
        return roundIds.enumerated().map { index, id in
            let label = "#\(rounds[id]?.n ?? index + 1)"
            guard let race = byId[id], !hiddenClasses.contains(race.raceClass) else {
                return CxRoundHeader(raceId: id, label: label, title: nil, linked: false)
            }
            let title = isEn ? race.nameEn.flatMap { $0.isEmpty ? nil : $0 } ?? race.name : race.name
            return CxRoundHeader(raceId: id, label: label, title: title, linked: true)
        }
    }
    /// Pruebas del torneo con el número de ronda de las cabeceras «#n» de la
    /// general y su fecha, por número; las canceladas no tienen número y las
    /// ocultas en el idioma activo no se listan. Espejo de `cxRoundsContextHtml`
    /// (web).
    static func roundList(races: [CxRaceRef], rounds: [String: CxRound]) -> [CxRoundListItem] {
        let isEn = LocaleService.shared.current.rawValue == "en"
        return races.compactMap { race -> CxRoundListItem? in
            guard let round = rounds[race.id], !hiddenClasses.contains(race.raceClass) else { return nil }
            let title = isEn ? race.nameEn.flatMap { $0.isEmpty ? nil : $0 } ?? race.name : race.name
            return CxRoundListItem(raceId: race.id, number: round.n, title: title, date: race.dateKey.map { date($0, format: "d MMM") } ?? "")
        }.sorted { $0.number < $1.number }
    }
    private static func classificationRow(rank: Int?, badge: String?, rider: String, country: String?, team: String?, matcher: UciResultsLogic.TeamMatcher, points: Double?,
                                          kind: UciResultsLogic.ValueKind, value: String, globalRiderId: String? = nil) -> UciResultsLogic.ResultRowVM {
        UciResultsLogic.ResultRowVM(rank: rank, rankBadge: badge, isOut: rank == nil, riderName: rider, countryCode: country ?? "",
                                   teamName: team ?? "", team: matcher.match(team), uciPoints: points, valueKind: kind, valueText: value, rowGap: "",
                                   globalRiderId: globalRiderId)
    }
    static func link(_ value: String?) -> URL? {
        guard let value, let url = URL(string: value.trimmingCharacters(in: .whitespacesAndNewlines)), let scheme = url.scheme?.lowercased(), ["http", "https"].contains(scheme), url.host != nil else { return nil }
        return url
    }
    static func youtubeVideoId(_ value: String?) -> String? {
        guard let url = link(value), url.scheme == "https", let host = url.host?.lowercased() else { return nil }
        let parts = url.pathComponents.filter { $0 != "/" }
        let id: String?
        if host == "youtu.be", parts.count == 1 { id = parts[0] }
        else if ["youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].contains(host) {
            if parts == ["watch"] { id = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "v" })?.value }
            else if parts.count == 2, ["live", "shorts", "embed"].contains(parts[0]) { id = parts[1] }
            else { id = nil }
        } else { id = nil }
        guard let id, id.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil else { return nil }
        return id
    }
    /// Vídeos de la ficha: los de la prueba y, tras ellos, las emisiones de
    /// YouTube que ya son vídeo (`replayVideoRows`), sin repetir un vídeo.
    /// Unos y otras, por categoría canónica (`categoryRank`).
    static func videos(_ detail: CxDetail, allowedGroups: Set<String>? = nil) -> [CxVideo] {
        let categories = Set(CxDetailSelection.actualCategories(detail))
        var seen = Set<String>()
        let own = detail.videos.sorted { ($0.sortOrder, $0.id) < ($1.sortOrder, $1.id) }.filter { row in
            guard row.category.map({ categories.contains($0) || $0.isEmpty }) ?? true,
                  let id = youtubeVideoId(row.url) else { return false }
            return seen.insert(id).inserted
        }
        let replays = replayVideoRows(detail.broadcasts, categories: mediaCategories(detail, at: Date()),
                                      allowedGroups: allowedGroups ?? RegionService.shared.allowedBroadcastGroups)
        let fullRaces = replays.filter { seen.insert($0.videoId).inserted }.map { fullRaceVideo($0.row, videoId: $0.videoId) }
        // Primero los vídeos de la prueba y, al final, las emisiones convertidas
        // en «Carrera completa»; unos y otras por categoría (decisión de Dani,
        // 2026-11-14, que sustituye a la de 2026-11-11: carrera completa delante).
        let ownByCategory = byCategory(own) { $0.category }
        let fullRacesByCategory = byCategory(fullRaces) { $0.category }
        return ownByCategory + fullRacesByCategory
    }

    /// Filas del acordeón de Vídeos de la ficha CX, espejo de `videoMedia`
    /// (`js/cx-race-html.js`) y `byCxOrder` (`js/services/video-feed-entries.js`):
    /// vídeos propios por categoría canónica y tipo (completa, resumen, meta,
    /// resto), emisiones de YouTube convertidas al final y, tras ellas, las
    /// emisiones de Revive restantes de la región. Sin vídeos propios ni
    /// convertidos devuelve vacío.
    static func videoEntries(_ detail: CxDetail, allowedGroups: Set<String>? = nil, at now: Date = Date()) -> [StageVideoLogic.Entry] {
        let groups = allowedGroups ?? RegionService.shared.allowedBroadcastGroups
        let list = videos(detail, allowedGroups: groups)
        guard !list.isEmpty else { return [] }
        let broadcastIds = Set(detail.broadcasts.map(\.id))
        let orderedVideos = list.enumerated().map { index, video -> (entry: StageVideoLogic.Entry, converted: Bool, rank: Int, index: Int) in
            let converted = broadcastIds.contains(video.id)
            let kind = converted ? "full" : VideosFeedLogic.cxVideoKind(video.title)
            let titleEn = video.titleEn.flatMap { $0.isEmpty ? nil : $0 }
            let entry = StageVideoLogic.Entry(
                id: video.id, kind: kind, title: video.title, titleEn: titleEn,
                channel: video.channel, url: video.url, embeddable: nil, country: nil,
                sortOrder: video.sortOrder, converted: false
            )
            return (entry: entry, converted: converted, rank: categoryRank(video.category), index: index)
        }.sorted { a, b in
            let left = (a.converted ? 1 : 0, a.rank, StageVideoLogic.kindRank[a.entry.kind] ?? 3, a.index)
            let right = (b.converted ? 1 : 0, b.rank, StageVideoLogic.kindRank[b.entry.kind] ?? 3, b.index)
            return left < right
        }.map(\.entry)
        let revive = programmeMedia(detail, allowedGroups: groups, at: now).revive.map { link in
            let title = link.category.map {
                t("Carrera completa " + category($0), category($0) + " full race")
            } ?? t("Retransmisión completa", "Full broadcast")
            return StageVideoLogic.Entry(
                id: "revive-\(link.id)", kind: "full", title: title, titleEn: title,
                channel: link.title, url: link.url.absoluteString, embeddable: nil,
                country: nil, sortOrder: 0, converted: false
            )
        }
        return orderedVideos + revive
    }
    /// Rango de una categoría en TV, Revive y vídeos: lo común (sin categoría)
    /// delante (-1), después ME, WE, MU, WU, MJ y WJ, y una categoría
    /// desconocida al final (decisión de Dani, 2026-11-14). Solo la lista de
    /// horarios y los estados «en directo» y «concluida» siguen el orden
    /// cronológico del programa (`mediaCategories`). Espejo de `cxCategoryRank`
    /// (web).
    nonisolated static func categoryRank(_ code: String?) -> Int {
        guard let code, !code.isEmpty else { return -1 }
        return CyclocrossLogic.categories.firstIndex(of: code) ?? CyclocrossLogic.categories.count
    }
    /// Ordenación estable por categoría canónica: a igual rango, el orden
    /// recibido (clave compuesta con el índice, porque `sorted` no documenta
    /// estabilidad).
    private static func byCategory<T>(_ items: [T], _ code: (T) -> String?) -> [T] {
        let ranked = items.enumerated().map { (rank: categoryRank(code($0.element)), index: $0.offset, item: $0.element) }
        return ranked.sorted { ($0.rank, $0.index) < ($1.rank, $1.index) }.map { $0.item }
    }
    /// Emisiones que la ficha muestra en Vídeos y no en Revive, espejo de
    /// `cxRaceMedia` (`js/cx/presentation.js`): de la región del usuario, de
    /// YouTube con vídeo fijo e insertable, y con resultados en todas sus
    /// categorías no canceladas (al menos una).
    private static func replayVideoRows(_ broadcasts: [CxBroadcast], categories: [CxMediaCategory], allowedGroups: Set<String>) -> [(row: CxBroadcast, videoId: String)] {
        broadcasts.sorted { ($0.sortOrder, $0.id) < ($1.sortOrder, $1.id) }.compactMap { row in
            guard row.embeddable != false, RaceLogic.broadcastMatchesRegion(row.country, allowedGroups: allowedGroups),
                  let id = youtubeVideoId(row.url) else { return nil }
            let own = categories.filter { applies(row, to: $0) }
            return own.contains(where: \.hasResults) && own.allSatisfy(\.finished) ? (row, id) : nil
        }
    }
    /// «Carrera completa <categoría>» o, si la emisión es global,
    /// «Retransmisión completa».
    private static func fullRaceVideo(_ row: CxBroadcast, videoId: String) -> CxVideo {
        let code = row.category.flatMap { $0.isEmpty ? nil : $0 }
        let title = code.map { t("Carrera completa " + category($0), category($0) + " full race") } ?? t("Retransmisión completa", "Full broadcast")
        return CxVideo(id: row.id, raceId: row.raceId, category: code, title: title, titleEn: title,
                       url: "https://www.youtube.com/watch?v=\(videoId)", sortOrder: row.sortOrder, channel: row.channel)
    }
    static func tournamentRoundTotal(_ tournamentId: String, races: [CxRace], rounds: [String: CxRound]) -> Int {
        races.filter { $0.tournamentId == tournamentId }
            .compactMap { rounds[$0.id]?.total }
            .max() ?? 0
    }
    // MARK: - TV y Revive

    /// Estado para los medios de cada categoría real de la ficha, en el orden
    /// del programa: fecha, hora de salida (sin hora al final) y orden CX. Una
    /// carrera sin categorías produce una única pseudocategoría (`code` nil).
    static func mediaCategories(_ detail: CxDetail, at now: Date) -> [CxMediaCategory] {
        let race = detail.race
        let actual = CxDetailSelection.actualCategories(detail)
        guard !actual.isEmpty else {
            let concludedAt = CyclocrossLogic.concludedAt(race: race, category: nil)
            return [CxMediaCategory(code: nil, dateKey: race.endDateKey ?? race.dateKey, start: nil, cancelled: race.isCancelled, hasResults: false,
                                    concludedAt: concludedAt, concluded: now >= concludedAt)]
        }
        let states = actual.compactMap { code -> CxMediaCategory? in
            guard let category = race.categories.first(where: {
                $0.category == code && CyclocrossLogic.dateInSeason($0.dateKey ?? race.dateKey, season: race.seasonKey)
            }) else { return nil }
            let concludedAt = CyclocrossLogic.concludedAt(race: race, category: category)
            return CxMediaCategory(code: code, dateKey: category.dateKey ?? race.dateKey, start: CyclocrossLogic.instant(category.startTimeUtc),
                cancelled: race.isCancelled || category.isCancelled,
                hasResults: ["official", "provisional"].contains(category.resultsStatus) && detail.results.contains { $0.category == code },
                concludedAt: concludedAt, concluded: now >= concludedAt)
        }
        return states.sorted { lhs, rhs in
            if lhs.dateKey != rhs.dateKey { return lhs.dateKey < rhs.dateKey }
            let left = lhs.start ?? .distantFuture, right = rhs.start ?? .distantFuture
            if left != right { return left < right }
            return (CyclocrossLogic.categories.firstIndex(of: lhs.code ?? "") ?? 0) < (CyclocrossLogic.categories.firstIndex(of: rhs.code ?? "") ?? 0)
        }
    }

    /// Una fila aplica a una categoría si no tiene categoría o coincide con
    /// ella; a la pseudocategoría solo le aplican las filas sin categoría.
    private static func applies(_ row: CxBroadcast, to category: CxMediaCategory) -> Bool {
        let code = row.category ?? ""
        return code.isEmpty || code == category.code
    }

    /// TV en directo y Revive de la ficha: filas y mensaje vacío salen de
    /// esta selección; la vista no vuelve a filtrar.
    static func programmeMedia(_ detail: CxDetail, allowedGroups: Set<String>, showAll: Bool = false, at now: Date = Date()) -> CxMediaSelection {
        let categories = mediaCategories(detail, at: now)
        // Filas con URL http(s) válida, por orden de publicación.
        let rows = detail.broadcasts.filter { link($0.url) != nil }
            .sorted { ($0.sortOrder, $0.id) < ($1.sortOrder, $1.id) }
        let live = categories.filter(\.live)
        let liveRows = rows.filter { row in live.contains { applies(row, to: $0) } }
        // La misma URL en dos categorías distintas no se colapsa.
        var keys = Set<String>()
        let tvRows = liveRows.filter { row in
            let country = row.country.flatMap { $0.isEmpty ? nil : $0 } ?? "ALL"
            return keys.insert("\(row.category ?? "")|\(link(row.url)?.absoluteString ?? "")|\(country)|\(row.channel ?? "")").inserted
        }
        let regional = tvRows.filter { RaceLogic.broadcastMatchesRegion($0.country, allowedGroups: allowedGroups) }
        let regionalIds = Set(regional.map(\.id))
        // Con «Todas», las emisiones de otras regiones siguen a las propias
        // dentro de cada bloque, como en carretera.
        let visible = showAll ? regional + tvRows.filter { !regionalIds.contains($0.id) } : regional
        var groups: [CxTVGroup] = []
        let common = visible.filter { ($0.category ?? "").isEmpty }
        if !common.isEmpty { groups.append(CxTVGroup(category: nil, rows: common)) }
        // Un bloque por categoría en el orden canónico (ME, WE, MU, WU, MJ, WJ),
        // no el del programa (decisión de Dani, 2026-11-14).
        for category in byCategory(live, { $0.code }) {
            guard let code = category.code else { continue }
            let block = visible.filter { $0.category == code }
            if !block.isEmpty { groups.append(CxTVGroup(category: code, rows: block)) }
        }
        // Revive: filas de la región que aplican a una categoría concluida con
        // resultados o cancelada; nunca una fila que siga en directo ni una
        // que ya figura en Vídeos.
        let liveIds = Set(liveRows.map(\.id))
        let videoIds = Set(replayVideoRows(rows, categories: categories, allowedGroups: allowedGroups).map(\.row.id))
        let finished = categories.filter(\.finished)
        var urls = Set<String>()
        let revive = rows.filter { row in
            !liveIds.contains(row.id) && !videoIds.contains(row.id) && RaceLogic.broadcastMatchesRegion(row.country, allowedGroups: allowedGroups)
                && finished.contains { category in
                    guard applies(row, to: category) else { return false }
                    if category.cancelled { return row.showInRevive }
                    return row.showInRevive || row.isSporza
                        || RaceLogic.isReviveLink(channel: row.channel, url: link(row.url)?.absoluteString, showInRevive: row.showInRevive)
                }
        }.compactMap { row in link(row.url).map { CxReplayLink(title: row.channel ?? "TV", category: row.category.flatMap { $0.isEmpty ? nil : $0 }, url: $0) } }
            .filter { urls.insert($0.id).inserted }
        // Como la TV: primero las filas comunes y después las de cada categoría
        // en el orden canónico, no el del programa (decisión de Dani,
        // 2026-11-14); la vista encabeza cada bloque.
        let sortedRevive = byCategory(revive) { $0.category }
        // Estado de TV sin emisión mientras quede alguna categoría en directo,
        // como la sección de TV de la jornada de carretera.
        let status = live.isEmpty ? nil : sectionTVStatus(detail.race.tvStatus)
        return CxMediaSelection(tv: groups, revive: sortedRevive, hasHiddenTV: regional.count < tvRows.count, showsLiveTV: !tvRows.isEmpty,
                                regionalIds: regionalIds, tvStatus: status)
    }

    /// Estados de TV que se muestran sin emisión: `pending`, `none` y
    /// `unavailable_es`. Este último no se muestra en inglés, como en el
    /// `TVBadge` de carretera.
    private static func sectionTVStatus(_ status: String?) -> String? {
        switch status {
        case "pending", "none": return status
        case "unavailable_es": return LocaleService.isEnglish ? nil : status
        default: return nil
        }
    }

    /// Rótulo de un estado de TV sin emisión, con los textos del `TVBadge` de
    /// carretera; nil en el resto y con `unavailable_es` en inglés.
    static func tvStatusLabel(_ status: String?) -> String? {
        switch sectionTVStatus(status) {
        case "pending": return t("Sin confirmar", "Unconfirmed")
        case "none": return t("Sin TV", "No TV")
        case "unavailable_es": return "No TV España"
        default: return nil
        }
    }
    // MARK: - Badges de la tarjeta de Agenda

    /// Emisión del badge de TV de la tarjeta de Agenda, espejo de
    /// `cxAgendaBroadcast` (`js/cx/presentation.js`). Cuenta solo las
    /// emisiones de la región del usuario con URL válida que se aplican a las
    /// categorías del día: la hora de la primera y si ya ha empezado, mientras
    /// quede alguna categoría del día sin resultados, sin cancelar y antes de
    /// su conclusión estimada; después, nil. El estado de TV lo aplica
    /// `agendaTV`.
    static func agendaBroadcast(race: CxRace, date: String, allowedGroups: Set<String>, at now: Date = Date()) -> CxAgendaBroadcast? {
        let categories = CyclocrossLogic.categories(on: date, race: race)
        guard !race.isCancelled, !categories.isEmpty else { return nil }
        let tv = agendaRows(race, categories: categories, allowedGroups: allowedGroups) { agendaLive(race, $0, at: now) }
        guard !tv.isEmpty else { return nil }
        func start(_ row: CxBroadcast) -> Date { CyclocrossLogic.instant(row.startTimeUtc) ?? .distantFuture }
        /// La que antes empieza; a igualdad, la primera por orden.
        func earliest(_ list: [CxBroadcast]) -> CxBroadcast? {
            list.reduce(nil) { best, row in best.map { start(row) < start($0) ? row : $0 } ?? row }
        }
        guard let first = earliest(agendaRows(race, categories: categories, allowedGroups: allowedGroups) { !$0.isCancelled }) ?? earliest(tv) else { return nil }
        // Última emisión empezada de una categoría en directo; a igualdad de
        // hora, la última por orden.
        let started = tv.filter { start($0) <= now }
        let current = started.reduce(nil) { best, row in best.map { start(row) >= start($0) ? row : $0 } ?? row } ?? earliest(tv) ?? first
        return CxAgendaBroadcast(row: current, firstStartUtc: first.startTimeUtc, live: start(first) <= now)
    }

    /// Categoría en directo en la tarjeta: sin cancelar, sin resultados
    /// publicados y antes de su conclusión estimada.
    private static func agendaLive(_ race: CxRace, _ category: CxCategory, at now: Date) -> Bool {
        !category.isCancelled && !CyclocrossLogic.publishedResultsStatuses.contains(category.resultsStatus)
            && now < CyclocrossLogic.concludedAt(race: race, category: category)
    }

    /// Emisiones con URL válida, de la región si `allowedGroups` no es nil, que
    /// se aplican a las categorías aceptadas del día, por orden de publicación
    /// y sin repetir categoría, URL, región y canal (criterio de la TV de la
    /// ficha).
    private static func agendaRows(_ race: CxRace, categories: [CxCategory], allowedGroups: Set<String>?,
                                   accept: (CxCategory) -> Bool) -> [CxBroadcast] {
        let codes = Set(categories.filter(accept).map(\.category))
        guard !codes.isEmpty else { return [] }
        var keys = Set<String>()
        return (race.broadcasts ?? [])
            .filter { row in
                link(row.url) != nil && (allowedGroups.map { RaceLogic.broadcastMatchesRegion(row.country, allowedGroups: $0) } ?? true)
            }
            .sorted { ($0.sortOrder, $0.id) < ($1.sortOrder, $1.id) }
            .filter { row in
                let code = row.category ?? ""
                guard code.isEmpty || codes.contains(code) else { return false }
                let country = row.country.flatMap { $0.isEmpty ? nil : $0 } ?? "ALL"
                return keys.insert("\(code)|\(link(row.url)?.absoluteString ?? "")|\(country)|\(row.channel ?? "")").inserted
            }
    }

    /// Badge de TV de la tarjeta de Agenda con el estado de TV de la prueba,
    /// espejo del `TVBadge` de Hoy de carretera. Solo mientras alguna
    /// categoría del día siga en directo (`agendaLive`), en una prueba no
    /// cancelada:
    /// - `pending`, `none` y `unavailable_es`: chip del estado, sin enlace
    ///   aunque haya emisiones. En inglés, `unavailable_es` no muestra badge,
    ///   como en carretera.
    /// - Emisión visible de la región (`agendaBroadcast`): hora o «En directo»
    ///   con enlace; el `TVBadge` reserva «En directo» a `confirmed_time`.
    /// - `confirmed_time` y `confirmed_notime` sin emisión aplicable a las
    ///   categorías en directo: «TV» sin enlace. Si las hay, pero todas fuera
    ///   de la región del usuario, sin badge.
    /// - Sin estado ni emisión visible, sin badge.
    static func agendaTV(race: CxRace, date: String, allowedGroups: Set<String>, at now: Date = Date()) -> CxAgendaTV? {
        let categories = CyclocrossLogic.categories(on: date, race: race)
        guard !race.isCancelled, categories.contains(where: { agendaLive(race, $0, at: now) }) else { return nil }
        switch race.tvStatus {
        case "pending", "none": return .status
        case "unavailable_es": return LocaleService.isEnglish ? nil : .status
        default: break
        }
        if let broadcast = agendaBroadcast(race: race, date: date, allowedGroups: allowedGroups, at: now) { return .broadcast(broadcast) }
        guard ["confirmed_time", "confirmed_notime"].contains(race.tvStatus ?? "") else { return nil }
        let blocked = !agendaRows(race, categories: categories, allowedGroups: nil) { agendaLive(race, $0, at: now) }.isEmpty
        return blocked ? nil : .coverage
    }

    // MARK: - Orden de la agenda

    /// Pruebas de `date` en el orden elegido, espejo de `cxSortDayRaces`
    /// (`js/cx/presentation.js`). Categoría: orden de la agenda, con las
    /// destacadas primero. Hora TV y Hora de meta: por esa hora, sin hora al
    /// final y, a igualdad, el orden canónico sin destacadas, como Hoy de
    /// carretera.
    static func agendaRaces(on date: String, races: [CxRace], featured: Set<String>, sort: CxAgendaSort, allowedGroups: Set<String>) -> [CxRace] {
        guard sort != .category else { return CyclocrossLogic.races(on: date, races: races, featured: featured) }
        let keyed = CyclocrossLogic.races(on: date, races: races).enumerated().map { index, race -> (tier: Int, time: Date, index: Int, race: CxRace) in
            if sort == .tvTime {
                let key = agendaTVKey(race: race, date: date, allowedGroups: allowedGroups)
                return (key.tier, key.time, index, race)
            }
            let finish = agendaFinish(race: race, date: date)
            return (finish == nil ? 1 : 0, finish ?? .distantFuture, index, race)
        }
        return keyed.sorted { ($0.tier, $0.time, $0.index) < ($1.tier, $1.time, $1.index) }.map { $0.race }
    }

    /// Clave del orden por TV, espejo de `tvSortTier` de carretera: 0 con
    /// emisión con hora (la primera del día); sin hora, 2 con TV `pending`
    /// aunque haya emisiones, 1 con emisión y 3 el resto (también prueba
    /// cancelada o sin categorías abiertas). Cuenta las emisiones de la región
    /// con URL válida que aplican a una categoría no cancelada del día, con
    /// independencia de la hora actual: el orden no cambia cuando el badge
    /// desaparece.
    static func agendaTVKey(race: CxRace, date: String, allowedGroups: Set<String>) -> (tier: Int, time: Date) {
        let codes = Set(CyclocrossLogic.categories(on: date, race: race).filter { !$0.isCancelled }.map(\.category))
        guard !race.isCancelled, !codes.isEmpty else { return (3, .distantFuture) }
        let rows = (race.broadcasts ?? []).filter { row in
            link(row.url) != nil && RaceLogic.broadcastMatchesRegion(row.country, allowedGroups: allowedGroups)
                && (row.category.map { $0.isEmpty || codes.contains($0) } ?? true)
        }
        if let first = rows.compactMap({ CyclocrossLogic.instant($0.startTimeUtc) }).min() { return (0, first) }
        if race.tvStatus == "pending" { return (2, .distantFuture) }
        return (rows.isEmpty ? 3 : 1, .distantFuture)
    }

    /// Fin estimado de la prueba en `date`: la llegada más tardía de sus
    /// categorías no canceladas con hora (duración reglamentaria verificada o
    /// 60 min). nil sin horas o con la prueba cancelada.
    static func agendaFinish(race: CxRace, date: String) -> Date? {
        guard !race.isCancelled else { return nil }
        return CyclocrossLogic.categories(on: date, race: race).filter { !$0.isCancelled }.compactMap { category in
            CyclocrossLogic.instant(category.startTimeUtc).map { start in
                CyclocrossLogic.timing(race: race, category: category, at: start).estimatedEnd ?? start.addingTimeInterval(60 * 60)
            }
        }.max()
    }

    /// Badge de resumen de la tarjeta: primer vídeo de YouTube de la prueba
    /// aplicable a las categorías del día (sin categoría o de una de ellas);
    /// sin ninguno, la primera emisión de la región que la ficha ya muestra
    /// como vídeo. Una prueba cancelada no lo muestra. Unos y otras, por
    /// categoría canónica, como encabeza la ficha (decisión de Dani, 2026-11-14).
    static func agendaVideo(race: CxRace, date: String, allowedGroups: Set<String>) -> CxVideo? {
        let codes = Set(CyclocrossLogic.categories(on: date, race: race).map(\.category))
        guard !race.isCancelled, !codes.isEmpty else { return nil }
        let appliesToDay = { (code: String?) in code.map { $0.isEmpty || codes.contains($0) } ?? true }
        let ownVideos = byCategory((race.videos ?? []).sorted(by: { ($0.sortOrder, $0.id) < ($1.sortOrder, $1.id) })) { $0.category }
        if let own = ownVideos.first(where: { appliesToDay($0.category) && youtubeVideoId($0.url) != nil }) { return own }
        // Estado de todas las categorías de la prueba: una emisión global
        // espera a la última, aunque sea de otro día.
        let categories = race.categories.filter { CyclocrossLogic.dateInSeason($0.dateKey ?? race.dateKey, season: race.seasonKey) }.map { category in
            CxMediaCategory(code: category.category, dateKey: category.dateKey ?? race.dateKey, start: nil,
                            cancelled: race.isCancelled || category.isCancelled,
                            hasResults: CyclocrossLogic.publishedResultsStatuses.contains(category.resultsStatus),
                            concludedAt: .distantFuture, concluded: false)
        }
        let replays = byCategory(replayVideoRows(race.broadcasts ?? [], categories: categories, allowedGroups: allowedGroups)) { $0.row.category }
        return replays.first { appliesToDay($0.row.category) }.map { fullRaceVideo($0.row, videoId: $0.videoId) }
    }
    /// Badge de dorsales de la tarjeta de Agenda, espejo de
    /// `cxAgendaStartlistCategory`: primera categoría del día con lista
    /// cargada que aún no tiene resultados ni está cancelada. Desaparece,
    /// aunque falten resultados, cuando ninguna categoría del día sigue en
    /// disputa (`agendaLive`). Solo cuenta el horario de las categorías, haya
    /// o no emisiones.
    static func agendaStartlistCategory(race: CxRace, date: String, at now: Date = Date()) -> CxCategory? {
        guard !race.isCancelled else { return nil }
        let categories = CyclocrossLogic.categories(on: date, race: race)
        guard categories.contains(where: { agendaLive(race, $0, at: now) }) else { return nil }
        return categories.first { category in
            category.startlistImportedAt != nil
                && ![.results, .cancelled].contains(categoryCardState(race: race, category: category, at: now))
        }
    }

    static func usesDarkChipText(_ hex: String) -> Bool {
        guard let rgb = Int(hex.replacingOccurrences(of: "#", with: ""), radix: 16) else { return false }
        let channels = [Double(rgb >> 16 & 255), Double(rgb >> 8 & 255), Double(rgb & 255)].map {
            let c = $0 / 255
            return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179
    }
}

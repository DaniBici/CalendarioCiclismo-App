import Foundation

/// Presentación de Equipos y Corredores: fechas, puestos, resúmenes, slugs y
/// destinos en Resultados. Espejo de las funciones de la web y de Android.
enum TeamsLogic {
    /// Orden del selector de divisiones.
    static let divisions = ["WT", "PT", "WWT", "PRW"]
    /// Nombre completo en plural de cada división (igual que la portada web).
    static func divisionPluralName(_ division: String) -> String {
        switch division {
        case "WT": return "UCI WorldTeams"
        case "PT": return "UCI ProTeams"
        case "WWT": return "UCI Women’s WorldTeams"
        case "PRW": return "UCI Women’s ProTeams"
        default: return division
        }
    }
    /// Temporada del mercado (plantillas y fichas).
    static let season = 2027
    /// Años con resultados: la temporada del mercado y la anterior.
    static var resultYears: [Int] { [season, season - 1] }

    private static var madrid: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Madrid")!
        return calendar
    }

    // MARK: - Fechas

    private static func parts(_ iso: String) -> (y: Int, m: Int, d: Int)? {
        let p = iso.prefix(10).split(separator: "-").compactMap { Int($0) }
        return p.count == 3 ? (p[0], p[1], p[2]) : nil
    }

    /// Fecha en números, día/mes («22/3»): columna estrecha.
    static func dayMonth(_ iso: String) -> String {
        guard let p = parts(iso) else { return iso }
        return "\(p.d)/\(p.m)"
    }

    /// Rango de fechas en números: «17-22/1» en el mismo mes, «22/8-13/9» si
    /// cruza de mes y «22/3» en un solo día. Con `splitCrossMonth`, el rango
    /// entre meses parte tras el guion («22/8-\n13/9») para columnas estrechas.
    static func dateRange(start: String, end: String?, splitCrossMonth: Bool = false) -> String {
        guard let s = parts(start) else { return start }
        guard let end, !end.isEmpty, let e = parts(end), (e.y, e.m, e.d) != (s.y, s.m, s.d) else {
            return "\(s.d)/\(s.m)"
        }
        if s.y == e.y && s.m == e.m {
            let single = "\(s.d)-\(e.d)/\(s.m)"
            if splitCrossMonth && single.count > 5 {
                return "\(s.d)-\n\(e.d)/\(s.m)"
            }
            return single
        }
        let separator = splitCrossMonth ? "-\n" : "-"
        return "\(s.d)/\(s.m)\(separator)\(e.d)/\(e.m)"
    }

    /// Nacimiento «7.1.1995».
    static func shortDate(_ iso: String) -> String {
        guard let p = parts(iso) else { return iso }
        return "\(p.d).\(p.m).\(p.y)"
    }

    /// Edad exacta hoy (hora de Madrid).
    static func age(_ birthDate: String, now: Date = Date()) -> Int? {
        guard let p = parts(birthDate) else { return nil }
        let today = madrid.dateComponents([.year, .month, .day], from: now)
        guard let y = today.year, let m = today.month, let d = today.day else { return nil }
        var age = y - p.y
        if (m, d) < (p.m, p.d) { age -= 1 }
        return age >= 0 ? age : nil
    }

    /// Fecha de hoy en Madrid («2026-12-20»), para separar próximas de disputadas.
    static func todayKey(now: Date = Date()) -> String {
        let c = madrid.dateComponents([.year, .month, .day], from: now)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    // MARK: - Puestos y puntos

    /// «1.º»; en equipos femeninos y corredoras, «1.ª».
    static func ordinal(_ position: Int, feminine: Bool) -> String {
        LocaleService.isEnglish ? englishOrdinal(position) : "\(position).\(feminine ? "ª" : "º")"
    }

    private static func englishOrdinal(_ n: Int) -> String {
        let suffix: String
        switch (n % 100, n % 10) {
        case (11...13, _): suffix = "th"
        case (_, 1): suffix = "st"
        case (_, 2): suffix = "nd"
        case (_, 3): suffix = "rd"
        default: suffix = "th"
        }
        return "\(n)\(suffix)"
    }

    /// Etiqueta IRM localizada (NS/ABN/FC/EXP o DNS/DNF/OTL/DSQ); vacío sin
    /// puesto ni IRM.
    static func positionText(_ position: Int?, irm: String? = nil, feminine: Bool) -> String {
        if let irm, !irm.isEmpty { return UciResultsLogic.irmLabel(irm, isEn: LocaleService.isEnglish) }
        return position.map { ordinal($0, feminine: feminine) } ?? ""
    }

    /// Puntos UCI con un decimal como mucho y coma decimal; vacío sin puntos.
    static func points(_ value: Double?) -> String {
        guard let value, value != 0 else { return "" }
        let rounded = (value * 10).rounded() / 10
        guard rounded != rounded.rounded() else { return String(Int(rounded)) }
        let text = String(format: "%.1f", rounded)
        return LocaleService.isEnglish ? text : text.replacingOccurrences(of: ".", with: ",")
    }

    /// «5 por la etapa + 20 por el liderato» cuando la etapa suma liderato.
    static func stagePointsDetail(_ row: TeamsResultSubrow) -> String? {
        guard let leader = row.ptsLider, leader > 0 else { return nil }
        let stage = points(row.ptsEtapa)
        let s = stage.isEmpty ? "0" : stage
        return LocaleService.t("\(s) por la etapa + \(points(leader)) por el liderato",
                               "\(s) for the stage + \(points(leader)) for the lead")
    }

    /// Días de competición: uno por clásica; en vueltas, uno por etapa disputada.
    static func raceDays(_ results: [TeamsRiderResult]) -> Int {
        results.reduce(0) { $0 + $1.raceDays }
    }

    /// Puntos UCI del año (general o clásica, clasificaciones y etapas con
    /// lideratos), en número entero redondeado.
    static func uciPoints(_ results: [TeamsRiderResult]) -> Int {
        Int(results.reduce(0.0) { $0 + $1.totalPoints }.rounded())
    }

    /// Partes del resumen del año: «65 días de carrera» y «2.823 puntos UCI».
    static func summary(_ results: [TeamsRiderResult]) -> (days: String, points: String) {
        let days = raceDays(results)
        let pts = grouped(uciPoints(results))
        return (
            LocaleService.t("\(days) \(days == 1 ? "día" : "días") de carrera", "\(days) race \(days == 1 ? "day" : "days")"),
            LocaleService.t("\(pts) puntos UCI", "\(pts) UCI points")
        )
    }

    /// Separador de miles con punto, como Android: 2.811, 12.345 (coma en inglés).
    static func grouped(_ value: Int) -> String {
        // A mano: el formateador del sistema en español no agrupa las cuatro cifras.
        var digits = String(abs(value))
        var groups: [String] = []
        while digits.count > 3 {
            groups.insert(String(digits.suffix(3)), at: 0)
            digits.removeLast(3)
        }
        groups.insert(digits, at: 0)
        return (value < 0 ? "-" : "") + groups.joined(separator: LocaleService.isEnglish ? "," : ".")
    }

    static func classificationName(_ kind: String) -> String {
        switch kind {
        case "points": LocaleService.t("Puntos", "Points")
        case "kom": LocaleService.t("Montaña", "Mountains")
        case "youth": LocaleService.t("Jóvenes", "Youth")
        default: kind
        }
    }

    // MARK: - Resultados por año

    enum YearsLayout: Equatable {
        /// Un solo año: «Resultados 2026» y su resumen.
        case single(Int?)
        /// Temporada recién empezada (menos de 5 días): todos los años seguidos,
        /// cada uno con su rótulo y su resumen.
        case stacked
        /// Selector de años con el resumen del elegido.
        case picker([Int])
    }

    static func yearsLayout(_ results: [TeamsRiderResult]) -> YearsLayout {
        let years = Array(Set(results.map(\.anio))).sorted(by: >)
        guard years.count > 1 else { return .single(years.first) }
        if raceDays(results.filter { $0.anio == years[0] }) < 5 { return .stacked }
        return .picker(years)
    }

    // MARK: - Destinos en Resultados

    /// Carrera y su puesto final: la general en vueltas; la clásica, sin clasificación.
    static func finalTarget(_ race: TeamsRace) -> TeamsResultsTarget {
        TeamsResultsTarget(raceId: race.raceId, stage: nil, classKind: race.isStageRace ? "gc" : nil)
    }

    /// Clasificación de una victoria: su etapa, la general o la prueba de un día.
    static func winTarget(_ win: TeamsWin) -> TeamsResultsTarget {
        guard win.kind == "stage", let stage = win.etapa else { return finalTarget(win.race) }
        return TeamsResultsTarget(raceId: win.race.raceId, stage: stage, suffix: win.sector, classKind: "stage")
    }

    /// «Etapa 4», «Prólogo» o «General»; nil en una prueba de un día.
    static func winDetail(_ win: TeamsWin) -> String? {
        switch win.kind {
        case "gc": return LocaleService.t("General", "GC")
        case "stage":
            guard let n = win.etapa else { return nil }
            let sector = win.sector ?? ""
            return n == 0 ? LocaleService.t("Prólogo", "Prologue") : LocaleService.t("Etapa \(n)\(sector)", "Stage \(n)\(sector)")
        default: return nil
        }
    }

    /// Clasificación final complementaria (points, kom, youth).
    static func classificationTarget(_ race: TeamsRace, kind: String?) -> TeamsResultsTarget {
        TeamsResultsTarget(raceId: race.raceId, stage: nil, classKind: kind)
    }

    /// Etapa (0 = prólogo) o, con `general`, la general de ese día.
    static func stageTarget(_ race: TeamsRace, stage: Int, general: Bool = false) -> TeamsResultsTarget {
        TeamsResultsTarget(raceId: race.raceId, stage: stage, classKind: general ? "gc" : "stage")
    }

    // MARK: - Corredor

    /// Iniciales para el cuadro sin foto: nombre y apellido sin partícula.
    static func initials(firstName: String, lastName: String) -> String {
        var last = lastName
        for particle in ["de la ", "van der ", "de ", "van "] where last.lowercased().hasPrefix(particle) {
            last = String(last.dropFirst(particle.count))
            break
        }
        return (String(firstName.prefix(1)) + String(last.prefix(1))).uppercased()
    }

    /// Orden de la plantilla: ciclo de tres estados
    /// (Alfabético → Ránking UCI → Edad → Alfabético).
    enum RosterOrder: Equatable {
        case alphabetical
        case rank
        case age

        var next: RosterOrder {
            switch self {
            case .alphabetical: .rank
            case .rank: .age
            case .age: .alphabetical
            }
        }
    }

    /// Ordena la plantilla según `order`. `riders` llega en orden A-Z por apellido.
    static func sortedRoster(_ riders: [TeamsRider], by order: RosterOrder) -> [TeamsRider] {
        switch order {
        case .alphabetical:
            return riders
        case .rank:
            return rankedRoster(riders)
        case .age:
            // Más veterano primero (fecha de nacimiento anterior); sin fecha, detrás.
            return riders.enumerated().sorted { a, b in
                switch (a.element.nacimiento, b.element.nacimiento) {
                case let (x?, y?) where x != y: return x < y
                case (.some, nil): return true
                case (nil, .some): return false
                default: return a.offset < b.offset
                }
            }.map(\.element)
        }
    }

    /// Plantilla por ránking UCI individual, el mejor primero; los que no
    /// tienen puesto, detrás y en el orden A-Z de la plantilla.
    static func rankedRoster(_ riders: [TeamsRider]) -> [TeamsRider] {
        riders.enumerated().sorted { a, b in
            switch (a.element.uciRank, b.element.uciRank) {
            case let (x?, y?): return x != y ? x < y : a.offset < b.offset
            case (.some, nil): return true
            case (nil, .some): return false
            case (nil, nil): return a.offset < b.offset
            }
        }.map(\.element)
    }

    /// «1,77 m», para unir con `MetaSeparator` o mostrar en fila de escritorio.
    static func height(_ value: Double?) -> String? {
        value.map {
            let text = String(format: "%.2f m", $0 / 100)
            return LocaleService.isEnglish ? text : text.replacingOccurrences(of: ".", with: ",")
        }
    }

    /// «61 kg», para unir con `MetaSeparator` o mostrar en fila de escritorio.
    static func weight(_ value: Double?) -> String? {
        value.map { "\(Int($0.rounded())) kg" }
    }

    /// «1,77 m» y «61 kg», para unir con `MetaSeparator`; nil sin ninguno.
    static func body(height: Double?, weight: Double?) -> [String]? {
        let parts = [Self.height(height), Self.weight(weight)].compactMap { $0 }
        return parts.isEmpty ? nil : parts
    }

    /// Tipo de contrarreloj de la lectura a los tipos de la app (color y
    /// rótulo de `StageTypeText`): CRI, CRE o Cronoescalada.
    static func chronoType(_ value: String?) -> (primary: String, secondary: String?)? {
        switch value {
        case "itt": ("itt", nil)
        case "ttt": ("ttt", nil)
        case "chrono_climb": ("itt", "chrono_climb")
        default: nil
        }
    }

    // MARK: - Equipo

    static func countryName(_ code: String?) -> String? {
        guard let code, !code.isEmpty else { return nil }
        let locale = Locale(identifier: LocaleService.isEnglish ? "en" : "es")
        return locale.localizedString(forRegionCode: code.uppercased()) ?? code.uppercased()
    }

    /// Nacido en otro país que el de su nacionalidad (la bandera del nombre).
    static func bornAbroad(nationality: String?, birthCountry: String?) -> Bool {
        guard let birthCountry, !birthCountry.isEmpty else { return false }
        return birthCountry.lowercased() != nationality?.lowercased()
    }

    /// Lectura de VoiceOver: «Fecha de nacimiento: 5 de agosto de 1998, 28 años».
    static func birthSpoken(_ iso: String, age: Int?) -> String {
        var text = LocaleService.t("Fecha de nacimiento", "Date of birth") + ": "
        if let p = parts(iso), let date = madrid.date(from: DateComponents(year: p.y, month: p.m, day: p.d)) {
            let formatter = DateFormatter()
            formatter.locale = Locale(identifier: LocaleService.isEnglish ? "en" : "es")
            formatter.timeZone = madrid.timeZone
            formatter.dateStyle = .long
            text += formatter.string(from: date)
        } else {
            text += iso
        }
        if let age { text += ", " + LocaleService.t("\(age) años", "age \(age)") }
        return text
    }

    /// Lectura de VoiceOver: «Lugar de nacimiento: Kapellen, Bélgica».
    static func placeSpoken(_ city: String, country: String?) -> String {
        let name = countryName(country).map { ", \($0)" } ?? ""
        return LocaleService.t("Lugar de nacimiento", "Place of birth") + ": " + city + name
    }

    // MARK: - Slugs y nombres

    /// Slug del nombre de equipo, como `teamSlug` de `js/fichajes-html.js`.
    static func teamSlug(_ name: String) -> String {
        // NFD sin las marcas U+0300–U+036F y en minúsculas, como la web.
        let decomposed = name.decomposedStringWithCanonicalMapping.unicodeScalars
            .filter { !(0x300...0x36F).contains($0.value) }
        let folded = String(String.UnicodeScalarView(decomposed)).lowercased()
        var out = ""
        var pendingDash = false
        for scalar in folded.unicodeScalars {
            if ("a"..."z").contains(scalar) || ("0"..."9").contains(scalar) {
                if pendingDash, !out.isEmpty { out.append("-") }
                pendingDash = false
                out.unicodeScalars.append(scalar)
            } else {
                pendingDash = true
            }
        }
        return out.isEmpty ? "equipo" : out
    }

    /// Slugs base por equipo (`teamSlugMaps` de `js/equipos-alcance.js`):
    /// el masculino conserva el slug corto; el femenino con mismo nombre que un
    /// masculino añade `-we`, y un resto de colisión añade `-N`.
    static func teamSlugs(_ teams: [TeamsTeam]) -> [String: String] {
        let genderOfDivision = ["WT": "male", "PT": "male", "WWT": "female", "PRW": "female"]
        var basesWithMale = Set<String>()
        for team in teams {
            let gender = team.gender ?? genderOfDivision[team.div]
            if gender == "male" { basesWithMale.insert(teamSlug(team.nombre)) }
        }
        var used = Set<String>()
        var out: [String: String] = [:]
        for team in teams {
            let base = teamSlug(team.nombre)
            let gender = team.gender ?? genderOfDivision[team.div]
            let slug = (gender == "female" && basesWithMale.contains(base)) ? "\(base)-we" : base
            var candidate = slug
            var n = 1
            while used.contains(candidate) { n += 1; candidate = "\(slug)-\(n)" }
            used.insert(candidate)
            out[team.id] = candidate
        }
        return out
    }

    /// Variantes de un slug web de equipo para enlaces universales: tal cual,
    /// sin sufijo de temporada (`-2027`) y sin el antiguo sufijo `-me`.
    static func teamSlugCandidates(_ raw: String) -> [String] {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !trimmed.isEmpty else { return [] }
        var candidates = [trimmed]
        let withoutYear = trimmed.replacingOccurrences(of: #"-\d{4}$"#, with: "", options: .regularExpression)
        if withoutYear != trimmed { candidates.append(withoutYear) }
        for base in candidates where base.hasSuffix("-me") {
            let clean = String(base.dropLast(3))
            if !clean.isEmpty, !candidates.contains(clean) { candidates.append(clean) }
        }
        return candidates
    }

    /// Clave de un nombre para casarlo sin tildes, mayúsculas ni orden de
    /// palabras («POGAČAR Tadej» = «Tadej Pogačar»).
    static func nameKey(_ name: String) -> String {
        let folded = name.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
        let words = folded.split { !$0.isLetter && !$0.isNumber }.map(String.init)
        return words.sorted().joined(separator: " ")
    }
}

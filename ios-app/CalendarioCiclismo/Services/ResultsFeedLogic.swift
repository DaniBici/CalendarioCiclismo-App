import Foundation

/// Lógica pura del feed "Últimos resultados" (pestaña Resultados, apps 3.1).
/// Espejo 1:1 de `js/resultados-feed.js` (`fetchEntries` + `cmpEntries`) y de
/// `util/ResultsFeedLogic.kt` (Android). Sin dependencias de SwiftUI ni de red:
/// todo es testeable con XCTest (ver `ResultsFeedLogicTests`).
///
/// Reglas de las filas (espec Dani 2026-06-11):
///  · Etapas de vueltas y pruebas de un día (estas SIN etiqueta) + las
///    GENERALES FINALES de las vueltas, pegadas a su carrera y POR DELANTE
///    de la etapa correspondiente.
///  · Dentro de cada día, el MISMO orden canónico que las cards de Hoy
///    (grandes vueltas → nivel pro → género → categoría UCI → hora → nombre).
///  · stageDate puede venir NULL (volcados PDF, migración 090) → la fecha se
///    resuelve por raceDayId→race_days.dateKey o por las fechas de la carrera.
///  · El feed solo contiene clasificaciones propias.

/// Tipo de entrada del feed. El feed público solo admite clasificaciones propias.
enum FeedEntryKind: String {
    case inhouse
}

/// Nombre de un ganador o líder del feed con el equipo con el que corre la
/// carrera (solo corredores; nil si no se conoce o es ambiguo).
struct FeedWinnerName: Hashable {
    let name: String
    var team: String?
    /// Ficha del corredor y de su equipo en la carrera (o del equipo ganador en
    /// la clasificación por equipos). Espejo de `FeedWinnerName` en Android.
    var riderId: String? = nil
    var teamId: String? = nil
}

struct FeedComplementaryClassification: Hashable, Identifiable {
    let stageRef: String
    let classKind: String
    let labelEs: String
    let labelEn: String
    let colorHex: String?
    let winner: String
    /// Líderes con su equipo en la carrera, cuando la capa de datos los
    /// resuelve (espejo de `c.winners` en `js/resultados-feed-html.js`). Vacío:
    /// se pinta `winner`.
    var leaders: [FeedWinnerName] = []

    var id: String { stageRef }
    var localizedLabel: String { LocaleService.shouldShowEnglishContent ? labelEn : labelEs }
}

/// Una fila del feed. Nombres espejo de la versión Android (`FeedEntry` en
/// `util/ResultsFeedLogic.kt`): kind/isGcFinal/date/race/stageNumber/rd/
/// stageRefId/winner (+ subOrder/sortTime, internos de la ordenación).
struct FeedEntry: Identifiable, Hashable {
    /// Clave de deduplicación (espejo de `_k` en la web). También sirve de id
    /// estable para SwiftUI (única en todo el feed por construcción).
    let key: String
    let kind: FeedEntryKind
    /// True solo en la entrada propia de la general final de una vuelta
    /// (las pruebas de un día NO la llevan, como en la web).
    var isGcFinal: Bool = false
    /// Fecha YYYY-MM-DD ya resuelta (stageDate → jornada → fechas de carrera).
    let date: String
    let race: Race
    /// nil = general final / prueba de un día (sin etiqueta de etapa).
    let stageNumber: Int?
    /// Sufijo de doble sector (A/B); vacío en jornadas ordinarias.
    let stageSuffix: String
    /// 0 = general final (POR DELANTE de la etapa de su carrera), 1 = resto.
    let subOrder: Int
    /// Jornada asociada (recorrido/km/tipos/hora). nil en las generales finales.
    let rd: RaceDay?
    /// id de `race_uci_stages` — para resolver el ganador canónico (capa de datos).
    var stageRefId: String?
    /// Ganador (crudo de la fuente; la capa de datos lo refina a nombre canónico).
    var winner: String = ""
    /// Equipo del ganador en la carrera (solo corredores; en CRE el ganador ya
    /// es el equipo). Espejo de `winnerTeam` en `js/services/result-feed-context.js`.
    var winnerTeam: String?
    /// Empate en la primera plaza (`ex_aequo` o `photo_finish`): `winner` lleva
    /// los dos nombres unidos por « / ». Espejo de `winnerTie` en la web.
    var winnerTie: String?
    /// Hora de salida POR CARRERA-DÍA, precomputada (espejo de `_sortTime`).
    /// ⚠️ Sin ella el comparador no es transitivo: una general (sin rd)
    /// compararía 999999 contra la hora real de otras carreras y rompería la
    /// adyacencia con su etapa (vueltas que acaban el mismo día se entrelazan).
    var sortTime: Double = 999999
    /// Bookkeeping interno de pruebas de un día: ¿la entrada ya viene de la
    /// 'gc' FINAL? (espejo de `_finalGc`; permite que la fila `stage` previa
    /// sea sustituida por la final cuando llega).
    var oneDayFinalGc: Bool = false
    /// Solo las entradas seleccionadas por `featured_races_for_dates` amplían la tarjeta.
    var isFeatured: Bool = false
    var complementary: [FeedComplementaryClassification] = []

    var id: String { key }
}

enum ResultsFeedLogic {

    /// Destino codificado de un enlace inline dentro del texto de líderes.
    enum InlineTeamsTarget: Equatable {
        case rider(String)
        case team(String)
    }

    static let inlineLinkScheme = "cc-teams-link"

    /// URL interna para enlazar un corredor o un equipo dentro de `Text(AttributedString)`.
    static func inlineTeamsURL(_ target: InlineTeamsTarget) -> URL? {
        var components = URLComponents()
        components.scheme = inlineLinkScheme
        switch target {
        case .rider(let id):
            guard !id.isEmpty else { return nil }
            components.host = "rider"
            components.queryItems = [URLQueryItem(name: "id", value: id)]
        case .team(let id):
            guard !id.isEmpty else { return nil }
            components.host = "team"
            components.queryItems = [URLQueryItem(name: "id", value: id)]
        }
        return components.url
    }

    /// Decodifica una URL creada por `inlineTeamsURL`.
    static func inlineTeamsTarget(from url: URL) -> InlineTeamsTarget? {
        guard url.scheme == inlineLinkScheme,
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let id = components.queryItems?.first(where: { $0.name == "id" })?.value,
              !id.isEmpty else { return nil }
        switch components.host {
        case "rider": return .rider(id)
        case "team": return .team(id)
        default: return nil
        }
    }

    /// Tamaño de la ventana del feed (días) — espejo de `WINDOW_DAYS`.
    static let windowDays = 14
    /// Días con resultados que siempre se ven, con o sin filtros: si la ventana
    /// deja menos, se amplía hacia atrás (tope: seasonStart). Espejo de
    /// `RESULTS_MIN_DAYS` (web) y de `ResultsFeedLogic.MIN_DAYS` (Android).
    static let minDays = 15
    /// Inicio de lo que se muestra: `fromKey` o, si hasta él hay menos de
    /// `minDays` días en `dates` (las entradas que pasan los filtros), el día
    /// número `minDays` más reciente.
    static func startKey(dates: [String], fromKey: String) -> String {
        let days = Array(Set(dates)).sorted(by: >)
        guard !days.isEmpty else { return fromKey }
        let nth = days[min(minDays, days.count) - 1]
        return nth < fromKey ? nth : fromKey
    }
    /// Tope de "Cargar más" — espejo de `SEASON_START`.
    static let seasonStart = "2026-01-01"

    // MARK: - Helpers de fechas de la ventana

    /// dateKey desplazado n días (espejo de `addDays` en la web).
    static func addDays(_ dateKey: String, _ n: Int) -> String {
        DateFormatting.dayOffset(from: dateKey, by: n) ?? dateKey
    }

    /// Inicio de la ventana inicial: último día con resultados − (windowDays −
    /// 1), nunca antes del arranque de temporada. Sin ese día (aún sin
    /// consultar), se cuenta desde hoy. Contar desde el último día con
    /// resultados evita una lista vacía en un periodo sin carreras.
    static func initialFromKey(anchorKey: String = DateFormatting.todayKey()) -> String {
        let from = addDays(anchorKey, -(windowDays - 1))
        return from < seasonStart ? seasonStart : from
    }

    /// Siguiente inicio de ventana al pulsar "Cargar más" (clava en seasonStart).
    static func extendedFromKey(_ fromKey: String) -> String {
        let next = addDays(fromKey, -windowDays)
        return next < seasonStart ? seasonStart : next
    }

    // MARK: - Ganador

    /// La UCI publica las etapas canceladas con una pseudo-fila "Cancelled Race"
    /// como ganadora (pseudo-ficha race-cancelled del catálogo) → sin trofeo.
    static func cleanWinner(_ name: String?) -> String {
        guard let name, !name.isEmpty else { return "" }
        if name.range(of: "cancel", options: .caseInsensitive) != nil { return "" }
        return name
    }

    // MARK: - Construcción de entradas

    /// Clave (carrera × etapa); nil = clasificación final (espejo de `key()`).
    static func stageEntryKey(raceId: String, stageNumber: Int?, stageSuffix: String = "") -> String {
        "\(raceId)#\(stageNumber.map(String.init) ?? "final")\(stageSuffix)"
    }

    /// Construye las entradas del feed a partir de los datos crudos, resuelve
    /// fechas, aplica el filtro de ventana, precomputa la hora por carrera-día
    /// y devuelve la lista YA ORDENADA (cronología inversa + orden canónico).
    /// Espejo de `fetchEntries` en la web sin la capa de red (el ganador
    /// canónico lo refina después la capa de datos).
    ///
    static func buildEntries(
        stages: [RaceUciStage],
        raceDays: [RaceDay],
        races: [Race],
        fromKey: String,
        toKey: String
    ) -> [FeedEntry] {
        // El feed recibe jornadas sin el campo transitorio stageSuffix. Se anotan
        // sobre copias para distinguir 1A/1B sin mutar los modelos del llamador.
        var days = raceDays
        RaceLogic.annotateDoubleSectors(&days)

        let rdById = Dictionary(uniqueKeysWithValues: days.map { ($0.id, $0) })
        // Jornadas por carrera, preservando el orden de llegada (el fallback de
        // las pruebas de un día toma la primera, como la web).
        var rdsByRace: [String: [RaceDay]] = [:]
        for rd in days {
            guard let raceId = rd.raceId else { continue }
            rdsByRace[raceId, default: []].append(rd)
        }
        // Jornada por (raceId, stageNumber): fallback cuando la clasificación
        // in-house NO trae `raceDayId` (el volcado precedió a la creación de la
        // jornada → race_uci_stages.raceDayId NULL; documentado en el runbook de saneo).
        // Sin él, la bandera/ruta de la etapa caen al país de la CARRERA e
        // ignoran el override por jornada (p. ej. Giro della Valle d'Aosta et1,
        // disputada en Francia, con race_days.countryCode = 'FR').
        // ⚠️ Un doble sector (3A/3B) comparte stageNumber → aquí ganaría uno
        //    arbitrario; no importa: ambos sectores son mismo día y país, y esta
        //    rama solo actúa si falta raceDayId (el camino normal los separa).
        var rdByRaceStage: [String: RaceDay] = [:]
        for rd in days {
            guard let raceId = rd.raceId, let sn = rd.stageNumber else { continue }
            let k = "\(raceId)#\(sn)"
            if rdByRaceStage[k] == nil { rdByRaceStage[k] = rd }
        }
        let raceById = Dictionary(uniqueKeysWithValues: races.map { ($0.id, $0) })

        // ── Entradas in-house ──────────────────────────────────────────
        var entries: [FeedEntry] = []
        var seen = Set<String>()
        var indexByKey: [String: Int] = [:]

        // Jornada de una clasificación: por raceDayId → por (raceId,stageNumber)
        // si el volcado no trajo raceDayId → la única/primera jornada de la
        // carrera (un día). Fuente única para `entryRd` y `entryDate`.
        func rdFor(_ s: RaceUciStage, _ race: Race) -> RaceDay? {
            if let rdId = s.raceDayId, let rd = rdById[rdId] { return rd }
            if let sn = s.stageNumber, let rd = rdByRaceStage["\(s.raceId)#\(sn)"] { return rd }
            return race.raceFormat == "one_day" ? rdsByRace[race.id]?.first : nil
        }
        // Fecha real de una clasificación: stageDate → jornada → fechas de carrera.
        func entryDate(_ s: RaceUciStage, _ race: Race) -> String? {
            if let d = s.stageDate { return d }
            if let rd = rdFor(s, race) { return rd.dateKey }
            return race.raceFormat == "one_day" ? race.startDate : race.endDate
        }
        // Jornada de una clasificación (recorrido/km/tipos/hora/país).
        func entryRd(_ s: RaceUciStage, _ race: Race) -> RaceDay? {
            rdFor(s, race)
        }

        for s in stages {
            guard let race = raceById[s.raceId] else { continue }
            guard let date = entryDate(s, race), date >= fromKey, date <= toKey else { continue }
            let isOneDay = race.raceFormat == "one_day"
            let isFinalGc = s.classKind == "gc" && (s.isFinalClassification || s.stageNumber == nil)

            if isOneDay {
                // Una sola entrada por prueba de un día: final 'gc' preferida.
                let k = "\(s.raceId)#oneday"
                if seen.contains(k) {
                    if isFinalGc, let idx = indexByKey[k], !entries[idx].oneDayFinalGc {
                        let w = cleanWinner(s.winnerName)
                        if !w.isEmpty { entries[idx].winner = w }
                        entries[idx].oneDayFinalGc = true
                        entries[idx].stageRefId = s.id
                    }
                    continue
                }
                // 'gc' no-final de un día (GC del día) se ignora.
                if s.classKind == "gc" && !isFinalGc { continue }
                seen.insert(k)
                indexByKey[k] = entries.count
                entries.append(FeedEntry(
                    key: k, kind: .inhouse, date: date, race: race,
                    stageNumber: nil, stageSuffix: "", subOrder: 1, rd: entryRd(s, race),
                    stageRefId: s.id, winner: cleanWinner(s.winnerName),
                    oneDayFinalGc: isFinalGc
                ))
            } else if isFinalGc {
                // General final de una vuelta: entrada propia, POR DELANTE de la
                // etapa de su carrera (subOrder 0 < 1; cmpEntries la pega a su carrera).
                let k = "\(s.raceId)#gcfinal"
                guard !seen.contains(k) else { continue }
                seen.insert(k)
                entries.append(FeedEntry(
                    key: k, kind: .inhouse, isGcFinal: true, date: date, race: race,
                    stageNumber: nil, stageSuffix: "", subOrder: 0, rd: nil,
                    stageRefId: s.id, winner: cleanWinner(s.winnerName)
                ))
            } else if s.classKind == "stage", let sn = s.stageNumber {
                let rd = entryRd(s, race)
                let suffix = rd?.stageSuffix ?? ""
                let k = stageEntryKey(raceId: s.raceId, stageNumber: sn, stageSuffix: suffix)
                guard !seen.contains(k) else { continue }
                seen.insert(k)
                entries.append(FeedEntry(
                    key: k, kind: .inhouse, date: date, race: race,
                    stageNumber: sn, stageSuffix: suffix, subOrder: 1, rd: rd,
                    stageRefId: s.id, winner: cleanWinner(s.winnerName)
                ))
            }
            // gc por etapa de una vuelta (GC del día) → NO es entrada.
        }

        assignSortTimes(&entries)
        return sortedEntries(entries)
    }

    /// Hora de salida POR CARRERA-DÍA (mínimo `neutralStartTimeUtc` de las
    /// jornadas de esa carrera ese día), asignada a TODAS sus entradas —
    /// consistente entre la general final y la etapa de la misma carrera
    /// (ver el aviso de transitividad en `FeedEntry.sortTime`).
    static func assignSortTimes(_ entries: inout [FeedEntry]) {
        var timeByRaceDay: [String: Double] = [:]
        for e in entries {
            guard let ts = e.rd?.neutralStartTimeUtc,
                  let t = DateFormatting.timestampToSeconds(ts) else { continue }
            let k = "\(e.date)#\(e.race.id)"
            if let prev = timeByRaceDay[k], prev <= t { continue }
            timeByRaceDay[k] = t
        }
        for i in entries.indices {
            entries[i].sortTime = timeByRaceDay["\(entries[i].date)#\(entries[i].race.id)"] ?? 999999
        }
    }

    /// Cronología inversa; dentro del día, orden canónico de carreras (las
    /// generales finales pegadas a su carrera y por delante).
    static func sortedEntries(_ entries: [FeedEntry]) -> [FeedEntry] {
        entries.sorted { a, b in
            if a.date != b.date { return a.date > b.date }
            return compareEntries(a, b) < 0
        }
    }

    /// Como en Hoy, las carreras destacadas del día (`featured_races_for_dates`,
    /// claves `fecha#raceId`) abren ese día con todas sus entradas juntas; el
    /// resto conserva el orden canónico. Espejo de `featuredRank` en
    /// `js/resultados-feed.js`.
    static func featuredFirst(_ entries: [FeedEntry], selected: Set<String>) -> [FeedEntry] {
        guard !selected.isEmpty else { return entries }
        let rank = { (e: FeedEntry) in selected.contains("\(e.date)#\(e.race.id)") ? 0 : 1 }
        return entries.enumerated().sorted { a, b in
            if a.element.date != b.element.date { return a.element.date > b.element.date }
            let ra = rank(a.element), rb = rank(b.element)
            return ra != rb ? ra < rb : a.offset < b.offset
        }.map(\.element)
    }

    // MARK: - Orden canónico dentro del día

    /// Orden canónico de carreras dentro del día (espejo de `cmpEntries` en
    /// `js/resultados-feed.js`): Campeonatos Nacionales → gran vuelta →
    /// `categoryRank` → sexo → hora → nombre. Misma carrera → la general final SIEMPRE por
    /// delante de su etapa. El desempate horario usa la hora POR CARRERA-DÍA
    /// (`sortTime`, precomputada), nunca el rd de la entrada.
    /// Devuelve <0 si `a` va antes, >0 si va después, 0 si empatan.
    static func compareEntries(_ a: FeedEntry, _ b: FeedEntry) -> Int {
        if a.race.id == b.race.id {
            let sub = a.subOrder - b.subOrder
            if sub != 0 { return sub }
            let stageA = a.stageNumber ?? Int.max
            let stageB = b.stageNumber ?? Int.max
            if stageA != stageB { return stageA < stageB ? -1 : 1 }
            switch a.stageSuffix.compare(b.stageSuffix) {
            case .orderedAscending: return -1
            case .orderedDescending: return 1
            case .orderedSame: return 0
            }
        }
        let rA = a.race, rB = b.race

        // Dos Campeonatos Nacionales: orden interno por país → línea/CRI → categoría
        // (espejo de `cmpEntries` en resultados-feed.js). El rd da el primaryType para
        // el slot; las CN son siempre de un día, así que su rd no es nil (la general
        // final, única entrada sin rd, nunca es CN). Si faltara, se cae al genérico.
        if let rdA = a.rd, let rdB = b.rd,
           let cn = ChampionshipsConfig.compare(rA, rdA, rB, rdB), cn != 0 {
            return cn
        }

        let gt = RaceLogic.grandTourRank(rA) - RaceLogic.grandTourRank(rB)
        if gt != 0 { return gt }

        let catA = RaceLogic.raceCategoryRank(rA)
        let catB = RaceLogic.raceCategoryRank(rB)
        if catA != catB { return catA < catB ? -1 : 1 }

        let gen = RaceLogic.genderRank(rA.gender) - RaceLogic.genderRank(rB.gender)
        if gen != 0 { return gen }

        if a.sortTime != b.sortTime { return a.sortTime < b.sortTime ? -1 : 1 }

        switch rA.name.compare(rB.name) {
        case .orderedAscending: return -1
        case .orderedDescending: return 1
        case .orderedSame: return 0
        }
    }
}

// MARK: - Pestañas de Resultados

/// Pestañas de la sección Resultados.
enum ResultsFeedTab: String, Identifiable {
    case cyclocross, road, wins, ranking
    var id: String { rawValue }
}

/// Pestañas visibles, en orden, y la seleccionada al abrir.
struct ResultsFeedTabLayout: Equatable {
    let tabs: [ResultsFeedTab]
    let initial: ResultsFeedTab
    /// Con la pestaña Ciclocross, la de carretera se rotula «Carretera».
    var includesCyclocross: Bool { tabs.contains(.cyclocross) }
}

/// Regla de pestañas de Resultados por fecha (`RoadTodayAvailability`).
/// Espejo de la web y de Android.
///  · Periodo de Ciclocross (del día siguiente a la Chrono des Nations al
///    domingo anterior al primer lunes del año): Ciclocross, Carretera,
///    Victorias y Ránking UCI, con Ciclocross por defecto.
///  · Hasta el primer lunes de marzo y desde el tercer lunes de agosto:
///    Carretera, Ciclocross, Victorias y Ránking UCI, con Carretera por defecto.
///  · Entre esas fechas: Últimos resultados, Victorias y Ránking UCI.
enum ResultsFeedTabs {
    static func layout(today: String = DateFormatting.todayKey()) -> ResultsFeedTabLayout {
        if !RoadTodayAvailability.isVisible(today: today) {
            return ResultsFeedTabLayout(tabs: [.cyclocross, .road, .wins, .ranking], initial: .cyclocross)
        }
        if RoadTodayAvailability.isCyclocrossAvailable(today: today) {
            return ResultsFeedTabLayout(tabs: [.road, .cyclocross, .wins, .ranking], initial: .road)
        }
        return ResultsFeedTabLayout(tabs: [.road, .wins, .ranking], initial: .road)
    }
}

// MARK: - Resultados de ciclocross

/// Ganador o ganadora de una categoría CX.
struct CxResultsFeedWinner: Equatable {
    let category: String
    let winner: String
    /// Equipo del ganador (fila rank 1 de cx_results), si consta.
    var team: String? = nil
    /// Empate en la primera plaza de la categoría (`ex_aequo` o `photo_finish`).
    var tie: String? = nil
}

/// Prueba CX en un día del feed, con las categorías de ese día que ya
/// tienen ganador publicado (orden ME, WE, MU, WU, MJ, WJ).
struct CxResultsFeedEntry: Identifiable {
    let date: String
    let race: CxRace
    let winners: [CxResultsFeedWinner]
    var id: String { date + ":" + race.id }
    /// Ancla de la ficha: resultados de la primera categoría con ganador.
    var resultsAnchor: String? { winners.first.map { "resultados-" + $0.category } }
}

struct CxResultsFeedDay: Identifiable {
    let date: String
    let entries: [CxResultsFeedEntry]
    var id: String { date }
}

enum CxResultsFeedLogic {
    /// Días con resultados de la temporada `season`, en cronología inversa.
    /// Una prueba con categorías en días distintos aparece en cada día con
    /// las categorías de ese día; dentro del día rige el orden de la agenda
    /// CX. Solo cuentan las categorías con resultados (oficiales o
    /// provisionales) y ganador; las pruebas canceladas o ocultas por idioma
    /// no figuran. Las destacadas (`featured`) encabezan su día.
    static func days(races: [CxRace], season: String, featured: Set<String> = []) -> [CxResultsFeedDay] {
        var racesByDate: [String: [CxRace]] = [:]
        var winnersByEntry: [String: [CxResultsFeedWinner]] = [:]
        var seen = Set<String>()
        for race in races where race.seasonKey == season && CyclocrossPresentation.listedInAgenda(race) {
            guard seen.insert(race.id).inserted else { continue }
            for date in CyclocrossLogic.dates(race) {
                let winners = CyclocrossLogic.categories(on: date, race: race).compactMap { category -> CxResultsFeedWinner? in
                    guard !category.isCancelled,
                          CyclocrossLogic.publishedResultsStatuses.contains(category.resultsStatus) else { return nil }
                    let name = (category.winnerName ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    let bySelection = CyclocrossPresentation.competesBySelection(race, category: category.category)
                    let team = bySelection
                        ? Team.selectionName(category.winnerCountryCode, isEnglish: LocaleService.isEnglish)
                        : category.winnerTeam
                    return name.isEmpty ? nil : CxResultsFeedWinner(category: category.category, winner: name, team: team, tie: category.winnerTie)
                }
                guard !winners.isEmpty else { continue }
                racesByDate[date, default: []].append(race)
                winnersByEntry[date + ":" + race.id] = winners
            }
        }
        return racesByDate.keys.sorted(by: >).map { date in
            CxResultsFeedDay(date: date, entries: CyclocrossLogic.races(on: date, races: racesByDate[date] ?? [], featured: featured).map { race in
                CxResultsFeedEntry(date: date, race: race, winners: winnersByEntry[date + ":" + race.id] ?? [])
            })
        }
    }
}

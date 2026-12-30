import Foundation

// MARK: - Modelos ligeros para Próximas

/// Jornada publicada reducida a los campos que necesita Próximas de carretera
/// para derivar materiales (`hasProfile`, `hasRoute`, `tvStatus`) y la sede de
/// pruebas de un día. Espejo de la clave `ruta[].days` en
/// `tools/publicacion/portada.sql`.
struct UpcomingRoadDay: Codable, Sendable, Hashable, Identifiable {
    let id: String
    let raceId: String?
    let dateKey: String
    let stageNumber: Int?
    let isRestDay: Bool
    let isCancelledDay: Bool
    let tvStatus: String?
    let hasProfile: Bool
    let hasRoute: Bool
    let finishLocation: String?
    let finishLocationEn: String?
    /// Meta estimada (ISO 8601): fin de la ventana de la prueba en su última jornada.
    let estimatedFinishTimeUtc: String?
    /// Orden de salida importado (`startOrderImportedAt`).
    let hasStartOrder: Bool

    private enum CodingKeys: String, CodingKey {
        case id, raceId, dateKey, stageNumber, isRestDay, isCancelledDay
        case tvStatus, hasProfile, hasRoute, finishLocation, finishLocationEn
        case estimatedFinishTimeUtc, hasStartOrder
        case routeGpxUrl, profileNotViewable, profilePoint, startOrderImportedAt
    }

    init(
        id: String, raceId: String?, dateKey: String, stageNumber: Int?,
        isRestDay: Bool, isCancelledDay: Bool, tvStatus: String?,
        hasProfile: Bool, hasRoute: Bool, finishLocation: String?, finishLocationEn: String?,
        estimatedFinishTimeUtc: String? = nil, hasStartOrder: Bool = false
    ) {
        self.id = id
        self.raceId = raceId
        self.dateKey = dateKey
        self.stageNumber = stageNumber
        self.isRestDay = isRestDay
        self.isCancelledDay = isCancelledDay
        self.tvStatus = tvStatus
        self.hasProfile = hasProfile
        self.hasRoute = hasRoute
        self.finishLocation = finishLocation
        self.finishLocationEn = finishLocationEn
        self.estimatedFinishTimeUtc = estimatedFinishTimeUtc
        self.hasStartOrder = hasStartOrder
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        raceId = try c.decodeIfPresent(String.self, forKey: .raceId)
        dateKey = try c.decode(String.self, forKey: .dateKey)
        stageNumber = try c.decodeIfPresent(Int.self, forKey: .stageNumber)
        isRestDay = try c.decodeIfPresent(Bool.self, forKey: .isRestDay) ?? false
        isCancelledDay = try c.decodeIfPresent(Bool.self, forKey: .isCancelledDay) ?? false
        tvStatus = try c.decodeIfPresent(String.self, forKey: .tvStatus)
        finishLocation = try c.decodeIfPresent(String.self, forKey: .finishLocation)
        finishLocationEn = try c.decodeIfPresent(String.self, forKey: .finishLocationEn)
        estimatedFinishTimeUtc = try c.decodeIfPresent(String.self, forKey: .estimatedFinishTimeUtc)
        if let storedStartOrder = try c.decodeIfPresent(Bool.self, forKey: .hasStartOrder) {
            hasStartOrder = storedStartOrder
        } else {
            hasStartOrder = !(try c.decodeIfPresent(String.self, forKey: .startOrderImportedAt) ?? "").isEmpty
        }

        if let storedProfile = try c.decodeIfPresent(Bool.self, forKey: .hasProfile) {
            hasProfile = storedProfile
        } else {
            let notViewable = try c.decodeIfPresent(Bool.self, forKey: .profileNotViewable) ?? false
            let hasPoint: Bool
            if c.contains(.profilePoint) {
                hasPoint = (try? !c.decodeNil(forKey: .profilePoint)) ?? false
            } else {
                hasPoint = false
            }
            hasProfile = hasPoint && !notViewable
        }

        if let storedRoute = try c.decodeIfPresent(Bool.self, forKey: .hasRoute) {
            hasRoute = storedRoute
        } else {
            let gpx = try c.decodeIfPresent(String.self, forKey: .routeGpxUrl)
            hasRoute = gpx != nil && !(gpx?.isEmpty ?? true)
        }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id)
        try c.encodeIfPresent(raceId, forKey: .raceId)
        try c.encode(dateKey, forKey: .dateKey)
        try c.encodeIfPresent(stageNumber, forKey: .stageNumber)
        try c.encode(isRestDay, forKey: .isRestDay)
        try c.encode(isCancelledDay, forKey: .isCancelledDay)
        try c.encodeIfPresent(tvStatus, forKey: .tvStatus)
        try c.encode(hasProfile, forKey: .hasProfile)
        try c.encode(hasRoute, forKey: .hasRoute)
        try c.encodeIfPresent(finishLocation, forKey: .finishLocation)
        try c.encodeIfPresent(finishLocationEn, forKey: .finishLocationEn)
        try c.encodeIfPresent(estimatedFinishTimeUtc, forKey: .estimatedFinishTimeUtc)
        try c.encode(hasStartOrder, forKey: .hasStartOrder)
    }

    /// Construye un resumen desde un `RaceDay` ya en caché local.
    init(from day: RaceDay) {
        self.init(
            id: day.id,
            raceId: day.raceId,
            dateKey: day.dateKey,
            stageNumber: day.stageNumber,
            isRestDay: day.isRestDay,
            isCancelledDay: day.isCancelledDay,
            tvStatus: day.tvStatus,
            hasProfile: day.hasElevationProfile,
            hasRoute: day.routeGpxUrl != nil && !(day.routeGpxUrl?.isEmpty ?? true),
            finishLocation: day.finishLocation,
            finishLocationEn: day.finishLocationEn,
            estimatedFinishTimeUtc: day.estimatedFinishTimeUtc
        )
    }
}

/// Prueba o campeonato agrupado de carretera para Próximas.
/// Espejo de las filas agrupadas en `js/services/proximas-road.js`.
struct UpcomingRoadEvent: Identifiable, Sendable, Hashable {
    let id: String
    /// Carrera principal (la que abre la ficha al tocar).
    let race: Race
    let name: String
    let nameEn: String?
    let startDate: String
    let endDate: String
    let gender: String?
    let days: [UpcomingRoadDay]
    let members: [Race]
    let isGroup: Bool

    var uciCategory: String? { race.uciCategory }
    var countryCode: String? { race.countryCode }
    var logoUrl: String? { race.logoUrl }
    var hideFlag: Bool { race.hideFlag }
    var isGrandTour: Bool { race.isGrandTour }
    var raceFormat: String? { race.raceFormat }
    var startlistImportedAt: String? {
        if let direct = race.startlistImportedAt, !direct.isEmpty { return direct }
        return members.compactMap(\.startlistImportedAt).first { !$0.isEmpty }
    }
    var startlistProvisional: Bool {
        if race.startlistImportedAt != nil { return race.startlistProvisional == true }
        return members.first(where: { $0.startlistImportedAt != nil })?.startlistProvisional == true
    }

    var liveDays: [UpcomingRoadDay] {
        days.filter { !$0.isRestDay && !$0.isCancelledDay }
    }

    var isStageRace: Bool {
        raceFormat != "one_day" && !isGroup
    }

    /// Jornada única cuando la prueba es de un día (no agrupada) con 1 jornada publicada.
    var singleDay: UpcomingRoadDay? {
        let live = liveDays
        return !isStageRace && !isGroup && live.count == 1 ? live[0] : nil
    }

    @MainActor var localizedName: String {
        if LocaleService.shouldShowEnglishContent, let en = nameEn, !en.isEmpty { return en }
        return name
    }

    @MainActor var singleDayPlace: String? {
        guard let day = singleDay else { return nil }
        let value = LocaleService.isEnglish
            ? (day.finishLocationEn?.isEmpty == false ? day.finishLocationEn : day.finishLocation)
            : day.finishLocation
        return value?.isEmpty == false ? value : nil
    }
}

// MARK: - Materiales

enum UpcomingMaterialKind: String, Hashable, Sendable {
    case list, startOrder, schedule, guide, map, route, profile, tv, results, videos
}

struct UpcomingMaterial: Identifiable, Hashable, Sendable {
    var id: String { kind.rawValue }
    let kind: UpcomingMaterialKind
    let label: String
    /// En carretera: si `list` es provisional ("Inscritos") o definitiva ("Dorsales").
    let isProvisionalList: Bool
    /// En carretera: si `profile` es plural ("Perfiles").
    let isPluralProfile: Bool

    init(kind: UpcomingMaterialKind, label: String, isProvisionalList: Bool = false, isPluralProfile: Bool = false) {
        self.kind = kind
        self.label = label
        self.isProvisionalList = isProvisionalList
        self.isPluralProfile = isPluralProfile
    }
}

/// Lo que se sabe de una prueba para elegir su material de emisión.
struct UpcomingCoverage: Equatable, Sendable {
    /// Todas sus jornadas o categorías tienen clasificación o están canceladas.
    let complete: Bool
    /// Tiene al menos un vídeo.
    let hasVideos: Bool
    /// Ha pasado el fin de la ventana: la meta estimada de la última jornada
    /// (carretera) o el fin de la última categoría (ciclocross).
    let windowClosed: Bool
}

/// Material de la ranura de emisión de una prueba: «Vídeos», «TV» o ninguno.
enum UpcomingBroadcastSlot: Equatable, Sendable {
    case nothing, tv, videos
}

// MARK: - Franjas

struct UpcomingDaySection<Item: Identifiable>: Identifiable {
    var id: String { date }
    let date: String
    let cards: [Item]
    let grouped: [Item]
}

struct UpcomingLaterSection<Item> {
    let feature: [Item]
    let featureGrouped: [Item]
    let rows: [Item]
    var isEmpty: Bool { feature.isEmpty && rows.isEmpty }

    init(feature: [Item], featureGrouped: [Item] = [], rows: [Item]) {
        self.feature = feature
        self.featureGrouped = featureGrouped
        self.rows = rows
    }
}

struct UpcomingSections<Item: Identifiable> {
    let week: [UpcomingDaySection<Item>]
    /// Sin pruebas de hoy al domingo, `week` lleva la próxima cita (ciclocross y carretera).
    let weekIsNext: Bool
    let later: UpcomingLaterSection<Item>
    let recent: [Item]

    var isEmpty: Bool { week.isEmpty && later.isEmpty && recent.isEmpty }
}

// MARK: - Selección pura (espejo de js/services/proximas.js y proximas-road.js)

enum UpcomingLogic {
    static let laterDays = 60
    static let fetchAheadDays = 70
    static let recentDays = 3
    static let maxRows = 10
    static let maxRecent = 5
    static let maxChampionshipsPerDay = 5
    static let roadWeekMinCards = 4
    static let roadRecentMin = 3

    /// Limita los campeonatos de un mismo día a `maxChampionshipsPerDay` (5),
    /// manteniendo el resto de pruebas sin tope y devolviendo los campeonatos sobrantes.
    private static func capChampionships<T>(_ list: [T], isChampionship: (T) -> Bool) -> (kept: [T], overflow: [T]) {
        var kept: [T] = []
        var overflow: [T] = []
        var champs = 0
        for item in list {
            if isChampionship(item) {
                if champs < maxChampionshipsPerDay {
                    kept.append(item)
                    champs += 1
                } else {
                    overflow.append(item)
                }
            } else {
                kept.append(item)
            }
        }
        return (kept, overflow)
    }

    /// Limita a `maxChampionshipsPerDay` campeonatos por fecha de inicio en una lista plana («Más adelante»).
    private static func capRowsChampionships<T>(_ list: [T], isChampionship: (T) -> Bool, dateOf: (T) -> String) -> [T] {
        var byDate: [String: Int] = [:]
        var kept: [T] = []
        for item in list {
            if isChampionship(item) {
                let key = dateOf(item)
                let count = byDate[key] ?? 0
                if count >= maxChampionshipsPerDay { continue }
                byDate[key] = count + 1
            }
            kept.append(item)
        }
        return kept
    }

    // MARK: Fechas

    static func addDays(_ dateKey: String, _ days: Int) -> String {
        DateFormatting.dayOffset(from: dateKey, by: days) ?? dateKey
    }

    static func dayDiff(from: String, to: String) -> Int {
        guard let d1 = DateFormatting.date(from: from),
              let d2 = DateFormatting.date(from: to) else { return 0 }
        return Calendar(identifier: .gregorian).dateComponents([.day], from: d1, to: d2).day ?? 0
    }

    /// Domingo de la semana de `dateKey`: la semana va de lunes a domingo.
    static func endOfWeek(_ dateKey: String) -> String {
        guard let date = DateFormatting.date(from: dateKey) else { return dateKey }
        // `weekday`: 1 es domingo y 7, sábado. Del sábado al domingo hay 1 día y el domingo es su propio fin de semana.
        let weekday = Calendar(identifier: .gregorian).component(.weekday, from: date)
        return addDays(dateKey, (8 - weekday) % 7)
    }

    // MARK: Ciclocross

    /// Nivel de ciclocross: 0 Copa del Mundo, Mundial y Europeo; 1 C1;
    /// 2 campeonatos nacionales y otros continentales; 3 C2; 4 NAC.
    /// Espejo de `cxTier` en `js/services/proximas.js`.
    static func cxTier(_ race: CxRace) -> Int {
        let rank = CyclocrossLogic.classRank(race)
        if rank <= 2 { return 0 }
        if rank == 3 { return 1 }
        if rank == 5 || rank == 6 { return 2 }
        if rank == 4 { return 3 }
        return 4
    }

    static func cxSpan(_ race: CxRace) -> (start: String, end: String) {
        let dates = (CyclocrossLogic.dates(race) + [race.dateKey, race.endDateKey].compactMap { $0 })
            .filter { !$0.isEmpty }
            .sorted()
        let start = dates.first ?? race.dateKey
        let end = dates.last ?? race.endDateKey ?? race.dateKey
        return (start, end)
    }

    private static func cxCompare(_ a: CxRace, _ b: CxRace) -> Bool {
        let ra = CyclocrossLogic.classRank(a), rb = CyclocrossLogic.classRank(b)
        if ra != rb { return ra < rb }
        if a.raceClass == "CN" && b.raceClass == "CN" {
            let ca = ChampionshipsConfig.cxCountryIndex(a.countryCode)
            let cb = ChampionshipsConfig.cxCountryIndex(b.countryCode)
            if ca != cb { return ca < cb }
        }
        if a.dateKey != b.dateKey { return a.dateKey < b.dateKey }
        return a.name.localizedCompare(b.name) == .orderedAscending
    }

    private static func cxByDate(_ a: CxRace, _ b: CxRace) -> Bool {
        let sa = cxSpan(a).start, sb = cxSpan(b).start
        if sa != sb { return sa < sb }
        return cxCompare(a, b)
    }

    @MainActor
    static func cxGroupedLabel(_ items: [CxRace]) -> String {
        let count = items.count
        let champs = items.filter { cxIsChampionship($0) }.count
        if champs > 0 && champs == count {
            return count == 1
                ? LocaleService.t("1 campeonato más", "1 more championship")
                : LocaleService.t("\(count) campeonatos más", "\(count) more championships")
        }
        if champs > 0 {
            return count == 1
                ? LocaleService.t("1 prueba más", "1 more race")
                : LocaleService.t("\(count) pruebas más", "\(count) more races")
        }
        return count == 1
            ? LocaleService.t("1 prueba nacional más", "1 more national race")
            : LocaleService.t("\(count) pruebas nacionales más", "\(count) more national races")
    }

    @MainActor
    static func roadGroupedLabel(_ items: [UpcomingRoadEvent]) -> String {
        let count = items.count
        let champs = items.filter { roadIsChampionship($0) }.count
        if champs > 0 && champs == count {
            return count == 1
                ? LocaleService.t("1 campeonato más", "1 more championship")
                : LocaleService.t("\(count) campeonatos más", "\(count) more championships")
        }
        return count == 1
            ? LocaleService.t("1 prueba más", "1 more race")
            : LocaleService.t("\(count) pruebas más", "\(count) more races")
    }

    @MainActor
    static func proximasCx(_ rows: [CxRace], todayKey: String, filtered: Bool = false) -> UpcomingSections<CxRace> {
        let races = rows
            .filter { CyclocrossPresentation.listedInAgenda($0) }
            .map { (race: $0, span: cxSpan($0)) }
        let weekEnd = endOfWeek(todayKey)
        let laterEnd = addDays(todayKey, laterDays)
        let recentStart = addDays(todayKey, -recentDays)

        // Esta semana: en marcha en "Hoy"; varios días en su primer día.
        var byDay: [String: [CxRace]] = [:]
        for item in races {
            if item.span.end < todayKey || item.span.start > weekEnd { continue }
            let day = item.span.start < todayKey ? todayKey : item.span.start
            byDay[day, default: []].append(item.race)
        }
        var week = byDay.keys.sorted().map { date -> UpcomingDaySection<CxRace> in
            let list = (byDay[date] ?? []).sorted(by: cxCompare)
            let capped = capChampionships(list.filter { cxTier($0) < 4 }, isChampionship: cxIsChampionship)
            let promotedIds: Set<String>
            if filtered {
                let needed = max(0, 2 - capped.kept.count)
                promotedIds = Set(list.filter { cxTier($0) == 4 }.prefix(needed).map(\.id))
            } else {
                promotedIds = []
            }
            let cardIds = Set(capped.kept.map(\.id)).union(promotedIds)
            return UpcomingDaySection(
                date: date,
                cards: list.filter { cardIds.contains($0.id) },
                grouped: list.filter { !cardIds.contains($0.id) }
            )
        }

        // Más adelante: todas las categorías por fecha; destacada = primera del mayor nivel disponible (y todas las del mismo día).
        var eligible = races
            .filter { $0.span.start > weekEnd && $0.span.start <= laterEnd }
            .map(\.race)
            .sorted(by: cxByDate)
        func pickFeature(from list: [CxRace]) -> [CxRace] {
            guard let top = list.map(cxTier).min(),
                  let first = list.first(where: { cxTier($0) == top }) else { return [] }
            return list.filter { cxTier($0) == top && cxSpan($0).start == cxSpan(first).start }
        }
        var feature = pickFeature(from: eligible)
        var weekIsNext = false
        // Sin pruebas de hoy al domingo, la destacada de «Más adelante» sube a «Próxima cita» y no se repite abajo.
        if week.isEmpty && !feature.isEmpty {
            let capped = capChampionships(feature, isChampionship: cxIsChampionship)
            week = [UpcomingDaySection(date: cxSpan(feature[0]).start, cards: capped.kept, grouped: capped.overflow)]
            weekIsNext = true
            let promotedIds = Set(feature.map(\.id))
            eligible = eligible.filter { !promotedIds.contains($0.id) }
            feature = pickFeature(from: eligible)
        }
        let featureIds = Set(feature.map(\.id))
        let featureCapped = capChampionships(feature, isChampionship: cxIsChampionship)
        let laterRows = capRowsChampionships(
            eligible.filter { !featureIds.contains($0.id) },
            isChampionship: cxIsChampionship,
            dateOf: { cxSpan($0).start }
        )
        let later = UpcomingLaterSection(
            feature: featureCapped.kept,
            featureGrouped: featureCapped.overflow,
            rows: Array(laterRows.prefix(maxRows))
        )

        // Recientes: últimos 3 días, mayor nivel primero; con menos de maxRecent, se completa con las últimas terminadas
        // antes de esos días que pasen el filtro, de cualquier fecha (como Últimos resultados y Vídeos).
        var recent = races
            .filter { $0.span.end < todayKey && $0.span.end >= recentStart }
            .map(\.race)
            .sorted { a, b in
                let ta = cxTier(a), tb = cxTier(b)
                if ta != tb { return ta < tb }
                let ea = cxSpan(a).end, eb = cxSpan(b).end
                if ea != eb { return ea > eb }
                return cxCompare(a, b)
            }
        recent = Array(recent.prefix(maxRecent))
        if recent.count < maxRecent {
            let older = races
                .filter { $0.span.end < recentStart }
                .map(\.race)
                .sorted { a, b in
                    let ea = cxSpan(a).end, eb = cxSpan(b).end
                    if ea != eb { return ea > eb }
                    let ta = cxTier(a), tb = cxTier(b)
                    if ta != tb { return ta < tb }
                    return cxCompare(a, b)
                }
            recent += older.prefix(maxRecent - recent.count)
        }

        return UpcomingSections(week: week, weekIsNext: weekIsNext, later: later, recent: recent)
    }

    // MARK: Emisión o vídeos (TV / Vídeos)

    /// Ranura de emisión de una prueba, igual en Ciclocross y Carretera: «Vídeos» si
    /// está completa y tiene vídeos; ningún material si no está completa y la ventana
    /// ya cerró; en otro caso, «TV» con emisión confirmada.
    static func broadcastSlot(hasTv: Bool, coverage: UpcomingCoverage) -> UpcomingBroadcastSlot {
        if coverage.complete && coverage.hasVideos { return .videos }
        if !coverage.complete && coverage.windowClosed { return .nothing }
        return hasTv ? .tv : .nothing
    }

    @MainActor
    private static func broadcastMaterials(hasTv: Bool, coverage: UpcomingCoverage) -> [UpcomingMaterial] {
        switch broadcastSlot(hasTv: hasTv, coverage: coverage) {
        case .videos: [UpcomingMaterial(kind: .videos, label: LocaleService.t("Vídeos", "Videos"))]
        case .tv: [UpcomingMaterial(kind: .tv, label: "TV")]
        case .nothing: []
        }
    }

    /// Prueba CX completa: no cancelada, con al menos una categoría activa y todas con resultados publicados.
    static func cxIsComplete(_ race: CxRace) -> Bool {
        guard !race.isCancelled else { return false }
        let active = race.categories.filter { !$0.isCancelled }
        return !active.isEmpty && active.allSatisfy {
            CyclocrossLogic.publishedResultsStatuses.contains($0.resultsStatus)
        }
    }

    /// Fin de la última categoría del día: `startTimeUtc + durationMinutes` de la
    /// categoría no cancelada que empieza más tarde. Nil si no se conoce su hora o su duración.
    static func cxWindowEnd(_ race: CxRace) -> Date? {
        let starts: [(start: Date, minutes: Int?)] = race.categories
            .filter { !$0.isCancelled }
            .compactMap { category -> (start: Date, minutes: Int?)? in
                guard let start = CyclocrossLogic.instant(category.startTimeUtc) else { return nil }
                return (start: start, minutes: category.durationMinutes)
            }
        guard let lastStart = starts.map({ $0.start }).max() else { return nil }
        let last = starts.filter { $0.start == lastStart }
        let ends = last.compactMap { entry -> Date? in
            guard let minutes = entry.minutes, minutes > 0 else { return nil }
            return entry.start.addingTimeInterval(Double(minutes) * 60)
        }
        guard ends.count == last.count else { return nil }
        return ends.max()
    }

    static func cxCoverage(_ race: CxRace, videoRaceIds: Set<String>, now: Date) -> UpcomingCoverage {
        UpcomingCoverage(
            complete: cxIsComplete(race),
            hasVideos: videoRaceIds.contains(race.id),
            windowClosed: cxWindowEnd(race).map { now >= $0 } ?? false
        )
    }

    /// Carretera completa: todas sus jornadas en vivo tienen clasificación.
    /// En una vuelta por etapas, si aún quedan días sin publicar hasta `endDate`
    /// (`todayKey < event.endDate` y ninguna jornada publicada alcanza `endDate`),
    /// todavía no ha terminado.
    static func roadComplete(_ event: UpcomingRoadEvent, resultDayIds: Set<String>, todayKey: String) -> Bool {
        let live = event.liveDays
        guard !live.isEmpty, live.allSatisfy({ resultDayIds.contains($0.id) }) else { return false }
        guard event.isStageRace else { return true }
        return todayKey >= event.endDate || event.days.contains { $0.dateKey >= event.endDate }
    }

    private static func roadTodayLiveStages(_ event: UpcomingRoadEvent, todayKey: String) -> [UpcomingRoadDay] {
        event.liveDays.filter { $0.dateKey == todayKey }
    }

    private static func roadTodayStagesFinished(_ event: UpcomingRoadEvent, resultDayIds: Set<String>, todayKey: String) -> Bool {
        let todayLive = roadTodayLiveStages(event, todayKey: todayKey)
        return !todayLive.isEmpty && todayLive.allSatisfy { resultDayIds.contains($0.id) }
    }

    /// Carretera: completa cuando todas sus jornadas en vivo (sin descanso ni cancelación)
    /// tienen clasificación. La ventana cierra en la meta estimada de la última jornada en vivo.
    static func roadCoverage(
        _ event: UpcomingRoadEvent,
        resultDayIds: Set<String>,
        videoDayIds: Set<String>,
        todayKey: String,
        now: Date
    ) -> UpcomingCoverage {
        let live = event.liveDays
        let last = live.max { a, b in (a.dateKey, a.stageNumber ?? 0) < (b.dateKey, b.stageNumber ?? 0) }
        let finishText = last?.estimatedFinishTimeUtc
        let finish = finishText.flatMap { DateFormatting.parseISO($0) }.map { $0.addingTimeInterval(30 * 60) }
        return UpcomingCoverage(
            complete: roadComplete(event, resultDayIds: resultDayIds, todayKey: todayKey),
            hasVideos: event.days.contains { videoDayIds.contains($0.id) },
            windowClosed: finish.map { now >= $0 } ?? false
        )
    }

    /// Materiales de una prueba CX en el orden de la web: Dorsales, Horarios, Libro de ruta, Mapa, TV o Vídeos.
    /// Con todas las categorías ya resueltas, se ocultan todos salvo Vídeos (y Resultados en la tarjeta).
    @MainActor
    static func cxMaterials(_ race: CxRace, coverage: UpcomingCoverage) -> [UpcomingMaterial] {
        if coverage.complete {
            return coverage.hasVideos ? [UpcomingMaterial(kind: .videos, label: LocaleService.t("Vídeos", "Videos"))] : []
        }
        let activeCategories = race.categories.filter { !$0.isCancelled }
        let docTypes = Set((race.assets ?? []).compactMap(\.type))
        var result: [UpcomingMaterial] = []
        if activeCategories.contains(where: { $0.startlistImportedAt != nil && !($0.startlistImportedAt?.isEmpty ?? true) }) {
            result.append(UpcomingMaterial(kind: .list, label: LocaleService.t("Dorsales", "Startlist")))
        }
        if activeCategories.contains(where: { $0.startTimeUtc != nil && !($0.startTimeUtc?.isEmpty ?? true) }) {
            result.append(UpcomingMaterial(kind: .schedule, label: LocaleService.t("Horarios", "Schedule")))
        }
        if docTypes.contains("technicalGuide") {
            result.append(UpcomingMaterial(kind: .guide, label: LocaleService.t("Libro de ruta", "Technical guide")))
        }
        if docTypes.contains("map") {
            result.append(UpcomingMaterial(kind: .map, label: LocaleService.t("Mapa", "Map")))
        }
        let hasTvStatus = race.tvStatus == "confirmed_time" || race.tvStatus == "confirmed_notime"
        result += broadcastMaterials(hasTv: hasTvStatus || !(race.broadcasts ?? []).isEmpty, coverage: coverage)
        return result
    }

    /// Abreviaturas de torneos en pantalla estrecha (espejo de `TOURNAMENT_SHORT` en `js/proximas-cx.js`).
    private static let tournamentShortList: [(prefix: String, es: String, en: String)] = [
        ("uci-world-cup", "C. del Mundo", "World Cup"),
        ("x2o-trofee", "X2O", "X2O"),
        ("telenet-superprestige", "SP", "SP"),
        ("janev-cup", "Janev", "Janev"),
        ("coupe-de-france", "C. Francia", "Coupe de France"),
        ("copa-espana", "CdE", "Spanish Cup"),
        ("copa-catalana", "Copa Cat", "Copa Cat"),
        ("superprestixio", "Sp Gal", "Sp Gal"),
        ("copa-fcpa", "Copa FCPA", "Copa FCPA"),
        ("copa-comunidad-madrid", "Copa MAD", "Copa MAD"),
        ("copa-aragon", "Copa ARA", "Copa ARA"),
        ("challenge-cx-cv", "CX CV", "CX CV"),
        ("giro-regioni", "G. Regioni", "G. Regioni"),
        ("torneo-federacion-vasca", "T. ETxF", "T. ETxF"),
    ]

    @MainActor
    static func shortTournamentName(_ tournament: CxTournament) -> String? {
        let slug = tournament.slug.lowercased()
        guard let entry = tournamentShortList.first(where: { slug.hasPrefix($0.prefix) }) else { return nil }
        return LocaleService.isEnglish ? entry.en : entry.es
    }

    static func cxIsChampionship(_ race: CxRace) -> Bool {
        ["CN", "CC", "CM"].contains(race.raceClass)
    }

    static func cxEffectiveLogoUrl(_ race: CxRace) -> String? {
        if race.raceClass == "CN" { return nil }
        if let url = race.logoUrl, !url.isEmpty { return url }
        if let tUrl = race.tournament?.logoUrl, !tUrl.isEmpty { return tUrl }
        return nil
    }

    static func cxFlagIsLogo(_ race: CxRace) -> Bool {
        cxIsChampionship(race) && cxEffectiveLogoUrl(race) == nil
    }

    /// Primera categoría CX con lista de inscritos (para abrir la sección Dorsales en esa categoría).
    static func cxFirstStartlistCategory(_ race: CxRace) -> String {
        let withList = race.categories.filter { !$0.isCancelled && !($0.startlistImportedAt ?? "").isEmpty }
        if withList.contains(where: { $0.category == "ME" }) { return "ME" }
        return CyclocrossLogic.categories.first(where: { code in withList.contains { $0.category == code } }) ?? "ME"
    }

    /// Si la prueba CX tiene algo que abrir (misma regla que Hoy y los torneos).
    static func cxHasInfo(_ race: CxRace) -> Bool {
        CyclocrossLogic.raceOpen(race)
    }

    /// Etapas de una prueba por etapas en un día de «Esta semana» (misma regla que la web, services/proximas-road.js).
    enum RoadDayStages {
        /// Por orden; un doble sector lleva sufijo («3A», «3B»).
        case stages([(number: Int, suffix: String)])
        /// Ese día solo hay descanso.
        case rest
        /// Sin jornadas numeradas ese día: la tarjeta vuelve al recuento de etapas.
        case count
    }

    static func roadStagesOnDate(_ event: UpcomingRoadEvent, dateKey: String) -> RoadDayStages {
        let onDate = event.days.filter { $0.dateKey == dateKey }
        let numbers = onDate.filter { !$0.isRestDay && !$0.isCancelledDay }.compactMap(\.stageNumber)
        if numbers.isEmpty {
            return !onDate.isEmpty && onDate.allSatisfy(\.isRestDay) ? .rest : .count
        }
        let counts = Dictionary(numbers.map { ($0, 1) }, uniquingKeysWith: +)
        let letters = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        return .stages(counts.keys.sorted().flatMap { n -> [(number: Int, suffix: String)] in
            let k = counts[n] ?? 1
            return k == 1 ? [(n, "")] : (0..<k).map { (n, $0 < letters.count ? String(letters[$0]) : "") }
        })
    }

    /// «Etapa 3», «Etapa 3A/3B», «Etapa 3/4»; con prólogo, cada pieza entera («Prólogo/Etapa 1»).
    static func roadStagesText(_ list: [(number: Int, suffix: String)], stage: String, prologue: String) -> String {
        if list.allSatisfy({ $0.number != 0 }) {
            return "\(stage) " + list.map { "\($0.number)\($0.suffix)" }.joined(separator: "/")
        }
        return list.map { $0.number == 0 ? (prologue + ($0.suffix.isEmpty ? "" : " \($0.suffix)")) : "\(stage) \($0.number)\($0.suffix)" }
            .joined(separator: "/")
    }

    /// Si la prueba de carretera tiene ficha o información que abrir (misma regla
    /// que el Calendario de Temporada: jornadas publicadas o inscritos; Recientes
    /// siempre abre su ficha/resultados).
    static func roadHasInfo(_ event: UpcomingRoadEvent, recent: Bool = false) -> Bool {
        recent || !event.liveDays.isEmpty || !(event.startlistImportedAt ?? "").isEmpty
    }

    /// Carrera a abrir al tocar un evento de carretera (en campeonatos agrupados,
    /// la primera prueba miembro que tenga jornadas publicadas).
    static func roadOpenTarget(_ event: UpcomingRoadEvent) -> Race {
        if event.isGroup,
           let dayRaceId = event.liveDays.first?.raceId,
           let match = event.members.first(where: { $0.id == dayRaceId }) {
            return match
        }
        return event.race
    }

    // MARK: Carretera

    /// Pruebas de un campeonato agrupado como eventos sueltos, para las filas del desplegable.
    static func roadMemberEvents(_ event: UpcomingRoadEvent) -> [UpcomingRoadEvent] {
        guard event.isGroup else { return [] }
        return event.members.compactMap { race in
            guard let start = race.startDate, !start.isEmpty else { return nil }
            return UpcomingRoadEvent(
                id: race.id,
                race: race,
                name: race.name,
                nameEn: race.nameEn,
                startDate: start,
                endDate: race.endDate ?? start,
                gender: race.gender,
                days: event.days.filter { $0.raceId == race.id },
                members: [race],
                isGroup: false
            )
        }
    }

    /// Nivel de carretera: 0 Grandes Vueltas, Mundiales y WorldTour; 1 Europeo y ProSeries;
    /// 2 .1, otros Continentales y Nacionales; 3 el resto (.2 y menores).
    /// Espejo de `roadTier` en `js/services/proximas-road.js`.
    static func roadTier(_ event: UpcomingRoadEvent) -> Int {
        let rank = RaceLogic.categoryRank(category: event.uciCategory, name: event.name, country: event.countryCode)
        if rank <= 5 { return 0 }
        if rank <= 8 { return 1 }
        if rank <= 12 { return 2 }
        return 3
    }

    private static let groupedChampionshipCategories: Set<String> = ["CN", "CC", "WC", "JO", "JC", "JR"]

    private static let disciplineRegex = try! NSRegularExpression(
        pattern: #"\s+(línea|linea|CRI|contrarreloj|ruta|fondo|time trial|road race|ITT|TTT)\b.*$"#,
        options: [.caseInsensitive]
    )

    private static func baseChampionshipName(_ name: String?) -> String {
        guard let name, !name.isEmpty else { return "" }
        let range = NSRange(name.startIndex..<name.endIndex, in: name)
        return disciplineRegex.stringByReplacingMatches(in: name, options: [], range: range, withTemplate: "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Agrupa campeonatos sueltos (línea/CRI, masculino/femenino/sub23) por categoría, país, año y nombre base.
    /// Campeonatos del mismo país y año que empiezan más de 7 días después de acabar el anterior son eventos distintos.
    private static let championshipGapDays = 7

    private static func championshipEventKeys(_ races: [Race]) -> [String: String] {
        var buckets: [String: [Race]] = [:]
        for race in races {
            guard let cat = race.uciCategory, groupedChampionshipCategories.contains(cat) else { continue }
            let key = "\(cat)|\(race.countryCode ?? "")|\(race.year.map(String.init) ?? "")|\(baseChampionshipName(race.name))"
            buckets[key, default: []].append(race)
        }
        var keys: [String: String] = [:]
        for (key, list) in buckets {
            let sorted = list.sorted { a, b in
                let sa = a.startDate ?? "", sb = b.startDate ?? ""
                if sa != sb { return sa < sb }
                return a.id < b.id
            }
            var cluster = 0
            var last: String?
            for race in sorted {
                let start = race.startDate ?? ""
                let end = race.endDate ?? start
                if let previous = last, dayDiff(from: previous, to: start) > championshipGapDays {
                    cluster += 1
                    last = end
                } else if (last ?? "") < end {
                    last = end
                }
                keys[race.id] = "\(key)|\(cluster)"
            }
        }
        return keys
    }

    static func groupChampionships(_ races: [Race], daysByRaceId: [String: [UpcomingRoadDay]]) -> [UpcomingRoadEvent] {
        var groupIndex: [String: Int] = [:]
        var groups: [(key: String, members: [Race])] = []
        var slots: [Either<Race, Int>] = []
        let eventKeys = championshipEventKeys(races)

        for race in races {
            guard let cat = race.uciCategory, groupedChampionshipCategories.contains(cat) else {
                slots.append(.left(race))
                continue
            }
            let key = eventKeys[race.id] ?? ""
            if let idx = groupIndex[key] {
                groups[idx].members.append(race)
            } else {
                let idx = groups.count
                groupIndex[key] = idx
                groups.append((key, [race]))
                slots.append(.right(idx))
            }
        }

        return slots.compactMap { slot -> UpcomingRoadEvent? in
            switch slot {
            case .left(let race):
                guard let start = race.startDate, !start.isEmpty else { return nil }
                return UpcomingRoadEvent(
                    id: race.id,
                    race: race,
                    name: race.name,
                    nameEn: race.nameEn,
                    startDate: start,
                    endDate: race.endDate ?? start,
                    gender: race.gender,
                    days: daysByRaceId[race.id] ?? [],
                    members: [race],
                    isGroup: false
                )
            case .right(let idx):
                let members = groups[idx].members.sorted { a, b in
                    let sa = a.startDate ?? "", sb = b.startDate ?? ""
                    if sa != sb { return sa < sb }
                    return a.id < b.id
                }
                guard let first = members.first, let firstStart = first.startDate, !firstStart.isEmpty else { return nil }
                if members.count == 1 {
                    return UpcomingRoadEvent(
                        id: first.id,
                        race: first,
                        name: first.name,
                        nameEn: first.nameEn,
                        startDate: firstStart,
                        endDate: first.endDate ?? firstStart,
                        gender: first.gender,
                        days: daysByRaceId[first.id] ?? [],
                        members: members,
                        isGroup: false
                    )
                }
                let start = members.compactMap(\.startDate).min() ?? firstStart
                let end = members.compactMap { $0.endDate ?? $0.startDate }.max() ?? start
                let allDays = members.flatMap { daysByRaceId[$0.id] ?? [] }
                let enBase = baseChampionshipName(first.nameEn)
                return UpcomingRoadEvent(
                    id: "group:\(first.id)",
                    race: first,
                    name: baseChampionshipName(first.name),
                    nameEn: enBase.isEmpty ? nil : enBase,
                    startDate: start,
                    endDate: end,
                    gender: nil,
                    days: allDays,
                    members: members,
                    isGroup: true
                )
            }
        }
    }

    private enum Either<L, R> { case left(L), right(R) }

    static func roadIsChampionship(_ event: UpcomingRoadEvent) -> Bool {
        guard let cat = event.uciCategory else { return false }
        return groupedChampionshipCategories.contains(cat)
    }

    private static func roadByDate(_ a: UpcomingRoadEvent, _ b: UpcomingRoadEvent) -> Bool {
        if a.startDate != b.startDate { return a.startDate < b.startDate }
        return roadCompare(a, b)
    }

    private static func roadCompare(_ a: UpcomingRoadEvent, _ b: UpcomingRoadEvent) -> Bool {
        let ta = roadTier(a), tb = roadTier(b)
        if ta != tb { return ta < tb }
        let ra = RaceLogic.categoryRank(category: a.uciCategory, name: a.name, country: a.countryCode)
        let rb = RaceLogic.categoryRank(category: b.uciCategory, name: b.name, country: b.countryCode)
        if ra != rb { return ra < rb }
        if a.uciCategory == "CN" && b.uciCategory == "CN" {
            let ca = ChampionshipsConfig.countryIndex(a.countryCode)
            let cb = ChampionshipsConfig.countryIndex(b.countryCode)
            if ca != cb { return ca < cb }
        }
        let fa = a.gender == "female" ? 1 : 0
        let fb = b.gender == "female" ? 1 : 0
        if fa != fb { return fa < fb }
        return a.name.localizedCompare(b.name) == .orderedAscending
    }

    static func proximasRoad(
        races rawRaces: [Race],
        daysByRaceId: [String: [UpcomingRoadDay]],
        todayKey: String
    ) -> UpcomingSections<UpcomingRoadEvent> {
        let validRaces = rawRaces.filter { !$0.isCancelled && !($0.startDate ?? "").isEmpty }
        let events = groupChampionships(validRaces, daysByRaceId: daysByRaceId)

        let weekEnd = endOfWeek(todayKey)
        let laterEnd = addDays(todayKey, laterDays)
        let recentStart = addDays(todayKey, -recentDays)

        // Esta semana
        let inWeek = events.filter { $0.endDate >= todayKey && $0.startDate <= weekEnd }
        let strongCount = inWeek.filter { roadTier($0) <= 2 }.count
        let cardTier = strongCount < roadWeekMinCards ? 3 : 2
        var byDay: [String: [UpcomingRoadEvent]] = [:]
        for event in inWeek {
            let day = event.startDate < todayKey ? todayKey : event.startDate
            byDay[day, default: []].append(event)
        }
        var week = byDay.keys.sorted().map { date -> UpcomingDaySection<UpcomingRoadEvent> in
            let list = (byDay[date] ?? []).sorted(by: roadCompare)
            let capped = capChampionships(list.filter { roadTier($0) <= cardTier }, isChampionship: roadIsChampionship)
            let cardIds = Set(capped.kept.map(\.id))
            return UpcomingDaySection(
                date: date,
                cards: list.filter { cardIds.contains($0.id) },
                grouped: list.filter { !cardIds.contains($0.id) }
            )
        }

        // Más adelante
        var eligible = events
            .filter { $0.startDate > weekEnd && $0.startDate <= laterEnd }
            .sorted(by: roadByDate)

        func pickFeature(from list: [UpcomingRoadEvent]) -> [UpcomingRoadEvent] {
            guard let top = list.map(roadTier).min(),
                  let first = list.first(where: { roadTier($0) == top }) else { return [] }
            return list.filter { roadTier($0) == top && $0.startDate == first.startDate }
        }

        var feature = pickFeature(from: eligible)
        var weekIsNext = false
        // Sin pruebas de hoy al domingo, la destacada de «Más adelante» sube a «Próxima cita» y no se repite abajo.
        if week.isEmpty && !feature.isEmpty {
            let capped = capChampionships(feature, isChampionship: roadIsChampionship)
            week = [UpcomingDaySection(date: feature[0].startDate, cards: capped.kept, grouped: capped.overflow)]
            weekIsNext = true
            let promotedIds = Set(feature.map(\.id))
            eligible = eligible.filter { !promotedIds.contains($0.id) }
            feature = pickFeature(from: eligible)
        }
        let featureIds = Set(feature.map(\.id))
        let featureCapped = capChampionships(feature, isChampionship: roadIsChampionship)
        let laterRows = capRowsChampionships(
            eligible.filter { !featureIds.contains($0.id) },
            isChampionship: roadIsChampionship,
            dateOf: { $0.startDate }
        )
        let later = UpcomingLaterSection(
            feature: featureCapped.kept,
            featureGrouped: featureCapped.overflow,
            rows: Array(laterRows.prefix(maxRows))
        )

        // Recientes
        let finished = events.filter { $0.endDate < todayKey && $0.endDate >= recentStart }
        let strongFinished = finished.filter { roadTier($0) <= 2 }
        let recentPool = strongFinished.count >= roadRecentMin ? strongFinished : finished
        var recent = Array(recentPool.sorted { a, b in
            let ta = roadTier(a), tb = roadTier(b)
            if ta != tb { return ta < tb }
            if a.endDate != b.endDate { return a.endDate > b.endDate }
            return roadCompare(a, b)
        }.prefix(maxRecent))

        // Un mínimo, como Últimos resultados y Vídeos: con menos de maxRecent, se completa con las últimas terminadas
        // antes de esos días que pasen el filtro, de cualquier fecha.
        if recent.count < maxRecent {
            let older = events
                .filter { $0.endDate < recentStart }
                .sorted { a, b in
                    if a.endDate != b.endDate { return a.endDate > b.endDate }
                    return roadCompare(a, b)
                }
            recent += older.prefix(maxRecent - recent.count)
        }

        return UpcomingSections(week: week, weekIsNext: weekIsNext, later: later, recent: recent)
    }

    /// Materiales de carretera en orden: Inscritos/Dorsales, Orden de salida, Recorrido, Perfil(es), TV o Vídeos.
    /// En cualquier prueba (un día o último día de vuelta por etapas) ya resuelta con todos sus resultados publicados,
    /// se ocultan todos los materiales salvo Vídeos (y Resultados en la tarjeta).
    /// En un día intermedio ya terminado de una vuelta por etapas, se ocultan los materiales del día acabado (TV,
    /// orden de salida ya disputado y Dorsales al cerrar el 2.º día) y siguen solo los de las etapas pendientes
    /// (o Vídeos si la etapa terminada hoy tiene vídeo).
    @MainActor
    static func roadMaterials(
        _ event: UpcomingRoadEvent,
        coverage: UpcomingCoverage,
        resultDayIds: Set<String>,
        videoDayIds: Set<String>,
        todayKey: String
    ) -> [UpcomingMaterial] {
        if !event.isGroup && coverage.complete {
            return coverage.hasVideos ? [UpcomingMaterial(kind: .videos, label: LocaleService.t("Vídeos", "Videos"))] : []
        }
        let days = event.liveDays
        let stageRace = event.isStageRace
        let todayFinished = stageRace && roadTodayStagesFinished(event, resultDayIds: resultDayIds, todayKey: todayKey)
        let activeDays = stageRace ? days.filter { !resultDayIds.contains($0.id) && $0.dateKey >= todayKey } : days
        var result: [UpcomingMaterial] = []
        if event.startlistImportedAt != nil && (!stageRace || (todayFinished ? todayKey < addDays(event.startDate, 1) : todayKey <= addDays(event.startDate, 1))) {
            let provisional = event.startlistProvisional
            result.append(UpcomingMaterial(
                kind: .list,
                label: provisional ? LocaleService.t("Inscritos", "Entries") : LocaleService.t("Dorsales", "Startlist"),
                isProvisionalList: provisional
            ))
        }
        if roadStartOrderDay(event, resultDayIds: resultDayIds, todayKey: todayKey) != nil {
            result.append(UpcomingMaterial(kind: .startOrder, label: LocaleService.t("Orden de salida", "Start order")))
        }
        if stageRace && activeDays.contains(where: \.hasRoute) {
            result.append(UpcomingMaterial(kind: .route, label: LocaleService.t("Recorrido", "Route")))
        }
        // En vueltas por etapas, Perfil solo existe en días de carrera; siempre en singular.
        let hasProfile = stageRace
            ? activeDays.contains { $0.dateKey == todayKey && $0.hasProfile }
            : activeDays.contains(where: \.hasProfile)
        if hasProfile {
            result.append(UpcomingMaterial(
                kind: .profile,
                label: LocaleService.t("Perfil", "Profile")
            ))
        }
        if todayFinished {
            if roadTodayLiveStages(event, todayKey: todayKey).contains(where: { videoDayIds.contains($0.id) }) {
                result.append(UpcomingMaterial(kind: .videos, label: LocaleService.t("Vídeos", "Videos")))
            }
        } else {
            let hasTv = activeDays.contains(where: { $0.tvStatus == "confirmed_time" || $0.tvStatus == "confirmed_notime" })
            result += broadcastMaterials(hasTv: hasTv, coverage: coverage)
        }
        return result
    }

    /// Jornada con orden de salida de hoy o la siguiente pendiente que lo tenga.
    static func roadStartOrderDay(_ event: UpcomingRoadEvent, resultDayIds: Set<String> = [], todayKey: String) -> UpcomingRoadDay? {
        event.liveDays
            .filter { $0.hasStartOrder && !resultDayIds.contains($0.id) && $0.dateKey >= todayKey }
            .min { a, b in (a.dateKey, a.stageNumber ?? 0) < (b.dateKey, b.stageNumber ?? 0) }
    }

    /// Jornada de vídeo a la que lleva «Vídeos»: en un día intermedio ya terminado con vídeo propio, esa etapa;
    /// en una prueba de un día, su jornada; con la vuelta completa, nil (abre la competición).
    static func roadVideoDay(
        _ event: UpcomingRoadEvent,
        resultDayIds: Set<String>,
        videoDayIds: Set<String>,
        todayKey: String
    ) -> UpcomingRoadDay? {
        if event.isStageRace
            && !roadComplete(event, resultDayIds: resultDayIds, todayKey: todayKey)
            && roadTodayStagesFinished(event, resultDayIds: resultDayIds, todayKey: todayKey) {
            return roadTodayLiveStages(event, todayKey: todayKey)
                .filter { videoDayIds.contains($0.id) }
                .max { a, b in (a.dateKey, a.stageNumber ?? 0) < (b.dateKey, b.stageNumber ?? 0) }
        }
        return event.singleDay
    }

    /// «Así está la carrera»: prueba por etapas en curso con clasificaciones de
    /// una etapa anterior y ninguna de las jornadas de hoy (aún sin disputar o
    /// descanso). El trofeo abre entonces la General de la última etapa con datos.
    static func roadStandings(_ event: UpcomingRoadEvent, resultDayIds: Set<String>, todayKey: String) -> Bool {
        guard event.isStageRace, todayKey >= event.startDate, todayKey <= event.endDate else { return false }
        let days = event.liveDays
        return days.contains { $0.dateKey < todayKey && resultDayIds.contains($0.id) }
            && !days.contains { $0.dateKey == todayKey && resultDayIds.contains($0.id) }
    }

    /// Jornada concreta a la que lleva un material de la prueba (TV y Perfil):
    /// - Perfil: únicamente si hoy es día de carrera (`dateKey == todayKey`) con
    ///   perfil, o en una prueba de un día (`singleDay`).
    /// - TV: nunca abre la competición; lleva a la jornada de hoy en curso
    ///   cuando hay día de competición con TV, a la primera jornada pendiente
    ///   con TV si aún no se ha disputado (o en día de descanso) y, en pruebas
    ///   de un día, siempre a su única jornada.
    static func roadMaterialDay(
        _ event: UpcomingRoadEvent,
        kind: UpcomingMaterialKind,
        resultDayIds: Set<String> = [],
        todayKey: String,
        now: Date = Date()
    ) -> UpcomingRoadDay? {
        let days = event.liveDays.filter { day in
            switch kind {
            case .tv:
                return day.tvStatus == "confirmed_time" || day.tvStatus == "confirmed_notime"
            case .profile:
                return day.hasProfile
            default:
                return false
            }
        }.sorted { a, b in
            if a.dateKey != b.dateKey { return a.dateKey < b.dateKey }
            return (a.stageNumber ?? 0) < (b.stageNumber ?? 0)
        }
        let todayDays = days.filter { $0.dateKey == todayKey }
        if !todayDays.isEmpty {
            // Dobles sectores y etapas de hoy ya terminadas: prioriza las pendientes sin clasificación.
            let pendingToday = todayDays.filter { !resultDayIds.contains($0.id) }
            let live = pendingToday.first { day in
                guard let end = day.estimatedFinishTimeUtc.flatMap(DateFormatting.parseISO) else { return true }
                return end.addingTimeInterval(30 * 60) >= now
            }
            if let chosen = live ?? pendingToday.last {
                return chosen
            }
            if kind == .tv, let nextPending = days.first(where: { !resultDayIds.contains($0.id) && $0.dateKey > todayKey }) {
                return nextPending
            }
            return todayDays.last
        }
        // Prueba de un día: su única jornada, aunque aún no sea el día de carrera.
        if let single = event.singleDay, days.contains(where: { $0.id == single.id }) {
            return single
        }
        if kind == .tv {
            // Vueltas aún no iniciadas o días sin etapa: primera jornada pendiente con TV (p. ej. Etapa 1).
            return days.first(where: { !resultDayIds.contains($0.id) && $0.dateKey > todayKey })
                ?? days.first(where: { $0.dateKey >= todayKey })
                ?? days.last
        }
        return nil
    }

    static func roadFlagIsLogo(_ event: UpcomingRoadEvent) -> Bool {
        let hasLogo = !(event.logoUrl ?? "").isEmpty
        guard !hasLogo, let cat = event.uciCategory else { return false }
        return groupedChampionshipCategories.contains(cat)
    }

    static func roadShowsFlag(_ event: UpcomingRoadEvent) -> Bool {
        !event.hideFlag && !(event.countryCode ?? "").isEmpty
    }

    @MainActor
    static func roadNeedsFemaleMark(_ event: UpcomingRoadEvent, femaleOnlyFilter: Bool) -> Bool {
        guard !event.isGroup, !femaleOnlyFilter, event.gender == "female" else { return false }
        let cat = event.uciCategory ?? ""
        if cat.contains("WWT") { return false }
        let name = event.localizedName.lowercased()
        let hints = ["fem", "women", "ladies", "donne", "dames", "vrouwen", "fémin", "♀"]
        return !hints.contains(where: name.contains)
    }

    // MARK: Formateo de fechas (espejo de js/proximas-html.js)

    @MainActor
    private static var contentLocale: Locale {
        Locale(identifier: LocaleService.isEnglish ? "en_GB" : "es_ES")
    }

    private static func capitalizedFirst(_ text: String) -> String {
        guard let first = text.first else { return text }
        return first.uppercased() + text.dropFirst()
    }

    private static func cleanShortToken(_ text: String) -> String {
        text.replacingOccurrences(of: ".", with: "").replacingOccurrences(of: ",", with: "")
    }

    @MainActor
    static func weekdayDay(_ dateKey: String) -> String {
        guard let date = DateFormatting.date(from: dateKey) else { return dateKey }
        let df = DateFormatter()
        df.locale = contentLocale
        df.dateFormat = "EEEE d"
        return capitalizedFirst(df.string(from: date))
    }

    @MainActor
    private static func monthShort(_ dateKey: String) -> String {
        guard let date = DateFormatting.date(from: dateKey) else { return "" }
        let df = DateFormatter()
        df.locale = contentLocale
        df.dateFormat = "MMM"
        return df.string(from: date).replacingOccurrences(of: ".", with: "")
    }

    @MainActor
    private static func shortDate(_ dateKey: String) -> String {
        guard let date = DateFormatting.date(from: dateKey) else { return dateKey }
        let df = DateFormatter()
        df.locale = contentLocale
        df.dateFormat = "EEE d MMM"
        return capitalizedFirst(cleanShortToken(df.string(from: date)))
    }

    /// «11 y 12 dic» (dos días), «29–31 ene» o «29 ene–2 feb»; vacío si es 1 día.
    @MainActor
    static func spanText(start: String, end: String) -> String {
        guard start != end else { return "" }
        let fromDay = Int(start.suffix(2)) ?? 0
        let toDay = Int(end.suffix(2)) ?? 0
        if start.prefix(7) != end.prefix(7) {
            return "\(fromDay) \(monthShort(start))–\(toDay) \(monthShort(end))"
        }
        if dayDiff(from: start, to: end) == 1 {
            return "\(fromDay) \(LocaleService.t("y", "and")) \(toDay) \(monthShort(end))"
        }
        return "\(fromDay)–\(toDay) \(monthShort(end))"
    }

    @MainActor
    private static func weekdayDayMonth(_ dateKey: String) -> String {
        guard let date = DateFormatting.date(from: dateKey) else { return dateKey }
        let df = DateFormatter()
        df.locale = contentLocale
        df.dateFormat = "EEEE d MMM"
        return capitalizedFirst(cleanShortToken(df.string(from: date)))
    }

    /// Fechas de la cabecera de la destacada de «Más adelante»: las de la primera prueba y, si con ella coinciden otras
    /// el mismo día, el rango solo cuando todas acaban el mismo día; si no, solo el día de inicio y cada tarjeta lleva
    /// su rango (`range` falso). Espejo de `featureSpan` de js/proximas-html.js.
    struct FeatureSpan {
        let start: String
        let end: String
        /// La cabecera lleva un rango de varios días: las tarjetas no lo repiten.
        let range: Bool
    }

    static func featureSpan(_ spans: [(start: String, end: String)]) -> FeatureSpan? {
        guard let first = spans.first else { return nil }
        let shared = spans.allSatisfy { $0.end == first.end }
        return FeatureSpan(start: first.start, end: shared ? first.end : first.start, range: shared && first.start != first.end)
    }

    /// «Sábado 20 dic» (un día) o «29–31 ene» (varios): fecha de la cabecera de la destacada.
    @MainActor
    static func featureDate(start: String, end: String) -> String {
        start == end ? weekdayDayMonth(start) : spanText(start: start, end: end)
    }

    /// Fecha de fila en ancho: «Dom 20 dic» o «29–31 ene».
    @MainActor
    static func rowDate(start: String, end: String) -> String {
        // Los espacios no se parten (NBSP): solo un rango que cruza de mes salta de línea, tras el guion (ZWSP).
        if start == end { return shortDate(start).replacingOccurrences(of: " ", with: "\u{00A0}") }
        let fromDay = Int(start.suffix(2)) ?? 0
        let toDay = Int(end.suffix(2)) ?? 0
        if start.prefix(7) != end.prefix(7) {
            return "\(fromDay)\u{00A0}\(monthShort(start))–\u{200B}\(toDay)\u{00A0}\(monthShort(end))"
        }
        return "\(fromDay)–\(toDay)\u{00A0}\(monthShort(end))"
    }

    /// Fecha de fila en estrecho: «Dom. 20» (EN «Sun 20»); un rango se queda como está.
    @MainActor
    static func rowDateShort(start: String, end: String) -> String {
        if start != end { return rowDate(start: start, end: end) }
        guard let date = DateFormatting.date(from: start) else { return start }
        let df = DateFormatter()
        df.locale = contentLocale
        df.dateFormat = "EEE"
        let wd = capitalizedFirst(cleanShortToken(df.string(from: date)))
        let day = Int(start.suffix(2)) ?? 0
        return LocaleService.isEnglish ? "\(wd) \(day)" : "\(wd). \(day)"
    }

    /// «En marcha» desde el segundo día de una prueba de varios días; la cabecera del día sigue siendo «Hoy».
    static func isUnderway(startDateKey: String, todayKey: String) -> Bool {
        startDateKey < todayKey
    }

    /// Resultados como icono hacia la página de Resultados si la prueba está en marcha con ficha, o si ya tiene resultados publicados (también una prueba de un día ya corrida).
    @MainActor
    /// Con `standings`, el mismo trofeo se titula «Así está la carrera».
    static func withUnderwayResults(_ materials: [UpcomingMaterial], underway: Bool, hasInfo: Bool, hasResults: Bool = false, standings: Bool = false) -> [UpcomingMaterial] {
        guard (underway && hasInfo) || hasResults, !materials.contains(where: { $0.kind == .results }) else { return materials }
        let label = standings ? LocaleService.t("Así está la carrera", "Race standings") : LocaleService.t("Resultados", "Results")
        return materials + [UpcomingMaterial(kind: .results, label: label)]
    }

    @MainActor
    static func underwayText(startDateKey: String, todayKey: String) -> String? {
        isUnderway(startDateKey: startDateKey, todayKey: todayKey) ? LocaleService.t("En marcha", "Underway") : nil
    }

    /// Cuenta atrás relativa a hoy («Hoy», «Mañana», «Pasado mañana», «En 3 días», «Hace 1 día»).
    @MainActor
    static func whenText(dateKey: String, todayKey: String) -> String {
        let diff = dayDiff(from: todayKey, to: dateKey)
        if diff == 0 { return LocaleService.t("Hoy", "Today") }
        if diff == 1 { return LocaleService.t("Mañana", "Tomorrow") }
        if diff == 2 { return LocaleService.t("Pasado mañana", "In 2 days") }
        if diff == -1 { return LocaleService.t("Hace 1 día", "1 day ago") }
        if diff > 0 { return LocaleService.t("En \(diff) días", "In \(diff) days") }
        return LocaleService.t("Hace \(-diff) días", "\(-diff) days ago")
    }

    /// Versión en minúscula inicial para filas estrechas y tarjetas destacadas («en 11 días»).
    @MainActor
    static func whenTextLowercase(dateKey: String, todayKey: String) -> String {
        let text = whenText(dateKey: dateKey, todayKey: todayKey)
        guard let first = text.first else { return text }
        return first.lowercased() + text.dropFirst()
    }
}

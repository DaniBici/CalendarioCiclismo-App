import Foundation

@MainActor
@Observable
final class TodayHighlightsViewModel {
    var items: [TodayHighlightView] = []
    var dismissedHash: String?
    var isLoading = false

    /// Sección del cintillo: "road" (Hoy y carretera) o "cx" (agenda Ciclocross).
    /// Cada scope tiene su propio contenido editorial y su propio dismiss.
    let scope: String
    /// Cintillo único de la pestaña inicial mientras Hoy de carretera está
    /// oculta (`RoadTodayAvailability`), común a Ciclocross y Ruta: entradas
    /// `cx` seguidas de las `road`, cada grupo por `position`, con el dismiss
    /// de Ciclocross.
    let includesRoad: Bool
    private var dismissKey: String { scope == "cx" ? "cc_giro_dismissed_hash_cx" : "cc_giro_dismissed_hash" }
    /// Scopes leídos, en el orden de presentación.
    private var scopes: [String] { scope == "cx" && includesRoad ? ["cx", "road"] : [scope] }

    /// Hash determinista del contenido actual. Si cambia, reaparece el cintillo
    /// aunque el usuario lo hubiera cerrado.
    var contentHash: String {
        items
            .map { "\($0.highlight.id):\($0.highlight.targetType):\($0.highlight.position):\($0.highlight.updatedAt ?? "")" }
            .joined(separator: "|")
    }

    var shouldShow: Bool {
        guard !items.isEmpty else { return false }
        return dismissedHash != contentHash
    }

    init(scope: String = "road", includesRoad: Bool = false) {
        self.scope = scope == "cx" ? "cx" : "road"
        self.includesRoad = includesRoad
        self.dismissedHash = UserDefaults.standard.string(forKey: scope == "cx" ? "cc_giro_dismissed_hash_cx" : "cc_giro_dismissed_hash")
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }

        do {
            // visibleFrom / visibleUntil son TIMESTAMPTZ — comparamos contra "ahora"
            // con precisión al segundo. Filtramos en cliente porque PostgREST con
            // ISO strings + nulls a través de .or() es frágil al escaping.
            let scopes = self.scopes
            let rows: [TodayHighlight] = try await SupabaseService.shared.client
                .from("today_highlights")
                .select()
                .in("scope", values: scopes)
                .order("position", ascending: true)
                .execute()
                .value
            // Grupos en el orden de `scopes`; dentro de cada uno, `position`.
            let all = Self.ordered(rows, scopes: scopes)
            print("[TodayHighlights] fetched \(all.count) total rows")

            let now = Date()
            func parse(_ s: String?) -> Date? {
                guard let s, !s.isEmpty else { return nil }
                return DateFormatting.parseISO(s)
            }
            let highlights = all.filter { h in
                let from = parse(h.visibleFrom)
                let until = parse(h.visibleUntil)
                let afterFrom = from.map { $0 <= now } ?? true
                let beforeUntil = until.map { $0 >= now } ?? true
                return afterFrom && beforeUntil
            }
            print("[TodayHighlights] \(highlights.count) visible right now")

            guard !highlights.isEmpty else {
                self.items = []
                return
            }

            // Resolver raceId y raceDayId
            let raceIds   = Set(highlights.compactMap { $0.raceId })
            let raceDayIds = Set(highlights.compactMap { $0.raceDayId })

            let cxIds = Array(Set(highlights.filter { $0.targetType == "cxRace" }.compactMap { $0.cxRaceId }))
            let cxTournamentIds = Array(Set(highlights.filter { $0.targetType == "cxTournament" }.compactMap { $0.cxTournamentId }))
            let service = SupabaseService.shared

            // En paralelo, pero cada petición captura su propio resultado:
            // `async let` con `try await` en tupla enmascaraba qué fetch fallaba
            // si la decodificación de Race/RaceDay rompía. El cintillo solo
            // pinta la fecha y la ruta de la jornada: columnas de lista.
            async let racesReq = Self.capture { try await service.races(byIds: Array(raceIds)) }
            async let raceDaysReq = Self.capture {
                try await service.raceDays(byIds: Array(raceDayIds), columns: SupabaseService.raceDayCoreColumns)
            }
            // Un fallo de CX no elimina los destacados de carretera ya resueltos.
            async let cxRowsReq: [CxRace] = (try? await service.cxRaces(byIds: cxIds)) ?? []
            async let cxTournamentsReq: [CxTournament] = (try? await service.cxTournaments(byIds: cxTournamentIds)) ?? []
            async let visibleTournamentsReq: Set<String> = CyclocrossRepository.shared.visibleTournamentIds(cxTournamentIds)
            // Caras del cintillo de Equipos y entradas de corredor (una sola lectura).
            var seenFeatured = Set<String>()
            let featuredIds = (
                highlights.filter { $0.targetType == "teams" }.flatMap { $0.featuredRiderIds ?? [] }
                + highlights.filter { $0.targetType == "rider" }.compactMap { $0.riderId }
            ).filter { !$0.isEmpty && seenFeatured.insert($0).inserted }
            let hasTeamTarget = highlights.contains { $0.targetType == "team" && !($0.teamId ?? "").isEmpty }
            async let starsReq: [TeamsStar] = service.cintilloFeaturedRiders(ids: featuredIds)
            async let teamsDirReq: Void = hasTeamTarget ? TeamsStore.shared.load() : ()

            let rs: [Race]
            switch await racesReq {
            case .success(let value): rs = value
            case .failure(let error):
                print("[TodayHighlights] races(byIds:) FAILED - \(error)")
                self.items = []
                return
            }
            let rds: [RaceDay]
            switch await raceDaysReq {
            case .success(let value): rds = value
            case .failure(let error):
                print("[TodayHighlights] raceDays(byIds:) FAILED - \(error)")
                self.items = []
                return
            }

            var racesById = Dictionary(uniqueKeysWithValues: rs.map { ($0.id, $0) })
            let rdsById   = Dictionary(uniqueKeysWithValues: rds.map { ($0.id, $0) })

            // Si vino solo raceDayId, traer carrera padre
            let parentRaceIds = Set(rds.compactMap { $0.raceId })
            let missing = parentRaceIds.subtracting(racesById.keys)
            if !missing.isEmpty {
                let extra: [Race] = try await service.races(byIds: Array(missing))
                for r in extra { racesById[r.id] = r }
            }

            // En inglés se descartan las carreras nacionales y los torneos solo
            // nacionales (CyclocrossPresentation.hiddenClasses).
            let cxRows = await cxRowsReq.filter { !CyclocrossPresentation.isHidden($0) }
            var cxTournamentRows = await cxTournamentsReq
            if !CyclocrossPresentation.hiddenClasses.isEmpty {
                let visible = await visibleTournamentsReq
                cxTournamentRows = cxTournamentRows.filter { visible.contains($0.id) }
            }
            guard !Task.isCancelled else { return }
            let cxById = Dictionary(uniqueKeysWithValues: cxRows.map { ($0.id, $0) })
            let cxTournamentById = Dictionary(uniqueKeysWithValues: cxTournamentRows.map { ($0.id, $0) })
            let starsById = Dictionary((await starsReq).map { ($0.riderId, $0) }, uniquingKeysWith: { first, _ in first })
            await teamsDirReq
            let teamsById = TeamsStore.shared.directory?.teamsById ?? [:]
            let resolved = highlights.compactMap { h -> TodayHighlightView? in
                if h.targetType == "cxRace" { return TodayHighlightView.cx(highlight: h, race: h.cxRaceId.flatMap { cxById[$0] }) }
                if h.targetType == "cxTournament" { return TodayHighlightView.cxTournament(highlight: h, tournament: h.cxTournamentId.flatMap { cxTournamentById[$0] }) }
                let rd = h.raceDayId.flatMap { rdsById[$0] }
                let race: Race? = {
                    if let rid = h.raceId { return racesById[rid] }
                    if let rdRaceId = rd?.raceId { return racesById[rdRaceId] }
                    return nil
                }()
                // Campeonatos, Fichajes y Calendario: destinos sin carrera (pantalla nativa).
                if h.targetType == "championships" || h.targetType == "transfers" || h.targetType == "featuredTeams" {
                    return TodayHighlightView(highlight: h, race: nil, raceDay: nil)
                }
                if h.targetType == "teams" {
                    let stars = (h.featuredRiderIds ?? []).compactMap { starsById[$0] }
                    return TodayHighlightView(highlight: h, race: nil, raceDay: nil, stars: stars)
                }
                if h.targetType == "team" {
                    guard let teamId = h.teamId, !teamId.isEmpty else { return nil }
                    let team = teamsById[teamId]
                    if team == nil && (h.localizedTitle?.isEmpty ?? true) { return nil }
                    return TodayHighlightView(highlight: h, race: nil, raceDay: nil, team: team)
                }
                if h.targetType == "rider" {
                    guard let riderId = h.riderId, !riderId.isEmpty else { return nil }
                    let rider = starsById[riderId]
                    if rider == nil && (h.localizedTitle?.isEmpty ?? true) { return nil }
                    return TodayHighlightView(highlight: h, race: nil, raceDay: nil, rider: rider)
                }
                if h.targetType == "season" {
                    return h.seasonYear == nil ? nil : TodayHighlightView(highlight: h, race: nil, raceDay: nil)
                }
                guard let race else {
                    print("[TodayHighlights] DROP \(h.id) - no race resolved (raceId=\(h.raceId ?? "nil") raceDayId=\(h.raceDayId ?? "nil"))")
                    return nil
                }
                return TodayHighlightView(highlight: h, race: race, raceDay: rd)
            }
            print("[TodayHighlights] resolved \(resolved.count) items / shouldShow=\(dismissedHash != contentHashFor(items: resolved))")
            self.items = resolved
        } catch {
            print("[TodayHighlights] load() outer catch - \(error)")
            self.items = []
        }
    }

    /// Entradas agrupadas por scope en el orden de `scopes` (sin scope
    /// equivale a `road`) y, dentro de cada grupo, por `position`.
    static func ordered(_ rows: [TodayHighlight], scopes: [String]) -> [TodayHighlight] {
        func group(_ row: TodayHighlight) -> Int { scopes.firstIndex(of: row.scope ?? "road") ?? scopes.count }
        return rows.enumerated().sorted { lhs, rhs in
            (group(lhs.element), lhs.element.position, lhs.offset) < (group(rhs.element), rhs.element.position, rhs.offset)
        }.map(\.element)
    }

    /// Resultado de una petición sin propagar el error, para diagnosticar
    /// cada consulta por separado aunque se lancen en paralelo.
    private static func capture<T: Sendable>(
        _ operation: @MainActor @Sendable () async throws -> T
    ) async -> Result<T, Error> {
        do { return .success(try await operation()) } catch { return .failure(error) }
    }

    private func contentHashFor(items: [TodayHighlightView]) -> String {
        items
            .map { "\($0.highlight.id):\($0.highlight.targetType):\($0.highlight.position):\($0.highlight.updatedAt ?? "")" }
            .joined(separator: "|")
    }

    func dismiss() {
        dismissedHash = contentHash
        UserDefaults.standard.set(contentHash, forKey: dismissKey)
    }
}

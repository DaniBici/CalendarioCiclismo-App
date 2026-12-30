import Foundation
import Observation
import Supabase

// Equipos y Corredores (6.0): lecturas de `20261220172739_equipos_corredores_lecturas.sql`,
// `20261224075501_equipos_anteriores_y_victorias.sql`, `20261224085123_trayectoria_hasta_contrato.sql`
// y del cintillo (`cintillo_featured_riders`). Cada lectura se guarda tal cual
// llega (bytes de la respuesta) para pintar primero la copia en disco.

extension SupabaseService {
    private struct SeasonParams: Encodable { let p_season: Int }
    private struct SeasonTeamParams: Encodable { let p_season: Int; let p_team_id: String? }
    private struct TeamParams: Encodable { let p_team_id: String }
    private struct TeamYearParams: Encodable { let p_team_id: String; let p_year: Int }
    private struct RiderParams: Encodable { let p_rider_id: String }
    private struct RiderYearParams: Encodable { let p_rider_id: String; let p_year: Int }
    private struct WinsParams: Encodable { let p_season: Int; let p_team_id: String?; let p_rider_id: String? }
    private struct IdsParams: Encodable { let p_ids: [String] }

    func seasonTeamsData(season: Int) async throws -> Data {
        try await client.rpc("season_teams", params: SeasonParams(p_season: season)).execute().data
    }

    func seasonTeamRidersData(season: Int) async throws -> Data {
        try await client.rpc("season_team_riders", params: SeasonTeamParams(p_season: season, p_team_id: nil)).execute().data
    }

    /// Equipos de la temporada con la continuidad en duda (los de «En duda» en Fichajes).
    func doubtfulTeamsData(season: Int) async throws -> Data {
        try await client.from("team_seasons").select("teamId").eq("year", value: season)
            .eq("continuityDoubt", value: true).execute().data
    }

    func teamUpcomingData(teamId: String) async throws -> Data {
        try await client.rpc("team_upcoming_races", params: TeamParams(p_team_id: teamId)).execute().data
    }

    func teamResultsData(teamId: String, year: Int) async throws -> Data {
        try await client.rpc("team_season_results", params: TeamYearParams(p_team_id: teamId, p_year: year)).execute().data
    }

    func riderUpcomingData(riderId: String) async throws -> Data {
        try await client.rpc("rider_upcoming_races", params: RiderParams(p_rider_id: riderId)).execute().data
    }

    func riderResultsData(riderId: String, year: Int) async throws -> Data {
        try await client.rpc("rider_season_results", params: RiderYearParams(p_rider_id: riderId, p_year: year)).execute().data
    }

    /// Trayectorias de los corredores de la temporada: el equipo actual y los anteriores, por corredor.
    func seasonCareersData(season: Int) async throws -> Data {
        try await client.rpc("season_rider_careers", params: SeasonParams(p_season: season)).execute().data
    }

    /// Victorias de la temporada de un equipo o de un corredor.
    func seasonWinsData(season: Int, teamId: String? = nil, riderId: String? = nil) async throws -> Data {
        try await client.rpc("season_wins", params: WinsParams(p_season: season, p_team_id: teamId, p_rider_id: riderId)).execute().data
    }

    /// Ficha de `riders_men` o `riders_women` (la del género conocido primero).
    func riderProfileData(riderId: String, gender: String?) async throws -> Data {
        let cols = "id,firstName,lastName,nationality,birthDate,birthPlace,birthPlaceCountry,heightCm,weightKg,photoUrl,photoThumbUrl"
        let tables = gender == "female" ? ["riders_women", "riders_men"] : ["riders_men", "riders_women"]
        var last = Data("[]".utf8)
        for table in tables {
            let data = try await client.from(table).select(cols).eq("id", value: riderId).limit(1).execute().data
            if let rows = try? JSONDecoder().decode([TeamsRiderProfileRow].self, from: data), !rows.isEmpty { return data }
            last = data
        }
        return last
    }

    /// Caras del cintillo de Equipos, en el orden de `ids`.
    func cintilloFeaturedRiders(ids: [String]) async -> [TeamsStar] {
        guard !ids.isEmpty else { return [] }
        guard let data = try? await client.rpc("cintillo_featured_riders", params: IdsParams(p_ids: ids)).execute().data else { return [] }
        return (try? JSONDecoder().decode([TeamsStar].self, from: data)) ?? []
    }
}

// MARK: - Equipos y plantillas de la temporada

/// Equipos de las cuatro divisiones y sus plantillas, con los índices que
/// deciden qué nombres enlazan (regla de alcance única) y los slugs del mercado.
struct TeamsDirectory: Sendable {
    let teams: [TeamsTeam]
    let roster: [TeamsRosterEntry]
    let teamsById: [String: TeamsTeam]
    let slugByTeamId: [String: String]
    let teamIdBySlug: [String: String]
    /// Afiliación más reciente de cada corredor en la temporada.
    let entryByRiderId: [String: TeamsRosterEntry]
    /// Equipos con la continuidad en duda.
    let doubtfulTeamIds: Set<String>
    /// Trayectoria de cada corredor, con el equipo actual delante.
    let careers: [String: [TeamsCareerTeam]]
    private let riderIdByName: [String: String]
    private let teamIdByName: [String: String]

    init(teams: [TeamsTeam], roster: [TeamsRosterEntry], doubtfulTeamIds: Set<String> = [],
         careers: [String: [TeamsCareerTeam]] = [:]) {
        self.doubtfulTeamIds = doubtfulTeamIds
        self.careers = careers
        self.teams = teams
        self.roster = roster
        teamsById = Dictionary(teams.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let slugs = TeamsLogic.teamSlugs(teams)
        slugByTeamId = slugs
        teamIdBySlug = Dictionary(slugs.map { ($1, $0) }, uniquingKeysWith: { a, _ in a })
        var latest: [String: TeamsRosterEntry] = [:]
        for entry in roster {
            if let current = latest[entry.riderId], (current.dateFrom ?? "") >= (entry.dateFrom ?? "") { continue }
            latest[entry.riderId] = entry
        }
        entryByRiderId = latest
        // Nombres repetidos (dos corredores con el mismo nombre): sin enlace.
        var names: [String: String] = [:]
        var ambiguous = Set<String>()
        for entry in latest.values {
            let key = TeamsLogic.nameKey(entry.fullName)
            guard !key.isEmpty else { continue }
            if let other = names[key], other != entry.riderId { ambiguous.insert(key) }
            names[key] = entry.riderId
        }
        ambiguous.forEach { names.removeValue(forKey: $0) }
        riderIdByName = names
        var teamNames: [String: String] = [:]
        var ambiguousTeams = Set<String>()
        for team in teams {
            let key = TeamsLogic.nameKey(team.nombre)
            if teamNames[key] != nil { ambiguousTeams.insert(key) }
            teamNames[key] = team.id
        }
        ambiguousTeams.forEach { teamNames.removeValue(forKey: $0) }
        teamIdByName = teamNames
    }

    func hasRider(_ id: String?) -> Bool { id.map { entryByRiderId[$0] != nil } ?? false }
    func hasTeam(_ id: String?) -> Bool { id.map { teamsById[$0] != nil } ?? false }

    /// Equipo con ficha por slug web (`/equipos/<slug>-2027/`, sin año o con el antiguo `-me`).
    func teamId(forSlug slug: String) -> String? {
        for candidate in TeamsLogic.teamSlugCandidates(slug) {
            if let id = teamIdBySlug[candidate] { return id }
        }
        return nil
    }

    /// Corredor con ficha por nombre completo (ganadores que llegan sin id).
    func riderId(forName name: String?) -> String? {
        guard let name, !name.isEmpty else { return nil }
        return riderIdByName[TeamsLogic.nameKey(name)]
    }

    /// Equipo con ficha por nombre (inscritos y resultados sin id de equipo).
    func teamId(forName name: String?) -> String? {
        guard let name, !name.isEmpty else { return nil }
        return teamIdByName[TeamsLogic.nameKey(name)]
    }

    func roster(teamId: String) -> [TeamsRosterEntry] { roster.filter { $0.teamId == teamId } }

    /// Equipo de la temporada del corredor.
    func team(ofRider id: String) -> TeamsTeam? { entryByRiderId[id].flatMap { teamsById[$0.teamId] } }
}

private struct TeamsDirectorySnapshot: Codable {
    let teams: Data
    let riders: Data
    /// Opcionales: si falla solo una de estas lecturas, el directorio se publica igual.
    var doubtful: Data?
    var careers: Data?
}

private struct TeamIdRow: Decodable { let teamId: String }

/// Equipos y plantillas de la temporada del mercado: una sola lectura
/// (`season_teams`, `season_team_riders` y `season_rider_careers`), en disco y en memoria, que usan la
/// portada, las fichas y los enlaces de todas las vistas.
@MainActor
@Observable
final class TeamsStore {
    static let shared = TeamsStore()

    private(set) var directory: TeamsDirectory?
    @ObservationIgnored private var loadTask: Task<Void, Never>?
    @ObservationIgnored private var refreshedAt: Date?
    /// Últimas trayectorias leídas: se conservan si falla solo su lectura.
    @ObservationIgnored private var careersData: Data?

    private init() {}

    /// Lee la copia en disco si aún no hay datos y la renueva desde la red como
    /// mucho cada 30 minutos.
    func load(force: Bool = false) async {
        if let loadTask { await loadTask.value; if !force { return } }
        if !force, let refreshedAt, Date().timeIntervalSince(refreshedAt) < 1800, directory != nil { return }
        let task = Task { await self.performLoad() }
        loadTask = task
        await task.value
        loadTask = nil
    }

    /// Lanza la carga sin esperar (vistas que solo deciden si un nombre enlaza).
    func ensureLoaded() {
        guard directory == nil || refreshedAt == nil, loadTask == nil else { return }
        Task { await load() }
    }

    private func performLoad() async {
        let season = TeamsLogic.season
        let key = CacheManager.teamsDirectoryKey(season)
        if directory == nil, let snapshot = await CacheManager.shared.load(TeamsDirectorySnapshot.self, forKey: key) {
            directory = Self.decode(snapshot)
            careersData = snapshot.careers
        }
        do {
            async let teams = SupabaseService.shared.seasonTeamsData(season: season)
            async let riders = SupabaseService.shared.seasonTeamRidersData(season: season)
            // Si falla solo esta lectura, el directorio se publica sin «En duda».
            async let doubtful = try? SupabaseService.shared.doubtfulTeamsData(season: season)
            async let careers = try? SupabaseService.shared.seasonCareersData(season: season)
            let snapshot = TeamsDirectorySnapshot(teams: try await teams, riders: try await riders,
                                                  doubtful: await doubtful, careers: await careers ?? careersData)
            if let fresh = Self.decode(snapshot), !fresh.teams.isEmpty {
                directory = fresh
                careersData = snapshot.careers
                refreshedAt = Date()
                await CacheManager.shared.save(snapshot, forKey: key)
            }
        } catch {
            // Sin red: se queda la copia en disco.
        }
    }

    private static func decode(_ snapshot: TeamsDirectorySnapshot) -> TeamsDirectory? {
        let decoder = JSONDecoder()
        guard let teams = try? decoder.decode([TeamsTeam].self, from: snapshot.teams),
              let riders = try? decoder.decode([TeamsRosterEntry].self, from: snapshot.riders) else { return nil }
        let doubtful = snapshot.doubtful.flatMap { try? decoder.decode([TeamIdRow].self, from: $0) } ?? []
        let careers = snapshot.careers.flatMap { try? decoder.decode([String: [TeamsCareerTeam]].self, from: $0) } ?? [:]
        return TeamsDirectory(teams: teams, roster: riders, doubtfulTeamIds: Set(doubtful.map(\.teamId)), careers: careers)
    }
}

// MARK: - Fichas de equipo y de corredor

struct TeamDetailSnapshot: Codable {
    let upcoming: Data
    /// Una lectura por año de `TeamsLogic.resultYears`.
    let results: [Data]
    /// Opcional: las copias en disco anteriores no la llevan.
    var wins: Data?
}

struct RiderDetailSnapshot: Codable {
    let profile: Data
    let upcoming: Data
    let results: [Data]
    /// Opcional: las copias en disco anteriores no la llevan.
    var wins: Data?
}

enum TeamsDetailLoader {
    @MainActor
    static func teamSnapshot(teamId: String) async throws -> TeamDetailSnapshot {
        let service = SupabaseService.shared
        async let upcoming = service.teamUpcomingData(teamId: teamId)
        async let wins = try? service.seasonWinsData(season: TeamsLogic.season, teamId: teamId)
        async let results = byYear { try await service.teamResultsData(teamId: teamId, year: $0) }
        return TeamDetailSnapshot(upcoming: try await upcoming, results: try await results, wins: await wins)
    }

    @MainActor
    static func riderSnapshot(riderId: String, gender: String?) async throws -> RiderDetailSnapshot {
        let service = SupabaseService.shared
        async let profile = service.riderProfileData(riderId: riderId, gender: gender)
        async let upcoming = service.riderUpcomingData(riderId: riderId)
        async let wins = try? service.seasonWinsData(season: TeamsLogic.season, riderId: riderId)
        async let results = byYear { try await service.riderResultsData(riderId: riderId, year: $0) }
        return RiderDetailSnapshot(profile: try await profile, upcoming: try await upcoming, results: try await results,
                                   wins: await wins)
    }

    /// Los años de `TeamsLogic.resultYears` a la vez, en su orden.
    private static func byYear(_ read: @escaping @Sendable (Int) async throws -> Data) async throws -> [Data] {
        try await withThrowingTaskGroup(of: (Int, Data).self) { group in
            let years = TeamsLogic.resultYears
            for (index, year) in years.enumerated() {
                group.addTask { (index, try await read(year)) }
            }
            var out = [Data](repeating: Data("[]".utf8), count: years.count)
            for try await (index, data) in group { out[index] = data }
            return out
        }
    }

    static func decodeList<T: Decodable>(_ type: T.Type, _ data: Data) -> [T] {
        (try? JSONDecoder().decode([T].self, from: data)) ?? []
    }
}

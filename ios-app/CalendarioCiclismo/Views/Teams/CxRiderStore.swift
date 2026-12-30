import Foundation
import Observation
import SwiftUI
import Supabase

// MARK: - Modelos de ficha de corredor CX

/// Corredor de ciclocross devuelto por `cx_season_riders` o `cx_rider_profile`.
struct CxRiderProfileRow: Codable, Sendable, Identifiable {
    let riderId: String
    let gender: String
    let firstName: String?
    let lastName: String?
    let nationality: String?
    let birthDate: String?
    let birthDatePrecision: String?
    let birthPlace: String?
    let birthPlaceCountry: String?
    let heightCm: Int?
    let weightKg: Int?
    let photoUrl: String?
    let photoThumbUrl: String?
    let photoSeason: Int?
    let photoCredit: String?
    let teamId: String?
    let teamName: String?
    let teamCategory: String?
    let roadRiderId: String?
    let hasRoadPage: Bool?
    let hasCxPage: Bool?
    let badgeTorsoSides: String?
    let badgeTorsoCenter: String?
    let badgeShorts: String?

    var id: String { riderId }
    var isFemale: Bool { gender == "female" }
    var fullName: String {
        [firstName, lastName].compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }.joined(separator: " ")
    }
    var initials: String {
        TeamsLogic.initials(firstName: firstName ?? "", lastName: lastName ?? "")
    }
    var photo: String? {
        if let photoUrl, !photoUrl.isEmpty { return photoUrl }
        if let photoThumbUrl, !photoThumbUrl.isEmpty { return photoThumbUrl }
        return nil
    }
    /// Tira de tres colores del equipo CX, omitiendo la paleta por defecto sin curar (#000000/#ffffff/#000000).
    var stripesTeam: Team? {
        guard let sides = badgeTorsoSides, let center = badgeTorsoCenter, let shorts = badgeShorts,
              !sides.isEmpty, !center.isEmpty, !shorts.isEmpty else { return nil }
        let s = sides.lowercased(), c = center.lowercased(), sh = shorts.lowercased()
        if s == "#000000" && c == "#ffffff" && sh == "#000000" { return nil }
        return Team(
            id: teamId ?? riderId,
            name: teamName ?? "",
            badgeTorsoCenter: center,
            badgeTorsoSides: sides,
            badgeShorts: shorts,
            badgeInnerCircle: nil,
            headerBg: "",
            headerText: "",
            nameAliases: nil
        )
    }
}

/// General activa de un torneo CX para un corredor (`cx_rider_tournament_standings`).
struct CxRiderStandingRow: Codable, Sendable, Identifiable {
    let tournamentId: String
    let slug: String
    let name: String
    let nameEn: String?
    let logoUrl: String?
    let colorHex: String?
    let category: String
    let rank: Int
    let points: Double?
    let timeSeconds: Int?
    let leaderTimeSeconds: Int?
    let mode: String

    var id: String { "\(tournamentId)|\(category)" }
    var displayName: String {
        LocaleService.isEnglish ? (nameEn?.isEmpty == false ? nameEn! : name) : name
    }
    var tournament: CxTournament {
        CxTournament(
            id: tournamentId, name: name, nameEn: nameEn, slug: slug,
            colorHex: colorHex, logoUrl: logoUrl, pointsScheme: nil, seasonKey: nil
        )
    }
}

/// Próxima carrera CX donde figura inscrito un corredor (`cx_rider_upcoming_races`).
struct CxRiderUpcomingRow: Codable, Sendable, Identifiable {
    let raceId: String
    let slug: String
    let slugEn: String?
    let name: String
    let nameEn: String?
    let dateKey: String
    let endDateKey: String?
    let raceClass: String
    let category: String
    let countryCode: String?
    let logoUrl: String?
    let colorHex: String?
    let tournamentId: String?
    let tournamentName: String?
    let tournamentNameEn: String?
    let tournamentSlug: String?
    let bib: String?

    var id: String { "\(raceId)|\(category)" }
    var displayName: String {
        LocaleService.isEnglish ? (nameEn?.isEmpty == false ? nameEn! : name) : name
    }

    private enum CodingKeys: String, CodingKey {
        case raceId, slug, slugEn, name, nameEn, dateKey, endDateKey, category, countryCode
        case logoUrl, colorHex, tournamentId, tournamentName, tournamentNameEn, tournamentSlug, bib
        case raceClass = "class"
    }
}

/// Resultado de una carrera CX en la temporada (`cx_rider_season_results`).
struct CxRiderResultRow: Codable, Sendable, Identifiable {
    let raceId: String
    let slug: String
    let slugEn: String?
    let name: String
    let nameEn: String?
    let dateKey: String
    let endDateKey: String?
    let raceClass: String
    let category: String
    let countryCode: String?
    let logoUrl: String?
    let colorHex: String?
    let tournamentId: String?
    let tournamentName: String?
    let tournamentNameEn: String?
    let tournamentSlug: String?
    let rank: Int?
    let rankText: String?
    let rankTie: String?
    let irm: String?
    let timeText: String?
    let gapText: String?
    let timeSeconds: Int?
    let points: Double?
    let bonusPoints: Double?
    let bonusSeconds: Int?

    var id: String { "\(raceId)|\(category)" }
    var displayName: String {
        LocaleService.isEnglish ? (nameEn?.isEmpty == false ? nameEn! : name) : name
    }
    var isWin: Bool { rank == 1 && (irm ?? "").isEmpty }

    private enum CodingKeys: String, CodingKey {
        case raceId, slug, slugEn, name, nameEn, dateKey, endDateKey, category, countryCode
        case logoUrl, colorHex, tournamentId, tournamentName, tournamentNameEn, tournamentSlug
        case rank, rankText, rankTie, irm, timeText, gapText, timeSeconds, points, bonusPoints, bonusSeconds
        case raceClass = "class"
    }
}

// MARK: - RPCs en SupabaseService

extension SupabaseService {
    private struct CxSeasonParams: Encodable { let p_season_key: String }
    private struct CxRiderSeasonParams: Encodable { let p_rider_id: String; let p_season_key: String }
    private struct CxRiderUpcomingParams: Encodable { let p_rider_id: String }

    func cxSeasonRidersData(season: String) async throws -> Data {
        try await client.rpc("cx_season_riders", params: CxSeasonParams(p_season_key: season)).execute().data
    }

    func cxRiderProfileData(riderId: String, season: String) async throws -> Data {
        try await client.rpc("cx_rider_profile", params: CxRiderSeasonParams(p_rider_id: riderId, p_season_key: season)).execute().data
    }

    func cxRiderStandingsData(riderId: String, season: String) async throws -> Data {
        try await client.rpc("cx_rider_tournament_standings", params: CxRiderSeasonParams(p_rider_id: riderId, p_season_key: season)).execute().data
    }

    func cxRiderUpcomingData(riderId: String) async throws -> Data {
        try await client.rpc("cx_rider_upcoming_races", params: CxRiderUpcomingParams(p_rider_id: riderId)).execute().data
    }

    func cxRiderResultsData(riderId: String, season: String) async throws -> Data {
        try await client.rpc("cx_rider_season_results", params: CxRiderSeasonParams(p_rider_id: riderId, p_season_key: season)).execute().data
    }
}

// MARK: - Directorio y caché

struct CxRiderDirectory: Sendable {
    let season: String
    let riders: [CxRiderProfileRow]
    let byId: [String: CxRiderProfileRow]
    let byRoadRiderId: [String: CxRiderProfileRow]

    init(season: String, riders: [CxRiderProfileRow]) {
        self.season = season
        self.riders = riders
        var idMap: [String: CxRiderProfileRow] = [:]
        var roadMap: [String: CxRiderProfileRow] = [:]
        for rider in riders {
            idMap[rider.riderId] = rider
            if let roadId = rider.roadRiderId, !roadId.isEmpty {
                roadMap[roadId] = rider
            }
        }
        self.byId = idMap
        self.byRoadRiderId = roadMap
    }

    func hasRider(_ id: String?) -> Bool {
        guard let id, !id.isEmpty else { return false }
        return byId[id] != nil
    }

    func rider(_ id: String?) -> CxRiderProfileRow? {
        guard let id, !id.isEmpty else { return nil }
        return byId[id]
    }

    func cxRiderId(forRoadRiderId roadId: String?) -> String? {
        guard let roadId, !roadId.isEmpty else { return nil }
        return byRoadRiderId[roadId]?.riderId
    }
}

struct CxRiderSnapshot: Codable, Sendable {
    let season: String
    let profile: Data
    let standings: Data
    let upcoming: Data
    let results: Data
}

@MainActor
@Observable
final class CxRiderStore {
    static let shared = CxRiderStore()
    private(set) var directory: CxRiderDirectory?
    private var lastLoadedAt: Date?
    private var inFlight: Task<Void, Never>?

    /// Temporada CX vigente (p. ej. `2026-27`).
    static var currentSeason: String { CyclocrossLogic.season(of: DateFormatting.todayKey()) }

    private static func directoryCacheKey(_ season: String) -> String { "rider_cx_season_v1_\(season)" }
    static func detailCacheKey(_ riderId: String, season: String) -> String { "rider_detail_cx_\(season)_\(riderId)" }

    func ensureLoaded() {
        guard inFlight == nil else { return }
        if directory != nil, let lastLoadedAt, Date().timeIntervalSince(lastLoadedAt) < 1800 { return }
        inFlight = Task {
            await performLoad()
            inFlight = nil
        }
    }

    func load(force: Bool = false) async {
        if force {
            inFlight?.cancel()
            inFlight = nil
            lastLoadedAt = nil
        }
        if let inFlight {
            await inFlight.value
            return
        }
        if directory != nil, let lastLoadedAt, Date().timeIntervalSince(lastLoadedAt) < 1800 { return }
        let task = Task { await self.performLoad() }
        inFlight = task
        await task.value
        inFlight = nil
    }

    private func performLoad() async {
        let season = Self.currentSeason
        let key = Self.directoryCacheKey(season)
        if directory == nil, let cached = await CacheManager.shared.load(Data.self, forKey: key),
           let rows = try? JSONDecoder().decode([CxRiderProfileRow].self, from: cached) {
            directory = CxRiderDirectory(season: season, riders: rows)
        }
        guard let fresh = try? await SupabaseService.shared.cxSeasonRidersData(season: season),
              let rows = try? JSONDecoder().decode([CxRiderProfileRow].self, from: fresh) else { return }
        directory = CxRiderDirectory(season: season, riders: rows)
        lastLoadedAt = Date()
        await CacheManager.shared.save(fresh, forKey: key)
    }
}

enum CxRiderDetailLoader {
    @MainActor static func snapshot(riderId: String, season: String) async throws -> CxRiderSnapshot {
        let api = SupabaseService.shared
        async let profile = api.cxRiderProfileData(riderId: riderId, season: season)
        async let standings = api.cxRiderStandingsData(riderId: riderId, season: season)
        async let upcoming = api.cxRiderUpcomingData(riderId: riderId)
        async let results = api.cxRiderResultsData(riderId: riderId, season: season)
        return try await CxRiderSnapshot(
            season: season,
            profile: profile,
            standings: standings,
            upcoming: upcoming,
            results: results
        )
    }

    static func decodeList<T: Decodable>(_ type: T.Type, from data: Data) -> [T] {
        (try? JSONDecoder().decode([T].self, from: data)) ?? []
    }
}

// MARK: - Enlaces a fichas CX

/// Corredor CX que enlaza con su ficha solo si pertenece al directorio vigente (`has_cx_rider_page`).
struct CxRiderLink<Label: View>: View {
    let riderId: String?
    @ViewBuilder let label: () -> Label

    var body: some View {
        let store = CxRiderStore.shared
        let id = store.directory?.hasRider(riderId) == true ? riderId : nil
        TeamsLink(route: id.map(TeamsRoute.cxRider), label: label)
            .onAppear { store.ensureLoaded() }
    }
}

extension View {
    /// Abre la ficha CX del corredor al tocar la vista, si tiene ficha activa.
    func cxRiderLink(_ riderId: String?) -> some View {
        CxRiderLink(riderId: riderId) { self }
    }

    /// Fila de tabla CX: en ancho compacto toda la fila abre al corredor CX; en
    /// ancho regular solo el nombre enlaza.
    func cxRiderRowLink(_ riderId: String?) -> some View {
        modifier(CxRiderRowLinkModifier(riderId: riderId))
    }
}

private struct CxRiderRowLinkModifier: ViewModifier {
    let riderId: String?
    @Environment(\.horizontalSizeClass) private var sizeClass

    func body(content: Content) -> some View {
        if sizeClass == .compact {
            CxRiderLink(riderId: riderId) {
                content.environment(\.teamsLinksEnabled, false)
            }
        } else {
            content
        }
    }
}

// MARK: - Conmutador fijo «Ruta | CX»

/// Disciplina activa en una ficha de corredor dual. El orden es siempre fijo:
/// «Ruta | CX» en español y «Road | CX» en inglés.
enum RiderProfileDiscipline: Equatable {
    case road
    case cx
}

struct RiderDisciplineSwitch: View {
    let active: RiderProfileDiscipline
    let onSelect: (RiderProfileDiscipline) -> Void

    var body: some View {
        HStack(spacing: 2) {
            option(.road, LocaleService.t("Ruta", "Road"), LocaleService.t("Ficha de carretera", "Road profile"))
            option(.cx, "CX", LocaleService.t("Ficha de ciclocross", "Cyclocross profile"))
        }
        .padding(2)
        .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
        .fixedSize()
        .accessibilityElement(children: .contain)
        .accessibilityLabel(LocaleService.t("Disciplina", "Discipline"))
    }

    private func option(_ value: RiderProfileDiscipline, _ label: String, _ accessibilityName: String) -> some View {
        let isActive = value == active
        let shape = RoundedRectangle(cornerRadius: AppTheme.Radius.control)
        return Button {
            guard !isActive else { return }
            Haptics.play(.selection)
            onSelect(value)
        } label: {
            Text(label)
                .ccFont(.s14, weight: .semibold)
                .foregroundStyle(isActive ? AppTheme.onSelected : AppTheme.textMuted)
                .lineLimit(1)
                .padding(.horizontal, 9)
                .frame(minWidth: 40, minHeight: 32)
                .background(isActive ? AppTheme.selectedFill : Color.clear, in: shape)
                .minimumHitArea(CGSize(width: 40, height: 32))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(accessibilityName)
        .accessibilityAddTraits(isActive ? .isSelected : [])
    }
}

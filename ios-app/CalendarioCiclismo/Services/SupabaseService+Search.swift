import Foundation
import Supabase

/// Lecturas ligeras del índice del buscador (`SearchLogic`). Espejo de
/// `readIndex` en `js/services/search-index.js` y de `searchSource` en
/// Android (`CalendarRepository.kt`).
extension SupabaseService {

    private static let searchRaceColumns =
        "id,name,nameEn,uciCategory,gender,raceFormat,countryCode,logoUrl,hideFlag,isNoClickable,isCancelled," +
        "startDate,endDate,eventClass,startlistImportedAt,startlistProvisional"
    private static let searchDayColumns =
        "id,raceId,dateKey,isRestDay,isCancelledDay,stageNumber,startLocation,finishLocation," +
        "startLocationEn,finishLocationEn,neutralStartTimeUtc,countryCode"
    private static let searchCxColumns =
        "id,name,nameEn,class,countryCode,venue,venueEn,dateKey,endDateKey,logoUrl,isCancelled," +
        "cx_tournaments(name,nameEn,logoUrl)"

    /// Carreras de varios años, paginadas por `id`.
    func searchRaces(years: [Int]) async throws -> [SearchRaceRow] {
        var all: [SearchRaceRow] = []
        var offset = 0
        while true {
            let page: [SearchRaceRow] = try await client.from("races")
                .select(Self.searchRaceColumns)
                .in("year", values: years)
                .order("id")
                .range(from: offset, to: offset + 999)
                .execute()
                .value
            all.append(contentsOf: page)
            if page.count < 1000 { return all }
            offset += 1000
        }
    }

    /// Jornadas publicadas del rango, paginadas por `id`.
    func searchRaceDays(from startKey: String, to endKey: String) async throws -> [SearchDayRow] {
        var all: [SearchDayRow] = []
        var offset = 0
        while true {
            let page: [SearchDayRow] = try await client.from("race_days")
                .select(Self.searchDayColumns)
                .eq("editorialStatus", value: "published")
                .gte("dateKey", value: startKey)
                .lte("dateKey", value: endKey)
                .order("id")
                .range(from: offset, to: offset + 999)
                .execute()
                .value
            all.append(contentsOf: page)
            if page.count < 1000 { return all }
            offset += 1000
        }
    }

    /// Pruebas de ciclocross publicadas de todas las temporadas.
    func searchCxRaces() async throws -> [SearchCxRow] {
        var all: [SearchCxRow] = []
        var offset = 0
        while true {
            let page: [SearchCxRow] = try await client.from("cx_races")
                .select(Self.searchCxColumns)
                .eq("editorialStatus", value: "published")
                .order("id")
                .range(from: offset, to: offset + 999)
                .execute()
                .value
            all.append(contentsOf: page)
            if page.count < 1000 { return all }
            offset += 1000
        }
    }

    /// Lecturas del índice: carreras y jornadas del año anterior, el actual y el
    /// siguiente, pruebas de ciclocross y equipos del mercado. Se guardan en
    /// memoria 15 minutos; sin red se conserva la anterior.
    func searchSource(todayKey: String) async throws -> SearchSource {
        if let cached = SearchSourceCache.shared.fresh { return cached }
        do {
            let years = SearchLogic.searchYears(todayKey: todayKey)
            let season = TransfersLogic.marketSeason
            async let races = searchRaces(years: years)
            async let days = searchRaceDays(from: "\(years[0])-01-01", to: "\(years[2])-12-31")
            async let cx = searchCxRaces()
            async let seasons = teamSeasons(year: season)
            async let previous = teamSeasons(year: season - 1)
            let source = try await SearchSource(races: races, days: days, cxRaces: cx, seasons: seasons, prevSeasons: previous)
            SearchSourceCache.shared.store(source)
            return source
        } catch {
            if let stale = SearchSourceCache.shared.any { return stale }
            throw error
        }
    }
}

/// Última lectura del índice del buscador, en memoria.
@MainActor
final class SearchSourceCache {
    static let shared = SearchSourceCache()
    private static let ttl: TimeInterval = 15 * 60
    private var stored: (date: Date, source: SearchSource)?

    /// La lectura guardada, si tiene menos de 15 minutos.
    var fresh: SearchSource? {
        guard let stored, Date().timeIntervalSince(stored.date) < Self.ttl else { return nil }
        return stored.source
    }

    /// La lectura guardada, aunque haya caducado.
    var any: SearchSource? { stored?.source }

    func store(_ source: SearchSource) { stored = (Date(), source) }
}

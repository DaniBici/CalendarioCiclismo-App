import Foundation
import SwiftUI

/// Estado y carga de la pantalla Próximas (Ciclocross y Carretera).
/// Lee primero la caché local para pintar en un solo acto con los filtros
/// guardados y refresca desde Supabase en segundo plano o al tirar.
@MainActor
@Observable
final class UpcomingViewModel {
    private static let roadDaysCacheKey = "upcoming_road_days"
    private static let roadResultDayCacheKey = "upcoming_road_result_days"
    private static let roadVideoDayCacheKey = "upcoming_road_video_days"
    private static let cxVideoRaceCacheKey = "upcoming_cx_video_races"

    var todayKey: String = DateFormatting.todayKey()

    // MARK: Estado CX
    var cxRaces: [CxRace] = []
    var cxRounds: [String: CxRound] = [:]
    var cxLoaded = false
    /// Pruebas de carretera con al menos una clasificación publicada (rowCount > 0).
    var roadResultRaceIds: Set<String> = []
    /// Carreras CX con al menos un vídeo en `cx_videos`; solo se consulta para las completas.
    var cxVideoRaceIds: Set<String> = []
    var cxError: String?

    // MARK: Estado Carretera
    var roadRaces: [Race] = []
    var roadDaysByRace: [String: [UpcomingRoadDay]] = [:]
    /// Jornadas con clasificación publicada (base de `roadResultRaceIds` y de la prueba completa).
    var roadResultDayIds: Set<String> = []
    /// Jornadas con al menos un vídeo en `race_day_videos`.
    var roadVideoDayIds: Set<String> = []
    var roadLoaded = false
    var roadError: String?

    private var lastCxRefreshAt: Date?
    private var lastRoadRefreshAt: Date?

    // MARK: Franjas derivadas (reactivas a RaceFilterStore)

    var cxSections: UpcomingSections<CxRace> {
        let filter = RaceFilterStore.shared.cx
        let filtered = cxRaces.filter { filter.matches($0) }
        return UpcomingLogic.proximasCx(filtered, todayKey: todayKey, filtered: filter.isActive)
    }

    var roadSections: UpcomingSections<UpcomingRoadEvent> {
        let filter = RaceFilterStore.shared.road
        let filtered = roadRaces.filter { filter.matches($0) }
        return UpcomingLogic.proximasRoad(
            races: filtered,
            daysByRaceId: roadDaysByRace,
            todayKey: todayKey
        )
    }

    // MARK: Carga

    func load(discipline: HomeDiscipline, force: Bool = false) async {
        todayKey = DateFormatting.todayKey()
        switch discipline {
        case .cyclocross:
            await loadCx(force: force)
        case .road:
            await loadRoad(force: force)
        }
    }

    func advanceIfNewLocalDay() -> Bool {
        let nowKey = DateFormatting.todayKey()
        guard nowKey != todayKey else { return false }
        todayKey = nowKey
        return true
    }

    // MARK: CX

    private func loadCx(force: Bool) async {
        let season = CyclocrossLogic.season(of: todayKey)
        let cache = CacheManager.shared
        // 1. Pintado inmediato desde caché local si existe
        if !cxLoaded, let cached = await CyclocrossRepository.shared.cachedIndex(season: season) {
            cxRaces = cached.data
            cxRounds = CyclocrossLogic.tournamentRounds(races: cached.data, season: season)
            cxVideoRaceIds = Set((await cache.load([String].self, forKey: Self.cxVideoRaceCacheKey)) ?? [])
            cxLoaded = true
        }
        // Evitar recargas repetidas al alternar rápido entre disciplinas
        if !force, cxLoaded, let last = lastCxRefreshAt, Date().timeIntervalSince(last) < 120 {
            return
        }
        do {
            let fresh = try await CyclocrossRepository.shared.seasonIndex(season: season)
            guard !Task.isCancelled else { return }
            // Vídeos solo para las completas (material «Vídeos»); si la consulta falla, la lista va sin ellos.
            let completeIds = fresh.data.filter(UpcomingLogic.cxIsComplete).map(\.id)
            cxVideoRaceIds = (try? await SupabaseService.shared.cxRaceIdsWithVideos(raceIds: completeIds)) ?? []
            await cache.save(Array(cxVideoRaceIds), forKey: Self.cxVideoRaceCacheKey)
            cxRaces = fresh.data
            let loadedRounds = await CyclocrossRepository.shared.rounds(season: season)
            cxRounds = loadedRounds.isEmpty ? CyclocrossLogic.tournamentRounds(races: fresh.data, season: season) : loadedRounds
            cxLoaded = true
            cxError = nil
            lastCxRefreshAt = Date()
        } catch {
            if Task.isCancelled || error is CancellationError { return }
            if !cxLoaded {
                cxError = error.localizedDescription
                cxLoaded = true
            }
        }
    }

    // MARK: Carretera

    /// Años de `races` que cubren Recientes (con respaldo del año anterior) y +70 días.
    private func relevantRoadYears() -> [Int] {
        let currentYear = Int(todayKey.prefix(4)) ?? Calendar.current.component(.year, from: Date())
        let aheadKey = UpcomingLogic.addDays(todayKey, UpcomingLogic.fetchAheadDays)
        let aheadYear = Int(aheadKey.prefix(4)) ?? currentYear
        let recentKey = UpcomingLogic.addDays(todayKey, -30)
        let prevYear = Int(recentKey.prefix(4)) ?? currentYear
        var years = Set([currentYear, aheadYear])
        if prevYear < currentYear { years.insert(prevYear) }
        return years.sorted()
    }

    private func loadRoad(force: Bool) async {
        let years = relevantRoadYears()
        let cache = CacheManager.shared

        // 1. Lectura inmediata desde caché local
        if !roadLoaded {
            var cachedRaces: [Race] = []
            for year in years {
                if let list = await cache.load([Race].self, forKey: CacheManager.seasonKey(year)) {
                    cachedRaces.append(contentsOf: list)
                }
            }
            // Sin la caché de jornadas (primer arranque con la de carreras ya llena por Temporada) no se pinta
            // desde caché: los materiales salen de las jornadas y aparecerían en un segundo paso.
            let cachedDays = await cache.load([UpcomingRoadDay].self, forKey: Self.roadDaysCacheKey)
            if !cachedRaces.isEmpty, let cachedDays {
                roadRaces = deduplicateRaces(cachedRaces)
                roadDaysByRace = groupDaysByRace(cachedDays)
                // Los conjuntos de la última carga evitan que el primer pintado oculte o cambie TV y Vídeos.
                roadResultDayIds = Set((await cache.load([String].self, forKey: Self.roadResultDayCacheKey)) ?? [])
                roadVideoDayIds = Set((await cache.load([String].self, forKey: Self.roadVideoDayCacheKey)) ?? [])
                roadResultRaceIds = Set(cachedDays.filter { roadResultDayIds.contains($0.id) }.compactMap(\.raceId))
                roadLoaded = true
            }
        }

        if !force, roadLoaded, let last = lastRoadRefreshAt, Date().timeIntervalSince(last) < 120 {
            return
        }

        let fromKey = UpcomingLogic.addDays(todayKey, -5)
        let toKey = UpcomingLogic.addDays(todayKey, UpcomingLogic.fetchAheadDays)
        do {
            async let daysTask = SupabaseService.shared.upcomingRoadDays(from: fromKey, to: toKey, forceNetwork: force)
            var fetchedRaces: [Race] = []
            for year in years {
                let list = try await SupabaseService.shared.racesByYear(year, forceNetwork: force)
                await cache.save(list, forKey: CacheManager.seasonKey(year))
                fetchedRaces.append(contentsOf: list)
            }
            let fetchedDays = try await daysTask
            guard !Task.isCancelled else { return }
            let daysRaceIds = Array(Set(fetchedDays.compactMap(\.raceId)))
            // Vídeos de las jornadas en paralelo; si la consulta falla, la página va sin el material «Vídeos».
            async let videoDaysReq = try? await SupabaseService.shared.raceDayIdsWithVideos(dayIds: fetchedDays.map(\.id))
            let fetchedStages = (try? await SupabaseService.shared.raceUciStages(raceIds: daysRaceIds)) ?? []
            let videoDayIds = (await videoDaysReq) ?? []
            await cache.save(fetchedDays, forKey: Self.roadDaysCacheKey)
            roadRaces = deduplicateRaces(fetchedRaces)
            roadDaysByRace = groupDaysByRace(fetchedDays)
            // Regla por jornada publicada (igual que Android y web): una clasificación con su raceDayId,
            // o sin él y con el mismo stageNumber.
            let stagesByRace = Dictionary(grouping: fetchedStages.filter { $0.rowCount > 0 }, by: \.raceId)
            let resultDayIds = Set(fetchedDays.compactMap { day -> String? in
                guard let raceId = day.raceId, let stages = stagesByRace[raceId] else { return nil }
                let hasStage = stages.contains { $0.raceDayId == day.id || ($0.raceDayId == nil && $0.stageNumber == day.stageNumber) }
                return hasStage ? day.id : nil
            })
            roadResultDayIds = resultDayIds
            roadResultRaceIds = Set(fetchedDays.compactMap { day in resultDayIds.contains(day.id) ? day.raceId : nil })
            roadVideoDayIds = videoDayIds
            await cache.save(Array(resultDayIds), forKey: Self.roadResultDayCacheKey)
            await cache.save(Array(videoDayIds), forKey: Self.roadVideoDayCacheKey)
            roadLoaded = true
            roadError = nil
            lastRoadRefreshAt = Date()
        } catch {
            if Task.isCancelled || error is CancellationError { return }
            if !roadLoaded {
                roadError = error.localizedDescription
                roadLoaded = true
            }
        }
    }

    private func deduplicateRaces(_ races: [Race]) -> [Race] {
        var seen = Set<String>()
        return races.filter { seen.insert($0.id).inserted }
    }

    private func groupDaysByRace(_ days: [UpcomingRoadDay]) -> [String: [UpcomingRoadDay]] {
        var map: [String: [UpcomingRoadDay]] = [:]
        for day in days {
            guard let raceId = day.raceId else { continue }
            map[raceId, default: []].append(day)
        }
        return map
    }
}

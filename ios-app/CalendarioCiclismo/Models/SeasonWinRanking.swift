import Foundation

/// Fila de `season_win_ranking`: un corredor o un equipo con sus victorias de la
/// temporada por categoría UCI de la carrera (`[generales, etapas, un día]`).
struct SeasonWinRankingRow: Decodable, Identifiable {
    let gender: String
    /// `rider` o `team`.
    let entity: String
    let id: String
    let firstName: String?
    let lastName: String?
    let teamId: String?
    let teamName: String?
    let countryCode: String?
    let wins: [String: [Int]]

    var name: String {
        entity == "team" ? teamName ?? "" : [firstName, lastName].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
    }
}

/// Puesto del ránking de victorias.
struct SeasonWinRankingItem: Identifiable {
    let row: SeasonWinRankingRow
    let rank: Int
    let gc: Int
    let stages: Int
    let oneDay: Int

    var id: String { row.id }
    var total: Int { gc + stages + oneDay }
}

/// Espejo de `winRanking` en `js/results/wins.js` y de `SeasonWinRankingLogic` en Android.
enum SeasonWinRankingLogic {
    /// Temporadas a elegir; abre en la más reciente con victorias.
    static var seasons: [Int] { [TeamsLogic.season, TeamsLogic.season - 1] }

    /// Si el año nuevo llega vacío, cae al anterior mientras no haya victorias.
    static func fallbackSeason(for season: Int, rows: [SeasonWinRankingRow]) -> Int? {
        guard season == seasons.first, rows.isEmpty, seasons.count > 1 else { return nil }
        return seasons[1]
    }

    /// Clasificación de `entity` en un género con los niveles marcados en los
    /// filtros. Con todos, cuenta todo, también las categorías sin nivel. A igual
    /// número de victorias comparten puesto, con más generales y pruebas de un día
    /// por delante.
    static func ranking(
        _ rows: [SeasonWinRankingRow], gender: String, entity: String, levels: Set<String>
    ) -> [SeasonWinRankingItem] {
        let all = levels.count == RoadRaceFilter.allLevels.count
        var items: [SeasonWinRankingItem] = []
        for row in rows where row.gender == gender && row.entity == entity {
            var sum = [0, 0, 0]
            for (category, counts) in row.wins where all || RoadRaceFilter.level(category: category).map(levels.contains) == true {
                for (kind, count) in counts.prefix(3).enumerated() { sum[kind] += count }
            }
            guard sum.reduce(0, +) > 0 else { continue }
            items.append(SeasonWinRankingItem(row: row, rank: 0, gc: sum[0], stages: sum[1], oneDay: sum[2]))
        }
        items.sort { a, b in
            if a.total != b.total { return a.total > b.total }
            if a.gc != b.gc { return a.gc > b.gc }
            if a.oneDay != b.oneDay { return a.oneDay > b.oneDay }
            return a.row.name.localizedStandardCompare(b.row.name) == .orderedAscending
        }
        var rank = 0
        return items.enumerated().map { index, item in
            if index == 0 || items[index - 1].total != item.total { rank = index + 1 }
            return SeasonWinRankingItem(row: item.row, rank: rank, gc: item.gc, stages: item.stages, oneDay: item.oneDay)
        }
    }
}

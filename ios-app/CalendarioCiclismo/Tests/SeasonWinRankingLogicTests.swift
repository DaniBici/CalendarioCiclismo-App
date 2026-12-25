import XCTest
@testable import CalendarioCiclismo

/// Mismos casos que `js/__tests__/wins.test.js` y `SeasonWinRankingLogicTest` en Android.
final class SeasonWinRankingLogicTests: XCTestCase {
    private func row(_ name: String, _ wins: [String: [Int]], gender: String = "male", entity: String = "rider") -> SeasonWinRankingRow {
        SeasonWinRankingRow(
            gender: gender, entity: entity, id: name, firstName: nil, lastName: name,
            teamId: nil, teamName: name, countryCode: nil, wins: wins
        )
    }

    /// `[generales, etapas, un día]` por categoría UCI de la carrera.
    private var rows: [SeasonWinRankingRow] {
        [
            row("Ana", ["2.UWT": [0, 3, 0], "1.2": [0, 0, 1]]),
            row("Bea", ["1.UWT": [0, 0, 2], "CN": [0, 0, 1], "2.1": [1, 0, 0]]),
            row("Cruz", ["2.2": [0, 1, 0]]),
            row("Equipo", ["1.UWT": [0, 0, 9]], entity: "team"),
            row("Femenina", ["1.WWT": [0, 0, 9]], gender: "female"),
        ]
    }

    private func resumen(_ levels: Set<String>) -> [String] {
        SeasonWinRankingLogic.ranking(rows, gender: "male", entity: "rider", levels: levels)
            .map { "\($0.rank) \($0.row.name) \($0.gc)-\($0.stages)-\($0.oneDay)" }
    }

    func testSinFiltroCuentaTodoYElEmpateComparteElPuesto() {
        XCTAssertEqual(resumen(Set(RoadRaceFilter.allLevels)), ["1 Bea 1-0-3", "1 Ana 0-3-1", "3 Cruz 0-1-0"])
    }

    func testConFiltroSumaSoloSusCategorias() {
        XCTAssertEqual(resumen(["wt"]), ["1 Ana 0-3-0", "2 Bea 0-0-2"])
        XCTAssertEqual(resumen(["champ", "dev"]), ["1 Ana 0-0-1", "1 Bea 0-0-1", "1 Cruz 0-1-0"])
    }
}

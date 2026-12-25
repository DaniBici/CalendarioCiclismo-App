import XCTest
@testable import CalendarioCiclismo

final class ChampionshipsConfigTests: XCTestCase {

    // MARK: - Clasificación de slot (espejo de championshipSlot web)

    func test_slot() {
        let cases: [(name: String, gender: String?, primaryType: String?, slot: ChampionshipsConfig.Slot)] = [
            ("Campeonato de España de ruta", nil, nil, .lineaMasc),
            ("Campeonato de España CRI", nil, nil, .criMasc),
            ("Campeonato Nacional contrarreloj", nil, nil, .criMasc),
            ("Campeonato de Francia femenino", nil, nil, .lineaFem),
            ("Championnat de France", "female", nil, .lineaFem),
            ("Campeonato de Italia sub-23", nil, nil, .lineaSub23M),
            ("Campeonato U23 CRI femenino", nil, nil, .criSub23F),
            ("Campeonato de Bélgica", nil, "itt", .criMasc),
            // Nombre dice "línea" → ruta, aunque primaryType sea itt.
            ("Campeonato de Bélgica en línea", nil, "itt", .lineaMasc),
        ]
        for c in cases {
            let race = makeRace(name: c.name, gender: c.gender)
            XCTAssertEqual(ChampionshipsConfig.slot(race: race, rd: makeRaceDay(primaryType: c.primaryType)), c.slot, c.name)
        }
    }

    // MARK: - Ediciones por año

    func test_activeEditionFollowsMadridYear() {
        let iso = ISO8601DateFormatter()
        // 31-dic 23:30 UTC ya es 1-ene en Madrid.
        XCTAssertEqual(ChampionshipsConfig.activeEdition(now: iso.date(from: "2026-12-31T22:59:00Z")!).year, 2026)
        XCTAssertEqual(ChampionshipsConfig.activeEdition(now: iso.date(from: "2026-12-31T23:30:00Z")!).year, 2027)
        XCTAssertEqual(ChampionshipsConfig.activeEdition(now: iso.date(from: "2030-06-23T10:00:00Z")!).year, 2027)
    }

    func test_editionDatesCoverSevenDays() {
        for edition in ChampionshipsConfig.editions {
            XCTAssertEqual(edition.dates.count, 7)
            XCTAssertTrue(edition.dates.contains(edition.rangeStart))
            XCTAssertTrue(edition.dates.contains(edition.rangeEnd))
            XCTAssertTrue(edition.dates.contains(edition.todayFilterStart))
        }
    }

    // MARK: - Helpers

    private func makeRace(name: String, gender: String? = nil, country: String = "ES") -> Race {
        Race(
            id: UUID().uuidString, name: name, nameEn: nil,
            uciCategory: "CN", gender: gender, raceFormat: "one_day",
            countryCode: country, colorHex: nil, logoUrl: nil, websiteUrl: nil,
            hideFlag: false, isGrandTour: false,
            isCancelled: false, startDate: "2026-06-27", endDate: "2026-06-27",
            year: 2026, slug: nil, originalName: nil, startlistImportedAt: nil,
            startlistProvisional: nil
        )
    }

    private func makeRaceDay(primaryType: String? = nil) -> RaceDay {
        RaceDay(
            id: UUID().uuidString, raceId: nil, dateKey: "2026-06-27", slug: nil,
            isRestDay: false, isCancelledDay: false, stageNumber: nil,
            startLocation: nil, finishLocation: nil, distanceKm: nil,
            primaryType: primaryType, secondaryType: nil,
            neutralStartTimeUtc: nil, estimatedFinishTimeUtc: nil,
            tvStatus: nil, description: nil, bonuses: nil, notes: nil,
            editorialStatus: "published", hasAssets: false,
            updatedAt: nil, countryCode: nil
        )
    }
}

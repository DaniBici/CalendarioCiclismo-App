import Foundation

/// Carrera profesional de ciclismo (tabla `races` en Supabase).
struct Race: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let nameEn: String?
    let uciCategory: String?
    let gender: String?
    let raceFormat: String?
    let countryCode: String?
    let colorHex: String?
    let logoUrl: String?
    let websiteUrl: String?
    let hideFlag: Bool
    let isGrandTour: Bool
    let isCancelled: Bool
    let startDate: String?   // YYYY-MM-DD
    let endDate: String?     // YYYY-MM-DD
    let year: Int?
    let slug: String?
    let originalName: String?
    let startlistImportedAt: String?
    let startlistProvisional: Bool?
    /// Nota de la lista de salida (`startlistScore`, `startlistGrade` S–F) y
    /// clave del orden Nivel de Hoy (`levelSortIndex`). Las calcula la base;
    /// nulas fuera del alcance o en cachés anteriores a la 5.3.
    var startlistScore: Int? = nil
    var startlistGrade: String? = nil
    var startlistScoreRankingDate: String? = nil
    var startlistScoreFrozen: Bool? = nil
    var levelSortIndex: Double? = nil
    /// Clase UCI del evento cuando difiere de la de la prueba (`races.eventClass`):
    /// JO (Juegos Olímpicos), JC (juegos continentales) o JR (juegos regionales).
    /// Al decodificar pasa a `uciCategory`, que la base conserva en WC o 1.2 para
    /// las versiones anteriores a la 5.6.1. Espejo de `applyEventClass` (`js/supabase-client.js`).
    var eventClass: String? = nil

    // La igualdad es la sintetizada, con todos los campos: con solo el `id`,
    // SwiftUI no repintaba una carrera guardada que pasaba a cancelada o
    // cambiaba de fechas al llegar de la red.
    func hash(into hasher: inout Hasher) {
        hasher.combine(id)
    }

    // MARK: - Computed

    var isStageRace: Bool { raceFormat == "stage_race" }
    var isOneDay: Bool { raceFormat == "one_day" }
    var isFemale: Bool { gender == "female" }

    /// Nombre localizado según el idioma activo o el idioma del dispositivo.
    /// Muestra `nameEn` si el usuario tiene Premium+inglés O si el dispositivo
    /// está configurado en un idioma no español.
    var localizedName: String {
        if LocaleService.shouldShowEnglishContent, let en = nameEn, !en.isEmpty { return en }
        return name
    }

    /// Duración en días de la carrera.
    var durationDays: Int? {
        guard let s = startDate, let e = endDate,
              let start = DateFormatting.date(from: s),
              let end = DateFormatting.date(from: e) else { return nil }
        return Calendar.current.dateComponents([.day], from: start, to: end).day.map { $0 + 1 }
    }
}

// Decodificación con `eventClass`: igual que la sintetizada, salvo que una
// carrera con JO, JC o JR lleva esa clase en `uciCategory`. En una extensión para
// conservar el inicializador por miembros.
extension Race {
    private enum CodingKeys: String, CodingKey {
        case id, name, nameEn, uciCategory, gender, raceFormat, countryCode, colorHex, logoUrl, websiteUrl
        case hideFlag, isGrandTour, isCancelled, startDate, endDate, year, slug, originalName
        case startlistImportedAt, startlistProvisional
        case startlistScore, startlistGrade, startlistScoreRankingDate, startlistScoreFrozen, levelSortIndex
        case eventClass
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let eventClass = try c.decodeIfPresent(String.self, forKey: .eventClass)
        let uciClass = try c.decodeIfPresent(String.self, forKey: .uciCategory)
        self.init(
            id: try c.decode(String.self, forKey: .id),
            name: try c.decode(String.self, forKey: .name),
            nameEn: try c.decodeIfPresent(String.self, forKey: .nameEn),
            uciCategory: eventClass ?? uciClass,
            gender: try c.decodeIfPresent(String.self, forKey: .gender),
            raceFormat: try c.decodeIfPresent(String.self, forKey: .raceFormat),
            countryCode: try c.decodeIfPresent(String.self, forKey: .countryCode),
            colorHex: try c.decodeIfPresent(String.self, forKey: .colorHex),
            logoUrl: try c.decodeIfPresent(String.self, forKey: .logoUrl),
            websiteUrl: try c.decodeIfPresent(String.self, forKey: .websiteUrl),
            hideFlag: try c.decode(Bool.self, forKey: .hideFlag),
            isGrandTour: try c.decode(Bool.self, forKey: .isGrandTour),
            isCancelled: try c.decode(Bool.self, forKey: .isCancelled),
            startDate: try c.decodeIfPresent(String.self, forKey: .startDate),
            endDate: try c.decodeIfPresent(String.self, forKey: .endDate),
            year: try c.decodeIfPresent(Int.self, forKey: .year),
            slug: try c.decodeIfPresent(String.self, forKey: .slug),
            originalName: try c.decodeIfPresent(String.self, forKey: .originalName),
            startlistImportedAt: try c.decodeIfPresent(String.self, forKey: .startlistImportedAt),
            startlistProvisional: try c.decodeIfPresent(Bool.self, forKey: .startlistProvisional),
            startlistScore: try c.decodeIfPresent(Int.self, forKey: .startlistScore),
            startlistGrade: try c.decodeIfPresent(String.self, forKey: .startlistGrade),
            startlistScoreRankingDate: try c.decodeIfPresent(String.self, forKey: .startlistScoreRankingDate),
            startlistScoreFrozen: try c.decodeIfPresent(Bool.self, forKey: .startlistScoreFrozen),
            levelSortIndex: try c.decodeIfPresent(Double.self, forKey: .levelSortIndex),
            eventClass: eventClass
        )
    }
}

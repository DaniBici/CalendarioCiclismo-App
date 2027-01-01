import Foundation

struct CxTournament: Codable, Sendable, Identifiable {
    let id: String
    let name: String
    let nameEn: String?
    let slug: String
    let colorHex: String?
    let logoUrl: String?
    let pointsScheme: CxPointsScheme?
    let seasonKey: String?
}

struct CxPointsScheme: Codable, Sendable {
    let categories: [String: CxPointsCategory]?
}

struct CxPointsCategory: Codable, Sendable {
    let mode: String?
    let extras: CxPointsExtras?
}
struct CxPointsExtras: Codable, Sendable {
    let derived: CxPointsDerived?
    var externalRounds: [CxExternalRound]? = nil
}
struct CxPointsDerived: Codable, Sendable { let fromCategory: String? }
struct CxExternalRound: Codable, Sendable { let raceId: String? }
/// Fila mínima para leer las rondas externas (`extras.externalRounds`) de cada torneo.
struct CxTournamentSchemeRow: Codable, Sendable {
    let id: String
    let pointsScheme: CxPointsScheme?
}
struct CxStandingState: Codable, Sendable {
    let category: String
    let status: String
    let roundIds: [String]
    /// Desglose por ronda de la general calculada; nil si falta o no se
    /// puede decodificar (no invalida el estado).
    var breakdown: [CxStandingBreakdownEntry]? = nil
}

extension CxStandingState {
    enum CodingKeys: String, CodingKey { case category, status, roundIds, breakdown }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        category = try values.decode(String.self, forKey: .category)
        status = try values.decode(String.self, forKey: .status)
        roundIds = try values.decode([String].self, forKey: .roundIds)
        breakdown = (try? values.decodeIfPresent([CxStandingBreakdownEntry].self, forKey: .breakdown)) ?? nil
    }
}

/// Fila del desglose de una general por puntos: aportación de cada ronda.
struct CxStandingBreakdownEntry: Codable, Sendable {
    let globalRiderId: String
    let eligible: Bool?
    let rounds: [CxStandingRound]
}

struct CxStandingRound: Codable, Sendable {
    let raceId: String
    /// Puntos de la ronda; el motor los publica como decimal en texto ("40").
    let points: Double?
    let retained: Bool?
    let missing: Bool?
    let sourceRank: Int?

    enum CodingKeys: String, CodingKey { case raceId, points, retained, missing, sourceRank }

    init(raceId: String, points: Double?, retained: Bool? = nil, missing: Bool? = nil, sourceRank: Int? = nil) {
        self.raceId = raceId
        self.points = points
        self.retained = retained
        self.missing = missing
        self.sourceRank = sourceRank
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        raceId = try values.decode(String.self, forKey: .raceId)
        if let number = try? values.decodeIfPresent(Double.self, forKey: .points) {
            points = number
        } else if let text = try? values.decodeIfPresent(String.self, forKey: .points) {
            points = Double(text.trimmingCharacters(in: .whitespaces))
        } else {
            points = nil
        }
        retained = try? values.decodeIfPresent(Bool.self, forKey: .retained)
        missing = try? values.decodeIfPresent(Bool.self, forKey: .missing)
        sourceRank = try? values.decodeIfPresent(Int.self, forKey: .sourceRank)
    }
}

/// Carrera de un torneo reducida a lo que necesitan las columnas de ronda de
/// la general: enlace a la ficha y nombre accesible.
struct CxRaceRef: Codable, Sendable, Identifiable {
    let id: String
    let name: String
    let nameEn: String?
    let raceClass: String
    /// Fecha de la prueba (AAAA-MM-DD): lista de pruebas de la general.
    var dateKey: String? = nil

    enum CodingKeys: String, CodingKey {
        case id, name, nameEn, dateKey
        case raceClass = "class"
    }
}

/// Generales publicadas de un torneo para su página de serie.
struct CxTournamentStandings: Sendable {
    let pointsScheme: CxPointsScheme?
    let states: [CxStandingState]
    let standings: [CxStanding]
    let teams: [CxTeam]
    let races: [CxRaceRef]
}

/// Fila mínima para numerar las rondas de un torneo; espejo del select ligero web.
struct CxRoundEntry: Codable, Sendable {
    let dateKey: String?
    let startTimeUtc: String?
}

struct CxRoundRow: Codable, Sendable {
    let id: String
    let tournamentId: String?
    let dateKey: String
    let seasonKey: String?
    var isCancelled: Bool? = nil
    let cx_race_categories: [CxRoundEntry]
    enum CodingKeys: String, CodingKey {
        case id, tournamentId, dateKey, seasonKey, isCancelled
        case cx_race_categories = "cx_race_categories"
    }
}

/// Número de prueba de una carrera dentro de su torneo (1-indexado).
struct CxRound: Equatable, Sendable {
    let n: Int
    let total: Int
}

/// Evidencia mínima de resultados de una categoría CX (JSONB `resultsEvidence`).
/// `partial == true` marca una clasificación live de meta todavía en curso.
struct CxResultsEvidence: Codable, Sendable, Equatable {
    let partial: Bool?
    let inputSource: String?
}

struct CxCategory: Codable, Sendable, Identifiable {
    var id: String { category }
    let category: String
    let startTimeUtc: String?
    let dateKey: String?
    let sortOrder: Int
    let isCancelled: Bool
    let resultsStatus: String
    var resultsEvidence: CxResultsEvidence? = nil
    let winnerName: String?
    /// Empate en la primera plaza: `winnerName` lleva los nombres unidos por « / ».
    var winnerTie: String? = nil
    let durationFormat: String?
    let durationRuleVersion: String?
    let durationMinutes: Int?
    let durationRuleSourceUrl: String?
    let startlistImportedAt: String?
    /// Filas rank 1 de cx_results de la categoría, solo en la consulta por
    /// meses (Últimos resultados). Nil en el resto y en cachés anteriores.
    var cx_results: [CxWinnerResult]? = nil

    /// Equipo del ganador: el de la fila rank 1 del ganador publicado o, sin
    /// ella, el de la primera con equipo. Espejo de `resolveCxWinnerTeams` web.
    var winnerTeam: String? {
        if winnerTie != nil { return nil }
        let rows = (cx_results ?? []).filter { !($0.teamName ?? "").trimmingCharacters(in: .whitespaces).isEmpty }
        let row = rows.first { $0.riderDisplay == winnerName } ?? rows.first
        return row?.teamName?.trimmingCharacters(in: .whitespaces)
    }

    /// País del ganador (ISO-2) desde la fila rank 1 de cx_results.
    var winnerCountryCode: String? {
        if winnerTie != nil { return nil }
        let rows = (cx_results ?? []).filter { !($0.isoCode2 ?? "").trimmingCharacters(in: .whitespaces).isEmpty }
        let row = rows.first { $0.riderDisplay == winnerName } ?? rows.first
        return row?.isoCode2?.trimmingCharacters(in: .whitespaces)
    }
}

/// Fila rank 1 de cx_results embebida en su categoría: ganador, equipo y país.
struct CxWinnerResult: Codable, Sendable {
    let riderDisplay: String?
    let teamName: String?
    let isoCode2: String?
}

/// Documento de carrera CX (Libro de Ruta / Mapa); espejo de la tabla `assets`
/// con `"cxRaceId"`. Los campos son opcionales para tolerar payloads parciales.
struct CxAsset: Codable, Sendable, Identifiable {
    var id: String { id_ ?? type ?? url ?? "" }
    let id_: String?
    let type: String?
    let url: String?

    enum CodingKeys: String, CodingKey { case id_ = "id", type, url }
}

struct CxRace: Codable, Sendable, Identifiable {
    let id: String
    let name: String
    let nameEn: String?
    let slug: String
    let slugEn: String?
    let seasonKey: String
    let dateKey: String
    let endDateKey: String?
    let raceClass: String
    let countryCode: String?
    let venue: String?
    let tournamentId: String?
    let colorHex: String?
    let logoUrl: String?
    let websiteUrl: String?
    let timezone: String?
    let isCancelled: Bool
    let assets: [CxAsset]?
    let tournament: CxTournament?
    var categories: [CxCategory]
    /// Emisiones de la prueba en la consulta de la agenda (badge de TV de la
    /// tarjeta). Nil en la ficha, que las lee aparte, y en cachés anteriores.
    var broadcasts: [CxBroadcast]? = nil
    /// Vídeos de la prueba en la consulta de la agenda (badge de resumen de la
    /// tarjeta). Nil en la ficha, que los lee aparte, y en cachés anteriores.
    var videos: [CxVideo]? = nil
    /// Estado de TV de la prueba, con la semántica de `race_days."tvStatus"`:
    /// `confirmed_time`, `confirmed_notime`, `pending`, `none` o
    /// `unavailable_es`. Nil sin información y en cachés anteriores.
    var tvStatus: String? = nil
    /// Sede en inglés (Amberes → Antwerpen); nil si coincide con `venue` y en
    /// cachés anteriores. Se muestra con `CyclocrossPresentation.venue`.
    var venueEn: String? = nil

    enum CodingKeys: String, CodingKey {
        case id, name, nameEn, slug, slugEn, seasonKey, dateKey, endDateKey
        case raceClass = "class"
        case countryCode, venue, venueEn, tournamentId, colorHex, logoUrl, websiteUrl, timezone, isCancelled, tvStatus
        case assets
        case tournament = "cx_tournaments"
        case categories = "cx_race_categories"
        case broadcasts = "cx_broadcasts"
        case videos = "cx_videos"
    }
}

struct CxStartlistRider: Codable, Sendable, Identifiable {
    let id: String
    let raceId: String
    let category: String
    let bib: String?
    let firstName: String
    let lastName: String
    let countryCode: String?
    let teamId: String?
    let globalRiderId: String?
    let sortOrder: Int
}

/// Identidad cromática alineada con carretera (teams). Los campos son
/// opcionales para decodificar cachés anteriores; los ausentes equivalen a la
/// paleta neutra de la base de datos, que no produce cuadrado visible.
struct CxTeam: Codable, Sendable, Identifiable {
    let id: String
    let name: String
    let uciCode: String
    let colorHex: String
    let countryCode: String?
    let headerBg: String?
    let headerText: String?
    let badgeTorsoCenter: String?
    let badgeTorsoSides: String?
    let badgeInnerCircle: String?
    let badgeShorts: String?
    let nameAliases: [String]?

    /// Equipo en el modelo de carretera: resultados, generales y dorsales CX
    /// usan `findMatchingTeam`, `hasVisibleBadge` y `TeamColorBands` de ruta.
    /// Los colores ausentes toman la paleta neutra de la base de datos.
    var roadTeam: Team {
        Team(id: id, name: name,
             badgeTorsoCenter: badgeTorsoCenter ?? "#ffffff",
             badgeTorsoSides: badgeTorsoSides ?? "#000000",
             badgeShorts: badgeShorts ?? "#000000",
             badgeInnerCircle: badgeInnerCircle,
             headerBg: headerBg ?? "#1f2937",
             headerText: headerText ?? "#ffffff",
             nameAliases: nameAliases?.joined(separator: "\n"))
    }
}

struct CxResult: Codable, Sendable, Identifiable {
    let id: Int64
    let raceId: String
    let category: String
    let rank: Int?
    let rankText: String?
    let bib: String?
    let riderDisplay: String
    let teamName: String?
    let isoCode2: String?
    let timeText: String?
    let gapText: String?
    let points: Double?
    let bonusPoints: Double?
    let timeSeconds: Int64?
    let bonusSeconds: Int?
    let irm: String?
    var rankTie: String? = nil
    var globalRiderId: String? = nil
    let sortOrder: Int
}

struct CxStanding: Codable, Sendable, Identifiable {
    let id: String
    let tournamentId: String
    let seasonKey: String
    let category: String
    let rank: Int
    let riderDisplay: String
    let teamName: String?
    let isoCode2: String?
    let points: Double?
    let timeSeconds: Int64?
    /// Identidad del corredor para casar la fila con el desglose por ronda.
    var globalRiderId: String? = nil
    var sortOrder: Int? = nil
}

/// Fila de una instantánea de general por prueba (`cx_race_standings.rows`).
struct CxRaceStandingRow: Decodable, Sendable {
    let rank: Int
    let riderDisplay: String
    let teamName: String?
    let isoCode2: String?
    let points: Double?
    let timeSeconds: Int64?
    let globalRiderId: String?

    enum CodingKeys: String, CodingKey {
        case rank, riderDisplay, teamName, isoCode2, points, timeSeconds, globalRiderId
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        rank = try values.decode(Int.self, forKey: .rank)
        riderDisplay = try values.decode(String.self, forKey: .riderDisplay)
        teamName = try values.decodeIfPresent(String.self, forKey: .teamName)
        isoCode2 = try values.decodeIfPresent(String.self, forKey: .isoCode2)
        globalRiderId = try values.decodeIfPresent(String.self, forKey: .globalRiderId)
        if let number = try? values.decodeIfPresent(Double.self, forKey: .points) {
            points = number
        } else if let text = try? values.decodeIfPresent(String.self, forKey: .points) {
            points = Double(text.trimmingCharacters(in: .whitespaces))
        } else {
            points = nil
        }
        if let number = try? values.decodeIfPresent(Int64.self, forKey: .timeSeconds) {
            timeSeconds = number
        } else if let text = try? values.decodeIfPresent(String.self, forKey: .timeSeconds) {
            timeSeconds = Int64(text.trimmingCharacters(in: .whitespaces))
        } else {
            timeSeconds = nil
        }
    }
}

/// Instantánea de la general de un torneo al término de una prueba (`cx_race_standings`).
struct CxRaceStandingSnapshot: Decodable, Sendable {
    let tournamentId: String
    let seasonKey: String
    let raceId: String
    let category: String
    let status: String
    let roundIds: [String]
    let rows: [CxRaceStandingRow]
    let breakdown: [CxStandingBreakdownEntry]?

    enum CodingKeys: String, CodingKey {
        case tournamentId, seasonKey, raceId, category, status, roundIds, rows, breakdown
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        tournamentId = try values.decode(String.self, forKey: .tournamentId)
        seasonKey = try values.decode(String.self, forKey: .seasonKey)
        raceId = try values.decode(String.self, forKey: .raceId)
        category = try values.decode(String.self, forKey: .category)
        status = try values.decode(String.self, forKey: .status)
        roundIds = try values.decode([String].self, forKey: .roundIds)
        rows = try values.decode([CxRaceStandingRow].self, forKey: .rows)
        breakdown = (try? values.decodeIfPresent([CxStandingBreakdownEntry].self, forKey: .breakdown)) ?? nil
    }

    var standingState: CxStandingState {
        CxStandingState(category: category, status: status, roundIds: roundIds, breakdown: breakdown)
    }

    var standings: [CxStanding] {
        rows.enumerated().map { index, row in
            CxStanding(
                id: "\(tournamentId):\(raceId):\(category):\(row.globalRiderId ?? String(index))",
                tournamentId: tournamentId,
                seasonKey: seasonKey,
                category: category,
                rank: row.rank,
                riderDisplay: row.riderDisplay,
                teamName: row.teamName,
                isoCode2: row.isoCode2,
                points: row.points,
                timeSeconds: row.timeSeconds,
                globalRiderId: row.globalRiderId,
                sortOrder: index
            )
        }
    }
}

struct CxBroadcast: Codable, Sendable, Identifiable {
    let id: String
    let raceId: String
    let category: String?
    let channel: String?
    let startTimeUtc: String?
    let url: String?
    let note: String?
    let country: String?
    let sortOrder: Int
    let showInRevive: Bool
    let isSporza: Bool
    /// Inserción permitida según oEmbed; nil sin verificar.
    let embeddable: Bool?

    enum CodingKeys: String, CodingKey {
        case id, raceId, category, channel, startTimeUtc, url, note, country, sortOrder, showInRevive, isSporza, embeddable
    }

    // Los indicadores de emisión toleran su ausencia (paridad con los valores
    // por defecto de Android y con `showInRevive` opcional de carretera):
    // un payload parcial o una caché anterior no deben impedir abrir la ficha.
    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        id = try values.decode(String.self, forKey: .id)
        raceId = try values.decode(String.self, forKey: .raceId)
        category = try values.decodeIfPresent(String.self, forKey: .category)
        channel = try values.decodeIfPresent(String.self, forKey: .channel)
        startTimeUtc = try values.decodeIfPresent(String.self, forKey: .startTimeUtc)
        url = try values.decodeIfPresent(String.self, forKey: .url)
        note = try values.decodeIfPresent(String.self, forKey: .note)
        country = try values.decodeIfPresent(String.self, forKey: .country)
        sortOrder = try values.decodeIfPresent(Int.self, forKey: .sortOrder) ?? 0
        showInRevive = try values.decodeIfPresent(Bool.self, forKey: .showInRevive) ?? false
        isSporza = try values.decodeIfPresent(Bool.self, forKey: .isSporza) ?? false
        embeddable = try values.decodeIfPresent(Bool.self, forKey: .embeddable)
    }
}

struct CxVideo: Codable, Sendable, Identifiable {
    let id: String
    let raceId: String
    let category: String?
    let title: String
    let titleEn: String?
    let url: String
    let sortOrder: Int
    /// Emisor del vídeo (canal de YouTube, cadena); nil sin identificar.
    var channel: String? = nil
}

struct CxDetail: Codable, Sendable {
    let race: CxRace
    let startlist: [CxStartlistRider]
    let results: [CxResult]
    let broadcasts: [CxBroadcast]
    let videos: [CxVideo]
    let teams: [CxTeam]
    let standings: [CxStanding]
    var standingsState: [CxStandingState]? = nil
    var assets: [CxAsset]? = nil
    /// Carreras publicadas del torneo: cabeceras de las columnas de ronda.
    var tournamentRaces: [CxRaceRef]? = nil
}

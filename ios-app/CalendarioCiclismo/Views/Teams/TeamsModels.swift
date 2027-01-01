import Foundation

// Modelos de Equipos y Corredores (6.0), decodificados de las lecturas de
// `20261220172739_equipos_corredores_lecturas.sql` (`season_teams`,
// `season_team_riders`, `team_upcoming_races`, `team_season_results`,
// `rider_upcoming_races`, `rider_season_results`), de
// `20261224075501_equipos_anteriores_y_victorias.sql` (`season_wins`), de
// `20261224085123_trayectoria_hasta_contrato.sql` (`season_rider_careers`) y de la ficha de `riders_men`/`riders_women`.

/// `numeric` de Postgres: número en JSON o, según la vía, texto («1100.00»).
private func flexibleDouble<K: CodingKey>(_ c: KeyedDecodingContainer<K>, _ key: K) -> Double? {
    if let value = try? c.decodeIfPresent(Double.self, forKey: key) { return value }
    if let text = try? c.decodeIfPresent(String.self, forKey: key) { return Double(text) }
    return nil
}

/// Equipo de la temporada (`season_teams`) con sus colores de cabecera.
struct TeamsTeam: Decodable, Hashable, Identifiable, Sendable {
    enum SocialKind: String, CaseIterable, Hashable, Sendable {
        case website, instagram, x, tiktok
    }

    struct SocialLink: Identifiable, Hashable, Sendable {
        let kind: SocialKind
        let url: URL
        var id: String { kind.rawValue }
    }

    let id: String
    let nombre: String
    let fondo: String?
    let texto: String?
    /// WT, PT, WWT o PRW.
    let div: String
    let gender: String?
    let pais: String?
    let riderCount: Int?
    /// Colores del cuadrado de tres franjas (`teamStripes` de la web).
    let badgeTorsoSides: String?
    let badgeTorsoCenter: String?
    let badgeShorts: String?
    let badgeInnerCircle: String?
    /// URL pública en R2 de la ilustración frontal del maillot (1024 px); nil sin maillot.
    let jerseyUrl: String?
    let websiteUrl: String?
    let instagramUrl: String?
    let xUrl: String?
    let tiktokUrl: String?

    private enum CodingKeys: String, CodingKey {
        case id = "teamId", nombre = "name", fondo = "headerBg", texto = "headerText"
        case div = "category", gender, pais = "countryCode", riderCount
        case badgeTorsoSides, badgeTorsoCenter, badgeShorts, badgeInnerCircle, jerseyUrl
        case websiteUrl, instagramUrl, xUrl, tiktokUrl
    }

    var socialLinks: [SocialLink] {
        let raw: [(SocialKind, String?)] = [
            (.website, websiteUrl),
            (.instagram, instagramUrl),
            (.x, xUrl),
            (.tiktok, tiktokUrl),
        ]
        return raw.compactMap { kind, value in
            guard let trimmed = value?.trimmingCharacters(in: .whitespacesAndNewlines),
                  trimmed.range(of: #"^https?://\S+$"#, options: [.regularExpression, .caseInsensitive]) != nil,
                  let url = URL(string: trimmed) else { return nil }
            return SocialLink(kind: kind, url: url)
        }
    }

    var isFemale: Bool {
        gender == "female" || div == "WWT" || div == "PRW"
    }

    /// Miniatura de 256 px del maillot (misma clave que la de 1024 px).
    var jerseyThumbUrl: String? {
        guard let jerseyUrl, !jerseyUrl.isEmpty else { return nil }
        return jerseyUrl.hasSuffix("-1024.webp")
            ? String(jerseyUrl.dropLast("-1024.webp".count)) + "-256.webp"
            : jerseyUrl
    }

    /// Vista trasera del maillot (1024 px); nil si no sigue `-frente-1024.webp`.
    var jerseyBackUrl: String? {
        guard let jerseyUrl, jerseyUrl.hasSuffix("-frente-1024.webp") else { return nil }
        return String(jerseyUrl.dropLast("-frente-1024.webp".count)) + "-espalda-1024.webp"
    }
}

/// Fila de `season_team_riders`: corredor con afiliación regular en un equipo
/// de las cuatro divisiones.
struct TeamsRosterEntry: Decodable, Hashable, Sendable {
    let teamId: String
    let riderId: String
    let riderGender: String?
    let firstName: String?
    let lastName: String?
    let nationality: String?
    let birthDate: String?
    let photoThumbUrl: String?
    let dateFrom: String?
    let dateTo: String?
    /// Puesto en el último ránking UCI individual de su género; nil sin puesto.
    let uciRank: Int?
    let heightCm: Double?
    let weightKg: Double?
    let birthPlace: String?
    let birthPlaceCountry: String?

    var fullName: String { "\(firstName ?? "") \(lastName ?? "")".trimmingCharacters(in: .whitespaces) }
}

/// Ficha de `riders_men`/`riders_women`.
struct TeamsRiderProfileRow: Decodable, Sendable {
    let id: String
    let firstName: String?
    let lastName: String?
    let nationality: String?
    let birthDate: String?
    let birthPlace: String?
    let birthPlaceCountry: String?
    let heightCm: Double?
    let weightKg: Double?
    let photoUrl: String?
    let photoThumbUrl: String?
}

/// Corredor tal como lo pintan la plantilla y la cabecera de la ficha.
struct TeamsRider: Hashable, Identifiable, Sendable {
    let id: String
    let nombre: String
    let nombreCorto: String
    let apellido: String
    let pais: String?
    let nacimiento: String?
    let edad: Int?
    let lugar: String?
    let lugarPais: String?
    /// Centímetros y kilos.
    let altura: Double?
    let peso: Double?
    /// Foto de 256 px y miniatura de 64 px.
    let foto: String?
    let miniatura: String?
    /// Puesto en el ránking UCI individual (solo desde la plantilla).
    let uciRank: Int?

    init(entry: TeamsRosterEntry) {
        id = entry.riderId
        nombreCorto = entry.firstName ?? ""
        apellido = entry.lastName ?? ""
        nombre = entry.fullName
        pais = entry.nationality
        nacimiento = entry.birthDate
        edad = entry.birthDate.flatMap { TeamsLogic.age($0) }
        lugar = entry.birthPlace.flatMap { $0.isEmpty ? nil : $0 }
        lugarPais = entry.birthPlaceCountry
        altura = entry.heightCm.flatMap { $0 > 0 ? $0 : nil }
        peso = entry.weightKg.flatMap { $0 > 0 ? $0 : nil }
        // La foto de 256 px se sube junto a la miniatura, con la misma clave.
        foto = entry.photoThumbUrl.flatMap {
            $0.hasSuffix("-64.webp") ? $0.dropLast("-64.webp".count) + "-256.webp" : nil
        }
        miniatura = entry.photoThumbUrl
        uciRank = entry.uciRank
    }

    init(profile: TeamsRiderProfileRow) {
        id = profile.id
        nombreCorto = profile.firstName ?? ""
        apellido = profile.lastName ?? ""
        nombre = "\(nombreCorto) \(apellido)".trimmingCharacters(in: .whitespaces)
        pais = profile.nationality
        nacimiento = profile.birthDate
        edad = profile.birthDate.flatMap { TeamsLogic.age($0) }
        lugar = profile.birthPlace.flatMap { $0.isEmpty ? nil : $0 }
        lugarPais = profile.birthPlaceCountry
        altura = profile.heightCm.flatMap { $0 > 0 ? $0 : nil }
        peso = profile.weightKg.flatMap { $0 > 0 ? $0 : nil }
        foto = profile.photoUrl
        miniatura = profile.photoThumbUrl
        uciRank = nil
    }

    /// Solo el nombre, mientras llega la ficha.
    init(id: String, firstName: String, lastName: String) {
        self.id = id
        nombreCorto = firstName
        apellido = lastName
        nombre = "\(firstName) \(lastName)".trimmingCharacters(in: .whitespaces)
        pais = nil; nacimiento = nil; edad = nil; lugar = nil; lugarPais = nil
        altura = nil; peso = nil; foto = nil; miniatura = nil; uciRank = nil
    }
}

/// Carrera de las lecturas de equipo y corredor (prevista o disputada).
/// Corredor previsto de un equipo en una prueba de `team_upcoming_races`.
struct TeamsUpcomingRider: Decodable, Hashable, Sendable, Identifiable {
    let riderId: String?
    let firstName: String
    let lastName: String
    let countryCode: String?
    let dorsal: Int?
    let photoThumbUrl: String?

    var id: String { riderId ?? "\(firstName)-\(lastName)-\(dorsal ?? 0)" }
    var nombre: String { [firstName, lastName].filter { !$0.isEmpty }.joined(separator: " ") }
    var pais: String? { countryCode.flatMap { $0.isEmpty ? nil : $0.lowercased() } }

    private enum CodingKeys: String, CodingKey {
        case riderId, firstName, lastName, countryCode, dorsal, photoThumbUrl
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        riderId = try c.decodeIfPresent(String.self, forKey: .riderId)
        firstName = (try c.decodeIfPresent(String.self, forKey: .firstName)) ?? ""
        lastName = (try c.decodeIfPresent(String.self, forKey: .lastName)) ?? ""
        countryCode = try c.decodeIfPresent(String.self, forKey: .countryCode)
        let rawDorsal = try? c.decodeIfPresent(Int.self, forKey: .dorsal)
        dorsal = (rawDorsal ?? 0) > 0 ? rawDorsal : nil
        photoThumbUrl = try c.decodeIfPresent(String.self, forKey: .photoThumbUrl)
    }
}

struct TeamsRace: Decodable, Hashable, Sendable {
    let raceId: String
    let slug: String?
    let slugEn: String?
    let name: String
    let nameEn: String?
    let inicio: String
    let fin: String?
    /// one_day o stage_race.
    let formato: String
    let gender: String?
    let cat: String?
    let countryCode: String?
    let hideFlag: Bool
    let logo: String?
    let color: String?
    let isProvisional: Bool
    let isConfirmed: Bool
    let riders: [TeamsUpcomingRider]

    /// Alineación confirmada del equipo (anuncio oficial o lista definitiva).
    var isLineupConfirmed: Bool { isConfirmed || (!isProvisional && !riders.isEmpty) }

    private enum CodingKeys: String, CodingKey {
        case raceId, slug, slugEn, name, nameEn, inicio = "startDate", fin = "endDate"
        case formato = "raceFormat", gender, cat = "uciCategory", countryCode, hideFlag, logo = "logoUrl", color = "colorHex"
        case isProvisional, isConfirmed, riders
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        raceId = try c.decode(String.self, forKey: .raceId)
        slug = try c.decodeIfPresent(String.self, forKey: .slug)
        slugEn = try c.decodeIfPresent(String.self, forKey: .slugEn)
        name = (try c.decodeIfPresent(String.self, forKey: .name)) ?? ""
        nameEn = try c.decodeIfPresent(String.self, forKey: .nameEn)
        inicio = (try c.decodeIfPresent(String.self, forKey: .inicio)) ?? ""
        fin = try c.decodeIfPresent(String.self, forKey: .fin)
        formato = (try c.decodeIfPresent(String.self, forKey: .formato)) ?? "one_day"
        gender = try c.decodeIfPresent(String.self, forKey: .gender)
        cat = try c.decodeIfPresent(String.self, forKey: .cat)
        countryCode = try c.decodeIfPresent(String.self, forKey: .countryCode)
        hideFlag = (try? c.decodeIfPresent(Bool.self, forKey: .hideFlag)) ?? false
        logo = try c.decodeIfPresent(String.self, forKey: .logo)
        color = try c.decodeIfPresent(String.self, forKey: .color)
        isProvisional = (try? c.decodeIfPresent(Bool.self, forKey: .isProvisional)) ?? false
        isConfirmed = (try? c.decodeIfPresent(Bool.self, forKey: .isConfirmed)) ?? false
        riders = (try? c.decodeIfPresent([TeamsUpcomingRider].self, forKey: .riders)) ?? []
    }

    var nombre: String {
        LocaleService.isEnglish ? (nameEn.flatMap { $0.isEmpty ? nil : $0 } ?? name) : name
    }
    /// Nombre para mostrar; en equipos femeninos y corredoras quita los
    /// sufijos femeninos y `♀` con la misma limpieza de Calendario.
    func displayName(cleanFeminine: Bool) -> String {
        cleanFeminine ? RaceLogic.cleanFeminineDisplayName(nombre) : nombre
    }
    /// Sin logo ni hueco de logo en los Campeonatos Nacionales, como Calendario.
    var showsLogo: Bool { cat != "CN" }
    /// Bandera de la carrera, salvo las que la ocultan.
    var pais: String? { hideFlag ? nil : countryCode }
    var isStageRace: Bool { formato == "stage_race" }
    var anio: Int { Int(inicio.prefix(4)) ?? 0 }
}

/// Etapa seguida del corredor en un equipo (`season_rider_careers`).
struct TeamsCareerTeam: Decodable, Hashable, Sendable {
    let teamName: String
    let yearFrom: Int
    /// En el equipo actual, el año en que acaba el contrato; nulo si no se conoce o es vitalicio.
    let yearTo: Int?
    /// Solo llega en los periodos a prueba.
    let isTrainee: Bool?
    /// Solo si ese equipo tiene ficha en la temporada.
    let teamId: String?

    /// Un tramo, en dos cifras («’22-25»), abierto si no tiene final («’26-»); un
    /// año suelto, con las cuatro.
    var years: String {
        if yearFrom == yearTo { return String(yearFrom) }
        return "’\(String(yearFrom).suffix(2))-\(yearTo.map { String(String($0).suffix(2)) } ?? "")"
    }
    /// Años completos, para VoiceOver.
    var spokenYears: String {
        guard let yearTo else { return LocaleService.t("Desde \(yearFrom)", "Since \(yearFrom)") }
        return yearFrom == yearTo ? String(yearTo) : "\(yearFrom)-\(yearTo)"
    }
}

/// Victoria de la temporada (`season_wins`): etapa, general final o prueba de
/// un día. Una contrarreloj por equipos llega sin corredor.
struct TeamsWin: Decodable, Hashable, Identifiable, Sendable {
    let race: TeamsRace
    /// gc, stage u one_day.
    let kind: String
    let fecha: String
    let etapa: Int?
    /// «A» o «B» en los dobles sectores.
    let sector: String?
    let crono: String?
    let corredorId: String?
    let firstName: String?
    let lastName: String?

    var corredor: String { "\(firstName ?? "") \(lastName ?? "")".trimmingCharacters(in: .whitespaces) }
    var id: String { "\(race.raceId)-\(kind)-\(etapa ?? -1)\(sector ?? "")-\(corredorId ?? "")" }

    private enum CodingKeys: String, CodingKey {
        case kind, fecha = "winDate", etapa = "stageNumber", sector = "stageSuffix", crono = "timeTrial"
        case corredorId = "riderId", firstName = "riderFirstName", lastName = "riderLastName"
    }

    init(from decoder: Decoder) throws {
        race = try TeamsRace(from: decoder)
        let c = try decoder.container(keyedBy: CodingKeys.self)
        kind = try c.decode(String.self, forKey: .kind)
        fecha = try c.decodeIfPresent(String.self, forKey: .fecha) ?? race.inicio
        etapa = try c.decodeIfPresent(Int.self, forKey: .etapa)
        sector = try c.decodeIfPresent(String.self, forKey: .sector)
        crono = try c.decodeIfPresent(String.self, forKey: .crono)
        corredorId = try c.decodeIfPresent(String.self, forKey: .corredorId)
        firstName = try c.decodeIfPresent(String.self, forKey: .firstName)
        lastName = try c.decodeIfPresent(String.self, forKey: .lastName)
    }
}

/// Prueba disputada por el equipo: su mejor corredor en la clasificación final.
struct TeamsTeamResult: Decodable, Hashable, Identifiable, Sendable {
    let race: TeamsRace
    let puesto: Int?
    let corredorId: String?
    let firstName: String?
    let lastName: String?

    var corredor: String { "\(firstName ?? "") \(lastName ?? "")".trimmingCharacters(in: .whitespaces) }
    var corredorApellido: String { lastName ?? corredor }
    var anio: Int { race.anio }
    var id: String { race.raceId }

    private enum CodingKeys: String, CodingKey {
        case puesto = "rank", corredorId = "riderId", firstName = "riderFirstName", lastName = "riderLastName"
    }

    init(from decoder: Decoder) throws {
        race = try TeamsRace(from: decoder)
        let c = try decoder.container(keyedBy: CodingKeys.self)
        puesto = try c.decodeIfPresent(Int.self, forKey: .puesto)
        corredorId = try c.decodeIfPresent(String.self, forKey: .corredorId)
        firstName = try c.decodeIfPresent(String.self, forKey: .firstName)
        lastName = try c.decodeIfPresent(String.self, forKey: .lastName)
    }
}

/// Resultado del corredor en una carrera; en vueltas, la general final y
/// debajo clasificaciones y etapas.
struct TeamsRiderResult: Decodable, Hashable, Identifiable, Sendable {
    let race: TeamsRace
    let puesto: Int?
    /// Abandono, descalificación… ("DNF").
    let irm: String?
    let pts: Double?
    /// itt, ttt o chrono_climb (clásicas contrarreloj).
    let crono: String?
    /// Maillot final (forma de `race_jerseys`).
    let maillot: RaceJerseyRow?
    let filas: [TeamsResultSubrow]
    /// Días de carrera y puntos UCI de la prueba, con clasificaciones y etapas.
    let raceDays: Int
    let totalPoints: Double

    var anio: Int { race.anio }
    var id: String { race.raceId }

    private enum CodingKeys: String, CodingKey {
        case puesto = "rank", irm, pts = "uciPoints", crono = "timeTrial", maillot = "jersey"
        case classifications, stages, raceDays, totalUciPoints
    }

    init(from decoder: Decoder) throws {
        race = try TeamsRace(from: decoder)
        let c = try decoder.container(keyedBy: CodingKeys.self)
        puesto = try c.decodeIfPresent(Int.self, forKey: .puesto)
        irm = try c.decodeIfPresent(String.self, forKey: .irm)
        pts = flexibleDouble(c, .pts)
        crono = try c.decodeIfPresent(String.self, forKey: .crono)
        maillot = try? c.decodeIfPresent(RaceJerseyRow.self, forKey: .maillot)
        let classes = (try? c.decodeIfPresent([TeamsClassificationRow].self, forKey: .classifications)) ?? []
        let stages = (try? c.decodeIfPresent([TeamsStageRow].self, forKey: .stages)) ?? []
        // Orden de la web: puntos, montaña y jóvenes; luego las etapas, de la última a la primera.
        let order = ["points": 0, "kom": 1, "youth": 2]
        filas = classes
            .filter { $0.rank != nil || $0.irm != nil }
            .sorted { (order[$0.classKind] ?? 9) < (order[$1.classKind] ?? 9) }
            .map(TeamsResultSubrow.init(classification:))
            + stages.map(TeamsResultSubrow.init(stage:))
        raceDays = (try? c.decodeIfPresent(Int.self, forKey: .raceDays)) ?? 1
        totalPoints = flexibleDouble(c, .totalUciPoints) ?? 0
    }
}

private struct TeamsClassificationRow: Decodable {
    let classKind: String
    let rank: Int?
    let irm: String?
    let uciPoints: Double?
    let jersey: RaceJerseyRow?

    private enum CodingKeys: String, CodingKey { case classKind, rank, irm, uciPoints, jersey }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        classKind = try c.decode(String.self, forKey: .classKind)
        rank = try c.decodeIfPresent(Int.self, forKey: .rank)
        irm = try c.decodeIfPresent(String.self, forKey: .irm)
        uciPoints = flexibleDouble(c, .uciPoints)
        jersey = try? c.decodeIfPresent(RaceJerseyRow.self, forKey: .jersey)
    }
}

private struct TeamsStageRow: Decodable {
    let stageNumber: Int
    let stageDate: String?
    let route: String?
    let routeEn: String?
    let timeTrial: String?
    let rank: Int?
    let irm: String?
    let stageUciPoints: Double?
    let leaderUciPoints: Double?
    let uciPoints: Double?
    let gcRank: Int?
    let jersey: RaceJerseyRow?

    private enum CodingKeys: String, CodingKey {
        case stageNumber, stageDate, route, routeEn, timeTrial, rank, irm, stageUciPoints, leaderUciPoints, uciPoints, gcRank, jersey
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        stageNumber = (try c.decodeIfPresent(Int.self, forKey: .stageNumber)) ?? 0
        stageDate = try c.decodeIfPresent(String.self, forKey: .stageDate)
        route = try c.decodeIfPresent(String.self, forKey: .route)
        routeEn = try c.decodeIfPresent(String.self, forKey: .routeEn)
        timeTrial = try c.decodeIfPresent(String.self, forKey: .timeTrial)
        rank = try c.decodeIfPresent(Int.self, forKey: .rank)
        irm = try c.decodeIfPresent(String.self, forKey: .irm)
        stageUciPoints = flexibleDouble(c, .stageUciPoints)
        leaderUciPoints = flexibleDouble(c, .leaderUciPoints)
        uciPoints = flexibleDouble(c, .uciPoints)
        gcRank = try c.decodeIfPresent(Int.self, forKey: .gcRank)
        jersey = try? c.decodeIfPresent(RaceJerseyRow.self, forKey: .jersey)
    }
}

/// Clasificación complementaria final o etapa de una vuelta.
struct TeamsResultSubrow: Hashable, Identifiable, Sendable {
    /// "clasif" o "etapa".
    let tipo: String
    /// points, kom o youth (clasificaciones).
    let clase: String?
    let nombre: String?
    let puesto: Int?
    let pts: Double?
    let maillot: RaceJerseyRow?
    // Etapas
    /// Número de etapa; 0 = prólogo.
    let n: Int?
    let fecha: String?
    /// itt, ttt o chrono_climb.
    let crono: String?
    /// «Salida > Meta».
    let ruta: String?
    let irm: String?
    let ptsEtapa: Double?
    let ptsLider: Double?
    /// Puesto en la general tras la etapa (nulo en la última).
    let general: Int?

    var isStage: Bool { tipo == "etapa" }
    var id: String { isStage ? "e\(n ?? -1)" : "c\(clase ?? nombre ?? "")" }

    fileprivate init(classification row: TeamsClassificationRow) {
        tipo = "clasif"
        clase = row.classKind
        nombre = TeamsLogic.classificationName(row.classKind)
        puesto = row.rank
        pts = row.uciPoints
        maillot = row.jersey
        n = nil; fecha = nil; crono = nil; ruta = nil
        irm = row.irm
        ptsEtapa = nil; ptsLider = nil; general = nil
    }

    fileprivate init(stage row: TeamsStageRow) {
        tipo = "etapa"
        clase = nil
        nombre = nil
        puesto = row.rank
        pts = row.uciPoints
        maillot = row.jersey
        n = row.stageNumber
        fecha = row.stageDate
        crono = row.timeTrial
        let route = LocaleService.isEnglish ? (row.routeEn ?? row.route) : row.route
        ruta = route.flatMap { $0.isEmpty ? nil : $0 }
        irm = row.irm
        ptsEtapa = row.stageUciPoints
        ptsLider = row.leaderUciPoints
        general = row.gcRank
    }
}

/// Cara del cintillo (`cintillo_featured_riders`).
struct TeamsStar: Decodable, Hashable, Identifiable, Sendable {
    let riderId: String
    let firstName: String?
    let lastName: String?
    let photoThumbUrl: String?
    let headerBg: String?
    let headerText: String?

    var id: String { riderId }
}

/// Clasificación de Resultados que abre cada resultado: etapa (nil = final o
/// clásica) y clasificación (nil = la de la etapa o la de la clásica).
struct TeamsResultsTarget: Hashable, Identifiable, Sendable {
    let raceId: String
    let stage: Int?
    /// Sector «A» o «B» de una etapa partida.
    var suffix: String? = nil
    let classKind: String?

    var id: String { "\(raceId)-\(stage ?? -1)\(suffix ?? "")-\(classKind ?? "")" }
}

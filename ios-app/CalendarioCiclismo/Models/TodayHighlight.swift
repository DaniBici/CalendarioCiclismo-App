import Foundation

/// Destacado del cintillo "Hoy" (tabla `today_highlights`).
/// Gestionado desde panel admin. Cada entrada apunta a una jornada, startlist u orden de salida.
struct TodayHighlight: Codable, Identifiable, Hashable {
    let id: String
    let position: Int
    let targetType: String           // "raceDay" | "startlist" | "startOrder" | "custom" | "season" | "cxRace" | "cxTournament"
    var scope: String? = nil         // "road" | "cx". Ausente en documentos antiguos (equivale a "road").
    let raceId: String?
    let raceDayId: String?
    var cxRaceId: String? = nil
    var cxTournamentId: String? = nil
    var seasonYear: Int? = nil       // Solo "season": temporada del calendario.
    var featuredRiderIds: [String]? = nil  // Solo "teams": caras del cintillo, en orden.
    var teamId: String? = nil        // Solo "team": ficha de equipo concreto.
    var riderId: String? = nil       // Solo "rider": ficha de corredor concreto.
    let customTitle: String?
    let customTitleEn: String?
    let customDetail: String?
    let customDetailEn: String?
    let visibleFrom: String?         // YYYY-MM-DD
    let visibleUntil: String?        // YYYY-MM-DD
    let updatedAt: String?

    var localizedTitle: String? {
        if LocaleService.isEnglish, let en = customTitleEn, !en.isEmpty { return en }
        return customTitle
    }
    var localizedDetail: String? {
        if LocaleService.isEnglish, let en = customDetailEn, !en.isEmpty { return en }
        return customDetail
    }
}

/// Tipo de destino al que apunta una entrada del cintillo.
enum TodayHighlightTarget: Hashable {
    case stage(raceDayId: String)
    case race(raceId: String)
    case startlist(raceId: String)
    case startOrder(raceDayId: String)
    case championships
    case transfers
    case featuredTeams
    case teams
    case team(teamId: String)
    /// Cara del cintillo «teams» o entrada «rider»: ficha de ese corredor.
    case rider(riderId: String)
    case season(year: Int)
    case cxRace(raceId: String)
    case cxTournament(tournamentId: String)

    init?(highlight: TodayHighlight) {
        switch highlight.targetType {
        case "raceDay":      if let id = highlight.raceDayId { self = .stage(raceDayId: id); return }
        case "race":         if let id = highlight.raceId    { self = .race(raceId: id); return }
        case "startlist":    if let id = highlight.raceId    { self = .startlist(raceId: id); return }
        case "startOrder":   if let id = highlight.raceDayId { self = .startOrder(raceDayId: id); return }
        case "championships": self = .championships; return
        case "transfers":     self = .transfers; return
        case "featuredTeams": self = .featuredTeams; return
        case "teams":         self = .teams; return
        case "team":          if let id = highlight.teamId, !id.isEmpty { self = .team(teamId: id); return }
        case "rider":         if let id = highlight.riderId, !id.isEmpty { self = .rider(riderId: id); return }
        case "season":        if let year = highlight.seasonYear { self = .season(year: year); return }
        case "cxRace": if let id = highlight.cxRaceId, !id.isEmpty { self = .cxRace(raceId: id); return }
        case "cxTournament": if let id = highlight.cxTournamentId, !id.isEmpty { self = .cxTournament(tournamentId: id); return }
        default: break
        }
        return nil
    }
}

/// Vista renderizable de un destacado, con la carrera y jornada ya resueltas.
/// `race` es nil para destinos sin carrera (modo Campeonatos).
struct TodayHighlightView: Identifiable {
    let highlight: TodayHighlight
    let race: Race?
    let raceDay: RaceDay?
    var cxRace: CxRace? = nil
    var cxTournament: CxTournament? = nil
    /// Solo "teams": caras de `featuredRiderIds`, en su orden.
    var stars: [TeamsStar] = []
    /// Solo "team": equipo de la temporada resuelto para nombre y maillot/franjas.
    var team: TeamsTeam? = nil
    /// Solo "rider": corredor resuelto para nombre y foto/iniciales.
    var rider: TeamsStar? = nil

    static func cx(highlight: TodayHighlight, race: CxRace?) -> Self? {
        guard highlight.targetType == "cxRace", let race, race.id == highlight.cxRaceId, CyclocrossLogic.raceInSeason(race) else { return nil }
        return Self(highlight: highlight, race: nil, raceDay: nil, cxRace: race)
    }

    static func cxTournament(highlight: TodayHighlight, tournament: CxTournament?) -> Self? {
        guard highlight.targetType == "cxTournament", let tournament, tournament.id == highlight.cxTournamentId else { return nil }
        return Self(highlight: highlight, race: nil, raceDay: nil, cxTournament: tournament)
    }

    var id: String { highlight.id }
    var target: TodayHighlightTarget? { TodayHighlightTarget(highlight: highlight) }
    var isChampionships: Bool { highlight.targetType == "championships" }
    var isTransfers: Bool { highlight.targetType == "transfers" }
    var isFeaturedTeams: Bool { highlight.targetType == "featuredTeams" }
    var isTeams: Bool { highlight.targetType == "teams" }
    var isTeam: Bool { highlight.targetType == "team" }
    var isRider: Bool { highlight.targetType == "rider" }
    var isSeason: Bool { highlight.targetType == "season" }

    @MainActor var title: String {
        if let t = highlight.localizedTitle, !t.isEmpty { return t }
        if let race { return race.localizedName }
        if let cxRace { return CyclocrossPresentation.name(cxRace) }
        if let cxTournament { return CyclocrossPresentation.t(cxTournament.name, cxTournament.nameEn ?? cxTournament.name) }
        if let team { return team.nombre }
        if let rider { return [rider.firstName, rider.lastName].compactMap { $0 }.joined(separator: " ").trimmingCharacters(in: .whitespaces) }
        if isChampionships { return ChampionshipsConfig.title }
        if isTransfers { return LocaleService.t("Mercado de Fichajes", "Transfer Market") }
        if isFeaturedTeams { return LocaleService.t("Todas las plantillas de 2027", "All 2027 squads") }
        if isTeams {
            let season = String(TeamsLogic.season)
            return LocaleService.t("Equipos y corredores \(season)", "\(season) teams and riders")
        }
        if isSeason, let year = highlight.seasonYear { return LocaleService.t("Calendario \(year)", "\(year) calendar") }
        return ""
    }

    /// Texto de detalle: usa customDetail; si no, deriva un detalle automático (Hoy/Mañana/fecha).
    var detail: String {
        if let custom = highlight.localizedDetail, !custom.isEmpty { return custom }
        if isTeams { return LocaleService.t("Plantillas, calendarios y resultados", "Squads, schedules and results") }
        if isTeam || isRider { return "" }
        if isChampionships {
            return DateFormatting.formatDateRange(start: ChampionshipsConfig.rangeStart, end: ChampionshipsConfig.rangeEnd)
        }
        if let cxRace {
            if let end = cxRace.endDateKey, end != cxRace.dateKey {
                return DateFormatting.formatDateRange(start: cxRace.dateKey, end: end)
            }
            let today = DateFormatting.todayKey()
            if cxRace.dateKey == today { return LocaleService.t("Hoy", "Today") }
            if let date = DateFormatting.date(from: today), let tomorrow = Calendar(identifier: .gregorian).date(byAdding: .day, value: 1, to: date), DateFormatting.toDateKey(tomorrow) == cxRace.dateKey { return LocaleService.t("Mañana", "Tomorrow") }
            return DateFormatting.formatDateShort(cxRace.dateKey)
        }
        // El torneo no tiene fecha propia: su temporada (2026-27) es el detalle base.
        if let cxTournament { return cxTournament.seasonKey ?? "" }
        let today = DateFormatting.todayKey()
        let calendar = Calendar(identifier: .gregorian)
        if let raceDay {
            if raceDay.dateKey == today { return LocaleService.t("Hoy", "Today") }
            if let now = DateFormatting.date(from: today),
               let tomorrow = calendar.date(byAdding: .day, value: 1, to: now),
               DateFormatting.toDateKey(tomorrow) == raceDay.dateKey {
                return LocaleService.t("Mañana", "Tomorrow")
            }
            return DateFormatting.formatDateShort(raceDay.dateKey)
        }
        // Sin jornada (startlist sin fecha asociada): usar fecha de la carrera
        return race?.startDate ?? ""
    }

    /// URL del logo de la carrera — nil para Campeonatos (se muestra un icono).
    @MainActor var logoUrl: String? {
        if let cxRace { return CyclocrossPresentation.logo(cxRace) }
        if let cxTournament { return cxTournament.logoUrl }
        return race?.logoUrl
    }
    /// Color de marca hex de la carrera, si lo hay.
    var accentHex: String? { race?.colorHex ?? cxRace?.colorHex ?? cxRace?.tournament?.colorHex ?? cxTournament?.colorHex }
}

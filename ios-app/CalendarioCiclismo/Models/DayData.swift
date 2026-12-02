import Foundation

struct FeaturedRaceSelection: Codable, Hashable {
    let dateKey: String
    let raceId: String
    let manual: Bool
}

/// Datos completos de un día: jornadas con su carrera, emisiones y assets anotados.
struct DayData: Codable {
    let raceDays: [EnrichedRaceDay]
    let raceMap: [String: Race]
    /// IDs seleccionados por `featured_races_for_dates` para esta fecha.
    var featuredRaceIds: Set<String> = []
}

/// Una jornada enriquecida con su carrera asociada, emisiones y assets.
struct EnrichedRaceDay: Codable, Identifiable, Hashable {
    let raceDay: RaceDay
    let race: Race?
    let broadcasts: [Broadcast]
    let assets: [Asset]
    /// Vídeos de la jornada (`race_day_videos`), sin filtrar por región.
    /// Opcional: las cachés anteriores a la 5.2 no los traen.
    var videos: [RaceDayVideo]? = nil

    /// Si es un placeholder (carrera sin etapa publicada para ese día).
    var isPlaceholder: Bool = false

    var id: String { raceDay.id }

    func hash(into hasher: inout Hasher) {
        hasher.combine(id)
    }

    // `RaceDay.==` compara solo el `id` y la cancelación. Aquí comparamos los
    // campos que SwiftUI necesita ver cambiados para re-renderizar RaceCardView:
    // `updatedAt` cubre la mayoría de actualizaciones del panel, pero km/salida/
    // llegada, horas y perfil pueden editarse sin que ese campo cambie
    // (importaciones batch, scripts SQL), por eso se comparan también de forma
    // explícita. Sin el perfil, una fila pintada desde la caché sin perfil no
    // se repintaba al llegar de la red con el perfil ya cargado.
    static func == (lhs: EnrichedRaceDay, rhs: EnrichedRaceDay) -> Bool {
        guard lhs.raceDay.id == rhs.raceDay.id,
              lhs.isPlaceholder == rhs.isPlaceholder,
              lhs.race == rhs.race else { return false }
        let l = lhs.raceDay, r = rhs.raceDay
        return l.updatedAt == r.updatedAt
            && l.distanceKm == r.distanceKm
            && l.startLocation == r.startLocation
            && l.finishLocation == r.finishLocation
            && l.neutralStartTimeUtc == r.neutralStartTimeUtc
            && l.realStartTimeUtc == r.realStartTimeUtc
            && l.estimatedFinishTimeUtc == r.estimatedFinishTimeUtc
            && l.raceStatus == r.raceStatus
            && l.tvStatus == r.tvStatus
            && l.primaryType == r.primaryType
            && l.secondaryType == r.secondaryType
            && l.isRestDay == r.isRestDay
            && l.isCancelledDay == r.isCancelledDay
            && l.stageNumber == r.stageNumber
            && l.profileNotViewable == r.profileNotViewable
            && l.elevationProfile == r.elevationProfile
            && l.profileSummits == r.profileSummits
            && l.profileWaypoints == r.profileWaypoints
            && lhs.broadcasts == rhs.broadcasts
            && lhs.assets == rhs.assets
            && lhs.videos == rhs.videos
    }

    enum CodingKeys: String, CodingKey {
        case raceDay, race, broadcasts, assets, videos, isPlaceholder
    }
}

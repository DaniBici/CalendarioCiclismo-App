import Foundation

/// Versión de un equipo en una temporada concreta (tabla `team_seasons`).
/// El render de inscritos prefiere estos atributos visuales sobre los de `teams`
/// cuando existe una fila para el año de la carrera; si no existe, se mantiene
/// `teams` como fallback (ver `Team.applyingSeason`). En 2026 ambos coinciden.
struct TeamSeason: Codable {
    let teamId: String
    let year: Int
    let name: String?
    /// Override de categoría por temporada (mismo criterio que SEASON_VISUAL en
    /// la web: corredor.js/equipo.js aplican `category` de la season si existe).
    let category: String?
    let badgeTorsoCenter: String?
    let badgeTorsoSides: String?
    let badgeShorts: String?
    let badgeInnerCircle: String?
    let headerBg: String?
    let headerText: String?
    let gender: String?
    /// Colores publicables por temporada (mig. 122): las filas 2027 nacen sin
    /// publicar porque los colores no se anuncian hasta dentro de meses; el panel
    /// los activa en equipos estables. Solo la consume la pantalla de Fichajes.
    let badgeVisible: Bool?
    /// Continuidad del equipo en duda (mig. 123): sigue listado en su división,
    /// con chip y aviso (ej.: sin sponsor todavía). Distinto de la AUSENCIA de
    /// fila, que sigue significando "no continúa". Solo Fichajes lo consume.
    let continuityDoubt: Bool?
    /// Sin colores en Fichajes mientras `badgeVisible` es false (denominación
    /// sin confirmar): no se usan los de la temporada anterior. Solo Fichajes
    /// lo consume.
    let prevColorsHidden: Bool?
    /// URL del maillot dibujado del equipo para esta temporada (1024 px, frente).
    let jerseyUrl: String?
}

extension TeamSeason {
    /// Miniatura del maillot (256 px) para las losetas de equipos de Fichajes.
    var jerseyThumbUrl: String? {
        guard let jerseyUrl, !jerseyUrl.isEmpty else { return nil }
        return jerseyUrl.hasSuffix("-1024.webp")
            ? String(jerseyUrl.dropLast("-1024.webp".count)) + "-256.webp"
            : jerseyUrl
    }

    /// Vista trasera del maillot (1024 px) para el giro en la cabecera del equipo.
    var jerseyBackUrl: String? {
        guard let jerseyUrl, jerseyUrl.hasSuffix("-frente-1024.webp") else { return nil }
        return String(jerseyUrl.dropLast("-frente-1024.webp".count)) + "-espalda-1024.webp"
    }

    /// Identidad utilizable sin consultar la fila base reservada al catálogo
    /// histórico. Mantiene los colores ocultos cuando faltan verificados.
    func asTeam() -> Team? {
        guard let name else { return nil }
        return Team(
            id: teamId,
            name: name,
            badgeTorsoCenter: badgeTorsoCenter ?? "#ffffff",
            badgeTorsoSides: badgeTorsoSides ?? "#000000",
            badgeShorts: badgeShorts ?? "#000000",
            badgeInnerCircle: badgeInnerCircle,
            headerBg: headerBg ?? "#1f2937",
            headerText: headerText ?? "#ffffff",
            nameAliases: nil,
            category: category,
            jerseyUrl: jerseyUrl
        )
    }
}

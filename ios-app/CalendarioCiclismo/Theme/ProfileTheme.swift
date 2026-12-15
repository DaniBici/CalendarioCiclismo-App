import SwiftUI

/// Colores de cima, sprint y bonificación del perfil según la carrera.
///
/// Tabla única. Cada tema es un caso: `cima` (relleno del icono de puerto),
/// `sprint` (sprint intermedio) y `bonus` (bonificación), con el color de la
/// letra de cada uno cuando no es blanco. Criterio (Dani, 2026-12-12): la
/// referencia es el color de las clasificaciones de cada prueba, el maillot de
/// la montaña para la cima y el de los puntos o sprints para el sprint; se
/// ajusta el tono cuando la letra no llega a 4,5 a 1 o el icono se confunde con
/// la silueta. La bonificación no tiene maillot: ámbar con letra negra.
/// Estudio, fuentes y casos pendientes: `docs/plans/perfiles-colores-worldtour.md`.
/// Espejo de `js/stage/profile-theme.js`: mantener ambos a la vez.
enum ProfileTheme: String, Hashable {
    /// Tour de Francia, Tour Femmes y París-Niza; valor por defecto.
    case tour
    case giro
    /// Giro Women: la clasificación de puntos es la maglia rossa.
    case giroF
    /// La Vuelta, Vuelta Femenina y Auvernia-Ródano-Alpes; respaldo de Itzulia y Guangxi.
    case vuelta
    case tirreno
    case catalunya
    case romandia
    /// Tour de Suiza y Tour Down Under, masculinos y femeninos.
    case suiza
    case granBretana
    case uae
    case renewi
    case polonia

    struct Colors {
        let cima: Color
        let sprint: Color
        /// Letra del sprint: blanca salvo en el naranja de Romandía.
        let sprintText: Color
        let bonus: Color
        /// Letra de la bonificación: negra sobre el ámbar.
        let bonusText: Color
    }

    private static let ambar = "f9ab00"

    var colors: Colors {
        func theme(_ cima: String, _ sprint: String, sprintText: Color = .white) -> Colors {
            Colors(cima: Color(hex: cima), sprint: Color(hex: sprint), sprintText: sprintText,
                   bonus: Color(hex: Self.ambar), bonusText: .black)
        }
        switch self {
        case .tour: return theme("c53030", "0b7a45")
        case .giro: return theme("0b5fa5", "8a2f9a")
        case .giroF: return theme("0b5fa5", "b4182c")
        case .vuelta: return theme("0b5fa5", "0b7a45")
        case .tirreno: return theme("0b7a45", "8a2f9a")
        case .catalunya: return theme("c53030", "0b5fa5")
        case .romandia: return theme("0a4f94", "e97a00", sprintText: .black)
        case .suiza: return theme("0b7a45", "0b5fa5")
        case .granBretana: return theme("0b5fa5", "c53030")
        case .uae: return theme("0b5fa5", "5b6472")
        case .renewi: return theme("c53030", "007c7c")
        case .polonia: return theme("0b5fa5", "0b7a45")
        }
    }

    /// Carreras con tema propio, por prefijo del slug. Las pruebas femeninas
    /// llevan el de la masculina salvo cuando su maillot es otro; la variante
    /// femenina va antes que el prefijo masculino.
    private static let bySlug: [(pattern: String, theme: ProfileTheme)] = [
        ("^giro-d(e-)?italia-(femenino|women)", .giroF),
        ("^giro-d(e-)?italia", .giro),
        ("^la-vuelta", .vuelta),
        ("^tour-auvernia-rodano-alpes|^tour-auvergne-rhone-alpes|dauphine", .vuelta),
        ("^itzulia", .vuelta),
        ("^tour-de-guangxi", .vuelta),
        ("^tirreno-adriatico", .tirreno),
        ("^volta-a-catalunya", .catalunya),
        ("^tour-de-(romandia|romandie)", .romandia),
        ("^(vuelta-a-suiza|tour-de-suisse|tour-down-under)", .suiza),
        ("^(vuelta-a-gran-bretana-femenina|tour-of-britain-women)", .granBretana),
        ("^uae-tour", .uae),
        ("^(tour-del-benelux|renewi-tour)", .renewi),
        ("^(vuelta-a-polonia|tour-de-pologne)", .polonia),
    ]

    /// Tema de una carrera o de una jornada (el slug de la jornada empieza por
    /// el de la carrera); el resto usa `tour`.
    static func name(slugs: [String?]) -> ProfileTheme {
        for slug in slugs.compactMap({ $0 }) {
            for rule in bySlug where slug.range(of: rule.pattern, options: .regularExpression) != nil {
                return rule.theme
            }
        }
        return .tour
    }

    static func of(race: Race?, raceDay: RaceDay?) -> ProfileTheme {
        name(slugs: [raceDay?.slug, race?.slug])
    }
}

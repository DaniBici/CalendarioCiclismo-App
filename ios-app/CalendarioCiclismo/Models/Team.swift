import Foundation

/// Equipo global (tabla `teams`) con colores y estilos para inscritos enriquecidos.
struct Team: Codable, Identifiable {
    let id: String
    let name: String
    let badgeTorsoCenter: String
    let badgeTorsoSides: String
    let badgeShorts: String
    let badgeInnerCircle: String?
    let headerBg: String
    let headerText: String
    /// Alias de matching (uno por línea) — para casar nombres crudos de fuentes
    /// externas (UCI/Tissot) por nombre, como `findMatchingTeam` en la web.
    let nameAliases: String?
    /// Categoría UCI del equipo (WT/WWT/PT/PRW/CT/…). `var` con default para que
    /// el init memberwise existente (tests, applyingSeason) siga compilando.
    var category: String? = nil
    /// Identidad de selección (`selection`/`club`, `national`/`regional`) y su
    /// código: `countryCode` ISO en minúscula o, sin país, `selectionCode`.
    var teamKind: String? = nil
    var selectionScope: String? = nil
    var countryCode: String? = nil
    var selectionCode: String? = nil
    /// Ilustración frontal del maillot (1024 px; -256.webp para miniatura),
    /// propia en ediciones especiales/selecciones o heredada de `team_seasons`.
    var jerseyUrl: String? = nil
    /// Equipo canónico al que pertenece una edición especial (maillot de Tour/Vuelta).
    var parentTeamId: String? = nil

    /// Miniatura de 256 px del maillot para listas y clasificaciones WT/WWT.
    var jerseyThumbUrl: String? {
        guard let jerseyUrl, !jerseyUrl.isEmpty else { return nil }
        return jerseyUrl.hasSuffix("-1024.webp")
            ? String(jerseyUrl.dropLast("-1024.webp".count)) + "-256.webp"
            : jerseyUrl
    }

    /// Selección nacional: en resultados se muestra como país, sin franjas,
    /// salvo en una tabla que mezcla clubes y selecciones.
    var isNationalSelection: Bool { teamKind == "selection" && selectionScope == "national" }

    /// Franjas en una tabla de resultados: cuadrado con colores curados. Una
    /// selección nacional lo lleva solo si la tabla mezcla clubes y selecciones
    /// (`mixed`), para que todas las filas queden alineadas.
    func hasResultBadge(mixed: Bool = false) -> Bool { hasVisibleBadge && (!isNationalSelection || mixed) }

    /// La lista mezcla selecciones nacionales con equipos que no lo son.
    static func mixesNationalSelections(_ teams: [Team]) -> Bool {
        teams.contains { $0.isNationalSelection } && teams.contains { !$0.isNationalSelection }
    }

    /// El cuadrado solo se considera disponible cuando los colores del equipo
    /// dejan de ser la paleta predeterminada del catálogo.
    var hasVisibleBadge: Bool {
        guard let center = Self.normalizedBadgeColor(badgeTorsoCenter),
              let sides = Self.normalizedBadgeColor(badgeTorsoSides),
              let shorts = Self.normalizedBadgeColor(badgeShorts) else {
            return false
        }

        let innerRaw = badgeInnerCircle?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if !innerRaw.isEmpty {
            return Self.normalizedBadgeColor(innerRaw) != nil
        }

        return center != "#ffffff"
            || !["#000000", "#111111"].contains(sides)
            || !["#000000", "#111111"].contains(shorts)
    }

    private static func normalizedBadgeColor(_ value: String?) -> String? {
        guard let value else { return nil }
        let color = value.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if color.count == 7,
           color.first == "#",
           color.dropFirst().allSatisfy({ $0.isHexDigit }) {
            return color
        }
        if color.count == 4,
           color.first == "#",
           color.dropFirst().allSatisfy({ $0.isHexDigit }) {
            let digits = Array(color.dropFirst())
            return "#" + digits.map { String(repeating: String($0), count: 2) }.joined()
        }
        return nil
    }

    /// Render temporal: devuelve una copia con los atributos VISUALES de la temporada
    /// sobrescritos cuando la season los aporta (no nulos). Si `season` es nil, devuelve
    /// el equipo intacto. `teams` es siempre el fallback; la paleta por defecto
    /// continúa sin producir un cuadrado visible.
    func applyingSeason(_ season: TeamSeason?) -> Team {
        guard let s = season else { return self }
        return Team(
            id: id,
            name: s.name ?? name,
            badgeTorsoCenter: s.badgeTorsoCenter ?? badgeTorsoCenter,
            badgeTorsoSides: s.badgeTorsoSides ?? badgeTorsoSides,
            badgeShorts: s.badgeShorts ?? badgeShorts,
            badgeInnerCircle: s.badgeInnerCircle ?? badgeInnerCircle,
            headerBg: s.headerBg ?? headerBg,
            headerText: s.headerText ?? headerText,
            nameAliases: nameAliases,
            category: s.category ?? category,
            teamKind: teamKind,
            selectionScope: selectionScope,
            countryCode: countryCode,
            selectionCode: selectionCode,
            jerseyUrl: s.jerseyUrl ?? jerseyUrl,
            parentTeamId: parentTeamId
        )
    }

    // MARK: - Selecciones nacionales

    /// Denominaciones fijas: las que difieren del nombre del sistema y las que
    /// cambiaron entre versiones de CLDR. Clave: countryCode o selectionCode.
    private static let nationalNamesEs: [String: String] = [
        "ain": "Deportistas Individuales Neutrales",
        "ci": "Costa de Marfil",
        "cn": "China",
        "cz": "República Checa",
        "gb": "Gran Bretaña",
        "hk": "Hong Kong",
        "mk": "Macedonia del Norte",
        "mo": "Macao",
    ]

    private static let nationalNamesEn: [String: String] = [
        "ain": "Individual Neutral Athletes",
        "gb": "Great Britain",
    ]

    /// Nombre de la selección de un país (código ISO-2 o de selección); nil si
    /// no se reconoce. Espejo de `nationalSelectionName` en
    /// `js/services/national-team-name.js`.
    static func selectionName(_ code: String?, isEnglish: Bool) -> String? {
        let key = (code ?? "").lowercased()
        if let fixed = (isEnglish ? nationalNamesEn : nationalNamesEs)[key] { return fixed }
        guard key.count == 2, key.allSatisfy({ $0.isASCII && $0.isLetter }),
              let label = Locale(identifier: isEnglish ? "en" : "es").localizedString(forRegionCode: key.uppercased()),
              label.uppercased() != key.uppercased() else { return nil }
        return label
    }

    /// Selecciones nacionales: el catálogo guarda el nombre UCI en inglés
    /// («France»). En castellano se muestra el país en castellano a partir del
    /// código de la ficha («Francia»); en inglés, `name` sin cambio. Solo afecta
    /// a fichas `selection`/`national`. `name` es el texto que se mostraría sin
    /// traducir; de él se conserva la categoría de edad («Canada U23» →
    /// «Canadá sub23»). Espejo de `localizedTeamName` en
    /// `js/services/national-team-name.js`.
    static func localizedName(_ name: String, team: Team?, isEnglish: Bool) -> String {
        guard let team else { return name }
        return localizedName(
            name, teamKind: team.teamKind, selectionScope: team.selectionScope,
            countryCode: team.countryCode, selectionCode: team.selectionCode, isEnglish: isEnglish
        )
    }

    static func localizedName(
        _ name: String, teamKind: String?, selectionScope: String?,
        countryCode: String?, selectionCode: String?, isEnglish: Bool
    ) -> String {
        guard !isEnglish, teamKind == "selection", selectionScope == "national" else { return name }
        let code = [countryCode, selectionCode].compactMap { $0 }.first { !$0.isEmpty }
        guard let country = selectionName(code, isEnglish: false) else { return name }
        if let age = name.range(of: #"\bU\d{2}\b"#, options: [.regularExpression, .caseInsensitive]) {
            return "\(country) sub\(name[age].dropFirst())"
        }
        return country
    }
}

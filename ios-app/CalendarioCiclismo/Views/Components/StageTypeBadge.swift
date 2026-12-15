import SwiftUI

/// Tipo de etapa como texto en su color y seminegrita, sin caja: es un dato
/// fijo de la jornada, no un distintivo.
/// Principal y secundario van unidos por el filete («Alta montaña | Final en
/// alto»). Espejo de `stageTypesHtml` (web, js/shared.js).
struct StageTypeText: View {
    let primaryType: String?
    let secondaryType: String?
    var countryCode: String? = nil
    @Environment(\.accessibilityShowButtonShapes) private var highContrast

    var body: some View {
        if let text = Self.text(primaryType: primaryType, secondaryType: secondaryType, countryCode: countryCode, highContrast: highContrast) {
            text
                .ccFont(.s13, weight: .semibold)
                .accessibilityLabel(AccessibilityStageType.description(primary: primaryType, secondary: secondaryType) ?? "")
        }
    }

    /// El tipo como `Text` para concatenarlo en una línea de datos; `nil` sin tipo.
    /// Lleva su color y su peso; el tamaño lo pone la línea.
    static func text(primaryType: String?, secondaryType: String?, countryCode: String? = nil, highContrast: Bool = false) -> Text? {
        let parts = parts(primaryType: primaryType, secondaryType: secondaryType, countryCode: countryCode)
        return MetaSeparator.joined(parts.map { part in
            Text(part.label)
                .fontWeight(.semibold)
                .foregroundStyle(AppTheme.stageTypeBadgeColor(for: part.colorType, highContrast: highContrast).foreground)
        })
    }

    private struct Part {
        let label: String
        let colorType: String
    }

    private static func parts(primaryType: String?, secondaryType: String?, countryCode: String?) -> [Part] {
        guard let primary = primaryType, !primary.isEmpty else { return [] }
        if primary == "sterrato" && countryCode?.uppercased() == "FR" {
            return [Part(label: RaceLogic.resolveTypeLabel(primary: primary, secondary: secondaryType, countryCode: countryCode), colorType: "sterrato")]
        }
        if primary == "flat" && secondaryType == "summit_finish" {
            return [Part(label: RaceLogic.resolveTypeLabel(primary: primary, secondary: secondaryType), colorType: "high_mountain")]
        }
        if primary == "itt" && (secondaryType == "chrono_climb" || secondaryType == "summit_finish") {
            return [Part(label: RaceLogic.typeLabel("chrono_climb"), colorType: "chrono_climb")]
        }
        var result = [Part(label: RaceLogic.typeLabel(primary), colorType: primary)]
        if primary != "itt", primary != "ttt", let secondary = secondaryType, !secondary.isEmpty {
            result.append(Part(label: RaceLogic.typeLabel(secondary), colorType: secondary))
        }
        return result
    }
}

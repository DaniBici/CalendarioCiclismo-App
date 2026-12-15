import SwiftUI

/// Nombre de corredor en una línea. Va completo si cabe; si no, con la inicial
/// del nombre y el apellido entero («T. Pogačar», «M. van der Poel») y solo si
/// tampoco cabe así termina en puntos suspensivos. VoiceOver lee siempre el
/// nombre completo.
struct RiderNameText: View {
    let name: String
    var size: AppTheme.TextSize = .s14
    var weight: Font.Weight = .semibold
    var strikethrough = false

    var body: some View {
        let short = RiderNames.withInitial(name)
        Group {
            if let short {
                ViewThatFits(in: .horizontal) {
                    line(name)
                    line(short)
                }
            } else {
                line(name)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: name))
    }

    private func line(_ text: String) -> some View {
        Text(text)
            .ccFont(size, weight: weight)
            .strikethrough(strikethrough)
            .lineLimit(1)
    }
}

enum RiderNames {
    /// «Tadej Pogačar» → «T. Pogačar». El nombre es la primera palabra: las
    /// fichas llevan un solo nombre y el apellido completo detrás. Un nombre
    /// compuesto con guion conserva las dos iniciales («Jean-Pierre Dupont» →
    /// «J.-P. Dupont»). nil si no hay apellido, si ya empieza por una inicial o
    /// si el nombre llega en el orden de la UCI («POGAČAR Tadej», apellido en
    /// mayúsculas delante), donde la primera palabra no es el nombre.
    static func withInitial(_ name: String) -> String? {
        let clean = name.trimmingCharacters(in: .whitespaces)
        guard let space = clean.firstIndex(of: " ") else { return nil }
        let first = String(clean[..<space])
        let rest = clean[clean.index(after: space)...].trimmingCharacters(in: .whitespaces)
        guard !first.isEmpty, !rest.isEmpty, !first.hasSuffix(".") else { return nil }
        let letters = first.filter(\.isLetter)
        if letters.count > 1, letters.allSatisfy(\.isUppercase) { return nil }
        let initials = first.split(separator: "-").compactMap(\.first).map { "\($0)." }.joined(separator: "-")
        return "\(initials) \(rest)"
    }
}

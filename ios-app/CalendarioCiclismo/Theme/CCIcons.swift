import SwiftUI

/// Iconos de la familia de la web (Lucide, de trazo) en lugar de SF Symbols,
/// para que iOS, Android y la web compartan los mismos. Cada símbolo del
/// sistema con equivalente tiene en el catálogo un símbolo propio
/// `cc.<nombre del sistema>`, generado desde el SVG de Lucide; al ser símbolos,
/// escalan con la letra igual que los del sistema. Sin equivalente, se usa el
/// del sistema.
enum CCIcons {
    static let names: Set<String> = [
        "arrow.left",
        "app.badge",
        "arrow.clockwise",
        "arrow.down.doc",
        "arrow.left.arrow.right",
        "arrow.right",
        "arrow.triangle.2.circlepath",
        "arrow.up.arrow.down",
        "arrow.up.right",
        "arrow.up.right.square",
        "asset.ports",
        "asset.roadbook",
        "asset.startOrder",
        "asset.sterrato",
        "asset.technicalGuide",
        "bell",
        "bell.badge",
        "bell.fill",
        "bell.slash",
        "calendar",
        "calendar.badge.clock",
        "calendar.badge.exclamationmark",
        "calendar.badge.plus",
        "calendar.day.timeline.leading",
        "chart.bar",
        "chart.bar.fill",
        "chart.line.uptrend.xyaxis",
        "checkmark",
        "checkmark.circle.fill",
        "checkmark.icloud.fill",
        "checkmark.seal.fill",
        "chevron.down",
        "chevron.left",
        "chevron.right",
        "chevron.up",
        "circle",
        "circle.dotted",
        "circle.grid.3x3.fill",
        "circle.lefthalf.filled",
        "clock",
        "doc",
        "doc.text",
        "exclamationmark.triangle",
        "figure.outdoor.cycle",
        "flag.checkered",
        "gearshape",
        "globe",
        "globe.europe.africa",
        "globe.europe.africa.fill",
        "hand.tap",
        "hand.tap.fill",
        "heart",
        "heart.fill",
        "icloud.and.arrow.down",
        "icloud.slash",
        "info.circle",
        "internaldrive",
        "line.3.horizontal.decrease.circle",
        "line.3.horizontal.decrease.circle.fill",
        "list.bullet",
        "list.bullet.rectangle",
        "list.number",
        "lock.shield",
        "magnifyingglass",
        "map",
        "mappin.and.ellipse",
        "medal.fill",
        "moon",
        "moon.zzz",
        "mountain.2",
        "paintbrush",
        "play.rectangle",
        "square.grid.3x3.fill",
        "star",
        "star.fill",
        "sun.max",
        "text.bubble",
        "ticket",
        "trash",
        "trophy",
        "trophy.fill",
        "tv",
        "tv.slash",
        "wifi.slash",
        "xmark",
        "xmark.circle",
        "xmark.circle.fill",
        "weather.sun",
        "weather.moon",
        "weather.cloud",
        "weather.cloudSun",
        "weather.cloudMoon",
        "weather.cloudRain",
        "weather.cloudDrizzle",
        "weather.cloudLightning",
        "weather.cloudSnow",
        "weather.cloudHail",
        "weather.cloudFog",
        "weather.cloudSunRain",
        "weather.cloudMoonRain",
    ]

    static func assetName(_ systemName: String) -> String? {
        names.contains(systemName) ? "cc." + systemName : nil
    }
}

extension Image {
    init(ccSymbol name: String) {
        if let asset = CCIcons.assetName(name) {
            self.init(asset)
        } else {
            self.init(systemName: name)
        }
    }
}

extension Label where Title == Text, Icon == Image {
    init(_ titleKey: LocalizedStringKey, ccSymbol name: String) {
        self.init { Text(titleKey) } icon: { Image(ccSymbol: name) }
    }

    @_disfavoredOverload
    init<S: StringProtocol>(_ title: S, ccSymbol name: String) {
        self.init { Text(title) } icon: { Image(ccSymbol: name) }
    }
}

/// Botón de tema de la cabecera, como el de la web: alterna entre claro y
/// oscuro y guarda la elección (la misma preferencia que Ajustes, Apariencia).
/// Muestra la luna en claro y el sol en oscuro.
struct ThemeToggleButton: View {
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        Button {
            Haptics.play(.selection)
            ThemeService.shared.setPreference(colorScheme == .dark ? .light : .dark)
        } label: {
            Image(ccSymbol: colorScheme == .dark ? "sun.max" : "moon")
                .frame(width: 36, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color.primary)
        .accessibilityLabel(colorScheme == .dark
            ? LocaleService.t("Cambiar a tema claro", "Switch to light theme")
            : LocaleService.t("Cambiar a tema oscuro", "Switch to dark theme"))
    }
}

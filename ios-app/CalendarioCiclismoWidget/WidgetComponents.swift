import SwiftUI
import UIKit
import WidgetKit

// MARK: - Paleta Grafito oficial (paridad con AppTheme / css/tokens.css)

private func wAdaptive(light: UInt32, dark: UInt32, lightAlpha: CGFloat = 1, darkAlpha: CGFloat = 1) -> Color {
    Color(uiColor: UIColor { traits in
        let hex = traits.userInterfaceStyle == .dark ? dark : light
        let alpha = traits.userInterfaceStyle == .dark ? darkAlpha : lightAlpha
        let r = CGFloat((hex >> 16) & 0xFF) / 255
        let g = CGFloat((hex >> 8) & 0xFF) / 255
        let b = CGFloat(hex & 0xFF) / 255
        return UIColor(red: r, green: g, blue: b, alpha: alpha)
    })
}

extension Color {
    /// Superficie de tarjeta Grafito (`#FFFFFF` claro / `#24262B` oscuro).
    static let wBackground = wAdaptive(light: 0xFFFFFF, dark: 0x24262B)
    /// Texto principal (`#1F1F1F` claro / `#F2F3F5` oscuro).
    static let wPrimary    = wAdaptive(light: 0x1F1F1F, dark: 0xF2F3F5)
    /// Texto secundario (`#5F6368` claro / `#A9ADB5` oscuro).
    static let wSecondary  = wAdaptive(light: 0x5F6368, dark: 0xA9ADB5)
    /// Texto atenuado legible (`#63686D` claro / `#959AA3` oscuro, ≥ 4,66:1 también sobre `wBadge`).
    static let wTertiary   = wAdaptive(light: 0x63686D, dark: 0x959AA3)
    /// Borde y divisor Grafito (`#D8DEE8` claro / `#3A3D44` oscuro).
    static let wDivider    = wAdaptive(light: 0xD8DEE8, dark: 0x3A3D44)
    /// Superficie neutra tintada para distintivos pasivos (`#F3F5F8` claro / `#2E3036` oscuro).
    static let wBadge      = wAdaptive(light: 0xF3F5F8, dark: 0x2E3036)
    /// Color de marca para el logotipo (`#1769E0` claro / `#B7F34A` oscuro).
    static let wBrand      = wAdaptive(light: 0x1769E0, dark: 0xB7F34A)
    /// Acento suave unificado para estados activos (`#DFEBFC` / `#1769E0` 10 % claro, `#B7F34A` 12 % oscuro).
    static let wBrandSoft  = wAdaptive(light: 0x1769E0, dark: 0xB7F34A, lightAlpha: 0.10, darkAlpha: 0.12)
    /// Texto de acento (`#1560BD` claro / `#B7F34A` oscuro).
    static let wAccentText = wAdaptive(light: 0x1560BD, dark: 0xB7F34A)
    /// Único color diferencial de badge: estado En directo (`#137333` claro / `#6DD58C` oscuro).
    static let wLive       = wAdaptive(light: 0x137333, dark: 0x6DD58C)
}

// MARK: - Escala tipográfica par (12 · 14 · 16 · 20)

enum WidgetTextSize: CGFloat {
    case s12 = 12, s14 = 14, s16 = 16, s20 = 20

    var textStyle: Font.TextStyle {
        switch self {
        case .s12: return .caption
        case .s14: return .subheadline
        case .s16: return .callout
        case .s20: return .title3
        }
    }
}

private struct WidgetFontModifier: ViewModifier {
    @ScaledMetric private var size: CGFloat
    private let weight: Font.Weight
    private let monospacedDigits: Bool

    init(size: WidgetTextSize, weight: Font.Weight, monospacedDigits: Bool) {
        _size = ScaledMetric(wrappedValue: size.rawValue, relativeTo: size.textStyle)
        self.weight = weight
        self.monospacedDigits = monospacedDigits
    }

    func body(content: Content) -> some View {
        let font = Font.system(size: size, weight: weight)
        content.font(monospacedDigits ? font.monospacedDigit() : font)
    }
}

extension View {
    func widgetFont(_ size: WidgetTextSize, weight: Font.Weight = .regular, monospacedDigits: Bool = false) -> some View {
        modifier(WidgetFontModifier(size: size, weight: weight, monospacedDigits: monospacedDigits))
    }
}

// MARK: - Bandera

/// Bandera empaquetada (`Shared/Flags.xcassets`). Las variantes regionales
/// ausentes caen a la bandera del país.
struct WidgetFlag: View {
    let code: String?
    var width: CGFloat = 18

    var body: some View {
        if let resolved = Self.resolved(code) {
            Image("Flags/\(resolved)")
                .resizable()
                .widgetAccentedRenderingMode(.fullColor)
                .scaledToFill()
                .frame(width: width, height: width * 0.75)
                .clipShape(RoundedRectangle(cornerRadius: 2))
                .accessibilityHidden(true)
        }
    }

    static func resolved(_ raw: String?) -> String? {
        guard let code = raw?.lowercased(), !code.isEmpty else { return nil }
        if UIImage(named: "Flags/\(code)") != nil { return code }
        if let base = code.split(separator: "-").first, UIImage(named: "Flags/\(base)") != nil { return String(base) }
        return nil
    }
}

// MARK: - Distintivo

/// Distintivo neutro salvo estado `Directo` (`badge.emphasized`), sin punto
/// decorativo.
struct WidgetBadgeView: View {
    let badge: WidgetBadge
    var size: WidgetTextSize = .s12
    var weight: Font.Weight = .medium

    var body: some View {
        HStack(spacing: 3) {
            if let symbol = badge.symbol {
                Image(systemName: symbol).imageScale(.small)
            }
            Text(badge.text).lineLimit(1)
        }
        .widgetFont(size, weight: weight, monospacedDigits: true)
        .foregroundStyle(badge.emphasized ? Color.wLive : Color.wSecondary)
    }
}

// MARK: - Logotipo

/// Marca de Calendario Ciclismo (calendario + bicicleta) de la cabecera de la
/// app, sin márgenes, en color de marca y acentuable en los modos tintados.
struct WidgetLogo: View {
    var height: CGFloat = 16

    var body: some View {
        Image("WidgetMark")
            .resizable()
            .renderingMode(.template)
            .widgetAccentable()
            .aspectRatio(74 / 32, contentMode: .fit)
            .frame(height: height)
            .foregroundStyle(Color.wBrand)
            .accessibilityHidden(true)
    }
}

// MARK: - Accesos de carrera terminada

/// Copa (resultados) y TV (Revive), con la iconografía neutra de Hoy. En los
/// tamaños que admiten varios enlaces cada icono abre su destino; en el resto,
/// se muestran como indicación.
struct WidgetFinishedActions: View {
    let results: URL?
    let revive: URL?
    let text: WidgetText
    var interactive = true
    var size: CGFloat = 16

    var body: some View {
        HStack(spacing: interactive ? 2 : 8) {
            if let results { icon("trophy", url: results, label: text.t("Resultados", "Results")) }
            if let revive { icon("tv", url: revive, label: text.t("Revive la carrera", "Relive the race")) }
        }
    }

    @ViewBuilder private func icon(_ symbol: String, url: URL, label: String) -> some View {
        let image = Image(systemName: symbol)
            .font(.system(size: size))
            .foregroundStyle(Color.wSecondary)
        if interactive {
            Link(destination: url) {
                image.frame(width: size + 14, height: size + 12).contentShape(Rectangle())
            }
            .accessibilityLabel(label)
        } else {
            image.accessibilityLabel(label)
        }
    }
}

// MARK: - Fila compacta (mediano y grande)

struct WidgetRow: View {
    let item: WidgetItem
    let now: Date
    let text: WidgetText

    private var state: WidgetRaceState { item.raceState(at: now) }
    private var dimmed: Bool { state == .rest || state == .cancelled }

    var body: some View {
        let actions = item.finishedActions(at: now)
        let badge = actions == nil ? item.badge(at: now, text: text) : nil
        HStack(spacing: 6) {
            Link(destination: item.url ?? URL(string: "calendariociclismo://tab/today")!) {
                HStack(spacing: 6) {
                    WidgetFlag(code: item.countryCode)
                        .frame(width: 20)
                    VStack(alignment: .leading, spacing: 1) {
                        HStack(spacing: 4) {
                            Text(item.name)
                                .widgetFont(.s14, weight: .semibold)
                                .foregroundStyle(Color.wPrimary)
                                .lineLimit(1)
                            if item.isCX {
                                Text("CX")
                                    .widgetFont(.s12, weight: .semibold)
                                    .foregroundStyle(Color.wSecondary)
                                    .padding(.horizontal, 4).padding(.vertical, 1)
                                    .background(Color.wBadge, in: RoundedRectangle(cornerRadius: 4))
                            }
                        }
                        HStack(spacing: 3) {
                            if !item.isCX, state != .rest, let icon = widgetStageIcon(item.primaryType) {
                                Image(systemName: icon).font(.system(size: 12, weight: .medium)).imageScale(.small)
                            }
                            wSeparated(item.detailLine(at: now, text: text)).lineLimit(1)
                        }
                        .widgetFont(.s12)
                        .foregroundStyle(Color.wSecondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if let badge, badge.url == nil {
                        WidgetBadgeView(badge: badge)
                    }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(item.accessibilityText(at: now, text: text))
            }
            if let badge, let url = badge.url {
                Link(destination: url) { WidgetBadgeView(badge: badge) }
            }
            if let actions {
                WidgetFinishedActions(results: actions.results, revive: actions.revive, text: text)
            }
        }
        .opacity(dimmed ? 0.78 : 1)
    }
}

// MARK: - Mensajes de estado

struct WidgetNextLine: View {
    let next: WidgetNext
    let now: Date
    let text: WidgetText

    var body: some View {
        Link(destination: next.url ?? URL(string: "calendariociclismo://tab/today")!) {
            HStack(spacing: 6) {
                WidgetFlag(code: next.countryCode, width: 16)
                VStack(alignment: .leading, spacing: 1) {
                    wSeparated(text.t("Próxima", "Next") + " · " + text.day(next.date, relativeTo: now))
                        .widgetFont(.s12, weight: .semibold)
                        .foregroundStyle(Color.wTertiary)
                    wSeparated([next.name, next.stageLabel].compactMap { $0 }.joined(separator: " · "))
                        .widgetFont(.s12, weight: .semibold)
                        .foregroundStyle(Color.wPrimary)
                        .lineLimit(1)
                }
                Spacer(minLength: 4)
                if let tv = text.time(next.tvStartUtc) {
                    WidgetBadgeView(badge: WidgetBadge(symbol: "tv", text: tv, emphasized: false))
                } else if let start = text.time(next.startUtc) {
                    WidgetBadgeView(badge: WidgetBadge(symbol: "clock", text: start, emphasized: false))
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

struct WidgetMessage: View {
    let title: String
    var symbol: String = "calendar"

    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: symbol)
            Text(title).lineLimit(2)
        }
        .widgetFont(.s14, weight: .semibold)
        .foregroundStyle(Color.wPrimary)
    }
}

struct WidgetStaleDot: View {
    var body: some View {
        Circle()
            .fill(Color.wTertiary)
            .frame(width: 6, height: 6)
            .accessibilityHidden(true)
    }
}

/// Texto con sus « · » dibujados como filetes, como `MetaSeparator` en la app:
/// el punto medio no se usa para separar datos.
func wSeparated(_ string: String) -> Text {
    let parts = string.components(separatedBy: " · ").map { Text(verbatim: $0) }
    let separator = (Text(verbatim: " ") + Text(Image(systemName: "poweron")).accessibilityLabel(Text(verbatim: ", ")) + Text(verbatim: " "))
        .fontWeight(.ultraLight)
    return parts.dropFirst().reduce(parts.first ?? Text(verbatim: "")) { $0 + separator + $1 }
}

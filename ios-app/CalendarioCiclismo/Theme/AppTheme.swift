import SwiftUI

/// Sistema de colores y tipografía — equivalente a los CSS variables de app.css.
enum AppTheme {

    // MARK: - Colores del tema (adaptables a light/dark)

    /// Color de acento principal.
    static let accent = Color("AccentColor")

    /// Texto e iconos sobre un relleno de acento: blanco sobre el azul de claro,
    /// oscuro sobre el lima de oscuro (`--btn-primary-text` de la web).
    static let onAccent = Color(light: "ffffff", dark: "0b0c0f")

    /// Texto e iconos sobre el tinte de acento de segmentos, chips y pestañas
    /// activas (`--accent-text` de la web): el azul de claro se quedaba en
    /// ~3,7:1 sobre el tinte del 15 %; #1560BD pasa 4,5:1. En oscuro, el lima.
    static let accentText = Color(light: "1560bd", dark: "b7f34a")

    /// Relleno de acento suave unificado para todos los estados activos
    /// (`--brand-soft` de la web: lima al 12 % en oscuro, azul al 10 % en claro).
    static let brandSoft = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(Color(hex: "b7f34a")).withAlphaComponent(0.12)
            : UIColor(Color(hex: "1769e0")).withAlphaComponent(0.10)
    })

    /// Versión opaca de `brandSoft` sobre superficie de tarjeta (`#3A4530` oscuro / `#DFEBFC` claro).
    static let brandSoftSolid = Color(light: "dfebfc", dark: "3a4530")

    /// Superficie neutra tintada (`--bg-tint`: `#2E3036` oscuro / `#F3F5F8` claro),
    /// usada en cabeceras de equipo de Inscritos y superficies elevadas neutras.
    static let surfaceTint = Color(light: "f3f5f8", dark: "2e3036")

    /// Alias unificados de estado activo (retirada la selección inversa negra/blanca).
    static let selectedFill = brandSoft
    static let onSelected = accentText

    /// Color de marca para el logo y el arranque: azul (#1769E0) en claro
    /// y lima (#B7F34A) en oscuro — espejo del `--brand` de la web y de Android.
    static let brandAccent = Color(light: "1769e0", dark: "b7f34a")

    /// Colores semánticos que se adaptan al modo claro/oscuro. En oscuro, la
    /// paleta Grafito de la web (`css/tokens.css`): superficies casi sin croma.
    static let background = Color(light: "eef1f5", dark: "0b0c0f")
    static let cardBackground = Color(light: "ffffff", dark: "24262b")
    /// Fondo común de las bandas con flechas (documentos, etapas, categorías y
    /// clasificaciones): el mismo en las celdas y en las zonas de flecha.
    static let railBackground = cardBackground
    static let cardBackgroundHover = Color(light: "e9edf3", dark: "2e3036")
    static let headerBackground = Color(light: "edf1f6", dark: "222429")
    static let secondaryBackground = Color(light: "e9edf3", dark: "2e3036")
    static let border = Color(light: "d8dee8", dark: "3a3d44")
    static let borderLight = Color(light: "e4e8ef", dark: "2e3036")
    /// Sombra de las tarjetas: negro 6 % en claro y 50 % en oscuro, como
    /// `--card-shadow` de la web.
    static let cardShadow = Color(uiColor: UIColor { traits in
        UIColor.black.withAlphaComponent(traits.userInterfaceStyle == .dark ? 0.5 : 0.06)
    })
    static let textPrimary = Color(.label)
    /// Texto secundario con `--text-muted` de la web: `secondaryLabel` se queda
    /// en 3,4:1 en claro sobre las tarjetas y no llega a AA.
    static let textMuted = Color(light: "5f6368", dark: "a9adb5")
    /// Texto atenuado legible (`--text-dim` de la web): `#959AA3` en oscuro
    /// garantiza ≥ 4,5:1 (4,66:1) también sobre `surfaceTint` (`#2E3036`).
    static let textDim = Color(light: "63686d", dark: "959aa3")

    /// Superficie neutra de etiquetas y estado único de pulsación: texto al
    /// 8 %, como `--badge-neutral-bg` y `--hover-bg` de la web.
    static let neutralFill = Color.primary.opacity(0.08)
    /// Etiqueta neutra pulsada (`--badge-neutral-hover`).
    static let neutralFillPressed = Color.primary.opacity(0.14)

    // MARK: - Escala visual (espejo de css/app.css)

    /// Márgenes de página, comunes a iOS, Android (`CCLayout`) y la web móvil:
    /// el primer elemento de cada vista empieza a la misma altura bajo la
    /// barra superior, y el contenido deja el mismo margen lateral.
    enum Layout {
        static let pageTop: CGFloat = 8
        static let pageSide: CGFloat = 16
    }

    /// Dos radios: 4 pt para controles y etiquetas, 8 pt para superficies.
    /// Los círculos se dibujan con `Circle`/`Capsule` solo donde son círculos.
    enum Radius {
        static let control: CGFloat = 4
        static let surface: CGFloat = 8
    }

    /// Escala tipográfica solo de pares (`--fs-1`, `--fs-3`..`--fs-7`). Cada tamaño
    /// escala con Dynamic Type según el estilo de texto más próximo.
    enum TextSize: CGFloat, CaseIterable {
        case s12 = 12, s14 = 14, s16 = 16, s20 = 20, s28 = 28, s36 = 36

        var textStyle: Font.TextStyle {
            switch self {
            case .s12: return .caption
            case .s14: return .subheadline
            case .s16: return .callout
            case .s20: return .title3
            case .s28: return .title
            case .s36: return .largeTitle
            }
        }
    }

    // Colores fijos para badges y estados
    /// Rojo y naranja de claro algo más oscuros que `--red` y `--orange` de la
    /// web: aparecen como texto sobre su propio tinte, que con los tonos web
    /// queda en 4,4:1 y 2,6:1; así pasan de 4,5:1.
    static let red = Color(light: "b3261e", dark: "ffb4ab")
    static let green = Color(light: "137333", dark: "6dd58c")
    static let blue = Color(light: "1a73e8", dark: "7fcfff")
    static let orange = Color(light: "954c00", dark: "ffb77c")

    /// Colores de icono de los materiales de Próximas (`css/proximas.css` y
    /// `css/tokens.css`), con ≥ 4,5:1 sobre el botón neutro en claro y oscuro.
    /// Solo el icono lleva color; el texto del botón va en `textPrimary`.
    enum UpcomingMaterial {
        static let list = Color(light: "1560bd", dark: "6aa6f8")
        static let schedule = Color(light: "006f80", dark: "45d9e0")
        static let map = green
        static let route = green
        static let guide = orange
        static let profile = orange
        static let tv = Color(light: "7b1fa2", dark: "d2b4ff")
        /// Mismo tono que TV: «Vídeos» ocupa la posición de TV.
        static let videos = tv
        static let results = Color(light: "6e6000", dark: "f0dc3c")
    }

    // MARK: - Colores de badges UCI

    struct BadgeColor {
        let background: Color
        let foreground: Color
    }

    /// Categoría UCI y género: superficie neutra (el color queda para el tipo
    /// de etapa y los estados).
    static func categoryBadgeColor(for category: String?, highContrast: Bool = false) -> BadgeColor {
        neutralBadgeColor(highContrast: highContrast)
    }

    /// Etiqueta neutra con texto atenuado (categoría, género).
    static func neutralBadgeColor(highContrast: Bool = false) -> BadgeColor {
        let base = BadgeColor(background: neutralFill, foreground: textMuted)
        return highContrast ? highContrastBadgeColor(background: base.background, foreground: base.foreground, highContrast: true) : base
    }

    /// Etiqueta neutra de enlace (TV, Íntegra, dorsales, orden de salida,
    /// resultados): texto principal sobre la superficie neutra.
    static func neutralLinkBadgeColor(highContrast: Bool = false) -> BadgeColor {
        let base = BadgeColor(background: neutralFill, foreground: textPrimary)
        return highContrast ? highContrastBadgeColor(background: base.background, foreground: base.foreground, highContrast: true) : base
    }

    // MARK: - Colores de tipos de etapa

    static func stageTypeBadgeColor(for type: String?, highContrast: Bool = false) -> BadgeColor {
        guard let type else { return BadgeColor(background: neutralFill, foreground: textMuted) }
        let base: BadgeColor
        // Claro con los tokens `--type-*` de la web (texto de 4,5:1 sobre su
        // fondo); oscuro con el tinte al 15 % y el color vivo.
        func tint(_ lightBg: String, _ lightFg: String, _ dark: String) -> BadgeColor {
            BadgeColor(
                background: Color(uiColor: UIColor { traits in
                    traits.userInterfaceStyle == .dark
                        ? UIColor(Color(hex: dark)).withAlphaComponent(0.15)
                        : UIColor(Color(hex: lightBg))
                }),
                foreground: Color(light: lightFg, dark: dark)
            )
        }
        switch type {
        case "flat": base = tint("e8f5e9", "2e7d32", "8cdc64")
        case "rolling": base = tint("dcedc8", "3f6b1f", "7ab85a")
        case "cotas": base = tint("edf0d4", "7a5410", "bcb755")
        case "medium_mountain": base = tint("fff3e0", "b34700", "ffb750")
        case "high_mountain", "summit_finish": base = tint("fce4ec", "b71c1c", "ff7864")
        case "uphill_finish": base = tint("fff0d8", "8f4a00", "ffa030")
        // Cronoescalada con el azul de contrarreloj, como `stage-type--chrono`
        // de la web.
        case "itt", "ttt", "chrono_climb": base = tint("e8f4fd", "1565c0", "64c8ff")
        case "cobbles": base = tint("f0f0f0", "616161", "a8a8a8")
        case "sterrato": base = tint("f5ede0", "795548", "d4bc8c")
        default: base = BadgeColor(background: neutralFill, foreground: textMuted)
        }
        return highContrast ? highContrastBadgeColor(background: base.background, foreground: base.foreground, highContrast: true) : base
    }

    // MARK: - TV status colors

    /// Color con significado solo en los estados: en directo verde, «No TV
    /// España» rojo, sin confirmar naranja. Emisión con hora, Íntegra y Live
    /// texto previo van en la etiqueta neutra de enlace.
    static func tvStatusColor(for status: String?, hasBroadcasts: Bool, highContrast: Bool = false) -> BadgeColor {
        let base: BadgeColor
        if status == "livetext" || status == "tv_live" {
            base = BadgeColor(background: green.opacity(0.15), foreground: green)
        } else if status == "none" {
            base = BadgeColor(background: neutralFill, foreground: textMuted)
        } else if status == "unavailable_es" {
            base = BadgeColor(background: red.opacity(0.15), foreground: red)
        } else if status == "pending" {
            base = BadgeColor(background: orange.opacity(0.15), foreground: orange)
        } else if status == "livetext_pre" || hasBroadcasts || status == "confirmed" {
            base = BadgeColor(background: neutralFill, foreground: textPrimary)
        } else {
            base = BadgeColor(background: neutralFill, foreground: textMuted)
        }
        return highContrast ? highContrastBadgeColor(background: base.background, foreground: base.foreground, highContrast: true) : base
    }
}

// MARK: - Grandes Vueltas

/// Color propio de las tres Grandes Vueltas (masculino y femenino) en claro y
/// oscuro (web: `--race-accent` de `css/app.css`). Lo llevan la etapa actual y
/// la pestaña activa de Clasificaciones; en el resto de carreras cae a
/// `AppTheme.brandSoft` + `AppTheme.accentText`.
struct RaceAccent {
    let fill: Color
    let ink: Color

    private static let tour = RaceAccent(fill: Color(hex: "ffe100"), ink: Color(hex: "10233f"))
    private static let giro = RaceAccent(fill: Color(hex: "ef5a9d"), ink: .white)
    private static let vuelta = RaceAccent(fill: Color(hex: "e30613"), ink: .white)

    // El «-2» del año evita otras carreras (giro-della-…, la-vuelta-a-…).
    private static let slugs: [(accent: RaceAccent, bases: [String])] = [
        (tour, ["tour-de-francia", "tour-de-francia-femenino", "tour-de-france", "tour-de-france-femmes"]),
        (giro, ["giro-de-italia", "giro-de-italia-femenino", "giro-ditalia", "giro-ditalia-women"]),
        (vuelta, ["la-vuelta", "la-vuelta-femenina"]),
    ]

    static func forSlug(_ slug: String?) -> RaceAccent? {
        guard let slug else { return nil }
        return slugs.first { $0.bases.contains { slug.hasPrefix("\($0)-2") } }?.accent
    }
}

extension EnvironmentValues {
    /// Color de la Gran Vuelta en pantalla; nil en el resto de carreras.
    @Entry var raceAccent: RaceAccent?
}

// MARK: - Tipografía

/// Cronometro Sans, la letra de la web (`--font-body`), en los cuatro pesos que
/// usa la escala. Los ficheros van en `Resources/Fonts` y en `UIAppFonts`.
enum CCTypeface {
    static func postScriptName(_ weight: Font.Weight) -> String {
        switch weight {
        case .bold, .heavy, .black: return "CronometroSans-Bold"
        case .semibold: return "CronometroSans-SemiBold"
        case .medium: return "CronometroSans-Medium"
        default: return "CronometroSans-Regular"
        }
    }

    /// «Texto en negrita» de accesibilidad: la letra del sistema engorda sola;
    /// una fuente propia no, así que cada peso sube un escalón.
    static func legible(_ weight: Font.Weight, _ legibility: LegibilityWeight?) -> Font.Weight {
        guard legibility == .bold else { return weight }
        switch weight {
        case .bold, .heavy, .black, .semibold, .medium: return .bold
        default: return .semibold
        }
    }

    static func uiFont(_ size: CGFloat, _ weight: Font.Weight) -> UIFont {
        UIFont(name: postScriptName(weight), size: size) ?? .systemFont(ofSize: size)
    }
}

extension Font {
    /// Cronometro Sans a tamaño fijo, para marcas, iconos y rótulos que no escalan.
    static func cc(_ size: CGFloat, weight: Font.Weight = .regular) -> Font {
        .custom(CCTypeface.postScriptName(weight), fixedSize: size)
    }

    /// Cronometro Sans con el tamaño de un estilo de texto del sistema y Dynamic Type.
    static func cc(_ style: Font.TextStyle, weight: Font.Weight = .regular) -> Font {
        let size: CGFloat
        switch style {
        case .largeTitle: size = 36
        case .title: size = 28
        case .title2, .title3: size = 20
        case .headline, .body, .callout: size = 16
        case .subheadline: size = 14
        case .footnote, .caption, .caption2: size = 12
        @unknown default: size = 16
        }
        return .custom(CCTypeface.postScriptName(style == .headline && weight == .regular ? .semibold : weight), size: size, relativeTo: style)
    }
}

/// Aplica un tamaño de la escala común con Dynamic Type.
private struct CCFontModifier: ViewModifier {
    @ScaledMetric private var size: CGFloat
    @Environment(\.legibilityWeight) private var legibilityWeight
    private let weight: Font.Weight

    init(size: AppTheme.TextSize, weight: Font.Weight) {
        _size = ScaledMetric(wrappedValue: size.rawValue, relativeTo: size.textStyle)
        self.weight = weight
    }

    func body(content: Content) -> some View {
        content.font(.custom(CCTypeface.postScriptName(CCTypeface.legible(weight, legibilityWeight)), fixedSize: size))
    }
}

extension View {
    /// Fuente de la escala común solo de pares (12, 14, 16, 20, 28 y 36 pt).
    func ccFont(_ size: AppTheme.TextSize, weight: Font.Weight = .regular) -> some View {
        modifier(CCFontModifier(size: size, weight: weight))
    }
}

// MARK: - Color extensions

extension Color {
    /// Crea Color desde hex string (sin #).
    init(hex: String) {
        let h = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
        let scanner = Scanner(string: h)
        var rgb: UInt64 = 0
        scanner.scanHexInt64(&rgb)

        let r = Double((rgb >> 16) & 0xFF) / 255
        let g = Double((rgb >> 8) & 0xFF) / 255
        let b = Double(rgb & 0xFF) / 255

        self.init(red: r, green: g, blue: b)
    }

    /// Color adaptable light/dark.
    init(light: String, dark: String) {
        self.init(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(Color(hex: dark)) : UIColor(Color(hex: light))
        })
    }
}

/// Separador de datos de las líneas secundarias: filete vertical fino en lugar
/// del «·», como `.sep` de la web.
enum MetaSeparator {
    /// Para concatenar `Text`: se trunca con la línea y escala con la letra.
    static var text: Text {
        // Con la letra del sistema: el símbolo toma de ella el peso ultrafino,
        // que Google Sans no tiene. Tamaño de `footnote`, el de las líneas de datos.
        // Etiqueta de pausa natural para VoiceOver (evita leer «power on»).
        (Text(verbatim: " ") + Text(Image(ccSymbol: "poweron")).accessibilityLabel(Text(verbatim: ", ")) + Text(verbatim: " "))
            .font(.system(.footnote, weight: .ultraLight))
            .foregroundStyle(AppTheme.textDim)
    }

    /// Une las partes con el filete; `nil` sin partes.
    static func joined(_ parts: [Text]) -> Text? {
        guard let first = parts.first else { return nil }
        return parts.dropFirst().reduce(first) { $0 + text + $1 }
    }

    /// Texto plano con sus « · » dibujados como filetes.
    static func text(_ string: String) -> Text {
        joined(string.components(separatedBy: " · ").map { Text(verbatim: $0) }) ?? Text(verbatim: "")
    }
}

/// El filete como vista suelta, entre elementos de una fila.
struct MetaSeparatorView: View {
    var color: Color = AppTheme.textDim
    @ScaledMetric(relativeTo: .footnote) private var height: CGFloat = 11

    var body: some View {
        Rectangle()
            .fill(color)
            .frame(width: 1, height: height)
            .accessibilityHidden(true)
    }
}

// MARK: - Botones de barra

/// Botón de la barra superior plano, sin la cápsula de cristal que iOS 26 pone
/// a cada elemento: los botones de barra van como en Android y en la web, solo
/// el icono sobre el fondo.
struct CCToolbarItem<Content: View>: ToolbarContent {
    let placement: ToolbarItemPlacement
    @ViewBuilder var content: () -> Content

    var body: some ToolbarContent {
        // Color neutro, como en Android y en la web: el acento queda para lo
        // que se quiere destacar.
        if #available(iOS 26, *) {
            ToolbarItem(placement: placement) { content().tint(Color.primary) }
                .sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: placement) { content().tint(Color.primary) }
        }
    }
}

/// Botón de volver plano. iOS 26 no deja quitar la cápsula al del sistema, así
/// que las pantallas apiladas lo ocultan y llevan uno propio con la misma
/// flecha. En la pantalla raíz de una pila no hay nada que ocultar.
private struct CCBackButtonModifier: ViewModifier {
    @Environment(\.isPresented) private var isPresented
    @Environment(\.dismiss) private var dismiss

    func body(content: Content) -> some View {
        content
            .navigationBarBackButtonHidden(isPresented)
            .toolbar {
                if isPresented {
                    CCToolbarItem(placement: .topBarLeading) {
                        Button { dismiss() } label: {
                            Image(ccSymbol: "arrow.left")
                                .frame(width: 36, height: 44, alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        .accessibilityLabel(LocaleService.t("Atrás", "Back"))
                    }
                }
            }
    }
}

extension View {
    func ccBackButton() -> some View { modifier(CCBackButtonModifier()) }

    /// Título de la barra. Si une dos datos («La Vuelta · Etapa 9»), se pinta
    /// con el filete separador en lugar del punto, como en Android; el título
    /// del sistema queda con coma para VoiceOver y el historial.
    @ViewBuilder
    func ccNavigationTitle(_ title: String) -> some View {
        if title.contains(" · ") {
            navigationTitle(title.replacingOccurrences(of: " · ", with: ", "))
                .toolbar {
                    ToolbarItem(placement: .principal) {
                        MetaSeparator.text(title)
                            .ccFont(.s16, weight: .semibold)
                            .lineLimit(1)
                            .accessibilityAddTraits(.isHeader)
                    }
                }
        } else {
            navigationTitle(title)
        }
    }
}

extension UINavigationController: @retroactive UIGestureRecognizerDelegate {
    /// Con el botón de volver propio, el gesto de volver desde el borde se
    /// conserva dando a su reconocedor un delegado que lo permite.
    open override func viewDidLoad() {
        super.viewDidLoad()
        interactivePopGestureRecognizer?.delegate = self
    }

    public func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        viewControllers.count > 1
    }
}

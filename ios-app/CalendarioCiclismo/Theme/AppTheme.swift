import SwiftUI

/// Sistema de colores y tipografía — equivalente a los CSS variables de app.css.
enum AppTheme {

    // MARK: - Colores del tema (adaptables a light/dark)

    /// Color de acento principal.
    /// Azul del rediseño: #1769e0 en claro, #1a73e8 en oscuro (el mismo del
    /// color `AccentColor` del catálogo).
    static let accent = Color(light: "1769e0", dark: "1a73e8")
    /// Texto de acento legible sobre el fondo (`accentText` del rediseño).
    static let accentText = Color(light: "1455c0", dark: "6aa6f8")

    /// Texto e iconos sobre un relleno de acento: blanco en claro y en oscuro.
    static let onAccent = Color(light: "ffffff", dark: "ffffff")

    /// Estado seleccionado único de la app (`inverseBg` / `inverseText`):
    /// relleno del color del texto con texto del color del fondo.
    static let inverseBg = Color(light: "10233f", dark: "f2f3f5")
    static let inverseText = Color(light: "ffffff", dark: "0b0c0f")
    /// Alias de los nombres anteriores del estado seleccionado.
    static let selectedFill = inverseBg
    static let onSelected = inverseText

    /// Color de marca del logotipo, el arranque y la bienvenida: azul en claro
    /// y lima en oscuro (`brand` del rediseño).
    static let brand = Color(light: "1769e0", dark: "b7f34a")
    static let brandAccent = brand

    /// Colores semánticos que se adaptan al modo claro/oscuro. En oscuro, la
    /// paleta Grafito de la web (`css/tokens.css`): superficies casi sin croma.
    static let background = Color(light: "f5f8fd", dark: "0b0c0f")
    static let cardBackground = Color(light: "f5f8fd", dark: "24262b")
    /// Fondo común de las bandas con flechas (documentos, etapas, categorías y
    /// clasificaciones): el mismo en las celdas y en las zonas de flecha.
    static let railBackground = cardBackground
    static let cardBackgroundHover = Color(light: "e8f1ff", dark: "2e3036")
    static let headerBackground = Color(light: "f5f8fd", dark: "222429")
    static let secondaryBackground = Color(light: "e8f1ff", dark: "2e3036")
    /// Fondo de las cabeceras de panel y del estado de pulsación.
    static let tint = Color(light: "e8f1ff", dark: "2e3036")
    static let border = Color(light: "c3ccd8", dark: "3a3d44")
    static let borderLight = Color(light: "cfd7e2", dark: "4c5058")
    /// Contorno de las tarjetas: el más marcado de la escala.
    static let borderStrong = Color(light: "7c8a9f", dark: "8f949d")
    /// Contorno de los controles: más suave que el de las tarjetas.
    static let controlBorder = Color(light: "959fad", dark: "6c6d70")
    /// Sombra de las tarjetas: negro 6 % en claro y 50 % en oscuro, como
    /// `--card-shadow` de la web.
    static let cardShadow = Color(uiColor: UIColor { traits in
        UIColor.black.withAlphaComponent(traits.userInterfaceStyle == .dark ? 0.5 : 0.06)
    })
    static let textPrimary = Color(light: "10233f", dark: "f2f3f5")
    static let textMuted = Color(light: "44546b", dark: "a9adb5")
    static let textDim = Color(light: "56657b", dark: "8f949d")

    /// Superficie neutra de etiquetas y estado único de pulsación: texto al
    /// 8 %, como `--badge-neutral-bg` y `--hover-bg` de la web.
    static let neutralFill = Color.primary.opacity(0.08)
    /// Etiqueta neutra pulsada (`--badge-neutral-hover`).
    static let neutralFillPressed = Color.primary.opacity(0.14)

    // MARK: - Escala visual (espejo de css/app.css)

    /// Dos radios: 4 pt para controles y etiquetas, 8 pt para superficies.
    /// Los círculos se dibujan con `Circle`/`Capsule` solo donde son círculos.
    enum Radius {
        static let control: CGFloat = 4
        static let surface: CGFloat = 8
    }

    /// Escala tipográfica de siete tamaños (`--fs-1` a `--fs-7`). Cada tamaño
    /// escala con Dynamic Type según el estilo de texto más próximo.
    enum TextSize: CGFloat, CaseIterable {
        case s12 = 12, s13 = 13, s14 = 14, s16 = 16, s20 = 20, s28 = 28, s36 = 36

        var textStyle: Font.TextStyle {
            switch self {
            case .s12: return .caption
            case .s13: return .footnote
            case .s14: return .subheadline
            case .s16: return .callout
            case .s20: return .title3
            case .s28: return .title
            case .s36: return .largeTitle
            }
        }
    }

    // MARK: - Teselas de la etapa (escala 1–5, de más fácil a más duro)

    struct TileColors {
        let background: Color
        let border: Color
        let text: Color
    }

    /// Iguales en claro y oscuro (espejo de `stage-tile--l1…l5` de la web).
    static func tileColors(level: Int) -> TileColors {
        switch min(5, max(1, level)) {
        case 1: return TileColors(background: Color(hex: "c9f6c2"), border: Color(hex: "18b400"), text: Color(hex: "1a6410"))
        case 2: return TileColors(background: Color(hex: "c2f6e7"), border: Color(hex: "4fd3a5"), text: Color(hex: "006b43"))
        case 3: return TileColors(background: Color(hex: "eef6c2"), border: Color(hex: "9cb400"), text: Color(hex: "546300"))
        case 4: return TileColors(background: Color(hex: "f6e7c2"), border: Color(hex: "e0bf62"), text: Color(hex: "6b4e00"))
        default: return TileColors(background: Color(hex: "f6c2c2"), border: Color(hex: "b40000"), text: Color(hex: "8f0000"))
        }
    }

    /// Etiqueta de las teselas, fija sobre sus fondos claros.
    static let tileLabel = Color(hex: "10233f")

    // MARK: - Marca de género del calendario

    static let genderFemale = Color(light: "ad1457", dark: "f48fb1")
    static let genderMale = Color(light: "1565c0", dark: "90caf9")

    // MARK: - Grandes Vueltas

    /// Acento de Tour, Giro y Vuelta: color y tinta del texto sobre él.
    struct GrandTourAccent {
        let color: Color
        let ink: Color
    }

    static func grandTourAccent(slug: String?) -> GrandTourAccent? {
        switch GrandTourLogic.kind(slug: slug) {
        case .tour: return GrandTourAccent(color: Color(hex: "ffe100"), ink: Color(hex: "10233f"))
        case .giro: return GrandTourAccent(color: Color(hex: "ef5a9d"), ink: Color(hex: "10233f"))
        case .vuelta: return GrandTourAccent(color: Color(hex: "e30613"), ink: Color(hex: "ffffff"))
        case nil: return nil
        }
    }

    // Colores fijos para badges y estados
    static let red = Color(light: "c5221f", dark: "ffb4ab")
    static let green = Color(light: "137333", dark: "6dd58c")
    static let blue = Color(light: "1a73e8", dark: "7fcfff")
    static let orange = Color(light: "e37400", dark: "ffb77c")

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
        guard let type else { return BadgeColor(background: .gray.opacity(0.15), foreground: .gray) }
        let base: BadgeColor
        switch type {
        case "flat":
            base = BadgeColor(background: Color(hex: "8cdc64").opacity(0.15), foreground: Color(hex: "8cdc64"))
        case "rolling":
            base = BadgeColor(background: Color(hex: "7ab85a").opacity(0.15), foreground: Color(hex: "7ab85a"))
        case "cotas":
            base = BadgeColor(background: Color(hex: "bcb755").opacity(0.15), foreground: Color(light: "8a8420", dark: "d4cd6a"))
        case "medium_mountain":
            base = BadgeColor(background: Color(hex: "ffb750").opacity(0.15), foreground: Color(light: "b87400", dark: "ffb750"))
        case "high_mountain", "summit_finish":
            base = BadgeColor(background: Color(hex: "ff7864").opacity(0.15), foreground: Color(hex: "ff7864"))
        case "uphill_finish":
            base = BadgeColor(background: Color(hex: "ffa030").opacity(0.15), foreground: Color(light: "b86000", dark: "ffa030"))
        // Cronoescalada con el azul de contrarreloj, como `badge--type-chrono`
        // de la web.
        case "itt", "ttt", "chrono_climb":
            base = BadgeColor(background: Color(hex: "64c8ff").opacity(0.15), foreground: Color(hex: "64c8ff"))
        case "cobbles":
            base = BadgeColor(background: Color(hex: "a8a8a8").opacity(0.15), foreground: Color(hex: "a8a8a8"))
        case "sterrato":
            base = BadgeColor(background: Color(hex: "d4bc8c").opacity(0.15), foreground: Color(hex: "d4bc8c"))
        default:
            base = BadgeColor(background: .gray.opacity(0.15), foreground: .gray)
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
            base = BadgeColor(background: Color.gray.opacity(0.1), foreground: textDim)
        } else if status == "unavailable_es" {
            base = BadgeColor(background: red.opacity(0.15), foreground: red)
        } else if status == "pending" {
            base = BadgeColor(background: orange.opacity(0.15), foreground: orange)
        } else if status == "livetext_pre" || hasBroadcasts || status == "confirmed" {
            base = BadgeColor(background: neutralFill, foreground: textPrimary)
        } else {
            base = BadgeColor(background: Color.gray.opacity(0.1), foreground: textDim)
        }
        return highContrast ? highContrastBadgeColor(background: base.background, foreground: base.foreground, highContrast: true) : base
    }
}

// MARK: - Tipografía

/// Aplica un tamaño de la escala común con Dynamic Type.
private struct CCFontModifier: ViewModifier {
    @ScaledMetric private var size: CGFloat
    private let weight: Font.Weight

    init(size: AppTheme.TextSize, weight: Font.Weight) {
        _size = ScaledMetric(wrappedValue: size.rawValue, relativeTo: size.textStyle)
        self.weight = weight
    }

    func body(content: Content) -> some View {
        content.font(AppTheme.montserrat(fixedSize: size, weight: weight))
    }
}

extension AppTheme {
    /// Montserrat estática: cada peso es un fichero distinto, así que se elige
    /// por nombre PostScript. Escala con Dynamic Type según `textStyle`.
    static func montserrat(size: CGFloat, weight: Font.Weight, textStyle: Font.TextStyle) -> Font {
        .custom(montserratName(weight: weight), size: size, relativeTo: textStyle)
    }

    /// Para el modificador `ccFont`, cuyo tamaño ya viene escalado por
    /// `@ScaledMetric` (evita escalar dos veces).
    static func montserrat(fixedSize: CGFloat, weight: Font.Weight) -> Font {
        .custom(montserratName(weight: weight), fixedSize: fixedSize)
    }

    static func montserratName(weight: Font.Weight) -> String {
        switch weight {
        case .bold, .heavy, .black: return "Montserrat-Bold"
        case .semibold: return "Montserrat-SemiBold"
        case .medium: return "Montserrat-Medium"
        default: return "Montserrat-Regular"
        }
    }
}

// MARK: - Lógica pura del rediseño (teselas, género, Grandes Vueltas)

/// Niveles 1–5 de las teselas de la etapa (espejo de `stageTileLevels` de la web).
enum StageTileLevels {
    static func level(_ value: Double, thresholds: [Double]) -> Int {
        for (index, limit) in thresholds.enumerated() where value < limit { return index + 1 }
        return thresholds.count + 1
    }

    static func distance(km: Double?) -> Int? {
        guard let km, km > 0 else { return nil }
        return level(km, thresholds: [150, 175, 200, 225])
    }

    static func elevation(meters: Int?) -> Int? {
        guard let meters else { return nil }
        return level(Double(meters), thresholds: [1000, 1750, 2500, 3250])
    }

    static func finish(avgGradient: Double?) -> Int? {
        guard let avgGradient else { return nil }
        return level(avgGradient, thresholds: [3, 4.5, 6, 8])
    }

    private static let typeLevels: [String: Int] = [
        "flat": 1, "ttt": 1, "itt": 2, "rolling": 2, "cotas": 3, "cobbles": 3,
        "sterrato": 3, "ribinou": 3, "uphill_finish": 3, "medium_mountain": 4,
        "high_mountain": 5, "chrono_climb": 5,
    ]

    /// Perfil por tipo de etapa; un final en alto o una cronoescalada
    /// secundaria sube un nivel (máximo 5).
    static func type(primary: String?, secondary: String?) -> Int? {
        guard let primary, let base = typeLevels[primary] else { return nil }
        if secondary == "summit_finish" || secondary == "chrono_climb" { return min(5, base + 1) }
        return base
    }
}

/// Marca de género del calendario: solo con la lista mixta (Todas o Pro).
enum GenderMarkLogic {
    /// `gender` es "female" o "male"; `mixedList` indica que el filtro activo
    /// no es de un solo género. Devuelve el símbolo o nil.
    static func symbol(gender: String?, mixedList: Bool) -> String? {
        guard mixedList else { return nil }
        if gender == "female" { return "♀" }
        if gender == "male" { return "♂" }
        return nil
    }

    /// El género a marcar ("female" o "male") o nil si no corresponde marca.
    static func markedGender(_ gender: String?, mixedList: Bool) -> String? {
        symbol(gender: gender, mixedList: mixedList) == nil ? nil : gender
    }
}

/// Marca de género del calendario: círculo de 16 pt con el color de género al
/// 12 % y el símbolo en ese color (♀ y ♂ por igual).
struct GenderMarkView: View {
    let gender: String

    var body: some View {
        let female = gender == "female"
        let color = female ? AppTheme.genderFemale : AppTheme.genderMale
        Text(female ? "♀" : "♂")
            .font(.system(size: 11, weight: .bold))
            .foregroundStyle(color)
            .frame(width: 16, height: 16)
            .background(color.opacity(0.12), in: Circle())
            .accessibilityLabel(female ? LocaleService.t("Femenino", "Women") : LocaleService.t("Masculino", "Men"))
    }
}

/// Acento de Gran Vuelta de la pantalla actual (nil en el resto de carreras).
private struct GrandTourAccentKey: EnvironmentKey {
    static let defaultValue: AppTheme.GrandTourAccent? = nil
}

extension EnvironmentValues {
    var grandTourAccent: AppTheme.GrandTourAccent? {
        get { self[GrandTourAccentKey.self] }
        set { self[GrandTourAccentKey.self] = newValue }
    }
}

/// Filete superior de la cabecera de una Gran Vuelta (4 pt con su acento).
private struct GrandTourTopLine: ViewModifier {
    @Environment(\.grandTourAccent) private var accent

    func body(content: Content) -> some View {
        content.overlay(alignment: .top) {
            if let accent {
                accent.color.frame(height: 4).allowsHitTesting(false)
            }
        }
    }
}

extension View {
    /// Filete superior con el acento de la Gran Vuelta; sin acento no pinta nada.
    /// Va antes de `ccCardSurface()` para quedar recortado a la tarjeta.
    func grandTourTopLine() -> some View {
        modifier(GrandTourTopLine())
    }

    /// Aplica el acento de Tour, Giro o Vuelta según el slug de la carrera;
    /// sin coincidencia deja el entorno como está.
    func grandTourAccent(slug: String?) -> some View {
        environment(\.grandTourAccent, AppTheme.grandTourAccent(slug: slug))
    }
}

/// Detección de las Grandes Vueltas por slug de la carrera.
enum GrandTourLogic {
    enum Kind { case tour, giro, vuelta }

    static func kind(slug: String?) -> Kind? {
        guard let slug = slug?.lowercased(), !slug.isEmpty else { return nil }
        // Con el año («-2…») detrás del nombre, para no coger otras carreras
        // (giro-della-…, la-vuelta-a-…), como la web.
        func matches(_ bases: [String]) -> Bool { bases.contains { slug.hasPrefix($0 + "-2") } }
        if matches(["tour-de-francia", "tour-de-francia-femenino", "tour-de-france", "tour-de-france-femmes"]) { return .tour }
        if matches(["giro-de-italia", "giro-de-italia-femenino", "giro-ditalia", "giro-ditalia-women"]) { return .giro }
        if matches(["la-vuelta", "la-vuelta-femenina"]) { return .vuelta }
        return nil
    }
}

extension View {
    /// Fuente de la escala común (12, 13, 14, 16, 20, 28 y 36 pt).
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

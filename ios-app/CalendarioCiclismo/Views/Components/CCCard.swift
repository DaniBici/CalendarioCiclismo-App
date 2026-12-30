import SwiftUI

/// Política común de anchura para las superficies adaptativas de la app.
/// La decisión depende del contenedor y de la size class, nunca de la pantalla
/// física ni del modelo de dispositivo.
enum AdaptiveLayoutPolicy {
    static let twoColumnThreshold: CGFloat = 620
    static let detailThreshold: CGFloat = 820
    static let spacing: CGFloat = 12
    static let contextColumnWidthCompact: CGFloat = 280
    static let contextColumnWidthWide: CGFloat = 320
    static let contextColumnWideThreshold: CGFloat = 1100
    static let startlistFourColumnThreshold: CGFloat = 1200
    static let maxStartlistColumns: Int = 4
    /// Columna lateral de contexto junto a una clasificación, orden de salida,
    /// jornada o ficha CX: 280 pt desde 740 pt y 320 pt desde 1100 pt, espejo
    /// de `.res-layout--context` en la web y `AdaptiveLayoutPolicy` en Android.
    static func contextColumnWidth(containerWidth: CGFloat) -> CGFloat {
        containerWidth >= contextColumnWideThreshold ? contextColumnWidthWide : contextColumnWidthCompact
    }

    /// Columna Equipo de las clasificaciones: con 600 pt de tabla, el equipo
    /// va a la derecha del corredor con el 36 % del ancho, como en la web; por
    /// debajo, `nil` y va en una segunda línea (Android: `teamColumnDp`).
    static let teamColumnThreshold: CGFloat = 600
    static func teamColumnWidth(tableWidth: CGFloat) -> CGFloat? {
        tableWidth >= teamColumnThreshold ? (tableWidth * 0.36).rounded() : nil
    }

    /// Ancho máximo del cintillo de destacadas y del selector de días de Hoy:
    /// en ventanas anchas quedan centrados en lugar de recorrer toda la
    /// ventana (Android: `HEADER_STRIP_MAX_DP`).
    static let headerStripMaxWidth: CGFloat = 640
    /// Ancho máximo de lectura de las pantallas de una columna (Ajustes) en
    /// ventanas anchas.
    static let readingWidth: CGFloat = 680
    /// Ancho máximo del detalle de Vídeos en `VideosSplitView`: el de las
    /// tarjetas de la lista de una columna.
    static let videoDetailWidth: CGFloat = 760
    /// Ancho máximo del contenido y los botones del onboarding.
    static let onboardingWidth: CGFloat = 520
    /// Ancho mínimo de contenedor para la columna lateral de contexto (mapa y
    /// horarios de ciclocross, 280 pt y 320 pt desde 1100 pt), espejo de
    /// `.res-layout--context` en la web (`@media (min-width: 761px)`): cubre
    /// todos los iPad tanto en vertical (desde iPad mini, 744 pt) como en
    /// horizontal, manteniendo fuera iPhone y ventanas compactas de iPadOS.
    static let contextColumnThreshold: CGFloat = 740

    static func feedColumns(width: CGFloat, isRegular: Bool) -> Int {
        isRegular && width >= twoColumnThreshold ? 2 : 1
    }

    static func usesContextColumn(width: CGFloat, isRegular: Bool) -> Bool {
        isRegular && width >= contextColumnThreshold
    }

    /// Rejilla de Inscritos: 1 columna en compacto, 2–3 en 740–1199 pt y hasta
    /// 4 columnas desde 1200 pt.
    static func startlistColumns(width: CGFloat, isRegular: Bool) -> Int {
        guard isRegular else { return 1 }
        let maxCols = width >= startlistFourColumnThreshold ? maxStartlistColumns : 3
        let usable = max(0, width)
        let fitted = Int((usable + spacing) / (290 + spacing))
        return min(maxCols, max(1, fitted))
    }

    /// Rejilla de Equipos: 1 columna en compacto, 3 en 740–1099 pt y 4 desde 1100 pt.
    static func teamsColumns(width: CGFloat, isRegular: Bool) -> Int {
        guard isRegular, width >= contextColumnThreshold else { return 1 }
        return width >= contextColumnWideThreshold ? 4 : 3
    }

    static func usesWideDetail(width: CGFloat, isRegular: Bool) -> Bool {
        isRegular && width >= detailThreshold
    }

    /// Estética web de escritorio en tabletas en horizontal (iPad apaisado):
    /// en vertical, las fichas de Equipos y Corredores siguen la vista móvil.
    static func usesLandscapeDesktopLayout(size: CGSize, isRegular: Bool) -> Bool {
        usesWideDetail(width: size.width, isRegular: isRegular) && size.width > size.height
    }

    static func rows<Item: Identifiable>(
        _ items: [Item],
        columns: Int,
        spansAllColumns: (Item) -> Bool = { _ in false }
    ) -> [AdaptiveGridRow<Item>] {
        guard columns > 1 else {
            return items.map { AdaptiveGridRow(items: [$0], spansAllColumns: true) }
        }
        var result: [AdaptiveGridRow<Item>] = []
        var pending: [Item] = []
        func flushPending() {
            guard !pending.isEmpty else { return }
            result.append(AdaptiveGridRow(items: pending, spansAllColumns: false))
            pending.removeAll(keepingCapacity: true)
        }
        for item in items {
            if spansAllColumns(item) {
                flushPending()
                result.append(AdaptiveGridRow(items: [item], spansAllColumns: true))
            } else {
                pending.append(item)
                if pending.count == columns { flushPending() }
            }
        }
        flushPending()
        return result
    }

    /// Filas estrictas para rejillas de 2 columnas (Hoy / Próximas): nunca
    /// estira una tarjeta impar o única al 100 % cuando `columns > 1`.
    static func strictRows<Item: Identifiable>(
        _ items: [Item],
        columns: Int
    ) -> [AdaptiveGridRow<Item>] {
        rows(items, columns: columns, spansAllColumns: { _ in false })
    }

    static func divisionSpacing(in _: GeometryProxy, fallback: CGFloat = 24) -> CGFloat {
        fallback
    }
}

struct AdaptiveGridRow<Item: Identifiable>: Identifiable {
    let items: [Item]
    let spansAllColumns: Bool
    var id: Item.ID { items[0].id }
}

/// Rejilla estricta de N columnas (p. ej. 2 cols en Hoy y Próximas) con tope
/// del `1 / columns` por tarjeta (50 % en 2 cols, sin estirar tarjetas impares
/// al 100 %) e igualación de altura por fila.
///
/// Paridad: Android `StrictAdaptiveGridRow`.
struct StrictAdaptiveGrid<Item: Identifiable, Content: View>: View {
    let items: [Item]
    let columns: Int
    var spacing: CGFloat = AdaptiveLayoutPolicy.spacing
    @ViewBuilder let content: (Item) -> Content

    var body: some View {
        let rows = AdaptiveLayoutPolicy.strictRows(items, columns: columns)
        LazyVStack(spacing: spacing) {
            ForEach(rows) { row in
                if columns <= 1 {
                    content(row.items[0])
                        .frame(maxWidth: .infinity, alignment: .top)
                } else {
                    HStack(alignment: .top, spacing: spacing) {
                        ForEach(row.items) { item in
                            content(item)
                                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                        }
                        if row.items.count < columns {
                            ForEach(0..<(columns - row.items.count), id: \.self) { _ in
                                Color.clear
                                    .frame(maxWidth: .infinity, maxHeight: 0)
                                    .accessibilityHidden(true)
                            }
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
}

// MARK: - Marca visual de equipo compartida (maillot mini + respaldo franjas)

/// Tamaños canónicos del maillot mini (`ResultTeamMark`).
/// - `.compact` (`16 pt`): subtítulos de equipo en móvil / tablet estrecha.
/// - `.regular` (`20 pt`): tablas de escritorio, Fichajes, Inscritos y cabecera de corredor.
enum ResultTeamMarkSize {
    case compact
    case regular
    case custom(CGFloat)

    var height: CGFloat {
        switch self {
        case .compact: return 16
        case .regular: return 20
        case .custom(let value): return value
        }
    }
}

/// Marca visual unificada de un equipo en Clasificaciones, Orden de salida,
/// Inscritos, Fichajes y Equipos (disponible fuera de WorldTour):
/// 1. Si `jerseyThumbUrl != nil` → solo miniatura `-256.webp` (`797:1024`),
///    nunca `TeamColorBands` a la vez.
/// 2. Si `jerseyThumbUrl == nil` → `TeamColorBands` solo si tiene colores
///    curados y cumple la regla de selecciones nacionales (`!isNationalSelection || mixed`).
///
/// Paridad: web `teamMarkHtml` / `resultTeamMark` (`js/team-appearance.js`) y Android `ResultTeamMark`.
struct ResultTeamMark: View {
    let jerseyThumbUrl: String?
    let fallbackTeam: Team?
    var mixed: Bool = false
    var height: CGFloat = ResultTeamMarkSize.regular.height

    init(team: Team, mixed: Bool = false, size: ResultTeamMarkSize) {
        self.jerseyThumbUrl = team.jerseyThumbUrl
        self.fallbackTeam = team
        self.mixed = mixed
        self.height = size.height
    }

    init(team: Team, mixed: Bool = false, height: CGFloat = ResultTeamMarkSize.regular.height) {
        self.jerseyThumbUrl = team.jerseyThumbUrl
        self.fallbackTeam = team
        self.mixed = mixed
        self.height = height
    }

    init(
        jerseyThumbUrl: String?,
        fallbackTeam: Team?,
        mixed: Bool = false,
        size: ResultTeamMarkSize = .regular
    ) {
        self.jerseyThumbUrl = jerseyThumbUrl
        self.fallbackTeam = fallbackTeam
        self.mixed = mixed
        self.height = size.height
    }

    var body: some View {
        Group {
            if let thumb = jerseyThumbUrl {
                TeamJerseyImage(urlString: thumb, height: height)
                    .fixedSize()
            } else if let team = fallbackTeam, team.hasResultBadge(mixed: mixed) {
                TeamColorBands(team: team)
            }
        }
        .accessibilityHidden(true)
    }
}

/// Tarjeta canónica de la app: superficie neutra de `AppTheme.cardBackground`
/// con el radio de superficie (`AppTheme.Radius.surface`, 8 pt) y la sombra
/// común. Sin tinte de carrera ni filete: el color de carrera solo marca el
/// avance de una jornada en directo y el perfil recorrido.
///
/// El contenido recibe el área interna ya recortada a la forma de la tarjeta;
/// cualquier gesto/ripple del contenido queda confinado a las esquinas.
///
/// Paridad: Android `CCCard`.
struct CCCard<Content: View>: View {
    @ViewBuilder var content: () -> Content

    var body: some View {
        content().ccCardSurface()
    }
}

// MARK: - Modificador de superficie para tarjetas

extension View {
    /// Superficie de tarjeta: fondo plano, radio de superficie y sombra común.
    /// `cornerRadius: 0` queda para superficies a sangre (listas a ancho
    /// completo); el resto usa el radio de superficie.
    ///
    /// Paridad: Android `CCCard`.
    func ccCardSurface(
        cornerRadius: CGFloat = AppTheme.Radius.surface,
        fill: Color = AppTheme.cardBackground
    ) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        return self
            .background(fill)
            .clipShape(shape)
            .ccCardShadow()
    }

    /// Sombra única de las tarjetas (negro 6 % en claro y 50 % en oscuro,
    /// radio 8, y = 3), la misma en todas las superficies: cintillo,
    /// listados, detalle y Ajustes.
    func ccCardShadow() -> some View {
        shadow(color: AppTheme.cardShadow, radius: 8, x: 0, y: 3)
    }
}

struct JornadaInfoCard<Content: View>: View {
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) { content() }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding()
            .ccCardSurface()
    }
}

import SwiftUI

/// Política común de anchura para las superficies adaptativas de la app.
/// La decisión depende del contenedor y de la size class, nunca de la pantalla
/// física ni del modelo de dispositivo.
enum AdaptiveLayoutPolicy {
    static let twoColumnThreshold: CGFloat = 620
    static let detailThreshold: CGFloat = 820
    static let spacing: CGFloat = 12
    /// Columna lateral de contexto junto a una clasificación (perfil y datos
    /// de la jornada; mapa y horarios de ciclocross): 280 pt y 320 pt desde
    /// 1100 pt de contenedor, como `.res-layout--context` de la web. En un
    /// iPad en vertical la clasificación conserva así cerca de dos tercios.
    static func contextColumnWidth(containerWidth: CGFloat) -> CGFloat {
        containerWidth >= 1100 ? 320 : 280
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
    /// Ancho de contenido mínimo para tres columnas de vídeos: tres
    /// tarjetas de 260 pt y dos separaciones. Cubre la pantalla interior del
    /// iPhone Duo en horizontal (951 pt) aunque lleve márgenes de seguridad
    /// laterales (Android: `VIDEO_THREE_COLUMN_MIN_DP`, medido sobre la
    /// ventana).
    static let videoThreeColumnThreshold: CGFloat = 3 * 260 + 2 * spacing

    static func feedColumns(width: CGFloat, isRegular: Bool) -> Int {
        isRegular && width >= twoColumnThreshold ? 2 : 1
    }

    /// Columnas de los vídeos de ciclocross: dos con el ancho de dos columnas
    /// de Hoy y tres en un contenedor apaisado con ancho para tres tarjetas
    /// (iPad y pantalla interior del iPhone Duo en horizontal). En vertical,
    /// dos.
    static func videoColumns(width: CGFloat, isLandscape: Bool, isRegular: Bool) -> Int {
        guard feedColumns(width: width, isRegular: isRegular) > 1 else { return 1 }
        return isLandscape && width >= videoThreeColumnThreshold ? 3 : 2
    }

    static func startlistColumns(width: CGFloat, isRegular: Bool) -> Int {
        guard isRegular else { return 1 }
        let usable = max(0, width)
        let fitted = Int((usable + spacing) / (290 + spacing))
        return min(3, max(1, fitted))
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

    static func divisionSpacing(in _: GeometryProxy, fallback: CGFloat = 24) -> CGFloat {
        fallback
    }
}

struct AdaptiveGridRow<Item: Identifiable>: Identifiable {
    let items: [Item]
    let spansAllColumns: Bool
    var id: Item.ID { items[0].id }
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

import SwiftUI

/// Logotipo de Calendario Ciclismo: los símbolos calados en una placa, sin
/// tratamiento de botón. Placa de Alejandro Monteagudo Niella.
struct CCHeaderMarkView: View {
    var width: CGFloat = 54

    /// En iPad la barra coloca el elemento sin cápsula a 10 pt del borde; el
    /// contenido de las pestañas empieza a 16 pt. El margen alinea la firma
    /// con las tarjetas.
    private static let padLeadingInset: CGFloat =
        UIDevice.current.userInterfaceIdiom == .pad ? 6 : 0

    var body: some View {
        // Placa del color de marca (azul en claro, lima en oscuro) con el
        // calendario y la bicicleta calados: se ven con el color del fondo.
        Image("HeaderPlate")
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .foregroundStyle(AppTheme.brand)
            .frame(width: width, height: width * 32 / 62)
            .padding(.leading, Self.padLeadingInset)
            .accessibilityHidden(true)
    }
}

/// Firma completa de la cabecera de Hoy, equivalente a la marca de la web.
struct CCHeaderBrandView: View {
    var title: String = "Calendario Ciclismo"
    var markWidth: CGFloat = 62
    /// Sin título, solo la placa: deja sitio al conmutador «CX | Ruta».
    var showsTitle = true

    var body: some View {
        HStack(spacing: 8) {
            CCHeaderMarkView(width: markWidth)
            if showsTitle {
                Text(title)
                    .font(.custom("MomoTrustDisplay-Regular", size: 20, relativeTo: .title3))
                    .foregroundStyle(AppTheme.brand)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }
        }
        .fixedSize(horizontal: true, vertical: false)
    }
}

/// Disciplina que muestra la pestaña Ciclocross mientras Hoy de carretera está
/// retirada (`RoadTodayAvailability`): su agenda o Hoy de carretera.
enum HomeDiscipline {
    case cyclocross, road
}

/// Conmutador «CX | Ruta» de la cabecera, a la izquierda de Ajustes: control
/// segmentado nativo, como el de Fichajes y Resultados. Mientras existe, la
/// firma de la cabecera muestra solo los símbolos. Espejo de
/// `HomeDisciplineSwitch` en Android y de `js/components/discipline-switch.js`.
struct HomeDisciplineSwitch: View {
    let selection: HomeDiscipline
    let onSelect: (HomeDiscipline) -> Void

    var body: some View {
        // Conmutador propio: seleccionado en `inverseBg`, contorno suave.
        HStack(spacing: 0) {
            segment(.cyclocross, title: "CX", label: LocaleService.t("Ciclocross", "Cyclocross"))
            segment(.road, title: LocaleService.t("Ruta", "Road"), label: LocaleService.t("Carretera", "Road"))
        }
        .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
                .stroke(AppTheme.controlBorder, lineWidth: 1)
        )
        .fixedSize()
        .accessibilityElement(children: .contain)
        .accessibilityLabel(LocaleService.t("Disciplina", "Discipline"))
    }

    private func segment(_ value: HomeDiscipline, title: String, label: String) -> some View {
        let isSelected = selection == value
        return Button {
            guard value != selection else { return }
            Haptics.play(.selection)
            onSelect(value)
        } label: {
            Text(title)
                .ccFont(.s13, weight: isSelected ? .bold : .medium)
                .foregroundStyle(isSelected ? AppTheme.inverseText : AppTheme.textPrimary)
                .padding(.horizontal, 10)
                .frame(minHeight: 32)
                .background(isSelected ? AppTheme.inverseBg : Color.clear)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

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
        // La placa lleva el azul de marca; se tiñe con el acento (lima en oscuro,
        // azul en claro), como el logotipo de la web.
        Image("HeaderPlate")
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .foregroundStyle(AppTheme.accent)
            .frame(width: width, height: width * 32 / 62)
            .padding(.leading, Self.padLeadingInset)
            .accessibilityHidden(true)
    }
}

/// Firma completa de la cabecera de Hoy, equivalente a la marca de la web.
struct CCHeaderBrandView: View {
    var title: String = "Calendario Ciclismo"
    /// Sin título, solo la placa: deja sitio al conmutador «CX | Ruta».
    var showsTitle = true

    var body: some View {
        HStack(spacing: 8) {
            CCHeaderMarkView()
            if showsTitle {
                Text(title)
                    .font(.cc(.title3, weight: .medium))
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
            }
        }
        .fixedSize(horizontal: true, vertical: false)
    }
}

/// Disciplina compartida por Próximas y Hoy: Ciclocross o Carretera.
enum HomeDiscipline: String, Equatable {
    case cyclocross, road
}

/// Preferencia compartida de disciplina para Próximas y Hoy.
/// Espejo de `cc_default_discipline` en la web (`js/services/today-season.js`)
/// y de `AppPreferences.defaultDiscipline` en Android: fijar Ruta con la
/// chincheta hace que la app abra siempre en Carretera (también durante el
/// periodo de ciclocross) y cambiar de disciplina en una vista cambia la otra.
@MainActor @Observable
final class HomeDisciplineStore {
    static let shared = HomeDisciplineStore()
    private static let pinKey = "default_discipline"

    var isRoadPinned: Bool {
        didSet {
            guard isRoadPinned != oldValue else { return }
            if isRoadPinned {
                UserDefaults.standard.set("road", forKey: Self.pinKey)
            } else {
                UserDefaults.standard.removeObject(forKey: Self.pinKey)
            }
        }
    }

    /// Disciplina activa en sesión, compartida por Próximas y Hoy.
    var active: HomeDiscipline

    private init() {
        let pinned = UserDefaults.standard.string(forKey: Self.pinKey) == "road"
        self.isRoadPinned = pinned
        let roadDefault = RoadTodayAvailability.isVisible() || !RoadTodayAvailability.isCyclocrossAvailable() || pinned
        self.active = roadDefault ? .road : .cyclocross
    }

    func select(_ discipline: HomeDiscipline) {
        active = discipline
    }

    func toggleRoadPin() {
        isRoadPinned.toggle()
    }

    /// Reevalúa la disponibilidad estacional al volver a primer plano sin pisar
    /// la preferencia fijada del usuario.
    func syncSeasonalAvailability(roadTodayVisible: Bool, cyclocrossAvailable: Bool) {
        if !cyclocrossAvailable {
            active = .road
        } else if roadTodayVisible {
            active = .road
        } else if isRoadPinned {
            active = .road
        }
    }
}

/// Conmutador «CX | Ruta» de la cabecera, a la izquierda de Ajustes: control
/// segmentado nativo con la chincheta de Ruta (disciplina predeterminada),
/// compartido por Próximas y Hoy. Espejo de `HomeDisciplineSwitch` en Android
/// y de `js/components/discipline-switch.js`.
struct HomeDisciplineSwitch: View {
    let selection: HomeDiscipline
    var isRoadPinned: Bool = HomeDisciplineStore.shared.isRoadPinned
    var onToggleRoadPin: (() -> Void)? = { HomeDisciplineStore.shared.toggleRoadPin() }
    let onSelect: (HomeDiscipline) -> Void

    /// Con el aspecto del selector de idioma de la cabecera de la web («ES» y
    /// «EN»): pieza compacta de radio 4 y la opción activa en selección
    /// inversa. Igual en Android y en la web móvil.
    var body: some View {
        HStack(spacing: 2) {
            // La disciplina inicial va primero: CX en su periodo y Ruta desde
            // el primer lunes del año (5.6), como Resultados y Vídeos.
            if RoadTodayAvailability.isCyclocrossPeriod() {
                option(.cyclocross, "CX", LocaleService.t("Ciclocross", "Cyclocross"))
                option(.road, LocaleService.t("Ruta", "Road"), LocaleService.t("Carretera", "Road"))
            } else {
                option(.road, LocaleService.t("Ruta", "Road"), LocaleService.t("Carretera", "Road"))
                option(.cyclocross, "CX", LocaleService.t("Ciclocross", "Cyclocross"))
            }
        }
        .padding(2)
        .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
        .fixedSize()
        .accessibilityElement(children: .contain)
        .accessibilityLabel(LocaleService.t("Disciplina", "Discipline"))
    }

    @ViewBuilder
    private func option(_ value: HomeDiscipline, _ label: String, _ name: String) -> some View {
        let active = value == selection
        let isRoad = value == .road
        let shape = RoundedRectangle(cornerRadius: AppTheme.Radius.control)
        if active && isRoad, let onToggleRoadPin {
            HStack(spacing: 4) {
                Text(label)
                    .ccFont(.s14, weight: .bold)
                    .foregroundStyle(AppTheme.onSelected)
                    .accessibilityLabel(name)
                    .accessibilityAddTraits([.isButton, .isSelected])
                Button {
                    Haptics.play(.selection)
                    onToggleRoadPin()
                } label: {
                    Image(systemName: isRoadPinned ? "pin.fill" : "pin")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(AppTheme.onSelected.opacity(isRoadPinned ? 1 : 0.72))
                        .frame(width: 22, height: 28)
                        .minimumHitArea(CGSize(width: 22, height: 28))
                }
                .buttonStyle(.plain)
                .accessibilityLabel(isRoadPinned
                    ? LocaleService.t("Quitar Ruta como predeterminada", "Unpin Road as default")
                    : LocaleService.t("Fijar Ruta como predeterminada", "Pin Road as default"))
            }
            .padding(.leading, 10)
            .padding(.trailing, 4)
            .frame(minHeight: 32)
            .background(AppTheme.selectedFill, in: shape)
        } else {
            Button {
                guard !active else { return }
                Haptics.play(.selection)
                onSelect(value)
            } label: {
                HStack(spacing: 4) {
                    Text(label)
                        .ccFont(.s14, weight: active ? .bold : .medium)
                    if isRoad && isRoadPinned {
                        Image(systemName: "pin.fill")
                            .font(.system(size: 12, weight: .semibold))
                            .accessibilityHidden(true)
                    }
                }
                .foregroundStyle(active ? AppTheme.onSelected : AppTheme.textMuted)
                .padding(.horizontal, 10)
                .frame(minWidth: 42, minHeight: 32)
                .background(active ? AppTheme.selectedFill : Color.clear, in: shape)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(name)
            .accessibilityAddTraits(active ? .isSelected : [])
        }
    }
}
// MARK: - Selector segmentado unificado

/// Opción individual de `CCSegmentedControl`.
struct CCSegmentOption<Value: Hashable>: Identifiable {
    let value: Value
    let label: String
    var systemImage: String? = nil
    var accessibilityLabel: String? = nil

    var id: Value { value }
}

/// Selector segmentado unificado (6.2): pista neutra (`AppTheme.neutralFill`),
/// radio de control (`4 pt`), relleno uniforme de `2 pt` y opción activa en
/// `AppTheme.selectedFill` (`brandSoft`) + `AppTheme.onSelected` (`accentText`).
/// Paridad exacta con Android `CCSegmentedRow` / `CCSegment` y web `.discipline-switch`.
struct CCSegmentedControl<Value: Hashable>: View {
    let title: String
    let options: [CCSegmentOption<Value>]
    @Binding var selection: Value
    var fillWidth: Bool = true
    var fontScale: AppTheme.TextSize = .s14
    var horizontalPadding: CGFloat? = nil
    var hapticOnChange: Bool = true

    private var shape: RoundedRectangle {
        RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
    }

    var body: some View {
        let pad = horizontalPadding ?? (fillWidth ? 6 : 10)
        HStack(spacing: 2) {
            ForEach(options) { option in
                let isSelected = option.value == selection
                Button {
                    guard !isSelected else { return }
                    if hapticOnChange { Haptics.play(.selection) }
                    selection = option.value
                } label: {
                    HStack(spacing: 5) {
                        if let systemImage = option.systemImage {
                            Image(systemName: systemImage)
                                .font(.system(size: 13, weight: isSelected ? .semibold : .medium))
                        }
                        Text(option.label)
                            .ccFont(fontScale, weight: isSelected ? .semibold : .medium)
                            .lineLimit(1)
                            .minimumScaleFactor(0.82)
                    }
                    .foregroundStyle(isSelected ? AppTheme.onSelected : AppTheme.textMuted)
                    .padding(.horizontal, pad)
                    .padding(.vertical, 4)
                    .frame(maxWidth: fillWidth ? .infinity : nil, minHeight: 32)
                    .background(isSelected ? AppTheme.selectedFill : Color.clear, in: shape)
                    .contentShape(shape)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(option.accessibilityLabel ?? option.label)
                .accessibilityAddTraits(isSelected ? .isSelected : [])
            }
        }
        .padding(2)
        .background(AppTheme.neutralFill, in: shape)
        .fixedSize(horizontal: !fillWidth, vertical: true)
        .animation(.easeInOut(duration: 0.16), value: selection)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(title)
    }
}

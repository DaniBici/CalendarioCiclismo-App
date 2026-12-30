import SwiftUI

private enum CalendarSelection: Identifiable, Hashable {
    case stage(String)
    case race(Race)

    var id: String {
        switch self {
        case .stage(let id): "stage-\(id)"
        case .race(let race): "race-\(race.id)"
        }
    }
}

/// Mes concreto (1-12) en que abre Calendario.
struct CalendarMonth: Hashable {
    let year: Int
    let month: Int

    /// Mes de una fecha «YYYY-MM-DD».
    init?(dateKey: String) {
        guard let year = Int(dateKey.prefix(4)), let month = Int(dateKey.dropFirst(5).prefix(2)),
              (1...12).contains(month) else { return nil }
        self.year = year
        self.month = month
    }
}

/// Calendario empujado en la pila de la pestaña en curso (6.0: ya no es una
/// pestaña). Con `month`, abre en ese mes; sin él, en el de siempre.
struct CalendarRoute: Hashable {
    var month: CalendarMonth? = nil
}

/// Calendario: alternancia Mes/Temporada y, sin subvista guardada,
/// Temporada. En iPad igual que en el iPhone y que la web: una vista cada vez
/// (decisión de Dani, 2026-12-08), con sus diseños anchos.
struct CalendarTabView: View {
    /// Mes en que abre (la fecha de Hoy o de Próximas); nil, el de siempre.
    var initialMonth: CalendarMonth? = nil
    @AppStorage("calendar_subview") private var sub: String = "season"
    @State private var selection: CalendarSelection?

    var body: some View {
        calendar
            // Empujado desde Hoy o Próximas: título y flecha comunes a Mes y
            // Temporada; en la barra solo quedan el buscador y el cambio de vista.
            .ccBackButton()
            .navigationTitle(LocaleService.t("Calendario", "Calendar"))
            .navigationBarTitleDisplayMode(.inline)
            .background(AppTheme.background.ignoresSafeArea())
            .navigationDestination(for: RaceDay.self) { raceDay in
                StageDetailView(raceDayId: raceDay.id, raceIdHint: raceDay.raceId)
            }
            .navigationDestination(for: ChampionshipsRoute.self) { _ in
                ChampionshipsView()
            }
            .navigationDestination(item: $selection) { destination in
                switch destination {
                case .stage(let id): StageDetailView(raceDayId: id)
                case .race(let race): RaceDetailView(raceId: race.id, initialRace: race)
                }
            }
    }

    @ViewBuilder
    private var calendar: some View {
        if sub == "season" {
            SeasonView(
                switchAction: { sub = "month" },
                onOpenStage: { selection = .stage($0) },
                onOpenRace: { selection = .race($0) },
                initialMonth: initialMonth
            )
        } else {
            MonthView(switchAction: { sub = "season" }, initialMonth: initialMonth)
        }
    }
}

/// Fecha de la fila de Hoy y de Próximas («20 de diciembre»), con icono de
/// calendario y flecha: abre Calendario en ese mes, en la pila de la pestaña.
struct CalendarDateButton: View {
    let dateKey: String
    var minimumScaleFactor: CGFloat = 1
    var showWeekday: Bool = false

    var body: some View {
        let date = showWeekday ? DateFormatting.formatDateLabel(dateKey) : DateFormatting.formatDayMonth(dateKey)
        NavigationLink(value: CalendarRoute(month: CalendarMonth(dateKey: dateKey))) {
            HStack(spacing: 6) {
                Image(ccSymbol: "calendar")
                    .font(.cc(13))
                Text(date)
                    .ccFont(.s14, weight: .medium)
                    .lineLimit(1)
                    .minimumScaleFactor(minimumScaleFactor)
                Image(ccSymbol: "chevron.right")
                    .font(.cc(11))
            }
            .foregroundStyle(AppTheme.textMuted)
            .frame(minHeight: 32)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(LocaleService.t("Abrir calendario", "Open calendar"))
        .accessibilityValue(date)
        .accessibilityIdentifier(AccessibilityID.openCalendarButton)
    }
}

// MARK: - Componentes comunes de Mes y Temporada

/// Pulsación neutra de las filas del calendario: superficie gris al 8 %
/// (`--hover-bg`), sin tinte del color de carrera.
struct CalendarPressStyle: ButtonStyle {
    var cornerRadius: CGFloat = 0

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .overlay {
                if configuration.isPressed {
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .fill(AppTheme.neutralFill)
                        .allowsHitTesting(false)
                }
            }
            .contentShape(Rectangle())
    }
}

/// Chip de filtro (`.tcat-btn`) de Campeonatos: inactivo sobre la superficie
/// de tarjeta con texto secundario; activo con el acento al 15 % y texto de
/// acento.
struct CalendarFilterChipLabel: View {
    let label: String
    let isActive: Bool

    var body: some View {
        Text(label)
            .ccFont(.s14, weight: isActive ? .semibold : .medium)
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(isActive ? AppTheme.brandSoft : AppTheme.cardBackground)
            .foregroundStyle(isActive ? AppTheme.accentText : AppTheme.textMuted)
            .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control))
    }
}

/// Chip de mes (`.cal-month-chip`): sin fondo en reposo; el activo con el
/// acento al 15 % y texto de acento.
struct CalendarMonthChipLabel: View {
    let label: String
    let isSelected: Bool

    var body: some View {
        Text(label)
            .ccFont(.s14, weight: isSelected ? .semibold : .medium)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(isSelected ? AppTheme.brandSoft : Color.clear)
            .foregroundStyle(isSelected ? AppTheme.accentText : AppTheme.textPrimary)
            .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control))
    }
}

/// Selector de año o país (`CalendarSelectorChip` de Android): icono y texto
/// sobre la superficie de tarjeta.
struct CalendarSelectorLabel: View {
    let icon: String
    let label: String

    var body: some View {
        HStack(spacing: 6) {
            Image(ccSymbol: icon)
            Text(label)
                .lineLimit(1)
        }
        .ccFont(.s14, weight: .semibold)
        .foregroundStyle(AppTheme.textPrimary)
        .padding(.horizontal, 10)
        .padding(.vertical, 7)
        .background(AppTheme.cardBackground)
        .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.control))
        .fixedSize()
        .contentShape(Rectangle())
    }
}

/// Fila bajo la barra, igual en Mes y Temporada: selectores a la izquierda y
/// «Filtros» a la derecha. En la barra, con la flecha de volver, no cabían y
/// iOS los escondía en un menú «…». Con letra muy grande, «Filtros» baja.
struct CalendarSelectorsRow<Selectors: View>: View {
    @ViewBuilder var selectors: Selectors

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) {
                selectors
                Spacer(minLength: 0)
                filters
            }
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 8) { selectors }
                filters
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, AppTheme.Layout.pageSide)
        .padding(.vertical, 6)
    }

    /// Nivel y género, compartidos con Hoy y Próximas (`RaceFilterStore`).
    private var filters: some View {
        RoadFiltersMenu { isActive in
            RaceFiltersMenuLabel(isActive: isActive)
        }
        .tint(AppTheme.textMuted)
        .fixedSize()
        .accessibilityIdentifier(AccessibilityID.categoryFilters)
    }
}

/// Marca de la fila sintética de Campeonatos Nacionales: globo terráqueo
/// (Twemoji 1F30D, CC-BY 4.0, el mismo asset que Android) en gris, en el hueco
/// del logotipo.
struct CalendarChampionshipsMark: View {
    var body: some View {
        Image("GlobeEuropeAfrica")
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .frame(width: 20, height: 20)
            .foregroundStyle(AppTheme.textMuted)
            .frame(width: 28, height: 28)
            .accessibilityHidden(true)
    }
}

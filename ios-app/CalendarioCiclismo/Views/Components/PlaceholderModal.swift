import SwiftUI

/// Alerta nativa centrada para carreras sin información extra. Una carrera
/// sin jornadas publicadas, sin cancelar y con lista importada no la muestra:
/// abre su lista directamente, apilada sobre la vista de origen y sin caminos
/// a la competición ni a sus jornadas.
struct PlaceholderModalOverlay: ViewModifier {
    @Binding var item: PlaceholderModalItem?
    @Environment(\.openURL) private var openURL
    @Environment(\.stackNavigate) private var stackNavigate
    @State private var alertItem: PlaceholderModalItem?
    @State private var startlistRaceId: IdentifiableID?

    func body(content: Content) -> some View {
        content
            .alert(dialogTitle, isPresented: Binding(
                get: { alertItem != nil },
                set: { if !$0 { alertItem = nil } }
            )) {
                if let alertItem {
                    if let urlString = alertItem.websiteUrl, let url = URL(string: urlString) {
                        Button(LocaleService.t("Web oficial", "Official website")) { openURL(url) }
                    }
                    Button(LocaleService.t("Cerrar", "Close"), role: .cancel) {}
                }
            } message: {
                if let alertItem { Text(dialogMessage(for: alertItem)) }
            }
            .navigationDestination(item: $startlistRaceId) { wrapper in
                StartlistView(raceId: wrapper.id)
            }
            .onChange(of: item?.id) {
                guard let current = item else { return }
                item = nil
                Task { await open(current) }
            }
    }

    /// Lista directa si la carrera no tiene ficha; si no, el aviso. Sin saber
    /// si hay jornadas (Hoy, Mes), se consultan; ante un fallo, el aviso.
    private func open(_ current: PlaceholderModalItem) async {
        let race = current.race
        if RaceLogic.opensStartlistDirectly(race, hasPublishedDays: false) {
            let hasDays: Bool
            if let known = current.hasPublishedDays {
                hasDays = known
            } else {
                hasDays = (try? await SupabaseService.shared.raceDayIds(byRaceId: race.id).isEmpty == false) ?? true
            }
            if !hasDays {
                if let stackNavigate {
                    stackNavigate.push(TeamsUpcomingDestination.startlist(race.id))
                } else {
                    startlistRaceId = IdentifiableID(id: race.id)
                }
                return
            }
        }
        alertItem = current
    }

    private var dialogTitle: String { alertItem?.race.localizedName ?? "" }

    private func dialogMessage(for item: PlaceholderModalItem) -> String {
        let race = item.race
        let rd = item.raceDay
        let detail: String
        if let rd, !rd.stageLabel.isEmpty {
            detail = "\(rd.stageLabel), \(DateFormatting.formatDateLong(rd.dateKey))"
        } else if let rd {
            detail = DateFormatting.formatDateLong(rd.dateKey)
        } else {
            detail = DateFormatting.formatDateRange(start: race.startDate, end: race.endDate)
        }
        let message: String
        if rd?.isCancelledDay == true {
            message = "Etapa cancelada"
        } else if race.isCancelled {
            message = "Carrera cancelada"
        } else {
            let dateKey = rd?.dateKey ?? race.startDate ?? ""
            message = DateFormatting.todayKey() < dateKey
                ? "Por ahora sin información extra"
                : "Sin información extra"
        }
        return detail.isEmpty ? message : "\(detail)\n\n\(message)"
    }
}

/// Data for the placeholder modal.
struct PlaceholderModalItem: Identifiable {
    let id = UUID()
    let race: Race
    let raceDay: RaceDay?
    let websiteUrl: String?
    /// Si la carrera tiene jornadas publicadas; `nil` si quien abre no lo sabe.
    let hasPublishedDays: Bool?

    init(race: Race, raceDay: RaceDay?, websiteUrl: String? = nil, hasPublishedDays: Bool? = nil) {
        self.race = race
        self.raceDay = raceDay
        self.websiteUrl = websiteUrl
        self.hasPublishedDays = hasPublishedDays
    }
}

/// Alerta de placeholder para carreras CX: la ficha no tiene nada que mostrar
/// (ni documento, ni horarios, ni inscritos, ni clasificaciones) o la prueba
/// está cancelada. Mismo mensaje que en Hoy en Carretera y en el modal de
/// Android.
private struct CxPlaceholderModalOverlay: ViewModifier {
    @Binding var race: CxRace?
    func body(content: Content) -> some View {
        content.alert(dialogTitle, isPresented: Binding(
            get: { race != nil },
            set: { if !$0 { race = nil } }
        )) {
            Button(LocaleService.t("Cerrar", "Close"), role: .cancel) {}
        } message: {
            if let race { Text(dialogMessage(for: race)) }
        }
    }
    private var dialogTitle: String { race.map { LocaleService.t($0.name, $0.nameEn ?? $0.name) } ?? "" }
    private func dialogMessage(for race: CxRace) -> String {
        if race.isCancelled { return LocaleService.t("Carrera cancelada", "Race cancelled") }
        return DateFormatting.todayKey() < race.dateKey
            ? LocaleService.t("Por ahora sin información extra", "No additional information yet")
            : LocaleService.t("Sin información extra", "No additional information")
    }
}

extension View {
    func cxPlaceholderModal(_ race: Binding<CxRace?>) -> some View {
        modifier(CxPlaceholderModalOverlay(race: race))
    }
}

extension View {
    func placeholderModal(item: Binding<PlaceholderModalItem?>) -> some View {
        modifier(PlaceholderModalOverlay(item: item))
    }
}

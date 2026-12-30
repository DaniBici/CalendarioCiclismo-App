import SwiftUI

/// Vista de detalle de una carrera — equivalente a `competicion.html` + `competicion.js`.
struct RaceDetailView: View {
    let raceId: String
    /// Nombre conocido por la pantalla de origen, para rotular la carga.
    var raceName: String? = nil

    @State private var viewModel: RaceDetailViewModel

    /// `initialRace`: carrera ya cargada por la pantalla de origen
    /// (Temporada). La cabecera se muestra al instante y las etapas aparecen
    /// al llegar, sin pantalla de carga.
    init(raceId: String, raceName: String? = nil, initialRace: Race? = nil) {
        self.raceId = raceId
        self.raceName = raceName
        let model = RaceDetailViewModel()
        model.race = initialRace
        _viewModel = State(initialValue: model)
    }
    @State private var showStartlist = false
    @State private var safariURL: URL?
    @State private var manager = NotificationManager.shared
    @State private var raceFollow = RaceFollowService.shared
    /// Jornadas con resultados in-house (raceDayId → stageNumber): el trofeo de
    /// esas etapas navega a la pantalla nativa de clasificaciones. Diferido y no
    /// bloqueante. Pasa las jornadas para resolver el caso de un día/general
    /// (stage sin raceDayId).
    @State private var inhouseByDay: [String: Int?] = [:]
    /// Push programático (por valor) a la pantalla de resultados in-house.
    @State private var resultsRoute: ResultsRoute?
    /// Jornada abierta en su panel Vídeos desde su fila terminada.
    @State private var stageVideosRoute: StageVideosRoute?
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @State private var listWidth: CGFloat = 0

    var body: some View {
        // Sin jornadas publicadas pero con lista (buscador, enlaces, avisos):
        // la ficha vacía cede el sitio a la lista.
        if viewModel.hasLoaded, viewModel.days.isEmpty, let race = viewModel.race,
           RaceLogic.opensStartlistDirectly(race, hasPublishedDays: false) {
            StartlistView(raceId: raceId)
        } else {
            detail
        }
    }

    private var detail: some View {
        LoadingGate(
            isLoading: viewModel.race == nil && viewModel.error == nil,
            title: viewModel.race?.localizedName ?? raceName ?? LocaleService.t("Carrera", "Race")
        ) {
            if let error = viewModel.error {
                ErrorView(message: error) {
                    Task { await viewModel.load(raceId: raceId) }
                }
            } else if let race = viewModel.race {
                ScrollView {
                    VStack(spacing: 0) {
                        raceHeader(race)

                        if viewModel.days.isEmpty {
                            if !viewModel.isLoading {
                            EmptyStateView(
                                icon: "list.bullet",
                                title: LocaleService.t("Sin etapas publicadas", "No stages published"),
                                subtitle: LocaleService.t(
                                    "Las etapas se irán publicando próximamente",
                                    "Stages will be published soon"
                                )
                            )
                            .frame(minHeight: 200)
                            }
                        } else {
                            stagesList(race: race)
                        }
                    }
                }
                // Tarea no estructurada: si SwiftUI cancela la acción de recarga
                // al repintar la vista, las peticiones en curso no se cancelan.
                .refreshable { await Task { await viewModel.load(raceId: raceId) }.value }
                // Página completa en la pila, como desde Hoy, la jornada y
                // Resultados.
                .navigationDestination(isPresented: $showStartlist) {
                    StartlistView(raceId: race.id)
                }
                .safariSheet(url: $safariURL)
                // Push por valor a la pantalla de resultados in-house (trofeo).
                .navigationDestination(item: $stageVideosRoute) { route in
                    StageDetailView(raceDayId: route.raceDayId, raceIdHint: route.raceId, titleHint: route.title, initialSection: "videos")
                }
                .navigationDestination(item: $resultsRoute) { route in
                    ResultsView(raceId: route.raceId, initialStageNumber: route.stageNumber, initialStageSuffix: route.stageSuffix)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(viewModel.race?.name ?? raceName ?? LocaleService.t("Carrera", "Race"))
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .task { await viewModel.load(raceId: raceId) }
        // Mapa de jornadas con resultados in-house, diferido tras la carga.
        .task(id: viewModel.days.map(\.id).joined(separator: ",")) {
            let days = viewModel.days.map { ($0.raceDay.id, $0.raceDay.stageNumber) }
            guard !days.isEmpty else {
                inhouseByDay = [:]
                return
            }
            let cancelled = Set(viewModel.days.filter { $0.raceDay.isCancelledDay }.map { $0.raceDay.id })
            inhouseByDay = await SupabaseService.shared.inhouseStagesForDays(
                raceId: raceId, days: days, cancelledDayIds: cancelled
            )
        }
        .onChange(of: viewModel.race?.id) {
            if let race = viewModel.race {
                AnalyticsService.shared.logScreenView("race_detail", parameters: [
                    "race_id": raceId,
                    "race_name": race.name,
                ])
            }
        }
    }

    // MARK: - Stages list

    /// Jornadas en una columna o, en ancho regular, en dos, como Hoy y la
    /// lista de Competición de la web desde 761 px. Una jornada suelta ocupa
    /// media fila a la izquierda.
    private func stagesList(race: Race) -> some View {
        let columns = AdaptiveLayoutPolicy.feedColumns(
            width: max(0, listWidth - 32),
            isRegular: horizontalSizeClass == .regular
        )
        let rows = AdaptiveLayoutPolicy.rows(viewModel.days, columns: columns)
        return LazyVStack(spacing: 8) {
            ForEach(rows) { row in
                if columns == 1 || row.spansAllColumns {
                    stageRow(day: row.items[0], race: race)
                } else {
                    // Misma altura para las tarjetas de la fila.
                    HStack(alignment: .top, spacing: 8) {
                        ForEach(row.items) { day in
                            stageRow(day: day, race: race)
                                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                        }
                        if row.items.count < columns {
                            Color.clear.frame(maxWidth: .infinity, maxHeight: 0)
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .padding(.horizontal)
        // Separa la primera tarjeta de etapa del encabezado
        // (logo + datos + botones de documentación).
        .padding(.top, 14)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { listWidth = $0 }
    }

    @ViewBuilder
    private func stageRow(day: EnrichedRaceDay, race: Race) -> some View {
        // Resultados/Revive solo si esta jornada tiene clasificación propia: el
        // trofeo va a la pantalla nativa.
        // La jornada de descanso no lleva trofeo, Revive ni vídeos.
        let isRestDay = day.raceDay.isRestDay
        let hasInhouse = !isRestDay && inhouseByDay.index(forKey: day.id) != nil
        let inhouseStage = inhouseByDay[day.id].flatMap { $0 }
        let showResults = hasInhouse
        // Revive/TV solo acompaña al acceso a Resultados; la hora de meta por sí
        // sola no activa el botón en la vista de Competición.
        let videoTargets = FinishedVideoTargets(item: day, hasResults: showResults)
        let reviveURL = videoTargets.reviveURL
        let row = StageRowView(
            item: day,
            race: race,
            onShowResults: showResults ? {
                Haptics.play(.primaryAction)
                resultsRoute = ResultsRoute(raceId: race.id, stageNumber: inhouseStage, stageSuffix: day.raceDay.stageSuffix)
            } : nil,
            onRevive: !isRestDay && reviveURL != nil ? {
                Haptics.play(.primaryAction)
                if let url = reviveURL {
                    BroadcastLinkOpener.open(url)
                }
            } : nil,
            onShowVideos: !isRestDay && videoTargets.hasVideos ? {
                Haptics.play(.navigation)
                stageVideosRoute = StageVideosRoute(raceDayId: day.raceDay.id, raceId: race.id,
                                                    title: StageDetailView.title(raceName: race.localizedName, raceDay: day.raceDay))
            } : nil
        )
        // La jornada cancelada SÍ navega a su ficha (paridad con la web y
        // Android): conserva recorrido, perfil y documentación. La de DESCANSO
        // no: no tiene ficha que abrir.
        if day.raceDay.isRestDay {
            row
        } else {
            NavigationLink(destination: StageDetailView(raceDayId: day.raceDay.id, raceIdHint: race.id, titleHint: StageDetailView.title(raceName: race.localizedName, raceDay: day.raceDay))) {
                row
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: - Header

    private func raceHeader(_ race: Race) -> some View {
        RaceHeaderCard(race: race, viewModel: viewModel, safariURL: $safariURL) {
            showStartlist = true
        }
        .padding(.horizontal)
        .padding(.top, 8)
    }
}

// MARK: - Cabecera de la competición

/// Pantalla que muestra la cabecera de la competición.
enum RaceHeaderContext: Equatable {
    /// La propia competición.
    case competition
    /// Inscritos de una vuelta por etapas: la tira omite su acceso y, si
    /// `linksRace`, añade «Ir a la carrera» tras el Libro de Ruta.
    case startlist(linksRace: Bool)
}

/// Cabecera en tarjeta, como la del torneo de ciclocross y la de la jornada:
/// identidad con categoría, etapas y fechas bajo el nombre, y la tira de
/// documentos enmarcada dentro de la misma tarjeta. La comparten Competición e
/// Inscritos de las vueltas por etapas con los datos de `RaceDetailViewModel`.
struct RaceHeaderCard: View {
    let race: Race
    let viewModel: RaceDetailViewModel
    var context: RaceHeaderContext = .competition
    /// Inscritos: equipos, corredores y nivel de la lista.
    var startlistCounts: StartlistCounts? = nil
    @Binding var safariURL: URL?
    var onShowStartlist: () -> Void = {}

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // Identidad centrada en vertical respecto a la nota de nivel.
            HStack(alignment: .center, spacing: 12) {
                RaceCompetitionIdentity(name: race.localizedName, logoUrl: race.logoUrl, countryCode: race.countryCode,
                    hideFlag: race.hideFlag == true,
                    detail: raceDetail,
                    showFemale: RaceLogic.shouldShowFemaleIndicator(race),
                    logoPlaceholder: race.uciCategory != "CN")
                if let badge = startlistCounts?.levelBadge { badge }
            }

            if race.isCancelled {
                Label(LocaleService.t("Carrera cancelada", "Race cancelled"), ccSymbol: "xmark.circle.fill")
                .ccFont(.s14)
                .foregroundStyle(AppTheme.red)
                .frame(maxWidth: .infinity, alignment: .leading)
            }

            documentationSection
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
    }

    /// Bajo el nombre, en líneas propias: la categoría en texto gris (solo en
    /// Competición; inscritos va sin ella), «N etapas | fechas» con el recuento
    /// de etapas en negrita y, en inscritos, equipos y corredores.
    private var raceDetail: AnyView? {
        var parts: [Text] = []
        if race.isStageRace, viewModel.stageCount > 0 {
            parts.append(Text("\(viewModel.stageCount) " + LocaleService.t("etapas", "stages")).fontWeight(.bold))
        }
        let dateRange = DateFormatting.formatDateRange(start: race.startDate, end: race.endDate)
        if !dateRange.isEmpty { parts.append(Text(dateRange)) }
        let summary: Text? = parts.first.map { first in
            parts.dropFirst().reduce(first) { $0 + MetaSeparator.text + $1 }
        }
        let category = context == .competition ? RaceLogic.uciCategoryName(race.uciCategory) : ""
        guard !category.isEmpty || summary != nil || startlistCounts != nil else { return nil }
        return AnyView(
            VStack(alignment: .leading, spacing: 4) {
                if !category.isEmpty { Text(category).ccFont(.s12) }
                if let summary { summary.ccFont(.s12) }
                // Inscritos: equipos y corredores en una línea propia.
                if let counts = startlistCounts {
                    counts.text.ccFont(.s12)
                        .padding(.top, StartlistCounts.topSpacing)
                }
            }
        )
    }

    // MARK: - Documentation chips

    @ViewBuilder
    private var documentationSection: some View {
        let hasWebsite = race.websiteUrl != nil
        let isStartlist = context != .competition
        let linksRace = context == .startlist(linksRace: true)
        let hasStartlist = race.startlistImportedAt != nil && !isStartlist
        let technicalGuide = viewModel.days.lazy.flatMap(\.assets)
            .first { $0.type == "technicalGuide" && !($0.url ?? "").isEmpty }
        // Debe permanecer disponible antes de activar permisos, igual que en
        // la ficha de jornada y en Android.
        let showNotifications = true
        if hasWebsite || technicalGuide != nil || hasStartlist || linksRace || showNotifications {
            Divider()
                .padding(.horizontal, -16)
            ResultsFittingRail(height: 56) {
                // Inscritos: vuelta a la competición, primero, como en el resto
                // de vistas.
                if linksRace {
                    let label = LocaleService.t("Ir a la carrera", "Go to the race")
                    NavigationLink(destination: RaceDetailView(raceId: race.id, raceName: race.localizedName, initialRace: race)) {
                        ActionStripTile(icon: "cc.cursor", label: label, tint: .primary)
                    }
                    .accessibilityLabel(label)
                }
                if let urlStr = race.websiteUrl, let url = URL(string: urlStr) {
                    raceDocChip(icon: "globe", label: LocaleService.t("Web oficial", "Official website")) {
                        safariURL = url
                    }
                }
                if let guide = technicalGuide, let urlStr = guide.url, let url = URL(string: urlStr) {
                    raceDocChip(icon: "asset.technicalGuide", label: guide.typeLabel) { safariURL = url }
                }
                if hasStartlist {
                    let startlistLabel: String = {
                        if race.startlistProvisional == true {
                            return LocaleService.t("Lista provisional", "Provisional Startlist")
                        }
                        return LocaleService.t("Dorsales", "Startlist")
                    }()
                    raceDocChip(
                        icon: StartlistIcon.name,
                        label: startlistLabel,
                        action: onShowStartlist
                    )
                }
                if showNotifications {
                    RaceNotificationChip(raceId: race.id)
                }
            }
            .padding(.horizontal, -12)
            .padding(.bottom, -10)
        }
    }

    private func raceDocChip(icon: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            // Acción como enlace neutro: texto principal, sin el azul de acento.
            ActionStripTile(icon: icon, label: label, tint: .primary)
        }
        .accessibilityLabel(label)
    }
}

// MARK: - RaceNotificationChip

/// Chip de notificaciones por carrera. Visible a todos los usuarios:
/// - followAll → alert para cambiar a followRaces.
/// - followRaces → toggle inmediato.
private struct RaceNotificationChip: View {
    let raceId: String

    @State private var raceFollow = RaceFollowService.shared
    @State private var showModeAlert = false

    private var isFollowing: Bool { raceFollow.isFollowing(raceId) }

    var body: some View {
        Button {
            handleTap()
        } label: {
            ActionStripTile(
                icon: isFollowing ? "bell.fill" : "bell",
                label: LocaleService.t("Notificaciones", "Notifications"),
                tint: .primary
            )
        }
        .accessibilityLabel(LocaleService.t("Notificaciones de esta carrera", "Race notifications"))
        .accessibilityValue(isFollowing
            ? LocaleService.t("Activas", "Active")
            : LocaleService.t("Inactivas", "Inactive"))
        .alert(
            LocaleService.t("Modo de notificaciones", "Notification mode"),
            isPresented: $showModeAlert
        ) {
            Button(LocaleService.t("Solo esta carrera", "Only this race")) {
                raceFollow.setFollowing(raceId, following: true)
                Haptics.play(.success)
            }
            Button(LocaleService.t("Seguir recibiendo todas", "Keep receiving all"), role: .cancel) {}
        } message: {
            Text(LocaleService.t(
                "Ahora recibes notificaciones de todas las carreras. ¿Quieres cambiar a recibir solo de esta?",
                "You're currently receiving notifications for all races. Switch to only this race?"
            ))
        }
    }

    private func handleTap() {
        Haptics.play(.selection)
        switch raceFollow.followMode {
        case .followAll:
            showModeAlert = true
        case .followRaces:
            raceFollow.setFollowing(raceId, following: !isFollowing)
        case .followFilters:
            raceFollow.setFollowing(raceId, following: !isFollowing)
        }
    }
}

import SwiftUI

struct CxDestination: Hashable {
    let raceId: String
    var anchor: String? = nil
    /// Nombre de la prueba para rotular la pantalla de carga.
    var title: String? = nil
}

/// Secciones de la página de torneo, con el selector de la ficha de carrera.
enum CxTournamentSection: String, CaseIterable, Identifiable {
    case races, general
    var id: String { rawValue }
    @MainActor var title: String {
        switch self {
        case .races: CyclocrossPresentation.t("Carreras", "Races")
        case .general: CyclocrossPresentation.t("General", "Standings")
        }
    }
}

struct CyclocrossView: View {
    let tournament: CxTournament?
    let selectedSeason: String?
    /// Agenda general con Hoy de carretera retirada: hereda el acceso a
    /// Ajustes de la barra de Hoy. El cintillo único (Ciclocross y carretera)
    /// lo aloja `ContentView` sobre esta vista y Hoy de carretera.
    let showsSettings: Bool
    /// Paso a Hoy de carretera desde el conmutador «CX | Ruta» de la barra,
    /// que solo aparece con Hoy retirada (`showsSettings`).
    let onSelectRoad: (() -> Void)?
    /// Día concreto al abrir desde Próximas (p. ej. línea de nacionales).
    let initialDateKey: String?
    @State private var model: CyclocrossAgendaModel
    init(
        tournament: CxTournament? = nil,
        season: String? = nil,
        showsSettings: Bool = false,
        onSelectRoad: (() -> Void)? = nil,
        initialDateKey: String? = nil,
        initialSection: CxTournamentSection = .races,
        initialCategory: String? = nil
    ) {
        self.tournament = tournament
        self.selectedSeason = season
        self.showsSettings = showsSettings && tournament == nil
        self.onSelectRoad = onSelectRoad
        self.initialDateKey = initialDateKey
        _model = State(initialValue: CyclocrossAgendaModel(tournamentId: tournament?.id))
        _section = State(initialValue: initialSection)
        _generalCategory = State(initialValue: initialCategory ?? "")
    }
    @State private var now = Date()
    @State private var locale = LocaleService.shared
    @State private var championshipsRoute: ChampionshipsRoute?
    @State private var highlightedStageDayId: IdentifiableID?
    @State private var highlightedRaceId: IdentifiableID?
    @State private var highlightedStartlistRaceId: IdentifiableID?
    @State private var highlightedStartOrderDayId: IdentifiableID?
    /// Carrera cuya card es placeholder: muestra el aviso de información.
    @State private var placeholderRace: CxRace?
    /// Filtro cuya chincheta se está alternando (alert de predeterminado).
    /// Deslizamiento entre días con la animación de Hoy en Carretera.
    @State private var contentOffset: CGFloat = 0
    @State private var contentWidth: CGFloat = 0
    @State private var isAnimatingNavigation = false
    /// Durante un swipe horizontal se desactivan las cards para que el
    /// touch-up no navegue a la vez que cambia el día.
    @GestureState private var isHorizontalSwipe = false
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.isTabSelected) private var isTabSelected
    @Environment(\.isTabStackCovered) private var isStackCovered
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    /// Hoy de Ciclocross a la vista: pestaña seleccionada, sin nada empujado
    /// encima y app en primer plano.
    private var isHoyVisible: Bool {
        tournament == nil && isTabSelected && !isStackCovered && scenePhase == .active
    }

    /// Torneo formado solo por carreras ocultas en el idioma activo.
    @State private var tournamentHidden = false
    /// Generales publicadas del torneo: sin ellas la página no muestra
    /// secciones y queda en la lista de carreras.
    @State private var standings: CxTournamentStandings?
    @State private var standingsMatcher = UciResultsLogic.TeamMatcher(teams: [])
    /// Ancho de la general: decide si las pruebas van en una segunda columna.
    @State private var generalWidth: CGFloat = 0
    @State private var section = CxTournamentSection.races
    @State private var generalCategory = ""

    var body: some View {
        Group {
            if tournamentHidden {
                CxSpanishAudienceView()
            } else {
                agenda
            }
        }
        .task(id: tournament?.id) {
            guard let id = tournament?.id else { return }
            tournamentHidden = !(await CyclocrossRepository.shared.tournamentIsVisible(id))
        }
        .task(id: tournament?.id) { await loadStandings() }
    }

    private var standingsSeason: String { tournament?.seasonKey ?? selectedSeason ?? model.season }
    private var generalCategories: [String] {
        guard let standings else { return [] }
        return CyclocrossPresentation.tournamentGeneralCategories(standings: standings.standings, states: standings.states)
    }
    private var showsGeneral: Bool { section == .general && !generalCategories.isEmpty }

    /// Carga las generales; un fallo conserva lo ya publicado (o ninguna
    /// sección si aún no había).
    private func loadStandings() async {
        guard let id = tournament?.id else { return }
        guard let value = try? await CyclocrossRepository.shared.tournamentStandings(tournamentId: id, season: standingsSeason) else { return }
        standingsMatcher = UciResultsLogic.TeamMatcher(teams: value.teams.map(\.roadTeam))
        standings = value
        let codes = generalCategories
        if codes.isEmpty { section = .races }
        if !codes.contains(generalCategory) { generalCategory = codes.contains("ME") ? "ME" : codes.first ?? "" }
    }

    private var agenda: some View {
        Group {
            if tournament == nil { dayAgenda } else { tournamentAgenda }
        }
        .navigationDestination(item: $championshipsRoute) { _ in ChampionshipsView() }
        .navigationDestination(item: $highlightedStageDayId) { item in StageDetailView(raceDayId: item.id) }
        .navigationDestination(item: $highlightedRaceId) { item in RaceDetailView(raceId: item.id) }
        .navigationDestination(item: $highlightedStartlistRaceId) { item in StartlistView(raceId: item.id) }
        .navigationDestination(item: $highlightedStartOrderDayId) { item in StartOrderView(raceDayId: item.id) }
        .cxPlaceholderModal($placeholderRace)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(navigationTitleText)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar { toolbarItems }
        .onChange(of: RaceFilterStore.shared.cx) { _, _ in model.filtersChanged() }
        .task { await model.open(selectedSeason ?? model.season, initialDate: initialDateKey) }
        .onChange(of: initialDateKey) { _, newDate in
            guard let newDate, model.hasLoaded, newDate != model.dateKey else { return }
            model.navigate(to: newDate)
        }
        .onChange(of: CyclocrossRepository.shared.categoriesRevision) { _, _ in
            model.applyObservedCategories()
        }
        .task(id: isHoyVisible) {
            guard isHoyVisible else { return }
            model.applyObservedCategories()
            await model.advanceIfNewLocalDay()
            // Al volver a Hoy (otra pestaña, regreso de una ficha o primer
            // plano) refresca al momento el día mostrado; con alguna manga
            // esperando resultados el latido pasa a 20 s.
            await model.refresh(forceArtwork: false, visibleDayOnly: true)
            while !Task.isCancelled {
                let interval: Duration = model.hasAwaitingResults() ? .seconds(20) : .seconds(60)
                do { try await Task.sleep(for: interval) } catch { return }
                await model.refresh(forceArtwork: false, visibleDayOnly: true)
            }
        }
        .task(id: scenePhase) {
            guard tournament != nil, scenePhase == .active else { return }
            model.applyObservedCategories()
            await model.refresh(forceArtwork: false, visibleDayOnly: true)
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
                await model.refresh(forceArtwork: false, visibleDayOnly: true)
            }
        }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            while !Task.isCancelled {
                now = Date()
                await model.advanceIfNewLocalDay()
                do { try await Task.sleep(for: .seconds(30)) } catch { return }
            }
        }
    }

    private func openHighlightedTarget(_ target: TodayHighlightTarget) {
        switch target {
        case .stage(let id): highlightedStageDayId = IdentifiableID(id: id)
        case .race(let id): highlightedRaceId = IdentifiableID(id: id)
        case .startlist(let id): highlightedStartlistRaceId = IdentifiableID(id: id)
        case .startOrder(let id): highlightedStartOrderDayId = IdentifiableID(id: id)
        case .championships: championshipsRoute = ChampionshipsRoute()
        case .transfers, .featuredTeams: NotificationManager.shared.pendingDeepLink = .tab(2)
        case .teams: NotificationManager.shared.pendingDeepLink = .teams
        case .team(let id): NotificationManager.shared.pendingDeepLink = .teamSlug(id)
        case .rider(let id): NotificationManager.shared.pendingDeepLink = .rider(id)
        case .season(let year): NotificationManager.shared.pendingDeepLink = .season(year)
        case .cxRace(let id): NotificationManager.shared.pendingDeepLink = .cxRace(id, anchor: nil)
        case .cxTournament: break
        }
    }

    // MARK: - Pestaña Ciclocross: vista Hoy

    /// Estructura de Hoy en Carretera: cintillo, barra de fechas, filtros y
    /// las pruebas del día.
    private var dayAgenda: some View {
        VStack(spacing: 0) {
            // Con el conmutador «CX | Ruta», el cintillo común lo aloja
            // `ContentView` sobre las dos vistas.
            if onSelectRoad == nil {
                TodayHighlightsBanner(
                    scope: "cx",
                    onTapChampionships: { championshipsRoute = ChampionshipsRoute() },
                    onOpenTarget: openHighlightedTarget
                )
                    .padding(.top, 8)
                    .padding(.bottom, 10)
            }
            // Barra de fechas, orden y lista se pintan en el mismo paso: antes
            // de la primera carga la barra mostraría hoy y saltaría después al
            // día de apertura, con el botón Hoy apareciendo a continuación.
            if model.isAgendaReady {
                dateNavigationBar
                sortMenuBar
                Divider()
            }
            dayContent
        }
        .background(AppTheme.background)
        .allowsHitTesting(!isAnimatingNavigation)
        .onAppear {
            // La página de torneo se distingue de la agenda general y lleva
            // el torneo en los parámetros de carrera (race_id y race_name),
            // ya registrados como dimensiones de GA4.
            if let tournament {
                AnalyticsService.shared.logScreenView("cx_tournament", parameters: [
                    "race_id": tournament.id,
                    "race_name": tournament.name,
                ])
            } else {
                AnalyticsService.shared.logScreenView("cyclocross")
            }
        }
        .onChange(of: model.dateKey) { _, date in
            let count = model.dayRaces.count
            let label = DateFormatting.formatDateLabel(date)
            AccessibilityAnnouncement.announce(count > 0
                ? CyclocrossPresentation.t("\(label), \(count) carrera\(count == 1 ? "" : "s")", "\(label), \(count) race\(count == 1 ? "" : "s")")
                : CyclocrossPresentation.t("\(label), sin carreras", "\(label), no races"))
        }
    }

    /// Navegación de fecha de Hoy: flechas al día con carreras anterior o
    /// siguiente, acceso a Hoy y tira de siete días limitada a la temporada.
    /// En iPad (`regular`) el botón Hoy cabe junto a la tira de 7 días; en
    /// iPhone (`compact`, Lámina 06) pasa a la derecha de la fila de fecha para
    /// no estrechar los siete días.
    private var showsInlineTodayButton: Bool {
        horizontalSizeClass == .regular && !model.isShowingCurrentDay
    }

    private var showsCompactTodayButton: Bool {
        horizontalSizeClass != .regular && !model.isShowingCurrentDay
    }

    private var dateNavigationBar: some View {
        HStack(spacing: 0) {
            Button {
                Haptics.play(.navigation)
                animateNavigation(forward: false) { model.goToPreviousDay() }
            } label: {
                Image(ccSymbol: "chevron.left")
                    .frame(width: 44, height: 60)
                    // Flechas neutras, como en Android y en la web.
                    .foregroundStyle(Color.primary)
                    // El glifo mide ~17 pt: el toque cubre los 44 × 60 del
                    // marco, como el objetivo mínimo de Apple.
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!model.canGoToPreviousDay)
            .opacity(model.canGoToPreviousDay ? 1 : 0.3)
            .accessibilityLabel(CyclocrossPresentation.t("Día anterior", "Previous day"))

            if showsInlineTodayButton {
                Button {
                    Haptics.play(.navigation)
                    animateNavigation(forward: model.agendaToday >= model.dateKey) { model.goToToday() }
                } label: {
                    Text(CyclocrossPresentation.t("Hoy", "Today"))
                        .ccFont(.s14, weight: .semibold)
                        .foregroundStyle(Color.primary)
                        .frame(minWidth: 44, minHeight: 48)
                        .padding(.horizontal, 4)
                        .overlay(RoundedRectangle(cornerRadius: AppTheme.Radius.surface).stroke(AppTheme.border, lineWidth: 1))
                        // El rótulo solo ocupa su texto: el toque cubre todo
                        // el marco del botón.
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(CyclocrossPresentation.t("Ir al día de hoy", "Go to today"))
            }

            DateBarView(
                selectedDate: model.dateKey,
                firstDate: DateFormatting.earliestCxDate,
                onSelect: { newDate in
                    animateNavigation(forward: newDate > model.dateKey) { model.navigate(to: newDate) }
                }
            )
            // Mismo criterio que Hoy: en iPhone conserva siempre 7 días sin
            // recrearse; solo cambia en iPad o al cambiar de temporada.
            .id("\(model.season):\(showsInlineTodayButton)")

            Button {
                Haptics.play(.navigation)
                animateNavigation(forward: true) { model.goToNextDay() }
            } label: {
                Image(ccSymbol: "chevron.right")
                    .frame(width: 44, height: 60)
                    // Flechas neutras, como en Android y en la web.
                    .foregroundStyle(Color.primary)
                    // El glifo mide ~17 pt: el toque cubre los 44 × 60 del
                    // marco, como el objetivo mínimo de Apple.
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!model.canGoToNextDay)
            .opacity(model.canGoToNextDay ? 1 : 0.3)
            .accessibilityLabel(CyclocrossPresentation.t("Día siguiente", "Next day"))
        }
        // En ventanas anchas, los siete días juntos y centrados bajo el cintillo.
        .frame(maxWidth: AdaptiveLayoutPolicy.headerStripMaxWidth)
        .frame(maxWidth: .infinity)
        .foregroundStyle(Color.accentColor)
    }

    /// Fecha del día mostrado, categoría y orden de la lista, como en Hoy de
    /// carretera.
    @ViewBuilder private var sortMenuBar: some View {
        HStack(spacing: 8) {
            Text(DateFormatting.formatDayMonth(model.dateKey))
                .ccFont(.s14, weight: .medium)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.85)
                .frame(minHeight: 32)
            if showsCompactTodayButton {
                compactTodayButton
            }
            Spacer(minLength: 0)
            filtersMenu
                .fixedSize()
            sortMenuControl
        }
        .padding(.horizontal)
        .padding(.vertical, 6)
    }

    private var compactTodayButton: some View {
        Button {
            Haptics.play(.navigation)
            animateNavigation(forward: model.agendaToday >= model.dateKey) { model.goToToday() }
        } label: {
            Text(CyclocrossPresentation.t("Hoy", "Today"))
                .ccFont(.s12, weight: .semibold)
                .foregroundStyle(Color.primary)
                .padding(.horizontal, 8)
                .frame(minHeight: 26)
                .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous))
                .contentShape(Rectangle())
                .minimumHitArea(CGSize(width: 44, height: 26))
        }
        .buttonStyle(.plain)
        .fixedSize()
        .accessibilityLabel(CyclocrossPresentation.t("Ir al día de hoy", "Go to today"))
        .accessibilityIdentifier(AccessibilityID.todayButton)
    }

    private var sortMenuControl: some View {
        Menu {
            Picker(CyclocrossPresentation.t("Ordenar", "Sort"), selection: Binding(
                get: { model.sort },
                set: { value in
                    if value != model.sort { Haptics.play(.selection) }
                    model.sort = value
                }
            )) {
                ForEach(CxAgendaSort.allCases, id: \.self) { mode in
                    Text(mode.label).tag(mode)
                }
            }
        } label: {
            TodaySortLabel(label: model.sort.label)
        }
        .tint(AppTheme.textMuted)
        .accessibilityLabel(CyclocrossPresentation.t("Ordenar carreras por \(model.sort.label)", "Sort races by \(model.sort.label)"))
        .accessibilityHint(CyclocrossPresentation.t("Cambia el orden", "Changes sort order"))
        .accessibilityIdentifier("cx_sort_menu")
        .fixedSize()
    }

    /// Lista del día con el gesto y la animación de cambio de día de Hoy.
    private var dayContent: some View {
        Group {
            // Un día sin detalle vigente espera a tenerlo: sus tarjetas salen
            // con todos los botones en la misma pintura.
            if !model.isAgendaReady || model.isAwaitingDay {
                LoadingView(branded: true, showProfile: false, title: CyclocrossPresentation.t("Ciclocross", "Cyclocross"))
            } else {
                ScrollView { dayScrollContent }
                    // Cada día empieza en la cabecera de su lista (como Hoy).
                    .id(model.dateKey)
                    .refreshable {
                        await model.refresh()
                        Haptics.play(.success)
                    }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .offset(x: contentOffset)
        .clipShape(HorizontalClipShape())
        .onGeometryChange(for: CGFloat.self) { geometry in
            geometry.size.width
        } action: { width in
            contentWidth = width
        }
        .simultaneousGesture(
            // Misma receta que Hoy: detección temprana en `.updating` (para
            // cortar la navegación de la card) y umbral real de 60 pt en
            // `.onEnded`. El gesto vive solo en la lista: el cintillo desliza
            // su carrusel sin cambiar de día.
            DragGesture(minimumDistance: 10, coordinateSpace: .local)
                .updating($isHorizontalSwipe) { value, state, _ in
                    let h = abs(value.translation.width)
                    let v = abs(value.translation.height)
                    if h > 15 && h > v * 1.5 { state = true }
                }
                .onEnded { value in
                    let h = value.translation.width
                    let v = abs(value.translation.height)
                    guard abs(h) > v, abs(h) > 60 else { return }
                    // Extremos de la temporada: el gesto no navega.
                    if h < 0, !model.canGoToNextDay { return }
                    if h > 0, !model.canGoToPreviousDay { return }
                    Haptics.play(.navigation)
                    if h < 0 {
                        animateNavigation(forward: true) { model.goToNextDay() }
                    } else {
                        animateNavigation(forward: false) { model.goToPreviousDay() }
                    }
                }
        )
    }

    @ViewBuilder private var dayScrollContent: some View {
        if let error = model.error, model.seasonRaces.isEmpty {
            ErrorView(message: error) { Task { await model.retry() } }
                .frame(maxWidth: .infinity, minHeight: 320)
        } else if model.dayRaces.isEmpty {
            // Estado vacío de Hoy; sin filtros solo aparece si no queda ningún
            // día con carreras (la auto-navegación ya avanzó).
            VStack(spacing: 16) {
                EmptyStateView(
                    icon: "calendar.badge.exclamationmark",
                    title: CyclocrossPresentation.t("No hay carreras", "No races"),
                    subtitle: !model.filter.isActive
                        ? CyclocrossPresentation.t("No hay carreras programadas para este día", "No races scheduled for this day")
                        : CyclocrossPresentation.t("No hay carreras con este filtro para este día", "No races matching this filter for this day")
                )
                .fixedSize(horizontal: false, vertical: true)
                if let next = model.nextDayWithRaces {
                    Button {
                        Haptics.play(.navigation)
                        animateNavigation(forward: true) { model.navigate(to: next) }
                    } label: {
                        HStack(spacing: 4) {
                            Text(CyclocrossPresentation.t("Siguiente día con carreras", "Next day with races"))
                            Image(ccSymbol: "arrow.right")
                                .accessibilityHidden(true)
                        }
                        .ccFont(.s14, weight: .medium)
                    }
                    .accessibilityHint(CyclocrossPresentation.t("Navega al siguiente día con carreras de este filtro", "Navigate to the next day with races for this filter"))
                }
            }
            .frame(maxWidth: .infinity, minHeight: 320)
        } else {
            LazyVStack(spacing: 12) {
                raceGrid(model.dayRaces.map { CxAgendaRow.race($0, model.dateKey) })
            }
            .padding(.horizontal).padding(.top, 8).padding(.bottom)
        }
    }

    // MARK: - Página de torneo

    private var tournamentAgenda: some View {
        ScrollViewReader { proxy in
            VStack(spacing: 8) {
                // Estructura de las vueltas por etapas de carretera, sin el logo
                // simplificado en la barra superior.
                if let tournament {
                    // Tarjeta, como la cabecera de la jornada: el logo, el nombre y,
                    // bajo él, el recuento de pruebas (sin la temporada, que el torneo
                    // ya implica). La negrita es de la manga «n/total» de cada prueba.
                    RaceCompetitionIdentity(
                        name: CyclocrossPresentation.t(tournament.name, tournament.nameEn ?? tournament.name),
                        logoUrl: tournament.logoUrl, countryCode: nil, hideFlag: true,
                        detail: roundTotal > 1
                            ? AnyView(Text("\(roundTotal) " + CyclocrossPresentation.t("pruebas", "races")))
                            : nil)
                        .padding()
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .ccCardSurface()
                        .padding(.horizontal)
                        .padding(.top, 8)
                }
                if !generalCategories.isEmpty { tournamentSectionControls }
                if showsGeneral, let standings {
                    tournamentGeneral(standings)
                } else {
                    // Indicador solo sin pruebas a la vista.
                    if model.busy && !model.isRefreshing && model.rows.isEmpty { ProgressView().accessibilityLabel(CyclocrossPresentation.t("Cargando ciclocross", "Loading cyclocross")) }
                    if let error = model.error {
                        VStack {
                            Text(error).foregroundStyle(.red)
                            Button(CyclocrossPresentation.t("Reintentar", "Retry")) { Task { await model.retry() } }.buttonStyle(.bordered).tint(.primary)
                        }.padding(.horizontal)
                    }
                    // Pantalla de carga completa (sin perfil inferior, como las
                    // transiciones de Hoy) hasta la primera tanda.
                    if model.busy, !model.isRefreshing, model.rows.isEmpty {
                        LoadingView(branded: true, showProfile: false, title: CyclocrossPresentation.t("Ciclocross", "Cyclocross"))
                    } else {
                        agendaList(proxy: proxy)
                    }
                }
            }
        }
    }

    private struct AgendaGroup: Identifiable {
        let header: CxAgendaRow?
        var rows: [CxAgendaRow]
        var id: String { header?.id ?? rows.first?.id ?? "empty" }
    }

    private var agendaGroups: [AgendaGroup] {
        var groups: [AgendaGroup] = []
        for row in model.rows {
            if case .day = row {
                groups.append(AgendaGroup(header: row, rows: []))
            } else if groups.isEmpty {
                groups.append(AgendaGroup(header: nil, rows: [row]))
            } else {
                groups[groups.count - 1].rows.append(row)
            }
        }
        return groups
    }

    /// Pruebas en una columna o, en pantalla ancha, en dos. Una prueba
    /// suelta, también la única del día, ocupa la columna izquierda.
    private func raceGrid(_ items: [CxAgendaRow]) -> some View {
        let columns = AdaptiveLayoutPolicy.feedColumns(
            width: max(0, contentWidth - 32),
            isRegular: horizontalSizeClass == .regular
        )
        return raceColumns(items, columns: columns)
    }

    private func raceColumns(_ items: [CxAgendaRow], columns: Int) -> some View {
        let rows = AdaptiveLayoutPolicy.rows(
            items,
            columns: columns,
            spansAllColumns: { row in
                if case .race = row { return false }
                return true
            }
        )
        return Grid(alignment: .top, horizontalSpacing: 12, verticalSpacing: 12) {
            ForEach(rows) { row in
                if columns == 1 || row.spansAllColumns {
                    agendaRow(row.items[0]).id(row.items[0].id)
                        .gridCellColumns(columns)
                } else {
                    GridRow(alignment: .top) {
                        ForEach(row.items) { item in
                            agendaRow(item)
                                .id(item.id)
                                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                        }
                        // La celda vacía conserva su anchura: una prueba
                        // suelta ocupa media fila a la izquierda, como la web.
                        if row.items.count < columns {
                            Color.clear
                                .frame(maxWidth: .infinity, maxHeight: 0)
                                .gridCellUnsizedAxes(.vertical)
                        }
                    }
                }
            }
        }
    }

    /// Filas de la lista del torneo: un día por fila o, en pantalla ancha, dos
    /// días por fila (izquierda y derecha), como la web desde 761 px.
    private var agendaGroupRows: [AdaptiveGridRow<AgendaGroup>] {
        let columns = AdaptiveLayoutPolicy.feedColumns(
            width: max(0, contentWidth - 32),
            isRegular: horizontalSizeClass == .regular
        )
        return AdaptiveLayoutPolicy.rows(agendaGroups, columns: columns)
    }

    /// Día del torneo: la fecha encima de sus pruebas, en una columna.
    private func agendaGroupView(_ group: AgendaGroup) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if let header = group.header {
                agendaRow(header)
                    .lineLimit(1)
            }
            ForEach(group.rows) { row in
                agendaRow(row)
                    .frame(maxWidth: .infinity, maxHeight: group.rows.count == 1 ? .infinity : nil, alignment: .topLeading)
            }
        }
    }

    /// Lista del torneo: cada día encima de sus pruebas; en pantalla ancha,
    /// los días se reparten en dos columnas con la misma altura por fila.
    private func agendaList(proxy: ScrollViewProxy) -> some View {
        ScrollView {
            LazyVStack(spacing: 16) {
                ForEach(agendaGroupRows) { row in
                    if row.spansAllColumns {
                        agendaGroupView(row.items[0]).id(row.id)
                    } else {
                        HStack(alignment: .top, spacing: 12) {
                            ForEach(row.items) { group in
                                agendaGroupView(group)
                                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                            }
                            // Un día suelto ocupa media fila a la izquierda,
                            // como la web.
                            if row.items.count < 2 {
                                Color.clear.frame(maxWidth: .infinity, maxHeight: 0)
                            }
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        .id(row.id)
                    }
                }
            }.scrollTargetLayout().padding(.horizontal).padding(.top, 8).padding(.bottom)
        }
        .refreshable {
            await model.refresh()
            Haptics.play(.success)
        }
        .onChange(of: model.jumpDate) { _, date in
            guard let date else { return }
            // Fila que contiene el día (en dos columnas, puede ir a la derecha).
            let rows = agendaGroupRows
            let id = rows.first { row in row.items.contains { $0.header?.id == "day:" + date } }?.id
                ?? rows.first?.id
            model.jumpDate = nil
            Task {
                await Task.yield()
                if let id { proxy.scrollTo(id, anchor: .top) }
                await Task.yield()
            }
        }
        .onGeometryChange(for: CGFloat.self) { geometry in
            geometry.size.width
        } action: { width in
            contentWidth = width
        }
        .simultaneousGesture(
            // Durante un deslizamiento horizontal las cards no navegan.
            DragGesture(minimumDistance: 10, coordinateSpace: .local)
                .updating($isHorizontalSwipe) { value, state, _ in
                    let h = abs(value.translation.width)
                    let v = abs(value.translation.height)
                    if h > 15 && h > v * 1.5 { state = true }
                }
        )
    }
    /// Selector de secciones y, en la general, de categorías: los mismos
    /// controles que la ficha de carrera.
    private var tournamentSectionControls: some View {
        VStack(alignment: .leading, spacing: 8) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(CxTournamentSection.allCases) { item in
                        ResultsClassificationTab(label: item.title, selected: section == item, tint: nil) { section = item }
                    }
                }
            }
            if section == .general {
                ResultsStageSelector(stageKeys: generalCategories, activeKey: generalCategory,
                    onSelect: { generalCategory = $0 }, labelForKey: { $0 },
                    accessibilityLabelForKey: { CyclocrossPresentation.category($0) })
            }
        }
        .padding(.vertical, 4)
        .padding(.horizontal)
        .background(AppTheme.background)
    }
    private func tournamentGeneral(_ data: CxTournamentStandings) -> some View {
        let rows = data.standings.filter { $0.category == generalCategory }
        let state = data.states.first { $0.category == generalCategory }
        let mode = CyclocrossPresentation.standingMode(scheme: data.pointsScheme, category: generalCategory, rows: rows)
        // En pantalla ancha, las pruebas con su número y fecha ocupan una segunda
        // columna (web: `res-layout--context`); en estrecho no se muestran.
        let roundList = CyclocrossPresentation.roundList(races: data.races, rounds: model.rounds)
        let wide = !roundList.isEmpty && AdaptiveLayoutPolicy.usesContextColumn(width: generalWidth, isRegular: horizontalSizeClass == .regular)
        let sideWidth = AdaptiveLayoutPolicy.contextColumnWidth(containerWidth: generalWidth)
        let table = CxStandingsTable(rows: rows, state: state, mode: mode, matcher: standingsMatcher, rounds: model.rounds, races: data.races,
                                     bySelection: CyclocrossPresentation.tournamentCompetesBySelection(tournament, category: generalCategory))
            .contentShape(Rectangle())
            // Con columnas de ronda, el gesto horizontal desplaza la tabla y no
            // cambia de categoría.
            .classificationSwipe(options: CxStandingsTable.hasRounds(state: state, mode: mode) ? [] : generalCategories, current: generalCategory) { generalCategory = $0 }
        return ScrollView {
            if wide {
                HStack(alignment: .top, spacing: AdaptiveLayoutPolicy.spacing * 2) {
                    table
                        .environment(\.resultsTeamColumnWidth, AdaptiveLayoutPolicy.teamColumnWidth(
                            tableWidth: generalWidth - 32 - AdaptiveLayoutPolicy.spacing * 2 - sideWidth
                        ))
                        .frame(maxWidth: .infinity, alignment: .top)
                    CxRoundsCard(items: roundList).frame(width: sideWidth, alignment: .top)
                }
                .padding(.horizontal)
                .padding(.bottom)
            } else {
                table
                    .environment(\.resultsTeamColumnWidth, AdaptiveLayoutPolicy.teamColumnWidth(tableWidth: generalWidth - 32))
                    .padding(.horizontal)
                    .padding(.bottom)
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { generalWidth = $0 }
        .refreshable {
            await loadStandings()
            Haptics.play(.success)
        }
    }
    private var roundTotal: Int {
        guard let tournament else { return 0 }
        let races = model.rows.compactMap { row -> CxRace? in
            if case .race(let race, _) = row { return race }
            return nil
        }
        return CyclocrossPresentation.tournamentRoundTotal(tournament.id, races: races, rounds: model.rounds)
    }
    /// Transición animada de cambio de día, espejo de `animateNavigation` de
    /// Hoy en Carretera (TodayView.swift).
    private func animateNavigation(forward: Bool, action: @escaping () async -> Void) {
        guard !isAnimatingNavigation else { return }
        if reduceMotion {
            Task { await action() }
            return
        }
        isAnimatingNavigation = true
        let width = max(contentWidth, 1)
        let outDir: CGFloat = forward ? -1 : 1
        withAnimation(.easeOut(duration: 0.15)) { contentOffset = outDir * width }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(150))
            await action()
            contentOffset = -outDir * width
            withAnimation(.easeOut(duration: 0.2)) { contentOffset = 0 }
            try? await Task.sleep(for: .milliseconds(200))
            isAnimatingNavigation = false
        }
    }

    /// Como pestaña inicial (Hoy de carretera oculta), la agenda general lleva
    /// la firma completa de Hoy en lugar del título «Ciclocross».
    private var navigationTitleText: String {
        if let tournament { return CyclocrossPresentation.t(tournament.name, tournament.nameEn ?? tournament.name) }
        return showsSettings ? "" : CyclocrossPresentation.t("Ciclocross", "Cyclocross")
    }

    @ViewBuilder
    private var headerBrand: some View {
        if showsSettings {
            // Firma de Hoy de carretera: el toque lleva al día de hoy. Con el
            // conmutador «CX | Ruta», solo los símbolos salvo en ancho regular,
            // donde caben la firma y el conmutador.
            CCHeaderBrandView(showsTitle: onSelectRoad == nil || horizontalSizeClass == .regular)
                .contentShape(Rectangle())
                .onTapGesture {
                    Haptics.play(.navigation)
                    animateNavigation(forward: model.agendaToday >= model.dateKey) { model.goToToday() }
                }
                .accessibilityAddTraits(.isButton)
                .accessibilityAction {
                    animateNavigation(forward: model.agendaToday >= model.dateKey) { model.goToToday() }
                }
                .accessibilityLabel(CyclocrossPresentation.t("Ir al día de hoy", "Go to today"))
        } else {
            CCHeaderMarkView()
        }
    }

    @ToolbarContentBuilder
    private var toolbarItems: some ToolbarContent {
        // La marca solo acompaña a la agenda general; la página de torneo usa
        // la identidad de la cabecera, como las vueltas por etapas.
        if tournament == nil {
            if #available(iOS 26, *) {
                CCToolbarItem(placement: .topBarLeading) { headerBrand }
                    .sharedBackgroundVisibility(.hidden)
            } else {
                CCToolbarItem(placement: .topBarLeading) { headerBrand }
            }
        }
        if showsSettings {
            // Mismo acceso que la barra de Hoy, sin la cápsula de iOS 26.
            if #available(iOS 26, *) {
                CCToolbarItem(placement: .topBarTrailing) { trailingActions }
                    .sharedBackgroundVisibility(.hidden)
            } else {
                CCToolbarItem(placement: .topBarTrailing) { trailingActions }
            }
        }
    }
    /// Conmutador «CX | Ruta» a la izquierda de Ajustes.
    private var trailingActions: some View {
        HStack(spacing: 4) {
            if let onSelectRoad {
                HomeDisciplineSwitch(selection: .cyclocross) { if $0 == .road { onSelectRoad() } }
            }
            SearchButton()
            ThemeToggleButton()
            settingsLink
        }
    }
    private var settingsLink: some View {
        NavigationLink(value: DeepLinkDestination.settings) {
            Image(ccSymbol: "gearshape")
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color.primary)
        .accessibilityLabel(CyclocrossPresentation.t("Ajustes", "Settings"))
        .accessibilityHint(CyclocrossPresentation.t("Calendario iCal, notificaciones y privacidad", "iCal calendar, notifications and privacy"))
        .accessibilityIdentifier(AccessibilityID.settingsButton)
    }
    /// «Filtros»: Big, UCI y Nacional, combinables y recordados
    /// (`RaceFilterStore`), con el menú de Fichajes.
    private var filtersMenu: some View {
        CxFiltersMenu { isActive in RaceFiltersMenuLabel(isActive: isActive) }
            // Control secundario en gris, como «Ordenar»; con filtros, el acento.
            .tint(AppTheme.textMuted)
            .accessibilityIdentifier("cx_agenda_filters")
    }
    @ViewBuilder private func agendaRow(_ row: CxAgendaRow) -> some View {
        switch row {
        case .day(let date):
            // Fecha del día en gris, como en Resultados, Fichajes y Calendario.
            Text(DateFormatting.formatDateLabel(date)).ccFont(.s14, weight: .semibold).foregroundStyle(AppTheme.textMuted)
                .frame(maxWidth: .infinity, alignment: .leading).accessibilityAddTraits(.isHeader)
        case .race(let race, let date): CxRaceCard(race: race, date: date, now: now, round: model.rounds[race.id], showTournamentLink: tournament == nil, disableTap: isHorizontalSwipe, onPlaceholder: { placeholderRace = $0 })
        }
    }
}

struct CxRaceCard: View {
    @Environment(\.stackNavigate) private var navigate
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    let race: CxRace
    let date: String
    let now: Date
    var round: CxRound? = nil
    var showTournamentLink = true
    /// Bloquea la navegación durante un swipe horizontal entre días (patrón
    /// de Hoy: el touch-up no debe abrir la ficha a la vez que cambia el día).
    var disableTap = false
    /// La ficha no tiene nada que mostrar: el toque
    /// abre el aviso de placeholder de Hoy en Carretera en vez de navegar.
    var onPlaceholder: ((CxRace) -> Void)? = nil
    private var isPhone: Bool { horizontalSizeClass != .regular }
    private var tournament: CxTournament? { showTournamentLink ? race.tournament : nil }
    private var currentRound: CxRound? { round.flatMap { $0.total > 1 ? $0 : nil } }
    private var venue: String? { CyclocrossPresentation.venueLabel(race) }
    private var metaDot: some View { MetaSeparatorView() }
    private var categories: [CxCategory] { CyclocrossLogic.categories(on: date, race: race) }
    @ScaledMetric(relativeTo: .body) private var categoryColumnMaxWidth: CGFloat = 76
    @State private var region = RegionService.shared
    /// Badge de TV: estado de TV de la prueba o hora de la primera emisión del
    /// día («En directo» con `confirmed_time`), con enlace a la emisión
    /// vigente; desaparece al concluir las categorías.
    private var tv: CxAgendaTV? {
        CyclocrossPresentation.agendaTV(race: race, date: date, allowedGroups: region.allowedBroadcastGroups, at: now)
    }
    /// Emisiones que recibe el `TVBadge` de carretera: ninguna con un estado
    /// sin TV (chip sin enlace); la vigente con la hora de la primera del día;
    /// y, con TV confirmada sin emisión, una sin enlace ni hora («TV»).
    private func badgeBroadcasts(_ tv: CxAgendaTV) -> [Broadcast] {
        switch tv {
        case .status:
            return []
        case .coverage:
            return [Broadcast(id: race.id, raceDayId: race.id, channel: nil, startTimeUtc: nil, url: nil,
                              note: nil, sortOrder: nil, showInRevive: false, country: nil)]
        case .broadcast(let broadcast):
            return [Broadcast(
                id: broadcast.row.id, raceDayId: race.id, channel: broadcast.row.channel,
                startTimeUtc: broadcast.firstStartUtc, url: CyclocrossPresentation.link(broadcast.row.url)?.absoluteString,
                note: nil, sortOrder: broadcast.row.sortOrder, showInRevive: false, country: broadcast.row.country)]
        }
    }
    /// Badge de resumen: hay un vídeo aplicable al día; solo en tarjetas que
    /// abren la ficha.
    private var hasSummary: Bool {
        open && CyclocrossPresentation.agendaVideo(race: race, date: date, allowedGroups: region.allowedBroadcastGroups) != nil
    }
    /// Badge de dorsales: solo en tarjetas que abren la ficha.
    private var startlistCategory: CxCategory? {
        open ? CyclocrossPresentation.agendaStartlistCategory(race: race, date: date, at: now) : nil
    }
    /// Prueba sin ningún horario asociado: los indicadores pasan a badges.
    private var usesCategoryBadges: Bool {
        CyclocrossPresentation.usesCategoryBadges(race: race, categories: categories, at: now)
    }
    /// Sin documento, horarios, inscritos ni clasificaciones, la ficha no tiene
    /// nada que mostrar: la card no navega a la carrera ni a sus categorías.
    private var open: Bool { CyclocrossLogic.raceOpen(race) }
    private var placeholder: Bool { !open }
    /// Sin ficha lista, los indicadores de categoría no navegan: el toque abre
    /// el aviso de placeholder como el resto de la card.
    private var programmeTap: () -> Void {
        if open { return {} }
        return { onPlaceholder?(race) }
    }
    // Card entera clicable (patrón de Hoy): cualquier zona abre la ficha; los
    // botones internos (categorías, torneo, TV) conservan su acción.
    private var cardLink: some View {
        Group {
            if placeholder {
                Button { onPlaceholder?(race) } label: { cardView.contentShape(Rectangle()) }.buttonStyle(.plain)
            } else {
                // La card abre siempre la jornada (Programa), también con resultados.
                NavigationLink(value: CxDestination(raceId: race.id, anchor: "programme", title: CyclocrossPresentation.name(race))) { cardView.contentShape(Rectangle()) }.buttonStyle(.plain)
            }
        }
        .disabled(disableTap)
    }
    private var cardView: some View {
        let logoUrl = CyclocrossPresentation.logo(race)
        let hasLogo = logoUrl.map { !$0.isEmpty } == true
        let flagIsLogo = !hasLogo && race.raceClass == "CN" && !(race.countryCode ?? "").isEmpty
        return CCCard {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .center, spacing: 12) {
                    Group {
                        if flagIsLogo {
                            CountryFlag(countryCode: race.countryCode, width: 28, outlined: true)
                                .accessibilityHidden(true)
                        } else {
                            RaceLogo(logoUrl, size: 40, placeholder: race.raceClass != "CN")
                        }
                    }
                    .frame(width: 40, height: 40)

                    VStack(alignment: .leading, spacing: 3) {
                        // Paridad web (6.2): logo 40×40 centrado verticalmente + bandera en línea junto al nombre.
                        HStack(alignment: .center, spacing: 6) {
                            Text(CyclocrossPresentation.name(race)).ccFont(.s16, weight: .semibold)
                                .lineLimit(1).truncationMode(.tail)
                            if !flagIsLogo, !(race.countryCode ?? "").isEmpty {
                                CountryFlag(countryCode: race.countryCode, width: 16, outlined: true)
                                    .fixedSize()
                                    .accessibilityHidden(true)
                            }
                            CategoryBadge(category: CyclocrossPresentation.raceClass(race.raceClass), height: 20)
                                .fixedSize().layoutPriority(1)
                            if let tournament {
                                NavigationLink(value: CxTournamentDestination(tournament, season: race.seasonKey)) {
                                    RaceCompetitionLabel()
                                }.buttonStyle(.plain).fixedSize()
                                    .accessibilityLabel(CyclocrossPresentation.t("Ver torneo \(tournament.name)", "View series \(tournament.nameEn ?? tournament.name)"))
                            }
                        }
                        .frame(minHeight: 20)
                        metaLine.frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                }
                if tv != nil || hasSummary || startlistCategory != nil {
                    FlowLayout(spacing: 6) {
                        badgesLine(showIcon: true, showLabel: true)
                    }
                    .padding(.top, 8)
                }

                if !categories.isEmpty {
                    // En dos columnas (iPad), iguala la parte superior para alinear
                    // el filete de las tarjetas de la misma fila.
                    Spacer(minLength: 0)
                    Divider()
                        .overlay(AppTheme.border)
                        .padding(.top, 10)
                        .padding(.bottom, 6)
                    CxCategoryStripLayout(maxColumnWidth: categoryColumnMaxWidth) {
                        ForEach(categories) { category in
                            let isLive = !usesCategoryBadges && open && CyclocrossPresentation.isCategoryLiveOnCard(
                                race: race, category: category, date: date, at: now
                            )
                            CxCategoryActions(
                                race: race,
                                category: category,
                                now: now,
                                showSchedule: !usesCategoryBadges,
                                isLive: isLive,
                                onProgramme: programmeTap,
                                destination: open ? race.id : nil
                            )
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(.horizontal, isPhone ? 16 : 20)
            .padding(.vertical, isPhone ? 12 : 16)
            // En la rejilla, la fila toma el alto de la tarjeta más alta.
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
    private enum MetaPart { case tournament, round, venue }
    private var metaParts: [MetaPart] {
        var parts: [MetaPart] = []
        if tournament != nil { parts.append(.tournament) }
        if currentRound != nil { parts.append(.round) }
        if venue != nil { parts.append(.venue) }
        return parts
    }
    /// Torneo | manga | sede en una línea (14 pt). Si no cabe, sale primero la sede
    /// (antes se recorta si le quedan al menos 72 pt), después la manga, y el
    /// primer dato (torneo o sede) se recorta con puntos suspensivos.
    private var metaLine: some View {
        let parts = metaParts
        let withoutVenue = parts.count > 1 ? parts.filter { $0 != .venue } : parts
        return ViewThatFits(in: .horizontal) {
            metaText(parts, compressVenue: false)
            metaText(parts, compressVenue: true)
            metaText(withoutVenue, compressVenue: false)
            metaText(Array(parts.prefix(1)), compressVenue: false, truncateFirst: true)
        }
    }
    /// Una variante de la línea de datos. El torneo, en seminegrita y color
    /// principal; la manga, en seminegrita y gris; la sede, en gris.
    private func metaText(_ parts: [MetaPart], compressVenue: Bool, truncateFirst: Bool = false) -> some View {
        HStack(spacing: 5) {
            ForEach(Array(parts.enumerated()), id: \.offset) { index, part in
                if index > 0 { metaDot.fixedSize() }
                let first = index == 0
                switch part {
                case .tournament:
                    if let tournament {
                        Text(CyclocrossPresentation.t(tournament.name, tournament.nameEn ?? tournament.name))
                            .ccFont(.s14, weight: .semibold).foregroundStyle(AppTheme.textPrimary).lineLimit(1)
                            .fixedSize(horizontal: !(first && truncateFirst), vertical: false)
                    }
                case .round:
                    if let currentRound {
                        Text("\(currentRound.n)/\(currentRound.total)").ccFont(.s14, weight: .semibold).foregroundStyle(AppTheme.textMuted).monospacedDigit()
                            .fixedSize()
                    }
                case .venue:
                    if let venue {
                        let text = Text(venue).ccFont(.s14).foregroundStyle(AppTheme.textMuted).lineLimit(1)
                        if first && truncateFirst {
                            text
                        } else if compressVenue && !first {
                            text.frame(minWidth: 0, idealWidth: 72, maxWidth: .infinity, alignment: .leading)
                        } else {
                            text.fixedSize(horizontal: true, vertical: false)
                        }
                    }
                }
            }
        }
    }
    private func badgesLine(showIcon: Bool, showLabel: Bool) -> some View {
        HStack(spacing: 6) {
            if let tv {
                // Badge de Hoy de carretera con el estado de TV de la prueba y,
                // como mucho, una emisión: la hora de la primera del día (o
                // «En directo» desde que empieza, con `confirmed_time`) y el
                // enlace a la emisión vigente.
                TVBadge(tvStatus: race.tvStatus, broadcasts: badgeBroadcasts(tv))
                    .fixedSize()
            }
            if hasSummary {
                NavigationLink(value: CxDestination(raceId: race.id, anchor: "videos", title: CyclocrossPresentation.name(race))) {
                    RaceActionLabel(label: showLabel ? CyclocrossPresentation.t("Resumen", "Highlights") : "", icon: showIcon ? "tv" : nil,
                                    // Solo con el icono: el de TV solo se confundiría con el badge de emisión.
                                    secondIcon: showIcon && !showLabel ? "backward.fill" : nil)
                }
                .buttonStyle(CxBadgeLinkStyle()).fixedSize()
                .accessibilityLabel(CyclocrossPresentation.t("Resumen", "Highlights"))
            }
            if let startlistCategory {
                NavigationLink(value: CxDestination(raceId: race.id, anchor: "inscritos-" + startlistCategory.category, title: CyclocrossPresentation.name(race))) {
                    RaceActionLabel(label: showLabel ? CyclocrossPresentation.t("Dorsales", "Startlist") : "", icon: showIcon ? StartlistIcon.name : nil)
                }
                // Estilo propio (como las cajas de categoría): el enlace
                // interior prevalece sobre el de la tarjeta.
                .buttonStyle(CxBadgeLinkStyle()).fixedSize()
                .accessibilityLabel(CyclocrossPresentation.t("Dorsales", "Startlist") + ": " + CyclocrossPresentation.category(startlistCategory.category))
            }
        }
    }
    var body: some View {
        cardLink.accessibilityHint(placeholder
            ? CyclocrossPresentation.t("Sin información detallada; muestra lo disponible", "No detailed information yet; shows what is available")
            : "")
            // Los enlaces de dentro de la tarjeta (torneo, resumen, dorsales y
            // categorías) no se alcanzan por separado con VoiceOver: van como
            // acciones de la tarjeta.
            .accessibilityActions {
                if let navigate, !placeholder {
                    if let tournament {
                        Button(CyclocrossPresentation.t("Ver torneo", "View tournament")) {
                            navigate.push(CxTournamentDestination(tournament, season: race.seasonKey))
                        }
                    }
                    if hasSummary {
                        Button(CyclocrossPresentation.t("Resumen", "Highlights")) {
                            navigate.push(CxDestination(raceId: race.id, anchor: "videos", title: CyclocrossPresentation.name(race)))
                        }
                    }
                    if let startlistCategory {
                        Button(CyclocrossPresentation.t("Dorsales", "Startlist") + ": " + CyclocrossPresentation.category(startlistCategory.category)) {
                            navigate.push(CxDestination(raceId: race.id, anchor: "inscritos-" + startlistCategory.category, title: CyclocrossPresentation.name(race)))
                        }
                    }
                    ForEach(open ? categories : []) { category in
                        let results = CyclocrossPresentation.categoryCardState(race: race, category: category, at: now) == .results
                        // Como la columna con horarios: dorsales con hora y lista.
                        let startlist = !usesCategoryBadges && CyclocrossPresentation.categoryOpensStartlist(race: race, category: category, at: now)
                        Button(CyclocrossPresentation.category(category.category) + (results ? ": " + CyclocrossPresentation.t("Resultados", "Results")
                            : startlist ? ": " + CyclocrossPresentation.t("Dorsales", "Startlist") : "")) {
                            navigate.push(CxDestination(raceId: race.id, anchor: results ? "resultados-" + category.category
                                : startlist ? "inscritos-" + category.category : category.category, title: CyclocrossPresentation.name(race)))
                        }
                    }
                }
            }
    }
}

/// Tira de columnas de categoría de ancho topeado (`76 pt`, `4.75rem` en web)
/// alineadas a la izquierda: 2 mangas no se estiran a media tarjeta y 5 mangas
/// se estrechan proporcionalmente para caber holgadas en iPhone 375 pt.
private struct CxCategoryStripLayout: Layout {
    var maxColumnWidth: CGFloat = 76

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard !subviews.isEmpty else { return .zero }
        let count = CGFloat(subviews.count)
        let available = proposal.width
        let columnWidth: CGFloat = if let available, available.isFinite, available > 0 {
            min(maxColumnWidth, available / count)
        } else {
            maxColumnWidth
        }
        let childProposal = ProposedViewSize(width: columnWidth, height: nil)
        let maxHeight = subviews.map { $0.sizeThatFits(childProposal).height }.max() ?? 0
        let totalWidth = available.flatMap { $0.isFinite ? $0 : nil } ?? (columnWidth * count)
        return CGSize(width: totalWidth, height: maxHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard !subviews.isEmpty else { return }
        let count = CGFloat(subviews.count)
        let columnWidth = min(maxColumnWidth, bounds.width / count)
        let childProposal = ProposedViewSize(width: columnWidth, height: bounds.height)
        for (index, subview) in subviews.enumerated() {
            let x = bounds.minX + CGFloat(index) * columnWidth
            subview.place(at: CGPoint(x: x, y: bounds.minY), anchor: .topLeading, proposal: childProposal)
        }
    }
}

struct CxCategoryActions: View {
    let race: CxRace
    let category: CxCategory
    let now: Date
    var selected = false
    /// Muestra la segunda línea (hora, trofeo, espera o aspa). En pruebas sin
    /// horarios o placeholder queda a `false`: misma tira tipográfica sin hora.
    var showSchedule = true
    /// Foco de estado: únicamente la manga en marcha (`live`) hoy.
    var isLive = false
    var onProgramme: () -> Void
    var onResults: (() -> Void)? = nil
    var destination: String? = nil
    static let statusSpacing: CGFloat = 2
    /// Altura mínima de la segunda línea (hora, trofeo, espera o aspa).
    static let statusRowHeight: CGFloat = 20
    /// Altura mínima de la columna en pruebas sin horarios (paridad web: 20 px).
    static let noScheduleMinHeight: CGFloat = 20
    /// Altura táctil cómoda de cada columna tipográfica (~44 pt).
    static let columnMinHeight: CGFloat = 44
    static var height: CGFloat { columnMinHeight }
    private var phase: CxCategoryCardState { CyclocrossPresentation.categoryCardState(race: race, category: category, at: now) }
    private var isLiveFocus: Bool { showSchedule && isLive && phase == .time }
    var body: some View {
        // Tira tipográfica limpia sin cajas grises: sigla arriba y, cuando hay
        // horarios o resultados, hora, trofeo, espera o aspa debajo, como un
        // único objetivo táctil.
        Group {
            if let destination {
                NavigationLink(value: CxDestination(raceId: destination, anchor: columnAnchor, title: CyclocrossPresentation.name(race))) { column }
            } else {
                Button(action: phase == .results ? onResults ?? onProgramme : onProgramme) { column }
            }
        }
        .buttonStyle(CxCategoryColumnStyle(selected: selected))
    }
    private var columnAnchor: String {
        if phase == .results { return "resultados-" + category.category }
        return showSchedule && CyclocrossPresentation.categoryOpensStartlist(race: race, category: category, at: now)
            ? "inscritos-" + category.category : category.category
    }
    private var column: some View {
        VStack(alignment: .leading, spacing: showSchedule ? Self.statusSpacing : 0) {
            Text(category.category)
                .ccFont(.s12, weight: .semibold)
                .foregroundStyle(isLiveFocus ? AppTheme.accentText : AppTheme.textMuted)
                .lineLimit(1)
            if showSchedule {
                scheduleUnderBox
                    .frame(minHeight: Self.statusRowHeight, alignment: .leading)
            }
        }
        .padding(.vertical, showSchedule ? 0 : 2)
        .padding(.trailing, 8)
        .frame(maxWidth: .infinity, minHeight: showSchedule ? Self.columnMinHeight : Self.noScheduleMinHeight, alignment: .leading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(CyclocrossPresentation.category(category.category) + ": " + tileDescription)
    }
    /// Hora, copa, espera o cancelación bajo la sigla de categoría.
    @ViewBuilder private var scheduleUnderBox: some View {
        switch phase {
        case .results:
            // Copa de Hoy en Carretera: trofeo secundario de la columna (16 pt).
            Image(ccSymbol: "trophy")
                .font(.cc(.body))
                .foregroundStyle(AppTheme.textMuted)
        case .awaiting:
            WaitingResultsLabel()
        case .cancelled:
            CxCancelledCross()
        case .time:
            Text(CyclocrossPresentation.localTime(category.startTimeUtc) ?? "-")
                .ccFont(.s14, weight: isLiveFocus ? .bold : .semibold)
                .monospacedDigit()
                .foregroundStyle(isLiveFocus ? AppTheme.accentText : Color.primary)
                // Una línea en la fila de estado: con seis categorías la hora
                // reduce el cuerpo en lugar de recortarse.
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
    }
    private var tileDescription: String {
        switch phase {
        case .results: CyclocrossPresentation.t("Resultados", "Results")
        case .awaiting: CyclocrossPresentation.t("Esperando resultados", "Awaiting results")
        case .cancelled: CyclocrossPresentation.t("Cancelada", "Cancelled")
        case .time: CyclocrossPresentation.localTime(category.startTimeUtc) ?? CyclocrossPresentation.t("Horario pendiente", "Time pending")
        }
    }
}

/// Aspa roja de una categoría cancelada (`14×10`, paridad con `.cx-category-cross`
/// de `css/ciclocross.css`), alineada a la izquierda en la fila de estado.
private struct CxCancelledCross: View {
    var body: some View {
        CxCrossShape()
            .stroke(AppTheme.red, style: StrokeStyle(lineWidth: 4, lineCap: .round))
            .frame(width: 14, height: 10)
            .padding(.leading, 2)
            .padding(.vertical, 5)
            .accessibilityHidden(true)
    }
}

private struct CxCrossShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.minY)); path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        path.move(to: CGPoint(x: rect.maxX, y: rect.minY)); path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        return path
    }
}

// MARK: - Columna de categoría

/// Columna tipográfica de categoría de la agenda: sin fondo ni caja; el objetivo
/// táctil abarca toda la columna y solo atenúa ligeramente al pulsar.
struct CxCategoryColumnStyle: ButtonStyle {
    var selected = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.6 : 1)
            .contentShape(Rectangle())
    }
}

/// Enlace de una etiqueta que ya trae su superficie (Dorsales de la
/// tarjeta): solo atenúa al pulsar.
struct CxBadgeLinkStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.6 : 1)
            .contentShape(Rectangle())
    }
}

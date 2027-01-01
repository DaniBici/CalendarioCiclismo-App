import SwiftUI
import StoreKit

/// Destinos de navegación programática vía deep link.
enum DeepLinkDestination: Hashable {
    case race(String)      // raceId
    case stage(String)     // raceDayId
    case stageSection(String, String) // raceDayId, sección («tv», «videos»…)
    case stageVideos(String) // raceDayId → jornada desplazada a su panel Vídeos
    case startlist(String) // raceId → vista de inscritos
    case startOrder(String) // raceDayId → orden de salida
    case profile(String)    // raceDayId → perfil de elevación de la jornada
    case routeMap(String)   // raceDayId → mapa del recorrido de la jornada
    case settings          // pantalla de ajustes
    case championships     // Campeonatos Nacionales
    case results(String, Int?, String?) // raceId, etapa (nil = final), sufijo de doble sector
    case standings(String) // raceId → General de la última etapa con datos («Así está la carrera»)
    case transfers(String?) // Fichajes (fuera de la barra desde la 5.6), con el equipo opcional
}

/// Página de serie CX (agenda de torneo) empujada por deep link. Campos
/// planos Hashable: `CxTournament` no es Hashable por `pointsScheme`.
struct CxTournamentDestination: Hashable {
    let tournamentId: String
    let season: String
    let name: String
    let nameEn: String?
    let logoUrl: String?
    var initialSection: CxTournamentSection = .races
    var initialCategory: String? = nil

    init(tournamentId: String, season: String, name: String, nameEn: String?, logoUrl: String?,
         initialSection: CxTournamentSection = .races, initialCategory: String? = nil) {
        self.tournamentId = tournamentId
        self.season = season
        self.name = name
        self.nameEn = nameEn
        self.logoUrl = logoUrl
        self.initialSection = initialSection
        self.initialCategory = initialCategory
    }

    init(_ tournament: CxTournament, season: String) {
        self.init(tournamentId: tournament.id, season: season, name: tournament.name, nameEn: tournament.nameEn, logoUrl: tournament.logoUrl)
    }

    @MainActor var tournament: CxTournament {
        CxTournament(id: tournamentId, name: name, nameEn: nameEn, slug: tournamentId,
                     colorHex: nil, logoUrl: logoUrl, pointsScheme: nil, seasonKey: season)
    }
}

/// Pantalla de cada `DeepLinkDestination`. La registran la pila de Hoy y la
/// de Ciclocross, que la sustituye mientras Hoy está retirada.
struct DeepLinkDestinationView: View {
    let destination: DeepLinkDestination

    var body: some View {
        switch destination {
        case .race(let raceId):
            RaceDetailView(raceId: raceId)
        case .stage(let raceDayId):
            StageDetailView(raceDayId: raceDayId)
        case .stageSection(let raceDayId, let section):
            StageDetailView(raceDayId: raceDayId, initialSection: section)
        case .stageVideos(let raceDayId):
            StageDetailView(raceDayId: raceDayId, initialSection: "videos")
        case .startlist(let raceId):
            StartlistView(raceId: raceId)
        case .startOrder(let raceDayId):
            StartOrderView(raceDayId: raceDayId)
        case .profile(let raceDayId):
            ProfileDestinationView(raceDayId: raceDayId)
        case .routeMap(let raceDayId):
            RouteMapDestinationView(raceDayId: raceDayId)
        case .settings:
            SettingsView()
                .onAppear { AnalyticsService.shared.logScreenView("settings") }
        case .championships:
            ChampionshipsView()
        case .results(let raceId, let stageNumber, let stageSuffix):
            ResultsView(raceId: raceId, initialStageNumber: stageNumber, initialStageSuffix: stageSuffix)
        case .standings(let raceId):
            ResultsView(raceId: raceId, initialStageNumber: nil, initialStageSuffix: nil, initialClassKind: "gc")
        case .transfers(let teamId):
            TransfersDestinationView(initialTeamId: teamId)
        }
    }
}

/// Fichajes empujado en la pila de Hoy o de Próximas: desde la 5.6 no es una
/// pestaña. `initialTeamId` abre además la ficha del equipo.
private struct TransfersDestinationView: View {
    @State private var teamId: String?

    init(initialTeamId: String?) {
        _teamId = State(initialValue: initialTeamId)
    }

    var body: some View {
        TransfersView(deepLinkedTeamId: $teamId)
    }
}

extension View {
    /// Devuelve a una pestaña la size class de la ventana, que el `TabView`
    /// sustituye por `.compact` para dibujar la barra abajo en iPad.
    func windowSizeClass(_ sizeClass: UserInterfaceSizeClass?) -> some View {
        environment(\.horizontalSizeClass, sizeClass)
    }
}

/// Vista principal con navegación por pestañas.
struct ContentView: View {
    /// Hoy de carretera visible (`RoadTodayAvailability`); se reevalúa al
    /// volver a primer plano.
    @State private var roadTodayVisible: Bool
    /// Ciclocross disponible (`RoadTodayAvailability.isCyclocrossAvailable`):
    /// sin ella, la pestaña Hoy muestra siempre Hoy de carretera, sin
    /// conmutador «CX | Ruta». Se reevalúa al volver a primer plano.
    @State private var cyclocrossAvailable: Bool
    /// Disciplina compartida por Próximas y Hoy (con preferencia persistente en
    /// `UserDefaults` mediante la chincheta de Ruta).
    @State private var disciplineStore = HomeDisciplineStore.shared
    /// Fecha concreta al abrir Hoy desde la línea de pruebas agrupadas de Próximas.
    @State private var pendingTodayDateKey: String? = nil
    /// Sección concreta al abrir Resultados desde «Todos los resultados» en Próximas.
    @State private var pendingResultsSection: ResultsSectionRequest? = nil
    @State private var selectedTab: Int
    @State private var navigationPath = NavigationPath()
    @State private var cxNavigationPath = NavigationPath()
    /// Identidad de la pila de Hoy: un enlace profundo la rehace (`resetCxStack`).
    @State private var cxStackGeneration = 0
    @State private var resultsNavigationPath = NavigationPath()
    @State private var videosNavigationPath = NavigationPath()
    @State private var upcomingNavigationPath = NavigationPath()
    @State private var teamsNavigationPath = NavigationPath()
    /// Identidad de la pila de Equipos: un enlace profundo la rehace.
    @State private var teamsStackGeneration = 0
    @State private var deepLinkRevision = 0
    @State private var manager = NotificationManager.shared
    @State private var search = SearchPresenter.shared
    @State private var localeService = LocaleService.shared
    @State private var premium = PremiumService.shared
    @State private var contributionPrompt = ContributionPromptService.shared
    @State private var reviewPrompt = ReviewPromptService.shared
    @Environment(\.requestReview) private var requestReview
    @Environment(\.scenePhase) private var scenePhase
    /// Size class real de la ventana. El `TabView` recibe `.compact` para que
    /// iPadOS dibuje la barra de pestañas abajo, como en el iPhone; cada
    /// pestaña recupera este valor y conserva sus diseños anchos.
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    init() {
        let visible = RoadTodayAvailability.isVisible()
        let cxAvail = RoadTodayAvailability.isCyclocrossAvailable()
        _roadTodayVisible = State(initialValue: visible)
        _cyclocrossAvailable = State(initialValue: cxAvail)
        _selectedTab = State(initialValue: RoadTodayAvailability.initialTab)
    }

    private var showsRoad: Bool {
        disciplineStore.active == .road || !cyclocrossAvailable
    }

    var body: some View {
        // `value` identifica cada sección con independencia de su posición:
        // `DeepLink.tab(index)` apunta siempre a la misma pestaña.
        TabView(selection: $selectedTab) {
            ForEach(RoadTodayAvailability.tabs, id: \.self) { value in
                tab(value)
            }
        }
        // iPad: barra de pestañas inferior en cualquier ancho de ventana (en
        // regular, iPadOS la sube a la cabecera). El contenido de cada pestaña
        // recibe la size class real (`windowSizeClass`).
        .environment(\.horizontalSizeClass, .compact)
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            cyclocrossAvailable = RoadTodayAvailability.isCyclocrossAvailable()
            let visible = RoadTodayAvailability.isVisible()
            if visible != roadTodayVisible {
                roadTodayVisible = visible
                disciplineStore.syncSeasonalAvailability(roadTodayVisible: visible, cyclocrossAvailable: cyclocrossAvailable)
            } else if !cyclocrossAvailable {
                disciplineStore.syncSeasonalAvailability(roadTodayVisible: visible, cyclocrossAvailable: false)
            }
        }
        .tint(Color("AccentColor"))
        .onChange(of: reviewPrompt.shouldRequest) { _, shouldRequest in
            guard shouldRequest else { return }
            reviewPrompt.markRequested()
            requestReview()
        }
        .onChange(of: selectedTab) { _, newTab in
            // La API `Tab` de iOS 18 no expone una acción de botón, así que
            // enganchamos el háptico al cambio del `selection`. Se dispara
            // tanto en taps del usuario como en cambios programáticos por
            // deep link, que también son eventos de navegación.
            Haptics.play(.navigation)
            // Analytics se loguean en cada vista individual (TodayView, MonthView, etc.)
            // con sus parámetros específicos.
        }
        .onChange(of: manager.pendingDeepLink) { _, newLink in
            guard let link = newLink, manager.deepLinksReady else { return }
            manager.pendingDeepLink = nil
            handleDeepLink(link)
        }
        // Enlace llegado durante la pantalla de arranque: se abre al retirarse.
        .onChange(of: manager.deepLinksReady) { _, ready in
            guard ready, let link = manager.pendingDeepLink else { return }
            manager.pendingDeepLink = nil
            handleDeepLink(link)
        }
        // Buscador: hoja sobre la pestaña en curso. El resultado se abre como un
        // enlace profundo, una vez cerrada la hoja.
        .sheet(isPresented: $search.isPresented) {
            SearchSheet { link in
                search.isPresented = false
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { openSearchResult(link) }
            }
            .environment(\.locale, localeService.current.locale)
        }
        .sheet(isPresented: Binding(
            get: { premium.isSupportPresented },
            set: { if !$0 { premium.dismissSupport() } }
        )) {
            SupportView()
            .environment(\.locale, localeService.current.locale)
        }
        .alert(
            localeService.t("¿Te está sirviendo Calendario Ciclismo?", "Is Calendario Ciclismo useful to you?"),
            isPresented: Binding(
                get: { contributionPrompt.shouldPresent },
                set: { if !$0 && contributionPrompt.shouldPresent { contributionPrompt.deferPrompt() } }
            )
        ) {
            Button(localeService.t("Ver formas de apoyar", "View support options")) {
                contributionPrompt.openSupport()
                premium.presentSupport()
            }
            Button(localeService.t("Ahora no", "Not now"), role: .cancel) {
                contributionPrompt.deferPrompt()
            }
        } message: {
            Text(localeService.t(
                "Es un proyecto Open Source, independiente, gratuito y sin anuncios. Si te resulta útil, puedes ayudar a sostener sus servidores y mantenimiento.",
                "It is an independent Open Source project, free and ad-free. If it is useful to you, you can help sustain its servers and maintenance."
            ))
        }
    }

    // Sin seleccionar, el icono usa su variante gris (`cc.tab.<nombre>.gris`),
    // el tono de la barra inferior de Android: la barra de cristal de iOS 26 no
    // admite color para ese estado. El rótulo lo pinta el sistema.
    @TabContentBuilder<Int>
    private func tab(_ value: Int) -> some TabContent<Int> {
        switch value {
        case RoadTodayAvailability.videosTab:
            Tab(localeService.t("Vídeos", "Videos"), image: selectedTab == value ? "cc.tab.videos" : "cc.tab.videos.gris", value: value) {
                // Ancho regular (iPad): carreras en la columna lateral y vídeos en el detalle.
                Group {
                    if horizontalSizeClass == .regular {
                        VideosSplitView()
                    } else {
                        NavigationStack(path: $videosNavigationPath) {
                            VideosFeedView()
                                .teamsDestinations()
                        }
                        .environment(\.stackNavigate, StackNavigate { videosNavigationPath.append($0) })
                    }
                }
                .windowSizeClass(horizontalSizeClass)
                .environment(\.isTabSelected, selectedTab == value)
            }
            .accessibilityIdentifier(AccessibilityID.tabVideos)
        case RoadTodayAvailability.resultsTab:
            // Apps 3.1 (fase F3): el feed "Últimos resultados" entra como 2º
            // tab y Mes+Temporada se fusionan en "Calendario" (con toggle).
            Tab(localeService.t("Resultados", "Results"), image: selectedTab == value ? "cc.tab.results" : "cc.tab.results.gris", value: value) {
                // También en ancho regular (iPad): pila con el feed en dos
                // columnas, como la web en tableta.
                // Con ruta propia: el buscador abre aquí sus resultados.
                NavigationStack(path: $resultsNavigationPath) {
                    ResultsFeedView(pendingSection: $pendingResultsSection)
                        .navigationDestination(for: DeepLinkDestination.self) { DeepLinkDestinationView(destination: $0) }
                        .teamsDestinations()
                }
                .environment(\.stackNavigate, StackNavigate { resultsNavigationPath.append($0) })
                .windowSizeClass(horizontalSizeClass)
                .environment(\.isTabSelected, selectedTab == value)
            }
            .accessibilityIdentifier(AccessibilityID.tabResults)
        case RoadTodayAvailability.upcomingTab:
            Tab(localeService.t("Próximas", "Upcoming"), image: selectedTab == value ? "cc.tab.upcoming" : "cc.tab.upcoming.gris", value: value) {
                upcomingStack
                    .windowSizeClass(horizontalSizeClass)
                    .environment(\.isTabSelected, selectedTab == value)
            }
            .accessibilityIdentifier(AccessibilityID.tabUpcoming)
        case RoadTodayAvailability.cyclocrossTab:
            // Hoy todo el año: la agenda de Ciclocross y, desde el conmutador,
            // Hoy de carretera.
            Tab(localeService.t("Hoy", "Today"), image: selectedTab == value ? "cc.tab.today" : "cc.tab.today.gris", value: value) {
                cyclocrossStack
                    .windowSizeClass(horizontalSizeClass)
                    .environment(\.isTabSelected, selectedTab == value)
            }
            .accessibilityIdentifier(AccessibilityID.tabCyclocross)
        default:
            // Equipos (6.0): portada de las divisiones, en el lugar de
            // Calendario, que se abre desde la fecha de Hoy y de Próximas.
            Tab(localeService.t("Equipos", "Teams"), image: selectedTab == value ? "cc.tab.teams" : "cc.tab.teams.gris", value: value) {
                teamsStack
                    .windowSizeClass(horizontalSizeClass)
                    .environment(\.isTabSelected, selectedTab == value)
            }
            .accessibilityIdentifier(AccessibilityID.tabTeams)
        }
    }

    private var cyclocrossStack: some View {
        NavigationStack(path: $cxNavigationPath) {
            homeDestinations(cyclocrossRoot.environment(\.isTabStackCovered, !cxNavigationPath.isEmpty))
        }
        .id(cxStackGeneration)
        .environment(\.stackNavigate, StackNavigate { cxNavigationPath.append($0) })
    }

    private var upcomingStack: some View {
        NavigationStack(path: $upcomingNavigationPath) {
            homeDestinations(upcomingRoot)
        }
        .environment(\.stackNavigate, StackNavigate { upcomingNavigationPath.append($0) })
    }

    private var teamsStack: some View {
        NavigationStack(path: $teamsNavigationPath) {
            homeDestinations(TeamsHomeView(isTabRoot: true))
        }
        .id(teamsStackGeneration)
        .environment(\.stackNavigate, StackNavigate { teamsNavigationPath.append($0) })
    }

    /// Destinos comunes de las pilas de Hoy, Próximas y Equipos.
    private func homeDestinations(_ root: some View) -> some View {
        root
            .navigationDestination(for: CalendarRoute.self) { route in
                CalendarTabView(initialMonth: route.month)
            }
            .navigationDestination(for: CxDestination.self) { destination in
                CxRaceDetailView(raceId: destination.raceId, anchor: destination.anchor, titleHint: destination.title)
            }
            .navigationDestination(for: CxTournamentDestination.self) { destination in
                CyclocrossView(tournament: destination.tournament, season: destination.season,
                               initialSection: destination.initialSection, initialCategory: destination.initialCategory)
            }
            .navigationDestination(for: DeepLinkDestination.self) { DeepLinkDestinationView(destination: $0) }
            .navigationDestination(for: StageVideosRoute.self) { route in
                StageDetailView(raceDayId: route.raceDayId, raceIdHint: route.raceId, titleHint: route.title, initialSection: "videos")
            }
            .teamsDestinations()
    }

    /// Cintillo común de Hoy y Próximas, fijo sobre la vista; sus destinos se
    /// abren en la pila de la pestaña que lo muestra.
    private func homeBanner(path: Binding<NavigationPath>) -> some View {
        TodayHighlightsBanner(
            scope: "cx",
            includesRoad: true,
            onTapChampionships: { path.wrappedValue.append(DeepLinkDestination.championships) },
            onOpenTarget: { openHomeHighlight($0, path: path) }
        )
            .padding(.top, 8)
            .padding(.bottom, 10)
    }

    /// Raíz de la pestaña Hoy: Hoy de carretera o la agenda de Ciclocross con
    /// el conmutador «CX | Ruta» y su chincheta, compartido con Próximas.
    private var cyclocrossRoot: some View {
        VStack(spacing: 0) {
            homeBanner(path: $cxNavigationPath)
            if showsRoad {
                TodayView(
                    initialDateKey: pendingTodayDateKey,
                    navigationPath: $cxNavigationPath,
                    onSelectCyclocross: { disciplineStore.select(.cyclocross) },
                    showsDisciplineSwitch: cyclocrossAvailable
                )
            } else {
                CyclocrossView(
                    showsSettings: true,
                    onSelectRoad: { disciplineStore.select(.road) },
                    initialDateKey: pendingTodayDateKey
                )
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
    }

    /// Raíz de la pestaña Próximas (5.6), con la disciplina de Hoy.
    private var upcomingRoot: some View {
        VStack(spacing: 0) {
            homeBanner(path: $upcomingNavigationPath)
            UpcomingView(
                discipline: showsRoad ? .road : .cyclocross,
                showsDisciplineSwitch: cyclocrossAvailable,
                onSelectDiscipline: { disciplineStore.select($0) },
                onSelectToday: { dateKey in
                    pendingTodayDateKey = dateKey
                    cxNavigationPath = NavigationPath()
                    selectedTab = RoadTodayAvailability.cyclocrossTab
                },
                onOpenCalendar: {
                    upcomingNavigationPath.append(CalendarRoute())
                },
                onOpenResults: { targetDiscipline in
                    pendingResultsSection = ResultsSectionRequest(
                        section: targetDiscipline == .cyclocross ? .cyclocross : .road
                    )
                    resultsNavigationPath = NavigationPath()
                    selectedTab = RoadTodayAvailability.resultsTab
                },
                onNavigateCx: { destination in
                    upcomingNavigationPath.append(destination)
                },
                onNavigateRoad: { destination in
                    upcomingNavigationPath.append(destination)
                }
            )
        }
        .background(AppTheme.background.ignoresSafeArea())
    }

    /// Destino de una entrada del cintillo común, en la pila de la pestaña.
    private func openHomeHighlight(_ target: TodayHighlightTarget, path: Binding<NavigationPath>) {
        switch target {
        case .stage(let id): path.wrappedValue.append(DeepLinkDestination.stage(id))
        case .race(let id): path.wrappedValue.append(DeepLinkDestination.race(id))
        case .startlist(let id): path.wrappedValue.append(DeepLinkDestination.startlist(id))
        case .startOrder(let id): path.wrappedValue.append(DeepLinkDestination.startOrder(id))
        case .championships: path.wrappedValue.append(DeepLinkDestination.championships)
        case .transfers, .featuredTeams: path.wrappedValue.append(DeepLinkDestination.transfers(nil))
        case .teams: openTeams(.teams)
        case .team(let id): openTeams(.team(id))
        case .rider(let id): openTeams(.rider(id))
        case .season(let year): NotificationManager.shared.pendingDeepLink = .season(year)
        case .cxRace(let id): path.wrappedValue.append(CxDestination(raceId: id, anchor: nil))
        case .cxTournament: break
        }
    }

    /// Resultado del buscador: se empuja en la pila de la pestaña activa si es Hoy
    /// o Próximas, sin cambiar de pestaña. En Resultados, solo si la carrera,
    /// la jornada o la prueba CX tiene resultados publicados. En el resto de
    /// casos se abre como un enlace profundo (pila de Hoy).
    private func openSearchResult(_ link: NotificationManager.DeepLink) {
        // Corredor y equipo con ficha: su ficha en la pila de la pestaña en curso.
        let teamsRoute: TeamsRoute?
        switch link {
        case .rider(let id): teamsRoute = .rider(id)
        case .cxRider(let id): teamsRoute = .cxRider(id)
        case .team(let id) where TeamsStore.shared.directory?.hasTeam(id) == true: teamsRoute = .team(id)
        default: teamsRoute = nil
        }
        if let teamsRoute {
            if selectedTab == RoadTodayAvailability.upcomingTab {
                upcomingNavigationPath.append(teamsRoute)
            } else if selectedTab == RoadTodayAvailability.resultsTab {
                resultsNavigationPath.append(teamsRoute)
            } else if selectedTab == RoadTodayAvailability.cyclocrossTab {
                cxNavigationPath.append(teamsRoute)
            } else if selectedTab == RoadTodayAvailability.teamsTab {
                teamsNavigationPath.append(teamsRoute)
            } else {
                openTeams(teamsRoute)
            }
            return
        }
        let destination: any Hashable
        switch link {
        case .race(let id): destination = DeepLinkDestination.race(id)
        case .stage(let id): destination = DeepLinkDestination.stage(id)
        case .startlist(let id): destination = DeepLinkDestination.startlist(id)
        case .team(let id): destination = DeepLinkDestination.transfers(id)
        case .cxRace(let id, _): destination = CxDestination(raceId: id)
        default:
            handleDeepLink(link)
            return
        }
        if selectedTab == RoadTodayAvailability.upcomingTab {
            upcomingNavigationPath.append(destination)
        } else if selectedTab == RoadTodayAvailability.resultsTab {
            Task { @MainActor in
                let hasResults = await Self.searchResultHasResults(link)
                if hasResults, selectedTab == RoadTodayAvailability.resultsTab {
                    resultsNavigationPath.append(destination)
                } else {
                    handleDeepLink(link)
                }
            }
        } else if selectedTab == RoadTodayAvailability.cyclocrossTab {
            cxNavigationPath.append(destination)
        } else if selectedTab == RoadTodayAvailability.teamsTab {
            teamsNavigationPath.append(destination)
        } else {
            handleDeepLink(link)
        }
    }

    /// Resultados publicados del destino del buscador, con los mismos gates que
    /// sus fichas: clasificación `keepForWeb` con filas (de la carrera o de esa
    /// jornada) o categoría CX oficial o provisional. Sin red, falso.
    private static func searchResultHasResults(_ link: NotificationManager.DeepLink) async -> Bool {
        switch link {
        case .race(let id):
            let stages = (try? await SupabaseService.shared.raceUciStages(raceId: id)) ?? []
            return stages.contains { $0.rowCount > 0 }
        case .stage(let id):
            guard let day = await SupabaseService.shared.raceDayById(id), let raceId = day.raceId else { return false }
            return await SupabaseService.shared.resultsStageNumberForDay(raceId: raceId, raceDayId: day.id, stageNumber: day.stageNumber).0
        case .cxRace(let id, _):
            guard let detail = try? await CyclocrossRepository.shared.detail(id: id) else { return false }
            return CyclocrossLogic.hasClassifications(detail.data.race)
        default:
            return false
        }
    }

    /// Vacía la pila de Hoy antes de abrir en ella un enlace profundo. Con otra
    /// pestaña delante, vaciar la ruta y empujar el destino justo después
    /// reutilizaba la pantalla que estaba abierta: otra ficha CX quedaba en
    /// lugar de la pedida y, sobre Ajustes, la ficha salía en blanco. Una
    /// identidad nueva rehace la pila (también los destinos `item:` de la raíz).
    private func resetCxStack() {
        cxNavigationPath = NavigationPath()
        cxStackGeneration &+= 1
    }

    /// Fichajes (con el equipo opcional) en la pila de Próximas si es la
    /// pestaña activa y, si no, en la de Hoy.
    private func openTransfers(teamId: String?) {
        if selectedTab == RoadTodayAvailability.upcomingTab {
            upcomingNavigationPath = NavigationPath()
            DispatchQueue.main.async { upcomingNavigationPath.append(DeepLinkDestination.transfers(teamId)) }
        } else {
            selectedTab = RoadTodayAvailability.cyclocrossTab
            resetCxStack()
            DispatchQueue.main.async { cxNavigationPath.append(DeepLinkDestination.transfers(teamId)) }
        }
    }

    /// Abre un destino de carretera en la pila de Hoy o, mientras Hoy está
    /// retirada, en la de Ciclocross.
    private func openRoadDestination(_ destination: DeepLinkDestination) {
        selectedTab = RoadTodayAvailability.cyclocrossTab
        resetCxStack()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { cxNavigationPath.append(destination) }
    }

    /// Equipos y corredores en la pestaña Equipos: la portada en su raíz y la
    /// ficha de un equipo o corredor sobre ella.
    private func openTeams(_ route: TeamsRoute) {
        selectedTab = RoadTodayAvailability.teamsTab
        teamsNavigationPath = NavigationPath()
        teamsStackGeneration &+= 1
        guard route != .teams else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { teamsNavigationPath.append(route) }
    }

    /// Calendario (6.0: fuera de la barra) en la pila de Próximas si es la
    /// pestaña activa y, si no, en la de Hoy, en su mes de siempre.
    private func openCalendar() {
        if selectedTab == RoadTodayAvailability.upcomingTab {
            upcomingNavigationPath = NavigationPath()
            DispatchQueue.main.async { upcomingNavigationPath.append(CalendarRoute()) }
        } else {
            selectedTab = RoadTodayAvailability.cyclocrossTab
            resetCxStack()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { cxNavigationPath.append(CalendarRoute()) }
        }
    }

    /// Jornada desplazada a su panel Vídeos, en la pila de Hoy.
    private func openStageVideos(_ raceDayId: String) {
        selectedTab = RoadTodayAvailability.cyclocrossTab
        resetCxStack()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
            cxNavigationPath.append(StageVideosRoute(raceDayId: raceDayId, raceId: nil, title: nil))
        }
    }

    private func handleDeepLink(_ link: NotificationManager.DeepLink) {
        deepLinkRevision += 1
        let revision = deepLinkRevision
        switch link {
        case .upcoming(let discipline):
            navigationPath = NavigationPath()
            upcomingNavigationPath = NavigationPath()
            selectedTab = RoadTodayAvailability.upcomingTab
            if let discipline { disciplineStore.select(discipline) }
        case .tab(let index):
            navigationPath = NavigationPath()
            if index == RoadTodayAvailability.transfersTab {
                openTransfers(teamId: nil)
            } else if index == RoadTodayAvailability.calendarTab {
                // Calendario, Mes y Temporada (web, notificaciones): fuera de la
                // barra desde la 6.0, se abre en la pila de Hoy o de Próximas.
                openCalendar()
            } else if index == RoadTodayAvailability.teamsTab {
                openTeams(.teams)
            } else if index == RoadTodayAvailability.todayTab || index == RoadTodayAvailability.cyclocrossTab {
                // Hoy de carretera y Ciclocross comparten la primera pestaña.
                resetCxStack()
                selectedTab = RoadTodayAvailability.cyclocrossTab
                disciplineStore.select(index == RoadTodayAvailability.todayTab ? .road : .cyclocross)
                pendingTodayDateKey = nil
            } else if RoadTodayAvailability.tabs.contains(index) {
                selectedTab = index
            } else {
                // Enlaces de pestañas retiradas → ajustes
                openRoadDestination(.settings)
            }
        case .race(let raceId):
            openRoadDestination(.race(raceId))
        case .stage(let raceDayId):
            openRoadDestination(.stage(raceDayId))
        case .raceSlug(let slug, let english):
            // Enlace universal: el slug de la web se resuelve a id. Sin
            // resolución, la pestaña inicial, como en Android.
            Task {
                let id = try? await SupabaseService.shared.raceId(forWebSlug: slug, english: english)
                guard deepLinkRevision == revision else { return }
                if let id { openRoadDestination(.race(id)) } else { handleDeepLink(.tab(0)) }
            }
        case .stageVideos(let raceDayId):
            openStageVideos(raceDayId)
        case .stageSlug(let slug, let english, let videos):
            Task {
                let id = try? await SupabaseService.shared.raceDayId(forWebSlug: slug, english: english)
                guard deepLinkRevision == revision else { return }
                guard let id else { handleDeepLink(.tab(0)); return }
                if videos { openStageVideos(id) } else { openRoadDestination(.stage(id)) }
            }
        case .startlist(let raceId):
            openRoadDestination(.startlist(raceId))
        case .startOrder(let raceDayId):
            openRoadDestination(.startOrder(raceDayId))
        case .profile(let raceDayId):
            openRoadDestination(.profile(raceDayId))
        case .routeMap(let raceDayId):
            openRoadDestination(.routeMap(raceDayId))
        case .results(let raceId, let stageNumber, let stageSuffix):
            openRoadDestination(.results(raceId, stageNumber, stageSuffix))
        case .cxRace(let raceId, let anchor):
            selectedTab = RoadTodayAvailability.cyclocrossTab
            resetCxStack()
            DispatchQueue.main.async {
                guard deepLinkRevision == revision else { return }
                cxNavigationPath.append(CxDestination(raceId: raceId, anchor: anchor))
            }
        case .cxRaceSlug(let slug, let anchor):
            selectedTab = RoadTodayAvailability.cyclocrossTab
            resetCxStack()
            Task {
                guard let id = try? await CyclocrossRepository.shared.raceId(forSlug: slug), deepLinkRevision == revision else { return }
                cxNavigationPath.append(CxDestination(raceId: id, anchor: anchor))
            }
        case .cxTournamentSlug(let slug):
            // Página de serie: se resuelve el slug a torneo; sin resolución,
            // la pestaña CX queda en su raíz.
            selectedTab = RoadTodayAvailability.cyclocrossTab
            resetCxStack()
            Task {
                guard let tournament = await CyclocrossRepository.shared.tournament(forSlug: slug),
                      deepLinkRevision == revision else { return }
                let todayKey = CyclocrossAgendaModel.todayKey()
                let current = CxMonth(year: Int(todayKey.prefix(4))!, month: Int(todayKey.dropFirst(5).prefix(2))!)
                let name = LocaleService.shared.t(tournament.name, tournament.nameEn ?? tournament.name)
                cxNavigationPath.append(CxTournamentDestination(tournamentId: tournament.id,
                    season: tournament.seasonKey ?? current.season,
                    name: name, nameEn: tournament.nameEn, logoUrl: tournament.logoUrl))
            }
        case .season(let year):
            // La subvista y el año se fijan antes de abrir Calendario para
            // que abra ya en Temporada.
            UserDefaults.standard.set("season", forKey: "calendar_subview")
            manager.pendingSeasonYear = year
            openCalendar()
        case .team(let teamId):
            navigationPath = NavigationPath()
            openTransfers(teamId: teamId)
        case .teams:
            openTeams(.teams)
        case .rider(let riderId):
            openTeams(.rider(riderId))
        case .cxRider(let riderId):
            selectedTab = RoadTodayAvailability.cyclocrossTab
            resetCxStack()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
                guard deepLinkRevision == revision else { return }
                cxNavigationPath.append(TeamsRoute.cxRider(riderId))
            }
        case .teamSlug(let slug):
            // Acepta un teamId directo (push `teams/<teamId>`) o el slug web
            // (`/equipos/<slug>-2027/`, sin año o con `-me`). Sin resolución, la portada.
            Task {
                await TeamsStore.shared.load()
                guard deepLinkRevision == revision else { return }
                if TeamsStore.shared.directory?.hasTeam(slug) == true {
                    openTeams(.team(slug))
                } else if let id = TeamsStore.shared.directory?.teamId(forSlug: slug) {
                    openTeams(.team(id))
                } else {
                    openTeams(.teams)
                }
            }
        }
    }
}

private struct TabSelectedKey: EnvironmentKey {
    static let defaultValue = true
}

private struct TabStackCoveredKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// `false` en las pestañas que no están a la vista (lo fija `ContentView`).
    var isTabSelected: Bool {
        get { self[TabSelectedKey.self] }
        set { self[TabSelectedKey.self] = newValue }
    }

    /// `true` en la raíz de una pila con algo empujado (lo fija `ContentView`).
    var isTabStackCovered: Bool {
        get { self[TabStackCoveredKey.self] }
        set { self[TabStackCoveredKey.self] = newValue }
    }
}

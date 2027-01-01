import SwiftUI

/// Género de Victorias y del ránking UCI: una sola elección para los dos.
enum UciRankingGender: String {
    case male
    case female
}

/// Periodo del ránking UCI: la temporada o el trienio de las licencias.
enum UciRankingPeriod {
    case annual
    case triennial
}

/// Fila de cualquiera de los dos ránkings, ya con sus textos.
private struct UciRankingDisplayRow: Identifiable {
    let id: String
    let rank: Int
    let style: UciRankingKeyStyle?
    let countryCode: String?
    let name: String
    let category: String
    let points: String
    var explanation = ""
    /// Último puesto con criterio deportivo para licencia: filete de corte debajo.
    var isCut = false
}

private struct UciRankingExplanationItem: Identifiable {
    let id: String
    let title: String
    let message: String
}

/// Pestaña "Resultados" — feed "Últimos resultados" (apps 3.1, fase F3).
/// Réplica nativa de `js/resultados-feed.js` (`renderResultsFeed`): cronología
/// inversa agrupada por día, ventana de 14 días + "Cargar más" hasta el
/// arranque de temporada. Espejo de `ResultsFeedScreen` (Android).
///
/// Filas con la superficie neutra de las cards de Hoy (`CCCard`, sin tinte del
/// color de carrera), logo + bandera, "Etapa N · km · desnivel"
/// + badge de tipo solo para contrarrelojes, y el ganador con trofeo. Cada fila
/// abre su clasificación propia mediante `ResultsRoute`.
///
/// Pestañas según `ResultsFeedTabs`: durante la temporada de ciclocross se
/// añade la de resultados CX (`CxResultsFeedModel`), con filas que abren la
/// ficha CX en sus resultados.
///
/// En ancho regular (iPad, pantalla interior del iPhone Duo) la pestaña usa
/// la misma pila que el iPhone, con el feed en dos columnas
/// (`AdaptiveLayoutPolicy.feedColumns`), como la web en tableta.

/// Estado de la pestaña Resultados: secciones, feed de carretera, ciclocross
/// y ránking UCI.
@MainActor @Observable
final class ResultsFeedStore {
    var tabLayout: ResultsFeedTabLayout
    var activeSection: ResultsFeedTab
    var entries: [FeedEntry] = []
    var isLoading = true
    var error: String?
    /// Inicio de la ventana cargada (se amplía con "Cargar más").
    var fromKey = ResultsFeedLogic.initialFromKey()
    /// La ventana inicial ya cuenta desde el último día con resultados.
    private var windowAnchored = false
    var isLoadingMore = false
    /// Identifica la última carga del feed (completa o «Cargar más»). Una
    /// respuesta de una carga anterior se descarta: no puede sustituir la
    /// lista ni el inicio de la ventana de otra más reciente.
    private var feedGeneration = 0
    let cxModel: CxResultsFeedModel
    var rankingGender = UciRankingGender.male
    var rankingPeriod = UciRankingPeriod.annual
    var rankingRows: [UciTeamRankingRow] = []
    var triennialRows: [UciTriennialRankingRow] = []
    var isRankingLoading = false
    var rankingError: String?
    /// Victorias por temporada, según se piden.
    var winRows: [Int: [SeasonWinRankingRow]] = [:]
    var winsSeason = SeasonWinRankingLogic.seasons[0]
    private var winsSeasonChosen = false
    /// `rider` o `team`.
    var winsEntity = "rider"
    var winsError: String?

    init(initialSection: ResultsFeedTab? = nil) {
        let layout = ResultsFeedTabs.layout()
        tabLayout = layout
        if let initialSection, layout.tabs.contains(initialSection) {
            activeSection = initialSection
        } else {
            activeSection = layout.initial
        }
        cxModel = CxResultsFeedModel()
    }

    func load() async {
        feedGeneration &+= 1
        let generation = feedGeneration
        if entries.isEmpty { isLoading = true }
        error = nil
        do {
            let todayKey = DateFormatting.todayKey()
            // Primera carga: 14 días contados desde el último día con
            // resultados, no desde hoy. Si la consulta falla, la ventana
            // cuenta desde hoy y la siguiente carga vuelve a intentarlo.
            if !windowAnchored {
                let last: String?
                do {
                    last = try await SupabaseService.shared.latestResultsFeedDate(onOrBefore: todayKey)
                    windowAnchored = true
                } catch is CancellationError {
                    return
                } catch {
                    last = nil
                }
                guard generation == feedGeneration else { return }
                // Nunca acorta la ventana: el ancla es como mucho hoy.
                if let last { fromKey = min(fromKey, ResultsFeedLogic.initialFromKey(anchorKey: min(last, todayKey))) }
            }
            var loadedEntries = try await SupabaseService.shared.loadResultsFeed(
                from: fromKey,
                to: todayKey
            )
            try Task.checkCancellation()
            guard generation == feedGeneration else { return }
            // Al menos `minDays` días que pasen los filtros, antes de pintar:
            // primero en un solo tramo hasta el inicio que da la consulta de
            // fechas; el bucle completa lo que falte de 14 en 14 días.
            var from = fromKey
            let missing = ResultsFeedLogic.minDays - Self.filteredDayCount(loadedEntries)
            if missing > 0, from > ResultsFeedLogic.seasonStart,
               let start = await filteredFillStart(before: from, missingDays: missing), start < from {
                try Task.checkCancellation()
                guard generation == feedGeneration else { return }
                let chunk = try await SupabaseService.shared.loadResultsFeed(from: start, to: ResultsFeedLogic.addDays(from, -1))
                try Task.checkCancellation()
                guard generation == feedGeneration else { return }
                let loadedKeys = Set(loadedEntries.map(\.key))
                loadedEntries += chunk.filter { !loadedKeys.contains($0.key) }
                from = start
            }
            while Self.filteredDayCount(loadedEntries) < ResultsFeedLogic.minDays {
                let older = ResultsFeedLogic.extendedFromKey(from)
                guard older < from else { break }
                let chunk = try await SupabaseService.shared.loadResultsFeed(from: older, to: ResultsFeedLogic.addDays(from, -1))
                try Task.checkCancellation()
                guard generation == feedGeneration else { return }
                let loadedKeys = Set(loadedEntries.map(\.key))
                loadedEntries += chunk.filter { !loadedKeys.contains($0.key) }
                from = older
            }
            fromKey = from
            // Commit único: nunca se expone una lista previa a la resolución de
            // ganadores y líderes.
            entries = loadedEntries
            isLoading = false
        } catch is CancellationError {
            // Navegar fuera cancela .task; se conserva el último modelo completo.
            return
        } catch {
            guard generation == feedGeneration else { return }
            self.error = error.localizedDescription
            isLoading = false
        }
    }

    /// Días distintos con entradas que pasan los filtros de carretera.
    private static func filteredDayCount(_ entries: [FeedEntry]) -> Int {
        let filter = RaceFilterStore.shared.road
        return Set(entries.filter { filter.matches($0.race) }.map(\.date)).count
    }

    /// Filas de la consulta de fechas: una página basta casi siempre.
    private static let probeRows = 1000

    /// Inicio del tramo que reúne los `missingDays` días que faltan antes de
    /// `fromKey`, o nil si la consulta falla. Con un filtro estrecho esos días
    /// pueden quedar meses atrás: así se piden en un solo tramo y no de 14 en
    /// 14 días. Espejo de `filteredFillStart` en `js/resultados-feed.js`.
    private func filteredFillStart(before fromKey: String, missingDays: Int) async -> String? {
        guard let rows = try? await SupabaseService.shared.resultsFeedDates(before: fromKey, limit: Self.probeRows) else { return nil }
        let filter = RaceFilterStore.shared.road
        var seen = Set<String>()
        for row in rows {
            guard let date = row.stageDate, let race = row.race,
                  filter.matches(category: race.uciCategory, name: race.name ?? "", gender: race.gender),
                  seen.insert(date).inserted else { continue }
            if seen.count == missingDays { return date }
        }
        // Página completa sin bastantes días: hasta donde llega; el bucle sigue después.
        return rows.count < Self.probeRows ? ResultsFeedLogic.seasonStart : rows.last?.stageDate
    }

    /// Ampliando la ventana tras un cambio de filtro: la lista espera.
    var isFilling = false

    /// Tras un cambio de filtro, amplía la ventana hasta reunir `minDays` días
    /// que lo pasen (tope: arranque de temporada). La lista espera mientras.
    func fillMinDays() async {
        guard !isLoading, Self.filteredDayCount(entries) < ResultsFeedLogic.minDays else { return }
        isFilling = true
        defer { isFilling = false }
        let missing = ResultsFeedLogic.minDays - Self.filteredDayCount(entries)
        if fromKey > ResultsFeedLogic.seasonStart,
           let start = await filteredFillStart(before: fromKey, missingDays: missing), start < fromKey {
            await loadMore(from: start)
        }
        while Self.filteredDayCount(entries) < ResultsFeedLogic.minDays {
            let before = fromKey
            await loadMore()
            if fromKey == before { return }
        }
    }

    /// Amplía la ventana 14 días más, o hasta `target` (tope: arranque de
    /// temporada). Solo se descarga el tramo nuevo: las entradas se ordenan
    /// primero por fecha y el tramo es anterior a todo lo cargado, así que se
    /// añade al final.
    func loadMore(from target: String? = nil) async {
        guard !isLoadingMore else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }
        let previousFrom = fromKey
        let newFrom = target.map { max($0, ResultsFeedLogic.seasonStart) } ?? ResultsFeedLogic.extendedFromKey(previousFrom)
        guard newFrom < previousFrom else { return }
        feedGeneration &+= 1
        let generation = feedGeneration
        fromKey = newFrom
        do {
            let older = try await SupabaseService.shared.loadResultsFeed(
                from: newFrom,
                to: ResultsFeedLogic.addDays(previousFrom, -1)
            )
            try Task.checkCancellation()
            // Una carga completa posterior ya cubre la ventana ampliada.
            guard generation == feedGeneration else { return }
            let loadedKeys = Set(entries.map(\.key))
            entries += older.filter { !loadedKeys.contains($0.key) }
        } catch {
            guard generation == feedGeneration else { return }
            // El tramo no se cargó: se restaura el inicio de la ventana para
            // que «Cargar más» vuelva a pedirlo.
            fromKey = previousFrom
            if !(error is CancellationError) { self.error = error.localizedDescription }
        }
    }

    func loadRanking() async {
        if rankingRows.isEmpty { isRankingLoading = true }
        rankingError = nil
        do {
            async let annual = SupabaseService.shared.loadUciTeamRankings()
            async let triennial = SupabaseService.shared.loadUciTriennialRankings()
            let loaded = try await (annual, triennial)
            rankingRows = loaded.0
            triennialRows = loaded.1
        } catch {
            if rankingRows.isEmpty {
                rankingError = LocaleService.t(
                    "No se pudo cargar el ránking UCI.",
                    "The UCI ranking could not be loaded."
                )
            }
        }
        isRankingLoading = false
    }

    func selectWinsSeason(_ season: Int) {
        winsSeasonChosen = true
        winsSeason = season
    }

    /// Victorias de la temporada elegida; las ya cargadas siguen a la vista.
    /// Si el año nuevo aún no tiene victorias y la persona no lo eligió
    /// explícitamente, muestra la temporada anterior (p. ej. 2026).
    func loadWins() async {
        let season = winsSeason
        winsError = nil
        do {
            let rows = try await SupabaseService.shared.seasonWinRanking(season: season)
            winRows[season] = rows
            if !winsSeasonChosen, let fallback = SeasonWinRankingLogic.fallbackSeason(for: season, rows: rows) {
                winsSeason = fallback
            }
        } catch {
            guard !Task.isCancelled, winRows[winsSeason] == nil else { return }
            winsError = LocaleService.t(
                "No se pudo cargar el ránking de victorias.",
                "The wins ranking could not be loaded."
            )
        }
    }
}

/// Petición puntual para abrir la pestaña Resultados en una sección concreta
/// (p. ej. desde «Todos los resultados» en Próximas de carretera o ciclocross).
struct ResultsSectionRequest: Equatable {
    let section: ResultsFeedTab
    let nonce = UUID()
}

struct ResultsFeedView: View {
    @Binding var pendingSection: ResultsSectionRequest?
    @State private var store: ResultsFeedStore
    @State private var rankingExplanation: UciRankingExplanationItem?
    @State private var localeService = LocaleService.shared
    @State private var contentWidth: CGFloat = 0
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.stackNavigate) private var stackNavigate
    /// La pantalla está en primer plano de la pila (no cubierta por otra
    /// pestaña ni por un push): solo entonces el regreso de la app recarga.
    @State private var isVisible = false
    init(pendingSection: Binding<ResultsSectionRequest?> = .constant(nil)) {
        _pendingSection = pendingSection
        _store = State(initialValue: ResultsFeedStore(initialSection: pendingSection.wrappedValue?.section))
    }

    /// Filtros de carreras de Hoy y Calendario, compartidos por disciplina.
    private var filterStore: RaceFilterStore { RaceFilterStore.shared }

    private var activeSection: ResultsFeedTab { store.activeSection }
    private var tabLayout: ResultsFeedTabLayout { store.tabLayout }
    private var cxModel: CxResultsFeedModel { store.cxModel }
    private var entries: [FeedEntry] { store.entries }
    /// Entradas de carretera que pasan los filtros de Hoy y Calendario.
    private var filteredEntries: [FeedEntry] { entries.filter { filterStore.road.matches($0.race) } }
    /// Días de ciclocross de la ventana con las pruebas que pasan los filtros.
    /// Días de ciclocross con las pruebas que pasan los filtros, toda la temporada.
    private var cxMatchingDays: [CxResultsFeedDay] {
        cxModel.days.compactMap { day in
            let entries = day.entries.filter { filterStore.cx.matches($0.race) }
            return entries.isEmpty ? nil : CxResultsFeedDay(date: day.date, entries: entries)
        }
    }
    /// Inicio de lo que se ve: la ventana o, si deja menos de 15 días, el día
    /// número 15 más reciente que pasa los filtros.
    private var cxStart: String {
        ResultsFeedLogic.startKey(dates: cxMatchingDays.map(\.date), fromKey: cxModel.windowStart)
    }
    private var filteredCxDays: [CxResultsFeedDay] {
        let start = cxStart
        return cxMatchingDays.filter { $0.date >= start }
    }
    /// Quedan días anteriores con pruebas que pasan los filtros.
    private var cxCanLoadMoreFiltered: Bool {
        let start = cxStart
        return cxMatchingDays.contains { $0.date < start }
    }

    var body: some View {
        VStack(spacing: 0) {
            sectionSelector
            Group {
                switch activeSection {
                case .cyclocross:
                    if let error = cxModel.error, !cxModel.hasLoaded {
                        ErrorView(message: error) {
                            Task { await cxModel.load() }
                        }
                    } else if !cxModel.hasLoaded {
                        LoadingView(branded: true, title: localeService.t("Ciclocross", "Cyclocross"))
                    } else {
                        cxList
                    }
                case .road:
                    if (store.isLoading && entries.isEmpty) || store.isFilling {
                        LoadingView(branded: true, title: localeService.t("Últimos resultados", "Latest results"))
                    } else if let error = store.error, entries.isEmpty {
                        ErrorView(message: error) {
                            Task { await store.load() }
                        }
                    } else {
                        feedList
                    }
                case .wins:
                    WinsRankingView(store: store) { stackNavigate?.push($0) }
                case .ranking:
                    if store.isRankingLoading && store.rankingRows.isEmpty {
                        LoadingView(branded: true, title: localeService.t("Ránking UCI", "UCI ranking"))
                    } else if let rankingError = store.rankingError, store.rankingRows.isEmpty {
                        ErrorView(message: rankingError) {
                            Task { await store.loadRanking() }
                        }
                    } else {
                        rankingList
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.background.ignoresSafeArea())
        // «Ránking» con el ránking UCI, que no es un resultado.
        .navigationTitle(activeSection == .ranking
            ? localeService.t("Ránking", "Ranking")
            : localeService.t("Resultados", "Results"))
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if #available(iOS 26, *) {
                CCToolbarItem(placement: .topBarLeading) {
                    CCHeaderMarkView()
                }
                .sharedBackgroundVisibility(.hidden)
            } else {
                CCToolbarItem(placement: .topBarLeading) {
                    CCHeaderMarkView()
                }
            }
            CCToolbarItem(placement: .topBarTrailing) {
                SearchButton()
            }
            if activeSection != .ranking {
                CCToolbarItem(placement: .topBarTrailing) {
                    filtersMenu
                }
            }
        }
        // Destinos por valor en la pila de Resultados (`resultsNavigationPath`),
        // evitando mezclar `navigationDestination(item:)` con `NavigationLink(value:)`
        // en pantallas hijas (que empujaban el torneo bajo la propia ficha CX).
        .navigationDestination(for: ResultsRoute.self) { route in
            ResultsView(raceId: route.raceId, initialStageNumber: route.stageNumber, initialStageSuffix: route.stageSuffix)
        }
        // Enlaces por valor de la ficha CX (rondas de la general, torneo).
        .navigationDestination(for: CxDestination.self) { destination in
            CxRaceDetailView(raceId: destination.raceId, anchor: destination.anchor, titleHint: destination.title)
        }
        .navigationDestination(for: CxTournamentDestination.self) { destination in
            CyclocrossView(
                tournament: destination.tournament,
                season: destination.season,
                initialSection: destination.initialSection,
                initialCategory: destination.initialCategory
            )
        }
        .alert(item: $rankingExplanation) { item in
            Alert(
                title: Text(item.title),
                message: Text(item.message),
                dismissButton: .default(Text(localeService.t("Cerrar", "Close")))
            )
        }
        .task { await store.load() }
        // Un filtro más estrecho puede dejar menos de 15 días: se amplía la ventana.
        .onChange(of: filterStore.road) { _, _ in
            Task { await store.fillMinDays() }
        }
        // Pestaña Ciclocross: la primera vez se carga; cada vez que vuelve a
        // aparecer (otra pestaña de la app, regreso de una ficha) o se
        // selecciona se recarga sin pantalla de carga, como el feed de
        // carretera con `.task { load() }`.
        .task(id: activeSection == .cyclocross) {
            guard activeSection == .cyclocross else { return }
            if cxModel.hasLoaded {
                await cxModel.refresh(forceRounds: false)
            } else {
                await cxModel.load()
            }
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            let layout = ResultsFeedTabs.layout()
            if layout != tabLayout {
                store.tabLayout = layout
                if !layout.tabs.contains(activeSection) { store.activeSection = layout.initial }
            }
            // Regreso a primer plano con esta pantalla visible: la sección
            // activa se actualiza, también en ciclocross.
            guard isVisible else { return }
            Task { await refreshActiveSection() }
        }
        // Victorias: cada vez que aparece o cambia de temporada, con lo ya
        // cargado a la vista.
        .task(id: activeSection == .wins ? store.winsSeason : nil) {
            if activeSection == .wins { await store.loadWins() }
        }
        // Latido de 60 s con la pestaña Ciclocross a la vista: solo descarga
        // los meses de la ventana mostrada, como el sondeo de 60 s de la web.
        .task(id: cxHeartbeatActive) {
            guard cxHeartbeatActive else { return }
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
                if cxModel.hasLoaded { await cxModel.refresh(forceRounds: false, windowOnly: true) }
            }
        }
        .onAppear {
            consumePendingSection()
            isVisible = true
            AnalyticsService.shared.logScreenView("results_feed")
            // Pestaña inicial en Ciclocross (modo ciclocross): mismo nombre
            // que Android.
            if activeSection == .cyclocross {
                AnalyticsService.shared.logScreenView("results_feed_cx")
            }
        }
        .onChange(of: pendingSection) { _, _ in
            consumePendingSection()
        }
        .onDisappear { isVisible = false }
    }

    private func consumePendingSection() {
        guard let request = pendingSection else { return }
        let layout = ResultsFeedTabs.layout()
        if layout != store.tabLayout { store.tabLayout = layout }
        if layout.tabs.contains(request.section) {
            store.activeSection = request.section
        }
        pendingSection = nil
    }

    /// Ciclocross seleccionado, pantalla visible y app en primer plano.
    private var cxHeartbeatActive: Bool {
        activeSection == .cyclocross && isVisible && scenePhase == .active
    }

    private func tabLabel(_ tab: ResultsFeedTab) -> String {
        switch tab {
        case .cyclocross:
            return localeService.t("Ciclocross", "Cyclocross")
        case .road:
            return tabLayout.includesCyclocross
                ? localeService.t("Carretera", "Road")
                : localeService.t("Resultados", "Results")
        case .wins:
            return localeService.t("Victorias", "Wins")
        case .ranking:
            return localeService.t("Ránking", "Ranking")
        }
    }

    /// Selector de vista: control segmentado nativo, como el de Fichajes. El
    /// título de la pantalla es el de navegación («Resultados», o «Ránking»
    /// con el ránking UCI).
    private var sectionSelector: some View {
        CCSegmentedControl(
            title: localeService.t("Vista de resultados", "Results view"),
            options: tabLayout.tabs.map { CCSegmentOption(value: $0, label: tabLabel($0)) },
            selection: Binding(
                get: { activeSection },
                set: { selectSection($0) }
            ),
            fillWidth: true,
            hapticOnChange: false
        )
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 12)
    }

    private func selectSection(_ section: ResultsFeedTab) {
        guard section != activeSection else { return }
        Haptics.play(.selection)
        store.activeSection = section
        if section == .cyclocross {
            AnalyticsService.shared.logScreenView("results_feed_cx")
        }
        if section == .wins {
            AnalyticsService.shared.logScreenView("season_wins")
        }
        if section == .ranking {
            AnalyticsService.shared.logScreenView("uci_team_ranking")
            if store.rankingRows.isEmpty {
                // Carga a la vista desde el primer fotograma, sin pasar por
                // «Ránking no disponible».
                store.isRankingLoading = true
                Task { await store.loadRanking() }
            }
        }
    }

    // MARK: - Filtros

    /// «Filtros» de la vista: los de Hoy y Calendario de su disciplina (en
    /// Victorias, solo el nivel), con el símbolo de Fichajes (relleno con algún
    /// filtro).
    @ViewBuilder private var filtersMenu: some View {
        if activeSection == .cyclocross {
            CxFiltersMenu { isActive in filtersSymbol(isActive) }
        } else {
            RoadFiltersMenu(levelsOnly: activeSection == .wins) { isActive in filtersSymbol(isActive) }
        }
    }

    private func filtersSymbol(_ isActive: Bool) -> some View {
        Image(ccSymbol: isActive ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle")
    }

    // MARK: - Lista

    /// Grupo de entradas de un mismo día (cabecera + filas).
    private struct FeedDayGroup: Identifiable {
        let date: String
        var entries: [FeedEntry]
        var id: String { date }
    }

    /// Entradas agrupadas por día (vienen ya ordenadas en cronología inversa).
    private var groupedByDay: [FeedDayGroup] {
        var out: [FeedDayGroup] = []
        for e in filteredEntries {
            if out.last?.date == e.date {
                out[out.count - 1].entries.append(e)
            } else {
                out.append(FeedDayGroup(date: e.date, entries: [e]))
            }
        }
        return out
    }

    private var feedList: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 8) {
                let columns = AdaptiveLayoutPolicy.feedColumns(
                    width: max(0, contentWidth - 32),
                    isRegular: horizontalSizeClass == .regular
                )
                if filteredEntries.isEmpty {
                    EmptyStateView(
                        icon: "trophy",
                        title: localeService.t("Sin resultados", "No results"),
                        subtitle: !entries.isEmpty && filterStore.road.isActive
                            ? localeService.t("No hay resultados con estos filtros en este periodo.", "No results with these filters in this period.")
                            : localeService.t("No hay resultados en este periodo.", "No results in this period.")
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, minHeight: 320)
                } else {
                    let groups = groupedByDay
                    ForEach(groups) { group in
                        // Cabecera de día: fecha larga en idioma de CONTENIDO.
                        Text(DateFormatting.formatDateLongContent(group.date))
                            .ccFont(.s12, weight: .semibold)
                            .foregroundStyle(AppTheme.textMuted)
                            .padding(.top, group.id == groups.first?.id ? 0 : 10)
                            .accessibilityAddTraits(.isHeader)
                        // Ninguna fila ocupa las dos columnas, como la web
                        // (`.feed-day>.feed-row { grid-column: auto }`).
                        let rows = AdaptiveLayoutPolicy.rows(group.entries, columns: columns)
                        ForEach(rows) { row in
                            if columns == 1 || row.spansAllColumns {
                                feedRow(row.items[0])
                            } else {
                                // Misma altura para las tarjetas de la fila: la
                                // fila toma el alto de la más alta.
                                HStack(alignment: .top, spacing: 8) {
                                    ForEach(row.items) { entry in
                                        feedRow(entry)
                                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                                    }
                                    if row.items.count < columns {
                                        Color.clear.frame(maxWidth: .infinity)
                                    }
                                }
                                .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                }

                if store.fromKey > ResultsFeedLogic.seasonStart {
                    loadMoreButton
                }
            }
            .padding(.horizontal)
            .padding(.vertical, 8)
        }
        .onGeometryChange(for: CGFloat.self) { geometry in
            geometry.size.width
        } action: { width in
            contentWidth = width
        }
        .refreshable { await store.load() }
    }

    private func feedRow(_ entry: FeedEntry) -> some View {
        FeedRowView(
            entry: entry,
            onTap: {
                Haptics.play(.navigation)
                let route = ResultsRoute(
                    raceId: entry.race.id,
                    stageNumber: entry.stageNumber,
                    stageSuffix: entry.stageSuffix.isEmpty ? nil : entry.stageSuffix
                )
                stackNavigate?.push(route)
            },
            onOpenTeams: { route in
                stackNavigate?.push(route)
            }
        )
    }

    // MARK: - Ciclocross

    private var cxList: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 8) {
                let columns = AdaptiveLayoutPolicy.feedColumns(
                    width: max(0, contentWidth - 32),
                    isRegular: horizontalSizeClass == .regular
                )
                let days = filteredCxDays
                if days.isEmpty {
                    EmptyStateView(
                        icon: "trophy",
                        title: localeService.t("Sin resultados", "No results"),
                        subtitle: !cxModel.days.isEmpty && filterStore.cx.isActive
                            ? localeService.t("No hay resultados con estos filtros en este periodo.", "No results with these filters in this period.")
                            : cxModel.days.isEmpty
                            ? localeService.t("No hay resultados de ciclocross en esta temporada", "No cyclocross results this season")
                            : localeService.t("No hay resultados de ciclocross en este periodo", "No cyclocross results in this period")
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, minHeight: 320)
                } else {
                    ForEach(days) { day in
                        Text(DateFormatting.formatDateLongContent(day.date))
                            .ccFont(.s12, weight: .semibold)
                            .foregroundStyle(AppTheme.textMuted)
                            .padding(.top, day.id == days.first?.id ? 0 : 10)
                            .accessibilityAddTraits(.isHeader)
                        // Tarjetas de altura propia: en dos columnas, cada
                        // una pasa a la columna más corta, sin huecos.
                        CxMasonryLayout(columns: columns, spacing: 8) {
                            ForEach(day.entries) { entry in
                                cxRow(entry)
                            }
                        }
                    }
                }
                // Como en carretera: 14 días de inicio y la opción de ampliar.
                if cxCanLoadMoreFiltered {
                    HStack {
                        Spacer()
                        Button {
                            Haptics.play(.primaryAction)
                            cxModel.loadMore(below: cxStart)
                        } label: {
                            Text(localeService.t("Cargar más resultados", "Load more results"))
                                .ccFont(.s14, weight: .semibold)
                                .foregroundStyle(AppTheme.textPrimary)
                                .padding(.horizontal, 16)
                                .frame(height: 36)
                                .background(AppTheme.cardBackground, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                                .overlay(
                                    RoundedRectangle(cornerRadius: AppTheme.Radius.control)
                                        .strokeBorder(AppTheme.border, lineWidth: 1)
                                )
                        }
                        .buttonStyle(.plain)
                        Spacer()
                    }
                    .padding(.vertical, 12)
                }
            }
            .padding(.horizontal)
            .padding(.vertical, 8)
        }
        .onGeometryChange(for: CGFloat.self) { geometry in
            geometry.size.width
        } action: { width in
            contentWidth = width
        }
        .refreshable { await cxModel.refresh() }
    }

    private func cxRow(_ entry: CxResultsFeedEntry) -> some View {
        CxFeedRowView(entry: entry, round: cxModel.rounds[entry.race.id]) {
            Haptics.play(.navigation)
            let destination = CxDestination(raceId: entry.race.id, anchor: entry.resultsAnchor, title: CyclocrossPresentation.name(entry.race))
            stackNavigate?.push(destination)
        }
    }

    // MARK: - Ránking UCI

    /// Lo que cambia entre el ránking anual y el del trienio: filas, panel
    /// explicativo y fecha.
    private struct RankingContent {
        let rows: [UciRankingDisplayRow]
        let keyTitle: String
        let keyItems: [UciRankingKeyItem]
        var keyNote: String?
        let updated: String?
    }

    private func rankingContent(isEnglish: Bool) -> RankingContent {
        let gender = store.rankingGender.rawValue
        switch store.rankingPeriod {
        case .annual:
            let ranking = UciTeamRankingLogic.decorate(store.rankingRows, gender: gender)
            let year = UciTeamRankingLogic.invitationYear(ranking)
            return RankingContent(
                rows: ranking.map { item in
                    UciRankingDisplayRow(
                        id: item.id, rank: item.row.rank, style: item.rankStyle,
                        countryCode: item.row.countryCode, name: item.row.displayName,
                        category: item.row.teamCategory ?? "",
                        points: UciTeamRankingLogic.formatPoints(item.row.points, isEnglish: isEnglish),
                        explanation: item.explanation(isEnglish: isEnglish)
                    )
                },
                keyTitle: isEnglish ? "Invitations \(year)" : "Invitaciones \(year)",
                keyItems: UciTeamRankingLogic.keyItems(ranking, isEnglish: isEnglish),
                updated: UciTeamRankingLogic.updatedText(
                    syncedAt: ranking.map(\.row.syncedAt), rankingDate: ranking.first?.row.rankingDate, isEnglish: isEnglish
                )
            )
        case .triennial:
            let ranking = store.triennialRows.filter { $0.gender == gender }.sorted { $0.rank < $1.rank }
            let key = ranking.first.map { UciTeamRankingLogic.licenceKey($0, isEnglish: isEnglish) }
            return RankingContent(
                rows: ranking.map { row in
                    UciRankingDisplayRow(
                        id: "triennial-" + row.id, rank: row.rank, style: row.meetsLicence ? .worldTour : nil,
                        countryCode: row.countryCode, name: row.displayName, category: row.teamCategory ?? "",
                        points: UciTeamRankingLogic.formatPoints(row.points, isEnglish: isEnglish),
                        isCut: row.rank == row.licencePlaces
                    )
                },
                keyTitle: key?.title ?? "",
                keyItems: key.map { [$0.item] } ?? [],
                keyNote: key?.note,
                updated: UciTeamRankingLogic.updatedText(
                    syncedAt: ranking.map(\.syncedAt), rankingDate: ranking.first?.rankingDate, isEnglish: isEnglish
                )
            )
        }
    }

    /// «Anual | Trienio» y género, en una fila si caben.
    private var rankingPickers: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { rankingPeriodPicker; RankingGenderPicker(gender: $store.rankingGender) }
            VStack(alignment: .leading, spacing: 8) { rankingPeriodPicker; RankingGenderPicker(gender: $store.rankingGender) }
        }
    }

    private var rankingPeriodPicker: some View {
        CCSegmentedControl(
            title: localeService.t("Periodo del ránking", "Ranking period"),
            options: [
                CCSegmentOption(value: UciRankingPeriod.annual, label: localeService.t("Anual", "Annual")),
                CCSegmentOption(value: UciRankingPeriod.triennial, label: localeService.t("Trienio", "Three-year")),
            ],
            selection: $store.rankingPeriod,
            fillWidth: false,
            fontScale: .s12,
            horizontalPadding: 8
        )
    }

    @ViewBuilder
    private func rankingUpdatedLabel(_ updated: String?) -> some View {
        if let updated {
            Text(updated)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .fixedSize()
        }
    }

    /// Ránking UCI por equipos con la presentación de las clasificaciones:
    /// periodo, género y fecha de actualización arriba, panel explicativo y
    /// tabla. En pantallas anchas el panel va a la izquierda.
    private var rankingList: some View {
        let isEnglish = LocaleService.shouldShowEnglishContent
        let content = rankingContent(isEnglish: isEnglish)
        let wide = AdaptiveLayoutPolicy.usesWideDetail(
            width: contentWidth,
            isRegular: horizontalSizeClass == .regular
        )
        return VStack(spacing: 0) {
            // La fecha, siempre en una línea, va al lado de los selectores si
            // cabe y, si no, debajo (como la web).
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) {
                    rankingPeriodPicker
                    RankingGenderPicker(gender: $store.rankingGender)
                    Spacer(minLength: 0)
                    rankingUpdatedLabel(content.updated)
                }
                VStack(alignment: .leading, spacing: 8) {
                    rankingPickers
                    rankingUpdatedLabel(content.updated)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 12)

            if content.rows.isEmpty {
                EmptyStateView(
                    icon: "list.number",
                    title: localeService.t("Ránking no disponible", "Ranking unavailable"),
                    subtitle: localeService.t(
                        "La UCI todavía no ha publicado esta clasificación.",
                        "The UCI has not published this ranking yet."
                    )
                )
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ScrollView {
                    Group {
                        if wide {
                            HStack(alignment: .top, spacing: 24) {
                                if !content.keyItems.isEmpty {
                                    UciRankingKeyPanel(title: content.keyTitle, items: content.keyItems, note: content.keyNote)
                                        .frame(width: 288)
                                }
                                rankingTable(content.rows)
                            }
                        } else {
                            VStack(spacing: 16) {
                                if !content.keyItems.isEmpty {
                                    UciRankingKeyPanel(title: content.keyTitle, items: content.keyItems, note: content.keyNote)
                                }
                                rankingTable(content.rows)
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 24)
                }
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { contentWidth = $0 }
                .refreshable { await store.loadRanking() }
            }
        }
    }

    private func rankingTable(_ rows: [UciRankingDisplayRow]) -> some View {
        ResultsTableSurface {
            UciRankingTableHeader()
            ResultsTableRule()
            ForEach(rows) { row in
                UciRankingRowView(row: row) {
                    Haptics.play(.selection)
                    rankingExplanation = UciRankingExplanationItem(id: row.id, title: row.name, message: row.explanation)
                }
                if row.isCut {
                    UciRankingKeyStyle.worldTour.foreground.frame(height: 2)
                } else if row.id != rows.last?.id {
                    ResultsTableRule()
                }
            }
        }
    }

    private var loadMoreButton: some View {
        HStack {
            Spacer()
            Button {
                Haptics.play(.primaryAction)
                Task { await store.loadMore() }
            } label: {
                Group {
                    if store.isLoadingMore {
                        ProgressView()
                    } else {
                        Text(localeService.t("Cargar más resultados", "Load more results"))
                            .ccFont(.s14, weight: .semibold)
                            .foregroundStyle(AppTheme.textPrimary)
                    }
                }
                .padding(.horizontal, 16)
                .frame(height: 36)
                .background(AppTheme.cardBackground, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                .overlay(
                    RoundedRectangle(cornerRadius: AppTheme.Radius.control)
                        .strokeBorder(AppTheme.border, lineWidth: 1)
                )
            }
            .accessibilityLabel(store.isLoadingMore
                ? localeService.t("Cargando más resultados", "Loading more results")
                : localeService.t("Cargar más resultados", "Load more results"))
            .buttonStyle(.plain)
            .disabled(store.isLoadingMore)
            Spacer()
        }
        .padding(.vertical, 12)
    }

    // MARK: - Carga

    /// Recarga la sección visible sin pantalla de carga.
    private func refreshActiveSection() async {
        switch activeSection {
        case .cyclocross:
            if cxModel.hasLoaded { await cxModel.refresh(forceRounds: false) }
        case .road:
            await store.load()
        case .wins:
            await store.loadWins()
        case .ranking:
            break
        }
    }
}

// MARK: - Componentes del ránking UCI

/// Colores de la etiqueta de puesto y de la explicación (`.uci-ranking-legend__item`).
private extension UciRankingKeyStyle {
    var foreground: Color {
        switch self {
        case .worldTour: return Color(light: "0842a0", dark: "aac7ff")
        case .orange: return AppTheme.orange
        case .green: return AppTheme.green
        case .excluded: return AppTheme.red
        }
    }

    var background: Color {
        switch self {
        case .worldTour: return Color(light: "d3e3fd", dark: "383e4b")
        case .orange: return AppTheme.orange.opacity(0.16)
        case .green: return AppTheme.green.opacity(0.16)
        case .excluded: return AppTheme.red.opacity(0.14)
        }
    }
}

/// Etiqueta de color de un nivel (puesto y panel explicativo), radio 4.
private struct UciRankingTag: View {
    let text: String
    let style: UciRankingKeyStyle?

    var body: some View {
        Text(text)
            .ccFont(.s12, weight: .semibold)
            .monospacedDigit()
            .foregroundStyle(style?.foreground ?? AppTheme.textMuted)
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(
                style?.background ?? Color.clear,
                in: RoundedRectangle(cornerRadius: AppTheme.Radius.control)
            )
    }
}

/// Masculino o femenino, en Victorias y en el ránking UCI.
struct RankingGenderPicker: View {
    @Binding var gender: UciRankingGender

    var body: some View {
        CCSegmentedControl(
            title: LocaleService.t("Género del ránking", "Ranking gender"),
            options: [
                CCSegmentOption(value: UciRankingGender.male, label: LocaleService.t("Masculino", "Men")),
                CCSegmentOption(value: UciRankingGender.female, label: LocaleService.t("Femenino", "Women")),
            ],
            selection: $gender,
            fillWidth: false,
            fontScale: .s12,
            horizontalPadding: 8
        )
    }
}

/// Panel «Invitaciones <año>» o «Licencias WorldTour»: cada etiqueta de puesto
/// con su explicación.
private struct UciRankingKeyPanel: View {
    let title: String
    let items: [UciRankingKeyItem]
    var note: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .ccFont(.s16, weight: .semibold)
                .accessibilityAddTraits(.isHeader)
            ForEach(items) { item in
                VStack(alignment: .leading, spacing: 4) {
                    UciRankingTag(text: item.label, style: item.style)
                    Text(item.text)
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)
            }
            if let note {
                Text(note)
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
    }
}

/// Columnas del ránking: puesto (caja común), bandera, equipo, categoría y puntos.
private enum UciRankingColumns {
    static let rank: CGFloat = 38
    static let flag: CGFloat = 20
    static let category: CGFloat = 40
    static let points: CGFloat = 64
}

private struct UciRankingTableHeader: View {
    var body: some View {
        HStack(spacing: ResultsTableMetrics.columnSpacing) {
            ResultsHeaderCell(text: "#").frame(width: UciRankingColumns.rank)
            Color.clear.frame(width: UciRankingColumns.flag, height: 1)
            ResultsHeaderCell(text: LocaleService.t("Equipo", "Team"))
                .frame(maxWidth: .infinity, alignment: .leading)
            ResultsHeaderCell(text: "Cat.").frame(width: UciRankingColumns.category)
            ResultsHeaderCell(text: LocaleService.t("Puntos", "Points"))
                .frame(width: UciRankingColumns.points, alignment: .trailing)
        }
        .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, ResultsTableMetrics.headerVerticalPadding)
        .accessibilityHidden(true)
    }
}

private struct UciRankingRowView: View {
    let row: UciRankingDisplayRow
    let onTap: () -> Void

    var body: some View {
        if row.explanation.isEmpty {
            rowContent
                .accessibilityElement(children: .combine)
        } else {
            Button(action: onTap) { rowContent }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
                .accessibilityHint(row.explanation)
        }
    }

    private var rowContent: some View {
            HStack(spacing: ResultsTableMetrics.columnSpacing) {
                // Todos los puestos comparten caja: las cifras quedan alineadas.
                UciRankingTag(text: "\(row.rank)", style: row.style)
                    .frame(minWidth: 30)
                    .frame(width: UciRankingColumns.rank)
                CountryFlag(countryCode: row.countryCode, width: 18)
                    .frame(width: UciRankingColumns.flag)
                Text(row.name)
                    .ccFont(.s14, weight: .medium)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text(row.category)
                    .ccFont(.s12, weight: .semibold)
                    .foregroundStyle(AppTheme.textMuted)
                    .frame(width: UciRankingColumns.category)
                Text(row.points)
                    .ccFont(.s14, weight: .semibold)
                    .monospacedDigit()
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                    .frame(width: UciRankingColumns.points, alignment: .trailing)
            }
            .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
            .padding(.vertical, ResultsTableMetrics.rowVerticalPadding)
            .frame(minHeight: 35)
            .contentShape(Rectangle())
    }
}

// MARK: - Mampostería del feed CX

/// Columnas independientes: cada tarjeta, en orden de lectura, va a la
/// columna más corta (a igualdad, la de la izquierda). Las tarjetas conservan
/// su altura propia y las columnas no dejan huecos verticales.
private struct CxMasonryLayout: Layout {
    var columns: Int
    var spacing: CGFloat

    private func arrange(width: CGFloat, subviews: Subviews) -> (frames: [CGRect], height: CGFloat) {
        let count = max(1, columns)
        let columnWidth = max(0, (width - spacing * CGFloat(count - 1)) / CGFloat(count))
        var heights = Array(repeating: CGFloat(0), count: count)
        var frames: [CGRect] = []
        for subview in subviews {
            let column = heights.indices.min { heights[$0] < heights[$1] } ?? 0
            let height = subview.sizeThatFits(ProposedViewSize(width: columnWidth, height: nil)).height
            frames.append(CGRect(x: CGFloat(column) * (columnWidth + spacing), y: heights[column], width: columnWidth, height: height))
            heights[column] += height + spacing
        }
        let tallest = heights.max() ?? 0
        return (frames, subviews.isEmpty ? 0 : max(0, tallest - spacing))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.replacingUnspecifiedDimensions().width
        return CGSize(width: width, height: arrange(width: width, subviews: subviews).height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let frames = arrange(width: bounds.width, subviews: subviews).frames
        for (subview, frame) in zip(subviews, frames) {
            subview.place(
                at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                proposal: ProposedViewSize(width: frame.width, height: frame.height)
            )
        }
    }
}

// MARK: - Fila del feed CX

/// Fila de una prueba CX con la presentación de la fila destacada del feed
/// de carretera: logo y bandera, nombre, torneo · manga · sede y, bajo el
/// separador, una línea por categoría con su ganador o ganadora.
private struct CxFeedRowView: View {
    let entry: CxResultsFeedEntry
    /// Manga n/total del torneo, con la regla de la tarjeta de Hoy de
    /// Ciclocross: se omite con un total de una sola prueba.
    var round: CxRound? = nil
    let onTap: () -> Void

    private var race: CxRace { entry.race }


    private var tournamentName: String? {
        race.tournament.map { LocaleService.t($0.name, $0.nameEn ?? $0.name) }
    }
    private var roundLabel: String? {
        guard let round, round.total > 1 else { return nil }
        return "\(round.n)/\(round.total)"
    }
    private var venueName: String? { CyclocrossPresentation.venueLabel(race) }
    /// Texto plano de la línea secundaria, para el audio de accesibilidad.
    private var subtitle: String {
        [tournamentName, roundLabel, venueName].compactMap { $0 }.joined(separator: ", ")
    }
    /// Línea secundaria: torneo en negrita y color principal, manga en negrita y
    /// gris (el color heredado) y sede normal.
    private var subtitleText: Text? {
        let separator = MetaSeparator.text
        var result: Text? = nil
        func append(_ part: Text) {
            result = result.map { $0 + separator + part } ?? part
        }
        if let tournamentName {
            append(Text(tournamentName).fontWeight(.bold).foregroundStyle(AppTheme.textPrimary))
        }
        if let roundLabel { append(Text(roundLabel).fontWeight(.bold)) }
        if let venueName { append(Text(venueName)) }
        return result
    }

    var body: some View {
        Button {
            onTap()
        } label: {
            CCCard {
                ZStack(alignment: .trailing) {
                    HStack(alignment: .top, spacing: 10) {
                        let logoUrl = CyclocrossPresentation.logo(race)
                        let flagSolo = race.raceClass == "CN" && (logoUrl?.isEmpty ?? true)
                        Group {
                            if flagSolo {
                                CountryFlag(countryCode: race.countryCode, width: 28, outlined: true)
                                    .accessibilityHidden(true)
                            } else {
                                RaceLogo(logoUrl, size: 36, placeholder: race.raceClass != "CN")
                            }
                        }
                        .frame(width: 36, height: 36)

                        VStack(alignment: .leading, spacing: 3) {
                            let badge = CyclocrossPresentation.raceClass(race.raceClass)
                            HStack(alignment: .center, spacing: 6) {
                                Text(CyclocrossPresentation.name(race))
                                    .ccFont(.s16, weight: .semibold)
                                    .lineLimit(1)
                                    .truncationMode(.tail)
                                if !flagSolo {
                                    CountryFlag(countryCode: race.countryCode, width: 16, outlined: true)
                                        .fixedSize()
                                        .accessibilityHidden(true)
                                }
                                if !badge.isEmpty {
                                    CategoryBadge(category: badge, height: 20)
                                        .fixedSize()
                                }
                            }

                            if let subtitleText {
                                subtitleText
                                    .ccFont(.s14)
                                    .lineLimit(1)
                                    .truncationMode(.tail)
                                    .foregroundStyle(AppTheme.textMuted)
                                    .monospacedDigit()
                            }

                            Divider().padding(.vertical, 2)
                            ForEach(entry.winners, id: \.category) { item in
                                HStack(alignment: .center, spacing: 8) {
                                    Text(item.category)
                                        .ccFont(.s12, weight: .semibold)
                                        .monospacedDigit()
                                        .foregroundStyle(AppTheme.textMuted)
                                        .frame(width: 26, alignment: .leading)
                                    HStack(alignment: .center, spacing: 6) {
                                        (Text(item.winner).fontWeight(.bold) + FeedTeamText.tie(item.tie))
                                            .ccFont(.s14)
                                            .foregroundStyle(AppTheme.textPrimary)
                                            .lineLimit(1)
                                            .truncationMode(.tail)
                                            .layoutPriority(1)
                                        if let team = item.team, !team.isEmpty {
                                            Rectangle()
                                                .fill(AppTheme.border)
                                                .frame(width: 1, height: 12)
                                                .accessibilityHidden(true)
                                            Text(team)
                                                .ccFont(.s14)
                                                .foregroundStyle(AppTheme.textMuted)
                                                .lineLimit(1)
                                                .truncationMode(.tail)
                                        }
                                    }
                                }
                            }
                        }

                        Spacer(minLength: 16)
                    }

                    RaceCardChevron()
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
            }
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibilityText)
        .accessibilityHint(LocaleService.t(
            "Muestra los resultados",
            "Shows results"
        ))
    }

    private var accessibilityText: String {
        var parts: [String] = [CyclocrossPresentation.name(race)]
        if !subtitle.isEmpty { parts.append(subtitle) }
        for item in entry.winners {
            let teamName = item.team.map { " (\($0))" } ?? ""
            let tie = item.tie.map { " (\(UciResultsLogic.tieFeedLabel($0, isEn: LocaleService.isEnglish)))" } ?? ""
            parts.append("\(CyclocrossPresentation.category(item.category)): \(item.winner)\(teamName)\(tie)")
        }
        return parts.joined(separator: ", ")
    }
}

// MARK: - Fila del feed

/// Una fila del feed, con el lenguaje visual de las cards de Hoy.
private struct FeedRowView: View {
    let entry: FeedEntry
    let onTap: () -> Void
    var onOpenTeams: ((TeamsRoute) -> Void)? = nil

    private var race: Race { entry.race }
    private var rd: RaceDay? { entry.rd }
    @Environment(\.accessibilityShowButtonShapes) private var showButtonShapes

    /// Etiqueta de etapa: prólogo/Etapa N; pruebas de un día SIN etiqueta.
    private var stageLabelText: String {
        if let sn = entry.stageNumber {
            return sn == 0
                ? LocaleService.t("Prólogo", "Prologue")
                : "\(LocaleService.t("Etapa", "Stage")) \(sn)\(entry.stageSuffix)"
        }
        return ""
    }

    /// Línea 2: número de etapa, tipo (solo contrarreloj, en texto de color),
    /// kilometraje y desnivel acumulado. (Las generales finales llevan solo su
    /// etiqueta; un día: sin etiqueta.)
    private var subtitleText: Text? {
        let separator = MetaSeparator.text
        var result: Text? = nil
        func append(_ part: Text) {
            result = result.map { $0 + separator + part } ?? part
        }
        if !stageLabelText.isEmpty {
            append(Text(stageLabelText).fontWeight(.semibold))
        }
        if let rd, rd.primaryType == "itt" || rd.primaryType == "ttt",
           let type = StageTypeText.text(
               primaryType: rd.primaryType,
               secondaryType: rd.primaryType == "itt" && ["chrono_climb", "summit_finish"].contains(rd.secondaryType ?? "") ? rd.secondaryType : nil,
               countryCode: rd.countryCode ?? race.countryCode, raceName: race.localizedName, highContrast: showButtonShapes) {
            append(type)
        }
        if let dist = rd?.distanceFormatted, !dist.isEmpty {
            append(Text(dist).fontWeight(.semibold))
        }
        if let elevation = rd?.elevationGainFormatted, !elevation.isEmpty {
            append(Text(elevation))
        }
        return result
    }

    var body: some View {
        CCCard {
                ZStack(alignment: .trailing) {
                    HStack(alignment: entry.isFeatured ? .top : .center, spacing: 10) {
                        let flagSolo = race.uciCategory == "CN" && (race.logoUrl?.isEmpty ?? true)
                        Group {
                            if flagSolo {
                                if !race.hideFlag || rd?.countryCode != nil {
                                    CountryFlag(countryCode: rd?.countryCode ?? race.countryCode, width: 28, outlined: true)
                                }
                            } else {
                                RaceLogo(race.logoUrl, size: 36, placeholder: race.uciCategory != "CN")
                            }
                        }
                        .frame(width: 36, height: 36)

                        VStack(alignment: .leading, spacing: 3) {
                            HStack(alignment: .center, spacing: 6) {
                                Text(race.localizedName)
                                    .ccFont(.s16, weight: .semibold)
                                    .lineLimit(1)
                                    .truncationMode(.tail)
                                if !flagSolo && (!race.hideFlag || rd?.countryCode != nil) {
                                    CountryFlag(countryCode: rd?.countryCode ?? race.countryCode, width: 16, outlined: true)
                                        .accessibilityHidden(true)
                                }
                                if RaceLogic.shouldShowFemaleIndicator(race) {
                                    FemaleBadge()
                                }
                            }

                            if entry.isGcFinal {
                                Text(LocaleService.t("General final", "Final GC"))
                                    .ccFont(.s12, weight: .semibold)
                                    .foregroundStyle(AppTheme.textMuted)
                            } else {
                                if let subtitle = subtitleText {
                                    subtitle
                                        .ccFont(.s14)
                                        .foregroundStyle(AppTheme.textMuted)
                                        .lineLimit(1)
                                        .truncationMode(.tail)
                                }
                            }

                            if entry.kind == .inhouse, !entry.winner.isEmpty {
                                HStack(alignment: .center, spacing: 4) {
                                    Image(ccSymbol: "trophy")
                                        .font(.cc(.caption2))
                                        .foregroundStyle(AppTheme.textMuted)
                                        .accessibilityHidden(true)
                                    // Ganador y equipo separados por filete vertical fino (`.feed-row__team` web y CX).
                                    HStack(alignment: .center, spacing: 6) {
                                        (Text(entry.winner).fontWeight(.bold) + FeedTeamText.tie(entry.winnerTie))
                                            .ccFont(.s14)
                                            .foregroundStyle(AppTheme.textPrimary)
                                            .lineLimit(1)
                                            .truncationMode(.tail)
                                            .layoutPriority(1)
                                        if let team = entry.winnerTeam, !team.isEmpty {
                                            Rectangle()
                                                .fill(AppTheme.border)
                                                .frame(width: 1, height: 12)
                                                .accessibilityHidden(true)
                                            Text(team)
                                                .ccFont(.s14)
                                                .foregroundStyle(AppTheme.textMuted)
                                                .lineLimit(1)
                                                .truncationMode(.tail)
                                        }
                                    }
                                }
                            }

                            if entry.isFeatured, !entry.complementary.isEmpty {
                                Divider().padding(.vertical, 2)
                                ForEach(entry.complementary) { item in
                                    HStack(spacing: 6) {
                                        if let hex = item.colorHex {
                                            // Contorno interior tenue, como `.feed-row__leader-dot`:
                                            // un maillot blanco o muy oscuro no desaparece sobre la tarjeta.
                                            Circle().fill(Color(hex: hex))
                                                .overlay(Circle().strokeBorder(Color.primary.opacity(0.3), lineWidth: 1))
                                                .frame(width: 7, height: 7)
                                        }
                                        Text(item.localizedLabel)
                                            .ccFont(.s12, weight: .semibold)
                                            .foregroundStyle(AppTheme.textMuted)
                                        if !item.leaders.isEmpty {
                                            FeedTeamText.leaders(item.leaders)
                                                .ccFont(.s12)
                                                .lineLimit(1)
                                                .truncationMode(.tail)
                                        } else if !item.winner.isEmpty {
                                            Text(item.winner).ccFont(.s12).lineLimit(1)
                                        }
                                    }
                                }
                            }
                        }

                        Spacer(minLength: 16)
                    }

                    RaceCardChevron()
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                // En dos columnas, las tarjetas de una fila igualan su alto.
                .frame(maxHeight: .infinity)
        }
        .contentShape(Rectangle())
        .onTapGesture {
            onTap()
        }
        .onAppear {
            if entry.isFeatured && !entry.complementary.isEmpty {
                TeamsStore.shared.ensureLoaded()
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
        .accessibilityLabel(accessibilityText)
        .accessibilityHint(LocaleService.t(
            "Muestra las clasificaciones",
            "Shows classifications"
        ))
        .accessibilityIdentifier(AccessibilityID.feedCard(entry.id))
    }

    private var accessibilityText: String {
        var parts: [String] = [race.localizedName]
        if entry.isGcFinal {
            parts.append(LocaleService.t("General final", "Final GC"))
        } else if !stageLabelText.isEmpty {
            parts.append(stageLabelText)
        }
        if !entry.winner.isEmpty {
            let team = entry.winnerTeam.map { " (\($0))" } ?? ""
            let tie = entry.winnerTie.map { " (\(UciResultsLogic.tieFeedLabel($0, isEn: LocaleService.isEnglish)))" } ?? ""
            parts.append("\(LocaleService.t("Ganador", "Winner")): \(entry.winner)\(team)\(tie)")
        }
        return parts.joined(separator: ", ")
    }
}

/// Ganador o líder del feed con su equipo detrás sin paréntesis, separado por
/// filete vertical fino: espejo de `.feed-row__winner` y `.feed-row__team` web.
enum FeedTeamText {
    /// Nombre en negrita (`bold`) o normal, y el equipo detrás sin paréntesis con filete vertical fino.
    static func line(_ name: String, team: String?, bold: Bool = true) -> Text {
        let nameText = Text(name).fontWeight(bold ? .bold : .regular)
        guard let team, !team.isEmpty else { return nameText }
        return nameText
            + MetaSeparator.text
            + Text(team).fontWeight(.regular).foregroundStyle(AppTheme.textMuted)
    }

    /// Rótulo gris del empate en la primera plaza, tras el nombre; vacío sin empate.
    static func tie(_ kind: String?) -> Text {
        guard let kind else { return Text("") }
        return Text(" " + UciResultsLogic.tieFeedLabel(kind, isEn: LocaleService.isEnglish))
            .fontWeight(.regular).foregroundStyle(AppTheme.textMuted)
    }

    /// Líderes de una clasificación, separados por « / ».
    static func leaders(_ items: [FeedWinnerName]) -> Text {
        var out: Text? = nil
        for item in items {
            let part = line(item.name, team: item.team, bold: false)
            out = out.map { $0 + Text(" / ") + part } ?? part
        }
        return out ?? Text("")
    }

    /// Líderes con enlaces discretos (sin subrayado ni color de enlace) cuando
    /// el corredor o el equipo tienen ficha.
    static func leadersText(_ items: [FeedWinnerName], directory: TeamsDirectory?) -> Text {
        var result = AttributedString()
        for (index, item) in items.enumerated() {
            if index > 0 {
                var sep = AttributedString(" / ")
                sep.foregroundColor = AppTheme.textPrimary
                result.append(sep)
            }
            var namePart = AttributedString(item.name)
            namePart.foregroundColor = AppTheme.textPrimary
            if let riderId = item.riderId, directory?.hasRider(riderId) == true {
                namePart.link = ResultsFeedLogic.inlineTeamsURL(.rider(riderId))
            } else if item.riderId == nil, (item.team ?? "").isEmpty,
                      let teamId = item.teamId, directory?.hasTeam(teamId) == true {
                namePart.link = ResultsFeedLogic.inlineTeamsURL(.team(teamId))
            }
            result.append(namePart)
            if let team = item.team, !team.isEmpty {
                var open = AttributedString(" (")
                open.foregroundColor = AppTheme.textMuted
                var teamPart = AttributedString(team)
                teamPart.foregroundColor = AppTheme.textMuted
                if let teamId = item.teamId, directory?.hasTeam(teamId) == true {
                    teamPart.link = ResultsFeedLogic.inlineTeamsURL(.team(teamId))
                }
                var close = AttributedString(")")
                close.foregroundColor = AppTheme.textMuted
                result.append(open)
                result.append(teamPart)
                result.append(close)
            }
        }
        return Text(result)
    }
}

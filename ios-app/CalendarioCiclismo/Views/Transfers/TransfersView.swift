import SwiftUI

/// Push por valor al detalle de equipo del mercado (regla iOS: navegación por
/// valor, nunca por destino — no corrompe el NavigationStack).
struct TransfersTeamRoute: Hashable, Identifiable {
    let teamId: String
    var id: String { teamId }
}

private enum TransfersFeed { case signings, renewals }

/// Elemento de la columna lateral de `TransfersSplitView`.
enum TransfersSidebarItem: Hashable {
    case market
    case team(String)
}

/// Fichajes en iPad (ancho regular): en la columna lateral, «Movimientos» y
/// los equipos por división; en el detalle, los paneles de Fichajes y
/// Renovaciones o la página del equipo elegido. En ancho compacto la pestaña
/// usa `TransfersView` en una pila, como en el iPhone.
struct TransfersSplitView: View {
    @Binding var deepLinkedTeamId: String?
    @State private var data: TransfersLogic.MarketData?
    @State private var loadFailed = false
    @State private var selection: TransfersSidebarItem? = .market
    @State private var columnVisibility = NavigationSplitViewVisibility.all
    @State private var windowWidth: CGFloat = 0
    @State private var localeService = LocaleService.shared

    private var title: String {
        localeService.t(
            "Mercado de Fichajes \(String(TransfersLogic.marketSeason))",
            "\(String(TransfersLogic.marketSeason)) Transfer Market"
        )
    }

    var body: some View {
        NavigationSplitView(columnVisibility: $columnVisibility) {
            sidebar
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .navigationSplitViewColumnWidth(min: 280, ideal: 320, max: 380)
        } detail: {
            NavigationStack {
                switch selection {
                case .team(let teamId):
                    TransfersTeamView(teamId: teamId, preloadedMarket: data)
                default:
                    TransfersView(
                        deepLinkedTeamId: .constant(nil),
                        inSplitDetail: true,
                        onOpenTeam: { selection = .team($0) }
                    )
                }
            }
            // Cada selección parte de una pila nueva.
            .id(selection)
        }
        .navigationSplitViewStyle(.balanced)
        .task { await load() }
        .onAppear(perform: openDeepLinkedTeamIfNeeded)
        .onChange(of: deepLinkedTeamId) { _, _ in openDeepLinkedTeamIfNeeded() }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { windowWidth = $0 }
        .onChange(of: selection) { _, _ in
            Haptics.play(.selection)
            if AdaptiveLayoutPolicy.collapsesSidebarOnSelection(windowWidth: windowWidth) {
                withAnimation { columnVisibility = .detailOnly }
            }
        }
    }

    @ViewBuilder private var sidebar: some View {
        if let data {
            List(selection: $selection) {
                Label {
                    Text(localeService.t("Movimientos", "Moves"))
                        .foregroundStyle(sidebarText(selected: selection == .market))
                } icon: {
                    Image(systemName: "arrow.left.arrow.right")
                        .foregroundStyle(selection == .market ? AppTheme.onAccent : AppTheme.accent)
                }
                .tag(TransfersSidebarItem.market)
                .listRowBackground(sidebarRowBackground(selected: selection == .market))
                ForEach(TransfersLogic.divisions, id: \.self) { division in
                    let teams = TransfersLogic.divisionTeams(data.seasons, division: division)
                    if !teams.isEmpty {
                        Section(division) {
                            ForEach(teams, id: \.teamId) { season in
                                teamRow(season)
                                    .tag(TransfersSidebarItem.team(season.teamId))
                                    .listRowBackground(sidebarRowBackground(selected: selection == .team(season.teamId)))
                            }
                        }
                    }
                }
            }
            .listStyle(.sidebar)
            // Separación de 16 pt entre la barra y «Movimientos»: sin ella la
            // primera fila queda pegada al filete de la barra de navegación.
            // Se desplaza con el contenido.
            .contentMargins(.top, 16, for: .scrollContent)
            // Fondo de la app, como la columna lateral de Resultados.
            .scrollContentBackground(.hidden)
            .background(AppTheme.background.ignoresSafeArea())
        } else if loadFailed {
            ContentUnavailableView {
                Label(localeService.t("No se pudo cargar el mercado", "Could not load the market"), systemImage: "wifi.slash")
            } actions: {
                Button(localeService.t("Reintentar", "Retry")) { Task { await load() } }
                    .buttonStyle(.bordered)
            }
        } else {
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    /// Fila de equipo: nombre completo, que pasa a otra línea entre palabras.
    private func teamRow(_ season: TeamSeason) -> some View {
        HStack(spacing: 8) {
            Text(season.name ?? "")
                .ccFont(.s14, weight: .medium)
                .foregroundStyle(sidebarText(selected: selection == .team(season.teamId)))
                .fixedSize(horizontal: false, vertical: true)
            if season.continuityDoubt == true {
                Spacer(minLength: 4)
                DoubtBadge(text: localeService.t("En duda", "TBC"))
            }
        }
    }

    /// El sistema rellena la fila elegida con el acento (lima en oscuro) cuando
    /// la columna tiene el foco, o de gris cuando no, y le pone el texto en
    /// blanco, que no se lee sobre el lima. La fila elegida lleva siempre el
    /// relleno de acento con el texto sobre acento: oscuro sobre lima, blanco
    /// sobre el azul de claro.
    private func sidebarText(selected: Bool) -> Color {
        selected ? AppTheme.onAccent : .primary
    }

    @ViewBuilder private func sidebarRowBackground(selected: Bool) -> some View {
        if selected {
            Capsule(style: .continuous)
                .fill(AppTheme.accent)
                .padding(.horizontal, 10)
                .padding(.vertical, 2)
        } else {
            Color.clear
        }
    }

    private func load() async {
        loadFailed = false
        do {
            data = try await SupabaseService.shared.loadTransfersMarket(season: TransfersLogic.marketSeason)
        } catch {
            if data == nil { loadFailed = true }
        }
    }

    private func openDeepLinkedTeamIfNeeded() {
        guard let teamId = deepLinkedTeamId else { return }
        deepLinkedTeamId = nil
        selection = .team(teamId)
    }
}

/// Filtro de las pulsaciones que abren un equipo del Mercado. Al bloquear la
/// pantalla con un dedo sobre la lista, iOS puede completar la pulsación de la
/// fila en vez de cancelarla, y al desbloquear aparecía un equipo abierto. La
/// acción se aplica tras un instante y solo si la app sigue activa y no acaba
/// de volver a primer plano.
@MainActor
enum ForegroundTap {
    private static let activationGrace: TimeInterval = 0.5
    private static var activatedAt = Date.distantPast

    static func sceneBecameActive() {
        activatedAt = Date()
    }

    static func perform(_ action: @escaping @MainActor @Sendable () -> Void) {
        guard isAccepting else { return }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(80))
            guard isAccepting else { return }
            action()
        }
    }

    private static var isAccepting: Bool {
        UIApplication.shared.applicationState == .active
            && Date().timeIntervalSince(activatedAt) > activationGrace
    }
}

/// Pestaña "Fichajes" (apps 4.0) — mercado de la temporada 2027, espejo de
/// /fichajes/ web (`js/fichajes.js`) y de `TransfersScreen` (Android): paneles
/// de Fichajes y Renovaciones confirmados + botones de división (WT·PT·WWT·PRW)
/// + parrilla de equipos 2027 con el cuadrado de colores de Resultados. Tocar
/// un equipo abre `TransfersTeamView` (continúan / llegan / se marchan).
///
/// En teléfono se ve un panel, elegido con los botones, con el corte corto del
/// feed; en pantallas anchas los dos paneles van en paralelo, con título y
/// lista de altura fija desplazable (corte largo).
///
/// Solo-online (sin caché), como resultados/inscritos. La lógica pura vive en
/// `TransfersLogic` (testeada); aquí solo carga + render.
struct TransfersView: View {
    @Binding var deepLinkedTeamId: String?
    /// En la columna de detalle de `TransfersSplitView`: sin rejilla de
    /// equipos ni marca (los lleva la columna lateral), y el equipo se abre
    /// en el detalle mediante `onOpenTeam`.
    var inSplitDetail = false
    var onOpenTeam: ((String) -> Void)? = nil
    @State private var data: TransfersLogic.MarketData?
    @State private var isLoading = true
    @State private var error: String?
    @State private var activeDivision = TransfersLogic.divisions[0]
    @State private var activeFeed = TransfersFeed.signings
    /// Filtros de Fichajes y Renovaciones (categoría y división), recordados.
    @State private var filters = TransfersLogic.FeedFilters.load()
    @State private var teamRoute: TransfersTeamRoute?
    @State private var localeService = LocaleService.shared
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @State private var contentWidth: CGFloat = 0

    /// Altura fija de la lista de cada panel en pantallas anchas (22rem web).
    private static let feedHeight: CGFloat = 352

    private var title: String {
        localeService.t(
            "Mercado de Fichajes \(String(TransfersLogic.marketSeason))",
            "\(String(TransfersLogic.marketSeason)) Transfer Market"
        )
    }

    var body: some View {
        LoadingGate(isLoading: isLoading && data == nil, title: title) {
            if let error, data == nil {
                ErrorView(message: error) {
                    Task { await load() }
                }
            } else if let data {
                marketList(data)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(inSplitDetail ? localeService.t("Movimientos", "Moves") : title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if !inSplitDetail {
                if #available(iOS 26, *) {
                    ToolbarItem(placement: .topBarLeading) {
                        CCHeaderMarkView()
                    }
                    .sharedBackgroundVisibility(.hidden)
                } else {
                    ToolbarItem(placement: .topBarLeading) {
                        CCHeaderMarkView()
                    }
                }
            }
            // Filtros de Fichajes y Renovaciones: menú nativo de la barra.
            if data != nil {
                ToolbarItem(placement: .topBarTrailing) {
                    TransfersFiltersMenu(filters: $filters)
                }
            }
        }
        .navigationDestination(item: $teamRoute) { route in
            TransfersTeamView(teamId: route.teamId, preloadedMarket: data)
        }
        .task { await load() }
        .onChange(of: filters) { _, newValue in newValue.save() }
        .onAppear { openDeepLinkedTeamIfNeeded() }
        .onChange(of: deepLinkedTeamId) { _, _ in openDeepLinkedTeamIfNeeded() }
        .onAppear {
            AnalyticsService.shared.logScreenView("transfers")
        }
    }

    private func openDeepLinkedTeamIfNeeded() {
        guard let teamId = deepLinkedTeamId else { return }
        deepLinkedTeamId = nil
        teamRoute = TransfersTeamRoute(teamId: teamId)
    }

    private func openTeam(_ teamId: String) {
        ForegroundTap.perform {
            Haptics.play(.navigation)
            if let onOpenTeam {
                onOpenTeam(teamId)
            } else {
                teamRoute = TransfersTeamRoute(teamId: teamId)
            }
        }
    }

    private func load() async {
        if data == nil { isLoading = true }
        do {
            data = try await SupabaseService.shared.loadTransfersMarket(season: TransfersLogic.marketSeason)
            error = nil
        } catch {
            if data == nil {
                self.error = localeService.t(
                    "No se pudo cargar el mercado de fichajes.",
                    "Could not load the transfer market."
                )
            }
        }
        isLoading = false
    }

    /// Pone al día solo Fichajes o solo Renovaciones (pull-to-refresh arriba
    /// de su lista, en pantallas anchas). El otro panel no cambia.
    private func refreshFeed(renewals: Bool) async {
        guard let current = data else { return await load() }
        do {
            let fresh = try await SupabaseService.shared.loadTransfersMarket(season: TransfersLogic.marketSeason)
            data = current.replacingFeed(renewals: renewals, with: fresh)
        } catch {
            // Se conserva lo que ya se ve, como en la recarga completa.
        }
    }

    // MARK: - Lista principal

    private func marketList(_ data: TransfersLogic.MarketData) -> some View {
        // Paneles en paralelo con ancho regular y sitio para dos columnas
        // (sin medir aún, basta la size class).
        let wide = horizontalSizeClass == .regular
            && (contentWidth == 0 || contentWidth >= AdaptiveLayoutPolicy.twoColumnThreshold)
        let categoryByTeamId = Dictionary(uniqueKeysWithValues: data.seasons.compactMap { season in
            season.category.map { (season.teamId, $0) }
        })
        // Listas de altura fija con desplazamiento propio en todos los
        // tamaños: admiten el historial largo.
        func cut(_ feed: [RiderTransfer]) -> [RiderTransfer] {
            TransfersLogic.limitedFeed(
                feed,
                maxDays: TransfersLogic.feedScrollMaxDays,
                maxItems: TransfersLogic.feedScrollMaxItems
            )
        }
        let signingsFeed = cut(TransfersLogic.confirmedFeed(
            data.transfers, categoryByTeamId: categoryByTeamId, teamNameById: data.teamNameById,
            filters: filters
        ))
        let renewalsFeed = cut(TransfersLogic.renewalFeed(
            data.transfers, categoryByTeamId: categoryByTeamId, teamNameById: data.teamNameById,
            filters: filters
        ))
        let teams = TransfersLogic.divisionTeams(data.seasons, division: activeDivision)
        let signingsTitle = localeService.t("Fichajes", "Signings")
        let renewalsTitle = localeService.t("Renovaciones", "Renewals")

        // Columna de detalle de la vista dividida: sin rejilla de equipos, los
        // paneles llegan hasta el borde inferior, bajo la barra de pestañas,
        // y su lista reserva el alto de la barra para la última fila.
        if inSplitDetail {
            return AnyView(GeometryReader { proxy in
                let bottomInset = proxy.safeAreaInsets.bottom
                // Un desplazamiento del alto de la columna: no mueve nada, pero
                // un tirón fuera de las listas actualiza las dos.
                ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if filters.isActive {
                        TransfersActiveFilters(filters: $filters)
                            .padding(.bottom, 8)
                    }
                    if wide {
                        HStack(alignment: .top, spacing: 24) {
                            feedPanel(title: signingsTitle, feed: signingsFeed, data: data, bottomInset: bottomInset) {
                                await refreshFeed(renewals: false)
                            }
                            feedPanel(title: renewalsTitle, feed: renewalsFeed, data: data, bottomInset: bottomInset) {
                                await refreshFeed(renewals: true)
                            }
                        }
                    } else {
                        Picker(localeService.t("Movimientos", "Moves"), selection: $activeFeed) {
                            Text(signingsTitle).tag(TransfersFeed.signings)
                            Text(renewalsTitle).tag(TransfersFeed.renewals)
                        }
                        .pickerStyle(.segmented)
                        .padding(.bottom, 12)
                        feedPanel(
                            title: nil,
                            feed: activeFeed == .signings ? signingsFeed : renewalsFeed,
                            data: data,
                            bottomInset: bottomInset,
                            refresh: { await load() }
                        )
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 12)
                .padding(.bottom, 12)
                .frame(maxWidth: .infinity, alignment: .top)
                .frame(height: proxy.size.height + bottomInset, alignment: .top)
                }
                .scrollBounceBehavior(.always, axes: .vertical)
                .refreshable { await load() }
                .ignoresSafeArea(.container, edges: .bottom)
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { contentWidth = $0 }
            .background(AppTheme.background)
            .onChange(of: activeFeed) { _, _ in Haptics.play(.selection) }
            .onChange(of: filters) { _, _ in Haptics.play(.selection) })
        }

        // Un único scroll permite que el feed crezca y todos los equipos sigan accesibles.
        return AnyView(ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                // ── Filtros activos (se eligen en el menú de la barra) ──
                if filters.isActive {
                    TransfersActiveFilters(filters: $filters)
                        .padding(.bottom, 8)
                }
                // ── Fichajes y Renovaciones ────────────────────────
                if wide {
                    HStack(alignment: .top, spacing: 24) {
                        feedPanel(title: signingsTitle, feed: signingsFeed, data: data) {
                            await refreshFeed(renewals: false)
                        }
                        feedPanel(title: renewalsTitle, feed: renewalsFeed, data: data) {
                            await refreshFeed(renewals: true)
                        }
                    }
                } else {
                    Picker(localeService.t("Movimientos", "Moves"), selection: $activeFeed) {
                        Text(signingsTitle).tag(TransfersFeed.signings)
                        Text(renewalsTitle).tag(TransfersFeed.renewals)
                    }
                    .pickerStyle(.segmented)
                    .padding(.bottom, 12)
                    feedPanel(
                        title: nil,
                        feed: activeFeed == .signings ? signingsFeed : renewalsFeed,
                        data: data,
                        refresh: { await load() }
                    )
                }

                // ── Divisiones + equipos ───────────────────────────
                if !inSplitDetail {
                sectionTitle(localeService.t(
                    "Equipos \(String(TransfersLogic.marketSeason))",
                    "\(String(TransfersLogic.marketSeason)) Teams"
                ))
                Picker(localeService.t("División", "Division"), selection: $activeDivision) {
                    ForEach(TransfersLogic.divisions, id: \.self) { division in
                        Text(division).tag(division)
                    }
                }
                .pickerStyle(.segmented)
                .padding(.bottom, 12)
                if teams.isEmpty {
                    emptyText(localeService.t("Sin equipos en esta división.", "No teams in this division."))
                } else {
                    // En ancho regular, tarjetas de al menos 200 pt: el nombre
                    // completo cabe en dos líneas sin partir palabras.
                    LazyVGrid(
                        columns: [GridItem(.adaptive(minimum: wide ? 200 : 150, maximum: 300), spacing: 10)],
                        spacing: 10
                    ) {
                        ForEach(teams, id: \.teamId) { season in
                            teamTile(season, prev: data.prevSeasonsByTeamId)
                        }
                    }
                }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .padding(.bottom, 24)
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { contentWidth = $0 }
        .background(AppTheme.background)
        .refreshable { await load() }
        .onChange(of: activeFeed) { _, _ in Haptics.play(.selection) }
        .onChange(of: filters) { _, _ in Haptics.play(.selection) }
        .onChange(of: activeDivision) { _, _ in Haptics.play(.selection) })
    }

    /// Panel de Fichajes o Renovaciones: superficie de tarjeta con filas
    /// separadas por filete y lista de altura fija con desplazamiento propio.
    /// En pantallas anchas lleva título.
    /// `bottomInset` (solo en la columna de detalle): el panel ocupa el alto
    /// disponible y la lista reserva ese margen al final. `refresh`: acción del
    /// tirón arriba de la lista.
    private func feedPanel(
        title: String?,
        feed: [RiderTransfer],
        data: TransfersLogic.MarketData,
        bottomInset: CGFloat? = nil,
        refresh: @escaping () async -> Void
    ) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if let title {
                Text(title)
                    .ccFont(.s16, weight: .semibold)
                    .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                    .padding(.horizontal, 12)
                    .accessibilityAddTraits(.isHeader)
                Divider()
            }
            ScrollView {
                feedRows(feed, data: data)
            }
            .contentMargins(.bottom, bottomInset ?? 0, for: .scrollContent)
            // Tirón arriba de la lista: actualiza solo este panel en pantallas
            // anchas y todo en una columna.
            .refreshable { await refresh() }
            .frame(height: bottomInset == nil ? Self.feedHeight : nil)
            .frame(maxHeight: bottomInset == nil ? nil : .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: bottomInset == nil ? nil : .infinity, alignment: .topLeading)
        .ccCardSurface()
    }

    @ViewBuilder
    private func feedRows(_ feed: [RiderTransfer], data: TransfersLogic.MarketData) -> some View {
        if feed.isEmpty {
            emptyText(localeService.t("Todavía no hay movimientos confirmados.", "No confirmed moves yet."))
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            LazyVStack(alignment: .leading, spacing: 0) {
                ForEach(TransfersLogic.groupByDay(feed), id: \.day) { group in
                    Text(DateFormatting.formatDateWeekdayNoYear(group.day))
                        .ccFont(.s13, weight: .semibold)
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 12)
                        .padding(.top, 10)
                        .padding(.bottom, 4)
                    ForEach(group.moves) { move in
                        TransferFeedRowView(transfer: move, data: data) { teamId in
                            openTeam(teamId)
                        }
                        Divider()
                    }
                }
            }
        }
    }

    private func sectionTitle(_ text: String) -> some View {
        Text(text)
            .ccFont(.s16, weight: .semibold)
            .foregroundStyle(.primary)
            .padding(.top, 28)
            .padding(.bottom, 10)
            .accessibilityAddTraits(.isHeader)
    }

    private func emptyText(_ text: String) -> some View {
        Text(text)
            .ccFont(.s14)
            .foregroundStyle(.secondary)
            .padding(.vertical, 4)
    }

    /// Tarjeta de equipo con los colores de cabecera del equipo (los del
    /// mercado si están publicados; si no, los de la temporada anterior) y, sin
    /// ellos, la superficie neutra.
    private func teamTile(_ season: TeamSeason, prev: [String: TeamSeason]) -> some View {
        let colors = TeamHeaderPalette.market(season, prev: prev)
        return Button {
            openTeam(season.teamId)
        } label: {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 4) {
                    // Nombre completo, sin truncar: pasa a otra línea entre
                    // palabras.
                    Text(season.name ?? "")
                        .ccFont(.s14, weight: .semibold)
                        .foregroundStyle(colors?.text ?? .primary)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                    if season.continuityDoubt == true {
                        DoubtBadge(text: localeService.t("En duda", "TBC"))
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .font(.caption)
                    .foregroundStyle(colors.map { AnyShapeStyle($0.text.opacity(0.75)) } ?? AnyShapeStyle(.tertiary))
                    .accessibilityHidden(true)
            }
            .frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .ccCardSurface(fill: colors?.background ?? AppTheme.cardBackground)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

extension TeamHeaderPalette {
    /// Fondo y texto de la tarjeta y de la cabecera de un equipo del mercado:
    /// los colores de cabecera de `TransfersLogic.badgeSeason`, con texto de
    /// contraste 4,5:1 (`teamColorStyle` en `js/fichajes-html.js`); nil →
    /// superficie neutra.
    static func market(_ season: TeamSeason, prev: [String: TeamSeason]) -> (background: Color, text: Color)? {
        // Los colores del Figma mandan si el equipo tiene entrada.
        if let figma = TransfersLogic.figmaTeamColors[season.teamId] {
            return (Color(hex: figma.background), Color(hex: figma.text))
        }
        let source = TransfersLogic.badgeSeason(for: season, prev: prev)
        return colors(background: source?.headerBg, text: source?.headerText)
    }
}

/// Tres franjas de color de un equipo del Figma, del tamaño de `TeamColorBands`.
struct FigmaTeamStripes: View {
    let hexes: [String]
    var width: CGFloat = 14
    var height: CGFloat = 15

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(hexes.enumerated()), id: \.offset) { _, hex in
                Color(hex: hex)
            }
        }
        .frame(width: width, height: height)
        .overlay {
            Rectangle()
                .strokeBorder(AppTheme.borderLight, lineWidth: 1)
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Filtros

/// Opciones de los filtros de Fichajes y Renovaciones, con los textos de la
/// web (`FILTER_GROUPS` de `js/fichajes-html.js`).
enum TransfersFilterOptions {
    static var genders: [(value: String, label: String)] {
        [("male", LocaleService.t("Masculino", "Men")), ("female", LocaleService.t("Femenino", "Women"))]
    }
    static let divisions: [(value: String, label: String)] = [("world", "WorldTeam"), ("pro", "ProTeam")]

    /// Opciones activas de los grupos filtrados, p. ej. «Femenino · WorldTeam».
    static func summary(_ filters: TransfersLogic.FeedFilters) -> String {
        var parts: [String] = []
        if filters.genders.count < TransfersLogic.FeedFilters.allGenders.count {
            parts += genders.filter { filters.genders.contains($0.value) }.map(\.label)
        }
        if filters.divisions.count < TransfersLogic.FeedFilters.allDivisions.count {
            parts += divisions.filter { filters.divisions.contains($0.value) }.map(\.label)
        }
        return parts.joined(separator: " · ")
    }
}

/// Menú de filtros de la barra de navegación: Categoría y División como
/// secciones con marcas, y «Limpiar filtros». El menú sigue abierto al marcar,
/// para combinar opciones; un grupo nunca queda vacío
/// (`TransfersLogic.FeedFilters`). El icono se rellena con algún filtro activo.
struct TransfersFiltersMenu: View {
    @Binding var filters: TransfersLogic.FeedFilters
    private var localeService: LocaleService { LocaleService.shared }

    var body: some View {
        Menu {
            Section(localeService.t("Categoría", "Category")) {
                ForEach(TransfersFilterOptions.genders, id: \.value) { option in
                    Toggle(option.label, isOn: Binding(
                        get: { filters.genders.contains(option.value) },
                        set: { _ in filters.toggleGender(option.value) }
                    ))
                }
            }
            Section(localeService.t("División", "Division")) {
                ForEach(TransfersFilterOptions.divisions, id: \.value) { option in
                    Toggle(option.label, isOn: Binding(
                        get: { filters.divisions.contains(option.value) },
                        set: { _ in filters.toggleDivision(option.value) }
                    ))
                }
            }
            Section {
                Button(localeService.t("Limpiar filtros", "Clear filters"), systemImage: "xmark.circle") {
                    filters = TransfersLogic.FeedFilters()
                }
                .disabled(!filters.isActive)
            }
        } label: {
            Label(
                localeService.t("Filtros", "Filters"),
                systemImage: filters.isActive
                    ? "line.3.horizontal.decrease.circle.fill"
                    : "line.3.horizontal.decrease.circle"
            )
        }
        .menuActionDismissBehavior(.disabled)
        .accessibilityValue(filters.isActive
            ? TransfersFilterOptions.summary(filters)
            : localeService.t("Sin filtros", "No filters"))
    }
}

/// Línea de los filtros activos sobre los paneles, para que el feed recortado
/// no pase inadvertido: qué se muestra y «Limpiar filtros».
struct TransfersActiveFilters: View {
    @Binding var filters: TransfersLogic.FeedFilters
    private var localeService: LocaleService { LocaleService.shared }

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "line.3.horizontal.decrease.circle.fill")
                .foregroundStyle(Color.accentColor)
                .accessibilityHidden(true)
            Text(TransfersFilterOptions.summary(filters))
                .ccFont(.s14, weight: .medium)
                .lineLimit(1)
                .truncationMode(.tail)
            Spacer(minLength: 8)
            Button(localeService.t("Limpiar filtros", "Clear filters")) {
                filters = TransfersLogic.FeedFilters()
            }
            .ccFont(.s14, weight: .semibold)
            .buttonStyle(.borderless)
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Fila del feed

/// Fila del feed: bandera + "Corredor → Destino" + año de contrato o
/// «M. temporada» como texto gris. Sin superficie propia: va dentro del panel.
struct TransferFeedRowView: View {
    let transfer: RiderTransfer
    let data: TransfersLogic.MarketData
    let onLinkTeam: (String) -> Void

    private var localeService: LocaleService { LocaleService.shared }

    var body: some View {
        if let teamId = linkTeamId {
            Button { onLinkTeam(teamId) } label: { row.contentShape(Rectangle()) }
                .buttonStyle(.plain)
        } else {
            row
        }
    }

    private var linkTeamId: String? {
        guard let teamId = transfer.toTeamId,
              TransfersLogic.marketTeamIds(data.seasons).contains(teamId) else { return nil }
        return teamId
    }

    private var row: some View {
        let unknownTeam = localeService.t("Por confirmar", "To be confirmed")
        let rider = data.ridersById[transfer.riderId]
        return HStack(spacing: 8) {
            CountryFlag(countryCode: rider?.nationality, width: 15)
            // Corredor + movimiento trunca con "…" a una línea; el año de
            // contrato (o el marcador de mitad de temporada) queda fijo a la derecha.
            if transfer.type == "retirement" {
                Text(retirementText(rider: rider, unknownTeam: unknownTeam))
                    .ccFont(.s14)
                    .lineLimit(1)
                    .truncationMode(.tail)
            } else {
                HStack(spacing: 4) {
                    Text(leadText(rider: rider))
                        .ccFont(.s14)
                        .lineLimit(1)
                        .layoutPriority(1)
                    if let stripes = destinationFigmaStripes {
                        FigmaTeamStripes(hexes: stripes)
                    } else if let team = destinationBadgeTeam {
                        TeamColorBands(team: team)
                    }
                    Text(destinationLabel(unknownTeam: unknownTeam))
                        .ccFont(.s14)
                        .lineLimit(1)
                        .truncationMode(.tail)
                }
            }
            Spacer(minLength: 4)
            if transfer.midSeason {
                MidSeasonBadge()
            } else if let contractUntil = transfer.contractUntil {
                YearBadge(year: contractUntil)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Franjas del Figma del equipo de destino, si tiene entrada en la tabla.
    private var destinationFigmaStripes: [String]? {
        guard transfer.type != "retirement", let teamId = transfer.toTeamId else { return nil }
        return TransfersLogic.figmaTeamColors[teamId]?.stripes
    }

    /// Equipo cuyos colores representan al destino en el feed (misma regla
    /// que `marketStripesHtml` en `js/fichajes-html.js`).
    private var destinationBadgeTeam: Team? {
        guard transfer.type != "retirement",
              let teamId = transfer.toTeamId,
              let season = data.seasons.first(where: { $0.teamId == teamId }),
              let badgeSeason = TransfersLogic.badgeSeason(for: season, prev: data.prevSeasonsByTeamId),
              let team = badgeSeason.asTeam(),
              team.hasVisibleBadge else { return nil }
        return team
    }

    private func leadText(rider: TransferRider?) -> AttributedString {
        var name = AttributedString(rider.map { $0.fullName.isEmpty ? transfer.riderId : $0.fullName } ?? transfer.riderId)
        name.inlinePresentationIntent = .stronglyEmphasized
        var separator = AttributedString(transfer.type == "renewal" ? " ·" : " →")
        separator.foregroundColor = .secondary
        name += separator
        return name
    }

    private func destinationLabel(unknownTeam: String) -> String {
        TransfersLogic.teamLabel(
            teamId: transfer.toTeamId,
            freeText: transfer.toTeamName,
            names: data.teamNameById,
            unknownLabel: unknownTeam
        )
    }

    private func retirementText(rider: TransferRider?, unknownTeam: String) -> AttributedString {
        var out = AttributedString(rider.map { $0.fullName.isEmpty ? transfer.riderId : $0.fullName } ?? transfer.riderId)
        out.inlinePresentationIntent = .stronglyEmphasized
        out += AttributedString(" " + localeService.t("se retira", "retires") + " ")
        var origin = AttributedString("(" + TransfersLogic.teamLabel(
            teamId: transfer.fromTeamId, freeText: transfer.fromTeamName,
            names: data.teamNameById, unknownLabel: unknownTeam,
            side: .from, namesPrev: data.teamNamePrev) + ")")
        origin.foregroundColor = .secondary
        out += origin
        return out
    }
}

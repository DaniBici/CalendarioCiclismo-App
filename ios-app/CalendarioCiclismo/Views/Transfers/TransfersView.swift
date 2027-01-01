import SwiftUI

/// Push por valor al detalle de equipo del mercado (regla iOS: navegación por
/// valor, nunca por destino — no corrompe el NavigationStack).
struct TransfersTeamRoute: Hashable, Identifiable, Sendable {
    let teamId: String
    var reuseCachedMarket: Bool = false
    var id: String { teamId }
}

private enum TransfersFeed { case signings, renewals }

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
/// lista de altura fija desplazable (corte largo). En ancho regular (iPad,
/// pantalla interior del iPhone Duo) la pestaña usa esta misma pila, con la
/// rejilla de equipos de la web en tableta.
///
/// Solo-online (sin caché), como resultados/inscritos. La lógica pura vive en
/// `TransfersLogic` (testeada); aquí solo carga + render.
struct TransfersView: View {
    @Binding var deepLinkedTeamId: String?
    @State private var data: TransfersLogic.MarketData?
    @State private var isLoading = true
    @State private var error: String?
    @State private var activeDivision = TransfersLogic.divisions[0]
    @State private var activeFeed = TransfersFeed.signings
    /// Filtros de Fichajes y Renovaciones (categoría y división), recordados.
    @State private var filters = TransfersLogic.FeedFilters.load()
    @State private var localeService = LocaleService.shared
    @Environment(\.stackNavigate) private var stackNavigate
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @State private var contentWidth: CGFloat = 0

    /// Altura fija de la lista de cada panel en pantallas anchas (22rem web).
    private static let feedHeight: CGFloat = 352

    private var title: String {
        localeService.t(
            "Fichajes \(String(TransfersLogic.marketSeason))",
            "\(String(TransfersLogic.marketSeason)) Rosters"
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
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        // Sin la firma de la app: desde la 5.6 Fichajes no es una pestaña,
        // sino una pantalla con retorno.
        .toolbar {
            // Filtros de Fichajes y Renovaciones: menú nativo de la barra.
            if data != nil {
                CCToolbarItem(placement: .topBarTrailing) {
                    TransfersFiltersMenu(filters: $filters)
                }
            }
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
        DispatchQueue.main.async {
            stackNavigate?.push(TransfersTeamRoute(teamId: teamId))
        }
    }

    private func openTeam(_ teamId: String) {
        ForegroundTap.perform {
            Haptics.play(.navigation)
            stackNavigate?.push(TransfersTeamRoute(teamId: teamId, reuseCachedMarket: true))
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
            let updated = current.replacingFeed(renewals: renewals, with: fresh)
            data = updated
            SupabaseService.shared.cacheTransfersMarket(updated, season: TransfersLogic.marketSeason)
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

        // Un único scroll permite que el feed crezca y todos los equipos sigan accesibles.
        return ScrollView {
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
                    CCSegmentedControl(
                        title: localeService.t("Movimientos", "Moves"),
                        options: [
                            CCSegmentOption(value: TransfersFeed.signings, label: signingsTitle),
                            CCSegmentOption(value: TransfersFeed.renewals, label: renewalsTitle),
                        ],
                        selection: $activeFeed,
                        fillWidth: true,
                        hapticOnChange: false
                    )
                    .padding(.bottom, 12)
                    feedPanel(
                        title: nil,
                        feed: activeFeed == .signings ? signingsFeed : renewalsFeed,
                        data: data,
                        refresh: { await load() }
                    )
                }

                // ── Divisiones + equipos ───────────────────────────
                sectionTitle(localeService.t(
                    "Equipos \(String(TransfersLogic.marketSeason))",
                    "\(String(TransfersLogic.marketSeason)) Teams"
                ))
                CCSegmentedControl(
                    title: localeService.t("División", "Division"),
                    options: TransfersLogic.divisions.map { CCSegmentOption(value: $0, label: $0) },
                    selection: $activeDivision,
                    fillWidth: true,
                    hapticOnChange: false
                )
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
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .padding(.bottom, 24)
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { contentWidth = $0 }
        .background(AppTheme.background)
        .refreshable { await load() }
        .onChange(of: activeFeed) { _, _ in Haptics.play(.selection) }
        .onChange(of: filters) { _, _ in Haptics.play(.selection) }
        .onChange(of: activeDivision) { _, _ in Haptics.play(.selection) }
    }

    /// Panel de Fichajes o Renovaciones: superficie de tarjeta con filas
    /// separadas por filete y lista de altura fija con desplazamiento propio.
    /// En pantallas anchas lleva título. `refresh`: acción del tirón arriba de
    /// la lista.
    private func feedPanel(
        title: String?,
        feed: [RiderTransfer],
        data: TransfersLogic.MarketData,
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
            // Tirón arriba de la lista: actualiza solo este panel en pantallas
            // anchas y todo en una columna.
            .refreshable { await refresh() }
            .frame(height: Self.feedHeight)
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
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
                        .ccFont(.s12, weight: .semibold)
                        .accessibilityAddTraits(.isHeader)
                        .foregroundStyle(AppTheme.textMuted)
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
            .foregroundStyle(AppTheme.textMuted)
            .padding(.vertical, 4)
    }

    /// Tarjeta de equipo con los colores de cabecera del equipo (los del
    /// mercado si están publicados; si no, los de la temporada anterior) y, sin
    /// ellos, la superficie neutra. Con maillot, banda neutra a la izquierda,
    /// como en la portada de Equipos.
    private func teamTile(_ season: TeamSeason, prev: [String: TeamSeason]) -> some View {
        let colors = TeamHeaderPalette.market(season, prev: prev)
        return Button {
            openTeam(season.teamId)
        } label: {
            HStack(spacing: 0) {
                if let thumb = season.jerseyThumbUrl {
                    TeamJerseyImage(urlString: thumb, height: 46)
                        .frame(width: 48)
                        .frame(maxHeight: .infinity)
                        .background(AppTheme.cardBackground)
                }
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
                    Image(ccSymbol: "chevron.right")
                        .font(.cc(.caption))
                        .foregroundStyle(colors.map { AnyShapeStyle($0.text.opacity(0.75)) } ?? AnyShapeStyle(.tertiary))
                        .accessibilityHidden(true)
                }
                .frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
            }
            .fixedSize(horizontal: false, vertical: true)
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
        let source = TransfersLogic.badgeSeason(for: season, prev: prev)
        return colors(background: source?.headerBg, text: source?.headerText)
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
                Button {
                    filters = TransfersLogic.FeedFilters()
                } label: {
                    Label(localeService.t("Limpiar filtros", "Clear filters"), ccSymbol: "xmark.circle")
                }
                .disabled(!filters.isActive)
            }
        } label: {
            Label(
                localeService.t("Filtros", "Filters"),
                ccSymbol: filters.isActive
                    ? "line.3.horizontal.decrease.circle.fill"
                    : "line.3.horizontal.decrease.circle"
            )
        }
        .menuActionDismissBehavior(.disabled)
        .accessibilityValue(filters.isActive
            ? TransfersFilterOptions.summary(filters).replacingOccurrences(of: " · ", with: ", ")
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
            Image(ccSymbol: "line.3.horizontal.decrease.circle.fill")
                .foregroundStyle(Color.accentColor)
                .accessibilityHidden(true)
            MetaSeparator.text(TransfersFilterOptions.summary(filters))
                .ccFont(.s14, weight: .medium)
                .lineLimit(1)
                .truncationMode(.tail)
            Spacer(minLength: 8)
            Button(localeService.t("Limpiar filtros", "Clear filters")) {
                filters = TransfersLogic.FeedFilters()
            }
            .ccFont(.s14, weight: .semibold)
            .foregroundStyle(AppTheme.textPrimary)
            .buttonStyle(.borderless)
            .tint(.primary)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .contain)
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
            row.accessibilityElement(children: .combine)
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
                retirementText(rider: rider, unknownTeam: unknownTeam)
                    .ccFont(.s14)
                    .lineLimit(1)
                    .truncationMode(.tail)
            } else {
                HStack(spacing: 4) {
                    leadText(rider: rider)
                        .ccFont(.s14)
                        .lineLimit(1)
                        // La fila abre el equipo de destino; el nombre, la ficha del corredor.
                        .riderLink(transfer.riderId)
                        .layoutPriority(1)
                    if let mark = destinationTeamMark {
                        ResultTeamMark(
                            jerseyThumbUrl: mark.jerseyThumbUrl,
                            fallbackTeam: mark.team,
                            size: .regular
                        )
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

    /// Marca visual del equipo de destino en el feed (maillot mini 20 pt o
    /// respaldo de tres franjas solo cuando `jerseyThumbUrl == nil`).
    private var destinationTeamMark: (jerseyThumbUrl: String?, team: Team?)? {
        guard transfer.type != "retirement",
              let teamId = transfer.toTeamId,
              let season = data.seasons.first(where: { $0.teamId == teamId }) else { return nil }
        let badgeSeason = TransfersLogic.badgeSeason(for: season, prev: data.prevSeasonsByTeamId)
        let thumb = season.jerseyThumbUrl ?? badgeSeason?.jerseyThumbUrl
        let team = badgeSeason?.asTeam()
        guard thumb != nil || team?.hasVisibleBadge == true else { return nil }
        return (thumb, team)
    }

    private func leadText(rider: TransferRider?) -> Text {
        let name = Text(verbatim: rider.map { $0.fullName.isEmpty ? transfer.riderId : $0.fullName } ?? transfer.riderId).fontWeight(.semibold)
        // Renovación: filete; fichaje: flecha.
        return transfer.type == "renewal"
            ? name + MetaSeparator.text
            : name + Text(verbatim: " →").foregroundStyle(AppTheme.textMuted)
    }

    private func destinationLabel(unknownTeam: String) -> String {
        TransfersLogic.teamLabel(
            teamId: transfer.toTeamId,
            freeText: transfer.toTeamName,
            names: data.teamNameById,
            unknownLabel: unknownTeam
        )
    }

    private func retirementText(rider: TransferRider?, unknownTeam: String) -> Text {
        let name = Text(verbatim: rider.map { $0.fullName.isEmpty ? transfer.riderId : $0.fullName } ?? transfer.riderId).fontWeight(.semibold)
        let action = Text(verbatim: " " + localeService.t("se retira", "retires") + " ")
        let origin = Text(verbatim: "(" + TransfersLogic.teamLabel(
            teamId: transfer.fromTeamId, freeText: transfer.fromTeamName,
            names: data.teamNameById, unknownLabel: unknownTeam,
            side: .from, namesPrev: data.teamNamePrev) + ")")
            .foregroundStyle(AppTheme.textMuted)
        return name + action + origin
    }
}

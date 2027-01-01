import SwiftUI

/// Equipos 2027: el mercado de Fichajes sin los últimos movimientos. Selector
/// de división y rejilla de cuadros con los colores de cada equipo.
struct TeamsHomeView: View {
    /// Raíz de la pestaña Equipos (6.0): marca de CC y buscador en la barra,
    /// como Resultados y Vídeos.
    var isTabRoot = false
    @State private var division = TeamsLogic.divisions[0]
    @State private var finished = false
    @State private var jerseysReady = false
    @State private var viewerItem: TeamJerseyViewerItem?
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    private var store: TeamsStore { TeamsStore.shared }

    private func teams(in division: String) -> [TeamsTeam] {
        (store.directory?.teams ?? []).filter { $0.div == division }
            .sorted { $0.nombre.localizedStandardCompare($1.nombre) == .orderedAscending }
    }

    var body: some View {
        Group {
            if store.directory == nil || !jerseysReady {
                if store.directory == nil && finished {
                    TeamsUnavailableView {
                        finished = false
                        jerseysReady = false
                        await store.load(force: true)
                        await preloadJerseys()
                        finished = true
                    }
                } else {
                    ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            } else {
                content
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(LocaleService.t("Equipos \(String(TeamsLogic.season))", "\(String(TeamsLogic.season)) teams"))
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if isTabRoot {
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
            }
        }
        .onChange(of: division) { _, _ in Haptics.play(.selection) }
        .fullScreenCover(item: $viewerItem) { item in
            TeamJerseyViewer(item: item)
        }
        .task {
            await store.load()
            await preloadJerseys()
            finished = true
        }
        .onAppear { AnalyticsService.shared.logScreenView("teams") }
    }

    private func preloadJerseys() async {
        let urls = (store.directory?.teams ?? []).compactMap(\.jerseyThumbUrl)
        await TeamJerseyPreloader.wait(urls: urls)
        jerseysReady = true
    }

    private var content: some View {
        GeometryReader { proxy in
            let wide = horizontalSizeClass == .regular
                && verticalSizeClass != .compact
                && (proxy.size.width == 0 || proxy.size.width >= AdaptiveLayoutPolicy.twoColumnThreshold)
            // Toda visualización no móvil (iPad vertical/horizontal, Mac y ventanas amplias):
            // las cuatro divisiones a la vez, sin conmutador, como en la web.
            let showAllDivisions = wide
            let minTileWidth: CGFloat = wide ? 200 : 150
            VStack(spacing: 0) {
                if !showAllDivisions {
                    CCSegmentedControl(
                        title: LocaleService.t("División", "Division"),
                        options: TeamsLogic.divisions.map { div in
                            CCSegmentOption(value: div, label: div, accessibilityLabel: TeamsLogic.divisionPluralName(div))
                        },
                        selection: $division,
                        fillWidth: true,
                        hapticOnChange: false
                    )
                    .padding(.horizontal, AppTheme.Layout.pageSide)
                    .padding(.top, 8)
                    .padding(.bottom, 12)
                }

                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        if showAllDivisions {
                            VStack(alignment: .leading, spacing: 28) {
                                ForEach(TeamsLogic.divisions, id: \.self) { div in
                                    let divTeams = teams(in: div)
                                    if !divTeams.isEmpty {
                                        VStack(alignment: .leading, spacing: 10) {
                                            divisionHeader(div)
                                            teamGrid(divTeams, minWidth: minTileWidth)
                                        }
                                    }
                                }
                            }
                        } else {
                            let divTeams = teams(in: division)
                            divisionHeader(division)
                                .padding(.bottom, 10)
                            teamGrid(divTeams, minWidth: minTileWidth)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, AppTheme.Layout.pageSide)
                    .padding(.top, showAllDivisions ? 12 : 0)
                    .padding(.bottom, 24)
                }
                .scrollBounceBehavior(.always)
                .refreshable {
                    await Task { await store.load(force: true) }.value
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    /// Nombre limpio de la división (sin contador de equipos).
    private func divisionHeader(_ div: String) -> some View {
        Text(TeamsLogic.divisionPluralName(div))
            .ccFont(.s16, weight: .semibold)
            .foregroundStyle(.primary)
            .accessibilityAddTraits(.isHeader)
    }

    /// Rejilla adaptativa (6.1.x): 2 columnas en móvil y las que correspondan en tablet.
    private func teamGrid(_ list: [TeamsTeam], minWidth: CGFloat) -> some View {
        let gridColumns = typeSize.isAccessibilitySize
            ? [GridItem(.flexible(), spacing: 10)]
            : [GridItem(.adaptive(minimum: minWidth, maximum: 300), spacing: 10)]
        return LazyVGrid(columns: gridColumns, spacing: 10) {
            ForEach(list) { team in
                tile(team)
            }
        }
    }

    /// Cuadro del equipo, como en Fichajes (con «En duda» si su continuidad no
    /// está confirmada); con maillot, una banda neutra a la izquierda para no
    /// perder contraste sobre `headerBg`. Abre su ficha.
    private func tile(_ team: TeamsTeam) -> some View {
        let colors = team.palette
        let doubt = store.directory?.doubtfulTeamIds.contains(team.id) == true
            ? LocaleService.t("En duda", "TBC") : nil
        return HStack(spacing: 0) {
            if let thumb = team.jerseyThumbUrl {
                Button {
                    Haptics.play(.selection)
                    viewerItem = TeamJerseyViewerItem(team: team)
                } label: {
                    TeamJerseyImage(urlString: thumb, height: 46)
                        .frame(width: 48)
                        .frame(maxHeight: .infinity)
                        .background(AppTheme.cardBackground)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(LocaleService.t("Ver en grande el maillot de \(team.nombre)", "Enlarge \(team.nombre) jersey"))
            }
            TeamsLink(route: .team(team.id)) {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(team.nombre)
                            .ccFont(.s14, weight: .semibold)
                            .lineLimit(typeSize.stacksTeamsRows ? nil : 2)
                            .truncationMode(.tail)
                            .multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                        if let doubt { DoubtBadge(text: doubt) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Image(ccSymbol: "chevron.right")
                        .font(.cc(.caption))
                        .foregroundStyle(colors.map { AnyShapeStyle($0.text.opacity(0.75)) } ?? AnyShapeStyle(.tertiary))
                        .accessibilityHidden(true)
                }
                .foregroundStyle(colors?.text ?? .primary)
                .frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .contentShape(Rectangle())
            }
            .accessibilityElement(children: .ignore)
            .accessibilityAddTraits(.isButton)
            .accessibilityLabel([team.nombre, doubt].compactMap { $0 }.joined(separator: ", "))
        }
        .fixedSize(horizontal: false, vertical: true)
        .ccCardSurface(fill: colors?.background ?? AppTheme.cardBackground)
    }
}

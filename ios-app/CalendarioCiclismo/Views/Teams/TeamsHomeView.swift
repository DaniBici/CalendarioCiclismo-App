import SwiftUI

/// Equipos 2027: el mercado de Fichajes sin los últimos movimientos. Selector
/// de división y rejilla de cuadros con los colores de cada equipo.
struct TeamsHomeView: View {
    /// Raíz de la pestaña Equipos (6.0): marca de CC y buscador en la barra,
    /// como Resultados y Vídeos.
    var isTabRoot = false
    @State private var division = TeamsLogic.divisions[0]
    @State private var finished = false
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.dynamicTypeSize) private var typeSize
    private var store: TeamsStore { TeamsStore.shared }

    private func teams(in division: String) -> [TeamsTeam] {
        (store.directory?.teams ?? []).filter { $0.div == division }
            .sorted { $0.nombre.localizedStandardCompare($1.nombre) == .orderedAscending }
    }

    var body: some View {
        Group {
            if store.directory == nil {
                if finished {
                    TeamsUnavailableView { finished = false; await store.load(force: true); finished = true }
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
        .task { await store.load(); finished = true }
        .onAppear { AnalyticsService.shared.logScreenView("teams") }
    }

    private var content: some View {
        GeometryReader { proxy in
            let wide = horizontalSizeClass == .regular
                && (proxy.size.width == 0 || proxy.size.width >= AdaptiveLayoutPolicy.twoColumnThreshold)
            let showAllDivisions = AdaptiveLayoutPolicy.usesLandscapeDesktopLayout(
                size: proxy.size,
                isRegular: horizontalSizeClass == .regular
            )
            let minTileWidth: CGFloat = wide ? 200 : 150
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if showAllDivisions {
                        // Escritorio / tableta en horizontal (como la web): todas las
                        // divisiones a la vez, sin conmutador y a ancho completo.
                        VStack(alignment: .leading, spacing: 28) {
                            ForEach(TeamsLogic.divisions, id: \.self) { div in
                                let divTeams = teams(in: div)
                                if !divTeams.isEmpty {
                                    VStack(alignment: .leading, spacing: 10) {
                                        divisionHeader(div, count: divTeams.count)
                                        teamGrid(divTeams, minWidth: minTileWidth)
                                    }
                                }
                            }
                        }
                    } else {
                        Picker(LocaleService.t("División", "Division"), selection: $division) {
                            ForEach(TeamsLogic.divisions, id: \.self) { div in
                                Text(div)
                                    .accessibilityLabel(TeamsLogic.divisionPluralName(div))
                                    .tag(div)
                            }
                        }
                        .pickerStyle(.segmented)
                        .padding(.bottom, 12)

                        let divTeams = teams(in: division)
                        divisionHeader(division, count: divTeams.count)
                            .padding(.bottom, 10)
                        teamGrid(divTeams, minWidth: minTileWidth)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, AppTheme.Layout.pageSide)
                .padding(.top, 12)
                .padding(.bottom, 24)
            }
            .scrollBounceBehavior(.always)
            .refreshable {
                await Task { await store.load(force: true) }.value
            }
        }
    }

    /// Nombre de la división y su número de equipos: «UCI WorldTeams | 17».
    private func divisionHeader(_ div: String, count: Int) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text(TeamsLogic.divisionPluralName(div))
                .ccFont(.s16, weight: .semibold)
                .foregroundStyle(.primary)
            MetaSeparatorView()
            Text("\(count)")
                .ccFont(.s16, weight: .medium)
                .foregroundStyle(AppTheme.textMuted)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private func teamGrid(_ list: [TeamsTeam], minWidth: CGFloat) -> some View {
        // Con letra ampliada, un equipo por fila (dos en tableta): el nombre no se parte.
        let column = typeSize >= .xLarge
            ? GridItem(.adaptive(minimum: 300), spacing: 10)
            : GridItem(.adaptive(minimum: minWidth, maximum: 300), spacing: 10)
        return LazyVGrid(columns: [column], spacing: 10) {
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
        return TeamsLink(route: .team(team.id)) {
            HStack(spacing: 0) {
                if let thumb = team.jerseyThumbUrl {
                    TeamJerseyImage(urlString: thumb, height: 46)
                        .frame(width: 48)
                        .frame(maxHeight: .infinity)
                        .background(AppTheme.cardBackground)
                }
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
                        .foregroundStyle((colors?.text ?? AppTheme.textMuted).opacity(0.75))
                        .accessibilityHidden(true)
                }
                .foregroundStyle(colors?.text ?? .primary)
                .frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
            }
            .fixedSize(horizontal: false, vertical: true)
            .ccCardSurface(fill: colors?.background ?? AppTheme.cardBackground)
            .contentShape(Rectangle())
        }
        .accessibilityLabel([team.nombre, doubt].compactMap { $0 }.joined(separator: ", "))
    }
}

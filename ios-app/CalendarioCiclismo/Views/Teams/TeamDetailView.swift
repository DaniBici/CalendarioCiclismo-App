import SwiftUI

/// Ficha del equipo: cabecera con sus colores, plantilla con conmutador del
/// orden (dos por fila en móvil, lista en vistas anchas), calendario previsto y
/// pruebas disputadas.
struct TeamDetailView: View {
    let teamId: String
    @State private var upcoming: [TeamsRace] = []
    @State private var results: [TeamsTeamResult] = []
    @State private var wins: [TeamsWin] = []
    @State private var loaded = false
    @State private var showsFullRoster = false
    @State private var showsAllUpcoming = false
    @State private var expandedUpcomingIds: Set<String> = []
    @State private var showsAllResults = false
    @State private var placeholderItem: PlaceholderModalItem?
    @State private var loadingUpcomingRaceId: String?
    @State private var jerseyReady = false
    @State private var activeViewer: ActiveViewer?
    /// Orden elegido de la plantilla (ciclo de tres estados); sin elegir, por
    /// ránking en móvil y de la A a la Z en vistas anchas.
    @State private var rosterOrder: TeamsLogic.RosterOrder?
    @Environment(\.stackNavigate) private var stackNavigate
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    private var store: TeamsStore { TeamsStore.shared }

    private var team: TeamsTeam? { store.directory?.teamsById[teamId] }
    private var cleanFeminine: Bool { team?.isFemale == true }

    /// Ancho máximo en estética web de escritorio (iPad en horizontal).
    private static let wideMaxWidth: CGFloat = 1120

    /// Plantilla de la temporada por apellido, con la edad exacta.
    private var roster: [TeamsRider] {
        (store.directory?.roster(teamId: teamId) ?? []).map(TeamsRider.init(entry:))
    }

    var body: some View {
        Group {
            if let team, jerseyReady {
                content(team)
            } else if store.directory == nil || !jerseyReady {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ContentUnavailableView(LocaleService.t("Equipo no disponible", "Team not available"), systemImage: "person.3")
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(team?.nombre ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .placeholderModal(item: $placeholderItem)
        .fullScreenCover(item: $activeViewer) { viewer in
            switch viewer {
            case .jersey(let item):
                TeamJerseyViewer(item: item)
            case .riderPhoto(let item):
                RiderPhotoViewer(item: item)
            }
        }
        .task(id: teamId) {
            jerseyReady = false
            await load()
            if let url = team?.jerseyUrl, !url.isEmpty {
                await TeamJerseyPreloader.wait(urls: [url])
            }
            jerseyReady = true
        }
        // Se registra con el nombre ya cargado, como Android.
        .task(id: team != nil) {
            guard let team else { return }
            AnalyticsService.shared.logScreenView("team_profile", parameters: ["team_id": teamId, "team_name": team.nombre])
        }
    }

    private func content(_ team: TeamsTeam) -> some View {
        let riders = roster
        return GeometryReader { proxy in
            let isDesktop = AdaptiveLayoutPolicy.usesLandscapeDesktopLayout(
                size: proxy.size,
                isRegular: sizeClass == .regular
            )
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    TeamsTeamHeader(team: team, riders: riders.count) {
                        activeViewer = .jersey(TeamJerseyViewerItem(team: team))
                    }
                    if isDesktop {
                        // Vista de escritorio (iPad en horizontal), como la web:
                        // plantilla en lista a la izquierda; calendario y pruebas a la derecha.
                        HStack(alignment: .top, spacing: 24) {
                            rosterList(riders, team: team)
                                .frame(width: 340)
                            VStack(alignment: .leading, spacing: 0) { races(team: team, isDesktop: true) }
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    } else {
                        // Móvil e iPad en vertical: dos corredores por fila.
                        rosterGrid(riders, team: team)
                        races(team: team, isDesktop: false)
                    }
                }
                .frame(maxWidth: isDesktop ? Self.wideMaxWidth : AdaptiveLayoutPolicy.headerStripMaxWidth)
                .frame(maxWidth: .infinity)
                .padding(.horizontal, AppTheme.Layout.pageSide)
                .padding(.top, 12)
                .padding(.bottom, 24)
            }
            .scrollBounceBehavior(.always)
            .refreshable {
                await Task { await load(refresh: true) }.value
            }
        }
    }

    /// Calendario previsto, victorias de la temporada y pruebas disputadas.
    @ViewBuilder private func races(team: TeamsTeam, isDesktop: Bool) -> some View {
        if !upcoming.isEmpty {
            let visibleUpcoming = Array(upcoming.prefix(showsAllUpcoming ? .max : 10))
            let hasAnyLineup = upcoming.contains { !$0.riders.isEmpty }
            TeamsSectionTitle(LocaleService.t("Calendario previsto", "Planned schedule")).id("proximas")
            TeamsLinesCard(items: visibleUpcoming.map(UpcomingItem.init), year: \.year) { item in
                TeamUpcomingRaceRow(
                    race: item.race,
                    team: team,
                    cleanFeminine: cleanFeminine,
                    isLoading: loadingUpcomingRaceId == item.race.raceId,
                    hasAnyLineup: hasAnyLineup,
                    isExpanded: expandedUpcomingIds.contains(item.race.raceId),
                    isDesktop: isDesktop,
                    onOpenRace: { openUpcoming(item.race) },
                    onToggleLineup: {
                        Haptics.play(.selection)
                        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) {
                            if expandedUpcomingIds.contains(item.race.raceId) {
                                expandedUpcomingIds.remove(item.race.raceId)
                            } else {
                                expandedUpcomingIds.insert(item.race.raceId)
                            }
                        }
                    },
                    onOpenStartlist: {
                        Haptics.play(.navigation)
                        stackNavigate?.push(TeamsUpcomingDestination.startlist(item.race.raceId))
                    }
                )
            }
            if !showsAllUpcoming, upcoming.count > 10 {
                TeamsMoreButton(LocaleService.t("Ver todas", "See all")) { showsAllUpcoming = true }
            }
        }
        TeamsWinsSection(wins: wins, showsRider: true, cleanFeminine: cleanFeminine, open: open).id("victorias")
        if !results.isEmpty {
            TeamsSectionTitle(LocaleService.t("Pruebas disputadas", "Races ridden")).id("disputadas")
            TeamsLinesCard(items: Array(results.prefix(showsAllResults ? .max : 16)), year: \.anio) { result in
                // La fila abre la clasificación; el apellido, la ficha del corredor.
                TeamsTeamResultLine(result: result, cleanFeminine: cleanFeminine)
                    .onTapGesture { openResult(result) }
                    .accessibilityElement(children: .contain)
                    .accessibilityAction(named: Text(LocaleService.t("Ver clasificación", "See classification"))) { openResult(result) }
            }
            if !showsAllResults, results.count > 16 {
                TeamsMoreButton(LocaleService.t("Ver todas", "See all")) { showsAllResults = true }
            }
        } else if loaded {
            TeamsSectionTitle(LocaleService.t("Pruebas disputadas", "Races ridden")).id("disputadas")
            TeamsEmptyLine(LocaleService.t("Todavía sin pruebas disputadas.", "No races ridden yet."))
        } else {
            ProgressView().frame(maxWidth: .infinity).padding(.top, 24)
        }
    }

    // MARK: - Datos

    private func load(refresh: Bool = false) async {
        await store.load(force: refresh)
        let key = CacheManager.teamDetailKey(teamId)
        if !refresh, let cached = await CacheManager.shared.load(TeamDetailSnapshot.self, forKey: key) {
            apply(cached)
        }
        if let fresh = try? await TeamsDetailLoader.teamSnapshot(teamId: teamId) {
            apply(fresh)
            await CacheManager.shared.save(fresh, forKey: key)
        }
        loaded = true
    }

    private func apply(_ snapshot: TeamDetailSnapshot) {
        let today = TeamsLogic.todayKey()
        upcoming = TeamsDetailLoader.decodeList(TeamsRace.self, snapshot.upcoming)
            .filter { ($0.fin ?? $0.inicio) >= today }
            .sorted { $0.inicio < $1.inicio }
        if let data = snapshot.wins { wins = TeamsDetailLoader.decodeList(TeamsWin.self, data) }
        results = snapshot.results.flatMap { TeamsDetailLoader.decodeList(TeamsTeamResult.self, $0) }
            .sorted { $0.race.inicio > $1.race.inicio }
    }

    // MARK: - Plantilla

    /// Título de la plantilla con el enlace a sus altas y bajas en Fichajes y
    /// el conmutador del orden.
    private func rosterHeader(_ riders: [TeamsRider], order: TeamsLogic.RosterOrder) -> some View {
        HStack(alignment: .center, spacing: 4) {
            TeamsSectionTitle(LocaleService.t("Plantilla \(String(TeamsLogic.season))", "\(String(TeamsLogic.season)) roster"))
            NavigationLink(value: TransfersTeamRoute(teamId: teamId)) {
                Text(LocaleService.t("Altas y bajas", "Ins and outs"))
                    .ccFont(.s12, weight: .semibold)
                    .foregroundStyle(AppTheme.accentText)
                    .fixedSize()
                    .minimumHitArea(CGSize(width: 80, height: 18))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .simultaneousGesture(TapGesture().onEnded { Haptics.play(.navigation) })
            .padding(.top, 24)
            .padding(.bottom, 8)
            if riders.count > 1 { rosterOrderButton(order).padding(.top, 24).padding(.bottom, 8) }
        }
    }

    /// Móvil e iPad vertical (6.1.x): 2 corredores por fila (1 solo con Dynamic Type
    /// de accesibilidad), por ránking UCI de entrada y botón «Ver los N corredores».
    private func rosterGrid(_ riders: [TeamsRider], team: TeamsTeam) -> some View {
        let order = rosterOrder ?? .rank
        let sorted = TeamsLogic.sortedRoster(riders, by: order)
        let shown = showsFullRoster ? sorted : Array(sorted.prefix(12))
        let isCompact = dynamicTypeSize.isAccessibilitySize
        return VStack(spacing: 0) {
            rosterHeader(riders, order: order)
            if isCompact {
                TeamsLinesCard(items: shown) { rider in
                    rosterRow(rider, team: team, showsRank: order == .rank)
                }
            } else {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 2), spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.element.id) { index, rider in
                        rosterCell(rider, team: team, showsRank: order == .rank)
                            .overlay(alignment: .top) {
                                if index >= 2 { Divider() }
                            }
                            .overlay(alignment: .leading) {
                                // Dentro de un HStack, el filete es vertical.
                                if index % 2 == 1 { HStack(spacing: 0) { Divider() } }
                            }
                    }
                }
                .ccCardSurface()
            }
            if !showsFullRoster, riders.count > 12 {
                let title = team.isFemale
                    ? LocaleService.t("Ver las \(riders.count) corredoras", "See all \(riders.count) riders")
                    : LocaleService.t("Ver los \(riders.count) corredores", "See all \(riders.count) riders")
                TeamsMoreButton(title) {
                    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) { showsFullRoster = true }
                }
            }
        }
    }

    /// Vista ancha: lista completa con conmutador en ciclo de tres estados
    /// (Alfabético → Ránking UCI → Edad → Alfabético).
    private func rosterList(_ riders: [TeamsRider], team: TeamsTeam) -> some View {
        let order = rosterOrder ?? .alphabetical
        return VStack(spacing: 0) {
            rosterHeader(riders, order: order)
            TeamsLinesCard(items: TeamsLogic.sortedRoster(riders, by: order)) { rider in
                rosterRow(rider, team: team, showsRank: order == .rank)
            }
        }
    }

    /// Conmutador del orden en ciclo de tres estados: muestra el icono del
    /// orden al que cambia (Ránking UCI → Edad → Alfabético).
    private func rosterOrderButton(_ order: TeamsLogic.RosterOrder) -> some View {
        Button {
            Haptics.play(.selection)
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) {
                rosterOrder = order.next
            }
        } label: {
            Group {
                switch order {
                case .alphabetical:
                    Image("SquadOrderRank")
                        .resizable()
                        .frame(width: 18, height: 18)
                case .rank:
                    Image(ccSymbol: "calendar")
                        .font(.cc(16))
                case .age:
                    Image("SquadOrderAlphabetical")
                        .resizable()
                        .frame(width: 18, height: 18)
                }
            }
            .frame(width: 32, height: 32)
            .minimumHitArea(CGSize(width: 44, height: 44))
        }
        .buttonStyle(.borderless)
        .foregroundStyle(AppTheme.textMuted)
        .padding(.vertical, -7)
        // El icono, no su zona de toque, acaba en el borde de la tarjeta.
        .padding(.trailing, -7)
        .accessibilityLabel(rosterOrderLabel(order))
        .accessibilityValue(rosterOrderCurrentValue(order))
    }

    private func rosterOrderCurrentValue(_ order: TeamsLogic.RosterOrder) -> String {
        switch order {
        case .alphabetical:
            LocaleService.t("Orden actual: alfabético", "Current sort: alphabetical")
        case .rank:
            LocaleService.t("Orden actual: ránking UCI", "Current sort: UCI ranking")
        case .age:
            LocaleService.t("Orden actual: edad", "Current sort: age")
        }
    }

    private func rosterOrderLabel(_ order: TeamsLogic.RosterOrder) -> String {
        switch order {
        case .alphabetical:
            LocaleService.t("Ordenar por ránking UCI", "Sort by UCI ranking")
        case .rank:
            LocaleService.t("Ordenar por edad", "Sort by age")
        case .age:
            LocaleService.t("Ordenar alfabéticamente", "Sort alphabetically")
        }
    }

    /// Miniatura, bandera, nombre y edad (o puesto UCI en modo ránking).
    private func rosterRow(_ rider: TeamsRider, team: TeamsTeam, showsRank: Bool) -> some View {
        HStack(spacing: 0) {
            RiderFace(
                rider: rider,
                team: team,
                size: 32,
                accessibilityLabel: LocaleService.t("Ampliar foto de \(rider.nombre)", "Enlarge photo of \(rider.nombre)"),
                onTap: { openRiderPhoto(rider, team: team) },
                onFallbackTap: { stackNavigate?.push(TeamsRoute.rider(rider.id)) }
            )
            .padding(.leading, TeamsLineMetrics.inset)
            .padding(.vertical, 6)

            TeamsLink(route: .rider(rider.id)) {
                HStack(spacing: 8) {
                    if let code = rider.pais {
                        CountryFlag(countryCode: code, width: TeamsLineMetrics.flag, outlined: true)
                    }
                    Text(rider.nombre)
                        .ccFont(.s14, weight: .semibold)
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if showsRank {
                        if let rank = rider.uciRank {
                            Text(TeamsLogic.ordinal(rank, feminine: team.isFemale))
                                .ccFont(.s12, weight: .semibold)
                                .monospacedDigit()
                                .foregroundStyle(AppTheme.textMuted)
                        }
                    } else if let age = rider.edad {
                        Text(String(age))
                            .ccFont(.s12)
                            .monospacedDigit()
                            .foregroundStyle(AppTheme.textMuted)
                    }
                }
                .padding(.leading, 8)
                .padding(.trailing, TeamsLineMetrics.inset)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(rosterAccessibilityLabel(rider, showsRank: showsRank))
            .accessibilityAddTraits(.isButton)
        }
    }

    private func rosterAccessibilityLabel(_ rider: TeamsRider, showsRank: Bool) -> String {
        if showsRank, let rank = rider.uciRank {
            return LocaleService.t("\(rider.nombre), ránking UCI \(TeamsLogic.ordinal(rank, feminine: cleanFeminine))", "\(rider.nombre), UCI rank \(TeamsLogic.ordinal(rank, feminine: cleanFeminine))")
        }
        return rider.edad.map { LocaleService.t("\(rider.nombre), \($0) años", "\(rider.nombre), \($0) years old") } ?? rider.nombre
    }

    private func openUpcoming(_ race: TeamsRace) {
        guard loadingUpcomingRaceId == nil else { return }
        Haptics.play(.navigation)
        loadingUpcomingRaceId = race.raceId
        Task {
            let resolved = await TeamsUpcomingDestination.resolve(for: race)
            loadingUpcomingRaceId = nil
            if let destination = resolved.destination {
                stackNavigate?.push(destination)
            } else if let placeholder = resolved.placeholder {
                placeholderItem = placeholder
            }
        }
    }

    private func openResult(_ result: TeamsTeamResult) { open(TeamsLogic.finalTarget(result.race)) }

    private func open(_ target: TeamsResultsTarget) {
        Haptics.play(.navigation)
        stackNavigate?.push(target)
    }

    private func openRiderPhoto(_ rider: TeamsRider, team: TeamsTeam) {
        if let item = RiderPhotoViewerItem(rider: rider, name: rider.nombre, team: team) {
            activeViewer = .riderPhoto(item)
        }
    }

    /// Celda de móvil: foto, bandera, nombre y edad (o puesto UCI en modo ránking)
    /// arriba y el apellido debajo.
    private func rosterCell(_ rider: TeamsRider, team: TeamsTeam, showsRank: Bool) -> some View {
        HStack(spacing: 0) {
            RiderFace(
                rider: rider,
                team: team,
                size: 40,
                accessibilityLabel: LocaleService.t("Ampliar foto de \(rider.nombre)", "Enlarge photo of \(rider.nombre)"),
                onTap: { openRiderPhoto(rider, team: team) },
                onFallbackTap: { stackNavigate?.push(TeamsRoute.rider(rider.id)) }
            )
            .padding(.leading, 8)
            .padding(.vertical, 6)

            TeamsLink(route: .rider(rider.id)) {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 5) {
                        if let code = rider.pais {
                            CountryFlag(countryCode: code, width: TeamsLineMetrics.flag, outlined: true)
                        }
                        Text(rider.nombreCorto)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if showsRank {
                            Text(rider.uciRank.map { TeamsLogic.ordinal($0, feminine: team.isFemale) } ?? "—")
                                .ccFont(.s12, weight: .semibold)
                                .monospacedDigit()
                                .fixedSize()
                        } else if let age = rider.edad {
                            Text(String(age))
                                .monospacedDigit()
                                .fixedSize()
                        }
                    }
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textMuted)
                    Text(rider.apellido)
                        .ccFont(.s14, weight: .semibold)
                        .foregroundStyle(.primary)
                        .lineLimit(dynamicTypeSize.isAccessibilitySize ? 2 : 1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.leading, 7)
                .padding(.trailing, 8)
                .padding(.vertical, 6)
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(rosterAccessibilityLabel(rider, showsRank: showsRank))
            .accessibilityAddTraits(.isButton)
        }
    }
}

private enum ActiveViewer: Identifiable {
    case jersey(TeamJerseyViewerItem)
    case riderPhoto(RiderPhotoViewerItem)

    var id: String {
        switch self {
        case .jersey(let item): "jersey-\(item.id)"
        case .riderPhoto(let item): "photo-\(item.id)"
        }
    }
}

/// Prueba del calendario previsto, identificable para la lista.
private struct UpcomingItem: Identifiable {
    let race: TeamsRace
    var id: String { race.raceId }
    var year: Int { race.anio }
}

/// Cabecera de equipo (6.2 con colores de equipo de 6.1.4): maillot 3D en banda
/// neutra a la izquierda en iPad/escritorio y a la derecha en móvil, nombre 28 Bold
/// en regular / 20 Bold en móvil y línea única de metadatos. «Altas y bajas» vive
/// junto a Plantilla.
struct TeamsTeamHeader: View {
    let team: TeamsTeam
    let riders: Int
    var onJerseyTap: (() -> Void)? = nil
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var colors: (background: Color, text: Color)? { team.palette }
    private var isRegular: Bool { sizeClass == .regular }
    private var factsFont: AppTheme.TextSize { isRegular ? .s14 : .s12 }
    private var socialLinks: [TeamsTeam.SocialLink] { team.socialLinks }
    private var linkTint: Color { colors?.text ?? .primary }

    private var detailStyle: AnyShapeStyle {
        colors.map { AnyShapeStyle($0.text) } ?? AnyShapeStyle(AppTheme.textMuted)
    }

    private var separatorColor: Color {
        colors.map { $0.text.opacity(0.65) } ?? AppTheme.textDim
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                if isRegular, let jerseyUrl = team.jerseyUrl, !jerseyUrl.isEmpty {
                    FlippableTeamJersey(
                        frontUrl: jerseyUrl,
                        backUrl: team.jerseyBackUrl,
                        teamName: team.nombre,
                        height: 74,
                        onTap: onJerseyTap
                    )
                }

                VStack(alignment: .leading, spacing: isRegular ? 6 : 4) {
                    if typeSize.stacksTeamsRows {
                        name.fixedSize(horizontal: false, vertical: true)
                        Group {
                            if let code = team.pais { country(code) }
                            season
                            riderCount
                        }
                        .ccFont(factsFont)
                        .foregroundStyle(detailStyle)
                    } else {
                        name
                            .lineLimit(isRegular ? 1 : 2)
                            .fixedSize(horizontal: false, vertical: !isRegular)
                        HStack(spacing: 6) {
                            if let code = team.pais {
                                country(code)
                                MetaSeparatorView(color: separatorColor)
                            }
                            season
                            MetaSeparatorView(color: separatorColor)
                            riderCount
                        }
                        .ccFont(factsFont)
                        .foregroundStyle(detailStyle)
                        .lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                .padding(.horizontal, isRegular ? 18 : 14)
                .padding(.vertical, isRegular ? 14 : 10)
                .foregroundStyle(colors?.text ?? .primary)

                if isRegular, !socialLinks.isEmpty {
                    TeamSocialLinksRow(
                        links: socialLinks,
                        teamName: team.nombre,
                        tintColor: linkTint,
                        circleSize: 36,
                        hitSize: 36,
                        iconSize: 16,
                        spacing: 8
                    )
                    .padding(.trailing, 18)
                }

                if !isRegular, let jerseyUrl = team.jerseyUrl, !jerseyUrl.isEmpty {
                    FlippableTeamJersey(
                        frontUrl: jerseyUrl,
                        backUrl: team.jerseyBackUrl,
                        teamName: team.nombre,
                        height: 60,
                        onTap: onJerseyTap
                    )
                }
            }
            .fixedSize(horizontal: false, vertical: true)

            if !isRegular, !socialLinks.isEmpty {
                Rectangle()
                    .fill(linkTint.opacity(0.15))
                    .frame(height: 1)
                    .accessibilityHidden(true)
                TeamSocialLinksRow(
                    links: socialLinks,
                    teamName: team.nombre,
                    tintColor: linkTint,
                    circleSize: 32,
                    hitSize: 44,
                    iconSize: 15,
                    spacing: 0
                )
                .padding(.horizontal, 8)
                .padding(.vertical, 2)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .ccCardSurface(fill: colors?.background ?? AppTheme.cardBackground)
    }

    private var name: some View {
        Text(team.nombre)
            .ccFont(isRegular ? .s28 : .s20, weight: .bold)
            .truncationMode(.tail)
            .accessibilityAddTraits(.isHeader)
    }

    private var season: some View {
        HStack(spacing: 6) {
            Text(team.div)
                .fontWeight(.semibold)
                .accessibilityLabel(TeamsLogic.divisionPluralName(team.div))
            MetaSeparatorView(color: separatorColor)
            Text(String(TeamsLogic.season))
        }
        .ccFont(factsFont)
        .foregroundStyle(detailStyle)
        .fixedSize()
    }

    private func country(_ code: String) -> some View {
        HStack(spacing: 6) {
            CountryFlag(countryCode: code, width: 16, outlined: true)
                .accessibilityHidden(true)
            Text(TeamsLogic.countryName(code) ?? code)
        }
    }

    private var riderCount: some View {
        Text("\(riders)").fontWeight(.bold) + Text(LocaleService.t(" ciclistas", " riders"))
    }
}

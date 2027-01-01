import SwiftUI

/// Ficha de corredor de ciclocross: cabecera neutra, generales de torneos,
/// calendario previsto y resultados de la temporada CX vigente.
struct CxRiderDetailView: View {
    let riderId: String
    /// Callback para conmutar a la ficha de carretera en corredores duales.
    var onSwitchToRoad: ((String) -> Void)? = nil

    @State private var profile: CxRiderProfileRow?
    @State private var standings: [CxRiderStandingRow] = []
    @State private var upcoming: [CxRiderUpcomingRow] = []
    @State private var results: [CxRiderResultRow] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var showsAllUpcoming = false
    @State private var showsAllResults = false
    @State private var photoViewerItem: RiderPhotoViewerItem?

    private var store: CxRiderStore { CxRiderStore.shared }
    @Environment(\.horizontalSizeClass) private var sizeClass

    private static let upcomingLimit = 3
    private static let resultsLimit = 12
    private static let desktopMaxWidth: CGFloat = 1120

    private var season: String { CxRiderStore.currentSeason }

    private var rider: CxRiderProfileRow? {
        profile ?? store.directory?.rider(riderId)
    }

    private var displayName: String { rider?.fullName ?? "" }

    private var dualRoadId: String? {
        guard let rider, rider.hasRoadPage == true, let roadId = rider.roadRiderId, !roadId.isEmpty else { return nil }
        return roadId
    }

    var body: some View {
        Group {
            if let rider {
                content(rider)
            } else if failed {
                TeamsUnavailableView { await load(force: true) }
            } else if loaded {
                ContentUnavailableView(
                    LocaleService.t("Corredor no disponible", "Rider not available"),
                    systemImage: "person.crop.square"
                )
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(displayName)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if let roadId = dualRoadId, let onSwitchToRoad {
                CCToolbarItem(placement: .topBarTrailing) {
                    RiderDisciplineSwitch(active: .cx) { discipline in
                        if discipline == .road { onSwitchToRoad(roadId) }
                    }
                }
            }
        }
        .fullScreenCover(item: $photoViewerItem) { item in
            RiderPhotoViewer(item: item)
        }
        .task(id: riderId) { await load() }
        .task(id: rider != nil) {
            guard let rider else { return }
            AnalyticsService.shared.logScreenView("cx_rider_profile", parameters: ["rider_id": riderId, "rider_name": rider.fullName])
        }
    }

    private func content(_ rider: CxRiderProfileRow) -> some View {
        GeometryReader { proxy in
            let isDesktop = AdaptiveLayoutPolicy.usesLandscapeDesktopLayout(
                size: proxy.size,
                isRegular: sizeClass == .regular
            )
            if isDesktop {
                HStack(alignment: .top, spacing: 24) {
                    ScrollView {
                        CxRiderDesktopCard(rider: rider) {
                            photoViewerItem = RiderPhotoViewerItem(cxRider: rider)
                        }
                            .padding(.top, 12)
                            .padding(.bottom, 24)
                    }
                    .scrollBounceBehavior(.basedOnSize)
                    .scrollClipDisabled()
                    .frame(width: 320)
                    ScrollView {
                        VStack(alignment: .leading, spacing: 0) {
                            standingsSection(rider, topPadding: 0)
                            upcomingSection(topPadding: standings.isEmpty ? 0 : 20)
                            resultsSection(rider, topPadding: (standings.isEmpty && upcoming.isEmpty) ? 0 : 20)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 12)
                        .padding(.bottom, 24)
                    }
                    .scrollBounceBehavior(.always)
                    .refreshable { await load(force: true) }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                }
                .frame(maxWidth: Self.desktopMaxWidth)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                .padding(.horizontal, AppTheme.Layout.pageSide)
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        CxRiderCompactHeader(rider: rider, isDual: dualRoadId != nil) {
                            photoViewerItem = RiderPhotoViewerItem(cxRider: rider)
                        }
                        standingsSection(rider, topPadding: 20)
                        upcomingSection(topPadding: 20)
                        resultsSection(rider, topPadding: 20)
                    }
                    .frame(maxWidth: AdaptiveLayoutPolicy.headerStripMaxWidth)
                    .frame(maxWidth: .infinity)
                    .padding(.horizontal, AppTheme.Layout.pageSide)
                    .padding(.top, 12)
                    .padding(.bottom, 24)
                }
                .scrollBounceBehavior(.always)
                .refreshable { await load(force: true) }
            }
        }
    }

    // MARK: - Generales

    @ViewBuilder
    private func standingsSection(_ rider: CxRiderProfileRow, topPadding: CGFloat) -> some View {
        if !standings.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                Text(LocaleService.t("Generales \(season)", "\(season) Standings"))
                    .ccFont(.s16, weight: .semibold)
                    .foregroundStyle(.primary)
                    .padding(.top, topPadding)
                    .padding(.bottom, 8)
                    .accessibilityAddTraits(.isHeader)
                VStack(spacing: 0) {
                    ForEach(Array(standings.enumerated()), id: \.element.id) { index, row in
                        if index > 0 { Divider() }
                        NavigationLink(value: CxTournamentDestination(
                            tournamentId: row.tournamentId,
                            season: season,
                            name: row.name,
                            nameEn: row.nameEn,
                            logoUrl: row.logoUrl,
                            initialSection: .general,
                            initialCategory: row.category
                        )) {
                            standingLine(row, feminine: rider.isFemale)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .ccCardSurface()
            }
        }
    }

    private func standingLine(_ row: CxRiderStandingRow, feminine: Bool) -> some View {
        let value = Self.standingValue(row)
        let suffix = Self.nonEliteSuffix(row.category)
        return HStack(spacing: 10) {
            TeamsPositionText(position: row.rank, irm: nil, feminine: feminine)
                .frame(width: 34, alignment: .trailing)
            HStack(spacing: 6) {
                if let logo = row.logoUrl, !logo.isEmpty {
                    RaceLogo(logo, size: TeamsLineMetrics.logo, placeholder: false)
                }
                Text(row.displayName)
                    .ccFont(.s14, weight: .semibold)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .truncationMode(.tail)
                if let suffix {
                    Text(suffix)
                        .ccFont(.s12, weight: .regular)
                        .foregroundStyle(AppTheme.textMuted)
                        .fixedSize()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Text(value.text)
                .ccFont(.s12, weight: value.isLeader ? .bold : .medium)
                .monospacedDigit()
                .foregroundStyle(value.isLeader ? AppTheme.textPrimary : AppTheme.textMuted)
                .fixedSize()
        }
        .padding(.horizontal, TeamsLineMetrics.inset)
        .padding(.vertical, 11)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    // MARK: - Calendario previsto

    @ViewBuilder
    private func upcomingSection(topPadding: CGFloat) -> some View {
        if !upcoming.isEmpty {
            let shown = showsAllUpcoming ? upcoming : Array(upcoming.prefix(Self.upcomingLimit))
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(LocaleService.t("Calendario previsto", "Planned schedule"))
                        .ccFont(.s16, weight: .semibold)
                        .foregroundStyle(.primary)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    if upcoming.count > Self.upcomingLimit {
                        TeamsMoreToggle(
                            expanded: $showsAllUpcoming,
                            more: LocaleService.t("Ver todas las próximas carreras", "Show all planned races"),
                            less: LocaleService.t("Mostrar menos carreras", "Show fewer races")
                        )
                    }
                }
                .padding(.top, topPadding)
                .padding(.bottom, 8)
                VStack(spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.element.id) { index, row in
                        if index > 0 { Divider() }
                        NavigationLink(value: CxDestination(
                            raceId: row.raceId,
                            anchor: "inscritos-\(row.category)",
                            title: row.displayName
                        )) {
                            upcomingLine(row)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .ccCardSurface()
            }
        }
    }

    private func upcomingLine(_ row: CxRiderUpcomingRow) -> some View {
        let suffix = Self.nonEliteSuffix(row.category)
        return HStack(spacing: 10) {
            Text(TeamsLogic.dayMonth(row.dateKey))
                .ccFont(.s12, weight: .regular)
                .monospacedDigit()
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .fixedSize(horizontal: true, vertical: false)
                .frame(minWidth: 44, alignment: .leading)
            HStack(spacing: 6) {
                if let logo = row.logoUrl, !logo.isEmpty {
                    RaceLogo(logo, size: TeamsLineMetrics.logo, placeholder: false)
                }
                if let code = row.countryCode, !code.isEmpty {
                    CountryFlag(countryCode: code, width: TeamsLineMetrics.flag, outlined: true)
                        .accessibilityHidden(true)
                }
                Text(row.displayName)
                    .ccFont(.s14, weight: .medium)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .truncationMode(.tail)
                if let suffix {
                    Text(suffix)
                        .ccFont(.s12, weight: .regular)
                        .foregroundStyle(AppTheme.textMuted)
                        .fixedSize()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Text(row.raceClass == "NAC" ? LocaleService.t("Nac", "Nat") : row.raceClass)
                .ccFont(.s12, weight: .medium)
                .foregroundStyle(AppTheme.textMuted)
                .fixedSize()
        }
        .padding(.horizontal, TeamsLineMetrics.inset)
        .padding(.vertical, 11)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    // MARK: - Resultados

    @ViewBuilder
    private func resultsSection(_ rider: CxRiderProfileRow, topPadding: CGFloat) -> some View {
        let title = LocaleService.t("Resultados \(season)", "\(season) Results")
        if results.isEmpty && loaded {
            VStack(alignment: .leading, spacing: 0) {
                Text(title)
                    .ccFont(.s16, weight: .semibold)
                    .padding(.top, topPadding)
                    .padding(.bottom, 8)
                    .accessibilityAddTraits(.isHeader)
                TeamsEmptyLine(LocaleService.t("Todavía sin resultados.", "No results yet."))
            }
        } else if !results.isEmpty {
            let shown = showsAllResults ? results : Array(results.prefix(Self.resultsLimit))
            let metrics = Self.seasonMetrics(results)
            VStack(alignment: .leading, spacing: 0) {
                Text(LocaleService.t("Temporada \(season)", "\(season) season"))
                    .ccFont(.s16, weight: .semibold)
                    .foregroundStyle(.primary)
                    .padding(.top, topPadding)
                    .padding(.bottom, 8)
                    .accessibilityAddTraits(.isHeader)
                RiderSeasonKpiCard(metrics: metrics)

                Text(title)
                    .ccFont(.s16, weight: .semibold)
                    .padding(.top, 20)
                    .padding(.bottom, 8)
                    .accessibilityAddTraits(.isHeader)

                VStack(spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.element.id) { index, row in
                        if index > 0 { Divider() }
                        NavigationLink(value: CxDestination(
                            raceId: row.raceId,
                            anchor: "resultados-\(row.category)",
                            title: row.displayName
                        )) {
                            resultLine(row, feminine: rider.isFemale)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .ccCardSurface()

                if !showsAllResults, results.count > Self.resultsLimit {
                    TeamsMoreButton(LocaleService.t("Ver todos", "See all")) { showsAllResults = true }
                }
            }
        }
    }

    private static func seasonMetrics(_ results: [CxRiderResultRow]) -> [(value: String, label: String)] {
        let raced = results.filter { $0.irm != "DNS" }.count
        let podiums = results.filter { ($0.rank ?? Int.max) <= 3 && ($0.irm ?? "").isEmpty }.count
        let wins = results.filter(\.isWin).count
        var metrics: [(value: String, label: String)] = [
            (String(raced), LocaleService.t("Carreras", "Races")),
        ]
        if podiums > 0 {
            metrics.append((
                String(podiums),
                podiums == 1 ? LocaleService.t("Podio", "Podium") : LocaleService.t("Podios", "Podiums")
            ))
        }
        if wins > 0 {
            metrics.append((
                String(wins),
                wins == 1 ? LocaleService.t("Victoria", "Win") : LocaleService.t("Victorias", "Wins")
            ))
        }
        return metrics
    }

    private var resultsSummary: some View {
        let raced = results.filter { $0.irm != "DNS" }.count
        let wins = results.filter(\.isWin).count
        let podiums = results.filter { ($0.rank ?? Int.max) <= 3 && ($0.irm ?? "").isEmpty }.count
        var parts: [String] = [
            raced == 1 ? LocaleService.t("1 carrera", "1 race") : LocaleService.t("\(raced) carreras", "\(raced) races")
        ]
        if wins > 0 {
            parts.append(wins == 1 ? LocaleService.t("1 victoria", "1 win") : LocaleService.t("\(wins) victorias", "\(wins) wins"))
        }
        if podiums > 0 {
            parts.append(podiums == 1 ? LocaleService.t("1 podio", "1 podium") : LocaleService.t("\(podiums) podios", "\(podiums) podiums"))
        }
        return HStack(spacing: 6) {
            ForEach(Array(parts.enumerated()), id: \.offset) { idx, part in
                if idx > 0 {
                    Rectangle().fill(AppTheme.border).frame(width: 1, height: 11)
                }
                Text(part)
                    .ccFont(.s12, weight: .semibold)
                    .foregroundStyle(AppTheme.textMuted)
            }
        }
    }

    private func resultLine(_ row: CxRiderResultRow, feminine: Bool) -> some View {
        let suffix = Self.nonEliteSuffix(row.category)
        let timeStr = Self.resultTimeText(row)
        return HStack(spacing: 8) {
            Text(TeamsLogic.dayMonth(row.dateKey))
                .ccFont(.s12, weight: .regular)
                .monospacedDigit()
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .fixedSize(horizontal: true, vertical: false)
                .frame(minWidth: 44, alignment: .leading)
            TeamsPositionText(position: row.rank, irm: row.irm, feminine: feminine)
                .frame(width: 34, alignment: .trailing)
            HStack(spacing: 6) {
                if let logo = row.logoUrl, !logo.isEmpty {
                    RaceLogo(logo, size: TeamsLineMetrics.logo, placeholder: false)
                }
                if let code = row.countryCode, !code.isEmpty {
                    CountryFlag(countryCode: code, width: TeamsLineMetrics.flag, outlined: true)
                        .accessibilityHidden(true)
                }
                Text(row.displayName)
                    .ccFont(.s14, weight: row.isWin ? .bold : .medium)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .truncationMode(.tail)
                if let suffix {
                    Text(suffix)
                        .ccFont(.s12, weight: .regular)
                        .foregroundStyle(AppTheme.textMuted)
                        .fixedSize()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if !timeStr.isEmpty {
                Text(timeStr)
                    .ccFont(.s12, weight: .medium)
                    .monospacedDigit()
                    .foregroundStyle(AppTheme.textMuted)
                    .fixedSize()
            }
        }
        .padding(.horizontal, TeamsLineMetrics.inset)
        .padding(.vertical, 10)
        .contentShape(Rectangle())
    }

    // MARK: - Carga

    private func load(force: Bool = false) async {
        let key = CxRiderStore.detailCacheKey(riderId, season: season)
        if !force, let cached = await CacheManager.shared.load(CxRiderSnapshot.self, forKey: key) {
            apply(cached)
        }
        if store.directory == nil { await store.load() }
        do {
            let fresh = try await CxRiderDetailLoader.snapshot(riderId: riderId, season: season)
            apply(fresh)
            failed = false
            await CacheManager.shared.save(fresh, forKey: key)
        } catch {
            if rider == nil { failed = true }
        }
        loaded = true
    }

    private func apply(_ snap: CxRiderSnapshot) {
        if let row = CxRiderDetailLoader.decodeList(CxRiderProfileRow.self, from: snap.profile).first {
            profile = row
        }
        standings = CxRiderDetailLoader.decodeList(CxRiderStandingRow.self, from: snap.standings)
        upcoming = CxRiderDetailLoader.decodeList(CxRiderUpcomingRow.self, from: snap.upcoming)
        results = CxRiderDetailLoader.decodeList(CxRiderResultRow.self, from: snap.results)
    }

    // MARK: - Formato

    static func nonEliteSuffix(_ category: String) -> String? {
        switch category {
        case "MU", "WU": return LocaleService.t("Sub23", "U23")
        case "MJ", "WJ": return LocaleService.t("Júnior", "Junior")
        default: return nil
        }
    }

    static func standingValue(_ row: CxRiderStandingRow) -> (text: String, isLeader: Bool) {
        if row.mode == "time" {
            if row.rank == 1 || row.leaderTimeSeconds == nil || row.timeSeconds == nil {
                return (row.timeSeconds.map { CyclocrossLogic.duration(Int64($0)) } ?? "—", row.rank == 1)
            }
            let gap = (row.timeSeconds ?? 0) - (row.leaderTimeSeconds ?? 0)
            if gap < 0 { return (CyclocrossLogic.duration(row.timeSeconds.map(Int64.init)), false) }
            if gap == 0 { return (LocaleService.t("m.t.", "s.t."), false) }
            return (UciResultsLogic.secondsToGap(Double(gap)) ?? "—", false)
        }
        if let pts = row.points {
            return ("\(CyclocrossPresentation.number(pts)) pts", row.rank == 1)
        }
        return ("—", row.rank == 1)
    }

    static func resultTimeText(_ row: CxRiderResultRow) -> String {
        if row.isWin { return "" }
        if let irm = row.irm, !irm.isEmpty {
            if irm == "LAP" {
                if let gap = row.gapText, !gap.isEmpty {
                    let laps = gap.replacingOccurrences(of: #"[^0-9]"#, with: "", options: .regularExpression)
                    if let n = Int(laps), n > 0 {
                        return n == 1 ? LocaleService.t("-1 vuelta", "-1 lap") : LocaleService.t("-\(n) vueltas", "-\(n) laps")
                    }
                }
                return LocaleService.t("vuelta perdida", "lap lost")
            }
            return ""
        }
        if let gap = row.gapText, !gap.isEmpty {
            let trimmed = gap.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.range(of: #"^-\d+\s*LAPS?$"#, options: [.regularExpression, .caseInsensitive]) != nil {
                let laps = trimmed.replacingOccurrences(of: #"[^0-9]"#, with: "", options: .regularExpression)
                if let n = Int(laps), n > 0 {
                    return n == 1 ? LocaleService.t("-1 vuelta", "-1 lap") : LocaleService.t("-\(n) vueltas", "-\(n) laps")
                }
            }
            let formatted = UciResultsLogic.formatGap(trimmed) ?? trimmed
            if formatted == "+0\"" { return LocaleService.t("m.t.", "s.t.") }
            return formatted
        }
        return ""
    }
}

// MARK: - Cabecera compacta y lateral CX (misma maquetación que Ruta, fondo neutro)

private struct CxRiderCompactHeader: View {
    let rider: CxRiderProfileRow
    /// Si el corredor tiene también ficha de carretera, se conserva la altura
    /// completa (`88 pt` + hueco de «Trayectoria») para evitar saltos al
    /// conmutar; si es solo CX, se compacta a `68 pt` sin hueco vacío.
    let isDual: Bool
    var onPhotoTap: (() -> Void)? = nil
    @Environment(\.dynamicTypeSize) private var typeSize

    private var primaryColor: Color { .primary }
    private var mutedColor: Color { AppTheme.textMuted }
    private var separatorColor: Color { AppTheme.textDim }

    var body: some View {
        let large = typeSize.stacksTeamsRows
        let avatarSize: CGFloat = isDual ? 88 : 68
        let layout = large
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: isDual ? .top : .center, spacing: 12))

        VStack(alignment: .leading, spacing: 0) {
            layout {
                RiderFace(
                    photo: rider.photo,
                    initials: rider.initials,
                    colors: nil,
                    size: avatarSize,
                    accessibilityLabel: LocaleService.t("Ampliar foto de \(rider.fullName)", "Enlarge photo of \(rider.fullName)"),
                    onTap: onPhotoTap
                )
                    .overlay {
                        RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
                            .strokeBorder(AppTheme.border, lineWidth: 1)
                    }
                VStack(alignment: .leading, spacing: large ? 6 : 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        if let code = rider.nationality, !code.isEmpty {
                            CountryFlag(countryCode: code, width: 20, outlined: true)
                                .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                                .fixedSize()
                                .accessibilityHidden(true)
                        }
                        Text(rider.fullName)
                            .ccFont(.s20, weight: .bold)
                            .foregroundStyle(primaryColor)
                            .lineLimit(large ? nil : 1)
                            .truncationMode(.tail)
                            .accessibilityAddTraits(.isHeader)
                            .accessibilityLabel(
                                rider.nationality.flatMap(TeamsLogic.countryName).map { "\(rider.fullName), \($0)" } ?? rider.fullName
                            )
                    }
                    if large { stackedDetails } else { compactDetails }
                    if isDual, !large {
                        Color.clear
                            .frame(height: 20)
                            .accessibilityHidden(true)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(12)
            .background(AppTheme.cardBackground)
        }
        .ccCardSurface()
    }

    @ViewBuilder
    private var stackedDetails: some View {
        if let teamName = rider.teamName, !teamName.isEmpty {
            teamLabel(teamName, multiline: true)
        }
        if let birth = Self.birthCompact(rider) {
            Text(birth)
                .ccFont(.s12)
                .foregroundStyle(mutedColor)
        }
        let physique = TeamsLogic.body(height: rider.heightCm.map(Double.init), weight: rider.weightKg.map(Double.init)) ?? []
        Group {
            if !physique.isEmpty {
                HStack(spacing: 8) {
                    ForEach(Array(physique.enumerated()), id: \.offset) { index, value in
                        if index > 0 { MetaSeparatorView(color: separatorColor).fixedSize() }
                        Text(verbatim: value)
                            .fontWeight(.bold)
                            .foregroundStyle(primaryColor)
                    }
                }
            }
            if let city = rider.birthPlace, !city.isEmpty {
                placeView(city, multiline: true)
            }
        }
        .ccFont(.s12)
        .foregroundStyle(mutedColor)
    }

    @ViewBuilder
    private var compactDetails: some View {
        let birth = Self.birthCompact(rider)
        let teamName = rider.teamName?.isEmpty == false ? rider.teamName : nil
        if teamName != nil || birth != nil {
            HStack(spacing: 8) {
                if let teamName {
                    teamLabel(teamName, multiline: false)
                }
                if teamName != nil, birth != nil {
                    MetaSeparatorView(color: separatorColor)
                        .fixedSize()
                }
                if let birth {
                    Text(birth)
                        .ccFont(.s12)
                        .foregroundStyle(mutedColor)
                        .lineLimit(1)
                        .layoutPriority(1)
                }
            }
            .frame(minHeight: 20)
        }
        let physique = TeamsLogic.body(height: rider.heightCm.map(Double.init), weight: rider.weightKg.map(Double.init)) ?? []
        let city = rider.birthPlace?.isEmpty == false ? rider.birthPlace : nil
        if !physique.isEmpty || city != nil {
            HStack(spacing: 8) {
                ForEach(Array(physique.enumerated()), id: \.offset) { index, value in
                    if index > 0 { MetaSeparatorView(color: separatorColor).fixedSize() }
                    Text(verbatim: value)
                        .fontWeight(.bold)
                        .foregroundStyle(primaryColor)
                        .lineLimit(1)
                        .layoutPriority(1)
                }
                if !physique.isEmpty, city != nil { MetaSeparatorView(color: separatorColor).fixedSize() }
                if let city {
                    placeView(city, multiline: false)
                }
            }
            .frame(minHeight: 20)
            .ccFont(.s12)
            .foregroundStyle(mutedColor)
        }
    }

    private func teamLabel(_ name: String, multiline: Bool) -> some View {
        HStack(spacing: 6) {
            ResultTeamMark(jerseyThumbUrl: nil, fallbackTeam: rider.stripesTeam, size: .regular)
            Text(name)
                .ccFont(.s12, weight: .bold)
                .foregroundStyle(primaryColor)
                .lineLimit(multiline ? nil : 1)
                .multilineTextAlignment(.leading)
                .truncationMode(.tail)
        }
    }

    private func placeView(_ city: String, multiline: Bool) -> some View {
        let abroad = TeamsLogic.bornAbroad(nationality: rider.nationality, birthCountry: rider.birthPlaceCountry)
        return HStack(spacing: 6) {
            if abroad, let cc = rider.birthPlaceCountry {
                CountryFlag(countryCode: cc, width: TeamsLineMetrics.flag, outlined: true)
                    .fixedSize()
            }
            Text(city)
                .lineLimit(multiline ? nil : 1)
                .truncationMode(.tail)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(TeamsLogic.placeSpoken(city, country: rider.birthPlaceCountry))
    }

    static func birthCompact(_ rider: CxRiderProfileRow) -> String? {
        guard let date = rider.birthDate, !date.isEmpty else { return nil }
        if rider.birthDatePrecision == "year" { return String(date.prefix(4)) }
        let formatted = TeamsLogic.shortDate(date)
        if let age = TeamsLogic.age(date) { return "\(formatted) (\(age))" }
        return formatted
    }
}

private struct CxRiderDesktopCard: View {
    let rider: CxRiderProfileRow
    var onPhotoTap: (() -> Void)? = nil

    var body: some View {
        let birth = Self.birthFull(rider)
        let height = TeamsLogic.height(rider.heightCm.map(Double.init))
        let weight = TeamsLogic.weight(rider.weightKg.map(Double.init))
        let abroad = TeamsLogic.bornAbroad(nationality: rider.nationality, birthCountry: rider.birthPlaceCountry)

        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: 14) {
                RiderFace(
                    photo: rider.photo,
                    initials: rider.initials,
                    colors: nil,
                    size: 96,
                    accessibilityLabel: LocaleService.t("Ampliar foto de \(rider.fullName)", "Enlarge photo of \(rider.fullName)"),
                    onTap: onPhotoTap
                )
                    .overlay {
                        RoundedRectangle(cornerRadius: AppTheme.Radius.control, style: .continuous)
                            .strokeBorder(AppTheme.border, lineWidth: 1)
                    }
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    if let code = rider.nationality, !code.isEmpty {
                        CountryFlag(countryCode: code, width: 20, outlined: true)
                            .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                            .fixedSize()
                            .accessibilityHidden(true)
                    }
                    Text(rider.fullName)
                        .ccFont(.s20, weight: .bold)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                        .accessibilityLabel(
                            rider.nationality.flatMap(TeamsLogic.countryName).map { "\(rider.fullName), \($0)" } ?? rider.fullName
                        )
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(14)

            if let teamName = rider.teamName, !teamName.isEmpty {
                Divider()
                factRow(LocaleService.t("Equipo", "Team")) {
                    HStack(spacing: 6) {
                        ResultTeamMark(jerseyThumbUrl: nil, fallbackTeam: rider.stripesTeam, size: .regular)
                        Text(teamName)
                            .ccFont(.s12, weight: .bold)
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                    .frame(minHeight: 22)
                }
            }
            if let birth {
                Divider()
                factRow(LocaleService.t("Fecha", "Date")) {
                    Text(birth)
                        .ccFont(.s12, weight: .medium)
                        .foregroundStyle(.primary)
                }
            }
            if let city = rider.birthPlace, !city.isEmpty {
                Divider()
                factRow(LocaleService.t("Lugar", "Place")) {
                    HStack(spacing: 6) {
                        if abroad, let cc = rider.birthPlaceCountry {
                            CountryFlag(countryCode: cc, width: TeamsLineMetrics.flag, outlined: true)
                                .fixedSize()
                                .accessibilityHidden(true)
                        }
                        Text(city)
                            .ccFont(.s12, weight: .medium)
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(TeamsLogic.placeSpoken(city, country: rider.birthPlaceCountry))
                }
            }
            if let height {
                Divider()
                factRow(LocaleService.t("Altura", "Height")) {
                    Text(verbatim: height)
                        .ccFont(.s12, weight: .bold)
                        .foregroundStyle(.primary)
                }
            }
            if let weight {
                Divider()
                factRow(LocaleService.t("Peso", "Weight")) {
                    Text(verbatim: weight)
                        .ccFont(.s12, weight: .bold)
                        .foregroundStyle(.primary)
                }
            }
        }
        .ccCardSurface()
    }

    private func factRow<Value: View>(_ label: String, @ViewBuilder value: () -> Value) -> some View {
        HStack(alignment: .center, spacing: 12) {
            Text(label)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .fixedSize()
            Spacer(minLength: 8)
            value()
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 9)
    }

    static func birthFull(_ rider: CxRiderProfileRow) -> String? {
        guard let date = rider.birthDate, !date.isEmpty else { return nil }
        if rider.birthDatePrecision == "year" { return String(date.prefix(4)) }
        let formatted = TeamsLogic.shortDate(date)
        if let age = TeamsLogic.age(date) {
            return "\(formatted) (\(LocaleService.t("\(age) años", "age \(age)")))"
        }
        return formatted
    }
}

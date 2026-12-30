import SwiftUI

/// Victorias de la temporada: corredores y equipos por número de generales,
/// etapas y pruebas de un día ganadas. Espejo de `js/results/wins.js` y de
/// `WinsRanking.kt` (Android). El filtro de nivel es el de Hoy y Calendario.
struct WinsRankingView: View {
    @Bindable var store: ResultsFeedStore
    let onOpen: (TeamsRoute) -> Void
    @State private var contentWidth: CGFloat = 0
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    private var localeService: LocaleService { LocaleService.shared }

    var body: some View {
        VStack(spacing: 0) {
            pickers
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16)
                .padding(.bottom, 12)
            if let rows = store.winRows[store.winsSeason] {
                list(rows)
            } else if let error = store.winsError {
                ErrorView(message: error) {
                    Task { await store.loadWins() }
                }
            } else {
                LoadingView(branded: true, title: localeService.t("Victorias", "Wins"))
            }
        }
        .onAppear { TeamsStore.shared.ensureLoaded() }
    }

    // MARK: - Selectores

    /// Corredores o equipos, género y temporada: una, dos o tres filas según el ancho.
    private var pickers: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 12) { entityPicker; genderPicker; seasonPicker }
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 12) { entityPicker; genderPicker }
                seasonPicker
            }
            VStack(alignment: .leading, spacing: 8) {
                entityPicker
                HStack(spacing: 12) { genderPicker; seasonPicker }
            }
            VStack(alignment: .leading, spacing: 8) { entityPicker; genderPicker; seasonPicker }
        }
    }

    private var genderPicker: some View { RankingGenderPicker(gender: $store.rankingGender) }

    private var entityPicker: some View {
        CCSegmentedControl(
            title: localeService.t("Corredores o equipos", "Riders or teams"),
            options: [
                CCSegmentOption(value: "rider", label: store.rankingGender == .female ? localeService.t("Corredoras", "Riders") : localeService.t("Corredores", "Riders")),
                CCSegmentOption(value: "team", label: localeService.t("Equipos", "Teams")),
            ],
            selection: $store.winsEntity,
            fillWidth: false,
            fontScale: .s12,
            horizontalPadding: 8
        )
    }

    private var seasonPicker: some View {
        CCSegmentedControl(
            title: localeService.t("Temporada", "Season"),
            options: SeasonWinRankingLogic.seasons.map { CCSegmentOption(value: $0, label: String($0)) },
            selection: Binding(
                get: { store.winsSeason },
                set: { store.selectWinsSeason($0) }
            ),
            fillWidth: false,
            fontScale: .s12,
            horizontalPadding: 8
        )
    }

    // MARK: - Tabla

    @ViewBuilder
    private func list(_ rows: [SeasonWinRankingRow]) -> some View {
        let ranking = SeasonWinRankingLogic.ranking(
            rows, gender: store.rankingGender.rawValue, entity: store.winsEntity, levels: RaceFilterStore.shared.road.levels
        )
        let wide = horizontalSizeClass == .regular && contentWidth >= 600
        ScrollView {
            Group {
                if ranking.isEmpty {
                    let hasWins = rows.contains { $0.gender == store.rankingGender.rawValue && $0.entity == store.winsEntity }
                    EmptyStateView(
                        icon: "trophy",
                        title: localeService.t("Sin victorias", "No wins"),
                        subtitle: hasWins
                            ? localeService.t("Ninguna victoria con estos filtros.", "No wins with these filters.")
                            : localeService.t("Aún no hay victorias en \(String(store.winsSeason)).", "No wins in \(String(store.winsSeason)) yet.")
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, minHeight: 320)
                } else {
                    LazyVStack(alignment: .leading, spacing: 0) {
                        header(wide: wide)
                        ForEach(ranking) { item in
                            ResultsTableRule()
                            WinsRankingRowView(item: item, wide: wide, onOpen: onOpen)
                        }
                    }
                    .ccCardSurface()
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { contentWidth = $0 }
        .refreshable { await store.loadWins() }
    }

    private func header(wide: Bool) -> some View {
        let isTeam = store.winsEntity == "team"
        return HStack(spacing: WinsRankingColumns.spacing) {
            ResultsHeaderCell(text: "#").frame(width: WinsRankingColumns.rank)
            Color.clear.frame(width: WinsRankingColumns.flag + WinsRankingColumns.flagTrailing, height: 1)
            ResultsHeaderCell(text: isTeam
                ? localeService.t("Equipo", "Team")
                : localeService.t(store.rankingGender == .female ? "Corredora" : "Corredor", "Rider"))
                .frame(maxWidth: .infinity, alignment: .leading)
            if wide, !isTeam {
                ResultsHeaderCell(text: localeService.t("Equipo", "Team")).frame(maxWidth: .infinity, alignment: .leading)
            }
            ResultsHeaderCell(text: localeService.t("Gen.", "GC")).frame(width: WinsRankingColumns.count(wide))
            ResultsHeaderCell(text: localeService.t("Et.", "St.")).frame(width: WinsRankingColumns.count(wide))
            ResultsHeaderCell(text: localeService.t("1 día", "1-day")).frame(width: WinsRankingColumns.count(wide))
            ResultsHeaderCell(text: "Total").frame(width: WinsRankingColumns.total(wide), alignment: .trailing)
        }
        .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, ResultsTableMetrics.headerVerticalPadding)
        .accessibilityHidden(true)
    }
}

/// Columnas: puesto, bandera, nombre, generales, etapas, un día y total.
private enum WinsRankingColumns {
    static let spacing: CGFloat = 4
    static let rank: CGFloat = 26
    static let flag: CGFloat = 20
    static let flagTrailing: CGFloat = 6
    static func count(_ wide: Bool) -> CGFloat { wide ? 64 : 30 }
    static func total(_ wide: Bool) -> CGFloat { wide ? 64 : 34 }
}

/// En compacto el equipo va bajo el corredor y la fila entera abre su ficha; en
/// ancho es una columna y cada nombre abre la suya.
private struct WinsRankingRowView: View {
    let item: SeasonWinRankingItem
    let wide: Bool
    let onOpen: (TeamsRoute) -> Void

    private var row: SeasonWinRankingRow { item.row }
    private var isTeam: Bool { row.entity == "team" }
    private var mainRoute: TeamsRoute? {
        let directory = TeamsStore.shared.directory
        if isTeam { return directory?.hasTeam(row.id) == true ? .team(row.id) : nil }
        return directory?.hasRider(row.id) == true ? .rider(row.id) : nil
    }
    private var teamRoute: TeamsRoute? {
        guard let teamId = row.teamId, TeamsStore.shared.directory?.hasTeam(teamId) == true else { return nil }
        return .team(teamId)
    }

    var body: some View {
        let splitLinks = wide && !isTeam
        link(splitLinks ? nil : mainRoute) {
            HStack(spacing: WinsRankingColumns.spacing) {
                Text(String(item.rank))
                    .ccFont(.s12, weight: .semibold)
                    .monospacedDigit()
                    .foregroundStyle(AppTheme.textMuted)
                    .lineLimit(1)
                    .frame(width: WinsRankingColumns.rank)
                CountryFlag(countryCode: row.countryCode, width: 18)
                    .frame(width: WinsRankingColumns.flag)
                    .padding(.trailing, WinsRankingColumns.flagTrailing)
                if splitLinks {
                    link(mainRoute) { nameText }.frame(maxWidth: .infinity, alignment: .leading)
                    link(teamRoute) { teamText }.frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    VStack(alignment: .leading, spacing: 1) {
                        nameText
                        if !isTeam, row.teamName != nil { teamText }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                ForEach(Array([item.gc, item.stages, item.oneDay].enumerated()), id: \.offset) { _, count in
                    Text(count == 0 ? "–" : String(count))
                        .ccFont(.s14)
                        .monospacedDigit()
                        .lineLimit(1)
                        .frame(width: WinsRankingColumns.count(wide))
                }
                Text(String(item.total))
                    .ccFont(.s14, weight: .semibold)
                    .monospacedDigit()
                    .lineLimit(1)
                    .frame(width: WinsRankingColumns.total(wide), alignment: .trailing)
            }
            .foregroundStyle(.primary)
            .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
            .padding(.vertical, ResultsTableMetrics.verticalPadding(twoLines: !splitLinks))
            .frame(minHeight: ResultsTableMetrics.minHeight(twoLines: !splitLinks))
            .contentShape(Rectangle())
        }
        .accessibilityElement(children: splitLinks ? .contain : .ignore)
        .accessibilityLabel(accessibilityText)
    }

    private var nameText: some View {
        Text(row.name).ccFont(.s14, weight: .medium).lineLimit(1)
    }

    private var teamText: some View {
        Text(row.teamName ?? "").ccFont(.s12).foregroundStyle(AppTheme.textMuted).lineLimit(1)
    }

    @ViewBuilder
    private func link<Content: View>(_ route: TeamsRoute?, @ViewBuilder content: () -> Content) -> some View {
        if let route {
            Button {
                Haptics.play(.navigation)
                onOpen(route)
            } label: {
                content()
            }
            .buttonStyle(.plain)
        } else {
            content()
        }
    }

    private var accessibilityText: String {
        [
            "\(item.rank). \(row.name)",
            isTeam ? nil : row.teamName,
            LocaleService.t("\(item.total) victorias", "\(item.total) wins"),
            LocaleService.t("\(item.gc) generales, \(item.stages) etapas, \(item.oneDay) de un día",
                            "\(item.gc) overall titles, \(item.stages) stages, \(item.oneDay) one-day races"),
        ].compactMap { $0 }.joined(separator: ", ")
    }
}

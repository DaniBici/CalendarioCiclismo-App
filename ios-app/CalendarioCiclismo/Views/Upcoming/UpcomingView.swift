import SwiftUI

/// Pantalla Próximas (Ciclocross y Carretera) en SwiftUI nativo.
/// Adapta las tres franjas de la web (`Esta semana` / `Próxima cita`,
/// `Más adelante` y `Recientes`) con el conmutador compartido `CX | Ruta`
/// (con chincheta), el botón destacado `Hoy` (Variante D) y los mismos menús
/// de filtros que Hoy.
struct UpcomingView: View {
    let discipline: HomeDiscipline
    let showsDisciplineSwitch: Bool
    let onSelectDiscipline: (HomeDiscipline) -> Void
    let onSelectToday: (_ dateKey: String?) -> Void
    let onOpenCalendar: () -> Void
    let onOpenResults: () -> Void
    let onNavigateCx: (CxDestination) -> Void
    let onNavigateRoad: (DeepLinkDestination) -> Void

    @State private var viewModel = UpcomingViewModel()
    @State private var locale = LocaleService.shared
    @State private var filterStore = RaceFilterStore.shared
    @State private var disciplineStore = HomeDisciplineStore.shared
    @State private var network = NetworkMonitor.shared
    @State private var contentWidth: CGFloat = 0
    @State private var placeholderItem: PlaceholderModalItem?
    /// Campeonatos agrupados desplegados (id del grupo), como las filas de challenge de Temporada.
    @State private var expandedRoadGroups: Set<String> = []
    @State private var placeholderCxRace: CxRace?
    /// Libro de ruta y mapa de ciclocross: abren su documento, no la ficha.
    @State private var safariURL: URL?
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    private var isWide: Bool {
        AdaptiveLayoutPolicy.feedColumns(width: contentWidth, isRegular: horizontalSizeClass == .regular) > 1
    }

    var body: some View {
        VStack(spacing: 0) {
            actionBar
            Divider()
            content
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar { toolbarItems }
        .placeholderModal(item: $placeholderItem)
        .cxPlaceholderModal($placeholderCxRace)
        .safariSheet(url: $safariURL)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width in
            contentWidth = width
        }
        .task(id: discipline) {
            AnalyticsService.shared.logScreenView(
                discipline == .cyclocross ? "upcoming_cx" : "upcoming",
                parameters: [
                    "category_filter": discipline == .cyclocross
                        ? filterStore.cx.widgetParameter
                        : filterStore.road.widgetParameter,
                ]
            )
            await viewModel.load(discipline: discipline)
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            let dayChanged = viewModel.advanceIfNewLocalDay()
            Task { await viewModel.load(discipline: discipline, force: dayChanged) }
        }
        .onChange(of: network.isOnline) { _, isOnline in
            guard isOnline else { return }
            let needsReload = (discipline == .cyclocross && (viewModel.cxError != nil || viewModel.cxRaces.isEmpty))
                || (discipline == .road && (viewModel.roadError != nil || viewModel.roadRaces.isEmpty))
            guard needsReload else { return }
            Task { await viewModel.load(discipline: discipline, force: true) }
        }
    }

    // MARK: - Barra superior (mismo componente y posición que Hoy)

    @ToolbarContentBuilder
    private var toolbarItems: some ToolbarContent {
        if #available(iOS 26, *) {
            CCToolbarItem(placement: .topBarLeading) { headerBrand }
                .sharedBackgroundVisibility(.hidden)
        } else {
            CCToolbarItem(placement: .topBarLeading) { headerBrand }
        }
        if #available(iOS 26, *) {
            CCToolbarItem(placement: .topBarTrailing) { trailingActions }
                .sharedBackgroundVisibility(.hidden)
        } else {
            CCToolbarItem(placement: .topBarTrailing) { trailingActions }
        }
    }

    private var headerBrand: some View {
        CCHeaderBrandView(showsTitle: !showsDisciplineSwitch || horizontalSizeClass == .regular)
    }

    private var trailingActions: some View {
        HStack(spacing: 4) {
            if showsDisciplineSwitch {
                HomeDisciplineSwitch(
                    selection: discipline,
                    isRoadPinned: disciplineStore.isRoadPinned,
                    onToggleRoadPin: { disciplineStore.toggleRoadPin() },
                    onSelect: onSelectDiscipline
                )
            }
            SearchButton()
            ThemeToggleButton()
            NavigationLink(value: DeepLinkDestination.settings) {
                Image(ccSymbol: "gearshape")
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .foregroundStyle(Color.primary)
            .accessibilityLabel(locale.t("Ajustes", "Settings"))
            .accessibilityHint(locale.t("Calendario iCal, notificaciones y privacidad", "iCal calendar, notifications and privacy"))
            .accessibilityIdentifier(AccessibilityID.settingsButton)
        }
    }

    // MARK: - Barra de acciones bajo el cintillo (día de hoy + «Filtros»)

    private var actionBar: some View {
        HStack(spacing: 12) {
            // Día de hoy: Próximas no tiene selector de días (ese vive en Hoy).
            // En carretera abre Calendario en su mes; en ciclocross es texto:
            // Calendario es solo de carretera.
            if discipline == .cyclocross {
                Text(DateFormatting.formatDayMonth(viewModel.todayKey))
                    .ccFont(.s14, weight: .medium)
                    .foregroundStyle(AppTheme.textMuted)
                    .lineLimit(1)
                    .frame(minHeight: 32)
            } else {
                CalendarDateButton(dateKey: viewModel.todayKey)
            }

            Spacer(minLength: 0)

            if discipline == .cyclocross {
                CxFiltersMenu { isActive in
                    RaceFiltersMenuLabel(isActive: isActive)
                }
                .tint(AppTheme.textMuted)
                .fixedSize()
            } else {
                RoadFiltersMenu { isActive in
                    RaceFiltersMenuLabel(isActive: isActive)
                }
                .tint(AppTheme.textMuted)
                .fixedSize()
            }
        }
        .padding(.horizontal, AppTheme.Layout.pageSide)
        .padding(.vertical, 6)
    }

    // MARK: - Contenido principal

    @ViewBuilder
    private var content: some View {
        let isLoaded = discipline == .cyclocross ? viewModel.cxLoaded : viewModel.roadLoaded
        let errorMessage = discipline == .cyclocross ? viewModel.cxError : viewModel.roadError
        let hasAnyData = discipline == .cyclocross ? !viewModel.cxRaces.isEmpty : !viewModel.roadRaces.isEmpty

        if !isLoaded {
            LoadingView(
                branded: true,
                showProfile: false,
                title: discipline == .cyclocross
                    ? locale.t("Próximas carreras de ciclocross", "Upcoming cyclocross races")
                    : locale.t("Próximas carreras de carretera", "Upcoming road races")
            )
        } else if let errorMessage, !hasAnyData {
            ScrollView {
                ErrorView(message: errorMessage) {
                    Task { await viewModel.load(discipline: discipline, force: true) }
                }
                .frame(maxWidth: .infinity, minHeight: 320)
            }
            .refreshable {
                await viewModel.load(discipline: discipline, force: true)
                Haptics.play(.success)
            }
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if discipline == .cyclocross {
                        cxBody(viewModel.cxSections)
                    } else {
                        roadBody(viewModel.roadSections)
                    }
                }
                .padding(.horizontal, AppTheme.Layout.pageSide)
                .padding(.top, 16)
                .padding(.bottom, 28)
            }
            .id(discipline)
            .refreshable {
                await viewModel.load(discipline: discipline, force: true)
                Haptics.play(.success)
            }
        }
    }

    // MARK: - Cuerpo Ciclocross

    @ViewBuilder
    private func cxBody(_ sections: UpcomingSections<CxRace>) -> some View {
        if sections.isEmpty {
            EmptyStateView(
                icon: "calendar.badge.clock",
                title: locale.t("Próximas", "Upcoming"),
                subtitle: locale.t("No hay carreras programadas en los próximos días.", "No races scheduled in the coming days.")
            )
            .frame(maxWidth: .infinity, minHeight: 320)
        } else {
            let hasWeek = !sections.week.isEmpty
            let hasLater = !sections.later.isEmpty
            let hasRecent = !sections.recent.isEmpty

            LazyVStack(alignment: .leading, spacing: 0) {
                if hasWeek {
                    bandHeader(
                        sections.weekIsNext
                            ? locale.t("Próxima cita", "Next event")
                            : locale.t("Esta semana", "This week"),
                        isFirst: true
                    )
                    ForEach(Array(sections.week.enumerated()), id: \.element.id) { idx, day in
                        dayHeader(dateKey: day.date, isFirstDay: idx == 0)
                        cardsGrid(day.cards) { race in
                            cxCard(
                                race,
                                countdown: UpcomingLogic.underwayText(startDateKey: UpcomingLogic.cxSpan(race).start, todayKey: viewModel.todayKey),
                                underway: UpcomingLogic.isUnderway(startDateKey: UpcomingLogic.cxSpan(race).start, todayKey: viewModel.todayKey)
                            )
                        }
                        if !day.grouped.isEmpty {
                            GroupedRacesLine(
                                countLabel: day.grouped.count == 1
                                    ? locale.t("1 prueba nacional más", "1 more national race")
                                    : locale.t("\(day.grouped.count) pruebas nacionales más", "\(day.grouped.count) more national races"),
                                items: day.grouped.map { race in
                                    GroupedRaceItem(
                                        id: race.id,
                                        name: CyclocrossPresentation.name(race),
                                        clickable: UpcomingLogic.cxHasInfo(race)
                                    )
                                },
                                onTapCount: { onSelectToday(day.date) },
                                onTapRace: { id in
                                    if let race = day.grouped.first(where: { $0.id == id }) {
                                        openCxRace(race, anchor: "programme")
                                    }
                                }
                            )
                            .padding(.top, 8)
                        }
                    }
                }

                if hasLater {
                    bandHeader(locale.t("Más adelante", "Later"), isFirst: !hasWeek)
                    if let span = UpcomingLogic.featureSpan(sections.later.feature.map { UpcomingLogic.cxSpan($0) }) {
                        VStack(alignment: .leading, spacing: 0) {
                            featureHeader(span)
                            cardsGrid(sections.later.feature) { race in
                                cxCard(race, countdown: nil, showSpan: !span.range)
                            }
                        }
                        .padding(.bottom, sections.later.rows.isEmpty ? 0 : 12)
                    }
                    if !sections.later.rows.isEmpty {
                        compactListSurface {
                            ForEach(Array(sections.later.rows.enumerated()), id: \.element.id) { idx, race in
                                if idx > 0 { Divider().overlay(AppTheme.border) }
                                cxCompactRow(race, recent: false)
                            }
                        }
                    }
                    bandFooterButton(locale.t("Calendario completo", "Full calendar")) {
                        onSelectToday(nil)
                    }
                }

                if hasRecent {
                    bandHeader(locale.t("Recientes", "Recent"), isFirst: !hasWeek && !hasLater)
                    compactListSurface {
                        ForEach(Array(sections.recent.enumerated()), id: \.element.id) { idx, race in
                            if idx > 0 { Divider().overlay(AppTheme.border) }
                            cxCompactRow(race, recent: true)
                        }
                    }
                    bandFooterButton(locale.t("Todos los resultados", "All results")) {
                        onOpenResults()
                    }
                }
            }
        }
    }

    // MARK: - Cuerpo Carretera

    @ViewBuilder
    private func roadBody(_ sections: UpcomingSections<UpcomingRoadEvent>) -> some View {
        if sections.isEmpty {
            EmptyStateView(
                icon: "calendar.badge.clock",
                title: locale.t("Próximas", "Upcoming"),
                subtitle: locale.t("No hay carreras programadas en los próximos días.", "No races scheduled in the coming days.")
            )
            .frame(maxWidth: .infinity, minHeight: 320)
        } else {
            let hasWeek = !sections.week.isEmpty
            let hasLater = !sections.later.isEmpty
            let hasRecent = !sections.recent.isEmpty

            LazyVStack(alignment: .leading, spacing: 0) {
                if hasWeek {
                    bandHeader(
                        sections.weekIsNext
                            ? locale.t("Próxima cita", "Next event")
                            : locale.t("Esta semana", "This week"),
                        isFirst: true
                    )
                    ForEach(Array(sections.week.enumerated()), id: \.element.id) { idx, day in
                        dayHeader(dateKey: day.date, isFirstDay: idx == 0)
                        cardsGrid(day.cards) { event in
                            roadCard(
                                event,
                                countdown: nil,
                                underway: UpcomingLogic.isUnderway(startDateKey: event.startDate, todayKey: viewModel.todayKey),
                                dateKey: day.date
                            )
                        }
                        if !day.grouped.isEmpty {
                            GroupedRacesLine(
                                countLabel: day.grouped.count == 1
                                    ? locale.t("1 prueba más", "1 more race")
                                    : locale.t("\(day.grouped.count) pruebas más", "\(day.grouped.count) more races"),
                                items: day.grouped.map { event in
                                    GroupedRaceItem(
                                        id: event.id,
                                        name: event.localizedName,
                                        clickable: event.isGroup || UpcomingLogic.roadHasInfo(event)
                                    )
                                },
                                onTapCount: { onSelectToday(day.date) },
                                onTapRace: { id in
                                    if let event = day.grouped.first(where: { $0.id == id }) {
                                        // Un campeonato agrupado lleva al día en Hoy, donde están todas sus pruebas.
                                        if event.isGroup { onSelectToday(day.date) } else { openRoadRace(event) }
                                    }
                                }
                            )
                            .padding(.top, 8)
                        }
                    }
                }

                if hasLater {
                    bandHeader(locale.t("Más adelante", "Later"), isFirst: !hasWeek)
                    if let span = UpcomingLogic.featureSpan(sections.later.feature.map { (start: $0.startDate, end: $0.endDate) }) {
                        VStack(alignment: .leading, spacing: 0) {
                            featureHeader(span)
                            cardsGrid(sections.later.feature) { event in
                                roadCard(event, countdown: nil, showSpan: !span.range)
                            }
                        }
                        .padding(.bottom, sections.later.rows.isEmpty ? 0 : 12)
                    }
                    if !sections.later.rows.isEmpty {
                        compactListSurface {
                            ForEach(Array(sections.later.rows.enumerated()), id: \.element.id) { idx, event in
                                if idx > 0 { Divider().overlay(AppTheme.border) }
                                roadCompactRow(event, recent: false)
                            }
                        }
                    }
                    bandFooterButton(locale.t("Calendario completo", "Full calendar")) {
                        onOpenCalendar()
                    }
                }

                if hasRecent {
                    bandHeader(locale.t("Recientes", "Recent"), isFirst: !hasWeek && !hasLater)
                    compactListSurface {
                        ForEach(Array(sections.recent.enumerated()), id: \.element.id) { idx, event in
                            if idx > 0 { Divider().overlay(AppTheme.border) }
                            roadCompactRow(event, recent: true)
                        }
                    }
                    bandFooterButton(locale.t("Todos los resultados", "All results")) {
                        onOpenResults()
                    }
                }
            }
        }
    }

    // MARK: - Cabeceras de franja y día

    @ViewBuilder
    private func bandHeader(_ title: String, isFirst: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if !isFirst {
                Spacer().frame(height: 20)
                Rectangle()
                    .fill(AppTheme.border)
                    .frame(height: 1)
                Spacer().frame(height: 12)
            }
            Text(title)
                .ccFont(.s20, weight: .semibold)
                .foregroundStyle(AppTheme.textPrimary)
                .padding(.bottom, 6)
                .accessibilityAddTraits(.isHeader)
        }
    }

    private func dayHeader(dateKey: String, isFirstDay: Bool) -> some View {
        let isToday = dateKey == viewModel.todayKey
        let primary = isToday ? locale.t("Hoy", "Today") : UpcomingLogic.weekdayDay(dateKey)
        let secondary = isToday
            ? UpcomingLogic.weekdayDay(dateKey)
            : UpcomingLogic.whenText(dateKey: dateKey, todayKey: viewModel.todayKey)

        return HStack(spacing: 6) {
            Text(primary)
                .ccFont(.s13, weight: .semibold)
                .foregroundStyle(isToday ? AppTheme.accentText : AppTheme.textPrimary)
            MetaSeparatorView()
            Text(secondary)
                .ccFont(.s13, weight: .semibold)
                .foregroundStyle(AppTheme.textMuted)
        }
        .padding(.top, isFirstDay ? 4 : 18)
        .padding(.bottom, 6)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    /// Cabecera de la destacada de «Más adelante», como la de un día de «Esta semana»: la fecha (o el rango) y la cuenta atrás.
    private func featureHeader(_ span: UpcomingLogic.FeatureSpan) -> some View {
        HStack(spacing: 6) {
            Text(UpcomingLogic.featureDate(start: span.start, end: span.end))
                .ccFont(.s13, weight: .semibold)
                .foregroundStyle(AppTheme.textPrimary)
            MetaSeparatorView()
            Text(UpcomingLogic.whenText(dateKey: span.start, todayKey: viewModel.todayKey))
                .ccFont(.s13, weight: .semibold)
                .foregroundStyle(AppTheme.textMuted)
        }
        .padding(.top, 4)
        .padding(.bottom, 6)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    /// En ancho, dos columnas con la misma altura en cada fila: la fila toma
    /// el alto de la ficha más alta, como en Hoy.
    @ViewBuilder
    private func cardsGrid<Item: Identifiable, Card: View>(
        _ items: [Item],
        @ViewBuilder card: @escaping (Item) -> Card
    ) -> some View {
        if isWide && items.count > 1 {
            let rows = AdaptiveLayoutPolicy.rows(items, columns: 2)
            LazyVStack(spacing: 12) {
                ForEach(rows) { row in
                    HStack(alignment: .top, spacing: 12) {
                        ForEach(row.items) { item in
                            card(item)
                                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                        }
                        if row.items.count < 2 {
                            Color.clear.frame(maxWidth: .infinity, maxHeight: 0)
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }
            }
        } else {
            LazyVStack(spacing: 12) {
                ForEach(items) { item in card(item) }
            }
        }
    }

    private func compactListSurface<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        VStack(spacing: 0) {
            content()
        }
        .ccCardSurface()
    }

    private func bandFooterButton(_ label: String, action: @escaping () -> Void) -> some View {
        HStack {
            Spacer()
            Button {
                Haptics.play(.navigation)
                action()
            } label: {
                Text(label)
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
        .padding(.top, 12)
    }

    // MARK: - Tarjeta Ciclocross

    private func cxCard(_ race: CxRace, countdown: String?, underway: Bool = false, showSpan: Bool = true) -> some View {
        let name = CyclocrossPresentation.name(race)
        let badge = CyclocrossPresentation.raceClass(race.raceClass)
        let logoUrl = UpcomingLogic.cxEffectiveLogoUrl(race)
        let flagIsLogo = UpcomingLogic.cxFlagIsLogo(race)
        let materials = UpcomingLogic.withUnderwayResults(
            UpcomingLogic.cxMaterials(race, coverage: cxCoverage(race)),
            underway: underway,
            hasInfo: UpcomingLogic.cxHasInfo(race),
            hasResults: CyclocrossLogic.hasClassifications(race)
        )
        let clickable = UpcomingLogic.cxHasInfo(race)

        return HStack(alignment: .center, spacing: 12) {
            cardLogoBlock(
                logoUrl: logoUrl,
                countryCode: race.countryCode,
                flagIsLogo: flagIsLogo,
                showsFlag: !(race.countryCode ?? "").isEmpty
            )

            VStack(alignment: .leading, spacing: 4) {
                tappableIf(clickable, action: { openCxRace(race, anchor: "programme") }) {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 6) {
                            Text(name)
                                .ccFont(.s16, weight: .semibold)
                                .foregroundStyle(AppTheme.textPrimary)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            CategoryBadge(category: badge, height: 20)
                                .fixedSize()
                            Spacer(minLength: 0)
                        }
                        if let sub = cxSubLine(race, countdown: countdown, underway: underway, showSpan: showSpan) {
                            sub
                                .ccFont(.s13)
                                .lineLimit(1)
                                .truncationMode(.tail)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }

                if !materials.isEmpty {
                    FlowLayout(spacing: 6) {
                        ForEach(materials) { material in
                            materialButton(material, clickable: clickable) {
                                openCxMaterial(race, kind: material.kind)
                            }
                        }
                    }
                    .padding(.top, 2)
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .ccCardSurface()
    }

    private func cxSubLine(_ race: CxRace, countdown: String?, underway: Bool = false, showSpan: Bool = true) -> Text? {
        var parts: [Text] = []
        if let tournament = race.tournament {
            let fullName = LocaleService.isEnglish
                ? (tournament.nameEn?.isEmpty == false ? tournament.nameEn! : tournament.name)
                : tournament.name
            let tName = isWide ? fullName : (UpcomingLogic.shortTournamentName(tournament) ?? fullName)
            var tText = Text(verbatim: tName)
                .fontWeight(.semibold)
                .foregroundStyle(AppTheme.textPrimary)
            if let round = viewModel.cxRounds[race.id] {
                tText = tText + Text(verbatim: " (\(round.n)/\(round.total))")
                    .fontWeight(.regular)
                    .foregroundStyle(AppTheme.textMuted)
            }
            parts.append(tText)
        }
        if let venue = CyclocrossPresentation.venueLabel(race) {
            parts.append(Text(verbatim: venue).foregroundStyle(AppTheme.textMuted))
        }
        let span = UpcomingLogic.cxSpan(race)
        // Con la prueba en marcha, el rango de días lo sustituye «En marcha» (countdown).
        // Con el rango ya en la cabecera de la destacada (`showSpan` falso), la tarjeta no lo repite.
        let spanLabel = underway || !showSpan ? "" : UpcomingLogic.spanText(start: span.start, end: span.end)
        if !spanLabel.isEmpty {
            parts.append(Text(verbatim: spanLabel).foregroundStyle(AppTheme.textMuted))
        }
        let catCount = race.categories.filter { CyclocrossLogic.categories.contains($0.category) }.count
        if catCount > 0 {
            let catText = catCount == 1
                ? locale.t("1 categoría", "1 category")
                : locale.t("\(catCount) categorías", "\(catCount) categories")
            parts.append(Text(verbatim: catText).foregroundStyle(AppTheme.textMuted))
        }
        if let countdown, !countdown.isEmpty {
            parts.append(Text(verbatim: countdown).fontWeight(.semibold).foregroundStyle(AppTheme.textMuted))
        }
        return MetaSeparator.joined(parts)
    }

    // MARK: - Tarjeta Carretera

    private func roadCard(_ event: UpcomingRoadEvent, countdown: String?, underway: Bool = false, dateKey: String? = nil, showSpan: Bool = true) -> some View {
        let name = event.localizedName
        let flagIsLogo = UpcomingLogic.roadFlagIsLogo(event)
        let showsFlag = UpcomingLogic.roadShowsFlag(event)
        let materials = event.isGroup ? [] : UpcomingLogic.withUnderwayResults(
            UpcomingLogic.roadMaterials(event, coverage: roadCoverage(event), todayKey: viewModel.todayKey),
            underway: underway,
            // Con ficha: sin jornadas, la tarjeta abre la lista y no hay Resultados.
            hasInfo: !event.days.isEmpty,
            hasResults: viewModel.roadResultRaceIds.contains(event.race.id),
            standings: roadStandings(event)
        )
        let femaleMark = UpcomingLogic.roadNeedsFemaleMark(event, femaleOnlyFilter: filterStore.road.femaleOnly)
        let badgeLabel: String? = event.uciCategory.map { femaleMark ? "\($0) ♀" : $0 }
        let isGroup = event.isGroup
        let expanded = expandedRoadGroups.contains(event.id)
        let clickable = isGroup || UpcomingLogic.roadHasInfo(event)

        return VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .center, spacing: 12) {
            cardLogoBlock(
                logoUrl: event.logoUrl,
                countryCode: event.countryCode,
                flagIsLogo: flagIsLogo,
                showsFlag: showsFlag
            )

            VStack(alignment: .leading, spacing: 4) {
                tappableIf(clickable, action: { if isGroup { toggleRoadGroup(event) } else { openRoadRace(event) } }) {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 6) {
                            Text(name)
                                .ccFont(.s16, weight: .semibold)
                                .foregroundStyle(AppTheme.textPrimary)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            CategoryBadge(category: badgeLabel, height: 20)
                                .fixedSize()
                            if isGroup { roadGroupChevron(expanded) }
                            Spacer(minLength: 0)
                        }
                        if let sub = roadSubLine(event, countdown: countdown, dateKey: dateKey, showSpan: showSpan) {
                            sub
                                .ccFont(.s13)
                                .lineLimit(1)
                                .truncationMode(.tail)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }

                if !materials.isEmpty {
                    FlowLayout(spacing: 6) {
                        ForEach(materials) { material in
                            materialButton(material, clickable: clickable) {
                                openRoadMaterial(event, kind: material.kind)
                            }
                        }
                    }
                    .padding(.top, 2)
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 12)
        if isGroup && expanded { roadGroupMembers(event, recent: false) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .ccCardSurface()
    }

    /// Bajo la cabecera de un día (`dateKey`), la etapa de ese día («Etapa 3», «Etapa 3A/3B», «Prólogo», «Descanso»);
    /// sin día (la destacada de «Más adelante») o sin jornada numerada ese día, el recuento de etapas.
    private func roadSubLine(_ event: UpcomingRoadEvent, countdown: String?, dateKey: String? = nil, showSpan: Bool = true) -> Text? {
        var parts: [Text] = []
        let spanLabel = showSpan ? UpcomingLogic.spanText(start: event.startDate, end: event.endDate) : ""
        if !spanLabel.isEmpty {
            parts.append(Text(verbatim: spanLabel).fontWeight(.bold).foregroundStyle(AppTheme.textPrimary))
        }
        let stageCount = event.liveDays.count
        if event.isStageRace && stageCount > 0 {
            let label: String
            switch dateKey.map({ UpcomingLogic.roadStagesOnDate(event, dateKey: $0) }) ?? .count {
            case .rest:
                label = locale.t("Descanso", "Rest day")
            case .stages(let list):
                label = UpcomingLogic.roadStagesText(list, stage: locale.t("Etapa", "Stage"), prologue: locale.t("Prólogo", "Prologue"))
            case .count:
                label = stageCount == 1
                    ? locale.t("1 etapa", "1 stage")
                    : locale.t("\(stageCount) etapas", "\(stageCount) stages")
            }
            parts.append(Text(verbatim: label).foregroundStyle(AppTheme.textMuted))
        }
        if let countdown, !countdown.isEmpty {
            parts.append(Text(verbatim: countdown).fontWeight(.semibold).foregroundStyle(AppTheme.textMuted))
        }
        return MetaSeparator.joined(parts)
    }

    // MARK: - Filas compactas (Más adelante y Recientes)

    private func cxCompactRow(_ race: CxRace, recent: Bool) -> some View {
        let span = UpcomingLogic.cxSpan(race)
        // Recientes no lleva cuenta atrás: cuántos días hace que se disputó no importa; el trofeo queda en el extremo derecho.
        let refDate = span.start
        let name = CyclocrossPresentation.name(race)
        let badge = CyclocrossPresentation.raceClass(race.raceClass)
        let logoUrl = UpcomingLogic.cxEffectiveLogoUrl(race)
        let flagIsLogo = UpcomingLogic.cxFlagIsLogo(race)
        let clickable = UpcomingLogic.cxHasInfo(race)
        let materials: [UpcomingMaterial] = recent
            ? [UpcomingMaterial(kind: .results, label: locale.t("Resultados", "Results"))]
            : UpcomingLogic.cxMaterials(race, coverage: cxCoverage(race))

        return Group {
            if isWide {
                HStack(alignment: .center, spacing: 10) {
                    Text(UpcomingLogic.rowDate(start: span.start, end: span.end))
                        .ccFont(.s13, weight: .semibold)
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(2)
                        .frame(width: 86, alignment: .leading)

                    rowLogoBlock(logoUrl: logoUrl, countryCode: race.countryCode, flagIsLogo: flagIsLogo, showsFlag: !(race.countryCode ?? "").isEmpty)

                    tappableIf(clickable, action: { openCxRace(race, anchor: recent ? nil : "programme") }) {
                        HStack(spacing: 6) {
                            Text(name)
                                .ccFont(.s14, weight: .semibold)
                                .foregroundStyle(AppTheme.textPrimary)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            CategoryBadge(category: badge, height: 18)
                                .fixedSize()
                            if let place = cxRowPlace(race, abbreviated: false) {
                                place
                                    .ccFont(.s13)
                                    .lineLimit(1)
                                    .truncationMode(.tail)
                            }
                            if !flagIsLogo, !(race.countryCode ?? "").isEmpty {
                                CountryFlag(countryCode: race.countryCode, width: 16, outlined: true)
                            }
                            Spacer(minLength: 0)
                        }
                    }

                    rowMaterialsStrip(materials, clickable: clickable) { kind in
                        openCxMaterial(race, kind: kind)
                    }

                    if !recent {
                        Text(UpcomingLogic.whenText(dateKey: refDate, todayKey: viewModel.todayKey))
                            .ccFont(.s12, weight: .semibold)
                            .foregroundStyle(AppTheme.textMuted)
                            .monospacedDigit()
                            .lineLimit(1)
                            .frame(width: 82, alignment: .trailing)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
            } else {
                HStack(alignment: .center, spacing: 8) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(UpcomingLogic.rowDateShort(start: span.start, end: span.end))
                            .ccFont(.s13, weight: .semibold)
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(2)
                        if !recent {
                            Text(UpcomingLogic.whenTextLowercase(dateKey: refDate, todayKey: viewModel.todayKey))
                                .ccFont(.s12, weight: .regular)
                                .foregroundStyle(AppTheme.textMuted)
                                .monospacedDigit()
                                .lineLimit(1)
                        }
                    }
                    .frame(width: 71, alignment: .leading)

                    rowLogoBlock(logoUrl: logoUrl, countryCode: race.countryCode, flagIsLogo: flagIsLogo, showsFlag: !(race.countryCode ?? "").isEmpty)

                    tappableIf(clickable, action: { openCxRace(race, anchor: recent ? nil : "programme") }) {
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 5) {
                                Text(name)
                                    .ccFont(.s14, weight: .semibold)
                                    .foregroundStyle(AppTheme.textPrimary)
                                    .lineLimit(1)
                                    .truncationMode(.tail)
                                CategoryBadge(category: badge, height: 18)
                                    .fixedSize()
                                Spacer(minLength: 0)
                            }
                            let place = cxRowPlace(race, abbreviated: true)
                            let showEndFlag = !flagIsLogo && !(race.countryCode ?? "").isEmpty
                            if place != nil || showEndFlag {
                                HStack(spacing: 5) {
                                    if let place {
                                        place
                                            .ccFont(.s12)
                                            .lineLimit(1)
                                            .truncationMode(.tail)
                                    }
                                    if showEndFlag {
                                        CountryFlag(countryCode: race.countryCode, width: 15, outlined: true)
                                    }
                                    Spacer(minLength: 0)
                                }
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    // En pantalla estrecha, Más adelante no lleva iconos de materiales; Recientes conserva Resultados.
                    if recent {
                        rowMaterialsStrip(materials, clickable: clickable) { kind in
                            openCxMaterial(race, kind: kind)
                        }
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 9)
            }
        }
    }

    private func cxRowPlace(_ race: CxRace, abbreviated: Bool) -> Text? {
        var parts: [Text] = []
        if let tournament = race.tournament {
            let fullName = LocaleService.isEnglish
                ? (tournament.nameEn?.isEmpty == false ? tournament.nameEn! : tournament.name)
                : tournament.name
            let tName = abbreviated
                ? (UpcomingLogic.shortTournamentName(tournament) ?? fullName)
                : fullName
            var tText = Text(verbatim: tName).foregroundStyle(AppTheme.textMuted)
            if let round = viewModel.cxRounds[race.id] {
                tText = tText + Text(verbatim: " (\(round.n)/\(round.total))")
                    .fontWeight(.regular)
                    .foregroundStyle(AppTheme.textMuted)
            }
            parts.append(tText)
        }
        if let venue = CyclocrossPresentation.venueLabel(race) {
            parts.append(Text(verbatim: venue).foregroundStyle(AppTheme.textMuted))
        }
        return MetaSeparator.joined(parts)
    }

    private func roadCompactRow(_ event: UpcomingRoadEvent, recent: Bool, memberName: String? = nil) -> some View {
        let refDate = event.startDate
        let isGroup = event.isGroup
        let expanded = expandedRoadGroups.contains(event.id)
        // Una prueba del desplegable lleva solo su nombre («CRI femenina»).
        let name = memberName ?? event.localizedName
        let flagIsLogo = UpcomingLogic.roadFlagIsLogo(event)
        let showsFlag = UpcomingLogic.roadShowsFlag(event)
        let femaleMark = UpcomingLogic.roadNeedsFemaleMark(event, femaleOnlyFilter: filterStore.road.femaleOnly)
        let badgeLabel: String? = event.uciCategory.map { femaleMark ? "\($0) ♀" : $0 }
        let clickable = isGroup || UpcomingLogic.roadHasInfo(event, recent: recent)
        let materials: [UpcomingMaterial] = isGroup ? [] : recent
            ? [UpcomingMaterial(kind: .results, label: locale.t("Resultados", "Results"))]
            : UpcomingLogic.roadMaterials(event, coverage: roadCoverage(event), todayKey: viewModel.todayKey)

        return VStack(alignment: .leading, spacing: 0) {
        Group {
            if isWide {
                HStack(alignment: .center, spacing: 10) {
                    Text(UpcomingLogic.rowDate(start: event.startDate, end: event.endDate))
                        .ccFont(.s13, weight: .semibold)
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(2)
                        .frame(width: 86, alignment: .leading)

                    rowLogoBlock(logoUrl: event.logoUrl, countryCode: event.countryCode, flagIsLogo: flagIsLogo, showsFlag: showsFlag)

                    tappableIf(clickable, action: { if isGroup { toggleRoadGroup(event) } else if recent { openRoadResults(event) } else { openRoadRace(event) } }) {
                        HStack(spacing: 6) {
                            Text(name)
                                .ccFont(.s14, weight: .semibold)
                                .foregroundStyle(AppTheme.textPrimary)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            if memberName == nil { CategoryBadge(category: badgeLabel, height: 18).fixedSize() }
                            if !flagIsLogo && showsFlag && memberName == nil {
                                CountryFlag(countryCode: event.countryCode, width: 16, outlined: true)
                            }
                            if isGroup { roadGroupChevron(expanded) }
                            Spacer(minLength: 0)
                        }
                    }

                    rowMaterialsStrip(materials, clickable: clickable) { kind in
                        openRoadMaterial(event, kind: kind)
                    }

                    if !recent {
                        Text(UpcomingLogic.whenText(dateKey: refDate, todayKey: viewModel.todayKey))
                            .ccFont(.s12, weight: .semibold)
                            .foregroundStyle(AppTheme.textMuted)
                            .monospacedDigit()
                            .lineLimit(1)
                            .frame(width: 82, alignment: .trailing)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
            } else {
                HStack(alignment: .center, spacing: 8) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(UpcomingLogic.rowDateShort(start: event.startDate, end: event.endDate))
                            .ccFont(.s13, weight: .semibold)
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(2)
                        if !recent {
                            Text(UpcomingLogic.whenTextLowercase(dateKey: refDate, todayKey: viewModel.todayKey))
                                .ccFont(.s12, weight: .regular)
                                .foregroundStyle(AppTheme.textMuted)
                                .monospacedDigit()
                                .lineLimit(1)
                        }
                    }
                    .frame(width: 71, alignment: .leading)

                    rowLogoBlock(logoUrl: event.logoUrl, countryCode: event.countryCode, flagIsLogo: flagIsLogo, showsFlag: showsFlag)

                    tappableIf(clickable, action: { if isGroup { toggleRoadGroup(event) } else if recent { openRoadResults(event) } else { openRoadRace(event) } }) {
                        // Carretera en estrecho: nombre truncado + badge + bandera a 5 pt (salvo bandera-logo).
                        HStack(spacing: 5) {
                            Text(name)
                                .ccFont(.s14, weight: .semibold)
                                .foregroundStyle(AppTheme.textPrimary)
                                .lineLimit(1)
                                .truncationMode(.tail)
                            if memberName == nil { CategoryBadge(category: badgeLabel, height: 18).fixedSize() }
                            if !flagIsLogo && showsFlag && memberName == nil {
                                CountryFlag(countryCode: event.countryCode, width: 16, outlined: true)
                                    .fixedSize()
                            }
                            if isGroup { roadGroupChevron(expanded) }
                            Spacer(minLength: 0)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    // En pantalla estrecha, Más adelante no lleva iconos de materiales; Recientes conserva Resultados.
                    if recent {
                        rowMaterialsStrip(materials, clickable: clickable) { kind in
                            openRoadMaterial(event, kind: kind)
                        }
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 9)
            }
        }
        if isGroup && expanded { roadGroupMembers(event, recent: recent) }
        }
    }

    private func toggleRoadGroup(_ event: UpcomingRoadEvent) {
        Haptics.play(.selection)
        if expandedRoadGroups.contains(event.id) { expandedRoadGroups.remove(event.id) } else { expandedRoadGroups.insert(event.id) }
    }

    private func roadGroupChevron(_ expanded: Bool) -> some View {
        Image(ccSymbol: "chevron.right")
            .font(.cc(.caption))
            .foregroundStyle(.tertiary)
            .rotationEffect(.degrees(expanded ? 90 : 0))
            .accessibilityHidden(true)
    }

    /// Pruebas de un campeonato agrupado bajo su fila, con el nombre sin el del campeonato («CRI femenina»).
    /// Devuelve `AnyView` para cortar el ciclo de tipos opacos con `roadCompactRow`, que la llama y a la que esta llama.
    private func roadGroupMembers(_ event: UpcomingRoadEvent, recent: Bool) -> AnyView {
        AnyView(
            ForEach(UpcomingLogic.roadMemberEvents(event)) { member in
                Divider().overlay(AppTheme.border)
                roadCompactRow(member, recent: recent, memberName: SeasonChallengeLogic.nameInGroup(member.race))
                    .padding(.leading, 16)
            }
        )
    }

    // MARK: - Subcomponentes de logo y materiales

    @ViewBuilder
    private func cardLogoBlock(logoUrl: String?, countryCode: String?, flagIsLogo: Bool, showsFlag: Bool) -> some View {
        VStack(spacing: 4) {
            if flagIsLogo && showsFlag {
                CountryFlag(countryCode: countryCode, width: 28, outlined: true)
            } else {
                RaceLogo(logoUrl, size: 32, placeholder: true)
                if showsFlag {
                    CountryFlag(countryCode: countryCode, width: 18, outlined: true)
                }
            }
        }
        .frame(width: 36)
    }

    @ViewBuilder
    private func rowLogoBlock(logoUrl: String?, countryCode: String?, flagIsLogo: Bool, showsFlag: Bool) -> some View {
        Group {
            if flagIsLogo && showsFlag {
                CountryFlag(countryCode: countryCode, width: 28, outlined: true)
            } else {
                RaceLogo(logoUrl, size: 28, placeholder: true)
            }
        }
        .frame(width: 28, height: 28)
    }

    @ViewBuilder
    private func tappableIf<Content: View>(
        _ clickable: Bool,
        action: @escaping () -> Void,
        @ViewBuilder label: () -> Content
    ) -> some View {
        Button {
            Haptics.play(clickable ? .navigation : .selection)
            action()
        } label: {
            label()
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private func materialButton(_ material: UpcomingMaterial, clickable: Bool = true, action: @escaping () -> Void) -> some View {
        let chip = HStack(spacing: 5) {
            materialIcon(material.kind, size: 12)
                .foregroundStyle(materialColor(material.kind))
            Text(material.label)
                .ccFont(.s12, weight: .semibold)
                .foregroundStyle(AppTheme.textPrimary)
                .lineLimit(1)
        }
        .padding(.horizontal, 7)
        .frame(height: 22)
        .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))

        Button {
            Haptics.play(clickable ? .navigation : .selection)
            action()
        } label: {
            chip.contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private func rowMaterialsStrip(_ materials: [UpcomingMaterial], clickable: Bool = true, onTap: @escaping (UpcomingMaterialKind) -> Void) -> some View {
        if !materials.isEmpty {
            HStack(spacing: isWide ? 8 : 2) {
                ForEach(materials) { material in
                    let icon = materialIcon(material.kind, size: 15)
                        .foregroundStyle(materialColor(material.kind))
                        .frame(width: 24, height: 24)
                    Button {
                        Haptics.play(clickable ? .navigation : .selection)
                        onTap(material.kind)
                    } label: {
                        icon.contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(material.label)
                }
            }
            .fixedSize()
        }
    }

    @ViewBuilder
    private func materialIcon(_ kind: UpcomingMaterialKind, size: CGFloat) -> some View {
        switch kind {
        case .list:
            StartlistIcon(size: size)
        case .startOrder:
            Image(ccSymbol: "asset.startOrder")
                .font(.system(size: size, weight: .semibold))
        case .schedule:
            Image(ccSymbol: "clock")
                .font(.system(size: size, weight: .semibold))
        case .guide:
            Image(ccSymbol: "asset.technicalGuide")
                .font(.system(size: size, weight: .semibold))
        case .map:
            Image(ccSymbol: "map")
                .font(.system(size: size, weight: .semibold))
        case .route:
            UpcomingRouteIconShape()
                .stroke(style: StrokeStyle(lineWidth: size * 2.0 / 24, lineCap: .round, lineJoin: .round))
                .frame(width: size, height: size)
        case .profile:
            Image(ccSymbol: "mountain.2")
                .font(.system(size: size, weight: .semibold))
        case .tv:
            Image(ccSymbol: "tv")
                .font(.system(size: size, weight: .semibold))
        case .results:
            Image(ccSymbol: "trophy")
                .font(.system(size: size, weight: .semibold))
        case .videos:
            Image(ccSymbol: "play.rectangle")
                .font(.system(size: size, weight: .semibold))
        }
    }

    private func materialColor(_ kind: UpcomingMaterialKind) -> Color {
        switch kind {
        case .list: AppTheme.UpcomingMaterial.list
        case .schedule, .startOrder: AppTheme.UpcomingMaterial.schedule
        case .guide: AppTheme.UpcomingMaterial.guide
        case .map: AppTheme.UpcomingMaterial.map
        case .route: AppTheme.UpcomingMaterial.route
        case .profile: AppTheme.UpcomingMaterial.profile
        case .tv: AppTheme.UpcomingMaterial.tv
        case .results: AppTheme.UpcomingMaterial.results
        case .videos: AppTheme.UpcomingMaterial.videos
        }
    }

    /// Cobertura de una prueba CX para elegir entre TV y Vídeos, con los vídeos ya cargados.
    private func cxCoverage(_ race: CxRace) -> UpcomingCoverage {
        UpcomingLogic.cxCoverage(race, videoRaceIds: viewModel.cxVideoRaceIds, now: Date())
    }

    /// Cobertura de una prueba de carretera para elegir entre TV y Vídeos.
    private func roadCoverage(_ event: UpcomingRoadEvent) -> UpcomingCoverage {
        UpcomingLogic.roadCoverage(
            event,
            resultDayIds: viewModel.roadResultDayIds,
            videoDayIds: viewModel.roadVideoDayIds,
            now: Date()
        )
    }

    // MARK: - Acciones de navegación

    private func openCxRace(_ race: CxRace, anchor: String?) {
        guard UpcomingLogic.cxHasInfo(race) else {
            placeholderCxRace = race
            return
        }
        onNavigateCx(CxDestination(raceId: race.id, anchor: anchor, title: CyclocrossPresentation.name(race)))
    }

    private func openCxMaterial(_ race: CxRace, kind: UpcomingMaterialKind) {
        guard UpcomingLogic.cxHasInfo(race) else {
            placeholderCxRace = race
            return
        }
        switch kind {
        case .list:
            let cat = UpcomingLogic.cxFirstStartlistCategory(race)
            openCxRace(race, anchor: "inscritos-\(cat)")
        case .results:
            openCxRace(race, anchor: nil)
        case .videos:
            openCxRace(race, anchor: "videos")
        case .guide:
            // Libro de ruta: el PDF, no la ficha.
            openCxDocument(race, type: "technicalGuide")
        case .map:
            // Mapa: la imagen del documento, no la ficha.
            openCxDocument(race, type: "map")
        case .tv:
            // TV: el Programa se desplaza a su panel de TV.
            openCxRace(race, anchor: "tv")
        case .schedule, .route, .profile, .startOrder:
            openCxRace(race, anchor: "programme")
        }
    }

    /// Abre un documento propio de la prueba CX (Libro de ruta, mapa) con el
    /// mismo navegador interno que la ficha. Sin URL, cae en el programa.
    private func openCxDocument(_ race: CxRace, type: String) {
        guard let url = race.assets?.first(where: { $0.type == type })?.url
            .flatMap(CyclocrossPresentation.link) else {
            openCxRace(race, anchor: "programme")
            return
        }
        safariURL = url
    }

    private func openRoadRace(_ event: UpcomingRoadEvent) {
        // Sin jornadas publicadas pero con lista: la lista, sin aviso.
        if !event.isGroup, event.days.isEmpty,
           RaceLogic.opensStartlistDirectly(event.race, hasPublishedDays: false) {
            placeholderItem = PlaceholderModalItem(race: event.race, raceDay: nil, websiteUrl: event.race.websiteUrl, hasPublishedDays: false)
            return
        }
        guard UpcomingLogic.roadHasInfo(event) else {
            placeholderItem = PlaceholderModalItem(race: event.race, raceDay: nil, websiteUrl: event.race.websiteUrl)
            return
        }
        if let single = event.singleDay {
            onNavigateRoad(.stage(single.id))
        } else {
            onNavigateRoad(.race(UpcomingLogic.roadOpenTarget(event).id))
        }
    }

    /// «Así está la carrera» abre la General de la última etapa con datos.
    private func openRoadResults(_ event: UpcomingRoadEvent) {
        onNavigateRoad(roadStandings(event) ? .standings(event.race.id) : .results(event.race.id, nil, nil))
    }

    private func roadStandings(_ event: UpcomingRoadEvent) -> Bool {
        UpcomingLogic.roadStandings(event, resultDayIds: viewModel.roadResultDayIds, todayKey: viewModel.todayKey)
    }

    private func openRoadMaterial(_ event: UpcomingRoadEvent, kind: UpcomingMaterialKind) {
        if kind != .results && !UpcomingLogic.roadHasInfo(event) {
            placeholderItem = PlaceholderModalItem(race: event.race, raceDay: nil, websiteUrl: event.race.websiteUrl)
            return
        }
        let targetRace = UpcomingLogic.roadOpenTarget(event)
        switch kind {
        case .list:
            let listRace = event.isGroup
                ? (event.members.first { !($0.startlistImportedAt ?? "").isEmpty } ?? targetRace)
                : event.race
            onNavigateRoad(.startlist(listRace.id))
        case .startOrder:
            if let day = UpcomingLogic.roadStartOrderDay(event, todayKey: viewModel.todayKey) {
                onNavigateRoad(.startOrder(day.id))
            } else {
                onNavigateRoad(.race(targetRace.id))
            }
        case .route:
            if let day = UpcomingLogic.roadMaterialDay(event, kind: .route, todayKey: viewModel.todayKey) {
                onNavigateRoad(.stage(day.id))
            } else if let single = event.singleDay {
                onNavigateRoad(.stage(single.id))
            } else {
                onNavigateRoad(.race(targetRace.id))
            }
        case .profile:
            if let day = UpcomingLogic.roadMaterialDay(event, kind: .profile, todayKey: viewModel.todayKey) {
                onNavigateRoad(.profile(day.id))
            } else if let single = event.singleDay {
                onNavigateRoad(.profile(single.id))
            } else {
                onNavigateRoad(.race(targetRace.id))
            }
        case .tv:
            if let day = UpcomingLogic.roadMaterialDay(event, kind: .tv, todayKey: viewModel.todayKey) {
                onNavigateRoad(.stageSection(day.id, "tv"))
            } else if let single = event.singleDay {
                onNavigateRoad(.stageSection(single.id, "tv"))
            } else {
                onNavigateRoad(.race(targetRace.id))
            }
        case .videos:
            if let single = event.singleDay {
                onNavigateRoad(.stageVideos(single.id))
            } else {
                onNavigateRoad(.race(targetRace.id))
            }
        case .results:
            openRoadResults(event)
        case .schedule, .guide, .map:
            onNavigateRoad(.race(targetRace.id))
        }
    }
}

// MARK: - Icono de Recorrido (Lucide `route`, espejo exacto de js/proximas-html.js)

private struct UpcomingRouteIconShape: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 24
        let sy = rect.height / 24
        func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + x * sx, y: rect.minY + y * sy)
        }
        var p = Path()
        p.addEllipse(in: CGRect(x: rect.minX + 3 * sx, y: rect.minY + 16 * sy, width: 6 * sx, height: 6 * sy))
        p.addEllipse(in: CGRect(x: rect.minX + 15 * sx, y: rect.minY + 2 * sy, width: 6 * sx, height: 6 * sy))
        p.move(to: pt(9, 19))
        p.addLine(to: pt(17.5, 19))
        p.addArc(center: pt(17.5, 15.5), radius: 3.5 * min(sx, sy), startAngle: .degrees(90), endAngle: .degrees(-90), clockwise: true)
        p.addLine(to: pt(6.5, 12))
        p.addArc(center: pt(6.5, 8.5), radius: 3.5 * min(sx, sy), startAngle: .degrees(90), endAngle: .degrees(270), clockwise: false)
        p.addLine(to: pt(15, 5))
        return p
    }
}

// MARK: - Línea de pruebas agrupadas (máximo 2 líneas, espejo de js/prox-more-fit.js)

private struct GroupedRaceItem: Identifiable, Equatable {
    let id: String
    let name: String
    let clickable: Bool
}

/// Muestra el recuento en texto principal (negrita) + filete vertical 1 px +
/// pruebas tocables en como máximo dos líneas. Las pruebas que no caben se
/// ocultan enteras y dejan un «…» tocable al final que lleva a ese día en Hoy.
private struct GroupedRacesLine: View {
    let countLabel: String
    let items: [GroupedRaceItem]
    let onTapCount: () -> Void
    let onTapRace: (String) -> Void

    @State private var availableWidth: CGFloat = 0

    var body: some View {
        let layout = fitTwoLines(width: availableWidth)
        FlowLayout(spacing: 4) {
            Button {
                Haptics.play(.navigation)
                onTapCount()
            } label: {
                Text(countLabel)
                    .ccFont(.s13, weight: .bold)
                    .foregroundStyle(AppTheme.textPrimary)
                    .lineLimit(1)
            }
            .buttonStyle(.plain)

            MetaSeparatorView()
                .padding(.horizontal, 2)

            ForEach(Array(items.prefix(layout.visibleCount).enumerated()), id: \.element.id) { idx, item in
                let needsComma = idx < items.count - 1
                Button {
                    Haptics.play(item.clickable ? .navigation : .selection)
                    onTapRace(item.id)
                } label: {
                    Text(needsComma ? "\(item.name)," : item.name)
                        .ccFont(.s13, weight: .semibold)
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(1)
                }
                .buttonStyle(.plain)
            }

            if layout.truncated {
                Button {
                    Haptics.play(.navigation)
                    onTapCount()
                } label: {
                    Text("…")
                        .ccFont(.s13, weight: .semibold)
                        .foregroundStyle(AppTheme.textMuted)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(LocaleService.t("Ver todas en Hoy", "See all in Today"))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width in
            availableWidth = width
        }
    }

    private func fitTwoLines(width: CGFloat) -> (visibleCount: Int, truncated: Bool) {
        guard width > 0, !items.isEmpty else { return (items.count, false) }
        let boldFont = CCTypeface.uiFont(13, .bold)
        let semiFont = CCTypeface.uiFont(13, .semibold)
        let spacing: CGFloat = 4
        let sepWidth: CGFloat = 1 + 4 + spacing * 2
        let ellipsisWidth = ("…" as NSString).size(withAttributes: [.font: semiFont]).width + spacing

        let countWidth = (countLabel as NSString).size(withAttributes: [.font: boldFont]).width + 1
        var line = 1
        var x = countWidth + sepWidth

        // Primero probamos si caben todos en 2 líneas sin «…».
        var fitsAll = true
        for (idx, item) in items.enumerated() {
            let text = idx < items.count - 1 ? "\(item.name)," : item.name
            let itemW = (text as NSString).size(withAttributes: [.font: semiFont]).width + 1
            let needed = (x > 0 ? spacing : 0) + itemW
            if x + needed <= width {
                x += needed
            } else if line == 1 {
                line = 2
                x = itemW
            } else {
                fitsAll = false
                break
            }
        }
        if fitsAll { return (items.count, false) }

        // No caben todos: ajustamos dejando hueco al «…» en la línea 2.
        line = 1
        x = countWidth + sepWidth
        var count = 0
        for (idx, item) in items.enumerated() {
            let text = idx < items.count - 1 ? "\(item.name)," : item.name
            let itemW = (text as NSString).size(withAttributes: [.font: semiFont]).width + 1
            let gap = x > 0 ? spacing : 0
            if line == 1 {
                if x + gap + itemW <= width {
                    x += gap + itemW
                    count += 1
                } else {
                    line = 2
                    if itemW + ellipsisWidth <= width {
                        x = itemW
                        count += 1
                    } else {
                        break
                    }
                }
            } else {
                if x + gap + itemW + ellipsisWidth <= width {
                    x += gap + itemW
                    count += 1
                } else {
                    break
                }
            }
        }
        return (count, true)
    }
}

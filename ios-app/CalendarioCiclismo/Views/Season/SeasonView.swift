import SwiftUI

/// Vista de temporada completa — equivalente a `temporada.html` + `temporada.js`.
/// Muestra un mes por página con deslizamiento horizontal entre meses.
struct SeasonView: View {
    /// Acción del toggle Temporada↔Mes (solo cuando se renderiza dentro de
    /// `CalendarTabView`, apps 3.1). nil = sin botón de alternar.
    var switchAction: (() -> Void)? = nil
    var onOpenStage: ((String) -> Void)?
    var onOpenRace: ((Race) -> Void)?
    /// Mes en que abre (la fecha de Hoy o de Próximas); nil, el de siempre.
    private let initialMonth: CalendarMonth?
    @State private var viewModel: SeasonViewModel
    @State private var placeholderItem: PlaceholderModalItem?
    @State private var loadingOneDayRaceId: String?
    @State private var loadingStageRaceId: String?
    /// Challenges desplegados (muestran sus pruebas bajo la fila del grupo).
    @State private var expandedChallengeIds: Set<String> = []
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Mes visible en el TabView (1-12; 0 = "Todos"). Selección por mes y no
    /// por índice: al filtrar cambian las páginas disponibles y un índice
    /// pasaría a señalar otro mes.
    @State private var currentMonth: Int = 0
    /// Ya pasó a la temporada siguiente por no tener carreras el mes pedido.
    @State private var movedToNextSeason = false
    @State private var localeService = LocaleService.shared
    @State private var notifications = NotificationManager.shared
    @State private var network = NetworkMonitor.shared

    init(switchAction: (() -> Void)? = nil, onOpenStage: ((String) -> Void)? = nil,
         onOpenRace: ((Race) -> Void)? = nil, initialMonth: CalendarMonth? = nil) {
        self.switchAction = switchAction
        self.onOpenStage = onOpenStage
        self.onOpenRace = onOpenRace
        self.initialMonth = initialMonth
        let model = SeasonViewModel()
        if let initialMonth { model.year = initialMonth.year }
        _viewModel = State(initialValue: model)
    }

    var body: some View {
        VStack(spacing: 0) {
            CalendarSelectorsRow {
                yearMenu
                countryMenu
            }

            // Pills de mes — sincronizan con el TabView
            if !viewModel.racesByMonth.isEmpty {
                ScrollViewReader { pillProxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(viewModel.racesByMonth, id: \.month) { group in
                            let isSelected = currentMonth == group.month
                            let label = group.month == 0 ? localeService.t("Todos", "All") : DateFormatting.shortMonthName(group.month)
                            Button {
                                Haptics.play(.navigation)
                                currentMonth = group.month
                            } label: {
                                CalendarMonthChipLabel(label: label, isSelected: isSelected)
                            }
                            .frame(minHeight: 44)
                            .contentShape(Rectangle())
                            .accessibilityLabel(label)
                            .accessibilityAddTraits(isSelected ? [.isSelected] : [])
                            .id(group.month)
                        }
                    }
                    .padding(.horizontal)
                    .padding(.top, 2)
                    .padding(.bottom, 4)
                }
                // El mes elegido, a la vista: al abrir en un mes avanzado
                // (desde la fecha de Hoy) su chip quedaba fuera de la tira.
                .onChange(of: currentMonth) { _, month in
                    withAnimation(reduceMotion ? nil : .default) { pillProxy.scrollTo(month, anchor: .center) }
                }
                .onAppear { pillProxy.scrollTo(currentMonth, anchor: .center) }
                }
            }

            if viewModel.isFromCache {
                OfflineBanner(ageLabel: viewModel.cacheAgeLabel)
            }

            if viewModel.isLoading {
                LoadingView(branded: true, title: localeService.t("Temporada", "Season"), revealsImmediately: true)
            } else if viewModel.isUncachedOffline {
                VStack(spacing: 16) {
                    EmptyStateView(
                        icon: "icloud.slash",
                        title: localeService.t("Temporada no disponible offline", "Season not available offline"),
                        subtitle: localeService.t("Esta temporada no está guardada en tu dispositivo. Se cargará automáticamente cuando recuperes la conexión.", "This season is not saved on your device. It will load automatically when you regain connection.")
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    Button {
                        Task { await viewModel.loadSeason(force: true) }
                    } label: {
                        HStack(spacing: 4) {
                            Image(ccSymbol: "arrow.clockwise")
                                .accessibilityHidden(true)
                            Text(localeService.t("Reintentar", "Retry"))
                        }
                        .ccFont(.s14, weight: .medium)
                    }
                    .buttonStyle(.bordered)
                    .tint(.primary)
                    .accessibilityHint(localeService.t("Intenta cargar los datos de nuevo", "Try loading data again"))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let error = viewModel.error {
                ErrorView(message: error) {
                    Task { await viewModel.loadSeason(force: true) }
                }
            } else if viewModel.racesByMonth.isEmpty {
                EmptyStateView(
                    icon: "calendar.badge.exclamationmark",
                    title: localeService.t("Sin carreras", "No races"),
                    subtitle: localeService.t("No hay carreras que coincidan con los filtros seleccionados.", "No races match the selected filters.")
                )
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                TabView(selection: $currentMonth) {
                    ForEach(viewModel.racesByMonth, id: \.month) { group in
                        monthPageView(
                            month: group.month,
                            races: group.races
                        )
                        .tag(group.month)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .onChange(of: currentMonth) { _, _ in
                    Haptics.play(.navigation)
                }
                // El pager (y el scroll de cada página) llega hasta el borde
                // inferior de la pantalla, por DEBAJO de la tab bar flotante de
                // iOS 26: las cards pasan traslúcidas bajo la barra "Liquid
                // Glass" en vez de cortarse en su borde, y el sistema añade el
                // content inset para que el último ítem quede por encima de la
                // barra. Mismo comportamiento que Resultados.
                .ignoresSafeArea(.container, edges: .bottom)
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .onAppear {
            AnalyticsService.shared.logScreenView("season", parameters: [
                "year": String(viewModel.year),
                "category_filter": viewModel.filter.widgetParameter,
                "country_code": viewModel.activeCountry,
            ])
        }
        .navigationBarTitleDisplayMode(.inline)
        // Título y flecha de volver: los pone `CalendarTabView`.
        .toolbar {
            // Botones planos y neutros, como en el resto de barras.
            CCToolbarItem(placement: .topBarTrailing) {
                HStack(spacing: 14) {
                    SearchButton()
                    if let switchAction {
                        Button {
                            Haptics.play(.navigation)
                            switchAction()
                        } label: {
                            Image(ccSymbol: "calendar")
                        }
                        .accessibilityLabel(localeService.t("Cambiar a vista de mes", "Switch to month view"))
                    }
                }
            }
        }
        .onChange(of: viewModel.year) { _, newValue in
            currentMonth = 0
            Task { await viewModel.loadSeason() }
        }
        .onChange(of: notifications.pendingSeasonYear) { _, _ in
            applyPendingSeasonYear()
        }
        .placeholderModal(item: $placeholderItem)
        .task {
            // Apertura desde el cintillo con otro año: carga onChange(of: year).
            if let year = notifications.pendingSeasonYear, year != viewModel.year {
                applyPendingSeasonYear()
                return
            }
            notifications.pendingSeasonYear = nil
            await viewModel.loadSeason()
        }
        .onChange(of: network.isOnline) { _, isOnline in
            // Al recuperar la conexión se retira el banner y el aviso de
            // temporada no guardada: se vuelve a pedir sin acción del usuario.
            guard isOnline, !viewModel.isLoading,
                  viewModel.isFromCache || viewModel.isUncachedOffline else { return }
            Task { await viewModel.loadSeason(force: true) }
        }
        .onChange(of: viewModel.displayedYear) { _, _ in
            // Una temporada publicada desde la caché, sin pasar por la carga,
            // sitúa el mes visible igual que una descargada.
            guard !viewModel.isLoading, !viewModel.racesByMonth.isEmpty else { return }
            settleMonth()
        }
        .onChange(of: viewModel.isLoading) { _, newValue in
            if !newValue && !viewModel.racesByMonth.isEmpty {
                AccessibilityAnnouncement.announce(LocaleService.t("Temporada \(viewModel.year) cargada", "Season \(viewModel.year) loaded"))
                settleMonth()
            }
        }
        .onChange(of: viewModel.filter) { _, _ in
            syncMonth()
        }
        .onChange(of: viewModel.activeCountry) { _, _ in
            syncMonth()
        }
    }

    // MARK: - Month page

    /// Un elemento de la lista de Temporada: una carrera real, un challenge o un
    /// campeonato (sus pruebas en una fila, como la web) o la fila sintética de
    /// Campeonatos Nacionales (que colapsa las CN de su pantalla, como la web).
    private enum SeasonRow: Identifiable {
        case entry(SeasonEntry)
        case championships
        var id: String {
            switch self {
            case .entry(let entry): return entry.id
            case .championships: return "__championships__"
            }
        }
    }

    /// Agrupa challenges y campeonatos e intercala la fila de Campeonatos (si procede)
    /// entre las carreras de un mes, ordenada por la fecha de inicio de la
    /// semana de Campeonatos. Solo se inserta en el mes que contiene esa semana
    /// (junio).
    private func rows(for races: [Race], month: Int) -> [SeasonRow] {
        let entries = SeasonChallengeLogic.entries(races: races, groups: viewModel.seasonGroups)
        var items = entries.map { SeasonRow.entry($0) }
        guard viewModel.hasChampionships, month == viewModel.championshipsMonth else {
            return items
        }
        let champDate = viewModel.championshipsSortDate
        // Posición = primera entrada cuya fecha de inicio es posterior a la semana
        // de Campeonatos (las carreras ya vienen ordenadas por startDate).
        let insertAt = entries.firstIndex { ($0.startDate ?? "") > champDate } ?? entries.count
        items.insert(.championships, at: insertAt)
        return items
    }

    @ViewBuilder
    private func monthPageView(month: Int, races: [Race]) -> some View {
        ScrollView {
            // VStack y no LazyVStack: cada elemento es una tarjeta mensual
            // completa, de alturas muy distintas, y la pila perezosa estimaba
            // mal las aún no pintadas; en «Todos» el desplazamiento podía
            // quedarse sin llegar al principio hasta regenerar la lista.
            VStack(alignment: .leading, spacing: 0) {
                if month == 0 {
                    // Página "Todos": todas las carreras filtradas agrupadas por
                    // mes con su propia cabecera. Respeta el mismo orden que
                    // las páginas mensuales individuales.
                    ForEach(allPageGroups(from: races), id: \.month) { group in
                        monthSection(month: group.month, races: group.races)
                    }
                } else {
                    monthSection(month: month, races: races)
                }

                Color.clear.frame(height: 16)
            }
            .padding(.horizontal)
        }
        .background(AppTheme.background)
        .accessibilityIdentifier("season_race_list")
    }

    /// Un mes: rótulo en gris (13 seminegrita, como las demás fechas de grupo)
    /// y sus carreras en una sola superficie de tarjeta, con las filas
    /// separadas por un filete (`.temporada-races` de la web).
    @ViewBuilder
    private func monthSection(month: Int, races: [Race]) -> some View {
        Text(DateFormatting.formatMonthYear(year: viewModel.year, month: month - 1))
            .ccFont(.s12, weight: .semibold)
            .foregroundStyle(AppTheme.textMuted)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 16)
            .padding(.bottom, 8)
            .accessibilityAddTraits(.isHeader)

        let items = rows(for: races, month: month)
        VStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.element.id) { index, row in
                if index > 0 { Divider() }
                seasonRowView(row)
            }
        }
        .ccCardSurface()
    }

    /// Selector de año (menú nativo).
    private var yearMenu: some View {
        Menu {
            Picker(localeService.t("Año", "Year"), selection: $viewModel.year) {
                ForEach(viewModel.availableYears, id: \.self) { year in
                    Text(String(year)).tag(year)
                }
            }
        } label: {
            CalendarSelectorLabel(icon: "calendar", label: String(viewModel.year))
        }
        .accessibilityLabel("\(LocaleService.t("Año", "Year")) \(viewModel.year)")
        .accessibilityHint(LocaleService.t("Cambia de año", "Changes the year"))
        .accessibilityIdentifier(AccessibilityID.yearPicker)
        .accessibilityInputLabels(LocaleService.t("Año|Cambiar año", "Year|Change year").components(separatedBy: "|"))
    }

    /// Selector de país (menú nativo).
    private var countryMenu: some View {
        Menu {
            Picker(localeService.t("País", "Country"), selection: $viewModel.activeCountry) {
                Text(localeService.t("Todos los países", "All countries")).tag("all")
                ForEach(viewModel.availableCountries, id: \.code) { country in
                    Text(country.label).tag(country.code)
                }
            }
        } label: {
            CalendarSelectorLabel(
                icon: "globe",
                label: viewModel.activeCountry == "all" ? localeService.t("País", "Country") : viewModel.activeCountry.uppercased()
            )
        }
        .accessibilityLabel(viewModel.activeCountry == "all" ? localeService.t("Todos los países", "All countries") : "\(localeService.t("País", "Country")): \(AccessibilityCountryNames.name(for: viewModel.activeCountry) ?? viewModel.activeCountry)")
        .accessibilityHint(LocaleService.t("Filtra por país", "Filters by country"))
        .accessibilityIdentifier(AccessibilityID.countryPicker)
        .accessibilityInputLabels(LocaleService.t("País|Filtrar país", "Country|Filter country").components(separatedBy: "|"))
    }

    /// Agrupa las carreras de la página "Todos" por mes calendario, ordenadas.
    private func allPageGroups(from races: [Race]) -> [(month: Int, races: [Race])] {
        viewModel.groupedByMonth(races)
    }

    @ViewBuilder
    private func seasonRowView(_ row: SeasonRow) -> some View {
        switch row {
        case .entry(.race(let race)):
            raceRowView(race: race)
        case .entry(.challenge(let group, let races)):
            challengeRowView(group: group, races: races)
        case .championships:
            NavigationLink(value: ChampionshipsRoute()) {
                SeasonChampionshipsRow()
            }
            .buttonStyle(CalendarPressStyle())
            .simultaneousGesture(TapGesture().onEnded { Haptics.play(.navigation) })
        }
    }

    // MARK: - Challenge row

    /// Fila del challenge: al pulsarla despliega sus pruebas, cada una con su
    /// navegación habitual.
    @ViewBuilder
    private func challengeRowView(group: ChallengeGroup, races: [Race]) -> some View {
        let expanded = expandedChallengeIds.contains(group.id)
        VStack(spacing: 0) {
            Button {
                Haptics.play(.selection)
                withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) {
                    if expanded { expandedChallengeIds.remove(group.id) } else { expandedChallengeIds.insert(group.id) }
                }
            } label: {
                SeasonChallengeRow(
                    group: group,
                    races: races,
                    displayName: challengeDisplayName(group),
                    showFemale: showFemaleIndicator(for: group),
                    expanded: expanded
                )
            }
            .buttonStyle(CalendarPressStyle())
            .accessibilityLabel("\(group.name), \(races.count) \(localeService.t("carreras", "races"))")
            .accessibilityValue(expanded ? localeService.t("Desplegado", "Expanded") : localeService.t("Plegado", "Collapsed"))
            .accessibilityHint(localeService.t("Muestra sus carreras", "Shows its races"))

            if expanded {
                ForEach(races) { race in
                    Divider().padding(.leading, 16)
                    raceRowView(race: race, inGroup: true)
                        .padding(.leading, 16)
                }
            }
        }
        // Las pruebas aparecen en su sitio definitivo mientras las filas de
        // debajo aún bajan: sin recorte se pintaban encima de ellas durante
        // la animación. El grupo se recorta a su alto animado y las pruebas
        // se descubren al ritmo del despliegue (y se ocultan al plegar).
        .clipped()
    }

    private func challengeDisplayName(_ group: ChallengeGroup) -> String {
        if viewModel.filter.femaleOnly, group.gender == "female" {
            return RaceLogic.cleanFeminineDisplayName(group.name)
        }
        return group.name
    }

    private func showFemaleIndicator(for group: ChallengeGroup) -> Bool {
        if viewModel.filter.femaleOnly { return false }
        return group.gender == "female" && !RaceLogic.nameImpliesFemale(group.name)
    }

    // MARK: - Race row

    @ViewBuilder
    private func raceRowView(race: Race, inGroup: Bool = false) -> some View {
        if race.isOneDay {
            Button {
                Haptics.play(.navigation)
                Task { await handleOneDayRaceTap(race) }
            } label: {
                SeasonRaceRow(
                    race: race,
                    displayName: displayName(for: race, inGroup: inGroup),
                    showFemale: showFemaleIndicator(for: race)
                )
            }
            .buttonStyle(CalendarPressStyle())
            .disabled(loadingOneDayRaceId == race.id)
            .id(race.id)
            .accessibilityLabel(AccessibilityRaceDescription.seasonRaceLabel(race: race))
            .accessibilityHint(LocaleService.t("Muestra el detalle", "Shows the detail"))
        } else {
            Button {
                Haptics.play(.navigation)
                Task { await handleStageRaceTap(race) }
            } label: {
                SeasonRaceRow(
                    race: race,
                    displayName: displayName(for: race, inGroup: inGroup),
                    showFemale: showFemaleIndicator(for: race)
                )
            }
            .buttonStyle(CalendarPressStyle())
            .disabled(loadingStageRaceId == race.id)
            .id(race.id)
            .accessibilityLabel(AccessibilityRaceDescription.seasonRaceLabel(race: race))
            .accessibilityHint(LocaleService.t("Muestra las etapas", "Shows the stages"))
        }
    }

    // MARK: - Month helpers

    /// Mes al cargar. Abierta desde la fecha de Hoy o de Próximas sin carreras
    /// de ese mes en adelante (20 de diciembre), pasa a la temporada siguiente,
    /// como la pestaña Calendario de antes.
    private func settleMonth() {
        if let initialMonth, !movedToNextSeason, viewModel.year == initialMonth.year,
           !viewModel.racesByMonth.contains(where: { $0.month >= initialMonth.month }),
           viewModel.availableYears.contains(initialMonth.year + 1) {
            movedToNextSeason = true
            viewModel.year = initialMonth.year + 1
            return
        }
        currentMonth = bestMonth()
    }

    /// Mes que debería mostrarse al cargar o cambiar de año (0 = "Todos").
    /// Regla: seleccionamos el mes en curso por defecto (no "Todos") siempre
    /// que esté presente. Si no lo está (fuera de año / colapsado por país
    /// con <5 carreras), caemos al primer mes real disponible; si tampoco
    /// hay meses reales, seleccionamos "Todos".
    private func bestMonth() -> Int {
        let months = viewModel.racesByMonth.map(\.month)
        // Primer mes real (después de "Todos"); 0 si solo existe "Todos".
        let firstReal = months.first(where: { $0 > 0 }) ?? 0

        // Abierta desde la fecha de Hoy o de Próximas: ese mes o, sin carreras
        // en él, el siguiente con carreras y, si no hay, el último.
        if let initialMonth, viewModel.year == initialMonth.year {
            let m = initialMonth.month
            return months.first(where: { $0 >= m }) ?? months.last(where: { $0 > 0 }) ?? firstReal
        }

        guard viewModel.year == Calendar.current.component(.year, from: Date()) else {
            return firstReal
        }

        let current = Calendar.current.component(.month, from: Date())
        if months.contains(current) { return current }
        return months.first(where: { $0 > current }) ?? firstReal
    }

    /// Temporada pedida por el cintillo. Un año distinto recarga vía
    /// onChange(of: year) y se sitúa en su primer mes; el mismo año vuelve al
    /// mes de referencia.
    private func applyPendingSeasonYear() {
        guard let year = notifications.pendingSeasonYear else { return }
        notifications.pendingSeasonYear = nil
        if viewModel.year != year {
            viewModel.year = year
        } else if !viewModel.racesByMonth.isEmpty {
            currentMonth = bestMonth()
        }
    }

    /// Tras cambiar filtro o país: mantiene el mes visible si sigue existiendo
    /// ("Todos" incluido); si no, salta al mejor. Cuando el sistema colapsa a
    /// solo "Todos" (país con <5 carreras) el mes visible desaparece y se
    /// salta a "Todos". Sin carreras se conserva el mes para recuperarlo al
    /// relajar el filtro.
    private func syncMonth() {
        let months = viewModel.racesByMonth.map(\.month)
        guard !months.isEmpty, !months.contains(currentMonth) else { return }
        currentMonth = bestMonth()
    }

    // MARK: - Display helpers

    private func displayName(for race: Race, inGroup: Bool = false) -> String {
        let name = inGroup ? SeasonChallengeLogic.nameInGroup(race) : race.localizedName
        if viewModel.filter.femaleOnly, race.isFemale {
            return RaceLogic.cleanFeminineDisplayName(name)
        }
        return name
    }

    private func showFemaleIndicator(for race: Race) -> Bool {
        if viewModel.filter.femaleOnly { return false }
        return RaceLogic.shouldShowFemaleIndicator(race)
    }

    // MARK: - One-day race async loading

    private func handleOneDayRaceTap(_ race: Race) async {
        if race.isCancelled {
            placeholderItem = PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl)
            return
        }
        loadingOneDayRaceId = race.id
        do {
            let dayIds = try await SupabaseService.shared.raceDayIds(byRaceId: race.id)
            if let first = dayIds.first {
                onOpenStage?(first)
            } else {
                placeholderItem = PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl, hasPublishedDays: false)
            }
        } catch {
            placeholderItem = PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl)
        }
        loadingOneDayRaceId = nil
    }

    private func handleStageRaceTap(_ race: Race) async {
        if race.isCancelled {
            placeholderItem = PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl)
            return
        }
        loadingStageRaceId = race.id
        do {
            let dayIds = try await SupabaseService.shared.raceDayIds(byRaceId: race.id)
            if dayIds.isEmpty {
                placeholderItem = PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl, hasPublishedDays: false)
            } else {
                onOpenRace?(race)
            }
        } catch {
            placeholderItem = PlaceholderModalItem(race: race, raceDay: nil, websiteUrl: race.websiteUrl)
        }
        loadingStageRaceId = nil
    }
}

// MARK: - Championships row

/// Fila sintética "Campeonatos Nacionales" de la semana 22-28 jun: colapsa todas
/// las CN de la temporada en una sola entrada que enlaza a la pantalla de
/// Campeonatos. Espejo de `MonthChampionshipsRow` (Mes) y de la fila inyectada en
/// `js/temporada.js`.
private struct SeasonChampionshipsRow: View {
    var body: some View {
        SeasonRowLayout(
            countryCode: nil,
            showFlag: false,
            logo: { CalendarChampionshipsMark() },
            name: { Text(ChampionshipsConfig.title).ccFont(.s14, weight: .medium) },
            dates: "",
            category: "CN",
            trailing: { SeasonRowChevron() }
        )
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(ChampionshipsConfig.title)
        .accessibilityHint(LocaleService.t("Muestra los campeonatos nacionales", "Shows the national championships"))
    }
}

// MARK: - Season race row

/// Disposición común de una fila de Temporada (`.t-race`): bandera, logotipo,
/// nombre completo (pasa a otra línea en lugar de cortarse), fechas y
/// categoría. Sin superficie propia: la tarjeta es la del mes.
private struct SeasonRowLayout<Logo: View, Name: View, Trailing: View>: View {
    let countryCode: String?
    var showFlag = true
    /// Los Campeonatos Nacionales no llevan logo: sin hueco.
    var showLogo = true
    @ViewBuilder var logo: () -> Logo
    @ViewBuilder var name: () -> Name
    let dates: String
    let category: String?
    @ViewBuilder var trailing: () -> Trailing
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @ScaledMetric(relativeTo: .caption) private var scaledDateWidth: CGFloat = 66

    var body: some View {
        Group {
            if dynamicTypeSize.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 8) {
                        if !dates.isEmpty {
                            Text(dates)
                                .ccFont(.s12, weight: .semibold)
                                .monospacedDigit()
                                .foregroundStyle(AppTheme.textMuted)
                        }
                        Spacer(minLength: 4)
                        CategoryBadge(category: category, height: 22)
                            .fixedSize(horizontal: true, vertical: false)
                        trailing()
                    }
                    HStack(alignment: .top, spacing: 8) {
                        if showLogo {
                            Color.clear
                                .frame(width: 28, height: 28)
                                .overlay { logo() }
                        }
                        if showFlag {
                            CountryFlag(countryCode: countryCode, width: 16, outlined: true)
                                .fixedSize()
                                .accessibilityHidden(true)
                        }
                        name()
                            .lineLimit(3)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            } else {
                HStack(spacing: 10) {
                    // Fecha tabular fija a la izquierda (lámina 07); escala con Dynamic Type.
                    if !dates.isEmpty {
                        Text(dates)
                            .ccFont(.s12, weight: .semibold)
                            .monospacedDigit()
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                            .frame(width: min(scaledDateWidth, 92), alignment: .leading)
                    }

                    // Hueco fijo del logo aunque la carrera no tenga: misma altura y
                    // mismo arranque del nombre en todas las filas, salvo las CN.
                    if showLogo {
                        Color.clear
                            .frame(width: 28, height: 28)
                            .overlay { logo() }
                    }

                    if showFlag {
                        CountryFlag(countryCode: countryCode, width: 16, outlined: true)
                            .fixedSize()
                            .accessibilityHidden(true)
                    }

                    // Una sola línea por fila: el nombre se recorta antes que partir la
                    // fila en dos.
                    name()
                        .lineLimit(1)
                        .truncationMode(.tail)
                        .frame(maxWidth: .infinity, alignment: .leading)

                    CategoryBadge(category: category, height: 20)
                        .fixedSize(horizontal: true, vertical: false)

                    trailing()
                }
            }
        }
        .frame(minHeight: 28)
        .padding(.vertical, 9)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct SeasonRowChevron: View {
    var expanded = false

    var body: some View {
        Image(ccSymbol: "chevron.right")
            .font(.cc(.caption))
            .foregroundStyle(.tertiary)
            .rotationEffect(.degrees(expanded ? 90 : 0))
            .accessibilityHidden(true)
    }
}

/// Nombre de carrera con el distintivo femenino unificado a continuación.
@MainActor private func seasonRowName(_ name: String, showFemale: Bool, cancelled: Bool = false) -> some View {
    HStack(spacing: 6) {
        Text(name)
            .strikethrough(cancelled)
            .ccFont(.s14, weight: .medium)
            .lineLimit(1)
            .truncationMode(.tail)
        if showFemale {
            FemaleBadge()
        }
    }
}

/// Fila de carrera en la vista de temporada.
private struct SeasonRaceRow: View {
    let race: Race
    var displayName: String
    var showFemale: Bool = false

    var body: some View {
        SeasonRowLayout(
            countryCode: race.countryCode,
            showFlag: race.hideFlag != true,
            showLogo: !ChampionshipsConfig.isChampionship(race),
            logo: { RaceLogo(race.logoUrl, size: 28, placeholder: true) },
            name: { seasonRowName(displayName, showFemale: showFemale, cancelled: race.isCancelled) },
            dates: DateFormatting.formatDateRange(start: race.startDate, end: race.endDate),
            category: race.uciCategory,
            // Sin indicador de carga al pulsar: la navegación llega en cuanto
            // se resuelve la jornada.
            trailing: { SeasonRowChevron() }
        )
        .opacity(race.isCancelled ? 0.5 : 1)
        .accessibilityElement(children: .ignore)
    }
}

/// Fila de un challenge: mismo diseño que `SeasonRaceRow`, con las fechas
/// de la primera a la última prueba y un chevron que gira al desplegar.
private struct SeasonChallengeRow: View {
    let group: ChallengeGroup
    let races: [Race]
    var displayName: String
    var showFemale: Bool = false
    var expanded: Bool = false

    private var dateRange: String {
        let start = races.compactMap(\.startDate).min()
        let end = races.compactMap { $0.endDate ?? $0.startDate }.max()
        return DateFormatting.formatDateRange(start: start, end: end)
    }

    var body: some View {
        SeasonRowLayout(
            countryCode: group.countryCode,
            showLogo: group.uciCategory != "CN",
            logo: { RaceLogo(group.logoUrl, size: 28, placeholder: true) },
            name: { seasonRowName(displayName, showFemale: showFemale) },
            dates: dateRange,
            category: group.uciCategory ?? races.first?.uciCategory,
            trailing: { SeasonRowChevron(expanded: expanded) }
        )
        .accessibilityElement(children: .ignore)
    }
}

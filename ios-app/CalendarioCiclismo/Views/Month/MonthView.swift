import SwiftUI

/// Vista de calendario mensual — equivalente a `mes.html` + `mes.js`.
/// Muestra un mes por página con deslizamiento horizontal entre meses (como SeasonView).
struct MonthView: View {
    /// Acción del toggle Mes↔Temporada (solo cuando se renderiza dentro de
    /// `CalendarTabView`, apps 3.1). nil = sin botón de alternar.
    var switchAction: (() -> Void)? = nil
    @State private var viewModel: MonthViewModel
    @State private var currentMonthIndex: Int
    @State private var placeholderItem: PlaceholderModalItem?
    @State private var scrolledToTodayForMonth: String? = nil
    /// Incrementa para forzar scroll-to-today desde el botón "Hoy".
    @State private var scrollToTodayTrigger = 0
    /// Mes al que salta el botón Hoy cuando además cambia el año.
    @State private var pendingMonthIndex: Int?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    /// Ancho de la página del mes: decide las dos columnas de carreras.
    @State private var pageWidth: CGFloat = 0
    @State private var localeService = LocaleService.shared
    @State private var network = NetworkMonitor.shared

    /// `initialMonth`: mes en que abre (la fecha de Hoy o de Próximas); sin
    /// él, el de `DateFormatting.calendarStart()`.
    init(switchAction: (() -> Void)? = nil, initialMonth: CalendarMonth? = nil) {
        self.switchAction = switchAction
        let model = MonthViewModel()
        if let initialMonth {
            model.year = initialMonth.year
            model.month = initialMonth.month
        }
        _viewModel = State(initialValue: model)
        _currentMonthIndex = State(initialValue: model.month - 1)
    }

    var body: some View {
        VStack(spacing: 0) {
            CalendarSelectorsRow {
                if viewModel.availableYears.count > 1 { yearMenu }
                todayButton
            }

            monthPills

            if viewModel.isFromCache {
                OfflineBanner(ageLabel: viewModel.cacheAgeLabel)
            }

            if viewModel.isLoading && viewModel.allRaceDays.isEmpty {
                LoadingView(branded: true, title: localeService.t("Calendario", "Calendar"), revealsImmediately: true)
            } else if viewModel.isUncachedOffline {
                VStack(spacing: 16) {
                    EmptyStateView(
                        icon: "icloud.slash",
                        title: localeService.t("Datos no disponibles offline", "Data not available offline"),
                        subtitle: localeService.t("Este mes no está guardado en tu dispositivo. Se cargará automáticamente cuando recuperes la conexión.", "This month is not saved on your device. It will load automatically when you regain connection.")
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    Button {
                        Task { await viewModel.loadMonth(force: true) }
                    } label: {
                        HStack(spacing: 4) {
                            Image(ccSymbol: "arrow.clockwise")
                                .accessibilityHidden(true)
                            Text(localeService.t("Reintentar", "Retry"))
                        }
                        .ccFont(.s14, weight: .medium)
                    }
                    .buttonStyle(.bordered)
                    .accessibilityHint(localeService.t("Intenta cargar los datos de nuevo", "Try loading data again"))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let error = viewModel.error {
                ErrorView(message: error) {
                    Task { await viewModel.loadMonth(force: true) }
                }
            } else {
                TabView(selection: $currentMonthIndex) {
                    ForEach(0..<12, id: \.self) { idx in
                        monthPageContent(monthNum: idx + 1)
                            .tag(idx)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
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
            AnalyticsService.shared.logScreenView("month", parameters: [
                "year": String(viewModel.year),
                "category_filter": viewModel.filter.widgetParameter,
            ])
        }
        .navigationBarTitleDisplayMode(.inline)
        // Título y flecha de volver: los pone `CalendarTabView`.
        .toolbar {
            CCToolbarItem(placement: .topBarTrailing) {
                HStack(spacing: 14) {
                    SearchButton()
                    // Toggle Mes→Temporada (solo dentro de la pestaña Calendario).
                    if let switchAction {
                        Button {
                            Haptics.play(.navigation)
                            switchAction()
                        } label: {
                            Image(ccSymbol: "list.bullet.rectangle")
                        }
                        .accessibilityLabel(localeService.t("Cambiar a vista de temporada", "Switch to season view"))
                    }
                }
            }
        }
        .placeholderModal(item: $placeholderItem)
        .onChange(of: viewModel.year) { _, _ in
            currentMonthIndex = pendingMonthIndex ?? 0
            pendingMonthIndex = nil
            viewModel.month = currentMonthIndex + 1
            Task { await viewModel.loadMonth() }
        }
        .onChange(of: currentMonthIndex) { _, newValue in
            viewModel.month = newValue + 1
            Task { await viewModel.loadMonth() }
            Haptics.play(.navigation)
        }
        .task {
            await viewModel.loadMonth()
        }
        .onChange(of: network.isOnline) { _, isOnline in
            // Al recuperar la conexión se retira el banner y el aviso de mes
            // no guardado: el mes se vuelve a pedir sin acción del usuario.
            guard isOnline, !viewModel.isLoading,
                  viewModel.isFromCache || viewModel.isUncachedOffline else { return }
            Task { await viewModel.loadMonth(force: true) }
        }
        .onChange(of: viewModel.isLoading) { _, newValue in
            if !newValue && !viewModel.allRaceDays.isEmpty {
                AccessibilityAnnouncement.announce(LocaleService.t("\(viewModel.title(forMonth: currentMonthIndex + 1)) cargado", "\(viewModel.title(forMonth: currentMonthIndex + 1)) loaded"))
            }
        }
        .onChange(of: viewModel.allRaceDays.isEmpty) { _, isEmpty in
            guard !isEmpty else { return }
            let cal = Calendar.current
            let isCurrentYear = viewModel.year == cal.component(.year, from: Date())
            let todayMonth = cal.component(.month, from: Date())
            if isCurrentYear && currentMonthIndex == todayMonth - 1 {
                scrollToTodayTrigger += 1
            }
        }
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

    /// «Hoy»: vuelve al mes en curso.
    private var todayButton: some View {
        Button {
            goToCurrentMonth()
        } label: {
            Text(localeService.t("Hoy", "Today"))
                .ccFont(.s14, weight: .medium)
                .padding(.horizontal, 6)
                .padding(.vertical, 7)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(AppTheme.accentText)
        .accessibilityHint(LocaleService.t("Va al mes actual", "Goes to the current month"))
        .accessibilityIdentifier(AccessibilityID.todayButton)
        .accessibilityInputLabels(LocaleService.t("Hoy|Mes actual", "Today|Current month").components(separatedBy: "|"))
    }

    /// Pills de mes — sincronizan con el TabView.
    private var monthPills: some View {
        ScrollViewReader { pillProxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(0..<12, id: \.self) { idx in
                        let isSelected = currentMonthIndex == idx
                        Button {
                            currentMonthIndex = idx
                        } label: {
                            CalendarMonthChipLabel(
                                label: DateFormatting.shortMonthName(idx + 1),
                                isSelected: isSelected
                            )
                        }
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                        .id(idx)
                        .accessibilityLabel(DateFormatting.shortMonthName(idx + 1))
                        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
                    }
                }
                .padding(.horizontal)
                .padding(.top, 2)
                .padding(.bottom, 4)
            }
            .onChange(of: currentMonthIndex) { _, newValue in
                withAnimation(reduceMotion ? nil : .default) {
                    pillProxy.scrollTo(newValue, anchor: .center)
                }
            }
            .onAppear {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
                    pillProxy.scrollTo(currentMonthIndex, anchor: .center)
                }
            }
        }
    }

    private func goToCurrentMonth() {
        Haptics.play(.navigation)
        let cal = Calendar.current
        let todayYear = cal.component(.year, from: Date())
        let todayMonth = cal.component(.month, from: Date())
        if todayYear != viewModel.year {
            pendingMonthIndex = todayMonth - 1
            viewModel.year = todayYear
        }
        scrolledToTodayForMonth = nil
        scrollToTodayTrigger += 1
        currentMonthIndex = todayMonth - 1
        viewModel.month = todayMonth
    }

    // MARK: - Auto-scroll to today

    private func performScrollToToday(proxy: ScrollViewProxy, monthNum: Int, currentDay: Int) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            if reduceMotion {
                proxy.scrollTo("schedule-\(monthNum)-\(currentDay)", anchor: .top)
            } else {
                withAnimation {
                    proxy.scrollTo("schedule-\(monthNum)-\(currentDay)", anchor: .top)
                }
            }
        }
    }

    // MARK: - Month page content

    @ViewBuilder
    private func monthPageContent(monthNum: Int) -> some View {
        let daysByDate = viewModel.daysByDate(forMonth: monthNum)
        let cal = Calendar(identifier: .iso8601)
        let firstDay = cal.date(from: DateComponents(year: viewModel.year, month: monthNum, day: 1)) ?? Date()
        let daysInMonth = cal.range(of: .day, in: .month, for: firstDay)?.count ?? 30
        let todayKey = DateFormatting.todayKey()
        let currentDay = Calendar.current.component(.day, from: Date())
        let isCurrentMonth = viewModel.year == Calendar.current.component(.year, from: Date())
            && monthNum == Calendar.current.component(.month, from: Date())
        // Pantalla ancha: carreras del día en dos columnas bajo su rótulo.
        let columns = AdaptiveLayoutPolicy.feedColumns(
            width: max(0, pageWidth - 32),
            isRegular: horizontalSizeClass == .regular
        )

        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    Text(viewModel.title(forMonth: monthNum))
                        .ccFont(.s20, weight: .bold)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 12)
                        .padding(.bottom, 4)
                        .accessibilityAddTraits(.isHeader)

                    ForEach(1...daysInMonth, id: \.self) { day in
                        let dateKey = String(format: "%04d-%02d-%02d", viewModel.year, monthNum, day)
                        let dayRaces = daysByDate[dateKey] ?? []
                        let isToday = dateKey == todayKey
                        let isChampDay = viewModel.year == ChampionshipsConfig.year
                            && ChampionshipsConfig.dates.contains(dateKey)
                            && viewModel.filter.showsChampionships

                        MonthScheduleDaySection(
                            day: day,
                            dateKey: dateKey,
                            isToday: isToday,
                            raceDays: dayRaces,
                            isChampDay: isChampDay,
                            columns: columns,
                            raceMap: viewModel.raceMap,
                            femaleOnly: viewModel.filter.femaleOnly,
                            onPlaceholderTap: { race, rd in
                                placeholderItem = PlaceholderModalItem(race: race, raceDay: rd)
                            }
                        )
                        .id("schedule-\(monthNum)-\(day)")
                    }

                    Color.clear.frame(height: 16)
                }
                .padding(.horizontal)
            }
            .background(AppTheme.background)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { pageWidth = $0 }
            .accessibilityIdentifier(AccessibilityID.monthScheduleList)
            .onAppear {
                let monthKey = "\(viewModel.year)-\(monthNum)"
                if isCurrentMonth && scrolledToTodayForMonth != monthKey && !viewModel.allRaceDays.isEmpty {
                    scrolledToTodayForMonth = monthKey
                    performScrollToToday(proxy: proxy, monthNum: monthNum, currentDay: currentDay)
                }
            }
            .onChange(of: scrollToTodayTrigger) { _, _ in
                if isCurrentMonth {
                    let monthKey = "\(viewModel.year)-\(monthNum)"
                    scrolledToTodayForMonth = monthKey
                    performScrollToToday(proxy: proxy, monthNum: monthNum, currentDay: currentDay)
                }
            }
        }
    }

}

// MARK: - Schedule view components

/// Elemento de la lista de un día: la fila sintética de Campeonatos o una
/// jornada.
private enum MonthDayItem: Identifiable {
    case championships
    case raceDay(RaceDay)

    var id: String {
        switch self {
        case .championships: return "__championships__"
        case .raceDay(let rd): return rd.id
        }
    }
}

/// Sección de un día en la vista de agenda mensual: el rótulo del día encima y
/// sus carreras debajo (en dos columnas en pantalla ancha), como
/// `.cal-day` de `css/calendario.css`.
private struct MonthScheduleDaySection: View {
    let day: Int
    let dateKey: String
    let isToday: Bool
    let raceDays: [RaceDay]
    /// Día de la semana de Campeonatos (22-28 jun): muestra la fila sintética.
    var isChampDay: Bool = false
    var columns: Int = 1
    let raceMap: [String: Race]
    let femaleOnly: Bool
    var onPlaceholderTap: ((Race, RaceDay) -> Void)?

    /// Un día puede tener `raceDays` vacío (todas eran CN y se filtraron) pero
    /// seguir teniendo contenido: la fila sintética de Campeonatos.
    private var hasContent: Bool { !raceDays.isEmpty || isChampDay }

    /// Fila sintética de Campeonatos Nacionales, primero (espejo web y
    /// Android: la fila va por delante de las carreras del día).
    private var items: [MonthDayItem] {
        (isChampDay ? [.championships] : []) + raceDays.map { .raceDay($0) }
    }

    private static var weekdayFormatter: DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: LocaleService.isEnglish ? "en_US" : "es_ES")
        f.dateFormat = "EEEE"
        return f
    }

    private var weekdayName: String {
        guard let date = DateFormatting.date(from: dateKey) else { return "" }
        let name = Self.weekdayFormatter.string(from: date)
        return name.prefix(1).uppercased() + name.dropFirst()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Rótulo del día en gris, como las fechas de Resultados y Fichajes;
            // el día de hoy conserva el círculo de acento.
            HStack(alignment: .center, spacing: 8) {
                Text("\(day)")
                    .ccFont(.s14, weight: isToday ? .bold : .semibold)
                    .foregroundStyle(isToday ? AppTheme.onAccent : AppTheme.textMuted)
                    .frame(minWidth: 34, minHeight: 34)
                    .background {
                        if isToday {
                            Circle().fill(Color.accentColor)
                        }
                    }

                Text(weekdayName)
                    .ccFont(.s13, weight: .semibold)
                    .foregroundStyle(AppTheme.textMuted)

                Spacer()
            }
            .padding(.top, 10)
            .padding(.bottom, 6)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            .accessibilityLabel("\(day), \(weekdayName)\(isToday ? ", \(LocaleService.t("hoy", "today"))" : "")\(hasContent ? "" : ", \(LocaleService.t("sin carreras", "no races"))")")

            if !hasContent {
                Text(LocaleService.t("Sin carreras", "No races"))
                    .ccFont(.s12)
                    .foregroundStyle(AppTheme.textDim)
                    .padding(.leading, 42)
                    .padding(.bottom, 8)
            } else {
                // Rejilla de una o dos columnas: las tarjetas de una misma fila
                // comparten altura.
                Grid(horizontalSpacing: 6, verticalSpacing: 6) {
                    ForEach(AdaptiveLayoutPolicy.rows(items, columns: columns)) { row in
                        GridRow {
                            ForEach(row.items) { item in
                                itemView(item)
                                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                            }
                            if row.items.count < columns {
                                Color.clear.gridCellUnsizedAxes([.horizontal, .vertical])
                            }
                        }
                    }
                }
                .padding(.bottom, 8)
            }
        }
    }

    @ViewBuilder
    private func itemView(_ item: MonthDayItem) -> some View {
        switch item {
        case .championships:
            NavigationLink(value: ChampionshipsRoute()) {
                MonthChampionshipsRow()
            }
            .buttonStyle(CalendarPressStyle(cornerRadius: AppTheme.Radius.surface))
            .simultaneousGesture(TapGesture().onEnded {
                Haptics.play(.navigation)
            })
        case .raceDay(let rd):
            raceView(rd)
        }
    }

    @ViewBuilder
    private func raceView(_ rd: RaceDay) -> some View {
        if rd.isRestDay {
            // La jornada cancelada SÍ navega a su ficha (paridad con la vista de
            // competición, Android y la web). La de DESCANSO no: no tiene ficha
            // que abrir.
            MonthScheduleRaceRow(raceDay: rd, raceMap: raceMap, femaleOnly: femaleOnly)
                .accessibilityIdentifier(AccessibilityID.raceCard(rd.id))
        } else if rd.editorialStatus == "placeholder",
                  let raceId = rd.raceId,
                  let race = raceMap[raceId] {
            Button {
                Haptics.play(.navigation)
                onPlaceholderTap?(race, rd)
            } label: {
                MonthScheduleRaceRow(raceDay: rd, raceMap: raceMap, femaleOnly: femaleOnly)
            }
            .buttonStyle(CalendarPressStyle(cornerRadius: AppTheme.Radius.surface))
            .accessibilityHint(LocaleService.t("Sin información detallada; muestra lo disponible", "No detailed information; shows what is available"))
            .accessibilityIdentifier(AccessibilityID.raceCard(rd.id))
        } else {
            NavigationLink(value: rd) {
                MonthScheduleRaceRow(raceDay: rd, raceMap: raceMap, femaleOnly: femaleOnly)
            }
            .buttonStyle(CalendarPressStyle(cornerRadius: AppTheme.Radius.surface))
            .simultaneousGesture(TapGesture().onEnded {
                Haptics.play(.navigation)
            })
            .accessibilityHint(LocaleService.t("Muestra el detalle de la jornada", "Shows the day detail"))
            .accessibilityIdentifier(AccessibilityID.raceCard(rd.id))
        }
    }
}

/// Fila sintética "Campeonatos Nacionales" de la semana 22-28 jun: colapsa todas
/// las CN del día en una sola entrada que enlaza a la pantalla de Campeonatos.
/// Espejo de `champRowHtml()` de `js/calendario-mes.js` y de `MonthChampionshipsRow`
/// de Android.
private struct MonthChampionshipsRow: View {
    var body: some View {
        CCCard {
            HStack(spacing: 10) {
                CalendarChampionshipsMark()

                VStack(alignment: .leading, spacing: 2) {
                    Text(ChampionshipsConfig.title)
                        .ccFont(.s14, weight: .medium)
                        .fixedSize(horizontal: false, vertical: true)
                    CategoryBadge(category: "CN")
                }

                Spacer(minLength: 0)

                Image(ccSymbol: "chevron.right")
                    .font(.cc(.caption))
                    .foregroundStyle(.tertiary)
                    .accessibilityHidden(true)
            }
            .padding(.vertical, 9)
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(ChampionshipsConfig.title)
        .accessibilityHint(LocaleService.t("Muestra los campeonatos nacionales", "Shows the national championships"))
    }
}

/// Fila de carrera en la vista de agenda mensual: superficie de tarjeta sin
/// tinte (`.cal-race` de `css/calendario.css`). Nombre completo en varias
/// líneas, con la bandera alineada con la primera; CRI/CRE como etiqueta de
/// tipo de etapa.
private struct MonthScheduleRaceRow: View {
    let raceDay: RaceDay
    let raceMap: [String: Race]
    let femaleOnly: Bool
    @Environment(\.accessibilityShowButtonShapes) private var showButtonShapes

    private var race: Race? {
        raceDay.raceId.flatMap { raceMap[$0] }
    }

    private var isFemaleFilterActive: Bool { femaleOnly }

    private var displayRaceName: String {
        let fallback = LocaleService.t("Carrera", "Race")
        guard let race else { return fallback }
        return isFemaleFilterActive && race.isFemale
            ? RaceLogic.cleanFeminineDisplayName(race.localizedName)
            : race.localizedName
    }

    private var showFemaleIndicator: Bool {
        !isFemaleFilterActive && RaceLogic.shouldShowFemaleIndicator(race)
    }

    /// Descanso: se atenúa lo decorativo (logo, bandera, chevron) y el texto
    /// conserva su color. La jornada sin información (placeholder) no se
    /// atenúa: misma opacidad que el resto de fichas.
    private var dimsDecoration: Bool {
        raceDay.isRestDay
    }

    /// Tipo CRI/CRE: la misma etiqueta de color que en Hoy.
    private var timeTrialType: String? {
        guard let primary = raceDay.primaryType, primary == "itt" || primary == "ttt" else { return nil }
        return primary
    }

    /// Etapa (seminegrita), tipo CRI/CRE (texto de color) y recorrido, unidos
    /// por el filete, como la segunda línea de Mes en la web.
    private var dataLine: Text? {
        var parts: [Text] = []
        if !raceDay.stageLabelShort.isEmpty {
            parts.append(Text(raceDay.stageLabelShort).fontWeight(.semibold))
        }
        if let type = StageTypeText.text(primaryType: timeTrialType, secondaryType: nil, highContrast: showButtonShapes) {
            parts.append(type)
        }
        if race?.isOneDay != true, let route = raceDay.routeDescription {
            parts.append(Text(route))
        }
        return MetaSeparator.joined(parts)
    }

    var body: some View {
        CCCard {
            HStack(spacing: 10) {
                RaceLogo(race?.logoUrl, size: 28, placeholder: race != nil && race?.uciCategory != "CN")
                    .opacity(dimsDecoration ? 0.65 : 1)

                VStack(alignment: .leading, spacing: 3) {
                    HStack(alignment: .firstTextBaseline, spacing: 5) {
                        if race?.hideFlag != true || raceDay.countryCode != nil {
                            CountryFlag(countryCode: raceDay.countryCode ?? race?.countryCode)
                                .opacity(dimsDecoration ? 0.65 : 1)
                                // Centro de la bandera a media altura de la
                                // primera línea del nombre.
                                .alignmentGuide(.firstTextBaseline) { d in d[VerticalAlignment.center] + 5 }
                        }
                        nameLine
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    if !raceDay.isRestDay && !raceDay.isCancelledDay {
                        HStack(spacing: 6) {
                            CategoryBadge(category: race?.uciCategory)
                                .fixedSize()

                            if let line = dataLine {
                                line
                                    .ccFont(.s12)
                                    .foregroundStyle(AppTheme.textMuted)
                                    .lineLimit(1)
                            }
                        }
                    }
                }

                Image(ccSymbol: "chevron.right")
                    .font(.cc(.caption))
                    .foregroundStyle(.tertiary)
                    .opacity(dimsDecoration ? 0.65 : 1)
                    .accessibilityHidden(true)
            }
            .padding(.vertical, 9)
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
        // Solo se atenúa la CARRERA cancelada (no se corre en absoluto). Una
        // JORNADA cancelada no: su aviso ya lo dice y su ficha sigue siendo
        // accesible. Paridad con Hoy, la web y Android.
        .opacity(race?.isCancelled == true ? 0.5 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(scheduleRaceAccessibilityLabel)
    }

    /// Nombre en una línea, con puntos suspensivos si no cabe; el símbolo
    /// femenino y el aviso de descanso o cancelación quedan siempre visibles
    /// a continuación.
    private var nameLine: some View {
        let female = Text(showFemaleIndicator ? " ♀" : "").foregroundStyle(AppTheme.green)
        let note: Text
        if raceDay.isRestDay {
            note = MetaSeparator.text + Text(LocaleService.t("Descanso", "Rest day")).foregroundStyle(AppTheme.textMuted)
        } else if raceDay.isCancelledDay {
            note = MetaSeparator.text + Text(LocaleService.t("Cancelada", "Cancelled")).foregroundStyle(AppTheme.red)
        } else {
            note = Text("")
        }
        return HStack(alignment: .firstTextBaseline, spacing: 0) {
            Text(displayRaceName)
                .foregroundStyle(raceDay.isRestDay ? AppTheme.textMuted : AppTheme.textPrimary)
                .lineLimit(1)
                .truncationMode(.tail)
            Text("\(female)\(note)")
                .fixedSize()
        }
        .ccFont(.s14, weight: .medium)
    }

    private var scheduleRaceAccessibilityLabel: String {
        var parts: [String] = []
        if let race {
            parts.append(race.localizedName)
            if race.isCancelled { parts.append(LocaleService.t("cancelada", "cancelled")) }
            if let catDesc = AccessibilityCategoryLabel.description(for: race.uciCategory) {
                parts.append(catDesc)
            }
        }
        if raceDay.isRestDay {
            parts.append(LocaleService.t("jornada de descanso", "rest day"))
        } else if raceDay.isCancelledDay {
            parts.append(LocaleService.t("etapa cancelada", "stage cancelled"))
        } else {
            if !raceDay.stageLabelShort.isEmpty {
                parts.append(raceDay.stageLabelShort)
            }
            if let timeTrialType {
                parts.append(RaceLogic.typeLabel(timeTrialType))
            }
            if let route = raceDay.routeDescription {
                parts.append(route)
            }
        }
        return parts.joined(separator: ", ")
    }
}


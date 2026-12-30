import SwiftUI
import QuickLook

struct StartOrderView: View {
    @State private var viewModel = StartOrderViewModel()
    let raceDayId: String
    var showDismissButton: Bool = false
    @State private var safariURL: URL?
    @State private var quickLookURL: URL?
    @State private var offlineAlert: OfflineAccessAlert?
    @State private var viewWidth: CGFloat = 0
    @State private var pdfExporter = StartlistPDFExporter()
    @State private var pdfURL: URL?
    @State private var isExportingPDF = false
    @State private var pdfError: String?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    /// Jornada del orden de salida, con los datos de su ficha.
    private var stage: StageDetailViewModel { viewModel.stage }

    var body: some View {
        ZStack {
            // La jornada y el orden de salida se pintan juntos: la pantalla de
            // carga, sin fondo propio, ocupa el contenido hasta tener ambos.
            if viewModel.isLoading {
                LoadingView(title: LocaleService.t("Orden de salida", "Start order"))
            } else {
                ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        // Cabecera de la jornada: mismos datos y tira de
                        // documentación, sin el acceso al orden de salida y con el
                        // de vuelta a la jornada.
                        StageHeaderCard(viewModel: stage, context: .startOrder, safariURL: $safariURL,
                                        quickLookURL: $quickLookURL, offlineAlert: $offlineAlert)

                        if AdaptiveLayoutPolicy.usesContextColumn(width: viewWidth, isRegular: horizontalSizeClass == .regular),
                           let rd = stage.raceDay,
                           let race = stage.race,
                           hasStageContext(rd) {
                            HStack(alignment: .top, spacing: 16) {
                                orderContent
                                    .frame(maxWidth: .infinity, alignment: .topLeading)
                                ResultsStageContext(
                                    raceDay: rd,
                                    race: race
                                )
                                    .frame(width: AdaptiveLayoutPolicy.contextColumnWidth(containerWidth: viewWidth))
                            }
                        } else {
                            orderContent
                            if let rd = stage.raceDay,
                               let race = stage.race,
                               hasStageContext(rd) {
                                ResultsStageContext(
                                    raceDay: rd,
                                    race: race
                                )
                            }
                        }
                    }
                    .padding(.horizontal)
                    .padding(.vertical)
                }
                .background(AppTheme.background)
                .refreshable {
                    await viewModel.refresh(raceDayId: raceDayId)
                }
                // Campo fijo bajo la barra mientras se busca; cada cambio lleva
                // la tabla filtrada a la vista.
                .safeAreaInset(edge: .top, spacing: 0) {
                    if viewModel.isSearching {
                        StartOrderSearchField(
                            text: $viewModel.searchText,
                            prompt: searchPrompt,
                            onClose: { viewModel.closeSearch() }
                        )
                        .padding(.horizontal)
                        .padding(.vertical, 8)
                        .background(AppTheme.background)
                    }
                }
                .onChange(of: viewModel.searchText) { _, text in
                    guard !text.trimmingCharacters(in: .whitespaces).isEmpty else { return }
                    proxy.scrollTo(Self.orderAnchor, anchor: .top)
                }
                }

                if let error = viewModel.error {
                    ErrorView(message: error, retry: {
                        Task { await viewModel.load(raceDayId: raceDayId) }
                    })
                }
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { viewWidth = $0 }
        .ccNavigationTitle(viewModel.title)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if showDismissButton {
                CCToolbarItem(placement: .topBarLeading) {
                    Button { dismiss() } label: { Image(ccSymbol: "xmark") }
                        .accessibilityLabel(LocaleService.t("Cerrar", "Close"))
                }
            }
            if !viewModel.entries.isEmpty {
                CCToolbarItem(placement: .topBarTrailing) {
                    Button {
                        if viewModel.isSearching { viewModel.closeSearch() } else { viewModel.isSearching = true }
                    } label: {
                        Image(ccSymbol: "magnifyingglass")
                    }
                    .accessibilityLabel(LocaleService.t("Buscar en el orden de salida", "Search the start order"))
                }
                CCToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Task { await exportPDF() }
                    } label: {
                        if isExportingPDF {
                            ProgressView()
                        } else {
                            Image(ccSymbol: "arrow.down.doc")
                        }
                    }
                    .disabled(isExportingPDF)
                    .accessibilityLabel(LocaleService.t("Lista PDF", "PDF list"))
                }
            }
        }
        // Vista previa del sistema: guardar en Archivos, imprimir o compartir.
        .quickLookPreview($pdfURL)
        .alert(
            LocaleService.t("No se pudo generar el PDF", "Couldn't generate the PDF"),
            isPresented: Binding(get: { pdfError != nil }, set: { if !$0 { pdfError = nil } })
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(pdfError ?? "")
        }
        .safariSheet(url: $safariURL)
        .quickLookSheet(url: $quickLookURL)
        .offlineAccessAlert($offlineAlert)
        .task {
            await viewModel.load(raceDayId: raceDayId)
            var soParams: [String: Any] = [
                "race_day_id": raceDayId,
                "race_name": viewModel.race?.name ?? "",
            ]
            if let label = stage.raceDay?.stageLabel { soParams["stage_name"] = label }
            AnalyticsService.shared.logScreenView("start_order", parameters: soParams)
        }
    }

    /// Genera el PDF con el mismo generador que la web y lo abre en Vista Rápida.
    private func exportPDF() async {
        guard !isExportingPDF else { return }
        isExportingPDF = true
        defer { isExportingPDF = false }
        do {
            pdfURL = try await pdfExporter.exportStartOrder(raceDayId: raceDayId)
            AnalyticsService.shared.logEvent("start_order_pdf", parameters: ["race_day_id": raceDayId])
        } catch {
            pdfError = LocaleService.t(
                "Comprueba la conexión e inténtalo de nuevo.",
                "Check your connection and try again."
            )
        }
    }

    private static let orderAnchor = "startOrderTable"

    private var searchPrompt: String {
        if viewModel.isTtt { return LocaleService.t("Equipo", "Team") }
        return LocaleService.t(
            viewModel.race?.isFemale == true ? "Corredora, equipo o dorsal" : "Corredor, equipo o dorsal",
            "Rider, team or bib"
        )
    }

    private var searchEmptyText: String {
        if viewModel.isTtt { return LocaleService.t("Ningún equipo coincide con la búsqueda.", "No team matches your search.") }
        return LocaleService.t(
            viewModel.race?.isFemale == true ? "Ninguna corredora coincide con la búsqueda." : "Ningún corredor coincide con la búsqueda.",
            "No rider matches your search."
        )
    }

    private func hasStageContext(_ raceDay: RaceDay) -> Bool {
        raceDay.hasElevationProfile || raceDay.distanceKm != nil
            || raceDay.elevationProfile?.elevationGain != nil || raceDay.neutralStartTimeUtc != nil
            || raceDay.averageSpeedKmh != nil
            || raceDay.hasValidTimeLimit
    }

    @ViewBuilder
    private var orderContent: some View {
        VStack(alignment: .leading, spacing: 16) {
            if viewModel.hasAnyFilter && !viewModel.isSearching {
                StartOrderFilterBar(viewModel: viewModel)
            }
            if viewModel.shouldConvertTime, let raceTz = viewModel.raceDay?.timezone {
                StartOrderTimezoneNote(
                    userOffset: viewModel.tzOffsetLabel(TimeZone.current.identifier),
                    raceOffset: viewModel.tzOffsetLabel(raceTz),
                    location: viewModel.raceLocationLabel
                )
            }
            if viewModel.entries.isEmpty && !viewModel.isLoading {
                Text(LocaleService.t("No hay datos de orden de salida para esta jornada.",
                                     "No start order data available for this stage."))
                    .ccFont(.s14)
                    .foregroundStyle(AppTheme.textMuted)
                    .frame(maxWidth: .infinity)
                    .padding()
            } else {
                StartOrderTable(viewModel: viewModel)
                if viewModel.isSearching, viewModel.filteredEntries.isEmpty {
                    Text(searchEmptyText)
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                        .frame(maxWidth: .infinity)
                        .padding()
                }
            }
        }
        .id(Self.orderAnchor)
    }
}

// MARK: - Search field

/// Campo de búsqueda fijo bajo la barra, con el aspecto del buscador del
/// sistema: lupa, borrado y «Cancelar», que cierra la búsqueda.
struct StartOrderSearchField: View {
    @Binding var text: String
    let prompt: String
    let onClose: () -> Void
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 12) {
            HStack(spacing: 6) {
                Image(ccSymbol: "magnifyingglass")
                    .foregroundStyle(AppTheme.textMuted)
                    .accessibilityHidden(true)
                TextField(prompt, text: $text)
                    .ccFont(.s16)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.search)
                    .focused($focused)
                if !text.isEmpty {
                    Button { text = "" } label: {
                        Image(ccSymbol: "xmark.circle.fill")
                            .foregroundStyle(AppTheme.textMuted)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(LocaleService.t("Borrar", "Clear"))
                }
            }
            .padding(.horizontal, 10)
            .frame(minHeight: 38)
            .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
            Button(LocaleService.t("Cancelar", "Cancel"), action: onClose)
        }
        .onAppear { focused = true }
    }
}

// MARK: - Header
// El header del orden de salida es `StageHeaderCard`, el de la jornada, con el
// contexto `.startOrder`. Ver StageDetailView.swift::StageHeaderCard.

// MARK: - Filter bar

struct StartOrderFilterBar: View {
    @Bindable var viewModel: StartOrderViewModel

    /// Todos / Contrarrelojistas / General con la banda del selector de etapas
    /// de Clasificaciones (`ResultsStageSelector`), como en la web.
    var body: some View {
        let filters: [StartOrderViewModel.Filter] = [.all]
            + (viewModel.hasTtFilter ? [.tt] : [])
            + (viewModel.hasGcFilter ? [.gc] : [])
        ResultsStageSelector(
            stageKeys: filters.map(\.rawValue),
            activeKey: viewModel.activeFilter.rawValue,
            onSelect: { key in
                if let filter = StartOrderViewModel.Filter(rawValue: key) { viewModel.activeFilter = filter }
            },
            labelForKey: label(for:),
            accessibilityLabelForKey: label(for:)
        )
    }

    private func label(for key: String) -> String {
        switch StartOrderViewModel.Filter(rawValue: key) {
        case .tt: return LocaleService.t("Contrarrelojistas", "TT Specialists")
        case .gc: return LocaleService.t("General", "GC")
        default: return LocaleService.t("Todos", "All")
        }
    }
}

// MARK: - TZ note

struct StartOrderTimezoneNote: View {
    let userOffset: String
    let raceOffset: String
    let location: String

    var body: some View {
        Text(LocaleService.isEnglish
             ? "Times shown in your local time (\(userOffset)). Tap a time for race-local time in \(location) (\(raceOffset))."
             : "Horarios en tu hora local (\(userOffset)). Toca una hora para ver la oficial en \(location) (\(raceOffset)).")
            .ccFont(.s12)
            .foregroundStyle(AppTheme.textMuted)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Table

/// Orden de salida con la presentación de las clasificaciones
/// (`ResultsTableSurface`): misma superficie, cabecera gris, filas con filete
/// fino y tipografía de 14.
struct StartOrderTable: View {
    @Bindable var viewModel: StartOrderViewModel

    var body: some View {
        let entries = viewModel.filteredEntries
        let timeColumn = StartOrderTimeLayout(showsSeconds: viewModel.showsSeconds, hasDayShift: viewModel.hasDayShift)
        ResultsTableSurface {
            // Cabecera — CRE muestra solo Salida + Equipo; CRI las 3 columnas.
            HStack(spacing: StartOrderRow.columnSpacing) {
                StartOrderTimeColumn(layout: timeColumn) {
                    ResultsHeaderCell(text: LocaleService.t("Salida", "Start"))
                }
                if viewModel.isTtt {
                    ResultsHeaderCell(text: LocaleService.t("Equipo", "Team"))
                        .frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    ResultsHeaderCell(text: LocaleService.t("Dor.", "Bib"))
                        .frame(width: StartOrderRow.dorsalWidth, alignment: .center)
                    ResultsHeaderCell(text: LocaleService.t(viewModel.race?.isFemale == true ? "Corredora" : "Corredor", "Rider"))
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
            .padding(.vertical, ResultsTableMetrics.headerVerticalPadding)
            ResultsTableRule()

            ForEach(Array(entries.enumerated()), id: \.element.id) { index, entry in
                StartOrderRow(entry: entry, viewModel: viewModel, timeColumn: timeColumn)
                if index < entries.count - 1 { ResultsTableRule() }
            }
        }
    }
}

/// Columna Salida a la medida exacta de su contenido más ancho: la hora
/// («00:00» o «00:00:00», cifras tabulares), con el aviso de día si alguna fila
/// lo lleva, o el rótulo. El hueco hasta el dorsal es el espaciado de columna,
/// el mismo que del dorsal al corredor.
struct StartOrderTimeLayout {
    let showsSeconds: Bool
    let hasDayShift: Bool
}

struct StartOrderTimeColumn<Content: View>: View {
    let layout: StartOrderTimeLayout
    @ViewBuilder let content: Content

    var body: some View {
        ZStack(alignment: .leading) {
            HStack(spacing: 3) {
                if layout.hasDayShift { StartOrderDayShift(text: "+1d") }
                Text(layout.showsSeconds ? "00:00:00" : "00:00")
                    .ccFont(.s14, weight: .bold)
                    .monospacedDigit()
            }
            .hidden()
            ResultsHeaderCell(text: LocaleService.t("Salida", "Start"))
                .hidden()
            content
        }
        .fixedSize()
    }
}

/// Aviso de día («+1d») delante de una hora convertida.
struct StartOrderDayShift: View {
    let text: String

    var body: some View {
        Text(text)
            .ccFont(.s12, weight: .semibold)
            .foregroundStyle(AppTheme.textMuted)
            .padding(.horizontal, 3)
            .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
    }
}

struct StartOrderRow: View {
    static let dorsalWidth: CGFloat = 36
    /// Hueco entre columnas (hora, dorsal, corredor): más que en las
    /// clasificaciones, igual en Android.
    static let columnSpacing: CGFloat = 14

    let entry: StartOrderEntry
    @Bindable var viewModel: StartOrderViewModel
    /// Contenido que fija el ancho de la columna Salida, calculado una vez por tabla.
    let timeColumn: StartOrderTimeLayout
    @State private var showingOfficialTime = false

    private var timeText: (text: String, dayShift: String?) {
        if viewModel.shouldConvertTime {
            return viewModel.convertedTime(for: entry)
        }
        return (viewModel.displayTime(entry.startTime), nil)
    }

    /// Fila de corredor: en ancho compacto la fila entera abre su ficha
    /// (`riderRowLink`); en las contrarrelojes por equipos, el equipo.
    @ViewBuilder
    var body: some View {
        if viewModel.isTtt {
            row
        } else {
            row.riderRowLink(entry.riderId, name: entry.riderName)
        }
    }

    private var row: some View {
        let (timeStr, shift) = timeText
        return HStack(spacing: StartOrderRow.columnSpacing) {
            StartOrderTimeColumn(layout: timeColumn) {
                HStack(spacing: 3) {
                    if let shift { StartOrderDayShift(text: shift) }
                    // Hora en negrita con cifras tabulares, sin espaciado de letras.
                    Text(timeStr)
                        .ccFont(.s14, weight: .bold)
                        .monospacedDigit()
                        .foregroundStyle(Color.primary)
                        .lineLimit(1)
                }
            }
            // Solo es interactivo cuando se está convirtiendo a hora del usuario:
            // si no, la hora mostrada YA es la oficial de la sede y no hay nada
            // que revelar. Al tocar, popover con la hora oficial original.
            .contentShape(Rectangle())
            .modifier(OfficialTimeTapModifier(
                enabled: viewModel.shouldConvertTime,
                isPresented: $showingOfficialTime,
                officialTime: viewModel.displayTime(entry.startTime),
                location: viewModel.raceLocationLabel
            ))

            if viewModel.isTtt {
                // El casado usa el nombre de la vista; solo el texto visible se traduce.
                let matchedTeam = UciResultsLogic.findMatchingTeam(entry.teamName, teams: viewModel.teams)
                let teamName = Team.localizedName(
                    entry.teamName ?? "", team: matchedTeam, isEnglish: LocaleService.shouldShowEnglishContent
                )
                HStack(spacing: 5) {
                    if let matchedTeam {
                        ResultTeamMark(team: matchedTeam, size: .regular)
                    }
                    Text(teamName.isEmpty ? "-" : teamName)
                        .ccFont(.s14, weight: .medium)
                        .foregroundStyle(teamName.isEmpty ? AppTheme.textMuted : Color.primary)
                        .lineLimit(2)
                }
                .teamLink(matchedTeam?.parentTeamId ?? matchedTeam?.id, name: entry.teamName)
                .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                // Dorsal en recuadro gris (radio de control), como en inscritos.
                Text("\(entry.dorsal)")
                    .ccFont(.s12, weight: .semibold)
                    .monospacedDigit()
                    .frame(width: 28, alignment: .center)
                    .padding(.vertical, 1)
                    .padding(.horizontal, 4)
                    .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                    .foregroundStyle(AppTheme.textMuted)
                    .frame(width: Self.dorsalWidth, alignment: .center)

                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 5) {
                        if let cc = entry.countryCode, !cc.isEmpty {
                            CountryFlag(countryCode: cc, width: 17.33)
                        }
                        RiderNameText(name: entry.riderName?.isEmpty == false ? entry.riderName! : "-", weight: .medium)
                            .foregroundStyle(entry.riderName?.isEmpty == false ? Color.primary : AppTheme.textMuted)
                            .riderLink(entry.riderId.flatMap { viewModel.globalRiderIds[$0] } ?? entry.riderId, name: entry.riderName)
                        if let id = entry.riderId, let mark = viewModel.jerseys[id] {
                            JerseyIcon(mark: mark)
                        }
                    }
                    if let team = entry.teamName, !team.isEmpty {
                        let resolved = UciResultsLogic.findMatchingTeam(team, teams: viewModel.teams)
                        HStack(spacing: 5) {
                            if let resolved {
                                ResultTeamMark(team: resolved, size: .compact)
                            }
                            Text(Team.localizedName(team, team: resolved, isEnglish: LocaleService.shouldShowEnglishContent))
                                .ccFont(.s12)
                                .foregroundStyle(AppTheme.textMuted)
                                .lineLimit(1)
                        }
                        .teamLink(resolved?.parentTeamId ?? resolved?.id, name: team)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, ResultsTableMetrics.rowVerticalPadding)
        .frame(minHeight: 35)
    }

}

// MARK: - Popover hora oficial
// Aplica `onTapGesture` + `popover` solo cuando `enabled` (i.e. cuando la
// vista convierte a la hora del usuario). El popover muestra la hora oficial
// original de la sede — paridad con el tooltip `title=` de la web.
private struct OfficialTimeTapModifier: ViewModifier {
    let enabled: Bool
    @Binding var isPresented: Bool
    let officialTime: String
    let location: String

    func body(content: Content) -> some View {
        if enabled {
            content
                .onTapGesture { isPresented = true }
                .accessibilityAddTraits(.isButton)
                .accessibilityHint(LocaleService.t("Muestra la hora oficial de la sede", "Shows the race-local time"))
                .accessibilityAction { isPresented = true }
                .popover(isPresented: $isPresented) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(LocaleService.t("Hora oficial", "Race-local time"))
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.textMuted)
                        Text(officialTime)
                            .ccFont(.s20, weight: .semibold)
                            .monospacedDigit()
                        if !location.isEmpty {
                            Text(location)
                                .ccFont(.s12)
                                .foregroundStyle(AppTheme.textMuted)
                        }
                    }
                    .padding(14)
                    .presentationCompactAdaptation(.popover)
                }
        } else {
            content
        }
    }
}

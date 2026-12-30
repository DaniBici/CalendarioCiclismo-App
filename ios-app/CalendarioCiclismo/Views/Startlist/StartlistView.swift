import SwiftUI
import QuickLook
import WebKit

private extension Color {
    static func fromHex(_ hex: String) -> Color? {
        let h = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        guard h.count == 6 else { return nil }
        let scanner = Scanner(string: h)
        var rgb: UInt64 = 0
        guard scanner.scanHexInt64(&rgb) else { return nil }
        let r = Double((rgb >> 16) & 0xFF) / 255.0
        let g = Double((rgb >> 8) & 0xFF) / 255.0
        let b = Double(rgb & 0xFF) / 255.0
        return Color(red: r, green: g, blue: b)
    }
}

/// Fondo y texto de cabecera de un equipo (`teamHeaderColors` y
/// `readableTeamHeaderText` de `js/team-appearance.js`): la pareja editorial si
/// llega a contraste 4,5:1 (WCAG AA); si no, el fondo con blanco o negro, el que
/// más contraste dé. nil si falta o no es válido alguno de los dos colores.
enum TeamHeaderPalette {
    static func colors(background: String?, text: String?) -> (background: Color, text: Color)? {
        guard let background = background.flatMap({ Color.fromHex($0.trimmingCharacters(in: .whitespaces)) }),
              let text = text.flatMap({ Color.fromHex($0.trimmingCharacters(in: .whitespaces)) }) else { return nil }
        if contrast(background, text) >= 4.5 { return (background, text) }
        return (background, contrast(background, .black) > contrast(background, .white) ? .black : .white)
    }

    private static func luminance(_ color: Color) -> Double {
        var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
        UIColor(color).getRed(&red, green: &green, blue: &blue, alpha: &alpha)
        func linear(_ value: CGFloat) -> Double {
            let v = Double(value)
            return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
    }

    private static func contrast(_ a: Color, _ b: Color) -> Double {
        let (hi, lo) = (max(luminance(a), luminance(b)), min(luminance(a), luminance(b)))
        return (hi + 0.05) / (lo + 0.05)
    }
}

struct StartlistView: View {
    @State private var viewModel = StartlistViewModel()
    /// Datos de la cabecera: la de Competición en las vueltas por etapas y la
    /// de su jornada en las pruebas de un día, como la web.
    @State private var raceViewModel = RaceDetailViewModel()
    @State private var stageViewModel = StageDetailViewModel()
    @State private var isHeaderLoaded = false
    @State private var contentWidth: CGFloat = 0
    let raceId: String
    /// Carrera sin jornadas publicadas (sin ficha): la lista no lleva a la
    /// competición ni a sus jornadas. Corredores y equipos sí enlazan a sus
    /// fichas cuando están en alcance (decisión de Dani 2026-12-20).
    private var isWithoutRacePage: Bool {
        isHeaderLoaded && raceViewModel.race != nil && raceViewModel.days.isEmpty
    }
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @State private var pdfExporter = StartlistPDFExporter()
    @State private var pdfURL: URL?
    @State private var isExportingPDF = false
    @State private var pdfError: String?
    @State private var showsBibSearch = false
    @State private var safariURL: URL?
    @State private var quickLookURL: URL?
    @State private var offlineAlert: OfflineAccessAlert?

    /// Busca dorsal solo si algún corredor tiene número.
    private var hasBibs: Bool {
        viewModel.teamsList.contains { team in team.riders.contains { ($0.dorsal ?? 0) > 0 } }
    }

    var body: some View {
        ZStack {
            ScrollView {
                VStack(spacing: 12) {
                    if let race = viewModel.race, isHeaderLoaded {
                        header(race)

                        if viewModel.isProvisional {
                            StartlistDisclaimerView(type: .provisional)
                        }

                        if viewModel.teamsList.isEmpty && !viewModel.isLoading {
                            Text(LocaleService.t("No hay inscritos registrados", "No startlist available for this race"))
                                .ccFont(.s14)
                                .foregroundStyle(AppTheme.textMuted)
                                .padding()
                        } else {
                            let count = AdaptiveLayoutPolicy.startlistColumns(
                                width: max(0, contentWidth - 32),
                                isRegular: horizontalSizeClass == .regular
                            )
                            LazyVGrid(
                                columns: Array(
                                    repeating: GridItem(.flexible(minimum: 0), spacing: 12, alignment: .top),
                                    count: count
                                ),
                                alignment: .leading,
                                spacing: 12
                            ) {
                                ForEach(viewModel.teamsList) { team in
                                    StartlistTeamCard(
                                        team: team,
                                        isProvisional: viewModel.isProvisional,
                                        ridersOut: viewModel.ridersOut,
                                        jerseys: viewModel.jerseys,
                                        isOneDay: viewModel.race?.raceFormat == "one_day",
                                        isFemale: viewModel.race?.isFemale == true,
                                        showsBibs: hasBibs
                                    )
                                }
                            }
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.top, 8)
                .padding(.bottom)
            }
            .onGeometryChange(for: CGFloat.self) { geometry in
                geometry.size.width
            } action: { width in
                contentWidth = width
            }
            .refreshable {
                await viewModel.refresh(raceId: raceId)
            }

            if (viewModel.isLoading && viewModel.race == nil) || (viewModel.race != nil && !isHeaderLoaded) {
                LoadingView(title: LocaleService.t("Inscritos", "Startlist"))
            } else if let error = viewModel.error {
                ErrorView(message: error, retry: {
                    Task {
                        await viewModel.load(raceId: raceId)
                    }
                })
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .ccNavigationTitle(viewModel.title)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if viewModel.race != nil && hasBibs {
                CCToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Haptics.play(.primaryAction)
                        showsBibSearch = true
                    } label: {
                        // La lente carga el dibujo arriba a la izquierda: se
                        // desplaza 1 pt para que quede centrado a la vista.
                        BibSearchIcon(size: 22)
                            .offset(x: 1, y: 1)
                    }
                    .accessibilityLabel(LocaleService.t("Busca dorsal", "Find bib"))
                }
            }
            if viewModel.race != nil && !viewModel.teamsList.isEmpty {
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
        .sheet(isPresented: $showsBibSearch) {
            if let race = viewModel.race {
                BibSearchSheet(race: race, loaded: viewModel)
            }
        }
        // Vista previa del sistema: guardar en Archivos, imprimir o compartir.
        .quickLookPreview($pdfURL)
        .safariSheet(url: $safariURL)
        .quickLookSheet(url: $quickLookURL)
        .offlineAccessAlert($offlineAlert)
        .alert(
            LocaleService.t("No se pudo generar el PDF", "Couldn't generate the PDF"),
            isPresented: Binding(get: { pdfError != nil }, set: { if !$0 { pdfError = nil } })
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(pdfError ?? "")
        }
        .task {
            async let header: Void = loadHeader()
            await viewModel.load(raceId: raceId)
            await header
            AnalyticsService.shared.logScreenView("startlist", parameters: [
                "race_name": viewModel.race?.name ?? "",
                "race_id": raceId,
            ])
        }
    }

    /// Cabecera de Competición (vuelta por etapas) o de la jornada (un día). Sin
    /// la jornada, la de Competición con la carrera de la lista.
    @ViewBuilder
    private func header(_ race: Race) -> some View {
        let counts = StartlistCounts(race: race, teamCount: viewModel.teamCount, riderCount: viewModel.riderCount)
        if race.isOneDay, stageViewModel.raceDay != nil, !isWithoutRacePage {
            StageHeaderCard(viewModel: stageViewModel, context: .startlist,
                            identity: AnyView(oneDayIdentity(race: stageViewModel.race ?? race, counts: counts)),
                            safariURL: $safariURL, quickLookURL: $quickLookURL, offlineAlert: $offlineAlert)
        } else {
            RaceHeaderCard(race: raceViewModel.race ?? race, viewModel: raceViewModel,
                           context: .startlist(linksRace: race.isStageRace && !isWithoutRacePage),
                           startlistCounts: counts, safariURL: $safariURL)
        }
    }

    /// Identidad grande de una prueba de un día, como la de Competición: nombre,
    /// fecha y equipos y corredores, con el nivel a la derecha.
    private func oneDayIdentity(race: Race, counts: StartlistCounts) -> some View {
        let day = stageViewModel.raceDay
        return HStack(alignment: .center, spacing: 12) {
            RaceCompetitionIdentity(
                name: race.localizedName, logoUrl: race.logoUrl,
                countryCode: day?.countryCode ?? race.countryCode,
                hideFlag: race.hideFlag == true && day?.countryCode == nil,
                detail: AnyView(VStack(alignment: .leading, spacing: 4) {
                    if let day { Text(DateFormatting.formatDateLongContent(day.dateKey)).ccFont(.s12) }
                    counts.text.ccFont(.s12).padding(.top, StartlistCounts.topSpacing)
                }),
                showFemale: RaceLogic.shouldShowFemaleIndicator(race),
                logoPlaceholder: race.uciCategory != "CN")
            if let badge = counts.levelBadge { badge }
        }
    }

    /// Carrera y jornadas; en una prueba de un día, además, su jornada.
    private func loadHeader() async {
        defer { isHeaderLoaded = true }
        await raceViewModel.load(raceId: raceId)
        guard raceViewModel.race?.isOneDay == true,
              let day = raceViewModel.days.first(where: { !$0.raceDay.isRestDay }) else { return }
        await stageViewModel.load(raceDayId: day.raceDay.id, raceIdHint: raceId, knownRaceDay: day.raceDay)
    }
}

// MARK: - PDF

extension StartlistView {
    /// Genera el PDF con el mismo generador que la web y lo abre en Vista Rápida.
    fileprivate func exportPDF() async {
        guard !isExportingPDF else { return }
        isExportingPDF = true
        defer { isExportingPDF = false }
        do {
            pdfURL = try await pdfExporter.export(raceId: raceId)
            AnalyticsService.shared.logEvent("startlist_pdf", parameters: ["race_id": raceId])
        } catch {
            pdfError = LocaleService.t(
                "Comprueba la conexión e inténtalo de nuevo.",
                "Check your connection and try again."
            )
        }
    }
}

/// Carga en una vista web invisible una página que genera el PDF con el código
/// de la web (fuente única del diseño, compartida con Android) y lo devuelve en
/// base64 por el manejador `ccStartlistPdf` (js/pdf-app-bridge.js):
/// `inscritos-pdf.html` (js/inscritos-pdf.js) y `orden-salida-pdf.html`
/// (js/orden-salida-pdf.js).
@MainActor
final class StartlistPDFExporter: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    enum ExportError: Error {
        case failed(String)
        case timeout
    }

    private static let baseURL = "https://calendariociclismo.app/"
    private static let handlerName = "ccStartlistPdf"
    private var webView: WKWebView?
    private var continuation: CheckedContinuation<URL, Error>?
    private var timeoutTask: Task<Void, Never>?

    /// PDF de inscritos de una carrera.
    func export(raceId: String) async throws -> URL {
        try await export(page: "inscritos-pdf.html", query: URLQueryItem(name: "race", value: raceId))
    }

    /// PDF del orden de salida de una jornada.
    func exportStartOrder(raceDayId: String) async throws -> URL {
        try await export(page: "orden-salida-pdf.html", query: URLQueryItem(name: "day", value: raceDayId))
    }

    private func export(page: String, query: URLQueryItem) async throws -> URL {
        finish(.failure(ExportError.failed("cancelled")))
        var components = URLComponents(string: Self.baseURL + page)!
        components.queryItems = [
            query,
            URLQueryItem(name: "lang", value: LocaleService.isEnglish ? "en" : "es"),
        ]
        guard let url = components.url else { throw ExportError.failed("url") }

        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            let configuration = WKWebViewConfiguration()
            configuration.websiteDataStore = .nonPersistent()
            configuration.userContentController.add(WeakScriptMessageHandler(self), name: Self.handlerName)
            let webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 800), configuration: configuration)
            webView.navigationDelegate = self
            // Dentro de la ventana (transparente) para que WebKit no suspenda el JS.
            webView.alpha = 0
            webView.isUserInteractionEnabled = false
            if let window = UIApplication.shared.connectedScenes
                .compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first {
                window.insertSubview(webView, at: 0)
            }
            self.webView = webView
            webView.load(URLRequest(url: url))
            timeoutTask = Task { [weak self] in
                try? await Task.sleep(for: .seconds(45))
                guard !Task.isCancelled else { return }
                self?.finish(.failure(ExportError.timeout))
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        guard type == "pdf",
              let fileName = body["fileName"] as? String,
              let base64 = body["base64"] as? String,
              let data = Data(base64Encoded: base64) else {
            finish(.failure(ExportError.failed(body["message"] as? String ?? "error")))
            return
        }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
        do {
            try data.write(to: url, options: .atomic)
            finish(.success(url))
        } catch {
            finish(.failure(error))
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        finish(.failure(error))
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        finish(.failure(error))
    }

    private func finish(_ result: Result<URL, Error>) {
        timeoutTask?.cancel()
        timeoutTask = nil
        if let webView {
            webView.stopLoading()
            webView.configuration.userContentController.removeScriptMessageHandler(forName: Self.handlerName)
            webView.removeFromSuperview()
        }
        webView = nil
        continuation?.resume(with: result)
        continuation = nil
    }
}

/// Evita el ciclo de retención entre WKUserContentController y el exportador.
private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

// MARK: - Recuento

/// Equipos y corredores de la lista, en una línea bajo la categoría (y las
/// etapas y fechas) o bajo la fecha de la cabecera, y la nota de nivel arriba
/// a la derecha.
struct StartlistCounts {
    let race: Race
    let teamCount: Int
    let riderCount: Int

    /// «22 equipos | 151 corredores», con las cifras en negrita y en el color
    /// del texto, como «6 etapas». Sin equipos reales (startlist 100 %
    /// ficticio "Individual") no se muestra «0 equipos»: solo los corredores.
    var text: Text {
        let riders: String = riderCount == 1
            ? LocaleService.t(race.isFemale ? "corredora" : "corredor", "rider")
            : LocaleService.t(race.isFemale ? "corredoras" : "corredores", "riders")
        func number(_ n: Int) -> Text { Text("\(n)").fontWeight(.bold).foregroundStyle(Color.primary) }
        let ridersText = number(riderCount) + Text(" \(riders)")
        guard teamCount > 0 else { return ridersText }
        let teams = teamCount == 1 ? LocaleService.t("equipo", "team") : LocaleService.t("equipos", "teams")
        return number(teamCount) + Text(" \(teams)") + MetaSeparator.text + ridersText
    }

    /// Aire sobre la línea, para separarla de la anterior.
    static let topSpacing: CGFloat = 4

    @MainActor var levelBadge: AnyView? {
        guard let grade = race.startlistGrade, let score = race.startlistScore else { return nil }
        return AnyView(StartlistLevelBadge(grade: grade, score: score, isFemale: race.isFemale))
    }
}

// MARK: - Nivel de la lista

/// Nota de la lista de salida (S–F) calculada por la base con el ránking UCI
/// de los inscritos: cuadrado del tamaño del logo con la letra y, debajo, la
/// puntuación. Al tocarlo explica qué mide.
struct StartlistLevelBadge: View {
    let grade: String
    let score: Int
    let isFemale: Bool
    @State private var showsHelp = false

    /// Fondo y letra de cada nivel, iguales en claro y en oscuro.
    private var colors: (fill: Color, text: Color) {
        switch grade {
        case "S": return (Color(hex: "b3261e"), .white)
        case "A": return (Color(hex: "e8590c"), .white)
        case "B": return (Color(hex: "f08c00"), Color(hex: "1f1f1f"))
        case "C": return (Color(hex: "2b8a3e"), .white)
        case "D": return (Color(hex: "1971c2"), .white)
        case "E": return (Color(hex: "5f3dc4"), .white)
        default:  return (Color(hex: "6c737d"), .white)
        }
    }

    private var scoreText: String {
        // Separador de miles también con cuatro cifras («2.960»), que el
        // formato español del sistema no agrupa.
        let digits = String(abs(score))
        let separator: Character = LocaleService.isEnglish ? "," : "."
        var out = ""
        for (index, digit) in digits.enumerated() {
            if index > 0, (digits.count - index) % 3 == 0 { out.append(separator) }
            out.append(digit)
        }
        return out
    }

    private var help: String {
        LocaleService.t(
            isFemale
                ? "Nivel de la carrera calculado con el ránking UCI de las inscritas"
                : "Nivel de la carrera calculado con el ránking UCI de los inscritos",
            "Race level based on the UCI ranking of the entered riders"
        )
    }

    var body: some View {
        let c = colors
        Button {
            showsHelp = true
        } label: {
            VStack(spacing: 4) {
                Text(grade)
                    .ccFont(.s28, weight: .bold)
                    .foregroundStyle(c.text)
                    .frame(width: 48, height: 48)
                    .background(Rectangle().fill(c.fill))
                Text(scoreText)
                    .ccFont(.s12)
                    .monospacedDigit()
                    .foregroundStyle(AppTheme.textMuted)
                    .lineLimit(1)
                    .fixedSize()
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(LocaleService.t("Nivel \(grade), \(scoreText) puntos", "Level \(grade), \(scoreText) points"))
        .accessibilityHint(help)
        .accessibilityAddTraits(.isButton)
        .popover(isPresented: $showsHelp) {
            Text(help)
                .ccFont(.s12)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: 280)
                .padding(12)
                .presentationCompactAdaptation(.popover)
        }
    }
}

// MARK: - Disclaimer

enum DisclaimerType {
    case provisional
}

struct StartlistDisclaimerView: View {
    let type: DisclaimerType

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if !title.isEmpty {
                HStack(spacing: 8) {
                    Image(ccSymbol: "info.circle")
                        .font(.cc(16))
                        .foregroundStyle(AppTheme.textMuted)
                        .accessibilityHidden(true)

                    // Aviso de lista provisional: título 14 SemiBold en acento y
                    // cuerpo 12 atenuado sobre tarjeta Grafito, como web y Android.
                    Text(title)
                        .ccFont(.s14, weight: .semibold)
                        .foregroundStyle(AppTheme.accentText)

                    Spacer()
                }
            }

            Text(message)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
    }

    private var title: String {
        switch type {
        case .provisional:
            return LocaleService.t("Lista provisional", "Provisional Startlist")
        }
    }

    private var message: String {
        switch type {
        case .provisional:
            return LocaleService.t(
                "No se considera definitiva hasta la reunión de directores. Esta indicación desaparecerá cuando sea oficial.",
                "Not considered final until the team managers' meeting. This notice will disappear once it is official."
            )
        }
    }
}

// MARK: - Team Card

struct StartlistTeamCard: View {
    let team: StartlistTeamWithRiders
    let isProvisional: Bool
    /// Corredores fuera de carrera por globalRiderId (tachado de abandonos).
    var ridersOut: [String: RiderOut] = [:]
    /// Maillots vigentes por globalRiderId.
    var jerseys: [String: JerseyMark] = [:]
    var isOneDay: Bool = false
    var isFemale: Bool = false
    /// Muestra la columna de dorsales; se oculta cuando ningún corredor de la lista tiene dorsal.
    var showsBibs: Bool = true

    var body: some View {
        // Tarjeta de equipo: cabecera con los colores editoriales del equipo y
        // la lista de corredores sobre la superficie neutra.
        VStack(spacing: 0) {
            // Los estados sin equipo van SIN cabecera (ocultación cosmética,
            // espejo de la web/Android): solo se listan sus corredores.
            if !team.isNoTeamPlaceholder {
                StartlistTeamHeaderView(team: team, isProvisional: isProvisional)
            }

            VStack(spacing: 0) {
                ForEach(team.riders) { rider in
                    StartlistRiderRowView(
                        rider: rider,
                        out: rider.globalRiderId.flatMap { ridersOut[$0] },
                        isOneDay: isOneDay,
                        showsMarks: true,
                        jersey: rider.globalRiderId.flatMap { jerseys[$0] },
                        isFemale: isFemale,
                        showsBibs: showsBibs
                    )
                }
            }
            .padding(.vertical, 4)
            .background(AppTheme.cardBackground)
        }
        .ccCardSurface()
    }
}

// MARK: - Team Header

struct StartlistTeamHeaderView: View {
    let team: StartlistTeamWithRiders
    let isProvisional: Bool

    /// Fondo y texto editoriales del equipo; nil si falta o no es válido
    /// alguno de los dos.
    private var headerColors: (background: Color, text: Color)? {
        guard let team = team.team else { return nil }
        return TeamHeaderPalette.colors(background: team.headerBg, text: team.headerText)
    }

    var body: some View {
        HStack(spacing: 8) {
            Text(team.displayName)
                .ccFont(.s14, weight: .bold)
                .lineLimit(1)
                .foregroundStyle(headerColors?.text ?? .primary)
                .teamLink(team.teamId ?? team.team?.id, name: team.teamName)

            Spacer()

            if isProvisional {
                ZStack {
                    RoundedRectangle(cornerRadius: 4)
                        .fill(team.isConfirmed ? Color.accentColor : (Color.fromHex("#6B7280") ?? .gray))
                    Image(ccSymbol: team.isConfirmed ? "checkmark" : "xmark")
                        .font(.cc(10, weight: .bold))
                        .foregroundStyle(team.isConfirmed ? AppTheme.onAccent : Color.white)
                }
                .frame(width: 18, height: 18)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(team.isConfirmed
                    ? LocaleService.t("Confirmado", "Confirmed")
                    : LocaleService.t("Sin confirmar", "Not confirmed"))
            }
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 38)
        .background(headerColors?.background ?? AppTheme.cardBackgroundHover)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

// MARK: - Rider Row

struct StartlistRiderRowView: View {
    let rider: StartlistRiderView
    /// Fuera de carrera (abandono/no-salida/fuera de control/descalificación).
    var out: RiderOut? = nil
    var isOneDay: Bool = false
    /// Distintivos junto al nombre (J/Y, W, P, D, S): solo en la lista de inscritos,
    /// no en Busca dorsal.
    var showsMarks: Bool = false
    /// Maillot de líder o de campeón, detrás del nombre (solo en la lista de inscritos).
    var jersey: JerseyMark? = nil
    var isFemale: Bool = false
    /// Columna de dorsales: se oculta cuando ningún corredor de la lista tiene dorsal (como el PDF).
    var showsBibs: Bool = true
    /// Columna del dorsal: crece con la letra para no cortar tres cifras.
    @ScaledMetric(relativeTo: .footnote) private var bibWidth: CGFloat = 28

    var body: some View {
        rowContent
    }

    private func nameAndMarks(isOut: Bool) -> some View {
        HStack(spacing: 6) {
            RiderNameText(name: rider.fullName, weight: .regular, strikethrough: isOut)
                .riderLink(rider.globalRiderId, name: rider.fullName)
            if let jersey {
                // Con la carrera terminada, un icono por clasificación ganada.
                ForEach(Array(jersey.all.enumerated()), id: \.offset) { _, mark in
                    JerseyIcon(mark: mark)
                }
            }
            if showsMarks {
                RiderMarksView(rider: rider, isFemale: isFemale)
            }
        }
    }

    private func outReasonText(_ out: RiderOut) -> some View {
        MetaSeparator.text(outReason(out))
            .ccFont(.s12, weight: .semibold)
            .foregroundStyle(AppTheme.red)
            .lineLimit(1)
            .fixedSize()
    }

    private var rowContent: some View {
        let isOut = out != nil
        // Fuera de carrera → fila atenuada (opacidad, no color → dark-mode safe).
        return HStack(spacing: 10) {
            // Dorsal en recuadro gris (radio de control), como la web. Sin
            // dorsales en la lista, la columna desaparece igual que en el PDF.
            if showsBibs {
                if let dorsal = rider.dorsal, dorsal > 0 {
                    Text("\(dorsal)")
                        .ccFont(.s12, weight: .semibold)
                        .monospacedDigit()
                        .frame(width: bibWidth, alignment: .center)
                        .padding(.vertical, 1)
                        .padding(.horizontal, 4)
                        .background(AppTheme.neutralFill, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                        .foregroundStyle(AppTheme.textMuted)
                        .accessibilityLabel(LocaleService.t("Dorsal \(dorsal)", "Bib \(dorsal)"))
                } else {
                    Color.clear
                        .frame(width: bibWidth + 8, height: 20)
                }
            }

            // Flag (solo si existe countryCode)
            CountryFlag(countryCode: rider.countryCode)

            // Una línea: nombre (tachado si fuera de carrera; con inicial y, si
            // tampoco cabe, «…»), distintivos y, a la derecha, el motivo. Si el
            // nombre entero no cabe junto al motivo, el motivo baja a otra línea.
            if let out {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 10) {
                        nameAndMarks(isOut: isOut)
                        Spacer(minLength: 0)
                        outReasonText(out)
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        nameAndMarks(isOut: isOut)
                        outReasonText(out)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                nameAndMarks(isOut: isOut)
                Spacer(minLength: 0)
            }
        }
        .opacity(isOut ? 0.55 : 1)
        .padding(.horizontal, 12)
        .padding(.vertical, 5)
        .background(AppTheme.cardBackground)
        // Fila entera en un elemento; con distintivos (botones) se recorre
        // por partes para poder abrirlos.
        .accessibilityElement(children: showsMarks ? .contain : .combine)
    }

    /// «ABN · etapa 2», «ABN · prólogo» o solo «ABN» en pruebas de un día.
    private func outReason(_ out: RiderOut) -> String {
        let label = UciResultsLogic.irmLabel(out.irm, isEn: LocaleService.shouldShowEnglishContent)
        guard let sn = out.stageNumber, !isOneDay else { return label }
        if sn == 0 { return LocaleService.t("\(label) · prólogo", "\(label) · prologue") }
        return LocaleService.t("\(label) · etapa \(sn)", "\(label) · stage \(sn)")
    }
}

// MARK: - Rider marks

/// Distintivos del corredor junto al nombre, en el orden de la web: J/Y
/// (jóvenes), W o P (corredor del WorldTeam o del ProTeam con su filial), D
/// (de la filial con la matriz) y S (stagiaire). Mismo dibujo que
/// `.rider-mark` de css/app.css.
struct RiderMarksView: View {
    let rider: StartlistRiderView
    let isFemale: Bool

    enum Kind { case youth, worldTeam, proTeam, development, trainee }

    private var kinds: [Kind] {
        var list: [Kind] = []
        if rider.youthEligible { list.append(.youth) }
        switch rider.teamRole {
        case "worldteam": list.append(.worldTeam)
        case "proteam": list.append(.proTeam)
        case "development": list.append(.development)
        default: break
        }
        if rider.isTrainee { list.append(.trainee) }
        return list
    }

    var body: some View {
        if !kinds.isEmpty {
            HStack(spacing: 3) {
                ForEach(kinds, id: \.self) { RiderMarkView(kind: $0, isFemale: isFemale) }
            }
            .fixedSize()
        }
    }
}

/// Círculo de 16 pt con la letra; al tocarlo, un globo con su significado.
struct RiderMarkView: View {
    let kind: RiderMarksView.Kind
    let isFemale: Bool
    @State private var showsLabel = false
    @Environment(\.colorScheme) private var colorScheme

    private var letter: String {
        switch kind {
        case .youth: return LocaleService.t("J", "Y")
        case .worldTeam: return "W"
        case .proTeam: return "P"
        case .development: return "D"
        case .trainee: return "S"
        }
    }

    private var label: String {
        switch kind {
        case .youth:
            return LocaleService.t("Opta a la clasificación de jóvenes", "Eligible for the young rider classification")
        case .worldTeam:
            return isFemale
                ? LocaleService.t("Corredora del equipo WorldTour", "WorldTour team rider")
                : LocaleService.t("Corredor del equipo WorldTour", "WorldTour team rider")
        case .proTeam:
            return isFemale
                ? LocaleService.t("Corredora del equipo ProTeam", "ProTeam rider")
                : LocaleService.t("Corredor del equipo ProTeam", "ProTeam rider")
        case .development:
            return isFemale
                ? LocaleService.t("Corredora del equipo de desarrollo", "Development team rider")
                : LocaleService.t("Corredor del equipo de desarrollo", "Development team rider")
        case .trainee:
            return isFemale
                ? LocaleService.t("Stagiaire: corredora a prueba en el equipo", "Stagiaire: rider on trial with the team")
                : LocaleService.t("Stagiaire: corredor a prueba en el equipo", "Stagiaire: rider on trial with the team")
        }
    }

    /// J/Y en blanco, como el maillot; W en el azul WorldTour de la web
    /// (`--badge-wt-*`); P con relleno neutro; D solo con contorno; S con
    /// contorno discontinuo.
    private var colors: (fill: Color, stroke: Color, text: Color) {
        let dark = colorScheme == .dark
        switch kind {
        case .youth:
            return (.white, AppTheme.borderLight, Color(red: 0x1F / 255, green: 0x1F / 255, blue: 0x1F / 255))
        case .worldTeam:
            let blue = dark ? Color(red: 0xAA / 255, green: 0xC7 / 255, blue: 1) : Color(red: 0x08 / 255, green: 0x42 / 255, blue: 0xA0 / 255)
            let fill = dark ? blue.opacity(0.15) : Color(red: 0xD3 / 255, green: 0xE3 / 255, blue: 0xFD / 255)
            return (fill, blue, blue)
        case .proTeam:
            return (Color.primary.opacity(0.14), AppTheme.textMuted, .primary)
        case .development, .trainee:
            return (.clear, AppTheme.textMuted, AppTheme.textMuted)
        }
    }

    var body: some View {
        let c = colors
        Button {
            showsLabel = true
        } label: {
            Text(letter)
                .font(.cc(9.5, weight: .bold))
                .foregroundStyle(c.text)
                .frame(width: 16, height: 16)
                .background(Circle().fill(c.fill))
                .overlay(Circle().strokeBorder(c.stroke, style: StrokeStyle(lineWidth: 1, dash: kind == .trainee ? [2, 1.5] : [])))
                .padding(.vertical, 6)
                .minimumHitArea(CGSize(width: 16, height: 28))
        }
        .buttonStyle(.plain)
        .padding(.vertical, -6)
        .help(label)
        .accessibilityLabel(label)
        .popover(isPresented: $showsLabel) {
            Text(label)
                .ccFont(.s12)
                .padding(12)
                .presentationCompactAdaptation(.popover)
        }
    }
}

// MARK: - Team colors

/// Tres franjas del cuadrado de colores (`teamStripes` de la web), en
/// Resultados, orden de salida e inscritos.
struct TeamColorBands: View {
    let team: Team
    var width: CGFloat = 14
    var height: CGFloat = 15

    var body: some View {
        if team.hasVisibleBadge {
            HStack(spacing: 0) {
                Color.fromHex(team.badgeTorsoSides) ?? .clear
                Color.fromHex(team.badgeTorsoCenter) ?? .clear
                Color.fromHex(team.badgeShorts) ?? .clear
            }
            .frame(width: width, height: height)
            .overlay {
                Rectangle()
                    .strokeBorder(AppTheme.borderLight, lineWidth: 1)
            }
            .accessibilityHidden(true)
        }
    }
}

// MARK: - Helpers


#Preview {
    NavigationStack {
        StartlistView(raceId: "test-race")
    }
}

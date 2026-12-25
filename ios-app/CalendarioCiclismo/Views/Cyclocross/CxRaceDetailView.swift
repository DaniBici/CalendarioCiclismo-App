import SwiftUI
import WebKit

enum CxDetailSection: String, CaseIterable, Identifiable {
    case programme, startlist, results, general, videos
    var id: String { rawValue }
    @MainActor var title: String {
        switch self {
        case .programme: CyclocrossPresentation.t("Programa", "Programme")
        case .startlist: CyclocrossPresentation.t("Dorsales", "Startlist")
        case .results: CyclocrossPresentation.t("Resultados", "Results")
        case .general: CyclocrossPresentation.t("General", "Standings")
        case .videos: CyclocrossPresentation.t("Vídeos", "Videos")
        }
    }
}

@MainActor struct CxDetailSelection {
    let section: CxDetailSection
    let category: String?
    static func from(anchor: String?, detail: CxDetail) -> Self {
        if anchor == "general" { return Self(section: .general, category: nil) }
        if anchor == "videos" { return Self(section: .videos, category: nil) }
        if anchor == "programme" || anchor == "tv" {
            let available = actualCategories(detail)
            return Self(section: .programme, category: available.contains("ME") ? "ME" : available.first)
        }
        if let anchor, anchor.hasPrefix("general-") { return Self(section: .general, category: String(anchor.dropFirst(8))) }
        if let anchor, anchor.hasPrefix("resultados-") { return Self(section: .results, category: String(anchor.dropFirst(11))) }
        if let anchor, anchor.hasPrefix("inscritos-") { return Self(section: .startlist, category: String(anchor.dropFirst(10))) }
        if let anchor, let category = detail.race.categories.first(where: { $0.category == anchor }) {
            return Self(section: resultCategories(detail).contains(category.category) ? .results : .programme, category: anchor)
        }
        let results = resultCategories(detail)
        let available = results.isEmpty ? actualCategories(detail) : results
        // Sección por defecto de la web: resultados, programa con horario,
        // dorsales y, por último, programa. La TV no la altera.
        let fallback: CxDetailSection = hasScheduledProgramme(detail) || detail.startlist.isEmpty ? .programme : .startlist
        return Self(section: results.isEmpty ? fallback : .results,
                    category: available.contains("ME") ? "ME" : available.first)
    }
    static func actualCategories(_ detail: CxDetail) -> [String] {
        CyclocrossLogic.categories.filter { code in detail.race.categories.contains {
            $0.category == code && CyclocrossLogic.dateInSeason($0.dateKey ?? detail.race.dateKey, season: detail.race.seasonKey)
        } }
    }
    static func resultCategories(_ detail: CxDetail) -> [String] {
        actualCategories(detail).filter { code in detail.race.categories.contains {
            $0.category == code && ["official", "provisional"].contains($0.resultsStatus)
        } && detail.results.contains { $0.category == code } }
    }
    /// General de la ficha: solo con la manga que la alimenta en oficial y la
    /// ronda ya incluida en la publicación.
    static func generalCategories(_ detail: CxDetail) -> [String] {
        CyclocrossLogic.categories.filter { code in
            guard detail.standings.contains(where: { $0.category == code }) else { return false }
            let source = detail.race.tournament?.pointsScheme?.categories?[code]?.extras?.derived?.fromCategory ?? code
            let official = detail.race.categories.contains { $0.category == source && $0.resultsStatus == "official" }
            guard resultCategories(detail).contains(source), official,
                  let state = detail.standingsState?.first(where: { $0.category == code }) else { return false }
            return ["ready", "manual"].contains(state.status) && state.roundIds.contains(detail.race.id)
        }
    }
    /// Categorías con horario verificado, por día y hora de salida: la que no
    /// lo tiene no se lista en Horarios ni en la columna lateral.
    /// Tiempo de la cabecera de Horarios: el día de la Elite masculina o, sin ella,
    /// el último con mangas (`scripts/weather/weather-sync.mjs`, `js/cx-race.js`).
    static func weather(_ weather: RaceWeather?, detail: CxDetail) -> RaceWeatherDisplay? {
        guard !detail.race.isCancelled else { return nil }
        let scheduled = scheduledCategories(detail).filter { !$0.isCancelled }
        let day: (CxCategory) -> String = { $0.dateKey ?? detail.race.dateKey }
        guard let dateKey = scheduled.first(where: { $0.category == "ME" }).map(day) ?? scheduled.map(day).max() else { return nil }
        return RaceWeatherLogic.display(weather, dateKey: dateKey)
    }
    static func scheduledCategories(_ detail: CxDetail) -> [CxCategory] {
        let actual = actualCategories(detail)
        return detail.race.categories.filter { actual.contains($0.category) && $0.startTimeUtc != nil }.sorted {
            let left = $0.dateKey ?? detail.race.dateKey, right = $1.dateKey ?? detail.race.dateKey
            if left != right { return left < right }
            return (CyclocrossLogic.instant($0.startTimeUtc) ?? .distantFuture) < (CyclocrossLogic.instant($1.startTimeUtc) ?? .distantFuture)
        }
    }
    private static func hasScheduledProgramme(_ detail: CxDetail) -> Bool {
        let actual = Set(actualCategories(detail))
        return detail.race.categories.contains { actual.contains($0.category) && $0.startTimeUtc != nil }
    }
    /// TV en directo (de cualquier región), estado de TV sin emisión o Revive
    /// de la región: la TV vive en el programa, que se muestra aunque no haya
    /// horarios.
    static func hasMedia(_ detail: CxDetail, allowedGroups: Set<String>? = nil, at now: Date = Date()) -> Bool {
        let media = CyclocrossPresentation.programmeMedia(detail, allowedGroups: allowedGroups ?? RegionService.shared.allowedBroadcastGroups, at: now)
        return media.showsTVSection || !media.revive.isEmpty
    }
    static func sections(_ detail: CxDetail) -> [CxDetailSection] {
        let hasProgramme = hasScheduledProgramme(detail) || hasMedia(detail)
        let hasStartlist = !detail.startlist.isEmpty
        return (hasProgramme ? [.programme] : []) + (hasStartlist ? [.startlist] : []) + (resultCategories(detail).isEmpty ? [] : [.results])
            + (generalCategories(detail).isEmpty ? [] : [.general])
            + (CyclocrossPresentation.videos(detail).isEmpty ? [] : [.videos])
    }
    static func showsSectionSelector(_ detail: CxDetail) -> Bool {
        sections(detail).count > 1 && (hasScheduledProgramme(detail) || hasMedia(detail) || !detail.startlist.isEmpty || !CyclocrossPresentation.videos(detail).isEmpty)
    }
    static func categories(_ detail: CxDetail, section: CxDetailSection) -> [String] {
        switch section {
        case .results: resultCategories(detail)
        case .general: generalCategories(detail)
        case .videos: []
        default: actualCategories(detail)
        }
    }
    func normalized(_ detail: CxDetail) -> Self {
        let sections = Self.sections(detail)
        let available = sections.contains(section) ? section : (sections.first ?? .programme)
        let codes = Self.categories(detail, section: available)
        return Self(section: available, category: available == section && codes.contains(category ?? "") ? category : codes.contains("ME") ? "ME" : codes.first)
    }
    static func standingMode(_ detail: CxDetail, category: String) -> String? {
        guard let mode = detail.race.tournament?.pointsScheme?.categories?[category]?.mode, ["points", "time"].contains(mode) else { return nil }
        return mode
    }
}

struct CxRaceDetailView: View {
    let raceId: String
    var anchor: String? = nil
    /// Nombre de la prueba si el llamador lo conoce: rotula la pantalla de carga.
    var titleHint: String? = nil
    @State private var data: CxDetail?
    /// Previsión de la carrera (`race_weather`), en la cabecera de Horarios.
    @State private var weather: RaceWeather?
    /// Descargas en curso y orden de lanzamiento: solo la última publica.
    @State private var inFlight = 0
    @State private var refreshSequence = 0
    @State private var loaded = false
    @State private var error: String?
    @State private var section = CxDetailSection.programme
    @State private var category = ""
    /// Última selección aplicada desde el ancla y si ya se publicó un detalle
    /// no cacheado (ver `accept`).
    @State private var anchorSelection: (section: CxDetailSection, category: String)?
    @State private var freshPublished = false
    @State private var region = RegionService.shared
    @State private var locale = LocaleService.shared
    @State private var round: CxRound?
    /// Numeración de rondas de la temporada: cabeceras «#n» de la general.
    @State private var tournamentRounds: [String: CxRound] = [:]
    /// Mapa precargado durante la pantalla de carga: el contenido se publica
    /// con la imagen ya disponible, sin cargas asíncronas posteriores.
    @State private var mapImage: UIImage?
    @State private var mapImageUrl: String?
    /// Catálogo CX indexado una vez por publicación: resultados y generales
    /// casan cada fila sin volver a normalizar los ~400 equipos al pintar.
    @State private var teamMatcher = UciResultsLogic.TeamMatcher(teams: [])
    /// Huella del último detalle publicado: el refresco de cada minuto no
    /// reconstruye la ficha (ni la clasificación) si los datos no cambian.
    @State private var publishedFingerprint: Data?
    /// Web oficial, Libro de Ruta y Mapa se abren dentro de la app mediante
    /// `SFSafariViewController`, igual que en carretera (StageDetailView).
    @State private var safariURL: URL?
    /// Aviso sin conexión de los enlaces de TV, Revive y vídeos (mecanismo de
    /// carretera).
    @State private var offlineAlert: OfflineAccessAlert?
    @State private var didScrollToTv = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    var body: some View {
        Group {
            // Primera carga: pantalla completa de marca (sin perfil inferior,
            // como las transiciones de Hoy). Fuera del ScrollView: dentro del
            // LazyVStack la altura máxima no se expande y el cargador queda
            // pegado arriba en vez de centrado.
            if data == nil, error == nil, !loaded {
                LoadingView(branded: true, showProfile: false, title: titleHint ?? CyclocrossPresentation.t("Ciclocross", "Cyclocross"))
            } else {
                GeometryReader { proxy in
                    ScrollViewReader { reader in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 14, pinnedViews: [.sectionHeaders]) {
                            // Sin indicador en línea durante el refresco periódico:
                            // insertarlo sobre el contenido desplazaba la
                            // clasificación cada minuto. Tirar para refrescar
                            // conserva su propio indicador.
                            if let error {
                                Text(error).foregroundStyle(.red)
                                Button(CyclocrossPresentation.t("Reintentar", "Retry")) { Task { await refresh() } }.buttonStyle(.bordered).buttonBorderShape(.roundedRectangle(radius: AppTheme.Radius.control))
                            }
                            if let data, CyclocrossPresentation.isHidden(data.race) {
                                CxSpanishAudienceView()
                            } else if let data {
                                header(data.race, assets: data.assets ?? [])
                                detailLayout(data, proxy: proxy)
                            } else if loaded, error == nil {
                                empty(CyclocrossPresentation.t("Carrera no disponible", "Race unavailable"))
                            }
                        }.padding()
                    }
                    // Próximas → TV: el Programa se desplaza una vez a su panel de TV.
                    .onChange(of: loaded) { _, isLoaded in
                        guard isLoaded, anchor == "tv", !didScrollToTv else { return }
                        didScrollToTv = true
                        Task { @MainActor in
                            try? await Task.sleep(for: .milliseconds(200))
                            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.3)) { reader.scrollTo("cx-tv", anchor: .top) }
                        }
                    }
                    }
                }
            }
        }
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(CyclocrossPresentation.t("Ciclocross", "Cyclocross"))
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            if let race = data?.race, let tournament = race.tournament {
                CCToolbarItem(placement: .topBarTrailing) { tournamentLink(tournament, season: race.seasonKey) }
            }
        }
        .safariSheet(url: $safariURL)
        .offlineAccessAlert($offlineAlert)
        .refreshable { await refresh(forceArtwork: true) }
        // Una vez por apertura, al disponer del nombre: el refresco de cada
        // minuto y la sustitución de la caché por la red no repiten la vista.
        // Mismos parámetros que race_detail; sin race_day_id, de modo que no
        // suma en «Etapas más vistas».
        .onChange(of: data?.race.id) { _, id in
            guard let race = data?.race, race.id == id, !CyclocrossPresentation.isHidden(race) else { return }
            AnalyticsService.shared.logScreenView("cx_race", parameters: [
                "race_id": race.id,
                "race_name": race.name,
            ])
        }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            // La carga al abrir, al volver a la ficha o a primer plano se
            // lanza aunque siga en vuelo la de una tarea anterior ya
            // cancelada; solo el latido de 60 s se omite con una en curso.
            var heartbeat = false
            while !Task.isCancelled {
                await refresh(heartbeat: heartbeat)
                heartbeat = true
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
            }
        }
    }

    @ViewBuilder
    private func detailLayout(_ detail: CxDetail, proxy: GeometryProxy) -> some View {
        let wide = AdaptiveLayoutPolicy.usesWideDetail(
            width: proxy.size.width,
            isRegular: horizontalSizeClass == .regular
        )
        let mapUrl = section == .videos ? nil : mapAssetUrl(detail)
        let videoColumns = AdaptiveLayoutPolicy.videoColumns(
            width: max(0, proxy.size.width - 32),
            isLandscape: proxy.size.width > proxy.size.height,
            isRegular: horizontalSizeClass == .regular
        )
        // Resultados y Dorsales llevan columna lateral como en carretera: mapa
        // en pequeño y, debajo, los datos de la jornada (el horario), con la
        // categoría seleccionada resaltada (web `res-layout--context`).
        let raceData = [.results, .startlist].contains(section) && !CxDetailSelection.scheduledCategories(detail).isEmpty
        Section {
            if wide, mapUrl != nil || raceData {
                let gap = detailColumnSpacing(in: proxy)
                if section == .programme, let url = mapUrl {
                    HStack(alignment: .top, spacing: gap) {
                        CxMapView(url: url, preloaded: mapImageUrl == url.absoluteString ? mapImage : nil)
                            .frame(maxWidth: .infinity, alignment: .top)
                        selectedContent(detail, wide: true)
                            .frame(width: AdaptiveLayoutPolicy.contextColumnWidth(containerWidth: proxy.size.width), alignment: .top)
                    }
                } else {
                    HStack(alignment: .top, spacing: gap) {
                        selectedContent(detail, wide: true)
                            .environment(\.resultsTeamColumnWidth, AdaptiveLayoutPolicy.teamColumnWidth(
                                tableWidth: proxy.size.width - 32 - gap
                                    - AdaptiveLayoutPolicy.contextColumnWidth(containerWidth: proxy.size.width)
                            ))
                            .frame(maxWidth: .infinity, alignment: .top)
                        sideColumn(detail, mapUrl: mapUrl, raceData: raceData)
                            .frame(width: AdaptiveLayoutPolicy.contextColumnWidth(containerWidth: proxy.size.width), alignment: .top)
                    }
                }
            } else {
                selectedContent(detail, wide: false, videoColumns: videoColumns)
                    .environment(\.resultsTeamColumnWidth, AdaptiveLayoutPolicy.teamColumnWidth(tableWidth: proxy.size.width - 32))
                sideColumn(detail, mapUrl: mapUrl, raceData: raceData)
            }
        } header: {
            if CxDetailSelection.showsSectionSelector(detail) || section != .programme {
                VStack(alignment: .leading, spacing: 0) {
                    if CxDetailSelection.showsSectionSelector(detail) { sectionControls }
                    if section != .programme, section != .videos { categoryControls(CxDetailSelection.categories(detail, section: section), selection: $category) }
                }
                .padding(.vertical, 4)
                .background(AppTheme.background)
            }
        }
    }

    @ViewBuilder
    private func selectedContent(_ detail: CxDetail, wide: Bool, videoColumns: Int = 1) -> some View {
        if section == .programme {
            // En ancho, Horarios y TV comparten la columna estrecha junto al
            // mapa, con una sola columna de emisoras (web: `.cx-programme-side`).
            CxProgrammeSection(
                detail: detail,
                weather: CxDetailSelection.weather(weather, detail: detail),
                onStartlist: { code in category = code; section = .startlist },
                onResults: { code in category = code; section = .results },
                onOpenLink: { BroadcastLinkOpener.open($0, offlineAlert: $offlineAlert) }
            )
        } else if section == .videos {
            CxVideosSection(videos: CyclocrossPresentation.videos(detail),
                            columns: videoColumns,
                            onOpen: { BroadcastLinkOpener.open($0, offlineAlert: $offlineAlert) })
        } else if section == .general {
            // Con columnas de ronda, el gesto horizontal desplaza la tabla y no
            // cambia de categoría.
            let rows = detail.standings.filter { $0.category == category }
            let rounds = CxStandingsTable.hasRounds(state: detail.standingsState?.first { $0.category == category },
                mode: CyclocrossPresentation.standingMode(scheme: detail.race.tournament?.pointsScheme, category: category, rows: rows))
            CxStandingsSection(detail: detail, category: category, matcher: teamMatcher, rounds: tournamentRounds)
                .contentShape(Rectangle())
                .classificationSwipe(options: rounds ? [] : CxDetailSelection.categories(detail, section: section), current: category) { category = $0 }
        } else if let selected = detail.race.categories.first(where: { $0.category == category && actualCategories(detail).contains($0.category) }) {
            switch section {
            case .programme: EmptyView()
            case .startlist:
                CxStartlistSection(detail: detail, category: category)
                    .contentShape(Rectangle())
                    .classificationSwipe(options: CxDetailSelection.categories(detail, section: section), current: category) { category = $0 }
            case .results:
                CxResultsSection(detail: detail, category: selected, matcher: teamMatcher)
                    .contentShape(Rectangle())
                    .classificationSwipe(options: CxDetailSelection.categories(detail, section: section), current: category) { category = $0 }
            case .general: EmptyView()
            case .videos: EmptyView()
            }
        } else {
            empty(CyclocrossPresentation.t("Sin categorías publicadas", "No published categories"))
        }
    }

    @ViewBuilder
    private func sideColumn(_ detail: CxDetail, mapUrl: URL?, raceData: Bool) -> some View {
        if mapUrl != nil || raceData {
            VStack(alignment: .leading, spacing: 14) {
                if let mapUrl {
                    CxMapView(url: mapUrl, preloaded: mapImageUrl == mapUrl.absoluteString ? mapImage : nil,
                              maxImageHeight: [.results, .startlist].contains(section) ? 260 : nil)
                }
                if raceData { CxRaceDataCard(detail: detail, activeCategory: category) }
            }
        }
    }

    private func detailColumnSpacing(in proxy: GeometryProxy) -> CGFloat {
        AdaptiveLayoutPolicy.divisionSpacing(in: proxy)
    }
    private func tournamentLink(_ tournament: CxTournament, season: String) -> some View {
        // Icono del torneo completo (lista de pruebas), no el logo.
        NavigationLink(value: CxTournamentDestination(tournament, season: season)) {
            CompetitionLinkIcon()
        }.accessibilityLabel(CyclocrossPresentation.t("Ver torneo \(tournament.name)", "View series \(tournament.nameEn ?? tournament.name)"))
    }
    /// Nombre del torneo como enlace a la página de serie y número de prueba
    /// (n/total): paridad con la web.
    @ViewBuilder private func tournamentHeading(_ race: CxRace) -> some View {
        if let tournament = race.tournament {
            HStack(spacing: 6) {
                NavigationLink(value: CxTournamentDestination(tournament, season: race.seasonKey)) {
                    Text(CyclocrossPresentation.t(tournament.name, tournament.nameEn ?? tournament.name))
                        .ccFont(.s14, weight: .semibold).foregroundStyle(AppTheme.textPrimary).lineLimit(1)
                }.buttonStyle(.plain)
                if let round, round.total > 1 {
                    MetaSeparatorView()
                    Text("\(round.n)/\(round.total)").ccFont(.s14, weight: .bold).foregroundStyle(AppTheme.textMuted).monospacedDigit()
                }
            }
        }
    }
    private func actualCategories(_ detail: CxDetail) -> [String] { CxDetailSelection.actualCategories(detail) }
    /// URL del mapa embebible (jpg/png): la misma validación que CxMapView.
    private func mapAssetUrl(_ detail: CxDetail) -> URL? {
        guard let asset = detail.assets?.first(where: { $0.type == "map" && ["jpg", "jpeg", "png"].contains(CyclocrossPresentation.link($0.url)?.pathExtension.lowercased() ?? "") }) else { return nil }
        return CyclocrossPresentation.link(asset.url)
    }
    private func accept(_ value: CxCached<CxDetail>) {
        // El detalle en caché puede ser anterior a los resultados que la
        // agenda ya anuncia: normalizado contra él, el ancla de resultados
        // caía en otra sección o categoría y los datos frescos conservaban esa
        // selección. La primera publicación fresca reevalúa el ancla mientras
        // el usuario no haya cambiado la selección automática.
        let automatic = anchorSelection.map { $0.section == section && $0.category == category } ?? false
        let reevaluates = !loaded || (!freshPublished && automatic)
        if !value.offline { freshPublished = true }
        let fingerprint = try? Self.fingerprintEncoder.encode(value.data)
        if loaded, data != nil, fingerprint != nil, fingerprint == publishedFingerprint { return }
        publishedFingerprint = fingerprint
        let requested = reevaluates ? CxDetailSelection.from(anchor: anchor, detail: value.data)
            : CxDetailSelection(section: section, category: category)
        let selection = requested.normalized(value.data)
        teamMatcher = UciResultsLogic.TeamMatcher(teams: value.data.teams.map(\.roadTeam))
        data = value.data
        section = selection.section
        category = selection.category ?? ""
        if reevaluates { anchorSelection = (selection.section, selection.category ?? "") }
        loaded = true
    }
    private static let fingerprintEncoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        return encoder
    }()
    /// Publicación completa: nada se pinta sin la ronda y, en la primera
    /// carga, sin el mapa ya descargado. Una descarga superada por otra
    /// lanzada después no publica nada.
    private func publish(_ value: CxCached<CxDetail>, forceArtwork: Bool, sequence: Int) async {
        if !loaded { await preloadMap(mapAssetUrl(value.data)) }
        let season = value.data.race.seasonKey
        let rounds = await CyclocrossRepository.shared.rounds(season: season, force: forceArtwork)
        guard sequence == refreshSequence else { return }
        tournamentRounds = rounds
        round = rounds[value.data.race.id]
        accept(value)
    }
    private func preloadMap(_ url: URL?) async {
        guard let url, mapImageUrl != url.absoluteString else { return }
        do {
            let (bytes, response) = try await URLSession.shared.data(from: url)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode), let image = UIImage(data: bytes) else { return }
            // Decodificada fuera del hilo principal: el primer dibujado del
            // mapa no bloquea el scroll.
            mapImage = await image.byPreparingForDisplay() ?? image
            mapImageUrl = url.absoluteString
        } catch { }
    }
    private func cacheSatisfiesAnchor(_ detail: CxDetail) -> Bool {
        guard let anchor, anchor.hasPrefix("resultados-") else { return true }
        return CxDetailSelection.resultCategories(detail).contains(String(anchor.dropFirst(11)))
    }
    /// El tirón, Reintentar y la carga de apertura se lanzan siempre;
    /// `heartbeat` (latido de 60 s) se omite si hay una descarga en curso.
    private func refresh(forceArtwork: Bool = false, heartbeat: Bool = false) async {
        if heartbeat, inFlight > 0 { return }
        inFlight += 1
        defer { inFlight -= 1 }
        refreshSequence &+= 1
        let sequence = refreshSequence
        if forceArtwork { ImageRefresh.shared.refresh() }
        Task { await loadWeather() }
        do {
            // Un detalle en caché anterior a los resultados anunciados por el
            // ancla no se publica: se espera al detalle de red (que ya cae en
            // la caché si no hay conexión) en lugar de abrir en otra sección.
            if !loaded, let cached = await CyclocrossRepository.shared.cachedDetail(id: raceId), cacheSatisfiesAnchor(cached.data) {
                await publish(cached, forceArtwork: forceArtwork, sequence: sequence)
            }
            let fresh = try await CyclocrossRepository.shared.detail(id: raceId)
            guard sequence == refreshSequence else { return }
            if let fresh {
                await publish(fresh, forceArtwork: forceArtwork, sequence: sequence)
                guard sequence == refreshSequence else { return }
            } else if !loaded {
                data = nil
                loaded = true
            }
            error = nil
        } catch {
            guard sequence == refreshSequence, !Task.isCancelled, !(error is CancellationError) else { return }
            self.error = error.localizedDescription
            loaded = true
        }
    }
    /// La previsión llega aparte del detalle: sin red queda la última guardada.
    private func loadWeather() async {
        let key = CacheManager.cxRaceWeatherKey(raceId)
        if weather == nil { weather = await CacheManager.shared.load(RaceWeather.self, forKey: key) }
        guard let fresh = try? await SupabaseService.shared.raceWeather(byCxRaceId: raceId) else { return }
        weather = fresh
        await CacheManager.shared.save(fresh, forKey: key)
    }
    private var sectionControls: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(data.map(CxDetailSelection.sections) ?? [.programme, .startlist]) { item in
                    ResultsClassificationTab(label: item.title, selected: section == item, tint: nil) {
                        section = item
                        if let data {
                            let codes = CxDetailSelection.categories(data, section: item)
                            if !codes.contains(category) { category = preferredCategory(codes) }
                        }
                    }
                }
            }
        }
    }
    private func categoryControls(_ codes: [String], selection: Binding<String>) -> some View {
        ResultsStageSelector(stageKeys: codes, activeKey: selection.wrappedValue,
            onSelect: { selection.wrappedValue = $0 }, labelForKey: { $0 },
            accessibilityLabelForKey: { CyclocrossPresentation.category($0) })
    }
    private func preferredCategory(_ codes: [String]) -> String { codes.contains("ME") ? "ME" : codes.first ?? "" }
    /// Zona de documentación de la jornada, idéntica a la de carretera: tira
    /// enmarcada con Web oficial · Libro de Ruta · Mapa en el orden fijo, como
    /// la web (un único Libro de ruta y un único Mapa). Con Notificaciones son
    /// cuatro celdas como máximo, que reparten el ancho de la tira si caben.
    @ViewBuilder private func documentationChips(race: CxRace, assets: [CxAsset]) -> some View {
        let documents = ["technicalGuide", "map"].compactMap { type in
            assets.first(where: { $0.type == type && CyclocrossPresentation.link($0.url) != nil })
        }
        let website = CyclocrossPresentation.link(race.websiteUrl)
        let notifies = CyclocrossPresentation.awaitsResults(race)
        // Sin web, libro de ruta, mapa ni avisos, la tira quedaría vacía: no se pinta.
        // Sin filete sobre la tira, como Android y la cabecera de Competición.
        if website != nil || !documents.isEmpty || notifies {
            ResultsFittingRail(height: 60) {
                if let website {
                    Button { safariURL = website } label: {
                        ActionStripTile(icon: "globe", label: CyclocrossPresentation.t("Web oficial", "Official website"))
                    }
                        .accessibilityLabel(CyclocrossPresentation.t("Web oficial", "Official website"))
                        .accessibilityHint(CyclocrossPresentation.t("Se abrirá en el navegador", "Will open in browser"))
                }
                ForEach(documents, id: \.id) { asset in
                    if let url = CyclocrossPresentation.link(asset.url) {
                        Button { safariURL = url } label: {
                            ActionStripTile(icon: asset.type == "map" ? "map" : "doc",
                                            label: asset.type == "map" ? CyclocrossPresentation.t("Mapa", "Map") : CyclocrossPresentation.t("Libro de ruta", "Technical Guide"))
                        }
                            .accessibilityLabel(CyclocrossPresentation.t("Ver \(asset.type == "map" ? "mapa" : "libro de ruta")", "View \(asset.type == "map" ? "map" : "technical guide")"))
                            .accessibilityHint(CyclocrossPresentation.t("Se abrirá en el navegador", "Will open in browser"))
                    }
                }
                // Los avisos de ciclocross solo se ofrecen en las pruebas con
                // resultados en directo (Mundial, Continental, Copa del Mundo,
                // Superprestige y X2O), igual que el indicador de espera.
                if notifies {
                    CxRaceNotificationChip(raceId: race.id)
                }
            }.padding(.top, 4)
        }
    }
    private func header(_ race: CxRace, assets: [CxAsset]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            RaceDayHeading(name: CyclocrossPresentation.name(race), logoUrl: CyclocrossPresentation.logo(race), countryCode: race.countryCode,
                           // Clase completa (Nacional, Campeonato nacional, UCI C1…),
                           // nunca la sigla sola; en la Copa del Mundo, la que da el torneo.
                           categoryName: CyclocrossPresentation.headerClassName(race),
                           dateLabel: DateFormatting.formatDateLongContent(race.dateKey) + (race.endDateKey.flatMap { $0 == race.dateKey ? nil : " – " + DateFormatting.formatDateLongContent($0) } ?? ""),
                           nameLineLimit: 1,
                           logoPlaceholder: race.raceClass != "CN")
            RaceDayLocation(location: CyclocrossPresentation.venue(race) ?? "")
            tournamentHeading(race)
            if race.isCancelled { Text(CyclocrossPresentation.t("Carrera cancelada", "Race cancelled")).ccFont(.s12, weight: .bold).foregroundStyle(AppTheme.red) }
            documentationChips(race: race, assets: assets)
        }.padding().ccCardSurface()
    }
    private func empty(_ text: String) -> some View { Text(text).ccFont(.s14).foregroundStyle(AppTheme.textMuted).frame(maxWidth: .infinity, alignment: .leading) }
}

private struct CxProgrammeSection: View {
    let detail: CxDetail
    let weather: RaceWeatherDisplay?
    let onStartlist: (String) -> Void
    let onResults: (String) -> Void
    let onOpenLink: (URL) -> Void
    private var categories: [CxCategory] { CxDetailSelection.scheduledCategories(detail) }
    var body: some View {
        // Sin separación propia: el hueco entre bloques es el del contenedor (14).
        // Las tarjetas de TV y Revive llevan su propio hueco superior; un
        // `CxBroadcastSection` vacío ya no añade otro bajo Horarios.
        VStack(alignment: .leading, spacing: 0) {
            if !categories.isEmpty {
                JornadaInfoCard {
                    HStack(spacing: 8) {
                        Text(CyclocrossPresentation.t("Horarios", "Schedule")).ccFont(.s16, weight: .semibold).accessibilityAddTraits(.isHeader)
                        Spacer(minLength: 0)
                        if let weather { CxWeatherInline(weather: weather, place: CyclocrossPresentation.venue(detail.race)) }
                    }
                    ForEach(categories) { category in
                        if category.id != categories.first?.id { Divider() }
                        // Fila centrada verticalmente: hora (en negrita) y
                        // categoría a la izquierda con su metadata debajo;
                        // dorsales y copa a la derecha.
                        HStack(alignment: .center, spacing: 10) {
                            VStack(alignment: .leading, spacing: 4) {
                                HStack(spacing: 10) {
                                    Text(detail.race.isCancelled || category.isCancelled ? CyclocrossPresentation.t("Cancelada", "Cancelled") : CyclocrossPresentation.localTime(category.startTimeUtc) ?? "").ccFont(.s16, weight: .bold).monospacedDigit()
                                    Text(CyclocrossPresentation.category(category.category)).ccFont(.s16)
                                }
                                .accessibilityElement(children: .combine)
                                if Set(detail.race.categories.map { $0.dateKey ?? detail.race.dateKey }).count > 1 {
                                    Text(DateFormatting.formatDateLongContent(category.dateKey ?? detail.race.dateKey)).ccFont(.s13).foregroundStyle(AppTheme.textMuted)
                                }
                            }
                            Spacer(minLength: 0)
                            HStack(spacing: 6) {
                                if detail.startlist.contains(where: { $0.category == category.category }) {
                                    // Bicicleta solo-icono con el mismo cuadro, tamaño y
                                    // color que la copa de resultados.
                                    Button { onStartlist(category.category) } label: {
                                        StartlistIcon(size: 20).foregroundStyle(AppTheme.textMuted)
                                            .frame(width: 32, height: 24).minimumHitArea(CGSize(width: 32, height: 24))
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel(CyclocrossPresentation.category(category.category) + ": " + CyclocrossPresentation.t("Dorsales", "Startlist"))
                                }
                                // Copa solo-icono de las cards de Hoy en lugar del
                                // botón de texto; la sección Revive sigue aparte.
                                if CxDetailSelection.resultCategories(detail).contains(category.category) {
                                    Button { onResults(category.category) } label: {
                                        Image(ccSymbol: "trophy").font(.cc(.body)).foregroundStyle(AppTheme.textMuted)
                                            .frame(width: 32, height: 24).minimumHitArea(CGSize(width: 32, height: 24))
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel(CyclocrossPresentation.category(category.category) + ": " + CyclocrossPresentation.t("Resultados", "Results"))
                                }
                            }
                        }
                    }
                }
            }
            CxBroadcastSection(detail: detail, leadingGap: !categories.isEmpty, onOpen: onOpenLink).id("cx-tv")
        }
    }
}

/// Tiempo en la cabecera de Horarios: icono, temperatura y viento en una línea
/// (web: `weatherInlineHtml` en `js/stage/weather.js`).
private struct CxWeatherInline: View {
    let weather: RaceWeatherDisplay
    let place: String?
    var body: some View {
        HStack(spacing: 8) {
            Image(ccSymbol: weather.symbolName)
                .font(.system(size: 20))
                .symbolRenderingMode(.monochrome)
            Text("\(weather.approx ? "≈" : "")\(weather.temp)°")
                .ccFont(.s16, weight: .semibold)
                .monospacedDigit()
            MetaSeparatorView()
            Text("\(weather.windFromLetters) \(weather.windKmh) km/h")
                .ccFont(.s14)
                .monospacedDigit()
                .foregroundStyle(AppTheme.textMuted)
        }
        .lineLimit(1)
        .fixedSize()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(RaceWeatherLogic.accessibilityLabel(weather, place: place, english: LocaleService.isEnglish, atStart: false))
    }
}

/// Datos esenciales de la jornada junto a los resultados, como la tarjeta de
/// carretera: en ciclocross, la hora de salida de cada categoría, con la
/// seleccionada resaltada.
private struct CxRaceDataCard: View {
    let detail: CxDetail
    let activeCategory: String
    var body: some View {
        let categories = CxDetailSelection.scheduledCategories(detail)
        let multiDate = Set(detail.race.categories.map { $0.dateKey ?? detail.race.dateKey }).count > 1
        VStack(alignment: .leading, spacing: 10) {
            Text(CyclocrossPresentation.t("Horarios", "Schedule")).ccFont(.s16, weight: .semibold).accessibilityAddTraits(.isHeader)
            ForEach(categories) { category in
                let active = category.category == activeCategory
                let time = detail.race.isCancelled || category.isCancelled ? CyclocrossPresentation.t("Cancelada", "Cancelled")
                    : (multiDate ? DateFormatting.formatDateShort(category.dateKey ?? detail.race.dateKey) + " · " : "") + (CyclocrossPresentation.localTime(category.startTimeUtc) ?? "")
                HStack(spacing: 8) {
                    Text(CyclocrossPresentation.category(category.category))
                        .ccFont(.s14, weight: active ? .semibold : .regular)
                        .foregroundStyle(active ? AppTheme.textPrimary : AppTheme.textMuted)
                    Spacer(minLength: 0)
                    MetaSeparator.text(time).ccFont(.s14, weight: .semibold).monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
    }
}

/// Dorsales de una categoría con la tabla de Resultados: Dorsal, Corredor y
/// Equipo (franjas y nombre). En pantallas estrechas el equipo pasa a
/// subtítulo bajo el corredor; sin equipo en ninguna fila no hay columna ni
/// subtítulo. En Mundiales y Continentales el equipo es la selección del país
/// del corredor, sin franjas. Espejo de `startlist` (`js/cx-race-html.js`).
private struct CxStartlistSection: View {
    let detail: CxDetail
    let category: String
    @State private var width: CGFloat = 0
    /// Ancho mínimo de la tabla con columna Equipo (web: más de 600 px).
    private static let teamColumnMinWidth: CGFloat = 560
    private static let riderColumnWidth: CGFloat = 256
    /// Columna del dorsal: cabe un dorsal de cuatro cifras (la de posición mide 32 pt).
    private static let bibColumnWidth: CGFloat = 44
    private var rows: [CxStartlistRider] { detail.startlist.filter { $0.category == category }.sorted { $0.sortOrder < $1.sortOrder } }
    var body: some View {
        let rows = rows
        let teams = Dictionary(detail.teams.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let bySelection = CyclocrossPresentation.competesBySelection(detail.race, category: category)
        let label: (CxStartlistRider) -> (name: String, team: CxTeam?)? = { rider in
            if bySelection { return Team.selectionName(rider.countryCode, isEnglish: LocaleService.isEnglish).map { ($0, nil) } }
            return rider.teamId.flatMap { teams[$0] }.map { ($0.name, $0) }
        }
        let hasTeam = rows.contains { label($0) != nil }
        let teamColumn = hasTeam && width >= Self.teamColumnMinWidth
        Group {
            if rows.isEmpty {
                Text(CyclocrossPresentation.t("Dorsales pendientes", "Startlist pending")).ccFont(.s14).foregroundStyle(AppTheme.textMuted)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                ResultsTableSurface {
                    header(hasTeam: hasTeam, teamColumn: teamColumn)
                    ResultsTableRule()
                    ForEach(rows.indices, id: \.self) { index in
                        row(rows[index], team: label(rows[index]), teamColumn: teamColumn)
                        if index < rows.count - 1 { ResultsTableRule() }
                    }
                }
            }
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
    }

    private func header(hasTeam: Bool, teamColumn: Bool) -> some View {
        HStack(spacing: ResultsTableMetrics.columnSpacing) {
            ResultsHeaderCell(text: CyclocrossPresentation.t("Dor.", "Bib"))
                .frame(width: Self.bibColumnWidth, alignment: .center)
            ResultsHeaderCell(text: CyclocrossPresentation.riderHeader(category: category))
                .frame(maxWidth: teamColumn ? Self.riderColumnWidth : .infinity, alignment: .leading)
            if teamColumn {
                ResultsHeaderCell(text: CyclocrossPresentation.t("Equipo", "Team"))
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, ResultsTableMetrics.headerVerticalPadding)
    }

    private func row(_ rider: CxStartlistRider, team: (name: String, team: CxTeam?)?, teamColumn: Bool) -> some View {
        HStack(spacing: ResultsTableMetrics.columnSpacing) {
            Text(rider.bib ?? "")
                .ccFont(.s14, weight: .bold).monospacedDigit()
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .frame(width: Self.bibColumnWidth, alignment: .center)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 5) {
                    if let country = rider.countryCode, !country.isEmpty {
                        CountryFlag(countryCode: country, width: 17.33)
                    }
                    RiderNameText(name: [rider.firstName, rider.lastName].filter { !$0.isEmpty }.joined(separator: " "))
                }
                if !teamColumn, let team { teamLabel(team) }
            }
            .frame(maxWidth: teamColumn ? Self.riderColumnWidth : .infinity, alignment: .leading)
            if teamColumn {
                Group {
                    if let team { teamLabel(team) } else { Color.clear.frame(height: 1) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(.horizontal, ResultsTableMetrics.horizontalPadding)
        .padding(.vertical, ResultsTableMetrics.verticalPadding(twoLines: !teamColumn && team != nil))
        .frame(minHeight: ResultsTableMetrics.minHeight(twoLines: !teamColumn && team != nil))
        .accessibilityElement(children: .combine)
    }

    /// Cuadrado de colores y nombre del equipo (subtítulo de Resultados); la
    /// selección nacional va sin franjas.
    private func teamLabel(_ team: (name: String, team: CxTeam?)) -> some View {
        HStack(spacing: 5) {
            if let cxTeam = team.team { TeamColorBands(team: cxTeam.roadTeam) }
            Text(team.name)
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
                .lineLimit(1)
        }
    }
}

private struct CxResultsSection: View {
    let detail: CxDetail
    let category: CxCategory
    let matcher: UciResultsLogic.TeamMatcher
    var body: some View {
        let rows = detail.results.filter { $0.category == category.category }.sorted { $0.sortOrder < $1.sortOrder }
        let base = CyclocrossPresentation.resultRows(rows, matcher: matcher)
        let bySelection = CyclocrossPresentation.competesBySelection(detail.race, category: category.category)
        let vms = bySelection ? CyclocrossPresentation.withSelections(base) : base
        VStack(alignment: .leading, spacing: 4) {
            // Estado de publicación con la misma fila que las clasificaciones
            // de carretera y pegado a la tabla (sin aire extra).
            CxPublicationStatus(label: CyclocrossPresentation.category(category.category), official: category.resultsStatus == "official")
                .padding(.top, 2)
                .padding(.bottom, 2)
            ResultsClassificationTable(rows: vms.map { vm in
                (vm: vm, kind: vm.valueKind, value: vm.valueKind == .sameTime ? CyclocrossPresentation.t("m.t.", "s.t.") : vm.valueText)
            }, showTeam: vms.contains { !$0.teamName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }, showUciPoints: rows.contains { $0.points != nil }, valueHeader: CyclocrossPresentation.t("Tiempo", "Time"),
               isFemale: CyclocrossPresentation.isFemaleCategory(category.category), linkEntities: false)
            // Bonificaciones X2O: tabla propia bajo la clasificación, solo con las concedidas.
            let bonusBase = CyclocrossPresentation.bonusRows(rows, matcher: matcher)
            let bonusVms = bySelection ? CyclocrossPresentation.withSelections(bonusBase) : bonusBase
            if !bonusVms.isEmpty {
                Text(CyclocrossPresentation.t("Bonificaciones", "Bonuses"))
                    .ccFont(.s16, weight: .semibold)
                    .accessibilityAddTraits(.isHeader)
                    .padding(.top, 20)
                    .padding(.bottom, 4)
                ResultsClassificationTable(rows: bonusVms.map { vm in (vm: vm, kind: vm.valueKind, value: vm.valueText) },
                                           showTeam: bonusVms.contains { !$0.teamName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty },
                                           showUciPoints: false, valueHeader: CyclocrossPresentation.t("Bonif.", "Bonus"),
                                           isFemale: CyclocrossPresentation.isFemaleCategory(category.category), linkEntities: false)
            }
        }
    }
}

/// Aviso en inglés para una carrera o un torneo solo nacional.
struct CxSpanishAudienceView: View {
    var body: some View {
        EmptyStateView(icon: "globe", title: "Available in Spanish", subtitle: CyclocrossPresentation.spanishAudienceNotice)
            .padding()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// Fila de estado de publicación de una clasificación CX, idéntica a
/// `ResultsPublicationStatus` de carretera: etiqueta en negrita y
/// Oficial/Provisional en secundario.
struct CxPublicationStatus: View {
    let label: String
    let official: Bool

    var body: some View {
        HStack(spacing: 12) {
            Text(label)
                .ccFont(.s14, weight: .bold)
                .foregroundStyle(AppTheme.textPrimary)
            Text(official
                 ? CyclocrossPresentation.t("Oficial", "Official")
                 : CyclocrossPresentation.t("Provisional", "Provisional"))
                .ccFont(.s12)
                .foregroundStyle(AppTheme.textMuted)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct CxStandingsSection: View {
    let detail: CxDetail
    let category: String
    let matcher: UciResultsLogic.TeamMatcher
    let rounds: [String: CxRound]
    var body: some View {
        let rows = detail.standings.filter { $0.category == category }
        CxStandingsTable(rows: rows, state: detail.standingsState?.first { $0.category == category },
                         mode: CyclocrossPresentation.standingMode(scheme: detail.race.tournament?.pointsScheme, category: category, rows: rows),
                         matcher: matcher, rounds: rounds, races: detail.tournamentRaces ?? [],
                         bySelection: CyclocrossPresentation.tournamentCompetesBySelection(detail.race.tournament, category: category))
    }
}

/// Tabla de una general CX, común a la ficha de carrera y a la página de
/// torneo. Con desglose por ronda, puesto y corredor quedan fijos y el total
/// y las rondas se desplazan en horizontal; sin él, tabla de clasificación
/// estándar.
struct CxStandingsTable: View {
    let rows: [CxStanding]
    let state: CxStandingState?
    let mode: String
    let matcher: UciResultsLogic.TeamMatcher
    let rounds: [String: CxRound]
    let races: [CxRaceRef]
    var bySelection: Bool = false

    /// `true` si la tabla lleva columnas de ronda (desplazamiento horizontal
    /// propio, incompatible con el deslizamiento entre categorías).
    static func hasRounds(state: CxStandingState?, mode: String) -> Bool {
        CyclocrossPresentation.standingsBreakdown(state: state, mode: mode) != nil
    }

    var body: some View {
        let isEn = LocaleService.shared.current.rawValue == "en"
        let values = CyclocrossPresentation.standingValues(rows, mode: mode, isEn: isEn)
        let teamText: (CxStanding) -> String = { row in
            bySelection ? (Team.selectionName(row.isoCode2, isEnglish: isEn) ?? "") : (row.teamName ?? "")
        }
        let showTeam = rows.contains { !teamText($0).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
        let valueHeader = mode == "time" ? CyclocrossPresentation.t("Tiempo", "Time") : "Pts"
        if let breakdown = CyclocrossPresentation.standingsBreakdown(state: state, mode: mode) {
            CxStandingsRoundsTable(values: values, breakdown: breakdown,
                                   headers: CyclocrossPresentation.roundHeaders(breakdown.roundIds, rounds: rounds, races: races),
                                   showTeam: showTeam, valueHeader: valueHeader, matcher: matcher, bySelection: bySelection)
                // Cada categoría parte del inicio de sus rondas.
                .id(state?.category ?? "")
        } else {
            ResultsClassificationTable(rows: values.map { entry in
                let base = CyclocrossPresentation.standingRow(entry.row, mode: mode, matcher: matcher)
                let vm = bySelection ? CyclocrossPresentation.withSelections([base])[0] : base
                return (vm: vm, kind: entry.value.kind, value: entry.value.text)
            }, showTeam: showTeam, showUciPoints: false, valueHeader: valueHeader,
               isFemale: CyclocrossPresentation.isFemaleCategory(rows.first?.category), linkEntities: false)
        }
    }
}

/// Pruebas del torneo con su número de ronda y su fecha, y nada más: columna
/// lateral de la general del torneo en pantalla ancha (web: `cxRoundsContextHtml`).
/// Cada fila abre la prueba, como las cabeceras «#n» de la tabla.
struct CxRoundsCard: View {
    let items: [CxRoundListItem]
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(CyclocrossPresentation.t("Pruebas", "Rounds")).ccFont(.s16, weight: .semibold).accessibilityAddTraits(.isHeader)
            ForEach(items) { item in
                NavigationLink(value: CxDestination(raceId: item.raceId)) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("#\(item.number)").ccFont(.s14).monospacedDigit().foregroundStyle(AppTheme.textMuted)
                        Text(item.title).ccFont(.s14).foregroundStyle(AppTheme.textPrimary).lineLimit(2)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text(item.date).ccFont(.s14).monospacedDigit().foregroundStyle(AppTheme.textMuted)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
            }
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
    }
}

/// Posición horizontal de la tabla de rondas, fuera del estado observado: el
/// desplazamiento no reconstruye la tabla en cada fotograma.
private final class CxScrollOffset { var x: CGFloat = 0 }

/// General con desglose por ronda. Dos bloques de filas de altura fija
/// (identidad fija a la izquierda; total y rondas desplazables) comparten
/// cabecera y separadores, con la superficie de `ResultsClassificationTable`.
private struct CxStandingsRoundsTable: View {
    let values: [(row: CxStanding, value: CxStandingValue)]
    let breakdown: CxStandingsBreakdown
    let headers: [CxRoundHeader]
    let showTeam: Bool
    let valueHeader: String
    let matcher: UciResultsLogic.TeamMatcher
    var bySelection: Bool = false

    @State private var width: CGFloat = 0
    @State private var hasMore = false
    @State private var position = ScrollPosition(idType: String.self)
    @State private var offset = CxScrollOffset()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let headerHeight: CGFloat = 32
    private let rankWidth: CGFloat = 32
    private let totalWidth: CGFloat = 56
    private let roundWidth: CGFloat = 40
    private var rowHeight: CGFloat { showTeam ? 50 : 36 }
    /// Columna del corredor: ocupa el espacio sobrante si todas las rondas
    /// caben; si no, se limita para dejar ver el total y las primeras rondas.
    private var riderWidth: CGFloat {
        let minimum = min(220, max(150, width * 0.45))
        return max(minimum, width - rankWidth - 14 - valuesWidth)
    }
    private var identityWidth: CGFloat { rankWidth + 14 + riderWidth }
    private var valuesWidth: CGFloat { totalWidth + CGFloat(headers.count) * roundWidth + 8 }
    private var viewportWidth: CGFloat { max(0, width - identityWidth) }

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            identityColumn
            ScrollView(.horizontal, showsIndicators: false) {
                valueColumns
            }
            .scrollPosition($position)
            .onScrollGeometryChange(for: Bool.self) { geometry in
                geometry.contentOffset.x + geometry.containerSize.width < geometry.contentSize.width - 1
            } action: { _, more in hasMore = more }
            .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.x } action: { _, x in offset.x = x }
            .overlay(alignment: .topTrailing) {
                if hasMore { scrollHint }
            }
        }
        .ccCardSurface()
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
        // La geometría del desplazamiento solo avisa de cambios: el estado
        // inicial y los cambios de ancho se calculan con las medidas fijas.
        .onChange(of: width, initial: true) { _, _ in
            hasMore = width > 0 && offset.x + viewportWidth < valuesWidth - 1
        }
    }

    // MARK: Columnas

    private var identityColumn: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 6) {
                headerText("#").frame(width: rankWidth, alignment: .leading)
                headerText(CyclocrossPresentation.riderHeader(category: values.first?.row.category)).frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.leading, 8)
            .frame(width: identityWidth, height: headerHeight, alignment: .leading)
            .background(AppTheme.cardBackgroundHover)
            Divider().opacity(0.4)
            ForEach(values.indices, id: \.self) { index in
                let entry = values[index]
                identityRow(entry.row, value: entry.value)
                    .frame(width: identityWidth, height: rowHeight, alignment: .leading)
                Divider().opacity(0.4)
            }
        }
        .frame(width: identityWidth)
    }

    private var valueColumns: some View {
        VStack(alignment: .trailing, spacing: 0) {
            HStack(spacing: 0) {
                headerText(valueHeader).frame(width: totalWidth, alignment: .trailing)
                ForEach(headers) { header in roundHeader(header) }
            }
            .padding(.trailing, 8)
            .frame(height: headerHeight)
            .background(AppTheme.cardBackgroundHover)
            Divider().opacity(0.4)
            ForEach(values.indices, id: \.self) { index in
                let entry = values[index]
                HStack(spacing: 0) {
                    valueText(entry.value).frame(width: totalWidth, alignment: .trailing)
                    ForEach(Array(breakdown.cells(entry.row).enumerated()), id: \.offset) { _, cell in
                        roundCell(cell).frame(width: roundWidth, alignment: .trailing)
                    }
                }
                .padding(.trailing, 8)
                .frame(height: rowHeight)
                .accessibilityElement(children: .combine)
                Divider().opacity(0.4)
            }
        }
        .frame(width: valuesWidth)
    }

    // MARK: Celdas

    private func identityRow(_ row: CxStanding, value: CxStandingValue) -> some View {
        let team = bySelection ? nil : matcher.match(row.teamName)
        let label = bySelection ? Team.selectionName(row.isoCode2, isEnglish: LocaleService.isEnglish) : row.teamName
        return HStack(spacing: 6) {
            Text(String(row.rank))
                .ccFont(.s13, weight: .semibold)
                .foregroundStyle(AppTheme.textPrimary)
                .frame(width: rankWidth, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    if let country = row.isoCode2, !country.isEmpty {
                        CountryFlag(countryCode: country, width: 17.33)
                    }
                    RiderNameText(name: row.riderDisplay.isEmpty ? "-" : row.riderDisplay)
                        .foregroundStyle(AppTheme.textPrimary)
                }
                if let teamName = label, !teamName.isEmpty {
                    HStack(spacing: 5) {
                        if let team, team.hasVisibleBadge {
                            TeamColorBands(team: team)
                        }
                        Text(teamName)
                            .ccFont(.s12)
                            .foregroundStyle(AppTheme.textMuted)
                            .lineLimit(1)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.leading, 8)
        .accessibilityElement(children: .combine)
    }

    private func headerText(_ text: String) -> some View {
        Text(text)
            .ccFont(.s12, weight: .semibold)
            .foregroundStyle(AppTheme.textMuted)
    }

    @ViewBuilder private func roundHeader(_ header: CxRoundHeader) -> some View {
        if header.linked {
            NavigationLink(value: CxDestination(raceId: header.raceId)) {
                headerText(header.label)
                    .frame(width: roundWidth, height: headerHeight, alignment: .trailing)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(header.title ?? header.label)
        } else {
            headerText(header.label)
                .frame(width: roundWidth, alignment: .trailing)
        }
    }

    private func valueText(_ value: CxStandingValue) -> some View {
        let (color, weight): (Color, Font.Weight) = {
            switch value.kind {
            case .winnerTime: return (Color.accentColor, .bold)
            case .points: return (Color.primary, .semibold)
            default: return (AppTheme.textMuted, .regular)
            }
        }()
        return Text(value.text)
            .ccFont(.s13, weight: weight)
            .foregroundStyle(color)
            .lineLimit(1)
    }

    private func roundCell(_ cell: CxRoundCell) -> some View {
        Text(cell.text)
            .ccFont(.s12)
            .monospacedDigit()
            .strikethrough(cell.dropped)
            .foregroundStyle(cell.dropped ? AppTheme.textMuted : Color.primary)
            .lineLimit(1)
            .accessibilityLabel(cell.dropped ? cell.text + ", " + CyclocrossPresentation.t("resultado descartado", "dropped result") : cell.text)
    }

    /// Indicador de desplazamiento: flecha a la altura de la cabecera y
    /// degradado hacia el fondo de la tabla mientras quedan rondas fuera.
    private var scrollHint: some View {
        VStack(spacing: 0) {
            Button(action: advance) {
                Image(ccSymbol: "chevron.right")
                    .font(.cc(12, weight: .semibold))
                    .foregroundStyle(AppTheme.textMuted)
                    .frame(width: 28, height: headerHeight)
                    .background(AppTheme.cardBackgroundHover)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(CyclocrossPresentation.t("Más pruebas", "More races"))
            LinearGradient(colors: [AppTheme.cardBackground.opacity(0), AppTheme.cardBackground], startPoint: .leading, endPoint: .trailing)
                .frame(width: 28)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }

    private func advance() {
        let target = min(offset.x + viewportWidth * 0.6, max(0, valuesWidth - viewportWidth))
        if reduceMotion { position.scrollTo(x: target) } else { withAnimation(.easeOut(duration: 0.25)) { position.scrollTo(x: target) } }
    }
}

private struct CxBroadcastSection: View {
    let detail: CxDetail
    /// Hay un bloque (Horarios) encima: la primera tarjeta lleva el hueco superior.
    let leadingGap: Bool
    /// Apertura con el mecanismo de carretera: aviso sin conexión, app nativa
    /// si existe y, si no, navegador interno.
    let onOpen: (URL) -> Void
    @State private var showAll = false
    @State private var region = RegionService.shared

    var body: some View {
        // La TV en directo se retira al concluir cada categoría: se recalcula
        // cada minuto aunque el detalle no cambie.
        TimelineView(.everyMinute) { context in
            let selection = CyclocrossPresentation.programmeMedia(detail, allowedGroups: region.allowedBroadcastGroups, showAll: showAll, at: context.date)
            if selection.showsTVSection { tvCard(selection).padding(.top, leadingGap ? 14 : 0) }
            if !selection.revive.isEmpty { reviveCard(selection.revive).padding(.top, leadingGap || selection.showsTVSection ? 14 : 0) }
        }
    }

    /// Presentación de carretera, dividida por categorías: emisiones comunes
    /// (sin categoría) sin encabezado y un bloque por categoría en directo, en
    /// el orden ME, WE, MU, WU, MJ, WJ. Filas y mensaje vacío salen de
    /// `programmeMedia`.
    /// Mismo panel que Televisión de la jornada: filas a sangre separadas por
    /// filete, sin huecos añadidos entre ellas.
    private func tvCard(_ selection: CxMediaSelection) -> some View {
        StagePanel {
            HStack(spacing: 8) {
                StagePanelTitle(CyclocrossPresentation.t("TV y streaming", "TV and streaming"))
                // Chip «Sin confirmar» de la jornada de carretera, también
                // con emisiones.
                if selection.tvStatus == "pending" {
                    TVBadge(tvStatus: "pending", broadcasts: [])
                }
                Spacer(minLength: 8)
                // Conmutador de carretera (StageDetailView): mismo rótulo y
                // misma acción de panel, solo con filas de otras regiones.
                if selection.hasHiddenTV {
                    Button(showAll ? CyclocrossPresentation.t("Mi región", "My region") : CyclocrossPresentation.t("Todas", "All")) { showAll.toggle() }
                        .stagePanelAction()
                }
            }
        } content: {
            // Mensaje solo sin filas de la región y sin «Todas»; con «Todas»,
            // etiqueta de región en las filas de otras regiones.
            if selection.showsRegionEmpty {
                Text(CyclocrossPresentation.t("No hay TV en tu región", "No TV in your region"))
                    .ccFont(.s14)
                    .foregroundStyle(AppTheme.textMuted)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
            }
            // Sin emisiones en directo de ninguna región: rótulo del estado
            // de TV («Sin confirmar», «Sin TV» o «No TV España»).
            if let text = selection.tvStatusText {
                Text(text)
                    .ccFont(.s14)
                    .foregroundStyle(AppTheme.textMuted)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
            }
            // Una sola columna de emisoras también en ancho: la tarjeta
            // vive en la columna de Horarios.
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(selection.tv.enumerated()), id: \.element.id) { groupIndex, group in
                    if groupIndex > 0 { Divider() }
                    if let code = group.category {
                        Text(CyclocrossPresentation.category(code))
                            .ccFont(.s14, weight: .semibold)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                        Divider()
                    }
                    ForEach(Array(group.rows.enumerated()), id: \.element.id) { index, row in
                        if index > 0 { Divider() }
                        BroadcastRowView(broadcast: Broadcast(id: row.id, raceDayId: detail.race.id, channel: row.channel, startTimeUtc: row.startTimeUtc,
                            url: CyclocrossPresentation.link(row.url)?.absoluteString, note: row.note, sortOrder: row.sortOrder, showInRevive: row.showInRevive, country: row.country),
                            showsRegion: showAll && !selection.regionalIds.contains(row.id), horizontalPadding: 12, onTap: onOpen)
                    }
                }
            }
        }
    }

    private func reviveCard(_ links: [CxReplayLink]) -> some View {
        StagePanel {
            StagePanelTitle(CyclocrossPresentation.t("Revive la carrera", "Race replay"))
        } content: {
            // Un encabezado por categoría, como en TV y streaming, en el orden
            // ME, WE, MU, WU, MJ, WJ; las filas comunes van delante sin
            // encabezado.
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(links.enumerated()), id: \.element.id) { index, item in
                    if index > 0 { Divider() }
                    if let code = item.category, index == 0 || links[index - 1].category != code {
                        Text(CyclocrossPresentation.category(code))
                            .ccFont(.s14, weight: .semibold)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                        Divider()
                    }
                    BroadcastRowView(broadcast: Broadcast(id: item.id, raceDayId: detail.race.id, channel: item.title, startTimeUtc: nil,
                        url: item.url.absoluteString, note: nil, sortOrder: nil, showInRevive: true, country: nil), isRevive: true, hasResults: true, horizontalPadding: 12, onTap: onOpen)
                }
            }
        }
    }
}

private struct CxVideosSection: View {
    let videos: [CxVideo]
    /// Vídeos por fila (`AdaptiveLayoutPolicy.videoColumns`).
    let columns: Int
    /// Mismo mecanismo que TV y Revive: aviso sin conexión, app nativa o
    /// navegador interno.
    let onOpen: (URL) -> Void

    private struct Item: Identifiable {
        let video: CxVideo
        let youtubeId: String
        let url: URL
        var id: String { video.id }
    }

    private var items: [Item] {
        videos.compactMap { video in
            guard let id = CyclocrossPresentation.youtubeVideoId(video.url),
                  let url = CyclocrossPresentation.link(video.url) else { return nil }
            return Item(video: video, youtubeId: id, url: url)
        }
    }

    var body: some View {
        let rows = AdaptiveLayoutPolicy.rows(items, columns: columns)
        LazyVStack(alignment: .leading, spacing: 14) {
            ForEach(rows) { row in
                if columns == 1 || row.spansAllColumns {
                    card(row.items[0])
                } else {
                    // Misma altura para las tarjetas de la fila, con el enlace
                    // de YouTube al pie. Un vídeo suelto conserva el ancho de
                    // su columna, a la izquierda.
                    HStack(alignment: .top, spacing: AdaptiveLayoutPolicy.spacing) {
                        ForEach(row.items) { item in
                            card(item)
                        }
                        ForEach(row.items.count..<columns, id: \.self) { _ in
                            Color.clear.frame(maxWidth: .infinity, maxHeight: 0)
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    private func card(_ item: Item) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(CyclocrossPresentation.title(item.video)).ccFont(.s16, weight: .semibold)
                    // Emisor del vídeo, como en la web (`.cx-video-card__channel`).
                    if let channel = item.video.channel, !channel.isEmpty {
                        Text(channel).ccFont(.s13).foregroundStyle(AppTheme.textMuted)
                    }
                }
                CxYouTubePlayer(id: item.youtubeId)
                    .aspectRatio(16.0 / 9.0, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: AppTheme.Radius.surface))
            }
            // 10 pt en una columna; en una fila, el resto del alto de la fila.
            Spacer(minLength: 10)
            BroadcastRowView(broadcast: Broadcast(id: item.video.id, raceDayId: item.video.raceId, channel: "YouTube", startTimeUtc: nil,
                url: item.url.absoluteString, note: nil, sortOrder: nil, showInRevive: true, country: nil), isRevive: true, hasResults: true, onTap: onOpen)
        }
        .padding()
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .ccCardSurface()
    }
}

private struct CxYouTubePlayer: UIViewRepresentable {
    let id: String

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = .all
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.scrollView.isScrollEnabled = false
        view.loadHTMLString("""
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>html,body{margin:0;width:100%;height:100%;background:#000}iframe{width:100%;height:100%;border:0}</style>
        </head><body><iframe src="https://www.youtube-nocookie.com/embed/\(id)?playsinline=1"
        title="YouTube" allow="accelerometer;autoplay;encrypted-media;gyroscope;picture-in-picture" allowfullscreen></iframe></body></html>
        """, baseURL: URL(string: "https://calendariociclismo.app"))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}

// MARK: - CxRaceNotificationChip

/// Chip de notificaciones por carrera de ciclocross. Independiente del modo de
/// carretera: seguir una carrera CX no altera `followMode` ni los filtros de
/// carretera. El aviso se entrega solo con la categoría `cyclocross` activa en
/// Ajustes y el seguimiento de esa carrera (paridad con las carreras de ruta).
private struct CxRaceNotificationChip: View {
    let raceId: String

    @State private var raceFollow = RaceFollowService.shared

    private var isFollowing: Bool { raceFollow.isFollowingCx(raceId) }

    var body: some View {
        Button {
            Haptics.play(.selection)
            raceFollow.setFollowingCx(raceId, following: !isFollowing)
        } label: {
            ActionStripTile(
                icon: isFollowing ? "bell.fill" : "bell",
                label: CyclocrossPresentation.t("Notificaciones", "Notifications")
            )
        }
        .accessibilityLabel(CyclocrossPresentation.t("Notificaciones de esta carrera", "Race notifications"))
        .accessibilityValue(isFollowing
            ? CyclocrossPresentation.t("Activas", "Active")
            : CyclocrossPresentation.t("Inactivas", "Inactive"))
    }
}

import SwiftUI

/// Disciplina de la sección Vídeos.
enum VideosFeedDiscipline: String, CaseIterable, Identifiable {
    case cyclocross, road
    var id: String { rawValue }
}

/// Estado de la sección Vídeos (docs/plans/videos-5-2.md, fase 5): carretera
/// desde `video_feed_days` y ciclocross desde la temporada en curso, cada una
/// con su ventana de 14 días anclada a su último día con vídeos y «Cargar más
/// carreras» hasta el principio de la temporada.
@MainActor
@Observable
final class VideosFeedStore {
    var discipline: VideosFeedDiscipline
    private(set) var roadDays: [VideoFeedDay] = []
    private(set) var cxRaces: [CxRace] = []
    private(set) var cxRounds: [String: CxRound] = [:]
    private(set) var fromKey: [VideosFeedDiscipline: String] = [:]
    private(set) var isLoading = false
    private(set) var isLoadingMore = false
    private(set) var hasLoaded = false
    var error: String?
    private(set) var todayKey: String
    /// Fuera del periodo de Ciclocross: Carretera va primero en el conmutador.
    private(set) var roadTodayVisible: Bool
    /// Ciclocross disponible (`RoadTodayAvailability.isCyclocrossAvailable`):
    /// sin ella no hay conmutador y la disciplina es Carretera.
    private(set) var cyclocrossAvailable: Bool
    /// Cambian con cada modificación de los datos de origen de cada disciplina.
    /// Las entradas y los días se derivan de ellos y se memorizan: la vista los
    /// lee en cada evaluación de su cuerpo y recalcularlos congelaba el hilo
    /// principal.
    private(set) var roadRevision = 0
    private(set) var cxRevision = 0
    /// Destacadas de ciclocross (`cx_race_featured`): encabezan su día, como en Hoy.
    @ObservationIgnored private var cxFeatured: Set<String> = []
    @ObservationIgnored private var roadMemo: EntriesMemo?
    @ObservationIgnored private var cxMemo: EntriesMemo?
    @ObservationIgnored private var daysMemo: DaysMemo?

    private struct EntriesMemo {
        let revision: Int
        let groups: Set<String>
        let english: Bool
        let entries: [VideoFeedEntry]
    }

    private struct DaysMemo {
        let discipline: VideosFeedDiscipline
        let revision: Int
        let from: String?
        let groups: Set<String>
        let english: Bool
        let days: [VideoFeedDayGroup]
    }

    init() {
        let now = DateFormatting.todayKey()
        let visible = RoadTodayAvailability.isVisible(today: now)
        todayKey = now
        roadTodayVisible = visible
        cyclocrossAvailable = RoadTodayAvailability.isCyclocrossAvailable(today: now)
        // Ciclocross primero mientras la portada es Ciclocross; Carretera el resto del año.
        discipline = visible ? .road : .cyclocross
    }

    /// Reevalúa la fecha local, la disponibilidad de Hoy de carretera y la de
    /// Ciclocross: si se cruza una frontera estacional, cambia la disciplina
    /// activa de Vídeos automáticamente sin reiniciar la app.
    @discardableResult
    func syncDayState() -> (dayChanged: Bool, disciplineChanged: Bool) {
        let nowKey = DateFormatting.todayKey()
        let visible = RoadTodayAvailability.isVisible(today: nowKey)
        let available = RoadTodayAvailability.isCyclocrossAvailable(today: nowKey)
        let dayChanged = nowKey != todayKey
        let disciplineChanged = visible != roadTodayVisible || available != cyclocrossAvailable
        if dayChanged {
            todayKey = nowKey
            daysMemo = nil
        }
        if disciplineChanged {
            roadTodayVisible = visible
            cyclocrossAvailable = available
            discipline = visible ? .road : .cyclocross
        }
        return (dayChanged, disciplineChanged)
    }

    private var cxSeason: String {
        CxMonth(year: Int(todayKey.prefix(4)) ?? 2026, month: Int(todayKey.dropFirst(5).prefix(2)) ?? 1).season
    }

    private var cxSeasonStart: String {
        CyclocrossLogic.seasonBounds(cxSeason)?.first ?? ResultsFeedLogic.seasonStart
    }

    func seasonStart(_ discipline: VideosFeedDiscipline) -> String {
        discipline == .road ? ResultsFeedLogic.seasonStart : cxSeasonStart
    }

    var roadEntries: [VideoFeedEntry] {
        let groups = RegionService.shared.allowedBroadcastGroups
        let english = LocaleService.isEnglish
        if let memo = roadMemo, memo.revision == roadRevision, memo.groups == groups, memo.english == english {
            return memo.entries
        }
        let entries = VideosFeedLogic.roadEntries(roadDays, allowedGroups: groups)
        roadMemo = EntriesMemo(revision: roadRevision, groups: groups, english: english, entries: entries)
        return entries
    }

    var cxEntries: [VideoFeedEntry] {
        let groups = RegionService.shared.allowedBroadcastGroups
        let english = LocaleService.isEnglish
        if let memo = cxMemo, memo.revision == cxRevision, memo.groups == groups, memo.english == english {
            return memo.entries
        }
        let entries = VideosFeedLogic.cxEntries(cxRaces, allowedGroups: groups, rounds: cxRounds)
        cxMemo = EntriesMemo(revision: cxRevision, groups: groups, english: english, entries: entries)
        return entries
    }

    /// Días de la vista activa en orden cronológico inverso.
    var days: [VideoFeedDayGroup] {
        let groups = RegionService.shared.allowedBroadcastGroups
        let english = LocaleService.isEnglish
        let active = discipline
        let from = fromKey[active]
        let revision = active == .road ? roadRevision : cxRevision
        if let memo = daysMemo, memo.discipline == active, memo.revision == revision, memo.from == from,
           memo.groups == groups, memo.english == english {
            return memo.days
        }
        let result: [VideoFeedDayGroup]
        switch active {
        case .road: result = VideosFeedLogic.days(roadEntries, fromKey: from, toKey: todayKey)
        case .cyclocross: result = VideosFeedLogic.days(cxEntries, fromKey: from, toKey: todayKey, cxRaces: cxRaces, cxFeatured: cxFeatured)
        }
        daysMemo = DaysMemo(discipline: active, revision: revision, from: from, groups: groups, english: english, days: result)
        return result
    }

    /// Días con las carreras que pasan los filtros de Hoy y Calendario (los mismos, por
    /// disciplina); un día sin carreras que pasen no aparece.
    var filteredDays: [VideoFeedDayGroup] {
        let result = days
        let filters = RaceFilterStore.shared
        let road = filters.road, cx = filters.cx
        guard discipline == .road ? road.isActive : cx.isActive else { return result }
        return result.compactMap { group in
            let kept = group.entries.filter { entry in
                if discipline == .road, let race = entry.roadRace { return road.matches(category: race.uciCategory, name: race.name, gender: race.gender) }
                if discipline == .cyclocross, let race = entry.cxRace { return cx.matches(race) }
                return true
            }
            return kept.isEmpty ? nil : VideoFeedDayGroup(date: group.date, entries: kept)
        }
    }

    var filtersActive: Bool {
        let filters = RaceFilterStore.shared
        return discipline == .road ? filters.road.isActive : filters.cx.isActive
    }

    var canLoadMore: Bool { (fromKey[discipline] ?? "") > seasonStart(discipline) }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            async let anchor = SupabaseService.shared.videoFeedDays(from: nil, to: todayKey)
            async let cx: Void = loadCx()
            let anchorDays = try await anchor
            try? await cx
            let roadLatest = anchorDays.map(\.dateKey).filter { $0 <= todayKey }.max() ?? todayKey
            let cxLatest = cxEntries.map(\.date).filter { $0 <= todayKey }.max() ?? todayKey
            let roadFrom = fromKey[.road] ?? VideosFeedLogic.shift(roadLatest, days: -(VideosFeedLogic.windowDays - 1))
            fromKey[.road] = max(roadFrom, ResultsFeedLogic.seasonStart)
            fromKey[.cyclocross] = fromKey[.cyclocross] ?? max(VideosFeedLogic.shift(cxLatest, days: -(VideosFeedLogic.windowDays - 1)), cxSeasonStart)
            roadDays = try await SupabaseService.shared.videoFeedDays(from: fromKey[.road], to: todayKey)
            roadRevision &+= 1
            error = nil
            hasLoaded = true
        } catch {
            if error is CancellationError { return }
            self.error = LocaleService.t("No se han podido cargar los vídeos.", "Videos could not be loaded.")
        }
    }

    private func loadCx() async throws {
        let season = cxSeason
        let months = CyclocrossAgendaModel.seasonMonths(season).filter { $0.firstDate <= todayKey }
        var seen = Set<String>()
        var races: [CxRace] = []
        try await withThrowingTaskGroup(of: [CxRace].self) { group in
            for month in months {
                group.addTask { try await SupabaseService.shared.cxMonth(season: season, month: month) }
            }
            for try await rows in group {
                for race in rows where seen.insert(race.id).inserted && CyclocrossPresentation.listedInAgenda(race) {
                    races.append(race)
                }
            }
        }
        cxRaces = races.sorted { ($0.dateKey, $0.id) < ($1.dateKey, $1.id) }
        cxRounds = (try? await SupabaseService.shared.cxSeasonRounds(season: season)) ?? [:]
        cxFeatured = await CyclocrossRepository.shared.featuredRaceIds()
        cxRevision &+= 1
    }

    /// Mínimo de días con vídeos que pasan los filtros: si la ventana deja menos, se
    /// amplía hacia atrás hasta alcanzarlo o llegar al principio de la temporada.
    static let minDays = 15

    private struct FillKey: Equatable {
        let discipline: VideosFeedDiscipline
        let road: RoadRaceFilter
        let cx: CxRaceFilter
    }

    private var fillKey: FillKey {
        FillKey(discipline: discipline, road: RaceFilterStore.shared.road, cx: RaceFilterStore.shared.cx)
    }

    /// Disciplina y filtros con los que la ampliación se detuvo antes del mínimo
    /// (sin red o sin avance): con ellos se muestra la lista tal cual.
    private var stalledFill: FillKey?
    @ObservationIgnored private var fillTask: Task<Void, Never>?

    /// La lista aún no llega al mínimo y se está ampliando: la vista muestra la carga
    /// en lugar de una lista que crecería a saltos.
    var needsFill: Bool {
        hasLoaded && canLoadMore && stalledFill != fillKey && filteredDays.count < Self.minDays
    }

    /// Las ampliaciones se encadenan: una nueva (otro filtro u otra disciplina) espera a
    /// la anterior y no se cancela con la tarea de la vista.
    func ensureMinDays() async {
        let previous = fillTask
        let task = Task { [weak self] in
            await previous?.value
            await self?.fillToMinDays()
        }
        fillTask = task
        await task.value
    }

    /// Filas de la consulta de fechas: una página basta casi siempre.
    private static let probeRows = 1000

    /// Carretera con un filtro estrecho: los días que faltan pueden quedar
    /// meses atrás. La consulta de jornadas con vídeo sitúa el inicio y el
    /// tramo se pide de una vez; después se completa por semanas si aún faltan.
    private func extendRoadToMinDays() async {
        guard discipline == .road, !isLoadingMore, let from = fromKey[.road], from > seasonStart(.road) else { return }
        let missing = Self.minDays - filteredDays.count
        guard missing > 0,
              let rows = try? await SupabaseService.shared.videoDayDates(before: from, limit: Self.probeRows) else { return }
        let filter = RaceFilterStore.shared.road
        var seen = Set<String>()
        var start: String?
        for row in rows {
            guard let date = row.stageDate, let race = row.race,
                  filter.matches(category: race.uciCategory, name: race.name ?? "", gender: race.gender),
                  seen.insert(date).inserted else { continue }
            if seen.count == missing { start = date; break }
        }
        if start == nil { start = rows.count < Self.probeRows ? seasonStart(.road) : rows.last?.stageDate }
        guard let start, start < from, fromKey[.road] == from, !isLoadingMore else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }
        guard let days = try? await SupabaseService.shared.videoFeedDays(from: start, to: VideosFeedLogic.shift(from, days: -1)) else { return }
        guard fromKey[.road] == from else { return }
        roadDays += days
        roadRevision &+= 1
        fromKey[.road] = start
    }

    private func fillToMinDays() async {
        if hasLoaded, filteredDays.count < Self.minDays, canLoadMore { await extendRoadToMinDays() }
        var rounds = 0
        while hasLoaded, filteredDays.count < Self.minDays, canLoadMore, rounds < 60 {
            let before = fromKey[discipline]
            await loadMore()
            rounds += 1
            if fromKey[discipline] == before { break }
        }
        if hasLoaded, filteredDays.count < Self.minDays, canLoadMore { stalledFill = fillKey }
    }

    /// Semanas anteriores de la vista activa hasta encontrar algún día con
    /// carreras o llegar al principio de la temporada.
    func loadMore() async {
        let current = discipline
        guard !isLoadingMore, var from = fromKey[current] else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }
        let start = seasonStart(current)
        while from > start {
            let older = max(VideosFeedLogic.shift(from, days: -VideosFeedLogic.moreDays), start)
            let to = VideosFeedLogic.shift(from, days: -1)
            var found = false
            if current == .road {
                guard let rows = try? await SupabaseService.shared.videoFeedDays(from: older, to: to) else { return }
                roadDays += rows
                roadRevision &+= 1
                found = !VideosFeedLogic.roadEntries(rows, allowedGroups: RegionService.shared.allowedBroadcastGroups).isEmpty
            } else {
                found = cxEntries.contains { $0.date >= older && $0.date <= to }
            }
            from = older
            fromKey[current] = older
            if found { break }
        }
    }
}

/// Sección Vídeos: días con cabecera y una tarjeta por carrera que se
/// despliega hacia abajo con el acordeón de vídeos de la jornada (el primero
/// abierto, sin reproducción automática). Sin vídeos pero con Revive, la
/// tarjeta lleva el botón «Emisión ↗» y no se despliega. Plegada, la tarjeta
/// muestra solo la carrera y una flecha hacia abajo.
private struct VideosFilterKey: Equatable {
    let road: RoadRaceFilter
    let cx: CxRaceFilter
    let discipline: VideosFeedDiscipline
}

struct VideosFeedView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Contenedor de la vista.
    enum Placement {
        /// Pila del iPhone y de las ventanas compactas: tarjetas con acordeón.
        case stack
        /// Columna lateral de `VideosSplitView`: filas que abren la carrera en
        /// el detalle.
        case sidebar
    }

    let placement: Placement
    /// Carrera abierta en el detalle de `VideosSplitView`.
    var selectedId: String? = nil
    var onSelect: ((VideoFeedEntry) -> Void)? = nil
    @State private var store: VideosFeedStore
    @State private var openId: String?
    @State private var localeService = LocaleService.shared
    @Environment(\.scenePhase) private var scenePhase

    /// Sin `store`, la vista tiene el suyo (pila del iPhone).
    init(
        store: VideosFeedStore? = nil,
        placement: Placement = .stack,
        selectedId: String? = nil,
        onSelect: ((VideoFeedEntry) -> Void)? = nil
    ) {
        _store = State(initialValue: store ?? VideosFeedStore())
        self.placement = placement
        self.selectedId = selectedId
        self.onSelect = onSelect
    }

    var body: some View {
        VStack(spacing: 0) {
            // Del primer lunes de marzo al tercer lunes de agosto no hay
            // Ciclocross: sin conmutador (`RoadTodayAvailability`).
            if store.cyclocrossAvailable {
                let options: [CCSegmentOption<VideosFeedDiscipline>] = store.roadTodayVisible
                    ? [
                        CCSegmentOption(value: .road, label: localeService.t("Carretera", "Road")),
                        CCSegmentOption(value: .cyclocross, label: localeService.t("Ciclocross", "Cyclocross")),
                    ]
                    : [
                        CCSegmentOption(value: .cyclocross, label: localeService.t("Ciclocross", "Cyclocross")),
                        CCSegmentOption(value: .road, label: localeService.t("Carretera", "Road")),
                    ]
                CCSegmentedControl(
                    title: localeService.t("Disciplina", "Discipline"),
                    options: options,
                    selection: Binding(
                        get: { store.discipline },
                        set: { store.discipline = $0; openId = nil; Haptics.play(.selection) }
                    ),
                    fillWidth: true,
                    hapticOnChange: false
                )
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 8)
                .accessibilityIdentifier(AccessibilityID.videosDisciplinePicker)
            }

            if (!store.hasLoaded && store.error == nil) || store.needsFill {
                LoadingView(branded: true, title: localeService.t("Vídeos", "Videos"))
            } else if let error = store.error, !store.hasLoaded {
                ErrorView(message: error) { Task { await store.load() } }
            } else {
                list
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(localeService.t("Vídeos", "Videos"))
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
        .toolbar {
            // Marca de CC arriba a la izquierda, como Resultados.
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
            // «Filtros»: la misma selección de Hoy, Calendario y Últimos resultados.
            CCToolbarItem(placement: .topBarTrailing) {
                if store.discipline == .cyclocross {
                    CxFiltersMenu { isActive in filtersSymbol(isActive) }
                } else {
                    RoadFiltersMenu { isActive in filtersSymbol(isActive) }
                }
            }
        }
        .navigationDestination(for: StageVideosRoute.self) { route in
            StageDetailView(raceDayId: route.raceDayId, raceIdHint: route.raceId, titleHint: route.title, initialSection: "videos")
        }
        .navigationDestination(for: CxDestination.self) { destination in
            CxRaceDetailView(raceId: destination.raceId, anchor: destination.anchor, titleHint: destination.title)
        }
        .navigationDestination(for: CxTournamentDestination.self) { destination in
            CyclocrossView(
                tournament: destination.tournament,
                season: destination.season,
                initialSection: destination.initialSection,
                initialCategory: destination.initialCategory
            )
        }
        .task {
            if store.syncDayState().disciplineChanged { openId = nil }
            if !store.hasLoaded { await store.load() }
            await store.ensureMinDays()
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            let change = store.syncDayState()
            if change.disciplineChanged { openId = nil }
            if change.dayChanged && store.hasLoaded {
                Task {
                    await store.load()
                    await store.ensureMinDays()
                }
            }
        }
        // Con los filtros de Hoy o al cambiar de disciplina, la lista se amplía hasta
        // tener al menos 15 días con vídeos.
        .task(id: VideosFilterKey(road: RaceFilterStore.shared.road, cx: RaceFilterStore.shared.cx, discipline: store.discipline)) {
            await store.ensureMinDays()
        }
        // GA4: `videos` (Carretera) y `videos_cx` (Ciclocross), al abrir y en
        // cada cambio de disciplina, como `results_feed` / `results_feed_cx`.
        .onAppear {
            let change = store.syncDayState()
            if change.disciplineChanged { openId = nil }
            logScreen()
            if change.dayChanged && store.hasLoaded {
                Task {
                    await store.load()
                    await store.ensureMinDays()
                }
            }
        }
        .onChange(of: store.discipline) { _, _ in logScreen() }
    }

    private func filtersSymbol(_ isActive: Bool) -> some View {
        Image(ccSymbol: isActive ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle")
    }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 8) {
                let days = store.filteredDays
                if days.isEmpty {
                    EmptyStateView(
                        icon: "play.rectangle",
                        title: localeService.t("Sin vídeos", "No videos"),
                        subtitle: store.filtersActive
                            ? localeService.t("No hay vídeos con estos filtros en este periodo.", "No videos match these filters in this period.")
                            : store.discipline == .cyclocross
                                ? localeService.t("No hay vídeos de ciclocross en este periodo.", "No cyclocross videos in this period.")
                                : localeService.t("No hay vídeos de carretera en este periodo.", "No road videos in this period.")
                    )
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, minHeight: 320)
                }
                ForEach(days) { day in
                    Text(DateFormatting.formatDateLongContent(day.date))
                        .ccFont(.s12, weight: .semibold)
                        .foregroundStyle(AppTheme.textMuted)
                        .padding(.top, day.id == days.first?.id ? 0 : 10)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(day.entries) { entry in
                        switch placement {
                        case .stack:
                            VideoFeedCard(entry: entry, isOpen: openId == entry.id, onToggle: {
                                withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) { openId = openId == entry.id ? nil : entry.id }
                            }, onExternal: open)
                        case .sidebar:
                            VideoFeedSidebarRow(entry: entry, isSelected: selectedId == entry.id) {
                                Haptics.play(.selection)
                                onSelect?(entry)
                            }
                        }
                    }
                }
                if store.canLoadMore {
                    loadMoreButton
                }
            }
            .frame(maxWidth: 760)
            .frame(maxWidth: .infinity)
            .padding(.horizontal)
            .padding(.vertical, 8)
        }
        .refreshable { await store.load() }
    }

    /// Mismo botón que «Cargar más resultados» de Últimos resultados.
    private var loadMoreButton: some View {
        HStack {
            Spacer()
            Button {
                Haptics.play(.primaryAction)
                Task { await store.loadMore() }
            } label: {
                Group {
                    if store.isLoadingMore {
                        ProgressView()
                    } else {
                        Text(localeService.t("Cargar más carreras", "Load more races"))
                            .ccFont(.s14, weight: .semibold)
                            .foregroundStyle(AppTheme.textPrimary)
                    }
                }
                .padding(.horizontal, 16)
                .frame(height: 36)
                .background(AppTheme.cardBackground, in: RoundedRectangle(cornerRadius: AppTheme.Radius.control))
                .overlay(
                    RoundedRectangle(cornerRadius: AppTheme.Radius.control)
                        .strokeBorder(AppTheme.border, lineWidth: 1)
                )
            }
            .accessibilityLabel(store.isLoadingMore
                ? localeService.t("Cargando más carreras", "Loading more races")
                : localeService.t("Cargar más carreras", "Load more races"))
            .buttonStyle(.plain)
            .disabled(store.isLoadingMore)
            Spacer()
        }
        .padding(.vertical, 12)
    }

    private func logScreen() {
        AnalyticsService.shared.logScreenView(store.discipline == .road ? "videos" : "videos_cx")
    }

    private func open(_ url: URL) {
        BroadcastLinkOpener.open(url)
    }
}

/// Tarjeta de una carrera en la sección Vídeos.
private struct VideoFeedCard: View {
    let entry: VideoFeedEntry
    let isOpen: Bool
    let onToggle: () -> Void
    let onExternal: (URL) -> Void

    var body: some View {
        CCCard {
            VStack(spacing: 0) {
                if entry.expandable {
                    Button {
                        Haptics.play(.selection)
                        onToggle()
                    } label: {
                        VideoFeedEntryLabel(entry: entry) {
                            Image(ccSymbol: "chevron.down")
                                .font(.cc(13, weight: .semibold))
                                .foregroundStyle(.tertiary)
                                .accessibilityHidden(true)
                        }
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(isOpen ? [.isSelected] : [])
                    .accessibilityHint(LocaleService.t("Muestra los vídeos", "Shows the videos"))
                    if isOpen {
                        Divider()
                        StageVideoList(entries: entry.rows, oneDay: entry.oneDay, onExternal: onExternal)
                        Divider()
                        VideoFeedDestinationLink(entry: entry)
                    }
                } else if let full = entry.full {
                    VideoFeedEntryLabel(entry: entry) {
                        Button("\(LocaleService.t("Emisión", "Broadcast")) ↗") {
                            AnalyticsService.shared.logEvent("video_open", parameters: ["platform": StageVideoList.platformKey(full.url.absoluteString), "video_kind": "full"])
                            onExternal(full.url)
                        }
                        .stagePanelAction()
                        .accessibilityLabel(full.label)
                    }
                }
            }
        }
    }
}

/// Fila de la columna lateral de `VideosSplitView`: la carrera, sin acordeón;
/// la elegida lleva el acento al 15 %, como la celda activa de las bandas de
/// Resultados.
private struct VideoFeedSidebarRow: View {
    let entry: VideoFeedEntry
    let isSelected: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VideoFeedEntryLabel(entry: entry) { EmptyView() }
                .background { if isSelected { AppTheme.brandSoft } }
        }
        .buttonStyle(.plain)
        .ccCardSurface()
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
        .accessibilityHint(LocaleService.t("Muestra los vídeos", "Shows the videos"))
    }
}

/// Logo y bandera, carrera y subtítulo de una entrada, con su accesorio a la
/// derecha.
private struct VideoFeedEntryLabel<Accessory: View>: View {
    let entry: VideoFeedEntry
    @ViewBuilder var accessory: () -> Accessory

    /// Línea secundaria como en Hoy y Últimos resultados. Ciclocross: torneo
    /// en negrita y color principal, manga en negrita y gris, sede normal.
    /// Carretera: etapa y distancia en seminegrita.
    private var formattedSubtitle: Text? {
        var result: Text? = nil
        func append(_ part: Text) {
            result = result.map { $0 + MetaSeparator.text + part } ?? part
        }
        if entry.cxRace != nil {
            if let tournament = entry.tournamentName {
                append(Text(tournament).fontWeight(.bold).foregroundStyle(AppTheme.textPrimary))
            }
            if let round = entry.roundLabel { append(Text(round).fontWeight(.bold)) }
            if let venue = entry.venue { append(Text(venue)) }
        } else {
            if !entry.stageLabel.isEmpty { append(Text(entry.stageLabel).fontWeight(.semibold)) }
            if let distance = entry.distanceLabel { append(Text(distance).fontWeight(.semibold)) }
        }
        return result
    }

    private var hasLogo: Bool { entry.logoUrl?.isEmpty == false }
    private var hasFlag: Bool { entry.countryCode?.isEmpty == false }
    private var flagIsLogo: Bool { !hasLogo && !entry.placeholderLogo && hasFlag }

    var body: some View {
        HStack(alignment: .center, spacing: 10) {
            Group {
                if flagIsLogo {
                    CountryFlag(countryCode: entry.countryCode, width: 28, outlined: true)
                        .accessibilityHidden(true)
                } else {
                    RaceLogo(entry.logoUrl, size: 36, placeholder: entry.placeholderLogo)
                }
            }
            .frame(width: 36, height: 36)
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .center, spacing: 6) {
                    Text(entry.name)
                        .ccFont(.s16, weight: .semibold)
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                    if !flagIsLogo && hasFlag {
                        CountryFlag(countryCode: entry.countryCode, width: 16, outlined: true)
                            .fixedSize()
                            .accessibilityHidden(true)
                    }
                    if let cxRace = entry.cxRace {
                        let badge = CyclocrossPresentation.raceClass(cxRace.raceClass)
                        if !badge.isEmpty {
                            CategoryBadge(category: badge, height: 20)
                                .fixedSize()
                        }
                    } else if let roadRace = entry.roadRace,
                              roadRace.gender == "female",
                              roadRace.uciCategory?.hasSuffix("WWT") != true,
                              !RaceLogic.nameImpliesFemale(roadRace.name) {
                        FemaleBadge()
                    }
                }
                if let formattedSubtitle {
                    formattedSubtitle
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                        .monospacedDigit()
                        .lineLimit(1)
                        .truncationMode(.tail)
                        .accessibilityLabel(entry.subtitle.replacingOccurrences(of: " · ", with: ", "))
                } else if !entry.subtitle.isEmpty {
                    MetaSeparator.text(entry.subtitle)
                        .ccFont(.s14)
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(1)
                        .truncationMode(.tail)
                }
            }
            Spacer(minLength: 8)
            accessory()
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .contentShape(Rectangle())
    }
}

/// «Ir a la etapa ›», «Ir a la carrera ›» o «Ir a la prueba ›».
private struct VideoFeedDestinationLink: View {
    let entry: VideoFeedEntry

    var body: some View {
        let label = entry.cxRoute != nil
            ? LocaleService.t("Ir a la prueba", "Go to race")
            : (entry.oneDay ? LocaleService.t("Ir a la carrera", "Go to race") : LocaleService.t("Ir a la etapa", "Go to stage"))
        Group {
            if let route = entry.stageRoute {
                NavigationLink(value: route) { linkLabel(label) }
            } else if let route = entry.cxRoute {
                NavigationLink(value: route) { linkLabel(label) }
            }
        }
        .buttonStyle(.plain)
    }

    private func linkLabel(_ text: String) -> some View {
        HStack {
            Text("\(text) ›").ccFont(.s12, weight: .semibold).foregroundStyle(Color.accentColor)
            Spacer()
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 44)
        .contentShape(Rectangle())
    }
}

// MARK: - Pantalla ancha

/// Vídeos con ancho regular (iPad, vista dividida ancha): los días y las
/// carreras en la columna lateral, con el selector de disciplina, y los vídeos
/// de la carrera elegida en el detalle, bajo el encabezado de la jornada que
/// llevan Resultados y Orden de salida. Sin elección (al entrar, al cambiar de
/// disciplina o si los filtros la ocultan), el detalle muestra la carrera más
/// reciente. En ancho compacto la pestaña usa `VideosFeedView` en una pila.
struct VideosSplitView: View {
    @State private var store = VideosFeedStore()
    @State private var selectionId: String?
    @State private var detailPath = NavigationPath()
    @State private var columnVisibility = NavigationSplitViewVisibility.all

    private var isReady: Bool { store.hasLoaded && !store.needsFill }

    private var selectedEntry: VideoFeedEntry? {
        guard isReady else { return nil }
        let entries = store.filteredDays.flatMap(\.entries)
        return entries.first { $0.id == selectionId } ?? entries.first
    }

    var body: some View {
        let selected = selectedEntry
        NavigationSplitView(columnVisibility: $columnVisibility) {
            // La columna lateral no se pliega al elegir: la lista sigue a la
            // vista para pasar de una carrera a otra (decisión de Dani,
            // 2026-12-04; Resultados sí la pliega por debajo de 1100 pt).
            VideosFeedView(store: store, placement: .sidebar, selectedId: selected?.id) { entry in
                selectionId = entry.id
            }
            .navigationSplitViewColumnWidth(min: 320, ideal: 360, max: 420)
        } detail: {
            NavigationStack(path: $detailPath) {
                Group {
                    if let selected {
                        VideoFeedDetailView(entry: selected)
                    } else if isReady {
                        ContentUnavailableView(
                            LocaleService.t("Sin vídeos", "No videos"),
                            systemImage: "play.rectangle"
                        )
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(AppTheme.background.ignoresSafeArea())
                    } else {
                        AppTheme.background.ignoresSafeArea()
                    }
                }
                .navigationDestination(for: StageVideosRoute.self) { route in
                    StageDetailView(raceDayId: route.raceDayId, raceIdHint: route.raceId, titleHint: route.title, initialSection: "videos")
                }
                .navigationDestination(for: CxDestination.self) { destination in
                    CxRaceDetailView(raceId: destination.raceId, anchor: destination.anchor, titleHint: destination.title)
                }
                .navigationDestination(for: CxTournamentDestination.self) { destination in
                    CyclocrossView(
                        tournament: destination.tournament,
                        season: destination.season,
                        initialSection: destination.initialSection,
                        initialCategory: destination.initialCategory
                    )
                }
                .teamsDestinations()
            }
            .environment(\.stackNavigate, StackNavigate { detailPath.append($0) })
            // Cada carrera parte de una pila nueva, con el primer vídeo abierto.
            .id(selected?.id)
            .onChange(of: selected?.id) { _, _ in detailPath = NavigationPath() }
        }
        .navigationSplitViewStyle(.balanced)
        // Otra disciplina: vuelve a la carrera más reciente.
        .onChange(of: store.discipline) { _, _ in selectionId = nil }
    }
}

/// Detalle de una carrera en `VideosSplitView`: el encabezado de la jornada
/// (identidad, etapa y fecha; tipo y distancia en carretera, sede en
/// ciclocross) y, debajo, sus vídeos y emisiones con el acceso a la jornada o
/// la prueba.
private struct VideoFeedDetailView: View {
    let entry: VideoFeedEntry

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                header
                CCCard {
                    VStack(spacing: 0) {
                        StageVideoList(entries: entry.rows, oneDay: entry.oneDay, onExternal: open)
                        Divider()
                        VideoFeedDestinationLink(entry: entry)
                    }
                }
            }
            .frame(maxWidth: AdaptiveLayoutPolicy.videoDetailWidth)
            .frame(maxWidth: .infinity)
            .padding()
        }
        .background(AppTheme.background.ignoresSafeArea())
        .navigationTitle(entry.name)
        .navigationBarTitleDisplayMode(.inline)
        .ccBackButton()
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            RaceDayHeading(
                name: entry.name,
                logoUrl: entry.logoUrl,
                countryCode: entry.countryCode,
                showFlag: entry.countryCode?.isEmpty == false,
                categoryName: entry.categoryName,
                stageLabel: entry.stageLabel,
                dateLabel: DateFormatting.formatDateLongContent(entry.date),
                nameLineLimit: entry.cxRace != nil ? 1 : 3,
                logoPlaceholder: entry.placeholderLogo
            )
            if let venue = entry.venue {
                RaceDayLocation(location: venue)
            }
            if let tournament = entry.tournamentName {
                // Torneo y manga, como la ficha CX.
                HStack(spacing: 6) {
                    Text(tournament).ccFont(.s14, weight: .semibold).foregroundStyle(AppTheme.textPrimary).lineLimit(1)
                    if let round = entry.roundLabel {
                        MetaSeparatorView()
                        Text(round).ccFont(.s14, weight: .bold).foregroundStyle(AppTheme.textMuted).monospacedDigit()
                    }
                }
            }
            let hasType = entry.primaryType?.isEmpty == false
                && !StageTypeText.isRedundantTimeTrial(primaryType: entry.primaryType, secondaryType: nil, raceName: entry.name)
            if hasType || entry.distanceLabel != nil {
                // Sin separación propia: `MetaSeparator.text` ya lleva un espacio a cada lado.
                HStack(alignment: .firstTextBaseline, spacing: 0) {
                    if hasType {
                        StageTypeText(primaryType: entry.primaryType, secondaryType: nil, countryCode: entry.roadRace?.countryCode, raceName: entry.name)
                    }
                    if let distance = entry.distanceLabel {
                        ((hasType ? MetaSeparator.text : Text(verbatim: "")) + Text(verbatim: distance))
                            .ccFont(.s12)
                            .monospacedDigit()
                            .foregroundStyle(AppTheme.textMuted)
                    }
                }
            }
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .ccCardSurface()
    }

    private func open(_ url: URL) {
        BroadcastLinkOpener.open(url)
    }
}

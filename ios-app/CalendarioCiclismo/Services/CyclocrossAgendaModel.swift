import Foundation
import Observation

/// Fila de la página de torneo: cabecera de día y pruebas de ese día.
enum CxAgendaRow: Identifiable {
    case day(String)
    case race(CxRace, String)
    var id: String {
        switch self {
        case .day(let date): "day:" + date
        case .race(let race, let date): "race:" + date + ":" + race.id
        }
    }
}

/// Datos de ciclocross de una temporada. Sin torneo alimenta la pestaña
/// Ciclocross, una vista Hoy de día único; con torneo, la página de torneo
/// con todas sus pruebas en una lista.
@MainActor @Observable
final class CyclocrossAgendaModel {
    private let repo: CyclocrossRepository
    let tournamentId: String?
    private let todayOverride: String?
    private var today: String { todayOverride ?? Self.todayKey() }
    private var revision = 0
    private(set) var cache: [CxMonth: CxCached<[CxRace]>] = [:]
    /// Hoy de Ciclocross (sin torneo): índice ligero de la temporada y detalle
    /// de los días consultados, como Hoy de carretera con las carreras del año
    /// y el día mostrado. Las pruebas de un día sustituyen a las del índice.
    private var index: CxCached<[CxRace]>?
    private var dayDetails: [String: CxCached<[CxRace]>] = [:]
    private var dayTask: Task<Void, Never>?
    /// Día contiguo al mostrado con su detalle en precarga.
    private var prefetching: Set<String> = []
    /// Antigüedad máxima del detalle de un día para pintarlo sin esperar a la
    /// red (memoria o copia local). Un detalle más antiguo puede carecer de
    /// dorsales, emisiones o documentos que la red sí trae, y las tarjetas
    /// cambiarían al llegar la respuesta.
    static let detailMaxAge: TimeInterval = 300
    /// Espera a la red antes de pintar un detalle más antiguo que
    /// `detailMaxAge` (red lenta).
    static let networkWait: Duration = .seconds(3)
    /// Orden de lanzamiento de las recargas de Hoy: solo la última aplica.
    private var refreshSequence = 0
    /// Meses de la temporada abierta (los siete tras `open`).
    private(set) var months: [CxMonth] = []
    private(set) var season: String
    private(set) var busy = false
    // Distingue el pull-to-refresh (indicador del sistema) de las cargas de
    // apertura (pantalla de carga), igual que Hoy en carretera.
    private(set) var isRefreshing = false
    private(set) var error: String?
    // Numeración n/total por torneo de la temporada (insignia de ronda).
    private(set) var rounds: [String: CxRound] = [:]
    /// Página de torneo: fecha a la que desplazar la lista tras abrirla.
    var jumpDate: String?
    /// Filtros de la agenda (Big, UCI y Nacional, combinables y recordados en
    /// `RaceFilterStore`). Se aplican sobre los datos en memoria, sin recargar;
    /// en un torneo no se filtra.
    var filter: CxRaceFilter { tournamentId == nil ? RaceFilterStore.shared.cx : CxRaceFilter() }
    /// Orden del día mostrado (Categoría, Hora TV, Hora de meta), recordado
    /// como en Hoy de carretera.
    var sort: CxAgendaSort = .category {
        didSet { if tournamentId == nil { UserDefaults.standard.set(sort.rawValue, forKey: Self.sortKey) } }
    }
    /// Orden recordado de la agenda general (no de las páginas de torneo).
    private static let sortKey = "cx_sort_mode"

    /// Carreras de la temporada sin duplicados (una prueba que cruza de mes
    /// llega en las consultas de ambos meses), limitadas al torneo si lo hay.
    private(set) var seasonRaces: [CxRace] = []
    /// Días con carreras del filtro activo.
    private(set) var raceDays: [String] = []
    /// Pruebas destacadas (`cx_race_featured`): encabezan su día.
    private(set) var featured: Set<String> = []
    /// Día mostrado en la pestaña Ciclocross.
    private(set) var dateKey: String
    /// La temporada ya tiene datos en caché o terminó su primera carga.
    private(set) var hasLoaded = false
    /// Hoy puede pintarse: con datos o, sin ninguno, con el error de la carga.
    /// Barra de fechas, orden y lista aparecen a la vez.
    var isAgendaReady: Bool { hasLoaded || (!busy && error != nil) }
    /// Día mostrado con carreras y sin detalle vigente: la lista muestra la
    /// carga hasta tenerlo, en lugar de tarjetas del índice ligero (sin
    /// documentos, emisiones ni vídeos) que ganarían Dorsales, TV, Resumen y
    /// el acceso a la ficha en una segunda pintura.
    private(set) var awaitingDay: String?
    var isAwaitingDay: Bool { awaitingDay == dateKey }
    /// El usuario eligió día: las cargas posteriores ya no recolocan la
    /// apertura.
    private var userNavigated = false
    /// Último día mostrado como «hoy», para el auto-avance de medianoche.
    private var lastTodayKey: String
    /// Temporada de hoy en la última comprobación de medianoche.
    private var lastTodaySeason = ""

    init(repo: CyclocrossRepository = .shared, today: String? = nil, tournamentId: String? = nil) {
        self.tournamentId = tournamentId
        self.repo = repo
        if tournamentId == nil, let raw = UserDefaults.standard.string(forKey: Self.sortKey), let saved = CxAgendaSort(rawValue: raw) {
            sort = saved
        }
        let civil = today ?? Self.todayKey()
        self.todayOverride = today
        let month = CxMonth(year: Int(civil.prefix(4))!, month: Int(civil.dropFirst(5).prefix(2))!)
        season = month.season
        let opening = CyclocrossLogic.clamp(civil, season: month.season)
        dateKey = opening
        lastTodayKey = opening
        lastTodaySeason = month.season
    }
    /// Tras cambiar los filtros: vuelve al día en curso de la agenda (en un
    /// torneo conserva el día); si queda sin carreras, avanza al siguiente que
    /// las tenga.
    func filtersChanged() {
        rebuild()
        let previous = dateKey
        settle(on: tournamentId == nil ? agendaToday : dateKey)
        if dateKey != previous { loadDayInBackground() }
    }
    static func todayKey() -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: Date())
    }
    static func seasonMonths(_ season: String) -> [CxMonth] {
        guard let year = Int(season.prefix(4)), CxMonth(year: year, month: 8).season == season else { return [] }
        return (8...12).map { CxMonth(year: year, month: $0) } + [CxMonth(year: year + 1, month: 1), CxMonth(year: year + 1, month: 2)]
    }
    var allowed: [CxMonth] { Self.seasonMonths(season) }
    var offline: Bool {
        cache.values.contains { $0.offline } || index?.offline == true || dayDetails.values.contains { $0.offline }
    }

    // MARK: - Pestaña Ciclocross (día único)

    /// «Hoy» de la agenda: la fecha local acotada a la temporada.
    var agendaToday: String { CyclocrossLogic.clamp(today, season: season) }
    var isShowingCurrentDay: Bool { dateKey == agendaToday }
    private var filteredRaces: [CxRace] {
        let filter = self.filter
        return filter.isActive ? seasonRaces.filter(filter.matches) : seasonRaces
    }
    /// Carreras del día mostrado con el filtro y el orden activos.
    var dayRaces: [CxRace] {
        guard sort != .category else { return CyclocrossLogic.races(on: dateKey, races: filteredRaces, featured: featured) }
        return CyclocrossPresentation.agendaRaces(on: dateKey, races: filteredRaces, featured: featured, sort: sort,
                                                  allowedGroups: RegionService.shared.allowedBroadcastGroups)
    }
    var nextDayWithRaces: String? { raceDays.first { $0 > dateKey } }
    var firstDay: String? { CyclocrossLogic.seasonBounds(season)?.first }
    var lastDay: String? { CyclocrossLogic.seasonBounds(season)?.last }
    // Sin límite hacia delante; hacia atrás, hasta la temporada 2026-27. Pasado el extremo
    // de la temporada se abre la contigua.
    var canGoToPreviousDay: Bool { dateKey > DateFormatting.earliestCxDate }
    var canGoToNextDay: Bool { true }

    func goToPreviousDay() { step(forward: false) }
    func goToNextDay() { step(forward: true) }
    func goToToday() { navigate(to: agendaToday) }
    func navigate(to date: String) {
        guard date >= DateFormatting.earliestCxDate || tournamentId != nil else { return }
        userNavigated = true
        if tournamentId == nil, CyclocrossLogic.season(of: date) != season {
            switchSeason(CyclocrossLogic.season(of: date), day: date)
            return
        }
        let previous = dateKey
        settle(on: date)
        if dateKey != previous { loadDayInBackground() }
    }
    private func step(forward: Bool) {
        if let target = CyclocrossLogic.stepDay(from: dateKey, forward: forward, raceDays: raceDays, season: season),
           raceDays.contains(target) {
            navigate(to: target)
        } else if tournamentId == nil {
            // Sin más días con carreras en la temporada: la contigua, en su primer
            // (adelante) o último (atrás) día con carreras; antes de 2026-27 no hay nada.
            let target = CyclocrossLogic.adjacentSeason(season, by: forward ? 1 : -1)
            guard target >= CyclocrossLogic.season(of: DateFormatting.earliestCxDate) else { return }
            switchSeason(target, edge: forward ? .first : .last)
        }
    }

    /// Día al que abre otra temporada: uno concreto o su primer o último día con carreras.
    private enum Edge { case first, last }
    private var pendingDay: String?
    private var pendingEdge: Edge?
    private func switchSeason(_ newSeason: String, day: String? = nil, edge: Edge? = nil) {
        pendingDay = day
        pendingEdge = edge
        Task { await open(newSeason) }
    }
    /// Muestra `date` dentro de la temporada; un día sin carreras que pasen el
    /// filtro avanza al siguiente que las tenga (auto-navegación de Hoy).
    private func settle(on date: String) {
        guard tournamentId == nil else { return }
        let previous = dateKey
        dateKey = date
        if dayRaces.isEmpty, let next = nextDayWithRaces { dateKey = next }
        if dateKey == agendaToday { lastTodayKey = dateKey }
        if dateKey != previous { awaitDetailIfNeeded() }
    }
    /// Tras una carga: sin navegación del usuario, el día de apertura (hoy o
    /// el siguiente día con carreras del filtro); con ella, el día elegido.
    private func resolveDay() {
        guard tournamentId == nil else { return }
        if pendingDay != nil || pendingEdge != nil {
            let previous = dateKey
            if let day = pendingDay { dateKey = day }
            else if let bounds = CyclocrossLogic.seasonBounds(season) {
                dateKey = (pendingEdge == .first ? raceDays.first : raceDays.last) ?? (pendingEdge == .first ? bounds.first : bounds.last)
            }
            pendingDay = nil
            pendingEdge = nil
            userNavigated = true
            if dateKey != previous { awaitDetailIfNeeded() }
            return
        }
        if userNavigated {
            settle(on: dateKey)
        } else {
            let previous = dateKey
            dateKey = CyclocrossLogic.openingDay(today: agendaToday, raceDays: raceDays)
            lastTodayKey = agendaToday
            if dateKey != previous { awaitDetailIfNeeded() }
        }
    }
    /// Al cambiar el día mostrado: si tiene carreras y su detalle no es
    /// vigente, la lista espera a la carga del día.
    private func awaitDetailIfNeeded() {
        awaitingDay = !dayRaces.isEmpty && !isCurrent(dayDetails[dateKey]) ? dateKey : nil
    }
    /// Detalle leído de la red hace menos de `detailMaxAge`.
    private func isCurrent(_ detail: CxCached<[CxRace]>?) -> Bool {
        guard let savedAt = detail?.savedAt else { return false }
        return Date().timeIntervalSince(savedAt) <= Self.detailMaxAge
    }
    /// Termina la espera de `day`: se pinta con lo que haya.
    private func release(_ day: String) {
        if awaitingDay == day { awaitingDay = nil }
    }
    /// Auto-avance de medianoche: si el día mostrado era el «hoy» anterior y la
    /// fecha local cambió, pasa al nuevo día; la navegación manual se respeta.
    /// Un cambio de temporada reabre la agenda.
    func advanceIfNewLocalDay() async {
        guard tournamentId == nil, hasLoaded else { return }
        let current = CxMonth(year: Int(today.prefix(4))!, month: Int(today.dropFirst(5).prefix(2))!).season
        // Solo cuando cambia la temporada de hoy (no cuando el usuario ve otra
        // contigua: puede navegar sin límite hacia delante).
        if current != lastTodaySeason {
            lastTodaySeason = current
            if current != season {
                await open(current)
                return
            }
        }
        guard season == current else { return }
        let now = agendaToday
        if dateKey == now { lastTodayKey = now; return }
        guard dateKey == lastTodayKey else { return }
        lastTodayKey = now
        settle(on: now)
        loadDayInBackground()
    }

    // MARK: - Página de torneo

    var rows: [CxAgendaRow] {
        CyclocrossLogic.raceDays(seasonRaces).flatMap { date in
            [CxAgendaRow.day(date)] + CyclocrossLogic.races(on: date, races: seasonRaces, featured: featured).map { .race($0, date) }
        }
    }

    // MARK: - Carga

    func open(_ selectedSeason: String, initialDate: String? = nil) async {
        if tournamentId == nil, selectedSeason == season, hasLoaded {
            if let initialDate, initialDate != dateKey { navigate(to: initialDate) }
            return
        }
        revision += 1
        let generation = revision
        season = selectedSeason
        cache = [:]
        rebuild()
        error = nil
        busy = true
        jumpDate = nil
        hasLoaded = false
        if let initialDate, CyclocrossLogic.dateInSeason(initialDate, season: selectedSeason) {
            dateKey = initialDate
            userNavigated = true
        } else {
            userNavigated = false
        }
        awaitingDay = nil
        defer { if generation == revision { busy = false } }
        guard !allowed.isEmpty else { error = CyclocrossPresentation.t("Temporada inválida", "Invalid season"); months = []; return }
        months = allowed
        if tournamentId == nil {
            await openToday(generation: generation)
            return
        }
        // Primero la caché local, para mostrar el día sin esperar a la red.
        for month in allowed {
            guard let cached = await repo.cachedMonth(season: selectedSeason, month: month) else { continue }
            guard generation == revision else { return }
            cache[month] = cached
        }
        // Destacadas de la última lectura: la lista de la caché sale ya en su
        // orden y la red no la recoloca.
        featured = await repo.cachedFeaturedRaceIds()
        guard generation == revision else { return }
        // Con la temporada completa en caché la numeración de rondas sale ya
        // completa y el día se pinta con ella; con meses ausentes sería parcial
        // y se espera a la red.
        if cache.count == allowed.count {
            if rounds.isEmpty { rounds = localRounds() }
            rebuild()
            resolveDay()
            hasLoaded = true
        }
        // Meses, destacadas y rondas llegan a la vez y se aplican juntos; un
        // fallo de destacadas deja el orden canónico.
        do {
            let outcome = try await download(allowed, forceRounds: false, generation: generation)
            guard apply(outcome, generation: generation) else { return }
            if cache.isEmpty, let failure = outcome.failure { self.error = failure.localizedDescription }
            rebuild()
            resolveDay()
            hasLoaded = true
            if let tournamentId {
                let current = CxMonth(year: Int(today.prefix(4))!, month: Int(today.dropFirst(5).prefix(2))!)
                let opening = allowed.contains(current) ? current : allowed[0]
                let next = try await repo.nextDate(season: selectedSeason, date: opening.firstDate, tournamentId: tournamentId)
                guard generation == revision else { return }
                jumpDate = next ?? today
            }
        } catch {
            guard !Task.isCancelled, !(error is CancellationError) else { return }
            if generation == revision { self.error = error.localizedDescription }
        }
    }
    func retry() async { await refresh() }

    // MARK: - Hoy de Ciclocross: índice de la temporada y día mostrado

    /// Apertura de Hoy. Primero la caché local (índice y día de apertura); la
    /// red trae a la vez el índice, el día, las destacadas y las rondas, y
    /// después, si la apertura recae en otro día, ese día. La primera pintura
    /// (`hasLoaded`) lleva siempre el día de apertura con su detalle, y desde
    /// la copia local solo si ese detalle es vigente (`detailMaxAge`).
    private func openToday(generation: Int) async {
        let selectedSeason = season
        // Destacadas de la última lectura: el día pintado desde la caché sale
        // ya en su orden y la red no lo recoloca.
        featured = await repo.cachedFeaturedRaceIds()
        guard generation == revision else { return }
        if let cached = await repo.cachedIndex(season: selectedSeason) {
            guard generation == revision else { return }
            index = cached
            rebuild()
            resolveDay()
            if rounds.isEmpty { rounds = localRounds() }
        }
        if let cachedDay = await repo.cachedDay(season: selectedSeason, dateKey: dateKey) {
            guard generation == revision else { return }
            dayDetails[dateKey] = cachedDay
            rebuild()
            if isCurrent(cachedDay) { release(dateKey) }
        }
        guard generation == revision else { return }
        // La caché se pinta solo completa y vigente: índice y detalle del día
        // de apertura leído hace menos de `detailMaxAge`. Con el índice solo,
        // las tarjetas saldrían sin documentos, emisiones ni dorsales; con un
        // detalle antiguo (el de la última visita a ese día), sin lo publicado
        // después, y cambiarían al llegar la red.
        if index != nil, isCurrent(dayDetails[dateKey]) { hasLoaded = true }
        // Con red lenta, la copia antigua se pinta pasado `networkWait`.
        let fallback = Task { [weak self] in
            try? await Task.sleep(for: Self.networkWait)
            guard let self, !Task.isCancelled, generation == self.revision, !self.hasLoaded,
                  self.index != nil, self.dayDetails[self.dateKey] != nil else { return }
            self.release(self.dateKey)
            self.hasLoaded = true
        }
        defer { fallback.cancel() }
        do {
            let requested = dateKey
            let outcome = try await downloadToday(day: requested, includeIndex: true, forceRounds: false) { [weak self] freshDay in
                guard let self, generation == self.revision, self.hasLoaded else { return }
                self.dayDetails[requested] = freshDay
                self.rebuild()
                self.release(requested)
            }
            fallback.cancel()
            guard applyToday(outcome, day: requested, generation: generation) else { return }
            if index == nil, dayDetails.isEmpty, let failure = outcome.failure { self.error = failure.localizedDescription }
            rebuild()
            resolveDay()
            // Sin pintura previa, el día de apertura que fija el índice de red
            // (hoy sin carreras) se pinta ya con su detalle.
            let painted = hasLoaded
            if !painted, dateKey != requested {
                await loadDay(dateKey, generation: generation)
                guard generation == revision else { return }
            }
            hasLoaded = index != nil || dayDetails[requested] != nil
            if painted, dateKey != requested { await loadDay(dateKey, generation: generation) }
            prefetchNeighbors(generation: generation)
        } catch {
            guard !Task.isCancelled, !(error is CancellationError) else { return }
            if generation == revision { self.error = error.localizedDescription }
        }
    }

    /// Resultado de una descarga de Hoy, aún sin aplicar.
    private struct TodayDownload {
        var index: CxCached<[CxRace]>?
        var day: CxCached<[CxRace]>?
        var failure: Error?
        var featured: Set<String> = []
        var rounds: [String: CxRound] = [:]
    }

    /// Descarga a la vez el día, el índice de la temporada (si `includeIndex`),
    /// las destacadas y la numeración de rondas. Un fallo del índice o del día
    /// conserva lo que ya hubiera; la cancelación se propaga. Si `onDay` está
    /// presente, recibe el detalle del día en cuanto llega sin esperar al índice.
    private func downloadToday(
        day: String,
        includeIndex: Bool,
        forceRounds: Bool,
        onDay: (@MainActor (CxCached<[CxRace]>) -> Void)? = nil
    ) async throws -> TodayDownload {
        let selectedSeason = season
        let repo = self.repo
        async let dayValue = Self.capture { try await repo.day(season: selectedSeason, dateKey: day) }
        async let featuredValue = repo.featuredRaceIds()
        async let roundsValue = repo.rounds(season: selectedSeason, force: forceRounds)
        async let indexValue = Self.captureIndex(includeIndex) { try await repo.seasonIndex(season: selectedSeason) }
        var result = TodayDownload()
        switch await dayValue {
        case .success(let value):
            result.day = value
            onDay?(value)
        case .failure(let value):
            result.failure = value
        }
        result.featured = await featuredValue
        result.rounds = await roundsValue
        switch await indexValue {
        case .success(let value)?: result.index = value
        case .failure(let value)?: result.failure = result.failure ?? value
        case nil: break
        }
        if Task.isCancelled { throw CancellationError() }
        if let failure = result.failure as? CancellationError { throw failure }
        return result
    }

    private static func capture<T>(_ work: () async throws -> T) async -> Result<T, Error> {
        do { return .success(try await work()) } catch { return .failure(error) }
    }

    private static func captureIndex(_ enabled: Bool, _ work: () async throws -> CxCached<[CxRace]>) async -> Result<CxCached<[CxRace]>, Error>? {
        guard enabled else { return nil }
        return await capture(work)
    }

    /// Aplica la descarga de Hoy de una vez: índice, día, destacadas y rondas.
    /// `false` si la carga ya no es la vigente.
    private func applyToday(_ download: TodayDownload, day: String, generation: Int) -> Bool {
        guard generation == revision else { return false }
        if let fresh = download.index {
            index = fresh
            // El índice recién descargado es más reciente que el detalle de
            // los demás días: los no vigentes se descartan y se vuelven a
            // pedir al visitarlos.
            dayDetails = dayDetails.filter { $0.key == day || isCurrent($0.value) }
        }
        if let fresh = download.day { dayDetails[day] = fresh }
        featured = download.featured
        rounds = download.rounds.isEmpty ? localRounds() : download.rounds
        release(day)
        return true
    }

    /// Carga el día mostrado tras navegar (flechas, gesto, filtro, medianoche).
    private func loadDayInBackground() {
        guard tournamentId == nil, hasLoaded else { return }
        let target = dateKey
        let generation = revision
        dayTask?.cancel()
        dayTask = Task { await loadDay(target, generation: generation) }
    }

    /// Detalle de un día. Con detalle vigente en memoria o en la copia local,
    /// el día se pinta ya y la red lo renueva; si no, espera a la red
    /// (`awaitingDay`) y, con red lenta, pasado `networkWait`, se pinta la
    /// copia antigua. Sin red se pinta la copia local y, sin ella, el índice.
    private func loadDay(_ target: String, generation: Int) async {
        if !isCurrent(dayDetails[target]), let cached = await repo.cachedDay(season: season, dateKey: target) {
            guard generation == revision else { return }
            if dayDetails[target] == nil || (cached.savedAt ?? .distantPast) > (dayDetails[target]?.savedAt ?? .distantPast) {
                dayDetails[target] = cached
                rebuild()
            }
            if isCurrent(cached) { release(target) }
        }
        let fallback = Task { [weak self] in
            try? await Task.sleep(for: Self.networkWait)
            guard let self, !Task.isCancelled, generation == self.revision, self.dayDetails[target] != nil else { return }
            self.release(target)
        }
        defer { fallback.cancel() }
        do {
            let fresh = try await repo.day(season: season, dateKey: target)
            guard generation == revision, !Task.isCancelled else { return }
            dayDetails[target] = fresh
            rebuild()
            release(target)
            if target == dateKey { prefetchNeighbors(generation: generation) }
        } catch {
            // Sin red ni copia local el día se muestra con el índice.
            if generation == revision { release(target) }
        }
    }

    /// Precarga el detalle del día con carreras anterior y del siguiente al
    /// mostrado, destinos de las flechas y del gesto, como Hoy de carretera
    /// con sus días contiguos: al navegar, las tarjetas salen completas sin
    /// esperar a la red.
    private func prefetchNeighbors(generation: Int) {
        guard tournamentId == nil else { return }
        let day = dateKey
        let targets = [raceDays.last { $0 < day }, raceDays.first { $0 > day }].compactMap { $0 }
        for target in targets where !isCurrent(dayDetails[target]) && !prefetching.contains(target) {
            prefetching.insert(target)
            Task {
                defer { prefetching.remove(target) }
                guard let fresh = try? await repo.day(season: season, dateKey: target),
                      !fresh.offline, generation == revision else { return }
                dayDetails[target] = fresh
                rebuild()
                release(target)
            }
        }
    }

    /// Resultado de una descarga de la temporada, aún sin aplicar.
    private struct Download {
        var months: [(CxMonth, CxCached<[CxRace]>)] = []
        var failure: Error?
        var featured: Set<String> = []
        var rounds: [String: CxRound] = [:]
    }

    /// Descarga a la vez los meses, las destacadas y la numeración de rondas.
    /// Devuelve el primer fallo de los meses sin respaldo en caché y propaga la
    /// cancelación.
    private func download(_ targets: [CxMonth], forceRounds: Bool, generation: Int) async throws -> Download {
        let selectedSeason = season
        let repo = self.repo
        async let featuredValue = repo.featuredRaceIds()
        async let roundsValue = repo.rounds(season: selectedSeason, force: forceRounds)
        // Cada tarea devuelve solo su resultado y el mes se empareja por
        // posición: con la optimización de Release, el `CxMonth` devuelto en
        // una tupla desde `Task` llegaba como 0000-00 y la caché nunca se
        // actualizaba hasta relanzar la app.
        let tasks = targets.map { month in
            Task { @MainActor () -> Result<CxCached<[CxRace]>, Error> in
                do { return .success(try await repo.month(season: selectedSeason, month: month)) }
                catch { return .failure(error) }
            }
        }
        let outcomes = await withTaskCancellationHandler {
            var values: [(CxMonth, Result<CxCached<[CxRace]>, Error>)] = []
            for (month, task) in zip(targets, tasks) { values.append((month, await task.value)) }
            return values
        } onCancel: {
            tasks.forEach { $0.cancel() }
        }
        var result = Download()
        result.featured = await featuredValue
        result.rounds = await roundsValue
        for (month, outcome) in outcomes {
            switch outcome {
            case .success(let fresh): result.months.append((month, fresh))
            case .failure(let value):
                if value is CancellationError { throw value }
                result.failure = result.failure ?? value
            }
        }
        if Task.isCancelled { throw CancellationError() }
        return result
    }

    /// Aplica una descarga en un solo paso: carreras, destacadas y rondas
    /// cambian a la vez. Sin numeración de red se conserva la calculada con
    /// las carreras. `false` si la carga ya no es la vigente.
    private func apply(_ download: Download, generation: Int) -> Bool {
        guard generation == revision else { return false }
        for (month, fresh) in download.months { cache[month] = fresh }
        featured = download.featured
        rounds = download.rounds.isEmpty ? localRounds() : download.rounds
        return true
    }

    /// Numeración n/total calculada con los meses en caché; completa solo con
    /// la temporada entera.
    private func localRounds() -> [String: CxRound] {
        if tournamentId == nil { return CyclocrossLogic.tournamentRounds(races: index?.data ?? [], season: season) }
        return CyclocrossLogic.tournamentRounds(races: allowed.flatMap { cache[$0]?.data ?? [] }, season: season)
    }

    /// Recarga sin pantalla de carga. En Hoy descarga el día mostrado y, salvo
    /// con `visibleDayOnly` (latido de la pestaña Ciclocross), el índice de la
    /// temporada; la página de torneo vuelve a leer todos los meses.
    func refresh(forceArtwork: Bool = true, visibleDayOnly: Bool = false) async {
        guard !months.isEmpty else { return }
        // El tirón del usuario en Hoy no se descarta porque haya una carga en
        // curso (apertura o latido): se lanza igualmente y prevalece su
        // resultado. El latido y la página de torneo no se solapan.
        if busy, tournamentId != nil || !forceArtwork { return }
        refreshSequence &+= 1
        let sequence = refreshSequence
        let generation = revision
        busy = true
        isRefreshing = true
        if forceArtwork { ImageRefresh.shared.refresh() }
        error = nil
        defer {
            isRefreshing = false
            if generation == revision { busy = false }
        }
        if tournamentId == nil {
            await refreshToday(forceRounds: forceArtwork, includeIndex: !visibleDayOnly, generation: generation, sequence: sequence)
            return
        }
        do {
            let outcome = try await download(months, forceRounds: forceArtwork, generation: generation)
            guard apply(outcome, generation: generation) else { return }
            if cache.isEmpty, let failure = outcome.failure { self.error = failure.localizedDescription }
            rebuild()
            resolveDay()
            if !cache.isEmpty { hasLoaded = true }
        }
        catch {
            if generation == revision && !Task.isCancelled && !(error is CancellationError) { self.error = error.localizedDescription }
        }
    }

    private func refreshToday(forceRounds: Bool, includeIndex: Bool, generation: Int, sequence: Int) async {
        let requested = dateKey
        do {
            let outcome = try await downloadToday(day: requested, includeIndex: includeIndex, forceRounds: forceRounds)
            // Una recarga posterior (el tirón tras un latido) ya la sustituye.
            guard sequence == refreshSequence,
                  applyToday(outcome, day: requested, generation: generation) else { return }
            if index == nil, dayDetails.isEmpty, let failure = outcome.failure { self.error = failure.localizedDescription }
            rebuild()
            resolveDay()
            if index != nil || dayDetails[requested] != nil { hasLoaded = true }
            if dateKey != requested { await loadDay(dateKey, generation: generation) }
        } catch {
            if generation == revision && !Task.isCancelled && !(error is CancellationError) { self.error = error.localizedDescription }
        }
    }
    /// Alguna categoría del día mostrado está esperando resultados (`🏁 ...`).
    func hasAwaitingResults(at date: Date = Date()) -> Bool {
        guard tournamentId == nil, hasLoaded else { return false }
        return dayRaces.contains { race in
            CyclocrossLogic.categories(on: dateKey, race: race).contains {
                CyclocrossPresentation.categoryCardState(race: race, category: $0, at: date) == .awaiting
            }
        }
    }

    /// Aplica al estado en memoria los estados de categoría más recientes ya
    /// descargados por otras vistas (Resultados o ficha de carrera).
    func applyObservedCategories() {
        var changed = false
        if let currentIndex = index {
            let applied = repo.applyingObservedCategories(currentIndex.data, savedAt: currentIndex.savedAt)
            if applied.changed {
                index = CxCached(data: applied.races, offline: currentIndex.offline, savedAt: currentIndex.savedAt)
                changed = true
            }
        }
        for (key, detail) in dayDetails {
            let applied = repo.applyingObservedCategories(detail.data, savedAt: detail.savedAt)
            if applied.changed {
                dayDetails[key] = CxCached(data: applied.races, offline: detail.offline, savedAt: detail.savedAt)
                changed = true
            }
        }
        for (month, cached) in cache {
            let applied = repo.applyingObservedCategories(cached.data, savedAt: cached.savedAt)
            if applied.changed {
                cache[month] = CxCached(data: applied.races, offline: cached.offline, savedAt: cached.savedAt)
                changed = true
            }
        }
        if changed { rebuild() }
    }

    /// Recalcula las carreras de la temporada y los días con carreras del
    /// filtro activo a partir de la caché por mes.
    private func rebuild() {
        var byId: [String: CxRace] = [:]
        var order: [String] = []
        func add(_ race: CxRace) {
            if byId[race.id] == nil { order.append(race.id) }
            byId[race.id] = race
        }
        if tournamentId == nil {
            // Índice de la temporada con el detalle de los días consultados
            // (documentos, emisiones) sobre las mismas pruebas. Los días se
            // aplican del más antiguo al más reciente y el día mostrado al
            // final para que una copia vecina no pise una prueba de varios días.
            for race in index?.data ?? [] { add(race) }
            let orderedKeys = dayDetails.keys.sorted { lhs, rhs in
                if lhs == dateKey { return false }
                if rhs == dateKey { return true }
                let leftDate = dayDetails[lhs]?.savedAt ?? .distantPast
                let rightDate = dayDetails[rhs]?.savedAt ?? .distantPast
                return leftDate != rightDate ? leftDate < rightDate : lhs < rhs
            }
            for key in orderedKeys {
                for race in dayDetails[key]?.data ?? [] { add(race) }
            }
        } else {
            for month in allowed {
                for race in cache[month]?.data ?? [] where race.tournamentId == tournamentId { add(race) }
            }
        }
        seasonRaces = order.compactMap { byId[$0] }
        raceDays = CyclocrossLogic.raceDays(filteredRaces)
    }
}

/// Datos de la pestaña Ciclocross de Resultados: carreras de la temporada en
/// curso por meses, con la caché del repositorio como primera lectura.
@MainActor @Observable
final class CxResultsFeedModel {
    private let repo: CyclocrossRepository
    private let todayOverride: String?
    private var today: String { todayOverride ?? CyclocrossAgendaModel.todayKey() }
    private var revision = 0
    private var cache: [CxMonth: [CxRace]] = [:]
    /// Pruebas destacadas: encabezan su día en el feed.
    private var featured: Set<String> = []
    private(set) var season: String
    private(set) var hasLoaded = false
    private(set) var isLoading = false
    /// Orden de lanzamiento de las descargas: solo la última aplica.
    private var fetchSequence = 0
    private(set) var error: String?
    /// Días con resultados, en cronología inversa.
    private(set) var days: [CxResultsFeedDay] = []
    /// Numeración n/total de las pruebas de la temporada por id de carrera:
    /// la misma fuente que la tarjeta de Hoy de Ciclocross.
    private(set) var rounds: [String: CxRound] = [:]
    /// Ventana mostrada, como el feed de carretera: 14 días contados desde el
    /// último día con resultados (como mucho, hoy), para que un periodo sin
    /// pruebas no deje la lista vacía; «Cargar más» la amplía otros 14.
    static let windowDays = 14
    /// Ampliaciones de «Cargar más» sobre la ventana inicial.
    private var extraWindows = 0
    /// Inicio fijado por «Cargar más» desde lo que se ve (que, con filtros,
    /// puede ser anterior a la ventana: al menos 15 días con resultados).
    private var floorStart: String?
    var windowStart: String {
        let base = Self.windowStart(days: days, today: today, extraWindows: extraWindows)
        if let floorStart, floorStart < base { return floorStart }
        return base
    }
    var visibleDays: [CxResultsFeedDay] { days.filter { $0.date >= windowStart } }
    var canLoadMore: Bool { days.contains { $0.date < windowStart } }
    func loadMore() { extraWindows += 1 }
    /// «Cargar más» desde `start`, el inicio de lo que se ve: 14 días antes.
    func loadMore(below start: String) {
        let next = Self.shift(start, by: -Self.windowDays)
        if next < windowStart { floorStart = next } else { extraWindows += 1 }
    }

    static func windowStart(days: [CxResultsFeedDay], today: String, extraWindows: Int = 0) -> String {
        let anchor = days.map(\.date).filter { $0 <= today }.max() ?? today
        return shift(anchor, by: -(windowDays - 1) - extraWindows * windowDays)
    }
    private static func shift(_ key: String, by days: Int) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        formatter.dateFormat = "yyyy-MM-dd"
        guard let date = formatter.date(from: key),
              let moved = formatter.calendar.date(byAdding: .day, value: days, to: date) else { return key }
        return formatter.string(from: moved)
    }

    init(repo: CyclocrossRepository = .shared, today: String? = nil) {
        self.repo = repo
        self.todayOverride = today
        season = Self.season(of: today ?? CyclocrossAgendaModel.todayKey())
    }

    private static func season(of date: String) -> String {
        CxMonth(year: Int(date.prefix(4)) ?? 2000, month: Int(date.dropFirst(5).prefix(2)) ?? 1).season
    }

    private var months: [CxMonth] { CyclocrossAgendaModel.seasonMonths(season) }

    /// Primera carga (caché y después red). Un cambio de temporada la repite.
    /// Carreras, destacadas y numeración de rondas se publican juntas: la
    /// primera lista sale de la caché con la última lectura de destacadas y la
    /// numeración calculada de ella, y la respuesta de red las sustituye en un
    /// solo paso.
    func load() async {
        let current = Self.season(of: today)
        if hasLoaded, current == season { return }
        revision += 1
        let generation = revision
        season = current
        cache = [:]
        days = []
        extraWindows = 0
        rounds = [:]
        hasLoaded = false
        error = nil
        isLoading = true
        defer { if generation == revision { isLoading = false } }
        for month in months {
            guard let cached = await repo.cachedMonth(season: current, month: month) else { continue }
            guard generation == revision else { return }
            cache[month] = cached.data
        }
        featured = await repo.cachedFeaturedRaceIds()
        guard generation == revision else { return }
        // Con la temporada completa en caché la numeración sale ya completa;
        // con meses ausentes sería parcial y se espera a la red.
        if cache.count == months.count {
            rounds = Self.localRounds(cache, months: months, season: current)
            rebuild()
            hasLoaded = true
        }
        await fetch(months, forceRounds: false, generation: generation)
    }

    /// Recarga sin pantalla de carga. `forceRounds` renueva también la
    /// numeración de rondas (gesto de recarga); al volver a la pestaña se
    /// respeta su caducidad. `windowOnly` limita la descarga a los meses de la
    /// ventana mostrada (latido de 60 s con la pestaña visible).
    func refresh(forceRounds: Bool = true, windowOnly: Bool = false) async {
        guard hasLoaded || error != nil else { return }
        // El tirón del usuario (`forceRounds`) no se descarta porque haya una
        // carga en curso (latido o reaparición): se lanza igualmente y
        // prevalece su resultado.
        if isLoading, !forceRounds { return }
        if Self.season(of: today) != season {
            await load()
            return
        }
        let generation = revision
        isLoading = true
        defer { if generation == revision { isLoading = false } }
        let targets = windowOnly
            ? months.filter { $0.lastDate >= windowStart && $0.firstDate <= today }
            : months
        await fetch(targets.isEmpty ? months : targets, forceRounds: forceRounds, generation: generation)
    }

    private static func localRounds(_ cache: [CxMonth: [CxRace]], months: [CxMonth], season: String) -> [String: CxRound] {
        CyclocrossLogic.tournamentRounds(races: months.flatMap { cache[$0] ?? [] }, season: season)
    }

    /// Descarga a la vez los meses, las destacadas y la numeración de rondas y
    /// las aplica en un solo paso. Un mes fallido conserva lo que había; sin
    /// numeración de red se conserva la calculada con las carreras.
    private func fetch(_ targets: [CxMonth], forceRounds: Bool, generation: Int) async {
        fetchSequence &+= 1
        let sequence = fetchSequence
        let selectedSeason = season
        let repo = self.repo
        async let featuredValue = repo.featuredRaceIds()
        async let roundsValue = repo.rounds(season: selectedSeason, force: forceRounds)
        // Mes emparejado por posición, como en `download`: la tupla devuelta
        // desde `Task` perdía el mes en Release.
        let tasks = targets.map { month in
            Task { @MainActor () -> Result<[CxRace], Error> in
                do { return .success(try await repo.month(season: selectedSeason, month: month).data) }
                catch { return .failure(error) }
            }
        }
        var failure: Error?
        let outcomes = await withTaskCancellationHandler {
            var values: [(CxMonth, Result<[CxRace], Error>)] = []
            for (month, task) in zip(targets, tasks) { values.append((month, await task.value)) }
            return values
        } onCancel: {
            tasks.forEach { $0.cancel() }
        }
        let freshFeatured = await featuredValue
        let freshRounds = await roundsValue
        guard generation == revision, sequence == fetchSequence, !Task.isCancelled else { return }
        for (month, outcome) in outcomes {
            switch outcome {
            case .success(let races): cache[month] = races
            case .failure(let value): if !(value is CancellationError) { failure = failure ?? value }
            }
        }
        featured = freshFeatured
        rounds = freshRounds.isEmpty ? Self.localRounds(cache, months: months, season: selectedSeason) : freshRounds
        rebuild()
        if cache.isEmpty, let failure {
            error = failure.localizedDescription
        } else {
            error = nil
            hasLoaded = true
        }
    }

    private func rebuild() {
        let races = months.flatMap { cache[$0] ?? [] }
        days = CxResultsFeedLogic.days(races: races, season: season, featured: featured)
    }
}

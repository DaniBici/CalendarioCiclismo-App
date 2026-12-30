import Foundation

@MainActor
@Observable
final class StartOrderViewModel {
    var entries: [StartOrderEntry] = []
    /// DTO con campos extra (TT/GC dorsals, timezone) que no están en `RaceDay`.
    var raceDay: StartOrderRaceDay?
    /// Jornada con la carga de su ficha: cabecera, tira de documentación y
    /// contexto de la etapa muestran los mismos datos que la jornada.
    let stage = StageDetailViewModel()
    var race: Race?
    /// Equipos con la paleta efectiva del año de la carrera, para las bandas.
    var teams: [Team] = []
    /// Maillots que se llevan en la jornada, por `riderId` de la fila
    /// (filas 'day:<raceDayId>' de race_jerseys).
    var jerseys: [String: JerseyMark] = [:]
    /// Ficha global (`riders_*`) por `riderId` de la fila de inscritos, para enlazar corredores.
    var globalRiderIds: [String: String] = [:]
    /// Verdadero hasta la primera carga: la pantalla no se pinta vacía antes.
    var isLoading = true
    var error: String?
    var activeFilter: Filter = .all
    /// Búsqueda abierta desde la barra: mientras dura sustituye a los filtros
    /// Todos / Contrarrelojistas / General, que vuelven al cerrarla.
    var isSearching = false
    var searchText = ""
    /// Texto plegado de cada fila (corredor, equipo y su nombre traducido),
    /// por id; se rehace al recargar.
    @ObservationIgnored private var searchKeys: [String: String] = [:]

    enum Filter: String { case all, tt, gc }

    func closeSearch() {
        isSearching = false
        searchText = ""
    }

    var filteredEntries: [StartOrderEntry] {
        if isSearching, let matches = searchMatcher() {
            return entries.filter(matches)
        }
        switch activeFilter {
        case .all: return entries
        case .tt:
            let set = Set(raceDay?.startOrderTtDorsals ?? [])
            return entries.filter { set.contains($0.dorsal) }
        case .gc:
            let set = Set(raceDay?.startOrderGcDorsals ?? [])
            return entries.filter { set.contains($0.dorsal) }
        }
    }

    /// Búsqueda con la regla de la web (js/orden-salida-busqueda.js): con
    /// cifras, dorsales que empiezan por ellas; con letras, cada palabra
    /// tecleada empieza una palabra del corredor o del equipo, sin acentos ni
    /// mayúsculas. nil con la consulta vacía.
    private func searchMatcher() -> ((StartOrderEntry) -> Bool)? {
        let query = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else { return nil }
        if query.allSatisfy({ $0.isASCII && $0.isNumber }) {
            var bib = Substring(query)
            while bib.count > 1, bib.first == "0" { bib = bib.dropFirst() }
            return { String($0.dorsal).hasPrefix(bib) }
        }
        let words = Self.searchFold(query).split(separator: " ")
        guard !words.isEmpty else { return nil }
        return { [self] entry in
            let key = searchKey(for: entry)
            return words.allSatisfy { key.contains(" \($0)") }
        }
    }

    private func searchKey(for entry: StartOrderEntry) -> String {
        if let key = searchKeys[entry.id] { return key }
        let team = entry.teamName ?? ""
        let localized = team.isEmpty ? "" : Team.localizedName(
            team, team: UciResultsLogic.findMatchingTeam(team, teams: teams),
            isEnglish: LocaleService.shouldShowEnglishContent
        )
        let key = " " + Self.searchFold([entry.riderName ?? "", team, localized].joined(separator: " "))
        searchKeys[entry.id] = key
        return key
    }

    /// Plegado de `foldName` (js/name-fold.js): minúsculas, sin marcas, letras
    /// latinas sin descomposición a ASCII y solo letras y cifras.
    static func searchFold(_ value: String) -> String {
        var text = value.lowercased()
        for (from, to) in [("ß", "ss"), ("æ", "ae"), ("œ", "oe"), ("þ", "th"), ("đ", "d"), ("ł", "l"),
                           ("ø", "o"), ("ı", "i"), ("ħ", "h"), ("ŧ", "t"), ("ŀ", "l"), ("ð", "d"), ("ŋ", "n")] {
            text = text.replacingOccurrences(of: from, with: to)
        }
        text = text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
        let parts = text.split { !(($0.isASCII && ($0.isLetter || $0.isNumber))) }
        return parts.joined(separator: " ")
    }

    /// CRE (contrarreloj por equipos): salen equipos, no corredores. La vista
    /// muestra solo Salida + Equipo (sin dorsal, sin bandera, sin corredor) y
    /// sin los filtros TT/GC (que se basan en dorsales de corredor).
    var isTtt: Bool { raceDay?.primaryType == "ttt" }

    var hasTtFilter: Bool { !isTtt && !(raceDay?.startOrderTtDorsals ?? []).isEmpty }
    var hasGcFilter: Bool { !isTtt && !(raceDay?.startOrderGcDorsals ?? []).isEmpty }
    var hasAnyFilter: Bool { hasTtFilter || hasGcFilter }

    var title: String { LocaleService.t("Orden de salida", "Start order") }

    /// Carga inicial: el orden de salida y la jornada salen a la vez y la
    /// pantalla de carga se mantiene hasta tener ambos.
    func load(raceDayId: String) async {
        isLoading = true
        error = nil
        let stage = self.stage
        async let stageLoad: Void = stage.load(raceDayId: raceDayId)
        await loadOrder(raceDayId: raceDayId)
        await stageLoad
        isLoading = false
    }

    /// Pull-to-refresh: recarga sin pantalla de carga; la jornada se refresca
    /// como en su ficha, sin ocultar la tira mientras llega la respuesta.
    func refresh(raceDayId: String) async {
        let stage = self.stage
        async let stageRefresh: Void = stage.refresh(raceDayId: raceDayId)
        await loadOrder(raceDayId: raceDayId)
        await stageRefresh
    }

    private func loadOrder(raceDayId: String) async {
        do {
            let service = SupabaseService.shared

            // Fila de la jornada y entradas solo dependen de la jornada: salen
            // a la vez.
            async let raceDaysReq: [StartOrderRaceDay] = service.client
                .from("race_days")
                .select("id, raceId, date, dateKey, slug, slugEn, stageNumber, primaryType, startLocation, finishLocation, startLocationEn, finishLocationEn, distanceKm, timezone, startOrderTtDorsals, startOrderGcDorsals")
                .eq("id", value: raceDayId)
                .limit(1)
                .execute()
                .value
            async let entriesReq: [StartOrderEntry] = service.client
                .from("start_order_entries_resolved")
                .select()
                .eq("raceDayId", value: raceDayId)
                .order("sortOrder", ascending: true)
                .execute()
                .value

            let raceDays = try await raceDaysReq
            self.raceDay = raceDays.first

            if let rId = raceDays.first?.raceId {
                async let raceReq: Race? = try? await service.race(byId: rId)
                async let startlistTeamIdsReq: [String]? = Self.startlistTeamIds(raceId: rId)
                async let jerseyRowsReq = raceDays.first?.primaryType == "ttt" ? [] : service.raceJerseyRows(raceId: rId)
                async let riderIdsReq = Self.startlistRiderIds(raceId: rId)
                self.race = await raceReq
                let jerseyRows = await jerseyRowsReq
                let marks = RaceJerseys(rows: jerseyRows, designs: await service.championJerseyDesigns(for: jerseyRows),
                                        gender: self.race?.gender, classLabels: [:]).marks(stageRef: "day:\(raceDayId)")
                let riderRefs = await riderIdsReq
                var byRiderId: [String: JerseyMark] = [:]
                var globalById: [String: String] = [:]
                for row in riderRefs {
                    globalById[row.id] = row.globalRiderId
                    if let mark = marks[row.globalRiderId] { byRiderId[row.id] = mark }
                }
                self.jerseys = byRiderId
                self.globalRiderIds = globalById
                if let year = self.race?.year {
                    self.teams = await Self.teams(year: year, startlistTeamIds: await startlistTeamIdsReq)
                } else {
                    self.teams = []
                }
            } else {
                self.race = nil
                self.teams = []
                self.jerseys = [:]
                self.globalRiderIds = [:]
            }

            self.entries = try await entriesReq
            searchKeys = [:]

            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// Corredor de cada fila de inscritos, para cruzar el orden con los maillots.
    private struct StartlistRiderRef: Decodable, Sendable {
        let id: String
        let globalRiderId: String
    }

    private static func startlistRiderIds(raceId: String) async -> [StartlistRiderRef] {
        (try? await SupabaseService.shared.client.from("startlist_riders_resolved")
            .select("id,globalRiderId")
            .eq("raceId", value: raceId)
            .not("globalRiderId", operator: .is, value: "null")
            .execute()
            .value) ?? []
    }

    /// Fila mínima de startlist_teams (referencia al equipo canónico).
    private struct StartlistTeamRef: Codable, Sendable {
        let teamId: String?
    }

    /// Equipos canónicos de la startlist de la carrera. nil si no hay
    /// startlist, falla la consulta o algún equipo no está enlazado al
    /// catálogo: entonces se casa por nombre contra el catálogo completo.
    private static func startlistTeamIds(raceId: String) async -> [String]? {
        guard let rows: [StartlistTeamRef] = try? await SupabaseService.shared.client.from("startlist_teams")
            .select("teamId")
            .eq("raceId", value: raceId)
            .execute()
            .value,
            !rows.isEmpty,
            rows.allSatisfy({ $0.teamId != nil }) else { return nil }
        return Array(Set(rows.compactMap(\.teamId)))
    }

    /// Equipos con la paleta del año para casar por nombre las bandas. Con una
    /// startlist enlazada se piden solo sus equipos; si no, el catálogo completo
    /// (paginado, para no depender del tope de filas por respuesta).
    private static func teams(year: Int, startlistTeamIds: [String]?) async -> [Team] {
        let service = SupabaseService.shared
        let base: [Team]
        let seasons: [TeamSeason]
        if let startlistTeamIds, !startlistTeamIds.isEmpty {
            async let baseReq: [Team] = (try? await service.inChunks(startlistTeamIds) { chunk in
                try await service.client.from("teams").select().in("id", values: chunk).execute().value
            }) ?? []
            async let seasonsReq: [TeamSeason] = (try? await service.inChunks(startlistTeamIds) { chunk in
                try await service.client.from("team_seasons")
                    .select()
                    .eq("year", value: year)
                    .in("teamId", values: chunk)
                    .execute()
                    .value
            }) ?? []
            base = await baseReq
            seasons = await seasonsReq
        } else {
            async let baseReq = Self.allTeams()
            async let seasonsReq: [TeamSeason] = (try? await service.teamSeasons(year: year)) ?? []
            base = await baseReq
            seasons = await seasonsReq
        }
        let seasonByTeam = Dictionary(seasons.map { ($0.teamId, $0) }, uniquingKeysWith: { first, _ in first })
        let baseById = Dictionary(base.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        return Set(baseById.keys).union(seasonByTeam.keys).compactMap { id in
            baseById[id]?.applyingSeason(seasonByTeam[id]) ?? seasonByTeam[id]?.asTeam()
        }
    }

    /// Catálogo completo de equipos, paginado por `id`.
    private static func allTeams() async -> [Team] {
        var all: [Team] = []
        var offset = 0
        while true {
            guard let page: [Team] = try? await SupabaseService.shared.client.from("teams")
                .select()
                .order("id")
                .range(from: offset, to: offset + 999)
                .execute()
                .value else { return all }
            all.append(contentsOf: page)
            if page.count < 1000 { return all }
            offset += 1000
        }
    }

    // MARK: - Time helpers

    /// Segundos solo si alguna salida no cae en minuto exacto (salidas cada
    /// 30 s); si no, «16:17». Como la web y el PDF.
    var showsSeconds: Bool {
        entries.contains { entry in
            let parts = entry.startTime.split(separator: ":")
            return parts.count > 2 && parts[2] != "00"
        }
    }

    /// Si alguna hora convertida cae en otro día («+1d»): la columna Salida
    /// reserva el aviso en todas las filas.
    var hasDayShift: Bool {
        shouldConvertTime && entries.contains { convertedTime(for: $0).dayShift != nil }
    }

    /// «HH:MM[:SS]» de la base → «HH:MM», o «HH:MM:SS» si la lista usa segundos.
    func displayTime(_ raw: String) -> String {
        let parts = raw.split(separator: ":").map(String.init)
        guard parts.count >= 2 else { return raw }
        let hhmm = "\(parts[0].count == 1 ? "0" + parts[0] : parts[0]):\(parts[1])"
        return showsSeconds ? "\(hhmm):\(parts.count > 2 ? parts[2] : "00")" : hhmm
    }

    /// Indica si conviene convertir la hora de la carrera a hora del usuario.
    var shouldConvertTime: Bool {
        guard let raceTz = raceDay?.timezone, !raceTz.isEmpty else { return false }
        let userTz = TimeZone.current.identifier
        if raceTz == userTz { return false }
        // Probe: ¿formatear el mismo instante en ambas TZs da resultados distintos?
        guard let probe = entries.first.flatMap({ raceLocalInstant(date: raceDay?.effectiveDate, time: $0.startTime, tz: raceTz) }) else {
            return false
        }
        let raceStr = formatTime(probe, in: TimeZone(identifier: raceTz))
        let userStr = formatTime(probe, in: .current)
        return raceStr != userStr
    }

    /// Devuelve la hora convertida a la zona horaria del usuario, junto con un sufijo
    /// "+1d" / "-1d" si la fecha-en-zona-del-usuario difiere de la de la carrera.
    func convertedTime(for entry: StartOrderEntry) -> (text: String, dayShift: String?) {
        guard let raceTz = raceDay?.timezone,
              let rdDate = raceDay?.effectiveDate,
              let instant = raceLocalInstant(date: rdDate, time: entry.startTime, tz: raceTz) else {
            return (displayTime(entry.startTime), nil)
        }
        let userTz = TimeZone.current
        let userStr = formatTime(instant, in: userTz)
        // Detectar cambio de día: comparar el día (en zona del usuario) del instante
        // con la fecha de la carrera (string `rdDate`), como un diff de día puro.
        // OJO: no reinterpretar `rdDate` en la TZ de la carrera — para zonas detrás de
        // UTC (p.ej. America/Bogota, UTC-5) la medianoche UTC cae el día anterior y
        // produciría un "+1d" espurio en todas las filas. (Paridad con web/Android.)
        var calUser = Calendar(identifier: .gregorian)
        calUser.timeZone = userTz
        let userDay = calUser.dateComponents([.year, .month, .day], from: instant)
        let raceParts = rdDate.split(separator: "-").compactMap { Int($0) }
        if raceParts.count == 3, let uy = userDay.year, let um = userDay.month, let ud = userDay.day {
            var utcCal = Calendar(identifier: .gregorian)
            utcCal.timeZone = TimeZone(identifier: "UTC") ?? .current
            var raceComps = DateComponents()
            raceComps.year = raceParts[0]; raceComps.month = raceParts[1]; raceComps.day = raceParts[2]
            var userComps = DateComponents()
            userComps.year = uy; userComps.month = um; userComps.day = ud
            if let raceDayDate = utcCal.date(from: raceComps), let userDate = utcCal.date(from: userComps) {
                let diff = utcCal.dateComponents([.day], from: raceDayDate, to: userDate).day ?? 0
                if diff != 0 {
                    let sign = diff > 0 ? "+" : ""
                    return (userStr, "\(sign)\(diff)d")
                }
            }
        }
        return (userStr, nil)
    }

    /// "Offset" legible para una TZ en una fecha concreta (DST-correct).
    func tzOffsetLabel(_ tzIdentifier: String) -> String {
        guard let tz = TimeZone(identifier: tzIdentifier), let date = parseDate(raceDay?.effectiveDate) else { return "" }
        let secs = tz.secondsFromGMT(for: date)
        let sign = secs >= 0 ? "+" : "-"
        let absMin = abs(secs) / 60
        let h = absMin / 60
        let m = absMin % 60
        return m == 0 ? "GMT\(sign)\(h)" : String(format: "GMT%@%d:%02d", sign, h, m)
    }

    var raceLocationLabel: String {
        if let startEn = raceDay?.startLocationEn, LocaleService.isEnglish, !startEn.isEmpty { return startEn }
        if let start = raceDay?.startLocation, !start.isEmpty { return start }
        if let tz = raceDay?.timezone, !tz.isEmpty { return tz.split(separator: "/").last.map { String($0).replacingOccurrences(of: "_", with: " ") } ?? tz }
        return ""
    }

    // MARK: - Internal helpers

    private func parseDate(_ s: String?) -> Date? {
        guard let s else { return nil }
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        f.timeZone = TimeZone(identifier: "UTC")
        return f.date(from: s)
    }

    private func raceLocalInstant(date: String?, time: String?, tz: String?) -> Date? {
        guard let date, let time, let tzId = tz, let tz = TimeZone(identifier: tzId) else { return nil }
        let dateComps = date.split(separator: "-").compactMap { Int($0) }
        let timeComps = time.split(separator: ":").compactMap { Int($0) }
        guard dateComps.count == 3, timeComps.count >= 2 else { return nil }
        var c = DateComponents()
        c.year = dateComps[0]; c.month = dateComps[1]; c.day = dateComps[2]
        c.hour = timeComps[0]; c.minute = timeComps[1]
        c.second = timeComps.count > 2 ? timeComps[2] : 0
        c.timeZone = tz
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = tz
        return cal.date(from: c)
    }

    private func formatTime(_ date: Date, in tz: TimeZone?) -> String {
        let f = DateFormatter()
        f.dateFormat = showsSeconds ? "HH:mm:ss" : "HH:mm"
        f.timeZone = tz
        return f.string(from: date)
    }
}

import SwiftUI

// MARK: - Entrada

/// Estado de la hoja del buscador: lo abre la lupa de cualquier cabecera y lo
/// presenta `ContentView`.
@MainActor
@Observable
final class SearchPresenter {
    static let shared = SearchPresenter()
    var isPresented = false
    func present() { isPresented = true }
}

/// Lupa de las cabeceras de las pestañas principales: abre la hoja del
/// buscador sin cambiar de vista. Espejo de `#navSearchBtn` de la web.
struct SearchButton: View {
    var body: some View {
        Button {
            Haptics.play(.navigation)
            SearchPresenter.shared.present()
        } label: {
            Image(ccSymbol: "magnifyingglass")
                .frame(width: 36, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color.primary)
        .accessibilityLabel(LocaleService.t("Buscar", "Search"))
        .accessibilityIdentifier(AccessibilityID.searchButton)
    }
}

// MARK: - Hoja

/// Buscador: hoja a pantalla completa sobre la pestaña en curso, sin cambiar de
/// vista. Busca carreras, jornadas de etapa, pruebas de ciclocross y equipos del
/// mercado que tienen pantalla (`SearchLogic`). Espejo del popup de la web
/// (`js/buscador.js`) y de `SearchSheet` en Android.
struct SearchSheet: View {
    /// Destino elegido: lo abre quien presenta la hoja, tras cerrarla.
    let onOpen: (NotificationManager.DeepLink) -> Void

    private enum Load {
        case loading
        case failed
        case ready([SearchLogic.Entry])
    }

    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var load = Load.loading
    @FocusState private var focused: Bool
    private let todayKey = DateFormatting.todayKey()

    private var searching: Bool { query.filter { $0.isLetter || $0.isNumber }.count >= 2 }

    private var results: [SearchLogic.Result] {
        guard searching, case .ready(let entries) = load else { return [] }
        return SearchLogic.search(entries, query: query, todayKey: todayKey)
    }

    var body: some View {
        VStack(spacing: 0) {
            field
            if searching { Divider() }
            content
            Spacer(minLength: 0)
        }
        .background(AppTheme.cardBackground.ignoresSafeArea())
        .presentationDetents([.large])
        .presentationDragIndicator(.hidden)
        .task { await loadEntries() }
        .onAppear { focused = true }
    }

    private var field: some View {
        HStack(spacing: 8) {
            Image(ccSymbol: "magnifyingglass")
                .foregroundStyle(AppTheme.textMuted)
            TextField(
                LocaleService.t("Buscar carrera, etapa, equipo o corredor", "Search races, stages, teams or riders"),
                text: $query
            )
            .ccFont(.s16)
            .focused($focused)
            .submitLabel(.search)
            .autocorrectionDisabled()
            .textInputAutocapitalization(.never)
            .onSubmit { if let first = results.first { open(first) } }
            .accessibilityIdentifier(AccessibilityID.searchField)
            Button {
                Haptics.play(.navigation)
                dismiss()
            } label: {
                Image(ccSymbol: "xmark")
                    .frame(width: 36, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .foregroundStyle(Color.primary)
            .accessibilityLabel(LocaleService.t("Cerrar", "Close"))
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 52)
    }

    @ViewBuilder
    private var content: some View {
        if !searching {
            EmptyView()
        } else if case .failed = load {
            message(LocaleService.t("No se han podido cargar los datos", "The data could not be loaded"))
        } else if case .loading = load {
            ProgressView().frame(maxWidth: .infinity).padding(24)
        } else if results.isEmpty {
            message(LocaleService.t("Sin resultados", "No results"))
                .accessibilityIdentifier(AccessibilityID.searchResults)
        } else {
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(Array(results.enumerated()), id: \.offset) { _, result in
                        Button { open(result) } label: { SearchRow(result: result) }
                            .buttonStyle(.plain)
                    }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .accessibilityIdentifier(AccessibilityID.searchResults)
        }
    }

    private func message(_ text: String) -> some View {
        Text(text)
            .ccFont(.s14)
            .foregroundStyle(AppTheme.textMuted)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(24)
    }

    private func loadEntries() async {
        do {
            async let teamsLoad: Void = TeamsStore.shared.load()
            async let cxRidersLoad: Void = CxRiderStore.shared.load()
            let source = try await SupabaseService.shared.searchSource(todayKey: todayKey)
            await teamsLoad
            await cxRidersLoad
            let entries = SearchLogic.entries(source) { CyclocrossPresentation.hiddenClasses.contains($0.raceClass) }
            load = .ready(entries + SearchLogic.riderEntries(Self.riders(TeamsStore.shared.directory, cx: CxRiderStore.shared.directory)))
        } catch {
            load = .failed
        }
    }

    /// Corredores con ficha: carretera primero y solo-CX sin duplicar duales.
    private static func riders(_ directory: TeamsDirectory?, cx: CxRiderDirectory?) -> [SearchLogic.Rider] {
        var seenRoad = Set<String>()
        var result: [SearchLogic.Rider] = []
        if let directory {
            for entry in directory.roster {
                guard seenRoad.insert(entry.riderId).inserted, !entry.fullName.isEmpty else { continue }
                let team = directory.team(ofRider: entry.riderId)
                result.append(SearchLogic.Rider(
                    riderId: entry.riderId,
                    name: entry.fullName,
                    teamName: team?.nombre,
                    nationality: entry.nationality,
                    photoThumbUrl: entry.photoThumbUrl,
                    initials: TeamsLogic.initials(firstName: entry.firstName ?? "", lastName: entry.lastName ?? ""),
                    backgroundHex: team?.fondo,
                    textHex: team?.texto
                ))
            }
        }
        if let cx {
            var seenCx = Set<String>()
            for entry in cx.riders {
                guard seenCx.insert(entry.riderId).inserted, !entry.fullName.isEmpty else { continue }
                if entry.hasRoadPage == true { continue }
                if let roadId = entry.roadRiderId, seenRoad.contains(roadId) { continue }
                result.append(SearchLogic.Rider(
                    riderId: entry.riderId,
                    name: entry.fullName,
                    teamName: entry.teamName,
                    nationality: entry.nationality,
                    photoThumbUrl: entry.photo,
                    initials: entry.initials,
                    backgroundHex: nil,
                    textHex: nil,
                    isCx: true
                ))
            }
        }
        return result
    }

    /// Cierra la hoja y abre la pantalla del resultado.
    private func open(_ result: SearchLogic.Result) {
        Haptics.play(.navigation)
        let entry = result.entry
        let link: NotificationManager.DeepLink
        switch entry.kind {
        case .team:
            link = .team(entry.team?.teamId ?? "")
        case .rider:
            let r = entry.rider
            link = (r?.isCx == true) ? .cxRider(r?.riderId ?? "") : .rider(r?.riderId ?? "")
        case .cx:
            link = .cxRace(entry.cx?.id ?? "", anchor: nil)
        case .stage:
            link = .stage(entry.day?.id ?? "")
        case .race:
            if entry.opensStartlist {
                link = .startlist(entry.race?.id ?? "")
            } else if entry.race?.isOneDay == true, let day = entry.day {
                link = .stage(day.id)
            } else {
                link = .race(entry.race?.id ?? "")
            }
        }
        onOpen(link)
    }
}

// MARK: - Fila

/// Nombre de la prueba de ciclocross sin el filtro de `CxRace`.
private func cxName(_ race: SearchCxRow) -> String {
    LocaleService.isEnglish ? (race.nameEn?.isEmpty == false ? race.nameEn! : race.name) : race.name
}

private func division(_ category: String?) -> String? {
    switch category {
    case "WT": return "UCI WorldTeam"
    case "PT": return "UCI ProTeam"
    case "WWT": return "UCI Women's WorldTeam"
    case "PRW": return "UCI Women's ProTeam"
    default: return category
    }
}

/// Rango de fechas con el año: distingue las ediciones de 2026 y 2027.
private func dates(_ start: String, _ end: String) -> String {
    guard !start.isEmpty else { return "" }
    let range = DateFormatting.formatDateRange(start: start, end: end)
    let startYear = start.prefix(4)
    let endYear = end.prefix(4)
    if startYear == endYear { return "\(range) \(startYear)" }
    return "\(DateFormatting.formatDateRange(start: start, end: start)) \(startYear) – \(DateFormatting.formatDateRange(start: end, end: end)) \(endYear)"
}

private struct SearchRow: View {
    let result: SearchLogic.Result
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let entry = result.entry
        HStack(spacing: 12) {
            VStack(spacing: 4) { lead(entry) }
                .frame(width: 32)
            VStack(alignment: .leading, spacing: 1) {
                HStack(alignment: .center, spacing: 6) {
                    Text(verbatim: name(entry))
                        .ccFont(.s16, weight: .medium)
                        .foregroundStyle(AppTheme.textPrimary)
                        .lineLimit(typeSize.stacksTeamsRows ? nil : 1)
                        .truncationMode(.tail)
                    if showsFemale(entry) {
                        FemaleBadge()
                    }
                }
                if let sub = sub(entry) {
                    sub
                        .ccFont(.s12)
                        .foregroundStyle(AppTheme.textMuted)
                        .lineLimit(typeSize.stacksTeamsRows ? nil : 1)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .contentShape(Rectangle())
    }

    @ViewBuilder
    private func lead(_ entry: SearchLogic.Entry) -> some View {
        switch entry.kind {
        case .team:
            if let thumb = entry.team?.jerseyThumbUrl {
                TeamJerseyImage(urlString: thumb, height: ResultTeamMarkSize.regular.height)
            } else {
                SearchTeamBands(season: entry.team?.badge)
            }
        case .rider:
            if let rider = entry.rider {
                RiderFace(
                    photo: rider.photoThumbUrl,
                    initials: rider.initials,
                    colors: TeamHeaderPalette.colors(background: rider.backgroundHex, text: rider.textHex),
                    size: 32
                )
            }
        case .cx:
            if let cx = entry.cx {
                RaceLogo(cx.raceClass == "CN" ? nil : (cx.logoUrl ?? cx.tournament?.logoUrl), size: 32, placeholder: cx.raceClass != "CN")
                CountryFlag(countryCode: cx.countryCode, width: 15, outlined: true)
            }
        case .race, .stage:
            if let race = entry.race {
                RaceLogo(race.logoUrl, size: 32, placeholder: race.category != "CN")
                if race.hideFlag != true {
                    CountryFlag(countryCode: entry.day?.countryCode ?? race.countryCode, width: 15, outlined: true)
                }
            }
        }
    }

    private func raceName(_ race: SearchRaceRow) -> String {
        LocaleService.isEnglish ? (race.nameEn?.isEmpty == false ? race.nameEn! : race.name) : race.name
    }

    private func location(_ day: SearchDayRow, _ field: KeyPath<SearchDayRow, String?>, _ fieldEn: KeyPath<SearchDayRow, String?>) -> String? {
        if LocaleService.isEnglish, let en = day[keyPath: fieldEn], !en.isEmpty { return en }
        return day[keyPath: field]
    }

    private func route(_ day: SearchDayRow) -> String? {
        let from = location(day, \.startLocation, \.startLocationEn)
        let to = location(day, \.finishLocation, \.finishLocationEn)
        if let from, let to, !from.isEmpty, !to.isEmpty, from != to { return "\(from) › \(to)" }
        return [from, to].compactMap { $0 }.first { !$0.isEmpty }
    }

    private func name(_ entry: SearchLogic.Entry) -> String {
        switch entry.kind {
        case .team: return entry.team?.name ?? ""
        case .rider: return entry.rider?.name ?? ""
        case .cx: return entry.cx.map(cxName) ?? ""
        case .stage: return entry.day.flatMap(route) ?? "—"
        case .race:
            guard let race = entry.race else { return "" }
            return raceName(race)
        }
    }

    private func showsFemale(_ entry: SearchLogic.Entry) -> Bool {
        guard entry.kind == .race, let race = entry.race else { return false }
        return race.gender == "female" && !(race.category?.hasSuffix("WWT") ?? false) && !RaceLogic.nameImpliesFemale(race.name)
    }

    private func sub(_ entry: SearchLogic.Entry) -> Text? {
        var parts: [String] = []
        switch entry.kind {
        case .team:
            parts = [division(entry.team?.category)].compactMap { $0 }
        case .rider:
            parts = [entry.rider?.teamName].compactMap { $0 }.filter { !$0.isEmpty }
        case .cx:
            guard let cx = entry.cx else { return nil }
            parts = [dates(entry.start, entry.end), cxVenue(cx), cx.raceClass].filter { !$0.isEmpty }
        case .stage:
            guard let day = entry.day, let race = entry.race else { return nil }
            parts = [stageLabel(day), raceName(race), dates(entry.start, entry.end)].filter { !$0.isEmpty }
        case .race:
            guard let race = entry.race else { return nil }
            let place = result.score == 2 ? entry.day.flatMap(route) : nil
            // Sin ficha: dice que abre la lista, como la web.
            let list = !entry.opensStartlist ? nil : race.startlistProvisional == true
                ? LocaleService.t("Lista provisional de inscritos", "Provisional startlist")
                : LocaleService.t("Inscritos", "Startlist")
            parts = [dates(entry.start, entry.end), race.category, place, list].compactMap { $0 }.filter { !$0.isEmpty }
        }
        return MetaSeparator.joined(parts.map { Text(verbatim: $0) })
    }

    private func cxVenue(_ race: SearchCxRow) -> String {
        let venue = (LocaleService.isEnglish ? race.venueEn?.nilIfEmpty : nil) ?? race.venue ?? ""
        let trimmed = venue.trimmingCharacters(in: .whitespaces)
        return trimmed == cxName(race) ? "" : trimmed
    }

    private func stageLabel(_ day: SearchDayRow) -> String {
        guard let number = day.stageNumber else { return "" }
        let suffix = day.stageSuffix ?? ""
        if number == 0 { return LocaleService.t("Prólogo", "Prologue") + (suffix.isEmpty ? "" : " \(suffix)") }
        return "\(LocaleService.t("Etapa", "Stage")) \(number)\(suffix)"
    }
}

private extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}

/// Cuadrado de colores del equipo (`teamStripes` de la web) a partir de la temporada que lo publica.
private struct SearchTeamBands: View {
    let season: TeamSeason?

    var body: some View {
        if let season,
           let sides = season.badgeTorsoSides,
           let center = season.badgeTorsoCenter,
           let shorts = season.badgeShorts {
            HStack(spacing: 0) {
                Color(hex: sides)
                Color(hex: center)
                Color(hex: shorts)
            }
            .frame(width: 14, height: 15)
            .overlay { Rectangle().strokeBorder(AppTheme.borderLight, lineWidth: 1) }
            .accessibilityHidden(true)
        }
    }
}
